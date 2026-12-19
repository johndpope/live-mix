// What becomes of a person's words once they say something else of the same
// thing: what is taken back and what is told of that, what still stands, and
// that a word on one variation of a sound is on that one alone.

import { afterEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { type Problem, reportSound } from '../report'
import { memoryWorks } from '../tools/memory-works'
import { outlineOf } from './pedal-support'
import { hiss, take } from './piece-support'
import { hostOf, markedWorks } from './tools-support'
import { HARBOUR, NAME, NARROW, part, PIECE, REEL, report, studio, talk } from './verdicts-support'

afterEach(() => {
  vi.useRealTimers()
})

const OF = 'harbour-at-six@1'

/** What {} has under what nothing looks for, without the line on how one is taken off. */
const complaintsIn = (score: readonly string[]): string[] => {
  const from = score.findIndex((line) => line.startsWith('What nothing looks for'))
  const all = from < 0 ? [] : score.slice(from + 1)
  return all.slice(
    0,
    all.findIndex((line) => !line.startsWith('- ')),
  )
}

// --- Taken back ---------------------------------------------------------------------------------------

describe('words in "fine" that take something back', () => {
  it.each<[string, string, string, string]>([
    ['a complaint, by its very words', 'late claps', 'late claps', '"late claps"'],
    ['the same written another way', 'Late claps!', 'late  claps', '"Late claps!"'],
    ['one under a code, by that', 'timing: late claps', 'timing', '"timing: late claps"'],
    ['the same by its words', 'timing: late claps', 'late claps', '"timing: late claps"'],
    [
      'by all of them without the sign',
      'timing: late claps',
      'timing late claps',
      '"timing: late claps"',
    ],
    [
      'one without that sign, by the same with it',
      'dark at the end',
      'dark: at the end',
      '"dark at the end"',
    ],
    [
      'one of a part in a section, by that section',
      'timing: the claps drag in the bridge',
      'timing: bridge',
      '"timing: the claps drag in the bridge"',
    ],
    ['what the report missed', 'dark', 'dark', 'dark'],
    ['the same without the sign behind its code', 'dark: at the end', 'dark at the end', 'dark'],
    [
      'the same of one part',
      'hidden_part: claps',
      'hidden_part: the claps',
      'hidden_part of "claps"',
    ],
  ])('say so, and it is gone: %s', async (_, wrong, fine, what) => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    const before = await told({})
    await told({ of: OF, wrong: [wrong] })
    expect(await told({})).not.toEqual(before)
    const text = await told({ of: OF, fine: [fine] })
    expect(text).toEqual([`Kept for ${OF}.`, `That takes back what they said before: ${what}.`])
    const after = (await told({})).join('\n')
    expect(after).not.toContain('What nothing looks for')
    expect(after).not.toContain('They heard what the report did not say')
  })

  it('are told once where the report said it too: that they did not hear that', async () => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, wrong: ['narrow'] })
    const all = [`Kept for ${OF}.`, 'They did not hear narrow, which the report said.']
    expect(await told({ of: OF, fine: ['narrow'] })).toEqual(all)
    // It said that of nobody, so it is no more than that where they had named one.
    await told({ of: OF, wrong: ['narrow: the strings'] })
    expect(await told({ of: OF, fine: ['narrow'] })).toEqual(all)
  })

  it('take back all that is said under a code where they are that alone, and one where they have its words', async () => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    const [claps, hats, more] = ['late claps', 'the hats rush', 'the claps rush at the end'].map(
      (words) => `timing: ${words}`,
    )
    await told({ of: OF, wrong: [claps, hats, more, 'rooms: too many'] })
    const back = 'That takes back what they said before'
    expect(await told({ of: OF, fine: [claps] })).toEqual([
      ...[`Kept for ${OF}.`, `${back}: "${claps}".`],
    ])
    expect(complaintsIn(await told({}))).toEqual([
      ...[`- ${OF}: "${hats}"`, `- ${OF}: "${more}"`, `- ${OF}: "rooms: too many"`],
    ])
    await told({ of: OF, wrong: [claps] })
    expect(await told({ of: OF, fine: ['timing'] })).toEqual([
      ...[`Kept for ${OF}.`, `${back}: "${hats}", "${more}" and "${claps}".`],
    ])
    expect(complaintsIn(await told({}))).toEqual([`- ${OF}: "rooms: too many"`])
  })

  it('are against all that is under a code in the same breath where they are that alone', async () => {
    const { made, turnedDown } = talk()
    await made(HARBOUR.title, HARBOUR)
    const wrong = ['timing: it drags', 'timing: late claps', 'rooms: too many']
    expect(await turnedDown({ of: OF, wrong, fine: ['timing'] })).toEqual([
      'timing is in it as heard and as not heard. Send one of the two.',
      'timing of "claps" is in it as heard and as not heard. Send one of the two.',
    ])
  })

  it('take that back too where the code had once been sent with nothing behind it', async () => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, wrong: ['timing'] })
    await told({ of: OF, wrong: ['timing: late claps'] })
    expect(await told({ of: OF, fine: ['timing'] })).toEqual([
      ...[`Kept for ${OF}.`, 'That takes back what they said before: "timing: late claps".'],
    ])
    expect(complaintsIn(await told({}))).toEqual([])
  })

  it('take a code alone back once each is fine whom they had named under it another time', async () => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    const missed = async (): Promise<string | undefined> =>
      (await told({})).find((line) => line.startsWith('They heard what the report did not say'))
    const heard = 'They heard what the report did not say: far_part in 1 version.'
    await told({ of: OF, wrong: ['far_part: claps', 'far_part: strings'] })
    await told({ of: OF, wrong: ['far_part'] })
    // Of one of the two it is said yet, and so is what they said with nobody in it.
    const back = 'That takes back what they said before:'
    expect(await told({ of: OF, fine: ['far_part: claps'] })).toEqual([
      ...[`Kept for ${OF}.`, `${back} far_part of "claps".`],
    ])
    expect(await missed()).toBe(heard)
    expect(await told({ of: OF, fine: ['far_part: strings'] })).toEqual([
      ...[`Kept for ${OF}.`, `${back} far_part of "strings" and far_part.`],
    ])
    expect(await missed()).toBeUndefined()
    // Sent beside a name, or with words of their own, it is of more than whom they named.
    for (const wrong of [
      [['far_part: claps', 'far_part']],
      [['far_part: claps'], ['far_part: far off']],
    ]) {
      for (const all of wrong) await told({ of: OF, wrong: all })
      await told({ of: OF, fine: ['far_part: claps'] })
      expect(await missed()).toBe(heard)
      await told({ of: OF, fine: ['far_part'] })
      expect(await missed()).toBeUndefined()
    }
  })

  it('are told with what still stands where they take nothing back', async () => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    // Where nothing stands there is nothing to say of it.
    const idle = 'The report no longer names timing as what nobody looked at.'
    expect(await told({ of: OF, fine: ['timing'] })).toEqual([`Kept for ${OF}.`, idle])
    await told({ of: OF, wrong: ['timing: late claps', 'it drags', 'rooms: too many'] })
    const still = (all: string): string =>
      `Under what nothing looks for there is still ${all}. The very words of one in "fine" take it off.`
    // One with a code can be meant for those under that alone, and one without for any of them.
    expect(await told({ of: OF, fine: ['timing: the groove'] })).toEqual([
      ...[`Kept for ${OF}.`, idle, still('"timing: late claps"')],
    ])
    const [, first, ...calls] = await told({ of: OF, fine: ['the groove'] })
    expect(first).toMatch(
      /^"the groove" in "fine" is no code of a report, so it answers nothing, and nothing was taken off by that so far\. /,
    )
    expect(calls).toEqual([
      'If one of these is what they mean, send that:',
      ...['timing: late claps', 'it drags', 'rooms: too many'].map(
        (words) => `- ${JSON.stringify({ of: OF, fine: [words] })}`,
      ),
    ])
    expect(complaintsIn(await told({}))).toHaveLength(3)
    // Beside one that takes something back it is told of by itself.
    expect(await told({ of: OF, fine: ['it drags', 'timing: the groove'] })).toEqual([
      ...[`Kept for ${OF}.`, idle, 'That takes back what they said before: "it drags".'],
      still('"timing: late claps"'),
    ])
  })

  it('take back what is given with a code and what they said before without one', async () => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, wrong: ['late claps'] })
    // That is of what had the code by then, which this gets only now.
    await told({ of: OF, fine: ['timing'] })
    const given = await told({ of: OF, wrong: ['timing: late claps'] })
    expect(given.join()).not.toContain('takes back')
    expect(complaintsIn(await told({}))).toEqual([`- ${OF}: "timing: late claps"`])
    await told({ of: OF, fine: ['timing'] })
    expect(complaintsIn(await told({}))).toEqual([])
    // What had the code in "fine" alone was never a complaint under it.
    await told({ of: OF, fine: ['timing: the hats rush'] })
    await told({ of: OF, wrong: ['the hats rush'] })
    await told({ of: OF, fine: ['timing'] })
    expect(complaintsIn(await told({}))).toEqual([`- ${OF}: "the hats rush"`])
  })

  it.each<[string, string, string]>([
    ['a complaint that says more than they do', 'timing: the claps in the bridge', 'the bridge'],
    ['one on two parts, where they name the last', 'timing: claps and hats', 'hats'],
    ['one that ends in the same letter', 'timing: the claps are late', 'e'],
    ['what the report was right about', 'hidden_part: the bass in the bridge', 'the bridge'],
    ['what it missed', 'hidden_part: claps and hats', 'hats'],
  ])('leave what only ends as they do: %s', async (_, wrong, fine) => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, wrong: [wrong] })
    const before = await told({})
    expect((await told({ of: OF, fine: [fine] })).join()).not.toContain('That takes back')
    expect(await told({})).toEqual(before)
  })

  it('are no other side of an entry that only ends as they do, and stand beside one', async () => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, wrong: ['timing: the claps in the bridge'], fine: ['the bridge'] })
    await told({ of: OF, wrong: ['too loud', 'material: the rain is too loud'] })
    expect(complaintsIn(await told({}))).toEqual([
      ...[`- ${OF}: "too loud"`, `- ${OF}: "material: the rain is too loud"`],
      `- ${OF}: "timing: the claps in the bridge"`,
    ])
  })

  it('take off what the report was right about as well, by what stands behind its code, and say so', async () => {
    const { made, told, score } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, wrong: ['narrow: flat as a board', 'hidden_part: strings'] })
    expect(await score()).toMatchObject({ narrow: { heard: 1, not: 0 } })
    // Of the bass it is told by its code that they do not hear it, and of the others by nothing else.
    expect(
      await told({ of: OF, fine: ['Flat as a board!', 'hidden_part: bass', 'strings'] }),
    ).toEqual([
      ...[`Kept for ${OF}.`, 'They did not hear hidden_part of "bass", which the report said.'],
      'That takes back what they said before: narrow and hidden_part of "strings".',
    ])
    // Nobody says any more whether it was so.
    expect(await score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
  })

  it.each<[string, JsonObject, string]>([
    [
      'they do not hear something else that it says',
      { fine: ['flat as a board', 'dark'] },
      'They did not hear dark, which the report said.',
    ],
    [
      'they still hear it',
      { wrong: ['narrow'], fine: ['flat as a board'] },
      'The report was right about narrow.',
    ],
  ])('take off what the report was right about and say so where %s', async (_, said, line) => {
    const { made, told } = talk()
    const dark = { code: 'dark', said: 'its highs lie 4 dB under them' } as const
    await made(HARBOUR.title, report(HARBOUR.title, { remarks: [NARROW, dark] }))
    await told({ of: OF, wrong: ['narrow: flat as a board', 'dark'] })
    expect((await told({ of: OF, ...said })).slice(1, 3)).toEqual([
      ...[line, 'That takes back what they said before: narrow.'],
    ])
  })

  it.each<[string, string, string]>([
    ['the same', 'hidden_part: bass in the bridge', 'hidden_part: bass in the bridge'],
    ['all of it', 'hidden_part: bass in the bridge', 'hidden_part: bass'],
    ['a place of it that is all there is', 'hidden_part: bass', 'hidden_part: bass in the bridge'],
  ])(
    'are told once where the report said it, and with what they take back where that is more: %s',
    async (_, wrong, fine) => {
      const { made, told } = talk()
      await made(HARBOUR.title, HARBOUR)
      await told({ of: OF, wrong: [wrong] })
      const where = fine.includes(' in ') ? ' in "bridge"' : ''
      expect(await told({ of: OF, fine: [fine] })).toEqual([
        `Kept for ${OF}.`,
        `They did not hear hidden_part of "bass"${where}, which the report said.`,
        ...(wrong.length < fine.length
          ? ['That takes back what they said before: hidden_part of "bass".']
          : []),
      ])
    },
  )

  it('take off all that was said under a code of a report where they are that alone', async () => {
    const { made, told, score } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, wrong: ['hidden_part: claps', 'hidden_part: bass', 'dark'] })
    expect(await told({ of: OF, fine: ['hidden_part'] })).toEqual([
      `Kept for ${OF}.`,
      'They did not hear hidden_part of "bass" and hidden_part of "strings", which the report said.',
      'That takes back what they said before: hidden_part of "claps".',
    ])
    expect(await score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
    expect(await told({})).toContain('They heard what the report did not say: dark in 1 version.')
    // In one breath with something else that they hear it is on what the report says of it.
    await told({ of: OF, wrong: ['hidden_part: claps'], fine: ['hidden_part'] })
    expect(await told({})).toContain(
      'They heard what the report did not say: dark in 1 version and hidden_part in 1.',
    )
  })

  it('say what still stands under a code of a report too, where they take nothing back', async () => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    const idle =
      'The report did not say hidden_part of "lead", so there is nothing to answer in that.'
    expect(await told({ of: OF, fine: ['hidden_part: lead'] })).toEqual([`Kept for ${OF}.`, idle])
    await told({ of: OF, wrong: ['hidden_part: claps', 'hidden_part: bass', 'dark'] })
    const how =
      'In "fine" a code takes back what is named behind it, and a code alone all that is under it.'
    expect(await told({ of: OF, fine: ['hidden_part: lead'] })).toEqual([
      ...[`Kept for ${OF}.`, idle],
      `What they heard before still stands: hidden_part of "claps" and hidden_part of "bass". ${how}`,
    ])
    // Words with no code are meant for the one that they name, or can be for any of them.
    expect((await told({ of: OF, fine: ['the claps'] })).at(-1)).toBe(
      `If this is what they mean, send it: {"of":"${OF}","fine":["hidden_part: claps"]}. keep_verdict {"of":"harbour-at-six"} tells the 2 others that stand.`,
    )
    // The same goes for a report with no code in it.
    await made('Quiet', report('Quiet'))
    await told({ of: 'quiet@1', wrong: ['dark'] })
    expect((await told({ of: 'quiet@1', fine: ['the end'] })).at(-1)).toBe(
      'If this is what they mean, send it: {"of":"quiet@1","fine":["dark"]}.',
    )
  })

  it('take back a yes in a reel by what was asked there, which are the words of that one', async () => {
    const { made, reel, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await reel()
    await told({ of: NAME, yes: [1, 2], no: [4] })
    const [question] = REEL.places.map((place) => place.question)
    expect((await told({ of: NAME, fine: [question] })).slice(-1)).toEqual([
      'That takes back what they said before: hidden_part of "bass" (place 1).',
    ])
    expect(await told({})).toContain('- narrow: heard 1 time')
    expect(await told({})).toContain('- hidden_part: heard 0 times, not heard 1 time')
  })

  it('say of whom a complaint on two is taken back, and of whom it still stands', async () => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, wrong: ['timing: bass and claps', 'timing: late hats'] })
    expect(await told({ of: OF, fine: ['timing: claps', 'timing: late hats'] })).toEqual([
      `Kept for ${OF}.`,
      'That takes back what they said before: timing of "claps" and "timing: late hats". The rest of that still stands: timing of "bass".',
    ])
    expect(complaintsIn(await told({}))).toEqual([`- ${OF}: "timing: bass and claps"`])
    expect(await told({ of: OF, fine: ['timing: bass'] })).toEqual([
      ...[`Kept for ${OF}.`, 'That takes back what they said before: "timing: bass and claps".'],
    ])
    expect(complaintsIn(await told({}))).toEqual([])
    // What a report can say is told of each of them, so nobody takes it for both.
    await told({ of: OF, wrong: ['hidden_part: claps and hats'] })
    expect(await told({ of: OF, fine: ['hidden_part: claps'] })).toEqual([
      ...[`Kept for ${OF}.`, 'That takes back what they said before: hidden_part of "claps".'],
    ])
  })

  it('say that once of a complaint that they had said again, whoever it stood for the first time', async () => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, wrong: ['timing: bass and claps'] })
    await told({ of: OF, fine: ['timing: claps'] })
    await told({ of: OF, wrong: ['Timing: bass and claps!'] })
    expect(await told({ of: OF, fine: ['timing: bass'] })).toEqual([
      `Kept for ${OF}.`,
      'That takes back what they said before: timing of "bass". The rest of that still stands: timing of "claps".',
    ])
    expect(complaintsIn(await told({}))).toEqual([`- ${OF}: "Timing: bass and claps!"`])
  })
})

