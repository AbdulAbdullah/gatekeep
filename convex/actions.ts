import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import {
  actionTypeValidator,
  payloadValidator,
} from "./schema";
import {
  bumpStats,
  enqueueAction,
  getStatsDoc,
  logAuditEvent,
} from "./helpers";
import {
  formatSnapshots,
  suggestPolicyFromFeedback,
} from "./policyEngine";
import { DEMO_BATCH } from "./seed";

export const submitAction = mutation({
  args: {
    title: v.string(),
    agentName: v.string(),
    actionType: actionTypeValidator,
    targetLabel: v.string(),
    payload: payloadValidator,
    reversible: v.boolean(),
    beforeSnapshot: v.optional(v.string()),
    afterSnapshot: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await enqueueAction(ctx, args);
  },
});

export const submitActionInternal = internalMutation({
  args: {
    title: v.string(),
    agentName: v.string(),
    actionType: actionTypeValidator,
    targetLabel: v.string(),
    payload: payloadValidator,
    reversible: v.boolean(),
    beforeSnapshot: v.optional(v.string()),
    afterSnapshot: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await enqueueAction(ctx, args);
  },
});

export const runDemoBatch = mutation({
  args: {},
  handler: async (ctx) => {
    const results = [];
    for (const item of DEMO_BATCH) {
      results.push(await enqueueAction(ctx, item));
    }
    return results;
  },
});

export const cancelUndoAction = mutation({
  args: {
    actionId: v.id("actions"),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const action = await ctx.db.get("actions", args.actionId);
    if (!action) throw new Error("Action not found");
    if (action.status !== "undo_pending") {
      return { canceled: false, status: action.status, suggestedPolicy: null };
    }
    if (action.scheduledFnId) {
      await ctx.scheduler.cancel(action.scheduledFnId);
    }
    const now = Date.now();
    await ctx.db.patch("actions", args.actionId, {
      status: "canceled",
      reviewerNote: args.reason ?? "Canceled during undo window",
      resolvedAt: now,
    });
    await bumpStats(ctx, {
      undoPending: -1,
      canceled: 1,
      totalAmountProtectedUsd: action.estimatedCostUsd,
    });
    await logAuditEvent(ctx, {
      actionId: args.actionId,
      eventType: "undo_canceled",
      actor: "human",
      summary: `Canceled before execution: ${action.diffSummary}`,
      detail: args.reason,
      createdAt: now,
    });
    const suggestedPolicy = suggestPolicyFromFeedback({
      actionType: action.actionType,
      targetLabel: action.targetLabel,
      payload: action.payload,
      feedbackKind: "cancel",
      reason: args.reason,
    });
    return { canceled: true, status: "canceled" as const, suggestedPolicy };
  },
});

export const executeUndoNow = mutation({
  args: {
    actionId: v.id("actions"),
  },
  handler: async (ctx, args) => {
    const action = await ctx.db.get("actions", args.actionId);
    if (!action) throw new Error("Action not found");
    if (action.status !== "undo_pending") {
      return { executed: false, status: action.status };
    }
    if (action.scheduledFnId) {
      await ctx.scheduler.cancel(action.scheduledFnId);
    }
    const now = Date.now();
    await ctx.db.patch("actions", args.actionId, {
      status: "approved_executed",
      reviewerNote: "Released early by human",
      resolvedAt: now,
    });
    await bumpStats(ctx, {
      undoPending: -1,
      approvedExecuted: 1,
    });
    await logAuditEvent(ctx, {
      actionId: args.actionId,
      eventType: "undo_executed",
      actor: "human",
      summary: `Released immediately: ${action.diffSummary}`,
      createdAt: now,
    });
    return { executed: true, status: "approved_executed" as const };
  },
});

export const finalizeUndoAction = internalMutation({
  args: {
    actionId: v.id("actions"),
  },
  handler: async (ctx, args) => {
    const action = await ctx.db.get("actions", args.actionId);
    if (!action || action.status !== "undo_pending") {
      return;
    }
    const now = Date.now();
    await ctx.db.patch("actions", args.actionId, {
      status: "approved_executed",
      resolvedAt: now,
    });
    await bumpStats(ctx, {
      undoPending: -1,
      approvedExecuted: 1,
    });
    await logAuditEvent(ctx, {
      actionId: args.actionId,
      eventType: "undo_executed",
      actor: "scheduler",
      summary: `Undo window elapsed — committed: ${action.diffSummary}`,
      createdAt: now,
    });
  },
});

