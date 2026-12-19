// The tool that says what one of a person's own sounds is, where the library
// has it wrong or does not know. What is said outlives every reading of the
// file. It stands over what was heard, and what a person said stands over what
// a model says. So the answer tells what is different now, and where a model's
// word did not count it tells that too: it would say it again and again.

import { isId } from '../../library/entry'
import { planFit } from '../../library/fit'
import { loopOf } from '../../library/loop'
import {
  type FactSource,
  type LibraryEntry,
  type LibraryInstrument,
  type LibrarySound,
  SOUND_FAMILIES,
} from '../../library/types'
import { catalogueEntries } from '../catalogue'
import { packedPreset } from '../catalogue/packs'
import { listed, plainName } from '../names'
import { counted, idAndName, messageOf, quoted } from '../say'
import { type ToolHost } from './host'
import {
  DRUMS,
  type Field,
  FIELDS,
  inWords,
  type Kept,
  NOT_REJECTED,
  readLabel,
  type ReadLabel,
  type SaidOf,
  sourceOf,
  wordsOf,
} from './label-fields'
import { askedFor, keepLabelled, NOTHING_ASKED, type SaidOfUse, withKeptNo } from './labelled'
import { namedFolders, type ToolLibrary } from './library'
import { WELL } from './look'
import { entriesNamed, entryNamed, isFileName, isPlace } from './named'
import { sentenceOf } from './own-named'
import { placeNamed } from './packs'
import { isSame, type Unit, type WhatIsOut } from './rejection'
import { rejectedIn } from './rejections-kept'
import { entryLine } from './say-entry'
import { noFolders, scanSaid } from './say-folders'
import { backSaid, inARow, rejectCall, stillOutSaid, unitSaid } from './say-rejected'
import { withoutItsName } from './sound-names'
import { type HeadlessTool, refused, type ToolAnswer } from './tool'
import { untilReadSaid } from './unread'
import { MAKERS } from './works'

interface Asked extends SaidOf {
  readonly sound: string
  readonly person?: boolean
}

/** How many are told of those that have one name, and of those that are near to one that nothing has. */
const ALIKE = 8
const NEAREST = 3
/** Whose word it is that stands over all others. */
const THEIRS = 'the word of the person'

// --- Which sound is meant -------------------------------------------------------------------------

const ONLY_OWN = "Only the person's own sounds can be labelled."

/** Where a call turns down what has no label, or takes that back: the tool that does so. */
function whoRejects(
  name: string,
  { rejected, person = false }: Omit<Asked, 'sound'>,
  isFolder = false,
): string {
  if (rejected === undefined) return ''
  if (rejected === null) return ` ${backSaid(name, person)}`
  const call = rejectCall(name, isFolder, person ? rejected : undefined)
  return ` What the person never wants to hear again is kept by ${call}.`
}

/** The entry that a call names, or why there is none to say something of. */
async function entryMeant(
  written: string,
  said: Omit<Asked, 'sound'>,
  library: ToolLibrary,
  { works }: ToolHost,
): Promise<LibraryEntry | string> {
  const asked = await withoutItsName(written)
  if (asked === '')
    return '"sound" is empty. It is the id or the name of one, as find_sounds gives it.'
  const own = await entryNamed(library, asked)
  if (own && 'wrong' in own) {
    return isId(asked)
      ? `The library has nothing with the id ${asked}. find_sounds gives the ids of those it has.`
      : sentenceOf(own.wrong)
  }
  if (own) {
    // Something is said of one as well, where only a file of it is called so.
    const all = own.said === undefined ? [] : await entriesNamed(library, asked)
    return all.length > 1 ? severalSaid(asked, all, library) : own.entry
  }

  const made = await works.open(asked)
  if (!('wrong' in made)) {
    const { kind, name } = 'work' in made ? made.work : made.draft
    const [tool, what] = MAKERS[kind]
    const rejects = 'work' in made ? whoRejects(name, said) : ''
    return `${name} is ${what} that was made here, and ${tool} changes it. ${ONLY_OWN}${rejects}`
  }
  if (!isPlace(asked) && (await isInPackage(asked))) {
    return `${quoted(asked)} comes with Live Mix. ${ONLY_OWN}${whoRejects(asked, said)}`
  }
  const place = await placeNamed(library, asked)
  if ('within' in place && (place.within.whole || place.within.path === '')) {
    return `${quoted(asked)} is a folder, and one sound is labelled at a time.${whoRejects(asked, said, true)} sound_folders with ${JSON.stringify({ in: asked })} tells what lies in it.`
  }
  // All of them, since a part of an instrument that is called otherwise comes after what is nothing of the kind.
  const { hits, scan } = await library.search({ text: asked, limit: Infinity })
  const later = scan ? ` ${scanSaid(scan)}` : ''
  if (isPlace(asked) || isFileName(asked)) {
    return `The library has nothing that is called ${quoted(asked)}. add_sounds with the folder it lies in takes it in, or tells why it was passed over.${later}`
  }
  const near = hits
    .filter(({ meets }) => meets >= WELL)
    .slice(0, NEAREST)
    .map(({ entry }) => idAndName(entry))
  const nearest = near.length === 0 ? '' : ` Nearest: ${near.join(', ')}.`
  return `None of the person's sounds is called ${quoted(asked)}.${nearest} find_sounds looks for one by what it is.${later}`
}

