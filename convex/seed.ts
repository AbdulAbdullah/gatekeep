import { mutation } from "./_generated/server";
import { ensureStatsDoc, logAuditEvent } from "./helpers";
import type { ActionInput, PolicyCondition, PolicyDecision, PolicyActionType } from "./policyEngine";

const STARTER_POLICIES: Array<{
  name: string;
  description: string;
  priority: number;
  actionType: PolicyActionType;
  condition: PolicyCondition;
  decision: PolicyDecision;
  undoWindowMs?: number;
}> = [
  {
    name: "Auto-allow internal notes",
    description: "Low-risk internal ticket notes never interrupt a human.",
    priority: 10,
    actionType: "note",
    condition: { kind: "always" },
    decision: "auto_allow",
  },
  {
    name: "Auto-allow small refunds (<= $50)",
    description: "Routine goodwill refunds at or below $50 clear silently.",
    priority: 20,
    actionType: "refund",
    condition: { kind: "amount_lte", value: 50 },
    decision: "auto_allow",
  },
  {
    name: "Hold large refunds (> $50)",
    description: "Require explicit sign-off with diff & inline edit above $50.",
    priority: 30,
    actionType: "refund",
    condition: { kind: "amount_gt", value: 50 },
    decision: "require_approval",
  },
  {
    name: "Hold high discounts (> 15%)",
    description: "Margin-sensitive discounts above 15% must be reviewed.",
    priority: 40,
    actionType: "discount",
    condition: { kind: "discount_gt", value: 15 },
    decision: "require_approval",
  },
  {
    name: "Hold bulk updates (> 10 records)",
    description: "Large batch database changes stop before mutating live data.",
    priority: 50,
    actionType: "bulk_update",
    condition: { kind: "record_count_gt", value: 10 },
    decision: "require_approval",
  },
  {
    name: "Undo window on standard emails",
    description: "Reversible outbound updates run after a 35s cancelable grace period.",
    priority: 60,
    actionType: "email",
    condition: { kind: "recipient_tier_eq", value: "standard" },
    decision: "undo_window",
    undoWindowMs: 35_000,
  },
  {
    name: "Hold VIP customer emails",
    description: "Outbound messages to VIP accounts wait for human sign-off.",
    priority: 70,
    actionType: "email",
    condition: { kind: "recipient_tier_eq", value: "vip" },
    decision: "require_approval",
  },
];

export const DEMO_BATCH: ActionInput[] = [
  {
    title: "Tag delayed shipment investigation on Ticket #8821",
    agentName: "SupportBot-04",
    actionType: "note",
    targetLabel: "Ticket #8821",
    payload: {
      body: "Carrier scan paused 18h in hub; escalated to shipping monitor.",
    },
    reversible: true,
  },
  {
    title: "Issue $35 goodwill refund for late delivery",
    agentName: "BillingAgent-02",
    actionType: "refund",
    targetLabel: "Order #ORD-4102",
    payload: {
      amount: 35,
      currency: "USD",
      recipient: "Customer #1194",
      recipientTier: "standard",
    },
    reversible: false,
  },
  {
    title: "Send replacement shipping ETA update",
    agentName: "CareWriter-01",
    actionType: "email",
    targetLabel: "Customer #2847",
    payload: {
      recipient: "Customer #2847",
      recipientTier: "standard",
      subject: "Your replacement order ships tomorrow",
      body: "Hi there — we shipped a priority replacement under tracking #TRK-9041. Reply if you need changes.",
    },
    reversible: true,
  },
  {
    title: "Approve $240 VIP refund for damaged bundle",
    agentName: "BillingAgent-02",
    actionType: "refund",
    targetLabel: "Order #ORD-9914",
    payload: {
      amount: 240,
      currency: "USD",
      recipient: "VIP Account #4082",
      recipientTier: "vip",
    },
    reversible: false,
  },
  {
    title: "Apply 22% annual renewal discount",
    agentName: "RetentionAgent-03",
    actionType: "discount",
    targetLabel: "Account #ENT-771",
    payload: {
      discountPct: 22,
      amount: 264,
      currency: "USD",
      recipient: "VIP Account #771",
      recipientTier: "vip",
    },
    reversible: true,
  },
  {
    title: "Bulk-close 42 stale RMA records",
    agentName: "OpsSweeper-01",
    actionType: "bulk_update",
    targetLabel: "rma_cases (open > 60d)",
    payload: {
      recordCount: 42,
    },
    reversible: false,
  },
];

export const seedDefaults = mutation({
  args: {},
  handler: async (ctx) => {
    await ensureStatsDoc(ctx);
    const existing = await ctx.db.query("policies").take(1);
    if (existing.length > 0) {
      return { seeded: false };
    }
    const now = Date.now();
    for (const policy of STARTER_POLICIES) {
      const id = await ctx.db.insert("policies", {
        ...policy,
        enabled: true,
        source: "seed",
        hitCount: 0,
        createdAt: now,
      });
      await logAuditEvent(ctx, {
        policyId: id,
        eventType: "policy_created",
        actor: "human",
        summary: `Starter policy loaded: ${policy.name}`,
        detail: policy.description,
        createdAt: now,
      });
    }
    return { seeded: true, count: STARTER_POLICIES.length };
  },
});