describe('what takes off a lesson from another version, or leaves it to another piece', () => {
  const [LATER, TIDE] = ['harbour-at-six@2', 'low-tide@1']
  const off = (what: string, of = OF, lesson = 'lesson'): string =>
    `That takes off the ${lesson} from what they said of ${of}: ${what}.`
  /** What is no lesson for the rest any more stands of the piece that they had said it of. */
  const ofThat = (what: string, of = OF): string => {
    const [no, it] = what.includes(' and ')
      ? ['they are no lessons', 'they stand']
      : ['it is no lesson', 'it stands']
    return `By that ${no} for other pieces any more: ${what}. Of harbour-at-six ${it}, last said of ${of}, until they say so of that one.`
  }

  /** Two versions of one piece and another one, and a talk with a minute between two messages. The reel is of the first. */
  const three = async (reelOf = OF) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const { made, reel, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await made(HARBOUR.title, HARBOUR)
    await made('Low tide')
    await reel({ ...REEL, of: reelOf })
    const say = (said: JsonObject): Promise<string[]> => {
      vi.advanceTimersByTime(60_000)
      return told(said)
    }
    return { say, told, made }
  }

  it.each<[string, string, JsonObject & { readonly of: string }, string[]]>([
    [
      'of another version, by its very words',
      'timing: late claps',
      { of: LATER, fine: ['timing: late claps'] },
      [off('"timing: late claps"')],
    ],
    [
      'of another piece, in words with no code',
      'the end is odd',
      { of: TIDE, fine: ['the end is odd'] },
      [ofThat('"the end is odd"')],
    ],
    [
      'of another piece, by a code that its report does not say',
      'hidden_part: bass',
      { of: TIDE, fine: ['hidden_part'] },
      [ofThat('hidden_part of "bass"')],
    ],
    [
      'of another version, by what the report says of both',
      'narrow',
      { of: LATER, fine: ['narrow'] },
      ['They did not hear narrow, which the report said.', off('narrow')],
    ],
    [
      'of another version, in words for what they like now, beside one that takes nothing off',
      'the bass',
      { of: LATER, liked: ['the bass'], fine: ['dark'] },
      ['The report did not say dark, so there is nothing to answer in that.', off('"the bass"')],
    ],
  ])('says so: %s', async (_, wrong, said, lines) => {
    const { say } = await three()
    await say({ of: OF, wrong: [wrong] })
    expect(await say(said)).toEqual([`Kept for ${said.of}.`, ...lines])
    const stands = (await say({})).filter((line) => line.includes('If they say it is fine now'))
    expect(stands).toEqual(
      said.of === TIDE ? [expect.stringContaining('harbour-at-six alone, ')] : [],
    )
  })

  it('says so of a no at a place of a reel, by the version that was heard and not by the reel', async () => {
    const [{ say: ofLater }, { say }] = [await three(LATER), await three()]
    await ofLater({ of: OF, wrong: ['hidden_part: bass'] })
    expect(await ofLater({ of: NAME, no: [1] })).toContain(off('hidden_part of "bass"'))
    await say({ of: NAME, yes: [2] })
    expect(await say({ of: LATER, fine: ['narrow'] })).toContain(off('narrow (place 2)'))
  })

  it('names each version once, and says beside it what comes of each other entry', async () => {
    const { say, made } = await three()
    await say({ of: OF, wrong: ['it rings', 'the end is odd'] })
    await say({ of: LATER, wrong: ['it rings'] })
    const { name: last } = await made(HARBOUR.title, HARBOUR)
    expect(await say({ of: last, fine: ['it rings', 'the end is odd'] })).toEqual([
      `Kept for ${last}.`,
      off('"it rings" and "the end is odd"', `${OF} and ${LATER}`, 'lessons'),
    ])
    await say({ of: OF, wrong: ['it drags', 'timing: late claps'] })
    await say({ of: LATER, wrong: ['it drags'] })
    expect(await say({ of: TIDE, fine: ['it drags', 'timing: late claps', 'dark'] })).toEqual([
      `Kept for ${TIDE}.`,
      'The report did not say dark, so there is nothing to answer in that.',
      ofThat('"it drags" and "timing: late claps"', LATER),
    ])
  })

  it('says it beside what is taken back of that version itself', async () => {
    const { say } = await three()
    for (const of of [OF, LATER]) await say({ of, wrong: ['it drags'] })
    expect(await say({ of: LATER, fine: ['it drags'] })).toEqual([
      ...[`Kept for ${LATER}.`, 'That takes back what they said before: "it drags".'],
      off('"it drags"'),
    ])
  })

  it.each<[string, readonly string[], string, string, string]>([
    [
      'timing: the bass and the claps drag',
      ['timing: the claps are tight now', 'timing: the bass'],
      ...(['timing of "claps"', 'timing of "bass"', 'of bass'] as const),
    ],
    [
      'timing: late in the bridge and in the verse',
      ['timing: on time in the bridge', 'timing: the verse'],
      ...(['timing of "bridge"', 'timing of "verse"', 'in verse'] as const),
    ],
    [
      'timing: the claps are late in bridge and verse',
      ['timing: the claps are fine in the verse', 'timing: the claps'],
      ...(['timing of "claps" in "verse"', 'timing of "claps" in "bridge"', 'of claps'] as const),
    ],
  ])(
    'says whom a complaint on two is off of, and of whom {} goes on to tell it: %s',
    async (wrong, [fine, last], what, rest, where) => {
      const { made, hears, lessons } = studio()
      const sections = ['bridge', 'verse'].map((name) => ({ ...PIECE.sections[0], name }))
      const says = { ...HARBOUR, piece: { ...PIECE, sections } }
      await made(HARBOUR.title, says)
      await made(HARBOUR.title, says)
      await hears({ of: OF, wrong: [wrong] })
      expect(await hears({ of: LATER, fine: [fine] })).toEqual([
        `Kept for ${LATER}.`,
        `${off(what)} The rest of that still stands: ${rest}.`,
      ])
      expect(await lessons()).toEqual([
        expect.stringContaining(`"${wrong}" ${where}, said once of`),
      ])
      // With that gone too it is off as a whole, and so it is told in their words.
      expect(await hears({ of: LATER, fine: [last] })).toEqual([
        ...[`Kept for ${LATER}.`, off(`"${wrong}"`)],
      ])
      expect(await lessons()).toEqual([])
    },
  )

  it('says that once of one that they said of two versions, and leaves out what stands of a later one', async () => {
    const both = 'timing: bass and claps'
    const { say, made } = await three()
    const { name: last } = await made(HARBOUR.title, HARBOUR)
    await say({ of: OF, wrong: [both] })
    await say({ of: OF, fine: ['timing: claps'] })
    await say({ of: LATER, wrong: [both] })
    expect(await say({ of: last, fine: ['timing: bass'] })).toEqual([
      `Kept for ${last}.`,
      `${off('timing of "bass"', `${OF} and ${LATER}`)} The rest of that still stands: timing of "claps".`,
    ])
    await say({ of: OF, wrong: [both] })
    await say({ of: last, wrong: [both] })
    expect(await say({ of: LATER, fine: [both] })).toContain(off(`"${both}"`))
  })

  it('is said in the words that all they said was kept in, with two codes in them, of a blind reel too', async () => {
    const { made, blindReel, told, labels, turnedDown } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    const fine = { of: NAME, fine: ['timing: the claps are late, and dark'] }
    expect(await turnedDown(fine)).toHaveLength(1)
    await told({ of: OF, wrong: ['timing'], said: 'the claps are late, and dark' })
    await told(fine)
    expect(await labels()).toHaveLength(1)
  })

  it.each([
    [
      ['it drags', '"it drags"'],
      ['the end is odd', '"the end is odd"'],
    ],
    [
      ['hidden_part: the bass in the bridge', 'hidden_part of "bass" in "bridge"'],
      ['hidden_part: bass', 'hidden_part of "bass"'],
    ],
  ])(
    'says of each once that it is no lesson for others, also where it was said with another: %s',
    async (...all) => {
      const { say } = await three()
      await say({ of: OF, wrong: all.map(([words]) => words) })
      for (const [words, what] of all) {
        expect(await say({ of: TIDE, fine: [words] })).toEqual([`Kept for ${TIDE}.`, ofThat(what)])
      }
    },
  )

  it('leaves out what they said again of that version in the very message', async () => {
    const { say } = await three()
    const message = { said: 'it is still so in those two, and not in this one' }
    await say({
      of: OF,
      wrong: ['timing: late claps', 'hidden_part: bass', 'hidden_part: strings'],
    })
    await say({ of: OF, wrong: ['hidden_part: bass'], ...message })
    await say({ of: LATER, wrong: ['timing: late claps'], ...message })
    const fine = ['timing: late claps', 'hidden_part']
    expect(await say({ of: TIDE, fine, ...message })).toEqual([
      `Kept for ${TIDE}.`,
      ofThat('"timing: late claps" and hidden_part of "strings"'),
    ])
  })

  it('says nothing of it where that is no word on the other one, or nothing stands there', async () => {
    const { say, told } = await three()
    const idle = [
      `Kept for ${TIDE}.`,
      'The report no longer names timing of "claps" as what nobody looked at.',
    ]
    const fine = { of: TIDE, fine: ['timing: late claps'] }
    // In one breath it is said of this one alone, and so it is in one message.
    await say({ of: OF, wrong: ['timing: late claps'] })
    expect(await told(fine)).toEqual(idle)
    const both = { said: 'late claps in the first of them, and they are fine in the other' }
    await say({ of: OF, wrong: ['timing: late claps'], ...both })
    expect(await say({ ...fine, ...both })).toEqual(idle)
    // Nor is it off while that still stands, though they said it once more in another message.
    await say({ of: OF, wrong: ['timing: late claps'] })
    expect(await say({ ...fine, ...both })).toEqual(idle)
    await say({ of: OF, fine: ['timing: late claps'] })
    expect(await say(fine)).toEqual(idle)
  })
})

