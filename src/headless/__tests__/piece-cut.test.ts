// What a document says of a recording that is cut, and when each piece of it
// is played. How the pieces are written is in `piece-spans.test.ts`, and how
// they sound in `piece-cuts.test.ts`.

import { describe, expect, it } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
import { type LoopFacts } from '../../library/fit'
import { issueLine } from '../issues'
import { readKey } from '../music'
import { checkPiece } from '../piece/check'
import { cutInstead, planCut } from '../piece/cut-plan'
import { type PartSound } from '../piece/format'
import { type PlayedPart } from '../piece/perform'
import { stretchesOf } from '../piece/stretches'
import { makeMusic } from '../tools/make-music'
import { finderOf, played, recording } from './piece-support'

/** Eight beats in four seconds, at 120 BPM, where a test does not say otherwise. */
const loopOf = (more: Partial<LoopFacts> = {}): LoopFacts => {
  const tempo = more.tempo ?? 120
  return { tempo, beats: 8, seconds: 480 / tempo, hits: true, ...more }
}
const looping = (more?: Partial<LoopFacts>): PartSound => {
  const loop = loopOf(more)
  return recording('break', { seconds: loop.seconds, loop })
}
const BREAK = looping()
const WHISTLE = recording('whistle', { seconds: 20 })

/** A piece at 120 whose one part does this in four bars. */
const song = (play: JsonValue, more: JsonObject = {}, section: JsonObject = {}): JsonObject => ({
  ...{ tempo: 120, parts: { a: BREAK.id } },
  sections: { A: { bars: 4, play: { a: play }, ...section } },
  ...more,
})

async function told(document: JsonObject, sound: PartSound = BREAK): Promise<string[]> {
  const { issues } = await checkPiece({ title: 'A test', ...document }, { finder: finderOf(sound) })
  return issues.map((issue) => `${issue.kind}: ${issueLine(issue)}`)
}

type Heard = [atSec: number, durSec: number, from: number, to: number]

/** What is played of it, in the order it begins. */
const heard = ({ notes }: PlayedPart): Heard[] =>
  notes.flatMap(({ atSec, durSec, cut }) => (cut ? [[atSec, durSec, cut.from, cut.to]] : []))

const performed = async (document: JsonObject, sound: PartSound = BREAK): Promise<PlayedPart> =>
  (await played(document, sound)).a

