// Soft shapes for cloth and fur: a distance rule in, a mesh out (surface nets, normals from the rule itself).
import * as T from 'three'
export type P = [number, number, number]; export type F = (x: number, y: number, z: number) => number
export const cap = (a: P, b: P, r1: number, r2 = r1): F => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l = bx * bx + by * by + bz * bz; return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], h = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / l)); return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - r1 - (r2 - r1) * h } }
export const ell = (c: P, r: P): F => (x, y, z) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = Math.hypot(a, b, d), q = Math.hypot(a / r[0], b / r[1], d / r[2]); return q < 1e-6 ? -Math.min(...r) : k * (k - 1) / q }
export const box = (c: P, h: P, r: number): F => (x, y, z) => { const a = Math.abs(x - c[0]) - h[0] + r, b = Math.abs(y - c[1]) - h[1] + r, d = Math.abs(z - c[2]) - h[2] + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r }
export const ring = (c: P, R: number, r: number, tx = 0, tz = 0): F => (x, y, z) => { const a = x - c[0], d = z - c[2], b = y - c[1] - a * tx - d * tz; return Math.hypot(Math.hypot(a, d) - R, b) - r }
export const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25 }
export const all = (k: number, ...f: F[]): F => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d }
export const path = (k: number, pts: [...P, number][]): F => all(k, ...pts.slice(1).map((p, i) => cap([pts[i][0], pts[i][1], pts[i][2]], [p[0], p[1], p[2]], pts[i][3], p[3])))
export function skin(f: F, lo: P, hi: P, s: number) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / s) + 1), [X, Y, Z] = n, v = new Float32Array(X * Y * Z), at = (i: number, j: number, k: number) => (k * Y + j) * X + i
  for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) v[at(i, j, k)] = f(lo[0] + i * s, lo[1] + j * s, lo[2] + k * s)
  const id = new Int32Array(X * Y * Z).fill(-1), pos: number[] = [], ix: number[] = []
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
    let x = 0, y = 0, z = 0, c = 0
    for (let e = 0; e < 12; e++) { const ax = e >> 2, p = e & 1, q = e >> 1 & 1, a = [0, 0, 0], b = [0, 0, 0]; a[(ax + 1) % 3] = b[(ax + 1) % 3] = p; a[(ax + 2) % 3] = b[(ax + 2) % 3] = q; b[ax] = 1
      const u = v[at(i + a[0], j + a[1], k + a[2])], w = v[at(i + b[0], j + b[1], k + b[2])]; if (u < 0 === w < 0) continue; const t = u / (u - w); x += a[0] + (b[0] - a[0]) * t; y += a[1] + (b[1] - a[1]) * t; z += a[2] + (b[2] - a[2]) * t; c++ }
    if (c) { id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / c) * s, lo[1] + (j + y / c) * s, lo[2] + (k + z / c) * s) } }
  const q = (a: number, b: number, c: number, d: number, fl: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (fl) ix.push(a, b, c, a, c, d); else ix.push(a, c, b, a, d, c) }
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) { const u = v[at(i, j, k)] < 0
    if (u !== v[at(i + 1, j, k)] < 0) q(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], u)
    if (u !== v[at(i, j + 1, k)] < 0) q(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], u)
    if (u !== v[at(i, j, k + 1)] < 0) q(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], u) }
  const nor: number[] = [], e = s * .5; for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1; nor.push(a / l, b / l, c / l) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(ix); return g
}
