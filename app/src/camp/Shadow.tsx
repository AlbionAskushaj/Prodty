import { useState } from 'react'
import type { CSSProperties } from 'react'
import data from '../data/night.json'
import type { LayoutName } from './light'
import './shadow.css'

/**
 * A strange night: mist stands behind the hills and Taper's shadow falls on it, hill-sized, with his flame a faint glow
 * in its lantern. On a visitor's night a smaller one sits beside it, holding a cup. It is drawn in the valley's scene
 * units, right over the painted ground and under everything else, and its pictures are only asked for when it is drawn.
 */
export interface ShadowProps {
  night: 'shadow' | 'visitor'
  layout: LayoutName
  /** How Taper himself is sitting. His shadow follows a beat late. */
  pose: 'resting' | 'sipping' | 'speaking'
  speaking: boolean
  /** The flame burns low: so does the one in the shadow. */
  low: boolean
  /** How much of the sky is cut off at the top of the window, in scene units: they stand about half that much lower. */
  hidden: number
}

const POSES = ['resting', 'sipping', 'speaking'] as const

interface Piece {
  src: string
  x: number
  y: number
  w: number
  h: number
}

/** When the mist began to rise. Step into a tree and back, and it is as far up as it would have been. */
let began: number | null = null

const picture = (src: string) => `art/night/${src}.webp`

export function Shadow({ night, layout, pose, speaking, low, hidden }: ShadowProps) {
  const [since] = useState(() => performance.now() - (began ??= performance.now()))
  const plan = data[layout]
  const { box, flame, foot } = plan
  const put = (p: Piece): CSSProperties => ({ left: p.x - box.x, top: p.y - box.y, width: p.w, height: p.h })
  const mask = `url(${picture(plan.mask)})`

  return (
    <div
      className={`n-night n-${layout} n-is-${pose} ${speaking ? 'n-talking' : ''} ${low ? 'n-low' : ''}`}
      style={{ left: box.x, top: box.y, width: box.w, height: box.h, WebkitMaskImage: mask, maskImage: mask, '--since': `${Math.round(since)}ms`, '--drop': `${Math.min(Math.max(hidden * 0.45, 0), 130).toFixed(0)}px` } as CSSProperties}
      aria-hidden="true"
    >
      <img className="n-mist" style={put(plan.mist)} src={picture(plan.mist.src)} alt="" draggable={false} />
      <div className="n-tremble" style={{ transformOrigin: `${foot.x - box.x}px ${foot.y - box.y}px` }}>
        <div className="n-giant" style={{ transformOrigin: `${foot.x - box.x}px ${foot.y - box.y}px` }}>
          {POSES.map((name) => (
            <img
              key={name}
              className={`n-pose ${name === pose ? 'n-shown' : ''}`}
              style={put(plan.giant[name])}
              src={picture(plan.giant[name].src)}
              alt=""
              draggable={false}
            />
          ))}
          <span className="n-flame" style={{ left: flame.x - box.x, top: flame.y - box.y, width: flame.r * 2 }} />
        </div>
        {night === 'visitor' && (
          <img className="n-visitor" style={put(plan.visitor)} src={picture(plan.visitor.src)} alt="" draggable={false} />
        )}
      </div>
    </div>
  )
}
