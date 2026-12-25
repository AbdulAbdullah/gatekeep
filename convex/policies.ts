import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  actionTypeValidator,
  conditionValidator,
  decisionValidator,
  payloadValidator,
  policyActionTypeValidator,
} from "./schema";
import { bumpStats, loadEnabledPolicies, logAuditEvent } from "./helpers";
import { evaluatePolicies } from "./policyEngine";

export const listPolicies = query({
  args: {},
  handler: async (ctx) => {
    const policies = await ctx.db.query("policies").take(100);
    return policies.slice().sort((a, b) => a.priority - b.priority);
  },
});

export const createPolicy = mutation({
  args: {
    name: v.string(),
    description: v.string(),
    priority: v.number(),
    actionType: policyActionTypeValidator,
    condition: conditionValidator,
    decision: decisionValidator,
    undoWindowMs: v.optional(v.number()),
    source: v.optional(
      v.union(v.literal("manual"), v.literal("learned")),
    ),
    learnedFromActionId: v.optional(v.id("actions")),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const source = args.source ?? "manual";
    const id = await ctx.db.insert("policies", {
      name: args.name.trim(),
      description: args.description.trim(),
      enabled: true,
      priority: args.priority,
      actionType: args.actionType,
      condition: args.condition,
      decision: args.decision,
      undoWindowMs:
        args.decision === "undo_window"
          ? (args.undoWindowMs ?? 35_000)
          : undefined,
      source,
      learnedFromActionId: args.learnedFromActionId,
      hitCount: 0,
      createdAt: now,
    });
    if (source === "learned") {
      await bumpStats(ctx, { learnedPoliciesCount: 1 });
    }
    await logAuditEvent(ctx, {
      actionId: args.learnedFromActionId,
      policyId: id,
      eventType: source === "learned" ? "policy_learned" : "policy_created",
      actor: "human",
      summary:
        source === "learned"
          ? `Learned standing policy: ${args.name.trim()}`
          : `Created policy: ${args.name.trim()}`,
      detail: args.description.trim(),
      createdAt: now,
    });
    return id;
  },
});

export const togglePolicy = mutation({
  args: {
    policyId: v.id("policies"),
    enabled: v.boolean(),
  },
  handler: async (ctx, args) => {
    const policy = await ctx.db.get("policies", args.policyId);
    if (!policy) throw new Error("Policy not found");
    await ctx.db.patch("policies", args.policyId, { enabled: args.enabled });
    await logAuditEvent(ctx, {
      policyId: args.policyId,
      eventType: "policy_toggled",
      actor: "human",
      summary: `${args.enabled ? "Enabled" : "Paused"} policy: ${policy.name}`,
      createdAt: Date.now(),
    });
  },
});

export const deletePolicy = mutation({
  args: {
    policyId: v.id("policies"),
  },
  handler: async (ctx, args) => {
    const policy = await ctx.db.get("policies", args.policyId);
    if (!policy) return;
    await ctx.db.delete("policies", args.policyId);
    if (policy.source === "learned") {
      await bumpStats(ctx, { learnedPoliciesCount: -1 });
    }
    await logAuditEvent(ctx, {
      policyId: args.policyId,
      eventType: "policy_deleted",
      actor: "human",
      summary: `Deleted policy: ${policy.name}`,
      createdAt: Date.now(),
    });
  },
});

export const simulatePolicyCheck = query({
  args: {
    title: v.string(),
    agentName: v.string(),
    actionType: actionTypeValidator,
    targetLabel: v.string(),
    payload: payloadValidator,
    reversible: v.boolean(),
  },
  handler: async (ctx, args) => {
    const policies = await loadEnabledPolicies(ctx);
    return evaluatePolicies(args, policies);
  },
});