describe('a recording that is cut', () => {
  it('is said short where there is nothing but its pieces to say', async () => {
    const pieces: Heard[] = [
      [0, 2, 4, 8],
      [2, 2, 4, 0],
      [4, 4, 0, 8],
    ]
    const written = '4-8 | 4-0 | 0-8'
    for (const play of [written, { cut: written }, [written]]) {
      expect(heard(await performed(song(play)))).toEqual(pieces)
    }
  })

  it('has its beats told apart from notes by the loop that is played', async () => {
    expect(heard(await performed(song('r 0:2 4')))[0]).toEqual([0.5, 1, 0, 2])
    expect(heard(await performed(song('0 - 2 r:2')))[0]).toEqual([0, 1, 0, 2])
    // To a loop a note is nothing, and any other recording has no beats.
    expect(heard(await performed(song('C4')))).toEqual([])
    const whistle = { parts: { a: 'whistle' } }
    expect(heard(await performed(song('60 62:2', whistle), WHISTLE))).toEqual([])
  })

  it.each([
    ['"0-4"', '"\\"0-4\\"" is no piece of "break": 0-4 is the one from beat 0 to beat 4 of it'],
    ['bar 1', '"bar" is no piece of "break": 0-4 is the one'],
    ['b0-4', '"b0-4" is no piece of "break": 0-4 is the one'],
    ['kick', '"kick" is no piece of "break": 0-4 is the one'],
    ['-4', '"-4" is no piece of "break": 0-4 is the one'],
    ['[0, 4], [4, 8]', '"[0, 4]" is written as a chord is: pieces one after the other'],
  ])('is told once how its pieces are written, of %j on a loop', async (text, said) => {
    const wrong = (await told(song(text))).filter((each) => each.startsWith('wrong'))
    expect(wrong).toEqual([expect.stringContaining(said)])
  })

  it('is told where in the document and in which bar a piece cannot be read', async () => {
    const none = 'bar 2: "fill" is no piece of "break"'
    const said = async (play: JsonValue): Promise<string> => (await told(song(play))).join()
    expect(await said({ cut: '0-4 | fill' })).toContain(`wrong: sections.A.play.a.cut, ${none}`)
    expect(await said('0-4 | fill')).toContain(`wrong: sections.A.play.a, ${none}`)
    expect(await said(['0-4', '0-4 | fill'])).toContain(`wrong: sections.A.play.a[1], ${none}`)
  })

  it('is told that pieces in a list sound together, where each entry is one of them', async () => {
    const together =
      'mended: sections.A.play.a: what is in a list sounds together: pieces one after the other are one text, as in "0-4 4-8:2"'
    expect(await told(song(['0-4', '4-8:2']))).toContain(together)
    for (const play of [['0-4 4-8', '0-8'], ['0-8'], [{ cut: '0-4' }, { cut: '4-8' }]]) {
      expect((await told(song(play))).join()).not.toContain('what is in a list')
    }
  })

  it('is told where its pieces stand when they are written as notes', async () => {
    const whistle = { parts: { a: 'whistle' } }
    const wrong =
      'wrong: sections.A.play.a.notes: holds pieces of a recording and no notes, and they are written as in {"cut": "0s-2s"}'
    expect(await told(song({ notes: '0s-2s' }, whistle), WHISTLE)).toEqual([wrong])
    expect(await told(song({ notes: '0-4 4-8' }))).toEqual([wrong.replace('0s-2s', '0-4 4-8')])
  })

  it.each([
    [{ notes: 'C4:1 0-4' }, '"0-4" is no note'],
    ['C4:1s D4', '"C4:1s" has a length that is no number of beats over 0, as in C4:1.5 or C4:1/3'],
  ])('is answered as notes are where it names any, as in %j', async (play, answer) => {
    const said = await told(song(play, { parts: { a: 'whistle' } }), WHISTLE)
    expect(said).toEqual([expect.stringContaining(answer)])
  })

  it('is told that a speed stands beside its pieces, where it stands alone', async () => {
    const alone = (name: string, cut: string): string[] => [
      `wrong: sections.A.play.a: says how fast "${name}" runs and not which pieces of it are played, as in {"cut": "${cut}", "speed": 0.5}`,
    ]
    expect(await told(song({ speed: 0.5 }))).toEqual(alone('break', '0-4 2-4'))
    // One that goes round with no beat in it is cut by seconds as well.
    for (const sound of [WHISTLE, recording('whistle', { seconds: 20, loop: 'bed' })]) {
      const said = await told(song({ speed: 2 }, { parts: { a: 'whistle' } }), sound)
      expect(said).toEqual(alone('whistle', '0s-2s'))
    }
  })

  it.each([4, '0-4'])('is let run by true, where it is said to be held for %j', async (hold) => {
    const instead = 'and there are none here: true lets "break" run'
    expect(await told(song({ hold }))).toEqual([
      `wrong: sections.A.play.a.hold: is ${JSON.stringify(hold)}, which says how long notes last, ${instead}`,
    ])
  })

  it('is cut by seconds where it has no beat, in one word or in more', async () => {
    const whistle = { parts: { a: 'whistle' } }
    for (const text of ['0s-4s r:8', '0s - 4s r:8', '0 s to 4 s r:8', '0s:8 r:8']) {
      const [[atSec, durSec, from]] = heard(await performed(song(text, whistle), WHISTLE))
      expect([atSec, durSec, from]).toEqual([0, 4, 0])
    }
  })

  it.each<[string, JsonValue, string]>([
    [
      'how fast it runs',
      { cut: '0-4', speed: 9 },
      'wrong: sections.A.play.a.speed: is 9, and the speed it runs at, 1 for its own, goes from 0.25 to 4',
    ],
    [
      'how far it is moved',
      { cut: '0-4 4-8 0-8', semitones: -12 },
      'wrong: sections.A.play.a.semitones: is -12, and the semitones to move it by goes from -7 to 7: once label_sound with "note" says which note it plays, notes in place of the cut go up to 24 each way, and each of them starts all of it',
    ],
    [
      'a place after the section',
      { cut: '0-4', at: 20 },
      'wrong: sections.A.play.a.at: is 20, and the beat it begins on, 0 for the first, goes from 0 to 16',
    ],
    [
      'anything else',
      { cut: '0-4 4-8 0-8', swirl: 2 },
      'wrong: sections.A.play.a.swirl: there is no "swirl" here, where cut, speed, semitones, at, velocity and tight can stand',
    ],
    [
      'what is said of the sound: that it is no loop',
      { cut: '0-4 4-8 0-8', stretch: false },
      'wrong: sections.A.play.a.stretch: there is no "stretch" here, since a loop is brought to the tempo and the key of the piece: label_sound with "loop": false plays it as it was recorded',
    ],
    [
      'and how fast it was played',
      { cut: '0-4 4-8 0-8', tempo: 90 },
      'wrong: sections.A.play.a.tempo: there is no "tempo" here, since a loop is brought to the tempo and the key of the piece: label_sound with "tempo" says how fast it was played',
    ],
    [
      'what lays it on the beat, by another name',
      { cut: '0-4 4-8 0-8', quantize: '1/16' },
      'wrong: sections.A.play.a.quantize: there is no "quantize" here: "tight": 1 beside the cut lays each of its strokes on the beat',
    ],
    [
      'what stands beside a cut, where there is none',
      { hold: true, tight: 1 },
      'wrong: sections.A.play.a.tight: lays the strokes of a cut on the beat, and stands beside one, as in {"cut": "0-8", "tight": 1}',
    ],
    [
      'bars that do not come out',
      '0-6 | 6-8 | 0-8',
      'wrong: sections.A.play.a, bar 1: holds 6 beats where 4 fit: "0-6", and a piece takes the beats it holds, 4 for 0-4, unless a length stands after it, as in 0-4:2. With no bar lines they follow each other as they are',
    ],
    [
      'what goes past the end of the section',
      { cut: '0-4 4-8', at: 12 },
      'mended: sections.A.play.a: goes on past the end of the section, where it is cut off after 16 beats',
    ],
    [
      'a piece in more than one word',
      { cut: '0 - 2 r:2' },
      'mended: sections.A.play.a.cut: "0 - 2" was read as 0-2, from one place to the other: a rest is written r',
    ],
    [
      'one that goes past the end of the loop',
      '6-10',
      'mended: sections.A.play.a: "6-10" goes past the end of "break", which holds 8 beats, and goes round there',
    ],
  ])('is told what is wrong about %s', async (_, play, said) => {
    expect(await told(song(play))).toContain(said)
  })

  it('is told what moves a recording further in pitch than a cut does, as it can be moved', async () => {
    const FROM = 'and the semitones to move it by goes from -7 to 7: '
    const NOTES =
      'notes in place of the cut go up to 24 each way, and each of them starts all of it'
    const by = async (semitones: number, note: number | null): Promise<string[]> => {
      const horn = recording('horn', { seconds: 20, note })
      return told({ ...song({ cut: '0s-4s', semitones }), parts: { a: 'horn' } }, horn)
    }
    expect((await by(12, 60))[0]).toBe(
      `wrong: sections.A.play.a.semitones: is 12, ${FROM}"speed": 2 plays it an octave higher and twice as fast, and ${NOTES}`,
    )
    expect((await by(-9, 60))[0]).toContain(
      `is -9, ${FROM}"speed": 0.5 plays it an octave lower and half as fast, and ${NOTES}`,
    )
    // Notes do not move one of which nobody knows what it plays.
    expect((await by(12, null))[0]).toContain(
      `twice as fast, and once label_sound with "note" says which note it plays, ${NOTES}`,
    )
  })

  it('is told of a recording with no beat that nothing brings it to a tempo, with what does that', async () => {
    const whistled = { ...song({ cut: '0s-4s', tempo: 90 }), parts: { a: WHISTLE.id } }
    expect(await told(whistled, WHISTLE)).toContain(
      'wrong: sections.A.play.a.tempo: there is no "tempo" here, since "whistle" is no loop and is played as it was recorded: "tight": 1 beside the cut lays each of its strokes on the beat, and "speed" says how fast it runs',
    )
  })

  it('is told where "tight" stands, wherever else it was written', async () => {
    const SAID =
      'tight: lays the strokes of a cut on the beat, and stands beside one, as in {"cut": "0-8", "tight": 1}'
    const plays: JsonObject[] = [
      { steps: 'x...x...', tight: 1 },
      { notes: 'C4:4', tight: 1 },
      { tight: 1 },
    ]
    for (const play of plays) {
      expect(await told(song(play)), JSON.stringify(play)).toContain(
        `wrong: sections.A.play.a.${SAID}`,
      )
    }
    const part = (more: JsonObject): JsonObject => ({ parts: { a: { sound: BREAK.id, ...more } } })
    expect(await told(song('0-8', part({ tight: 1 })))).toContain(`wrong: parts.a.${SAID}`)
    expect(await told(song('0-8', part({ feel: { tight: 1 } })))).toContain(
      `wrong: parts.a.feel.${SAID}`,
    )
  })

  it('is refused in a section that slows down, as in one that speeds up', async () => {
    for (const [from, to] of [
      [120, 130],
      [130, 120],
    ]) {
      expect(await told(song('0-8 0-8', {}, { tempo: [from, to] }))).toEqual([
        `wrong: sections.A.play.a: "break" is a loop, which keeps one tempo, and here it goes from ${from} to ${to}`,
      ])
    }
  })

  it('is shown to whoever makes music as one that fills its bars', async () => {
    const shown = /\{"cut":"[^"]*"\}/.exec(makeMusic.description)?.[0] ?? ''
    expect(await told(song(JSON.parse(shown) as JsonValue, {}, { bars: 2 }))).toEqual([])
  })

  it('is counted by the beats it holds, and not by what rings on after them', async () => {
    // Its eight beats are over after four of these seconds.
    const rings = looping({ seconds: 5.2 })
    expect(heard(await performed(song('1s-2s 0-8 r:6'), rings))).toEqual([
      [0, 1, 2, 4],
      [1, 4, 0, 8],
    ])
    expect(await told(song('0-8 0-8'), rings)).toEqual([])
  })

  it('is told that an instrument is none', async () => {
    expect(await told(song({ cut: '0-4' }, { parts: { a: 'felt-piano' } }))).toContain(
      'wrong: sections.A.play.a: "Felt Piano" is an instrument, and only a loop or another recording can be cut into pieces',
    )
  })

  it('is not spoken of to an instrument, which plays notes', async () => {
    const piano = async (play: JsonValue): Promise<string[]> =>
      told(song(play, { parts: { a: 'felt-piano' } }))
    const none = expect.stringContaining('"0-4" is no note') as string
    expect(await piano('0-4')).toEqual([none])
    expect(await piano({ notes: '0-4' })).toEqual([none])
    expect(await piano(['0-4', '0-4'])).toEqual([none, none])
    const speed = expect.stringContaining('speed: there is no "speed" here') as string
    expect(await piano({ speed: 0.5 })).toEqual([speed])
  })

  it('is told what is done to a loop, once, and why one does not fit', async () => {
    const full = '0-8 0-8'
    expect(await told(song(full))).toEqual([])
    expect(await told(song(full), looping({ tempo: 110 }))).toEqual([
      'mended: sections.A.play.a: "break" is a loop: it holds 8 beats at 110 BPM and is cut at its hits to play at 120',
    ])
    expect(await told(song({ cut: '0-16', speed: 0.5 }))).toEqual([
      'mended: sections.A.play.a: "break" is a loop: at 0.5 times its speed read as 8 beats at 60 BPM, it holds 16 beats at 120 BPM and is played as it is',
    ])
    // It plays as it is, and nobody has said how many beats it holds.
    const unknown = {
      ...BREAK.plays,
      loop: { tempo: undefined, beats: undefined, seconds: 4, hits: true },
    }
    expect(await told(song(full), { ...BREAK, plays: unknown })).toEqual([
      'mended: sections.A.play.a: "break" is a loop: nothing says its tempo; as 8 beats it is at 120 BPM, the nearest to the piece, and is played as it is. label_sound with "tempo" says how fast it was played',
    ])
    expect(await told(song(full), looping({ tempo: 80, beats: 7 }))).toEqual([
      expect.stringMatching(/^wrong: sections\.A\.play\.a: "break" does not fit: /),
    ])
  })
})

