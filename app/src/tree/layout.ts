import type { Task } from '../state/types'
import { PARCH } from './stag'
import type { Bough, Box, Hung, Scene, Sheet, Size, Spot } from './types'

type Length = 'l' | 'm' | 's'

/** Widths from the mockup's table. Heights follow from each painted sheet, so none is pulled out of shape. */
const WIDTHS: Record<Size, Record<Sheet, number>> = {
  wide: { 'l-1': 216, 'l-2': 212, 'l-3': 206, 'm-1': 132, 'm-2': 126, 's-1': 142, 's-2': 146, 's-3': 142 },
  phone: { 'l-1': 160, 'l-2': 164, 'l-3': 162, 'm-1': 112, 'm-2': 110, 's-1': 118, 's-2': 116, 's-3': 118 },
}
const SHEETS: Record<Length, Sheet[]> = { l: ['l-1', 'l-2', 'l-3'], m: ['m-1', 'm-2'], s: ['s-1', 's-2', 's-3'] }

interface Sizing {
  /** The open top of a board, above its solid part: only rope there, so a tied board may start in it. */
  rim: number
  /** Clear air kept between boards. */
  gap: number
  /** The longest a rope from wood to knot may be. */
  rope: number
  /** How far below its wood a knot may be tried, shortest first. */
  drops: number[]
  /** How far down the scene a board may reach, as a part of its height. */
  floor: number
  /** Where the eye is when the screen opens, as parts of the scene: boards gather round it. */
  eye: [number, number]
  /** How many places are kept wide enough for a large board, if twenty still find room. */
  mostBig: number
}
const SIZING: Record<Size, Sizing> = {
  // The wide floor keeps boards out of the plants at the front. On a phone the scene's keepClear guards the foot.
  wide: { rim: 18, gap: 4, rope: 150, drops: [0, 18, 36, 56, 78, 100, 124, 148], floor: 770 / 900, eye: [0.5, 0.33], mostBig: 5 },
  phone: { rim: 14, gap: 3, rope: 120, drops: [0, 16, 32, 48, 66, 84, 102, 118], floor: 1, eye: [0.5, 0.73], mostBig: 8 },
}
/** The side of the little square that holds one knot to try. */
const GRAIN = 15
const LEANS = [0, -0.2, 0.2, -0.4, 0.4, -0.6, 0.6]
/** At least this many boards find a place before any is kept for a large one. */
const ENOUGH = 20

/** A tied board hangs this far up into the one above it. */
const TUCK = 9

interface Placed { task: Task; x: number; y: number; w: number; h: number; sheet: Sheet; big: boolean }

/** A number that is always the same for the same words. */
function hash(text: string): number {
  let n = 2166136261
  for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619)
  return n >>> 0
}

function shape(task: Task, length: Length, size: Size, x: number, y: number): Placed {
  const choices = SHEETS[length]
  const sheet = choices[hash(task.id) % choices.length]
  const w = WIDTHS[size][sheet]
  const h = Math.round((w * PARCH[sheet].h) / PARCH[sheet].w)
  return { task, x, y, w, h, sheet, big: length === 'l' }
}

/** The part of a hanging board that nothing may cover. */
export function solid(board: { x: number; y: number; w: number; h: number; sheet: Sheet }, size: Size): Box {
  const { rim } = SIZING[size]
  return { x: board.x - PARCH[board.sheet].knot * board.w, y: board.y + rim, w: board.w, h: board.h - rim }
}

const meets = (a: Box, b: Box, gap: number) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap

type Point = { x: number; y: number }

/** Whether a rope from `a` to `b` passes over a box. */
export function crosses(a: Point, b: Point, box: Box): boolean {
  // Most ropes are nowhere near: that is told apart first, as this is asked millions of times.
  if ((a.x <= box.x && b.x <= box.x) || (a.x >= box.x + box.w && b.x >= box.x + box.w)) return false
  if ((a.y <= box.y && b.y <= box.y) || (a.y >= box.y + box.h && b.y >= box.y + box.h)) return false
  const run = b.x - a.x
  const fall = b.y - a.y
  if (run === 0 || fall === 0) return true
  const left = (box.x - a.x) / run
  const right = (box.x + box.w - a.x) / run
  const top = (box.y - a.y) / fall
  const foot = (box.y + box.h - a.y) / fall
  return Math.max(0, Math.min(left, right), Math.min(top, foot)) < Math.min(1, Math.max(left, right), Math.max(top, foot))
}

/** The knot a rope to this place comes down from: the nearest wood at or above it. */
function boughFor(scene: Scene, x: number, y: number): Bough {
  let best = scene.boughs[0]
  let least = Infinity
  for (const bough of scene.boughs) {
    const far = Math.hypot(bough.x - x, bough.y - y) + (bough.y > y + 1 ? scene.h : 0)
    if (far < least) {
      least = far
      best = bough
    }
  }
  return best
}

const ropeLength = (from: Point, to: Point) => Math.hypot(from.x - to.x, from.y - to.y)

