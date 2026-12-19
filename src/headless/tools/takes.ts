// Takes of one sound. A pack has a kick eight times over, and the names in its folder differ
// only in the number or the letter at their end. Whoever chooses wants to see what there is
// to choose between, so no more than two of them stand among the first where something else
// fits as well (./spread.ts), and the line of the last says how many more there are.

/** Of so many that come first no more than so many are takes of one sound. */
const [FIRST, MOST] = [5, 2]

/** The key or the note that a take is played in, as it stands at the end of a name: `Am`, `F#3`, `D min`. */
const IN = '[A-Ga-g][#b]?-?\\d?(?: ?(?:[Mm](?:in|aj)?(?:or)?))?'
/** What tells takes apart: a number, a letter, or what each is played in. */
const LAST = new RegExp(`(?:[ _.-]+(?:\\d+|[A-Za-z]|${IN})|(?<=\\D)\\d+|(?<=[a-z])[A-Z])$`)

/** What the takes of a sound have in common: where they lie, and their name without that. */
export function takesOf(folder: string, name: string): string {
  const once = name.replace(LAST, '')
  // "Arp_D_1" is the first of those in D, and "Arp_Am" another of them.
  const twice = once.replace(LAST, '')
  return `${folder}/${twice === '' ? name : twice}`
}

/** Counts what was told of each sound, and says which of its takes have to wait. */
export class Takes {
  private readonly told = new Map<string, number>()
  private count = 0

  /** Whether another take of a sound has to wait until the first places are taken. */
  isFull(sound: string): boolean {
    return this.count < FIRST && (this.told.get(sound) ?? 0) >= MOST
  }

  tell(sound: string): void {
    this.told.set(sound, (this.told.get(sound) ?? 0) + 1)
    this.count += 1
  }
}
