import { describe, expect, it } from 'vitest'

import { DEEPEST, FieldReader, inside, tooDeepAt, unreadIn } from '../fields'
import { NAME_RULE } from '../names'

/** Reads with a reader of its own, and gives what was read with what was said. */
function read<T>(reading: (reader: FieldReader) => T) {
  const reader = new FieldReader()
  const value = reading(reader)
  return { value, stopped: reader.stopped, said: reader.issues.map(({ message }) => message) }
}

const TEMPO = { what: 'a tempo', least: 20, most: 300 }

describe('a document read field by field', () => {
  it('says where in the document a thing stands', () => {
    expect(inside('', 'parts')).toBe('parts')
    expect(inside('parts', 'bass')).toBe('parts.bass')
    expect(inside('form', 2)).toBe('form[2]')
  })

  it('knows which names of a map were not read', () => {
    const written = { hall: 'hall-reverb', 'a/b': 'plate-reverb', plate: 5 }
    expect([...unreadIn(written, ['hall'])]).toEqual(['a/b', 'plate'])
    expect([...unreadIn(written, ['hall', 'plate', 'a/b', 'more'])]).toEqual([])
    for (const none of [undefined, null, 5, 'hall', ['hall']]) {
      expect(unreadIn(none, []).size, String(none)).toBe(0)
    }
  })

  it('knows where more lies in one another than any document holds, however much that is', () => {
    const lists = (many: number): unknown => JSON.parse('['.repeat(many) + ']'.repeat(many))
    // The document itself is one of them.
    expect(tooDeepAt({ title: 'Tide', form: lists(DEEPEST - 1) })).toBeUndefined()
    expect(tooDeepAt({ title: 'Tide', form: lists(DEEPEST) })).toBe('form[0][0][0][0]')
    expect(tooDeepAt(lists(50_000))).toBe('[0][0][0][0][0]')
    for (const none of [undefined, null, 5, 'text', [], {}]) expect(tooDeepAt(none)).toBeUndefined()
  })

  it('leaves out what is left out, with nothing to say', () => {
    const { value, said } = read((reader) => [
      reader.text(undefined, 'title', 'a title'),
      reader.number(undefined, 'tempo', TEMPO),
      reader.flag(undefined, 'loop'),
      reader.word(undefined, 'kind', 'a kind', ['struck']),
      reader.list(undefined, 'form', 'sections', 4),
      reader.map(undefined, 'parts', 'the parts'),
    ])
    expect(value).toEqual([undefined, undefined, undefined, undefined, undefined, undefined])
    expect(said).toEqual([])
  })

  it('reads a number and a yes written in quotes', () => {
    const { value, said } = read((reader) => [
      reader.number('92.5', 'tempo', TEMPO),
      reader.flag('true', 'loop'),
      reader.flag('false', 'loop'),
    ])
    expect(value).toEqual([92.5, true, false])
    expect(said).toEqual([])
  })

  it('refuses a number outside its range, and brings one to the end of it only where told to', () => {
    const refused = read((reader) => reader.number(900, 'tempo', TEMPO))
    expect(refused).toEqual({
      value: undefined,
      stopped: true,
      said: ['is 900, and a tempo goes from 20 to 300'],
    })

    const brought = read((reader) =>
      reader.number(30, 'level', { what: 'a level in dB', least: -60, most: 12, bring: true }),
    )
    expect(brought).toEqual({
      value: 12,
      stopped: false,
      said: ['a level in dB goes from -60 to 12: 30 was brought to 12'],
    })
  })

  it('says a limit so that it is taken when it is written as it was said', () => {
    const step = { what: 'a step in beats', least: 1 / 32, most: 4 }
    const { said } = read((reader) => reader.number(0.031, 'step', step))
    expect(said).toEqual(['is 0.031, and a step in beats goes from 0.03125 to 4'])
    expect(read((reader) => reader.number(0.03125, 'step', step)).said).toEqual([])
  })

  it('refuses what is no number at all, and a part of one where a whole one is meant', () => {
    const { value, said } = read((reader) => [
      reader.number('fast', 'tempo', TEMPO),
      reader.number('', 'tempo', TEMPO),
      reader.number(null, 'tempo', TEMPO),
      reader.number(Infinity, 'tempo', TEMPO),
      reader.number(2.5, 'variations', { what: 'a count', least: 1, most: 32, whole: true }),
    ])
    expect(value).toEqual([undefined, undefined, undefined, undefined, undefined])
    expect(said).toEqual([
      'is "fast", where a tempo is meant, from 20 to 300',
      'is "", where a tempo is meant, from 20 to 300',
      'is null, where a tempo is meant, from 20 to 300',
      'is Infinity, where a tempo is meant, from 20 to 300',
      'is 2.5, where a count is meant, a whole number',
    ])
  })

  it('takes a word however it is spelled, and names the nearest to one it does not know', () => {
    const KINDS = ['struck', 'small room', 'scattered'] as const
    const { value, said } = read((reader) => [
      reader.word('Small-Room', 'space', 'a place', KINDS),
      reader.word('stuck', 'kind', 'a kind of sound', KINDS),
      reader.word(7, 'kind', 'a kind of sound', KINDS),
    ])
    expect(value).toEqual(['small room', undefined, undefined])
    expect(said).toEqual([
      '"stuck" is not a kind of sound',
      '7 is not a kind of sound, which is one of struck, small room or scattered',
    ])
  })

  it('reads one thing alone as a list of it, and refuses a list that is too long', () => {
    const { value, said } = read((reader) => [
      reader.list('verse', 'form', 'sections', 2),
      reader.list(['verse', 'chorus'], 'form', 'sections', 2),
      reader.list(['a', 'b', 'c'], 'form', 'sections', 2),
    ])
    expect(value).toEqual([['verse'], ['verse', 'chorus'], undefined])
    expect(said).toEqual(['holds 3 sections, and 2 is the most there can be'])
  })

  it('says which keys nothing knows, with the nearest that something does', () => {
    const reader = new FieldReader()
    reader.only({ tempo: 90, tittle: 'x', zzz: 1 }, '', ['title', 'tempo'])
    expect(reader.issues).toEqual([
      { kind: 'wrong', path: 'tittle', message: 'there is no "tittle" here', near: ['title'] },
      {
        kind: 'wrong',
        path: 'zzz',
        message: 'there is no "zzz" here, where title and tempo can stand',
      },
    ])
  })

  it('shows the space at the end of a key or a name, where that is what is wrong with it', () => {
    const { said } = read((reader) => {
      reader.only({ 'tempo ': 90 }, '', ['title', 'tempo'])
      reader.named({ 'keys ': 1, ' keys': 2, [`${'x'.repeat(48)} `]: 3 }, 'parts', 'a part', 10)
    })
    expect(said).toEqual([
      'there is no "tempo " here',
      `"keys " cannot name a part: ${NAME_RULE}`,
      `" keys" cannot name a part: ${NAME_RULE}`,
      `"${'x'.repeat(48)}" cannot name a part: ${NAME_RULE}`,
    ])
  })

  it('says where a key belongs that has its place elsewhere', () => {
    const { said } = read((reader) => {
      reader.only({ title: 'x', level: -3, levl: -3 }, '', ['title'], (key) =>
        ['title', 'level'].includes(key) ? 'is said of a part' : undefined,
      )
    })
    expect(said).toEqual(['is said of a part', 'there is no "levl" here, where title can stand'])
  })

  it('leaves out an entry whose key is no name, and keeps the others', () => {
    const { value, said } = read((reader) =>
      reader.named({ bass: 1, '../bass': 2, '': 3, 'lead 2': 4 }, 'parts', 'a part', 10),
    )
    expect(value).toEqual([
      ['bass', 1],
      ['lead 2', 4],
    ])
    expect(said).toHaveLength(2)
    expect(said[0]).toContain('"../bass" cannot name a part')
  })

  it('tells what is wrong before what was mended, each in the order it was met', () => {
    const reader = new FieldReader()
    reader.mended('a', 'first')
    reader.wrong('b', 'second')
    reader.mended('c', 'third')
    reader.wrong('d', 'fourth')
    expect(reader.issues.map(({ message }) => message)).toEqual([
      'second',
      'fourth',
      'first',
      'third',
    ])
  })

  it('answers a document full of mistakes with sixty of them, and counts the rest', () => {
    const reader = new FieldReader()
    const nonsense = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`key ${i}`, i]))
    reader.only(nonsense, '', ['title'])
    expect(reader.issues).toHaveLength(61)
    expect(reader.issues.at(-1)?.message).toBe('and 440 more')
    expect(reader.stopped).toBe(true)
  })

  it('looks for what is near to a wrong word only where that is told', () => {
    const looked: number[] = []
    const { said } = read((reader) => {
      for (let i = 0; i < 100; i += 1) {
        const near = () => {
          looked.push(i)
          return i === 0 ? ['hit'] : []
        }
        reader.wrong(`a${i}`, `there is no ${i}`, near, ', where "hit" can stand')
      }
      expect(looked).toEqual([])
    })
    expect(looked).toEqual(Array.from({ length: 60 }, (_, i) => i))
    expect(said.slice(0, 2)).toEqual(['there is no 0', 'there is no 1, where "hit" can stand'])
  })

  it('takes over what another reader found, with the number of those it would not tell', () => {
    const other = new FieldReader()
    for (let i = 0; i < 100; i += 1) other.wrong(`a${i}`, `${i}`)
    for (let i = 0; i < 70; i += 1) other.mended(`b${i}`, `${i}`)
    const { said } = read((reader) => {
      reader.wrong('', 'first')
      reader.add(...other.findings, { kind: 'mended', path: 'c', message: 'last' })
    })
    // 1 and 100 are wrong and 70 and 1 were mended, of which 60 are told.
    expect([said[0], said[1], said[59]]).toEqual(['first', '0', '58'])
    expect([said[60], said[61], said[120], said[121]]).toEqual([
      ...['and 41 more', '0', '59', 'and 11 more'],
    ])
    // They stand at the end, also where not one of them was told.
    const { said: counted } = read((reader) => {
      reader.add({ kind: 'wrong', path: '', message: 'and 40 more', more: 40 })
      reader.wrong('a', 'the only one')
    })
    expect(counted).toEqual(['the only one', 'and 40 more'])
  })

  it('is told all that was mended in it, however much there is that is as usual', () => {
    const { said } = read((reader) => {
      for (let i = 0; i < 70; i += 1) {
        reader.add({ kind: 'mended', path: `a${i}`, message: `usual ${i}`, usual: true })
      }
      reader.mended('b', 'was left out')
    })
    expect(said).toHaveLength(62)
    expect(said.slice(59)).toEqual(['usual 59', 'was left out', 'and 10 more that repeat'])
  })

  it('can be used however much was mended in it, and is told how much', () => {
    const reader = new FieldReader()
    for (let i = 0; i < 70; i += 1) reader.mended(`a${i}`, 'was mended')
    expect(reader.stopped).toBe(false)
    expect(reader.issues).toHaveLength(61)
    expect(reader.issues.at(-1)).toEqual({ kind: 'mended', path: '', message: 'and 10 more' })

    reader.wrong('b', 'is wrong')
    expect(reader.stopped).toBe(true)
    expect(reader.issues[0].message).toBe('is wrong')
  })
})
