import { resetBoards } from '../board/reset'
import { dropPeeks } from '../board/storage'
import type { Action } from '../brain/types'
import type { Size, Spot } from '../tree/types'
import type { AppState, LogEvent, Task, Tree, Was, TreeColor } from './types'
import { UNSENT_KEY } from './unsent'
import { NOTES_KEY } from '../snail/record'

const STATE_KEY = 'prodty.state.v1'
const LOG_KEY = 'prodty.log.v1'

export const TREE_COLORS: TreeColor[] = ['rust', 'moss', 'gold', 'teal', 'rose', 'violet']

/** Embers paid for any finished task until Taper can rate effort, dread and stakes. */
export const FLAT_EMBERS = 10

export function initialState(): AppState {
  return { phase: 'asleep', wizardName: null, embers: 0, trees: [], tasks: [], pending: null, soundOn: true }
}

function newId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** What the device was holding when this tab last read or wrote it, so a change made in another tab shows. */
let lastSeen: string | null = null

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STATE_KEY)
    lastSeen = raw
    if (raw) {
      const saved = { ...initialState(), ...(JSON.parse(raw) as Partial<AppState>) }
      // Camps saved while he still asked for a name: he is simply awake.
      if ((saved.phase as string) === 'naming') saved.phase = 'ready'
      return saved
    }
  } catch {
    // Storage can be unavailable (private windows). Start fresh; the app still works for the session.
  }
  return initialState()
}

/** The saved camp, when another tab has changed it since this one last looked. Null when it is as it was. */
export function changedElsewhere(): AppState | null {
  try {
    const raw = localStorage.getItem(STATE_KEY)
    return raw !== null && raw !== lastSeen ? loadState() : null
  } catch {
    return null
  }
}

export function saveState(state: AppState): void {
  const text = JSON.stringify(state)
  const write = () => {
    localStorage.setItem(STATE_KEY, text)
    lastSeen = text
  }
  try {
    write()
  } catch {
    // A full device: the small pictures of boards can be drawn again, the tasks cannot.
    try {
      dropPeeks()
      write()
    } catch {
      // See loadState.
    }
  }
}

/** Set once the wizard has offered his lantern. */
export const TOLD_KEY = 'prodty.lantern.told'

export function resetAll(): void {
  // Read the board ids before the state goes, since they are the only way to find the boards.
  resetBoards(loadState().tasks.flatMap((t) => (t.boardId ? [t.boardId] : [])))
  try {
    localStorage.removeItem(STATE_KEY)
    localStorage.removeItem(LOG_KEY)
    localStorage.removeItem(TOLD_KEY)
    localStorage.removeItem(UNSENT_KEY)
    localStorage.removeItem(NOTES_KEY)
  } catch {
    // See loadState.
  }
}

/** Append one line to the history. Kept from day one so Taper's instinct has something to learn from. */
export function logEvent(type: string, data: Record<string, unknown> = {}): void {
  try {
    const log = JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]') as LogEvent[]
    log.push({ at: new Date().toISOString(), type, ...data })
    localStorage.setItem(LOG_KEY, JSON.stringify(log))
  } catch {
    // See loadState.
  }
}

export function isToday(iso: string | undefined): boolean {
  return !!iso && new Date(iso).toDateString() === new Date().toDateString()
}

