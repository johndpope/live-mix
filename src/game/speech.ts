// What is said in a game. The queue decides which line is said when
// (`lines.ts`). Here each line is had, read for where its words are and how
// loud it is, and played while the rest of the mix steps back for it.

import { fileOf, type Wanted } from './loader'
import { createLines } from './lines'
import { createPicker } from './pick'
import { placeOf } from './place'
import { gainOf, wordsOf } from './read-line'
import { type BankLine, type Spot } from './types'
import { playVoice, type Stage, type Voice } from './voices'

/** A line is cut out of a recording, and comes and goes on these, in seconds. */
const EDGES = { fadeIn: 0.004, fadeOut: 0.012 } as const

/** The lines of a game. */
export interface Speech {
  say(line: string, how: Spot & { urgent?: boolean }, now: number): void
  /** Ends what is being said and forgets what waits. */
  hush(now: number): void
  /** Asked often. */
  step(now: number): void
  saying(now: number): string | null
  waiting(now: number): string[]
}

interface Asked {
  readonly spot: Spot
  readonly recording: Wanted
  readonly release: () => void
}

interface Said {
  readonly line: string
  readonly at: number
  readonly voice: Voice
  readonly release: () => void
  /** It has begun. Until then it can be taken back, and was never said. */
  isHeard: boolean
}

/** The recordings of a line, of which one is said. One that was not baked is taken whole. */
export function recordingsOf(line: string, { file, files = [] }: BankLine): Wanted[] {
  const called = `the line "${line}"`
  if (files.length > 0) return files.map((each) => ({ ...fileOf(called, each), line: true }))
  return file === undefined ? [] : [{ key: file, name: called, file: { url: file }, line: true }]
}

/** Makes what says the lines of a bank. */
export function createSpeech(bank: Readonly<Record<string, BankLine>>, stage: Stage): Speech {
  const { context, mixer, loader, report } = stage
  const lines = createLines()
  const picker = createPicker(stage.seed)
  /** Those that have not begun, each with its recording, which is not to be dropped meanwhile. */
  const asked = new Map<string, Asked>()
  let said: Said[] = []

  /** Chooses what a line is said with, among what can be had. */
  const choose = (line: string, spot: Spot): Asked => {
    const all = recordingsOf(line, bank[line])
    const left = all.filter((each) => !loader.isLost(each))
    const among = left.length > 0 ? left : all
    const recording = among[picker.next(line, among.length)]
    const entry = { spot, recording, release: loader.keep([recording]) }
    asked.set(line, entry)
    return entry
  }

  const ready = (line: string, recording: AudioBuffer | null): void => {
    if (recording) lines.ready(line, wordsOf(recording).seconds)
    else lines.missing(line)
  }

  const begin = (line: string, at: number): void => {
    const entry = asked.get(line)
    const recording = entry && loader.get(entry.recording)
    if (!entry || !recording) return
    const { spot } = entry
    const { who, level = gainOf(recording) } = bank[line]
    // One who speaks stands somewhere only where the game says so. A voice with no place is a narrator's.
    const isPlaced = [spot.x, spot.distance, spot.behind].some((each) => each !== undefined)
    const voice = playVoice(context, {
      buffer: recording,
      to: mixer.voice,
      at,
      gainDb: level,
      place: isPlaced ? placeOf(spot, { id: who ?? line, placed: true, spoken: true }) : null,
      ...wordsOf(recording),
      ...EDGES,
    })
    said.push({ line, at, voice, release: loader.keep([entry.recording]), isHeard: false })
    mixer.speak(at, voice.until)
  }

  const step = (now: number): void => {
    for (const each of lines.step(now)) {
      const { line } = each
      switch (each.do) {
        case 'say':
          begin(line, each.at)
          break
        case 'cut':
          said.at(-1)?.voice.stop(each.at, each.until - each.at)
          mixer.hush(each.at)
          break
        case 'drop':
          report.dropped(line, each.why, now)
          break
        default: {
          const unhandled: never = each
          return unhandled
        }
      }
    }
    said = said.filter((each) => {
      const { line, at, voice, release } = each
      if (!each.isHeard && at <= now) {
        each.isHeard = true
        report.played(line, at, 'line')
      }
      if (voice.until > now) return true
      if (each.isHeard) report.event('line over', line, voice.until)
      voice.dispose()
      release()
      return false
    })
    const waiting = lines.waiting(now)
    for (const [line, { release }] of asked) {
      if (waiting.includes(line)) continue
      asked.delete(line)
      release()
    }
  }

  return {
    say(line, { urgent, ...spot }, now) {
      const isThere = Object.hasOwn(bank, line)
      if (!isThere || !stage.isHeard()) {
        report.dropped(line, isThere ? 'silent' : 'missing', now)
        return
      }
      lines.say(line, { who: bank[line].who, urgent }, now)
      // The queue is told each time: a line that lost its place in it a moment ago waits there anew.
      const { recording } = asked.get(line) ?? choose(line, spot)
      const there = loader.get(recording)
      if (there) {
        ready(line, there)
        return
      }
      void loader.load(recording).then((had) => {
        // It may have been let go meanwhile, and asked for again with another recording.
        if (asked.get(line)?.recording === recording) ready(line, had)
      })
    },
    hush(now) {
      lines.hush()
      step(now)
    },
    step,
    saying: (now) => lines.saying(now),
    waiting: (now) => lines.waiting(now),
  }
}
