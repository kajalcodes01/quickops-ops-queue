"use client";

import React, { useMemo, useState } from "react";
import {
  VALID_PRIORITIES,
  VALID_SKILLS,
  type AgentWithLoad,
  type AssignmentRunSummary,
  type OpsRequestView,
  type Priority,
  type Skill,
} from "@/lib/types";

interface Props {
  initialAgents: AgentWithLoad[];
  initialRequests: OpsRequestView[];
}

type AssignmentFilter =
  | "all"
  | "assigned"
  | "unassigned"
  | "no_matching_skill"
  | "no_capacity";

const PRIORITY_STYLES: Record<Priority, string> = {
  1: "bg-red-100 text-red-800 border-red-200",
  2: "bg-amber-100 text-amber-800 border-amber-200",
  3: "bg-slate-100 text-slate-700 border-slate-200",
};

const SKILL_STYLES: Record<Skill, string> = {
  api: "bg-blue-50 text-blue-700 border-blue-200",
  ui: "bg-purple-50 text-purple-700 border-purple-200",
  data: "bg-emerald-50 text-emerald-700 border-emerald-200",
  security: "bg-rose-50 text-rose-700 border-rose-200",
};

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    hour12: false,
  }) + " UTC";
}

export default function OpsQueueClient({ initialAgents, initialRequests }: Props) {
  const [agents, setAgents] = useState<AgentWithLoad[]>(initialAgents);
  const [requests, setRequests] = useState<OpsRequestView[]>(initialRequests);

  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [assignmentFilter, setAssignmentFilter] = useState<AssignmentFilter>("all");

  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<Priority>(2);
  const [skill, setSkill] = useState<Skill>("api");
  const [effortPoints, setEffortPoints] = useState<number>(2);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
    summary?: AssignmentRunSummary;
  } | null>(null);

  const filteredRequests = useMemo(() => {
    return requests.filter((req) => {
      if (priorityFilter !== "all" && String(req.priority) !== priorityFilter) {
        return false;
      }
      if (assignmentFilter === "assigned" && !req.assignedAgentId) return false;
      if (assignmentFilter === "unassigned" && req.assignedAgentId) return false;
      if (
        assignmentFilter === "no_matching_skill" &&
        req.unassignedReason !== "no_matching_skill"
      ) {
        return false;
      }
      if (
        assignmentFilter === "no_capacity" &&
        req.unassignedReason !== "no_capacity"
      ) {
        return false;
      }
      return true;
    });
  }, [requests, priorityFilter, assignmentFilter]);

  async function refreshData() {
    const [agentsRes, reqRes] = await Promise.all([
      fetch("/api/agents", { cache: "no-store" }),
      fetch("/api/requests", { cache: "no-store" }),
    ]);
    if (!agentsRes.ok || !reqRes.ok) {
      throw new Error("Failed to refresh queue data.");
    }
    const agentsData = await agentsRes.json();
    const reqData = await reqRes.json();
    setAgents(agentsData.agents);
    setRequests(reqData.requests);
  }

  async function handleCreateRequest(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFeedback(null);

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 3 || trimmedTitle.length > 120) {
      setFormError("Title must be between 3 and 120 characters.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmedTitle,
          priority: Number(priority),
          skill,
          effortPoints: Number(effortPoints),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const firstFieldError = data?.details
          ? Object.values(data.details).flat()[0]
          : null;
        setFormError(String(firstFieldError || data?.error || "Failed to add request."));
        return;
      }

      setTitle("");
      setPriority(2);
      setSkill("api");
      setEffortPoints(2);
      await refreshData();
      setFeedback({
        type: "success",
        message: `Added request ${data.request.id} ("${data.request.title}") as unassigned.`,
      });
    } catch {
      setFormError("Network error while creating request. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRunAssignment() {
    setIsRunning(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/assignments/run", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: data?.error || "Assignment run failed.",
        });
        return;
      }

      setAgents(data.agents);
      setRequests(data.requests);
      const summary: AssignmentRunSummary = data.summary;

      setFeedback({
        type: "success",
        message:
          summary.newlyAssignedCount === 0
            ? `No new assignments made. ${summary.unassignedIds.length} request(s) remain unassigned.`
            : `Assigned ${summary.newlyAssignedCount} request(s). ${summary.unassignedIds.length} request(s) remain unassigned.`,
        summary,
      });
    } catch {
      setFeedback({
        type: "error",
        message: "Network error while running assignment.",
      });
    } finally {
      setIsRunning(false);
    }
  }

  const assignedTotal = requests.filter((r) => r.assignedAgentId !== null).length;
  const unassignedTotal = requests.length - assignedTotal;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
            QuickOps
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Ops Queue
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {requests.length} total · {assignedTotal} assigned · {unassignedTotal} unassigned
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunAssignment}
          disabled={isRunning}
          className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isRunning ? "Running assignment..." : "Run assignment"}
        </button>
      </header>

      {feedback && (
        <div
          role="status"
          className={`mb-6 rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          <p className="font-medium">{feedback.message}</p>
          {feedback.summary && feedback.summary.unassigned.length > 0 && (
            <p className="mt-1 text-xs opacity-90">
              Unassigned:{" "}
              {feedback.summary.unassigned
                .map((u) => `${u.requestId} (${u.reason})`)
                .join(", ")}
            </p>
          )}
        </div>
      )}

      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {agents.map((agent) => {
          const pct =
            agent.capacityPoints > 0
              ? Math.round((agent.usedPoints / agent.capacityPoints) * 100)
              : 0;
          return (
            <div
              key={agent.id}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-medium text-slate-500">{agent.id}</span>
                  <h2 className="text-base font-semibold text-slate-900">{agent.name}</h2>
                </div>
                <span className="text-sm font-semibold text-slate-700">
                  {agent.remainingPoints}/{agent.capacityPoints} pts left
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-indigo-500 transition-all"
                  style={{ width: `${Math.min(100, pct)}%` }}
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {agent.skills.map((s) => (
                  <span
                    key={s}
                    className={`rounded border px-2 py-0.5 text-xs font-medium ${SKILL_STYLES[s]}`}
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-1">
          <h2 className="text-base font-semibold text-slate-900">Add Request</h2>
          <p className="mt-1 text-xs text-slate-500">
            New requests start unassigned. ID and timestamp are generated by the server.
          </p>

          <form onSubmit={handleCreateRequest} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="req-title"
                className="block text-xs font-medium text-slate-700"
              >
                Title (3–120 chars)
              </label>
              <input
                id="req-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Fix webhook retry bug"
                maxLength={120}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="req-priority"
                  className="block text-xs font-medium text-slate-700"
                >
                  Priority
                </label>
                <select
                  id="req-priority"
                  value={priority}
                  onChange={(e) => setPriority(Number(e.target.value) as Priority)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  {VALID_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      P{p} {p === 1 ? "(Highest)" : p === 3 ? "(Lowest)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="req-effort"
                  className="block text-xs font-medium text-slate-700"
                >
                  Effort (1–5)
                </label>
                <select
                  id="req-effort"
                  value={effortPoints}
                  onChange={(e) => setEffortPoints(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  {[1, 2, 3, 4, 5].map((pt) => (
                    <option key={pt} value={pt}>
                      {pt} pt{pt > 1 ? "s" : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="req-skill"
                className="block text-xs font-medium text-slate-700"
              >
                Required Skill
              </label>
              <select
                id="req-skill"
                value={skill}
                onChange={(e) => setSkill(e.target.value as Skill)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {VALID_SKILLS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            {formError && (
              <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {isSubmitting ? "Adding..." : "Create Request"}
            </button>
          </form>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Request Queue ({filteredRequests.length})
            </h2>

            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="all">All priorities</option>
                <option value="1">Priority 1</option>
                <option value="2">Priority 2</option>
                <option value="3">Priority 3</option>
              </select>

              <select
                aria-label="Filter by assignment status"
                value={assignmentFilter}
                onChange={(e) =>
                  setAssignmentFilter(e.target.value as AssignmentFilter)
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="all">All statuses</option>
                <option value="assigned">Assigned</option>
                <option value="unassigned">Unassigned</option>
                <option value="no_matching_skill">No matching skill</option>
                <option value="no_capacity">No capacity</option>
              </select>
            </div>
          </div>

          {filteredRequests.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No requests match the selected filters.
            </p>
          ) : (
            <>
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <th className="py-2 pr-3">ID</th>
                      <th className="py-2 pr-3">Request</th>
                      <th className="py-2 pr-3">Priority</th>
                      <th className="py-2 pr-3">Skill</th>
                      <th className="py-2 pr-3">Effort</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRequests.map((req) => (
                      <tr key={req.id} className="align-top">
                        <td className="py-3 pr-3 font-mono text-xs text-slate-500">
                          {req.id}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-medium text-slate-900">{req.title}</div>
                          <div className="text-xs text-slate-400">
                            {formatTimestamp(req.createdAt)}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-xs font-semibold ${PRIORITY_STYLES[req.priority]}`}
                          >
                            P{req.priority}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${SKILL_STYLES[req.skill]}`}
                          >
                            {req.skill}
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-slate-700">
                          {req.effortPoints} pt{req.effortPoints > 1 ? "s" : ""}
                        </td>
                        <td className="py-3">
                          {req.assignedAgentId ? (
                            <span className="inline-block rounded-md bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800 border border-emerald-200">
                              {req.assignedAgentId} · {req.assignedAgentName}
                            </span>
                          ) : req.unassignedReason ? (
                            <span className="inline-block rounded-md bg-amber-50 px-2 py-1 font-mono text-xs text-amber-800 border border-amber-200">
                              {req.unassignedReason}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Pending</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 sm:hidden">
                {filteredRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-lg border border-slate-200 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs text-slate-500">
                          {req.id}
                        </span>
                        <h3 className="text-sm font-medium text-slate-900">
                          {req.title}
                        </h3>
                      </div>
                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 text-xs font-semibold ${PRIORITY_STYLES[req.priority]}`}
                      >
                        P{req.priority}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`rounded border px-2 py-0.5 font-medium ${SKILL_STYLES[req.skill]}`}
                      >
                        {req.skill}
                      </span>
                      <span className="text-slate-600">
                        {req.effortPoints} pt{req.effortPoints > 1 ? "s" : ""}
                      </span>
                      <span className="text-slate-400">
                        {formatTimestamp(req.createdAt)}
                      </span>
                    </div>

                    <div className="mt-2 pt-2 border-t border-slate-100">
                      {req.assignedAgentId ? (
                        <span className="inline-block rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-200">
                          Assigned: {req.assignedAgentId} · {req.assignedAgentName}
                        </span>
                      ) : req.unassignedReason ? (
                        <span className="inline-block rounded-md bg-amber-50 px-2 py-0.5 font-mono text-xs text-amber-800 border border-amber-200">
                          {req.unassignedReason}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Pending assignment</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
