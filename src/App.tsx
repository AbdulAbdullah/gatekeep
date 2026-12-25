import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import type { SuggestedPolicy } from "../convex/policyEngine";
import { KpiStrip } from "./components/KpiStrip";
import { UndoStrip } from "./components/UndoStrip";
import { DecisionCard } from "./components/DecisionCard";
import { CustomActionModal } from "./components/CustomActionModal";
import { PoliciesPanel } from "./components/PoliciesPanel";
import { AuditPanel } from "./components/AuditPanel";
import {
  captureExecutionFailure,
  isSentryConfigured,
  recordBreadcrumb,
} from "./lib/telemetry";

type TabKey = "queue" | "history" | "policies" | "audit";

export default function App() {
  const [tab, setTab] = useState<TabKey>("queue");
  const [customOpen, setCustomOpen] = useState(false);
  const [pendingSuggestion, setPendingSuggestion] = useState<{
    actionId: Id<"actions">;
    policy: SuggestedPolicy;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [runningBatch, setRunningBatch] = useState(false);
  const seededRef = useRef(false);

  const seedDefaults = useMutation(api.seed.seedDefaults);
  const runDemoBatch = useMutation(api.actions.runDemoBatch);
  const submitAction = useMutation(api.actions.submitAction);
  const cancelUndoAction = useMutation(api.actions.cancelUndoAction);
  const executeUndoNow = useMutation(api.actions.executeUndoNow);
  const approveAction = useMutation(api.actions.approveAction);
  const rejectAction = useMutation(api.actions.rejectAction);
  const createPolicy = useMutation(api.policies.createPolicy);
  const togglePolicy = useMutation(api.policies.togglePolicy);
  const deletePolicy = useMutation(api.policies.deletePolicy);

  const stats = useQuery(api.actions.getStats);
  const queue = useQuery(api.actions.listQueue);
  const history = useQuery(api.actions.listHistory, { limit: 40 });
  const policies = useQuery(api.policies.listPolicies);
  const auditLogs = useQuery(api.actions.listAuditLogs, { limit: 50 });

  useEffect(() => {
    if (seededRef.current) return;
    seededRef.current = true;
    void seedDefaults({});
  }, [seedDefaults]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 4500);
  };

  const handleRunBatch = async () => {
    setRunningBatch(true);
    try {
      const results = await runDemoBatch({});
      const auto = results.filter((r) => r.status === "auto_executed").length;
      const undo = results.filter((r) => r.status === "undo_pending").length;
      const blocked = results.filter((r) => r.status === "blocked").length;
      const review = results.filter(
        (r) => r.status === "awaiting_approval",
      ).length;
      recordBreadcrumb("batch", "Ran 6-action agent burst", {
        auto,
        undo,
        blocked,
        review,
      });
      showToast(
        `Agent burst routed: ${auto} auto-cleared, ${undo} undo timer, ${review} awaiting review, ${blocked} blocked.`,
      );
      setTab("queue");
    } finally {
      setRunningBatch(false);
    }
  };

  const sentryLive = isSentryConfigured();

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-20 border-b border-zinc-800/90 bg-zinc-950/90 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center font-mono text-sm font-bold text-emerald-300">
              GK
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight leading-none">
                Gatekeep
              </h1>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Exception-Only Agent Firewall · Convex + Sentry
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-mono ${
                sentryLive
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                  : "border-zinc-700 bg-zinc-900 text-zinc-400"
              }`}
              title={
                sentryLive
                  ? "Sentry DSN connected"
                  : "Set VITE_SENTRY_DSN to send live events to Sentry"
              }
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${sentryLive ? "bg-emerald-400" : "bg-zinc-500"}`}
              />
              Sentry: {sentryLive ? "live" : "local preview"}
            </span>
            <button
              onClick={() => setCustomOpen(true)}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition"
            >
              + Custom Action
            </button>
            <button
              disabled={runningBatch}
              onClick={() => void handleRunBatch()}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-white transition disabled:opacity-50"
            >
              {runningBatch ? "Routing..." : "Run Agent Batch"}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {stats && <KpiStrip stats={stats} />}

        {/* Toast notification */}
        {toast && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/25 px-4 py-2.5 text-xs text-emerald-200 flex items-center justify-between gap-2">
            <span>{toast}</span>
            <button
              onClick={() => setToast(null)}
              className="text-emerald-300/70 hover:text-emerald-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Learn-from-feedback rule prompt */}
        {pendingSuggestion && (
          <div className="rounded-xl border border-violet-500/40 bg-violet-950/25 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-violet-300">
                Turn This Feedback Into a Standing Policy?
              </div>
              <div className="text-sm font-medium text-zinc-100">
                {pendingSuggestion.policy.name}
              </div>
              <div className="text-xs text-zinc-400">
                {pendingSuggestion.policy.description} →{" "}
                <span className="font-mono text-violet-200">
                  {pendingSuggestion.policy.decision}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPendingSuggestion(null)}
                className="rounded-lg px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200"
              >
                Skip
              </button>
              <button
                onClick={() => {
                  const chosen = pendingSuggestion;
                  setPendingSuggestion(null);
                  void createPolicy({
                    name: chosen.policy.name,
                    description: chosen.policy.description,
                    priority: chosen.policy.priority,
                    actionType: chosen.policy.actionType,
                    condition: chosen.policy.condition,
                    decision: chosen.policy.decision,
                    undoWindowMs: chosen.policy.undoWindowMs,
                    source: "learned",
                    learnedFromActionId: chosen.actionId,
                  }).then(() => {
                    showToast(
                      `Saved learned rule "${chosen.policy.name}". Re-run the batch to see it caught automatically.`,
                    );
                  });
                }}
                className="rounded-lg bg-violet-600 hover:bg-violet-500 px-3.5 py-1.5 text-xs font-semibold text-white transition"
              >
                Save Standing Rule
              </button>
            </div>
          </div>
        )}

        {/* Navigation tabs */}
        <nav className="flex items-center gap-1 border-b border-zinc-800">
          {(
            [
              {
                key: "queue",
                label: `Queue (${(queue?.undoPending.length ?? 0) + (queue?.awaitingApproval.length ?? 0)})`,
              },
              { key: "history", label: `History (${history?.length ?? 0})` },
              {
                key: "policies",
                label: `Policies & Simulator (${policies?.length ?? 0})`,
              },
              { key: "audit", label: `Audit & Webhook` },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={`px-3.5 py-2.5 text-xs font-medium border-b-2 transition -mb-px ${
                tab === item.key
                  ? "border-emerald-400 text-zinc-100"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Active View */}
        {tab === "queue" && (
          <div className="space-y-6">
            <UndoStrip
              items={queue?.undoPending ?? []}
              onCancel={async (actionId) => {
                const res = await cancelUndoAction({
                  actionId,
                  reason: "Canceled from undo strip",
                });
                if (res.canceled) {
                  showToast("Canceled scheduled action before commit.");
                  if (res.suggestedPolicy) {
                    setPendingSuggestion({
                      actionId,
                      policy: res.suggestedPolicy,
                    });
                  }
                }
              }}
              onExecuteNow={async (actionId) => {
                const res = await executeUndoNow({ actionId });
                if (res.executed) {
                  showToast("Action released immediately.");
                }
              }}
            />

            <section className="space-y-3">
              <h2 className="text-xs font-mono uppercase tracking-widest text-zinc-400">
                Needs Human Decision ({queue?.awaitingApproval.length ?? 0})
              </h2>

              {queue &&
              queue.awaitingApproval.length === 0 &&
              queue.undoPending.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 p-10 text-center space-y-3">
                  <div className="text-base font-medium text-zinc-200">
                    Inbox Zero — your agents are operating inside policy
                  </div>
                  <p className="text-sm text-zinc-400 max-w-md mx-auto">
                    Click <strong className="text-zinc-200">Run Agent Batch</strong>{" "}
                    to simulate 6 real support actions: low-risk ones clear
                    silently, medium-risk starts a live undo countdown, and
                    high-risk stops with a diff &amp; inline editor.
                  </p>
                  <button
                    onClick={() => void handleRunBatch()}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition"
                  >
                    Run Agent Batch
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {(queue?.awaitingApproval ?? []).map((action) => (
                    <DecisionCard
                      key={action._id}
                      action={action}
                      onApprove={async (args) => {
                        const res = await approveAction(args);
                        if (res.status === "execution_failed" && res.errorMessage) {
                          captureExecutionFailure(res.errorMessage, {
                            actionId: action._id,
                            actionType: action.actionType,
                            targetLabel: action.targetLabel,
                          });
                          showToast(
                            `Execution failed & captured for Sentry: ${res.errorMessage}`,
                          );
                          return;
                        }
                        if (res.approved) {
                          showToast(
                            args.editedPayload
                              ? "Approved with inline edits."
                              : "Approved & executed.",
                          );
                          if (res.suggestedPolicy) {
                            setPendingSuggestion({
                              actionId: action._id,
                              policy: res.suggestedPolicy,
                            });
                          }
                        }
                      }}
                      onReject={async (args) => {
                        const res = await rejectAction(args);
                        if (res.rejected) {
                          showToast("Action rejected.");
                          if (res.suggestedPolicy) {
                            setPendingSuggestion({
                              actionId: action._id,
                              policy: res.suggestedPolicy,
                            });
                          }
                        }
                      }}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {tab === "history" && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 divide-y divide-zinc-800/80">
            {(history ?? []).length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-500">
                No resolved actions yet.
              </div>
            ) : (
              (history ?? []).map((item) => (
                <div
                  key={item._id}
                  className="p-4 flex flex-wrap items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-mono uppercase border ${
                          item.status === "auto_executed" ||
                          item.status === "approved_executed"
                            ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-200"
                            : item.status === "blocked" ||
                                item.status === "rejected" ||
                                item.status === "execution_failed"
                              ? "bg-red-500/15 border-red-500/30 text-red-200"
                              : "bg-amber-500/15 border-amber-500/30 text-amber-200"
                        }`}
                      >
                        {item.status}
                      </span>
                      {item.editedByHuman && (
                        <span className="rounded bg-sky-500/15 border border-sky-500/30 px-1.5 py-0.5 text-[10px] font-mono text-sky-200">
                          EDITED
                        </span>
                      )}
                      <span className="text-xs font-mono text-zinc-500">
                        {item.agentName} · {item.targetLabel}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-zinc-100">
                      {item.title}
                    </div>
                    <div className="text-xs text-zinc-400">
                      {item.diffSummary}
                      {item.reviewerNote ? ` — "${item.reviewerNote}"` : ""}
                    </div>
                  </div>
                  <div className="text-xs font-mono text-zinc-500">
                    {new Date(item.createdAt).toLocaleTimeString()}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "policies" && (
          <PoliciesPanel
            policies={policies ?? []}
            onToggle={async (policyId, enabled) => {
              await togglePolicy({ policyId, enabled });
            }}
            onDelete={async (policyId) => {
              await deletePolicy({ policyId });
            }}
            onCreate={async (args) => {
              await createPolicy({ ...args, source: "manual" });
              showToast(`Created policy "${args.name}".`);
            }}
          />
        )}

        {tab === "audit" && <AuditPanel logs={auditLogs ?? []} />}
      </main>

      <CustomActionModal
        open={customOpen}
        onClose={() => setCustomOpen(false)}
        onSubmit={async (input) => {
          const res = await submitAction(input);
          showToast(
            `Routed to ${res.status}${res.matchedPolicyName ? ` (${res.matchedPolicyName})` : ""}.`,
          );
          setTab("queue");
        }}
      />
    </div>
  );
}
