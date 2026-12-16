// The stings of a game: short pieces laid over the music, which steps back for
// as long as one takes. When each begins is the director's to say.

import { type Director } from './director'
import { soundsOf } from './loader'
import { createPicker } from './pick'
import { type BankSting } from './types'
import { playVoice, type Stage, type Voice } from './voices'

/** How far the music steps back for a sting that does not say, in dB. */
const UNDER = 9

/** The stings of a game. */
export interface Stings {
  /** Asks for one. It plays with the next step of the director, or not at all. */
  ask(name: string, now: number): void
  /** The one that was asked for first begins at `at`, and the music steps back until `until`. */
  play(at: number, until: number): void
  /** Asked often: takes down those that are over. */
  step(now: number): void
}

interface Asked {
  readonly name: string
  readonly buffer: AudioBuffer
  readonly release: () => void
}

/** Makes what plays the stings of a bank. */
export function createStings(
  bank: Readonly<Record<string, BankSting>>,
  director: Director,
  stage: Stage,
): Stings {
  const { context, mixer, loader, report } = stage
  const picker = createPicker(stage.seed)
  const asked: Asked[] = []
  let voices: { readonly voice: Voice; readonly release: () => void }[] = []

  return {
    ask(name, now) {
      const isThere = Object.hasOwn(bank, name)
      if (!isThere || !stage.isHeard()) {
        report.dropped(name, isThere ? 'silent' : 'missing', now)
        return
      }
      const all = soundsOf('sting', name, bank[name])
      const there = all.filter((each) => loader.get(each))
      for (const each of all) if (!there.includes(each)) void loader.load(each)
      const wanted = there.length > 0 ? there[picker.next(name, there.length)] : undefined
      const buffer = wanted && loader.get(wanted)
      if (!buffer) {
        report.dropped(name, 'missing', now)
        return
      }
      asked.push({ name, buffer, release: loader.keep([wanted]) })
      director.sting(name, buffer.duration)
    },
    play(at, until) {
      const next = asked.shift()
      if (!next) return
      const { name, buffer, release } = next
      const { level: gainDb = 0, under = UNDER } = bank[name]
      const voice = playVoice(context, { buffer, to: mixer.stings, at, gainDb, place: null })
      voices.push({ voice, release })
      mixer.stepBack(under, at, until)
      report.played(name, at, 'sting')
    },
    step(now) {
      voices = voices.filter(({ voice, release }) => {
        if (voice.until > now) return true
        voice.dispose()
        release()
        return false
      })
    },
  }
}
