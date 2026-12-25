import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import * as Sentry from "@sentry/react";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import "./index.css";
import App from "./App.tsx";
import { initTelemetry } from "./lib/telemetry.ts";

initTelemetry();

const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined;
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Sentry.ErrorBoundary
      fallback={
        <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6">
          <div className="max-w-md rounded-xl border border-red-900/60 bg-zinc-900 p-6 space-y-2">
            <h1 className="text-lg font-semibold text-red-300">
              Something went wrong
            </h1>
            <p className="text-sm text-zinc-400">
              The error was captured by the Sentry error boundary. Reload to
              resume reviewing actions.
            </p>
          </div>
        </div>
      }
    >
      {convex ? (
        <ConvexProvider client={convex}>
          <App />
        </ConvexProvider>
      ) : (
        <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-xl border border-zinc-800 bg-zinc-900 p-6 space-y-3">
            <div className="text-xs font-mono uppercase tracking-widest text-amber-400">
              Gatekeep · Setup Required
            </div>
            <h1 className="text-xl font-semibold">
              Missing{" "}
              <code className="font-mono text-zinc-200">VITE_CONVEX_URL</code>
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Run <code className="font-mono text-zinc-200">npx convex dev</code>{" "}
              (or copy{" "}
              <code className="font-mono text-zinc-200">.env.example</code> to{" "}
              <code className="font-mono text-zinc-200">.env.local</code> and add
              your Convex deployment URL) to connect the realtime control room.
            </p>
          </div>
        </div>
      )}
    </Sentry.ErrorBoundary>
  </StrictMode>,
);
