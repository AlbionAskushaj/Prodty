import art from '../data/art.json'
import { FallIcon } from '../board/icons'
import { readSummary } from '../board/storage'
import { FLAT_EMBERS } from '../state/store'
import type { Task, Tree } from '../state/types'
import { EmberIcon } from './Icons'
import { ANCHORS, TASK_ANCHORS, TASK_SLOTS, TreeItem, TreeSprite, standing } from './TreeSprite'

interface TreeViewProps {
  tree: Tree
  /** Open tasks and those finished today, oldest first. */
  tasks: Task[]
  /** Finished and let-go tasks, the most recently closed first. */
  closed: Task[]
  onBack: () => void
  onOpenLeaf: (taskId: string) => void
}

function isFresh(iso: string | undefined): boolean {
  return !!iso && Date.now() - Date.parse(iso) < 2500
}

/** The board's checklist progress, read when the tree shows. Nothing is said until a list has a line. */
function Progress({ task }: { task: Task }) {
  const summary = task.boardId ? readSummary(task.boardId) : null
  if (!summary || summary.total <= 0) return null
  return <span className="tag-progress">{`${summary.done} of ${summary.total}`}</span>
}

export function TreeView({ tree, tasks, closed, onBack, onOpenLeaf }: TreeViewProps) {
  const onTree = tasks.slice(0, TASK_SLOTS)
  const overflow = tasks.slice(TASK_SLOTS).filter((t) => t.status === 'open')

  return (
    <div className="tree-view">
      <header className="tree-header">
        <button type="button" className="icon-button" onClick={onBack} aria-label="Back to the forest">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 12H5M11 6l-6 6 6 6" />
          </svg>
        </button>
        <h1>{tree.name}</h1>
        <div className="rule" aria-hidden="true">
          <i />
        </div>
      </header>

      <div className="scene-fit">
        <div className="scene">
          <TreeSprite footX={525} footY={1140} width={790}>
            {ANCHORS.map((_, slot) => {
              const task = onTree[TASK_ANCHORS.indexOf(slot)]
              if (!task) return <TreeItem key={slot} anchor={slot} size={0.15} kind="leaf" color={tree.color} />
              const done = task.status === 'done'
              return (
                <TreeItem
                  key={task.id}
                  taskId={task.id}
                  anchor={slot}
                  size={0.2}
                  exact
                  kind={done ? 'blossom' : 'leaf'}
                  color={tree.color}
                  fresh={done ? isFresh(task.closedAt) : isFresh(task.createdAt)}
                >
                  {done ? (
                    <>
                      <button type="button" className="blossom-press" aria-label={`${task.title}, finished`} onClick={() => onOpenLeaf(task.id)} />
                      {isFresh(task.closedAt) && (
                        <span className="ember-rise">
                          <EmberIcon size={18} /> +{FLAT_EMBERS}
                        </span>
                      )}
                    </>
                  ) : (
                    <button type="button" className="leaf-tag" onClick={() => onOpenLeaf(task.id)}>
                      {task.title}
                      {task.due && <span className="tag-due">{task.due}</span>}
                      <Progress task={task} />
                    </button>
                  )}
                </TreeItem>
              )
            })}
          </TreeSprite>
          <div className="piece taper" style={{ ...standing(art['taper-idle'], 140, 1168, 200), zIndex: 2000 }}>
            <img className="sprite" src="art/taper-idle.webp" alt="" draggable={false} />
            {/* Where a flying ember lands: the flame in his lantern. */}
            <span className="lantern-target" style={{ left: '60%', top: '17%' }} />
          </div>
        </div>
      </div>

      {overflow.length > 0 && (
        <div className="overflow">
          <p>{overflow.length} more on this tree</p>
          {overflow.map((task) => (
            <button key={task.id} type="button" className="leaf-tag" onClick={() => onOpenLeaf(task.id)}>
              {task.title}
              <Progress task={task} />
            </button>
          ))}
        </div>
      )}

      {tasks.length === 0 && <p className="hint">Nothing on this tree yet. Tell the wizard what belongs here.</p>}

      {closed.length > 0 && (
        <details className="old-boards">
          <summary>
            <svg className="old-chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
            Finished and let go
          </summary>
          <ul>
            {closed.map((task) => (
              <li key={task.id}>
                <button type="button" onClick={() => onOpenLeaf(task.id)}>
                  {task.status === 'done' ? <img className="old-mark" src="art/blossom.webp" alt="" draggable={false} /> : <span className="old-mark"><FallIcon /></span>}
                  <span>{task.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

    </div>
  )
}