export const approveAction = mutation({
  args: {
    actionId: v.id("actions"),
    editedPayload: v.optional(payloadValidator),
    reviewerNote: v.optional(v.string()),
    simulateFailure: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const action = await ctx.db.get("actions", args.actionId);
    if (!action) throw new Error("Action not found");
    if (action.status !== "awaiting_approval") {
      return {
        approved: false,
        status: action.status,
        suggestedPolicy: null,
        errorMessage: undefined,
      };
    }

    const now = Date.now();
    const nextPayload = args.editedPayload ?? action.payload;
    const editedByHuman =
      args.editedPayload !== undefined &&
      JSON.stringify(args.editedPayload) !== JSON.stringify(action.payload);

    const snapshots = editedByHuman
      ? formatSnapshots({
          title: action.title,
          agentName: action.agentName,
          actionType: action.actionType,
          targetLabel: action.targetLabel,
          payload: nextPayload,
          reversible: action.reversible,
        })
      : {
          beforeSnapshot: action.beforeSnapshot,
          afterSnapshot: action.afterSnapshot,
          diffSummary: action.diffSummary,
        };

    if (args.simulateFailure) {
      const errorMessage = `Downstream connector timeout while executing "${snapshots.diffSummary}"`;
      await ctx.db.patch("actions", args.actionId, {
        status: "execution_failed",
        payload: nextPayload,
        originalPayload: editedByHuman ? action.payload : action.originalPayload,
        editedByHuman,
        beforeSnapshot: snapshots.beforeSnapshot,
        afterSnapshot: snapshots.afterSnapshot,
        diffSummary: snapshots.diffSummary,
        reviewerNote: args.reviewerNote,
        executionError: errorMessage,
        resolvedAt: now,
      });
      await bumpStats(ctx, {
        awaitingApproval: -1,
        executionFailed: 1,
      });
      await logAuditEvent(ctx, {
        actionId: args.actionId,
        eventType: "execution_failed",
        actor: "human",
        summary: `Execution failed: ${snapshots.diffSummary}`,
        detail: errorMessage,
        createdAt: now,
      });
      return {
        approved: false,
        status: "execution_failed" as const,
        suggestedPolicy: null,
        errorMessage,
      };
    }

    await ctx.db.patch("actions", args.actionId, {
      status: "approved_executed",
      payload: nextPayload,
      originalPayload: editedByHuman ? action.payload : action.originalPayload,
      editedByHuman,
      beforeSnapshot: snapshots.beforeSnapshot,
      afterSnapshot: snapshots.afterSnapshot,
      diffSummary: snapshots.diffSummary,
      reviewerNote: args.reviewerNote,
      resolvedAt: now,
    });

    const amountSaved =
      editedByHuman &&
      action.payload.amount !== undefined &&
      nextPayload.amount !== undefined &&
      action.payload.amount > nextPayload.amount
        ? action.payload.amount - nextPayload.amount
        : 0;

    await bumpStats(ctx, {
      awaitingApproval: -1,
      approvedExecuted: 1,
      totalAmountProtectedUsd: amountSaved,
    });

    await logAuditEvent(ctx, {
      actionId: args.actionId,
      eventType: editedByHuman ? "action_edited" : "action_approved",
      actor: "human",
      summary: editedByHuman
        ? `Edited & approved: ${snapshots.diffSummary}`
        : `Approved: ${snapshots.diffSummary}`,
      detail: args.reviewerNote,
      createdAt: now,
    });

    const suggestedPolicy = editedByHuman
      ? suggestPolicyFromFeedback({
          actionType: action.actionType,
          targetLabel: action.targetLabel,
          payload: nextPayload,
          originalPayload: action.payload,
          feedbackKind: "edit",
          reason: args.reviewerNote,
        })
      : null;

    return {
      approved: true,
      status: "approved_executed" as const,
      suggestedPolicy,
      errorMessage: undefined,
    };
  },
});

export const rejectAction = mutation({
  args: {
    actionId: v.id("actions"),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const action = await ctx.db.get("actions", args.actionId);
    if (!action) throw new Error("Action not found");
    if (action.status !== "awaiting_approval") {
      return { rejected: false, status: action.status, suggestedPolicy: null };
    }
    const cleanReason = args.reason.trim() || "Rejected by reviewer";
    const now = Date.now();
    await ctx.db.patch("actions", args.actionId, {
      status: "rejected",
      reviewerNote: cleanReason,
      resolvedAt: now,
    });
    await bumpStats(ctx, {
      awaitingApproval: -1,
      rejected: 1,
      totalAmountProtectedUsd: action.estimatedCostUsd,
    });
    await logAuditEvent(ctx, {
      actionId: args.actionId,
      eventType: "action_rejected",
      actor: "human",
      summary: `Rejected: ${action.diffSummary}`,
      detail: cleanReason,
      createdAt: now,
    });
    const suggestedPolicy = suggestPolicyFromFeedback({
      actionType: action.actionType,
      targetLabel: action.targetLabel,
      payload: action.payload,
      feedbackKind: "reject",
      reason: cleanReason,
    });
    return { rejected: true, status: "rejected" as const, suggestedPolicy };
  },
});

export const listQueue = query({
  args: {},
  handler: async (ctx) => {
    const [undoPending, awaitingApproval] = await Promise.all([
      ctx.db
        .query("actions")
        .withIndex("by_status", (q) => q.eq("status", "undo_pending"))
        .order("desc")
        .take(30),
      ctx.db
        .query("actions")
        .withIndex("by_status", (q) => q.eq("status", "awaiting_approval"))
        .order("desc")
        .take(30),
    ]);
    return { undoPending, awaitingApproval };
  },
});

export const listHistory = query({
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(args.limit ?? 40, 1), 100);
    const recent = await ctx.db.query("actions").order("desc").take(limit);
    return recent.filter(
      (item) =>
        item.status !== "undo_pending" && item.status !== "awaiting_approval",
    );
  },
});

export const listAuditLogs = query({
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(args.limit ?? 50, 1), 100);
    return await ctx.db.query("auditLogs").order("desc").take(limit);
  },
});

export const getStats = query({
  args: {},
  handler: async (ctx) => {
    const stats = await getStatsDoc(ctx);
    return (
      stats ?? {
        key: "global",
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
      }
    );
  },
});
