import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import {
  DEFAULT_UNDO_WINDOW_MS,
  evaluatePolicies,
  formatSnapshots,
  type ActionInput,
  type PolicyDecision,
} from "./policyEngine";

export const STATS_KEY = "global";

export type StatsDelta = Partial<{
  totalSubmitted: number;
  autoExecuted: number;
  undoPending: number;
  awaitingApproval: number;
  approvedExecuted: number;
  canceled: number;
  rejected: number;
  blocked: number;
  executionFailed: number;
  learnedPoliciesCount: number;
  totalAmountProtectedUsd: number;
}>;

export async function getStatsDoc(
  ctx: QueryCtx | MutationCtx,
): Promise<Doc<"stats"> | null> {
  return await ctx.db
    .query("stats")
    .withIndex("by_key", (q) => q.eq("key", STATS_KEY))
    .first();
}

export async function ensureStatsDoc(
  ctx: MutationCtx,
): Promise<Doc<"stats">> {
  const existing = await getStatsDoc(ctx);
  if (existing) return existing;
  const id = await ctx.db.insert("stats", {
    key: STATS_KEY,
    totalSubmitted: 0,
    autoExecuted: 0,
    undoPending: 0,
    awaitingApproval: 0,
    approvedExecuted: 0,
    canceled: 0,
    rejected: 0,
    blocked: 0,
    executionFailed: 0,
    learnedPoliciesCount: 0,
    totalAmountProtectedUsd: 0,
  });
  const doc = await ctx.db.get("stats", id);
  if (!doc) throw new Error("Failed to initialize stats document");
  return doc;
}

export async function bumpStats(
  ctx: MutationCtx,
  delta: StatsDelta,
): Promise<void> {
  const current = await ensureStatsDoc(ctx);
  await ctx.db.patch("stats", current._id, {
    totalSubmitted: Math.max(
      0,
      current.totalSubmitted + (delta.totalSubmitted ?? 0),
    ),
    autoExecuted: Math.max(
      0,
      current.autoExecuted + (delta.autoExecuted ?? 0),
    ),
    undoPending: Math.max(0, current.undoPending + (delta.undoPending ?? 0)),
    awaitingApproval: Math.max(
      0,
      current.awaitingApproval + (delta.awaitingApproval ?? 0),
    ),
    approvedExecuted: Math.max(
      0,
      current.approvedExecuted + (delta.approvedExecuted ?? 0),
    ),
    canceled: Math.max(0, current.canceled + (delta.canceled ?? 0)),
    rejected: Math.max(0, current.rejected + (delta.rejected ?? 0)),
    blocked: Math.max(0, current.blocked + (delta.blocked ?? 0)),
    executionFailed: Math.max(
      0,
      current.executionFailed + (delta.executionFailed ?? 0),
    ),
    learnedPoliciesCount: Math.max(
      0,
      current.learnedPoliciesCount + (delta.learnedPoliciesCount ?? 0),
    ),
    totalAmountProtectedUsd: Math.max(
      0,
      current.totalAmountProtectedUsd + (delta.totalAmountProtectedUsd ?? 0),
    ),
  });
}

export async function logAuditEvent(
  ctx: MutationCtx,
  entry: {
    actionId?: Id<"actions">;
    policyId?: Id<"policies">;
    eventType: Doc<"auditLogs">["eventType"];
    actor: Doc<"auditLogs">["actor"];
    summary: string;
    detail?: string;
    createdAt: number;
  },
): Promise<void> {
  await ctx.db.insert("auditLogs", entry);
}

export async function loadEnabledPolicies(
  ctx: QueryCtx | MutationCtx,
): Promise<Doc<"policies">[]> {
  return await ctx.db
    .query("policies")
    .withIndex("by_enabled_priority", (q) => q.eq("enabled", true))
    .take(100);
}