describe('what they like after all', () => {
  it('is no complaint any more in the same words, and the answer says so', async () => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, wrong: ['the bass', 'the bass is loud', 'timing: the hats'] })
    expect(await told({ of: OF, liked: ['The bass!', 'the hats'] })).toEqual([
      ...[`Kept for ${OF}.`, 'That takes back what they said before: "the bass".'],
    ])
    expect(complaintsIn(await told({}))).toEqual([
      ...[`- ${OF}: "the bass is loud"`, `- ${OF}: "timing: the hats"`],
    ])
    // It is one again once they say so again.
    await told({ of: OF, wrong: ['the bass'] })
    const score = await told({})
    expect(complaintsIn(score)[0]).toBe(`- ${OF}: "the bass"`)
    expect(score.filter((line) => /the bass!?"$/i.test(line))).toHaveLength(1)
  })

  it('leaves what they heard of the report, which can be there and be liked', async () => {
    const { made, told, score } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, wrong: ['narrow', 'dark'] })
    expect(await told({ of: OF, liked: ['narrow', 'dark'] })).toEqual([`Kept for ${OF}.`])
    expect(await score()).toEqual({ narrow: { heard: 1, not: 0 } })
    expect(await told({})).toContain('They heard what the report did not say: dark in 1 version.')
  })

  it('is no word on the piece where they said it of a blind reel', async () => {
    const { made, blindReel, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    await told({ of: NAME, liked: ['the groove'] })
    expect((await told({})).join()).not.toContain('They spoke of')
  })
})