/** Tasks to draw on a tree: open ones, plus those finished today, which show as blossoms. */
export function visibleTasks(state: AppState, treeId: string): Task[] {
  return state.tasks
    .filter((t) => t.treeId === treeId && (t.status === 'open' || (t.status === 'done' && isToday(t.closedAt))))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export function doneCount(state: AppState, treeId: string): number {
  return state.tasks.filter((t) => t.treeId === treeId && t.status === 'done').length
}

/**
 * Gives a leaf its board the first time it is wanted. After that the same state comes back. The board
 * takes the leaf's own id, so a second tab holding older state finds the same board, never a new one.
 */
export function ensureBoard(state: AppState, taskId: string): { state: AppState; boardId: string | null } {
  const task = state.tasks.find((t) => t.id === taskId)
  if (!task) return { state, boardId: null }
  // Boards made before this kept a random id of their own.
  if (task.boardId) return { state, boardId: task.boardId }
  const boardId = taskId
  return { state: { ...state, tasks: state.tasks.map((t) => (t.id === taskId ? { ...t, boardId } : t)) }, boardId }
}

/** Keeps where boards were hung. The same state comes back when nothing is new, so it is safe to call often. */
export function hangTasks(state: AppState, size: Size, spots: Record<string, Spot>): AppState {
  let changed = false
  const tasks = state.tasks.map((task) => {
    const spot = spots[task.id]
    const was = task.spots?.[size]
    if (!spot || (was && was[0] === spot[0] && was[1] === spot[1])) return task
    changed = true
    return { ...task, spots: { ...task.spots, [size]: spot } }
  })
  return changed ? { ...state, tasks } : state
}

export const FAMILY_LETTERS = 28

/** Everything tied beneath a task, however far down. A ring of ties ends where it began. */
function beneathOf(tasks: Task[], id: string): Set<string> {
  const found = new Set<string>([id])
  for (let grew = true; grew; ) {
    grew = false
    for (const t of tasks) {
      if (t.tied && found.has(t.tied) && !found.has(t.id)) {
        found.add(t.id)
        grew = true
      }
    }
  }
  found.delete(id)
  return found
}

/** The open task this one hangs from, on the same tree. */
function hostOf(tasks: Task[], task: Task): Task | undefined {
  return task.tied ? tasks.find((t) => t.id === task.tied && t.treeId === task.treeId && t.status === 'open') : undefined
}

/** A copy of the task with these put on it, and whatever is given as undefined taken off. */
function changed(task: Task, patch: Partial<Task>): Task {
  const next: Record<string, unknown> = { ...task, ...patch }
  for (const [key, value] of Object.entries(patch)) if (value === undefined) delete next[key]
  return next as unknown as Task
}

/** Puts the spots a drop worked out on the boards of one tree, at the size it was done on. */
function moved(tasks: Task[], treeId: string, size: Size, moves: Record<string, Spot>): Task[] {
  return tasks.map((t) => {
    const spot = Object.hasOwn(moves, t.id) ? moves[t.id] : undefined
    if (!spot || t.treeId !== treeId || t.status !== 'open') return t
    return { ...t, spots: { ...t.spots, [size]: spot } }
  })
}

/**
 * Hangs a board by itself where it was let go. What is tied beneath it comes along: to where `moves`
 * says, or else to be hung afresh.
 */
export function hangAt(state: AppState, id: string, size: Size, spot: Spot, moves?: Record<string, Spot>): AppState {
  const task = state.tasks.find((t) => t.id === id)
  if (!task || task.status !== 'open') return state
  const was = task.spots?.[size]
  const stirs = Object.entries(moves ?? {}).some(([of, to]) => {
    const at = state.tasks.find((t) => t.id === of)?.spots?.[size]
    return of !== id && (!at || at[0] !== to[0] || at[1] !== to[1])
  })
  if (!task.tied && was && was[0] === spot[0] && was[1] === spot[1] && !stirs) return state
  const along = beneathOf(state.tasks, id)
  const tasks = state.tasks.map((t) => {
    // A tied board's place at the other size was beneath what it has now left.
    if (t.id === id) return changed(t, { tied: undefined, spots: { ...(task.tied ? {} : t.spots), [size]: spot } })
    return along.has(t.id) ? changed(t, { spots: undefined }) : t
  })
  return { ...state, tasks: moves ? moved(tasks, task.treeId, size, { ...moves, [id]: spot }) : tasks }
}

/**
 * Ties a board, and what hangs beneath it, under another. `moves` says where the family is to hang at
 * `size`. Refused: the same state comes back.
 */
export function tieTo(state: AppState, id: string, host: string, size?: Size, moves?: Record<string, Spot>): AppState {
  const task = state.tasks.find((t) => t.id === id)
  const above = state.tasks.find((t) => t.id === host)
  if (!task || !above || id === host || task.tied === host) return state
  if (task.status !== 'open' || above.status !== 'open' || task.treeId !== above.treeId) return state
  const along = beneathOf(state.tasks, id)
  if (along.has(host)) return state
  // A family's name stays with its board, unseen while that board is not the head, so that untying gives it back.
  const tasks = state.tasks.map((t) => {
    if (t.id === id) return changed(t, { tied: host, tiedAt: new Date().toISOString(), spots: undefined })
    return along.has(t.id) ? changed(t, { spots: undefined }) : t
  })
  return { ...state, tasks: size && moves ? moved(tasks, task.treeId, size, moves) : tasks }
}

/** The top of the family a task is in. */
function headOf(tasks: Task[], id: string): Task | undefined {
  let at = tasks.find((t) => t.id === id)
  const seen = new Set<string>()
  while (at && !seen.has(at.id)) {
    seen.add(at.id)
    const above = hostOf(tasks, at)
    if (!above) break
    at = above
  }
  return at
}

/** A head and every open task in its family, oldest first after it. */
function familyOf(tasks: Task[], head: Task): Task[] {
  const under = beneathOf(tasks, head.id)
  const rest = tasks.filter((t) => t.id !== head.id && under.has(t.id) && t.status === 'open' && t.treeId === head.treeId)
  return [head, ...rest.sort((a, b) => a.createdAt.localeCompare(b.createdAt))]
}

/** The name the family a task is in goes by: its head's own, or else one brought by a board tied into it. */
export function familyName(tasks: Task[], id: string): string | undefined {
  const head = headOf(tasks, id)
  if (!head || head.family) return head?.family
  // Nearest the head first, and of those equally near, the one that has been there longest.
  const depth = (task: Task) => {
    const seen = new Set<string>()
    let at: Task | undefined = task
    while (at && at.id !== head.id && !seen.has(at.id)) {
      seen.add(at.id)
      at = hostOf(tasks, at)
    }
    return seen.size
  }
  const since = (task: Task) => task.tiedAt ?? task.createdAt
  return familyOf(tasks, head)
    .filter((t) => t.family)
    .sort((a, b) => depth(a) - depth(b) || since(a).localeCompare(since(b)))[0]?.family
}

/** Names the family a task is in. An empty name takes it off. */
export function nameFamily(state: AppState, id: string, name: string): AppState {
  const head = headOf(state.tasks, id)
  if (!head) return state
  const family = [...name.trim()].slice(0, FAMILY_LETTERS).join('').trim() || undefined
  if (family && head.family === family) return state
  // Taking the name off takes off any that was waiting underneath, or it would show in its place.
  const named = new Set(family ? [head.id] : familyOf(state.tasks, head).filter((t) => t.family).map((t) => t.id))
  if (!named.size) return state
  return { ...state, tasks: state.tasks.map((t) => (named.has(t.id) ? changed(t, { family }) : t)) }
}

/** Turns "this one matters" on and off. Only the person does this: nothing the wizard proposes can. */
export function mark(state: AppState, id: string): AppState {
  const task = state.tasks.find((t) => t.id === id)
  if (!task || task.status !== 'open') return state
  return { ...state, tasks: state.tasks.map((t) => (t.id === id ? changed(t, { matters: t.matters ? undefined : true }) : t)) }
}

/**
 * Takes a task that is closing out of its family, moving nobody. What hung from a middle one is tied to
 * the one above; a head's place goes to the oldest tied to it. The name that shows goes on showing.
 * `was` is what would have to be put back.
 */
function leaveFamily(tasks: Task[], closing: Task, status: 'done' | 'dropped', closedAt: string): Task[] {
  const name = familyName(tasks, closing.id)
  const own = tasks.filter((t) => t.tied === closing.id && t.status === 'open').sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const above = hostOf(tasks, closing)
  const heir = above ? undefined : own[0]
  const to = above?.id ?? heir?.id
  let next = tasks.map((t) => {
    if (t.id === closing.id) return changed(t, { status, closedAt, tied: undefined, was: undefined })
    if (heir && t.id === heir.id) return changed(t, { tied: undefined })
    return own.some((o) => o.id === t.id) ? changed(t, { tied: to }) : t
  })
  const top = above ? headOf(next, above.id) : next.find((t) => t.id === heir?.id)
  let handed: Was['handed']
  if (top && name && familyName(next, top.id) !== name) {
    const mine = closing.family === name
    handed = { to: top.id, name, ...(top.family ? { had: top.family } : {}), own: mine }
    next = next.map((t) => {
      if (t.id === top.id) return { ...t, family: name }
      return mine && t.id === closing.id ? changed(t, { family: undefined }) : t
    })
  }
  if (status !== 'dropped') return next
  const was: Was = {
    ...(above ? { tied: above.id } : {}),
    ...(heir ? { heir: heir.id } : {}),
    ...(own.length ? { kin: own.filter((o) => o.id !== heir?.id).map((o) => o.id) } : {}),
    ...(handed ? { handed } : {}),
  }
  return Object.keys(was).length ? next.map((t) => (t.id === closing.id ? { ...t, was } : t)) : next
}

/** Lets one board go. No embers are earned or lost, and it can be brought back. */
export function letGo(state: AppState, id: string): AppState {
  if (state.tasks.find((t) => t.id === id)?.status !== 'open') return state
  return applyActions(state, [{ type: 'drop_task', taskId: id }]).state
}

/**
 * Hangs a board that was let go again, with its tie, its group and its name as far as those are still
 * free: whatever has been moved or renamed since stays as the person left it.
 */
export function bringBack(state: AppState, id: string): AppState {
  const task = state.tasks.find((t) => t.id === id)
  if (!task || task.status !== 'dropped') return state
  const { was = {} } = task
  const open = (of?: string) => state.tasks.find((t) => t.id === of && t.treeId === task.treeId && t.status === 'open')
  const host = open(was.tied)
  const heir = open(was.heir)
  const took = heir && !heir.tied ? heir.id : undefined
  // Those that hung from it come back, if they are still where its leaving put them.
  const went = was.tied ?? was.heir
  const back = new Set((was.kin ?? []).filter((k) => open(k)?.tied === went))
  if (took) back.add(took)
  if (host) back.delete(host.id)
  const holder = was.handed && open(was.handed.to)
  const returned = was.handed && holder?.family === was.handed.name ? was.handed : undefined
  const tasks = state.tasks.map((t) => {
    if (t.id === id) {
      return changed(t, {
        status: 'open',
        closedAt: undefined,
        was: undefined,
        backAt: new Date().toISOString(),
        ...(host ? { tied: host.id } : {}),
        ...(returned?.own ? { family: returned.name } : {}),
      })
    }
    let next = back.has(t.id) ? changed(t, { tied: id }) : t
    if (returned && t.id === returned.to) next = changed(next, { family: returned.had })
    return next
  })
  logEvent('task_back', { taskId: id, treeId: task.treeId })
  return { ...state, tasks }
}

/** Finished and let-go tasks of one tree, most recently closed first. */
export function closedTasks(state: AppState, treeId: string): Task[] {
  return state.tasks
    .filter((t) => t.treeId === treeId && (t.status === 'done' || t.status === 'dropped'))
    .sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))
}

