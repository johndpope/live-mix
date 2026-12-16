// What is heard of a playing, measured on the played set: how many of the
// written notes, chords and strokes are found, how much of what is heard was
// written, and whether what is said to be sure is right. The figures are
// printed, with what was missed by its name.

import { beforeAll, describe, expect, it } from 'vitest'
import { readChord } from '../../headless/music/chords'
import { hearSound } from '../hear'
import { type Playing, playingOf, playingText } from '../playing'
import { printed } from './fixtures/set-figures'
import { type PlayedPart, type PlayedSound, playedSet, readBack } from './played-set'

interface Heard {
  readonly sound: PlayedSound
  readonly playing: Playing
}

const heard: Record<PlayedPart, Heard[]> = { lines: [], chords: [], beats: [], nothing: [] }
const all = (): Heard[] => Object.values(heard).flat()

// Five minutes of sound are rendered first: seconds here, and many more where every core is busy.
beforeAll(async () => {
  for (const part of ['lines', 'chords', 'beats', 'nothing'] as const) {
    heard[part] = (await playedSet(part)).map((sound) => {
      const is = hearSound(sound.audio, sound.sampleRate)
      return { sound, playing: playingOf(sound.audio, sound.sampleRate, is, sound.grid) }
    })
  }
}, 120_000)

/** What was written beside what was heard of it, the nearest first, each in one pair at most. */
function pairsOf<W extends { readonly atSec: number }, H extends { readonly atSec: number }>(
  written: readonly W[],
  said: readonly H[],
  fit: (one: W, other: H, offSec: number) => boolean,
): Map<W, H> {
  const near = written
    .flatMap((one) => said.map((other) => ({ one, other, off: Math.abs(one.atSec - other.atSec) })))
    .filter(({ one, other, off }) => fit(one, other, off))
    .sort((a, b) => a.off - b.off)
  const pairs = new Map<W, H>()
  const used = new Set<H>()
  for (const { one, other } of near) {
    if (pairs.has(one) || used.has(other)) continue
    pairs.set(one, other)
    used.add(other)
  }
  return pairs
}

/** The notes of a line: the same semitone within 80 ms, or 120 where it is slurred. */
const notePairs = ({ sound, playing }: Heard) =>
  pairsOf(
    sound.notes,
    playing.notes,
    (one, other, off) => Math.round(other.note) === one.note && off <= (one.slurred ? 0.12 : 0.08),
  )

/** The drums of a beat one by one: the same drum within 40 ms. */
function drumPairs({ sound, playing }: Heard) {
  const said = playing.strokes.flatMap(({ atSec, sure, drums }) =>
    drums.map((drum): { drum: string; atSec: number; sure: number } => ({ atSec, sure, drum })),
  )
  const pairs = pairsOf(
    sound.strokes,
    said,
    (one, other, off) => other.drum === one.drum && off <= 0.04,
  )
  return { said, pairs }
}

/** For each written chord, the one that is heard for the longest in it. */
function chordRows({ sound, playing }: Heard) {
  const thirdOf = (tones: readonly number[] = []): number | undefined =>
    tones.find((tone) => tone === 3 || tone === 4)
  return sound.chords.map(({ atSec, endSec, symbol }) => {
    const shared = playing.chords.map((each) => ({
      ...each,
      both: Math.min(endSec, each.endSec) - Math.max(atSec, each.atSec),
    }))
    const most = shared.reduce<(typeof shared)[number] | undefined>(
      (best, each) => (each.both > (best?.both ?? 0) ? each : best),
      undefined,
    )
    const meant = readChord(symbol)
    const is = readChord(most?.symbol ?? '')
    const third = thirdOf(meant?.tones)
    return {
      ...{ written: symbol, said: most?.symbol ?? 'nothing', sure: most?.sure ?? 0, third },
      rootAndThird: is?.root === meant?.root && thirdOf(is?.tones) === third,
      lowest: is?.bass === meant?.bass,
    }
  })
}

const SHARE_OF_LINES = 0.92
const missedIn = ({ sound }: Heard, what: string): string => `${sound.name}: ${what}`

describe('the played set', () => {
  it('is 26 lines from C2 to C7, 12 loops of chords, 12 beats and 6 sounds of nothing', () => {
    const { lines, chords, beats, nothing } = heard
    expect([lines, chords, beats, nothing].map(({ length }) => length)).toEqual([26, 12, 12, 6])
    const notes = lines.flatMap(({ sound }) => sound.notes.map(({ note }) => note))
    expect([Math.min(...notes), Math.max(...notes)]).toEqual([36, 96])
  })

  it('is told apart into lines, chords, strokes and nothing, 95 in a hundred', () => {
    const misses = all().filter(({ sound, playing }) => sound.kind !== playing.kind)
    const share = printed(
      'the kind',
      all().length,
      misses.map((each) => missedIn(each, `heard as ${each.playing.kind}`)),
    )
    expect(share).toBeGreaterThanOrEqual(0.95)
  })
})

describe('the lines of the set', () => {
  it('have 92 of a hundred written notes found, and 92 of a hundred heard ones are right', () => {
    const missed: string[] = []
    const extra: string[] = []
    let written = 0
    let said = 0
    for (const each of heard.lines) {
      const pairs = notePairs(each)
      const used = new Set(pairs.values())
      const { sound, playing } = each
      written += sound.notes.length
      said += playing.notes.length
      for (const note of sound.notes) {
        if (!pairs.has(note))
          missed.push(missedIn(each, `${note.note} at ${note.atSec.toFixed(2)} s`))
      }
      for (const note of playing.notes) {
        if (used.has(note)) continue
        extra.push(missedIn(each, `${note.note.toFixed(1)} at ${note.atSec.toFixed(2)} s`))
      }
    }
    expect(printed('written notes found', written, missed)).toBeGreaterThanOrEqual(SHARE_OF_LINES)
    expect(printed('heard notes right', said, extra)).toBeGreaterThanOrEqual(SHARE_OF_LINES)
  })
})

