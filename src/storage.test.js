import { describe, it, expect, beforeEach } from "vitest";
import { getKey, setKey, clearKey } from "./storage.js";

describe("storage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("returns empty string when no key is set", () => {
    expect(getKey()).toBe("");
  });

  it("round-trips a saved key", () => {
    setKey("sk-test-abc");
    expect(getKey()).toBe("sk-test-abc");
  });

  it("trims whitespace on set", () => {
    setKey("  sk-test-xyz  \n");
    expect(getKey()).toBe("sk-test-xyz");
  });

  it("treats empty string as a clear", () => {
    setKey("sk-real");
    setKey("");
    expect(getKey()).toBe("");
  });

  it("clearKey removes the entry", () => {
    setKey("sk-real");
    clearKey();
    expect(getKey()).toBe("");
    expect(localStorage.getItem("anthropic_key")).toBeNull();
  });
});