function severalSaid(asked: string, all: readonly LibraryEntry[], library: ToolLibrary): string {
  const told = all.slice(0, ALIKE).map((entry) => `- ${entryLine(library, entry)}`)
  const more = all.length - told.length
  return [
    `${all.length} of the sounds are called ${quoted(asked)}, so say which by its id:`,
    ...told,
    ...(more === 0 ? [] : [`- and ${more} more, which find_sounds gives`]),
  ].join('\n')
}

/** Whether something that comes with the package is called so. */
async function isInPackage(asked: string): Promise<boolean> {
  const plain = plainName(asked)
  const isThere = catalogueEntries().some(({ id, name, preset = id }) =>
    [id, name, preset, `${id}: ${preset}`].some((each) => plainName(each) === plain),
  )
  return isThere || (await packedPreset(asked)) !== undefined
}

// --- What came of a call ------------------------------------------------------------------------------

/** What was said of an entry, and what is believed of it before and after. */
interface Outcome extends Pick<ReadLabel, 'said' | 'notes'> {
  readonly asked: SaidOf
  readonly before: LibraryEntry
  readonly after: LibraryEntry
  /** The instrument that it makes with others, where that is another one now. */
  readonly whole: readonly string[]
  /** That it is left out all the same, where somebody said that it can be used. And that a no may not last. */
  readonly still: readonly string[]
  /** Whether a model turned down what the person had asked for, which does not count. */
  readonly isWanted: boolean
  /** The instrument that they had asked for, where it is a recording of that. */
  readonly playedIn?: WhatIsOut
}

/** What is something else in an entry than was said of it. */
function otherIn(entry: LibraryEntry, said: Kept): Field[] {
  const [wished, is] = [inWords(said), wordsOf(entry)]
  return FIELDS.filter((field) => said[field] !== undefined && wished[field] !== is[field])
}

const isTime = (field: string): boolean => field === 'tempo' || field === 'beats'

/** What a model says without what a person has said otherwise. Its tempo and its beats count together or not at all. */
function withoutTheirs(said: Kept, entry: LibraryEntry, isWanted: boolean): Kept {
  const theirs = otherIn(entry, said).filter(
    (field) => sourceOf(entry, field) === 'person' || (isWanted && field === 'rejected'),
  )
  const isOut = (field: string): boolean =>
    theirs.some((each) => each === field || (isTime(each) && isTime(field)))
  return Object.fromEntries(Object.entries(said).filter(([field]) => !isOut(field)))
}

/** Who says so. */
const SOURCES: Readonly<Record<FactSource, string>> = {
  person: 'as a person said',
  model: 'as a model said',
  file: 'as its file says',
  name: 'by its name',
  sound: 'by its sound',
}

/** What is believed of an entry, with who says so. Undefined where there is nothing. */
function sourced(entry: LibraryEntry, field: Field): string | undefined {
  const { [field]: said } = wordsOf(entry)
  const from = sourceOf(entry, field)
  return said === undefined || from === undefined ? said : `${said}, ${SOURCES[from]}`
}

