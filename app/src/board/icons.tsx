// The board's small drawn icons, in the same hand as the app's own.

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" {...stroke} aria-hidden="true">
      <path d="M20 12H5M11 6l-6 6 6 6" />
    </svg>
  )
}

export function TickIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" {...stroke} strokeWidth={2.4} aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  )
}

export function ZoomInIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export function ZoomOutIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} aria-hidden="true">
      <path d="M5 12h14" />
    </svg>
  )
}

/** A small compass rose: the whole map. */
export function SeeAllIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" {...stroke} strokeWidth={1.6} aria-hidden="true">
      <circle cx="12" cy="12" r="9" strokeDasharray="1.5 2.6" />
      <path d="M12 3.5l2 6.5 6.5 2-6.5 2-2 6.5-2-6.5-6.5-2 6.5-2z" fill="currentColor" fillOpacity="0.2" />
    </svg>
  )
}

/** A pin in the paper: back to your notes. */
export function NotesIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" {...stroke} strokeWidth={1.8} aria-hidden="true">
      <rect x="5" y="7" width="14" height="13" rx="1" transform="rotate(-4 12 13)" />
      <circle cx="12" cy="6.5" r="2.4" fill="currentColor" />
      <path d="M8.5 12.5h7M8.5 16h5" />
    </svg>
  )
}

/** A quill: writing on the paper. */
export function WriteIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} strokeWidth={1.7} aria-hidden="true">
      <path d="M19.5 4.5c-6 1-10 5.5-12 12.5l1.5.5c1.5-2 3.5-3.5 6-4-1 0-2-.3-2.5-1 3-.5 5.5-3.5 7-8z" />
      <path d="M4 20.5c1.5-.6 3-.6 4.5 0s3 .6 4.5 0" />
    </svg>
  )
}

/** A pinned card. */
export function CardIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} strokeWidth={1.7} aria-hidden="true">
      <rect x="4.5" y="6.5" width="15" height="13" rx="1" transform="rotate(-3 12 13)" />
      <circle cx="12" cy="6.5" r="2.2" fill="currentColor" />
    </svg>
  )
}

/** A ticked box and a line. */
export function ChecklistIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} strokeWidth={1.7} aria-hidden="true">
      <rect x="3.5" y="4.5" width="6" height="6" rx="1" />
      <path d="M4.8 7.6l1.5 1.5 2.6-3" />
      <rect x="3.5" y="13.5" width="6" height="6" rx="1" />
      <path d="M13 7.5h7.5M13 16.5h7.5" />
    </svg>
  )
}

/** A small photo with a sun and a hill. */
export function PictureIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} strokeWidth={1.7} aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
      <circle cx="9" cy="9.5" r="1.6" />
      <path d="M4 17.5l5-4.5 3.5 3 3-2.5 4.5 4" />
    </svg>
  )
}

/** Two links of a chain. */
export function LinkIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} strokeWidth={1.7} aria-hidden="true">
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" />
    </svg>
  )
}

/** A dip pen's nib and a curl of ink. */
export function PenIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} strokeWidth={1.7} aria-hidden="true">
      <path d="M14.5 3.5l6 6-8.5 8.5-4.5 1 1-4.5z" />
      <path d="M12 9.5l2.5 2.5" />
      <path d="M3.5 20.5c1-2 3-2.5 4-1.5" />
    </svg>
  )
}

/** A dashed route between two pins. */
export function StringIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} strokeWidth={1.7} aria-hidden="true">
      <circle cx="5" cy="17.5" r="2" fill="currentColor" />
      <circle cx="19" cy="6.5" r="2" fill="currentColor" />
      <path d="M6.5 16c3-1 3.5-6 6-7.5s3-1.2 5-1.5" strokeDasharray="2.6 2.4" />
    </svg>
  )
}

/** A kettle: the Timer tool. */
export function KettleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} strokeWidth={1.7} aria-hidden="true">
      <path d="M6 19c-1.5-4-1-8 6-8.5 7 .5 7.5 4.5 6 8.5z" />
      <path d="M6.5 15c-2-.5-3-3-4-5M17.5 13c3-.5 3.5 4 .5 4.5M10 7c1-1 3-1 4 0" />
    </svg>
  )
}

/** A loop drawn round a stretch of the map, with a name across it. */
export function AreaIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} strokeWidth={1.6} aria-hidden="true">
      <path d="M5 8c2-3.5 12-4 14.5-.5s1 10-6.5 11S2.5 16 3.5 12" strokeDasharray="2.4 2.2" />
      <path d="M8 11.5h8" />
    </svg>
  )
}

/** Add something: the tools fan out. */
export function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" {...stroke} strokeWidth={2.4} aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

/** A hooked arrow back. */
export function UndoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} strokeWidth={1.9} aria-hidden="true">
      <path d="M9 7L4.5 11 9 15" />
      <path d="M4.5 11h9.5a5 5 0 0 1 0 10h-3" />
    </svg>
  )
}

/** A hooked arrow forward. */
export function RedoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} strokeWidth={1.9} aria-hidden="true">
      <path d="M15 7l4.5 4L15 15" />
      <path d="M19.5 11H10a5 5 0 0 0 0 10h3" />
    </svg>
  )
}

/** Two cards, the front one whole. */
export function ToFrontIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} strokeWidth={1.7} aria-hidden="true">
      <path d="M8.5 4.5h11v11" strokeDasharray="2 2.4" />
      <rect x="4.5" y="8.5" width="11" height="11" rx="1" fill="currentColor" fillOpacity="0.25" />
    </svg>
  )
}

/** Two cards, the back one showing only its edges. */
export function ToBackIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} strokeWidth={1.7} aria-hidden="true">
      <rect x="4.5" y="8.5" width="11" height="11" rx="1" />
      <path d="M8.5 8.5v-4h11v11h-4" fill="currentColor" fillOpacity="0.25" />
    </svg>
  )
}

/** A leaf coming down. */
export function FallIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} strokeWidth={1.7} aria-hidden="true">
      <path d="M6 15c0-5.5 4-9.5 12-11-1 7.5-5 11.5-10.5 11.5z" fill="currentColor" fillOpacity="0.2" />
      <path d="M6 15l6.5-6.5" />
      <path d="M4 19.5c1.2.6 2.4.6 3.6 0s2.4-.6 3.6 0" />
    </svg>
  )
}

/** A small cross, to put something away. */
export function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} strokeWidth={2} aria-hidden="true">
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
    </svg>
  )
}

/** The turn handle's mark: an arc with its arrow. */
export function TurnIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" {...stroke} strokeWidth={2.4} aria-hidden="true">
      <path d="M18 12a6 6 0 1 1-2-4.5" />
      <path d="M16.5 3.5v4.5H12" />
    </svg>
  )
}

/** A compass rose, for the small map's corner. */
export function CompassIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" {...stroke} strokeWidth={1.5} aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 4.5l2.2 7.5L12 19.5 9.8 12z" fill="currentColor" fillOpacity="0.25" />
      <path d="M4.5 12H19.5" />
    </svg>
  )
}

/** Things in tidy rows. */
export function TidyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" {...stroke} strokeWidth={1.7} aria-hidden="true">
      <rect x="3.5" y="4.5" width="7" height="6" rx="1" />
      <rect x="13.5" y="4.5" width="7" height="6" rx="1" />
      <rect x="3.5" y="13.5" width="7" height="6" rx="1" />
      <rect x="13.5" y="13.5" width="7" height="6" rx="1" />
    </svg>
  )
}
