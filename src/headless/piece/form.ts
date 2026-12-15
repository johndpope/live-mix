// The form of a piece: its sections in the order they are played, as in
// `Intro A A B A*2 Outro`. A section's name can hold spaces, so the text is
// read from the names there are, the longest first.

import { type FieldReader, inside } from '../fields'
import { nearestNames } from '../names'
import { quoted, shown } from '../say'

/** The most sections a form can come to. */
const MOST_PLACES = 400

const BETWEEN = /^[\s,;|>→-]+/
const TIMES = /^\s*[*x×]\s*(\d+)(?=$|[\s,;|>→-])/i
const ENDS = /^(?:$|[\s,;|>→*×-]|x\s*\d)/i

/** The names of a form in the order they are played, from a text or a list of them. */
export function readForm(
  value: unknown,
  path: string,
  sections: readonly string[],
  reader: FieldReader,
): string[] {
  const list = reader.list(value, path, 'sections', MOST_PLACES) ?? []
  const form = list.flatMap((entry, index) => {
    const at = Array.isArray(value) ? inside(path, index) : path
    if (typeof entry === 'string') return readText(entry, at, sections, reader)
    reader.wrong(at, `is ${shown(entry)}, where names of sections are meant, as in "A A B A"`)
    return []
  })
  if (form.length <= MOST_PLACES) return form
  reader.wrong(
    path,
    `comes to ${form.length} sections, and ${MOST_PLACES} is the most there can be`,
  )
  return []
}

/** `AABA` as the sections its letters name, when each of them names one. */
function lettersOf(word: string, sections: readonly string[]): string[] {
  const letters = [...word]
  return letters.every((letter) => sections.includes(letter)) ? letters : []
}

function readText(
  text: string,
  path: string,
  sections: readonly string[],
  reader: FieldReader,
): string[] {
  const longest = [...sections].sort((a, b) => b.length - a.length)
  const starts = (rest: string, name: string): boolean =>
    rest.slice(0, name.length).toLowerCase() === name.toLowerCase() &&
    ENDS.test(rest.slice(name.length))
  const form: string[] = []
  const unknown = new Set<string>()
  let rest = text.replace(BETWEEN, '')
  while (rest !== '') {
    // As it is spelled, and only then in other capitals: `a` and `A` can both be sections.
    const name =
      longest.find((each) => rest.startsWith(each) && starts(rest, each)) ??
      longest.find((each) => starts(rest, each))
    const word = name ?? /^[^\s,;|>→]+/.exec(rest)?.[0] ?? rest
    rest = rest.slice(word.length)
    const times = TIMES.exec(rest)
    if (times) rest = rest.slice(times[0].length)
    const count = times ? Number(times[1]) : 1
    const names = name === undefined ? lettersOf(word, sections) : [name]
    if (names.length === 0) {
      if (!unknown.has(word)) {
        const near = () => nearestNames(word, sections)
        reader.wrong(path, `there is no section ${quoted(word)}`, near)
      }
      unknown.add(word)
    } else if (form.length + count * names.length > MOST_PLACES) {
      reader.wrong(path, `comes to more than ${MOST_PLACES} sections, the most there can be`)
      return []
    } else {
      if (names.length > 1) reader.mended(path, `${quoted(word)} was read as ${names.join(' ')}`)
      for (let time = 0; time < count; time += 1) form.push(...names)
    }
    rest = rest.replace(BETWEEN, '')
  }
  return form
}
