import { describe, expect, it } from "vitest";
import {
  evaluatePolicies,
  formatSnapshots,
  suggestPolicyFromFeedback,
  type PolicyCandidate,
} from "./policyEngine";

const samplePolicies: PolicyCandidate<string>[] = [
  {
    _id: "p1",
    name: "Auto-allow small refunds",
    description: "Refunds <= $50",
    enabled: true,
    priority: 10,
    actionType: "refund",
    condition: { kind: "amount_lte", value: 50 },
    decision: "auto_allow",
  },
  {
    _id: "p2",
    name: "Hold large refunds",
    description: "Refunds > $50",
    enabled: true,
    priority: 20,
    actionType: "refund",
    condition: { kind: "amount_gt", value: 50 },
    decision: "require_approval",
  },
  {
    _id: "p3",
    name: "Undo window on standard emails",
    description: "35s grace window",
    enabled: true,
    priority: 30,
    actionType: "email",
    condition: { kind: "recipient_tier_eq", value: "standard" },
    decision: "undo_window",
    undoWindowMs: 35_000,
  },
];

describe("policyEngine", () => {
  it("auto-allows low-value refunds", () => {
    const result = evaluatePolicies(
      {
        title: "Small refund",
        agentName: "BillingBot",
        actionType: "refund",
        targetLabel: "Order #1",
        payload: { amount: 35, currency: "USD" },
        reversible: false,
      },
      samplePolicies,
    );
    expect(result.decision).toBe("auto_allow");
    expect(result.matchedPolicyName).toBe("Auto-allow small refunds");
  });

  it("holds high-value refunds for approval", () => {
    const result = evaluatePolicies(
      {
        title: "Large refund",
        agentName: "BillingBot",
        actionType: "refund",
        targetLabel: "Order #2",
        payload: { amount: 240, currency: "USD" },
        reversible: false,
      },
      samplePolicies,
    );
    expect(result.decision).toBe("require_approval");
    expect(result.riskLevel).toBe("high");
    expect(result.estimatedCostUsd).toBe(240);
  });

  it("assigns undo_window to reversible standard emails", () => {
    const result = evaluatePolicies(
      {
        title: "ETA update",
        agentName: "CareBot",
        actionType: "email",
        targetLabel: "Customer #2847",
        payload: {
          recipient: "Customer #2847",
          recipientTier: "standard",
          subject: "Update",
          body: "On the way",
        },
        reversible: true,
      },
      samplePolicies,
    );
    expect(result.decision).toBe("undo_window");
    expect(result.undoWindowMs).toBe(35_000);
  });

  it("falls back safely based on reversibility when no rule matches", () => {
    const reversible = evaluatePolicies(
      {
        title: "Internal note",
        agentName: "NoteBot",
        actionType: "note",
        targetLabel: "Ticket #1",
        payload: { body: "Check later" },
        reversible: true,
      },
      [],
    );
    expect(reversible.decision).toBe("undo_window");

    const irreversible = evaluatePolicies(
      {
        title: "Bulk delete",
        agentName: "OpsBot",
        actionType: "bulk_update",
        targetLabel: "orders",
        payload: { recordCount: 25 },
        reversible: false,
      },
      [],
    );
    expect(irreversible.decision).toBe("require_approval");
  });

  it("suggests deterministic blocking rule after rejecting a discount", () => {
    const suggestion = suggestPolicyFromFeedback({
      actionType: "discount",
      targetLabel: "Account #12",
      payload: { discountPct: 22 },
      feedbackKind: "reject",
      reason: "Too high for renewal",
    });
    expect(suggestion.decision).toBe("block");
    expect(suggestion.condition).toEqual({ kind: "discount_gt", value: 17 });
  });

  it("formats readable before/after diffs", () => {
    const diff = formatSnapshots({
      title: "Refund",
      agentName: "Bot",
      actionType: "refund",
      targetLabel: "Order #99",
      payload: { amount: 120, currency: "USD" },
      reversible: false,
    });
    expect(diff.beforeSnapshot).toContain("0.00 USD");
    expect(diff.afterSnapshot).toContain("120.00 USD");
  });
});
