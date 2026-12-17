// Measures how long the engine takes over a whole piece with no browser, and how
// much memory: three minutes in eight parts, played by instruments that ship
// with the package, with effects, two spaces and a chain on the mix. It is
// rendered on threads and measured by the report, as `make_music` does it.
//
// It plays the build in `dist/`, because the threads need the script that is
// built for them. Build first: `pnpm build`. What it says is of this machine, as
// busy as it is now.
//
// Usage: node scripts/measure-headless.mjs [--threads <number>] [--within <seconds>]
//
//        --threads is one for each core when nothing is said. With --within it ends
//        with 1 when rendering and measuring together took longer.

import { existsSync } from 'node:fs'
import { availableParallelism, cpus } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const { values } = parseArgs({
  options: { threads: { type: 'string' }, within: { type: 'string' } },
})
const threads = values.threads === undefined ? undefined : Number(values.threads)
const within = values.within === undefined ? Infinity : Number(values.within)
if (Number.isNaN(within) || (threads !== undefined && !(threads >= 1))) {
  throw new Error('--threads and --within each take a number')
}
if (!existsSync(join(dist, 'node/pool-worker.js'))) {
  throw new Error('There is no build in dist/. Run `pnpm build` first.')
}

/** Seventy-two bars at 96 beats a minute: 180 seconds. */
const PIECE = {
  title: 'Three minutes to measure',
  tempo: 96,
  key: 'D minor',
  seed: 4,
  parts: {
    keys: { sound: 'felt-piano', pan: -0.2, send: { room: -14 } },
    tune: { sound: 'clarinet', effects: [{ device: 'tape' }], send: { room: -12, echo: -18 } },
    bass: { sound: 'string-bass', effects: [{ device: 'analog-drive' }] },
    drums: { sound: 'drum-kit', group: 'beat' },
    strings: { sound: 'chamber-strings', send: { room: -10 } },
    choir: { sound: 'choir', pan: 0.2, send: { room: -10 } },
    mallets: { sound: 'mallets', pan: 0.35, group: 'beat', send: { echo: -14 } },
    guitar: { sound: 'acoustic-guitar', pan: -0.4, send: { room: -14 } },
  },
  groups: { beat: { effects: [{ device: 'compressor', params: { threshold: -20, ratio: 3 } }] } },
  spaces: {
    room: { device: 'hall-reverb', preset: 'Room' },
    echo: { device: 'tape-echo', params: { mix: 1, time: 312 } },
  },
  sections: {
    A: {
      bars: 8,
      chords: 'Dm9 | Bbmaj7 | F/A | C | Gm9 | Dm/F | Bbmaj7 | A7sus4 A7',
      play: {
        keys: { follow: 'chords', range: ['A2', 'F4'], rhythm: 'x..x..x.', step: 0.5 },
        bass: { follow: 'bass', every: 2 },
        strings: { follow: 'chords', range: ['D4', 'D5'] },
        guitar: { follow: 'arp', range: ['D3', 'A4'], step: 0.5 },
      },
    },
    B: {
      like: 'A',
      play: {
        tune: 'A4:1.5 G4:.5 F4:1 E4 | D4:3 r:1 | C5:1.5 A4:.5 F4:1 A4 | G4:3 r:1 | Bb4:1.5 A4:.5 G4:1 F4 | A4:3 r:1 | D5:1 C5 Bb4 A4 | G4:2 A4',
        drums: {
          step: 0.5,
          steps: { kick: 'x..x.x..', snare: '..x...x.', 'closed hat': 'xoxoxoxo' },
        },
        mallets: { follow: 'arp', range: ['A4', 'E6'], step: 0.25, order: 'updown' },
      },
      moves: { 'tune.dynamics': ['mp', 'f', 'mf'] },
    },
    C: {
      like: 'B',
      play: { choir: { follow: 'chords', range: ['F3', 'C5'] } },
      moves: { 'room.level': [-2, 2], 'mix.level': [0, 1.5] },
    },
  },
  form: 'A B C A B C B C A',
  mix: {
    effects: [
      { device: 'ambient-eq', params: { lowCut: 28, low: 2, body: -3, presence: -1 } },
      { device: 'compressor', params: { threshold: -18, ratio: 1.5, knee: 10 } },
      { device: 'tape', preset: 'Mastering deck' },
      { device: 'saturator', params: { curve: 'Hard', driveDb: 7.7, outputDb: -7.7 } },
    ],
  },
}

const from = (entry) => import(pathToFileURL(join(dist, entry)).href)
const { checkPiece, issueLine, renderPiece, reportPiece } = await from('headless/index.js')
const { Pool } = await from('node/index.js')

const { piece, document, issues } = await checkPiece(PIECE)
for (const issue of issues) console.error(`${issue.kind}: ${issueLine(issue)}`)
if (!piece || !document) throw new Error('The piece this measures with is wrong.')

const pool = new Pool({ threads })
try {
  const began = performance.now()
  const rendered = await renderPiece(piece, { workers: pool })
  const made = performance.now()
  const { report } = await reportPiece(rendered, document, { workers: pool })
  const done = performance.now()

  const { userCPUTime, systemCPUTime, maxRSS } = process.resourceUsage()
  const say = (value, digits = 1) => value.toFixed(digits)
  const music = rendered.audio.channels[0].length / rendered.audio.sampleRate
  const lines = [
    `${say(music)} s of music in ${rendered.parts.length} parts, ${report.problems.length} problems found`,
    `rendered in ${say((made - began) / 1000)} s, measured in ${say((done - made) / 1000)} s`,
    `processor time ${say((userCPUTime + systemCPUTime) / 1e6)} s, at most ${say(maxRSS / 1024, 0)} MB`,
    `on ${pool.width} threads of ${availableParallelism()}, ${cpus()[0]?.model ?? 'a processor'}, Node ${process.versions.node}`,
  ]
  console.log(lines.join('\n'))
  if ((done - began) / 1000 > within) {
    console.error(`That is longer than ${within} s.`)
    process.exitCode = 1
  }
} finally {
  await pool.close()
}