function findTree(trees: Tree[], name: string): Tree | undefined {
  return trees.find((t) => t.name.toLowerCase() === name.toLowerCase())
}

export interface Applied {
  state: AppState
  embersGained: number
}

/** Apply the brain's proposed changes. All rules about what a change is worth live here, not in the brain. */
export function applyActions(state: AppState, actions: Action[]): Applied {
  const now = new Date().toISOString()
  let trees = state.trees
  let tasks = state.tasks
  let embersGained = 0

  for (const action of actions) {
    if (action.type === 'plant_tree') {
      if (findTree(trees, action.name)) continue
      const tree: Tree = { id: newId(), name: action.name, color: TREE_COLORS[trees.length % TREE_COLORS.length], createdAt: now }
      trees = [...trees, tree]
      logEvent('tree_planted', { treeId: tree.id, name: tree.name })
    } else if (action.type === 'add_task') {
      const tree = findTree(trees, action.treeName) ?? trees[0]
      if (!tree) continue
      const task: Task = {
        id: newId(),
        treeId: tree.id,
        title: action.title,
        createdAt: now,
        status: 'open',
        ...(action.note ? { note: action.note } : {}),
        ...(action.due ? { due: action.due } : {}),
        ...(action.said ? { said: action.said } : {}),
      }
      tasks = [...tasks, task]
      logEvent('task_added', { taskId: task.id, treeId: tree.id, tree: tree.name, title: task.title, hasNote: !!task.note, due: task.due ?? null })
    } else {
      const task = tasks.find((t) => t.id === action.taskId)
      if (!task || task.status !== 'open') continue
      const done = action.type === 'complete_task'
      tasks = leaveFamily(tasks, task, done ? 'done' : 'dropped', now)
      if (done) embersGained += FLAT_EMBERS
      logEvent(done ? 'task_done' : 'task_dropped', {
        taskId: task.id,
        treeId: task.treeId,
        title: task.title,
        ageMinutes: Math.round((Date.parse(now) - Date.parse(task.createdAt)) / 60000),
        ...(done ? { embers: FLAT_EMBERS } : {}),
      })
    }
  }

  return { state: { ...state, trees, tasks, embers: state.embers + embersGained }, embersGained }
}

