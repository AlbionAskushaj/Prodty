import { useState } from 'react'
import type { CSSProperties } from 'react'
import camp from '../data/camp.json'
import { doneCount, visibleTasks } from '../state/store'
import { Gilt, MattersSign } from '../tree/Lantern'
import type { AppState, Task, Tree } from '../state/types'
import { onTheTree } from './light'
import type { Kind, LayoutName } from './light'

/** Seconds from one gust to the next, and how long a gust takes to cross the valley. Shared by everything it moves. */
export const GUST = 8
const CROSSING = 2.8

export interface Piece {
  src: string
  x: number
  y: number
  w: number
  h: number
}

/** Place a picture by its corner, in scene units, inside something whose own corner is at (x, y). */
export function put(piece: Piece, x = 0, y = 0): CSSProperties {
  return { left: piece.x - x, top: piece.y - y, width: piece.w, height: piece.h }
}

export const picture = (piece: { src: string }) => `art/camp/${piece.src}.webp`

/**
 * When the gust reaches a point. Counted from when the page opened, not from when the thing appeared, so a tree
 * planted later still sways in its turn. Always negative, so nothing waits.
 */
export function useGust(): (x: number, width: number, late?: number) => string {
  const [since] = useState(() => (performance.now() / 1000) % GUST)
  return (x, width, late = 0) => `${((x / width) * CROSSING + late - since - GUST).toFixed(2)}s`
}

/** Standing crowns lean with the wind from the bough up. Hanging ones trail downwind from the bough down. */
const LEAN: Record<Kind, [turn: number, skew: number]> = {
  oak: [4.8, -6],
  willow: [-7, 9],
  birch: [5.6, -6.5],
  pine: [3.8, -8],
  cherry: [4.8, -5.5],
  wisteria: [-4.8, 8],
}
/** No two crowns of a tree swing alike: each its own share of the gust, and its own moment. */
const SHARE = [1, 1.14, 0.84]
const LATE = [0, 0.32, 0.17]

function isNew(iso: string): boolean {
  return Date.now() - Date.parse(iso) < 2500
}

function Night({ src, dark }: { src: string; dark: number }) {
  if (dark < 0.01) return null
  const mask = `url("${src}")`
  return <i className="v-dark" style={{ opacity: dark, maskImage: mask, WebkitMaskImage: mask }} />
}

export interface TreeShape {
  tree: Tree
  kind: Kind
  tasks: Task[]
  open: number
  grown: number
}

export function shapeOf(state: AppState, tree: Tree, kind: Kind): TreeShape {
  const tasks = visibleTasks(state, tree.id)
  return {
    tree,
    kind,
    tasks,
    open: tasks.filter((t) => t.status === 'open').length,
    // A tree thickens a little with everything finished on it.
    grown: 0.94 + 0.06 * Math.min(doneCount(state, tree.id) / 12, 1),
  }
}

const isGold = (task: Task) => task.status === 'open' && !!task.matters

/** A tree with something that matters on it shows it, even when there are more leaves than places. */
function withGold(chosen: Task[], all: Task[]): Task[] {
  const gold = all.find(isGold)
  if (!gold || chosen.some(isGold)) return chosen
  const last = chosen.map((t) => t.status).lastIndexOf('open')
  return last < 0 ? chosen : chosen.map((t, i) => (i === last ? gold : t))
}

export type TreePlan = (typeof camp.layouts)[LayoutName]['trees'][Kind]

interface ValleyTreeProps {
  shape: TreeShape
  layout: LayoutName
  /** Its pictures and places, for where it stands. */
  plan: TreePlan
  /** How dark it stands, 0 to 1, for how far the light reaches now. */
  dark: number
  onOpen: () => void
}

/** One tree: still wood and deep foliage, and three crowns in front that the gust moves one after another. */
export function ValleyTree({ shape, layout, plan, dark, onOpen }: ValleyTreeProps) {
  const { tree, kind, open, grown } = shape
  const gust = useGust()
  const box = plan.still
  const left = Math.min(box.x, ...plan.crowns.map((c) => c.x))
  const top = Math.min(box.y, ...plan.crowns.map((c) => c.y))
  const right = Math.max(box.x + box.w, ...plan.crowns.map((c) => c.x + c.w))
  const bottom = box.y + box.h
  const leaves = withGold(onTheTree(shape.tasks, plan.leaves.length), shape.tasks).map((task, i) => ({ task, place: plan.leaves[i], i }))
  const golden = leaves.some(({ task }) => isGold(task))
  const size = camp.layouts[layout].leaf * 1.1

  return (
    <button
      type="button"
      className={`tree ${isNew(tree.createdAt) ? 'sprout' : ''}`}
      style={
        {
          left,
          top,
          width: right - left,
          height: bottom - top,
          zIndex: Math.round(plan.y),
          transformOrigin: `${plan.x - left}px ${plan.y - top}px`,
          scale: grown,
        } as CSSProperties
      }
      onClick={onOpen}
      aria-label={`${tree.name} tree, ${open} open${golden ? ', a golden leaf' : ''}`}
    >
      <span className="v-touch" />
      <span className="v-still" style={put(box, left, top)}>
        <img src={picture(box)} alt="" draggable={false} />
        <Night src={picture(box)} dark={dark} />
      </span>
      {plan.crowns.map((crown, c) => (
        <span
          key={c}
          className="v-crown"
          style={{
            ...put(crown, left, top),
            transformOrigin: `${crown.px - crown.x}px ${crown.py - crown.y}px`,
            '--turn': `${LEAN[kind][0] * SHARE[c]}deg`,
            '--skew': `${LEAN[kind][1] * SHARE[c]}deg`,
            animationDelay: gust(crown.px, camp.layouts[layout].size[0], LATE[c]),
          } as CSSProperties}
        >
          <img src={picture(crown)} alt="" draggable={false} />
          <Night src={picture(crown)} dark={dark} />
          {leaves
            .filter(({ place }) => place.crown === c)
            .map(({ task, place, i }) => {
              const own = size * (0.92 + ((i * 37) % 5) * 0.045)
              const turn = ((i * 53 + kind.length * 17) % 50) - 25
              const done = task.status === 'done'
              return (
                <span
                  key={task.id}
                  data-task={task.id}
                  className={`${done ? 'v-blossom' : 'v-leaf'} ${isGold(task) ? 'v-gold ' : ''}${
                    isNew(done ? (task.closedAt ?? '') : task.createdAt) ? 'v-fresh' : ''
                  }`}
                  style={{
                    left: place.x - crown.x - own / 2,
                    top: place.y - crown.y,
                    width: own,
                    height: own,
                  }}
                >
                  <img
                    src={done ? 'art/blossom.webp' : `art/camp/leaf-${(i + kind.length) % 3}.webp`}
                    alt=""
                    draggable={false}
                    style={{ rotate: `${turn}deg` }}
                  />
                  {isGold(task) && <Gilt />}
                  {isGold(task) && <MattersSign />}
                </span>
              )
            })}
        </span>
      ))}
    </button>
  )
}
