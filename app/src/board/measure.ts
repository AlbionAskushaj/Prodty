import type { Thing } from './types'

export interface Size { w: number; h: number }
export interface SizeBook { get(id: string): Size | undefined; set(id: string, size: Size): void }

/** Sizes read off the screen, kept by thing id. */
export function createSizeBook(): SizeBook {
  const sizes = new Map<string, Size>()
  return {
    get: id => sizes.get(id),
    set: (id, size) => { sizes.set(id, { w: size.w, h: size.h }) },
  }
}

const textHeight = (text: string) => Math.max(60, Math.ceil(text.length / 40) * 28)

/** A guess for a thing nobody has seen on screen yet. */
export function estimateSize(thing: Thing): Size {
  switch (thing.kind) {
    case 'writing':
    case 'card': return { w: thing.w, h: textHeight(thing.text) }
    case 'checklist': return { w: thing.w, h: 60 + 34 * thing.items.length }
    case 'picture':
    case 'stroke':
    case 'area': return { w: thing.w, h: thing.h }
    case 'link': return { w: 240, h: 120 }
    case 'timer': return { w: 140, h: 170 }
    case 'string': return { w: 0, h: 0 }
  }
}