/** What is different, each with what it was. Something that nobody spoke of can have followed from the rest. */
function changesIn({ said: { tag = [], untag = [] }, before, after, whole }: Outcome): {
  readonly fields: readonly string[]
  readonly told: readonly string[]
} {
  const [was, is] = [wordsOf(before), wordsOf(after)]
  const fields = FIELDS.filter((field) => was[field] !== is[field])
  const tags = [
    ...tag
      .filter((each) => !before.tags.includes(each) && after.tags.includes(each))
      .map((each) => `${quoted(each)} put on`),
    ...untag
      .filter((each) => before.tags.includes(each) && !after.tags.includes(each))
      .map((each) => `${quoted(each)} taken off`),
  ]
  return {
    fields: [...fields, ...(tags.length === 0 ? [] : ['tags'])],
    told: [
      ...fields.map((field) => {
        const more = field === 'name' ? '. No file is renamed' : ''
        return `- ${field}: ${is[field] ?? 'none'} (before: ${sourced(before, field) ?? 'none that was known'})${more}`
      }),
      ...(tags.length === 0 ? [] : [`- tags: ${tags.join(', ')}`]),
      ...whole,
    ],
  }
}

/** What was said and was so before. */
function soBefore({ asked, said, before, after, still }: Outcome): string[] {
  const { tag = [], untag = [] } = said
  const other = [...otherIn(before, said), ...otherIn(after, said)]
  const tags = [
    ...tag.filter((each) => before.tags.includes(each)).map((each) => `${quoted(each)} is there`),
    ...untag.filter((each) => !before.tags.includes(each)).map((each) => `${quoted(each)} is not`),
  ]
  // It says of itself that it can be used, and is left out with what is wider.
  const isOut = (field: Field): boolean =>
    field === 'rejected' && asked.rejected === null && still.length > 0
  const same = [
    ...FIELDS.filter(
      (field) => asked[field] !== undefined && !other.includes(field) && !isOut(field),
    ).map((field) => `${field} (${sourced(before, field) ?? 'none'})`),
    ...(tags.length === 0 ? [] : [`tags (${tags.join(', ')})`]),
  ]
  return same.length === 0 ? [] : [`So already: ${listed(same)}.`]
}

/**
 * What a model said and does not count, with what the person had said. That
 * they said of something that it has no key is told by nobody, and neither is
 * who gave a name or a tag. So it is read off the entry afterwards: nothing but
 * the word of a person keeps that of a model from counting.
 */
function overruled({ asked, said, after, isWanted }: Outcome): {
  readonly fields: readonly string[]
  readonly told: readonly string[]
} {
  const { tag = [], untag = [] } = said
  const is = wordsOf(after)
  const other = otherIn(after, said)
  const isAsked = (field: Field): boolean => asked[field] !== undefined
  const tags = [
    ...tag
      .filter((each) => !after.tags.includes(each))
      .map((each) => `${quoted(each)} is no tag of it`),
    ...untag
      .filter((each) => after.tags.includes(each))
      .map((each) => `${quoted(each)} is a tag of it`),
  ]
  // Whoever said a tempo has said no beats, and where there are some they follow from it. That they
  // asked for it is told by itself.
  const isTold = (field: Field): boolean =>
    field === 'rejected'
      ? !isWanted
      : field !== 'beats' ||
        (isAsked(field) && (is.beats !== undefined || !other.includes('tempo')))
  return {
    fields: [...other.filter(isAsked), ...(tags.length === 0 ? [] : ['tags'])],
    told: [...other.filter(isTold).map((field) => clauseOf(field, is[field])), ...tags],
  }
}

/** Something that is believed, to stand after "that". */
function clauseOf(field: Field, said: string | undefined): string {
  if (field === 'loop') return said === 'yes' ? 'it goes round' : 'it is played once'
  if (field === 'rejected') {
    return said === NOT_REJECTED ? 'it is not rejected' : `it is rejected (${said})`
  }
  if (said === undefined) return `it has no ${field}`
  return field === 'beats' ? `it has ${counted(Number(said), 'beat')}` : `its ${field} is ${said}`
}

// --- What it is a part of ------------------------------------------------------------------------------

/** The instruments that a recording is a part of. */
async function wholesOf({ id }: LibraryEntry, library: ToolLibrary): Promise<LibraryInstrument[]> {
  const { hits } = await library.search({ type: 'instrument', limit: Infinity })
  return hits.flatMap(({ entry }) =>
    entry.type === 'instrument' && entry.zones.some(({ sound }) => sound === id) ? [entry] : [],
  )
}

/**
 * Files that are named by note make an instrument, whose id comes of those
 * notes. With another one it has another id, to which the library leads the one
 * before. That is kept with what was said, for every program that opens it.
 */
