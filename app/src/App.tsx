import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { brain } from './brain'
import { askedNight, nightNumber, tonight } from './camp/night'
import { Valley, windowsLit } from './camp/Valley'
import { Dialogue } from './components/Dialogue'
import { BrassSound, SignBoard } from './components/Icons'
import { InputBar } from './components/InputBar'
import { TreeView } from './components/TreeView'
import { Board } from './board/Board'
import { flyEmber } from './lib/ember'
import { chime, setSoundEnabled, startMusic, swell } from './lib/sound'
import { CUP_LINE, QUIET_DAYS, greeting } from './state/greeting'
import { applyActions, changedElsewhere, closedTasks, cupSetOut, daysLit, daysQuiet, ensureBoard, hangAt, hangTasks, loadState, logEvent, mark, nameFamily, resetAll, saveState, tieTo, visibleTasks, wokenAt } from './state/store'
import type { AppState } from './state/types'
import type { Size, Spot } from './tree/types'
import { placesFor } from './tree/which'
import './chrome.css'

interface Speech {
  text: string
  turn: number
  choices?: string[]
}

const ARRIVALS = [
  'And look. A window has lit in a cottage across the valley. Someone has seen us.',
  'Another cottage over the water has lit its window. Word gets round, it seems.',
  'There, a third window, in the little cottage on the far side. Somebody has decided it is worth staying up.',
  'One more cottage window, lit across the valley. I take that as a compliment.',
  'A cottage across the way has a light in the window now. Soup, I expect. I am very hopeful.',
  'The last cottage window across the valley has lit. This is starting to look like a place.',
]

const TIED = ['Those two, together. Sensible.', 'Tied. They can keep each other company.', 'One bundle. Easier to look at.']

function pick(lines: string[]): string {
  return lines[Math.floor(Math.random() * lines.length)]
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
  const [looks, setLooks] = useState(0)
  const night = useMemo(() => tonight(new Date(), wokenAt(), location), [openTree, shownEmbers, state.phase, looks])
  const [speech, setSpeech] = useState<Speech>(() => ({ text: greeting(state, daysQuiet(), night === 'visitor' && !cupSetOut(nightNumber(new Date()))), turn: 0 }))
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
  const shownEmbersRef = useRef(shownEmbers)
  shownEmbersRef.current = shownEmbers
  const appRef = useRef<HTMLElement>(null)

  // Another tab may have the newer camp. Taking it up before anything is saved here keeps this tab's old copy
  // from being written over it.
  const heard = useRef<AppState | null>(null)
  useEffect(() => {
    if (state !== heard.current) saveState(state)
  }, [state])
  useEffect(() => {
    const listen = () => {
      const newer = changedElsewhere()
      if (!newer) return
      heard.current = newer
      const more = newer.embers - stateRef.current.embers
      shownEmbersRef.current = Math.max(0, shownEmbersRef.current + more)
      setShownEmbers(shownEmbersRef.current)
      setState(newer)
    }
    window.addEventListener('storage', listen)
    window.addEventListener('pageshow', listen)
    document.addEventListener('visibilitychange', listen)
    return () => {
      window.removeEventListener('storage', listen)
      window.removeEventListener('pageshow', listen)
      document.removeEventListener('visibilitychange', listen)
    }
  }, [])
  useEffect(() => setSoundEnabled(state.soundOn), [state.soundOn])
  useEffect(() => logEvent('app_opened'), [])
  const opening = useRef(speech.text)
  useEffect(() => {
    // Only once he has really said it. A night asked for in the address leaves no trace.
    if (opening.current === CUP_LINE && !askedNight(location)) logEvent('cup_set_out', { night: nightNumber(new Date()) })
    const back = () => {
      if (!document.hidden) setLooks((n) => n + 1)
    }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [])

  // While a board is carried on a tree, or a name written there, his answer does not take the tree away.
  const busy = useRef(false)
  const leaveLater = useRef(false)
  const onBusy = useCallback((now: boolean) => {
    busy.current = now
    if (now || !leaveLater.current) return
    // Long enough to see what was put down land.
    window.setTimeout(() => {
      if (busy.current || !leaveLater.current) return
      leaveLater.current = false
      if (!openBoardRef.current) setOpenTree(null)
    }, 900)
  }, [])
  useEffect(() => {
    if (openTree) return
    busy.current = false
    leaveLater.current = false
  }, [openTree])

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
      if (!openBoardRef.current && reply.actions.some((a) => a.type === 'plant_tree' || a.type === 'add_task')) {
        if (busy.current) leaveLater.current = true
        else setOpenTree(null)
      }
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

  // He remarks on the first tie, and now and then after.
  const ties = useRef(0)
  function tie(id: string, host: string, size: Size, moves?: Record<string, Spot>) {
    if (tieTo(stateRef.current, id, host, size, moves) === stateRef.current) return
    setState((s) => tieTo(s, id, host, size, moves))
    // Not over a question he is waiting to have answered.
    if (!stateRef.current.pending && ties.current++ % 3 === 0) say(pick(TIED))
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
    <main ref={appRef} className={`app is-place ${tree ? 'in-tree' : 'in-camp'}`} onPointerDown={startMusic}>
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
        <div className={`stage tree-stage ${leap}`} key={tree.id}>
          <TreeView
            tree={tree}
            place={placesFor(state.trees)[tree.id]}
            tasks={visibleTasks(state, tree.id)}
            closed={closedTasks(state, tree.id)}
            onBack={() => setOpenTree(null)}
            onOpenLeaf={openLeaf}
            wizardName={state.wizardName}
            onHang={(size, spots) => setState((s) => hangTasks(s, size, spots))}
            onHangAt={(id, size, spot, moves) => setState((s) => hangAt(s, id, size, spot, moves))}
            onTie={tie}
            onName={(id, name) => setState((s) => nameFamily(s, id, name))}
            onBusy={onBusy}
            onMark={(id) => setState((s) => mark(s, id))}
            onSay={(line) => !stateRef.current.pending && say(line)}
            questioned={!!state.pending}
          />
        </div>
      ) : (
        <div className={`stage camp-stage ${leap}`} key="camp">
          <Valley state={state} embers={shownEmbers} days={days} speaking={typing || thinking} low={low} night={night} onOpenTree={setOpenTree} onWake={wake} arrived={arrived} onArrivalsShown={arrivalsShown} />
        </div>
      )}

      {/* His words and the log, at the foot of the camp. A tree keeps them the same, over its own foot. */}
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
