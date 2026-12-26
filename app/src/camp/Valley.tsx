import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Night } from './night'
import { Shadow } from './Shadow'
import { Beacon, Constellations, Fireflies, Flame, Sparks, Stars } from '../components/Night'
import camp from '../data/camp.json'
import { lingeringCount } from '../state/store'
import type { AppState } from '../state/types'
import { animalsOf, frame, hangSigns, onTheTree, pickLayout, pressReach, reachOf, skyHeight, standOf, windowsLit } from './light'
import type { LayoutName } from './light'
import { placesFor } from '../tree/which'
import { Neighbours, ON_GROUND } from './Neighbours'
import { Sign } from './Sign'
import { ValleyTree, picture, shapeOf, useGust } from './Tree'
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

/** Leaves the gust tears loose, in twos, from here. */
const LOOSE: Record<LayoutName, [number, number][]> = {
  wide: [
    [300, 330],
    [700, 300],
    [1010, 250],
  ],
  phone: [
    [20, 300],
    [190, 380],
  ],
}

/** The three tongues of the campfire, back to front: [which, off the middle in widths of the fire, height in its heights]. */
const FLAMES = [
  ['flame-1', -0.17, 0.3],
  ['flame-2', 0.17, 0.24],
  ['flame-0', 0, 0.4],
] as const

/** The far tower on the hills, dark until its keeper is freed, where no tree stands before it: [x, foot, width]. */
const BEACON: Record<LayoutName, [number, number, number]> = { wide: [430, 326, 14], phone: [118, 344, 10] }

/** The mist lying across the foot of the hills: [top, height]. */
const BAND: Record<LayoutName, [number, number]> = { wide: [440, 120], phone: [352, 70] }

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
  /** Tasks whose ember has just landed: whoever carries them comes in now, once. */
  arrived?: string[]
  onArrivalsShown?: () => void
}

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
function useSipping(): boolean {
  const [sipping, setSipping] = useState(false)
  useEffect(() => {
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
  }, [])
  return sipping
}

