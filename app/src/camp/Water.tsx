import type { LayoutName } from './light'

/** A repeatable stand-in for randomness, so the water looks the same every time the app opens. */
function seeded(index: number, salt: number): number {
  const x = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** The open water of the painting, in scene units: the stream on the right of the wide valley, the pond on a phone. */
const WATER: Record<LayoutName, [x: number, y: number, w: number, h: number, glints: number][]> = {
  wide: [
    [1130, 678, 150, 26, 5],
    [1060, 760, 130, 22, 4],
    [950, 802, 260, 56, 13],
    [1210, 752, 80, 16, 2],
  ],
  phone: [
    [132, 702, 178, 24, 9],
    [110, 712, 120, 16, 4],
    [276, 690, 60, 8, 2],
  ],
}

/** Moonlight broken up on the water. Two halves slide against each other, which is enough for it to look wet. */
export function Ripples({ layout }: { layout: LayoutName }) {
  const [width, height] = layout === 'wide' ? [1440, 900] : [390, 844]
  const all = WATER[layout].flatMap(([x, y, w, h, count], p) =>
    Array.from({ length: count }, (_, i) => ({
      x: x + seeded(i, 31 + p) * w,
      y: y + seeded(i, 41 + p) * h,
      w: (layout === 'wide' ? 12 : 7) + seeded(i, 51 + p) * (layout === 'wide' ? 26 : 14),
    })),
  )
  return (
    <>
      {[0, 1].map((half) => (
        <svg key={half} className={`v-water v-half-${half}`} viewBox={`0 0 ${width} ${height}`} style={{ width, height }} aria-hidden="true">
          {all
            .filter((_, i) => i % 2 === half)
            .map((r, i) => (
              <ellipse key={i} cx={r.x} cy={r.y} rx={r.w / 2} ry={1.2} />
            ))}
        </svg>
      ))}
    </>
  )
}

/** Streaks slipping down the two little falls of the wide valley, in turns: [middle, top, width, height]. */
const FALLS = [
  [1168, 650, 62, 20],
  [1272, 712, 84, 30],
]

export function Falls() {
  return (
    <>
      {[0, 1].map((turn) => (
        <svg key={turn} className="v-falls" viewBox="0 0 1440 900" style={{ animationDelay: `${-turn * 0.63}s` }} aria-hidden="true">
          {FALLS.flatMap(([x, y, w, h], f) =>
            Array.from({ length: 7 }, (_, i) => (
              <path key={`${f}-${i}`} d={`M${x - w / 2 + ((i * 2 + turn) / 14) * w + 2} ${y + seeded(i + turn * 7, f) * h * 0.4}v${h * 0.55}`} />
            )),
          )}
        </svg>
      ))}
    </>
  )
}