describe('what is said of how a loop is run', () => {
  it('has what it is moved by in it', async () => {
    expect(await told(song({ cut: '0-8 0-8', semitones: -1 }))).toEqual([
      'mended: sections.A.play.a: "break" is a loop: 1 semitone down it holds 8 beats at 120 BPM and is played as it is',
    ])
    expect(await told(song({ cut: '0-16', speed: 0.5, semitones: 2 }))).toEqual([
      'mended: sections.A.play.a: "break" is a loop: at 0.5 times its speed and 2 semitones up read as 8 beats at 60 BPM, it holds 16 beats at 120 BPM and is played as it is',
    ])
  })

  it('names the speed it would fit at, where it does not', async () => {
    // Half of 100 is the same beat, and 0.71 times 70 is the nearest to it.
    const slow = looping({ tempo: 70 })
    const wrong = async (play: JsonValue): Promise<string[]> =>
      (await told(song(play, { tempo: 100 }), slow)).filter((each) => each.startsWith('wrong'))
    expect(await wrong('0-8 0-8')).toEqual([
      'wrong: sections.A.play.a: "break" does not fit: read as 8 beats at 70 BPM; even as 16 beats it is at 140 BPM and would have to slow by 29 percent for 100; one from 75 to 125 BPM would fit. With "speed": 0.71 it does',
    ])
    expect(await wrong({ cut: '0-8 0-8', speed: 0.71 })).toEqual([])
    // No speed makes up for what it is moved by.
    const far = { cut: '0-8 0-8', semitones: 6 }
    const pad = looping({ key: { root: 9, mode: 'minor' } })
    expect((await told(song(far, { key: 'C minor' }), pad)).join()).not.toContain('With "speed"')
  })

  it('offers a cut that plays, where one that is held cannot', async () => {
    const meters = { '4/4': 4, '3/4': 3, '7/8': 3.5 }
    let offers = 0
    for (const [meter, beatsPerBar] of Object.entries(meters)) {
      for (const bars of [1, 2, 3, 8]) {
        for (const sound of [looping({ tempo: 70 }), looping({ beats: 6, seconds: 5.2 })]) {
          const says = (play: JsonValue): JsonObject =>
            song(play, { tempo: 100, loop: true }, { meter, bars })
          const [wrong] = await told(says({ hold: true }), sound)
          const offered = /\. (\{.*\}) plays it$/.exec(wrong)?.[1]
          if (offered === undefined) throw new Error(`Nothing is offered: ${wrong}`)
          const [piece, ...more] = heard(await performed(says(JSON.parse(offered)), sound))
          // It plays all through the section, as one that is held does.
          const all = expect.closeTo(beatsPerBar * bars * 0.6, 9) as number
          expect([piece[0], piece[1], more]).toEqual([0, all, []])
          offers += 1
        }
      }
    }
    expect(offers).toBe(24)
  })
})

