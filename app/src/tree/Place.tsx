import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties, ReactNode, WheelEvent } from 'react'
import { FLAMES, PLACES, UNLIT } from './places'
import type { PlaceName } from './places'
import { NOSE, STAG, fit } from './stag'
import type { Light, Size } from './types'
import './place.css'

const WIDE = '(min-width: 700px)'
const STILL = '(prefers-reduced-motion: reduce)'
/** What every place shares: plants close by, and the stag's own runes and leaf clusters. */
const ART = 'art/tree/stag/'
const artOf = (place: PlaceName) => `art/tree/${place}/`
/** A little longer than the fade in place.css, so the old light is gone only once covered. */
const FADE_MS = 2200

const sizeNow = (): Size => (window.matchMedia(WIDE).matches ? 'wide' : 'phone')

/** 700 px and up is wide. */
export function useSize(): Size {
  return useSyncExternalStore((changed) => {
    const query = window.matchMedia(WIDE)
    query.addEventListener('change', changed)
    return () => query.removeEventListener('change', changed)
  }, sizeNow)
}

export type ToScreen = (x: number, y: number) => { x: number; y: number; scale: number }

export interface PlaceProps {
  /** Which of the six trees. */
  place?: PlaceName
  size: Size
  light: Light
  /** You are holding his lantern: his lamp is dark, and so is the light it threw. */
  carried?: boolean
  /** Fixed on the screen, in front of everything: signs, words, the bar. */
  front?: ReactNode
  /** In scene units, among the antlers. */
  children?: ReactNode
  /** Told where scene points are on the screen (client pixels), again after every resize or scroll. */
  onView?: (toScreen: ToScreen) => void
}

/** The lights to draw, oldest first: two while one fades over the other, once its picture is here. */
function useLights(light: Light, size: Size, art: string): Light[] {
  const [lights, setLights] = useState<Light[]>([light])
  const shown = lights[lights.length - 1]
  useEffect(() => {
    if (light === shown) return
    const picture = new Image()
    picture.onload = picture.onerror = () => setLights([shown, light])
    picture.src = `${art}scene-${light}-${size}.webp`
    return () => {
      picture.onload = picture.onerror = null
    }
  }, [light, shown, size, art])
  useEffect(() => {
    if (lights.length < 2) return
    const timer = window.setTimeout(() => setLights([shown]), FADE_MS)
    return () => window.clearTimeout(timer)
  }, [lights, shown])
  return lights
}

/** Near plants: where they sit on the screen, how far they lean with the pointer, top or foot. */
const PLANTS: Record<Size, { name: string; style: CSSProperties; depth: number; top?: boolean }[]> = {
  wide: [
    { name: 'fern-left', style: { left: -120, bottom: -120, width: 340 }, depth: 1 },
    { name: 'fern-right', style: { right: -100, bottom: -130, width: 350 }, depth: 1.3 },
    { name: 'branch-right', style: { right: -115, top: -128, width: 330 }, depth: 0.9, top: true },
    { name: 'clover', style: { left: '74%', bottom: -62, width: 230 }, depth: 1.1 },
  ],
  phone: [
    { name: 'fern-left', style: { left: -62, bottom: -62, width: 140 }, depth: 1 },
    { name: 'fern-right', style: { right: -76, bottom: -50, width: 160 }, depth: 1.3 },
    { name: 'branch-right', style: { right: -66, top: -54, width: 150 }, depth: 0.9, top: true },
  ],
}

/** Small clusters of leaves on the boughs: x, y, which one, width. */
const SPRIGS: Record<Size, [number, number, number, number][]> = {
  wide: [[360, 72, 1, 70], [552, 150, 3, 84], [912, 240, 2, 74], [1380, 404, 1, 64], [1158, 292, 1, 56]],
  phone: [
    [155, 1119, 1, 42], [245, 498, 3, 50], [154, 1360, 1, 40], [60, 410, 2, 38], [325, 645, 1, 40],
  ],
}

const vars = (values: Record<string, string | number>) => values as CSSProperties
const part = (n: number) => n % 1

