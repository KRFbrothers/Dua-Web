import { describe, expect, it, vi } from "vitest";
import { clearSession, loadSession, onSessionChange, saveSession } from "../auth/session";

describe("session", () => {
  it("saves and loads a token until it expires", () => {
    const now = 1_000_000;
    saveSession("jwt", 60, now);
    expect(loadSession(now + 30 * 60_000)).toEqual({ token: "jwt", expiresAt: now + 3_600_000 });
    // 1 minute skew: expiry se pehle hi purana
    expect(loadSession(now + 59.5 * 60_000)).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("clears corrupted storage", () => {
    localStorage.setItem("dua.session.v1", "{bad");
    expect(loadSession()).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("notifies listeners on save and clear", () => {
    const fn = vi.fn();
    const off = onSessionChange(fn);
    saveSession("a", 10);
    clearSession();
    clearSession(); // kuch tha hi nahi: dobara notify nahi
    off();
    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn).toHaveBeenLastCalledWith(null);
  });
});
