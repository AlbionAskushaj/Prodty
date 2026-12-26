import { useState } from 'react'
import type { CSSProperties } from 'react'
import camp from '../data/camp.json'
import { doneCount, visibleTasks } from '../state/store'
import { Gilt, MattersSign } from '../tree/Lantern'
import type { PlaceName } from '../tree/places'
import type { AppState, Task, Tree } from '../state/types'
import { leafSize, nearness, onTheTree } from './light'
import type { LayoutName, Stand } from './light'

/** Seconds from one gust to the next, and how long a gust takes to cross the valley. Shared by everything it moves. */
export const GUST = 8
const CROSSING = 2.8

export const picture = (name: string) => `art/camp/${name}.webp`

/**
 * When the gust reaches a point. Counted from when the page opened, not from when the thing appeared, so a tree
 * planted later still sways in its turn. Always negative, so nothing waits.
 */
export function useGust(): (x: number, width: number, late?: number) => string {
  const [since] = useState(() => (performance.now() / 1000) % GUST)
  return (x, width, late = 0) => `${((x / width) * CROSSING + late - since - GUST).toFixed(2)}s`
}

/** No two trees swing alike: each its own share of the gust, and its own moment. */
const SHARE = [1, 0.92, 1.1, 0.86, 1.04, 0.95]
const LATE = [0, 0.3, 0.12, 0.42, 0.21, 0.05]
/** How far the top of a big crown goes over in a gust, in scene units. */
const LEAN: Record<LayoutName, number> = { wide: 14, phone: 7.6 }
/** How much the sleeping giant's body swells with one long breath. */
const BREATH = 0.045

function isNew(iso: string): boolean {
  return Date.now() - Date.parse(iso) < 2500
}

export interface TreeShape {
  tree: Tree
  place: PlaceName
  tasks: Task[]
  open: number
  grown: number
}