describe('a cut that is played at its places', () => {
  const whistle = { parts: { a: 'whistle' } }
  const over =
    'mended: sections.A.play.a: goes on past the end of the section, where it is cut off after 16 beats'

  it('is cut off where the section ends, in the middle of a piece as well', async () => {
    // The second would begin two beats after the end, and the first lasts for two beats more.
    const play = { cut: '0-4 4-8', at: 14 }
    expect(heard(await performed(song(play)))).toEqual([[7, 1, 0, 4]])
    expect(await told(song(play))).toEqual([over])
    const runs = { cut: '0s-6s 6s-8s', at: 12 }
    expect(heard(await performed(song(runs, whistle), WHISTLE))).toEqual([[6, 2, 0, 6]])
    expect(await told(song(runs, whistle), WHISTLE)).toEqual([over])
    // So are the notes of a motif.
    const motifs = { motifs: { call: 'C4:1 E4:1' }, parts: { a: 'felt-piano' } }
    expect(await told(song({ motif: 'call', at: 15 }, motifs))).toEqual([over])
  })

  it('may end on a piece that goes on after the section, as a note does', async () => {
    const play = { cut: '0-1 2-4', at: [0, 14] }
    expect(heard(await performed(song(play)))).toEqual([
      [0, 0.5, 0, 1],
      [0.5, 1, 2, 4],
      [7, 0.5, 0, 1],
      [7.5, 1, 2, 4],
    ])
    expect(await told(song(play))).toEqual([])
    const runs = { cut: '0s-1s 2s-8s', at: [12] }
    expect(heard(await performed(song(runs, whistle), WHISTLE))).toEqual([
      [6, 1, 0, 1],
      [7, 6, 2, 8],
    ])
    expect(await told(song(runs, whistle), WHISTLE)).toEqual([])
  })

  it.each<[string, JsonValue, string]>([
    ['no place', [], 'at: holds no places, so nothing is played'],
    [
      'the end',
      [0, 16],
      'at[1]: is 16, where the section ends, so nothing is played there: its first beat is 0',
    ],
  ])('is told that %s is none to play at', async (_, at, said) => {
    const all = await told(song({ cut: '0-4', at }))
    expect(all.filter((each) => each.startsWith('mended'))).toEqual([
      `mended: sections.A.play.a.${said}`,
    ])
  })

  it('fills its section where null stands for its places, in a list as well', async () => {
    const play = { cut: '0-4', at: null, velocity: null }
    const places: [play: JsonValue, at: string][] = [
      [play, 'a'],
      [[play], 'a[0]'],
    ]
    for (const [each, at] of places) {
      expect(heard(await performed(song(each)))).toHaveLength(4)
      expect(await told(song(each))).toEqual([
        `mended: sections.A.play.${at}.at: null was read as left out`,
        `mended: sections.A.play.${at}.velocity: null was read as left out`,
        `mended: sections.A.play.${at}.cut: 1 bar repeats to fill 4`,
      ])
    }
  })

  it('is the one piece it makes, in whatever order its places stand', async () => {
    expect(heard(await performed(song({ cut: '0-8', at: [8, 0] })))).toEqual([[0, 8, 0, 16]])
  })

  it('is refused where it comes to too much, as a motif is', async () => {
    const at = Array.from({ length: 256 }, (_, i) => i / 16)
    const said =
      'wrong: sections.A.play.a.at: what is played there comes to more than 20,000, which is the most there can be: 128 at each of 256 places'
    expect(await told(song({ cut: '((0-1/16)*64)*2', at }))).toContain(said)
    const motifs = { motifs: { many: '((C4:1/16)*64)*2' }, parts: { a: 'felt-piano' } }
    expect(await told(song({ motif: 'many', at }, motifs))).toContain(said)
    expect((await told(song({ cut: '(0-1/16)*64', at }))).join()).not.toContain('20,000')
    expect(await told(song({ cut: '0-1', at: [...at, 0] }))).toEqual([
      'wrong: sections.A.play.a.at: holds 257 places, and 256 is the most there can be',
    ])
  })
})

