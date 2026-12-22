import { describe, expect, it } from "vitest";
import { QUICK_COMMANDS, activeCommand, applyCommand, commandHint } from "../components/CommandBar";

describe("quick commands", () => {
  it("has all six commands", () => {
    expect(QUICK_COMMANDS.map((c) => c.cmd)).toEqual(["/pdf", "/web", "/dono", "/task", "/mail", "/event"]);
  });

  it("adds a command in front of empty or plain text", () => {
    expect(applyCommand("", "/web")).toBe("/web ");
    expect(applyCommand("  aaj ki khabar", "/web")).toBe("/web aaj ki khabar");
  });

  it("replaces an existing quick command and keeps the rest", () => {
    expect(applyCommand("/web aaj ki khabar", "/pdf")).toBe("/pdf aaj ki khabar");
    expect(applyCommand("/MAIL", "/event")).toBe("/event ");
  });

  it("does not treat unknown slash words as commands", () => {
    expect(applyCommand("/xyz hello", "/dono")).toBe("/dono /xyz hello");
    expect(activeCommand("/xyz hello")).toBeNull();
  });

  it("finds the active command and its hint", () => {
    expect(activeCommand("/event kal 5 baje")).toBe("/event");
    expect(commandHint("/mail ravi@example.com")).toContain("Gmail draft");
    expect(commandHint("hello")).toBeNull();
  });
});