describe('words on a remark that has more in quotes than its part', () => {
  /** A piece in which the keys keep their pedal down in A, and a part called `chords` in B. */
  const muddy = async ({ made }: Pick<ReturnType<typeof talk>, 'made'>): Promise<void> => {
    const [mud] = (await outlineOf('down')).remarks.filter(({ code }) => code === 'muddy_pedal')
    expect(mud.said).toMatch(/^"keys" .* "pedal": "chords", or a mark there$/)
    const { title } = HARBOUR
    const parts = ['keys', 'chords']
    const sections = ['A', 'B'].map((name) => ({ ...PIECE.sections[0], name }))
    const remarks = parts.map((name, n) => ({
      ...{ ...mud, said: mud.said.replace('"keys"', `"${name}"`), parts: [name] },
      sections: [sections[n].name],
      at: [{ seconds: 4 + 20 * n, lasts: 2, section: sections[n].name, bar: 3 + 8 * n, beat: 1 }],
    }))
    const piece = { ...PIECE, sections, parts: parts.map(part) }
    await made(title, report(title, { piece, remarks }))
  }

  it('are taken back once each of the parts it is said of is fine', async () => {
    const its = talk()
    await muddy(its)
    await its.told({ of: OF, wrong: ['muddy_pedal'] })
    await its.told({ of: OF, fine: ['muddy_pedal: keys'] })
    expect(await its.score()).toEqual({ muddy_pedal: { heard: 1, not: 0 } })
    await its.told({ of: OF, fine: ['muddy_pedal: chords'] })
    expect(await its.score()).toEqual({ muddy_pedal: { heard: 0, not: 1 } })
  })

  it('are on the part that has such a name alone, and not on each remark that says that word', async () => {
    const its = talk()
    await muddy(its)
    await its.told({ of: OF, wrong: ['muddy_pedal: chords'] })
    await its.told({ of: OF, fine: ['muddy_pedal: chords in B'] })
    expect(await its.score()).toEqual({ muddy_pedal: { heard: 0, not: 1 } })
  })
})