/** Whether a board and its rope break nothing on the scene itself. `longest` is the rope allowed. */
function sound(box: Box, knot: Point, bough: Bough, scene: Scene, size: Size, longest: number): boolean {
  if (box.x < 0 || box.y < 0 || box.x + box.w > scene.w || box.y + box.h > scene.h * SIZING[size].floor) return false
  if (ropeLength(bough, knot) > longest) return false
  return !scene.keepClear.some((k) => meets(box, k, 0) || crosses(bough, knot, k))
}

/** How far past a board's edge one tied to it may still begin. */
const BESIDE = 22
/** How far below its host's foot a tied knot may be, on a longer tie. */
const SLACK = 62

/** How far to the left or right of its host's knot a tied knot is when the two boards are side by side. */
function aside(board: Placed, host: Placed): [left: number, right: number] {
  const hk = PARCH[host.sheet].knot
  const bk = PARCH[board.sheet].knot
  return [hk * host.w + (1 - bk) * board.w, (1 - hk) * host.w + bk * board.w]
}

/** Whether a board reads as hanging from another: lower than it, and beneath it or close beside it. */
function hangsFrom(board: Placed, host: Placed): boolean {
  const fall = board.y - host.y
  if (fall < host.h * 0.4 || fall > host.h + SLACK) return false
  const [left, right] = aside(board, host)
  const dx = board.x - host.x
  return dx >= -left - BESIDE && dx <= right + BESIDE
}

/**
 * Whether a board may be where it is on the scene, and could hang there from the wood alone once what is
 * above it has gone, on a longer rope than a new one gets.
 */
function stands(box: Box, knot: Point, scene: Scene, size: Size): boolean {
  if (box.x < 0 || box.y < 0 || box.x + box.w > scene.w || box.y + box.h > scene.h * SIZING[size].floor) return false
  return ropeLength(boughFor(scene, knot.x, knot.y), knot) <= SIZING[size].rope * 2 + 40 && !scene.keepClear.some((k) => meets(box, k, 0))
}

/** A board that is up, with the wood its rope comes from. One tied beneath another has none. */
interface Up extends Placed { from: Bough | null }

const up = (board: Placed, scene: Scene, others: Up[], family: (task: Task) => boolean, isUp = (o: Up) => hangsFrom(board, o)): Up => ({
  ...board,
  from: board.task.tied && others.some((o) => family(o.task) && isUp(o)) ? null : boughFor(scene, board.x, board.y),
})

/** Whether two hanging things are clear of each other: boards apart, and neither rope over the other board. */
function apart(a: Box, aKnot: Point, aFrom: Bough | null, b: Box, bKnot: Point, bFrom: Bough | null, size: Size): boolean {
  if (meets(a, b, SIZING[size].gap)) return false
  return !(aFrom && crosses(aFrom, aKnot, b)) && !(bFrom && crosses(bFrom, bKnot, a))
}

function fits(board: Placed, others: Up[], scene: Scene, size: Size, longest = SIZING[size].rope): boolean {
  const box = solid(board, size)
  const from = boughFor(scene, board.x, board.y)
  return sound(box, board, from, scene, size, longest) && others.every((o) => apart(box, board, from, solid(o, size), o, o.from, size))
}

/** A place a board could hang, big enough for any sheet of its length. */
interface Slot { x: number; y: number; big: boolean; box: Box; from: Bough }

/** Every knot worth trying, with room for any board of this length. */
function places(scene: Scene, size: Size, length: Length): Slot[] {
  const { rim, rope, drops } = SIZING[size]
  const shapes = SHEETS[length].map((sheet) => ({ w: WIDTHS[size][sheet], h: (WIDTHS[size][sheet] * PARCH[sheet].h) / PARCH[sheet].w, knot: PARCH[sheet].knot }))
  const left = Math.max(...shapes.map((s) => s.knot * s.w))
  const right = Math.max(...shapes.map((s) => (1 - s.knot) * s.w))
  const h = Math.round(Math.max(...shapes.map((s) => s.h)))
  // One knot to a little square of the scene, the one on the shortest rope, so the search stays quick.
  const found = new Map<string, Slot>()
  for (const bough of scene.boughs) {
    for (const drop of drops) {
      for (const lean of drop === 0 ? [0] : LEANS) {
        const x = Math.round(bough.x + lean * (left + right))
        const y = Math.round(bough.y + drop)
        const box = { x: x - left, y: y + rim, w: left + right, h: h - rim }
        const from = boughFor(scene, x, y)
        if (!sound(box, { x, y }, from, scene, size, rope)) continue
        const key = `${Math.round(x / GRAIN)},${Math.round(y / GRAIN)}`
        const was = found.get(key)
        if (!was || ropeLength(from, { x, y }) < ropeLength(was.from, was)) found.set(key, { x, y, big: length === 'l', box, from })
      }
    }
  }
  return [...found.values()]
}

const clash = (a: Slot, b: Slot, size: Size) =>
  Math.abs(a.x - b.x) < 460 && Math.abs(a.y - b.y) < 420 && !apart(a.box, a, a.from, b.box, b, b.from, size)

