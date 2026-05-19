import { Hono } from "hono";
import { unfoldUserMessage, generateUserMessage, generateJsonUserMessage, decomposeUserMessage } from "./prompts";

type Bindings = { ASSETS: Fetcher };

const app = new Hono<{ Bindings: Bindings }>();

const ANTHROPIC = "https://api.anthropic.com";
const ANTHROPIC_VERSION = "2023-06-01";
const MODEL_FILTER = /^claude-(opus|sonnet|haiku)-4(-|$)/;

function requireKey(c: import("hono").Context) {
  const key = c.req.header("x-anthropic-key");
  if (!key) return { error: c.json({ error: "missing_key" }, 401) };
  return { key };
}

app.get("/api/models", async (c) => {
  const guard = requireKey(c);
  if ("error" in guard) return guard.error;

  const upstream = await fetch(`${ANTHROPIC}/v1/models?limit=200`, {
    method: "GET",
    headers: {
      "x-api-key": guard.key,
      "anthropic-version": ANTHROPIC_VERSION,
    },
  });

  if (upstream.status === 401) return c.json({ error: "invalid_key" }, 401);
  if (!upstream.ok) return c.json({ error: "upstream_error", status: upstream.status }, 502);

  const body = (await upstream.json()) as { data: Array<{ id: string; display_name: string; created_at: string; type: string }> };
  const models = body.data
    .filter((m) => MODEL_FILTER.test(m.id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((m) => ({ id: m.id, display_name: m.display_name, created_at: m.created_at }));

  return c.json({ models });
});

app.post("/api/unfold", async (c) => {
  const guard = requireKey(c);
  if ("error" in guard) return guard.error;

  const { model, prompt } = await c.req.json<{ model: string; prompt: string }>();

  const upstream = await fetch(`${ANTHROPIC}/v1/messages`, {
    method: "POST",
    headers: {
      "x-api-key": guard.key,
      "anthropic-version": ANTHROPIC_VERSION,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1000,
      messages: [{ role: "user", content: unfoldUserMessage(prompt) }],
    }),
  });

  if (upstream.status === 401) return c.json({ error: "invalid_key" }, 401);
  if (!upstream.ok) return c.json({ error: "upstream_error", status: upstream.status }, 502);

  const data = (await upstream.json()) as { content: Array<{ type: string; text?: string }> };
  const raw = (data.content || []).map((b) => (b.type === "text" ? b.text || "" : "")).join("");
  const cleaned = stripToJson(raw);

  if (cleaned == null) return c.json({ error: "parse_failed", raw }, 422);

  let parsed: { intent?: string; summary?: string; root?: unknown };
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return c.json({ error: "parse_failed", raw }, 422);
  }
  if (!parsed.root) return c.json({ error: "parse_failed", raw }, 422);

  return c.json({ intent: parsed.intent || "", summary: parsed.summary || "", root: parsed.root });
});

function stripToJson(text: string): string | null {
  const clean = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
  const s = clean.indexOf("{");
  const e = clean.lastIndexOf("}");
  if (s === -1 || e === -1 || e <= s) return null;
  return clean.slice(s, e + 1);
}

app.post("/api/generate", async (c) => {
  const guard = requireKey(c);
  if ("error" in guard) return guard.error;

  const { model, prompt, intent, primState } = await c.req.json<{
    model: string;
    prompt: string;
    intent: string;
    primState: Record<string, unknown>;
  }>();

  const upstream = await fetch(`${ANTHROPIC}/v1/messages`, {
    method: "POST",
    headers: {
      "x-api-key": guard.key,
      "anthropic-version": ANTHROPIC_VERSION,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1000,
      messages: [{ role: "user", content: generateUserMessage({ prompt, intent, primState }) }],
    }),
  });

  if (upstream.status === 401) return c.json({ error: "invalid_key" }, 401);
  if (!upstream.ok) return c.json({ error: "upstream_error", status: upstream.status }, 502);

  const data = (await upstream.json()) as { content: Array<{ type: string; text?: string }> };
  const output = (data.content || []).map((b) => (b.type === "text" ? b.text || "" : "")).join("").trim();
  return c.json({ output });
});

app.post("/api/generate-json", async (c) => {
  const guard = requireKey(c);
  if ("error" in guard) return guard.error;

  const { model, prompt, intent, primState } = await c.req.json<{
    model: string;
    prompt: string;
    intent: string;
    primState: Record<string, unknown>;
  }>();

  const upstream = await fetch(`${ANTHROPIC}/v1/messages`, {
    method: "POST",
    headers: {
      "x-api-key": guard.key,
      "anthropic-version": ANTHROPIC_VERSION,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1500,
      messages: [{ role: "user", content: generateJsonUserMessage({ prompt, intent, primState }) }],
    }),
  });

  if (upstream.status === 401) return c.json({ error: "invalid_key" }, 401);
  if (!upstream.ok) return c.json({ error: "upstream_error", status: upstream.status }, 502);

  const data = (await upstream.json()) as { content: Array<{ type: string; text?: string }> };
  const raw = (data.content || []).map((b) => (b.type === "text" ? b.text || "" : "")).join("");
  const cleaned = stripToJson(raw);

  if (cleaned == null) return c.json({ error: "parse_failed", raw }, 422);

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return c.json({ error: "parse_failed", raw }, 422);
  }

  return c.json({ json: parsed });
});

app.post("/api/decompose", async (c) => {
  const guard = requireKey(c);
  if ("error" in guard) return guard.error;

  const { model, prompt, intent, primState } = await c.req.json<{
    model: string;
    prompt: string;
    intent: string;
    primState: Record<string, unknown>;
  }>();

  const upstream = await fetch(`${ANTHROPIC}/v1/messages`, {
    method: "POST",
    headers: {
      "x-api-key": guard.key,
      "anthropic-version": ANTHROPIC_VERSION,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: 2500,
      messages: [{ role: "user", content: decomposeUserMessage({ prompt, intent, primState }) }],
    }),
  });

  if (upstream.status === 401) return c.json({ error: "invalid_key" }, 401);
  if (!upstream.ok) return c.json({ error: "upstream_error", status: upstream.status }, 502);

  const data = (await upstream.json()) as { content: Array<{ type: string; text?: string }> };
  const raw = (data.content || []).map((b) => (b.type === "text" ? b.text || "" : "")).join("");
  const cleaned = stripToJson(raw);

  if (cleaned == null) return c.json({ error: "parse_failed", raw }, 422);

  let parsed: { summary?: string; briefs?: unknown };
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return c.json({ error: "parse_failed", raw }, 422);
  }
  if (!Array.isArray(parsed.briefs) || parsed.briefs.length === 0) {
    return c.json({ error: "parse_failed", raw }, 422);
  }

  return c.json({ summary: parsed.summary || "", briefs: parsed.briefs });
});

app.all("*", async (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
