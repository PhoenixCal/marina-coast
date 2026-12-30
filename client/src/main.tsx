import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { AuthGate } from "./auth";
import "./theme.css";

// VoiceOver stability (same rule as the original game): NO polling and NO
// background refetching — a query that refetches on its own re-renders the
// tree under VoiceOver's finger. Data refreshes only when the player taps
// something (the game's own mutations invalidate ["state"]).
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchInterval: false,
      retry: 1,
    },
    mutations: { retry: 0 },
  },
});

// Register the service worker for everyone, not only players who
// turn on notifications: it caches music/sounds on the phone so
// they download once (2026-12-30 bandwidth lesson). It never caches
// the game itself, so updates still arrive fresh. Notification
// permission stays a separate opt-in in Settings.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    // Wait until the page has settled: registering (and the worker
    // installing) in the first moments competed with VoiceOver
    // building its picture of the page on open.
    window.setTimeout(() => navigator.serviceWorker.register("/sw.js").catch(() => {
      // No worker, no problem: the game plays the same, sounds
      // just stream from the server as before.
    }), 8000);
  });
}

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("missing root element");

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthGate>
        <App />
      </AuthGate>
    </QueryClientProvider>
  </StrictMode>,
);
