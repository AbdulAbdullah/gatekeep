import { useState } from "react";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import type { ActionPayload } from "../../convex/policyEngine";

interface DecisionCardProps {
  action: Doc<"actions">;
  onApprove: (args: {
    actionId: Id<"actions">;
    editedPayload?: ActionPayload;
    reviewerNote?: string;
    simulateFailure?: boolean;
  }) => Promise<void>;
  onReject: (args: {
    actionId: Id<"actions">;
    reason: string;
  }) => Promise<void>;
}

export function DecisionCard({
  action,
  onApprove,
  onReject,
}: DecisionCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ActionPayload>(action.payload);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const hasChanges = JSON.stringify(draft) !== JSON.stringify(action.payload);

  const riskStyles =
    action.riskLevel === "high"
      ? "bg-red-500/15 text-red-200 border-red-500/40"
      : action.riskLevel === "medium"
        ? "bg-amber-500/15 text-amber-200 border-amber-500/40"
        : "bg-emerald-500/15 text-emerald-200 border-emerald-500/40";

  return (
    <article className="rounded-xl border border-zinc-800 bg-zinc-900/80 overflow-hidden">
      <div className="p-4 border-b border-zinc-800/80 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded border px-2 py-0.5 text-[11px] font-mono uppercase ${riskStyles}`}
            >
              {action.riskLevel} risk
            </span>
            <span className="rounded border border-zinc-700 bg-zinc-800/80 px-2 py-0.5 text-[11px] font-mono text-zinc-300">
              {action.reversible ? "reversible" : "irreversible"}
            </span>
            <span className="rounded border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[11px] font-mono text-zinc-300">
              {action.actionType}
            </span>
            {action.estimatedCostUsd > 0 && (
              <span className="text-xs font-mono text-sky-300">
                ~${action.estimatedCostUsd.toLocaleString()} blast radius
              </span>
            )}
          </div>
          <h3 className="text-base font-semibold text-zinc-100">
            {action.title}
          </h3>
          <p className="text-xs text-zinc-400">
            <span className="font-mono text-zinc-300">{action.agentName}</span>{" "}
            on{" "}
            <span className="font-mono text-zinc-300">
              {action.targetLabel}
            </span>{" "}
            · {action.decisionReason}
          </p>
        </div>

        <button
          onClick={() => {
            setDraft(action.payload);
            setEditing((v) => !v);
            setRejecting(false);
          }}
          className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition shrink-0"
        >
          {editing ? "Close Editor" : "Inline Edit"}
        </button>
      </div>

      {/* Before / After Diff */}
      <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-zinc-800 bg-zinc-950/70">
        <div className="p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-1.5">
            Before
          </div>
          <pre className="text-xs font-mono text-red-200/80 whitespace-pre-wrap leading-relaxed">
            {action.beforeSnapshot}
          </pre>
        </div>
        <div className="p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-1.5">
            Proposed After
          </div>
          <pre className="text-xs font-mono text-emerald-200/90 whitespace-pre-wrap leading-relaxed">
            {action.afterSnapshot}
          </pre>
        </div>
      </div>

      {/* Inline Editor */}
      {editing && (
        <div className="p-4 border-t border-zinc-800 bg-zinc-900 space-y-3">
          <div className="text-xs font-mono uppercase tracking-wider text-sky-300">
            Adjust Payload Inline Before Approving
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {draft.amount !== undefined && (
              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">Amount (USD)</span>
                <input
                  type="number"
                  min={0}
                  value={draft.amount}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      amount: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm font-mono text-zinc-100 focus:border-sky-500 focus:outline-none"
                />
              </label>
            )}
            {draft.discountPct !== undefined && (
              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">Discount (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={draft.discountPct}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      discountPct: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm font-mono text-zinc-100 focus:border-sky-500 focus:outline-none"
                />
              </label>
            )}
            {draft.recordCount !== undefined && (
              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">Record Count</span>
                <input
                  type="number"
                  min={1}
                  value={draft.recordCount}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      recordCount: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm font-mono text-zinc-100 focus:border-sky-500 focus:outline-none"
                />
              </label>
            )}
            {draft.subject !== undefined && (
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs text-zinc-400">Subject</span>
                <input
                  type="text"
                  value={draft.subject}
                  onChange={(e) =>
                    setDraft({ ...draft, subject: e.target.value })
                  }
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 focus:border-sky-500 focus:outline-none"
                />
              </label>
            )}
            {draft.body !== undefined && (
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs text-zinc-400">Message Body</span>
                <textarea
                  rows={3}
                  value={draft.body}
                  onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 focus:border-sky-500 focus:outline-none"
                />
              </label>
            )}
          </div>
          {hasChanges && (
            <p className="text-xs text-sky-300">
              After approving with edits, Gatekeep will offer to save a standing
              rule based on your cap.
            </p>
          )}
        </div>
      )}

      {/* Reject Reason Box */}
      {rejecting && (
        <div className="p-4 border-t border-zinc-800 bg-red-950/15 space-y-2.5">
          <label className="block space-y-1">
            <span className="text-xs text-red-200">
              Why are you rejecting this? (Used to propose a standing policy)
            </span>
            <input
              type="text"
              placeholder="e.g. Exceeds support cap without manager review"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-lg border border-red-500/40 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 focus:border-red-400 focus:outline-none"
            />
          </label>
          <div className="flex items-center gap-2">
            <button
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void onReject({
                  actionId: action._id,
                  reason: reason || "Outside policy boundaries",
                }).finally(() => {
                  setBusy(false);
                  setRejecting(false);
                });
              }}
              className="rounded-lg bg-red-600 hover:bg-red-500 px-3 py-1.5 text-xs font-medium text-white transition disabled:opacity-50"
            >
              Confirm Reject &amp; Suggest Rule
            </button>
            <button
              onClick={() => setRejecting(false)}
              className="rounded-lg px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Footer Actions */}
      <div className="px-4 py-3 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2 bg-zinc-900/90">
        <button
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void onApprove({
              actionId: action._id,
              editedPayload: hasChanges ? draft : undefined,
              reviewerNote: "Simulated connector error to test Sentry capture",
              simulateFailure: true,
            }).finally(() => setBusy(false));
          }}
          className="text-xs font-mono text-zinc-500 hover:text-rose-300 transition disabled:opacity-50"
          title="Simulates a downstream connector failure and reports it via Sentry"
        >
          Simulate Error → Sentry
        </button>

        <div className="flex items-center gap-2">
          <button
            disabled={busy}
            onClick={() => {
              setRejecting((v) => !v);
              setEditing(false);
            }}
            className="rounded-lg border border-red-500/40 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-950/60 transition disabled:opacity-50"
          >
            Reject
          </button>
          <button
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void onApprove({
                actionId: action._id,
                editedPayload: hasChanges ? draft : undefined,
                reviewerNote: hasChanges
                  ? "Approved with inline human edits"
                  : "Approved as proposed",
              }).finally(() => setBusy(false));
            }}
            className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-medium text-white transition disabled:opacity-50"
          >
            {hasChanges ? "Approve With Edits" : "Approve & Execute"}
          </button>
        </div>
      </div>
    </article>
  );
}
