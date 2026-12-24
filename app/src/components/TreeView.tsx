/**
 * One tree up close: under the sleeping stag, every open task a board hanging in the antlers.
 * The place draws the scene; this hangs the boards in it and looks after what can be done to them.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { fillPeeks, peekFor } from '../board/peek'
import { readSummary } from '../board/storage'
import type { Task, Tree } from '../state/types'
import { Closer } from '../tree/Closer'
import { useLight } from '../tree/daylight'
import { familyName } from '../state/store'
import { carriedWith, useDrag } from '../tree/drag'
import type { Dropped } from '../tree/drag'
import { FEW, heldBig, isBigPeek, ownContent, progressOf } from '../tree/Glimpse'
import type { Had } from '../tree/Glimpse'
import { grow } from '../tree/grow'
import { Hanging, Ropes } from '../tree/Hanging'
import type { Look } from '../tree/Hanging'
import { Bundle, HollowTag, ParchmentList, placed } from '../tree/Hollow'
import { layout, tieAt } from '../tree/layout'
import { AtHisPlace, BACK_LINES, Gilt, HINT_LINE, InHand, TAKE_LINE, tellOnce } from '../tree/Lantern'
import { NameTag } from '../tree/NameTag'
import { TieMenu } from '../tree/TieMenu'
import { Place, useSize } from '../tree/Place'
import type { ToScreen } from '../tree/Place'
import { FLAMES } from '../tree/places'
import type { PlaceName } from '../tree/places'
import { PARCH, parchUrl } from '../tree/stag'
import { usePointing } from '../tree/pointing'
import type { BoardHandlers } from '../tree/pointing'
import { tick } from '../tree/tick'
import type { Hung, Light, Scene, Sheet, Size, Spot } from '../tree/types'
import { SignBoard } from './Icons'
import '../tree/boards.css'

interface TreeViewProps {
  tree: Tree
  /** Which of the painted places this tree stands in. */
  place: PlaceName
  /** Open tasks and those finished today, oldest first. */
  tasks: Task[]
  /** Finished and let-go tasks, the most recently closed first. */
  closed: Task[]
  wizardName: string | null
  onBack: () => void
  onOpenLeaf: (taskId: string) => void
  /** Keeps where each board was hung. */
  onHang: (size: Size, spots: Record<string, Spot>) => void
  /** A board let go on the wood: it hangs there by itself. `moves`: where its family is to hang. */
  onHangAt: (taskId: string, size: Size, spot: Spot, moves?: Record<string, Spot>) => void
  onTie: (taskId: string, host: string, size: Size, moves?: Record<string, Spot>) => void
  onName: (taskId: string, name: string) => void
  /** A board is in the hand or a name is being written: the tree is not to be taken away just now. */
  onBusy: (busy: boolean) => void
  /** A press on a board while his lantern is held. */
  onMark: (taskId: string) => void
  onSay: (line: string) => void
  /** He is waiting for an answer: nothing is said over his question. */
  questioned: boolean
}

/** Finished this recently, a board is still here to be seen going. */
const JUST_MS = 4000
/** How long the plain line about a lost tick stays once its close-up has gone. */
const TROUBLE_MS = 6000
const NOT_KEPT = 'That tick did not stick. The line is as it was.'

/** Where each tree was scrolled when a board was opened from it, so coming back finds the same place. */
const scrolled = new Map<string, { left: number; top: number }>()

function lookAt(task: Task): Look {
  const peek = peekFor(task)
  return { peek, progress: progressOf(readSummary(task.boardId ?? task.id), peek) }
}

const justDone = (task: Task) => task.status === 'done' && !!task.closedAt && Date.now() - Date.parse(task.closedAt) < JUST_MS

/** Whether a board made earlier has never been looked at for the tree. */
const unlooked = (task: Task) => task.status === 'open' && !!task.boardId && !('peek' in (readSummary(task.boardId) ?? {}))

/**
 * What each board shows. Read at once, then again as late writes and old boards come in. `ready` is false
 * only while boards made earlier are first being looked at, so none is hung before its size is known.
 */
