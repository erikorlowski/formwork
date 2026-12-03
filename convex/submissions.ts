import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

// Public query — reads all submissions (reactive: updates live)
export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("submissions").collect();
  },
});

// Public mutation — writes one submission
export const create = mutation({
  args: { name: v.string(), email: v.string(), body: v.string() },
  handler: async (ctx, args) => {
    await ctx.db.insert("submissions", args);
  },
});