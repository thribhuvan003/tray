const SIZES = {
  wide: { width: 1000, height: 262, phone: 46, cart: 898, scale: 1, order: 188, crest: -18, tray: 52 },
  tall: { width: 360, height: 196, phone: 30, cart: 295, scale: 0.64, order: 146, crest: -14, tray: 30 },
};

function Phone() {
  return (
    <g>
      <rect x="-46" y="-168" width="92" height="168" rx="14" fill="var(--ink)" />
      <rect x="-38" y="-156" width="76" height="144" rx="6" fill="#fff" />
      <text y="-92" textAnchor="middle" className="lp-path-amount">
        ₹95
      </text>
      <rect x="-28" y="-60" width="56" height="28" rx="4" fill="var(--leaf)" />
      <path d="M-9-46L-2-39L10-52" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

function Cart() {
  const stripes = [0, 1, 2, 3, 4, 5];
  return (
    <g>
      <path d="M-74-126V-20M74-126V-20" stroke="var(--ink)" strokeWidth="7" />
      <path d="M-84-168H84L100-128H-100Z" fill="var(--peacock)" />
      {stripes.map((stripe) => {
        const x = -100 + (stripe * 200) / 6;
        const top = -84 + stripe * 28;
        const fill = stripe % 2 ? "#fff" : "var(--marigold)";
        return (
          <path
            key={stripe}
            d={`M${top}-168H${top + 28}L${(x + 33.4).toFixed(1)}-128V-122a16.7 14 0 0 1-33.4 0V-128Z`}
            fill={fill}
            stroke="var(--ink)"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        );
      })}
      <path d="M-52-86H-10L-16-68H-46Z" fill="var(--ink)" />
      <path d="M-54-88C-46-102-16-102-8-88Z" fill="var(--marigold)" stroke="var(--ink)" strokeWidth="3" />
      <path d="M22-98H48L44-68H26Z" fill="#fff" stroke="var(--ink)" strokeWidth="3" />
      <path d="M24-88H46L43-70H27Z" fill="#b8632a" />
      <rect x="-94" y="-68" width="188" height="46" rx="4" fill="var(--peacock)" stroke="var(--ink)" strokeWidth="3" />
      <path d="M-80-45H80" stroke="var(--marigold)" strokeWidth="5" strokeDasharray="1 15.9" strokeLinecap="round" />
      {[-54, 54].map((x) => (
        <g key={x} transform={`translate(${x} -17)`}>
          <circle r="17" fill="var(--enamel)" stroke="var(--ink)" strokeWidth="6" />
          <path d="M-15 0H15M0-15V15" stroke="var(--ink)" strokeWidth="3" />
        </g>
      ))}
    </g>
  );
}

function Route({ size }: { size: keyof typeof SIZES }) {
  const { width, height, phone, cart, scale, order, crest, tray } = SIZES[size];
  const base = height - 4;
  const from = phone + 46 * scale;
  const to = cart - 92 * scale;
  const middle = (from + to) / 2;
  const start = base - 128 * scale;
  const end = base - 146 * scale;
  const reach = (to - from) * 0.2;
  // Height of the curve where the coin sits, halfway along.
  const coin = (start + end + 6 * crest) / 8;
  return (
    <svg
      className={`lp-path-${size}`}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="In direct UPI mode the payment goes from the customer straight to your stall's UPI ID. Only the order passes through Tray."
    >
      <path className="lp-path-order" d={`M${from} ${order}H${to + 24 * scale}`} />
      <path
        className="lp-path-money"
        pathLength="1"
        d={`M${from - 4} ${start}C${from + reach} ${crest} ${to - reach} ${crest} ${to} ${end}`}
      />
      <g className="lp-path-coin" transform={`translate(${middle} ${coin}) scale(${scale})`}>
        <circle r="34" />
        <path d="M-12-15H13M-12-5H13M-12-15H-3C11-15 11 5-3 5H-11L9 20" />
      </g>
      <rect
        x={middle - tray * 1.25}
        y={order - tray / 2}
        width={tray * 2.5}
        height={tray}
        fill="var(--enamel)"
      />
      <text className="lp-path-tray" x={middle} y={order + tray * 0.24} fontSize={tray * 0.86} textAnchor="middle">
        Tray
      </text>
      <g transform={`translate(${phone} ${base}) scale(${scale})`}>
        <Phone />
      </g>
      <g transform={`translate(${cart} ${base}) scale(${scale})`}>
        <Cart />
      </g>
    </svg>
  );
}

/** The money goes over Tray to the stall; only the order goes through it. */
export function PaymentPath() {
  return (
    <figure className="lp-path">
      <Route size="wide" />
      <Route size="tall" />
      <figcaption className="lp-path-labels">
        <p>
          <strong>Customer</strong> pays from any UPI app
        </p>
        <p>
          <strong>Tray</strong> passes on the order
        </p>
        <p>
          <strong>Your stall</strong> is paid at its own UPI ID
        </p>
      </figcaption>
    </figure>
  );
}