describe('the pieces of a loop as they are played', () => {
  it('are one where they go on from each other in it and in time, also in another section', async () => {
    expect(heard(await performed(song('0-1 1-4 4-8 8-10 2-8')))).toEqual([[0, 8, 0, 16]])
    expect(heard(await performed(song('4-2 2-0 0-8 4')))).toEqual([
      [0, 2, 4, 0],
      [2, 4, 0, 8],
      [6, 0.5, 4, 5],
    ])
    const twice = { ...song('0-8 0-8'), form: 'A A' }
    expect(heard(await performed(twice))).toEqual([[0, 16, 0, 32]])
    const beside = { ...song(['0-1 r:15', '0-8 0-8']), form: 'A A' }
    expect(heard(await performed(beside))).toEqual([
      [0, 0.5, 0, 1],
      [0, 16, 0, 32],
      [8, 0.5, 0, 1],
    ])
  })

  it('stay apart where one is louder, is cut short or is in another line', async () => {
    const both = ['0-4@60 4-8 0-8', '0-2:1 2-5 5-8 r 0-8']
    expect(heard(await performed(song(both)))).toEqual([
      [0, 2, 0, 4],
      [0, 0.5, 0, 2],
      [0.5, 3, 2, 8],
      [2, 6, 4, 16],
      [4, 4, 0, 8],
    ])
    // Two milliseconds of it are left out between these two.
    const near = heard(await performed(song({ cut: '0-4 4.005-8', at: 0 })))
    expect(near).toEqual([
      [0, 2, 0, 4],
      [2, expect.closeTo(1.9975, 9), 4.005, 8],
    ])
  })

  it('are as loud as they are said to be, in a part that gets louder', async () => {
    const levels = { moves: { 'a.dynamics': ['p', 'f'] } }
    const cut = await performed(song('0-8 0-8', {}, levels))
    const held = await performed(song({ hold: true }, {}, levels))
    expect(cut.swell).toEqual(held.swell)
    expect(cut.notes.map(({ gain }) => gain)).toEqual([0.72])
    const gains = async (play: JsonValue): Promise<number[]> =>
      (await performed(song(play))).notes.slice(0, 2).map(({ gain }) => gain)
    expect(await gains({ cut: '0-4@127 4-8', velocity: 0.5 })).toEqual([1, 0.5])
    // 1 is all there is of a share, and not the softest of 127.
    expect(await gains({ cut: '0-4@64 4-8', velocity: 1 })).toEqual([64 / 127, 1])
  })

  it.each([
    ['there are tens of thousands of them', { lines: 8, times: 32, places: 40, marks: ['mf'] }],
    [
      'their part gets louder and softer all the while',
      { lines: 4, times: 16, places: 25, marks: Array(32).fill(['p', 'f']).flat() },
    ],
  ])(
    'are played in a moment where %s',
    async (_, { lines, times, places, marks }) => {
      const beats = 4 / times
      const row = `((0-1/16 r:${beats - 1 / 16})*${times} |)*4`
      const more = { form: Array<string>(places).fill('A') }
      const section = { moves: { 'a.dynamics': marks } }
      const { notes } = await performed(song(Array<string>(lines).fill(row), more, section))
      expect(notes).toHaveLength(lines * times * 4 * places)
    },
    3000,
  )

  it('are played with the feel of their part', async () => {
    const feel = { ...{ swing: 0.6, grid: 0.5, late: 20 }, ...{ loose: 1, touch: 1, shape: 1 } }
    const { notes } = await performed({ ...song('0-1/2 3-3.5 r:3'), feel })
    const near = (sec: number): number => expect.closeTo(sec, 9) as number
    expect(notes.slice(0, 2).map(({ atSec, durSec }) => [atSec, durSec])).toEqual([
      [0.02, 0.25],
      [near(0.32), near(0.2)],
    ])
    // Quarters of a beat swing where the grid is one, and halves do not.
    const quarters = { ...song('0-1/4 3-3.25 5-5.5 r:3'), feel: { swing: 0.6, grid: 0.25 } }
    expect(heard(await performed(quarters)).slice(0, 3)).toEqual([
      [0, 0.125, 0, 0.25],
      [near(0.15), near(0.1), 3, 3.25],
      [0.25, 0.25, 5, 5.5],
    ])
    // Nothing of a recording is struck harder or softer than it was.
    expect(new Set(notes.map(({ gain }) => gain))).toEqual(new Set([0.72]))
  })

  it('are over where their section is, also where they swing', async () => {
    const section = { bars: 1, meter: '7/8' }
    const swung = { ...song('0-2.5 4-5', { form: 'A A' }, section), feel: { swing: 2 / 3 } }
    const near = (sec: number): number => expect.closeTo(sec, 9) as number
    // The second begins a sixth of a beat late, and the bar after it does not.
    expect(heard(await performed(swung)).slice(0, 3)).toEqual([
      [0, 1.25, 0, 2.5],
      [near(4 / 3), near(1.75 - 4 / 3), 4, 5],
      [1.75, 1.25, 0, 2.5],
    ])
    // What is written to go on after its section does.
    const on = { ...song({ cut: '4-5', at: 3 }, { form: 'A A' }, section), feel: { swing: 2 / 3 } }
    expect(heard(await performed(on))[0]).toEqual([1.5, 0.5, 4, 5])
  })

  it('go on from one that is let go before its end, where it was let go', async () => {
    expect(heard(await performed(song('0-4:2 2-8 r:8')))).toEqual([[0, 4, 0, 8]])
    expect(heard(await performed(song('4-0:3 1-0 | 2:1 3-8:2 5-6')))).toEqual([
      [0, 2, 4, 0],
      [2, 2, 2, 6],
      [4, 2, 4, 0],
      [6, 2, 2, 6],
    ])
    // This one is over a beat before the next begins.
    expect(heard(await performed(song('0-2:3 2-7 r:8')))).toEqual([
      [0, 1, 0, 2],
      [1.5, 2.5, 2, 7],
    ])
    const whistle = { parts: { a: 'whistle' } }
    expect(heard(await performed(song('0s-6s:4 2s-4s r:8', whistle), WHISTLE))).toEqual([
      [0, 4, 0, 4],
    ])
  })

  it('are over before the next begins also where they are early', async () => {
    const early = async (play: JsonValue, more: JsonObject = {}): Promise<Heard[]> =>
      heard(await performed({ ...song(play, more), feel: { late: -60 } }))
    const near = (sec: number): number => expect.closeTo(sec, 9) as number
    // The first has no room to be early, so it loses as much at its end. The others are as early as they are said to be.
    expect(await early('0-4 4-8 r:8')).toEqual([
      [0, near(1.94), 0, 4],
      [near(1.94), near(2), 4, 8],
    ])
    // So it does where the piece goes round.
    expect(await early('0-4 4-8 r:8', { loop: true })).toEqual([
      [0, near(1.94), 0, 4],
      [near(1.94), near(2), 4, 8],
    ])
    // One that goes all the way round has no start.
    expect(await early('0-16', { loop: true })).toEqual([[0, 8, 0, 16]])
    expect(await early('0-16')).toEqual([[0, near(7.94), 0, 16]])
    // This one is over before the piece begins.
    expect((await early('0-1/16 4-8:3.9375 r:12'))[0]).toEqual([0, 0.001, 0, 0.0625])
  })

  it('begin no sooner than the piece, and a pickup goes round to its end', async () => {
    const early = await performed({ ...song('0-8 r:8'), feel: { late: -60 } })
    expect(early.notes[0].atSec).toBe(0)
    const pickup = song('7-8 | 0-4 | 4-8 | 0-4 | 4-7', { loop: true }, { pickup: 1 })
    const { notes } = await performed(pickup)
    expect(notes.map(({ atSec, beat }) => [atSec, beat])).toEqual([
      [0, 0],
      [7.5, 15],
    ])
  })

  it('are each at the speed and in the key that their line has', async () => {
    const play: JsonValue = [
      { cut: '0-8', at: 0 },
      { cut: '0-16', speed: 0.5, at: 0 },
      { cut: '0-16', speed: 0.5, semitones: 2, at: 0 },
    ]
    const sound = looping({ hits: false, key: { root: 9, mode: 'minor' } })
    const { notes } = await performed(song(play, { key: 'C minor' }), sound)
    expect(notes.map(({ cut }) => [cut?.loop?.plan.beats, cut?.loop?.plan.semitones])).toEqual([
      [8, expect.closeTo(3, 9)],
      [16, expect.closeTo(-9, 9)],
      [16, expect.closeTo(-7, 9)],
    ])
    // What a loop is moved by is in the way it is fitted, and in no other place.
    expect(notes.map(({ cut }) => cut?.semitones)).toEqual([0, 0, 0])
  })

  it('are fitted to each section they are in', async () => {
    const sections = {
      A: { bars: 2, key: 'A minor', play: { a: '0-8' } },
      B: { bars: 2, key: 'A minor', tempo: 100, play: { a: '0-8' } },
      C: { bars: 2, key: 'C minor', tempo: 100, play: { a: '0-8' } },
    }
    const sound = looping({ key: { root: 9, mode: 'minor' } })
    const { notes } = await performed({ parts: { a: 'break' }, sections, form: 'A B C' }, sound)
    const slow = expect.closeTo(4.8, 9) as number
    const near = (semitones: number): number => expect.closeTo(semitones, 9) as number
    expect(
      notes.map(({ durSec, cut }) => [durSec, cut?.loop?.seconds, cut?.loop?.plan.semitones]),
    ).toEqual([
      [4, 4, near(0)],
      [slow, slow, near(0)],
      [slow, slow, near(3)],
    ])
  })
})

