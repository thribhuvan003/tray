import QRCode from "react-qr-code";
import type { SignBox, SignLayout } from "./fit-sign";
import type { Paint } from "./paints";

export const SAMPLE_MENU_URL = "https://trayy.vercel.app/demo/student";

type Shape = {
  width: number;
  height: number;
  band: number;
  box: SignBox;
  ornament: { x: number; y: number; scale: number };
  plate: { x: number; y: number; size: number };
};

/** The same board painted for a wide wall and for a narrow cart. */
export const SHAPES = {
  wide: {
    width: 1200,
    height: 440,
    band: 44,
    box: { x: 92, y: 76, width: 760, height: 200, maxSize: 168, minSize: 58 },
    ornament: { x: 472, y: 340, scale: 1 },
    plate: { x: 896, y: 92, size: 212 },
  },
  tall: {
    width: 400,
    height: 540,
    band: 26,
    box: { x: 44, y: 48, width: 312, height: 168, maxSize: 96, minSize: 34 },
    ornament: { x: 200, y: 252, scale: 0.54 },
    plate: { x: 116, y: 292, size: 168 },
  },
} satisfies Record<string, Shape>;

export type ShapeName = keyof typeof SHAPES;

// Two leaves growing from one stem point, so the border reads as a garland.
const LEAF = "M-13 0C-9-9 3-14 15-11C11-3-1 3-13 0Z";

/** Petals and dots along one edge, spaced so they always end cleanly at the corners. */
function Edge({ length, paint, scale }: { length: number; paint: Paint; scale: number }) {
  const count = Math.max(1, Math.round(length / (46 * scale)));
  const step = length / count;
  return Array.from({ length: count }, (_, index) => (
    <g key={index} transform={`translate(${((index + 0.5) * step).toFixed(1)} 0) scale(${scale})`}>
      <path d={LEAF} fill={paint.petal} />
      <path d={LEAF} fill={paint.petal} transform="scale(1 -1)" />
      {index < count - 1 ? <circle cx={step / scale / 2 - 2} r="4" fill={paint.dot} /> : null}
    </g>
  ));
}

function Corner({ x, y, scale, paint }: { x: number; y: number; scale: number; paint: Paint }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {[45, 135, 225, 315].map((angle) => (
        <path
          key={angle}
          transform={`rotate(${angle})`}
          d="M3 0C6-9 14-9 20 0C14 9 6 9 3 0Z"
          fill={paint.petal}
        />
      ))}
      <circle r="4.4" fill={paint.dot} />
    </g>
  );
}

function Border({ shape, paint }: { shape: Shape; paint: Paint }) {
  const { width, height, band } = shape;
  const scale = band / 44;
  const mid = 12 * scale + band / 2;
  const far = band + 12 * scale;
  const across = width - far * 2;
  const down = height - far * 2;
  return (
    <>
      <rect
        x={12 * scale}
        y={12 * scale}
        width={width - 24 * scale}
        height={height - 24 * scale}
        rx={6 * scale}
        fill="none"
        stroke={paint.petal}
        strokeWidth={4 * scale}
      />
      <rect
        x={far}
        y={far}
        width={across}
        height={down}
        rx={4 * scale}
        fill="none"
        stroke={paint.dot}
        strokeWidth={3 * scale}
      />
      <g transform={`translate(${far} ${mid})`}>
        <Edge length={across} paint={paint} scale={scale} />
      </g>
      <g transform={`translate(${far} ${height - mid})`}>
        <Edge length={across} paint={paint} scale={scale} />
      </g>
      <g transform={`translate(${mid} ${far}) rotate(90)`}>
        <Edge length={down} paint={paint} scale={scale} />
      </g>
      <g transform={`translate(${width - mid} ${far}) rotate(90)`}>
        <Edge length={down} paint={paint} scale={scale} />
      </g>
      {[mid, width - mid].map((x) =>
        [mid, height - mid].map((y) => (
          <Corner key={`${x}-${y}`} x={x} y={y} scale={scale} paint={paint} />
        )),
      )}
    </>
  );
}

function Scroll({ paint }: { paint: Paint }) {
  return (
    <g fill={paint.petal}>
      <path d="M44 6C78-26 128-24 164-2C190 14 214 20 228 6C238-6 230-20 217-18C207-16 206-4 215-3C207 4 196-2 198-14C201-30 226-34 240-18C254 0 240 27 210 27C184 27 168 15 148 4C116-14 78-14 44 6Z" />
      <path d="M96-17C104-34 122-38 138-32C130-20 114-14 96-17Z" />
      <path d="M150 8C146 24 130 32 112 28C118 14 132 6 150 8Z" />
      <circle cx="90" cy="16" r="4.5" fill={paint.dot} />
      <circle cx="164" cy="-24" r="4.5" fill={paint.dot} />
      <circle cx="258" cy="0" r="4.5" fill={paint.dot} />
    </g>
  );
}