/** For each place, the other places it would spoil. Worked out once, the slow part of planning. */
function spoiled(slots: Slot[], size: Size): number[][] {
  const near: number[][] = slots.map(() => [])
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      if (clash(slots[i], slots[j], size)) {
        near[i].push(j)
        near[j].push(i)
      }
    }
  }
  return near
}

/**
 * Chooses places that are clear of each other, each time the one that spoils the fewest others, with a
 * short rope counting in its favour. Up to `large` large ones come first, then as many small as fit.
 */
function pack(slots: Slot[], near: number[][], size: Size, large: number): Slot[] {
  const gone = slots.map(() => false)
  const out: Slot[] = []
  const rounds: [boolean, number][] = [[true, large], [false, Infinity]]
  for (const [big, most] of rounds) {
    const spoils = near.map((n) => n.filter((j) => !gone[j] && slots[j].big === big).length)
    for (let count = 0; count < most; count++) {
      let best = -1
      let least = Infinity
      for (let i = 0; i < slots.length; i++) {
        if (gone[i] || slots[i].big !== big) continue
        const cost = (spoils[i] + 1) * (1 + ropeLength(slots[i].from, slots[i]) / SIZING[size].rope)
        if (cost < least) {
          least = cost
          best = i
        }
      }
      if (best < 0) break
      out.push(slots[best])
      for (const i of [best, ...near[best]]) {
        if (gone[i]) continue
        gone[i] = true
        if (slots[i].big === big) for (const j of near[i]) spoils[j]--
      }
    }
  }
  return out
}

/**
 * The free places in the order to try them: near the eye on an empty tree, and after that away from
 * what already hangs, so a few boards are spread over the crown.
 */
function inTurn(slots: Slot[], scene: Scene, size: Size, hanging: Point[]): Slot[] {
  const eye = { x: scene.w * SIZING[size].eye[0], y: scene.h * SIZING[size].eye[1] }
  // Height counts for more than width, so the crown fills across before it fills down.
  // Across a narrow screen counts for more too.
  const [across, down] = size === 'wide' ? [1, 1.6] : [2, 1]
  const span = (a: Point, b: Point) => Math.hypot((a.x - b.x) * across, (a.y - b.y) * down)
  // A phone shows a screenful round the eye, so there the few stay closer to it.
  const [apartEnough, pull] = size === 'wide' ? [640, 0.35] : [300, 0.9]
  const worth = new Map(
    slots.map((slot) => {
      const room = hanging.length ? Math.min(apartEnough, ...hanging.map((h) => span(h, slot))) : 0
      return [slot, room - span(slot, eye) * (hanging.length ? pull : 1.5) - ropeLength(slot.from, slot) * 0.8]
    }),
  )
  return [...slots].sort((a, b) => worth.get(b)! - worth.get(a)!)
}

interface Plan { slots: Slot[]; large: number; spare: Slot[] }
const plans = new Map<string, Plan>()

/**
 * The places of a scene, worked out from the scene alone, so that a board's place never depends on what
 * is added after it. As many are wide enough for a large board as still leaves room for twenty.
 */
function planFor(scene: Scene, size: Size): Plan {
  const key = `${size}:${JSON.stringify(scene)}`
  const known = plans.get(key)
  if (known) return known
  const small = places(scene, size, 's')
  const all = [...places(scene, size, 'l'), ...small]
  const near = spoiled(all, size)
  let slots: Slot[] = []
  for (let keep = SIZING[size].mostBig; keep >= 0; keep--) {
    const next = pack(all, near, size, keep)
    if (next.length > slots.length) slots = next
    if (next.length >= ENOUGH) {
      slots = next
      break
    }
  }
  const spare = spareFor(scene, size, small)
  const plan = { slots, large: slots.filter((s) => s.big).length, spare }
  if (plans.size > 30) plans.clear()
  plans.set(key, plan)
  return plan
}

const spares = new Map<string, Slot[]>()

/** Every place a small board could hang, the shortest ropes first. Cheap beside the whole plan, which a finger cannot wait for. */
function spareFor(scene: Scene, size: Size, small?: Slot[]): Slot[] {
  const key = `${size}:${JSON.stringify(scene)}`
  let known = spares.get(key)
  if (!known) {
    known = [...(small ?? places(scene, size, 's'))].sort((a, b) => ropeLength(a.from, a) - ropeLength(b.from, b))
    if (spares.size > 30) spares.clear()
    spares.set(key, known)
  }
  return known
}