it('the line under what nothing looks for says how one is taken off, and that way does it', async () => {
  const { made, told } = talk()
  await made(HARBOUR.title, HARBOUR)
  await told({ of: OF, wrong: ['the hi-hat is awful', 'a bit boring at first'] })
  const score = await told({})
  expect(score[score.indexOf(`- ${OF}: "a bit boring at first"`) + 1]).toBe(
    'One is taken off by its very words in "fine", with the newest version of that title in "of". The name in front of it in "of" alone tells them whole. One with no version here stays.',
  )
  await told({ of: OF, fine: ['the hi-hat is awful'] })
  expect(complaintsIn(await told({}))).toEqual([`- ${OF}: "a bit boring at first"`])
})

it('one of which no version is here stays, as that line says', async () => {
  const { made, told, host } = talk(hostOf({ works: markedWorks() }))
  await made(HARBOUR.title, HARBOUR)
  await told({ of: OF, wrong: ['late claps'] })
  const later = talk({ ...host, works: markedWorks() })
  expect(await later.turnedDown({ of: OF, fine: ['late claps'] })).toEqual([
    `There is nothing named "${OF}": nothing has been made yet.`,
  ])
  const score = await later.told({})
  expect(complaintsIn(score)).toEqual([`- ${OF}: "late claps"`])
  expect(score.join()).toContain('One with no version here stays.')
})

