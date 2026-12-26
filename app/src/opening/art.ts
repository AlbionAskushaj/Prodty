/** Where things are in each painting, as parts of its width and height. */
export type Set = 'wide' | 'tall'
export type Scene = 'glass' | 'fire'
export type V2 = number[]

export interface FireArt { wick: V2; own: number[]; hot: number[]; head: number[]; neck: V2; cup: number[]; fire: V2 }
export interface Art {
  A: number
  glass: { wick: V2; mid: V2; q: V2[] }
  fire: FireArt
  drop: number[]
  heap: number[]
  fh: number
}

export const ART: Record<Set, Art> = {
  wide: { A: 2048 / 1158,
    glass: { wick: [0.5475, 0.502], mid: [0.545, 0.4], q: [[0.5448, 0.221], [0.6385, 0.2532], [0.5823, 0.582], [0.476, 0.5341], [0.4938, 0.2376], [0.5146, 0.2302], [0.4521, 0.5267], [0.4198, 0.488]] },
    fire: { wick: [0.2958, 0.3345], own: [0.296, 0.2947, 0.034, 0.075], hot: [0.6053, 0.6451, 0.05, 0.065], head: [0.298, 0.2847, 0.045, 0.09], neck: [0.3003, 0.3525], cup: [0.3396, 0.3846, 0.034, 0.058], fire: [0.6053, 0.6601] },
    drop: [0.703, 0.325, 0.62], heap: [0.67, 0.67, 0.27, 0.25], fh: 0.062 },
  tall: { A: 1158 / 2048,
    glass: { wick: [0.561, 0.531], mid: [0.56, 0.46], q: [[0.552, 0.354], [0.703, 0.376], [0.622, 0.598], [0.425, 0.562], [0.455, 0.342], [0.503, 0.344], [0.408, 0.557], [0.33, 0.532]] },
    fire: { wick: [0.2777, 0.4314], own: [0.278, 0.4138, 0.0472, 0.0333], hot: [0.7076, 0.5694, 0.0694, 0.0289], head: [0.28, 0.4093, 0.0625, 0.04], neck: [0.2839, 0.4394], cup: [0.3397, 0.4537, 0.0472, 0.0258], fire: [0.7076, 0.5761] },
    drop: [0.835, 0.425, 0.6], heap: [0.64, 0.655, 0.52, 0.15], fh: 0.046 },
}

/** The picture files a scene needs for one shape of screen. */
export function parts(scene: Scene, set: Set): string[] {
  const n = `${scene}-${set === 'wide' ? 'wide' : 'phone'}`
  return scene === 'fire' ? [n, `${n}-d`, 'pass', 'near-a', 'near-c'] : [n, `${n}-b`, `${n}-d`]
}
