import { useEffect, useState } from "react";
import type { Doc, Id } from "../../convex/_generated/dataModel";

interface UndoStripProps {
  items: Doc<"actions">[];
  onCancel: (actionId: Id<"actions">) => Promise<void>;
  onExecuteNow: (actionId: Id<"actions">) => Promise<void>;
}

export function UndoStrip({ items, onCancel, onExecuteNow }: UndoStripProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (items.length === 0) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 200);
    return () => window.clearInterval(id);
  }, [items.length]);

  if (items.length === 0) return null;

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-mono uppercase tracking-widest text-amber-300">
          Undo Window — Silence Commits ({items.length})
        </h2>
        <span className="text-xs text-zinc-500">
          Backed by Convex scheduled functions
        </span>
      </div>

      <div className="grid gap-3">
        {items.map((action) => {
          const expiresAt = action.undoExpiresAt ?? action.createdAt + 35_000;
          const totalMs = Math.max(1000, expiresAt - action.createdAt);
          const remainingMs = Math.max(0, expiresAt - nowMs);
          const remainingSec = Math.ceil(remainingMs / 1000);
          const pct = Math.min(100, Math.max(0, (remainingMs / totalMs) * 100));
          const isBusy = busyId === action._id;

          return (
            <div
              key={action._id}
              className="rounded-xl border border-amber-500/40 bg-amber-950/15 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-mono text-amber-200 border border-amber-500/30">
                      {action.actionType.toUpperCase()}
                    </span>
                    <span className="text-xs font-mono text-zinc-400">
                      {action.agentName} → {action.targetLabel}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-zinc-100">
                    {action.title}
                  </div>
                  <div className="text-xs text-zinc-400">
                    {action.diffSummary}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-sm font-semibold tabular-nums text-amber-300 w-10 text-right">
                    {remainingSec}s
                  </span>
                  <button
                    disabled={isBusy}
                    onClick={() => {
                      setBusyId(action._id);
                      void onCancel(action._id).finally(() => setBusyId(null));
                    }}
                    className="rounded-lg bg-zinc-900 border border-red-500/50 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-950/60 transition disabled:opacity-50"
                  >
                    Cancel &amp; Rollback
                  </button>
                  <button
                    disabled={isBusy}
                    onClick={() => {
                      setBusyId(action._id);
                      void onExecuteNow(action._id).finally(() =>
                        setBusyId(null),
                      );
                    }}
                    className="rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 transition disabled:opacity-50"
                  >
                    Send Now
                  </button>
                </div>
              </div>

              <div className="h-1.5 w-full rounded-full bg-zinc-900 overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-[width] duration-200 ease-linear"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