// --- Said again ------------------------------------------------------------------------------------------

it.each([
  ['under a code that nothing looks for', 'timing', 'late claps'],
  ['under one that the report has', 'dark', 'gloomy at the end'],
])(
  'what was taken back %s stands again once it is said again, with the code or without',
  async (_, code, words) => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, wrong: [`${code}: ${words}`] })
    await told({ of: OF, fine: [code] })
    expect(complaintsIn(await told({}))).toEqual([])
    await told({ of: OF, wrong: [words] })
    expect(complaintsIn(await told({}))).toEqual([`- ${OF}: "${words}"`])
  },
)

it('the word that was said last counts, also where the clock was set back before it', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T10:00:00Z') })
  const { made, told, score } = talk()
  await made(HARBOUR.title, HARBOUR)
  await told({ of: OF, wrong: ['narrow', 'it drags'] })
  vi.setSystemTime(new Date('2026-12-14T09:00:00Z'))
  await told({ of: OF, fine: ['narrow', 'it drags'] })
  expect(await score()).toEqual({ narrow: { heard: 0, not: 1 } })
  expect(complaintsIn(await told({}))).toEqual([])
  // And the one after that is behind both of them, by whatever time it was said.
  vi.setSystemTime(new Date('2026-12-13T09:00:00Z'))
  await told({ of: OF, wrong: ['narrow'] })
  expect(await score()).toEqual({ narrow: { heard: 1, not: 0 } })
})

// --- One variation of a sound --------------------------------------------------------------------------