/** The best free place tied beneath a board of the same family, the one it was tied to first. */
function beneath(task: Task, length: Length, scene: Scene, size: Size, others: Up[], family: Up[], [nth, of] = [0, 1]): Placed | null {
  const { gap } = SIZING[size]
  let best: Placed | null = null
  let least = Infinity
  // Where more than one hangs from the same board, they make room for each other side by side.
  const side = (of > 1 ? (nth % 2 ? 1 : -1) : 0) * (WIDTHS[size]['s-1'] / 2 + gap)
  for (const host of family) {
    const reach = Math.round(host.w * 0.72)
    for (let dx = -reach; dx <= reach; dx += 6) {
      for (const dy of [0, 8, 16]) {
        const cost = dy * 3 + Math.abs(dx - side) * 0.2 + (host.task.id === task.tied ? 0 : 30)
        if (cost >= least) continue
        const board = shape(task, length, size, host.x + dx, host.y + host.h - TUCK + dy)
        const box = solid(board, size)
        if (!stands(box, board, scene, size)) continue
        const clear = others.every((o) => !meets(box, solid(o, size), gap) && !(o.from && crosses(o.from, o, box)))
        if (!clear) continue
        least = cost
        best = board
      }
    }
  }
  return best
}

/** The first task up the line of ties that is on this tree, which names the family. */
function rootOf(task: Task, byId: Map<string, Task>): Task {
  const seen = new Set([task.id])
  let at = task
  while (at.tied && byId.has(at.tied) && !seen.has(at.tied)) {
    seen.add(at.tied)
    at = byId.get(at.tied)!
  }
  return at
}

/** Moves what hangs where the bundle must. The newest tasks give up their places when there are no others. */
function clearFor(bundle: Box, placed: Map<string, Up>, ordered: Task[], byId: Map<string, Task>, scene: Scene, size: Size) {
  const round = { ...scene, keepClear: [...scene.keepClear, bundle] }
  const inWay = () => ordered.find((t) => placed.has(t.id) && meets(solid(placed.get(t.id)!, size), bundle, 0))
  for (let found = inWay(); found; found = inWay()) {
    const root = rootOf(found, byId)
    const members = familyFrom(ordered, placed.has(root.id) ? root : found).filter((m, i) => i === 0 || placed.has(m.task.id))
    const ids = new Set(members.map((m) => m.task.id))
    const others = [...placed.values()].filter((o) => !ids.has(o.task.id))
    const at = placed.get(members[0].task.id)!
    const boards = nearest(members, at, others, round, size, Infinity, workFor(Infinity))
    if (boards) {
      for (const board of boards) placed.set(board.task.id, up(board, scene, [...others, ...boards.map((b) => ({ ...b, from: null }))], (t) => ids.has(t.id)))
      continue
    }
    // No room: the newest with nothing tied beneath it goes in, which may be the one in the way.
    const newest = [...ordered].reverse().find((t) => placed.has(t.id) && !ordered.some((o) => o.tied === t.id && placed.has(o.id)))
    placed.delete((newest ?? found).id)
  }
}

/**
 * Where every board hangs. Boards with a kept spot stay there while it still fits; the others are hung
 * in the order they were made, so a new one never moves an old one. What finds no room comes back in
 * `rest`, the newest.
 */
