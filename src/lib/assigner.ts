import type {
  Agent,
  AssignmentRunSummary,
  OpsRequest,
  UnassignedReason,
} from "./types";

/**
 * Deterministic comparator:
 * 1. priority ascending (1 is highest)
 * 2. createdAt ascending (oldest first)
 * 3. id ascending (lexicographic tie-break)
 */
export function sortRequestsForAssignment(requests: OpsRequest[]): OpsRequest[] {
  return [...requests].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    const timeDiff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    if (timeDiff !== 0) return timeDiff;
    return a.id.localeCompare(b.id);
  });
}

export interface AssignmentDecision {
  requestId: string;
  assignedAgentId: string | null;
  unassignedReason: UnassignedReason | null;
}

export interface AssignmentEngineResult {
  decisions: AssignmentDecision[];
  summary: AssignmentRunSummary;
}

/**
 * Computes assignments for currently unassigned requests without modifying
 * existing assignments. Remaining capacity accounts for all already-assigned
 * requests plus any assignments made earlier in the same run.
 */
export function runDeterministicAssignment(
  agents: Agent[],
  requests: OpsRequest[]
): AssignmentEngineResult {
  const remainingCapacity = new Map<string, number>();
  for (const agent of agents) {
    remainingCapacity.set(agent.id, agent.capacityPoints);
  }

  let skippedAlreadyAssignedCount = 0;
  for (const req of requests) {
    if (req.assignedAgentId !== null) {
      skippedAlreadyAssignedCount += 1;
      const current = remainingCapacity.get(req.assignedAgentId);
      if (current !== undefined) {
        remainingCapacity.set(req.assignedAgentId, current - req.effortPoints);
      }
    }
  }

  const unassignedRequests = sortRequestsForAssignment(
    requests.filter((r) => r.assignedAgentId === null)
  );

  const decisions: AssignmentDecision[] = [];
  const newlyAssigned: Array<{ requestId: string; agentId: string }> = [];
  const unassigned: Array<{ requestId: string; reason: UnassignedReason }> = [];

  for (const req of unassignedRequests) {
    const skillCapableAgents = agents.filter((agent) =>
      agent.skills.includes(req.skill)
    );

    if (skillCapableAgents.length === 0) {
      decisions.push({
        requestId: req.id,
        assignedAgentId: null,
        unassignedReason: "no_matching_skill",
      });
      unassigned.push({ requestId: req.id, reason: "no_matching_skill" });
      continue;
    }

    const eligibleAgents = skillCapableAgents.filter((agent) => {
      const rem = remainingCapacity.get(agent.id) ?? 0;
      return rem >= req.effortPoints;
    });

    if (eligibleAgents.length === 0) {
      decisions.push({
        requestId: req.id,
        assignedAgentId: null,
        unassignedReason: "no_capacity",
      });
      unassigned.push({ requestId: req.id, reason: "no_capacity" });
      continue;
    }

    eligibleAgents.sort((a, b) => {
      const aAfter = (remainingCapacity.get(a.id) ?? 0) - req.effortPoints;
      const bAfter = (remainingCapacity.get(b.id) ?? 0) - req.effortPoints;
      if (aAfter !== bAfter) return bAfter - aAfter;
      return a.id.localeCompare(b.id);
    });

    const chosen = eligibleAgents[0];
    const currentRem = remainingCapacity.get(chosen.id) ?? 0;
    remainingCapacity.set(chosen.id, currentRem - req.effortPoints);

    decisions.push({
      requestId: req.id,
      assignedAgentId: chosen.id,
      unassignedReason: null,
    });
    newlyAssigned.push({ requestId: req.id, agentId: chosen.id });
  }

  return {
    decisions,
    summary: {
      newlyAssignedCount: newlyAssigned.length,
      newlyAssigned,
      unassignedIds: unassigned.map((u) => u.requestId),
      unassigned,
      skippedAlreadyAssignedCount,
    },
  };
}
