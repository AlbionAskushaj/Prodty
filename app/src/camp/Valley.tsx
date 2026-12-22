import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Night } from './night'
import { Shadow } from './Shadow'
import { Beacon, Constellations, Fireflies, Flame, Sparks, Stars } from '../components/Night'
import camp from '../data/camp.json'
import { lingeringCount } from '../state/store'
import type { AppState } from '../state/types'
import { darkness, frame, hangSigns, kindOf, onTheTree, pickLayout, reachOf, windowsLit } from './light'
import type { Kind, LayoutName } from './light'
import { Neighbours } from './Neighbours'
import { Sign } from './Sign'
import { ValleyTree, picture, put, shapeOf, useGust } from './Tree'
import type { Piece } from './Tree'
import { Falls, Ripples } from './Water'
import './valley.css'

export { windowsLit } from './light'

/**
 * The camp: one valley at night, seen whole. Taper sits by the fire, the only light there is, and everything in the
 * valley is painted for where that fire stands. The first trees grow round it. The cottages on the hills are dark
 * until somebody moves back in, and the light reaches further with everything finished.
 *
 * Everything is placed in scene units (see tools/prepare_camp.py) on one stage, which is scaled to fit the window.
 */

type Pose = 'resting' | 'sipping' | 'speaking'
const POSES: Pose[] = ['resting', 'sipping', 'speaking']

/** Plants right in front of us: [plant, x, width, below the bottom edge, mirrored], x from the edge they grow on. */
type NearPlant = [keyof typeof camp.near, 'left' | 'right', number, number, number, boolean]
const NEAR: Record<LayoutName, NearPlant[]> = {
  wide: [
    ['fern', 'left', -80, 300, -40, false],
    ['curl', 'left', 130, 190, -44, false],
    ['bush', 'right', 170, 170, -46, true],
    ['curl', 'right', -10, 210, -36, true],
    ['fern', 'right', -90, 260, -50, true],
  ],
  phone: [
    ['fern', 'left', -66, 160, -30, false],
    ['curl', 'right', -34, 122, -26, true],
    ['bush', 'left', -40, 92, 62, false],
    ['bush', 'right', -42, 92, 58, true],
  ],
}

/**
 * Where somebody looks out from, deep among the plants right in front of us, which are dark at every hour and belong to
 * nobody's tree: [edge, x from it, height from the bottom].
 */
const EYES: Record<LayoutName, ['left' | 'right', number, number][]> = {
  wide: [
    ['left', 80, 108],
    ['right', 66, 84],
    ['left', 176, 66],
    ['right', 150, 50],
  ],
  phone: [
    ['left', 22, 98],
    ['right', 20, 92],
  ],
}

/** Leaves the gust tears loose, in twos: [x, y, which leaf, which leaf]. */
const LOOSE: Record<LayoutName, [number, number, string, string][]> = {
  wide: [
    [300, 330, 'moss', 'gold'],
    [700, 300, 'rust', 'moss'],
    [1010, 250, 'gold', 'rust'],
  ],
  phone: [
    [20, 300, 'moss', 'rust'],
    [190, 380, 'rust', 'gold'],
  ],
}

/** Three tongues of one fire, back to front: [x, foot, height] as shares of the campfire. */
const FLAMES = [
  [0.37, 0.9, 0.34],
  [0.64, 0.9, 0.3],
  [0.5, 0.94, 0.48],
]

/** The far tower on the horizon, dark until its keeper is freed: [x, foot, width]. */
const BEACON: Record<LayoutName, [number, number, number]> = { wide: [664, 476, 25], phone: [312, 386, 12] }

export interface ValleyProps {
  state: AppState
  /** The embers the camp is showing. This lags the real count while an ember is still in flight. */
  embers: number
  /** Days anything was finished on: each one is a star. */
  days: number
  speaking: boolean
  /** True when nothing has been finished for a few days: the flame burns low, but the light never shrinks. */
  low: boolean
  night: Night
  onOpenTree: (treeId: string) => void
  onWake: () => void
  /** Tasks whose ember has just landed: whoever carries them comes in now, once. */
  arrived?: string[]
  onArrivalsShown?: () => void
}

