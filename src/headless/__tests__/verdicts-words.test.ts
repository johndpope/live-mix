// How a person's words on a piece are read: which section they are on, who is
// named in them, what is the name of a part and what is a code, and what is said
// where one entry has more in it than can be counted.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type ReelDocument, type ReelRecord, type ReelTruth } from '../listening/kept'
import { listed } from '../names'
import {
  type NoteReport,
  type PieceReport,
  type Problem,
  type Remark,
  type Report,
} from '../report'
import { quoted } from '../say'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'
import { HARBOUR, NAME, part, PIECE, report, talk } from './verdicts-support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

// --- What the report says ----------------------------------------------------------------------------

/** A piece with a verse, a chorus and a bridge, and what its report says of it. */
const song = (its: Partial<Report> = {}, more: Partial<PieceReport> = {}): Report =>
  report('Song', {
    piece: {
      ...PIECE,
      parts: ['keys', 'bass', 'pad', 'claps', 'flute', 'oboe'].map(part),
      sections: ['verse', 'chorus', 'bridge'].map((name) => ({ ...PIECE.sections[0], name })),
      ...more,
    },
    ...its,
  })

/** A part that is covered in some sections, with a moment in each, and what goes along with it. */
const covered = (
  name: string,
  sections: readonly string[],
  along: readonly string[] = [],
): Problem => ({
  code: 'hidden_part',
  said: `${quoted(name)}${along.length > 0 ? `, with ${listed(along.map(quoted))} along,` : ''} is covered in ${listed(sections)}: 3% of its loudness is left`,
  ...{ parts: [name, 'pad'], sections },
  at: sections.map((section, n) => ({ seconds: 20 * n + 4, section, bar: 8 * n + 3 })),
})

const note = (name: string, section: string): NoteReport => ({
  ...{ part: name, section, bar: 1, beat: 4, note: 'F4', times: 1, over: null },
})

/** A remark that is of all of a piece. */
const remark = (code: Remark['code']): Remark => ({ code, said: `this is ${code}` })

const OF = 'song@1'

/** What is asked where the report says a code of somebody, and not of who is named first behind it. */
const asksWhich = (
  code: string,
  whom: string,
  [first, other]: readonly [string, string],
  list = 'wrong',
): string =>
  `The report says ${code} of ${whom}, and not of what is named first in "${list}". Send the one they mean, "${code}: ${first}" or "${code}: ${other}". What else was said goes in an entry of its own.`

const REEL_OF_SONG = 'reel-of-song@1'

/** A blind reel of it: a place that was spoilt, and then each moment of a problem. */
function asksOf({ code, said, at = [] }: Problem): [ReelRecord, ReelDocument] {
  const truth: ReelTruth[] = [
    { number: 1, what: 'spoilt', at: { seconds: 60 }, said: '"keys" is turned down 12 dB' },
    ...at.map((its, n) => ({ number: n + 2, what: 'found' as const, at: its, code, said })),
  ]
  const [of, question] = [OF, 'Is something wrong here?']
  return [
    { name: REEL_OF_SONG, of, blind: true, when: '2026-12-14T17:00:00.000Z', truth },
    {
      title: 'Reel of Song',
      of,
      blind: true,
      places: truth.map(({ number }) => ({ number, question })),
    },
  ]
}

// --- A section ----------------------------------------------------------------------------------------