export function Valley({ state, embers, days, speaking, low, night, onOpenTree, arrived, onArrivalsShown }: ValleyProps) {
  const [ref, { width, height }] = useSize()
  const gust = useGust()
  const sipping = useSipping()
  const pose: Pose = speaking ? 'speaking' : sipping ? 'sipping' : 'resting'

  const layout = pickLayout(width, height)
  const plan = camp.layouts[layout]
  const view = frame(layout, width, height)
  const [fireX, fireY, fireW] = plan.fire
  const fireH = fireW * camp.fire.ratio
  const [himX, himFoot, himW] = plan.taper
  const himH = himW * camp.taper.ratio
  const [flameAcross, flameDown] = camp.taper.flame
  const [valleyW, valleyH, valleyX, valleyY] = plan.valley
  const ground = { left: valleyX, top: valleyY, width: valleyW, height: valleyH }
  const wide = layout === 'wide'
  const grown = reachOf(embers)

  const planted = state.trees.slice(0, 6)
  const places = placesFor(state.trees)
  const shapes = planted.map((tree, i) => {
    const place = places[tree.id]
    return { ...shapeOf(state, tree, place), stand: standOf(layout, i, planted.length, place) }
  })
  const boards = hangSigns(
    shapes.map(({ tree, open, stand }) => ({ name: tree.name, count: open, ...stand.sign })),
    view,
    layout,
  )
  const beasts = Object.values(animalsOf(layout))
  const eyes = EYES[layout].slice(0, lingeringCount(state))
  const keepClear = [
    // Taper himself, without his staff and the end of his log.
    { x: himX + himW * 0.24, y: himFoot - himH, w: himW * 0.5, h: himH * 0.92, is: 'taper' as const },
    ...boards.map((b) => ({ x: b.x - b.width / 2, y: b.y, w: b.width, h: b.size * 2.4, matters: 3, is: 'sign' as const })),
    ...shapes.flatMap(({ place, tasks, stand }) => {
      const spots = camp.places[place].leaves
      return onTheTree(tasks, spots.length).map((_, i) => ({
        x: stand.x + spots[i][0] * stand.w - plan.leaf / 2,
        y: stand.y + spots[i][1] * stand.h,
        w: plan.leaf,
        h: plan.leaf,
      }))
    }),
  ]
  // A phone has fewer things to spare: once the valley is full, the smallest movements in it stand still.
  const full = state.tasks.filter((t) => t.status === 'done').length > 7
  const sky = skyHeight(layout, view)
  const stage = { transform: `scale(${view.scale}) translate(${-view.left}px, ${-view.top}px)`, width: plan.size[0], height: plan.size[1] }
  const under = (x: number, y: number, w: number, h: number) => <span className="v-under" style={{ left: x, top: y, width: w, height: h }} />

  return (
    <div ref={ref} className={`scene camp ${speaking ? 'speaking' : ''} ${low ? 'low' : ''} ${full ? 'v-full' : ''} v-${layout}`}>
      {/* Over the painting, for a window taller than it: it ends in the painting's own top colour. */}
      {view.top < 0 && <div className="v-sky" style={{ height: -view.top * view.scale + 1 }} />}
      {/* The painted ground lies under the earned stars, and everything else in the valley over them. */}
      <div className="v-stage" style={stage}>
        <img className="v-piece" style={ground} src={picture(`valley-${layout}`)} alt="" draggable={false} />
        <img
          className="v-piece v-reach"
          style={
            {
              ...ground,
              '--fx': `${fireX - valleyX}px`,
              '--fy': `${fireY - valleyY}px`,
              '--rx': `${plan.reach[0] * grown}px`,
              '--ry': `${plan.reach[1] * grown}px`,
            } as CSSProperties
          }
          src={picture(`lit-${layout}`)}
          alt=""
          draggable={false}
        />
        <span
          className="v-glow"
          style={{ left: himX + himW * flameAcross, top: himFoot - himH * (1 - flameDown), width: himW * 0.62, height: himW * 0.62 }}
        />
        <span className="v-glow" style={{ left: fireX, top: fireY - fireH * 0.22, width: fireW * 3.6, height: fireW * 2.6 }} />
      </div>

      <div className="v-stars" style={{ height: sky }}>
        <Stars count={Math.min(16 + days * 3, 80)} />
      </div>
      <div className="v-shapes" style={{ height: sky }}>
        <Constellations days={days} />
      </div>

      <div className="v-stage" style={stage}>
        {night !== 'clear' && <Shadow night={night} layout={layout} pose={pose} speaking={speaking} low={low} hidden={view.top} />}
        <div className="v-beacon" style={{ left: BEACON[layout][0], top: BEACON[layout][1], width: BEACON[layout][2] }}>
          <Beacon />
        </div>

        {plan.windows.slice(0, windowsLit(embers)).map(([x, y, w, h], i) => (
          <span key={i} className={`v-window window-lit ${w < 4.5 ? 'v-far' : ''}`} style={{ left: x - w / 2, top: y - h / 2, width: w, height: h }} />
        ))}
        {plan.chimneys.slice(0, Math.min(windowsLit(embers), wide ? 2 : 1)).map(([x, y], i) => (
          <span key={i} className="v-smoke" style={{ left: x, top: y, animationDelay: `${-i * 3.1}s` }} />
        ))}
        <Ripples layout={layout} />
        {wide && <Falls />}

        {/* The soft dark each thing stands in. */}
        {shapes.map(({ tree, stand }) => (
          <Fragment key={tree.id}>{under(stand.mid, stand.foot - stand.w * 0.045, stand.w * 1.12, stand.w * 0.16)}</Fragment>
        ))}
        {under(himX + himW * 0.5, himFoot - himH * 0.07, himW * 1.05, himH * 0.2)}
        {shapes.map((shape, i) => (
          <ValleyTree
            key={shape.tree.id}
            shape={shape}
            layout={layout}
            stand={shape.stand}
            index={i}
            embers={embers}
            onOpen={() => onOpenTree(shape.tree.id)}
          />
        ))}
        <span className="v-band" style={{ top: BAND[layout][0], height: BAND[layout][1] }} />

        <div
          className={`taper sitting pose-${pose}`}
          style={{ left: himX, top: himFoot - himH, width: himW, height: himH, zIndex: Math.round(ON_GROUND + himFoot) }}
          role="img"
          aria-label="The wizard, sitting on a log with a cup of tea"
        >
          {/* All three poses are stacked and cross-fade, so he never blinks out between them. */}
          {POSES.map((name) => (
            <img key={name} className={`v-pose ${name === pose ? 'v-shown' : ''}`} src={picture(`taper-${name}`)} alt="" draggable={false} />
          ))}
          <Flame art="flame-small" x={flameAcross} y={flameDown + 0.065} height={0.125} className="ember" />
          <span className="v-halo v-lamp" style={{ left: `${flameAcross * 100}%`, top: `${flameDown * 100}%`, width: '20%' }} />
          <span className="lantern-target" style={{ left: `${flameAcross * 100}%`, top: `${flameDown * 100}%` }} />
        </div>
        <div className="v-fire" style={{ left: fireX - fireW / 2, top: fireY - fireH, width: fireW, height: fireH, zIndex: Math.round(ON_GROUND + fireY) }}>
          <img src={picture('campfire')} alt="" draggable={false} />
          <span className="v-coals" />
          {FLAMES.map(([art, across, tall], i) => (
            <Flame key={art} art={art} x={0.5 + across} y={0.855} height={tall} className={`fire v-tongue-${i}`} />
          ))}
          <span className="v-halo v-heart" style={{ left: '50%', top: '72%', width: '130%' }} />
          <Sparks x={0.5} y={0.62} count={wide ? 4 : 1} />
        </div>
        <Neighbours
          state={state}
          embers={embers}
          layout={layout}
          view={view}
          height={height}
          keepClear={keepClear}
          arrived={arrived}
          onArrivalsShown={onArrivalsShown}
        />

        {shapes.length > 0 &&
          LOOSE[layout].map(([x, y], i) => (
            <span key={i} className="v-loose" style={{ left: x, top: y, animationDelay: gust(x, plan.size[0], 0.25) }}>
              {[0, 1].map((n) => (
                <img
                  key={n}
                  style={{ left: n * (wide ? 74 : 38), top: n * -31, width: (wide ? 11 : 8) - n * 2, rotate: `${n * 130 + i * 50 + 40}deg` }}
                  src={picture('leaf')}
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
        {shapes.map(({ tree, open, stand }, i) => (
          <Sign
            key={tree.id}
            name={tree.name}
            count={open}
            board={boards[i]}
            press={pressReach(boards[i], 46 / view.scale, beasts)}
            delay={gust(stand.sign.x, plan.size[0], 0.3)}
            onOpen={() => onOpenTree(tree.id)}
          />
        ))}
      </div>

      <div className="v-near" style={{ '--u': `${view.scale}px` } as CSSProperties}>
        <div className="v-shade" style={{ height: `calc(${wide ? 215 : 200} * var(--u))` }} />
        {plan.near.map(([plant, x, w, down, mirrored]) => {
          const name = plant as keyof typeof camp.near
          const left = (x as number) < plan.size[0] / 2
          const inset = left ? (x as number) : plan.size[0] - (x as number) - (w as number)
          return (
            <img
              key={name}
              style={{
                [left ? 'left' : 'right']: `calc(${inset} * var(--u))`,
                bottom: `calc(${-(down as number)} * var(--u))`,
                width: `calc(${w} * var(--u))`,
                scale: mirrored ? '-1 1' : undefined,
                animationDelay: gust(left ? 0 : plan.size[0], plan.size[0]),
              }}
              src={picture(`near-${name}`)}
              alt=""
              draggable={false}
            />
          )
        })}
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