export function layout(tasks: Task[], scene: Scene, size: Size, isBig: (task: Task) => boolean, bundle?: Box): { hung: Hung[]; rest: string[] } {
  const ordered = [...tasks].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const byId = new Map(ordered.map((t) => [t.id, t]))
  const placed = new Map<string, Up>()
  const all = () => [...placed.values()]
  const spots = new Map<string, Spot>()
  const plan = planFor(scene, size)
  const hostOf = (task: Task) => (task.tied ? byId.get(task.tied) : undefined)

  const kin = (task: Task) => (other: Task) => rootOf(other, byId).id === rootOf(task, byId).id

  /** Whether a kept spot may stand: clear of the boards already up, and sound on the scene itself. */
  const free = (board: Placed) => {
    const box = solid(board, size)
    // Where the rope runs is let be: what hung beside or beneath a board that has since closed must not move.
    return (
      stands(box, board, scene, size) &&
      all().every((o) => !meets(box, solid(o, size), SIZING[size].gap))
    )
  }

  // Kept spots first, each at its smallest, so one that has grown never pushes another off its place.
  // What it is tied beneath goes up before it, so that it is known to need no rope of its own.
  const keep = (task: Task, seen = new Set<string>()) => {
    const spot = task.spots?.[size]
    if (!spot || placed.has(task.id) || seen.has(task.id)) return
    seen.add(task.id)
    const parent = hostOf(task)
    if (parent && !parent.backAt) keep(parent, seen)
    const small = shape(task, 's', size, spot[0], spot[1])
    // A tie beats an old spot: if what it hangs from has lost its own place, it follows. Closing a head
    // ties boards to a neighbour without moving them, so how far apart they are says nothing.
    if (parent && !parent.backAt && !spots.has(parent.id)) return
    // What is above may not have grown to its full length yet.
    const board = up(small, scene, all(), kin(task), (o) => hangsFrom(small, o) || hangsFrom(small, shape(o.task, 'l', size, o.x, o.y)))
    if (!free(board)) return
    placed.set(task.id, board)
    spots.set(task.id, spot)
  }
  // One brought back comes after all that stayed, so that it never takes a place from them.
  for (const task of [...ordered].sort((a, b) => (a.backAt ?? '').localeCompare(b.backAt ?? ''))) keep(task)
  // Then each takes the sheet it should have, where there is room for it.
  let bigs = 0
  const mayBeBig = (task: Task) => bigs < plan.large && isBig(task)
  for (const task of ordered) {
    if (!spots.has(task.id) || !mayBeBig(task)) continue
    const now = placed.get(task.id)!
    const next = shape(task, 'l', size, now.x, now.y)
    const box = solid(next, size)
    const clear =
      stands(box, next, scene, size) &&
      all().every((o) => o === placed.get(task.id) || apart(box, next, now.from, solid(o, size), o, o.from, size))
    if (!clear) continue
    placed.set(task.id, { ...next, from: now.from })
    bigs++
  }

  /** The first place in the plan that is still free, a large one for a large board. */
  const onBough = (task: Task, length: Length): Placed | null => {
    const big = length === 'l'
    const turn = (wide: boolean) => inTurn(plan.slots.filter((s) => s.big === wide), scene, size, all())
    // A small board leaves the wide places alone while there is any other.
    // One that has others tied to it goes, if it can, where the first of them has room beneath.
    const own = ordered.filter((t) => t.tied === task.id && !placed.has(t.id)).slice(0, 3)
    const roomFor = (head: Up) => {
      const family = [head]
      return own.every((child, i) => {
        const found = beneath(child, 's', scene, size, [...all(), ...family], family, [i, own.length])
        if (found) family.push({ ...found, from: null })
        return !!found
      })
    }
    let first: Placed | null = null
    for (const slot of big ? turn(true) : [...turn(false), ...turn(true), ...plan.spare]) {
      const board = shape(task, length, size, slot.x, slot.y)
      if (!fits(board, all(), scene, size)) continue
      if (!own.length || roomFor(up(board, scene, all(), kin(task)))) return board
      first ??= board
    }
    return first
  }

  const waiting = new Set<string>()
  let full = false
  const hang = (task: Task) => {
    if (placed.has(task.id) || waiting.has(task.id) || full) return
    waiting.add(task.id)
    const parent = hostOf(task)
    if (parent) hang(parent)
    if (full) return
    const root = rootOf(task, byId)
    const lengths: Length[] = mayBeBig(task) ? ['l', 's'] : ['s']
    const family = parent ? all().filter((o) => rootOf(o.task, byId).id === root.id) : []
    let board: Placed | null = null
    const siblings = parent ? ordered.filter((t) => t.tied === parent.id) : []
    for (const length of lengths) board ??= family.length ? beneath(task, length, scene, size, all(), family, [siblings.indexOf(task), siblings.length]) : null
    // A tied board with nowhere beneath its family stays where it was, if it was anywhere.
    const spot = task.spots?.[size]
    if (!board && parent && spot) {
      const was = shape(task, 's', size, spot[0], spot[1])
      if (free(was)) board = was
    }
    for (const length of lengths) board ??= onBough(task, length)
    if (!board) full = true
    else {
      placed.set(task.id, up(board, scene, all(), kin(task)))
      if (board.big) bigs++
    }
  }
  for (const task of ordered) hang(task)
  // Once something is left over, the bundle that says so needs its place. A board already there moves,
  // with its family, to the nearest free place, and the newest of the others goes into the bundle for it.
  if (bundle && ordered.some((t) => !placed.has(t.id))) clearFor(bundle, placed, ordered, byId, scene, size)

  const hung: Hung[] = []
  const rest: string[] = []
  for (const task of ordered) {
    const board = placed.get(task.id)
    if (!board) {
      rest.push(task.id)
      continue
    }
    const { x, y, w, h, sheet, big, from } = board
    const family = task.tied && byId.has(task.tied) ? rootOf(task, byId).id : null
    const host =
      family
        ? all().filter((o) => o !== board && rootOf(o.task, byId).id === family && hangsFrom(board, o))
          .sort((a, b) => Number(b.task.id === task.tied) - Number(a.task.id === task.tied))[0]
        : undefined
    const turn = ((hash(`${task.id}~`) % 37) - 18) / 10
    hung.push({ id: task.id, x, y, w, h, sheet, big, turn, ...(host ? { under: host.task.id } : { bough: from ?? boughFor(scene, x, y) }) })
  }
  return { hung, rest }
}

/** As many boards as a tree may hold with any two of them still sure to tie. */
const SURE = 14
/** How far from the finger a board let go may land: about a board's width. */
const REACH: Record<Size, number> = { wide: 150, phone: 120 }
/** How close round the finger places are tried before the scene's own. */
const RINGS = [0, 14, 28, 44, 62]

const layouts = new WeakMap<Task[], Map<string, Hung[]>>()

/** The tree as it hangs now, worked out once for one list of tasks. */
function hanging(tasks: Task[], scene: Scene, size: Size, isBig: (task: Task) => boolean): Hung[] {
  const key = `${size}:${scene.w}:${scene.h}:${tasks.map((t) => (isBig(t) ? 1 : 0)).join('')}`
  const known = layouts.get(tasks) ?? new Map<string, Hung[]>()
  layouts.set(tasks, known)
  const hung = known.get(key) ?? layout(tasks, scene, size, isBig).hung
  known.set(key, hung)
  return hung
}

