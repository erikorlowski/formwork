// Ask AI and the AI Line assistant (Workflows 11, 12 and 15).
//
// Each request: check sign-in and input sizes, count it against the Team's AI
// budget (and rate limit) in one step, call the model, check its answer, and give
// the request back if the call failed. Prompts, file contents and answers are only
// passed through: never stored, never logged.
import Anthropic from "@anthropic-ai/sdk";
import { action, env, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { v, type Infer } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";
import { AI_EFFORT, AI_FALLBACK_BETA, AI_MODEL, MAX_OUTPUT_TOKENS } from "./lib/aiModel";
import {
  askSchema,
  askSystemPrompt,
  checkAskAnswer,
  checkLineSuggestion,
  filesBlock,
  lineSchema,
  lineSystemPrompt,
  LIMITS,
  type ProjectFile,
} from "./lib/aiPrompts";

/* ---------- Arguments and results ---------- */

const fileArg = v.object({ path: v.string(), text: v.string() });

const budgetView = v.object({ used: v.number(), limit: v.number() });

const failure = v.union(
  v.object({ status: v.literal("budgetUsedUp"), budget: budgetView }),
  v.object({ status: v.literal("rateLimited"), retryAfterMs: v.number(), budget: budgetView }),
  v.object({ status: v.literal("tooLarge"), message: v.string() }),
  v.object({ status: v.literal("error"), message: v.string(), budget: v.union(v.null(), budgetView) }),
);

const suggestionView = v.object({
  code: v.string(),
  explanation: v.string(),
  replacesLine: v.boolean(),
  alsoLookedAt: v.array(v.string()),
  missingContext: v.union(v.null(), v.string()),
});

const answerView = v.object({
  answer: v.string(),
  code: v.union(v.null(), v.string()),
  locations: v.array(
    v.object({ filePath: v.string(), line: v.number(), label: v.string(), code: v.string(), instruction: v.string() }),
  ),
  lookedAt: v.array(v.string()),
  missingContext: v.union(v.null(), v.string()),
  note: v.union(v.null(), v.string()),
});

type Failure = Infer<typeof failure>;

/* ---------- Shared steps ---------- */

class AIRequestError extends Error {}

function sizeProblem(open: ProjectFile, others: ProjectFile[], text: string, textLimit: number): string | null {
  if (text.length > textLimit) return `Keep it under ${textLimit} characters.`
  if (open.text.length > LIMITS.openFileChars) return "The open file is too large to send to the AI."
  if (others.length > LIMITS.otherFiles) return "Too many files were sent with the request."
  const total = others.reduce((sum, f) => sum + f.text.length, 0)
  if (total > LIMITS.otherFilesChars) return "The other files sent with the request are too large."
  return null
}

/** Counts the request, or says why it can't be made. */
async function reserve(ctx: ActionCtx): Promise<{ userId: Id<"users">; month: string; budget: { used: number; limit: number } } | Failure> {
  // getAuthUserId's ctx type expects a query ctx's runQuery signature; an action's works the same at runtime
  const userId = await getAuthUserId(ctx as unknown as Parameters<typeof getAuthUserId>[0]);
  if (userId === null) return { status: "error", message: "Log in to use AI.", budget: null };
  if (!env.ANTHROPIC_API_KEY) {
    return { status: "error", message: "AI isn’t set up for FormWork yet. Ask your mentor to add the API key.", budget: null };
  }
  const r = await ctx.runMutation(internal.aiUsage.reserve, { userId });
  const budget = { used: r.used, limit: r.limit };
  if (!r.ok && r.reason === "BUDGET_USED_UP") return { status: "budgetUsedUp", budget };
  if (!r.ok) return { status: "rateLimited", retryAfterMs: r.retryAfterMs, budget };
  return { userId, month: r.month, budget };
}

/** Calls the model for JSON matching `schema`. Throws AIRequestError with a message for the team member. */
async function callModel(system: string, content: string, schema: Record<string, unknown>): Promise<unknown> {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1 });
  let response;
  try {
    response = await client.beta.messages.create({
      model: AI_MODEL,
      max_tokens: MAX_OUTPUT_TOKENS,
      betas: [AI_FALLBACK_BETA],
      fallbacks: "default",
      output_config: { effort: AI_EFFORT, format: { type: "json_schema", schema } },
      system,
      messages: [{ role: "user", content }],
    });
  } catch (error) {
    // Log only what kind of failure it was, never the request or its contents
    if (error instanceof Anthropic.RateLimitError) {
      console.warn("AI request rate limited by the API");
      throw new AIRequestError("The AI is busy right now. Try again in a minute.");
    }
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      console.error("AI request rejected: check ANTHROPIC_API_KEY");
      throw new AIRequestError("AI isn’t set up correctly for FormWork. Ask your mentor to check the API key.");
    }
    if (error instanceof Anthropic.APIError) {
      console.error(`AI request failed with status ${error.status}`);
      throw new AIRequestError("The assistant couldn’t respond. Try again.");
    }
    console.error("AI request failed to connect");
    throw new AIRequestError("The assistant couldn’t respond. Check your internet connection and try again.");
  }
  if (response.stop_reason === "refusal") {
    throw new AIRequestError("The assistant can’t help with that request. Try asking about your robot code.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new AIRequestError("The answer was too long. Try a narrower question.");
  }
  const text = response.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
  try {
    return JSON.parse(text);
  } catch {
    throw new AIRequestError("The assistant’s answer couldn’t be read. Try again.");
  }
}

