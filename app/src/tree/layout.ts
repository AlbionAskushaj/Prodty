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

const isUnder = (board: Point, host: Placed) => {
  const fall = board.y - (host.y + host.h - TUCK)
  return fall >= -2 && fall <= 24 && Math.abs(board.x - host.x) <= host.w * 0.75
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

const up = (board: Placed, scene: Scene, others: Up[], family: (task: Task) => boolean, isUp = (o: Up) => isUnder(board, o)): Up => ({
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
  const spare = [...small].sort((a, b) => ropeLength(a.from, a) - ropeLength(b.from, b))
  const plan = { slots, large: slots.filter((s) => s.big).length, spare }
  if (plans.size > 30) plans.clear()
  plans.set(key, plan)
  return plan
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
    if (parent) keep(parent, seen)
    const small = shape(task, 's', size, spot[0], spot[1])
    // A tie beats an old spot: if what it hangs from has lost its own place, it follows. Closing a head
    // ties boards to a neighbour without moving them, so how far apart they are says nothing.
    if (parent && !spots.has(parent.id)) return
    // What is above may not have grown to its full length yet.
    const board = up(small, scene, all(), kin(task), (o) => isUnder(small, o) || isUnder(small, shape(o.task, 'l', size, o.x, o.y)))
    if (!free(board)) return
    placed.set(task.id, board)
    spots.set(task.id, spot)
  }
  for (const task of ordered) keep(task)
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
  // Once something is left over, the bundle that says so needs its place. Whatever hangs there goes
  // into it: no other board moves to make room.
  if (bundle && ordered.some((t) => !placed.has(t.id))) {
    for (const [id, board] of placed) if (meets(solid(board, size), bundle, 0)) placed.delete(id)
  }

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
      family && !from
        ? all().filter((o) => o !== board && rootOf(o.task, byId).id === family && isUnder(board, o))
          .sort((a, b) => Number(b.task.id === task.tied) - Number(a.task.id === task.tied))[0]
        : undefined
    const turn = ((hash(`${task.id}~`) % 37) - 18) / 10
    hung.push({ id: task.id, x, y, w, h, sheet, big, turn, ...(host ? { under: host.task.id } : { bough: from ?? boughFor(scene, x, y) }) })
  }
  return { hung, rest }
}

/** How far from the finger a board let go may land. */
const REACH: Record<Size, number> = { wide: 220, phone: 170 }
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

/**
 * Where a board would go if let go with its knot at `at`: over a board that can take it, `host` and the
 * place beneath; otherwise the nearest place on a branch within easy reach. Null: it swings home.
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
): { spot: Spot; host?: string } | null {
  const task = tasks.find((t) => t.id === id)
  if (!task || task.status !== 'open') return null
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const carried = (other: Task) => {
    const seen = new Set<string>()
    for (let t: Task | undefined = other; t && !seen.has(t.id); t = t.tied ? byId.get(t.tied) : undefined) {
      if (t.id === id) return true
      seen.add(t.id)
    }
    return false
  }
  const [x, y] = at
  const now = shown ?? hanging(tasks, scene, size, isBig)
  const others = now.filter((h) => byId.has(h.id) && !carried(byId.get(h.id)!))

  const over = others.find((h) => {
    const box = solid(h, size)
    return byId.get(h.id)!.status === 'open' && x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h
  })
  if (over) {
    if (task.tied === over.id) {
      const own = now.find((h) => h.id === id)
      if (own) return { spot: [own.x, own.y], host: over.id }
    }
    // Asked of the tree as it would be, so that it lands just where it is shown.
    const after = tasks.map((t) => (t.id === id ? { ...t, tied: over.id, spots: undefined } : carried(t) ? { ...t, spots: undefined } : t))
    const found = layout(after, scene, size, isBig).hung.find((h) => h.id === id)
    if (found?.under) return { spot: [found.x, found.y], host: over.id }
  }

  const up: Up[] = others.map((h) => ({ task: byId.get(h.id)!, x: h.x, y: h.y, w: h.w, h: h.h, sheet: h.sheet, big: h.big, from: h.bough ?? null }))
  const reach = REACH[size]
  const far = (p: Point) => Math.hypot(p.x - x, p.y - y)
  const round = RINGS.flatMap((r) => (r === 0 ? [{ x, y }] : Array.from({ length: 12 }, (_, i) => ({ x: x + r * Math.cos((i * Math.PI) / 6), y: y + r * Math.sin((i * Math.PI) / 6) }))))
  const tried = [...round, ...planFor(scene, size).spare.filter((p) => far(p) <= reach).sort((a, b) => far(a) - far(b))]
  const lengths: Length[] = isBig(task) ? ['l', 's'] : ['s']
  for (const point of tried) {
    for (const length of lengths) {
      const board = shape(task, length, size, Math.round(point.x), Math.round(point.y))
      // A large one that only fits some way off is no better than a small one under the finger.
      if (length === 'l' && far(board) > RINGS[RINGS.length - 1]) continue
      if (fits(board, up, scene, size)) return { spot: [board.x, board.y] }
    }
  }
  return null
}