describe('a word on one variation of a sound', () => {
  /** Two seconds of noise that goes on to the end of it, behind some silence. */
  const noise = (silent: number): PlanarAudio => {
    const at = hiss(0.2)
    const fade = (sec: number): number => Math.min(1, (silent + 2 - sec) * 4)
    return take(silent + 2, (sec) => (sec < silent ? 0 : at() * fade(sec)))
  }
  const [EVEN, LATE] = [noise(0), noise(2)]
  /** The same with no end to it. */
  const CUT = take(2, hiss(0.2))

  /** A sound in three variations, of which the report says that the second is cut off. */
  const steps = async (
    { made }: Pick<ReturnType<typeof talk>, 'made'>,
    { said = 'in variation 2: it is cut off while it sounds', last = EVEN, loop = false } = {},
  ): Promise<void> => {
    const { report: its } = await reportSound('Steps', { audio: EVEN })
    expect([...its.problems, ...its.remarks]).toEqual([])
    const problems: Problem[] = [{ code: 'cut_ending', said }]
    const document: JsonObject = { title: 'Steps', variations: 3, loop }
    await made(
      'Steps',
      { ...its, problems },
      { kind: 'sound', document, audio: [EVEN, EVEN, last] },
    )
  }

  it('is held against what the report says of that one', async () => {
    const its = talk()
    await steps(its)
    const measured = (name: string): string =>
      `${name} was measured for that: the report of steps@1 is on the first variation.`
    const answers: [string, 'wrong' | 'fine', string][] = [
      [
        'steps@1-3',
        'fine',
        'The report did not say cut_ending, so there is nothing to answer in that.',
      ],
      [
        'steps@1-3',
        'wrong',
        'They heard cut_ending, which the report did not say: it missed that.',
      ],
      ['steps@1-2', 'wrong', 'The report was right about cut_ending.'],
      ['steps@1-2', 'fine', 'They did not hear cut_ending, which the report said.'],
      [
        'steps@1-1',
        'fine',
        'The report did not say cut_ending, so there is nothing to answer in that.',
      ],
      // By the name of all of them it is what the report says of any.
      ['steps@1', 'wrong', 'The report was right about cut_ending.'],
    ]
    for (const [of, list, what] of answers) {
      const text = await its.told({ of, [list]: ['cut_ending'] })
      expect([of, text.includes(what)]).toEqual([of, true])
      expect([of, text.includes(measured(of))]).toEqual([of, /-[23]$/.test(of)])
    }
  })

  it('is held against it too where the report has several of them in one line', async () => {
    const its = talk()
    const said = 'in variation 2: it is cut off while it sounds. The same is wrong with variation 3'
    await steps(its, { said })
    expect(await its.told({ of: 'steps@1-3', wrong: ['cut_ending'] })).toContain(
      'The report was right about cut_ending.',
    )
  })

  it('takes back what they said of that one, and one on all of them what they said of any', async () => {
    const its = talk()
    await steps(its)
    await its.told({ of: 'steps@1-2', wrong: ['cut_ending', 'it clicks'] })
    await its.told({ of: 'steps@1-3', fine: ['cut_ending', 'it clicks'] })
    expect(await its.score()).toEqual({ cut_ending: { heard: 1, not: 0 } })
    expect(complaintsIn(await its.told({}))).toEqual(['- steps@1-2: "it clicks"'])
    await its.told({ of: 'steps@1', fine: ['cut_ending', 'it clicks'] })
    expect(await its.score()).toEqual({ cut_ending: { heard: 0, not: 1 } })
    expect(complaintsIn(await its.told({}))).toEqual([])
  })

  it('leaves what they said of all of them as it is, which is told with the call that takes that off', async () => {
    const its = talk()
    await steps(its)
    const stands = 'What they called wrong in every variation still stands: '
    const how = (...fine: readonly string[]): string =>
      `. If they mean all of them by now, send this as well: ${JSON.stringify({ of: 'steps@1', fine })}.`
    await its.told({ of: 'steps@1', wrong: ['cut_ending', 'it clicks', 'it hums'] })
    const one = await its.told({ of: 'steps@1-3', fine: ['it clicks'] })
    expect(one).toContain(`${stands}"it clicks"${how('it clicks')}`)
    expect(one.join('\n')).not.toContain('answers nothing')
    const both = await its.told({ of: 'steps@1-2', fine: ['cut_ending'], liked: ['it clicks'] })
    expect(both).toContain(`${stands}cut_ending and "it clicks"${how('cut_ending', 'it clicks')}`)
    // What it is no word on is not told, nor what was said of another one of them.
    await its.told({ of: 'steps@1-1', wrong: ['it rings'] })
    const other = await its.told({ of: 'steps@1-3', fine: ['it rings'] })
    expect(other.join('\n')).not.toContain(stands)
    expect(complaintsIn(await its.told({}))).toHaveLength(3)
    // And that call does it.
    await its.told({ of: 'steps@1', fine: ['cut_ending', 'it clicks'] })
    const none = await its.told({ of: 'steps@1-3', fine: ['it clicks', 'cut_ending'] })
    expect(none.join('\n')).not.toContain(stands)
    expect(complaintsIn(await its.told({}))).toEqual([
      ...['- steps@1-1: "it rings"', '- steps@1: "it hums"'],
    ])
  })

  it('stands in a version that was made later, and the call that is told then takes all of it off', async () => {
    const fine = ['it clicks']
    const after = async (...heard: readonly string[]): Promise<readonly string[]> => {
      const its = talk()
      for (let version = 1; version <= 2; version += 1) await steps(its)
      for (const of of heard) await its.told({ of, wrong: fine, said: `it clicks in ${of}` })
      const lines = await its.told({ of: 'steps@1', fine, said: 'this one does not' })
      const [, of = ''] =
        /as a whole, send this as well: \{"of":"(.*?)","fine":\["it clicks"\]\}/.exec(
          lines.join(),
        ) ?? []
      await its.told({ of, fine, said: 'none of them does' })
      return [of, ...complaintsIn(await its.told({}))]
    }
    expect(await after('steps@2-3')).toEqual(['steps@2-3'])
    expect(await after('steps@2-1', 'steps@2-3')).toEqual(['steps@2'])
    expect(await after('steps@2', 'steps@2-3')).toEqual(['steps@2'])
  })

  it('stands beside the same one on another, also where that has a code in front', async () => {
    const its = talk()
    await steps(its)
    await its.told({ of: 'steps@1-2', wrong: ['it clicks'] })
    await its.told({ of: 'steps@1-3', wrong: ['material: it clicks'] })
    expect(complaintsIn(await its.told({}))).toEqual([
      ...['- steps@1-3: "material: it clicks"', '- steps@1-2: "it clicks"'],
    ])
  })

  it.each<[string, 'fine' | 'liked', string]>([
    ['steps@1-1', 'fine', 'it clicks'],
    ['steps@1-1', 'fine', 'material: it clicks'],
    ['steps@1', 'liked', 'it clicks'],
  ])('is told as taken back in their words where %s has the same: %s', async (of, list, words) => {
    const its = talk()
    await steps(its)
    await its.told({ of, wrong: [words] })
    await its.told({ of: 'steps@1-3', wrong: [words] })
    expect(await its.told({ of: 'steps@1-3', [list]: [words] })).toContain(
      `That takes back what they said before: "${words}".`,
    )
    expect(complaintsIn(await its.told({}))).toEqual([`- ${of}: "${words}"`])
  })

  it('is told so of an older version too, where another one has the same', async () => {
    const its = talk()
    const words = 'material: it clicks'
    for (let version = 1; version <= 2; version += 1) await steps(its)
    for (const of of ['steps@1-1', 'steps@1-3']) await its.told({ of, wrong: [words] })
    expect(await its.told({ of: 'steps@2-3', fine: [words] })).toContain(
      `That takes off the lesson from what they said of steps@1-3: "${words}".`,
    )
    expect(complaintsIn(await its.told({}))).toEqual([`- steps@1-1: "${words}"`])
  })

  it.each([
    ['it clicks', '{"of":"steps@1-3","fine":["it clicks"]}'],
    ['cut_ending', '{"of":"steps@1-3","fine":["cut_ending"]}'],
  ])('is not told as still there for words on another one: %s', async (words, stands) => {
    const its = talk()
    await steps(its)
    await its.told({ of: 'steps@1-3', wrong: [words] })
    const isTold = async (of: string, fine: string): Promise<boolean> =>
      (await its.told({ of, fine: [fine] })).join('\n').includes(stands)
    // The same words do not take it off there, whoever sends them again.
    expect(await isTold('steps@1-1', words)).toBe(false)
    expect(await isTold('steps@1-3', 'quiet')).toBe(true)
    expect(await isTold('steps@1', 'quiet')).toBe(true)
  })

  it.each([
    [false, 'The report was right about cut_ending.'],
    [true, 'They heard cut_ending, which the report did not say: it missed that.'],
  ])('is held against it as that of a loop where it is one: %s', async (loop, what) => {
    const its = talk()
    await steps(its, { last: CUT, loop })
    expect(await its.told({ of: 'steps@1-3', wrong: ['cut_ending'] })).toContain(what)
  })

  it('has a problem once that was measured of it and is in the report of all of them', async () => {
    const its = talk()
    await steps(its, { said: 'in variation 3: it is cut off while it sounds', last: CUT })
    await its.told({ of: 'steps@1-3', wrong: ['cut_ending'] })
    expect((await its.kept())[0].report?.problems).toEqual([
      expect.objectContaining({ code: 'cut_ending' }),
    ])
  })

  it('is kept beside what was measured of that one', async () => {
    const its = talk()
    await steps(its, { last: LATE })
    expect(await its.told({ of: 'steps@1-3', wrong: ['silence_before'] })).toContain(
      'The report was right about silence_before.',
    )
    const [{ of, work, report: beside }] = await its.kept()
    expect([of, work]).toEqual(['steps@1-3', 'steps@1'])
    expect(beside?.whole.seconds).toBe(4)
    expect(beside?.problems).toEqual([])
    expect(beside?.remarks.map(({ code }) => code)).toEqual(['silence_before'])
  })

  it('counts for nothing where that one cannot be measured any more', async () => {
    const works = memoryWorks()
    const gone = { ...works, audio: () => Promise.reject(new Error('its file is not here')) }
    const its = talk(hostOf({ works: gone }))
    await steps(its, { last: LATE })
    const text = await its.told({ of: 'steps@1-3', wrong: ['silence_before', 'it clicks'] })
    expect(text).toContain(
      'Whether the report said silence_before is not known any more, so that does not count.',
    )
    expect(text.join()).not.toContain('the report did not say')
    const [verdict] = await its.kept()
    expect(verdict.report).toBeUndefined()
    // Their own words need no report to stand.
    expect(await its.told({})).not.toContain(
      'They heard what the report did not say: silence_before in 1 version.',
    )
    expect(complaintsIn(await its.told({}))).toEqual(['- steps@1-3: "it clicks"'])
    // The report is on the first, and needs no measuring.
    expect(await its.told({ of: 'steps@1-1', wrong: ['silence_before'] })).toContain(
      'They heard silence_before, which the report did not say: it missed that.',
    )
  })
})

// --- Another version ------------------------------------------------------------------------------------

it('what they said of one version is on no other', async () => {
  const { made, told, score } = talk()
  const its = report('Harbour at six', { piece: PIECE, remarks: HARBOUR.remarks })
  await made(its.title, its)
  await made(its.title, its)
  await told({ of: OF, wrong: ['narrow', 'it drags'] })
  await told({ of: 'harbour-at-six@2', fine: ['narrow', 'it drags'] })
  expect(await score()).toEqual({ narrow: { heard: 1, not: 1 } })
  // What nothing looks for is no answer to a report, and they call it wrong no more.
  expect(complaintsIn(await told({}))).toEqual([])
})