/** A cutting-chai glass between two brush scrolls. */
function Ornament({ shape, paint }: { shape: Shape; paint: Paint }) {
  const { x, y, scale } = shape.ornament;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <Scroll paint={paint} />
      <g transform="scale(-1 1)">
        <Scroll paint={paint} />
      </g>
      <path d="M-23-30H23L16 34H-16Z" fill="#f6faf8" stroke={paint.shade} strokeWidth="3" strokeLinejoin="round" />
      <path d="M-19-14H19L14 29H-14Z" fill="#b8632a" />
      <path d="M-19-14H19L18-8H-18Z" fill="#e0a063" />
      <path d="M-9-6L-6 27M0-6V27M9-6L6 27" stroke="#8d4618" strokeWidth="2.4" fill="none" />
    </g>
  );
}

function Plate({ shape, paint }: { shape: Shape; paint: Paint }) {
  const { x, y, size } = shape.plate;
  const pad = size * 0.09;
  const label = size * 0.2;
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={size}
        height={size + label}
        rx="6"
        fill="#ffffff"
        stroke={paint.dot}
        strokeWidth="4"
      />
      <QRCode
        x={x + pad}
        y={y + pad}
        size={size - pad * 2}
        value={SAMPLE_MENU_URL}
        level="M"
        fgColor="#06323f"
        bgColor="#ffffff"
      />
      <text
        x={x + size / 2}
        y={y + size + label * 0.45}
        textAnchor="middle"
        fontSize={size * 0.115}
        fontWeight="700"
        fill="#06323f"
      >
        Sample menu
      </text>
    </g>
  );
}

export function Sign({
  name,
  shapeName,
  paint,
  layout,
}: {
  name: string;
  shapeName: ShapeName;
  paint: Paint;
  layout: SignLayout;
}) {
  const shape = SHAPES[shapeName];
  const { width, height } = shape;
  const filterId = `sign-paint-${shapeName}`;
  // Letters stand about a sixteenth of their height off the board.
  const depth = Math.min(10, Math.max(3, layout.fontSize / 16));
  const unit = depth / 8;
  const shine = Math.max(1, layout.fontSize / 55);
  return (
    <svg
      className={`sm-sign sm-sign-${shapeName}`}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Painted sign reading ${name}, with a QR code marked Sample menu`}
    >
      <defs>
        <filter
          id={filterId}
          filterUnits="userSpaceOnUse"
          x="0"
          y="0"
          width={width}
          height={height}
          colorInterpolationFilters="sRGB"
        >
          {/* Drop shade: the letter's silhouette dragged down and to the right. */}
          <feOffset in="SourceAlpha" dx={unit} dy={unit} result="s1" />
          <feMerge result="m1">
            <feMergeNode in="SourceAlpha" />
            <feMergeNode in="s1" />
          </feMerge>
          <feOffset in="m1" dx={unit * 2} dy={unit * 2} result="s2" />
          <feMerge result="m2">
            <feMergeNode in="m1" />
            <feMergeNode in="s2" />
          </feMerge>
          <feOffset in="m2" dx={unit * 4} dy={unit * 4} result="s4" />
          <feMerge result="m4">
            <feMergeNode in="m2" />
            <feMergeNode in="s4" />
          </feMerge>
          <feFlood floodColor={paint.shade} />
          <feComposite in2="m4" operator="in" result="shade" />
          {/* Shine: one lighter brush line on the upper-left edge. */}
          <feOffset in="SourceAlpha" dx={shine} dy={shine} result="inner" />
          <feComposite in="SourceAlpha" in2="inner" operator="out" result="edge" />
          <feFlood floodColor={paint.shine} />
          <feComposite in2="edge" operator="in" result="shine" />
          <feMerge>
            <feMergeNode in="shade" />
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="shine" />
          </feMerge>
        </filter>
      </defs>
      <rect width={width} height={height} rx="10" fill={paint.board} />
      <Border shape={shape} paint={paint} />
      <g className="sm-letters" filter={`url(#${filterId})`} fontSize={layout.fontSize} fill={paint.letter}>
        {layout.lines.map((line, index) => (
          <text key={index} x={line.x} y={line.y} xmlSpace="preserve">
            {line.text}
          </text>
        ))}
      </g>
      <Ornament shape={shape} paint={paint} />
      <Plate shape={shape} paint={paint} />
    </svg>
  );
}
