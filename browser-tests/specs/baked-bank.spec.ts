// What a bake writes for a game, in a browser. The files are packed by a program
// and read by a decoder that both know nothing of this package, and either of
// them may leave a little off at the front or put something before it. A phrase
// that comes late stumbles, and a bed that does not meet itself ticks each time
// it goes round, so both are measured with the decoder that a player has.

import { execFile } from 'node:child_process'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

import { expect, type Page, test } from '@playwright/test'
import { encodeWav } from '@kieranklaassen/live-mix'

import { collectPageErrors } from './page-errors'

const run = promisify(execFile)
const root = fileURLToPath(new URL('../..', import.meta.url))
/** Where the banks are baked, under the root, which the page is served from. */
const PLACE = 'tmp/baked-banks'
const baseOf = (format: string): string => `/${PLACE}/${format}/game_audio/harbour/`

/** What each thing in the bank sounds at, in Hz. */
const TONES = { music: 261.6256, bed: 900, door: 1500, line: 440 }

const toned = (pitch: number, more: object): object => ({
  ...{ title: 'Tone', seconds: 0.5, layers: { tone: { kind: 'tone', pitch } } },
  ...more,
})

const BANK = {
  title: 'Harbour',
  sounds: { door: { sound: toned(TONES.door, {}), level: -20 } },
  music: {
    village: {
      piece: {
        ...{ tempo: 120, form: 'a', loop: true },
        // Quiet enough that the limiter of the game has nothing to hold. What it
        // holds before a line would be missing in how far things step back for it.
        mix: { loudness: -24 },
        parts: {
          // A pure sine for as long as its key is down.
          low: {
            sound: 'fm-bass',
            params: {
              ...{ depth: 0, body: 0, sub: 0, feedback: 0, bite: 0.01 },
              ...{ decay: 20, release: 0.05, glide: 0 },
            },
          },
          hat: { sound: 'drum-kit' },
          beat: { sound: 'drum-kit' },
        },
        sections: {
          a: {
            bars: 1,
            play: {
              low: 'C4:4',
              hat: { steps: { hat: 'x.x.x.x.x.x.x.x.' } },
              beat: { steps: { kick: 'x.......x.......', snare: '....x.......x...' } },
            },
          },
        },
      },
      layers: { beat: { parts: ['beat'] } },
    },
  },
  ambience: {
    night: {
      beds: { wind: { sound: toned(TONES.bed, { loop: true, seconds: 2 }), level: -20 } },
    },
  },
  lines: { welcome: { file: './welcome.wav' } },
}

/** Whether there was a program here that packs sound. */
let packs = false

test.beforeAll(async () => {
  test.setTimeout(300_000)
  const folder = join(root, PLACE)
  await rm(folder, { recursive: true, force: true })
  await mkdir(folder, { recursive: true })
  const spoken = Float32Array.from({ length: 2 * 48_000 }, (_, i) => {
    return 0.2 * Math.sin((2 * Math.PI * TONES.line * i) / 48_000)
  })
  const line = encodeWav({ channels: [spoken], sampleRate: 48_000 })
  await writeFile(join(folder, 'welcome.wav'), new Uint8Array(line))
  await writeFile(join(folder, 'bank.json'), JSON.stringify(BANK))
  for (const format of ['wav', 'opus', 'mp3']) {
    const program = [join(root, 'dist/node/cli.js'), 'bake-game-audio', 'bank=bank.json']
    await run(process.execPath, [...program, `format=${format}`, '--out', format], { cwd: folder })
  }
  packs = (await readFile(join(root, baseOf('opus'), 'bank.json'), 'utf8')).includes('.webm"')
})

async function harness(page: Page): Promise<string[]> {
  const errors = collectPageErrors(page)
  await page.goto('/browser-tests/harness/index.html')
  await page.waitForSelector('body[data-harness="ready"]')
  return errors
}

test('a page that hands in nothing but the bank plays it', async ({ page }) => {
  const errors = await harness(page)
  const state = await page.evaluate(
    (base) => window.liveMixHarness.playBakedBank(base),
    baseOf('opus'),
  )
  expect(state).toEqual({
    ...{ running: 'running', music: 'village', missing: [] },
    played: expect.objectContaining({ door: 1 }),
  })
  expect(errors).toEqual([])
})

test('the music, the bed and the door are heard, and the first two step back for a line', async ({
  page,
}) => {
  await harness(page)
  const { before, door, line } = await page.evaluate(
    ([base, tones]) => window.liveMixHarness.hearBakedBank(base, tones),
    [baseOf('opus'), TONES] as const,
  )
  test.info().annotations.push({ type: 'dB', description: JSON.stringify({ before, door, line }) })
  expect(before.music).toBeGreaterThan(-40)
  expect(before.bed).toBeGreaterThan(-40)
  expect(door.door - before.door).toBeGreaterThan(30)
  expect(line.line - before.line).toBeGreaterThan(30)
  // As much as the engine turns each of them down for a voice.
  expect(line.music - before.music).toBeCloseTo(-9, 0)
  expect(line.bed - before.bed).toBeCloseTo(-6, 1)
})

/** How the bed of the bank goes round in the page. */
const bedIn = (
  page: Page,
  format: string,
  options: { whole?: boolean; sampleRate?: number } = {},
): Promise<{ gap: number; click: number }> =>
  page.evaluate(([base, how]) => window.liveMixHarness.measureBakedBed(base, how), [
    baseOf(format),
    options,
  ] as const)

/** Holds the bed to meet itself at the rate of its file, and at the other one that many players have. */
async function meetsItself(page: Page, format: string): Promise<void> {
  const beds = [await bedIn(page, format), await bedIn(page, format, { sampleRate: 44_100 })]
  test.info().annotations.push({ type: 'bed', description: JSON.stringify(beds) })
  for (const { gap, click } of beds) {
    expect.soft(gap, 'dB the quietest moment is under the others').toBeLessThan(0.5)
    expect.soft(click, 'times the sharpest bend is sharper than the others').toBeLessThan(2)
  }
}

test('a bed that is a WAV file meets itself with no gap and no click', async ({ page }) => {
  await harness(page)
  await meetsItself(page, 'wav')
})

for (const format of ['opus', 'mp3']) {
  test.describe(`packed as ${format}`, () => {
    test.beforeEach(() => {
      test.skip(!packs, 'Only ffmpeg packs sound, and there is none here.')
    })

    test('a phrase begins where the WAV of it begins', async ({ page }) => {
      await harness(page)
      const layers = await page.evaluate(
        ([base, wav]) => window.liveMixHarness.measurePackedPhrase(base, wav),
        [baseOf(format), baseOf('wav')] as const,
      )
      test.info().annotations.push({ type: 'phrase', description: JSON.stringify(layers) })
      expect(Object.keys(layers).sort()).toEqual(['beat', 'main'])
      for (const [layer, { lateMs, under, short }] of Object.entries(layers)) {
        expect.soft(Math.abs(lateMs), `${layer}: ms it is late`).toBeLessThan(1)
        expect.soft(under, `${layer}: dB what differs is under it`).toBeGreaterThan(15)
        expect.soft(short, `${layer}: frames it is short`).toBe(0)
      }
    })

    test('a bed meets itself with no gap and no click', async ({ page }) => {
      await harness(page)
      await meetsItself(page, format)
      // Were what is around the sound in the file played too, it would be told by this.
      expect((await bedIn(page, format, { whole: true })).click).toBeGreaterThan(2)
    })
  })
}
