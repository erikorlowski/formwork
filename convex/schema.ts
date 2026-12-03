import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // One user per Team. The team name lives in the Convex Auth username component.
  users: defineTable({}),

  // PHASE 1 THROWAWAY: delete with convex/phase1Test.ts.
  phase1Pings: defineTable({
    userId: v.id("users"),
    note: v.string(),
  }).index("by_userId", ["userId"]),
});
