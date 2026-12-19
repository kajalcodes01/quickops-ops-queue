export const VALID_SKILLS = ["api", "ui", "data", "security"] as const;
export type Skill = (typeof VALID_SKILLS)[number];

export const VALID_PRIORITIES = [1, 2, 3] as const;
export type Priority = (typeof VALID_PRIORITIES)[number];

export type UnassignedReason = "no_matching_skill" | "no_capacity";

export interface Agent {
  id: string;
  name: string;
  skills: Skill[];
  capacityPoints: number;
}

export interface AgentWithLoad extends Agent {
  usedPoints: number;
  remainingPoints: number;
}

export interface OpsRequest {
  id: string;
  title: string;
  priority: Priority;
  createdAt: string; // ISO-8601 UTC
  skill: Skill;
  effortPoints: number;
  assignedAgentId: string | null;
  unassignedReason: UnassignedReason | null;
}

export interface OpsRequestView extends OpsRequest {
  assignedAgentName: string | null;
}

export interface AssignmentRunSummary {
  newlyAssignedCount: number;
  newlyAssigned: Array<{ requestId: string; agentId: string }>;
  unassignedIds: string[];
  unassigned: Array<{ requestId: string; reason: UnassignedReason }>;
  skippedAlreadyAssignedCount: number;
}
