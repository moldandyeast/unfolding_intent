import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import app from "./index";

const env = { ASSETS: { fetch: async () => new Response("ui", { status: 200 }) } as unknown as Fetcher };

function req(path: string, init: RequestInit = {}) {
  return new Request(`http://test.local${path}`, init);
}

describe("/api/models", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it("returns 401 when x-anthropic-key header is missing", async () => {
    const res = await app.fetch(req("/api/models"), env);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "missing_key" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns 401 when upstream returns 401", async () => {
    fetchSpy.mockResolvedValueOnce(new Response("nope", { status: 401 }));
    const res = await app.fetch(req("/api/models", { headers: { "x-anthropic-key": "sk-bad" } }), env);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "invalid_key" });
  });

  it("filters to claude-4.x models and sorts newest first", async () => {
    const upstream = {
      data: [
        { id: "claude-3-5-sonnet-20241022", display_name: "Old Sonnet", created_at: "2024-10-22T00:00:00Z", type: "model" },
        { id: "claude-opus-4-7", display_name: "Opus 4.7", created_at: "2026-04-01T00:00:00Z", type: "model" },
        { id: "claude-sonnet-4-6", display_name: "Sonnet 4.6", created_at: "2026-02-01T00:00:00Z", type: "model" },
        { id: "claude-haiku-4-5-20251001", display_name: "Haiku 4.5", created_at: "2025-10-01T00:00:00Z", type: "model" },
        { id: "claude-2.1", display_name: "Claude 2.1", created_at: "2023-11-21T00:00:00Z", type: "model" },
      ],
    };
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify(upstream), { status: 200 }));

    const res = await app.fetch(req("/api/models", { headers: { "x-anthropic-key": "sk-good" } }), env);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.models.map((m: any) => m.id)).toEqual([
      "claude-opus-4-7",
      "claude-sonnet-4-6",
      "claude-haiku-4-5-20251001",
    ]);
  });

  it("forwards the key as x-api-key and sets anthropic-version", async () => {
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ data: [] }), { status: 200 }));
    await app.fetch(req("/api/models", { headers: { "x-anthropic-key": "sk-test-123" } }), env);
    const call = fetchSpy.mock.calls[0];
    const url = call[0] as string;
    const init = call[1] as RequestInit;
    const headers = new Headers(init.headers);
    expect(url).toBe("https://api.anthropic.com/v1/models?limit=200");
    expect(headers.get("x-api-key")).toBe("sk-test-123");
    expect(headers.get("anthropic-version")).toBe("2023-06-01");
  });
});

describe("/api/unfold", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  const validBody = JSON.stringify({ model: "claude-sonnet-4-6", prompt: "plan a trip" });
  const headers = { "x-anthropic-key": "sk-good", "content-type": "application/json" };

  it("returns 401 without key", async () => {
    const res = await app.fetch(req("/api/unfold", { method: "POST", body: validBody, headers: { "content-type": "application/json" } }), env);
    expect(res.status).toBe(401);
  });

  it("parses a clean JSON response from the model", async () => {
    const tree = { intent: "plan.trip()", summary: "a trip", root: { label: "plan.trip()", children: [] } };
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify(tree) }] }), { status: 200 })
    );
    const res = await app.fetch(req("/api/unfold", { method: "POST", body: validBody, headers }), env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(tree);
  });

  it("strips markdown fences from the model response", async () => {
    const tree = { intent: "x.y()", summary: "s", root: { label: "x.y()", children: [] } };
    const text = "```json\n" + JSON.stringify(tree) + "\n```";
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ content: [{ type: "text", text }] }), { status: 200 })
    );
    const res = await app.fetch(req("/api/unfold", { method: "POST", body: validBody, headers }), env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(tree);
  });

  it("returns 422 when the model returns non-JSON", async () => {
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ content: [{ type: "text", text: "sorry I cannot" }] }), { status: 200 })
    );
    const res = await app.fetch(req("/api/unfold", { method: "POST", body: validBody, headers }), env);
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error).toBe("parse_failed");
    expect(body.raw).toBe("sorry I cannot");
  });

  it("returns 422 when parsed JSON has no root field", async () => {
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ intent: "x", summary: "y" }) }] }), { status: 200 })
    );
    const res = await app.fetch(req("/api/unfold", { method: "POST", body: validBody, headers }), env);
    expect(res.status).toBe(422);
  });
});

