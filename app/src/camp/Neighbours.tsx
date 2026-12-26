import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import camp from '../data/camp.json'
import { FLAT_EMBERS } from '../state/store'
import { neighbours } from '../state/neighbours'
import type { Animal, Neighbour } from '../state/neighbours'
import type { AppState } from '../state/types'
import { animalsOf, chromeHeight, nearness } from './light'
import type { Camera, Drawn, LayoutName } from './light'
import { APART, apart, lineUp, pinTag, settled, spokenName, stringTo, tagLines, tagPapers, tagRoom } from './visits'
import type { Box, Pinned, Placed } from './visits'

/** How long a new arrival's tag stays up, and how long the camp is left alone before the deer comes. */
const TAG_FOR = 7000
/** And how long when another is waiting for its turn. */
const TAG_BRIEFLY = 3500
const QUIET_FOR = 25000
const REGULARS: Placed[] = ['heron', 'frog', 'fox']

/** Whatever stands on the ground is in front of what stands behind it, and of every tree. */
export const ON_GROUND = 700

/** Whoever has made an entrance since the page was opened. It outlives the camp, which goes away while a tree is open. */
const came = new Set<string>()

/** The soft dark under somebody's feet. */
function Ground({ piece, away = false }: { piece: Drawn; away?: boolean }) {
  return (
    <span
      className={`v-under ${away ? 'v-away' : ''}`}
      style={{ left: piece.x + piece.w / 2, top: piece.y + piece.h - 3, width: piece.w * 1.15, height: piece.w * 0.2 }}
    />
  )
}

interface NewTag {
  animal: Animal
  taskId: string
}

/** Everyone who has moved in, holding back whoever comes with an ember still in flight, and letting them in one by one. */
function useArrivals(state: AppState, embers: number, arrived: string[] | undefined, onShown: (() => void) | undefined) {
  const [here, setHere] = useState(() => settled(state.tasks, Math.round((state.embers - embers) / FLAT_EMBERS), (arrived ?? []).filter((id) => !came.has(id))))
  const [waiting, setWaiting] = useState<string[]>([])
  const [hops, setHops] = useState<Partial<Record<Animal, string>>>({})
  const [tags, setTags] = useState<NewTag[]>([])
  const last = useRef(-Infinity)

  useEffect(() => {
    if (!arrived?.length) return
    setWaiting((line) => lineUp(line, arrived, came))
  }, [arrived])

  // Only when all of them have come in: open a tree halfway, and the rest wait until the camp is seen again.
  useEffect(() => {
    if (arrived?.length && arrived.every((id) => came.has(id))) onShown?.()
  }, [arrived, waiting, onShown])

  const all = useMemo(() => neighbours(state), [state])
  const allRef = useRef(all)
  allRef.current = all

  useEffect(() => {
    if (waiting.length === 0) return
    const [taskId] = waiting
    const timer = setTimeout(
      () => {
        last.current = performance.now()
        came.add(taskId)
        setWaiting((line) => line.filter((id) => id !== taskId))
        setHere((ids) => new Set(ids).add(taskId))
        const animal = allRef.current.find((n) => n.brought.some((t) => t.id === taskId))?.animal
        if (!animal) return
        setHops((h) => ({ ...h, [animal]: taskId }))
        setTags((t) => [...t, { animal, taskId }])
      },
      Math.max(120, last.current + APART - performance.now()),
    )
    return () => clearTimeout(timer)
  }, [waiting])

  const present = useMemo(
    () => neighbours({ trees: state.trees, tasks: state.tasks.filter((t) => t.status === 'done' && here.has(t.id)) }),
    [state, here],
  )
  return { present, hops, tags, setTags, more: waiting.length > 0 }
}

/** The deer comes when the camp has been left alone for a while. Touch the screen and it only looks up. */
function useDeer(): { here: boolean; looking: boolean } {
  const [here, setHere] = useState(false)
  const [looking, setLooking] = useState(false)
  useEffect(() => {
    let quiet = setTimeout(() => setHere(true), QUIET_FOR)
    let down: ReturnType<typeof setTimeout>
    const touched = () => {
      clearTimeout(quiet)
      quiet = setTimeout(() => setHere(true), QUIET_FOR)
      clearTimeout(down)
      setLooking(true)
      down = setTimeout(() => setLooking(false), 3200)
    }
    const kinds = ['pointerdown', 'keydown', 'wheel'] as const
    kinds.forEach((k) => window.addEventListener(k, touched, { passive: true }))
    return () => {
      clearTimeout(quiet)
      clearTimeout(down)
      kinds.forEach((k) => window.removeEventListener(k, touched))
    }
  }, [])
  return { here, looking }
}

