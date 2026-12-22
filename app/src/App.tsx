import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { brain } from './brain'
import { askedNight, nightNumber, tonight } from './camp/night'
import { Valley, windowsLit } from './camp/Valley'
import { Dialogue } from './components/Dialogue'
import { BrassSound, SignBoard } from './components/Icons'
import { InputBar } from './components/InputBar'
import { Constellations, Stars } from './components/Night'
import { TreeView } from './components/TreeView'
import { Board } from './board/Board'
import { flyEmber } from './lib/ember'
import { chime, setSoundEnabled, startMusic, swell } from './lib/sound'
import { applyActions, closedTasks, cupSetOut, daysLit, daysQuiet, ensureBoard, loadState, logEvent, resetAll, saveState, visibleTasks, wokenAt } from './state/store'
import type { AppState } from './state/types'
import './chrome.css'

interface Speech {
  text: string
  turn: number
  choices?: string[]
}

const QUIET_DAYS = 3

const ARRIVALS = [
  'And look. A window has lit in a cottage across the valley. Someone has seen us.',
  'Another cottage over the water has lit its window. Word gets round, it seems.',
  'There, a third window, in the little cottage on the far side. Somebody has decided it is worth staying up.',
  'One more cottage window, lit across the valley. I take that as a compliment.',
  'A cottage across the way has a light in the window now. Soup, I expect. I am very hopeful.',
  'The last cottage window across the valley has lit. This is starting to look like a place.',
]

function pick(lines: string[]): string {
  return lines[Math.floor(Math.random() * lines.length)]
}

function greeting(state: AppState, cupIsTaken: boolean): string {
  if (state.phase === 'asleep') return ''
  if (state.phase === 'naming') return 'Oh. Hello. It has been dark here a long while. What shall I answer to?'
  const open = state.tasks.filter((t) => t.status === 'open').length
  // Once on a visitor's night. He does not explain it.
  if (cupIsTaken) return 'Welcome back. Sit anywhere but there. That cup is spoken for.'
  if (state.trees.length === 0) return 'Now then. What is on your mind? Tell me all of it, in any order.'
  if (open > 0 && daysQuiet() >= QUIET_DAYS) return 'The ember has not been fed in a while. No matter. One small thing would warm it.'
  if (open === 0) return 'The camp is quiet tonight. Tell me what is on your mind, or simply sit a while.'
  return open === 1 ? 'Welcome back. Sit. One leaf is waiting, and it is in no hurry.' : `Welcome back. Sit. ${open} leaves are waiting, and none of them are in a hurry.`
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
}

// Opening the app with ?reset or #reset starts over from the unlit lantern.
if (new URLSearchParams(location.search).has('reset') || location.hash === '#reset') {
  resetAll()
  history.replaceState(null, '', location.pathname)
}