/** Whatever stands on the ground is in front of what stands behind it. */
const standing = (piece: Piece): CSSProperties => ({ ...put(piece), zIndex: Math.round(piece.y + piece.h) })

function useSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      if (el.clientWidth && el.clientHeight) setSize({ width: el.clientWidth, height: el.clientHeight })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, size] as const
}

/** Left to himself he takes a sip of tea every so often. */
function useSipping(asleep: boolean): boolean {
  const [sipping, setSipping] = useState(false)
  useEffect(() => {
    if (asleep) return
    let lower: ReturnType<typeof setTimeout>
    let next: ReturnType<typeof setTimeout>
    const schedule = () => {
      next = setTimeout(
        () => {
          setSipping(true)
          lower = setTimeout(() => setSipping(false), 1900)
          schedule()
        },
        9000 + Math.random() * 8000,
      )
    }
    schedule()
    return () => {
      clearTimeout(next)
      clearTimeout(lower)
    }
  }, [asleep])
  return sipping
}

export function Valley({ state, embers, days, speaking, low, night, onOpenTree, onWake, arrived, onArrivalsShown }: ValleyProps) {
  const [ref, { width, height }] = useSize()
  const gust = useGust()
  const asleep = state.phase === 'asleep'
  const sipping = useSipping(asleep)
  const pose: Pose = speaking ? 'speaking' : sipping ? 'sipping' : 'resting'

  const layout = pickLayout(width, height)
  const plan = camp.layouts[layout]
  const view = frame(layout, width, height)
  const [fireX, fireY] = plan.fire
  const wide = layout === 'wide'
  const reach = reachOf(embers)

  const darkAt = (x: number, y: number) =>
    asleep ? 0.5 : darkness(embers, Math.hypot(x - fireX, (y - fireY) * 1.6) / plan.reach) * 0.36

  const shapes = state.trees.slice(0, 6).map((tree) => shapeOf(state, tree, kindOf(tree.color)))
  // With only a tree or two, the oak stands nearer and larger, so the camp is never a small thing in a big field.
  const planOf = (kind: Kind) => (kind === 'oak' && shapes.length <= 2 ? plan.nearOak : plan.trees[kind])
  const boards = hangSigns(
    shapes.map(({ tree, kind, open }) => ({ name: tree.name, count: open, ...planOf(kind).sign })),
    view,
    layout,
  )
  const eyes = asleep ? [] : EYES[layout].slice(0, lingeringCount(state))
  const him = plan.taper.resting
  const keepClear = [
    // Taper himself, without his staff and the end of his log.
    { x: him.x + him.w * 0.24, y: him.y, w: him.w * 0.42, h: him.h * 0.92, is: 'taper' as const },
    ...boards.map((b) => ({ x: b.x - b.width / 2, y: b.y, w: b.width, h: b.size * 2.4, matters: 3, is: 'sign' as const })),
    ...shapes.flatMap(({ kind, tasks }) => {
      const { leaves } = planOf(kind)
      return onTheTree(tasks, leaves.length).map((_, i) => ({ x: leaves[i].x - plan.leaf / 2, y: leaves[i].y, w: plan.leaf, h: plan.leaf }))
    }),
  ]
  // A phone has fewer things to spare: once the valley is full, the smallest movements in it stand still.
  const full = state.tasks.filter((t) => t.status === 'done').length > 7
  const skyline = plan.focus[1] - view.top

  return (
    <div ref={ref} className={`scene camp ${speaking ? 'speaking' : ''} ${low ? 'low' : ''} ${asleep ? 'v-asleep' : ''} ${full ? 'v-full' : ''} v-${layout}`}>
      <div className="v-sky" style={{ height: (plan.horizon - view.top) * view.scale + 60 }} />
      <div className="v-stars" style={{ height: Math.max(skyline * view.scale + 80, height * 0.34) }}>
        <Stars count={Math.min(16 + days * 3, 80)} />
      </div>
      <div className="v-shapes" style={{ height: Math.max(skyline * view.scale, height * 0.2) }}>
        <Constellations days={days} />
      </div>

      <div
        className="v-stage"
        style={{ transform: `scale(${view.scale}) translate(${-view.left}px, ${-view.top}px)`, width: plan.size[0], height: plan.size[1] }}
      >
        <img className="v-piece" style={put(plan.night)} src={picture(plan.night)} alt="" draggable={false} />
        {!asleep && (
          <img
            className="v-piece v-reach"
            style={
              {
                ...put(plan.lit),
                '--fx': `${fireX - plan.lit.x}px`,
                '--fy': `${fireY - plan.lit.y}px`,
                '--rx': `${plan.reach * 4 * reach ** 1.5}px`,
                '--ry': `${plan.reach * 2.7 * reach ** 1.5}px`,
              } as CSSProperties
            }
            src={picture(plan.lit)}
            alt=""
            draggable={false}
          />
        )}

        {!asleep && night !== 'clear' && <Shadow night={night} layout={layout} pose={pose} speaking={speaking} low={low} hidden={view.top} />}
        <div className="v-beacon" style={{ left: BEACON[layout][0], top: BEACON[layout][1], width: BEACON[layout][2] }}>
          <Beacon />
        </div>

        {(asleep ? [] : camp.windows[layout].slice(0, windowsLit(embers))).map(([x, y, w, h], i) => (
          <span key={i} className="v-window window-lit" style={{ left: x - w / 2, top: y - h / 2, width: w, height: h }} />
        ))}
        {!asleep &&
          camp.chimneys[layout].slice(0, wide ? Math.min(windowsLit(embers), 2) : Math.min(windowsLit(embers), 1)).map(([x, y], i) => (
            <span key={i} className="v-smoke" style={{ left: x, top: y, animationDelay: `${-i * 3.1}s` }} />
          ))}
        <Ripples layout={layout} lit={!asleep} />
        {wide && <Falls />}
        <span className="v-haze" style={{ top: plan.horizon - (wide ? 120 : 80), height: wide ? 170 : 110 }} />

        {/* What stands on the grass throws its shadow away from the fire. */}
        {shapes.map(({ tree, kind }) => {
          const shadow = planOf(kind).shadow
          return <img key={tree.id} className="v-piece v-shadow" style={put(shadow)} src={picture(shadow)} alt="" draggable={false} />
        })}
        {!asleep && (
          <>
            <img className="v-piece v-shadow" style={put(plan.taperShadow)} src={picture(plan.taperShadow)} alt="" draggable={false} />
            <span className="v-pool" style={{ left: fireX, top: fireY, width: plan.reach * 3, height: plan.reach * 1.1 }} />
          </>
        )}

        {shapes.map((shape) => {
          const place = planOf(shape.kind)
          return (
            <ValleyTree
              key={shape.tree.id}
              shape={shape}
              layout={layout}
              plan={place}
              // The oak is the first tree and stands by the fire: warm from the first night.
              dark={darkAt(place.x, place.y - place.h * 0.3) * (shape.kind === 'oak' ? 0.15 : 1)}
              onOpen={() => onOpenTree(shape.tree.id)}
            />
          )
        })}

        {asleep ? (
          <button type="button" className="piece lantern" style={standing(plan.lantern)} onClick={onWake} aria-label="Pick up the lantern">
            <img src={picture(plan.lantern)} alt="" draggable={false} />
          </button>
        ) : (
          <>
            <div className={`taper sitting pose-${pose}`} style={standing(plan.taper.resting)} role="img" aria-label="The wizard, sitting on a log with a cup of tea">
              {/* All three poses are stacked and cross-fade, so he never blinks out between them. */}
              {POSES.map((name) => (
                <img key={name} className={`v-pose ${name === pose ? 'v-shown' : ''}`} src={picture(plan.taper[name])} alt="" draggable={false} />
              ))}
              <span className="v-halo" style={{ left: '43.2%', top: '19%', width: '58%' }} />
              <Flame x={0.432} y={0.262} height={0.16} className="ember" />
              <span className="lantern-target" style={{ left: '43.2%', top: '19%' }} />
            </div>
            <div className="v-fire" style={standing(plan.campfire)}>
              <span className="v-halo" style={{ left: '50%', top: '78%', width: '250%' }} />
              <img src={picture(plan.campfire)} alt="" draggable={false} />
              <span className="v-coals" />
              {FLAMES.map(([x, y, tall], i) => (
                <Flame key={i} x={x} y={y} height={tall} className={`fire v-tongue-${i}`} />
              ))}
              <Sparks x={0.5} y={0.62} count={wide ? 4 : 1} />
            </div>
          </>
        )}

        {!asleep && (
          <Neighbours
            state={state}
            embers={embers}
            layout={layout}
            view={view}
            height={height}
            darkAt={darkAt}
            keepClear={keepClear}
            arrived={arrived}
            onArrivalsShown={onArrivalsShown}
          />
        )}

        {!asleep &&
          shapes.length > 0 &&
          LOOSE[layout].map(([x, y, ...leaves], i) => (
            <span key={i} className="v-loose" style={{ left: x, top: y, animationDelay: gust(x, plan.size[0], 0.25) }}>
              {leaves.map((leaf, n) => (
                <img
                  key={n}
                  style={{ left: n * (wide ? 74 : 38), top: n * -31, width: (wide ? 15 : 10) - n * 2, rotate: `${n * 130 + i * 50}deg` }}
                  src={`art/leaf-${leaf}.webp`}
                  alt=""
                  draggable={false}
                />
              ))}
            </span>
          ))}

        <div className="v-flies">
          <Fireflies />
        </div>

        {/* Signs hang in front of every tree, so a neighbour's leaves never cover a name. */}
        {shapes.map(({ tree, kind, open }, i) => (
          <Sign
            key={tree.id}
            name={tree.name}
            count={open}
            board={boards[i]}
            press={46 / view.scale}
            delay={gust(planOf(kind).sign.x, plan.size[0], 0.3)}
            onOpen={() => onOpenTree(tree.id)}
          />
        ))}
        <svg className="v-defs" aria-hidden="true">
          <linearGradient id="v-wood" x2="1" y2="1">
            <stop stopColor="#f7dca0" />
            <stop offset="1" stopColor="#d9a55e" />
          </linearGradient>
        </svg>
      </div>

      <div className="v-near" style={{ '--u': `${view.scale}px` } as CSSProperties}>
        <div className="v-shade" style={{ height: `calc(${wide ? 215 : 200} * var(--u))` }} />
        {NEAR[layout].map(([plant, side, x, w, y, mirrored], i) => (
          <img
            key={i}
            style={{
              [side]: `calc(${x} * var(--u))`,
              bottom: `calc(${y} * var(--u))`,
              width: `calc(${w} * var(--u))`,
              scale: mirrored ? '-1 1' : undefined,
              animationDelay: gust(side === 'left' ? Math.max(x, 0) : plan.size[0] - x, plan.size[0]),
            }}
            src={`art/camp/near-${plant}.webp`}
            alt=""
            draggable={false}
          />
        ))}
        {/* Things left a while have somebody looking in on them from the undergrowth, blinking now and then. */}
        {eyes.length > 0 && (
          <span className="v-eyes" aria-hidden="true">
            {eyes.map(([side, x, y]) => (
              <i key={`${side}${x}`} style={{ [side]: `calc(${x} * var(--u))`, bottom: `calc(${y} * var(--u))` }} />
            ))}
          </span>
        )}
      </div>
    </div>
  )
}
