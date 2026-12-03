import { query } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { DEFAULT_MONTHLY_AI_LIMIT, teamNameOf } from "./lib/team";

/** The signed-in Team, for the Top Bar. Null when signed out. */
export const current = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({ name: v.string(), monthlyAiLimit: v.number() }),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const team = await ctx.db
      .query("teams")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .unique();
    if (team !== null) return { name: team.name, monthlyAiLimit: team.monthlyAiLimit };
    return { name: await teamNameOf(ctx, userId), monthlyAiLimit: DEFAULT_MONTHLY_AI_LIMIT };
  },
});
