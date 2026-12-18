// A written piece made into a WAV file by a program: checked, rendered on every
// core, measured, and written with its picture and its notes beside it.
//
//   node first-piece.ts first-light.json

import { readFile, writeFile } from 'node:fs/promises'

import { encodeWav } from '@kieranklaassen/live-mix'
import {
  checkPiece,
  issueLine,
  midiOf,
  renderPiece,
  reportPiece,
  reportText,
  sheetOf,
} from '@kieranklaassen/live-mix/headless'
import { Pool } from '@kieranklaassen/live-mix/node'

const [, , file = 'first-light.json'] = process.argv
const { piece: written } = JSON.parse(await readFile(file, 'utf8'))

// Every mistake at once, each with its place. `document` is the piece as it is to be kept.
const { piece, document, issues } = await checkPiece(written)
for (const issue of issues) console.log(`${issue.kind}: ${issueLine(issue)}`)
if (!piece || !document) throw new Error('Nothing was made. Put right what is wrong first.')

// One thread for each core. Without `workers` everything happens on this one.
const pool = new Pool()
try {
  const rendered = await renderPiece(piece, {
    workers: pool,
    onProgress: ({ done }) => console.error(`${Math.round(done * 100)}%`),
  })
  const { report, picture } = await reportPiece(rendered, document, { workers: pool })

  // The dither is drawn from a seed, so the same piece gives the same bytes.
  const wav = encodeWav(rendered.audio, { bitDepth: 24, dither: { seed: 1 } })
  await writeFile('first-light.wav', new Uint8Array(wav))
  await writeFile('first-light.png', await picture())
  // Its notes as a MIDI file, for a program that music is written with.
  await writeFile('first-light.mid', midiOf(await sheetOf(piece, { workers: pool })))
  console.log(reportText(report))
} finally {
  await pool.close()
}
