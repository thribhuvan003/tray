import { describe, expect, it } from "vitest";
import { fitSign, type Measure } from "@/components/landing/sign-maker/fit-sign";

/** Every character is 60 wide at a 100 unit font size. */
const measure: Measure = (text) => ({
  left: 0,
  right: Array.from(text).length * 60,
  ascent: 70,
  descent: 20,
});
const box = { x: 100, y: 50, width: 800, height: 240, maxSize: 180, minSize: 60 };

function expectInside(name: string) {
  const { fontSize, lines } = fitSign(name, measure, box);
  for (const line of lines) {
    const width = (Array.from(line.text).length * 60 * fontSize) / 100;
    expect(line.x).toBeGreaterThanOrEqual(box.x - 0.5);
    expect(line.x + width).toBeLessThanOrEqual(box.x + box.width + 0.5);
    expect(line.y - (70 * fontSize) / 100).toBeGreaterThanOrEqual(box.y - 0.5);
    expect(line.y + (20 * fontSize) / 100).toBeLessThanOrEqual(box.y + box.height + 0.5);
  }
  return { fontSize, lines };
}

describe("fitSign", () => {
  it("does not blow a single character past the maximum size", () => {
    expect(expectInside("A").fontSize).toBe(180);
  });

  it("keeps a short name on one line", () => {
    expect(expectInside("Asha").lines).toHaveLength(1);
  });

  it("breaks a longer name between words", () => {
    const { lines } = expectInside("Sri Lakshmi Tiffin Centre");
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.map((line) => line.text).join(" ")).toBe("Sri Lakshmi Tiffin Centre");
  });

  it("never cuts an ordinary word, even when a full name has to be small", () => {
    const small = { x: 44, y: 48, width: 312, height: 168, maxSize: 96, minSize: 34 };
    const name = "Sri Venkateswara Tiffins and Juice Point";
    const { lines } = fitSign(name, measure, small);
    expect(lines.map((line) => line.text).join(" ")).toBe(name);
  });

  it("splits a 40 character name that has no spaces, losing nothing", () => {
    const name = "abcdefghij".repeat(4);
    const { lines, fontSize } = expectInside(name);
    expect(lines.map((line) => line.text).join("")).toBe(name);
    expect(fontSize).toBeGreaterThanOrEqual(60);
  });

  it("never splits inside a joined emoji", () => {
    const { lines } = expectInside("👨‍🍳".repeat(12));
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(line.text.replaceAll("👨‍🍳", "")).toBe("");
  });
});
