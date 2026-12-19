import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import type {
  Agent,
  AgentWithLoad,
  AssignmentRunSummary,
  OpsRequest,
  OpsRequestView,
  Priority,
  Skill,
  UnassignedReason,
} from "./types";
import type { CreateRequestInput } from "./validation";
import { runDeterministicAssignment } from "./assigner";

const DB_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DB_DIR, "quickops.db");
const SEED_PATH = path.join(process.cwd(), "seed.json");

interface SeedData {
  agents: Agent[];
  requests: Array<{
    id: string;
    title: string;
    priority: Priority;
    createdAt: string;
    skill: Skill;
    effortPoints: number;
  }>;
}

interface AgentRow {
  id: string;
  name: string;
  skills: string;
  capacity_points: number;
}

interface RequestRow {
  id: string;
  title: string;
  priority: Priority;
  created_at: string;
  skill: Skill;
  effort_points: number;
  assigned_agent_id: string | null;
  unassigned_reason: UnassignedReason | null;
}

const globalForDb = globalThis as unknown as {
  quickopsDb?: Database.Database;
};

function initDatabase(): Database.Database {
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }

  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      skills TEXT NOT NULL,
      capacity_points INTEGER NOT NULL CHECK(capacity_points >= 0)
    );

    CREATE TABLE IF NOT EXISTS requests (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      priority INTEGER NOT NULL CHECK(priority IN (1, 2, 3)),
      created_at TEXT NOT NULL,
      skill TEXT NOT NULL CHECK(skill IN ('api', 'ui', 'data', 'security')),
      effort_points INTEGER NOT NULL CHECK(effort_points BETWEEN 1 AND 5),
      assigned_agent_id TEXT REFERENCES agents(id),
      unassigned_reason TEXT CHECK(unassigned_reason IN ('no_matching_skill', 'no_capacity') OR unassigned_reason IS NULL)
    );
  `);

  const agentCount = db.prepare("SELECT COUNT(*) as count FROM agents").get() as {
    count: number;
  };
  const requestCount = db.prepare("SELECT COUNT(*) as count FROM requests").get() as {
    count: number;
  };

  if (agentCount.count === 0 && requestCount.count === 0) {
    const raw = fs.readFileSync(SEED_PATH, "utf-8");
    const seed = JSON.parse(raw) as SeedData;

    const insertAgent = db.prepare(`
      INSERT INTO agents (id, name, skills, capacity_points)
      VALUES (?, ?, ?, ?)
    `);

    const insertRequest = db.prepare(`
      INSERT INTO requests (id, title, priority, created_at, skill, effort_points, assigned_agent_id, unassigned_reason)
      VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)
    `);

    const seedTx = db.transaction(() => {
      for (const agent of seed.agents) {
        insertAgent.run(agent.id, agent.name, JSON.stringify(agent.skills), agent.capacityPoints);
      }
      for (const req of seed.requests) {
        insertRequest.run(
          req.id,
          req.title,
          req.priority,
          req.createdAt,
          req.skill,
          req.effortPoints
        );
      }
    });

    seedTx();
  }

  return db;
}

export function getDb(): Database.Database {
  if (!globalForDb.quickopsDb) {
    globalForDb.quickopsDb = initDatabase();
  }
  return globalForDb.quickopsDb;
}

function mapAgentRow(row: AgentRow): Agent {
  return {
    id: row.id,
    name: row.name,
    skills: JSON.parse(row.skills) as Skill[],
    capacityPoints: row.capacity_points,
  };
}

function mapRequestRow(row: RequestRow): OpsRequest {
  return {
    id: row.id,
    title: row.title,
    priority: row.priority,
    createdAt: row.created_at,
    skill: row.skill,
    effortPoints: row.effort_points,
    assignedAgentId: row.assigned_agent_id,
    unassignedReason: row.unassigned_reason,
  };
}

export function listAgentsWithLoad(): AgentWithLoad[] {
  const db = getDb();
  const agentRows = db.prepare("SELECT * FROM agents ORDER BY id ASC").all() as AgentRow[];
  const usageRows = db
    .prepare(
      `SELECT assigned_agent_id, COALESCE(SUM(effort_points), 0) as used
       FROM requests
       WHERE assigned_agent_id IS NOT NULL
       GROUP BY assigned_agent_id`
    )
    .all() as Array<{ assigned_agent_id: string; used: number }>;

  const usageMap = new Map<string, number>();
  for (const row of usageRows) {
    usageMap.set(row.assigned_agent_id, row.used);
  }

  return agentRows.map((row) => {
    const agent = mapAgentRow(row);
    const usedPoints = usageMap.get(agent.id) ?? 0;
    return {
      ...agent,
      usedPoints,
      remainingPoints: Math.max(0, agent.capacityPoints - usedPoints),
    };
  });
}

export function listRequests(): OpsRequestView[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT r.*, a.name as assigned_agent_name
       FROM requests r
       LEFT JOIN agents a ON r.assigned_agent_id = a.id
       ORDER BY r.priority ASC, r.created_at ASC, r.id ASC`
    )
    .all() as Array<RequestRow & { assigned_agent_name: string | null }>;

  return rows.map((row) => ({
    ...mapRequestRow(row),
    assignedAgentName: row.assigned_agent_name,
  }));
}

function generateNextRequestId(db: Database.Database): string {
  const rows = db.prepare("SELECT id FROM requests").all() as Array<{ id: string }>;
  let maxNum = 100;
  for (const row of rows) {
    const match = /^R(\d+)$/.exec(row.id);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  }
  return `R${maxNum + 1}`;
}

export function createRequest(input: CreateRequestInput): OpsRequestView {
  const db = getDb();
  const id = generateNextRequestId(db);
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO requests (id, title, priority, created_at, skill, effort_points, assigned_agent_id, unassigned_reason)
     VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)`
  ).run(id, input.title, input.priority, createdAt, input.skill, input.effortPoints);

  return {
    id,
    title: input.title,
    priority: input.priority,
    createdAt,
    skill: input.skill,
    effortPoints: input.effortPoints,
    assignedAgentId: null,
    assignedAgentName: null,
    unassignedReason: null,
  };
}

export function executeAssignmentRun(): {
  summary: AssignmentRunSummary;
  agents: AgentWithLoad[];
  requests: OpsRequestView[];
} {
  const db = getDb();

  const summary = db.transaction(() => {
    const agentRows = db.prepare("SELECT * FROM agents ORDER BY id ASC").all() as AgentRow[];
    const requestRows = db.prepare("SELECT * FROM requests").all() as RequestRow[];

    const agents = agentRows.map(mapAgentRow);
    const requests = requestRows.map(mapRequestRow);

    const { decisions, summary } = runDeterministicAssignment(agents, requests);

    const updateStmt = db.prepare(
      `UPDATE requests
       SET assigned_agent_id = ?, unassigned_reason = ?
       WHERE id = ? AND assigned_agent_id IS NULL`
    );

    for (const decision of decisions) {
      updateStmt.run(
        decision.assignedAgentId,
        decision.unassignedReason,
        decision.requestId
      );
    }

    return summary;
  })();

  return {
    summary,
    agents: listAgentsWithLoad(),
    requests: listRequests(),
  };
}
