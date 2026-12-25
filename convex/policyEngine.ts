export type ActionType =
  | "refund"
  | "discount"
  | "email"
  | "bulk_update"
  | "note";

export type PolicyActionType = ActionType | "*";

export type PolicyDecision =
  | "auto_allow"
  | "undo_window"
  | "require_approval"
  | "block";

export type RiskLevel = "low" | "medium" | "high";

export type PolicyCondition =
  | { kind: "always" }
  | { kind: "amount_gt"; value: number }
  | { kind: "amount_lte"; value: number }
  | { kind: "discount_gt"; value: number }
  | { kind: "record_count_gt"; value: number }
  | { kind: "recipient_tier_eq"; value: "vip" | "standard" }
  | { kind: "irreversible_eq"; value: boolean };

export interface ActionPayload {
  amount?: number;
  currency?: string;
  discountPct?: number;
  recordCount?: number;
  recipient?: string;
  recipientTier?: "vip" | "standard";
  subject?: string;
  body?: string;
}

export interface PolicyCandidate<IdT = string> {
  _id: IdT;
  name: string;
  description: string;
  enabled: boolean;
  priority: number;
  actionType: PolicyActionType;
  condition: PolicyCondition;
  decision: PolicyDecision;
  undoWindowMs?: number;
}

export interface ActionInput {
  title: string;
  agentName: string;
  actionType: ActionType;
  targetLabel: string;
  payload: ActionPayload;
  reversible: boolean;
  beforeSnapshot?: string;
  afterSnapshot?: string;
}

export interface EvaluationResult<IdT = string> {
  decision: PolicyDecision;
  undoWindowMs?: number;
  matchedPolicyId?: IdT;
  matchedPolicyName?: string;
  decisionReason: string;
  riskLevel: RiskLevel;
  estimatedCostUsd: number;
}

export interface SuggestedPolicy {
  name: string;
  description: string;
  actionType: PolicyActionType;
  condition: PolicyCondition;
  decision: PolicyDecision;
  undoWindowMs?: number;
  priority: number;
}

export const DEFAULT_UNDO_WINDOW_MS = 35_000;

export function matchesCondition(
  condition: PolicyCondition,
  input: ActionInput,
): boolean {
  switch (condition.kind) {
    case "always":
      return true;
    case "amount_gt":
      return (input.payload.amount ?? 0) > condition.value;
    case "amount_lte":
      return (
        input.payload.amount !== undefined &&
        input.payload.amount <= condition.value
      );
    case "discount_gt":
      return (input.payload.discountPct ?? 0) > condition.value;
    case "record_count_gt":
      return (input.payload.recordCount ?? 0) > condition.value;
    case "recipient_tier_eq":
      return input.payload.recipientTier === condition.value;
    case "irreversible_eq":
      return !input.reversible === condition.value;
  }
}

export function estimateBlastRadius(input: ActionInput): {
  riskLevel: RiskLevel;
  estimatedCostUsd: number;
} {
  if (input.actionType === "refund") {
    const amount = Math.max(0, input.payload.amount ?? 0);
    return {
      riskLevel: amount > 50 || !input.reversible ? "high" : "medium",
      estimatedCostUsd: amount,
    };
  }
  if (input.actionType === "discount") {
    const pct = Math.max(0, input.payload.discountPct ?? 0);
    const est = input.payload.amount ?? Math.round(pct * 12);
    return {
      riskLevel: pct > 15 ? "high" : pct > 5 ? "medium" : "low",
      estimatedCostUsd: est,
    };
  }
  if (input.actionType === "bulk_update") {
    const count = Math.max(0, input.payload.recordCount ?? 0);
    return {
      riskLevel: count > 10 || !input.reversible ? "high" : "medium",
      estimatedCostUsd: count * 2,
    };
  }
  if (input.actionType === "email") {
    const isVip = input.payload.recipientTier === "vip";
    return {
      riskLevel: isVip ? "high" : "medium",
      estimatedCostUsd: 0,
    };
  }
  return {
    riskLevel: "low",
    estimatedCostUsd: 0,
  };
}

export function evaluatePolicies<IdT = string>(
  input: ActionInput,
  policies: PolicyCandidate<IdT>[],
): EvaluationResult<IdT> {
  const { riskLevel, estimatedCostUsd } = estimateBlastRadius(input);
  const sorted = policies
    .filter((policy) => policy.enabled)
    .slice()
    .sort((a, b) => a.priority - b.priority);

  for (const policy of sorted) {
    const typeMatches =
      policy.actionType === "*" || policy.actionType === input.actionType;
    if (!typeMatches) continue;
    if (matchesCondition(policy.condition, input)) {
      return {
        decision: policy.decision,
        undoWindowMs:
          policy.decision === "undo_window"
            ? (policy.undoWindowMs ?? DEFAULT_UNDO_WINDOW_MS)
            : undefined,
        matchedPolicyId: policy._id,
        matchedPolicyName: policy.name,
        decisionReason: `Matched "${policy.name}": ${policy.description}`,
        riskLevel,
        estimatedCostUsd,
      };
    }
  }

  if (input.reversible) {
    return {
      decision: "undo_window",
      undoWindowMs: DEFAULT_UNDO_WINDOW_MS,
      decisionReason:
        "No explicit policy matched; reversible actions default to a cancelable undo window.",
      riskLevel,
      estimatedCostUsd,
    };
  }

  return {
    decision: "require_approval",
    decisionReason:
      "No explicit policy matched; irreversible actions hard-block for human sign-off.",
    riskLevel: "high",
    estimatedCostUsd,
  };
}

