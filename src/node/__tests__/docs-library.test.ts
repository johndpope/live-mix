// The calls on the page about a person's own sounds, each sent as it stands in
// its file to the tool that the page sends it to, over a folder with sounds of
// the names in it, which are made here. What the page tells of an answer is in
// that answer, but for what hangs on how the recordings sound.

import { readFileSync } from 'node:fs'

import { afterAll, beforeAll, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { labelSound } from '../../headless/tools/label-sound'
import { makeInstrument } from '../../headless/tools/make-instrument'
import { makeMusic } from '../../headless/tools/make-music'
import { callTool, type HeadlessTool } from '../../headless/tools/tool'
import { laid, thump, tick } from '../../library/__tests__/fixtures/made-audio'
import { noteName } from '../../library/entry'
import { pluck } from '../../library/instruments/__tests__/made-plucks'
import { type Attic, atticOf, RECORDINGS } from './instrument-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

/** A beat of the loop, in seconds. */
const BEAT = 60 / 92
const { 'Machine/BD 04.wav': kick, 'Machine/SD 1.wav': snare } = RECORDINGS

let attic: Attic
beforeAll(async () => {
  readAssetsFromSource()
  attic = await atticOf({
    // Eight files of single notes, which are put together by their names.
    ...Object.fromEntries(
      [36, 43, 48, 55, 60, 67, 72, 79].map((key) => {
        return [`Dusty Room/Piano/Upright ${noteName(key)}.wav`, () => pluck({ key }, 1.6)]
      }),
    ),
    'Dusty Room/Loops/Dusty break 92 bpm.wav': () =>
      laid(
        8 * BEAT,
        Array.from({ length: 8 }, (_, i) => [i * BEAT, i % 2 === 0 ? kick() : snare()]),
      ),
    'Dusty Room/Drums/Soft kick.wav': () => thump(110, 49, 0.9),
    ...{ 'Attic/BD 04.wav': kick, 'Attic/SD 1.wav': snare },
    'Attic/SD 2.wav': RECORDINGS['Machine/SD 2.wav'],
    'Attic/CP 1.wav': () => tick(0.2, 0.6, 23),
    ...{ 'Attic/CH 1.wav': () => tick(0.06, 0.4, 21), 'Attic/CH 2.wav': () => tick(0.06, 0.4, 24) },
    'Attic/CH 3.wav': () => tick(0.06, 0.4, 25),
    'Other attic/OH 1.wav': () => tick(0.7, 0.4, 22),
    'Other attic/CY 1.wav': () => tick(1.6, 0.6, 26),
  })
})
afterAll(async () => {
  setAssetReader(undefined)
  await attic.close()
})

/** What the tool answers to the example of that name, with more beside it. */
async function answered(tool: HeadlessTool, name: string, more: JsonObject = {}): Promise<string> {
  const file = new URL(`../../../examples/library/${name}.json`, import.meta.url)
  const sent = JSON.parse(readFileSync(file, 'utf8')) as JsonObject
  const { text, failed } = await callTool(tool, { ...sent, ...more }, attic.host)
  expect(failed, text).toBeUndefined()
  return text
}

it('window.json plays an instrument and a loop, which is cut to the tempo of the piece', async () => {
  expect(await answered(makeMusic, 'window', { check: true })).toContain(
    '- sections.A.play.break and sections.B.play.break: "Dusty break 92 bpm" is a loop: it holds 8 beats at 92 BPM and is cut at its hits to play at 88\n',
  )
})

it('no-note.json takes the note away that was heard', async () => {
  expect(await answered(labelSound, 'no-note')).toContain(
    '- note: none (before: G1, by its sound)\n',
  )
})

it('kit.json is a kit out of two folders', async () => {
  const text = await answered(makeInstrument, 'kit')
  expect(text).toMatch(
    /^"attic machine" is made: a kit of 6 drums out of 9 recordings, which stay where they are \(attic machine@1, lib:[a-z2-7]{12}\)\.\n/,
  )
  for (const line of [
    '- kick: "BD 04" (tune 2)',
    '- snare: "SD 1" and "SD 2" in turn',
    '- closed hat: "CH 1", "CH 2" and "CH 3" in turn. It stops the open hat',
    '- crash: "CY 1"',
  ]) {
    expect(text.split('\n')).toContain(line)
  }
})
