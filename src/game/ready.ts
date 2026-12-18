// What a game has loaded before it begins. Asked for nothing in particular it is
// what the first minute needs: the music and the ambience that are wished for, or
// the bank's first where nothing is yet, the rooms, and of the sounds as many as
// there is always a place for. A sound that is not here when it is asked for is
// not heard that time, so those come before the rest of the music.

import { bedsOf } from './beds'
import { bytesIn, type Loader, soundsOf, type Wanted } from './loader'
import { type Mixer } from './mixer'
import { type Pieces } from './pieces'
import { recordingsOf } from './speech'
import { type GameBank } from './types'

/** What is to be loaded, by name. */
export interface GameNames {
  sounds?: readonly string[]
  stings?: readonly string[]
  music?: readonly string[]
  lines?: readonly string[]
  ambience?: readonly string[]
  rooms?: readonly string[]
}

/** How much of the budget the sounds may take that nobody asked for: as much as is always left to them. */
const SOUNDS_AHEAD = 1 / 4

/** How many of those are loaded at once. */
const LANES = 4

export interface ReadyOptions {
  readonly bank: GameBank
  readonly loader: Loader
  readonly budgetBytes: number
  readonly session: { readonly mixer: Mixer; readonly pieces: Pieces }
}

/**
 * Has everything that is named. Each of these names is in the bank. The rooms are
 * made one by one for as long as somebody waits: a big one takes the page a good
 * part of a second.
 */
export async function loadNamed(
  { sounds = [], stings = [], music = [], lines = [], ambience = [], rooms = [] }: GameNames,
  isWaitedFor: () => boolean,
  { bank, loader, session }: ReadyOptions,
): Promise<void> {
  const wanted = [
    ...sounds.flatMap((name) => soundsIn(bank, name)),
    ...stings.flatMap((name) => soundsOf('sting', name, bank.stings?.[name] ?? {})),
    ...lines.flatMap((name) => recordingsOf(name, bank.lines?.[name] ?? {})),
    ...ambience.flatMap((name) => ambienceIn(bank, name)),
  ]
  const makeRooms = async (): Promise<void> => {
    for (const room of rooms) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      if (!isWaitedFor()) return
      session.mixer.prepareRoom(room)
    }
  }
  await Promise.all([
    ...wanted.map((each) => loader.load(each)),
    ...music.map((name) => session.pieces.prepare(name)),
    makeRooms(),
  ])
}

/** Has what a game with these wishes begins with. */
export async function loadFirst(
  wishes: { readonly music: string | null; readonly ambience: string | null },
  isWaitedFor: () => boolean,
  options: ReadyOptions,
): Promise<void> {
  const { bank, loader, budgetBytes } = options
  const firstOf = (wish: string | null, all: object = {}): string[] =>
    wish === null ? Object.keys(all).slice(0, 1) : [wish]
  const sounds = [
    ...Object.keys(bank.sounds ?? {}).flatMap((name) => soundsIn(bank, name)),
    ...Object.entries(bank.stings ?? {}).flatMap(([name, sting]) => soundsOf('sting', name, sting)),
  ]
  await Promise.all([
    loadUpTo(budgetBytes * SOUNDS_AHEAD, sounds, loader),
    loadNamed(
      {
        music: firstOf(wishes.music, bank.music),
        ambience: firstOf(wishes.ambience, bank.ambience),
        rooms: Object.keys(bank.rooms ?? {}),
      },
      isWaitedFor,
      options,
    ),
  ])
}

/** Has one after the other, until together they take `most` bytes. */
async function loadUpTo(most: number, wanted: readonly Wanted[], loader: Loader): Promise<void> {
  const rest = [...wanted]
  let bytes = 0
  const lane = async (): Promise<void> => {
    while (bytes < most) {
      const next = rest.shift()
      if (!next) return
      const buffer = await loader.load(next)
      if (buffer) bytes += bytesIn(buffer)
    }
  }
  await Promise.all(Array.from({ length: LANES }, lane))
}

function soundsIn(bank: GameBank, name: string): Wanted[] {
  return bank.sounds && Object.hasOwn(bank.sounds, name)
    ? soundsOf('sound', name, bank.sounds[name])
    : []
}

/** The beds of an ambience, and the sounds that happen in it. */
function ambienceIn(bank: GameBank, name: string): Wanted[] {
  const ambience = bank.ambience?.[name] ?? {}
  return [
    ...bedsOf(name, ambience).map(([, sound]) => sound),
    ...Object.keys(ambience.now_and_then ?? {}).flatMap((sound) => soundsIn(bank, sound)),
  ]
}