export default function App() {
  const [state, setState] = useState<AppState>(loadState)
  // What the camp shows. It trails the real count while an ember is still on its way to the lantern.
  const [shownEmbers, setShownEmbers] = useState(state.embers)
  const [openTree, setOpenTree] = useState<string | null>(null)
  // Looked up again whenever the camp comes back into view, so a page left open overnight finds the new night.
  const night = useMemo(() => tonight(new Date(), wokenAt(), location), [openTree, shownEmbers, state.phase])
  const [speech, setSpeech] = useState<Speech>(() => ({ text: greeting(state, night === 'visitor' && !cupSetOut(nightNumber(new Date()))), turn: 0 }))
  // The task whose board is showing. It sits over the tree, which stays open beneath it.
  const [openBoard, setOpenBoardState] = useState<string | null>(null)
  const openBoardRef = useRef(openBoard)
  const setOpenBoard = (taskId: string | null) => {
    openBoardRef.current = taskId
    setOpenBoardState(taskId)
  }
  const [thinking, setThinking] = useState(false)
  const [typing, setTyping] = useState(false)
  const [fed, setFed] = useState(0)
  // Tasks whose ember has landed but the camp has not shown yet. The camp is away while a tree or a board
  // is open, so they wait here until it is next seen.
  const [arrived, setArrived] = useState<string[]>([])
  const arrivalsShown = useCallback(() => setArrived([]), [])
  // Set when the stand-in had to answer instead of Claude, with the reason, so it is never a silent downgrade.
  const [fault, setFault] = useState<string | null>(null)
  const stateRef = useRef(state)
  stateRef.current = state
  const appRef = useRef<HTMLElement>(null)

  useEffect(() => saveState(state), [state])
  useEffect(() => setSoundEnabled(state.soundOn), [state.soundOn])
  useEffect(() => logEvent('app_opened'), [])
  useEffect(() => {
    const number = nightNumber(new Date())
    // A night asked for in the address leaves no trace.
    if (night === 'visitor' && !askedNight(location) && !cupSetOut(number)) logEvent('cup_set_out', { night: number })
  }, [night])

  const tree = state.trees.find((t) => t.id === openTree)
  const asleep = state.phase === 'asleep'
  // Counted once per visit and again whenever an ember lands.
  const days = useMemo(() => daysLit(), [shownEmbers])
  const low = useMemo(() => daysQuiet() >= QUIET_DAYS, [shownEmbers])

  const say = useCallback((text: string, choices?: string[]) => {
    setSpeech((previous) => ({ text, choices, turn: previous.turn + 1 }))
  }, [])

  /**
   * Something was finished: send an ember from each blossom to the lantern, and only when it lands
   * let the count rise and the light reach further.
   */
  async function celebrate(taskIds: string[], gained: number, line: string) {
    chime()
    await nextFrame()
    const app = appRef.current
    if (app) await Promise.all(taskIds.map((id, i) => flyEmber(app, id, i * 160)))
    // Only what has landed: another ember may still be on its way, and whoever comes with it waits for it.
    const before = shownEmbersRef.current
    const now = Math.min(before + gained, stateRef.current.embers)
    shownEmbersRef.current = now
    setShownEmbers(now)
    setFed((n) => n + 1)
    setArrived((waiting) => [...waiting, ...taskIds])
    swell()
    const arrived = windowsLit(now) - windowsLit(before)
    say(arrived > 0 ? `${line} ${ARRIVALS[Math.min(windowsLit(now), ARRIVALS.length) - 1]}` : line)
  }
  const shownEmbersRef = useRef(shownEmbers)
  shownEmbersRef.current = shownEmbers

  function wake() {
    startMusic()
    setState((s) => ({ ...s, phase: 'naming' }))
    say('Oh. Hello. It has been dark here a long while. What shall I answer to?')
    logEvent('wizard_woken')
  }

  async function send(text: string) {
    startMusic()
    const current = stateRef.current

    if (current.phase === 'naming') {
      const name = text.replace(/[.!?]+$/, '').trim().slice(0, 24)
      setState((s) => ({ ...s, phase: 'ready', wizardName: name }))
      say(`${name}. A fine name. I have been called worse, and once, much grander. Now, what is on your mind? Tell me all of it, in any order.`)
      logEvent('wizard_named')
      return
    }

    setThinking(true)
    logEvent('message', { length: text.length })
    try {
      const reply = await brain.interpret(text, current)
      logEvent('reply', { via: reply.via ?? 'unknown', fault: reply.fault ?? null, actions: reply.actions.length })
      if (reply.via === 'claude') setFault(null)
      else if (reply.fault) setFault(reply.fault)
      const open = new Set(stateRef.current.tasks.filter((t) => t.status === 'open').map((t) => t.id))
      const applied = applyActions(stateRef.current, reply.actions)
      setState({ ...applied.state, pending: reply.pending === undefined ? applied.state.pending : reply.pending })
      // New things land in the camp, so step back out of a tree to show them arriving. Not from a board, though.
      if (!openBoardRef.current && reply.actions.some((a) => a.type === 'plant_tree' || a.type === 'add_task')) setOpenTree(null)
      const finished = reply.actions.flatMap((a) => (a.type === 'complete_task' && open.has(a.taskId) ? [a.taskId] : []))
      if (applied.embersGained > 0 && finished.length > 0) {
        setThinking(false)
        await celebrate([...new Set(finished)], applied.embersGained, reply.speech)
      } else {
        say(reply.speech, reply.choices)
      }
    } catch {
      say('Something slipped away from me just then. Tell me again, if you would.')
    } finally {
      setThinking(false)
    }
  }

  // Tapping a leaf is plain code: no thinking needed, and it works offline. Resolves once the ember lands.
  function finishTask(taskId: string, done: boolean): Promise<void> {
    const applied = applyActions(stateRef.current, [{ type: done ? 'complete_task' : 'drop_task', taskId }])
    setState({ ...applied.state, pending: null })
    if (done) {
      return celebrate([taskId], applied.embersGained, pick(['Well done. The ember liked that one.', 'There it goes. One less thing to carry, and a little more light.', 'Finished. The tree is glad of it, and so am I.']))
    }
    say(pick(['Let go. The branch is lighter for it.', 'Gone, and nothing lost by it.']))
    return Promise.resolve()
  }

  /** Gives the leaf its board if it has none yet, keeps that, and shows the board. */
  function openLeaf(taskId: string) {
    const given = ensureBoard(stateRef.current, taskId)
    if (!given.boardId) return
    setState(given.state)
    setOpenBoard(taskId)
  }

  const boardTask = state.tasks.find((t) => t.id === openBoard)
  const boardTree = boardTask && state.trees.find((t) => t.id === boardTask.treeId)
  if (boardTask && boardTree) {
    return (
      <main ref={appRef} className="app in-board" onPointerDown={startMusic}>
        <Board
          task={boardTask}
          tree={boardTree}
          wizardName={state.wizardName}
          speech={speech}
          thinking={thinking}
          fault={fault}
          onSend={send}
          onDone={(id) => finishTask(id, true)}
          onDrop={(id) => finishTask(id, false)}
          onBack={() => setOpenBoard(null)}
        />
      </main>
    )
  }

  // The class alternates each time an ember lands, which replays the flame's leap.
  const leap = fed > 0 ? `fed-${fed % 2}` : ''

  return (
    <main ref={appRef} className={`app ${tree ? 'in-tree' : 'in-camp'}`} onPointerDown={startMusic}>
      {tree && (
        <>
          <div className="backdrop" aria-hidden="true">
            <Stars count={Math.min(14 + days * 3, 80)} />
            <Constellations days={days} />
          </div>
          <div className="frame" aria-hidden="true" />
        </>
      )}

      <div className="hud">
        <span className="embers" aria-label={`${shownEmbers} embers`}>
          <SignBoard />
          <img className="ember-flame" src="art/flame-1.webp" alt="" draggable={false} />
          <span key={shownEmbers} className="ember-count">
            {shownEmbers}
          </span>
        </span>
        <button
          type="button"
          className="sound"
          onClick={() => setState((s) => ({ ...s, soundOn: !s.soundOn }))}
          aria-label={state.soundOn ? 'Turn sound off' : 'Turn sound on'}
        >
          <BrassSound on={state.soundOn} />
        </button>
      </div>

      {tree ? (
        <div className={`stage ${leap}`} key={tree.id}>
          <TreeView
            tree={tree}
            tasks={visibleTasks(state, tree.id)}
            closed={closedTasks(state, tree.id)}
            onBack={() => setOpenTree(null)}
            onOpenLeaf={openLeaf}
          />
        </div>
      ) : (
        <div className={`stage camp-stage ${leap}`} key="camp">
          <Valley state={state} embers={shownEmbers} days={days} speaking={typing || thinking} low={low} night={night} onOpenTree={setOpenTree} onWake={wake} arrived={arrived} onArrivalsShown={arrivalsShown} />
        </div>
      )}

      {/* His words and the log, at the foot of the camp. In a tree the wrapper takes no part in the layout. */}
      <div className="foot">
        {asleep ? (
          <p className="hint wake-hint">Something lies in the dark grass. Tap it.</p>
        ) : (
          <>
            <Dialogue
              name={state.wizardName}
              text={speech.text}
              turn={speech.turn}
              thinking={thinking}
              choices={speech.choices}
              onChoice={send}
              onTyping={setTyping}
            />
            {fault && <p className="fault">He is answering by simple rules just now, not by thinking ({fault}).</p>}
            <InputBar
              placeholder={state.phase === 'naming' ? 'Give him a name…' : `Tell ${state.wizardName ?? 'the wizard'}…`}
              disabled={thinking}
              onSend={send}
            />
          </>
        )}
      </div>
    </main>
  )
}
