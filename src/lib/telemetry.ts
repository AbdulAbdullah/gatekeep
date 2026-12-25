import * as Sentry from "@sentry/react";

const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;

let initialized = false;

export function initTelemetry(): void {
  if (initialized) return;
  initialized = true;
  if (!dsn) return;

  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    tracesSampleRate: 0.25,
  });
}

export function isSentryConfigured(): boolean {
  return Boolean(dsn);
}

export function recordBreadcrumb(
  category: string,
  message: string,
  data?: Record<string, string | number | boolean>,
): void {
  if (!dsn) return;
  Sentry.addBreadcrumb({
    category,
    message,
    data,
    level: "info",
  });
}

export function captureExecutionFailure(
  errorMessage: string,
  context: {
    actionId: string;
    actionType: string;
    targetLabel: string;
  },
): void {
  const err = new Error(errorMessage);
  err.name = "GatekeepExecutionError";
  if (!dsn) {
    console.error("[Sentry offline preview]", err.message, context);
    return;
  }
  Sentry.withScope((scope) => {
    scope.setTag("gatekeep.action_type", context.actionType);
    scope.setExtra("actionId", context.actionId);
    scope.setExtra("targetLabel", context.targetLabel);
    Sentry.captureException(err);
  });
}