async function keepHeirs(was: readonly LibraryInstrument[], library: ToolLibrary): Promise<void> {
  for (const { id } of was) {
    const heir = library.get(id)
    if (heir && heir.id !== id) await library.correct(heir.id, { by: 'model', was: [id] })
  }
}

/** What a label has made of the instruments that a recording is a part of, which a piece can have by the ids of before. */
function wholeSaid(
  was: readonly LibraryInstrument[],
  is: readonly LibraryInstrument[],
  library: ToolLibrary,
): string[] {
  const gone = was.filter(({ id }) => !is.some((each) => each.id === id))
  const come = is.filter(({ id }) => !was.some((each) => each.id === id))
  if (gone.length + come.length === 0) return []
  const now = listed(come.map((each) => entryLine(library, each)))
  const before = listed(gone.map(({ id, name }) => `${id} ${quoted(name)}`))
  const isLed = gone.every(({ id }) => come.some((each) => each.id === library.get(id)?.id))
  const led =
    '. The id before leads to it, so a piece that was made with that one finds it, and what was said of that one holds for it'
  const next =
    now && before && (isLed ? led : '. A piece that was made with that one needs the new id')
  return [`- the instrument it is a part of: ${now || 'none'} (before: ${before || 'none'})${next}`]
}

// --- How it is fitted ---------------------------------------------------------------------------------

/** How a sound goes round in a piece of its own tempo. Undefined for one that is played once, or has no beat. */
function roundSaid(sound: LibrarySound): string | undefined {
  const loop = loopOf(sound)
  if (loop === undefined || loop === 'bed') return undefined
  const { beats, seconds } = loop
  const tempo = loop.tempo ?? (beats === undefined ? undefined : (beats * 60) / seconds)
  if (tempo === undefined) {
    return 'Nothing says its tempo, so a piece counts its beats: as many as bring it nearest to the tempo of the piece.'
  }
  const bpm = Math.round(tempo)
  const plan = planFit(loop, { bpm })
  return `In a piece at ${bpm} BPM: ${'refused' in plan ? plan.refused : plan.said}.`
}

/** Whether its beats are no whole bars of four, or it has no whole number of them. */
const isOddlyLong = ({ beats }: LibrarySound): boolean => (beats?.value ?? NaN) % 4 !== 0

/** How it is fitted to a piece, where that is another way than before, and what is still to be said for it. */
function fittedSaid({ asked, before, after }: Outcome): string[] {
  if (before.type !== 'sound' || after.type !== 'sound') return []
  const isTimed = typeof asked.tempo === 'number' || asked.beats !== undefined
  if (isTimed && asked.loop === undefined && loopOf(after) === undefined) {
    return [
      'It is played once, so no piece brings it to its tempo. If it goes round, say that as well, with "loop": true.',
    ]
  }
  const now = roundSaid(after)
  if (now === undefined || now === roundSaid(before)) return []
  return [now + ringsOnSaid(asked, before, after)]
}

/** What else can be so where only its tempo was said, or only its beats: the other follows from its length, and the end of that can be what rings on. */
function ringsOnSaid({ tempo, beats }: SaidOf, before: LibrarySound, after: LibrarySound): string {
  if (typeof tempo === 'number' && beats === undefined && isOddlyLong(after)) {
    return ' If it only rings on after its last beat, send "beats" as well, together with "tempo".'
  }
  const was = before.tempo?.value ?? NaN
  if (beats === undefined || tempo !== undefined || was === after.tempo?.value) return ''
  const share = (beats * 60) / was / before.heard.seconds
  return share > 0.5 && share < 1
    ? ` If ${wordsOf(before).tempo} is right all the same and it only rings on after its last beat, send "tempo" as well, together with "beats".`
    : ''
}

// --- The tool -------------------------------------------------------------------------------------------

