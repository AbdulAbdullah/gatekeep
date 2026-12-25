export interface StatsView {
  totalSubmitted: number;
  autoExecuted: number;
  undoPending: number;
  awaitingApproval: number;
  approvedExecuted: number;
  canceled: number;
  rejected: number;
  blocked: number;
  executionFailed: number;
  learnedPoliciesCount: number;
  totalAmountProtectedUsd: number;
}

export function KpiStrip({ stats }: { stats: StatsView }) {
  const interruptions = stats.awaitingApproval + stats.rejected + stats.approvedExecuted;
  const interruptionRate =
    stats.totalSubmitted === 0
      ? 0
      : Math.round((stats.awaitingApproval / stats.totalSubmitted) * 100);
  const autoClearedPct =
    stats.totalSubmitted === 0
      ? 0
      : Math.round(((stats.autoExecuted + stats.blocked) / stats.totalSubmitted) * 100);

  const cards = [
    {
      label: "Interruption Rate",
      value: `${interruptionRate}%`,
      sub: `${stats.awaitingApproval} open · ${autoClearedPct}% handled by rules`,
      accent: interruptionRate > 50 ? "text-amber-300" : "text-emerald-300",
      border: "border-zinc-800",
    },
    {
      label: "Auto-Cleared",
      value: String(stats.autoExecuted),
      sub: "Silent low-risk actions",
      accent: "text-emerald-300",
      border: "border-zinc-800",
    },
    {
      label: "Ticking Undo",
      value: String(stats.undoPending),
      sub: "Cancelable grace window",
      accent: stats.undoPending > 0 ? "text-amber-300" : "text-zinc-300",
      border: stats.undoPending > 0 ? "border-amber-500/40" : "border-zinc-800",
    },
    {
      label: "Protected Value",
      value: `$${stats.totalAmountProtectedUsd.toLocaleString()}`,
      sub: `${stats.blocked + stats.rejected + stats.canceled} stopped / capped`,
      accent: "text-sky-300",
      border: "border-zinc-800",
    },
    {
      label: "Learned Rules",
      value: String(stats.learnedPoliciesCount),
      sub: `${stats.totalSubmitted} total · ${interruptions} human touches`,
      accent: "text-violet-300",
      border: "border-zinc-800",
    },
  ];

  return (
    <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
      {cards.map((card) => (
        <div
          key={card.label}
          className={`rounded-xl border ${card.border} bg-zinc-900/70 px-4 py-3`}
        >
          <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-medium">
            {card.label}
          </div>
          <div className={`mt-1 text-2xl font-semibold tabular-nums ${card.accent}`}>
            {card.value}
          </div>
          <div className="mt-0.5 text-xs text-zinc-500 truncate">{card.sub}</div>
        </div>
      ))}
    </section>
  );
}