/** The stag's breath, one slow plume, and the mist. */
function Air({ size }: { size: Size }) {
  const { w, h } = STAG[size]
  const wide = size === 'wide'
  const k = wide ? 1 : 0.5
  const [noseX, noseY] = NOSE[size]
  const mists = wide
    ? [[0.52, 0.66, 0.62, 0.17], [0.02, 0.5, 0.5, 0.13], [0.45, 0.86, 0.7, 0.16]]
    : [[0.52, 0.42, 0.62, 0.094], [0.45, 0.85, 0.7, 0.088]]
  return (
    <>
      {Array.from({ length: wide ? 9 : 6 }, (_, i) => (
        <i
          key={`puff-${i}`}
          className="tp-puff"
          style={{
            left: noseX - 45 * k,
            top: noseY - 27 * k,
            width: 90 * k,
            height: 54 * k,
            animationDelay: `${-i * (wide ? 0.42 : 0.63)}s`,
            ...vars({ '--dx': `${wide ? 245 : 18}px`, '--dy': '-112px', '--wob': `${(i % 2 ? 14 : -14) * k}px` }),
          }}
        />
      ))}
      {mists.map(([x, y, mw, mh], i) => (
        <i
          key={`mist-${i}`}
          className="tp-mist"
          style={{ left: w * x, top: h * y, width: w * mw, height: h * mh, animationDuration: `${29 + i * 9}s`, animationDelay: `${-i * 11}s` }}
        />
      ))}
    </>
  )
}

/** By day: petals where something is in flower, motes of light where there is not. */
const DAY: Record<PlaceName, 'petal' | 'mote'> = { stag: 'petal', turtle: 'petal', library: 'mote', waterfall: 'mote', harbour: 'petal', song: 'petal' }

/** Fireflies at blue hour, petals or motes at dawn. */
function Drift({ place, size, light }: { place: PlaceName; size: Size; light: Light }) {
  const { w, h } = PLACES[place][size]
  const wide = size === 'wide'
  const k = wide ? 1 : 0.5
  if (light === 'night' || DAY[place] === 'mote') {
    const mote = light === 'dawn'
    return Array.from({ length: wide ? 20 : 13 }, (_, i) => {
      const small = (wide ? 0.5 : 0.36) + (i % 3) * 0.18
      return (
        <i
          key={`fly-${i}`}
          className={mote ? 'tp-fly tp-mote' : 'tp-fly'}
          style={{
            left: part(i * 0.618) * w,
            top: h * (wide ? 0.42 : 0.3) + part(i * 0.377) * h * (wide ? 0.56 : 0.68),
            animationDuration: `${13 + (i % 7) * 2}s, ${4 + (i % 5) * 0.7}s`,
            animationDelay: `${-i * 2.3}s, ${-i * 1.1}s`,
            ...vars({ '--dx': `${(i % 2 ? 66 : -66) * k}px`, '--dy': `${(i % 3 ? -44 : 44) * k}px`, '--s': small }),
          }}
        />
      )
    })
  }
  return Array.from({ length: wide ? 14 : 9 }, (_, i) => {
    const fall = 1 / (0.028 + (i % 4) * 0.006)
    return (
      <i
        key={`petal-${i}`}
        className="tp-petal"
        style={{
          left: part(i * 0.618) * w * 0.85,
          animationDuration: `${fall}s`,
          animationDelay: `${-part(i * 0.619) * fall}s`,
          ...vars({ '--fall': `${h * 1.05}px`, '--dx': `${w * 0.2}px`, '--s': wide ? 1 : 0.7 }),
        }}
      />
    )
  })
}

type Four = [number, number, number, number]

/** The library's loose books: where each drifts, and how wide it is. */
const BOOKS: Record<Size, [number, number, number][]> = {
  wide: [[410, 425, 74], [1130, 245, 60], [640, 128, 52], [1185, 480, 66]],
  phone: [[62, 1185, 46], [285, 905, 38], [105, 505, 42]],
}

/** Where water falls, each as left, top, width, height, with mist at the foot. */
const FALLS: Record<Size, Four[]> = {
  wide: [[885, 85, 65, 130], [780, 205, 100, 130], [720, 345, 90, 110], [570, 430, 110, 90], [500, 540, 160, 70], [830, 340, 80, 130], [965, 250, 30, 150]],
  phone: [[182, 1070, 65, 120], [158, 1195, 72, 60], [72, 1280, 80, 100], [236, 1275, 52, 70]],
}
const MIST: Record<Size, Four[]> = {
  wide: [[420, 560, 420, 110], [760, 430, 300, 90], [640, 620, 360, 100]],
  phone: [[20, 1330, 230, 60], [150, 1220, 200, 56]],
}

/** The harp's strings, from the arm at the top to the root at the foot. */
const WIDE_STRINGS: Four[] = [
  [464, 387, 398, 602], [499, 371, 410, 632], [533, 353, 436, 662], [563, 342, 466, 658], [596, 330, 500, 642],
  [627, 317, 532, 622], [657, 303, 564, 606], [684, 294, 592, 586], [711, 290, 620, 558],
]
const onPhone = (x: number, y: number) => [91 + (x - 369) * 0.403, 1506 + (y - 590) * 0.44]
const STRINGS: Record<Size, Four[]> = {
  wide: WIDE_STRINGS,
  phone: WIDE_STRINGS.map(([a, b, c, d]) => [...onPhone(a, b), ...onPhone(c, d)] as Four),
}

