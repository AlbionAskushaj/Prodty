/** Where things are in each painting, as parts of its width and height. */
export type Set = 'wide' | 'tall'
export type Scene = 'page' | 'fire'
export type V2 = number[]

export interface FireArt { wick: V2; own: number[]; hot: number[]; head: number[]; neck: V2; cup: number[]; fire: V2 }
export interface Art {
  A: number
  /** Where the ember is in the two still pages, how tall the flame stands, and their shape. */
  page: { wick: V2; flame: number; A: number }
  fire: FireArt
  fh: number
}

export const ART: Record<Set, Art> = {
  wide: { A: 2048 / 1158,
    page: { wick: [0.3706, 0.7111], flame: 0.112, A: 1.6 },
    fire: { wick: [0.2958, 0.3345], own: [0.296, 0.2947, 0.034, 0.075], hot: [0.6053, 0.6451, 0.05, 0.065], head: [0.298, 0.2847, 0.045, 0.09], neck: [0.3003, 0.3525], cup: [0.3396, 0.3846, 0.034, 0.058], fire: [0.6053, 0.6601] },
    fh: 0.062 },
  tall: { A: 1158 / 2048,
    page: { wick: [0.4621, 0.6916], flame: 0.07, A: 390 / 844 },
    fire: { wick: [0.2777, 0.4314], own: [0.278, 0.4138, 0.0472, 0.0333], hot: [0.7076, 0.5694, 0.0694, 0.0289], head: [0.28, 0.4093, 0.0625, 0.04], neck: [0.2839, 0.4394], cup: [0.3397, 0.4537, 0.0472, 0.0258], fire: [0.7076, 0.5761] },
    fh: 0.046 },
}

/** The picture files a scene needs for one shape of screen. */
export function parts(scene: Scene, set: Set): string[] {
  const n = `${scene}-${set === 'wide' ? 'wide' : 'phone'}`
  return scene === 'fire' ? [n, `${n}-d`, 'pass', 'near-a', 'near-c'] : [`${n}-bare`, `${n}-lit`]
}