function readLog(): LogEvent[] {
  try {
    return JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]') as LogEvent[]
  } catch {
    return []
  }
}

/** How many different days anything was finished. It only ever goes up, and each one is a star. */
export function daysLit(): number {
  const days = new Set(readLog().filter((e) => e.type === 'task_done').map((e) => new Date(e.at).toDateString()))
  return days.size
}

/** Whole days since the ember was last fed, or since the wizard was woken if nothing is finished yet. */
export function daysQuiet(): number {
  const log = readLog().filter((e) => e.type === 'task_done' || e.type === 'wizard_woken')
  const last = log[log.length - 1]
  return last ? Math.floor((Date.now() - Date.parse(last.at)) / 86_400_000) : 0
}

/** Whether he has already set out the second cup on this night (see camp/night.ts for how nights are numbered). */
export function cupSetOut(night: number): boolean {
  return readLog().some((e) => e.type === 'cup_set_out' && e.night === night)
}

/** When the wizard was woken, or as far back as the log still reaches. */
export function wokenAt(): Date {
  const log = readLog()
  const first = log.find((e) => e.type === 'wizard_woken') ?? log[0]
  return first ? new Date(first.at) : new Date()
}

/** Open tasks that have sat for two days or more. Each one is a pair of eyes at the edge of the light. */
export function lingeringCount(state: AppState): number {
  const cutoff = Date.now() - 2 * 86_400_000
  return state.tasks.filter((t) => t.status === 'open' && Date.parse(t.createdAt) < cutoff).length
}