describe("/api/generate", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  const body = JSON.stringify({
    model: "claude-sonnet-4-6",
    prompt: "plan a trip",
    intent: "plan.trip()",
    primState: { destination: "Lisbon", days: 3 },
  });
  const headers = { "x-anthropic-key": "sk-good", "content-type": "application/json" };

  it("returns 401 without key", async () => {
    const res = await app.fetch(req("/api/generate", { method: "POST", body, headers: { "content-type": "application/json" } }), env);
    expect(res.status).toBe(401);
  });

  it("returns text output on success", async () => {
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ content: [{ type: "text", text: "Three-day itinerary..." }] }), { status: 200 })
    );
    const res = await app.fetch(req("/api/generate", { method: "POST", body, headers }), env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ output: "Three-day itinerary..." });
  });

  it("returns 502 when upstream fails", async () => {
    fetchSpy.mockResolvedValueOnce(new Response("boom", { status: 500 }));
    const res = await app.fetch(req("/api/generate", { method: "POST", body, headers }), env);
    expect(res.status).toBe(502);
  });
});

describe("/api/generate-json", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  const body = JSON.stringify({
    model: "claude-sonnet-4-6",
    prompt: "plan a trip",
    intent: "plan.trip()",
    primState: { destination: "Lisbon", days: 3 },
  });
  const headers = { "x-anthropic-key": "sk-good", "content-type": "application/json" };

  it("returns 401 without key", async () => {
    const res = await app.fetch(req("/api/generate-json", { method: "POST", body, headers: { "content-type": "application/json" } }), env);
    expect(res.status).toBe(401);
  });

  it("returns parsed object on success", async () => {
    const obj = { destination: "Lisbon", days: [{ date: "2026-05-22", activities: ["walk Alfama"] }] };
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify(obj) }] }), { status: 200 })
    );
    const res = await app.fetch(req("/api/generate-json", { method: "POST", body, headers }), env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ json: obj });
  });

  it("strips markdown fences", async () => {
    const obj = { a: 1 };
    const text = "```json\n" + JSON.stringify(obj) + "\n```";
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ content: [{ type: "text", text }] }), { status: 200 })
    );
    const res = await app.fetch(req("/api/generate-json", { method: "POST", body, headers }), env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ json: obj });
  });

  it("returns 422 on non-JSON response", async () => {
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ content: [{ type: "text", text: "sorry" }] }), { status: 200 })
    );
    const res = await app.fetch(req("/api/generate-json", { method: "POST", body, headers }), env);
    expect(res.status).toBe(422);
  });
});

describe("/api/decompose", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  const body = JSON.stringify({
    model: "claude-sonnet-4-6",
    prompt: "plan a trip",
    intent: "plan.trip()",
    primState: { destination: "Lisbon", days: 3 },
  });
  const headers = { "x-anthropic-key": "sk-good", "content-type": "application/json" };

  it("returns 401 without key", async () => {
    const res = await app.fetch(req("/api/decompose", { method: "POST", body, headers: { "content-type": "application/json" } }), env);
    expect(res.status).toBe(401);
  });

  it("returns summary and briefs on success", async () => {
    const payload = {
      summary: "Three agents to plan the trip.",
      briefs: [
        { id: "flights", name: "research flights", role: "find flights", goal: "shortlist", intent_text: "find flights to Lisbon", system_prompt: "sp", user_message: "um", required_inputs: ["dates"], expected_output_schema: { flights: "array" }, tools_needed: ["web-search"] },
      ],
    };
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify(payload) }] }), { status: 200 })
    );
    const res = await app.fetch(req("/api/decompose", { method: "POST", body, headers }), env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(payload);
  });

  it("strips markdown fences", async () => {
    const payload = { summary: "s", briefs: [{ id: "a", name: "n", role: "r", goal: "g", intent_text: "i", system_prompt: "sp", user_message: "um", required_inputs: [], expected_output_schema: {}, tools_needed: [] }] };
    const text = "```json\n" + JSON.stringify(payload) + "\n```";
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ content: [{ type: "text", text }] }), { status: 200 })
    );
    const res = await app.fetch(req("/api/decompose", { method: "POST", body, headers }), env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(payload);
  });

  it("returns 422 when model returns non-JSON", async () => {
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ content: [{ type: "text", text: "sorry" }] }), { status: 200 })
    );
    const res = await app.fetch(req("/api/decompose", { method: "POST", body, headers }), env);
    expect(res.status).toBe(422);
  });

  it("returns 422 when briefs is missing", async () => {
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ summary: "only summary" }) }] }), { status: 200 })
    );
    const res = await app.fetch(req("/api/decompose", { method: "POST", body, headers }), env);
    expect(res.status).toBe(422);
  });

  it("returns 422 when briefs is not an array", async () => {
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ summary: "s", briefs: "not-an-array" }) }] }), { status: 200 })
    );
    const res = await app.fetch(req("/api/decompose", { method: "POST", body, headers }), env);
    expect(res.status).toBe(422);
  });
});
