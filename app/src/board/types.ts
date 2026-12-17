export interface Point { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }
export type ThingKind = 'writing' | 'card' | 'checklist' | 'picture' | 'link' | 'stroke' | 'string' | 'area' | 'timer'
/** 'plain' is sepia ink, or plain paper for a card. */
export type BoardColor = 'plain' | 'gold' | 'rust' | 'moss'
export interface ThingBase {
  id: string; kind: ThingKind
  x: number; y: number          // top-left, world units
  w: number                     // width at scale 1 (wrap width for text kinds)
  scale: number; turn: number   // turn in degrees
  layer: number; color: BoardColor
  by: string; at: string        // who made it, ISO time
  fallen?: { by: string; at: string }
}
export interface ChecklistItem { id: string; text: string; done: boolean }
export interface StringEnd { thing?: string; x: number; y: number }
export type Thing = ThingBase & (
  | { kind: 'writing'; text: string }
  | { kind: 'card'; text: string }
  | { kind: 'checklist'; title: string; items: ChecklistItem[] }
  | { kind: 'picture'; pictureId: string; h: number; caption: string }
  | { kind: 'link'; url: string; title: string }
  | { kind: 'stroke'; h: number; points: number[] }   // x, y, pressure triples from the thing's corner
  | { kind: 'string'; from: StringEnd; to: StringEnd }
  | { kind: 'area'; h: number; name: string }
  | { kind: 'timer'; minutes: number; endsAt: number | null })
export interface BoardMeta { version: 1; seed: number; sheet: Box; seeded: boolean }
/** The sheet a new board starts with. Its edges sit on multiples of 800, the size of one map cell. */
export const FIRST_SHEET: Box = { x: -1600, y: -1600, w: 4000, h: 3200 }
