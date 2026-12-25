import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import type { ActionInput, ActionType } from "./policyEngine";

const VALID_ACTION_TYPES = new Set<ActionType>([
  "refund",
  "discount",
  "email",
  "bulk_update",
  "note",
]);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
    },
  });
}

const http = httpRouter();

http.route({
  path: "/health",
  method: "GET",
  handler: httpAction(async () => {
    return jsonResponse({ ok: true, service: "gatekeep" });
  }),
});

http.route({
  path: "/actions",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    let raw: Record<string, unknown>;
    try {
      raw = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }

    const actionType = raw.actionType;
    if (
      typeof actionType !== "string" ||
      !VALID_ACTION_TYPES.has(actionType as ActionType)
    ) {
      return jsonResponse(
        {
          error:
            "actionType must be one of: refund, discount, email, bulk_update, note",
        },
        400,
      );
    }

    const title = typeof raw.title === "string" ? raw.title.trim() : "";
    const targetLabel =
      typeof raw.targetLabel === "string" ? raw.targetLabel.trim() : "";
    if (!title || !targetLabel) {
      return jsonResponse(
        { error: "title and targetLabel are required strings" },
        400,
      );
    }

    const agentName =
      typeof raw.agentName === "string" && raw.agentName.trim()
        ? raw.agentName.trim()
        : "ExternalAgent";
    const reversible =
      typeof raw.reversible === "boolean"
        ? raw.reversible
        : actionType !== "refund" && actionType !== "bulk_update";

    const rawPayload =
      raw.payload && typeof raw.payload === "object"
        ? (raw.payload as Record<string, unknown>)
        : {};

    const payload: ActionInput["payload"] = {};
    if (typeof rawPayload.amount === "number") payload.amount = rawPayload.amount;
    if (typeof rawPayload.currency === "string")
      payload.currency = rawPayload.currency;
    if (typeof rawPayload.discountPct === "number")
      payload.discountPct = rawPayload.discountPct;
    if (typeof rawPayload.recordCount === "number")
      payload.recordCount = rawPayload.recordCount;
    if (typeof rawPayload.recipient === "string")
      payload.recipient = rawPayload.recipient;
    if (
      rawPayload.recipientTier === "vip" ||
      rawPayload.recipientTier === "standard"
    ) {
      payload.recipientTier = rawPayload.recipientTier;
    }
    if (typeof rawPayload.subject === "string")
      payload.subject = rawPayload.subject;
    if (typeof rawPayload.body === "string") payload.body = rawPayload.body;

    const result = await ctx.runMutation(
      internal.actions.submitActionInternal,
      {
        title,
        agentName,
        actionType: actionType as ActionType,
        targetLabel,
        payload,
        reversible,
      },
    );

    return jsonResponse(result, 201);
  }),
});

export default http;