export async function enqueueAction(
  ctx: MutationCtx,
  input: ActionInput,
): Promise<{
  actionId: Id<"actions">;
  decision: PolicyDecision;
  status: Doc<"actions">["status"];
  matchedPolicyName?: string;
  undoExpiresAt?: number;
}> {
  const now = Date.now();
  const policies = await loadEnabledPolicies(ctx);
  const evaluation = evaluatePolicies(input, policies);
  const snapshots = formatSnapshots(input);

  let status: Doc<"actions">["status"];
  let undoExpiresAt: number | undefined;
  let resolvedAt: number | undefined;

  switch (evaluation.decision) {
    case "auto_allow":
      status = "auto_executed";
      resolvedAt = now;
      break;
    case "undo_window":
      status = "undo_pending";
      undoExpiresAt = now + (evaluation.undoWindowMs ?? DEFAULT_UNDO_WINDOW_MS);
      break;
    case "require_approval":
      status = "awaiting_approval";
      break;
    case "block":
      status = "blocked";
      resolvedAt = now;
      break;
  }

  const actionId = await ctx.db.insert("actions", {
    title: input.title,
    agentName: input.agentName,
    actionType: input.actionType,
    targetLabel: input.targetLabel,
    payload: input.payload,
    beforeSnapshot: snapshots.beforeSnapshot,
    afterSnapshot: snapshots.afterSnapshot,
    diffSummary: snapshots.diffSummary,
    reversible: input.reversible,
    riskLevel: evaluation.riskLevel,
    estimatedCostUsd: evaluation.estimatedCostUsd,
    status,
    matchedPolicyId: evaluation.matchedPolicyId,
    matchedPolicyName: evaluation.matchedPolicyName,
    decisionReason: evaluation.decisionReason,
    undoExpiresAt,
    editedByHuman: false,
    resolvedAt,
    createdAt: now,
  });

  if (evaluation.matchedPolicyId) {
    const matched = await ctx.db.get("policies", evaluation.matchedPolicyId);
    if (matched) {
      await ctx.db.patch("policies", matched._id, {
        hitCount: matched.hitCount + 1,
      });
    }
  }

  if (evaluation.decision === "undo_window") {
    const delayMs = evaluation.undoWindowMs ?? DEFAULT_UNDO_WINDOW_MS;
    const scheduledFnId = await ctx.scheduler.runAfter(
      delayMs,
      internal.actions.finalizeUndoAction,
      { actionId },
    );
    await ctx.db.patch("actions", actionId, { scheduledFnId });
  }

  const statsDelta: StatsDelta = {
    totalSubmitted: 1,
  };
  if (status === "auto_executed") statsDelta.autoExecuted = 1;
  if (status === "undo_pending") statsDelta.undoPending = 1;
  if (status === "awaiting_approval") statsDelta.awaitingApproval = 1;
  if (status === "blocked") {
    statsDelta.blocked = 1;
    statsDelta.totalAmountProtectedUsd = evaluation.estimatedCostUsd;
  }
  await bumpStats(ctx, statsDelta);

  await logAuditEvent(ctx, {
    actionId,
    policyId: evaluation.matchedPolicyId,
    eventType: "action_submitted",
    actor: "agent",
    summary: `${input.agentName} proposed: ${input.title}`,
    detail: evaluation.decisionReason,
    createdAt: now,
  });

  const outcomeEvent: Doc<"auditLogs">["eventType"] =
    status === "auto_executed"
      ? "auto_executed"
      : status === "undo_pending"
        ? "undo_scheduled"
        : status === "blocked"
          ? "action_blocked"
          : "action_submitted";

  if (outcomeEvent !== "action_submitted") {
    await logAuditEvent(ctx, {
      actionId,
      policyId: evaluation.matchedPolicyId,
      eventType: outcomeEvent,
      actor: "policy_engine",
      summary:
        status === "auto_executed"
          ? `Auto-executed silently: ${snapshots.diffSummary}`
          : status === "undo_pending"
            ? `Queued with ${Math.round((evaluation.undoWindowMs ?? DEFAULT_UNDO_WINDOW_MS) / 1000)}s undo window`
            : `Blocked automatically: ${snapshots.diffSummary}`,
      detail: evaluation.decisionReason,
      createdAt: now,
    });
  }

  return {
    actionId,
    decision: evaluation.decision,
    status,
    matchedPolicyName: evaluation.matchedPolicyName,
    undoExpiresAt,
  };
}