describe('the pieces of a recording with no beat as they are played', () => {
  const at = { parts: { a: 'whistle' } }

  it('last as long as they are, or for as many beats as they are given', async () => {
    const play = '1.5s-4s 9s-6s:2 0s r:8'
    expect(heard(await performed(song(play, at), WHISTLE))).toEqual([
      [0, 2.5, 1.5, 4],
      [2.5, 1, 9, 6],
      [3.5, 0.5, 0, 20],
    ])
  })

  it('go on after the section they begin in, where they are the last of it', async () => {
    expect(heard(await performed(song('r:12 0s-6s', at), WHISTLE))).toEqual([[6, 6, 0, 6]])
  })

  it('are over before the next one begins, also as the tempo goes up', async () => {
    const begins = async (play: JsonValue, section?: JsonObject): Promise<number[]> =>
      (await performed(song(play, at, section), WHISTLE)).notes.map(({ beat }) => beat)
    // Two seconds are four beats at 120, and six at the 180 that it comes to.
    expect(await begins('0s-2s 4s-5s:1')).toEqual([0, 4, 8, 12])
    expect(await begins('0s-2s 4s-5s:2', { tempo: [120, 180] })).toEqual([0, 6, 8, 14])
    // Seven semitones up it lasts for two thirds of that.
    expect(await begins({ cut: '0s-2s 4s-5s:1', semitones: 7 })).toEqual([
      0, 3, 4, 7, 8, 11, 12, 15,
    ])
  })

  it('stay apart where the next section has them at another pitch', async () => {
    const then = async (semitones: number): Promise<(number | undefined)[]> => {
      const sections = {
        A: { bars: 1, play: { a: '0s-2s' } },
        B: { bars: 1, play: { a: { cut: '2s-4s:4', semitones } } },
      }
      const { notes } = await performed({ ...at, tempo: 120, sections, form: 'A B' }, WHISTLE)
      return notes.map(({ cut }) => cut?.semitones)
    }
    expect(await then(0)).toEqual([0])
    expect(await then(1)).toEqual([0, 1])
  })

  it('can begin in the pickup of their section', async () => {
    const play = { cut: '0s-1s', at: [-1, 4] }
    const { notes } = await performed(song(play, at, { pickup: 1 }), WHISTLE)
    expect(notes.map(({ atSec, beat }) => [atSec, beat])).toEqual([
      [0, -1],
      [2.5, 4],
    ])
  })

  it('run faster, and are over sooner', async () => {
    const play = { cut: '2s-8s', speed: 2, semitones: -7, at: [0, 8] }
    const { notes } = await performed(song(play, at), WHISTLE)
    const lasts = expect.closeTo(6 / 2 ** (5 / 12), 9) as number
    expect(notes.map(({ atSec, durSec, cut }) => [atSec, durSec, cut?.semitones])).toEqual([
      [0, lasts, 5],
      [4, lasts, 5],
    ])
  })
})

