import { useState } from 'react'
import type { CSSProperties } from 'react'
import camp from '../data/camp.json'
import { doneCount, visibleTasks } from '../state/store'
import type { AppState, Task, Tree } from '../state/types'
import { onTheTree } from './light'
import type { Kind, LayoutName } from './light'

/** Seconds from one gust to the next, and how long a gust takes to cross the valley. Shared by everything it moves. */
export const GUST = 12
const CROSSING = 3.4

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

/** Hanging crowns trail behind the wind from the top; standing ones lean with it from the bottom. */
const LEAN: Record<Kind, [turn: number, skew: number]> = {
  oak: [2.2, -1.9],
  willow: [-3.4, -4],
  birch: [3, -2.8],
  pine: [1.5, -2.8],
  cherry: [2.5, -2.2],
  wisteria: [-2.3, -3.4],
}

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

interface ValleyTreeProps {
  shape: TreeShape
  layout: LayoutName
  /** How dark it stands, 0 to 1, for how far the light reaches now. */
  dark: number
  /** How many of its leaves may swing on their own. The rest go with the crown they hang from. */
  swinging: number
  onOpen: () => void
}

/** One tree: still wood and deep foliage, and three crowns in front that the gust moves one after another. */
export function ValleyTree({ shape, layout, dark, swinging, onOpen }: ValleyTreeProps) {
  const { tree, kind, open, grown } = shape
  const plan = camp.layouts[layout].trees[kind]
  const gust = useGust()
  const box = plan.still
  const left = Math.min(box.x, ...plan.crowns.map((c) => c.x))
  const top = Math.min(box.y, ...plan.crowns.map((c) => c.y))
  const right = Math.max(box.x + box.w, ...plan.crowns.map((c) => c.x + c.w))
  const bottom = box.y + box.h
  const leaves = onTheTree(shape.tasks, plan.leaves.length).map((task, i) => ({ task, place: plan.leaves[i], i }))
  const size = camp.layouts[layout].leaf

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
          '--turn': `${LEAN[kind][0]}deg`,
          '--skew': `${LEAN[kind][1]}deg`,
        } as CSSProperties
      }
      onClick={onOpen}
      aria-label={`${tree.name} tree, ${open} open`}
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
            animationDelay: gust(crown.px, camp.layouts[layout].size[0], c * 0.12),
          }}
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
                  className={`${done ? 'v-blossom' : 'v-leaf'} ${i < swinging && !done ? 'v-swing' : ''} ${
                    isNew(done ? (task.closedAt ?? '') : task.createdAt) ? 'v-fresh' : ''
                  }`}
                  style={{
                    left: place.x - crown.x - own / 2,
                    top: place.y - crown.y,
                    width: own,
                    height: own,
                    animationDelay: `${-((i * 1.7 + place.x / 90) % 4).toFixed(2)}s`,
                  }}
                >
                  <img
                    src={done ? 'art/blossom.webp' : `art/camp/leaf-${(i + kind.length) % 3}.webp`}
                    alt=""
                    draggable={false}
                    style={{ rotate: `${turn}deg` }}
                  />
                </span>
              )
            })}
        </span>
      ))}
    </button>
  )
}
