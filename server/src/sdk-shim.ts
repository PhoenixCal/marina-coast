// Standalone replacement for the Muse "@hatch/space-sdk" import used by
// actions.ts. It provides exactly the surface the game uses — defineAction,
// z, ActionsModule, Ctx — with no gameplay changes. The server in index.ts
// validates requests/responses with each action's zod schemas and runs the
// handler against the signed-in player's own game database.

import { z } from "zod";
import type { SqliteRemoteDatabase } from "drizzle-orm/sqlite-proxy";

export { z };

export interface Ctx {
  // Returns the current player's game database (drizzle over their own
  // isolated SQLite save). The generic mirrors the original SDK signature.
  db<TSchema extends Record<string, unknown> = Record<string, never>>(): SqliteRemoteDatabase<TSchema>;
  // In the original host this told clients to refetch. Here the client
  // already invalidates its own queries after mutations (unchanged App.tsx),
  // and there is deliberately NO polling/background refetch, so this is a
  // no-op that preserves the handler code byte-for-byte.
  invalidateQueries(): void;
}

export interface ActionDef<Req extends z.ZodTypeAny, Res extends z.ZodTypeAny> {
  description: string;
  request: Req;
  response: Res;
  handler: (ctx: Ctx, args: z.infer<Req>) => Promise<z.infer<Res>> | z.infer<Res>;
}

export function defineAction<Req extends z.ZodTypeAny, Res extends z.ZodTypeAny>(
  def: ActionDef<Req, Res>,
): ActionDef<Req, Res> {
  return def;
}

export type ActionsModule = Record<string, ActionDef<z.ZodTypeAny, z.ZodTypeAny>>;