describe('how a loop is run where it is cut', () => {
  const A_MINOR = readKey('A minor')
  const C_MINOR = readKey('C minor')
  if (!A_MINOR || !C_MINOR) throw new Error('These are keys.')
  const pad = loopOf({ hits: false, key: { root: 9, mode: 'minor' } })

  it.each([
    // At half and at double its speed it is in the key it was in.
    [1, 0, A_MINOR, 8, 0],
    [0.5, 0, A_MINOR, 16, -12],
    [2, 0, A_MINOR, 4, 12],
    [1, 0, C_MINOR, 8, 3],
    [2, 0, C_MINOR, 4, 15],
    [0.5, -2, C_MINOR, 16, -11],
    // 1.5 is seven semitones up and a hair, so it is moved five more, to the octave.
    [1.5, 0, A_MINOR, 4, 12],
    // The slowest and the fastest there are.
    [0.25, 0, A_MINOR, 32, -24],
    [4, 0, A_MINOR, 2, 24],
  ])('at %f times its speed and %i more', (speed, semitones, key, beats, moved) => {
    const fitted = planCut(pad, { bpm: 120, key }, { speed, semitones })
    expect(fitted).toMatchObject({ plan: { beats } })
    if ('refused' in fitted) return
    expect(fitted.plan.semitones).toBeCloseTo(moved, 9)
    expect(fitted.seconds).toBe(beats / 2)
  })

  it('is moved from root to root where nobody knows whether its key is major or minor', () => {
    const open = loopOf({ hits: false, keyRoot: 9 })
    for (const [speed, moved] of [
      [1, 3],
      [2, 15],
      // 1.5 is seven semitones up and a hair, from A to E, and C minor is four under that.
      [1.5, 3],
    ]) {
      const fitted = planCut(open, { bpm: 120, key: C_MINOR }, { speed, semitones: 0 })
      if ('refused' in fitted) throw new Error(fitted.refused)
      expect(fitted.plan.semitones).toBeCloseTo(moved, 9)
      expect(fitted.plan.said).toContain('major or minor not heard')
    }
    expect(planCut(open, { bpm: 120 }, { speed: 1, semitones: 0 })).toMatchObject({
      plan: { semitones: 0 },
    })
  })

  it('is the slowest and the fastest there is where only its tempo is known as well', () => {
    for (const [speed, beats] of [
      [0.25, 32],
      [4, 2],
    ]) {
      const fitted = planCut(loopOf({ beats: undefined }), { bpm: 120 }, { speed, semitones: 0 })
      expect(fitted).toMatchObject({ plan: { beats } })
    }
  })

  it('is cut at its hits where it has any, and stretched where it has none', () => {
    const how = (loop: LoopFacts, speed: number, semitones = 0): string => {
      const fitted = planCut(loop, { bpm: 120 }, { speed, semitones })
      return 'refused' in fitted ? fitted.refused : fitted.plan.how
    }
    const ways = (loop: LoopFacts): string[] => [how(loop, 1), how(loop, 0.5), how(loop, 1, 2)]
    expect(ways(loopOf())).toEqual(['as it is', 'cut', 'cut'])
    expect(ways(pad)).toEqual(['as it is', 'stretched', 'stretched'])
  })

  it('is what its beats take of the file, where more of it rings on', () => {
    const into = [{ bpm: 100 }, { speed: 1, semitones: 0 }] as const
    expect(planCut(loopOf({ seconds: 5.2, tempo: 120 }), ...into)).toMatchObject({
      ...{ plan: { beats: 8 }, seconds: 4.8, of: 4 },
    })
    expect(planCut(loopOf(), ...into)).not.toHaveProperty('of')
  })

  it('is refused where it would be moved further than it can be', () => {
    expect(planCut(pad, { bpm: 120, key: C_MINOR }, { speed: 2, semitones: 5 })).toEqual({
      refused:
        'at 2 times its speed it is moved 3 semitones to the key of the piece, and with what is asked for 8, where 7 is the most: a speed of 2 or 0.5 moves it by an octave',
    })
  })

  it('is found where one that cannot be held can be played at another speed', () => {
    const shape = { beatsPerBar: 4, bars: 4 }
    const instead = (more: Partial<LoopFacts>, bpm: number, section = shape): string | undefined =>
      cutInstead(loopOf(more), { bpm }, section)
    expect(instead({ tempo: 70 }, 100)).toBe('{"cut": "0-16", "speed": 0.71}')
    expect(instead({ tempo: 95 }, 150)).toBe('{"cut": "0-16", "speed": 0.79}')
    // How long its beats take says how fast they are, also where nobody has told a tempo.
    expect(instead({ tempo: undefined, seconds: 480 / 70 }, 100)).toBe(
      '{"cut": "0-16", "speed": 0.71}',
    )
    // Only what rings on after its last beat is in the way of this one.
    expect(instead({ seconds: 5.2 }, 120)).toBe('{"cut": "0-8"}')
    expect(instead({ seconds: 5.2 }, 110)).toBe('{"cut": "0-8"}')
    // In a section it is too long for, or that its beats are no whole bars of, it is as long as that.
    expect(instead({ tempo: 70 }, 100, { beatsPerBar: 4, bars: 2 })).toBe(
      '{"cut": "0-8", "speed": 0.71}',
    )
    expect(instead({ seconds: 5.2 }, 120, { beatsPerBar: 3.5, bars: 3 })).toBe('{"cut": "0-10.5"}')
    // No speed makes a whole number of beats of these.
    expect(instead({ beats: undefined, seconds: 5.3 }, 120)).toBeUndefined()
  })
})

