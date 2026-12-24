/** Which place a tree is: by what it is about, from its name, and otherwise the next one free. */
import { PLACE_NAMES } from './places'
import type { PlaceName } from './places'

const ABOUT: Record<PlaceName, string> = {
  stag: 'work job jobs career client clients business office boss meetings project projects company shop',
  turtle: 'home house chores chore family errands errand garden flat apartment kitchen cleaning kids pets pet household',
  library: 'school study studies studying uni university college exam exams class classes course courses reading learning learn homework research thesis',
  waterfall: 'health healthy gym body fitness doctor sleep exercise running run yoga wellbeing wellness dentist therapy food diet',
  harbour: 'travel travels trip trips someday ideas idea adventure adventures holiday holidays vacation dream dreams',
  song: 'music band song songs guitar piano singing art creative writing write draw drawing painting paint craft crafts photography',
}

/** The place a name asks for, if any word of it says. The first word that does wins. */
function told(name: string): PlaceName | undefined {
  for (const word of name.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    const found = PLACE_NAMES.find((place) => ABOUT[place].split(' ').includes(word))
    if (found) return found
  }
  return undefined
}

/**
 * The place of every tree, given in planting order. A tree's place hangs only on its own name and on
 * the trees planted before it, so planting a new one never changes an older one. A name that says
 * nothing takes the first place no earlier tree has; once all six are taken they go round again.
 */
export function placesFor(trees: { id: string; name: string }[]): Record<string, PlaceName> {
  const out: Record<string, PlaceName> = {}
  const taken = new Set<PlaceName>()
  trees.forEach((tree, i) => {
    const place = told(tree.name) ?? PLACE_NAMES.find((p) => !taken.has(p)) ?? PLACE_NAMES[i % PLACE_NAMES.length]
    out[tree.id] = place
    taken.add(place)
  })
  return out
}