/** Their eyes are closed and calm. Every few seconds one of them opens its eyes for a moment, never the same one twice. */
function useBlink(who: Placed[]): Placed | null {
  const [awake, setAwake] = useState<Placed | null>(null)
  const ref = useRef(who)
  ref.current = who
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let shut: ReturnType<typeof setTimeout>
    let before: Placed | null = null
    const next = setInterval(() => {
      const others = ref.current.filter((a) => a !== before && a !== 'fox')
      before = others[Math.floor(Math.random() * others.length)] ?? null
      setAwake(before)
      shut = setTimeout(() => setAwake(null), 1500)
    }, 2300)
    return () => {
      clearInterval(next)
      clearTimeout(shut)
    }
  }, [])
  return awake
}

function Body({ piece, open, beat }: { piece: Drawn; open: boolean; beat: number }) {
  return (
    <span className="v-breath" style={{ animationDelay: `${-beat * 1.37}s`, animationDuration: `${5.2 + (beat % 4) * 0.7}s` }}>
      <img src={piece.src} alt="" draggable={false} style={piece.mirrored ? { scale: '-1 1' } : undefined} />
      {open &&
        piece.eyes.map(([x, y, w]) => (
          <i
            key={x}
            className="v-eye"
            style={{ left: `${(piece.mirrored ? 1 - x : x) * 100}%`, top: `${y * 100}%`, width: Math.max(w * piece.w, 3) }}
          />
        ))}
    </span>
  )
}

export interface NeighboursProps {
  state: AppState
  embers: number
  layout: LayoutName
  view: Camera
  /** The window's height, in screen pixels. */
  height: number
  /** The signs, the glowing leaves and Taper, which a tag should not cover. */
  keepClear: Box[]
  arrived?: string[]
  onArrivalsShown?: () => void
}