async function giveBack(ctx: ActionCtx, userId: Id<"users">, month: string) {
  await ctx.runMutation(internal.aiUsage.release, { userId, month });
}

/* ---------- AI Line assistant (Workflow 11) ---------- */

export const lineAssist = action({
  args: {
    openFile: fileArg,
    /** 1-based line the suggestion is for. */
    line: v.number(),
    instruction: v.string(),
    /** A few related Files chosen in the browser, for context. */
    otherFiles: v.array(fileArg),
  },
  returns: v.union(v.object({ status: v.literal("ok"), suggestion: suggestionView, budget: budgetView }), failure),
  handler: async (ctx, args) => {
    const lines = args.openFile.text.split("\n");
    if (!Number.isInteger(args.line) || args.line < 1 || args.line > lines.length) {
      return { status: "error" as const, message: "That line isn’t in the file.", budget: null };
    }
    const tooLarge = sizeProblem(args.openFile, args.otherFiles, args.instruction, LIMITS.instructionChars);
    if (tooLarge) return { status: "tooLarge" as const, message: tooLarge };

    const reserved = await reserve(ctx);
    if ("status" in reserved) return reserved;
    try {
      const content =
        filesBlock(args.openFile, args.otherFiles) +
        `\n\nThe chosen line is line ${args.line} of ${args.openFile.path}:\n${lines[args.line - 1]}\n\n` +
        `Instruction: ${args.instruction.trim() || "(none: suggest what this line most likely needs)"}`;
      const raw = await callModel(lineSystemPrompt, content, lineSchema);
      const suggestion = checkLineSuggestion(raw, args.openFile, args.otherFiles);
      if (!suggestion) throw new AIRequestError("The assistant’s answer couldn’t be used. Try again.");
      return { status: "ok" as const, suggestion, budget: reserved.budget };
    } catch (error) {
      await giveBack(ctx, reserved.userId, reserved.month);
      const message = error instanceof AIRequestError ? error.message : "The assistant couldn’t respond. Try again.";
      return { status: "error" as const, message, budget: { ...reserved.budget, used: reserved.budget.used - 1 } };
    }
  },
});

/* ---------- Ask AI (Workflow 12) ---------- */

export const askAI = action({
  args: {
    question: v.string(),
    /** The File open in the Code View, if any. */
    openFile: v.union(v.null(), fileArg),
    /** Other Files the browser judged relevant (size-limited). */
    otherFiles: v.array(fileArg),
  },
  returns: v.union(v.object({ status: v.literal("ok"), answer: answerView, budget: budgetView }), failure),
  handler: async (ctx, args) => {
    const question = args.question.trim();
    if (!question) return { status: "error" as const, message: "Type a question first.", budget: null };
    const open = args.openFile ?? { path: "", text: "" };
    const tooLarge = sizeProblem(open, args.otherFiles, question, LIMITS.questionChars);
    if (tooLarge) return { status: "tooLarge" as const, message: tooLarge };

    const reserved = await reserve(ctx);
    if ("status" in reserved) return reserved;
    try {
      const content =
        filesBlock(args.openFile, args.otherFiles) +
        (args.openFile ? `\n\nThe file open in the editor is ${args.openFile.path}.` : "\n\nNo file is open in the editor.") +
        `\n\nQuestion: ${question}`;
      const raw = await callModel(askSystemPrompt, content, askSchema);
      const answer = checkAskAnswer(raw, args.openFile ? [args.openFile, ...args.otherFiles] : args.otherFiles);
      if (!answer) throw new AIRequestError("The assistant’s answer couldn’t be used. Try again.");
      return { status: "ok" as const, answer, budget: reserved.budget };
    } catch (error) {
      await giveBack(ctx, reserved.userId, reserved.month);
      const message = error instanceof AIRequestError ? error.message : "The assistant couldn’t respond. Try again.";
      return { status: "error" as const, message, budget: { ...reserved.budget, used: reserved.budget.used - 1 } };
    }
  },
});
