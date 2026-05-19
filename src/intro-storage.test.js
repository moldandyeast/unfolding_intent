import { describe, it, expect, beforeEach } from "vitest";
import { getIntroSeen, markIntroSeen } from "./intro-storage.js";

describe("intro-storage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("returns false when nothing is set", () => {
    expect(getIntroSeen()).toBe(false);
  });

  it("returns true after markIntroSeen()", () => {
    markIntroSeen();
    expect(getIntroSeen()).toBe(true);
  });

  it("is idempotent — calling markIntroSeen() twice is safe", () => {
    markIntroSeen();
    markIntroSeen();
    expect(getIntroSeen()).toBe(true);
  });

  it("uses the key 'intent_unfold_intro_seen'", () => {
    markIntroSeen();
    expect(localStorage.getItem("intent_unfold_intro_seen")).toBe("true");
  });
});
