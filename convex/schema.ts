import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const actionTypeValidator = v.union(
  v.literal("refund"),
  v.literal("discount"),
  v.literal("email"),
  v.literal("bulk_update"),
  v.literal("note"),
);

export const policyActionTypeValidator = v.union(
  actionTypeValidator,
  v.literal("*"),
);

export const decisionValidator = v.union(
  v.literal("auto_allow"),
  v.literal("undo_window"),
  v.literal("require_approval"),
  v.literal("block"),
);

export const conditionValidator = v.union(
  v.object({ kind: v.literal("always") }),
  v.object({ kind: v.literal("amount_gt"), value: v.number() }),
  v.object({ kind: v.literal("amount_lte"), value: v.number() }),
  v.object({ kind: v.literal("discount_gt"), value: v.number() }),
  v.object({ kind: v.literal("record_count_gt"), value: v.number() }),
  v.object({
    kind: v.literal("recipient_tier_eq"),
    value: v.union(v.literal("vip"), v.literal("standard")),
  }),
  v.object({ kind: v.literal("irreversible_eq"), value: v.boolean() }),
);

export const payloadValidator = v.object({
  amount: v.optional(v.number()),
  currency: v.optional(v.string()),
  discountPct: v.optional(v.number()),
  recordCount: v.optional(v.number()),
  recipient: v.optional(v.string()),
  recipientTier: v.optional(
    v.union(v.literal("vip"), v.literal("standard")),
  ),
  subject: v.optional(v.string()),
  body: v.optional(v.string()),
});

export const actionStatusValidator = v.union(
  v.literal("auto_executed"),
  v.literal("undo_pending"),
  v.literal("awaiting_approval"),
  v.literal("approved_executed"),
  v.literal("canceled"),
  v.literal("rejected"),
  v.literal("blocked"),
  v.literal("execution_failed"),
);

export const riskLevelValidator = v.union(
  v.literal("low"),
  v.literal("medium"),
  v.literal("high"),
);

export const auditEventTypeValidator = v.union(
  v.literal("action_submitted"),
  v.literal("auto_executed"),
  v.literal("undo_scheduled"),
  v.literal("undo_canceled"),
  v.literal("undo_executed"),
  v.literal("action_approved"),
  v.literal("action_edited"),
  v.literal("action_rejected"),
  v.literal("action_blocked"),
  v.literal("execution_failed"),
  v.literal("policy_created"),
  v.literal("policy_learned"),
  v.literal("policy_toggled"),
  v.literal("policy_deleted"),
);

export default defineSchema({
  policies: defineTable({
    name: v.string(),
    description: v.string(),
    enabled: v.boolean(),
    priority: v.number(),
    actionType: policyActionTypeValidator,
    condition: conditionValidator,
    decision: decisionValidator,
    undoWindowMs: v.optional(v.number()),
    source: v.union(
      v.literal("seed"),
      v.literal("manual"),
      v.literal("learned"),
    ),
    learnedFromActionId: v.optional(v.id("actions")),
    hitCount: v.number(),
    createdAt: v.number(),
  }).index("by_enabled_priority", ["enabled", "priority"]),

  actions: defineTable({
    title: v.string(),
    agentName: v.string(),
    actionType: actionTypeValidator,
    targetLabel: v.string(),
    payload: payloadValidator,
    originalPayload: v.optional(payloadValidator),
    beforeSnapshot: v.string(),
    afterSnapshot: v.string(),
    diffSummary: v.string(),
    reversible: v.boolean(),
    riskLevel: riskLevelValidator,
    estimatedCostUsd: v.number(),
    status: actionStatusValidator,
    matchedPolicyId: v.optional(v.id("policies")),
    matchedPolicyName: v.optional(v.string()),
    decisionReason: v.string(),
    undoExpiresAt: v.optional(v.number()),
    scheduledFnId: v.optional(v.id("_scheduled_functions")),
    reviewerNote: v.optional(v.string()),
    editedByHuman: v.boolean(),
    executionError: v.optional(v.string()),
    resolvedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_status", ["status"])
    .index("by_actionType", ["actionType"]),

  auditLogs: defineTable({
    actionId: v.optional(v.id("actions")),
    policyId: v.optional(v.id("policies")),
    eventType: auditEventTypeValidator,
    actor: v.union(
      v.literal("agent"),
      v.literal("policy_engine"),
      v.literal("scheduler"),
      v.literal("human"),
    ),
    summary: v.string(),
    detail: v.optional(v.string()),
    createdAt: v.number(),
  }),

  stats: defineTable({
    key: v.string(),
    totalSubmitted: v.number(),
    autoExecuted: v.number(),
    undoPending: v.number(),
    awaitingApproval: v.number(),
    approvedExecuted: v.number(),
    canceled: v.number(),
    rejected: v.number(),
    blocked: v.number(),
    executionFailed: v.number(),
    learnedPoliciesCount: v.number(),
    totalAmountProtectedUsd: v.number(),
  }).index("by_key", ["key"]),
});
