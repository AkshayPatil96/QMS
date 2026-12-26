import type { SitePictures } from '@qms/types';
import type { ReactNode } from 'react';

// Flat drawings in the colours of the chosen palette (see site-look.ts). Each
// one is 320 by 270 with a disc behind it, whose colour comes from --shade.
const dark = 'var(--text)';
const mid = 'var(--door)';
const accent = 'var(--roof)';
const warm = 'var(--sun)';
const line = {
  fill: 'none',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const leaf = 'M0 0C-6-34 14-62 46-70 54-36 34-6 0 0z';

const stethoscope = (
  <>
    <g {...line} stroke={dark} strokeWidth="15">
      <path d="M48 40H26C14 40 8 48 8 60c0 70 34 104 78 104s78-34 78-104c0-12-6-20-18-20h-22" />
      <path d="M86 164c0 62 40 84 88 84 60 0 92-32 92-88" />
    </g>
    <circle cx="266" cy="126" r="44" fill={dark} />
    <circle cx="266" cy="126" r="25" fill={accent} />
  </>
);

const heart = (
  <>
    <path
      d="M160 226C84 176 62 130 86 94c20-28 56-22 74 10 18-32 54-38 74-10 24 36 2 82-74 132z"
      fill={mid}
    />
    <path
      d="M40 150h72l16-34 24 66 20-46 9 14h99"
      {...line}
      stroke="#fff"
      strokeWidth="11"
    />
  </>
);

const clipboard = (
  <>
    <rect x="94" y="52" width="132" height="184" rx="18" fill={mid} />
    <rect x="108" y="70" width="104" height="152" rx="8" fill="#fff" />
    <rect x="130" y="36" width="60" height="32" rx="12" fill={dark} />
    <g {...line} strokeWidth="8">
      <path
        d="M122 106l8 8 14-18M122 146l8 8 14-18M122 186l8 8 14-18"
        stroke={accent}
      />
      <path d="M158 106h38M158 146h38M158 186h26" stroke={dark} />
    </g>
  </>
);

const teddy = (
  <>
    <g fill={mid}>
      <circle cx="102" cy="92" r="34" />
      <circle cx="218" cy="92" r="34" />
      <circle cx="160" cy="150" r="88" />
      <path d="M56 270c8-34 50-52 104-52s96 18 104 52z" />
    </g>
    <g fill={warm}>
      <circle cx="102" cy="92" r="16" />
      <circle cx="218" cy="92" r="16" />
      <ellipse cx="160" cy="176" rx="44" ry="34" />
      <circle cx="128" cy="132" r="8" />
      <circle cx="192" cy="132" r="8" />
    </g>
    <path
      d="M148 164h24l-12 13zM160 177v10m-14 2c6 8 22 8 28 0"
      fill={dark}
      stroke={dark}
      strokeWidth="5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </>
);

const toothShape =
  'M160 70c-22-16-74-16-82 28-7 38 15 58 20 92 4 28 11 50 26 50 20 0 14-56 36-56s16 56 36 56c15 0 22-22 26-50 5-34 27-54 20-92-8-44-60-44-82-28z';

const tooth = (
  <>
    <path d={toothShape} fill="#fff" />
    <circle cx="134" cy="126" r="8" fill={dark} />
    <circle cx="186" cy="126" r="8" fill={dark} />
    <path
      d="M142 148c8 12 28 12 36 0"
      {...line}
      stroke={dark}
      strokeWidth="7"
    />
    <path
      d="M264 34c3 18 8 23 26 26-18 3-23 8-26 26-3-18-8-23-26-26 18-3 23-8 26-26z"
      fill={accent}
    />
  </>
);

const toothbrush = (
  <g transform="rotate(-24 160 140)">
    <rect x="14" y="148" width="292" height="26" rx="13" fill={mid} />
    <g fill="#fff">
      <rect x="196" y="110" width="20" height="42" rx="5" />
      <rect x="220" y="110" width="20" height="42" rx="5" />
      <rect x="244" y="110" width="20" height="42" rx="5" />
      <rect x="268" y="110" width="20" height="42" rx="5" />
    </g>
    <path
      d="M192 112c0-16 14-22 26-16 6-20 36-20 40 0 16-10 36 0 34 16z"
      fill={accent}
    />
  </g>
);

const mirror = (
  <>
    <path d="M196 176l68 74" {...line} stroke={mid} strokeWidth="20" />
    <circle cx="146" cy="122" r="86" fill={dark} />
    <circle cx="146" cy="122" r="70" fill="var(--sky)" />
    <path d={toothShape} fill="#fff" transform="translate(66 48) scale(.5)" />
    <path
      d="M100 96c6-14 16-24 30-28"
      {...line}
      stroke="#fff"
      strokeWidth="9"
    />
  </>
);

const ball = (
  <>
    <circle cx="146" cy="138" r="96" fill={mid} />
    <g {...line} stroke={warm} strokeWidth="9">
      <path d="M58 104c52 26 126 26 178 0M58 172c52-26 126-26 178 0" />
      <path d="M146 44v188" />
    </g>
    <g fill={dark}>
      <rect x="196" y="224" width="88" height="14" rx="7" />
      <rect x="196" y="200" width="22" height="62" rx="9" />
      <rect x="262" y="200" width="22" height="62" rx="9" />
    </g>
  </>
);

const spine = (
  <>
    <g fill={accent}>
      <circle cx="166" cy="68" r="11" />
      <circle cx="176" cy="104" r="12" />
      <circle cx="172" cy="142" r="13" />
      <circle cx="156" cy="180" r="13" />
      <circle cx="146" cy="218" r="13" />
    </g>
    <g fill={dark}>
      <rect x="124" y="36" width="76" height="24" rx="12" />
      <rect x="130" y="74" width="86" height="24" rx="12" />
      <rect x="130" y="112" width="92" height="25" rx="12" />
      <rect x="114" y="149" width="98" height="26" rx="13" />
      <rect x="98" y="187" width="100" height="26" rx="13" />
      <rect x="94" y="226" width="104" height="27" rx="13" />
    </g>
  </>
);

const stretch = (
  <>
    <g {...line} strokeWidth="26">
      <path d="M158 178l-44 74M158 178l58 70" stroke={dark} />
      <path d="M170 104c2 30-2 52-12 74" stroke={mid} strokeWidth="42" />
      <path
        d="M176 98c-6-30-32-52-66-56M178 104c26 16 40 34 44 58"
        stroke={mid}
      />
    </g>
    <circle cx="196" cy="56" r="27" fill={accent} />
  </>
);

const mortar = (
  <>
    <path d="M206 126l46-92" {...line} stroke={mid} strokeWidth="24" />
    <g fill="var(--tree)">
      <path d={leaf} transform="translate(130 134) rotate(-44)" />
      <path d={leaf} transform="translate(158 134) rotate(-14)" />
    </g>
    <path d="M74 130h172c0 56-32 92-86 92s-86-36-86-92z" fill="#fff" />
    <rect x="62" y="122" width="196" height="22" rx="11" fill={dark} />
    <path d="M118 222h84l10 22H108z" fill={dark} />
  </>
);

const sprig = (
  <>
    <path
      d="M150 252c-2-62 8-130 34-196"
      {...line}
      stroke={dark}
      strokeWidth="8"
    />
    <g fill={mid}>
      <path d={leaf} transform="translate(183 60) rotate(-34) scale(.86)" />
      <path d={leaf} transform="translate(168 112) rotate(16)" />
      <path d={leaf} transform="translate(166 116) rotate(-86)" />
      <path d={leaf} transform="translate(155 170) rotate(22) scale(1.16)" />
      <path d={leaf} transform="translate(154 176) rotate(-92) scale(1.16)" />
    </g>
  </>
);

const oil = (
  <>
    <rect x="132" y="30" width="56" height="34" rx="9" fill={accent} />
    <path
      d="M136 60h48v30c0 14 36 24 36 60v72c0 14-8 22-22 22h-76c-14 0-22-8-22-22v-72c0-36 36-46 36-60z"
      fill="#fff"
    />
    <path
      d="M100 164c20-12 40 12 60 0s40 12 60 0v58c0 14-8 22-22 22h-76c-14 0-22-8-22-22z"
      fill={mid}
    />
    <path
      d="M160 178c16 20 22 28 22 38a22 22 0 0 1-44 0c0-10 6-18 22-38z"
      fill={warm}
    />
  </>
);

const tubes = (
  <>
    {[78, 138, 198].map((x, index) => (
      <g key={x}>
        <path d={`M${x} 60h44v132a22 22 0 0 1-44 0z`} fill="#fff" />
        <path
          d={`M${x} ${[124, 98, 146][index]}h44v${[68, 94, 46][index]}a22 22 0 0 1-44 0z`}
          fill={[accent, mid, 'var(--tree)'][index]}
        />
        <rect x={x - 6} y="48" width="56" height="16" rx="8" fill={dark} />
      </g>
    ))}
    <rect x="52" y="142" width="216" height="18" rx="9" fill={dark} />
    <rect x="52" y="232" width="216" height="18" rx="9" fill={dark} />
  </>
);

const microscope = (
  <>
    <path
      d="M186 92c50 12 72 50 62 92-4 18-14 34-30 46"
      {...line}
      stroke={mid}
      strokeWidth="22"
    />
    <g transform="rotate(24 150 100)">
      <rect x="126" y="30" width="48" height="26" rx="9" fill={dark} />
      <rect x="132" y="50" width="36" height="86" rx="8" fill="#fff" />
      <rect x="136" y="132" width="28" height="26" rx="6" fill={accent} />
    </g>
    <rect x="72" y="184" width="112" height="16" rx="8" fill={dark} />
    <rect x="66" y="228" width="196" height="24" rx="12" fill={dark} />
  </>
);

const drop = (
  <>
    <path
      d="M160 30c50 66 76 102 76 140a76 76 0 0 1-152 0c0-38 26-74 76-140z"
      fill={accent}
    />
    <path
      d="M116 172c2 26 16 42 38 46"
      {...line}
      stroke="#fff"
      strokeWidth="11"
    />
  </>
);

const sets: Record<SitePictures, [ReactNode, ReactNode, ReactNode]> = {
  general: [stethoscope, heart, clipboard],
  dental: [tooth, toothbrush, mirror],
  physiotherapy: [stretch, ball, spine],
  ayurveda: [mortar, sprig, oil],
  laboratory: [tubes, microscope, drop],
};

/** One of a set's drawings. They repeat, and say nothing to screen readers. */
export function Drawing({
  pictures = 'general',
  index = 0,
  child,
}: {
  pictures?: SitePictures | undefined;
  index?: number;
  /** For doctors who treat children, among the general drawings. */
  child?: boolean;
}) {
  const set = sets[pictures];
  return (
    <svg className="drawing" viewBox="0 0 320 270" aria-hidden="true">
      <circle cx="160" cy="138" r="130" fill="var(--shade)" />
      {child && pictures === 'general' ? teddy : set[index % set.length]}
    </svg>
  );
}

/** The sign over the clinic's door, 24 by 24. */
const signs: Record<SitePictures, string> = {
  general:
    'M12 21C2 14.500 1 9 4 6c2.500-2.500 6.500-1.500 8 1.500C13.500 4.500 17.500 3.500 20 6c3 3 2 8.500-8 15z',
  dental:
    'M12 5C9 2.500 3.500 3.500 3.500 8.500c0 3.500 2 5 2.500 8 .400 2.600 1 4.500 2.500 4.500 2 0 1.400-5 3.500-5s1.500 5 3.500 5c1.500 0 2.100-1.900 2.500-4.500.500-3 2.500-4.500 2.500-8 0-5-5.500-6-8.500-3.500z',
  physiotherapy:
    'M2 9h3v6H2zM5.500 6.500h3.500v11H5.500zM9 10.500h6v3H9zM15 6.500h3.500v11H15zM19 9h3v6h-3z',
  ayurveda:
    'M4 20C3 9 9 3.500 20.500 3.500 21.500 14 15 20.500 7 18.500L5.500 21z',
  laboratory:
    'M12 2.500c5 6.500 7 9.500 7 12.500a7 7 0 0 1-14 0c0-3 2-6 7-12.500z',
};

const rays =
  'M0-272v-56M136-236l28-48M-136-236l-28-48M236-136l48-28M-236-136l-48-28M272 0h56M-272 0h-56';

/**
 * Sunrise's opening picture: the sun comes up behind the clinic. A photo takes
 * the place of the sun, and then there is no house in front of it.
 */
export function SunriseScene({
  pictures = 'general',
  photo,
}: {
  pictures?: SitePictures | undefined;
  photo?: { url: string; alt: string } | undefined;
}) {
  return (
    <svg
      className="scene"
      viewBox="0 0 1360 640"
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden={photo ? undefined : true}
    >
      <g className="sun">
        <g transform="translate(1000 390)">
          <path d={rays} stroke={warm} strokeWidth="20" strokeLinecap="round" />
          <circle r="214" fill={warm} />
        </g>
        {photo && (
          <>
            <clipPath id="sun">
              <circle cx="1000" cy="390" r="226" />
            </clipPath>
            <circle cx="1000" cy="390" r="240" fill={warm} />
            <image
              href={photo.url}
              x="774"
              y="164"
              width="452"
              height="452"
              preserveAspectRatio="xMidYMid slice"
              clipPath="url(#sun)"
              role="img"
              aria-label={photo.alt || undefined}
            />
          </>
        )}
      </g>
      <g fill="#fff">
        <path d="M1130 250c0-26 34-36 48-14 12-28 60-22 60 12 26-2 34 36 4 38h-104c-28 0-32-34-8-36z" />
        <path d="M700 200c0-20 26-28 38-10 10-20 46-16 46 10 20 0 26 28 2 30h-82c-22 0-24-28-4-30z" />
      </g>
      <path
        d="M0 520C180 420 380 440 560 500S980 600 1360 420V640H0z"
        fill="var(--hill)"
      />
      {!photo && (
        <>
          <path d="M1010 356h214v180h-214z" fill="#fff" />
          <path d="M992 360l125-82 125 82z" fill={accent} />
          <rect x="1094" y="440" width="48" height="96" rx="24" fill={mid} />
          <g fill="var(--sky)">
            <rect x="1034" y="392" width="44" height="40" rx="8" />
            <rect x="1158" y="392" width="44" height="40" rx="8" />
          </g>
          <circle cx="1117" cy="328" r="21" fill="#fff" />
          <path
            d={signs[pictures]}
            transform="translate(1103 314) scale(1.17)"
            fill={mid}
          />
          <g fill="var(--tree)">
            <circle cx="958" cy="446" r="40" />
            <path d="M952 470h12v70h-12zM1277 450h14v70h-14z" />
            <circle cx="1284" cy="420" r="50" />
          </g>
        </>
      )}
      <path
        d="M0 590C260 500 520 560 760 560S1160 470 1360 520V640H0z"
        fill="var(--ground)"
      />
      <g className="kite">
        <path d="M640 330l44 40-20 58-62-34z" fill={accent} />
        <path d="M640 330l-38 64 62 34z" fill="#fff" opacity=".35" />
        <path
          d="M664 428c10 40-30 50-14 90s-6 40 4 60"
          {...line}
          stroke={dark}
          strokeWidth="3"
        />
      </g>
    </svg>
  );
}

/** A low sun over the hill that ends the title of an inner page. */
export function SunriseHorizon() {
  return (
    <svg
      className="scene"
      viewBox="0 0 1360 260"
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden="true"
    >
      <g transform="translate(1130 260) scale(.62)">
        <path d={rays} stroke={warm} strokeWidth="20" strokeLinecap="round" />
        <circle r="214" fill={warm} />
      </g>
      <path
        d="M0 214C220 150 420 170 640 206S1080 246 1360 150V260H0z"
        fill="var(--hill)"
      />
      <path
        d="M0 246C240 200 520 216 760 232S1180 236 1360 206V260H0z"
        fill="var(--paper)"
      />
    </svg>
  );
}

/** The line that runs through Pulse, with two heartbeats. */
export function PulseLine({
  flat,
}: {
  /** Fits any height, for the end of a page title. */
  flat?: boolean;
}) {
  return (
    <svg
      className="trace"
      viewBox="0 0 1360 300"
      preserveAspectRatio={flat ? 'none' : 'xMidYMid slice'}
      aria-hidden="true"
    >
      <path
        d="M0 170H250l22-34 24 34h40l18 26 34-176 40 262 28-112h60l34-46 36 46H740l22-34 24 34h40l18 26 34-176 40 262 28-112h60l34-46 36 46H1360"
        fill="none"
        stroke={warm}
        strokeWidth="11"
        strokeLinejoin="round"
        {...(flat ? { vectorEffect: 'non-scaling-stroke' } : { pathLength: 1 })}
      />
    </svg>
  );
}

/** Rings of petals behind the fees in Arch. */
export function Mandala() {
  return (
    <svg className="mandala" viewBox="0 0 600 600" aria-hidden="true">
      <g fill="none" stroke="currentcolor" strokeWidth="1.6">
        {Array.from({ length: 16 }, (_, index) => (
          <g key={index} transform={`rotate(${index * 22.5} 300 300)`}>
            <ellipse cx="300" cy="150" rx="34" ry="120" />
            <ellipse cx="300" cy="206" rx="20" ry="64" />
          </g>
        ))}
        <circle cx="300" cy="300" r="272" />
        <circle cx="300" cy="300" r="284" />
      </g>
    </svg>
  );
}
