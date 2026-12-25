import type { Doc } from "../../convex/_generated/dataModel";

export function AuditPanel({ logs }: { logs: Doc<"auditLogs">[] }) {
  const convexUrl = (import.meta.env.VITE_CONVEX_URL as string | undefined) ?? "";
  const siteUrl = convexUrl.includes(".convex.cloud")
    ? convexUrl.replace(".convex.cloud", ".convex.site")
    : "https://<your-deployment>.convex.site";

  const curlSnippet = `curl -X POST "${siteUrl}/api/actions" \\
  -H "Content-Type: application/json" \\
  -d '{
    "title": "Refund damaged shipment",
    "agentName": "ExternalBot",
    "actionType": "refund",
    "targetLabel": "Order #EXT-441",
    "payload": { "amount": 180, "currency": "USD" },
    "reversible": false
  }'`;

  return (
    <div className="grid lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 space-y-2">
        <h2 className="text-sm font-semibold">
          Immutable Audit Stream ({logs.length})
        </h2>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 divide-y divide-zinc-800/80">
          {logs.length === 0 ? (
            <div className="p-6 text-sm text-zinc-500">
              No events yet. Run an agent batch to populate the audit trail.
            </div>
          ) : (
            logs.map((entry) => (
              <div key={entry._id} className="p-3.5 space-y-0.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-mono text-zinc-300">
                      {entry.actor}
                    </span>
                    <span className="text-xs font-mono text-zinc-400">
                      {entry.eventType}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-500">
                    {new Date(entry.createdAt).toLocaleTimeString()}
                  </span>
                </div>
                <div className="text-sm text-zinc-200">{entry.summary}</div>
                {entry.detail && (
                  <div className="text-xs text-zinc-500">{entry.detail}</div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <div className="space-y-3">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-2.5">
          <h3 className="text-xs font-mono uppercase tracking-wider text-emerald-300">
            Live Webhook Endpoint
          </h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Any external agent can submit proposed actions directly into
            Gatekeep before executing side effects.
          </p>
          <pre className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-[11px] font-mono text-zinc-300 overflow-x-auto leading-relaxed">
            {curlSnippet}
          </pre>
        </div>
      </div>
    </div>
  );
}
