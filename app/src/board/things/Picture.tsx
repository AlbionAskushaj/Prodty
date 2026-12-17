import { useEffect, useState } from 'react'
import type { JSX } from 'react'
import { useBoardRef } from '../context'
import { setText } from '../doc'
import { CAPTION_H, FRAME_PAD, holdPicture, peekPictureUrl, pictureUrl } from '../pictures'
import { TextField } from '../TextField'
import type { Thing } from '../types'

type PictureThing = Extract<Thing, { kind: 'picture' }>

/**
 * The address of a stored picture. Undefined while it is being read; null when this device does not
 * have it. One that was on screen a moment ago starts with its address already, so it does not flash.
 */
function usePicture(pictureId: string): [string | null | undefined, () => void] {
  const [url, setUrl] = useState<string | null | undefined>(() => peekPictureUrl(pictureId) ?? undefined)
  useEffect(() => {
    const release = holdPicture(pictureId)
    let live = true
    void pictureUrl(pictureId).then((found) => {
      if (live) setUrl(found)
    })
    return () => {
      live = false
      release()
    }
  }, [pictureId])
  return [url, () => setUrl(null)]
}

/** A photo pinned in a frame of card paper, with a line in Caveat under it. */
export function Picture({ thing, editing }: { thing: PictureThing; editing: boolean }): JSX.Element {
  const board = useBoardRef()
  const [url, lost] = usePicture(thing.pictureId)
  // The frame is the photo's own shape from the start, so the paper does not jump when it fills in.
  const shape = `${thing.w - 2 * FRAME_PAD} / ${Math.max(1, thing.h - 2 * FRAME_PAD - CAPTION_H)}`
  return (
    <div className="picture-frame">
      <div className="picture-photo" style={{ aspectRatio: shape }}>
        {url ? (
          <img src={url} alt={thing.caption || 'A picture pinned to the map'} draggable={false} onError={lost} />
        ) : url === null ? (
          <p className="picture-missing">This picture is not on this device.</p>
        ) : null}
      </div>
      {editing ? (
        <TextField
          className="picture-caption"
          value={thing.caption}
          placeholder="A few words, if you like"
          onChange={(next) => setText(board.current.doc, thing.id, 'caption', next)}
          autoFocus
        />
      ) : (
        <p className="picture-caption">{thing.caption}</p>
      )}
    </div>
  )
}