function useLooks(tasks: Task[]) {
  const [changed, setChanged] = useState<Record<string, Look>>({})
  const [round, setRound] = useState(0)
  const [ready, setReady] = useState(() => !tasks.some(unlooked))
  const latest = useRef(tasks)
  useEffect(() => {
    latest.current = tasks
  })
  useEffect(() => {
    let here = true
    const again = () => {
      if (!here) return
      setChanged({})
      setRound((n) => n + 1)
    }
    // A board just left writes its look as it closes, a picture a little after.
    const timers = [0, 700, 2500].map((ms) => window.setTimeout(again, ms))
    // A device that is slow to answer must not leave the tree bare.
    timers.push(window.setTimeout(() => here && setReady(true), 1500))
    // Read again whatever it answers: an earlier call may have been the one that wrote them.
    void fillPeeks(latest.current.filter((t) => t.status === 'open')).then(() => {
      if (!here) return
      again()
      setReady(true)
    })
    return () => {
      here = false
      timers.forEach((t) => window.clearTimeout(t))
    }
  }, [])
  // `round` is only there to have everything read again.
  const read = useMemo(() => new Map(tasks.map((t) => [t.id, lookAt(t)])), [tasks, round])
  const lookOf = (task: Task): Look => changed[task.id] ?? read.get(task.id) ?? { peek: null, progress: null }
  const change = useCallback((task: Task, how: (look: Look) => Look) => {
    setChanged((all) => ({ ...all, [task.id]: how(all[task.id] ?? lookAt(task)) }))
  }, [])
  return { lookOf, change, ready }
}

/** One line set to `done`, with the count moved to match. */
function ticked(look: Look, item: string, done: boolean): Look {
  if (look.peek?.kind !== 'list') return look
  const line = look.peek.items.find((i) => i.id === item)
  if (!line || line.done === done) return look
  const peek = { ...look.peek, items: look.peek.items.map((i) => (i.id === item ? { ...i, done } : i)) }
  const progress = look.progress && { ...look.progress, done: look.progress.done + (done ? 1 : -1) }
  return { peek, progress }
}

/** The wooden sign that points the way back. */
function ArrowBoard() {
  return (
    <svg className="sign-board" viewBox="0 0 122 64" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="tree-arrow-wood" x2="1" y2="1">
          <stop stopColor="#f7dca0" />
          <stop offset="1" stopColor="#d9a55e" />
        </linearGradient>
      </defs>
      <path d="M30 28V-80M94 28V-80" stroke="#1c120d" strokeWidth="5" />
      <path d="M30 28V-80M94 28V-80" stroke="#d3a968" strokeWidth="2.4" strokeDasharray="3 1.6" />
      <path d="M0 41 20 19 119 18 121 40 118 62 60 64 20 62Z" fill="#5d3823" stroke="#1c120d" strokeWidth="2.2" />
      <path d="M7 41 23 24 114 23 115 57 58 60 23 57Z" fill="url(#tree-arrow-wood)" />
    </svg>
  )
}

/** The empty tree's sheet: hung from real wood where a board would hang, and a little larger. */
function EmptySheet({ at, scene, light, size, scale, wizardName }: { at: Hung; scene: Scene; light: Light; size: Size; scale: number; wizardName: string | null }) {
  const paper = PARCH[at.sheet]
  // A little larger than a board, as far as the edge of the picture allows.
  const edge = size === 'wide' ? 80 : 4
  const larger = Math.max(1, Math.min(1.3, (at.x - edge) / (paper.knot * at.w), (scene.w - edge - at.x) / ((1 - paper.knot) * at.w)))
  const w = at.w * larger
  const h = at.h * larger
  const out = paper.pad * w
  return (
    <>
      <Ropes hung={at} size={size} />
      <p className="tree-empty" style={{ left: at.x - paper.knot * w, top: at.y, width: w, height: h, fontSize: Math.max(19, (size === 'wide' ? 17 : 16) / scale) }}>
        <img className="paper" style={{ left: -out, top: -out, width: w + out * 2, height: h + out * 2 }} src={parchUrl(at.sheet, light)} alt="" draggable={false} />
        <span className="writing" style={{ left: paper.left * w, width: paper.width * w, top: paper.top * h, height: h * 0.93 - paper.top * h }}>
          Nothing on this tree yet. Tell {wizardName ?? 'the wizard'} what belongs here.
        </span>
      </p>
    </>
  )
}

