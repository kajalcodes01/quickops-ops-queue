import { describe, expect, it } from "vitest";
import { runDeterministicAssignment } from "@/lib/assigner";
import type { Agent, OpsRequest } from "@/lib/types";

const seedAgents: Agent[] = [
  { id: "A1", name: "Anika", skills: ["api", "ui"], capacityPoints: 4 },
  { id: "A2", name: "Dev", skills: ["api", "data"], capacityPoints: 5 },
  { id: "A3", name: "Mira", skills: ["ui", "data"], capacityPoints: 3 },
];

const seedRequests: OpsRequest[] = [
  { id: "R101", title: "Production API timeout", priority: 1, createdAt: "2026-11-10T09:00:00Z", skill: "api", effortPoints: 3, assignedAgentId: null, unassignedReason: null },
  { id: "R102", title: "Dashboard layout broken", priority: 2, createdAt: "2026-11-10T09:10:00Z", skill: "ui", effortPoints: 2, assignedAgentId: null, unassignedReason: null },
  { id: "R103", title: "Daily export failing", priority: 1, createdAt: "2026-11-10T09:20:00Z", skill: "data", effortPoints: 2, assignedAgentId: null, unassignedReason: null },
  { id: "R104", title: "Add API filter", priority: 3, createdAt: "2026-11-10T09:30:00Z", skill: "api", effortPoints: 1, assignedAgentId: null, unassignedReason: null },
  { id: "R105", title: "Security review request", priority: 1, createdAt: "2026-11-10T09:40:00Z", skill: "security", effortPoints: 1, assignedAgentId: null, unassignedReason: null },
  { id: "R106", title: "API retry handling", priority: 2, createdAt: "2026-11-10T09:50:00Z", skill: "api", effortPoints: 3, assignedAgentId: null, unassignedReason: null },
  { id: "R107", title: "Mobile navigation issue", priority: 2, createdAt: "2026-11-10T10:00:00Z", skill: "ui", effortPoints: 2, assignedAgentId: null, unassignedReason: null },
  { id: "R108", title: "Data cleanup", priority: 2, createdAt: "2026-11-10T10:10:00Z", skill: "data", effortPoints: 3, assignedAgentId: null, unassignedReason: null },
  { id: "R109", title: "Export field mapping", priority: 3, createdAt: "2026-11-10T10:20:00Z", skill: "data", effortPoints: 1, assignedAgentId: null, unassignedReason: null },
];

describe("runDeterministicAssignment", () => {
  it("assigns seed requests deterministically with skill mismatch, no_capacity, and tie-breaking", () => {
    const { decisions, summary } = runDeterministicAssignment(seedAgents, seedRequests);
    const byId = new Map(decisions.map((d) => [d.requestId, d]));

    expect(summary.newlyAssignedCount).toBe(6);
    expect(summary.unassignedIds).toEqual(["R105", "R106", "R108"]);

    expect(byId.get("R101")?.assignedAgentId).toBe("A2");
    expect(byId.get("R103")?.assignedAgentId).toBe("A3");
    expect(byId.get("R105")?.unassignedReason).toBe("no_matching_skill");
    expect(byId.get("R102")?.assignedAgentId).toBe("A1");
    expect(byId.get("R106")?.unassignedReason).toBe("no_capacity");
    expect(byId.get("R107")?.assignedAgentId).toBe("A1");
    expect(byId.get("R108")?.unassignedReason).toBe("no_capacity");
    expect(byId.get("R104")?.assignedAgentId).toBe("A2");
    expect(byId.get("R109")?.assignedAgentId).toBe("A2");
  });

  it("records no_matching_skill when no agent has the required skill", () => {
    const requests: OpsRequest[] = [
      {
        id: "R200",
        title: "Pen test",
        priority: 1,
        createdAt: "2026-11-10T11:00:00Z",
        skill: "security",
        effortPoints: 1,
        assignedAgentId: null,
        unassignedReason: null,
      },
    ];
    const { decisions } = runDeterministicAssignment(seedAgents, requests);
    expect(decisions[0]).toEqual({
      requestId: "R200",
      assignedAgentId: null,
      unassignedReason: "no_matching_skill",
    });
  });

  it("records no_capacity when skill exists but remaining capacity is insufficient", () => {
    const agents: Agent[] = [
      { id: "A1", name: "Anika", skills: ["api"], capacityPoints: 2 },
    ];
    const requests: OpsRequest[] = [
      {
        id: "R201",
        title: "Big API refactor",
        priority: 1,
        createdAt: "2026-11-10T11:00:00Z",
        skill: "api",
        effortPoints: 4,
        assignedAgentId: null,
        unassignedReason: null,
      },
    ];
    const { decisions } = runDeterministicAssignment(agents, requests);
    expect(decisions[0]).toEqual({
      requestId: "R201",
      assignedAgentId: null,
      unassignedReason: "no_capacity",
    });
  });

  it("breaks ties by lowest agent ID when post-assignment remaining capacity is equal", () => {
    const agents: Agent[] = [
      { id: "A2", name: "Second", skills: ["data"], capacityPoints: 3 },
      { id: "A1", name: "First", skills: ["data"], capacityPoints: 3 },
    ];
    const requests: OpsRequest[] = [
      {
        id: "R202",
        title: "Tie-break test",
        priority: 1,
        createdAt: "2026-11-10T11:00:00Z",
        skill: "data",
        effortPoints: 1,
        assignedAgentId: null,
        unassignedReason: null,
      },
    ];
    const { decisions } = runDeterministicAssignment(agents, requests);
    expect(decisions[0].assignedAgentId).toBe("A1");
  });

  it("is idempotent on a second run without new requests", () => {
    const first = runDeterministicAssignment(seedAgents, seedRequests);
    const decisionMap = new Map(first.decisions.map((d) => [d.requestId, d]));

    const afterFirstRun: OpsRequest[] = seedRequests.map((req) => {
      const d = decisionMap.get(req.id)!;
      return {
        ...req,
        assignedAgentId: d.assignedAgentId,
        unassignedReason: d.unassignedReason,
      };
    });

    const second = runDeterministicAssignment(seedAgents, afterFirstRun);
    expect(second.summary.newlyAssignedCount).toBe(0);
    expect(second.summary.skippedAlreadyAssignedCount).toBe(6);
    expect(second.summary.unassignedIds).toEqual(["R105", "R106", "R108"]);
  });
});