/** A board of the family being hung, and which of those before it the task is tied to. */
interface Member { task: Task; parent: number }

/** A task and all tied beneath it, each after what it is tied to. */
function familyFrom(tasks: Task[], head: Task): Member[] {
  const out: Member[] = [{ task: head, parent: -1 }]
  const seen = new Set([head.id])
  const made = [...tasks].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  for (let i = 0; i < out.length; i++) {
    for (const t of made) {
      if (t.status !== 'open' || t.tied !== out[i].task.id || seen.has(t.id)) continue
      seen.add(t.id)
      out.push({ task: t, parent: i })
    }
  }
  return out
}

const ways = new Map<string, [number, number][]>()

/** How far from a host's knot a board could hang from it, the most natural first: beneath, then lower to either side. */
function below(probe: Placed, size: Size, host: Placed): [number, number][] {
  const key = `${size}:${probe.sheet}:${host.sheet}`
  const known = ways.get(key)
  if (known) return known
  const { rim, gap } = SIZING[size]
  const [left, right] = aside(probe, host)
  const found: [number, number, number][] = []
  // Beneath, from as tight as the two boards allow to a little slack.
  const tight = host.h - rim + gap
  for (const fall of [host.h - TUCK, host.h - TUCK + 10, tight, host.h + 22, host.h + 40, host.h + SLACK]) {
    for (let dx = -Math.floor(left); dx <= right; dx += 11) {
      found.push([dx, fall, Math.abs(dx) * 0.3 + Math.abs(fall - host.h + TUCK)])
    }
  }
  // Beside it, lower down.
  for (const part of [1, 0.82, 0.64, 0.45]) {
    for (const out of [gap, gap + 12]) {
      for (const dx of [-(left + out), right + out]) found.push([dx, host.h * part, 80 + (1 - part) * 80 + out])
    }
  }
  const sorted = found.sort((a, b) => a[2] - b[2]).map(([dx, fall]): [number, number] => [dx, fall])
  ways.set(key, sorted)
  return sorted
}

/** When looking for room is to be given up, by the clock: an answer of "home" beats a screen that stops. */
interface Work { until: number }
/** Milliseconds: for a place on open wood while a finger moves, and for any answer on letting go. */
const MOVING = 4.5
const LETTING = 40
const workFor = (ms: number): Work => ({ until: performance.now() + ms })
const spent = (work: Work) => performance.now() > work.until

/** The most ways one board of a family is tried before the one above it is given another place. */
const WAYS = 4
/** The most places tried for a family from one place of its head. */
const PATIENCE = 40

/**
 * Hangs the rest of a family from its head, among boards that stay as they are. `stay` holds members
 * that are not to move. Null when they cannot all hang from one another.
 */
function hangFamily(members: Member[], head: Placed, stay: Map<string, Placed>, others: Up[], scene: Scene, size: Size, work: Work, most = WAYS): Placed[] | null {
  const { gap } = SIZING[size]
  const done: Placed[] = [head]
  let tries = 0
  const loose = members.slice(1)
  // Those that stay are up already, so the rest are hung round them.
  for (const m of loose) {
    const kept = stay.get(m.task.id)
    if (kept) done.push(kept)
  }
  const waiting = loose.filter((m) => !stay.has(m.task.id))

  const there = obstacles(others, size)
  const up = done.map((d) => solid(d, size))
  const clear = (board: Placed, host: Placed) => {
    const box = solid(board, size)
    if (up.some((d) => meets(box, d, gap))) return false
    for (let i = 0; i < others.length; i++) if (meets(box, there[i], gap)) return false
    if (!stands(box, board, scene, size)) return false
    const rope = { x: host.x, y: host.y + host.h * 0.9 }
    return others.every((o, i) => !(o.from && crosses(o.from, o, box)) && !crosses(rope, board, there[i]))
  }

  const next = (i: number): boolean => {
    if (i === waiting.length) return true
    const { task, parent } = waiting[i]
    const tiedTo = members[parent].task.id
    const hosts = [...done].sort((a, b) => Number(b.task.id === tiedTo) - Number(a.task.id === tiedTo))
    const probe = shape(task, 's', size, 0, 0)
    const taken: Placed[] = []
    for (const host of hosts) {
      for (const [dx, fall] of below(probe, size, host)) {
        const x = Math.round(host.x + dx)
        const y = Math.round(host.y + fall)
        // Ways that are nearly the same are not worth a second look.
        if (taken.some((t) => Math.abs(t.x - x) < 40 && Math.abs(t.y - y) < 30)) continue
        if (spent(work)) return false
        const board = { ...probe, x, y }
        if (!clear(board, host)) continue
        if (++tries > PATIENCE) return false
        taken.push(board)
        done.push(board)
        up.push(solid(board, size))
        if (next(i + 1)) return true
        done.pop()
        up.pop()
        if (taken.length >= most) return false
      }
    }
    return false
  }
  return next(0) && reads(done) ? done : null
}

