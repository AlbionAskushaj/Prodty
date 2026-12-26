/**
 * Words handed to him that he has not yet taken in. They are kept on the device from the moment they are sent
 * until his reply has been applied, so a page reloaded or dropped by the phone in between loses nothing: the
 * next one puts them back in the box, unsent. Each tab holds a lock while it lives, so no tab takes another's
 * words while that one is still waiting.
 */
export const UNSENT_KEY = 'prodty.said.v1'
const TAB_KEY = 'prodty.tab'
const LOCK = 'prodty.tab.'

export interface Said {
  id: string
  tab: string
  text: string
}

const random = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

function read(): Said[] {
  try {
    const held = JSON.parse(localStorage.getItem(UNSENT_KEY) ?? '[]') as unknown
    return Array.isArray(held) ? (held as Said[]) : []
  } catch {
    return []
  }
}

function write(all: Said[]) {
  try {
    if (all.length) localStorage.setItem(UNSENT_KEY, JSON.stringify(all))
    else localStorage.removeItem(UNSENT_KEY)
  } catch {
    // A full or closed device: the words are still in memory, as before.
  }
}

/** `alive` lists the tabs that are open, or gives null where the browser cannot say. */
export function createUnsent(tab: string, alive: () => Promise<string[] | null>) {
  /** Sent by this page and still being thought about. */
  const flying = new Set<string>()
  return {
    keep(text: string): string {
      const id = random()
      flying.add(id)
      write([...read(), { id, tab, text }])
      return id
    },
    /** He has them, or the person has dealt with them. */
    done(id: string) {
      flying.delete(id)
      write(read().filter((s) => s.id !== id))
    },
    /** His answer never came: these go back in the box, and stay kept until sent or cleared. */
    failed(id: string): Said | null {
      flying.delete(id)
      return read().find((s) => s.id === id) ?? null
    },
    /** What is waiting for this page: its own from before a reload, and what closed pages left. */
    async takeBack(): Promise<Said[]> {
      const open = await alive()
      const mine = (s: Said) => (s.tab === tab ? !flying.has(s.id) : !!open && !open.includes(s.tab))
      const all = read()
      const taken = all.filter(mine).map((s) => ({ ...s, tab }))
      if (taken.length) write(all.map((s) => taken.find((t) => t.id === s.id) ?? s))
      return taken
    },
  }
}

const locks = typeof navigator === 'undefined' ? undefined : navigator.locks

/** With locks a tab is named afresh each load (a duplicated tab is another tab). Without, the tab remembers. */
function nameOfTab(): string {
  if (locks) return random()
  try {
    const kept = sessionStorage.getItem(TAB_KEY) ?? random()
    sessionStorage.setItem(TAB_KEY, kept)
    return kept
  } catch {
    return random()
  }
}

const thisTab = nameOfTab()
void locks?.request(LOCK + thisTab, () => new Promise<never>(() => {}))

export const unsent = createUnsent(thisTab, async () => {
  if (!locks) return null
  const { held = [], pending = [] } = await locks.query()
  return [...held, ...pending].flatMap((l) => (l.name?.startsWith(LOCK) ? [l.name.slice(LOCK.length)] : []))
})
