// Typed action client for standalone hosting. Same call shape App.tsx
// already uses — api.getState({}), api.addToCart({...}), ... — POSTing
// { action, args } to this server's /api/actions with the session cookie.
// Types come straight from server/src/actions.ts (type-only import; no
// server code enters the client bundle).

import type { Actions as ActionsValue } from "../../server/src/actions";
import type { z } from "zod";

type Actions = typeof ActionsValue;

type ActionClient = {
  [K in keyof Actions]-?: (
    args: z.infer<NonNullable<Actions[K]>["request"]>,
  ) => Promise<z.infer<NonNullable<Actions[K]>["response"]>>;
};

export type ApiResponse<T, K extends keyof T> = T[K] extends (
  ...args: never[]
) => Promise<infer R>
  ? R
  : never;

async function callAction(action: string, args: unknown): Promise<unknown> {
  const res = await fetch("/api/actions", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, args: args ?? {} }),
  });
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : "Something went wrong. Please try again.";
    throw new Error(message);
  }
  return data;
}

export const api = new Proxy({} as ActionClient, {
  get(_target, prop) {
    if (typeof prop !== "string") return undefined;
    return (args: unknown) => callAction(prop, args);
  },
});