export function formatSnapshots(input: ActionInput): {
  beforeSnapshot: string;
  afterSnapshot: string;
  diffSummary: string;
} {
  const currency = input.payload.currency ?? "USD";
  if (input.beforeSnapshot && input.afterSnapshot) {
    return {
      beforeSnapshot: input.beforeSnapshot,
      afterSnapshot: input.afterSnapshot,
      diffSummary: `${input.actionType} on ${input.targetLabel}`,
    };
  }

  switch (input.actionType) {
    case "refund": {
      const amount = (input.payload.amount ?? 0).toFixed(2);
      return {
        beforeSnapshot: `${input.targetLabel}\nstatus: settled\nrefunded: 0.00 ${currency}`,
        afterSnapshot: `${input.targetLabel}\nstatus: refunded\nrefunded: ${amount} ${currency}`,
        diffSummary: `Refund ${amount} ${currency} to ${input.targetLabel}`,
      };
    }
    case "discount": {
      const pct = input.payload.discountPct ?? 0;
      return {
        beforeSnapshot: `${input.targetLabel}\nplan_discount: 0%`,
        afterSnapshot: `${input.targetLabel}\nplan_discount: ${pct}%`,
        diffSummary: `Apply ${pct}% discount to ${input.targetLabel}`,
      };
    }
    case "email": {
      const subject = input.payload.subject ?? "(no subject)";
      const recipient = input.payload.recipient ?? input.targetLabel;
      const tier = input.payload.recipientTier ?? "standard";
      const body = input.payload.body ?? "";
      return {
        beforeSnapshot: `outbox: idle\nto: ${recipient} (${tier})`,
        afterSnapshot: `outbox: send\nto: ${recipient} (${tier})\nsubject: ${subject}\n---\n${body}`,
        diffSummary: `Send email "${subject}" to ${recipient} (${tier})`,
      };
    }
    case "bulk_update": {
      const count = input.payload.recordCount ?? 0;
      return {
        beforeSnapshot: `target: ${input.targetLabel}\nmatched_records: ${count}\nstate: unchanged`,
        afterSnapshot: `target: ${input.targetLabel}\nmatched_records: ${count}\nstate: batch_updated`,
        diffSummary: `Update ${count} records in ${input.targetLabel}`,
      };
    }
    case "note": {
      return {
        beforeSnapshot: `ticket: ${input.targetLabel}\ninternal_note: (none)`,
        afterSnapshot: `ticket: ${input.targetLabel}\ninternal_note: ${input.payload.body ?? input.title}`,
        diffSummary: `Add internal note on ${input.targetLabel}`,
      };
    }
  }
}

export function suggestPolicyFromFeedback(params: {
  actionType: ActionType;
  targetLabel: string;
  payload: ActionPayload;
  originalPayload?: ActionPayload;
  feedbackKind: "reject" | "edit" | "cancel";
  reason?: string;
}): SuggestedPolicy {
  const { actionType, payload, originalPayload, feedbackKind, reason } = params;
  const suffix = reason ? ` (${reason})` : "";

  if (actionType === "refund") {
    if (feedbackKind === "edit" && payload.amount !== undefined) {
      const threshold = payload.amount;
      return {
        name: `Auto-hold refunds > $${threshold}`,
        description: `Learned after capping a refund at $${threshold}${suffix}`,
        actionType: "refund",
        condition: { kind: "amount_gt", value: threshold },
        decision: "require_approval",
        priority: 15,
      };
    }
    const orig = originalPayload?.amount ?? payload.amount ?? 100;
    const cap = Math.max(25, Math.floor(orig / 2));
    return {
      name: `Block refunds > $${cap}`,
      description: `Learned from ${feedbackKind} on $${orig} refund${suffix}`,
      actionType: "refund",
      condition: { kind: "amount_gt", value: cap },
      decision: "block",
      priority: 12,
    };
  }

  if (actionType === "discount") {
    const pct =
      feedbackKind === "edit" && payload.discountPct !== undefined
        ? payload.discountPct
        : Math.max(10, (payload.discountPct ?? 20) - 5);
    return {
      name: `Block discounts > ${pct}%`,
      description: `Learned from ${feedbackKind} on discount offer${suffix}`,
      actionType: "discount",
      condition: { kind: "discount_gt", value: pct },
      decision: "block",
      priority: 12,
    };
  }

  if (actionType === "bulk_update") {
    const limit = Math.min(10, Math.max(1, (payload.recordCount ?? 20) - 5));
    return {
      name: `Block bulk updates > ${limit} rows`,
      description: `Learned from ${feedbackKind} on batch write${suffix}`,
      actionType: "bulk_update",
      condition: { kind: "record_count_gt", value: limit },
      decision: "block",
      priority: 10,
    };
  }

  if (actionType === "email") {
    const tier = payload.recipientTier ?? "standard";
    return {
      name:
        tier === "vip"
          ? "Hold all VIP emails for review"
          : "Extend undo window on standard emails",
      description: `Learned from ${feedbackKind} on ${tier} outbound email${suffix}`,
      actionType: "email",
      condition: { kind: "recipient_tier_eq", value: tier },
      decision: tier === "vip" ? "require_approval" : "undo_window",
      undoWindowMs: tier === "vip" ? undefined : 60_000,
      priority: 14,
    };
  }

  return {
    name: `Require approval for ${actionType}`,
    description: `Learned from ${feedbackKind}${suffix}`,
    actionType,
    condition: { kind: "always" },
    decision: "require_approval",
    priority: 20,
  };
}
