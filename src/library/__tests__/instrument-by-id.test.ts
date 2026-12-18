// An instrument's file that names a sound of the library by its id, wherever
// that lies: what is asked for then, and what is said where it is missing.

import { describe, expect, it } from 'vitest'

import { readInstrumentFile } from '../instrument-file'
import { type NamedSound, type NamedStretch } from '../instrument-host'
import { type LibraryInstrument, type LibrarySound } from '../types'
import { madeSound } from './made-sounds'

const low = madeSound('Mine/Low Pluck.wav', { number: 1, seconds: 2 })
const high = madeSound('Mine/High Pluck.wav', { number: 2, seconds: 2 })
const NOBODYS = 'lib:abcdefgh2345'

/** A library that has these sounds and no file, and what it was asked for. */
function libraryOf(...sounds: readonly LibrarySound[]) {
  const asked: { readonly named: NamedSound; readonly stretch?: NamedStretch }[] = []
  return {
    asked,
    include: () => Promise.resolve(undefined),
    sound: (named: NamedSound, stretch?: NamedStretch) => {
      asked.push({ named, ...(stretch && { stretch }) })
      return Promise.resolve(sounds.find(({ id }) => id === named.id))
    },
  }
}

async function read(
  text: string,
  host = libraryOf(low, high),
  kind: 'sfz' | 'dspreset' = 'sfz',
): Promise<LibraryInstrument> {
  const made = await readInstrumentFile(text, kind, host, 'Two Plucks')
  if (!('zones' in made)) throw new Error(JSON.stringify(made))
  return made
}

describe('a sound that an instrument names by its id', () => {
  it('is asked for by that alone, with the name that stands beside it', async () => {
    const host = libraryOf(low, high)
    const text = [
      `<region> key=48 sample=${low.id} tune=-7 // Low Pluck`,
      `<region> key=60 sample=${high.id}`,
    ].join('\n')
    const { zones, notes } = await read(text, host)
    expect(zones).toMatchObject([
      { sound: low.id, rootNote: 48, tuneCents: -7 },
      { sound: high.id, rootNote: 60 },
    ])
    expect(notes).toEqual([])
    expect(host.asked).toEqual([
      { named: { name: 'Low Pluck', id: low.id } },
      { named: { name: high.id, id: high.id } },
    ])
  })

  it('may have the path before it that a file has for all of its sounds', async () => {
    const text = [
      '<control> default_path=../Samples/',
      `<region> key=48 sample=${low.id} // Low Pluck`,
    ].join('\n')
    expect((await read(text)).zones).toMatchObject([{ sound: low.id }])
  })

  it('may be one of a file of another kind', async () => {
    const text = `<DecentSampler><groups><group>
      <sample path="${high.id}" rootNote="60" loNote="50" hiNote="70"/>
    </group></groups></DecentSampler>`
    expect((await read(text, undefined, 'dspreset')).zones).toMatchObject([{ sound: high.id }])
  })

  it('is told by its name where the library has it not, and by its id where nobody wrote a name', async () => {
    const text = [
      `<region> key=48 sample=${low.id} // Low Pluck`,
      `<region> key=60 sample=${NOBODYS} // Old Pluck`,
    ]
    expect((await read(text.join('\n'))).notes).toEqual([
      '1 of its 2 sounds was not found: "Old Pluck".',
    ])
    const unnamed = text.join('\n').replace(' // Old Pluck', '')
    expect((await read(unnamed)).notes).toEqual([`1 of its 2 sounds was not found: "${NOBODYS}".`])
    expect(await readInstrumentFile(text.join('\n'), 'sfz', libraryOf(), 'Two Plucks')).toEqual({
      refused: 'None of the 2 sounds it names was found. The first is "Low Pluck".',
    })
  })

  it('is not called by a comment that stands under it', async () => {
    const text = [
      `<region> key=60 sample=${NOBODYS}`,
      '// The low one is the older of the two.',
      `<region> key=48 sample=${low.id} // Low Pluck`,
    ]
    expect((await read(text.join('\n'))).notes).toEqual([
      `1 of its 2 sounds was not found: "${NOBODYS}".`,
    ])
  })

  it('is read in a moment where a comment names thousands of them', async () => {
    const text = `//${` ${NOBODYS}`.repeat(60_000)}\n<region> key=48 sample=${low.id}`
    expect((await read(text)).zones).toMatchObject([{ sound: low.id }])
  })

  it('is asked for in stretches where several of it are played', async () => {
    const host = libraryOf(low)
    const text = [
      `<region> key=48 sample=${low.id} offset=100 end=999 // Low Pluck`,
      `<region> key=50 sample=${low.id} offset=2000 end=2999 // Low Pluck`,
    ]
    await read(text.join('\n'), host)
    const named = { name: 'Low Pluck', id: low.id }
    // The format names the last frame that sounds, and a stretch the one after it.
    expect(host.asked).toEqual([
      { named, stretch: { from: 100, to: 1000 } },
      { named, stretch: { from: 2000, to: 3000 } },
    ])
  })

  it('is asked for with what is done to its samples, where the file says that behind the id', async () => {
    const host = libraryOf(low, high)
    const text = [
      // Without this each is asked for once more, for where its own file has it repeat.
      '<global> loop_mode=no_loop',
      `<region> key=48 sample=${low.id} turned 300 faded 480 offset=100 end=999 // Low Pluck`,
      `<region> key=50 sample=${high.id} faded 96`,
      `<region> key=52 sample=${high.id} turned 0`,
      `<region> key=54 sample=${high.id} offset=7`,
    ]
    await read(text.join('\n'), host)
    const all = { from: 0, to: Number.MAX_SAFE_INTEGER }
    expect(host.asked).toEqual([
      {
        named: { name: 'Low Pluck', id: low.id },
        stretch: { from: 100, to: 1000, turned: 300, fade: 480 },
      },
      // Another sound than the recording itself, so it is asked for also where all of it is played.
      { named: { name: high.id, id: high.id }, stretch: { ...all, fade: 96 } },
      { named: { name: high.id, id: high.id }, stretch: { ...all, turned: 0 } },
      { named: { name: high.id, id: high.id } },
    ])
  })
})