const solids = new WeakMap<Up[], Box[]>()

/** What each of the boards that stay covers, worked out once. */
function obstacles(others: Up[], size: Size): Box[] {
  const known = solids.get(others)
  if (known) return known
  const boxes = others.map((o) => solid(o, size))
  solids.set(others, boxes)
  return boxes
}

/** Whether every board of a family but its head is seen to hang from another of them. */
const reads = (boards: Placed[]) => boards.every((b, i) => i === 0 || boards.some((host) => host !== b && hangsFrom(b, host)))

/** What letting go would do. `moves` says where each board of the family is to hang, the dropped one too. */
export interface Drop { spot: Spot; host?: string; moves?: Record<string, Spot> }

const movesOf = (boards: Placed[]) => Object.fromEntries(boards.map((b) => [b.task.id, [b.x, b.y] as Spot]))

const asUp = (h: Hung, task: Task): Up => ({ task, x: h.x, y: h.y, w: h.w, h: h.h, sheet: h.sheet, big: h.big, from: h.bough ?? null })

/** Small steps from where a head hangs, out to about two boards. */
const AROUND = Array.from({ length: 25 }, (_, i) => i - 12).flatMap((i) => Array.from({ length: 25 }, (_, j) => [i * 17, (j - 12) * 17] as const)).filter(([x, y]) => (x || y) && Math.hypot(x, y) <= 210)

const ties = new WeakMap<object, Map<string, Drop | null>>()

/**
 * Where everything would go if `id` were tied under `host`. The family gives way, never its neighbours:
 * first only what was dropped finds room, then the family is hung again, and last its head moves with
 * it to the nearest place where all of them fit. Null: there is no such place, or the tie is refused.
 */
export function tieAt(
  tasks: Task[],
  scene: Scene,
  size: Size,
  isBig: (task: Task) => boolean,
  id: string,
  host: string,
  shown?: Hung[],
): Drop | null {
  const key = `${size}:${id}>${host}:${scene.keepClear.length}`
  const known = ties.get(shown ?? tasks) ?? new Map<string, Drop | null>()
  ties.set(shown ?? tasks, known)
  let found = known.get(key)
  if (found === undefined) {
    found = tie(tasks, scene, size, shown ?? hanging(tasks, scene, size, isBig), id, host)
    known.set(key, found)
  }
  return found
}

function tie(tasks: Task[], scene: Scene, size: Size, now: Hung[], id: string, host: string): Drop | null {
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const task = byId.get(id)
  const above = byId.get(host)
  if (!task || !above || id === host || task.status !== 'open' || above.status !== 'open') return null
  const moved = new Set(familyFrom(tasks, task).map((m) => m.task.id))
  if (moved.has(host)) return null
  const drawn = new Map(now.map((h) => [h.id, h]))
  if (task.tied === host) {
    const own = drawn.get(id)
    return own ? { spot: [own.x, own.y], host } : null
  }
  const after = tasks.map((t) => (t.id === id ? { ...t, tied: host } : t))
  const afterById = new Map(after.map((t) => [t.id, t]))
  let head = afterById.get(host)!
  const seen = new Set<string>()
  while (head.tied && afterById.get(head.tied)?.status === 'open' && !seen.has(head.id)) {
    seen.add(head.id)
    head = afterById.get(head.tied)!
  }
  const members = familyFrom(after, head)
  const at = drawn.get(head.id)
  if (!at) return null
  const family = new Set(members.map((m) => m.task.id))
  const others = now.filter((h) => byId.has(h.id) && !family.has(h.id)).map((h) => asUp(h, byId.get(h.id)!))
  const stay = new Map<string, Placed>()
  for (const m of members.slice(1)) {
    const h = drawn.get(m.task.id)
    if (h && !moved.has(m.task.id)) stay.set(m.task.id, asUp(h, m.task))
  }
  const answer = (boards: Placed[]): Drop => {
    const moves = movesOf(boards)
    return { spot: moves[id], host, moves }
  }
  // Up to here a tie is always made. On a fuller tree, or for more, it is given up rather than waited for.
  const sure = now.length <= SURE && members.length <= 4
  const work = workFor(sure ? Infinity : LETTING)
  // The head where it hangs, as large as it is drawn if that leaves room, and otherwise smaller.
  const heads = [asUp(at, head), ...(at.big ? [shape(head, 's', size, at.x, at.y)] : [])]
  for (const keeping of [stay, new Map<string, Placed>()]) {
    for (const start of heads) {
      const boards = hangFamily(members, start, keeping, others, scene, size, work)
      if (boards) return answer(boards)
    }
  }
  // On a fuller tree, a family that would have to go far stays home.
  const farthest = sure ? Infinity : REACH[size] * 2
  const boards = nearest(members, at, others, scene, size, farthest, work)
  return boards ? answer(boards) : null
}

