import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

const http = httpRouter();

// Framer posts from the visitor's browser, so the browser asks
// first (OPTIONS) and needs these headers on every answer.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

http.route({
  path: "/contact",
  method: "OPTIONS",
  handler: httpAction(async () => {
    return new Response(null, { status: 204, headers: cors });
  }),
});

http.route({
  path: "/contact",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    // Framer's form sends form data; curl or code may send JSON.
    const type = request.headers.get("content-type") ?? "";
    let read: (field: string) => string;
    if (type.includes("application/json")) {
      const data = await request.json();
      read = (field) => String(data[field] ?? "").trim();
    } else {
      const form = await request.formData();
      read = (field) =>
        form.getAll(field)
          .map((value) => String(value).trim())
          .find((value) => value !== "") ?? "";
    }
    const name = read("name");
    const email = read("email");
    const body = read("body");
    if (!name || !email || !body) {
      return new Response("name, email and body are required", {
        status: 400,
        headers: cors,
      });
    }
    await ctx.runMutation(internal.submissions.contactFromWebhook, {
      name,
      email,
      body,
    });
    return new Response(null, { status: 200, headers: cors });
  }),
});

export default http;