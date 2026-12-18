import { memo } from 'react'
import type { JSX, RefObject } from 'react'
import { LANTERN, POOLS, TAPER_H, TAPER_W } from './useTaper'

interface BoardTaperProps {
  pools: RefObject<HTMLDivElement | null>
  body: RefObject<HTMLDivElement | null>
  /** Where his scrap is put while it lies on the paper beside him. */
  slot(el: HTMLDivElement | null): void
}

/**
 * Taper on the board, with his lantern. Two flat pools of lighter paper lie round it, over the map and
 * under the things; he stands above every thing and never catches a press. He is placed by transform from
 * outside, so nothing here changes as he moves or as the camera does.
 */
export const BoardTaper = memo(function BoardTaper({ pools, body, slot }: BoardTaperProps): JSX.Element {
  return (
    <>
      <div className="taper-pools" ref={pools} aria-hidden="true">
        {POOLS.map((r) => (
          <i key={r} style={{ left: LANTERN.x - r, top: LANTERN.y - r, width: r * 2, height: r * 2 }} />
        ))}
      </div>
      <div className="taper" ref={body} style={{ width: TAPER_W, height: TAPER_H }}>
        <img className="taper-sprite" src="art/taper-idle.webp" alt="" draggable={false} />
        {/* Where a flying ember lands: the flame in his lantern. */}
        <span className="lantern-target" style={{ left: '60%', top: '17%' }} />
        <div className="taper-say" ref={slot} style={{ top: LANTERN.y - 10 }} />
      </div>
    </>
  )
})
