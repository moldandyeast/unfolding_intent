import { Hono } from "hono";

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

app.all("*", async (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
