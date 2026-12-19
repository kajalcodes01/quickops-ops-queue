# QuickOps — Ops Queue

A Next.js + TypeScript + SQLite operational request triage and deterministic assignment application.

## Setup & Run Commands

```bash
npm install
npm run dev      # Starts app at http://localhost:3000
npm test         # Runs Vitest unit tests
npm run build    # Production build check
```

On first run, the app automatically creates `data/quickops.db` and seeds it from `seed.json`. To reset state, delete `data/quickops.db` and restart the server.

## API Routes

| Method | Route | Description |
|--------|-------|-------------|
| `GET` | `/api/agents` | Lists all agents with `usedPoints` and `remainingPoints`. |
| `GET` | `/api/requests` | Lists all requests ordered by `priority`, `createdAt`, `id`, including `assignedAgentName` and `unassignedReason`. |
| `POST` | `/api/requests` | Creates an unassigned request. Validates `title` (3–120 chars), `priority` (1\|2\|3), `skill` (`api`\|`ui`\|`data`\|`security`), and `effortPoints` (1–5). Returns `201` on success or `400` on invalid input. |
| `POST` | `/api/assignments/run` | Runs deterministic assignment inside a SQLite transaction for unassigned requests only. Returns summary (`newlyAssignedCount`, `unassignedIds`, `unassigned`) plus updated agents and requests. |

## Design Notes

### Data Model
Two SQLite tables (`agents` and `requests`) stored in `data/quickops.db`:
- `agents`: `id`, `name`, `skills` (JSON array), `capacity_points`
- `requests`: `id`, `title`, `priority`, `created_at` (ISO-8601 UTC), `skill`, `effort_points`, `assigned_agent_id` (FK to `agents.id`), `unassigned_reason` (`no_matching_skill` | `no_capacity` | `NULL`)

Foreign keys and `CHECK` constraints enforce data integrity at the database level in addition to Zod validation at the API boundary.

### Assignment Algorithm
Implemented as a pure function in `src/lib/assigner.ts`:
1. Computes remaining capacity per agent across all already-assigned requests.
2. Filters to `assignedAgentId === null` and sorts by `priority ASC`, `createdAt ASC`, `id ASC`.
3. For each unassigned request:
   - If no agent possesses the required skill → records `no_matching_skill`.
   - If skill exists but no agent has `remaining >= effortPoints` → records `no_capacity`.
   - Otherwise picks the eligible agent with the highest `remaining - effortPoints`, breaking ties by lowest lexicographic agent ID.
4. Updates only previously unassigned rows inside a single SQLite transaction, guaranteeing idempotency across reruns.

### Assumptions
- Existing assignments are immutable during subsequent assignment runs.
- Previously unassigned requests (`no_matching_skill` or `no_capacity`) are re-evaluated on later runs, so adding a request or inspecting state never alters already-assigned work.
- Request IDs are generated sequentially (`R110`, `R111`, ...) by inspecting the highest numeric `R###` suffix in SQLite.

### One Improvement With More Time
Add an audit log table (`assignment_runs`) recording each run's timestamp and decisions, plus integration tests against an ephemeral SQLite database covering the HTTP API routes directly.

## Submission Notes
- **Time spent:** ~3.5 hours
- **Incomplete items:** None (screenshot/recording attached separately in submission).
