import type { LayoutName } from './light'
import camp from '../data/camp.json'

/** A repeatable stand-in for randomness, so the water looks the same every time the app opens. */
function seeded(index: number, salt: number): number {
  const x = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** Where the pond lies in the painted valley, and the lights that stand over it. */
const POND = { x: 0, y: 782, w: 640, h: 170 }
const LIGHTS = [
  { x: 110, y: 14, count: 5, spread: 9, colour: '#d98a48' },
  { x: 196, y: 8, count: 9, spread: 8, colour: '#ffc062' },
  { x: 262, y: 6, count: 6, spread: 6, colour: '#eda04c' },
  { x: 440, y: 14, count: 7, spread: 40, colour: '#ff9a45' },
  { x: 530, y: 24, count: 9, spread: 34, colour: '#ffa84a' },
]

/** Light broken up on the pond. Two halves slide against each other, which is enough for it to look wet. */
export function Ripples({ layout, lit }: { layout: LayoutName; lit: boolean }) {
  const [s, ox, oy] = camp.layouts[layout].world
  const style = { left: POND.x * s + ox, top: POND.y * s + oy, width: POND.w * s, height: POND.h * s }
  const moon = Array.from({ length: 20 }, (_, i) => {
    const y = seeded(i, 32) * 130
    return { x: seeded(i, 31) * (y > 70 ? 420 : 560), y: y + 8, w: 24 + seeded(i, 33) * 52, colour: '#8f9fe0', o: 0.3 }
  })
  const warm = LIGHTS.flatMap(({ x, y, count, spread, colour }) =>
    Array.from({ length: count }, (_, i) => {
      const w = (16 + seeded(i, x) * 28) * (1 - (i / count) * 0.4)
      return { x: x - w / 2 + (seeded(i, 7 + x) - 0.5) * spread, y: y + i * 11, w, colour, o: 0.85 - (i / count) * 0.4 }
    }),
  )
  const all = lit ? [...moon, ...warm] : moon
  return (
    <>
      {[0, 1].map((half) => (
        <svg key={half} className={`v-water v-half-${half}`} style={style} viewBox={`0 0 ${POND.w} ${POND.h}`} aria-hidden="true">
          {all
            .filter((_, i) => i % 2 === half)
            .map((r, i) => (
              <ellipse key={i} cx={r.x + r.w / 2} cy={r.y} rx={r.w / 2} ry={1.7} fill={r.colour} opacity={r.o} />
            ))}
        </svg>
      ))}
    </>
  )
}

/** Streaks slipping down the two waterfalls, in turns. [x, y, width, height, how much the lip slopes] */
const FALLS = [
  [184, 618, 74, 26, 0.34],
  [234, 654, 62, 34, 0.3],
  [118, 744, 64, 26, 0.1],
]

export function Falls() {
  const [s, ox, oy] = camp.layouts.wide.world
  return (
    <>
      {[0, 1, 2].map((turn) => (
        <svg
          key={turn}
          className="v-falls"
          style={{ left: ox, top: 590 * s + oy, width: 340 * s, height: 200 * s, animationDelay: `${-turn * 0.42}s` }}
          viewBox="0 590 340 200"
          aria-hidden="true"
        >
          {FALLS.flatMap(([x, y, w, h, slope], f) =>
            Array.from({ length: 5 }, (_, i) => {
              const px = x + ((i * 3 + turn) / 15) * w + 2
              const py = y + (px - x) * slope + seeded(i + turn * 5, f) * h * 0.5
              return <path key={`${f}-${i}`} d={`M${px} ${py}v${h * 0.6}`} />
            }),
          )}
        </svg>
      ))}
    </>
  )
}
