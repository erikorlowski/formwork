/// <reference types="vite/client" />
// Shared setup for the backend tests: a convex-test instance with the Convex
// Auth components registered, and a helper that registers a Team for real.
import { convexTest } from "convex-test";
import authTest from "@convex-dev/auth/test";
import usernameTest from "@convex-dev/auth/components/username/test";
import passwordTest from "@convex-dev/auth/components/password/test";
import { register as registerRateLimiter } from "@convex-dev/rate-limiter/test";
import schema from "./schema";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

export const modules = import.meta.glob("./**/*.ts");

export const PASSWORD = "correct horse battery staple";

export function setup() {
  const t = convexTest(schema, modules);
  authTest.registerCore(t);
  usernameTest.registerUsername(t);
  passwordTest.registerPassword(t);
  registerRateLimiter(t, "rateLimiter");
  return t;
}

export type Test = ReturnType<typeof setup>;

/** Registers a Team and returns a client signed in as it, plus its ids and tokens. */
export async function registerTeam(t: Test, teamName: string) {
  const result = await t.mutation(api.auth.signUpWithUsernamePassword, {
    username: teamName,
    password: PASSWORD,
  });
  if (result.status !== "complete") {
    throw new Error(`Sign-up failed: ${JSON.stringify(result.userError)}`);
  }
  const tokens = result.tokens as { accessToken: string; refreshToken?: string; userId: string };
  return {
    as: t.withIdentity(authTest.sessionIdentity(tokens)),
    userId: tokens.userId as Id<"users">,
    tokens,
  };
}
