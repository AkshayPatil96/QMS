import Link from 'next/link';
import { FlaskConical, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

// Marks screens that show sample data until their API exists.
export function SampleBadge({ label = 'Sample data' }: { label?: string }) {
  return (
    <span
      className="sample-badge"
      title="This screen shows example data. It connects to live data when the API is ready."
    >
      <FlaskConical aria-hidden="true" />
      {label}
    </span>
  );
}

export function Est() {
  return (
    <span className="est" title="Estimated value">
      Est.
    </span>
  );
}

export function Kpi({
  label,
  value,
  note,
  icon: Icon,
  estimated,
}: {
  label: string;
  value: ReactNode;
  note?: string;
  icon?: LucideIcon;
  estimated?: boolean;
}) {
  return (
    <div className="card kpi">
      <div className="kpi-label">
        {Icon && <Icon aria-hidden="true" />}
        {label}
        {estimated && <Est />}
      </div>
      <div className="kpi-value">{value}</div>
      {note && <div className="kpi-note">{note}</div>}
    </div>
  );
}

export function LinkTabs({
  label,
  tabs,
  active,
}: {
  label: string;
  tabs: { key: string; label: string; href: string }[];
  active: string;
}) {
  return (
    <nav className="tabs" aria-label={label}>
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={tab.key === active ? 'page' : undefined}
          scroll={false}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

export function Switch({
  label,
  defaultChecked,
  checked,
  onChange,
  hideLabel,
}: {
  label: string;
  defaultChecked?: boolean;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  hideLabel?: boolean;
}) {
  return (
    <label className="switch">
      <input
        type="checkbox"
        role="switch"
        defaultChecked={defaultChecked}
        checked={checked}
        onChange={onChange && ((event) => onChange(event.target.checked))}
      />
      <span className={hideLabel ? 'sr-only' : undefined}>{label}</span>
    </label>
  );
}

export function Timeline({
  items,
}: {
  items: {
    icon: LucideIcon;
    label: ReactNode;
    detail?: string;
    time?: string;
  }[];
}) {
  return (
    <ul className="timeline">
      {items.map(({ icon: Icon, label, detail, time }, index) => (
        <li key={index}>
          <span className="timeline-node">
            <Icon aria-hidden="true" />
          </span>
          <div>
            <div className="small">{label}</div>
            {detail && <div className="xsmall muted">{detail}</div>}
          </div>
          {time ? <time>{time}</time> : <span />}
        </li>
      ))}
    </ul>
  );
}

// ponytail: deterministic placeholder pattern, not a scannable code; swap for a QR library when booking links go live.
export function QrCode({
  size = 120,
  seed = 7,
}: {
  size?: number;
  seed?: number;
}) {
  const cells = 25;
  const cell = size / cells;
  let state = seed;
  const random = () => (state = (state * 9301 + 49297) % 233280) / 233280;
  let path = '';
  for (let y = 0; y < cells; y++)
    for (let x = 0; x < cells; x++) {
      const finder = (x < 8 && y < 8) || (x > 16 && y < 8) || (x < 8 && y > 16);
      if (!finder && random() > 0.52)
        path += `M${x * cell} ${y * cell}h${cell}v${cell}h-${cell}z`;
    }
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect
        x={x * cell}
        y={y * cell}
        width={7 * cell}
        height={7 * cell}
        fill="#0f172a"
      />
      <rect
        x={(x + 1) * cell}
        y={(y + 1) * cell}
        width={5 * cell}
        height={5 * cell}
        fill="#fff"
      />
      <rect
        x={(x + 2) * cell}
        y={(y + 2) * cell}
        width={3 * cell}
        height={3 * cell}
        fill="#0f172a"
      />
    </g>
  );
  return (
    <svg
      className="qr"
      width={size + 16}
      height={size + 16}
      viewBox={`-8 -8 ${size + 16} ${size + 16}`}
      role="img"
      aria-label="QR code placeholder"
    >
      <path d={path} fill="#0f172a" />
      {finder(0, 0)}
      {finder(18, 0)}
      {finder(0, 18)}
    </svg>
  );
}

export function BarChart({
  values,
  labels,
  label,
  highlight = -1,
  height = 160,
}: {
  values: number[];
  labels: string[];
  label: string;
  highlight?: number;
  height?: number;
}) {
  const max = Math.max(...values, 1);
  const width = 100 / values.length;
  const plot = height / 3;
  const every = Math.ceil(labels.length / 8);
  return (
    <figure style={{ margin: 0 }}>
      <svg
        viewBox={`0 0 100 ${plot}`}
        preserveAspectRatio="none"
        style={{ width: '100%', height }}
        role="img"
        aria-label={`${label}: ${labels.map((l, i) => `${l} ${values[i]}`).join(', ')}`}
      >
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line
            key={f}
            x1="0"
            x2="100"
            y1={plot - f * (plot - 2)}
            y2={plot - f * (plot - 2)}
            stroke="var(--grid)"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {values.map((value, i) => {
          const barHeight = (value / max) * (plot - 2);
          return (
            <rect
              key={i}
              x={i * width + width * 0.18}
              y={plot - barHeight}
              width={width * 0.64}
              height={barHeight}
              rx="0.8"
              fill={
                i === highlight
                  ? 'var(--series-1)'
                  : 'color-mix(in srgb, var(--series-1) 45%, var(--card))'
              }
            >
              <title>{`${labels[i]}: ${value}`}</title>
            </rect>
          );
        })}
      </svg>
      <figcaption className="chart-axis" aria-hidden="true">
        {labels.map((l, i) => (
          <span key={i}>{i % every === 0 ? l : ''}</span>
        ))}
      </figcaption>
    </figure>
  );
}

export function LineChart({
  series,
  labels,
  label,
  height = 180,
}: {
  series: { name: string; values: number[] }[];
  labels: string[];
  label: string;
  height?: number;
}) {
  const max = Math.max(...series.flatMap((s) => s.values), 1) * 1.1;
  const W = 600;
  const pad = 10;
  const x = (i: number) =>
    (i / Math.max(labels.length - 1, 1)) * (W - pad * 2) + pad;
  const y = (v: number) => height - 4 - (v / max) * (height - 12);
  const every = Math.ceil(labels.length / 7);
  return (
    <figure style={{ margin: 0 }}>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        preserveAspectRatio="none"
        style={{ width: '100%', height }}
        role="img"
        aria-label={`${label}: ${series
          .map(
            (s) =>
              `${s.name} ${labels.map((l, i) => `${l} ${s.values[i]}`).join(', ')}`,
          )
          .join('; ')}`}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <line
            key={f}
            x1={pad}
            x2={W - pad}
            y1={y((max / 1.1) * f)}
            y2={y((max / 1.1) * f)}
            stroke="var(--grid)"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {series.map((s, k) => (
          <g key={s.name}>
            <polyline
              fill="none"
              stroke={`var(--series-${k + 1})`}
              strokeWidth="2"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
            />
            {s.values.map((v, i) => (
              <rect
                key={i}
                x={x(i) - 12}
                y={0}
                width={24}
                height={height}
                fill="transparent"
              >
                <title>{`${labels[i]}, ${s.name}: ${v}`}</title>
              </rect>
            ))}
          </g>
        ))}
      </svg>
      <div
        className="chart-axis"
        aria-hidden="true"
        style={{ position: 'relative', height: 18 }}
      >
        {labels.map((l, i) =>
          i % every === 0 ? (
            <span
              key={i}
              style={{
                position: 'absolute',
                left: `${(x(i) / W) * 100}%`,
                transform: 'translateX(-50%)',
                flex: 'none',
              }}
            >
              {l}
            </span>
          ) : null,
        )}
      </div>
      {series.length > 1 && (
        <figcaption className="chart-legend">
          {series.map((s, k) => (
            <span key={s.name}>
              <i style={{ background: `var(--series-${k + 1})` }} />
              {s.name}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}