async function label(
  { sound, person = false, ...asked }: Asked,
  host: ToolHost,
): Promise<ToolAnswer> {
  const { library } = host
  if (!library) return refused("There is no library of a person's own sounds here.")
  await library.refresh()
  if (namedFolders(library).length === 0) return refused(noFolders(host))
  const meant = await entryMeant(sound.trim(), { ...asked, person }, library, host)
  if (typeof meant === 'string') return refused(meant)
  const before = asked.rejected === undefined ? meant : await withKeptNo(meant, library, host)

  const { said, notes, wrong } = readLabel(asked, before)
  if (wrong.length > 0) {
    return refused(['Nothing was changed:', ...wrong.map((each) => `- ${each}`)].join('\n'))
  }
  if (Object.keys(said).length === 0) return refused(nothingSaid(before, library))

  const isNo = typeof said.rejected === 'string'
  const { isIt, playedIn, parts } = isNo ? await askedFor(before, host) : NOTHING_ASKED
  const isWanted = !person && isIt
  const counts = person ? said : withoutTheirs(said, before, isWanted)
  const isKept = Object.keys(counts).length > 0
  // Nothing but its note says where it belongs among others.
  const hasNote = counts.note !== undefined
  const was = hasNote ? await wholesOf(before, library) : []
  const by = person ? 'person' : 'model'
  const after = isKept ? await library.correct(before.id, { by, ...counts }) : before
  const { rejected } = counts
  // What is kept of it elsewhere is kept, or taken back, with it. A no of a model stands nowhere
  // where the person has said of it that it can be used, or has said the same no.
  const isOver = rejected !== null && !person && after?.rejected?.from !== 'model'
  const isBeside = rejected !== undefined && !isOver
  const inTheWay = isBeside ? await besideIt(before, { by, rejected }, parts, host) : []
  if (!after) {
    return refused(
      [
        `${before.id} is not in the library any more. What you said of it is kept, for when it is there again.`,
        ...inTheWay,
      ].join(' '),
    )
  }
  await keepHeirs(was, library)
  const whole = wholeSaid(was, hasNote ? await wholesOf(after, library) : [], library)
  const still =
    rejected === null
      ? await stillSaid(after, inTheWay, host, person)
      : isBeside
        ? leftInSaid(after, parts, inTheWay, person)
        : []
  const outcome = { asked, said, notes, before, after, whole, still, isWanted, playedIn }
  return outcomeSaid(outcome, library, {
    isKept,
    whose: person ? THEIRS : 'your word',
  })
}

/**
 * Has what is kept beside the library say the same as the label does, and
 * answers with what is in the way of that. The label is changed by then, so it
 * is only told.
 */
async function besideIt(
  entry: LibraryEntry,
  said: SaidOfUse,
  asked: readonly WhatIsOut[],
  host: ToolHost,
): Promise<readonly string[]> {
  try {
    await keepLabelled(entry, said, asked, host)
    return []
  } catch (error) {
    return [messageOf(error)]
  }
}

/** What they asked for by itself of something that is turned down, and how the person takes that back too. */
function leftInSaid(
  { id, rejected }: LibraryEntry,
  left: readonly WhatIsOut[],
  inTheWay: readonly string[],
  isPerson: boolean,
): readonly string[] {
  if (inTheWay.length > 0) return inTheWay.map((why) => notBesideSaid(why, left))
  if (left.length === 0) return []
  const call = JSON.stringify({ reject: [id], said: rejected?.value })
  return [
    `What they allowed of it is still offered: ${inARow(left)}.${isPerson ? ` keep_verdict ${call} rejects that too.` : ''}`,
  ]
}

/** That a no to an instrument is known by its id alone, which changes with what lies in its folder. And that it takes all of it. */
const notBesideSaid = (why: string, asked: readonly WhatIsOut[]): string =>
  asked.length > 0
    ? `It could not be kept beside the library that they asked for ${inARow(asked)}, so that is left out with it: ${why}`
    : `It could not be kept beside the library, so once the instrument has another recording it is offered again: ${why}`

/** Why it can be left out all the same. What could not be taken away counts still, or does again once somebody can read it. */
async function stillSaid(
  entry: LibraryEntry,
  inTheWay: readonly string[],
  host: ToolHost,
  isPerson: boolean,
): Promise<readonly string[]> {
  const its: Unit = { what: entry.type, id: entry.id }
  const rejected = await rejectedIn(host, [its])
  const isRead = rejected.all(entry).some((each) => isSame(each, its))
  return [
    ...rejected.unread,
    ...inTheWay.map((why) =>
      isRead ? why : untilReadSaid('It', why, '"rejected":null', rejected.unread),
    ),
    ...stillOutSaid(entry, rejected, isPerson),
  ]
}

