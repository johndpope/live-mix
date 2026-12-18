// The file that says whom to name for the sounds beside it: it can be the makers'
// own, a person's, or one that was written when the sounds were fetched, and be
// written the way that any program writes a text.

import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { inline } from '../../headless/jobs'
import { ASKS, checkCredit, NAME, readCredits, toBeSaid } from '../library/credits'
import { Reader } from '../library/read-file'
import { Tally } from '../library/scan-report'
import { type Credit, READERS } from '../library/store'

let root: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'live-mix-credits-'))
})

afterEach(async () => {
  await rm(root, { recursive: true })
})

/** Looks through the folder with the file as it lies there, after what was kept of it before. */
async function lookedAfter(...before: readonly Credit[]): Promise<Credit[]> {
  const { size, mtimeMs: changedMs } = await stat(join(root, NAME))
  const files = new Map([[NAME, { path: NAME, size, changedMs }]])
  const reader = new Reader(inline, () => null)
  const { signal } = new AbortController()
  return readCredits({ reader, root, signal }, files, before, new Tally())
}

/** What is asked for where a file with these bytes lies. */
async function askedBy(...parts: readonly Uint8Array[]): Promise<string | null> {
  await writeFile(join(root, NAME), Buffer.concat(parts))
  const [credit] = await lookedAfter()
  return credit.say
}

const WORDS = 'Zoë Müller, “Café”'
const LINES = `Thanks to all.\r\n${ASKS}${WORDS}\r\nAnd that is it.\r\n`
/** The same text as an older program on Windows writes it, with a byte for each letter and quotation mark. */
const oneByteEach = (text: string): Uint8Array =>
  Buffer.from(text.replaceAll('“', '\x93').replaceAll('”', '\x94'), 'latin1')
const inUtf16 = (text: string): Buffer => Buffer.from(`\ufeff${text}`, 'utf16le')

describe('whom a file says to name', () => {
  it('is read whatever the file is written in', async () => {
    const written = {
      ...{ 'UTF-8': Buffer.from(LINES), 'UTF-8 with a mark': Buffer.from(`\ufeff${LINES}`) },
      'a byte for each': oneByteEach(LINES),
      ...{ 'UTF-16': inUtf16(LINES), 'UTF-16, the high byte first': inUtf16(LINES).swap16() },
    }
    for (const [how, bytes] of Object.entries(written)) {
      expect({ how, says: await askedBy(bytes) }).toEqual({ how, says: WORDS })
    }
    expect(await askedBy(Buffer.from(`\ufeff${ASKS}${WORDS}`))).toBe(WORDS)
  })

  it('is read where a line of ours is behind what its makers wrote another way', async () => {
    const ours = Buffer.from(`\n${toBeSaid({ name: 'Küche', credit: WORDS })}`)
    expect(await askedBy(oneByteEach('Für die Küche.\r\n'), ours)).toBe(WORDS)
    expect(await askedBy(inUtf16('Für die Küche.\r\n'), ours)).toBe(WORDS)
    expect(await askedBy(oneByteEach(`${ASKS}Käthe`), ours)).toBe(WORDS)
    expect(await askedBy(oneByteEach('Für die Küche.\r\n'))).toBeNull()
  })

  it('is read once more where an older version read it, which lost some of its letters', async () => {
    expect(await askedBy(oneByteEach(LINES))).toBe(WORDS)
    const [{ readers, ...now }] = await lookedAfter()
    expect(readers).toBe(READERS)
    const lost = { ...now, say: WORDS.replace(/[^ -~]/g, '\ufffd') }
    for (const older of [lost, { ...lost, readers: READERS - 1 }]) {
      expect(await lookedAfter(older)).toEqual([{ ...now, readers }])
    }
    // What this version has kept is not looked into again.
    expect(await lookedAfter({ ...lost, readers })).toEqual([{ ...lost, readers }])
  })
})

describe('what its makers ask to be said', () => {
  it('is refused where it is longer than what is repeated of it', () => {
    const most = 'x'.repeat(500)
    expect(() => {
      checkCredit(` ${most}\n`)
      checkCredit()
    }).not.toThrow()
    expect(() => {
      checkCredit(`${most}x`)
    }).toThrow(
      'What its makers want said is 501 letters long, and 500 is the most that is repeated. Give the words that they ask for, and not all of a licence.',
    )
  })
})