export function TreeView({ tree, place, tasks, closed, wizardName, onBack, onOpenLeaf, onHang, onHangAt, onTie, onName, onBusy, onMark, onSay, questioned }: TreeViewProps) {
  const size = useSize()
  const light = useLight()
  const root = useRef<HTMLDivElement>(null)
  const boards = useRef<HTMLDivElement>(null)
  const nooks = useMemo(() => placed(place, size), [place, size])
  const { scene } = nooks
  const [scale, setScale] = useState(() => (size === 'wide' ? Math.max(window.innerWidth / scene.w, window.innerHeight / scene.h) : window.innerWidth / scene.w))

  // On a phone the boards fade out before they reach his words and the signs, wherever it is scrolled to.
  const fade = useCallback(() => {
    const element = boards.current
    if (!element) return
    const drawn = element.getBoundingClientRect()
    const unit = drawn.width / scene.w
    if (!unit) return
    const signs = Math.max(0, ...[...document.querySelectorAll('.tree-view .tree-sign')].map((s) => s.getBoundingClientRect().bottom))
    const words = Math.min(window.innerHeight, ...[...document.querySelectorAll('.dialogue p, .input-bar')].map((s) => s.getBoundingClientRect().top))
    element.style.setProperty('--cut-top', `${(signs - 22 - drawn.top) / unit}px`)
    element.style.setProperty('--cut-foot', `${(words - 4 - drawn.top) / unit}px`)
  }, [scene])
  const onView = useCallback(
    (toScreen: ToScreen) => {
      setScale(Math.round(toScreen(0, 0).scale * 1000) / 1000)
      fade()
    },
    [fade],
  )
  // His words grow and shrink without the scene moving.
  useEffect(() => {
    const foot = document.querySelector('.dialogue')?.parentElement?.parentElement
    if (!foot) return
    const watch = new MutationObserver(fade)
    watch.observe(foot, { childList: true, subtree: true, characterData: true })
    const sized = new ResizeObserver(fade)
    sized.observe(foot)
    return () => {
      watch.disconnect()
      sized.disconnect()
    }
  }, [fade])

  // A board just finished hangs on until it has been lowered into the hollow, however long that takes.
  const [tucked, setTucked] = useState<Set<string>>(() => new Set())
  const [seen] = useState(() => new Set<string>())
  const shown = tasks.filter((t) => t.status === 'open' || (t.status === 'done' && !tucked.has(t.id) && (seen.has(t.id) || justDone(t))))
  for (const t of shown) seen.add(t.id)
  const byId = new Map(shown.map((t) => [t.id, t]))
  const inHollow = closed.filter((t) => !byId.has(t.id))

  const { lookOf, change, ready } = useLooks(tasks)
  // Each board keeps the size it has had while this screen is open, unless what is on it changes.
  const [had] = useState(() => new Map<string, Had>())
  const few = shown.filter((t) => t.status === 'open').length <= FEW
  const own = new Map(shown.map((t) => [t.id, ownContent(t.title, t.due, lookOf(t).peek)]))
  const bigs = new Map(shown.map((t) => [t.id, heldBig(had.get(t.id), own.get(t.id)!, few || isBigPeek(lookOf(t).peek))]))
  // Hanging them can take a moment, so it is done again only when something that could move one changes.
  const asked = JSON.stringify([place, size, few, shown.map((t) => [t.id, t.createdAt, t.tied, t.spots?.[size], bigs.get(t.id)])])
  // With only a few, a phone hangs them small first, round where the screen opens, so that they are
  // all to be seen; each then takes the large sheet where it hangs.
  const big = (task: Task) => !!bigs.get(task.id) && !(few && size === 'phone')
  const { hung, rest, clear: kept } = useMemo(() => {
    const clear = { ...scene, keepClear: [...scene.keepClear, nooks.hollow] }
    const first = layout(shown, clear, size, big, nooks.bundle)
    // What grows must leave the bundle its place too.
    const kept = first.rest.length ? { ...clear, keepClear: [...clear.keepClear, nooks.bundle] } : clear
    return { ...first, clear: kept, hung: grow(first.hung, shown, kept, size, (id) => !!bigs.get(id)) }
    // `asked` says all of what these are made from.
  }, [asked])
  if (ready) for (const h of hung) had.set(h.id, { own: own.get(h.id)!, big: h.big })
  const places = new Map(hung.map((h) => [h.id, h]))
  const waiting = shown.filter((t) => rest.includes(t.id)).reverse()
  const bare = shown.length === 0
  // Where the sheet that says there is nothing would hang.
  const emptyAt = useMemo(() => {
    if (!bare) return undefined
    const sheet: Task = { id: 'nothing', treeId: tree.id, title: '', createdAt: '', status: 'open' }
    const sides = [{ x: 0, y: 0, w: scene.w * 0.25, h: scene.h }, { x: scene.w * 0.75, y: 0, w: scene.w * 0.25, h: scene.h }]
    // Toward the middle where there is wood for it: on a phone the whole width is the middle.
    const middle = size === 'wide' ? layout([sheet], { ...scene, keepClear: [...scene.keepClear, ...sides] }, size, () => true).hung[0] : undefined
    return middle ?? layout([sheet], scene, size, () => true).hung[0]
  }, [bare, scene, size, tree.id])

  // Where a board first hangs, it stays.
  const spots: Record<string, Spot> = {}
  for (const h of hung) {
    const was = byId.get(h.id)?.spots?.[size]
    if (!was || was[0] !== h.x || was[1] !== h.y) spots[h.id] = [h.x, h.y]
  }
  const newSpots = ready ? JSON.stringify(spots) : '{}'
  useEffect(() => {
    const found = JSON.parse(newSpots) as Record<string, Spot>
    if (Object.keys(found).length) onHang(size, found)
  }, [newSpots, size])

  // ---- moving and tying ----
  // Nobody can hang a board where the bundle will one day appear, whether or not there is one yet.
  const room = { ...kept, keepClear: rest.length ? kept.keepClear : [...kept.keepClear, nooks.bundle] }
  /** Where boards were before a drop or a tie, to glide from there to where they now hang. */
  const flight = useRef<(Pick<Dropped, 'from'> & { taker?: string; host?: string }) | null>(null)
  const [drops, setDrops] = useState(0)
  /** Everybody may be stepped aside, so where all of them are is remembered. `held`: those let go from the hand. */
  const glideFrom = (taker?: string, host?: string, held?: Dropped['from']) => {
    flight.current = { from: new Map([...hung.map((h) => [h.id, { x: h.x, y: h.y }] as const), ...(held ?? [])]), taker, host }
    setDrops((n) => n + 1)
  }
  const drag = useDrag({
    tasks: shown,
    hung,
    scene: room,
    size,
    // As large as it is drawn, so that where it is let go is room enough for it.
    isBig: (task) => places.get(task.id)?.big ?? big(task),
    boards,
    view: () => root.current?.querySelector<HTMLElement>('.tp-view'),
    onHolding: onBusy,
    onDropped: ({ id, target, from }) => {
      glideFrom(target ? (target.host ?? id) : undefined, target?.host, from)
      if (target?.host) onTie(id, target.host, size, target.moves)
      else if (target) onHangAt(id, size, target.spot, target.moves)
    },
  })
  useLayoutEffect(() => {
    const dropped = flight.current
    flight.current = null
    if (!dropped) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // A host that moved off a phone's screen is scrolled to.
    const host = dropped.host ? places.get(dropped.host) : undefined
    const drawn = boards.current?.getBoundingClientRect()
    if (size === 'phone' && host && drawn) {
      const y = drawn.top + ((host.y + host.h / 2) * drawn.width) / scene.w
      if (y < 100 || y > window.innerHeight - 220) root.current?.querySelector<HTMLElement>('.tp-view')?.scrollBy({ top: y - window.innerHeight * 0.45, behavior: still ? 'auto' : 'smooth' })
    }
    if (still) return
    for (const [id, was] of dropped.from) {
      const now = places.get(id)
      const element = boards.current?.querySelector<HTMLElement>(`[data-hang="${id}"]`)
      if (!now || !element || (Math.abs(was.x - now.x) < 1 && Math.abs(was.y - now.y) < 1)) continue
      const frames = [{ transform: `translate(${was.x - now.x}px, ${was.y - now.y}px)` }, { transform: 'translate(0px, 0px)' }]
      element.animate(frames, { duration: 420, easing: 'cubic-bezier(.3,1.2,.5,1)' })
    }
    // The bough, or the board that took it, gives under the weight.
    const element = dropped.taker && boards.current?.querySelector<HTMLElement>(`[data-hang="${dropped.taker}"] .leaf-tag`)
    if (element) element.animate([{ translate: '0 0' }, { translate: '0 8px' }, { translate: '0 1px' }, { translate: '0 4px' }, { translate: '0 0' }], { duration: 1100, delay: 200, easing: 'ease-in-out' })
  }, [drops, places, scene, size])
  /** The keyboard's tie: the family makes what room it needs, as it does for the hand. */
  const tie = (id: string, host: string) => {
    const moves = tieAt(shown, room, size, (task) => places.get(task.id)?.big ?? big(task), id, host, hung)?.moves
    glideFrom(host, host)
    onTie(id, host, size, moves)
  }

  // ---- the keyboard's way to the same ----
  const [menu, setMenu] = useState<{ id: string; from: DOMRect } | null>(null)
  const menuTask = menu ? byId.get(menu.id) : undefined
  const closeMenu = () => {
    const id = menu?.id
    setMenu(null)
    if (id) root.current?.querySelector<HTMLElement>(`.leaf-tag[data-task="${id}"]`)?.focus({ preventScroll: true })
  }
  /** Where a board would hang if it were let loose: on wood, clear of all the rest. */
  const alone = (id: string) => {
    const loose = shown.map((t) => (t.id === id ? { ...t, tied: undefined, spots: undefined } : t))
    const found = layout(loose, room, size, big).hung.find((h) => h.id === id)
    if (!found) return
    glideFrom(id)
    onHangAt(id, size, [found.x, found.y])
  }
  /** The boards a board may be tied beneath. */
  const hostsFor = (id: string) => shown.filter((t) => t.status === 'open' && t.id !== byId.get(id)?.tied && !carriedWith(shown, id).has(t.id))
  const isTied = (id: string) => {
    const host = byId.get(id)?.tied
    return !!host && byId.get(host)?.status === 'open'
  }
  const hasKin = new Set(shown.filter((t) => t.status === 'open' && t.tied).map((t) => t.tied))

  /** The head of a family wears its name; until it has one the tag only asks. */
  const nameTag = (task: Task, h: Hung) => {
    const head = task.status === 'open' && !(task.tied && byId.get(task.tied)?.status === 'open')
    const name = head ? familyName(shown, task.id) : undefined
    if (!ready || !head || !(name || hasKin.has(task.id))) return null
    const font = (size === 'wide' ? 16.5 : 15.5) / scale
    return <NameTag of={task.title} name={name} x={h.x} y={h.y} font={font} scale={scale} onName={(name) => onName(task.id, name)} onWriting={onBusy} />
  }

  // ---- looking closer ----
  const openRef = useRef<(id: string) => void>(() => {})
  const pointing = usePointing(useCallback((id: string) => openRef.current(id), []), drag)
  const { near, sendHome } = pointing
  const [trouble, setTrouble] = useState<string | null>(null)
  const nearId = near?.id
  useEffect(() => {
    if (nearId) setTrouble(null)
  }, [nearId])
  useEffect(() => {
    if (!trouble || nearId) return
    const timer = window.setTimeout(() => setTrouble(null), TROUBLE_MS)
    return () => window.clearTimeout(timer)
  }, [trouble, nearId])

  // ---- coming back to the same place ----
  const view = () => root.current?.querySelector<HTMLElement>('.tp-view')
  useLayoutEffect(() => {
    const spot = scrolled.get(tree.id)
    if (!spot) return
    // After the place has put itself where it opens.
    const frame = requestAnimationFrame(() => {
      view()?.scrollTo(spot.left, spot.top)
      scrolled.delete(tree.id)
    })
    return () => cancelAnimationFrame(frame)
  }, [tree.id])

  const open = (id: string) => {
    const at = view()
    if (at) scrolled.set(tree.id, { left: at.scrollLeft, top: at.scrollTop })
    onOpenLeaf(id)
  }
  useEffect(() => {
    openRef.current = open
  })

  const onTick = (task: Task, thing: string, item: string, done: boolean) => {
    // Nor is it one on the closer board that has just arrived under it.
    if (pointing.closer.stillHeld()) return
    setTrouble(null)
    change(task, (look) => ticked(look, item, done))
    tick(task, thing, item, done).then(
      (kept) => change(task, (look) => ({ peek: look.peek, progress: progressOf(kept, look.peek) })),
      () => {
        change(task, (look) => ticked(look, item, !done))
        setTrouble(NOT_KEPT)
      },
    )
  }

  // ---- his lantern ----
  const [lantern, setLantern] = useState<{ lamp: HTMLElement; byMouse: boolean; returning: boolean } | null>(null)
  const takeLantern = (lamp: HTMLElement, byMouse: boolean) => {
    sendHome()
    setLantern({ lamp, byMouse, returning: false })
    onSay(TAKE_LINE)
  }
  const giveLantern = () => setLantern((held) => held && { ...held, returning: true })
  const holding = !!lantern && !lantern.returning
  // Escape gives it back, unless it is closing something else.
  const covered = !!menu
  useEffect(() => {
    if (!holding) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !covered && !document.querySelector('.list-veil')) giveLantern()
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [holding, covered])
  // He mentions it once, the first time there is something to tell apart.
  const openCount = shown.filter((t) => t.status === 'open').length
  useEffect(() => {
    if (ready && !questioned && tellOnce(openCount, () => localStorage)) onSay(HINT_LINE)
  }, [ready, openCount, questioned])
  // Where the lantern's light falls: in the scene, beneath the boards.
  const [under, setUnder] = useState<HTMLDivElement | null>(null)
  /** With the lantern in hand a board is only marked: no closer look, no drag, no opening. */
  const marking = (id: string): BoardHandlers => ({ onClick: () => onMark(id), onPointerMove: () => {}, onPointerLeave: () => {}, onPointerDown: () => {} })

  // ---- the parchment lists ----
  const [list, setList] = useState<'hollow' | 'rest' | null>(null)
  const openList = (which: 'hollow' | 'rest') => {
    sendHome()
    setList(which)
  }

  const nearTask = near ? byId.get(near.id) : undefined
  const nearHung = near ? places.get(near.id) : undefined

  /** Walking back to camp with his lantern gives it to him, with the line for this place. */
  const leave = () => {
    if (lantern) onSay(BACK_LINES[place])
    onBack()
  }

  const front = (
    <>
      <header className="tree-header">
        <button type="button" className="tree-sign camp-sign" onClick={leave} aria-label="Back to the camp">
          <ArrowBoard />
          <span>Camp</span>
        </button>
        <h1 className="tree-sign name-sign" data-long={tree.name.length > 9 || undefined}>
          <SignBoard />
          <span>{tree.name}</span>
        </h1>
      </header>
    </>
  )

  return (
    <div className="tree-view" ref={root} data-light={light} onContextMenu={(e) => e.preventDefault()}>
      <Place place={place} size={size} light={light} carried={!!lantern} front={front} onView={onView}>
        {/* The wood dims a little under the boards, so that his light tells. */}
        <Gilt />
        <div className={`lantern-veil${holding ? ' on' : ''}`} style={{ width: scene.w, height: scene.h }} aria-hidden="true" />
        <div ref={setUnder} className="lantern-under" style={{ width: scene.w, height: scene.h }} aria-hidden="true" />
        <div className="boards" ref={boards} style={{ width: scene.w, height: scene.h }}>
          {ready && shown.map((task, i) => {
            const h = places.get(task.id)
            if (!h) return null
            return (
              <Hanging
                key={task.id}
                hung={h}
                host={h.under ? places.get(h.under) : undefined}
                task={task}
                look={lookOf(task)}
                light={light}
                size={size}
                scale={scale}
                order={i}
                away={near?.id === task.id}
                handlers={lantern ? marking(task.id) : pointing.handlers(task.id)}
                onMenu={(from) => {
                  // Nothing to offer: no menu.
                  if (lantern || (!hostsFor(task.id).length && !isTied(task.id))) return
                  sendHome()
                  setMenu({ id: task.id, from })
                }}
                onTucked={task.status === 'done' ? () => setTucked((was) => new Set(was).add(task.id)) : undefined}
              >
                {nameTag(task, h)}
              </Hanging>
            )
          })}
          <div className="drop-glow" aria-hidden="true" />
          {emptyAt && <EmptySheet at={emptyAt} scene={scene} light={light} size={size} scale={scale} wizardName={wizardName} />}
          {ready && waiting.length > 0 && <Bundle size={size} scale={scale} nooks={nooks} count={waiting.length} onOpen={() => openList('rest')} />}
        </div>
        {inHollow.length > 0 && (
          <div className="hollow">
            <HollowTag size={size} scale={scale} nooks={nooks} onOpen={() => openList('hollow')} />
          </div>
        )}
        <AtHisPlace
          flame={FLAMES[place][size]}
          size={size}
          scale={scale}
          carried={holding}
          onTake={takeLantern}
          onGive={giveLantern}
        />
      </Place>
      {lantern && (
        <InHand
          size={size}
          lamp={lantern.lamp}
          byMouse={lantern.byMouse}
          under={under}
          returning={lantern.returning}
          onHome={() => {
            setLantern(null)
            onSay(BACK_LINES[place])
          }}
        />
      )}
      {near && nearTask && nearHung && (
        <Closer
          key={near.id}
          task={nearTask}
          look={lookOf(nearTask)}
          light={light}
          size={size}
          sheet={`l-${nearHung.sheet.slice(-1)}` as Sheet}
          from={near.from}
          leaving={near.leaving}
          trouble={trouble}
          unmoved={pointing.closer.unmoved}
          onTick={(thing, item, done) => onTick(nearTask, thing, item, done)}
          onOpen={() => !pointing.closer.stillHeld() && open(nearTask.id)}
          onGone={pointing.closer.onGone}
          onPointerEnter={pointing.closer.onPointerEnter}
          onPointerLeave={pointing.closer.onPointerLeave}
        />
      )}
      {menu && menuTask && (
        <TieMenu
          task={menuTask}
          from={menu.from}
          hosts={hostsFor(menuTask.id)}
          tied={isTied(menuTask.id)}
          size={size}
          light={light}
          onTie={(host) => {
            tie(menuTask.id, host)
            closeMenu()
          }}
          onAlone={() => {
            alone(menuTask.id)
            closeMenu()
          }}
          onClose={closeMenu}
        />
      )}
      {trouble && !near && (
        <p className="tick-trouble" role="status">
          {trouble}
        </p>
      )}
      {list && (
        <ParchmentList
          title={list === 'hollow' ? 'Tucked away' : 'More on this tree'}
          size={size}
          light={light}
          tasks={list === 'hollow' ? inHollow : waiting}
          // With the lantern in hand, what found no room is marked like any board.
          onOpen={lantern && list === 'rest' ? onMark : open}
          onClose={() => setList(null)}
        />
      )}
    </div>
  )
}