/** The sky whale's home, over the sky painted behind it. */
const WHALE: Record<Size, Four> = { wide: [1128, 44, 210, 93], phone: [31, 71, 102, 48] }

/**
 * The one quiet living thing of each place. The stag's is his breath and runes, and the turtle's is the
 * whole place riding the swell (in place.css), so neither has anything here.
 */
function Life({ place, size, lights, shown }: { place: PlaceName; size: Size; lights: Light[]; shown: Light }) {
  const art = artOf(place)
  const arrive = (l: Light) => (lights.length > 1 && l === shown ? ' tp-arrive' : '')
  if (place === 'library') {
    return BOOKS[size].map(([x, y, width], i) => (
      <i key={i} className="tp-book" style={{ left: x, top: y, width, animationDuration: `${19 + i * 4}s`, animationDelay: `${-i * 7}s` }}>
        {lights.map((l) => (
          <img key={l} className={arrive(l).trim()} style={{ animationDelay: `${-i * 0.9}s` }} src={`${art}book-${l}.webp`} alt="" draggable={false} />
        ))}
      </i>
    ))
  }
  if (place === 'harbour') {
    const [left, top, width, height] = WHALE[size]
    return lights.map((l) => (
      <div key={l} className={`tp-layer${arrive(l)}`}>
        <img className="tp-whale" style={{ left, top, width, height }} src={`${art}whale-${l}-${size}.webp`} alt="" draggable={false} />
      </div>
    ))
  }
  if (place === 'waterfall') {
    const falls = FALLS[size]
    return (
      <>
        {Array.from({ length: size === 'wide' ? 22 : 13 }, (_, i) => {
          const [x, y, w, h] = falls[i % falls.length]
          const long = h * 0.34
          return (
            <i
              key={i}
              className="tp-streak"
              style={{
                left: x + part(i * 0.618) * w,
                top: y,
                height: long,
                animationDuration: `${1.5 + (i % 4) * 0.25}s`,
                animationDelay: `${-i * 0.37}s`,
                ...vars({ '--fall': `${h - long}px` }),
              }}
            />
          )
        })}
        {MIST[size].map(([x, y, w, h], i) => (
          <i key={`mist-${i}`} className="tp-mist" style={{ left: x, top: y, width: w, height: h, animationDuration: `${15 + i * 6}s`, animationDelay: `${-i * 7}s` }} />
        ))}
      </>
    )
  }
  if (place === 'song') {
    return STRINGS[size].map(([x, y, footX, footY], i) => (
      <i
        key={i}
        className="tp-string"
        style={{
          left: x,
          top: y,
          height: Math.hypot(footX - x, footY - y),
          rotate: `${(Math.atan2(x - footX, footY - y) * 180) / Math.PI}deg`,
          animationDelay: `${i * 0.7 - 6.3}s`,
        }}
      />
    ))
  }
  return null
}

/** How much of the foot is held back while the turtle's place rides the swell, in scene units. */
const SWELL = 6