describe('a section that is named behind a code', () => {
  it.each<[string, readonly JsonObject[]]>([
    [
      'one after the other',
      [{ wrong: ['hidden_part: bass in verse'] }, { fine: ['hidden_part: bass in chorus'] }],
    ],
    [
      'the other way round',
      [{ fine: ['hidden_part: the bass, chorus'] }, { wrong: ['hidden_part: the bass, verse'] }],
    ],
    ['in one call', [{ wrong: ['hidden_part: verse'], fine: ['hidden_part: chorus'] }]],
    [
      'in one call, with the part',
      [{ wrong: ['hidden_part: bass in verse'], fine: ['hidden_part: bass in chorus'] }],
    ],
  ])('leaves what they hear in another one as it is: %s', async (_, calls) => {
    const { made, told, score } = talk()
    await made('Song', song({ problems: [covered('bass', ['verse', 'chorus'])] }))
    for (const said of calls) await told({ of: OF, ...said })
    // One place in which it is heard is enough for the report to have been right.
    expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
    expect(await told({})).toContain('- hidden_part: heard 1 time')
  })

  it('is that of the part before it, also with other words between the two', async () => {
    const { made, told, labels } = talk()
    await made('Song', song({ problems: [covered('bass', ['verse', 'chorus'])] }))
    await told({ of: OF, wrong: ['hidden_part: the bass is gone in the verse'] })
    expect(await labels()).toEqual(['+hidden_part bass in verse told'])
  })

  it('is one of the places that have to be fine before nobody hears it', async () => {
    const { made, told, score } = talk()
    await made('Song', song({ problems: [covered('bass', ['verse', 'chorus'])] }))
    await told({ of: OF, wrong: ['hidden_part'] })
    await told({ of: OF, fine: ['hidden_part: verse'] })
    expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
    await told({ of: OF, fine: ['hidden_part: bass in chorus'] })
    expect(await score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
  })

  it('is missed where the report says it of another one alone', async () => {
    const { made, told, labels } = talk()
    await made('Song', song({ problems: [covered('bass', ['chorus'])] }))
    expect(await told({ of: OF, wrong: ['hidden_part: bass in verse'] })).toContain(
      'They heard hidden_part of "bass" in "verse", which the report did not say: it missed that.',
    )
    expect(await told({})).toContain(
      'They heard what the report did not say: hidden_part in 1 version.',
    )
    await told({ of: OF, wrong: ['hidden_part: bass in chorus', 'hidden_part: chorus'] })
    expect(await labels()).toEqual([
      ...['+hidden_part bass in chorus told', '+hidden_part bass in chorus told'],
    ])
  })

  it('is told as taken back by the code alone, also where the report says it of the same part elsewhere', async () => {
    const { made, told } = talk()
    await made('Song', song({ problems: [covered('bass', ['chorus'])] }))
    await told({ of: OF, wrong: ['hidden_part: bass in verse'] })
    expect(await told({ of: OF, fine: ['hidden_part'] })).toEqual([
      ...[`Kept for ${OF}.`, 'They did not hear hidden_part of "bass", which the report said.'],
      'That takes back what they said before: hidden_part of "bass" in "verse".',
    ])
  })

  it('goes with the part whose note is in it', async () => {
    const { made, told, labels } = talk()
    const remarks: Remark[] = [{ code: 'wrong_notes', said: '2 notes are outside the key' }]
    const outside = [note('keys', 'verse'), note('flute', 'chorus')]
    await made('Song', song({ remarks }, { outside }))
    const wrong = [
      ...['wrong_notes: keys in verse', 'wrong_notes: keys in chorus', 'wrong_notes in chorus'],
      ...['wrong_notes: bass in verse', 'wrong_notes: flute'],
    ]
    await told({ of: OF, wrong })
    expect(await labels()).toEqual([
      ...['+wrong_notes keys in verse told', '+wrong_notes keys in chorus'],
      ...['+wrong_notes flute in chorus told', '+wrong_notes bass in verse'],
      '+wrong_notes flute told',
    ])
  })

  it('is where a place of a blind reel has to be for it to be meant', async () => {
    const problem = covered('bass', ['verse', 'chorus'])
    const { made, blindReel, told, labels } = talk()
    await made('Song', song({ problems: [problem] }))
    await blindReel(...asksOf(problem))
    const wrong = ['hidden_part: bass in chorus', 'hidden_part: bass in bridge']
    const text = await told({ of: REEL_OF_SONG, yes: [2, 3], no: [1], wrong })
    expect(text).toContain('The report was right about hidden_part of "bass" (place 3).')
    expect(await labels()).toEqual(['+hidden_part bass told', '+hidden_part bass in bridge aside'])
  })

  it('is all there is of it where the report says it of that part in no other one', async () => {
    const low = (name: string, other: string, section: string): Problem => ({
      ...{ code: 'crowded_low_end', parts: [name, other], sections: [section] },
      said: `${quoted(name)} is as strong as ${quoted(other)} under 120 Hz, where that one lives`,
    })
    const problems = [
      ...[covered('bass', ['verse'], ['flute']), covered('claps', ['chorus'])],
      ...[low('keys', 'bass', 'verse'), low('pad', 'keys', 'chorus')],
    ]
    const { made, told, score } = talk()
    await made('Song', song({ problems }))
    await told({ of: OF, wrong: ['hidden_part: flute', 'crowded_low_end: keys'] })
    const [heard, not] = [
      { heard: 1, not: 0 },
      { heard: 0, not: 1 },
    ]
    expect(await score()).toEqual({ hidden_part: heard, crowded_low_end: heard })
    // Who else is hidden is so elsewhere. In the chorus it is the pad that is in their way.
    const fine = ['hidden_part: flute in verse', 'crowded_low_end: keys in verse']
    await told({ of: OF, fine: [...fine, 'crowded_low_end: pad'] })
    expect(await score()).toEqual({ hidden_part: not, crowded_low_end: not })
  })

  it.each([[['A', 'B']], [['a', 'b']]])(
    'can be called by a letter, as that is written, and is not the "a" in front of a word: %j',
    async (names) => {
      const [a, b] = names
      const sections = names.map((name) => ({ ...PIECE.sections[0], name }))
      const { made, told, labels } = talk()
      await made('Song', song({ problems: [covered('bass', names)] }, { sections }))
      await told({ of: OF, wrong: [`hidden_part: bass in ${a} and ${b}`, 'hidden_part: a bass'] })
      expect(await labels()).toEqual([
        ...[`+hidden_part bass in ${a} told`, `+hidden_part bass in ${b} told`],
        '+hidden_part bass told',
      ])
      // A capital is no such word, whatever comes behind it.
      await told({ of: OF, wrong: ['hidden_part: bass in the A part'] })
      expect(await labels()).toEqual([`+hidden_part bass ${a === 'A' ? 'in A ' : ''}told`])
    },
  )

  it.each<[string, readonly string[], string, readonly string[]]>([
    ['A lot of the bass is gone', ['A', 'B'], 'B', ['bass told']],
    ['A part of the bass is gone', ['A', 'B'], 'B', ['bass told']],
    ['A section of the bass is gone', ['A', 'B'], 'B', ['bass told']],
    ['A really weak bass', ['A', 'B'], 'B', ['bass told']],
    ['A one-bar hole in the bass', ['A', 'B'], 'B', ['bass told']],
    ['A bit more of the claps please', ['A', 'B'], 'B', ['claps']],
    ['A chorus with no bass in it', ['A', 'B'], 'B', ['bass told']],
    ['A series of holes in the bass', ['A', 'B'], 'B', ['bass told']],
    // Where no word begins with a small letter, a capital tells nothing.
    ['THE BASS GETS LOST IN A MESS OF KEYS', ['A', 'B'], 'B', ['bass told']],
    ['The Bass Gets Lost In A Mess Of Keys', ['A', 'B'], 'B', ['bass told']],
    ['the bass has a lot less weight', ['a', 'b'], 'b', ['bass told']],
    ['I lose the bass', ['I', 'II', 'III'], 'II', ['bass told']],
    ['I lose the bass in II', ['I', 'II', 'III'], 'II', ['bass in II told']],
    ["I'm missing the bass", ['I', 'II', 'III'], 'II', ['bass told']],
    ['I’m missing the bass', ['I', 'II', 'III'], 'II', ['bass told']],
    ['i lose the bass', ['i', 'ii', 'iii'], 'ii', ['bass told']],
    ['when it comes in I lose the bass', ['I', 'II', 'III'], 'II', ['bass told']],
    ['as it came in I lost the bass', ['I', 'II', 'III'], 'II', ['bass told']],
    ['once it fades in I lose the bass', ['I', 'II', 'III'], 'II', ['bass told']],
    ['where it kicks in I lose the bass', ['I', 'II', 'III'], 'II', ['bass told']],
    ['where it joins in I lose the bass', ['I', 'II', 'III'], 'II', ['bass told']],
    ['the part I cannot hear is the bass', ['I', 'II', 'III'], 'II', ['bass told']],
    ['the bass in II I cannot hear', ['I', 'II', 'III'], 'II', ['bass in II told']],
    ['I was missing the bass', ['I', 'II', 'III'], 'II', ['bass told']],
    ["I wasn't hearing the bass", ['I', 'II', 'III'], 'II', ['bass told']],
    ['I always lose the bass', ['I', 'II', 'III'], 'II', ['bass told']],
    ['I sometimes lose the bass', ['I', 'II', 'III'], 'II', ['bass told']],
    ['I still lose the bass', ['I', 'II', 'III'], 'II', ['bass told']],
    ['I still sometimes lose the bass', ['I', 'II', 'III'], 'II', ['bass told']],
    ['the bass is 2 dB too low', ['1', '2', '3'], '3', ['bass told']],
    ['the bass is 2-3 dB too low', ['1', '2', '3'], '3', ['bass told']],
    ['the bass is 2–3 dB too low', ['1', '2', '3'], '3', ['bass told']],
    ['the bass is 2 to 3 dB too low', ['1', '2', '3'], '3', ['bass told']],
    ['the bass is 12 dB too low', ['11', '12', '13'], '13', ['bass told']],
    ['the bass lies under 2 instruments', ['1', '2', '3'], '3', ['bass told']],
    ['the bass has 2% of its loudness', ['1', '2', '3'], '3', ['bass told']],
    ['for 2 seconds the bass is gone', ['1', '2', '3'], '3', ['bass told']],
    ['a 2-bar gap in the bass', ['1', '2', '3'], '3', ['bass told']],
    ['the bass is gone in 2 bars', ['1', '2', '3'], '3', ['bass told']],
    ['in bar 2 the bass is gone', ['1', '2', '3'], '3', ['bass told']],
    ['bars 1 to 2 have no bass', ['1', '2', '3'], '3', ['bass told']],
    ['2 of the bass notes are gone', ['1', '2', '3'], '3', ['bass told']],
    ['in 2 out of 4 bars the bass is gone', ['1', '2', '3'], '3', ['bass told']],
    ['1/2 of the bass is gone', ['1', '2', '3'], '3', ['bass told']],
    ['the bass is gone for 1/2 bar', ['1', '2', '3'], '3', ['bass told']],
    ['by 1,2 dB the bass', ['1', '2', '3'], '3', ['bass told']],
    ['the bass is gone at 2:30', ['1', '2', '3'], '3', ['bass told']],
    ['the bass is gone at 1.2', ['1', '2', '3'], '3', ['bass told']],
    [
      'in bar 2 the bass is gone as if somebody had pulled the plug on it for a good while there',
      ['1', '2', '3'],
      '3',
      ['bass told'],
    ],
  ])(
    'is not meant by a word or a figure that is written as its name: %s',
    async (words, names, where, whom) => {
      const { made, told, labels } = talk()
      const sections = names.map((name) => ({ ...PIECE.sections[0], name }))
      await made('Song', song({ problems: [covered('bass', [where])] }, { sections }))
      const text = await told({ of: OF, wrong: [`hidden_part: ${words}`] })
      expect(await labels()).toEqual(whom.map((each) => `+hidden_part ${each}`))
      expect(text.join()).not.toContain('only the code')
      await told({ of: OF, wrong: [`timing: ${words}`] })
      const [first] = whom.map((each) => each.replace(' told', ''))
      expect(await labels()).toEqual([`+timing ${first}`])
    },
  )

  it.each<[string, readonly string[], readonly string[]]>([
    ['A', ['A', 'B'], ['bass in A told']],
    ["A's bass", ['A', 'B'], ['bass in A told']],
    ['the A part has no bass', ['A', 'B'], ['bass in A told']],
    ['in A nothing is left of the bass', ['A', 'B'], ['bass in A told']],
    // One small letter is enough to tell that a capital is a name there, on whichever side it is.
    ['In A there is no bass', ['A', 'B'], ['bass in A told']],
    ['the bass is gone in A 100%', ['A', 'B'], ['bass in A told']],
    ['the bass in A too often gets lost', ['A', 'B'], ['bass in A told']],
    ['THE BASS IN A', ['A', 'B'], ['bass in A told']],
    ['THE BASS IN A IS GONE', ['A', 'B'], ['bass in A told']],
    ['THE A PART HAS NO BASS', ['A', 'B'], ['bass in A told']],
    ['IN PART A THERE IS NO BASS', ['A', 'B'], ['bass in A told']],
    ['IN SECTION A THERE IS NO BASS', ['A', 'B'], ['bass in A told']],
    ['bass in a', ['a', 'b'], ['bass in a told']],
    ['A sounds empty without the bass', ['A', 'B'], ['bass in A told']],
    ['A section has no bass', ['A', 'B'], ['bass in A told']],
    ['I and II', ['I', 'II'], ['bass in I told', 'II']],
    ['in I the bass is gone', ['I', 'II'], ['bass in I told']],
    ['the bass in I cannot be heard', ['I', 'II'], ['bass in I told']],
    ['in I I lose the bass', ['I', 'II'], ['bass in I told']],
    ['the bass of I only', ['I', 'II'], ['bass in I told']],
    ['from I onward the bass is gone', ['I', 'II'], ['bass in I told']],
    ['after I the bass is gone', ['I', 'II'], ['bass in I told']],
    ['the bass in part I barely sounds', ['I', 'II'], ['bass in I told']],
    ['the bass in section I barely sounds', ['I', 'II'], ['bass in I told']],
    ['the I part has no bass', ['I', 'II'], ['bass in I told']],
    ['I lacks bass', ['I', 'II'], ['bass in I told']],
    ["I's bass", ['I', 'II'], ['bass in I told']],
    ['the bass from I to II', ['I', 'II'], ['bass in I told', 'bass in II']],
    ['bass, 1', ['1', '2'], ['bass in 1 told']],
    ['bass 1', ['1', '2'], ['bass in 1 told']],
    ['the bass in 1 is gone', ['1', '2'], ['bass in 1 told']],
    ['the bass in 1 sounds dull', ['1', '2'], ['bass in 1 told']],
    ['the bass in 1 too', ['1', '2'], ['bass in 1 told']],
    ['the bass in 1 often gets lost', ['1', '2'], ['bass in 1 told']],
    ['1 lacks bass', ['1', '2'], ['bass in 1 told']],
    ['the 1 part has no bass', ['1', '2'], ['bass in 1 told']],
    ['the bass from 1 to 2', ['1', '2'], ['bass in 1 told', 'bass in 2']],
    ['the bass in 1/2', ['1', '2'], ['bass in 1 told', 'bass in 2']],
    ['the bass in 1 and 2 sounds dull', ['1', '2'], ['bass in 1 told', 'bass in 2']],
    // "a" says nothing in front of a name, and "A" is one.
    ['the bass in B and A is gone', ['B', 'A'], ['bass in B told', 'bass in A']],
    ['in part 1 nothing is left of the bass', ['1', '2'], ['bass in 1 told']],
    ['part 1 of the song has no bass', ['1', '2'], ['bass in 1 told']],
    ['section 1 of the song has no bass', ['1', '2'], ['bass in 1 told']],
    ['the bass in part 1 bar 2', ['1', '2'], ['bass in 1 told']],
    ['Section 1 leaves nothing of the bass', ['1', '2'], ['bass in 1 told']],
  ])('is meant where a letter or a figure stands as one: %s', async (words, names, whom) => {
    const { made, told, labels } = talk()
    const sections = names.map((name) => ({ ...PIECE.sections[0], name }))
    await made('Song', song({ problems: [covered('bass', [names[0]])] }, { sections }))
    await told({ of: OF, wrong: [`hidden_part: ${words}`] })
    expect(await labels()).toEqual(whom.map((each) => `+hidden_part ${each}`))
  })

  it.each([
    ...['and the chorus', 'or the chorus', 'plus the chorus', 'but quiet', 'the whole time'],
    ...['in the middle', 'at the end', 'on the left', 'is gone', 'has no weight', 'needs more'],
    ...['it is gone', '- gone', '(quiet)'],
  ])('is meant by its figure with this behind it: %s', async (behind) => {
    const { made, told, labels } = talk()
    const sections = ['2', 'chorus'].map((name) => ({ ...PIECE.sections[0], name }))
    await made('Song', song({ problems: [covered('bass', ['2'])] }, { sections }))
    await told({ of: OF, wrong: [`hidden_part: the bass in 2 ${behind}`] })
    expect((await labels())[0]).toBe('+hidden_part bass in 2 told')
  })

  it.each([
    ...['or b: the bass', 'but not b: the bass', 'plus b: the bass', 'to b: the bass'],
    ...['the bass is gone', 'it is the bass that is gone', 'with no bass', 'without bass'],
    ...['in the middle has no bass', 'at the end has no bass', 'on the left has no bass'],
    ...['lacks bass', "doesn't have any bass", 'isn’t loud in the bass', 'was better in the bass'],
    ...['also', 'just', 'never', 'only', 'really', 'still'].map((its) => `${its} has no bass`),
    ...['can', 'could', 'should', 'would', 'will', 'might', 'must'].map(
      (its) => `${its} do with bass`,
    ),
    ...['had no bass', 'did lose the bass', "didn't have any bass", 'couldn’t have less bass'],
  ])('is meant by its letter, also where that is "a", with this behind it: %s', async (behind) => {
    const { made, told, labels } = talk()
    const sections = ['a', 'b'].map((name) => ({ ...PIECE.sections[0], name }))
    await made('Song', song({ problems: [covered('bass', ['a'])] }, { sections }))
    await told({ of: OF, wrong: [`hidden_part: a ${behind}`] })
    expect(await labels()).toContain('+hidden_part bass in a told')
  })

  it.each([
    ...['dB', 'LU', 'LUFS', 'percent', 'Hz', 'kHz', 'ms', 's', 'sec', 'secs', 'seconds', 'min'],
    ...['minutes', 'bars', 'beats', 'notes', 'steps', 'semitones', 'cents', 'octaves', 'times'],
    ...['places', 'spots', 'instruments', 'voices', 'versions', 'parts', 'sections'],
    ...['more bars', 'full bars', 'whole bars'],
  ])('is not meant by a figure that counts these: %s', async (counted) => {
    const { made, told, labels } = talk()
    const sections = ['1', '2', '3'].map((name) => ({ ...PIECE.sections[0], name }))
    await made('Song', song({ problems: [covered('bass', ['3'])] }, { sections }))
    await told({ of: OF, wrong: [`hidden_part: for 2 ${counted} the bass is gone`] })
    expect(await labels()).toEqual(['+hidden_part bass told'])
  })

  it.each<[string, string]>([
    ['the bass is 2 or 3 dB too low', 'hidden_part bass told'],
    ['the bass is between 2 and 3 dB too low', 'hidden_part bass told'],
    ['the bass is gone for 2 or 4 or 6 or 8 whole bars', 'hidden_part bass told'],
  ])('is not meant by one figure of several that count together: %s', async (words, label) => {
    const { made, told, labels } = talk()
    const sections = ['1', '2', '3'].map((name) => ({ ...PIECE.sections[0], name }))
    await made('Song', song({ problems: [covered('bass', ['3'])] }, { sections }))
    await told({ of: OF, wrong: [`hidden_part: ${words}`] })
    expect(await labels()).toEqual([`+${label}`])
  })

  it.each<[string, readonly string[]]>([
    ['the bass in verse 1 and 2', ['bass in verse 1', 'bass in verse 2 told']],
    ['bass (verse 1+2)', ['bass in verse 1', 'bass in verse 2 told']],
    ['verse 1 & 2: the bass', ['bass in verse 1', 'bass in verse 2 told']],
    ['the bass in verse 1/2', ['bass in verse 1', 'bass in verse 2 told']],
    ['the bass in verse 1,2', ['bass in verse 1', 'bass in verse 2 told']],
    ['in verse 1,2 the bass is gone', ['bass in verse 1', 'bass in verse 2 told']],
    ['the bass in verse 1 and 2 sounds dull', ['bass in verse 1', 'bass in verse 2 told']],
    ['the bass, verse 1, 2 and 3', ['bass in verse 1', 'bass in verse 2 told', 'bass in verse 3']],
    ['in verse 1 and 2 the bass is gone', ['bass in verse 1', 'bass in verse 2 told']],
    ['the bass in verse 1 and 2 is gone', ['bass in verse 1', 'bass in verse 2 told']],
    // This one counts what comes behind it.
    ['the bass in verse 2 and 3 dB too low', ['bass in verse 2 told']],
  ])('can be one that is named by its last word behind another one: %s', async (words, whom) => {
    const { made, told, labels } = talk()
    const sections = [1, 2, 3].map((n) => ({ ...PIECE.sections[0], name: `verse ${n}` }))
    await made('Song', song({ problems: [covered('bass', ['verse 2'])] }, { sections }))
    await told({ of: OF, wrong: [`hidden_part: ${words}`] })
    expect(await labels()).toEqual(whom.map((each) => `+hidden_part ${each}`))
  })

  it('can leave out all but its last word, however many there are', async () => {
    const { made, told, labels } = talk()
    const parts = ['left hand low', 'left hand high'].map(part)
    const sections = [1, 2].map((n) => ({ ...PIECE.sections[0], name: `big verse ${n}` }))
    const problems = [covered('left hand high', ['big verse 2'])]
    await made('Song', song({ problems }, { parts, sections }))
    await told({ of: OF, wrong: ['hidden_part: left hand low and high'] })
    expect(await labels()).toEqual([
      '+hidden_part left hand low',
      '+hidden_part left hand high told',
    ])
    await told({ of: OF, wrong: ['hidden_part: the left hand high in big verse 1 and 2'] })
    expect(await labels()).toEqual([
      '+hidden_part left hand high in big verse 1',
      '+hidden_part left hand high in big verse 2 told',
    ])
  })

  it.each<[string, string]>([
    ['lead 2 dB too low', 'lead told'],
    ['the lead 2.5 dB too low', 'lead told'],
    ['lead 2-3 dB too low', 'lead told'],
    ['lead 2 to 3 dB too low', 'lead told'],
    ['the lead 2% too low', 'lead told'],
    ['the lead 2 semitones down', 'lead told'],
    ['the lead 2 steps too low', 'lead told'],
    ['the lead in the verse 2 dB too low', 'lead in verse told'],
    ['in the chorus I lose the lead', 'lead in chorus'],
    // Here that is the name, and something else counts.
    ['lead 2', 'lead 2'],
    ['lead 2 is 2 dB too low', 'lead 2'],
    ['lead 2 2 dB too low', 'lead 2'],
    ['lead 2, 3 dB too low', 'lead 2'],
    ['lead 2 and 3 dB too low', 'lead 2'],
    ['the lead 2 notes are gone', 'lead 2'],
    ['the lead in verse 2 bar 3', 'lead in verse 2'],
    ['the lead in verse 2 of the song', 'lead in verse 2'],
    ['the lead in chorus I is gone', 'lead in chorus I'],
  ])(
    'is the shorter of two where the last word of the longer one is no name there: %s',
    async (words, whom) => {
      const { made, told, labels } = talk()
      const sections = ['verse', 'verse 2', 'chorus', 'chorus I'].map((name) => ({
        ...{ ...PIECE.sections[0], name },
      }))
      const problems = [covered('lead', ['verse'])]
      await made('Song', song({ problems }, { parts: ['lead', 'lead 2'].map(part), sections }))
      await told({ of: OF, wrong: [`hidden_part: ${words}`] })
      expect(await labels()).toEqual([`+hidden_part ${whom}`])
    },
  )

  it('is the longer one all the same where nothing has the shorter name', async () => {
    const { made, told, labels } = talk()
    const problems = [covered('lead 2', ['verse'])]
    await made('Song', song({ problems }, { parts: ['lead 2', 'pad'].map(part) }))
    await told({ of: OF, wrong: ['hidden_part: lead 2 dB too low'] })
    expect(await labels()).toEqual(['+hidden_part lead 2 told'])
  })

  it('is not one more where nothing joins the two', async () => {
    const { made, told, labels } = talk()
    const parts = ['lead synth', 'lead bass'].map(part)
    await made('Song', song({}, { parts }))
    await told({ of: OF, wrong: ['hidden_part: the lead synth bass line is gone'] })
    expect(await labels()).toEqual(['+hidden_part lead synth'])
  })

  it('is the one with that very number', async () => {
    const { made, told, labels } = talk()
    const parts = ['pad 1.2', 'pad 12'].map(part)
    await made('Song', song({}, { parts }))
    await told({ of: OF, wrong: ['hidden_part: pad 1.2 is gone', 'far_part: pad 1-2'] })
    expect(await labels()).toEqual(['+hidden_part pad 1.2', '+far_part pad 1.2'])
  })

  it('is the part of that name where there is one', async () => {
    const { made, told, labels } = talk()
    const parts = ['keys', 'bridge'].map(part)
    await made('Song', song({ remarks: [remark('narrow')] }, { parts }))
    await told({ of: OF, wrong: ['narrow: the keys before the bridge'] })
    expect(await labels()).toEqual(['+narrow keys told'])
  })

  it.each<[string, readonly string[]]>([
    ['the bass in the hook', ['bass in hook told']],
    ['the bass is gone at the hook', ['bass in hook told']],
    ['bass on hook', ['bass in hook told']],
    ['the bass, in the hook', ['bass in hook told']],
    ['the bass and the claps in the hook', ['bass in hook told', 'claps in hook']],
    // Everywhere else it is the part.
    ['the bass and the hook', ['bass told', 'hook']],
    ['the bass under the hook in the verse', ['bass in verse']],
    ['the bass in front of the hook', ['bass told']],
    ['the bass comes in, the hook covers it', ['bass told']],
    ['the bass comes in, hook covers it', ['bass told']],
    ['in the hook', ['hook']],
    ['the verse in the hook', ['hook in verse']],
    ['the hook in the hook', ['hook']],
    ['the hook and the bass in the hook', ['hook', 'bass told']],
  ])(
    'is meant by a name that a part has too, where another part is in it: %s',
    async (words, whom) => {
      const { made, told, labels } = talk()
      const parts = ['bass', 'claps', 'hook'].map(part)
      const sections = ['verse', 'hook'].map((name) => ({ ...PIECE.sections[0], name }))
      const problems = [covered('bass', ['hook'])]
      await made('Song', song({ problems }, { parts, sections }))
      await told({ of: OF, wrong: [`hidden_part: ${words}`] })
      expect(await labels()).toEqual(whom.map((each) => `+hidden_part ${each}`))
      await told({ of: OF, wrong: [`timing: ${words}`] })
      expect(await labels()).toEqual(whom.map((each) => `+timing ${each.replace(' told', '')}`))
    },
  )

  it('is meant there by the name that it has in the piece', async () => {
    const { made, told, labels } = talk()
    const sections = ['verse', 'Hook'].map((name) => ({ ...PIECE.sections[0], name }))
    const problems = [covered('bass', ['Hook'])]
    await made('Song', song({ problems }, { parts: ['bass', 'hook'].map(part), sections }))
    await told({ of: OF, wrong: ['hidden_part: the bass in the hook'] })
    expect(await labels()).toEqual(['+hidden_part bass in Hook told'])
  })

  it('is one that the report names, also where it has no moment for it', async () => {
    const { made, told, score } = talk()
    const { at = [], ...bass } = covered('bass', ['verse', 'chorus', 'bridge'])
    await made('Song', song({ problems: [{ ...bass, at: at.slice(0, 2) }] }))
    await told({ of: OF, wrong: ['hidden_part: bass'] })
    await told({ of: OF, fine: ['hidden_part: bass in verse', 'hidden_part: bass in chorus'] })
    expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
    await told({ of: OF, fine: ['hidden_part: bass in bridge'] })
    expect(await score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
  })

  it('is one that a remark names, also where it has no moment for it', async () => {
    const mud: Remark = {
      ...{ code: 'muddy_pedal', said: '"keys" keeps its pedal down', parts: ['keys'] },
      ...{ sections: ['verse', 'bridge'], at: [{ seconds: 4, section: 'verse', bar: 3, beat: 1 }] },
    }
    const { made, told, labels, score } = talk()
    await made('Song', song({ remarks: [mud] }))
    // It is said of both, so one that is fine leaves the other.
    await told({ of: OF, wrong: ['muddy pedal'] })
    expect(await labels()).toEqual(['+muddy_pedal keys told'])
    await told({ of: OF, fine: ['muddy pedal: keys in verse'] })
    expect(await score()).toEqual({ muddy_pedal: { heard: 1, not: 0 } })
    await told({ of: OF, fine: ['muddy pedal: keys in bridge'] })
    expect(await score()).toEqual({ muddy_pedal: { heard: 0, not: 1 } })
    await told({ of: OF, wrong: ['muddy pedal: keys in bridge', 'muddy pedal: keys in chorus'] })
    expect(await labels()).toEqual([
      '+muddy_pedal keys in bridge told',
      '+muddy_pedal keys in chorus',
    ])
  })

  it('is what a problem is of that names no part', async () => {
    const { made, told, labels } = talk()
    const empty: Problem = {
      ...{ code: 'empty_section', said: 'nothing sounds in verse', sections: ['verse'] },
      at: [{ seconds: 4, section: 'verse', bar: 3 }],
    }
    await made('Song', song({ problems: [empty] }))
    const words = [
      'empty_section',
      ...['verse', 'chorus', 'claps'].map((n) => `empty_section: ${n}`),
    ]
    await told({ of: OF, wrong: words })
    expect(await labels()).toEqual([
      ...['+empty_section verse told', '+empty_section verse told'],
      ...['+empty_section chorus', '+empty_section claps'],
    ])
  })

  it.each([
    ['wrong_notes', 'outside'],
    ['rubbing_notes', 'rubbing'],
  ] as const)(
    'is one with a note of that part in it, and none where the note is of another part: %s',
    async (code, list) => {
      const all = ['verse', 'bridge', 'chorus']
      const [first, , third] = covered('keys', all).at ?? []
      const notes = [note('keys', 'verse'), note('keys', 'bridge'), note('flute', 'chorus')]
      const [heard, not] = [{ [code]: { heard: 1, not: 0 } }, { [code]: { heard: 0, not: 1 } }]
      // The remark names the sections of them all, and one that was kept before that names none.
      for (const named of [{}, { sections: all }]) {
        const { made, told, score } = talk()
        const remarks = [{ ...remark(code), at: [first, third], ...named }]
        await made('Song', song({ remarks }, { [list]: notes }))
        await told({ of: OF, wrong: [`${code}: keys`] })
        await told({ of: OF, fine: [`${code}: keys in verse`] })
        expect(await score()).toEqual(heard)
        await told({ of: OF, fine: [`${code}: keys in bridge`] })
        expect(await score()).toEqual(not)
        // The flute has them in one section alone.
        await told({ of: OF, wrong: [`${code}: flute`] })
        expect(await score()).toEqual(heard)
        await told({ of: OF, fine: [`${code}: flute in chorus`] })
        expect(await score()).toEqual(not)
      }
    },
  )

  it('is the one of several that the report says it of', async () => {
    const { made, told, labels, score } = talk()
    const again: Remark = { code: 'same_again', said: '"verse" and "chorus" are played 4 times' }
    await made('Song', song({ remarks: [again] }))
    expect(await told({ of: OF, wrong: ['same_again: chorus'] })).toContain(
      'The report was right about same_again of "chorus".',
    )
    expect(await labels()).toEqual(['+same_again chorus told'])
    await told({ of: OF, fine: ['same_again'] })
    expect(await labels()).toEqual(['-same_again verse told', '-same_again chorus told'])
    // Said of both, it takes a word on each of them to take that back.
    await told({ of: OF, wrong: ['same_again'] })
    await told({ of: OF, fine: ['same_again: verse'] })
    expect(await score()).toEqual({ same_again: { heard: 1, not: 0 } })
    await told({ of: OF, fine: ['same_again: chorus'] })
    expect(await score()).toEqual({ same_again: { heard: 0, not: 1 } })
  })

  it('is not heard and not not heard at once', async () => {
    const { made, turnedDown } = talk()
    await made('Song', song({ problems: [covered('bass', ['verse', 'chorus'])] }))
    const both = { wrong: ['hidden_part: bass in verse'], fine: ['hidden_part: verse'] }
    expect(await turnedDown({ of: OF, ...both })).toEqual([
      'hidden_part of "bass" in "verse" is in it as heard and as not heard. Send one of the two.',
    ])
  })
})

// --- Names ---------------------------------------------------------------------------------------------

describe('an entry that names several', () => {
  it.each<[string, string, readonly string[]]>([
    [
      'one that the report has, and one it has not',
      'hidden_part: bass and claps',
      ['bass told', 'claps'],
    ],
    ['two that it has', 'hidden_part: the bass and the keys', ['bass told', 'keys told']],
    ['two that it has not', 'hidden_part: claps, flute', ['claps', 'flute']],
    ['one that it has not, behind other words', 'hidden_part: I cannot hear the claps', ['claps']],
    ['three', 'hidden_part: "claps", "bass" and "flute"', ['claps', 'bass told', 'flute']],
    [
      'a part in two sections',
      'hidden_part: bass in verse and bridge',
      ['bass in verse told', 'bass in bridge'],
    ],
    [
      'two parts in one section',
      'hidden_part: bass and keys in chorus',
      ['bass in chorus told', 'keys in chorus told'],
    ],
  ])('is a label for each of them: %s', async (_, words, whom) => {
    const { made, told, labels } = talk()
    const problems = [covered('bass', ['verse', 'chorus']), covered('keys', ['chorus'])]
    await made('Song', song({ problems }))
    await told({ of: OF, wrong: [words] })
    expect(await labels()).toEqual(whom.map((each) => `+hidden_part ${each}`))
  })

  it.each<[string, readonly string[]]>([
    ['the bass is gone and the claps', ['bass told', 'claps']],
    ['neither the bass nor the claps', ['bass told', 'claps']],
    [
      'neither in the verse nor in the chorus is the bass there',
      ['bass in verse told', 'bass in chorus told'],
    ],
    ['the bass is gone and also in the chorus', ['bass in chorus told']],
    ['the bass is lost behind the keys and the claps', ['bass told']],
    ['I cannot hear the bass for the claps', ['bass told']],
    [
      'the bass is gone in the verse and in the chorus',
      ['bass in verse told', 'bass in chorus told'],
    ],
    ['the bass in the verse and the chorus is gone', ['bass in verse told', 'bass in chorus told']],
    ['in the verse and the chorus the bass is gone', ['bass in verse told', 'bass in chorus told']],
    // Names alone are more of what is said in front of them, whether a sign or a word joins them.
    ['the bass is gone in the verse and the claps', ['bass in verse told', 'claps in verse']],
    [
      'the bass is lost under the keys in the verse, the claps in the verse',
      ['bass in verse told', 'claps in verse'],
    ],
    [
      'in the verse the bass is lost under the keys and in the chorus',
      ['bass in verse told', 'bass in chorus told'],
    ],
    ['the bass is lost behind the keys and the claps in the verse', ['bass in verse told']],
    ['the bass gets lost in the chorus under the keys and the claps', ['bass in chorus told']],
    ['the claps, the bass in the verse', ['claps in verse', 'bass in verse told']],
    ['far too quiet, the bass in the verse', ['bass in verse told']],
    [
      'lost in the verse and in the chorus - the bass',
      ['bass in verse told', 'bass in chorus told'],
    ],
  ])('is whole where nothing else is joined to them: %s', async (words, whom) => {
    const { made, told, labels } = talk()
    await made('Song', song({ problems: [covered('bass', ['verse', 'chorus'])] }))
    const text = await told({ of: OF, wrong: [`hidden_part: ${words}`] })
    expect(await labels()).toEqual(whom.map((each) => `+hidden_part ${each}`))
    expect(text.join()).not.toContain('only the code')
  })

  it.each<[string, Problem, readonly JsonObject[], string, JsonObject]>([
    [
      'missed by a report that says it of one of them elsewhere',
      covered('bass', ['chorus']),
      [{ wrong: ["hidden_part: I can't hear the bass, the keys and the pad in the verse"] }],
      'They heard hidden_part of "bass" in "verse", hidden_part of "keys" in "verse" and hidden_part of "pad" in "verse", which the report did not say: it missed them.',
      {},
    ],
    [
      'fine, which leaves what they heard elsewhere',
      covered('bass', ['chorus']),
      [
        { wrong: ['hidden_part: the bass is gone in the chorus'] },
        { fine: ['hidden_part: I hear the bass, the keys and the pad in the verse'] },
      ],
      'What they heard before still stands: hidden_part of "bass" in "chorus". In "fine" a code takes back what is named behind it, and a code alone all that is under it.',
      { hidden_part: { heard: 1, not: 0 } },
    ],
    [
      'one that the report has, behind the first',
      covered('keys', ['verse']),
      [{ wrong: ["hidden_part: I can't hear the bass, the keys and the pad in the verse"] }],
      'They heard hidden_part of "bass" in "verse" and hidden_part of "pad" in "verse", which the report did not say: it missed them.',
      { hidden_part: { heard: 1, not: 0 } },
    ],
    [
      'those who cover the one that it is of',
      covered('bass', ['chorus']),
      [
        {
          wrong: [
            'hidden_part: the bass gets lost under the keys, the claps and the pad in the verse',
          ],
        },
      ],
      'They heard hidden_part of "bass" in "verse", which the report did not say: it missed that.',
      {},
    ],
  ])(
    'has the place of a list at its end, also with words in front and signs in it: %s',
    async (_, problem, calls, answer, codes) => {
      const { made, told, score } = talk()
      await made('Song', song({ problems: [problem] }))
      let text: readonly string[] = []
      for (const said of calls) text = await told({ of: OF, ...said })
      expect(text).toContain(answer)
      expect(text.join()).not.toContain('only the code')
      expect(await score()).toEqual(codes)
    },
  )

  it('is of none that it says it is not', async () => {
    const { made, told, labels, turnedDown } = talk()
    await made('Song', song({ problems: [covered('bass', ['verse'])] }))
    for (const words of ['not the bass but the claps', 'not in the chorus and the claps']) {
      expect(await turnedDown({ of: OF, wrong: [`hidden_part: ${words}`] })).toEqual([
        expect.stringMatching(/^The report says hidden_part of "bass", and .* that is meant\. /),
      ])
    }
    for (const words of [
      'not the bass or the keys, the claps',
      'not in the verse or the keys, the claps',
    ]) {
      await told({ of: OF, wrong: [`dark: ${words}`] })
      expect(await labels()).toEqual(['+dark claps'])
    }
  })

  it('is of those it begins with, where nothing looks for it', async () => {
    const { made, told, labels } = talk()
    await made('Song', song())
    const wrong = [
      ...['timing: claps and keys come behind the bass', 'timing: claps drag in the verse'],
      'timing: in the verse it is the claps that drag',
    ]
    await told({ of: OF, wrong })
    expect(await labels()).toEqual([
      ...['+timing claps', '+timing keys', '+timing claps in verse', '+timing claps in verse'],
    ])
  })

  it('is fine in the place that it begins with, where nothing looks for it', async () => {
    const { made, told, labels, score } = talk()
    await made('Song', song())
    await told({ of: OF, wrong: ['timing: late in the verse and again in the chorus'] })
    expect(await labels()).toEqual(['+timing verse', '+timing chorus'])
    // The chorus is what the verse is held against here, and stays as late as they said.
    const fine = ['timing: tighter in the verse than in the chorus']
    expect(await told({ of: OF, fine })).toContain(
      'That takes back what they said before: timing of "verse". The rest of that still stands: timing of "chorus".',
    )
    expect(await labels()).toEqual(['-timing verse'])
    expect(await score()).toEqual({})
    // It is so too where they name a part first, and the place behind that.
    await told({ of: OF, wrong: ['timing: the claps come late in the verse and in the chorus'] })
    expect(await told({ of: OF, fine: ['timing: the claps are fine in the verse'] })).toContain(
      'That takes back what they said before: timing of "claps" in "verse". The rest of that still stands: timing of "claps" in "chorus".',
    )
    // What is said of another one between the two can be what is said of the last one as well.
    for (const words of [
      'late and the keys in the chorus',
      'late in the bridge, the keys in the chorus',
    ]) {
      await told({
        of: OF,
        fine: [`timing: the claps are fine in the verse, the bass is ${words}`],
      })
      expect(await labels()).toEqual(['-timing claps in verse'])
    }
  })

  it.each<[string, readonly string[]]>([
    [
      'the claps come late in the verse, the bass in the chorus',
      ['claps in verse', 'bass in chorus'],
    ],
    [
      'the claps come late in the verse and the bass in the chorus',
      ['claps in verse', 'bass in chorus'],
    ],
    ['the claps in the verse, the bass in the chorus', ['claps in verse', 'bass in chorus']],
    ['the claps come late, the bass in the chorus', ['claps', 'bass in chorus']],
    ['late in the verse, the bass in the chorus', ['verse', 'bass in chorus']],
    ['it drags, the claps in the verse', ['claps in verse']],
    ['not the claps, the bass in the verse', ['bass in verse']],
    [
      'the claps come late in the verse and the chorus and the bass in the bridge',
      ['claps in verse', 'claps in chorus', 'bass in bridge'],
    ],
    [
      'the claps come late in the verse, the bass in the chorus and also the keys in the bridge',
      ['claps in verse', 'bass in chorus', 'keys in bridge'],
    ],
    [
      'in the verse the claps and the keys come late and the bass in the chorus',
      ['claps in verse', 'keys in verse', 'bass in chorus'],
    ],
    // A list has its places behind the parts or in front of them.
    ['the bass in the verse and in the bridge the keys', ['bass in verse', 'keys in bridge']],
    [
      'the bass in the verse and in the chorus and in the bridge the keys',
      ['bass in verse', 'bass in chorus', 'keys in bridge'],
    ],
    [
      'the claps come late in the bridge, the bass and the keys in the verse',
      ['claps in bridge', 'bass in verse', 'keys in verse'],
    ],
    [
      'the claps come late in the bridge, the bass and/or the keys in the verse',
      ['claps in bridge', 'bass in verse', 'keys in verse'],
    ],
    [
      'the claps come late in the bridge and the bass and the keys in the verse',
      ['claps in bridge', 'bass in verse', 'keys in verse'],
    ],
    [
      'the claps come late in the bridge, the bass - in the verse and the chorus',
      ['claps in bridge', 'bass in verse', 'bass in chorus'],
    ],
    [
      'the claps come late in the bridge, in the verse and the chorus the bass',
      ['claps in bridge', 'bass in verse', 'bass in chorus'],
    ],
    ['the claps, the bass in the verse', ['claps in verse', 'bass in verse']],
    [
      'the claps, the bass in the verse, the keys in the bridge',
      ['claps in verse', 'bass in verse', 'keys in bridge'],
    ],
    // A place alone is one more of what stands in front of it, and nobody is counted twice in one.
    ['the claps come late in the verse, in the chorus', ['claps in verse', 'claps in chorus']],
    ['the claps come late, in the verse and the bass', ['claps in verse']],
    [
      'the claps come late, in the verse and the bass and the keys in the chorus',
      ['claps in verse', 'bass in chorus', 'keys in chorus'],
    ],
    ['the claps come behind the keys and the bass in the verse', ['claps in verse']],
    [
      'the claps come late in the verse, the claps in the verse and the chorus',
      ['claps in verse', 'claps in chorus'],
    ],
    // Between two signs is a list of its own where it has parts and a place, whatever it could go on with.
    [
      'in the verse the claps, the bass and the pad in the chorus',
      ['claps in verse', 'bass in chorus', 'pad in chorus'],
    ],
    ['all of it: in the verse and the chorus the bass', ['bass in verse', 'bass in chorus']],
    [
      'all of it: in the verse, the chorus and the bridge the bass',
      ['bass in verse', 'bass in chorus', 'bass in bridge'],
    ],
    // What is said behind several lists is said of each, and "as well" is no more than "too".
    [
      'still off, the claps in the chorus and the bass in the verse are not together',
      ['claps in chorus', 'bass in verse'],
    ],
    [
      'the claps in the chorus and the bass in the verse drag, the keys in the bridge too',
      ['claps in chorus', 'bass in verse', 'keys in bridge'],
    ],
    [
      'the claps come late in the chorus as well and the bass in the verse AS WELL',
      ['claps in chorus', 'bass in verse'],
    ],
    [
      'the claps in the verse are late behind the bass, the keys in the chorus',
      ['claps in verse', 'keys in chorus'],
    ],
    [
      'the claps in the verse and the bass come late with the keys, the pad in the chorus',
      ['claps in verse', 'bass in verse', 'pad in chorus'],
    ],
    // A place that stands alone in front is somebody by itself, and what is said of everybody at the end
    // parts nothing, whether a sign stands in front of it or not.
    ['the verse and the claps in the chorus are fine now', ['verse', 'claps in chorus']],
    ['the verse, and the claps in the chorus, are too slow', ['verse', 'claps in chorus']],
    [
      'the verse and the bridge and the claps in the chorus drag',
      ['verse', 'bridge', 'claps in chorus'],
    ],
    [
      'the bridge, the bass in the verse, the keys in the chorus, all too slow',
      ['bridge', 'bass in verse', 'keys in chorus'],
    ],
    [
      'the claps in the chorus, the bass in the verse and the keys, all too slow',
      ['claps in chorus', 'keys in chorus', 'bass in verse'],
    ],
    [
      'the claps, in the verse the bass drag, the keys in the chorus',
      ['claps', 'bass in verse', 'keys in chorus'],
    ],
    // A full stop ends what words stand in front of, and a semicolon does not.
    ['the claps drag behind the keys. The bass in the chorus too', ['claps', 'bass in chorus']],
    [
      'the claps drag behind the keys! The bass, the pad in the chorus too',
      ['claps', 'bass in chorus', 'pad in chorus'],
    ],
    ['late behind the bass, the keys? The pad in the verse', ['bass', 'keys', 'pad in verse']],
    ['the claps drag behind the keys\nthe bass in the chorus', ['claps', 'bass in chorus']],
    ['late: the bass; the keys in the verse', ['bass in verse', 'keys in verse']],
    [
      'the bass. The keys in the verse and the pad in the chorus drag',
      ['bass in verse', 'keys in verse', 'pad in chorus'],
    ],
    // Words that name nobody are of who stands with them, and nobody goes on behind them.
    ['the claps, a bit late, the bass is fine', ['claps']],
    ['the claps, late. The bass, fine', ['claps']],
    [
      'the claps in the verse, late. The bass in the chorus, behind the keys',
      ['claps in verse', 'bass in chorus'],
    ],
    ['late, the claps in the verse - fine, the bass in the verse', ['claps in verse']],
    ['too late, the claps, as always, in the chorus', ['claps in chorus']],
    [
      'in the verse the bass drags, and in the chorus the claps, I think',
      ['bass in verse', 'claps in chorus'],
    ],
    [
      'the claps in the chorus and the bass in the verse drag, too late, the keys are fine',
      ['claps in chorus', 'bass in verse'],
    ],
    [
      'and it drags, too late, the claps in the verse, the bass in the chorus',
      ['claps in verse', 'bass in chorus'],
    ],
    ['the claps lock in with the bass, but not as well in the verse', ['claps in verse']],
    // A place at the end is not of the last one alone, and one with an "in" of its own can begin a list.
    ['the claps are late, the bass too, in the bridge', ['claps in bridge']],
    [
      'the claps come late, in the chorus, in the bridge the bass',
      ['claps in chorus', 'bass in bridge'],
    ],
  ])('is of each in the place they have, where nothing looks for it: %s', async (words, whom) => {
    const { made, told, labels } = talk()
    await made('Song', song())
    for (const [list, sign, colon] of [
      ['wrong', '+', ':'],
      ['fine', '-', ':'],
      ['wrong', '+', ','],
    ]) {
      await told({ of: OF, [list]: [`timing${colon} ${words}`] })
      expect(await labels()).toEqual(whom.map((each) => `${sign}timing ${each}`))
    }
  })

  it.each<[string, readonly string[], readonly string[]]>([
    // The verse is of the whole piece, or of the bass alone.
    [
      'it comes late in the verse, in the chorus the bass',
      ['verse', 'bass in chorus'],
      ['bass in verse', 'bass in chorus'],
    ],
    [
      'on the verse, at the chorus the bass',
      ['verse', 'bass in chorus'],
      ['bass in verse', 'bass in chorus'],
    ],
    [
      'at the verse, on the chorus the bass',
      ['verse', 'bass in chorus'],
      ['bass in verse', 'bass in chorus'],
    ],
    [
      'all good now, in the verse, in the chorus the bass',
      ['verse', 'bass in chorus'],
      ['bass in verse', 'bass in chorus'],
    ],
    [
      'in the verse, in the chorus the bass, all good now',
      ['verse', 'bass in chorus'],
      ['bass in verse', 'bass in chorus'],
    ],
    [
      'it drags in the chorus and the bass in the verse now',
      ['chorus', 'bass in verse'],
      ['bass in chorus'],
    ],
    // Behind words that name nobody a complaint can go on, and so can what is said against a "fine".
    [
      'the claps come late in the verse, I think, the bass in the chorus too',
      ['claps in verse', 'bass in chorus'],
      ['claps in verse'],
    ],
    [
      'the claps come late in the verse, I think, the bass in the chorus, the keys drag',
      ['claps in verse', 'bass in chorus'],
      ['claps in verse'],
    ],
    // A complaint can name more places of the one in front, and a "fine" with a word behind them does not
    // tell whether the last one is in it.
    [
      'I think the claps in the bridge, the chorus, the verse, the bass in the bridge a bit',
      ['claps in bridge', 'claps in chorus', 'claps in verse', 'bass in bridge'],
      ['claps in bridge', 'claps in chorus', 'claps in verse'],
    ],
    // The second place can be as much of it as the first, or what that is held against.
    ['the verse, all good, the chorus still drags', ['verse', 'chorus'], ['verse']],
    [
      'the claps sit well in the chorus, but not as well in the verse',
      ['claps in chorus', 'claps in verse'],
      ['claps in chorus'],
    ],
    [
      'the claps fit not as well in the verse as in the chorus',
      ['claps in verse', 'claps in chorus'],
      ['claps in verse'],
    ],
    // With a word behind it, it is where the bass is, or the claps too.
    [
      'the claps are fine in the chorus and the bass in the verse now',
      ['claps in chorus', 'claps in verse'],
      ['claps in chorus'],
    ],
    [
      'the keys lock in with the claps in the chorus and the bass in the verse again',
      ['keys in chorus', 'keys in verse'],
      ['keys in chorus'],
    ],
  ])(
    'takes no more back than is sure, where it can be read in two ways: %s',
    async (words, whom, fine) => {
      const { made, told, labels } = talk()
      await made('Song', song())
      await told({ of: OF, wrong: [`timing: ${words}`] })
      expect(await labels()).toEqual(whom.map((each) => `+timing ${each}`))
      await told({ of: OF, fine: [`timing: ${words}`] })
      expect(await labels()).toEqual(fine.map((each) => `-timing ${each}`))
    },
  )

  it('stands until all are fine that it is of, each in the place they have', async () => {
    const { made, told } = talk()
    await made('Song', song())
    const complaint = 'timing: the claps come late in the verse, the bass in the chorus'
    await told({ of: OF, wrong: [complaint] })
    expect(await told({ of: OF, fine: ['timing: the claps are fine in the verse'] })).toContain(
      'That takes back what they said before: timing of "claps" in "verse". The rest of that still stands: timing of "bass" in "chorus".',
    )
    await told({ of: OF, fine: ['timing: the bass is fine in the chorus'] })
    expect((await told({})).filter((line) => line.includes('timing'))).toEqual([
      '1 matter they spoke of again and no longer call wrong: "timing: the claps come late in the verse, the..." (song@1).',
    ])
  })

  it.each<[string, readonly string[], string?]>([
    // One list with signs in it, whatever stands in front of it.
    [
      'the claps drag in the chorus',
      ['much better now, the bass in the verse, the chorus and the bridge'],
    ],
    ['the bass drags in the chorus', ['tight now: the bass, the keys and the pad in the verse']],
    ['keys in verse', ['verse, chorus, bridge: bass']],
    [
      'still off: the bass, the keys and the pad in the verse',
      ['the bass is fine in the verse'],
      'timing of "keys" in "verse" and timing of "pad" in "verse"',
    ],
    [
      'the claps come late in the chorus',
      ['the claps are fine against the bass, the keys and the pad in the verse'],
    ],
    // A second list with signs in it.
    [
      'the claps drag in the bridge',
      ['the claps are fine in the verse, the bass in the chorus, the bridge and the intro'],
    ],
    [
      'the claps in the bridge, the bass, the keys and the pad in the verse',
      ['the bass is fine in the verse', 'the claps are fine in the bridge'],
      'timing of "keys" in "verse" and timing of "pad" in "verse"',
    ],
    [
      'the claps come late in the bridge, the bass, the keys and the pad in the verse',
      ['claps in bridge', 'keys in verse', 'pad in verse'],
      'timing of "bass" in "verse"',
    ],
    // Two lists with words behind both.
    [
      'the claps drag in the verse',
      ['the claps in the chorus and the bass in the verse are fine now'],
    ],
    [
      'the claps drag in the verse',
      ['the claps are fine in the chorus and the bass in the verse as well'],
    ],
    // The last place is of the one that is named in front of it, also with a word behind.
    [
      'the claps drag in the bridge',
      ['it is fine in the chorus and the bass in the verse and the bridge again'],
    ],
    [
      'the claps drag in the verse',
      ['the claps are fine in the chorus, the bass in the verse again'],
    ],
    // A place alone in front is no part's behind it.
    [
      'the verse, and the claps in the chorus, are too slow',
      ['the claps are fine now'],
      'timing of "verse"',
    ],
    // What they say in the same breath still stands.
    [
      'the bass drags in the chorus',
      ['they are fine in the verse, the bass in the chorus still drag'],
    ],
    [
      'the keys drag in the chorus',
      ['the claps in the chorus and the bass in the verse are fine now, the keys still drag'],
    ],
    ['the bass is late', ['the claps, fine. The bass, late']],
    ['the bass drags in the chorus', ['the claps, fine. The bass in the chorus, late']],
    [
      'the pad drags in the bridge',
      ['the claps in the verse, fine, the bass drags in the chorus, the pad in the bridge'],
    ],
    ['the bass drags in the verse', ['fine, the claps in the verse - late, the bass in the verse']],
    ['the chorus drags', ['the verse, all good, the chorus still drags']],
    [
      'everything drags except the claps, the keys and the bass in the verse',
      ['the keys and the bass in the verse'],
    ],
    // Behind a full stop a place is of whoever is named with it.
    [
      'the bass drags in the chorus',
      ['the claps are tight in the verse, the bass too. The keys in the chorus as well'],
    ],
    ['the claps drag behind the keys. The bass in the chorus too', ['the claps in the chorus']],
    [
      'the claps drag behind the keys. The bass in the chorus too',
      ['the bass is fine now'],
      'timing of "claps"',
    ],
    [
      'the claps sit well in the chorus, but not as well in the verse',
      ['the claps in the verse'],
      'timing of "claps" in "chorus"',
    ],
  ])(
    'stands but for what is fine, where nothing looks for it: %s',
    async (complaint, fine, rest) => {
      const { made, told } = talk()
      const sections = ['verse', 'chorus', 'bridge', 'intro'].map((name) => ({
        ...{ ...PIECE.sections[0], name },
      }))
      await made('Song', song({}, { sections }))
      await told({ of: OF, wrong: [`timing: ${complaint}`] })
      let text: readonly string[] = []
      for (const words of fine) text = await told({ of: OF, fine: [`timing: ${words}`] })
      expect(text.join()).toContain(
        rest === undefined
          ? `Under what nothing looks for there is still ${quoted(`timing: ${complaint}`)}. `
          : `The rest of that still stands: ${rest}.`,
      )
    },
  )

  it('is of none that it leaves out', async () => {
    const { made, told, labels, turnedDown } = talk()
    await made('Song', song({ problems: [covered('bass', ['verse'])] }))
    const wrong = [
      'timing: everywhere except in the verse',
      'timing: all of it, except for the keys',
      'timing: not the bass in the verse and the keys in the chorus',
      'timing: everything drags except the claps, the keys and the bass in the verse',
    ]
    await told({ of: OF, wrong })
    expect(await labels()).toEqual(['+timing', '+timing', '+timing', '+timing'])
    for (const words of ['hidden_part, except the bass', 'hidden_part: except for the bass']) {
      expect(await turnedDown({ of: OF, wrong: [words] })).toEqual([
        expect.stringMatching(/^The report says hidden_part of "bass", and .* that is meant\. /),
      ])
    }
  })

  it.each<[string, string, string?]>([
    // Behind a word for all of them, and behind what says "except" wherever it stands.
    ['everything but the bass is late', ''],
    ['all but bass', ''],
    ['everybody but the bass drags', ''],
    ['everyone but the bass and the keys', ''],
    ['anything but the bass', ''],
    ['anyone but the bass', ''],
    ['everywhere but in the verse', ''],
    ['everything else but the bass is late', ''],
    ['all of them, but for the bass', ''],
    ['everything drags, but the bass', ''],
    ['it all drags but the bass, I think', ''],
    ['all late apart from the bass', ''],
    ['aside from the bass it drags', ''],
    ['every one of them other than the bass', ''],
    ['late, besides the bass', ''],
    ['late in the chorus except for the bass', 'chorus', ''],
    // What is left out of somebody who is named is not fine either.
    ['the claps drag everywhere but in the verse', 'claps', ''],
    ['the claps, except in the verse', 'claps', ''],
    ['the claps, but not in the verse', 'claps', ''],
    ['the claps, except in the verse. In the chorus too', 'claps', ''],
    ['the claps but not the bass', 'claps', 'claps'],
    ['the claps in the chorus, except in the verse', 'claps in chorus', 'claps in chorus'],
    ['the claps, but not the bass in the verse', 'claps', 'claps'],
    // Behind "nobody" it is the only one that it is of, and the only one that is not fine.
    ['nobody but the bass is late', 'bass', ''],
    ['no one except the bass is late', 'bass', ''],
    ['none of them but the bass', 'bass', ''],
    ['nothing but the bass', 'bass', ''],
    ['nobody apart from the bass is late', 'bass', ''],
    ['nothing except the bass drags', 'bass', ''],
    ['all fine, nobody but the bass is late', 'bass', ''],
    // More is said of the bass here, and nothing tells which of the two is fine.
    ['everything is tight now but the bass drags', 'bass', ''],
    ['it was late, but the bass is tight now', 'bass', ''],
    ['the claps are tight now, but in the verse they drag', 'claps in verse', ''],
    // None of these leaves out whoever comes behind it.
    ['besides, the bass drags', 'bass', 'bass'],
    ['apart from that the bass drags', 'bass', 'bass'],
    ['all but gone in the verse', 'verse', 'verse'],
    ['it all drags. But the bass', 'bass', ''],
  ])(
    'is of nobody whom it leaves out, where nothing looks for it: %s',
    async (words, wrong, fine = wrong) => {
      const { made, told, labels } = talk()
      await made('Song', song())
      const read = (sign: string, whom: string): string => `${sign}timing ${whom}`.trim()
      await told({ of: OF, wrong: [`timing: ${words}`] })
      expect(await labels()).toEqual([read('+', wrong)])
      await told({ of: OF, fine: [`timing: ${words}`] })
      expect(await labels()).toEqual([read('-', fine)])
    },
  )

  it.each<[string, readonly string[]]>([
    ['everything but the bass is clear now', ['bass']],
    ['all clear now, except the bass and the keys', ['bass', 'keys']],
    ['clear, apart from how the bass is buried', ['bass']],
    ['nobody but the bass is buried', ['bass']],
    ['it is all clear now but the bass is gone', ['bass']],
    ['clear now, but the bass is gone', ['bass']],
    ['in the chorus, except for the bass', ['bass']],
    ['the claps, except in the verse', ['verse']],
    ['the claps are clear now, but not in the verse', ['verse']],
  ])(
    'is no "fine" by a code of a report where it leaves out who that would be on: %s',
    async (words, out) => {
      const fine = [`hidden_part: ${words}`]
      for (const its of [{}, { problems: [covered('bass', ['verse'])] }]) {
        const { made, told, labels, turnedDown } = talk()
        await made('Song', song(its))
        expect(await turnedDown({ of: OF, fine })).toEqual([
          `hidden_part in "fine" would take in ${listed(out.map(quoted))}, of which it says the contrary. Send an entry for each part or section that is fine, by its name.`,
        ])
        // Whoever is named in it alone is, and what they say of the others is none of that.
        await told({ of: OF, fine: ['hidden_part: the claps, but not the pad in the verse'] })
        expect(await labels()).toEqual(['-hidden_part claps'])
      }
    },
  )

  it.each<[string, readonly [string, string], string?]>([
    ['hidden_part: the claps are buried under the bass', ['claps', 'bass']],
    ['hidden_part: claps under bass', ['claps', 'bass']],
    ['hidden_part: the claps (under the bass)', ['claps', 'bass']],
    ['hidden_part: I can not hear the claps for the bass', ['claps', 'bass']],
    ['hidden_part: the claps are not under the bass', ['claps', 'bass']],
    ['hidden_part: the pad is as clear as the bass', ['pad', 'bass']],
    ['hidden_part: claps gehen neben dem bass verloren', ['claps', 'bass']],
    ['hidden_part: I lose the claps to the bass', ['claps', 'bass']],
    ['hidden_part: the claps are buried under the keys and the bass', ['claps', 'bass']],
    ['hidden_part: the claps are buried under the keys, the bass', ['claps', 'bass']],
    ['hidden_part: the claps and the pad, both buried under the bass', ['claps and pad', 'bass']],
    // Whoever it is, they say where.
    [
      'hidden_part: in the chorus the claps are buried under the bass',
      ['claps in chorus', 'bass in chorus'],
    ],
    [
      'hidden_part: the claps are buried under the bass in the chorus',
      ['claps in chorus', 'bass in chorus'],
    ],
    [
      'hidden_part: in the chorus, the claps are buried under the bass',
      ['claps in chorus', 'bass in chorus'],
    ],
    // What stands behind a sign can be something else, and names them in the same order.
    ['hidden_part, the claps are buried under the bass', ['claps', 'bass']],
    ['hidden_part: I do not like it, the claps are buried under the bass', ['claps', 'bass']],
    ['hidden_part: in the verse, the claps are gone', ['claps in verse', 'bass in verse'], 'verse'],
    [
      'hidden_part: too quiet in the verse, mostly the claps',
      ['claps in verse', 'bass in verse'],
      'verse',
    ],
    [
      'hidden_part: far too quiet, in the verse, the claps are gone',
      ['claps in verse', 'bass in verse'],
      'verse',
    ],
    ['hidden_part, in the verse the claps are gone', ['claps in verse', 'bass in verse'], 'verse'],
    [
      'hidden_part, in the bridge the claps are weaker than in the verse',
      ['claps in bridge', 'bass in verse'],
      'verse',
    ],
    // By the place it is of the bass, and nothing tells whether the claps are lost there or are in its way.
    [
      'hidden_part: in the verse it is buried under the claps',
      ['claps in verse', 'bass in verse'],
      'verse',
    ],
    [
      'hidden_part: in the verse it is buried under the claps, the pad',
      ['claps and pad in verse', 'bass in verse'],
      'verse',
    ],
    [
      'hidden_part: in the bridge it is under the claps, and gone in the verse',
      ['claps in bridge', 'bass in verse'],
      'verse',
    ],
    [
      'hidden_part: the bass is louder in the bridge than in the verse',
      ['bass in bridge', 'bass in verse'],
      'verse',
    ],
    ['empty_section: the verse feels empty after the chorus', ['verse', 'chorus']],
    ['empty_section, the verse feels empty after the chorus', ['verse', 'chorus']],
    ['empty_section: the verse leads out of the chorus well', ['verse', 'chorus']],
  ])(
    'is asked about where the report says it of somebody who is not named first: %s',
    async (words, calls, where) => {
      const { made, told, labels, turnedDown } = talk()
      const empty: Problem = {
        ...{ code: 'empty_section', said: 'nothing sounds in chorus', sections: ['chorus'] },
      }
      await made('Song', song({ problems: [covered('bass', ['verse']), empty] }))
      const [code] = words.split(/[:,]/)
      const [whom] = calls[1].split(' in ')
      const said = `${quoted(whom)}${where === undefined ? '' : ` in ${quoted(where)}`}`
      for (const list of ['wrong', 'fine']) {
        expect(await turnedDown({ of: OF, [list]: [words] })).toEqual([
          asksWhich(code, said, calls, list),
        ])
      }
      // Each of the two can be sent as it is written there.
      const [first, other] = calls.map((call) => `${code}: ${call}`)
      await told({ of: OF, wrong: [first] })
      expect((await labels()).join()).not.toContain('told')
      await told({ of: OF, wrong: [other] })
      expect((await labels())[0]).toContain(`+${code} ${whom}`)
    },
  )

  it.each<[string, readonly string[]]>([
    ['hidden_part: the bass covers the claps', ['hidden_part bass told']],
    ['hidden_part: the bass and the keys cover the claps', ['hidden_part bass told']],
    [
      'hidden_part: the bass is lost behind the keys, the claps and the pad',
      ['hidden_part bass told'],
    ],
    [
      'hidden_part: the bass is weaker in the chorus than in the verse',
      ['hidden_part bass in chorus told'],
    ],
    ['empty_section: the chorus is emptier than the verse', ['empty_section chorus told']],
    // A section is that for whoever is named there.
    ['empty_section: only the claps are left in the chorus', ['empty_section chorus told']],
    ['empty_section: in the chorus the claps are alone', ['empty_section chorus told']],
    [
      'empty_section: the chorus is empty, the claps are alone there',
      ['empty_section chorus told'],
    ],
    // Behind a comma it can be something else, so of two of them it is the one that the report says it of.
    ['hidden_part, the bass in the chorus is gone', ['hidden_part bass in chorus told']],
    ['hidden_part, the bass and the claps are gone', ['hidden_part bass told']],
    // Names alone behind a place are of who is meant there.
    ['hidden_part: the chorus, the claps', ['hidden_part claps in chorus']],
    ['hidden_part: it is gone in the chorus, the claps', ['hidden_part claps in chorus']],
    // The report says it of nobody who is named.
    ['hidden_part: the claps are buried under the pad', ['hidden_part claps']],
    [
      'hidden_part: in the verse the claps are buried under the pad',
      ['hidden_part claps in verse'],
    ],
  ])('is of who is named first, and of nobody behind that: %s', async (words, whom) => {
    const { made, told, labels } = talk()
    const empty: Problem = {
      ...{ code: 'empty_section', said: 'nothing sounds in chorus', sections: ['chorus'] },
    }
    await made('Song', song({ problems: [covered('bass', ['chorus']), empty] }))
    for (const [list, sign] of [
      ['wrong', '+'],
      ['fine', '-'],
    ]) {
      await told({ of: OF, [list]: [words] })
      expect(await labels()).toEqual(whom.map((each) => `${sign}${each}`))
    }
  })

  it('is of who is named first alone, also where the report says it of one behind that', async () => {
    const { made, told, labels } = talk()
    const problems = [covered('bass', ['verse']), covered('keys', ['chorus'])]
    await made('Song', song({ problems }))
    await told({ of: OF, wrong: ['hidden_part: the bass is lost behind the claps and the keys'] })
    expect(await labels()).toEqual(['+hidden_part bass told'])
  })

  it('is told of whole, and counts for the one and for the other', async () => {
    const { made, told } = talk()
    await made('Song', song({ problems: [covered('bass', ['verse'])] }))
    const text = await told({ of: OF, wrong: ['hidden_part: bass and claps'] })
    expect(text).toContain('The report was right about hidden_part of "bass".')
    expect(text).toContain(
      'They heard hidden_part of "claps", which the report did not say: it missed that.',
    )
    const score = await told({})
    expect(score).toContain('- hidden_part: heard 1 time')
    expect(score).toContain('They heard what the report did not say: hidden_part in 1 version.')
  })

  it('leads to the one that the report says it of, and to the other as well', async () => {
    const { made, told, labels } = talk()
    const problems: Problem[] = [
      {
        ...{ code: 'crowded_low_end', said: '"keys" is as strong as "bass" under 112 Hz' },
        ...{ parts: ['keys', 'bass'], sections: ['verse'] },
      },
    ]
    await made('Song', song({ problems }))
    await told({ of: OF, wrong: ['crowded_low_end: pad and bass'] })
    expect(await labels()).toEqual(['+crowded_low_end pad', '+crowded_low_end keys told'])
    // Both of these lead to one, which is counted once.
    await told({ of: OF, wrong: ['crowded_low_end: keys and bass'] })
    expect(await labels()).toEqual(['+crowded_low_end keys told'])
  })

  it.each<[string, string, readonly string[]]>([
    ['named with one that is', 'hidden_part: the strings and the claps', ['claps aside']],
    ['not named, where the code is alone', 'hidden_part', []],
    ['not named, where a section is', 'hidden_part: bridge', []],
  ])('is told of whom no place of a blind reel is on: %s', async (_, words, others) => {
    const { made, blindReel, told, labels } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    const text = await told({ of: NAME, yes: [2, 3], no: [1], wrong: [words] })
    expect(text.join('\n')).toMatch(
      /The report was right about hidden_part of "strings".* \(place 3\)\./,
    )
    const [strings, ...rest] = await labels()
    expect(strings).toMatch(/^\+hidden_part strings( in bridge)? told$/)
    expect(rest).toEqual(others.map((each) => `+hidden_part ${each}`))
    const not = 'does not count for harbour-at-six@1, because a place of this reel can be spoilt.'
    expect(
      text.filter((line) => line.includes('not count for')).map((line) => line.split(' If ')[0]),
    ).toEqual(others.map(() => `hidden_part of "claps" ${not}`))
  })

  it('is asked for in entries of their own where it has several parts and several sections', async () => {
    const { made, turnedDown } = talk()
    await made('Song', song({ problems: [covered('bass', ['verse'])] }))
    const words = 'hidden_part: bass and keys in verse and chorus'
    expect(await turnedDown({ of: OF, wrong: [words] })).toEqual([
      'hidden_part in "wrong" names several parts and several sections, and which part goes with which is not said. Send an entry for each, as in "hidden_part: bass in verse".',
    ])
  })

  it.each([
    'the claps get lost under the keys in the chorus, and the bass in the verse',
    'the claps get lost under the keys in the chorus and the bass in the verse',
    'the claps are weaker in the chorus than in the bridge, the bass in the verse',
    'the claps are gone in the chorus and in the verse the bass',
    'in the chorus the claps get lost under the keys and the bass in the verse',
    'in the chorus, the claps get lost under the keys, in the verse the bass',
  ])('is asked for so as well where one behind has a place of its own: %s', async (words) => {
    for (const problems of [
      [covered('claps', ['chorus'])],
      [covered('claps', ['chorus']), covered('bass', ['verse'])],
      [covered('claps', ['verse'])],
    ]) {
      const { made, turnedDown } = talk()
      await made('Song', song({ problems }))
      for (const list of ['wrong', 'fine']) {
        expect(await turnedDown({ of: OF, [list]: [`hidden_part: ${words}`] })).toEqual([
          `hidden_part in "${list}" names several parts and several sections, and which part goes with which is not said. Send an entry for each, as in "hidden_part: claps in chorus".`,
        ])
      }
    }
  })
})

describe('a part that goes along with a hidden one', () => {
  it.each<[string, readonly string[]]>([
    ['alone', ['flute']],
    ['with another', ['claps', 'flute']],
  ])('is as hidden as that is, where the report names it %s', async (_, along) => {
    const { made, told, score } = talk()
    await made('Song', song({ problems: [covered('bass', ['verse'], along)] }))
    expect(await told({ of: OF, wrong: ['hidden_part: flute'] })).toContain(
      'The report was right about hidden_part of "flute".',
    )
    expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
    expect(await told({ of: OF, fine: ['hidden_part: the flute'] })).toContain(
      'They did not hear hidden_part of "flute", which the report said.',
    )
    expect(await score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
    // What is left out is still the bass, and what covers it is nobody who is hidden.
    expect((await told({ of: OF, wrong: ['hidden_part: pad'] })).join()).toContain(
      'which the report did not say',
    )
  })

  it('is meant where it is named first, and so is one that another is in the way of', async () => {
    const low: Problem = {
      ...{ code: 'crowded_low_end', parts: ['keys', 'bass'], sections: ['verse'] },
      said: '"keys" is as strong as "bass" under 120 Hz, where that one lives',
    }
    const { made, told, labels, turnedDown } = talk()
    const problems = [covered('bass', ['verse'], ['flute']), covered('keys', ['chorus']), low]
    await made('Song', song({ problems }))
    const wrong = [
      'hidden_part: flute lies under the claps',
      'crowded_low_end: bass hides the claps',
    ]
    await told({ of: OF, wrong })
    expect(await labels()).toEqual(['+hidden_part flute told', '+crowded_low_end keys told'])
    // Behind somebody else nothing tells whether it is, and nor does it for who stands in one list with it.
    for (const [code, words, first, other] of [
      ['hidden_part', 'claps lie over the flute', 'claps', 'flute'],
      ['crowded_low_end', 'claps hide the bass', 'claps', 'bass'],
      ['hidden_part', 'pad lies over the oboe and the bass', 'pad', 'bass'],
    ]) {
      expect(await turnedDown({ of: OF, wrong: [`${code}: ${words}`] })).toEqual([
        asksWhich(code, quoted(other), [first, other]),
      ])
    }
  })

  it('is one of those that the report only counts, where it has no room for their names', async () => {
    const { made, told, labels } = talk()
    const along = ['claps', 'flute', 'oboe', 'horn']
    const { said, ...its } = covered('bass', ['verse'], along)
    const parts = ['bass', 'pad', 'keys', ...along].map(part)
    const problems = [{ ...its, said: said.replace(' along', ' and 2 more along') }]
    await made('Song', song({ problems }, { parts }))
    await told({ of: OF, wrong: ['hidden_part: keys', 'hidden_part: pad'] })
    // What covers it is named as something else, and is not among those.
    expect(await labels()).toEqual(['+hidden_part keys told', '+hidden_part pad'])
  })

  it('is fine with the code alone, which is all that the report says of it', async () => {
    const { made, told, score, turnedDown } = talk()
    await made('Song', song({ problems: [covered('bass', ['verse'], ['flute'])] }))
    await told({ of: OF, wrong: ['hidden_part: flute', 'hidden_part: claps'] })
    // What the report did not say is taken back with it, and that is told.
    expect(await told({ of: OF, fine: ['hidden_part'] })).toEqual([
      ...[`Kept for ${OF}.`, 'They did not hear hidden_part of "bass", which the report said.'],
      'That takes back what they said before: hidden_part of "flute" and hidden_part of "claps".',
    ])
    expect(await score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
    expect((await told({})).join()).not.toContain('They heard what the report did not say')
    const both = { wrong: ['hidden_part: flute'], fine: ['hidden_part'] }
    expect(await turnedDown({ of: OF, ...both })).toEqual([
      'hidden_part of "flute" is in it as heard and as not heard. Send one of the two.',
    ])
  })

  it.each([
    ['hidden_part: flute', 'Hidden parts!'],
    ['dry: oboe', 'too dry'],
  ])('is fine with the code alone however that is written: %s, %s', async (wrong, fine) => {
    const { made, told, score } = talk()
    const dry: Remark = { code: 'dry', said: '"keys", "claps" and 2 more stand in no room' }
    await made('Song', song({ problems: [covered('bass', ['verse'], ['flute'])], remarks: [dry] }))
    await told({ of: OF, wrong: [wrong] })
    const [code] = wrong.split(':')
    expect(await score()).toEqual({ [code]: { heard: 1, not: 0 } })
    await told({ of: OF, fine: [fine] })
    expect(await score()).toEqual({ [code]: { heard: 0, not: 1 } })
  })

  it('is what they heard at a place of a blind reel, where their words name it', async () => {
    const problem = covered('bass', ['verse'], ['flute'])
    const { made, blindReel, told, labels } = talk()
    await made('Song', song({ problems: [problem] }))
    await blindReel(...asksOf(problem))
    const words = ['hidden_part: flute', 'hidden_part: claps']
    const text = await told({ of: REEL_OF_SONG, yes: [1, 2], wrong: words })
    expect(text).toContain('The report was right about hidden_part of "flute" (place 2).')
    expect(await labels()).toEqual(['+hidden_part flute told', '+hidden_part claps aside'])
  })

  it('is known by the words that the report writes of it today', async () => {
    const tune = 'E4:1 G4:1 A4:2 | B4:1 A4:1 G4:2 | E4:1 G4:1 A4:2 | C5:1 B4:1 A4:2'
    const { report: its } = await new Reporter().of({
      ...{ title: 'Along', tempo: 90, key: 'A minor' },
      parts: {
        strings: { sound: 'chamber-strings', role: 'pad', level: -24 },
        flute: { sound: 'felt-piano', role: 'pad', level: -24 },
        wall: { sound: 'organ', role: 'chords', level: 3 },
      },
      sections: {
        A: {
          ...{ bars: 4, chords: 'Am7 | G6 | Am7 | Fmaj7' },
          play: {
            ...{ strings: tune, flute: tune.replaceAll('5', '6').replaceAll('4:', '5:') },
            wall: { follow: 'chords' },
          },
        },
      },
    })
    const [{ parts: [first] = [], said }] = its.problems.filter(
      ({ code }) => code === 'hidden_part',
    )
    const other = first === 'flute' ? 'strings' : 'flute'
    expect(said).toContain(`"${other}" along, is covered`)
    const { made, told } = talk()
    await made('Along', its)
    expect(await told({ of: 'along@1', wrong: [`hidden_part: ${other}`] })).toContain(
      `The report was right about hidden_part of "${other}".`,
    )
  })
})

describe('a part or a section that is called like a code', () => {
  const NAMED = { parts: ['clean', 'bass', 'Far pad', 'Hidden part'].map(part) }
  const DARK = [{ ...PIECE.sections[0], name: 'dark' }]

  it.each(['clean: too loud', 'clean, too loud', 'the clean: too loud', 'dark: too quiet'])(
    'is meant where words stand behind its name: %s',
    async (words) => {
      const { made, told, labels } = talk()
      const remarks = [remark('clean'), remark('dark')]
      await made('Song', song({ remarks }, { ...NAMED, sections: DARK }))
      const text = await told({ of: OF, wrong: [words] })
      expect(await labels()).toEqual([`+"${words}"`])
      expect(text.some((line) => line.startsWith(`${quoted(words)} has no code`))).toBe(true)
    },
  )

  it('is said to have been taken for the name, and is the code where that is sent alone', async () => {
    const { made, told, labels } = talk()
    await made('Song', song({ remarks: [remark('clean')] }, NAMED))
    expect(await told({ of: OF, wrong: ['clean: too loud'] })).toContain(
      '"clean: too loud" begins with a name that is in the piece and is a code as well, and was taken for the name. Where the code is meant, send that alone.',
    )
    await told({ of: OF, wrong: ['clean'] })
    expect(await labels()).toEqual(['+clean told'])
    expect(await told({ of: OF, wrong: ['clean: too loud', 'hidden part: soft'] })).toContain(
      '"clean: too loud" and "hidden part: soft" begin with names that are in the piece and are codes as well, and were taken for the names. Where a code is meant, send that alone.',
    )
  })

  it('is a code all the same with an underscore in it, which no name is written with', async () => {
    const { made, told, labels } = talk()
    await made('Song', song({ problems: [covered('bass', ['verse'])] }, NAMED))
    await told({ of: OF, wrong: ['hidden_part: bass'] })
    expect(await labels()).toEqual(['+hidden_part bass told'])
  })

  it('is not meant by a code that only begins with its name', async () => {
    const { made, told, labels } = talk()
    await made('Song', song({}, { parts: ['silent', 'bass'].map(part) }))
    await told({ of: OF, wrong: ['silent part: bass'] })
    expect(await labels()).toEqual(['+silent_part bass'])
  })

  it('is no code that is written wrong', async () => {
    const { made, told, labels } = talk()
    await made('Song', song({}, NAMED))
    await told({ of: OF, wrong: ['far_pad: too soft'] })
    expect(await labels()).toEqual(['+"far_pad: too soft"'])
  })

  it.each([
    ['a word that joins two', 'plus', 'the plus is gone'],
    ['two words of which the first is "a"', 'a cappella', 'a cappella in the verse'],
    ['a long number', '1234', '1234 too quiet'],
  ])('is meant too where it is %s', async (_, name, words) => {
    const { made, told, labels } = talk()
    const parts = [name, 'bass'].map(part)
    await made('Song', song({ problems: [covered(name, ['verse'])] }, { parts }))
    const text = await told({ of: OF, wrong: [`hidden_part: ${words}`] })
    expect(text.join()).not.toContain('only the code')
    const where = words.includes('verse') ? ' in verse' : ''
    expect(await labels()).toEqual([`+hidden_part ${name}${where} told`])
    await told({ of: OF, wrong: [`timing: ${words}`] })
    expect(await labels()).toEqual([`+timing ${name}${where}`])
  })

  it('is no second code of an entry', async () => {
    const { made, told, labels } = talk()
    await made('Song', song({ remarks: [remark('dark')] }, NAMED))
    await told({ of: OF, wrong: ['dark: the bass, clean'] })
    expect(await labels()).toEqual(['+dark bass told', '+dark clean told'])
  })
})

it.each([
  ['written as one sign', 'élan', 'élan'],
  ['written as two', 'élan', 'élan'],
])(
  'a name with an accent is found in words that write it the other way: %s',
  async (_, name, said) => {
    const { made, told, labels } = talk()
    const parts = { parts: [name, 'bass'].map(part) }
    await made(
      'Song',
      song({ problems: [covered(name, ['verse']), covered('bass', ['verse'])] }, parts),
    )
    await told({ of: OF, wrong: [`hidden_part: ${said}`] })
    expect(await labels()).toEqual([`+hidden_part ${name} told`])
  },
)

// --- More than a code ------------------------------------------------------------------------------------

describe('a code that stands alone', () => {
  it.each(['hidden part.', 'hidden_part!', 'hidden_part:', 'hidden_part ...', 'Hidden part?'])(
    'is of each that the report says it of, whatever sign is behind it: %s',
    async (words) => {
      const { made, told, labels } = talk()
      const problems = [covered('bass', ['verse']), covered('keys', ['verse'])]
      await made('Song', song({ problems }))
      await told({ of: OF, wrong: [words] })
      expect(await labels()).toEqual(['+hidden_part bass told', '+hidden_part keys told'])
    },
  )

  it('is the one that does, where a longer one begins with it', async () => {
    const { made, told, labels } = talk()
    await made('Song', song())
    await told({ of: OF, wrong: ['silent - part of it is missing', 'silent part'] })
    expect(await labels()).toEqual(['+silent', '+silent_part'])
  })

  it('is of whoever they go on about, where that is one that the report says it of', async () => {
    const { made, told, labels } = talk()
    await made('Song', song({ problems: [covered('bass', ['verse'])] }))
    await told({ of: OF, wrong: ['hidden_part, the bass is gone in the verse'] })
    expect(await labels()).toEqual(['+hidden_part bass in verse told'])
    for (const words of [
      'the bass is gone under the claps',
      'the bass is gone, the claps in the verse',
    ]) {
      await told({ of: OF, wrong: [`hidden_part, ${words}`] })
      expect(await labels()).toEqual(['+hidden_part bass told'])
    }
  })

  it('is one where what they say of it is called like another one, and nothing looks for the first', async () => {
    const { made, told, labels } = talk()
    await made('Song', song({ remarks: [remark('dry')] }))
    await told({ of: OF, wrong: ['rooms: too dry'] })
    expect(await labels()).toEqual(['+rooms'])
  })

  it('is kept with their words, where nothing looks for it and those came in "said"', async () => {
    const { made, told, kept } = talk()
    await made('Song', song())
    const first = 'nice, but the claps come in late at the chorus'
    const text = await told({ of: OF, said: first, wrong: ['timing'] })
    expect(text).toContain(
      'Nothing looks for timing yet. What they said is kept in their words: "timing: nice, but the claps come in late at t...".',
    )
    expect((await kept())[0]).toMatchObject({
      ...{ said: first, labels: [{ words: `timing: ${first}`, code: 'timing' }] },
    })
    // A second one with the same code is another complaint.
    await told({ of: OF, said: 'the bridge drags', wrong: ['timing'] })
    const score = await told({})
    expect(score).toContain('- song@1: "timing: the bridge drags"')
    expect(score).toContain('- song@1: "timing: nice, but the claps come in late at t..."')
  })

  it('is kept with what stands behind it where that is something, whatever else they said', async () => {
    const { made, told, kept } = talk()
    await made('Song', song())
    await told({ of: OF, said: 'the rest of it is lovely', wrong: ['timing: late claps'] })
    expect((await kept())[0]).toMatchObject({ labels: [{ words: 'timing: late claps' }] })
  })

  it('is asked for their words where there are none, and gives way to them', async () => {
    const { made, told } = talk()
    await made('Song', song())
    expect((await told({ of: OF, wrong: ['timing'] })).slice(0, 2)).toEqual([
      'Kept for song@1.',
      'Nothing looks for timing yet, and what they said of it is not in it. Send that again with their words behind it, as in "timing: late claps".',
    ])
    expect(await told({})).toContain('- song@1: "timing"')
    await told({ of: OF, wrong: ['timing: late claps'] })
    const score = await told({})
    expect(score).toContain('- song@1: "timing: late claps"')
    expect(score).not.toContain('- song@1: "timing"')
    // Once there are some, nobody is asked for them again, and the code alone is those said once more.
    expect((await told({ of: OF, wrong: ['timing'] })).join()).not.toContain('is not in it')
    expect(await told({})).toEqual(score.map((line) => line.replace('said once', 'said 2 times')))
  })
})

describe('an entry with more in it than a code', () => {
  it.each<[string, string[], string]>([
    ['fine', ['dark, dry and clean'], 'dark, dry and clean'],
    ['fine', ['dark, dry, clean'], 'dark, dry and clean'],
    ['wrong', ['dark, and dry too'], 'dark and dry'],
    ['wrong', ['too dark and too dry'], 'dark and dry'],
    ['wrong', ['dark/dry'], 'dark and dry'],
    ['wrong', ['hidden_part: bass, silent_part: pad'], 'hidden_part and silent_part'],
    ['wrong', ['hidden_part: bass; dry'], 'hidden_part and dry'],
    ['wrong', ['dark: dry'], 'dark and dry'],
    ['fine', ['dark: dry, clean'], 'dark, dry and clean'],
    ['wrong', ['silent part/dry'], 'silent_part and dry'],
    ['wrong', ['dark: the keys - dry'], 'dark and dry'],
  ])('is turned down where that is another one: %s %j', async (list, words, codes) => {
    const { made, turnedDown } = talk()
    const remarks = [remark('dark'), remark('dry'), remark('clean')]
    await made('Song', song({ problems: [covered('bass', ['verse'])], remarks }))
    expect(await turnedDown({ of: OF, [list]: words })).toEqual([
      `An entry of "${list}" has several codes in it: ${codes}. Send each of them as an entry of its own.`,
    ])
  })

  it('is turned down where that names somebody else, who can be meant or not', async () => {
    const { made, turnedDown } = talk()
    await made('Song', song({ problems: [covered('bass', ['verse'])] }))
    expect(await turnedDown({ of: OF, wrong: ['hidden_part, and the claps come late'] })).toEqual([
      'The report says hidden_part of "bass", and what stands behind it in "wrong" does not say whether that is meant. Name the one they mean, "hidden_part: bass", or send "hidden_part" alone for all that the report says of it. What else was said goes in an entry of its own.',
    ])
  })

  it.each<[string, string, string, string]>([
    ['the pad comes in and the bass disappears', '"bass"', 'pad', 'bass'],
    ['the pad comes in, the bass disappears', '"bass"', 'pad', 'bass'],
    ['the claps are fine but the bass is gone', '"bass"', 'claps', 'bass'],
    ['the claps are there, but not the bass', '"bass"', 'claps', 'bass'],
    ['the claps, they are there, but not the bass', '"bass"', 'claps', 'bass'],
    ['the claps, not the keys, the bass is gone', '"bass"', 'claps', 'bass'],
    ['the claps, the pad but not the bass', '"bass"', 'claps', 'bass'],
    ['the claps, but the bass', '"bass"', 'claps', 'bass'],
    ['the claps, the bass is gone, in the verse', '"bass"', 'claps', 'bass'],
    ['the pad is loud and covers the bass', '"bass"', 'pad', 'bass'],
    ['the pad and the keys cover the bass', '"bass"', 'pad', 'bass'],
    ['claps, keys, and the bass is too loud', '"bass"', 'claps and keys', 'bass'],
    ['it is fine in the verse, the bass is gone later', '"bass"', 'verse', 'bass'],
    ['the verse, and the bass is too loud in the chorus', '"bass"', 'verse', 'bass in chorus'],
    ['fine in the verse, gone in the chorus', '"bass" in "chorus"', 'verse', 'bass in chorus'],
    ['the verse is fine but the chorus is not', '"bass" in "chorus"', 'verse', 'bass in chorus'],
    [
      'the bass is fine in the verse but gone in the chorus',
      '"bass" in "chorus"',
      'bass in verse',
      'bass in chorus',
    ],
    // Whoever is named with another place can be what covers the first one there.
    [
      'the bass is fine in the verse but buried under the keys in the chorus',
      '"bass" in "chorus"',
      'bass in verse',
      'bass in chorus',
    ],
    // Where the first one is, the other one is only where both are named in one breath.
    ['the claps are fine in the verse but the bass is gone', '"bass"', 'claps in verse', 'bass'],
    // Named without the first one, it has the place that is named with it, and nobody else's.
    [
      'the claps are fine in the verse but the bass is gone in the chorus',
      '"bass"',
      'claps in verse',
      'bass in chorus',
    ],
    [
      'in the bridge the claps are clear, in the verse the bass is gone',
      '"bass"',
      'claps in bridge',
      'bass in verse',
    ],
    [
      'the claps and the keys are fine in the verse but the bass is gone in the chorus',
      '"bass"',
      'claps',
      'bass in chorus',
    ],
    [
      'the claps are fine in the verse and the bridge but the bass is gone in the chorus',
      '"bass"',
      'claps in verse',
      'bass in chorus',
    ],
    [
      'the claps are fine in the verse but in the chorus and the bridge the bass is gone',
      '"bass"',
      'claps in verse',
      'bass in chorus and bridge',
    ],
    [
      'the claps are fine but the bass in the chorus is covered by the pad',
      '"bass"',
      'claps',
      'bass in chorus',
    ],
    [
      'the claps are fine but the bass, in the chorus, is gone, I think',
      '"bass"',
      'claps',
      'bass in chorus',
    ],
    // What stands in front of a place can be another word than "in".
    ['the claps are fine but on the bridge the bass is gone', '"bass"', 'claps', 'bass in bridge'],
    ['the claps are fine but at the bridge the bass is gone', '"bass"', 'claps', 'bass in bridge'],
    // A place that stands alone goes on with the next one, and one behind somebody else is not theirs.
    [
      'the claps are fine but in the verse and at the chorus and on the bridge the bass is gone',
      '"bass"',
      'claps',
      'bass in verse, chorus and bridge',
    ],
    [
      'the claps in the verse, in the chorus the bass is gone',
      '"bass"',
      'claps in verse',
      'bass in chorus',
    ],
    [
      'the claps are fine but the bass is gone in the chorus, the pad comes late, in the bridge too',
      '"bass"',
      'claps',
      'bass in chorus',
    ],
    [
      'the claps are fine, in the verse, but the bass is gone in the chorus',
      '"bass"',
      'claps in verse',
      'bass in chorus',
    ],
    [
      'the claps are fine but in the verse and the bass in the chorus gets lost',
      '"bass"',
      'claps',
      'bass in chorus',
    ],
    [
      'the claps get lost, in the verse. In the chorus and in the bridge the bass is gone too',
      '"bass"',
      'claps in verse',
      'bass in chorus and bridge',
    ],
    ['the verse, and in the chorus the bass is gone', '"bass"', 'verse', 'bass in chorus'],
    // With another place that is theirs, it has none: nothing tells which of them is meant.
    [
      'the claps are fine, the bass comes through in the verse but gets lost in the chorus',
      '"bass"',
      'claps',
      'bass',
    ],
    [
      'the claps are clear but I hear the bass in the verse and not in the chorus',
      '"bass"',
      'claps',
      'bass',
    ],
    [
      'the claps are fine but the bass is louder in the verse than in the chorus',
      '"bass"',
      'claps',
      'bass',
    ],
    [
      'the claps are fine but the bass is weaker in the chorus than in the verse',
      '"bass"',
      'claps',
      'bass',
    ],
    [
      'the claps are fine but in the chorus the bass is weaker than in the verse',
      '"bass"',
      'claps',
      'bass',
    ],
    [
      'it is fine in the verse and the bridge while the bass is gone in the chorus',
      '"bass"',
      'verse',
      'bass',
    ],
    [
      'the claps are fine but the bass is gone in the verse, the bridge and the chorus',
      '"bass"',
      'claps',
      'bass',
    ],
    [
      'the claps are fine but in the chorus, and in the bridge the bass is gone',
      '"bass"',
      'claps',
      'bass',
    ],
    [
      'the claps are fine but the bass is gone in the chorus and the bridge every time',
      '"bass"',
      'claps',
      'bass',
    ],
    [
      'the claps are fine but the bass and the pad are gone in the chorus, the bridge is fine',
      '"bass"',
      'claps',
      'bass',
    ],
    [
      'the claps are fine, the chorus has no bass, the bass is back in the bridge',
      '"bass"',
      'claps',
      'bass',
    ],
    [
      'the claps are fine, the bass is gone in the chorus, the bass is back on the bridge',
      '"bass"',
      'claps',
      'bass',
    ],
    // Named only together with the first one, it has no place of its own.
    [
      'the claps are fine in the chorus but the claps get lost under the bass in the verse',
      '"bass"',
      'claps in chorus',
      'bass',
    ],
    // A colon parts the two as a comma does. With no sign nothing tells whose place it is.
    [
      'it is fine in the verse and the bridge: the bass is gone in the chorus',
      '"bass"',
      'verse',
      'bass in chorus',
    ],
    ['it is fine in the verse and the bridge the bass in the chorus', '"bass"', 'verse', 'bass'],
    [
      'the claps are weaker in the verse than the bass in the chorus',
      '"bass"',
      'claps in verse',
      'bass',
    ],
    [
      'the claps are weaker than the bass in the verse, and the bass is gone',
      '"bass"',
      'claps in verse',
      'bass',
    ],
    [
      'the claps are buried under the bass in the verse, and the pad is dull in the chorus',
      '"bass"',
      'claps in verse',
      'bass in verse',
    ],
  ])(
    'is turned down as well where that alone names the one it is of: %s',
    async (words, whom, first, other) => {
      const { made, turnedDown } = talk()
      await made('Song', song({ problems: [covered('bass', ['chorus'])] }))
      for (const list of ['wrong', 'fine']) {
        expect(await turnedDown({ of: OF, [list]: [`hidden_part: ${words}`] })).toEqual([
          asksWhich('hidden_part', whom, [first, other], list),
        ])
      }
    },
  )

  it('is asked for by the one that the report has in that place, and not twice by one it has elsewhere', async () => {
    const { made, turnedDown } = talk()
    const problems = [covered('pad', ['verse']), covered('bass', ['chorus'])]
    await made('Song', song({ problems }))
    for (const words of [
      'in the verse it is gone, and the bass is dull',
      'in the verse it gets lost. The bass is better in the chorus',
    ]) {
      expect(await turnedDown({ of: OF, wrong: [`hidden_part: ${words}`] })).toEqual([
        asksWhich('hidden_part', '"pad" in "verse"', ['bass in verse', 'pad in verse']),
      ])
    }
  })

  it('is asked for without a place where the only one goes with somebody else', async () => {
    const { made, turnedDown } = talk()
    await made('Song', song({ problems: [covered('bass', ['chorus'])] }))
    const words = 'hidden_part, the claps are gone, and the bass is dull in the verse'
    expect(await turnedDown({ of: OF, wrong: [words] })).toEqual([
      asksWhich('hidden_part', '"bass"', ['claps', 'bass in verse']),
    ])
  })

  it('is missed by a report that says it of that one elsewhere, sent as it is asked for', async () => {
    const { made, told, turnedDown } = talk()
    await made('Song', song({ problems: [covered('bass', ['verse'])] }))
    const words = 'hidden_part: the claps are fine in the verse but the bass is gone in the chorus'
    const other = 'bass in chorus'
    expect(await turnedDown({ of: OF, wrong: [words] })).toEqual([
      asksWhich('hidden_part', '"bass"', ['claps in verse', other]),
    ])
    expect(await told({ of: OF, wrong: [`hidden_part: ${other}`] })).toContain(
      'They heard hidden_part of "bass" in "chorus", which the report did not say: it missed that.',
    )
  })

  it.each<[string, string, string, JsonObject]>([
    [
      'wrong',
      'the claps are fine, the bass comes through in the verse but gets lost in the chorus',
      'The report was right about hidden_part of "bass".',
      { heard: 1, not: 0 },
    ],
    [
      'fine',
      'the claps were never covered and the bass is clear in the verse, the bridge and the chorus',
      'They did not hear hidden_part of "bass", which the report said.',
      { heard: 0, not: 1 },
    ],
  ])(
    'counts for what they said, sent as it is asked for, where they name several places: %s',
    async (list, words, answer, counted) => {
      const { made, told, turnedDown, score } = talk()
      await made('Song', song({ problems: [covered('bass', ['chorus'])] }))
      expect(await turnedDown({ of: OF, [list]: [`hidden_part: ${words}`] })).toEqual([
        asksWhich('hidden_part', '"bass"', ['claps', 'bass'], list),
      ])
      expect(await told({ of: OF, [list]: ['hidden_part: bass'] })).toContain(answer)
      expect(await score()).toEqual({ hidden_part: counted })
    },
  )

  it('is asked for by the name that stands in it, be that one of several or a place', async () => {
    const { made, turnedDown } = talk()
    const problems: Problem[] = [
      ...['bass', 'keys'].map((name) => covered(name, ['verse'])),
      { code: 'empty_section', said: 'nothing sounds in chorus', sections: ['chorus'] },
    ]
    await made('Song', song({ problems }))
    for (const [words, first, other] of [
      ['hidden_part: the claps are fine but the keys are gone', 'claps', 'keys'],
      ['empty_section: the verse is full, and the chorus is not', 'verse', 'chorus'],
      ['empty_section: the verse, and the chorus is fine', 'verse', 'chorus'],
    ]) {
      const [code] = words.split(':')
      expect(await turnedDown({ of: OF, wrong: [words] })).toEqual([
        asksWhich(code, quoted(other), [first, other]),
      ])
    }
  })

  it.each<[string, string, string]>([
    ['that is somebody else', 'the claps are gone and the flute comes late', 'claps'],
    ['that is somebody else', 'the claps and the flute and the keys come late', 'claps'],
    ['that is a place of theirs', 'the claps are far too quiet, mostly in the chorus', 'claps'],
    ['it is in neither', 'the bass is gone in the verse and the bridge is dull', 'bass in verse'],
    ['it names nobody', 'the bass, in the verse, I think', 'bass in verse'],
    ['a place stands in front', 'in the verse, the bass is gone', 'bass in verse'],
    ['a place stands in front', 'in the chorus, the bass is gone', 'bass in chorus told'],
    ['a place stands in front', 'the chorus, there I lose the bass', 'bass in chorus told'],
    ['the other one is left out', 'the claps, not the bass', 'claps'],
    ['the other one is left out', 'the claps but not the bass', 'claps'],
    ['the other one is left out', 'the claps, and it is not the bass', 'claps'],
    ['the other one is left out', 'the claps, not the keys, nor the bass', 'claps'],
    ['the other one is left out', 'the claps, not the keys, the bass or the pad', 'claps'],
    ['the other one is left out', 'the claps; not the bass, which is fine', 'claps'],
    ['the other place is left out', 'the verse, not the chorus', 'verse'],
    ['the other place is left out', 'the bass in the verse but not in the chorus', 'bass in verse'],
    // Of two that stand in front of a name, nothing tells which one it is more of.
    ['one more can be of either', 'the claps get lost under the keys, the flute too', 'claps'],
    ['one more can be of either', 'the claps get lost under the keys, the flute and pad', 'claps'],
    [
      'one more can be of either',
      'the claps are weaker in the verse than in the bridge, and in the chorus',
      'claps in verse',
    ],
    // Where the second one is, nobody says that the first one is.
    ['the place is of one behind', 'the claps are gone, the flute in the verse', 'claps'],
    ['the place is of one behind', 'the claps are gone and the flute in the verse', 'claps'],
    [
      'the place is of one behind',
      'the claps get lost under the keys and in the verse the flute',
      'claps',
    ],
    ['the place is of one behind', 'it is gone in the verse, the flute in the bridge', 'verse'],
    ['a full stop is in front', 'I lose the claps. The flute in the bridge too', 'claps'],
    // What stands behind something else goes on with that.
    ['something else is between', 'the claps are gone, the keys come late, the flute too', 'claps'],
    ['something else is between', 'the claps are gone, it comes late, in the verse too', 'claps'],
  ])('counts for whom it begins with where %s: %s', async (_, words, label) => {
    const { made, told, labels } = talk()
    await made('Song', song({ problems: [covered('bass', ['chorus'])] }))
    const all = `hidden_part: ${words}`
    expect(await told({ of: OF, wrong: [all] })).toContain(onlyCode(all))
    expect(await labels()).toEqual([`+hidden_part ${label}`])
  })

  it.each([
    ['the claps, the pad, not the bass', true],
    ['the claps, and, the pad', false],
  ])('is of all that are named before one that is left out: %s', async (words, leaves) => {
    const { made, told, labels } = talk()
    await made('Song', song({ problems: [covered('bass', ['chorus'])] }))
    const all = `hidden_part: ${words}`
    expect((await told({ of: OF, wrong: [all] })).includes(onlyCode(all))).toBe(leaves)
    expect(await labels()).toEqual(['+hidden_part claps', '+hidden_part pad'])
  })

  it('is not of whoever that is about, where it names the one it is of before that', async () => {
    const { made, told, labels } = talk()
    await made('Song', song({ problems: ['bass', 'keys'].map((name) => covered(name, ['verse'])) }))
    const words = 'hidden_part: the bass, and the keys come late'
    expect(await told({ of: OF, wrong: [words] })).toContain(onlyCode(words))
    expect(await labels()).toEqual(['+hidden_part bass told'])
  })

  const onlyCode = (words: string): string =>
    `Of ${quoted(words)} only the code is counted, with who is named right behind it. What else it says goes in an entry of its own.`

  it('counts for the code alone where that is something else, and says so', async () => {
    const { made, told, labels } = talk()
    await made('Song', song({ remarks: [remark('dry')] }))
    for (const sign of [', and', '.', ';', '!', '?', ': all of it\n']) {
      const words = `dry${sign} the claps come late`
      expect(await told({ of: OF, wrong: [words] })).toContain(onlyCode(words))
      expect(await labels()).toEqual(['+dry told'])
      const more = `${words}, the bass too`
      expect(await told({ of: OF, wrong: [more] })).toContain(onlyCode(more))
      expect(await labels()).toEqual(['+dry told'])
    }
    // It is nothing else where they say more of the one that they name, or nothing.
    for (const words of ['dry: the claps are as dry as dust', 'dry, too']) {
      expect((await told({ of: OF, wrong: [words] })).join()).not.toContain('only the code')
    }
  })

  it('is right about the one it begins with, whatever stands behind a full stop', async () => {
    const { made, told, labels, score } = talk()
    await made('Song', song({ problems: [covered('claps', ['verse'])] }))
    const words = 'hidden_part: I lose the claps. The bass in the chorus too'
    const text = await told({ of: OF, wrong: [words] })
    expect(text).toContain('The report was right about hidden_part of "claps".')
    expect(text).toContain(onlyCode(words))
    expect(await labels()).toEqual(['+hidden_part claps told'])
    expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
  })

  it('says so of several as well', async () => {
    const { made, told, labels } = talk()
    const its = { problems: [covered('bass', ['verse'])], remarks: [remark('dry')] }
    await made('Song', song(its))
    const wrong = ['hidden_part: the bass and the keys are gone', 'dry, and the claps come late']
    expect(await told({ of: OF, wrong })).toContain(
      `Of ${quoted(wrong[0])} and ${quoted(wrong[1])} only the codes are counted, with who is named right behind each. What else they say goes in an entry of its own.`,
    )
    expect(await labels()).toEqual(['+hidden_part bass told', '+dry told'])
  })

  it.each<[string, string]>([
    ['hidden_part: the bass and the claps come late', 'hidden_part bass'],
    ["hidden_part: I can't hear the bass and the claps come late", 'hidden_part bass'],
    ['hidden_part: bass and claps too loud', 'hidden_part bass'],
    ['hidden_part: bass, claps and flute too loud', 'hidden_part bass'],
    ['hidden_part: bass - the claps come late', 'hidden_part bass'],
    ['hidden_part: the bass is gone and the claps come late', 'hidden_part bass'],
    ['hidden_part: the bass is gone, 2 of the claps come late', 'hidden_part bass'],
    ['hidden_part: the bass is gone but the claps are far too loud', 'hidden_part bass'],
    ['hidden_part: the bass is gone and the chorus is too loud', 'hidden_part bass'],
    ['hidden_part: the bass and the chorus is dull', 'hidden_part bass'],
    ['hidden_part: the bass and the claps come late and the keys', 'hidden_part bass'],
    [
      'hidden_part: the bass is gone in the verse and the chorus is dull',
      'hidden_part bass in verse',
    ],
    ['hidden_part: the bass in the verse and the claps come late', 'hidden_part bass in verse'],
    ['hidden_part and the bass is gone', 'hidden_part bass'],
    ['narrow: no width at all and the claps come late', 'narrow'],
    ['narrow: and the claps come late', 'narrow'],
    ['narrow: and the chorus is dull', 'narrow'],
    ['narrow: the keys and the claps come late', 'narrow keys'],
    ['narrow: everything but the keys', 'narrow'],
    ['narrow: everything except the keys', 'narrow'],
    ['narrow: except for the keys all of it', 'narrow'],
    ['narrow: everywhere except in the verse', 'narrow'],
    ['narrow: everybody but the keys', 'narrow'],
    ['narrow: all of it but the keys and the claps', 'narrow'],
    ['narrow: everything is so but the keys', 'narrow'],
    ['narrow: all but for the keys', 'narrow'],
    ['narrow: apart from the keys all of it', 'narrow'],
    ['narrow: all of it, aside from the keys', 'narrow'],
    ['narrow: everything other than the keys', 'narrow'],
    ['narrow: it is so besides the keys', 'narrow'],
    ['narrow: nobody but the keys', 'narrow'],
    ['hidden_part: the bass, except in the verse', 'hidden_part bass'],
    ['hidden_part: the bass except in the verse', 'hidden_part bass'],
    ['hidden_part: neither the bass nor the claps can be heard', 'hidden_part bass'],
    ['hidden_part: I miss the bass, nor are the claps there', 'hidden_part bass'],
  ])('says so as well where a word joins that to it: %s', async (words, label) => {
    const { made, told, labels } = talk()
    const its = { problems: [covered('bass', ['verse'])], remarks: [remark('narrow')] }
    await made('Song', song(its))
    expect(await told({ of: OF, wrong: [words] })).toContain(onlyCode(words))
    expect(await labels()).toEqual([`+${label} told`])
  })

  it.each([
    ['dry: in the first 4.5 seconds the keys', 'dry keys'],
    ['hidden_part: by 2.5 dB the bass', 'hidden_part bass'],
    ['hidden_part: by 2,5 dB the bass', 'hidden_part bass'],
    ['hidden_part: by .5 dB the bass', 'hidden_part bass'],
    ['hidden_part: at 1:30 the bass is gone', 'hidden_part bass'],
    ['hidden_part: at 1:02.5 the bass is gone', 'hidden_part bass'],
    ['hidden_part: in 3/4 the bass is gone', 'hidden_part bass'],
    ['hidden_part - the bass is gone', 'hidden_part bass'],
    ['hidden_part, the bass', 'hidden_part bass'],
  ])(
    'is all one where the sign is in a number, or right behind the code: %s',
    async (words, label) => {
      const { made, told, labels } = talk()
      const its = { problems: [covered('bass', ['verse'])], remarks: [remark('dry')] }
      await made('Song', song(its))
      expect((await told({ of: OF, wrong: [words] })).join()).not.toContain('only the code')
      expect(await labels()).toEqual([`+${label} told`])
    },
  )

  it.each<[words: string, labels: readonly string[], isMore: boolean]>([
    ['the claps come late in the bridge, and the bass drags', ['claps in bridge'], true],
    ['the claps come late, the bass too', ['claps'], true],
    ['the claps are late. The keys are early', ['claps'], true],
    [
      'the claps in the chorus and the bass in the verse drag, too late, the keys are fine',
      ['claps in chorus', 'bass in verse'],
      true,
    ],
    ['the claps come late behind the bass', ['claps'], false],
    ['the claps come late, but not the bass', ['claps'], false],
    ['the claps come late, except for the bass', ['claps'], false],
    ['the claps come late, in the verse most of all', ['claps in verse'], false],
    [
      'the claps come late in the verse, the bass in the chorus',
      ['claps in verse', 'bass in chorus'],
      false,
    ],
    ['the claps come late, I think', ['claps'], false],
    ['it drags, the claps most of all', ['claps'], false],
  ])(
    'says so of what nothing looks for where that is about somebody else: %s',
    async (words, on, isMore) => {
      const { made, told, labels } = talk()
      await made('Song', song())
      const text = await told({ of: OF, wrong: [`timing: ${words}`] })
      expect(await labels()).toEqual(on.map((whom) => `+timing ${whom}`))
      expect(text.filter((line) => line.includes('only the code'))).toEqual(
        isMore ? [onlyCode(`timing: ${words}`)] : [],
      )
    },
  )

  it('says so of what is fine by now, and not where it was said in these very words', async () => {
    const { made, told, labels } = talk()
    await made('Song', song())
    const wrong = 'timing: the claps come late, and the bass drags'
    await told({ of: OF, wrong: [wrong] })
    const fine = 'timing: the claps are tight now, but the bass drags'
    expect(await told({ of: OF, fine: [fine] })).toContain(onlyCode(fine))
    expect(await labels()).toEqual(['-timing claps'])
    await told({ of: OF, wrong: [wrong] })
    expect((await told({ of: OF, fine: [wrong] })).join()).not.toContain('only the code')
    expect(await labels()).toEqual(['-timing claps'])
  })

  it('says so too where the report says it of whoever that is about', async () => {
    const { made, told, labels } = talk()
    await made('Song', song({ remarks: [{ code: 'dry', said: '"claps" stand in no room' }] }))
    for (const sign of [', and', ',', '.']) {
      const words = `dry${sign} the claps come late`
      expect(await told({ of: OF, wrong: [words] })).toContain(onlyCode(words))
      expect(await labels()).toEqual(['+dry claps told'])
    }
  })
})

it('an entry takes no longer to read than its length explains, a hundred thousand letters of it', async () => {
  const sections = ['A', 'I', '2'].map((name) => ({ ...PIECE.sections[0], name }))
  /** Seconds this process works to be told an entry so many times, each time as the first. */
  async function worked(words: string, times: number): Promise<number> {
    let seconds = 0
    for (let i = 0; i < times; i += 1) {
      const { made, told } = talk()
      await made('Song', song({ problems: [covered('bass', ['A'])] }, { sections }))
      const began = process.cpuUsage()
      const answer = await told({ of: OF, wrong: [words] })
      const { user, system } = process.cpuUsage(began)
      seconds += (user + system) / 1e6
      expect(answer.join().length).toBeLessThan(900)
    }
    return seconds
  }
  const entries: readonly (readonly [string, string])[] = [
    ...[
      ...['is gone ', 'has a lot less ', 'in A and ', 'I lose it '],
      ...['in 2 and ', 'in bar 2, ', '2, 3, '],
    ].map((more) => ['hidden_part: the bass ', more] as const),
    ...[' and the claps in I and the keys in A', ', the claps in I, the keys in A'].map(
      (more) => ['timing: the bass in A', more] as const,
    ),
  ]
  for (const [begins, more] of entries) {
    const long = (letters: number) => `${begins}${more.repeat(letters / more.length)}`
    // How long it takes depends on the machine, so it is held against ten tenths of it, one after
    // the other: they are as many letters and as much work.
    const isMore = async (): Promise<boolean> => {
      const tenths = await worked(long(10_000), 10)
      return (await worked(long(100_000), 1)) > 3 * tenths + 0.05
    }
    // Once can be chance on a busy machine, and three times in a row is not.
    expect((await isMore()) && (await isMore()) && (await isMore()), more).toBe(false)
  }
})

it('their words are kept with every space that is in them', async () => {
  const { made, told, kept } = talk()
  await made('Song', song())
  await told({ of: OF, said: '  nice\n' })
  expect((await kept())[0].said).toBe('  nice\n')
})
