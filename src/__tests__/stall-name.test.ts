import { describe, expect, it } from "vitest";
import { cleanStallName } from "@/lib/stall-name";

describe("cleanStallName", () => {
  it("trims and collapses whitespace, including tabs and newlines", () => {
    expect(cleanStallName("  Asha\t Tiffin\n\nCentre ")).toBe("Asha Tiffin Centre");
  });

  it("removes control characters and hidden direction marks", () => {
    expect(cleanStallName("Asha\u0000\u0007 T\u202Eif\u200Bfin\u2069")).toBe("Asha Tiffin");
  });

  it.each([undefined, null, 42, {}, ["Asha", "Ravi"]])("returns an empty name for %j", (input) => {
    expect(cleanStallName(input)).toBe("");
  });

  it("returns an empty name when only invisible characters are left", () => {
    expect(cleanStallName(" \u200D\u200B\n ")).toBe("");
  });

  it("limits the name to 40 code points without splitting an emoji", () => {
    const name = cleanStallName("🍛".repeat(60));
    expect(Array.from(name)).toHaveLength(40);
    expect(name.endsWith("🍛")).toBe(true);
  });

  it("does not leave a trailing space or joiner at the cut", () => {
    expect(cleanStallName("a".repeat(39) + " b")).toBe("a".repeat(39));
    expect(cleanStallName("a".repeat(39) + "\u200Db")).toBe("a".repeat(39));
  });

  it("keeps joiners that Indic scripts and emoji need", () => {
    expect(cleanStallName("शर्मा चाय")).toBe("शर्मा चाय");
    expect(cleanStallName("రాజు టిఫిన్స్")).toBe("రాజు టిఫిన్స్");
    expect(cleanStallName("క్\u200Cష 👨‍🍳")).toBe("క్\u200Cష 👨‍🍳");
  });

  it("drops broken surrogates so the name can always go in a URL", () => {
    const name = cleanStallName("Chai\uD83C stall");
    expect(name).toBe("Chai stall");
    expect(() => encodeURIComponent(name)).not.toThrow();
  });
});