describe('the chords of the set', () => {
  it('have their root and their third in 85 bars of a hundred, and their lowest note in 90', () => {
    const rows = heard.chords.flatMap((each) =>
      chordRows(each).map((row) => ({
        ...row,
        name: missedIn(each, `${row.written} heard as ${row.said}`),
      })),
    )
    const named = (which: typeof rows): string[] => which.map(({ name }) => name)
    const thirds = rows.filter(({ third }) => third !== undefined)
    const wrong = named(thirds.filter(({ rootAndThird }) => !rootAndThird))
    expect(printed('root and third', thirds.length, wrong)).toBeGreaterThanOrEqual(0.85)
    const off = named(rows.filter(({ lowest }) => !lowest))
    expect(printed('lowest note', rows.length, off)).toBeGreaterThanOrEqual(0.9)
  })
})

describe('the beats of the set', () => {
  it('have their kicks, snares and hats found, with one in ten at most that nobody struck', () => {
    const missed: Record<string, string[]> = {}
    const extra: string[] = []
    let said = 0
    for (const each of heard.beats) {
      const { said: drums, pairs } = drumPairs(each)
      const used = new Set(pairs.values())
      said += drums.length
      for (const stroke of each.sound.strokes) {
        if (pairs.has(stroke)) continue
        const at = `${stroke.atSec.toFixed(2)} s, gain ${stroke.gain.toFixed(2)}`
        ;(missed[stroke.drum] ??= []).push(missedIn(each, at))
      }
      for (const drum of drums) {
        if (!used.has(drum))
          extra.push(missedIn(each, `${drum.drum} at ${drum.atSec.toFixed(2)} s`))
      }
    }
    for (const [drum, least] of [
      ['kick', 0.9],
      ['snare', 0.9],
      ['hat', 0.8],
    ] as const) {
      const written = heard.beats.flatMap(({ sound }) =>
        sound.strokes.filter((is) => is.drum === drum),
      )
      expect(printed(`every ${drum}`, written.length, missed[drum] ?? [])).toBeGreaterThanOrEqual(
        least,
      )
    }
    expect(printed('drums heard that were struck', said, extra)).toBeGreaterThanOrEqual(0.9)
  })
})

describe('how sure it says it is', () => {
  it('is worth something: nine in ten are right over 0.8, and what is wrong is gathered under it', () => {
    const judged = [
      ...heard.lines.flatMap((each) => {
        const used = new Set(notePairs(each).values())
        return each.playing.notes.map((note) => ({ sure: note.sure, right: used.has(note) }))
      }),
      ...heard.beats.flatMap((each) => {
        const { said, pairs } = drumPairs(each)
        const used = new Set(pairs.values())
        return said.map((drum) => ({ sure: drum.sure, right: used.has(drum) }))
      }),
      ...heard.chords.flatMap((each) =>
        chordRows(each)
          .filter(({ said }) => said !== 'nothing')
          .map(({ sure, lowest, third, rootAndThird }) => ({
            sure,
            right: lowest && (third === undefined || rootAndThird),
          })),
      ),
    ]
    const right = (from: number, to: number): number => {
      const its = judged.filter(({ sure }) => sure > from && sure <= to)
      const misses = its.filter((each) => !each.right).map(({ sure }) => `sure ${sure.toFixed(2)}`)
      return printed(`right of what is ${from} to ${to} sure`, its.length, misses)
    }
    const over = right(0.8, 1)
    expect(over).toBeGreaterThanOrEqual(0.9)
    expect(right(0, 0.8)).toBeLessThan(over)
    // What is wrong two times in three is better left out.
    const said = all().flatMap(({ playing: { notes, chords, strokes } }) =>
      [...notes, ...chords, ...strokes].map(({ sure }) => sure),
    )
    expect(said.filter((sure) => sure < 1 / 3)).toEqual([])
  })
})

describe('what is said of the set', () => {
  it('keeps to its limit and is read back as the notes, the chords and the strokes that were heard', () => {
    for (const { sound, playing } of all()) {
      const text = playingText(playing, sound.grid)
      expect(text.length, sound.name).toBeLessThanOrEqual(1600)
      const back = readBack(text, sound.grid)
      expect(back.issues, text).toEqual([])
      const { grid } = sound
      if (!grid) continue
      // A step is a third of a beat at the most where it is none of the straight ones.
      const at = (beat: number, sec: number): boolean =>
        Math.abs(beat - (sec * grid.bpm) / 60) < 0.3
      for (const { note, beat } of back.notes) {
        const its = playing.notes.some(
          (each) => Math.abs(each.note - note) < 1 && at(beat, each.atSec),
        )
        expect(its, `${sound.name}: ${note} on ${beat}, of\n${text}`).toBe(true)
      }
      for (const { voice, beat } of back.hits) {
        const its = playing.strokes.some(({ atSec, drums }) => {
          return (drums as readonly string[]).includes(voice) && at(beat, atSec)
        })
        expect(its, `${sound.name}: ${voice} on ${beat}, of\n${text}`).toBe(true)
      }
      expect(back.chords.map(([symbol]) => symbol)).toEqual(
        playing.chords.map(({ symbol }) => symbol),
      )
    }
  })
})
