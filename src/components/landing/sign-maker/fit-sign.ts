/** Ink extents of a line of text at a font size of 100. */
export type Ink = { left: number; right: number; ascent: number; descent: number };
export type Measure = (text: string) => Ink;
export type SignBox = {
  x: number;
  y: number;
  width: number;
  height: number;
  maxSize: number;
  /** Below this, a long word is split across lines instead of shrunk further. */
  minSize: number;
};
export type SignLayout = {
  fontSize: number;
  lines: { text: string; x: number; y: number }[];
};

const MAX_LINES = 4;
const LINE_GAP = 14;

function graphemes(text: string) {
  return typeof Intl.Segmenter === "function"
    ? Array.from(new Intl.Segmenter().segment(text), (part) => part.segment)
    : Array.from(text);
}

/** Splits parts into `count` lines, keeping the longest line as short as possible. */
function breakInto(parts: string[], count: number, glue: string, measure: Measure) {
  let best: { lines: string[]; widest: number } | null = null;
  const visit = (start: number, left: number, lines: string[], widest: number) => {
    if (best && widest >= best.widest) return;
    if (left === 0) {
      if (start === parts.length) best = { lines, widest };
      return;
    }
    const lastEnd = parts.length - (left - 1);
    for (let end = left === 1 ? parts.length : start + 1; end <= lastEnd; end += 1) {
      const text = parts.slice(start, end).join(glue);
      const ink = measure(text);
      visit(end, left - 1, [...lines, text], Math.max(widest, ink.left + ink.right));
    }
  };
  visit(0, count, [], 0);
  return (best as { lines: string[]; widest: number } | null)?.lines ?? null;
}

function layOut(lines: string[], measure: Measure, box: SignBox): SignLayout {
  const inks = lines.map(measure);
  const ascent = Math.max(...inks.map((ink) => ink.ascent));
  const descent = Math.max(...inks.map((ink) => ink.descent));
  const widest = Math.max(1, ...inks.map((ink) => ink.left + ink.right));
  const pitch = ascent + descent + LINE_GAP;
  const tall = Math.max(1, pitch * lines.length - LINE_GAP);
  const fontSize = Math.min(
    box.maxSize,
    (box.width / widest) * 100,
    (box.height / tall) * 100,
  );
  const scale = fontSize / 100;
  const top = box.y + (box.height - tall * scale) / 2;
  const centre = box.x + box.width / 2;
  return {
    fontSize,
    lines: lines.map((text, index) => ({
      text,
      x: centre - ((inks[index].right - inks[index].left) / 2) * scale,
      y: top + (ascent + pitch * index) * scale,
    })),
  };
}

/** Finds the line breaks that let the name be painted largest inside the box. */
export function fitSign(name: string, measure: Measure, box: SignBox): SignLayout {
  let best = layOut([name], measure, box);
  const tryParts = (parts: string[], glue: string) => {
    for (let count = 2; count <= Math.min(MAX_LINES, parts.length); count += 1) {
      const lines = breakInto(parts, count, glue, measure);
      if (!lines) continue;
      const layout = layOut(lines, measure, box);
      if (layout.fontSize > best.fontSize * 1.08) best = layout;
    }
  };
  const words = name.split(" ");
  tryParts(words, " ");
  const hasOverlongWord = words.some((word) => {
    const ink = measure(word);
    return ((ink.left + ink.right) * box.minSize) / 100 > box.width;
  });
  if (hasOverlongWord) tryParts(graphemes(name), "");
  return best;
}