function outcomeSaid(
  outcome: Outcome,
  library: ToolLibrary,
  { isKept, whose }: { readonly isKept: boolean; readonly whose: string },
): ToolAnswer {
  const changes = changesIn(outcome)
  const same = soBefore(outcome)
  const { fields, told } = overruled(outcome)
  const { still, isWanted, playedIn } = outcome
  const wanted = playedIn ? `${unitSaid(playedIn)}, which plays this one` : 'this one'
  const over = [
    ...(isWanted ? [`The person asked for ${wanted}, so it stays on offer.`] : []),
    ...(told.length === 0
      ? []
      : [`The person has said that ${listed(told)}, and their word stands over yours.`]),
  ]
  const theirs =
    over.length === 0
      ? []
      : [[...over, 'If they say otherwise now, send it again with "person": true.'].join(' ')]
  const how =
    whose === THEIRS || !isKept || over.length > 0
      ? []
      : [
          'If the person said so, send it again with "person": true. Nothing that you say later changes it then.',
        ]
  if (changes.told.length + same.length + still.length === 0) {
    return refused(['Nothing was changed.', ...theirs].join(' '))
  }
  const { id } = outcome.after
  return {
    text: [
      changes.told.length > 0
        ? `It is kept as ${whose}, and this is different now:`
        : `Nothing is different${isKept ? `, and it is kept as ${whose}` : ''}.`,
      ...changes.told,
      ...same,
      ...still,
      ...outcome.notes,
      ...theirs,
      ...how,
      `In the library it is${changes.told.length > 0 ? ' now' : ''} ${entryLine(library, outcome.after)}`,
      ...fittedSaid(outcome),
    ].join('\n'),
    data: { id, changed: [...changes.fields], overruled: [...fields] },
  }
}

function nothingSaid(entry: LibraryEntry, library: ToolLibrary): string {
  const fields = [
    ...['name', 'family'],
    ...(entry.type === 'instrument' ? [] : ['loop', 'tempo', 'beats', 'key', 'note']),
    ...['tags', 'untag', 'rejected'],
  ]
  return [
    `Nothing was said of it, so nothing was changed. What can be said is ${listed(fields.map(quoted), 'or')}.`,
    `In the library it is ${entryLine(library, entry)}`,
  ].join('\n')
}

export const labelSound: HeadlessTool = {
  name: 'label_sound',
  title: 'Say what a sound is',
  description: [
    "Says what one of the person's own sounds is, where the library has it wrong or does not know. From then on it is found, fitted to a piece and tuned by that. Its file is not changed.",
    '{"sound":"lib:cmvz2k5dq7xa","tempo":92,"key":"G minor"}',
    '{"sound":"Crumb Break 3","beats":8,"tags":["dusty"],"person":true}',
    'Say only what is certain, from the person, from the page of its makers or from what describe_sounds measured. What is left out stays as it is. null says that it has no tempo, no key or no note.',
    'What the person said stands over what you say, and what you say over what was heard. The answer tells what is different now.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      sound: {
        type: 'string',
        description: 'The one sound by its id or its name.',
      },
      name: { type: 'string', description: 'What to call it from now on. No file is renamed.' },
      family: {
        type: 'string',
        enum: [...Object.keys(SOUND_FAMILIES), DRUMS],
        description:
          'What it is. A "beat" is several drums that play together, a "stab" a chord that is struck once.',
      },
      loop: {
        type: 'boolean',
        description: 'Whether it goes round (true) or is played once (false).',
      },
      tempo: {
        type: ['number', 'null'],
        description: 'In BPM, 20 to 300. null when it has none.',
      },
      beats: {
        type: 'integer',
        description:
          'How many beats it holds. Its tempo follows from that and its length. Send both where it rings on after its last beat.',
      },
      key: {
        type: ['string', 'null'],
        description: 'Of several notes: "G minor", "Bb", "F# dorian". null when it has none.',
      },
      note: {
        type: ['string', 'null'],
        description:
          'Of a single one, with its octave: "A2", "F#3", C4 being the middle C. null when it has none.',
      },
      tags: {
        type: 'array',
        items: { type: 'string' },
        description: 'Words to find it by as well.',
      },
      untag: { type: 'array', items: { type: 'string' }, description: 'Tags to take off it.' },
      rejected: {
        type: ['string', 'null'],
        description:
          'Why it is not to be used again, in a few words, where the person turned it down or it cannot be used. A search leaves it out from then on. null when it can be.',
      },
      person: {
        type: 'boolean',
        description:
          'true when the person said it, and not you. Then nothing that you say of it later changes it.',
      },
    },
    required: ['sound'],
    additionalProperties: false,
  },
  reach: 'write',
  run: (args, host) => label(args as unknown as Asked, host),
}
