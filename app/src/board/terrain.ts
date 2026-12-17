import { CELL } from './geometry'
import type { Box } from './types'

export type Feature = 'forest' | 'mountains' | 'water' | 'open'
/** SVG path data in world units, one decimal place. Absolute M, L, Q, C and Z only, so every pair is x then y. */
export interface TerrainCell {
  cx: number; cy: number; feature: Feature
  trees: string; peaks: string; shore: string; waves: string; trails: string; rivers: string
}

// Salts for the hash, so each choice in a cell is its own stream.
const FEATURE = 1, ANCHOR_X = 2, ANCHOR_Y = 3, EAST = 4, SOUTH = 5, LINE_BEND = 6, DETAIL = 100, SPOT = 300
const EDGE = 170
/** Smaller groves and peaks scattered round the main feature, so the paper never looks bare between clusters. */
const SPOTS = 6, SPOT_STRIDE = 40, SPOT_EDGE = 110

/** A number from 0 up to (not including) 1 that depends only on its four arguments. */
function hash(seed: number, cx: number, cy: number, n: number): number {
  let h = Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(cx | 0, 0x85ebca6b) ^ Math.imul(cy | 0, 0xc2b2ae35) ^ Math.imul(n | 0, 0x27d4eb2f)
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12; h = Math.imul(h, 0x297a2d39)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

function featureOf(seed: number, cx: number, cy: number): Feature {
  const u = hash(seed, cx, cy, FEATURE)
  if (u < 0.40) return 'forest'
  if (u < 0.65) return 'mountains'
  if (u < 0.80) return 'water'
  return 'open'
}

function anchorOf(seed: number, cx: number, cy: number): { x: number; y: number } {
  const span = CELL - 2 * EDGE
  return {
    x: cx * CELL + EDGE + hash(seed, cx, cy, ANCHOR_X) * span,
    y: cy * CELL + EDGE + hash(seed, cx, cy, ANCHOR_Y) * span,
  }
}

const num = (v: number) => String(Math.round(v * 10) / 10 || 0)
const pt = (x: number, y: number) => `${num(x)} ${num(y)}`

/** A small humped tree on a short trunk, as in the mockup. */
function tree(x: number, y: number, s: number): string {
  return `M${pt(x - 8 * s, y)} Q${pt(x - 12 * s, y - 18 * s)} ${pt(x, y - 21 * s)} Q${pt(x + 12 * s, y - 18 * s)} ${pt(x + 8 * s, y)} Z M${pt(x, y)} L${pt(x, y + 8 * s)}`
}

/** A peak with a few hatch strokes down its shaded side. */
function peak(x: number, y: number, w: number, h: number): string {
  return `M${pt(x - w / 2, y)} L${pt(x, y - h)} L${pt(x + w / 2, y)}`
    + ` M${pt(x, y - h)} L${pt(x - w * 0.1, y - h * 0.6)} L${pt(x - w * 0.01, y - h * 0.38)} L${pt(x - w * 0.08, y)}`
    + ` M${pt(x + w * 0.14, y - h * 0.6)} L${pt(x + w * 0.19, y - h * 0.3)}`
    + ` M${pt(x + w * 0.24, y - h * 0.4)} L${pt(x + w * 0.29, y - h * 0.14)}`
}

/** A curve between two anchors that bends a little, so lines do not look ruled. */
function line(a: { x: number; y: number }, b: { x: number; y: number }, bend1: number, bend2: number): string {
  const dx = b.x - a.x, dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len, ny = dx / len
  const w1 = (bend1 - 0.5) * 220, w2 = (bend2 - 0.5) * 220
  return `M${pt(a.x, a.y)} C${pt(a.x + dx / 3 + nx * w1, a.y + dy / 3 + ny * w1)} ${pt(a.x + dx * 2 / 3 + nx * w2, a.y + dy * 2 / 3 + ny * w2)} ${pt(b.x, b.y)}`
}

/** One cell of the inked map. Depends on nothing but its three arguments. */
export function terrainCell(seed: number, cx: number, cy: number): TerrainCell {
  const feature = featureOf(seed, cx, cy)
  const a = anchorOf(seed, cx, cy)
  const x0 = cx * CELL, y0 = cy * CELL
  // The spreads below are sized so each glyph fits inside the 170 margin around the anchor. These clamps are only a backstop.
  const fx = (v: number) => Math.min(x0 + CELL, Math.max(x0, v))
  const fy = (v: number) => Math.min(y0 + CELL, Math.max(y0, v))
  const r = (n: number) => hash(seed, cx, cy, DETAIL + n)

  let trees = '', peaks = '', shore = '', waves = ''

  if (feature === 'forest') {
    const count = 12 + Math.floor(r(0) * 8)
    const marks: [number, string][] = []
    for (let i = 0; i < count; i++) {
      const x = fx(a.x + (r(1 + i * 3) + r(2 + i * 3) - 1) * 150)
      const y = fy(a.y + (r(3 + i * 3) + r(4 + i * 3) - 1) * 95)
      marks.push([y, tree(x, y, 1 + r(5 + i * 3) * 0.6)])
    }
    // Lower trees last, so they sit in front of the ones behind
    trees = marks.sort((p, q) => p[0] - q[0]).map((m) => m[1]).join(' ')
  } else if (feature === 'mountains') {
    const count = 3 + Math.floor(r(0) * 3)
    const parts: string[] = []
    for (let i = 0; i < count; i++) {
      const x = fx(a.x + (i - (count - 1) / 2) * 48 + r(1 + i * 3) * 10)
      const y = fy(a.y + r(2 + i * 3) * 36)
      parts.push(peak(x, y, 80 + r(3 + i * 3) * 40, 60 + r(4 + i * 3) * 60))
    }
    peaks = parts.join(' ')
  } else if (feature === 'water') {
    // A pond, drawn as a closed ring of smoothed points around the anchor
    const n = 9
    const ring: [number, number][] = []
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2
      const rad = 90 + r(i) * 50
      ring.push([fx(a.x + Math.cos(ang) * rad * 1.15), fy(a.y + Math.sin(ang) * rad * 0.8)])
    }
    const mid = (p: [number, number], q: [number, number]) => pt((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
    shore = `M${mid(ring[n - 1], ring[0])}`
    for (let i = 0; i < n; i++) shore += ` Q${pt(ring[i][0], ring[i][1])} ${mid(ring[i], ring[(i + 1) % n])}`
    shore += ' Z'
    // Wave hatching inside the pond, two small humps a row
    const rows = 3 + Math.floor(r(20) * 3)
    const parts: string[] = []
    for (let i = 0; i < rows; i++) {
      const y = a.y + (i - (rows - 1) / 2) * 24
      const x = a.x - 44 + (r(21 + i) - 0.5) * 30
      parts.push(`M${pt(x, y)} Q${pt(x + 11, y - 9)} ${pt(x + 22, y)} Q${pt(x + 33, y + 9)} ${pt(x + 44, y)} Q${pt(x + 55, y - 9)} ${pt(x + 66, y)}`)
    }
    waves = parts.join(' ')
  } else {
    // Open ground: a few trees standing alone
    const count = 3 + Math.floor(r(0) * 4)
    const parts: string[] = []
    for (let i = 0; i < count; i++) {
      const x = fx(a.x + (r(1 + i * 3) - 0.5) * 300)
      const y = fy(a.y + (r(2 + i * 3) - 0.5) * 240)
      parts.push(tree(x, y, 0.9 + r(3 + i * 3) * 0.5))
    }
    trees = parts.join(' ')
  }

  // A few smaller groves and peak pairs elsewhere in the cell. Each spread is sized to fit the 110 margin.
  const extraTrees: string[] = []
  const extraPeaks: string[] = []
  for (let k = 0; k < SPOTS; k++) {
    const q = (n: number) => hash(seed, cx, cy, SPOT + k * SPOT_STRIDE + n)
    const sx = x0 + SPOT_EDGE + q(0) * (CELL - 2 * SPOT_EDGE)
    const sy = y0 + SPOT_EDGE + q(1) * (CELL - 2 * SPOT_EDGE)
    const kind = q(2)
    // Nothing grows or rises in the pond.
    const inPond = feature === 'water' && ((sx - a.x) / 260) ** 2 + ((sy - a.y) / 200) ** 2 < 1
    if (inPond) continue
    if (kind < 0.6) {
      const n = 3 + Math.floor(q(3) * 2)
      for (let i = 0; i < n; i++) {
        extraTrees.push(tree(fx(sx + (q(4 + i * 3) - 0.5) * 120), fy(sy + (q(5 + i * 3) - 0.5) * 80), 0.9 + q(6 + i * 3) * 0.6))
      }
    } else if (kind < 0.9) {
      const n = 2 + Math.floor(q(3) * 2)
      for (let i = 0; i < n; i++) {
        extraPeaks.push(peak(fx(sx + (i - (n - 1) / 2) * 44), fy(sy + q(4 + i * 3) * 20), 60 + q(5 + i * 3) * 30, 45 + q(6 + i * 3) * 40))
      }
    }
  }
  if (extraTrees.length) trees = [trees, ...extraTrees].filter(Boolean).join(' ')
  if (extraPeaks.length) peaks = [peaks, ...extraPeaks].filter(Boolean).join(' ')

  // Lines run east and south only; the west and north cells draw the ones that arrive here.
  let trails = '', rivers = ''
  const wet = (f: Feature) => f === 'water' || f === 'mountains'
  const goTo = (salt: number, nx: number, ny: number) => {
    if (hash(seed, cx, cy, salt) >= 0.45) return
    const d = line(a, anchorOf(seed, nx, ny), hash(seed, cx, cy, LINE_BEND + salt * 10), hash(seed, cx, cy, LINE_BEND + salt * 10 + 1))
    if (wet(feature) || wet(featureOf(seed, nx, ny))) rivers += (rivers ? ' ' : '') + d
    else trails += (trails ? ' ' : '') + d
  }
  goTo(EAST, cx + 1, cy)
  goTo(SOUTH, cx, cy + 1)

  return { cx, cy, feature, trees, peaks, shore, waves, trails, rivers }
}

/** Every cell the box touches. A box that only shares an edge with a cell does not touch it. */
export function cellsIn(box: Box): { cx: number; cy: number }[] {
  const c0 = Math.floor(box.x / CELL), r0 = Math.floor(box.y / CELL)
  const c1 = Math.ceil((box.x + box.w) / CELL) - 1, r1 = Math.ceil((box.y + box.h) / CELL) - 1
  const out: { cx: number; cy: number }[] = []
  for (let cy = r0; cy <= Math.max(r0, r1); cy++) for (let cx = c0; cx <= Math.max(c0, c1); cx++) out.push({ cx, cy })
  return out
}
