import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

// `_id` and `_creationTime` are added to every document automatically.
export default defineSchema({
  submissions: defineTable({
    name: v.string(),
    email: v.string(),
    body: v.string(),
  }),
});
