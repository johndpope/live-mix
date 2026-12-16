// Measures how well a folder of sounds is labelled when nothing but the sounds
// themselves says what they are. It renders the labelled set of the tests (every
// drum of the stock kits struck once, pitched instruments at two or three keys,
// drum loops, loops with notes in them, and noise and weather), whose truth is
// what was played. It writes each as a WAV file with no name but a number, adds
// the folder to a library as a person's own folder is added, and compares what
// the library says with what was played. docs/sound-library.md carries the
// figures. It runs the sources as they are, not a build of them.
//
// Usage: node scripts/measure-library.mjs [--misses]
//
//        --misses lists what was wrong, by what was played.
//
// It ends with 1 where a floor is not held. A floor is what the scan was built
// to reach: loops told from what is played once 95 in a hundred, the note of a
// pitched sound within 50 cents 95 (an octave off is a miss), and the tempo of a
// drum loop within 2 percent 90 (its half and its double count as right). The
// rest is told with no floor, since a sound alone leaves it a guess.

import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { cpus, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

import { build } from 'esbuild'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { values } = parseArgs({ options: { misses: { type: 'boolean', default: false } } })
const seconds = (since) => ((performance.now() - since) / 1000).toFixed(1)

/** What is needed of the sources, as one script in `folder`. */
async function sources(folder) {
  const outfile = join(folder, 'sources.mjs')
  // The devices' files are found from where this one of the sources lies.
  const from = pathToFileURL(join(root, 'src/dsp/__tests__/render-support.ts')).href
  await build({
    stdin: {
      contents: `
        export { encodeWav } from './src/core/render/encode'
        export { inline } from './src/headless/jobs'
        export { SURE } from './src/headless/tools/say-entry'
        export { soundId } from './src/library/entry'
        export { renderedSet } from './src/library/__tests__/rendered-set'
        export { DiskLibrary } from './src/node/library/disk-library'`,
      resolveDir: root,
    },
    define: { 'import.meta.url': JSON.stringify(from) },
    ...{ outfile, bundle: true, format: 'esm', platform: 'node', target: 'es2022' },
  })
  return import(pathToFileURL(outfile).href)
}

/** Whether a tempo is right to 2 percent, or its half or its double is. */
const inTime = (bpm, tempo) =>
  [0.5, 1, 2].some((times) => Math.abs(bpm / (times * tempo) - 1) <= 0.02)

/** What is asked of a sound: of which sounds, whether it is right, and what to print where it is not. */
const QUESTIONS = [
  {
    what: 'A loop or played once',
    floor: 0.95,
    right: ({ is, truth }) => is.loop.value === truth.loop,
    said: ({ is }) => (is.loop.value ? 'a loop' : 'played once'),
  },
  {
    what: 'The note of a pitched sound that is played once, within 50 cents',
    floor: 0.95,
    of: ({ truth }) => !truth.loop && truth.note !== undefined,
    right: ({ is, truth }) => Math.abs((is.note?.value ?? Infinity) - truth.note) <= 0.5,
    said: ({ is }) => is.note?.value.toFixed(2),
  },
  {
    what: 'The tempo of a drum loop, within 2 percent',
    floor: 0.9,
    of: ({ truth }) => truth.loop && truth.family === 'beat' && truth.tempo !== undefined,
    right: ({ is, truth }) => inTime(is.tempo?.value ?? 0, truth.tempo),
    said: ({ is }) => is.tempo?.value.toFixed(1),
  },
  {
    what: 'The tempo of a loop with notes, within 2 percent',
    of: ({ truth }) => truth.loop && truth.family !== 'beat' && truth.tempo !== undefined,
    right: ({ is, truth }) => inTime(is.tempo?.value ?? 0, truth.tempo),
    said: ({ is }) => is.tempo?.value.toFixed(1),
  },
  {
    what: 'The key of a loop with several notes',
    of: ({ truth }) => truth.loop && truth.key !== undefined,
    right: ({ is, truth }) =>
      is.key?.value.root === truth.key.root && is.key.value.mode === truth.key.mode,
    said: ({ is }) => is.key && `${is.key.value.root} ${is.key.value.mode}`,
  },
  {
    what: 'What it is: a kick, strings, a texture and so on',
    right: ({ is, truth }) => is.family.value === truth.family,
    said: ({ is }) => is.family.value,
  },
  {
    what: 'The same, of what is told without a "perhaps"',
    of: ({ is, enough }) => is.family.sure >= enough,
    right: ({ is, truth }) => is.family.value === truth.family,
    said: ({ is }) => is.family.value,
  },
]

const folder = await mkdtemp(join(tmpdir(), 'live-mix-library-'))
try {
  const { DiskLibrary, encodeWav, inline, renderedSet, soundId, SURE } = await sources(folder)
  const sounds = join(folder, 'sounds')
  await mkdir(sounds)

  const rendering = performance.now()
  const made = []
  let lasting = 0
  for (const part of ['drums', 'notes', 'beats', 'phrases', 'noises']) {
    for (const { audio: channels, sampleRate, ...truth } of await renderedSet([part])) {
      // Floats keep the samples as they are, and with them the id. A number under a
      // thousand could be read as a tempo.
      const file = `${1000 + made.length}.wav`
      await writeFile(
        join(sounds, file),
        new Uint8Array(encodeWav({ channels, sampleRate }, { bitDepth: 32 })),
      )
      made.push({ id: soundId(channels, sampleRate), truth })
      lasting += channels[0].length / sampleRate
    }
  }
  const rendered = seconds(rendering)

  // Nothing else is done on this thread, so it need not be given back between two blocks.
  const workers = {
    width: 1,
    run: (name, job, run) => inline.run(name, job, { ...run, sliceMs: 0 }),
  }
  const library = await DiskLibrary.open({ home: join(folder, 'home'), workers, ffmpeg: null })
  const scanning = performance.now()
  await library.add(sounds)
  const scanned = seconds(scanning)
  // Less sure than SURE, the tools say a thing with a "perhaps".
  const told = made.map(({ id, truth }) => ({ is: library.get(id), truth, enough: SURE }))
  await library.close()

  const missing = told.filter(({ is }) => is === undefined)
  if (missing.length > 0) throw new Error(`${missing.length} sounds are not in the library.`)
  console.log(
    `${made.length} sounds of ${Math.round(lasting / 60)} minutes together, rendered in ${rendered} s ` +
      `and scanned in ${scanned} s on one thread of ${cpus()[0].model.trim()}`,
  )
  console.log('\n| What the library says of it | Right | Of | Floor |\n| --- | --- | --- | --- |')
  const wrong = []
  for (const { what, floor, of = () => true, right, said } of QUESTIONS) {
    const asked = told.filter(of)
    const missed = asked.filter((each) => !right(each))
    const share = 1 - missed.length / asked.length
    const percent = (part) => `${(100 * part).toFixed(1)} percent`
    console.log(
      `| ${what} | ${percent(share)} | ${asked.length} | ${floor ? `${100 * floor} percent` : 'none'} |`,
    )
    if (floor && share < floor) {
      process.exitCode = 1
      wrong.push(`${what}: ${percent(share)} is under its floor.`)
    }
    if (values.misses) {
      for (const each of missed)
        wrong.push(`${what}: ${each.truth.name} was told as ${said(each) ?? 'nothing'}`)
    }
  }
  if (wrong.length > 0) console.log(`\n${wrong.join('\n')}`)
} finally {
  await rm(folder, { recursive: true })
}