export function Neighbours({ state, embers, layout, view, height, keepClear, arrived, onArrivalsShown }: NeighboursProps) {
  const { present, hops, tags, setTags, more } = useArrivals(state, embers, arrived, onArrivalsShown)
  const [opened, setOpened] = useState<Animal | null>(null)
  const deer = useDeer()
  const animals = useMemo(() => animalsOf(layout), [layout])
  // The fox is there from the first night. The water gets its two once there are two trees.
  const regulars = state.trees.length >= 2 ? REGULARS : REGULARS.filter((a) => a === 'fox')
  // Drawn in one fixed order: moving one in the page would make the others hop again.
  const drawn = [...present].sort((a, b) => a.animal.localeCompare(b.animal))
  const awake = useBlink([...regulars, ...present.map((n) => n.animal)])

  // A tag somebody asked for stays until they touch something else.
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpened(null)
      setTags([])
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [setTags])

  useEffect(() => {
    if (!opened) return
    const away = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.('.v-neighbour, .v-tag')) setOpened(null)
    }
    window.addEventListener('pointerdown', away)
    return () => window.removeEventListener('pointerdown', away)
  }, [opened])

  const size = Math.max(16 / view.scale, layout === 'wide' ? 19 : 16)
  const press = 44 / view.scale
  const room = tagRoom(view, chromeHeight(layout, height))
  const clear = [...keepClear, ...present.map((n) => ({ ...animals[n.animal], matters: 0.3 }))]
  const shown: { neighbour: Neighbour; key: string; box: Pinned }[] = []
  const asked = present.find((n) => n.animal === opened)
  if (asked) shown.push({ neighbour: asked, key: 'asked', box: pinTag(animals[asked.animal], tagPapers(asked.brought, size), room, clear) })
  // New arrivals show their tags in turn: one at a time on a phone, up to three on a wide screen if they are clear of
  // each other.
  for (const { animal, taskId } of tags) {
    if (shown.length >= (layout === 'wide' ? 3 : 1)) break
    const task = present.find((n) => n.animal === animal)?.brought.find((t) => t.id === taskId)
    if (!task) continue
    const taken = shown.map(({ box }) => ({ ...box, matters: 40 }))
    const box = pinTag(animals[animal], tagPapers([task], size), room, [...clear, ...taken])
    if (taken.every((other) => apart(box, other))) shown.push({ neighbour: { animal, brought: [task] }, key: taskId, box })
  }
  const upNow = shown.flatMap(({ key }) => (key === 'asked' ? [] : [key])).join(' ')
  const waitingTurn = more || tags.length > shown.filter(({ key }) => key !== 'asked').length
  const upSince = useRef(new Map<string, number>())
  useEffect(() => {
    const now = performance.now()
    const ids = upNow ? upNow.split(' ') : []
    const since = new Map(ids.map((id) => [id, upSince.current.get(id) ?? now]))
    upSince.current = since
    const timers = ids.map((id) =>
      setTimeout(
        () => setTags((t) => t.filter((tag) => tag.taskId !== id)),
        Math.max(since.get(id)! + (waitingTurn ? TAG_BRIEFLY : TAG_FOR) - now, 0),
      ),
    )
    return () => timers.forEach(clearTimeout)
  }, [upNow, waitingTurn, setTags])

  const close = (key: string) => (key === 'asked' ? setOpened(null) : setTags((t) => t.filter((tag) => tag.taskId !== key)))

  const look = (piece: Drawn): CSSProperties => {
    const foot = piece.y + piece.h
    return {
      left: piece.x,
      top: piece.y,
      width: piece.w,
      height: piece.h,
      zIndex: Math.round(ON_GROUND + foot),
      '--from': piece.x > camp.layouts[layout].fire[0] ? '30px' : '-30px',
      '--bright': (0.62 + nearness(layout, embers, piece.x + piece.w / 2, foot, 1.8) * 0.46).toFixed(2),
    } as CSSProperties
  }

  return (
    <>
      {regulars.map((animal) => (
        <Ground key={animal} piece={animals[animal]} />
      ))}
      {drawn.map(({ animal }) => (
        <Ground key={animal} piece={animals[animal]} />
      ))}
      <Ground piece={animals.deer} away={!deer.here} />
      {regulars.map((animal) => (
        <span key={animal} className={`v-animal v-${animal}`} style={look(animals[animal])}>
          <Body piece={animals[animal]} open={awake === animal} beat={REGULARS.indexOf(animal)} />
        </span>
      ))}
      <span className={`v-animal v-deer ${deer.here ? 'v-come' : 'v-away'} ${deer.looking ? 'v-looking' : ''}`} style={look(animals.deer)}>
        {deer.here && <Body piece={animals.deer} open={deer.looking} beat={5} />}
      </span>

      {drawn.map((neighbour) => {
        const { animal } = neighbour
        const piece = animals[animal]
        const hop = hops[animal]
        return (
          <button
            key={animal}
            type="button"
            className="v-animal v-neighbour"
            data-animal={animal}
            style={{ ...look(piece), '--px': `${Math.max(press - piece.w, 0) / -2}px`, '--py': `${Math.max(press - piece.h, 0) / -2}px` } as CSSProperties}
            aria-label={spokenName(neighbour)}
            aria-expanded={opened === animal}
            onClick={() => {
              setTags((t) => t.filter((tag) => tag.animal !== animal))
              setOpened((now) => (now === animal ? null : animal))
            }}
          >
            {/* A new key each time it comes, so the hop plays once for that errand and never again. */}
            <span key={hop ?? ''} className={hop ? 'v-hop' : 'v-stand'}>
              <Body piece={piece} open={awake === animal || opened === animal} beat={3 + Object.keys(animals).indexOf(animal)} />
            </span>
          </button>
        )
      })}

      {shown.map(({ neighbour, key, box }) => {
        const string = stringTo(animals[neighbour.animal], box, size)
        const { lines, more } = tagLines(neighbour.brought)
        const { side, x, y, w, rows } = box
        const style = { left: x, top: y, width: w, height: box.h, fontSize: size, '--rows': rows } as CSSProperties
        return (
          <Fragment key={`${neighbour.animal}-${key}`}>
          <i className="v-string" style={{ left: string.x, top: string.y, width: string.length, rotate: `${string.turn}deg` }} />
          <span className={`v-tag v-tag-${side}`} style={style} role="status" onClick={() => close(key)}>
            <i className="v-hole" style={{ left: string.x - x, top: string.y - y }} />
            {lines.map(({ id, title, day }) => (
              <span key={id} className="v-errand">
                <b>{title}</b>
                {day && <em>{day}</em>}
              </span>
            ))}
            {more && <em>{more}</em>}
          </span>
          </Fragment>
        )
      })}
    </>
  )
}
