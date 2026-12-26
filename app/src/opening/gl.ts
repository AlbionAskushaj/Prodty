/** The WebGL side: programs, meshes and textures for the paintings. */
import { picture } from './pictures'
import { SH } from './shaders'

export interface Program { p: WebGLProgram; u: Record<string, [WebGLUniformLocation | null, number, number]> }
export interface Mesh { o: WebGLVertexArrayObject; n: number }
export interface Texture { t?: WebGLTexture; w: number; h: number; ok?: boolean; done: Promise<void> }
export type Values = Record<string, unknown>

export function build(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' })
  if (!g) return null
  const prog = (v: string, f: string): Program => {
    const p = g.createProgram()
    for (const [type, source] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]] as const) {
      const h = g.createShader(type)!
      g.shaderSource(h, source)
      g.compileShader(h)
      if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(h) ?? 'shader')
      g.attachShader(p, h)
    }
    g.bindAttribLocation(p, 0, 'a')
    g.bindAttribLocation(p, 1, 'b')
    g.linkProgram(p)
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(p) ?? 'program')
    const u: Program['u'] = {}
    const count = g.getProgramParameter(p, g.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < count; i++) {
      const a = g.getActiveUniform(p, i)!
      u[a.name.replace('[0]', '')] = [g.getUniformLocation(p, a.name), a.type, a.size]
    }
    return { p, u }
  }
  const P = {
    scene: prog(SH.sceneV, SH.sceneF), camp: prog(SH.sceneV, SH.campF), night: prog(SH.nightV, SH.nightF), leaf: prog(SH.leafV, SH.leafF),
    pass: prog(SH.leafV, SH.passF), flame: prog(SH.flameV, SH.flameF), air: prog(SH.airV, SH.airF), dot: prog(SH.dotV, SH.dotF),
  }
  const grid = (nx: number, ny: number): Mesh => {
    const v = new Float32Array((nx + 1) * (ny + 1) * 2)
    const ix = new Uint32Array(nx * ny * 6)
    let k = 0
    for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) { v[k++] = x / nx; v[k++] = y / ny }
    k = 0
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = y * (nx + 1) + x
      ix.set([i, i + 1, i + nx + 1, i + 1, i + nx + 2, i + nx + 1], k)
      k += 6
    }
    const o = g.createVertexArray()
    g.bindVertexArray(o)
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer())
    g.bufferData(g.ARRAY_BUFFER, v, g.STATIC_DRAW)
    g.enableVertexAttribArray(0)
    g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0)
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer())
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, ix, g.STATIC_DRAW)
    g.bindVertexArray(null)
    return { o, n: ix.length }
  }
  const G = { wide: [grid(384, 217), grid(110, 62)], tall: [grid(217, 384), grid(62, 110)], one: grid(1, 1) }
  const dv = g.createVertexArray()
  const db = g.createBuffer()
  const da = new Float32Array(320 * 8)
  g.bindVertexArray(dv)
  g.bindBuffer(g.ARRAY_BUFFER, db)
  g.bufferData(g.ARRAY_BUFFER, da.byteLength, g.DYNAMIC_DRAW)
  g.enableVertexAttribArray(0)
  g.vertexAttribPointer(0, 4, g.FLOAT, false, 32, 0)
  g.enableVertexAttribArray(1)
  g.vertexAttribPointer(1, 4, g.FLOAT, false, 32, 16)
  g.bindVertexArray(null)

  const tex: Record<string, Texture> = {}
  function load(name: string, mip: boolean): Promise<void> {
    if (tex[name]) return tex[name].done
    const t = { w: 0, h: 0 } as Texture
    tex[name] = t
    t.done = picture(name).then((image) => {
      t.t = g!.createTexture()
      t.w = image.naturalWidth
      t.h = image.naturalHeight
      g!.bindTexture(g!.TEXTURE_2D, t.t)
      g!.pixelStorei(g!.UNPACK_COLORSPACE_CONVERSION_WEBGL, g!.NONE)
      g!.texImage2D(g!.TEXTURE_2D, 0, g!.RGBA, g!.RGBA, g!.UNSIGNED_BYTE, image)
      g!.texParameteri(g!.TEXTURE_2D, g!.TEXTURE_WRAP_S, g!.CLAMP_TO_EDGE)
      g!.texParameteri(g!.TEXTURE_2D, g!.TEXTURE_WRAP_T, g!.CLAMP_TO_EDGE)
      if (mip) g!.generateMipmap(g!.TEXTURE_2D)
      g!.texParameteri(g!.TEXTURE_2D, g!.TEXTURE_MIN_FILTER, mip ? g!.LINEAR_MIPMAP_LINEAR : g!.LINEAR)
      t.ok = true
    })
    return t.done
  }
  /** Sets every uniform the program has from `vals`; what is not named is zero. */
  const uniforms = (p: Program, vals: Values) => {
    g.useProgram(p.p)
    let unit = 0
    for (const k in p.u) {
      const [l, t, n] = p.u[k]
      const v = vals[k]
      if (t === g.SAMPLER_2D) {
        g.activeTexture(g.TEXTURE0 + unit)
        g.bindTexture(g.TEXTURE_2D, v as WebGLTexture)
        g.uniform1i(l, unit++)
      } else if (t === g.FLOAT) g.uniform1f(l, (v as number) || 0)
      else if (t === g.FLOAT_VEC2) g.uniform2fv(l, (v as number[]) || new Float32Array(2 * n))
      else if (t === g.FLOAT_VEC3) g.uniform3fv(l, (v as number[]) || new Float32Array(3 * n))
      else if (t === g.FLOAT_VEC4) g.uniform4fv(l, (v as number[]) || new Float32Array(4 * n))
    }
  }
  const mesh = (m: Mesh) => {
    g.bindVertexArray(m.o)
    g.drawElements(g.TRIANGLES, m.n, g.UNSIGNED_INT, 0)
  }
  return { g, c: canvas, P, G, tex, load, uniforms, mesh, dv, db, da }
}

export type Renderer = NonNullable<ReturnType<typeof build>>
