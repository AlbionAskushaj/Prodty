/** A twisted rope, inked. */
export function Rope({ d, width }: { d: string; width: number }) {
  return (
    <>
      <path d={d} stroke="#20120a" strokeWidth={width + 2} />
      <path d={d} stroke="#b98d50" strokeWidth={width} />
      <path d={d} stroke="#7d5a31" strokeWidth={width * 0.9} strokeDasharray="1 2.2" strokeLinecap="butt" />
    </>
  )
}

/** A rope's end: three turns taken round the wood, from under it up over its top, and tucked in. */
export function coil(x: number, under: number, over: number): string[] {
  const deep = under - over
  return [-5, 0, 5].map((dx) => `M${x + dx - 3} ${under}C${x + dx} ${under - deep * 0.25} ${x + dx + 3} ${over + deep * 0.35} ${x + dx + 2} ${over + 1}`)
}

/** Two strands from a knot up to the wood at (x, y), `wood` thick, and bound round it. */
export function tiedTo(x: number, y: number, wood: number): { ropes: string[]; turns: string[] } {
  const over = Math.min(-8, y - wood / 2)
  const under = Math.min(4, over + Math.min(wood + 2, 28))
  const sag = (side: number) => `M${side * 2} 6Q${x * 0.5 + side * 3} ${under * 0.45} ${x + side * 3} ${under}`
  return { ropes: [sag(-1), sag(1)], turns: coil(x, under, over) }
}

/** A loop of rope above a knot, as over a peg. */
export const LOOP = 'M-3 6C-10 -10 -10 -28 0 -28C10 -28 10 -10 3 6'
