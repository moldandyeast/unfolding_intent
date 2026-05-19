import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { getModels, unfold, generate, generateJson, decompose, ApiError } from "./api.js";

describe("api", () => {
  let fetchSpy;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("anthropic_key", "sk-test");
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  describe("getModels", () => {
    it("GETs /api/models with the key header and returns models array", async () => {
      const models = [{ id: "claude-sonnet-4-6", display_name: "Sonnet 4.6", created_at: "2026-02-01T00:00:00Z" }];
      fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ models }), { status: 200 }));
      const result = await getModels();
      expect(result).toEqual(models);
      const [url, init] = fetchSpy.mock.calls[0];
      expect(url).toBe("/api/models");
      expect(new Headers(init.headers).get("x-anthropic-key")).toBe("sk-test");
    });

    it("throws ApiError on 401", async () => {
      fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ error: "invalid_key" }), { status: 401 }));
      await expect(getModels()).rejects.toMatchObject({ name: "ApiError", status: 401, code: "invalid_key" });
    });

    it("throws ApiError if no key is in storage", async () => {
      localStorage.clear();
      await expect(getModels()).rejects.toMatchObject({ status: 401, code: "missing_key" });
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  describe("unfold", () => {
    it("POSTs /api/unfold with model + prompt and returns parsed body", async () => {
      const tree = { intent: "x.y()", summary: "s", root: { label: "x.y()", children: [] } };
      fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify(tree), { status: 200 }));
      const result = await unfold({ model: "claude-sonnet-4-6", prompt: "do x" });
      expect(result).toEqual(tree);
      const [url, init] = fetchSpy.mock.calls[0];
      expect(url).toBe("/api/unfold");
      expect(init.method).toBe("POST");
      expect(JSON.parse(init.body)).toEqual({ model: "claude-sonnet-4-6", prompt: "do x" });
    });

    it("throws ApiError on 422 with raw text", async () => {
      fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ error: "parse_failed", raw: "no" }), { status: 422 }));
      await expect(unfold({ model: "m", prompt: "p" })).rejects.toMatchObject({ status: 422, code: "parse_failed" });
    });
  });

  describe("generate", () => {
    it("POSTs /api/generate and returns output string", async () => {
      fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ output: "result text" }), { status: 200 }));
      const result = await generate({ model: "m", prompt: "p", intent: "i", primState: { a: 1 } });
      expect(result).toBe("result text");
      const [url, init] = fetchSpy.mock.calls[0];
      expect(url).toBe("/api/generate");
      expect(init.method).toBe("POST");
      expect(JSON.parse(init.body)).toEqual({ model: "m", prompt: "p", intent: "i", primState: { a: 1 } });
    });
  });

  describe("generateJson", () => {
    it("POSTs /api/generate-json and returns the json field", async () => {
      const obj = { destination: "Lisbon", days: 3 };
      fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ json: obj }), { status: 200 }));
      const result = await generateJson({ model: "m", prompt: "p", intent: "i", primState: { a: 1 } });
      expect(result).toEqual(obj);
      const [url, init] = fetchSpy.mock.calls[0];
      expect(url).toBe("/api/generate-json");
      expect(init.method).toBe("POST");
      expect(JSON.parse(init.body)).toEqual({ model: "m", prompt: "p", intent: "i", primState: { a: 1 } });
    });

    it("throws ApiError on 422", async () => {
      fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ error: "parse_failed", raw: "no" }), { status: 422 }));
      await expect(generateJson({ model: "m", prompt: "p", intent: "i", primState: {} })).rejects.toMatchObject({ status: 422, code: "parse_failed" });
    });
  });

  describe("decompose", () => {
    it("POSTs /api/decompose and returns { summary, briefs }", async () => {
      const payload = {
        summary: "Two agents.",
        briefs: [
          { id: "flights", name: "research flights", role: "r", goal: "g", intent_text: "i", system_prompt: "sp", user_message: "um", required_inputs: [], expected_output_schema: {}, tools_needed: [] },
        ],
      };
      fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify(payload), { status: 200 }));
      const result = await decompose({ model: "m", prompt: "p", intent: "i", primState: { a: 1 } });
      expect(result).toEqual(payload);
      const [url, init] = fetchSpy.mock.calls[0];
      expect(url).toBe("/api/decompose");
      expect(init.method).toBe("POST");
      expect(JSON.parse(init.body)).toEqual({ model: "m", prompt: "p", intent: "i", primState: { a: 1 } });
    });

    it("throws ApiError on 422 with raw text", async () => {
      fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ error: "parse_failed", raw: "no" }), { status: 422 }));
      await expect(decompose({ model: "m", prompt: "p", intent: "i", primState: {} })).rejects.toMatchObject({ status: 422, code: "parse_failed" });
    });

    it("throws ApiError on 401", async () => {
      fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ error: "invalid_key" }), { status: 401 }));
      await expect(decompose({ model: "m", prompt: "p", intent: "i", primState: {} })).rejects.toMatchObject({ status: 401, code: "invalid_key" });
    });
  });
});