export function shapeOf(state: AppState, tree: Tree, place: PlaceName): TreeShape {
  const tasks = visibleTasks(state, tree.id)
  return {
    tree,
    place,
    tasks,
    open: tasks.filter((t) => t.status === 'open').length,
    // A tree thickens a little with everything finished on it.
    grown: 1 + 0.04 * Math.min(doneCount(state, tree.id) / 12, 1),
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

/** The picture of a tree, lit for where it stands, with the mist of the distance over it. */
function Painting({ src, filter, mist }: { src: string; filter: string; mist: number }) {
  const mask = `url("${src}")`
  return (
    <>
      <img src={src} alt="" draggable={false} style={{ filter }} />
      {mist > 0 && (
        <i
          className="v-veil"
          style={{
            background: `linear-gradient(rgba(22,72,96,${mist * 1.1}), rgba(52,112,132,${mist * 2}))`,
            maskImage: mask,
            WebkitMaskImage: mask,
          }}
        />
      )}
    </>
  )
}

/** Two patches of foliage, one out on each side of the crown, that rustle on their own. */
function patchesOf(place: PlaceName): [number, number][] {
  const { leaves, bend } = camp.places[place]
  const high = leaves.filter(([, y]) => y < bend - 0.18).sort((a, b) => a[0] - b[0])
  return [high[high.length - 1], high[0]].map(([x, y]) => [x, y])
}

interface ValleyTreeProps {
  shape: TreeShape
  layout: LayoutName
  /** Where it stands, by its planting order. */
  stand: Stand
  index: number
  /** The embers the camp is showing: how far the light reaches. */
  embers: number
  onOpen: () => void
}

/** One painting of a tree in two halves: the lower one stands, and the crown above leans from where they meet. */
export function ValleyTree({ shape, layout, stand, index, embers, onOpen }: ValleyTreeProps) {
  const { tree, place, open, grown } = shape
  const gust = useGust()
  const plan = camp.layouts[layout]
  const { bend } = camp.places[place]
  const { x, y, w, h, mid, foot, mist } = stand
  const src = picture(`tree-${place}`)
  const near = nearness(layout, embers, mid, foot, 2.2)
  const filter = `brightness(${(0.7 + near * 0.32).toFixed(2)}) saturate(${(0.86 + near * 0.1).toFixed(2)})`
  const share = SHARE[index % SHARE.length]
  const shift = LEAN[layout] * share * Math.min(Math.sqrt(w / plan.slots[0][2]), 1.1)
  const lean = (Math.atan(shift / (bend * h)) * 180) / Math.PI
  const spots = camp.places[place].leaves
  const leaves = withGold(onTheTree(shape.tasks, spots.length), shape.tasks).map((task, i) => ({ task, spot: spots[i], i }))
  const golden = leaves.some(({ task }) => isGold(task))
  const size = leafSize(layout, w)
  const breathes = place === 'stag' ? 'v-breathes' : ''
  const patch = w * 0.34
  const percent = `${bend * 100}%`

  return (
    <button
      type="button"
      className={`tree ${isNew(tree.createdAt) ? 'sprout' : ''}`}
      style={{ left: x, top: y, width: w, height: h, zIndex: Math.round(foot), transformOrigin: '50% 96%', scale: grown } as CSSProperties}
      onClick={onOpen}
      aria-label={`${tree.name} tree, ${open} open${golden ? ', a golden leaf' : ''}`}
      data-place={place}
    >
      <span className="v-touch" />
      <span className={`v-lower ${breathes}`} style={{ '--swell': 1 + BREATH } as CSSProperties}>
        <span className="v-half" style={{ clipPath: `inset(calc(${percent} - 0.6px) 0 0 0)` }}>
          <Painting src={src} filter={filter} mist={mist} />
        </span>
      </span>
      {/* The crown rides up and down on the breathing body, so the two never part. */}
      <span className={`v-lift ${breathes}`} style={{ '--rise': `${-(BREATH * (1 - bend) * h).toFixed(2)}px` } as CSSProperties}>
        <span
          className="v-upper"
          style={
            {
              transformOrigin: `50% ${percent}`,
              '--lean': `${lean.toFixed(2)}deg`,
              animationDelay: gust(mid, plan.size[0], LATE[index % LATE.length]),
            } as CSSProperties
          }
        >
          <span className="v-half" style={{ clipPath: `inset(-20% -20% calc(${100 - bend * 100}% - 0.8px) -20%)` }}>
            <Painting src={src} filter={filter} mist={mist} />
          </span>
          {patchesOf(place)
            .slice(0, layout === 'wide' ? 2 : 1)
            .map(([px, py], i) => (
              <span
                key={i}
                className="v-patch"
                style={{
                  left: px * w - patch / 2,
                  top: py * h - patch / 2,
                  width: patch,
                  height: patch,
                  animationDelay: `${-(index * 0.73 + i * 1.31)}s`,
                  animationDuration: `${2.3 + ((index + i * 3) % 4) * 0.45}s`,
                }}
              >
                <span style={{ left: patch / 2 - px * w, top: patch / 2 - py * h, width: w, height: h }}>
                  <Painting src={src} filter={filter} mist={mist} />
                </span>
              </span>
            ))}
          {leaves.map(({ task, spot, i }) => {
            const done = task.status === 'done'
            const tall = size * (done ? 1.05 : isGold(task) ? 1.75 : 1.35)
            const wide = tall / camp.bits[done ? 'blossom' : 'leaf'].ratio
            return (
              <span
                key={task.id}
                data-task={task.id}
                className={`${done ? 'v-blossom' : 'v-leaf'} ${isGold(task) ? 'v-gold ' : ''}${
                  isNew(done ? (task.closedAt ?? '') : task.createdAt) ? 'v-fresh' : ''
                }`}
                style={{ left: spot[0] * w, top: spot[1] * h, width: wide, height: tall }}
              >
                <img src={picture(done ? 'blossom' : 'leaf')} alt="" draggable={false} style={{ rotate: `${((i * 53) % 40) - 20}deg` }} />
                {isGold(task) && <Gilt />}
                {isGold(task) && <MattersSign />}
              </span>
            )
          })}
        </span>
      </span>
    </button>
  )
}
