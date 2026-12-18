// The sounds a game asks for by name: those that happen once, those that go on
// for as long as a thing is held, and those that happen by themselves in an
// ambience. Each goes through the gates, is heard from where the thing is, and
// is one of its variations.
//
// A cue that cannot be played now is not played later. A door that falls shut
// two seconds after it did is worse than one nobody hears.

import { seededUnit } from '../core/clips/chance'
import { type Happening } from './ambience'
import { createGates, type Gates } from './gates'
import { createHeld, type Held, HELD, type HeldSpot, type HeldStep, keyOf } from './held'
import { soundsOf, type Wanted } from './loader'
import { type Entry } from './mixer'
import { createPicker } from './pick'
import { placeOf, strengthDb } from './place'
import { type BankSound, type Dropped } from './types'
import { playVoice, type Stage, type Voice } from './voices'

/** How long one that makes way for another takes to be gone, in seconds. */
const MAKE_WAY = 0.05

/** The sounds that are asked for by name. */
export interface Cues {
  play(name: string, where: HeldSpot & { id?: string }, now: number): void
  hold(name: string, id: string, where: HeldSpot | undefined, now: number): void
  letGo(name: string, id: string, now: number): void
  /** One that comes by itself, in the ambience. */
  happen(happening: Happening): void
  /** Asked often: lets go what nobody holds any more, and takes down what has ended. */
  step(now: number): void
  /** Forgets the gaps, and lets go what is held. */
  reset(now: number): void
}

interface Sounding {
  readonly name: string
  /** The thing it is of. Only one that is held has to be found by it. */
  readonly id: string | undefined
  readonly held: boolean
  readonly voice: Voice
  readonly release: () => void
}

/** Whether it is the voice of a held thing. One that was let go is on its way out, and is no longer it. */
const isHeld = (each: Sounding): each is Sounding & { readonly id: string } =>
  each.held && each.voice.until === Infinity

interface Asked {
  readonly id?: string
  readonly spot: HeldSpot
  readonly at: number
  readonly to: Entry
  /** On top of what the sound has, in dB. */
  readonly level?: number
  readonly held?: boolean
}

/** Makes what plays the sounds of a bank. */
export function createCues(bank: Readonly<Record<string, BankSound>>, stage: Stage): Cues {
  const { context, mixer, loader, report, seed } = stage
  const gates: Gates = createGates()
  const held: Held = createHeld()
  const picker = createPicker(seed)
  const files = new Map<string, Wanted[]>()
  /** By the number the gates gave them. */
  const sounding = new Map<number, Sounding>()

  const filesOf = (name: string, sound: BankSound): Wanted[] => {
    const known = files.get(name) ?? soundsOf('sound', name, sound)
    files.set(name, known)
    return known
  }

  const gainOf = (sound: BankSound, { spot, level = 0 }: Asked): number =>
    (sound.level ?? 0) + strengthDb(spot.strength) + level

  const placed = (sound: BankSound, { spot, id }: Asked) =>
    sound.placed ? placeOf(spot, { id, placed: true }) : null

  /** How loud it is heard where it is, which is what the gates weigh it by. */
  const heardAt = (sound: BankSound, asked: Asked): number =>
    gainOf(sound, asked) + (placed(sound, asked)?.gainDb ?? 0)

  /** Plays it, or says why not. */
  const begin = (name: string, asked: Asked): Dropped | null => {
    if (!Object.hasOwn(bank, name)) return 'missing'
    if (!stage.isHeard()) return 'silent'
    const sound = bank[name]
    const all = filesOf(name, sound)
    const there = all.filter((each) => loader.get(each))
    for (const each of all) if (!there.includes(each)) void loader.load(each)
    if (there.length === 0) return 'missing'

    const { id, at, to, held: goesRound = false } = asked
    const level = heardAt(sound, asked)
    const answer = gates.ask({ ...sound, name, id, level, held: goesRound }, at)
    if (!answer.play) return answer.why
    if (answer.instead !== undefined) makeWay(answer.instead, at)

    const wanted = there[picker.next(name, there.length)]
    const buffer = loader.get(wanted)
    if (!buffer) return 'missing'
    const from = goesRound ? seededUnit(seed, 'held', name, id ?? '') * buffer.duration : 0
    try {
      const voice = playVoice(context, {
        ...{ buffer, to, at, from },
        gainDb: gainOf(sound, asked),
        place: placed(sound, asked),
        held: goesRound,
      })
      const release = loader.keep([wanted])
      sounding.set(answer.voice, { name, id, held: goesRound, voice, release })
    } catch (error) {
      // A game can hand in a word where a number is to be. What was not made must not count as a voice.
      gates.ended(answer.voice)
      throw error
    }
    report.played(name, at)
    return null
  }

  const end = (number: number, { voice, release }: Sounding): void => {
    sounding.delete(number)
    gates.ended(number)
    voice.dispose()
    release()
  }

  const voiceOf = (name: string, id: string): [number, Sounding] | undefined => {
    const key = keyOf(name, id)
    for (const entry of sounding) {
      const [, each] = entry
      if (isHeld(each) && keyOf(each.name, each.id) === key) return entry
    }
    return undefined
  }

  const makeWay = (number: number, at: number): void => {
    const each = sounding.get(number)
    if (!each) return
    const wasHeld = isHeld(each)
    each.voice.stop(at, MAKE_WAY)
    if (wasHeld && held.refused(each.name, each.id)) report.event('let go', each.name, at)
  }

  const follow = ({ do: what, name, id, spot }: HeldStep, now: number): void => {
    if (what === 'begin') {
      const why = begin(name, { id, spot, at: now, to: mixer.effects, held: true })
      if (why === null) report.event('held', name, now)
      // It asks again with every word of it, and it is told once that it could not.
      else if (held.refused(name, id) && why !== 'silent') report.dropped(name, why, now)
      return
    }
    const found = voiceOf(name, id)
    if (!found) return
    const [number, { voice }] = found
    if (what === 'let go') {
      voice.stop(now, HELD.out)
      report.event('let go', name, now)
      return
    }
    const asked = { id, spot, at: now, to: mixer.effects }
    voice.follow(gainOf(bank[name], asked), placed(bank[name], asked), now)
    gates.level(number, heardAt(bank[name], asked))
  }

  return {
    play(name, { id, ...spot }, now) {
      // Of no strength at all nothing is to be heard.
      const isNothing = spot.strength !== undefined && spot.strength <= 0
      const asked = { id, spot, at: now, to: mixer.effects }
      const why = isNothing ? 'silent' : begin(name, asked)
      if (why !== null) report.dropped(name, why, now)
    },
    hold(name, id, where, now) {
      const step = held.hold(name, id, where, now)
      if (step) follow(step, now)
    },
    letGo(name, id, now) {
      const step = held.letGo(name, id)
      if (step) follow(step, now)
    },
    happen({ sound, at, level, id }) {
      const why = begin(sound, { id, spot: {}, at, to: mixer.ambience, level })
      if (why !== null) report.dropped(sound, why, at)
    },
    step(now) {
      for (const each of held.step(now)) follow(each, now)
      for (const [number, each] of sounding) if (each.voice.until <= now) end(number, each)
    },
    reset(now) {
      gates.reset()
      for (const each of held.step(Infinity)) follow(each, now)
    },
  }
}
