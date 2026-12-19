// What the tests on a person's words share: a piece with something said of it,
// a reel and a trial, and a talk in which a model passes on what the person says
// and is told what comes of it.

import { noesOf, type NoTo } from '../listening/answered'
import { scoreOf } from '../listening/tally'
import { expect, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import {
  asDocument,
  keepReel,
  type ReelDocument,
  type ReelRecord,
  type TrialDocument,
} from '../listening/kept'
import { saidToIn } from '../listening/said-no'
import { type Label, type Verdict, verdictsRead } from '../listening/verdicts'
import {
  type PartReport,
  type PieceReport,
  type Problem,
  type Remark,
  type Report,
  type Score,
} from '../report'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { makeMusic } from '../tools/make-music'
import { callTool, type ToolAnswer } from '../tools/tool'
import { type KeptWork, type WorkKind } from '../tools/works'
import { hostOf, markedWorks } from './tools-support'
import { soundOf } from './works-cases'

// --- What is kept ---------------------------------------------------------------------------------

/** All verdicts that a host has, for a test that is not on those which cannot be read. */
export const verdictsOrNone = async (
  host: Pick<ToolHost, 'records'>,
): Promise<readonly Verdict[]> => (await verdictsRead(host)).its

/** How often they heard what the reports here said. */
export const scoreIn = async (host: Pick<ToolHost, 'records'>): Promise<Score | undefined> =>
  scoreOf(await verdictsOrNone(host))

/** What they said no to of all that a report says. */
export const noToIn = (name: string, its: Report, verdicts: readonly Verdict[]): NoTo =>
  noesOf(saidToIn(name, its, verdicts))

// --- A piece, and what its report says ------------------------------------------------------------

export const part = (name: string): PartReport => ({
  ...{ name, sound: 'organ', role: 'pad', level: 0, loudness: -22, heard: 5 },
  ...{ notes: 8, bars: 4, different: 4 },
})

export const PARTS = ['lead', 'bass', 'strings', 'strings low', 'hats', 'claps']

export const PIECE: PieceReport = {
  ...{ bars: 16, tempo: [96, 96], key: 'D minor', loop: false },
  ...{ asked: { loudness: -16, peak: -1 }, limited: 2.4, overLoudness: 14.2 },
  sections: [
    {
      ...{ name: 'bridge', bar: 1, bars: 16, startSec: 0, endSec: 40, notesPerBar: 8 },
      ...{ parts: PARTS, loudness: -16, levels: {} },
    },
  ],
  ...{ parts: PARTS.map(part), outside: [], rubbing: [] },
}

export const hidden = (name: string, seconds: number): Problem => ({
  ...{ code: 'hidden_part', said: `"${name}" is covered in bridge`, parts: [name, 'strings low'] },
  ...{ at: [{ seconds, section: 'bridge', bar: 5 }], measured: 0.05, wanted: 0.07 },
  ...{ try: { parts: { [name]: { level: 2 } } }, how: 'Or cut a band' },
})

export const NARROW: Remark = { code: 'narrow', said: 'the sides lie 20 dB under the middle' }

export const report = (title: string, more: Partial<Report> = {}): Report => ({
  ...{ format: 1, title, problems: [], remarks: [] },
  whole: {
    ...{ seconds: 40, sampleRate: 48_000, channels: 2, loudness: -16, loudest: -11, peak: -1 },
    ...{ range: 4.2, width: -20, balance: [], silence: [0, 0] },
  },
  piece: PIECE,
  ...more,
})

export const HARBOUR = report('Harbour at six', {
  problems: [hidden('bass', 12), hidden('strings', 30)],
  remarks: [
    { ...NARROW, at: [{ seconds: 3 }] },
    { code: 'one_bar', said: '"hats" and "claps" play the same bar each over and over' },
  ],
  close: [{ code: 'far_part', said: '"lead" is far away', at: [{ seconds: 20 }], parts: ['lead'] }],
  unseen: [{ code: 'timing' }],
})

// --- A reel and a trial ------------------------------------------------------------------------------

/** Four places of Harbour at six. The report only came near to what the third asks about. */
export const REEL: ReelDocument = {
  ...{ title: 'Reel of Harbour at six', of: 'harbour-at-six@1' },
  places: [
    {
      ...{ number: 1, question: 'Is the bass gone here?', code: 'hidden_part' },
      at: { seconds: 12, section: 'bridge', bar: 5 },
    },
    { number: 2, question: 'Is it narrow here?', code: 'narrow', at: { seconds: 3 } },
    { number: 3, question: 'Is the lead far away here?', code: 'far_part', at: { seconds: 20 } },
    { number: 4, question: 'And the strings?', code: 'hidden_part', at: { seconds: 30 } },
  ],
}
export const NAME = 'reel-of-harbour-at-six@1'

/** Three places of it, which are told apart by nothing but their numbers, and what each of them was. */
export const BLIND: ReelDocument = {
  ...{ title: 'Reel of Harbour at six', of: 'harbour-at-six@1', blind: true },
  places: [1, 2, 3].map((number) => ({ number, question: 'Is something wrong here?' })),
}
export const TRUTH: ReelRecord = {
  ...{ name: NAME, of: 'harbour-at-six@1', blind: true, when: '2026-12-14T17:00:00.000Z' },
  truth: [
    { number: 1, what: 'clean', at: { seconds: 8, section: 'bridge', bar: 3, beat: 1 } },
    {
      ...{ number: 2, what: 'spoilt', at: { seconds: 72, section: 'bridge', bar: 13 } },
      ...{ said: '"lead" is turned down 12 dB', fault: 'turned_down', strength: 12, unit: 'dB' },
    },
    {
      ...{ number: 3, what: 'found', at: { seconds: 30 }, code: 'hidden_part' },
      said: '"strings" is covered in bridge',
    },
  ],
  everywhere: ['the sides lie 20 dB under the middle'],
}

export const TRIAL: TrialDocument = {
  ...{ title: 'Trial of chords', as: 'chords', tempo: 92, key: 'A minor' },
  sounds: [
    { number: 1, id: 'felt-piano', name: 'Felt Piano' },
    { number: 2, id: 'dyad', preset: 'Slow glass', name: 'Slow glass' },
    { number: 3, id: 'dyad', preset: 'Low bells', name: 'Bells, low' },
    { number: 4, id: 'lib:aaaabbbbcccc', name: 'Upright soft' },
  ],
}

// --- A talk -----------------------------------------------------------------------------------------------

/** Each label in short: `+` for what they heard, `-` for what they did not, whom and where, and whether the report said it. */
export const inShort = (all: readonly Label[]): string[] =>
  all.map(({ words, code, about, section, heard, told, aside }) =>
    [
      `${heard ? '+' : '-'}${code ?? `"${words}"`}`,
      ...(about === undefined ? [] : [about]),
      ...(section === undefined || section === about ? [] : [`in ${section}`]),
      ...(told ? ['told'] : []),
      ...(aside ? ['aside'] : []),
    ].join(' '),
  )

/** What is made in it, where that is more than a piece with one sound. */
interface Making {
  readonly kind?: WorkKind
  readonly document?: JsonObject
  /** The version that it was changed from. */
  readonly from?: string
  /** Its variations. */
  readonly audio?: readonly PlanarAudio[]
}

/** How a lesson is taken off, as each line on one ends. */
const TAKEN_OFF = ' If they say it is fine now: '

/**
 * The lines on the lessons in what {} tells. An answer without their heading has
 * to say that what they called wrong is over: one that says neither can be one
 * that only has other words for them.
 */
export function lessonLines(lines: readonly string[]): readonly string[] {
  const from = lines.findIndex((line) => /^\d+ lessons? from what they said/.test(line))
  const isOver = lines.some((line) => /no longer call wrong|they called fine since/.test(line))
  const all = lines.slice(from + 1).filter((line) => line.includes(TAKEN_OFF))
  const count = from < 0 ? 0 : Number.parseInt(lines[from], 10)
  if ((from < 0 && !isOver) || all.length !== count) {
    throw new Error(`The lessons are not told in these words any more:\n${lines.join('\n')}`)
  }
  return all
}

/** What somebody says to the tool, and what comes of it. */
export function talk(host: ToolHost = hostOf()) {
  let count = 0
  const call = (said: JsonObject): Promise<ToolAnswer> => callTool(keepVerdict, said, host)

  const kept = async (): Promise<Verdict[]> => {
    const all = (await host.records?.all('verdicts')) ?? []
    return all.map(({ record }) => record as unknown as Verdict).sort((a, b) => a.turn - b.turn)
  }

  /** Keeps something that was made, the next version of its title. */
  const made = (
    title: string,
    its: Report = report(title),
    {
      kind = 'piece',
      document = { title, count: (count += 1) },
      from,
      audio = [soundOf(0)],
    }: Making = {},
  ): Promise<KeptWork> => host.works.keep({ kind, title, document, report: its, from }, audio)

  /** Keeps what is made to be answered. */
  const asked = (its: ReelDocument | TrialDocument, kind: WorkKind): Promise<KeptWork> =>
    made(its.title, report(its.title, { piece: undefined }), { kind, document: asDocument(its) })

  return {
    ...{ host, call, kept, made },
    reel: (its: ReelDocument = REEL) => asked(its, 'reel'),
    /** A blind reel, with what each of its places was. */
    blindReel: async (truth: ReelRecord = TRUTH, its: ReelDocument = BLIND): Promise<KeptWork> => {
      const work = await asked(its, 'reel')
      if (host.records) await keepReel(host.records, work, truth)
      return work
    },
    trial: (its: TrialDocument = TRIAL) => asked(its, 'trial'),
    /** What the model is told, line by line, where it is kept. */
    told: async (said: JsonObject): Promise<string[]> => {
      const { text, failed } = await call(said)
      if (failed) throw new Error(text)
      return text.split('\n')
    },
    /** What is said against it, one line for each, where nothing is kept. */
    turnedDown: async (said: JsonObject): Promise<string[]> => {
      const before = (await kept()).length
      const { text, failed } = await call(said)
      expect([failed, (await kept()).length]).toEqual([true, before])
      const [first, ...lines] = text.split('\n')
      expect(first).toBe('Nothing was kept:')
      return lines.map((line) => line.replace(/^- /, ''))
    },
    /** The labels of what was said last. */
    labels: async (): Promise<string[]> => inShort((await kept()).at(-1)?.labels ?? []),
    score: () => scoreIn(host),
  }
}

/**
 * Somebody who makes things of every kind, and is told what they say of them on
 * one evening after the other. The clock is to be one that a test sets.
 */
export function studio(host: ToolHost = hostOf({ works: markedWorks() })) {
  const its = talk(host)
  return {
    ...its,
    hears: (args: JsonObject): Promise<string[]> => {
      vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000)
      return its.told(args)
    },
    /** What whoever makes a piece of this title is told of all that they said. Each of its parts plays one note. */
    before: async (
      title = 'Rain',
      parts: JsonObject = { keys: { sound: 'felt-piano' } },
    ): Promise<string> => {
      const play = Object.fromEntries(Object.keys(parts).map((name) => [name, 'C4:4']))
      const piece = { ...{ title, tempo: 240, parts }, sections: { A: { bars: 1, play } } }
      const { text } = await callTool(makeMusic, { piece, check: true }, its.host)
      return text
    },
    /** The lessons as {} tells them, each up to how it is taken off. */
    lessons: async (): Promise<string[]> =>
      lessonLines(await its.told({})).map((line) => line.split(TAKEN_OFF)[0]),
  }
}
