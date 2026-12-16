// An instrument whose notes lie one after another in one file, from the bytes of
// its two files to sounds that are heard: each note has a pitch of its own and
// the frames that are its own.

import { describe, expect, it } from 'vitest'

import { readInstrumentFile } from '../instrument-file'
import { type LibraryInstrument, type LibrarySound } from '../types'
import { big, interleaved, toWhole } from './fixtures/byte-writer'
import { cafFile } from './fixtures/caf-writer'
import { type ExsZone, exsFile } from './fixtures/exs-writer'
import { heldFiles } from './fixtures/held-files'
import { dying, harmonics, hertz, laid, RATE, shaped, tone } from './fixtures/made-audio'

/** Six notes of nine tenths of a second, one begun every second. */
const NOTES = [48, 52, 55, 60, 64, 67]
const LONG = 39690
const [PATH, FRAMES] = ['/Library/Sounds/Small Piano/all.caf', NOTES.length * RATE]
const recording = laid(
  NOTES.length,
  NOTES.map((note, i) => [i, shaped(tone(0.9, hertz(note), harmonics(1, 5)), dying(2)), 0.4]),
)
const files = {
  [PATH]: cafFile({
    channels: 1,
    data: interleaved(big(), [recording], (to, sample) => to.whole(toWhole(sample, 16), 2)),
  }),
}

const zones = NOTES.map((note, i): ExsZone => {
  const from = i * RATE
  return {
    ...{
      name: `Note ${note}`,
      root: note,
      keys: [note - 1, note + 1],
      frames: [from, from + LONG],
    },
    // The second goes round in itself. The loop of the third goes on behind its end.
    ...(i === 1 && { loops: true, loop: [from + 10000, from + 30000] as const }),
    ...(i === 2 && { loops: true, loop: [from + 10000, from + RATE] as const }),
  }
})

async function smallPiano() {
  const host = heldFiles(files)
  const bytes = exsFile({
    samples: [{ folder: '/Library/Sounds/Small Piano', file: 'all.caf', frames: FRAMES }],
    zones,
  })
  const read = await readInstrumentFile(bytes, 'exs', host, 'Small Piano')
  return { host, read: read as LibraryInstrument }
}

describe('an instrument that cuts its notes out of one file', () => {
  it('has a sound for each of them, at its own pitch', async () => {
    const { host, read } = await smallPiano()
    expect(read).toMatchObject({ name: 'Small Piano', made: 'exs', lowNote: 47, highNote: 68 })
    expect(new Set(read.zones.map(({ sound }) => sound)).size).toBe(NOTES.length)
    read.zones.forEach(({ sound, rootNote, startFrame, endFrame }, i) => {
      const { name, heard } = host.library.get(sound) as LibrarySound
      expect([name, rootNote]).toEqual([`Note ${NOTES[i]}`, NOTES[i]])
      expect(heard.pitch?.value).toBeCloseTo(NOTES[i], 1)
      expect(heard.seconds).toBe(0.9)
      // A sound is a note from its first frame to its last.
      expect([startFrame, endFrame]).toEqual([undefined, undefined])
    })
    // Asked for by its path, and its path from the folder that is called as the instrument is.
    expect(host.asked.map(({ stretch }) => stretch)).toEqual(
      NOTES.map((_, i) => ({ from: i * RATE, to: i * RATE + LONG })),
    )
    expect(host.asked[0].named).toEqual({
      ...{ name: 'all.caf', beside: 'all.caf', whole: PATH, frames: FRAMES, sampleRate: RATE },
    })
  })

  it('plays of each the frames that are its own', async () => {
    const { host, read } = await smallPiano()
    read.zones.forEach(({ sound }, i) => {
      const [channel, ...more] = host.samplesOf(sound)
      expect([channel.length, more.length]).toEqual([LONG, 0])
      const written = recording.slice(i * RATE, i * RATE + LONG)
      const furthest = channel.reduce(
        (most, sample, at) => Math.max(most, Math.abs(sample - written[at])),
        0,
      )
      // What sixteen bits can be off by: half a step.
      expect(furthest).toBeLessThanOrEqual(1.0001 / 2 ** 16)
    })
  })

  it('goes round where a loop lies in the note, and says so where one does not', async () => {
    const { read } = await smallPiano()
    expect(read.zones.map(({ loop }) => loop)).toEqual([
      ...[undefined, { startFrame: 10000, endFrame: 30000 }],
      ...[undefined, undefined, undefined, undefined],
    ])
    expect(read.notes).toEqual([
      'The file also asks for what is not kept: loops that lie outside of what is played.',
    ])
  })

  it('says only once of two loops that neither lies in its note', async () => {
    const bytes = exsFile({
      samples: [{ folder: '/Library/Sounds/Small Piano', file: 'all.caf', frames: FRAMES }],
      zones: [
        // One goes on behind its own note, and the other behind the end of the file.
        { frames: [0, LONG], loops: true, loop: [10000, RATE] },
        { frames: [5 * RATE, 7 * RATE], loops: true, loop: [6 * RATE, 7 * RATE] },
      ],
    })
    const read = await readInstrumentFile(bytes, 'exs', heldFiles(files), 'Small Piano')
    expect((read as LibraryInstrument).notes).toEqual([
      'The file also asks for what is not kept: loops that lie outside of what is played.',
    ])
  })
})
