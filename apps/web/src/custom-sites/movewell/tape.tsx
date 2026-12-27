type Point = readonly [x: number, y: number];

/** The middle of a strip: a curve, by its start, two handles and its end. */
export type Line = readonly [Point, Point, Point, Point];

const direction = ([ax, ay]: Point, [bx, by]: Point): Point => {
  const length = Math.hypot(bx - ax, by - ay);
  return [(bx - ax) / length, (by - ay) / length];
};

const plus = ([x, y]: Point, [dx, dy]: Point, times: number): Point => [
  x + dx * times,
  y + dy * times,
];

const text = (points: Point[]) =>
  points.map((point) => point.map(Math.round).join(' ')).join(' ');

/** The edge of a strip of tape, which has rounded corners like the real one. */
function outline([a, b, c, d]: Line, width: number) {
  const from = direction(a, b);
  const to = direction(c, d);
  const corner = width * 0.22;
  // One long side: the middle line, moved half the width sideways.
  const side = (by: number): [Point, Point, Point, Point] => {
    const start = plus(a, [-from[1], from[0]], by);
    const end = plus(d, [-to[1], to[0]], by);
    const longer =
      Math.hypot(end[0] - start[0], end[1] - start[1]) /
      Math.hypot(d[0] - a[0], d[1] - a[1]);
    return [
      start,
      plus(start, [b[0] - a[0], b[1] - a[1]], longer),
      plus(end, [c[0] - d[0], c[1] - d[1]], longer),
      end,
    ];
  };
  const [a1, b1, c1, d1] = side(width / 2);
  const [a2, b2, c2, d2] = side(-width / 2);
  // Around the corners at one end, from one long side to the other.
  const end = (one: Point, other: Point, out: Point) => {
    const across = direction(one, other);
    const [first, second] = [plus(one, out, corner), plus(other, out, corner)];
    return `Q${text([first, plus(first, across, corner)])}L${text([
      plus(second, across, -corner),
    ])}Q${text([second, other])}`;
  };
  return [
    `M${text([a1])}C${text([b1, c1, d1])}`,
    end(d1, d2, to),
    `C${text([c2, b2, a2])}`,
    end(a2, a1, [-from[0], -from[1]]),
    'Z',
  ].join('');
}

/**
 * Strips of physiotherapy tape in a drawing. They go on from start to end, one
 * after the other, where movement is welcome (see movewell.css).
 */
export function Tape({
  id,
  lines,
  width,
}: {
  /** Unlike any other on the page. */
  id: string;
  lines: readonly Line[];
  width: number;
}) {
  return lines.map((line, index) => {
    const [start, ...rest] = line;
    const middle = `M${text([start])}C${text(rest)}`;
    const mask = `${id}-${index}`;
    return (
      <g key={index} className="tape" mask={`url(#${mask})`}>
        <mask
          id={mask}
          maskUnits="userSpaceOnUse"
          x="-50%"
          y="-50%"
          width="200%"
          height="200%"
        >
          <path
            className="roll"
            d={middle}
            pathLength={1}
            strokeWidth={width * 1.3}
            style={{ animationDelay: `${index * 0.35}s` }}
          />
        </mask>
        <path className="strip" d={outline(line, width)} />
        <path className="weave" d={middle} strokeWidth={width} />
      </g>
    );
  });
}
