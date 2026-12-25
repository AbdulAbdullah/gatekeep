import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import type {
  ActionType,
  PolicyActionType,
  PolicyCondition,
  PolicyDecision,
} from "../../convex/policyEngine";

interface PoliciesPanelProps {
  policies: Doc<"policies">[];
  onToggle: (policyId: Id<"policies">, enabled: boolean) => Promise<void>;
  onDelete: (policyId: Id<"policies">) => Promise<void>;
  onCreate: (args: {
    name: string;
    description: string;
    priority: number;
    actionType: PolicyActionType;
    condition: PolicyCondition;
    decision: PolicyDecision;
  }) => Promise<void>;
}

function describeCondition(condition: PolicyCondition): string {
  switch (condition.kind) {
    case "always":
      return "always";
    case "amount_gt":
      return `amount > $${condition.value}`;
    case "amount_lte":
      return `amount <= $${condition.value}`;
    case "discount_gt":
      return `discount > ${condition.value}%`;
    case "record_count_gt":
      return `records > ${condition.value}`;
    case "recipient_tier_eq":
      return `tier == ${condition.value}`;
    case "irreversible_eq":
      return `irreversible == ${String(condition.value)}`;
  }
}

export function PoliciesPanel({
  policies,
  onToggle,
  onDelete,
  onCreate,
}: PoliciesPanelProps) {
  const [simType, setSimType] = useState<ActionType>("refund");
  const [simAmount, setSimAmount] = useState(180);
  const [simDiscount, setSimDiscount] = useState(20);
  const [simRecords, setSimRecords] = useState(25);
  const [simTier, setSimTier] = useState<"vip" | "standard">("vip");

  const [newName, setNewName] = useState("");
  const [newActionType, setNewActionType] = useState<PolicyActionType>("refund");
  const [newCondKind, setNewCondKind] =
    useState<PolicyCondition["kind"]>("amount_gt");
  const [newCondValue, setNewCondValue] = useState(100);
  const [newDecision, setNewDecision] = useState<PolicyDecision>("block");

  const simResult = useQuery(api.policies.simulatePolicyCheck, {
    title: "Dry-run simulation",
    agentName: "Simulator",
    actionType: simType,
    targetLabel: "TestTarget",
    reversible: simType === "email" || simType === "note",
    payload: {
      amount: simType === "refund" ? simAmount : undefined,
      discountPct: simType === "discount" ? simDiscount : undefined,
      recordCount: simType === "bulk_update" ? simRecords : undefined,
      recipientTier: simTier,
    },
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    let condition: PolicyCondition;
    if (newCondKind === "always") condition = { kind: "always" };
    else if (newCondKind === "amount_gt")
      condition = { kind: "amount_gt", value: newCondValue };
    else if (newCondKind === "amount_lte")
      condition = { kind: "amount_lte", value: newCondValue };
    else if (newCondKind === "discount_gt")
      condition = { kind: "discount_gt", value: newCondValue };
    else if (newCondKind === "record_count_gt")
      condition = { kind: "record_count_gt", value: newCondValue };
    else if (newCondKind === "recipient_tier_eq")
      condition = { kind: "recipient_tier_eq", value: "vip" };
    else condition = { kind: "irreversible_eq", value: true };

    await onCreate({
      name: newName.trim(),
      description: `Manual rule: ${newActionType} where ${describeCondition(condition)}`,
      priority: 15,
      actionType: newActionType,
      condition,
      decision: newDecision,
    });
    setNewName("");
  };

  return (
    <div className="grid lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">
            Active Guardrail Rules ({policies.length})
          </h2>
          <span className="text-xs text-zinc-500">
            Evaluated lowest priority number first
          </span>
        </div>

        <div className="space-y-2.5">
          {policies.map((policy) => (
            <div
              key={policy._id}
              className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                policy.enabled
                  ? "border-zinc-800 bg-zinc-900/75"
                  : "border-zinc-800/50 bg-zinc-950 opacity-60"
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-mono text-zinc-500">
                    P{policy.priority}
                  </span>
                  <span className="text-sm font-medium text-zinc-100">
                    {policy.name}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-mono uppercase border ${
                      policy.source === "learned"
                        ? "bg-violet-500/20 border-violet-500/40 text-violet-200"
                        : policy.source === "manual"
                          ? "bg-sky-500/20 border-sky-500/40 text-sky-200"
                          : "bg-zinc-800 border-zinc-700 text-zinc-300"
                    }`}
                  >
                    {policy.source}
                  </span>
                </div>
                <div className="text-xs font-mono text-zinc-400">
                  if {policy.actionType} &amp;&amp;{" "}
                  {describeCondition(policy.condition)} →{" "}
                  <span className="text-zinc-200">{policy.decision}</span> ·{" "}
                  {policy.hitCount} hits
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => void onToggle(policy._id, !policy.enabled)}
                  className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-200 hover:bg-zinc-800"
                >
                  {policy.enabled ? "Pause" : "Enable"}
                </button>
                <button
                  onClick={() => void onDelete(policy._id)}
                  className="rounded-lg px-2 py-1 text-xs text-zinc-500 hover:text-red-300"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {/* Live Simulator */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/75 p-4 space-y-3">
          <h3 className="text-xs font-mono uppercase tracking-wider text-sky-300">
            Dry-Run Policy Simulator
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={simType}
              onChange={(e) => setSimType(e.target.value as ActionType)}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
            >
              <option value="refund">refund</option>
              <option value="discount">discount</option>
              <option value="email">email</option>
              <option value="bulk_update">bulk_update</option>
              <option value="note">note</option>
            </select>
            {simType === "refund" && (
              <input
                type="number"
                value={simAmount}
                onChange={(e) => setSimAmount(Number(e.target.value))}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs font-mono text-zinc-100"
              />
            )}
            {simType === "discount" && (
              <input
                type="number"
                value={simDiscount}
                onChange={(e) => setSimDiscount(Number(e.target.value))}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs font-mono text-zinc-100"
              />
            )}
            {simType === "bulk_update" && (
              <input
                type="number"
                value={simRecords}
                onChange={(e) => setSimRecords(Number(e.target.value))}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs font-mono text-zinc-100"
              />
            )}
            {simType === "email" && (
              <select
                value={simTier}
                onChange={(e) =>
                  setSimTier(e.target.value as "vip" | "standard")
                }
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
              >
                <option value="standard">standard</option>
                <option value="vip">vip</option>
              </select>
            )}
          </div>
          {simResult && (
            <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 space-y-1">
              <div className="text-xs font-mono">
                Outcome:{" "}
                <span className="font-semibold text-emerald-300">
                  {simResult.decision}
                </span>
              </div>
              <div className="text-[11px] text-zinc-400">
                {simResult.decisionReason}
              </div>
            </div>
          )}
        </div>

        {/* Add Manual Rule */}
        <form
          onSubmit={(e) => void handleAdd(e)}
          className="rounded-xl border border-zinc-800 bg-zinc-900/75 p-4 space-y-3"
        >
          <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-300">
            Add Custom Rule
          </h3>
          <input
            placeholder="Rule name (e.g. Block refunds > $100)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={newActionType}
              onChange={(e) =>
                setNewActionType(e.target.value as PolicyActionType)
              }
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="refund">refund</option>
              <option value="discount">discount</option>
              <option value="email">email</option>
              <option value="bulk_update">bulk_update</option>
              <option value="note">note</option>
              <option value="*">* (any)</option>
            </select>
            <select
              value={newDecision}
              onChange={(e) =>
                setNewDecision(e.target.value as PolicyDecision)
              }
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="block">block</option>
              <option value="require_approval">require_approval</option>
              <option value="undo_window">undo_window</option>
              <option value="auto_allow">auto_allow</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={newCondKind}
              onChange={(e) =>
                setNewCondKind(e.target.value as PolicyCondition["kind"])
              }
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="amount_gt">amount &gt;</option>
              <option value="amount_lte">amount &lt;=</option>
              <option value="discount_gt">discount &gt;</option>
              <option value="record_count_gt">records &gt;</option>
              <option value="recipient_tier_eq">tier == vip</option>
              <option value="always">always</option>
            </select>
            {newCondKind !== "always" && newCondKind !== "recipient_tier_eq" && (
              <input
                type="number"
                value={newCondValue}
                onChange={(e) => setNewCondValue(Number(e.target.value))}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs font-mono text-zinc-100"
              />
            )}
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-zinc-100 text-zinc-950 py-1.5 text-xs font-semibold hover:bg-white"
          >
            Save Policy
          </button>
        </form>
      </div>
    </div>
  );
}
