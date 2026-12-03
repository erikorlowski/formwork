// PHASE 1 THROWAWAY: proves the Convex client, live updates and Convex Auth
// work from Framer code components. Delete this file and the `phase1Pings`
// table after Phase 1.
import { query, mutation, type QueryCtx } from "./_generated/server";
import { components } from "./_generated/api";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import type { Id } from "./_generated/dataModel";

async function requireUserId(ctx: QueryCtx): Promise<Id<"users">> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw new Error("Not signed in");
  return userId;
}

/** Signed-out connectivity check. Returns no data. */
export const status = query({
  args: {},
  returns: v.object({ ok: v.literal(true) }),
  handler: async () => ({ ok: true as const }),
});

/** The signed-in Team's name, or null when signed out. */
export const whoAmI = query({
  args: {},
  returns: v.union(v.null(), v.object({ teamName: v.union(v.string(), v.null()) })),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const teamName = await ctx.runQuery(components.authUsername.public.getUsername, {
      userId,
    });
    return { teamName };
  },
});

/** The signed-in Team's test pings, newest first. */
export const listPings = query({
  args: {},
  returns: v.array(
    v.object({ _id: v.id("phase1Pings"), _creationTime: v.number(), note: v.string() }),
  ),
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const rows = await ctx.db
      .query("phase1Pings")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .order("desc")
      .take(20);
    return rows.map(({ _id, _creationTime, note }) => ({ _id, _creationTime, note }));
  },
});

export const addPing = mutation({
  args: { note: v.string() },
  returns: v.id("phase1Pings"),
  handler: async (ctx, { note }) => {
    const userId = await requireUserId(ctx);
    return await ctx.db.insert("phase1Pings", { userId, note: note.slice(0, 200) });
  },
});