describe('pieces and strokes in one stretch', () => {
  it('get louder together, and not the strokes twice', async () => {
    const horn = recording('horn', { seconds: 20, note: 60 })
    const play: JsonValue = [{ cut: '0s-2s 4s-6s' }, { notes: 'C4:2 C4:2' }]
    const section = { moves: { 'a.dynamics': ['p', 'f'] } }
    const { notes, swell } = await performed(song(play, { parts: { a: 'horn' } }, section), horn)
    // All of the part goes with its marks, so each stroke is as hard as one that has none.
    const grows = swell?.map(({ value }) => value) ?? []
    expect(grows.length).toBeGreaterThan(8)
    expect(grows).toEqual([...grows].sort((a, b) => a - b))
    const struck = notes.filter(({ cut }) => !cut).map(({ gain }) => gain)
    expect(struck).toEqual(Array(8).fill(expect.closeTo(0.72, 9)))
    // Both are in one row, in the order they begin.
    const begins = notes.map(({ atSec }) => atSec)
    expect(begins).toEqual([...begins].sort((a, b) => a - b))
    expect(notes.slice(0, 3).map(({ cut }) => cut !== undefined)).not.toEqual([false, false, false])
  })

  it('follow on each other to the frame, and take no turn of those that are struck', async () => {
    const play: JsonValue = [{ cut: '0-2/3 2/3-2@50 2-8' }, { notes: 'C4 r C4 r' }]
    const [{ sounds }] = stretchesOf(await performed(song(play, { tempo: 121 })), 48_000)
    const pieces = sounds.filter(({ cut }) => cut)
    for (const [i, { at, frames }] of pieces.entries()) {
      if (i > 0) expect(pieces[i - 1].at + pieces[i - 1].frames).toBe(at)
      expect(frames).toBeGreaterThan(0)
    }
    const turns = sounds.filter(({ cut }) => !cut).map(({ turn }) => turn)
    expect(turns).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  })
})
