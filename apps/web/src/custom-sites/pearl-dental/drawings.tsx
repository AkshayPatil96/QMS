const outline =
  'M100 34c-20-22-78-22-82 34-3 42 18 56 24 96 5 32 12 50 24 50 16 0 12-62 34-62s18 62 34 62c12 0 19-18 24-50 6-40 27-54 24-96-4-56-62-56-82-34z';
const ink = 'var(--ink)';
const coral = 'var(--coral)';

/** What each reason of the starting text shows on its tooth. */
const signs = {
  pain: (
    <path
      d="M196 8l-20 32h26l-20 34M4 8l20 32H-2l20 34"
      stroke={coral}
      strokeWidth="9"
    />
  ),
  gums: (
    <>
      <path
        d="M-6 150c30-26 54 10 76-10 18-16 42-16 60 0 22 20 46-16 76 10v64H-6z"
        fill={coral}
        stroke={ink}
        strokeWidth="9"
      />
      <path
        d="M100 84c14 20 20 28 20 38a20 20 0 0 1-40 0c0-10 6-18 20-38z"
        fill={ink}
      />
    </>
  ),
  stains: (
    <path
      d="M34 92c18-14 30 6 46-4s30-8 44 2 26-10 42 2c-4 18-14 28-20 40-22-12-32 6-50-2s-30 6-44-4c-8-12-16-20-18-34z"
      fill={coral}
    />
  ),
  crack: (
    <path d="M128 24l-22 34 24 18-20 38 14 14" stroke={coral} strokeWidth="9" />
  ),
  check: <path d="M64 92l26 26 50-54" stroke={ink} strokeWidth="13" />,
};

/** A tooth, with a sign of what is wrong when the reason has one. */
export const Tooth = ({ sign }: { sign?: string }) => (
  <svg
    className="tooth"
    viewBox="-20 0 240 230"
    fill="none"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={outline} fill="#fff" stroke={ink} strokeWidth="9" />
    {sign && Object.hasOwn(signs, sign) && signs[sign as keyof typeof signs]}
  </svg>
);

/** The large pictures on the fee cards. */
export const BigTooth = () => (
  <svg className="card-picture" viewBox="0 0 200 220" aria-hidden="true">
    <path d={outline} fill="#fff" />
    <path
      d="M44 66c4-18 16-24 28-24"
      fill="none"
      stroke="var(--deep)"
      strokeWidth="9"
      strokeLinecap="round"
    />
  </svg>
);

export const BigBrush = () => (
  <svg className="card-picture" viewBox="0 0 260 260" aria-hidden="true">
    <g transform="rotate(38 130 130)">
      <path
        d="M106 26a16 16 0 0 1 16-16h16a16 16 0 0 1 16 16v60a16 16 0 0 1-6 12v166a18 18 0 0 1-36 0V98a16 16 0 0 1-6-12z"
        fill={coral}
      />
      <path
        d="M72 24.500h32M72 43.500h32M72 62.500h32M72 81.500h32"
        stroke="#fff"
        strokeWidth="13"
        strokeLinecap="round"
      />
    </g>
    <g fill="#fff">
      <circle cx="58" cy="74" r="15" />
      <circle cx="30" cy="112" r="9" />
      <circle cx="86" cy="126" r="7" />
    </g>
  </svg>
);
