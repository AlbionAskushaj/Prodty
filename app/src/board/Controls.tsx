import type { Task, Tree } from '../state/types'
import { BackIcon, NotesIcon, SeeAllIcon, ZoomInIcon, ZoomOutIcon } from './icons'
import { LeafButton } from './LeafButton'

interface ControlsProps {
  task: Task
  tree: Tree
  wide: boolean
  /** True while zoomed out as far as seeing it all, wherever the paper has been moved to: the toggle then offers the way back. */
  far: boolean
  onBack: () => void
  onToggle: () => void
  onZoom: (factor: number) => void
  onDone: (taskId: string) => void | Promise<void>
  onDrop: (taskId: string) => void
}

const ZOOM_STEP = 1.35

/**
 * The buttons over the paper. They never scale with it. A wide screen has room for the leaf's name
 * and the zoom buttons; a phone keeps three round buttons and the paper to itself.
 */
export function Controls({ task, tree, wide, far, onBack, onToggle, onZoom, onDone, onDrop }: ControlsProps) {
  const toggleLabel = far ? 'Back to my notes' : 'See it all'
  return (
    <>
      <div className="board-control board-top">
        <button type="button" className="icon-button board-round" onClick={onBack} aria-label={`Back to ${tree.name}`}>
          <BackIcon />
        </button>
        <LeafButton task={task} wide={wide} onDone={onDone} onDrop={onDrop} />
      </div>
      <div className="board-control board-bottom">
        {wide ? (
          <>
            <button type="button" className="pill board-zoom" onClick={() => onZoom(1 / ZOOM_STEP)} aria-label="Zoom out">
              <ZoomOutIcon />
            </button>
            <button type="button" className="pill board-zoom" onClick={() => onZoom(ZOOM_STEP)} aria-label="Zoom in">
              <ZoomInIcon />
            </button>
            <button type="button" className="pill" onClick={onToggle}>
              {toggleLabel}
            </button>
          </>
        ) : (
          <button type="button" className="icon-button board-round" onClick={onToggle} aria-label={toggleLabel}>
            {far ? <NotesIcon /> : <SeeAllIcon />}
          </button>
        )}
      </div>
    </>
  )
}