/** A family hung from the nearest place to `at`, no farther than `farthest`, where all of it fits. */
function nearest(members: Member[], at: Point, others: Up[], scene: Scene, size: Size, farthest: number, work: Work): Placed[] | null {
  const head = members[0].task
  const far = (p: Point) => Math.hypot(p.x - at.x, p.y - at.y)
  const tried = (places: Point[], most: number) => {
    for (const place of places.filter((p) => far(p) <= farthest).sort((a, b) => far(a) - far(b))) {
      if (spent(work)) break
      const start = shape(head, 's', size, place.x, place.y)
      // Ruled out by what it would cover, before anything dearer is asked.
      const box = solid(start, size)
      if (obstacles(others, size).some((o) => meets(box, o, SIZING[size].gap))) continue
      if (!fits(start, others, scene, size)) continue
      const boards = hangFamily(members, start, new Map(), others, scene, size, work, most)
      if (boards) return boards
    }
    return null
  }
  // Close round where it hangs is looked at more finely than the plan's own places.
  const spare = spareFor(scene, size)
  const thin = new Map(spare.map((p) => [`${Math.round(p.x / 26)},${Math.round(p.y / 26)}`, p]))
  const likely = [...AROUND.map(([dx, dy]) => ({ x: at.x + dx, y: at.y + dy })), ...thin.values()]
  // First each board takes the first way it finds, which nearly always does and is far quicker. Only
  // then is every way looked through, and, where any distance is allowed, none of the places left out.
  return tried(likely, 1) ?? tried(likely, WAYS) ?? (farthest === Infinity ? tried(spare, WAYS) : null)
}

/**
 * Where a board would go if let go with its knot at `at`: over a board, tied under it with `host`, as
 * `tieAt` says, or home; on open wood, a place on a branch within a board's width, with all that is tied
 * beneath it hung there too. Null: it swings home.
 */
export function dropAt(
  tasks: Task[],
  scene: Scene,
  size: Size,
  isBig: (task: Task) => boolean,
  id: string,
  at: Spot,
  /** The boards as they are drawn now, when that is not just as `layout` has them. */
  shown?: Hung[],
  /** The finger is still moving: over a board, say only which; on open wood, give up sooner. */
  moving?: boolean,
): Drop | null {
  const task = tasks.find((t) => t.id === id)
  if (!task || task.status !== 'open') return null
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const members = familyFrom(tasks, task)
  const carried = new Set(members.map((m) => m.task.id))
  const [x, y] = at
  const now = shown ?? hanging(tasks, scene, size, isBig)
  const others = now.filter((h) => byId.has(h.id) && !carried.has(h.id))

  const over = others.find((h) => {
    const box = solid(h, size)
    return byId.get(h.id)!.status === 'open' && x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h
  })
  // While the finger moves only the board that would take it is said: the room is looked for on letting go.
  if (over) return moving ? { spot: [over.x, over.y], host: over.id } : tieAt(tasks, scene, size, isBig, id, over.id, now)

  const up = others.map((h) => asUp(h, byId.get(h.id)!))
  const reach = REACH[size]
  const far = (p: Point) => Math.hypot(p.x - x, p.y - y)
  const round = RINGS.flatMap((r) => (r === 0 ? [{ x, y }] : Array.from({ length: 12 }, (_, i) => ({ x: x + r * Math.cos((i * Math.PI) / 6), y: y + r * Math.sin((i * Math.PI) / 6) }))))
  const tried = [...round, ...spareFor(scene, size).filter((p) => far(p) <= reach).sort((a, b) => far(a) - far(b))]
  const lengths: Length[] = isBig(task) ? ['l', 's'] : ['s']
  const mine = now.find((h) => h.id === id)
  // How the family hangs now, carried as it is where there is room for that.
  const formation = members.slice(1).flatMap((m) => {
    const h = now.find((o) => o.id === m.task.id)
    return h && mine ? [{ task: m.task, dx: h.x - mine.x, dy: h.y - mine.y }] : []
  })
  const work = workFor(moving ? MOVING : LETTING)
  for (const point of tried) {
    for (const length of lengths) {
      const board = shape(task, length, size, Math.round(point.x), Math.round(point.y))
      // A large one that only fits some way off is no better than a small one under the finger.
      if (length === 'l' && far(board) > RINGS[RINGS.length - 1]) continue
      if (!fits(board, up, scene, size)) continue
      if (spent(work)) return null
      if (members.length === 1) return { spot: [board.x, board.y] }
      const as: Placed[] = [board]
      const whole =
        formation.length === members.length - 1 &&
        formation.every((f) => {
          const next = shape(f.task, 's', size, board.x + f.dx, board.y + f.dy)
          const box = solid(next, size)
          const free = stands(box, next, scene, size) && as.every((o) => !meets(box, solid(o, size), SIZING[size].gap)) && up.every((o) => !meets(box, solid(o, size), SIZING[size].gap))
          if (free) as.push(next)
          return free
        })
      const boards = whole && reads(as) ? as : hangFamily(members, board, new Map(), up, scene, size, work)
      if (boards) return { spot: [board.x, board.y], moves: movesOf(boards) }
    }
  }
  return null
}
