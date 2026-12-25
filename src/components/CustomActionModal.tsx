import { useState } from "react";
import type { ActionPayload, ActionType } from "../../convex/policyEngine";

interface CustomActionModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: {
    title: string;
    agentName: string;
    actionType: ActionType;
    targetLabel: string;
    payload: ActionPayload;
    reversible: boolean;
  }) => Promise<void>;
}

export function CustomActionModal({
  open,
  onClose,
  onSubmit,
}: CustomActionModalProps) {
  const [actionType, setActionType] = useState<ActionType>("refund");
  const [title, setTitle] = useState("Issue refund for returned order");
  const [agentName, setAgentName] = useState("SupportAgent-01");
  const [targetLabel, setTargetLabel] = useState("Order #ORD-5521");
  const [amount, setAmount] = useState(125);
  const [discountPct, setDiscountPct] = useState(20);
  const [recordCount, setRecordCount] = useState(18);
  const [recipientTier, setRecipientTier] = useState<"vip" | "standard">(
    "standard",
  );
  const [subject, setSubject] = useState("Order update");
  const [body, setBody] = useState("Checking in on your open request.");
  const [reversible, setReversible] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload: ActionPayload = {};
    if (actionType === "refund") {
      payload.amount = amount;
      payload.currency = "USD";
      payload.recipientTier = recipientTier;
    } else if (actionType === "discount") {
      payload.discountPct = discountPct;
      payload.amount = Math.round(discountPct * 12);
      payload.currency = "USD";
    } else if (actionType === "bulk_update") {
      payload.recordCount = recordCount;
    } else if (actionType === "email") {
      payload.recipient =
        recipientTier === "vip" ? "VIP Account #902" : "Customer #310";
      payload.recipientTier = recipientTier;
      payload.subject = subject;
      payload.body = body;
    } else {
      payload.body = body;
    }

    try {
      await onSubmit({
        title: title.trim() || `${actionType} action`,
        agentName: agentName.trim() || "SupportAgent-01",
        actionType,
        targetLabel: targetLabel.trim() || "Record #1",
        payload,
        reversible,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Submit Proposed Agent Action</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-zinc-400 hover:text-zinc-200"
          >
            Close
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Action Type</span>
            <select
              value={actionType}
              onChange={(e) => {
                const next = e.target.value as ActionType;
                setActionType(next);
                setReversible(next === "email" || next === "note" || next === "discount");
              }}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            >
              <option value="refund">refund</option>
              <option value="discount">discount</option>
              <option value="email">email</option>
              <option value="bulk_update">bulk_update</option>
              <option value="note">note</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Agent Name</span>
            <input
              value={agentName}
              onChange={(e) => setAgentName(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm font-mono text-zinc-100"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-xs text-zinc-400">Title</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs text-zinc-400">Target Label</span>
          <input
            value={targetLabel}
            onChange={(e) => setTargetLabel(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm font-mono text-zinc-100"
          />
        </label>

        {actionType === "refund" && (
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Refund Amount (USD)</span>
            <input
              type="number"
              min={1}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm font-mono text-zinc-100"
            />
          </label>
        )}

        {actionType === "discount" && (
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Discount (%)</span>
            <input
              type="number"
              min={1}
              max={100}
              value={discountPct}
              onChange={(e) => setDiscountPct(Number(e.target.value))}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm font-mono text-zinc-100"
            />
          </label>
        )}

        {actionType === "bulk_update" && (
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Record Count</span>
            <input
              type="number"
              min={1}
              value={recordCount}
              onChange={(e) => setRecordCount(Number(e.target.value))}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm font-mono text-zinc-100"
            />
          </label>
        )}

        {actionType === "email" && (
          <>
            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Recipient Tier</span>
              <select
                value={recipientTier}
                onChange={(e) =>
                  setRecipientTier(e.target.value as "vip" | "standard")
                }
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="standard">standard</option>
                <option value="vip">vip</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Subject</span>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              />
            </label>
          </>
        )}

        {(actionType === "email" || actionType === "note") && (
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Body</span>
            <textarea
              rows={2}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
          </label>
        )}

        <label className="flex items-center gap-2 text-xs text-zinc-300">
          <input
            type="checkbox"
            checked={reversible}
            onChange={(e) => setReversible(e.target.checked)}
          />
          Action is reversible (eligible for undo window)
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-zinc-100 text-zinc-950 px-4 py-1.5 text-xs font-semibold hover:bg-white disabled:opacity-50"
          >
            {submitting ? "Evaluating..." : "Run Through Firewall"}
          </button>
        </div>
      </form>
    </div>
  );
}
