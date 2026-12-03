import { defineSchema, defineTable } from "convex/server";

export default defineSchema({
  // One user per Team. The team name lives in the Convex Auth username component.
  users: defineTable({}),
});
