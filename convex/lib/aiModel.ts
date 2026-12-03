// The AI model for Ask AI and the AI Line assistant. Change it here only.
export const AI_MODEL = "claude-opus-5-5";

// How much the model thinks before answering. Claude Opus 5.5 defaults to "medium";
// set explicitly so a model change doesn't silently change cost or quality.
export const AI_EFFORT = "medium" as const;

// If the model declines a request for safety reasons, the API retries it on a
// fallback model it chooses ("default" routing) within the same call.
export const AI_FALLBACK_BETA = "server-side-fallback-2026-07-01";

export const MAX_OUTPUT_TOKENS = 8000;
