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
