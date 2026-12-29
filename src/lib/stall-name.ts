export const MAX_STALL_NAME_LENGTH = 40;

const WHITESPACE = /\s+/g;
// Control characters, unpaired surrogates, zero-width spaces and text-direction
// overrides. Joiners (U+200C, U+200D) stay: Indic scripts and emoji need them.
const UNSAFE = /[\p{Cc}\p{Cs}\u200B\u200E\u200F\u2028-\u202E\u2060-\u2069\uFEFF]/gu;
const LOOSE_ENDS = /^[\s\u200C\u200D]+|[\s\u200C\u200D]+$/g;

/** Makes a visitor-typed stall name safe to show, put in a URL, and prefill. */
export function cleanStallName(input: unknown): string {
  if (typeof input !== "string") return "";
  const text = input
    .replace(WHITESPACE, " ")
    .replace(UNSAFE, "")
    .replace(WHITESPACE, " ")
    .replace(LOOSE_ENDS, "");
  return Array.from(text)
    .slice(0, MAX_STALL_NAME_LENGTH)
    .join("")
    .replace(LOOSE_ENDS, "");
}
