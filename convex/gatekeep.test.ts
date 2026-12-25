/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

afterEach(() => {
  vi.useRealTimers();
});

describe("Gatekeep Convex backend", () => {
  it("routes demo batch into auto-executed, undo_pending, and awaiting_approval", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    await t.mutation(api.seed.seedDefaults, {});
    await t.mutation(api.actions.runDemoBatch, {});

    const stats = await t.query(api.actions.getStats, {});
    expect(stats.totalSubmitted).toBe(6);
    expect(stats.autoExecuted).toBe(2); // note + $35 refund
    expect(stats.undoPending).toBe(1); // standard email
    expect(stats.awaitingApproval).toBe(3); // $240 refund, 22% discount, 42-row bulk update
  });

  it("cancels scheduled undo-window action without committing later", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    await t.mutation(api.seed.seedDefaults, {});

    const submitted = await t.mutation(api.actions.submitAction, {
      title: "Send shipping update",
      agentName: "CareWriter-01",
      actionType: "email",
      targetLabel: "Customer #100",
      payload: {
        recipient: "Customer #100",
        recipientTier: "standard",
        subject: "Update",
        body: "Shipping soon",
      },
      reversible: true,
    });
    expect(submitted.status).toBe("undo_pending");

    const canceled = await t.mutation(api.actions.cancelUndoAction, {
      actionId: submitted.actionId,
      reason: "Wrong ETA",
    });
    expect(canceled.canceled).toBe(true);

    // Advance past the undo window; canceled action must NOT execute.
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const stats = await t.query(api.actions.getStats, {});
    expect(stats.canceled).toBe(1);
    expect(stats.approvedExecuted).toBe(0);
    expect(stats.undoPending).toBe(0);
  });

  it("commits undo-window action automatically when timer expires", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    await t.mutation(api.seed.seedDefaults, {});

    const submitted = await t.mutation(api.actions.submitAction, {
      title: "Send shipping update",
      agentName: "CareWriter-01",
      actionType: "email",
      targetLabel: "Customer #200",
      payload: {
        recipient: "Customer #200",
        recipientTier: "standard",
        subject: "Update",
        body: "Arriving Friday",
      },
      reversible: true,
    });
    expect(submitted.status).toBe("undo_pending");

    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const stats = await t.query(api.actions.getStats, {});
    expect(stats.approvedExecuted).toBe(1);
    expect(stats.undoPending).toBe(0);
  });

  it("preserves original payload on inline edit and enforces learned policy on re-run", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    await t.mutation(api.seed.seedDefaults, {});

    const first = await t.mutation(api.actions.submitAction, {
      title: "Approve $240 refund",
      agentName: "BillingAgent-02",
      actionType: "refund",
      targetLabel: "Order #ORD-1",
      payload: { amount: 240, currency: "USD" },
      reversible: false,
    });
    expect(first.status).toBe("awaiting_approval");

    const rejected = await t.mutation(api.actions.rejectAction, {
      actionId: first.actionId,
      reason: "Too high without VP sign-off",
    });
    expect(rejected.rejected).toBe(true);
    expect(rejected.suggestedPolicy).not.toBeNull();

    // Save the learned rule
    await t.mutation(api.policies.createPolicy, {
      ...rejected.suggestedPolicy!,
      source: "learned",
      learnedFromActionId: first.actionId,
    });

    // Re-submit matching action -> now deterministically blocked
    const second = await t.mutation(api.actions.submitAction, {
      title: "Approve $240 refund retry",
      agentName: "BillingAgent-02",
      actionType: "refund",
      targetLabel: "Order #ORD-2",
      payload: { amount: 240, currency: "USD" },
      reversible: false,
    });
    expect(second.status).toBe("blocked");

    const stats = await t.query(api.actions.getStats, {});
    expect(stats.learnedPoliciesCount).toBe(1);
    expect(stats.blocked).toBe(1);
    expect(stats.totalAmountProtectedUsd).toBe(480);
  });

  it("accepts external actions over POST /api/actions HTTP webhook", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    await t.mutation(api.seed.seedDefaults, {});

    const response = await t.fetch("/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Refund via webhook",
        agentName: "ExternalBot",
        actionType: "refund",
        targetLabel: "Order #WEB-77",
        payload: { amount: 180, currency: "USD" },
        reversible: false,
      }),
    });
    expect(response.status).toBe(201);
    const body = (await response.json()) as { status: string };
    expect(body.status).toBe("awaiting_approval");
  });

  it("saves originalPayload when a human inline-edits and approves an action", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    await t.mutation(api.seed.seedDefaults, {});

    const submitted = await t.mutation(api.actions.submitAction, {
      title: "Refund damaged bundle",
      agentName: "BillingAgent-02",
      actionType: "refund",
      targetLabel: "Order #ORD-88",
      payload: { amount: 240, currency: "USD" },
      reversible: false,
    });

    const approved = await t.mutation(api.actions.approveAction, {
      actionId: submitted.actionId,
      editedPayload: { amount: 120, currency: "USD" },
      reviewerNote: "Capped to partial credit",
    });
    expect(approved.approved).toBe(true);
    expect(approved.suggestedPolicy).not.toBeNull();

    const doc = await t.run(async (ctx) =>
      ctx.db.get("actions", submitted.actionId),
    );
    expect(doc?.editedByHuman).toBe(true);
    expect(doc?.payload.amount).toBe(120);
    expect(doc?.originalPayload?.amount).toBe(240);

    const stats = await t.query(api.actions.getStats, {});
    expect(stats.totalAmountProtectedUsd).toBe(120);
  });
});