export function Place({ place = 'stag', size, light, carried, front, children, onView }: PlaceProps) {
  const root = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  const fromFoot = useRef(0)
  const told = useRef(onView)
  const [box, setBox] = useState<{ w: number; h: number } | null>(null)
  const art = artOf(place)
  const lights = useLights(light, size, art)
  const shown = lights[lights.length - 1]
  const scene = PLACES[place][size]
  const stag = place === 'stag'
  const height = scene.h - (place === 'turtle' ? SWELL : 0)
  const { scale, left, top } = fit(size, box?.w ?? window.innerWidth, box?.h ?? window.innerHeight, scene)

  /** Lets the near plants follow the scroll, and tells the caller where things are now. */
  const settle = useRef(() => {})
  useLayoutEffect(() => {
    told.current = onView
    settle.current = () => {
      const scroller = view.current
      const stage = world.current
      if (!scroller || !stage) return
      const beyond = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop
      fromFoot.current = beyond
      root.current?.style.setProperty('--sc', String(size === 'phone' ? -beyond : 0))
      // A soft edge says there is more of the place that way.
      const aside = scroller.scrollWidth - scroller.clientWidth
      const more = aside > scroller.clientWidth * 0.15
      root.current?.toggleAttribute('data-more-left', more && scroller.scrollLeft > 4)
      root.current?.toggleAttribute('data-more-right', more && scroller.scrollLeft < aside - 4)
      told.current?.((x, y) => {
        const at = stage.getBoundingClientRect()
        const drawn = at.width / scene.w
        return { x: at.left + x * drawn, y: at.top + y * drawn, scale: drawn }
      })
    }
  })

  useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    const measure = () => setBox({ w: element.clientWidth, h: element.clientHeight })
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(element)
    return () => watch.disconnect()
  }, [])

  useLayoutEffect(() => {
    fromFoot.current = 0
  }, [size, place])

  // Centred on a wide screen; on a phone as far from the foot as it was, so it opens at the foot.
  useLayoutEffect(() => {
    const scroller = view.current
    if (!scroller || !box) return
    scroller.scrollLeft = left
    scroller.scrollTop = size === 'phone' ? top - fromFoot.current : top
    settle.current()
  }, [box, size, left, top])

  // The near plants lean a little away from the pointer.
  useEffect(() => {
    if (size !== 'wide' || window.matchMedia(STILL).matches) return
    const lean = (event: PointerEvent) => {
      root.current?.style.setProperty('--px', String(event.clientX / window.innerWidth - 0.5))
      root.current?.style.setProperty('--py', String(event.clientY / window.innerHeight - 0.5))
    }
    window.addEventListener('pointermove', lean)
    return () => window.removeEventListener('pointermove', lean)
  }, [size])

  /** On a wide layout the mouse wheel moves the view sideways, where the place is wider than the window. */
  const wheel = (event: WheelEvent<HTMLDivElement>) => {
    if (size !== 'wide' || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
    event.currentTarget.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : 1)
  }

  const [flameX, flameY] = FLAMES[place][size]
  const glow = size === 'wide' ? 156 : 85
  const [darkX, darkY, darkWidth, darkHeight] = UNLIT[place][size]
  const lit = (key: Light) => (lights.length > 1 && key === shown ? ' tp-arrive' : '')

  return (
    <div ref={root} className="tree-place" data-place={place} data-size={size} data-light={shown} data-carried={carried || undefined}>
      <div ref={view} className="tp-view" onScroll={() => settle.current()} onWheel={wheel}>
        <div className="tp-size" style={{ width: scene.w * scale, height: height * scale }}>
          <div ref={world} className="tp-world" style={{ width: scene.w, height: scene.h, transform: `scale(${scale})`, ...vars({ '--swell': `${-SWELL * scale}px` }) }}>
            {lights.map((l) => (
              <img key={l} className={`tp-scene${lit(l)}`} src={`${art}scene-${l}-${size}.webp`} alt="" draggable={false} />
            ))}
            {stag && (
              <>
                {lights.map((l) => (
                  <div key={l} className={`tp-layer${lit(l)}`}>
                    <img className="tp-scene tp-runes" src={`${ART}runes-${l}-${size}.webp`} alt="" draggable={false} />
                  </div>
                ))}
              </>
            )}
            {/* His lamp gone dark, there and waiting, so that taking it only has to let it show. */}
            <div className="tp-layer tp-dark">
              {lights.map((l) => (
                <img key={l} className={`tp-unlit${lit(l)}`} style={{ left: darkX, top: darkY, width: darkWidth, height: darkHeight }} src={`${art}unlit-${l}-${size}.webp`} alt="" draggable={false} />
              ))}
            </div>
            {stag && (
              <>
                <Air size={size} />
                {lights.map((l) => (
                  <div key={l} className={`tp-layer${lit(l)}`}>
                    {SPRIGS[size].map(([x, y, n, width], i) => (
                      <img key={i} className="tp-sprig" style={{ left: x, top: y, width }} src={`${ART}sprig-${n}-${l}.webp`} alt="" draggable={false} />
                    ))}
                  </div>
                ))}
              </>
            )}
            <Life place={place} size={size} lights={lights} shown={shown} />
            <div className="tp-own">
              <i className="tp-flame" style={{ left: flameX - glow / 2, top: flameY - glow / 2, width: glow, height: glow }} />
            </div>
            <span className="lantern-target" style={{ left: flameX, top: flameY }} />
            <div className="tp-things">{children}</div>
            <div className="tp-drift">
              <Drift place={place} size={size} light={shown} />
            </div>
          </div>
        </div>
      </div>
      <div className="tp-plants" aria-hidden="true">
        {lights.map((l) =>
          PLANTS[size].map((plant) => (
            <img
              key={`${plant.name}-${l}`}
              className={`tp-plant${plant.top ? ' tp-top' : ''}${lit(l)}`}
              style={{ ...plant.style, ...vars({ '--depth': plant.depth }), animationDelay: lights.length > 1 ? undefined : `${-plant.depth * 4}s` }}
              src={`${ART}plant-${plant.name}-${l}.webp`}
              alt=""
              draggable={false}
            />
          )),
        )}
      </div>
      <i className="tp-more tp-more-left" aria-hidden="true" />
      <i className="tp-more tp-more-right" aria-hidden="true" />
      {front}
    </div>
  )
}
