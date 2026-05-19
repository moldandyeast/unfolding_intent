import { Hono } from "hono";

const app = new Hono<{ Bindings: { ASSETS: Fetcher } }>();

app.get("/api/health", (c) => c.json({ ok: true }));

app.all("*", async (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
