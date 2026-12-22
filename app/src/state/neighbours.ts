import type { AppState, Task } from './types'

/**
 * Who lives in the valley. Finishing something brings an animal carrying the errand. Nothing new is saved:
 * the neighbours are read from the finished tasks, so everything ever finished already counts.
 *
 * Each animal lives here once. Finish a second thing of the same sort and it comes back with that one,
 * and still remembers the first. So the valley fills up but never turns into a crowd.
 */
export type Animal = 'owl' | 'badger' | 'mouse' | 'raccoon' | 'mole' | 'squirrel' | 'otter' | 'bear' | 'magpie' | 'goose' | 'rabbit' | 'hedgehog'

export interface Neighbour {
  animal: Animal
  /** Everything it has brought, newest first. */
  brought: Task[]
}

/**
 * What each animal carries, by the words an errand uses. The first match wins, so narrow meanings come
 * before broad ones. Nothing matching brings the hedgehog, whose parcel can hold anything.
 */
const CARRIES: [Animal, RegExp][] = [
  ['owl', /\b(dentists?|dental|teeth|tooth\w*|orthodont\w*|braces|doctors?|gp|clinic|hospital|pharmacy|prescriptions?|medicines?|meds|pills?|vaccin\w*|therap\w*|check-?up|optician|blood test)\b/],
  ['raccoon', /\b(laundry|washing(?! up)|clothes|shirts?|socks|iron(ing)?|dry[- ]?clean\w*|sheets|towels)\b/],
  ['mouse', /\b(grocer\w*|supermarket|food|cook\w*|bak(e|ing)|dinner|lunch|breakfast|meals?|milk|bread|eggs|recipe)\b/],
  ['bear', /\b(gym|work ?out|exercis\w*|run(?! (errands?|by|the|to|out|an?|some|into|through))|running|jog\w*|swim\w*|yoga|lift\w*|training|football|soccer|basketball|tennis|stretch\w*|walk)\b/],
  ['goose', /\b(music|guitar|piano|violin|drums?|sing\w*|songs?|band|choir|concert|instrument|chords?)\b/],
  ['mole', /\b(exams?|stud(y|ying)|homework|assignments?|essays?|chapters?|read(ing)?|books|(a|the|my|this) book|revis\w*|lectures?|class(es)?|courses?|thesis|quiz\w*|tests?|math\w*|learn\w*|library|flash ?cards?)\b/],
  ['badger', /\b(tax\w*|bills?|invoices?|receipts?|forms?|paperwork|insurance|contracts?|appl(y|ications?)|budget|passport|visa|licen[cs]e|reports?|documents?|sign|renew\w*)\b/],
  ['rabbit', /\b(trip|travel\w*|pack|packing|flights?|train|tickets?|hotel|holiday|vacation|airport|luggage|suitcase|camping)\b/],
  ['squirrel', /\b(e-?mails?|letters?|call|phone|text|messages?|reply|write to|post|send|birthday|invit\w*|thank)\b/],
  ['otter', /\b(clean\w*|tidy\w*|vacuum\w*|hoover\w*|dust\w*|mop\w*|sweep\w*|dish(es)?|washing up|trash|rubbish|bins?|bathroom|kitchen|bedroom|room|declutter\w*)\b/],
  ['magpie', /\b(keys?|rent|landlord|flat|apartment|house|mov(e|ing) (house|home|in|out)|locks?|bank|money|pay|fix\w*|repair\w*|plumber|car|garage)\b/],
]

/** Which animal brings this errand. The task's own words decide; its tree's name only when they say nothing. */
export function animalFor(title: string, treeName = ''): Animal {
  for (const words of [title, treeName === 'School' ? 'study' : treeName]) {
    const text = words.toLowerCase()
    const match = CARRIES.find(([, pattern]) => pattern.test(text))
    if (match) return match[0]
  }
  return 'hedgehog'
}

/** Everyone who has moved in, whoever came by last first. */
export function neighbours(state: Pick<AppState, 'trees' | 'tasks'>): Neighbour[] {
  const treeNames = new Map(state.trees.map((tree) => [tree.id, tree.name]))
  const here = new Map<Animal, Task[]>()
  const finished = state.tasks.filter((task) => task.status === 'done').sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))
  for (const task of finished) {
    const animal = animalFor(task.title, treeNames.get(task.treeId))
    here.set(animal, [...(here.get(animal) ?? []), task])
  }
  return [...here].map(([animal, brought]) => ({ animal, brought }))
}
