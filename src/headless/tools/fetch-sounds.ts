// The tool that gets sounds from a link into a person's library: one sound, or
// an archive with a whole library in it. The host fetches it into a folder that
// has nothing else in it, and the library reads that. To whoever waits the two
// are one work, on one line from the first byte to the last sound.
//
// A link can be a key to the file, so nothing that is said here has it in it.
// The host keeps to that as well. What the system under it says when something
// goes wrong can have all of a link in it, and is looked through all the same.

import { canonicalJson, type JsonObject } from '../../core/json'
import { type LibraryEntry } from '../../library/types'
import { messageOf, quoted, sizeSaid, tailOf } from '../say'
import { type ToolHost } from './host'
import {
  type FetchedSounds,
  type FetchOrder,
  type FetchSounds,
  namedFolders,
  type ToolLibrary,
} from './library'
import { type HowFar, type Making } from './making'
import { type Rejected } from './rejected'
import { type NamedFolder, namingFolder } from './rejections-follow'
import { rejectedIn } from './rejections-kept'
import { farSaid, foundSaid, hasSounds, howFar, nextSaid, passedSaid, WAITS } from './say-added'
import { entryLine } from './say-entry'
import { pathSaid } from './say-folders'
import { toldOfRejected } from './say-rejected'
import { type HeadlessTool, refused, type ToolAnswer, type ToolRun } from './tool'

interface Asked {
  readonly link: string
  readonly name: string
  readonly library?: boolean
  readonly page?: string
  readonly credit?: string
  readonly stop?: boolean
}

/** How much of the way it is when all has come. The rest is the reading. */
const COME = 0.7
/** How many are named of what was left out of an archive. */
const LEFT = 5

/** The order as it is kept, without what was sent empty. */
function orderOf({ link, name, library = false, page = '', credit = '' }: Asked): FetchOrder {
  return {
    ...{ link: link.trim(), name: name.trim(), library },
    ...(page.trim() !== '' && { page: page.trim() }),
    ...(credit.trim() !== '' && { credit: credit.trim() }),
  }
}

// --- What of a link can be a key -----------------------------------------------------------------

/** An address of any kind, without the sign that ends a sentence behind it. */
const ADDRESS = /\b[a-z][a-z\d+.-]*:\/\/[^\s"'<>]*[^\s"'<>.,;:!?)]/gi
/** A link, as what stands before its host, the way to the file there, and what is asked with it. */
const PARTS = /^(?:[a-z][a-z\d+.-]*:\/\/)?(?:([^/?#]*)@)?[^/?#]*([^?#]*)(.*)$/is
/** What is between the pieces of these. */
const BETWEEN = /[/?&=#;,:@\s]+/
/** A word, a year or a tempo, as anybody writes one. A key does not look like that. */
const WORD = /^(?:[A-Za-z]?[a-z]{0,14}|[A-Z]{1,5}|\d{1,4}|\d{2,3}[Bb][Pp][Mm])$/
/** A shorter piece is in many words by chance. */
const SHORTEST = 4

/** The pieces of a part of a link that can be a key, as they are written and as they are read. */
function keysIn(part = ''): string[] {
  const read = part.replace(/%([\da-f]{2})/gi, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  )
  return [part, read]
    .flatMap((text) => text.split(BETWEEN))
    .filter((piece) => piece.length >= SHORTEST)
    .filter((piece) => !piece.split(/[-_.+ ]/).every((word) => WORD.test(word)))
}

/** What can be a key in who asks with a link and in what is asked with it, each of them as a whole as well. */
function secretsIn(link: string): string[] {
  const [, before = '', , asked = ''] = PARTS.exec(link) ?? []
  return [before, asked.slice(1)].flatMap((part) => [
    ...(part.length < SHORTEST ? [] : [part]),
    ...keysIn(part),
  ])
}

/** What is told to others of an order and has the link in it, or a key that is asked with it. */
function tellsLink({ link, name, page = '', credit = '' }: FetchOrder): string | undefined {
  const secrets = [...(link === '' ? [] : [link]), ...secretsIn(link)]
  const told = Object.entries({ name, page, credit })
  return told.find(([, text]) => secrets.some((secret) => text.includes(secret)))?.[0]
}

/** Takes the link out of what the system says. Gives nothing where a part of it would still be told. */
function hiding({
  link,
  name,
  page = '',
  credit = '',
}: FetchOrder): (said: string) => string | undefined {
  const [, , way] = PARTS.exec(link) ?? []
  // The way to a file can be that to its page, and what is written there is known to everybody.
  const known = [name, page, credit].join('\n')
  const keys = [...secretsIn(link), ...keysIn(way).filter((piece) => !known.includes(piece))]
  return (said) => {
    const text = said.replace(ADDRESS, (address) => (address === page ? address : 'the link'))
    return keys.some((key) => text.includes(key)) ? undefined : text
  }
}

// --- Fetching and reading ------------------------------------------------------------------------

/** What came, and what the library found in it, or why it did not take it. */
type Brought = { readonly got: FetchedSounds } & (NamedFolder | { readonly why: string })

async function bring(
  order: FetchOrder,
  hidden: (said: string) => string | undefined,
  { library, fetching, host }: Into & { readonly fetching: FetchSounds },
  { signal, onProgress }: Required<ToolRun>,
): Promise<Brought> {
  onProgress(0, 'it is asked for')
  const got = await fetching(order, {
    signal,
    onProgress: (done, said) => onProgress(COME * done, hidden(said) ?? 'it is being fetched'),
  })
  onProgress(COME, `all of it has come, and ${WAITS}`)
  try {
    const named = await namingFolder(host, () =>
      library.add(got.folder, {
        signal,
        onProgress(scan) {
          const [done, said] = howFar(scan)
          onProgress(COME + (1 - COME) * done, `all of it has come, and ${said}`)
        },
      }),
    )
    return { got, ...named }
  } catch (error) {
    // It is on the disk all the same, and whoever fetched it again would have it twice.
    return { got, why: messageOf(error) }
  }
}

/** What one is called while it is on its way. */
const whileFetched = (name: string): string => `fetching ${name}`

/** Ends what is on its way under a name, from whatever link. Why one had failed can have its link in it, so that is not told. */
function stopped(name: string, making: Making): ToolAnswer {
  const its = whileFetched(name)
  const failed = making.failedAs(its) !== undefined
  // It can have come since the last call waited for it, and then it is there.
  if (making.has(its) && !making.isGoingOn(its) && !failed) {
    return {
      text: `The fetching of ${quoted(name)} is over already, so there is nothing to stop. The same without "stop" answers with what came of it.`,
    }
  }
  const how = failed
    ? 'had failed already, and nothing of it is kept.'
    : 'was ended, and nothing of it is kept unless all of it had come.'
  return making.stop(its)
    ? { text: `The fetching of ${quoted(name)} ${how}` }
    : refused(`Nothing is being fetched under the name ${quoted(name)}.`)
}

async function fetchIt(asked: Asked, host: ToolHost, run: ToolRun): Promise<ToolAnswer> {
  const { library, fetchSounds: fetching, making } = host
  if (!library) return refused("There is no library of a person's own sounds here to fetch into.")
  if (!fetching) {
    return refused(
      'Nothing can be fetched here. Have the person save it on this computer, and name the folder it lies in to add_sounds.',
    )
  }
  const order = orderOf(asked)
  const { name } = order
  if (name === '') {
    return refused('"name" is empty. It is what the library calls it, such as "Umbrella Rain".')
  }
  const telling = tellsLink(order)
  if (telling !== undefined) {
    return refused(
      `"${telling}" has the link in it, or a part of that which can be a key to the file, and what stands there is kept and told to others. Write it without that.`,
    )
  }

  if (asked.stop) return stopped(name, making)

  await library.refresh()
  const hidden = hiding(order)
  try {
    const outcome = await making.order(
      {
        name: whileFetched(name),
        content: JSON.stringify(canonicalJson({ ...order })),
        make: (its) => bring(order, hidden, { library, fetching, host }, its),
      },
      run,
    )
    return 'made' in outcome
      ? await broughtSaid(order, outcome.made, { library, host }, hidden)
      : notYet(order, outcome.howFar, library)
  } catch (error) {
    if (run.signal?.aborted) throw error
    return notFetched(order, library, hidden(messageOf(error)))
  }
}

// --- What is said ---------------------------------------------------------------------------------

/** Where it came to: the library of this host. */
interface Into {
  readonly library: ToolLibrary
  readonly host: ToolHost
}

const broughtSaid = async (
  order: FetchOrder,
  brought: Brought,
  into: Into,
  hidden: (said: string) => string | undefined,
): Promise<ToolAnswer> => {
  const { got } = brought
  if ('why' in brought) return notTaken(got, brought.why)
  return got.file === undefined
    ? wholeSaid(order, got, brought, await rejectedIn(into.host), hidden)
    : oneSaid({ ...got, file: got.file }, brought, into)
}

const creditSaid = (credit: string | undefined): string[] =>
  credit === undefined
    ? []
    : [
        `Its makers want this said wherever it is heard: ${JSON.stringify(credit)}. The report of whatever is made with it repeats that.`,
      ]

/**
 * One sound: what it is called by, what was heard of it, and where it is kept.
 * It can be out before anybody heard it, with the folder it was put into or
 * with a series, and that comes right after what it is.
 */
async function oneSaid(
  { folder, file, bytes }: FetchedSounds & { readonly file: string },
  { found, unkept }: NamedFolder,
  { library, host }: Into,
): Promise<ToolAnswer> {
  const entry = await entryAt(library, found.folder, file.slice(folder.length + 1))
  if (!entry) {
    return refused(
      [
        `It was fetched and lies at ${pathSaid(file)}, but the library passed it over, so it cannot be played.`,
        ...passedSaid(found),
        ...unkept,
      ].join('\n'),
    )
  }
  const { id, name, places } = entry
  const rejected = await rejectedIn(host)
  const out = await toldOfRejected({ id, name, entry }, rejected, host)
  const text = [
    places.length > 1
      ? 'It was fetched, but the library had the same sound already, under this name:'
      : 'It was fetched, and is in the library:',
    entryLine(library, entry),
    ...out.map((each) => `- ${each}`),
    `It is kept at ${pathSaid(file)}, takes ${sizeSaid(bytes)} and stays on this computer.`,
    // As the library keeps it: that is what a report repeats.
    ...creditSaid(library.credit(id)),
    `A part of a piece plays it with ${JSON.stringify({ sound: id })}. describe_sounds has all that is known of it, and label_sound puts right what is wrong of that.`,
    // What cannot be read is told once.
    ...(rejected.unread.length > 0 ? [] : unkept),
  ].join('\n')
  return {
    text: [...rejected.unread, text].join('\n\n'),
    data: { id, folder, file, bytes },
  }
}

/** What lies at a place under a folder that was named. */
async function entryAt(
  library: ToolLibrary,
  root: string,
  path: string,
): Promise<LibraryEntry | undefined> {
  const folder = namedFolders(library).find((each) => each.path === root)?.id
  // Windows has other signs between the folders, and an old Mac writes an accent beside its letter.
  const written = path.replaceAll('\\', '/').normalize('NFC')
  const { hits } = await library.search({ within: { folder }, limit: Infinity })
  return hits.find(({ entry }) =>
    entry.places.some(
      (place) => place.folder === folder && place.path.normalize('NFC') === written,
    ),
  )?.entry
}

/** A library: what is said of any folder that is added, with what was left out of the archive. */
function wholeSaid(
  { credit }: FetchOrder,
  { bytes, left }: FetchedSounds,
  { found, unkept }: NamedFolder,
  rejected: Rejected,
  hidden: (said: string) => string | undefined,
): ToolAnswer {
  const told = left.slice(0, LEFT).flatMap((each) => hidden(each) ?? [])
  return {
    text: [
      ...foundSaid(found, rejected),
      ...(left.length === 0
        ? []
        : [
            `Left out of the archive, ${left.length} in all:`,
            ...told.map((each) => `- ${each}`),
            ...tailOf(left.length - told.length),
          ]),
      `The archive was ${sizeSaid(bytes)}, and what was in it stays on this computer.`,
      ...creditSaid(credit),
      ...unkept,
      ...(hasSounds(found) ? [nextSaid(found.folder)] : []),
    ].join('\n'),
    data: { ...found, bytes } as unknown as JsonObject,
  }
}

const notYet = (
  { name }: FetchOrder,
  { done, said }: HowFar,
  library: ToolLibrary,
): ToolAnswer => ({
  text: [
    `${quoted(name)} is not in the library yet: ${farSaid(said, library)}`,
    'It goes on by itself. To hear what came of it, call fetch_sounds again with exactly what you sent, also when the link does not work any more: that waits for the rest and fetches nothing twice. The same with "stop": true ends it.',
  ].join('\n'),
  data: { fetching: name, done },
})

const notTaken = ({ folder, file = folder }: FetchedSounds, why: string): ToolAnswer =>
  refused(
    `It was fetched and lies at ${pathSaid(file)}, but it is not in the library. ${why} Do not fetch it again: add_sounds with ${JSON.stringify({ folder })} takes it in.`,
  )

/** Why nothing was fetched, and what would work. */
function notFetched(
  { library: isLibrary }: FetchOrder,
  library: ToolLibrary,
  said = 'It was not fetched. What the system says of it has a part of the link in it, and that is told to nobody.',
): ToolAnswer {
  const why = said.replace(/\.?$/, '.')
  // It was fetched before, and the host does not do that twice.
  const there = namedFolders(library).find(({ path }) => why.includes(`${path}. `))
  if (there) return refused(`${why} It is in the library. ${nextSaid(there.path)}`)
  const isOther = isLibrary ? /\bno archive\b/.test(why) : /\ban archive\b/.test(why)
  const instead = isLibrary
    ? 'If it is one sound, send the same again without "library".'
    : 'Send the same again with "library": true to have what is in it.'
  return refused(
    [
      why,
      'Nothing was added to the library.',
      isOther
        ? instead
        : 'add_sounds takes a folder that is on this computer, such as one that the person has saved it in.',
    ].join(' '),
  )
}

// --- The tool --------------------------------------------------------------------------------------

export const fetchSounds: HeadlessTool = {
  name: 'fetch_sounds',
  title: 'Fetch sounds from a link',
  description: [
    "Gets what a link leads to into the person's library: one sound, or an archive with a whole library in it. The link is one that you hold, such as a download of a service that the person is signed in to, or of a library that its makers give away.",
    '{"link":"https://files.example/download/rain.wav","name":"Umbrella Rain"}',
    '{"link":"https://makers.example/kettle-choir.zip","name":"Kettle Choir","library":true,"page":"https://makers.example/kettle-choir","credit":"Kettle Choir by its makers, CC BY 4.0"}',
    'Ask the person first where it costs money or credits, where it is large, and where it is not clear that the sounds may be used in what is made here. This computer asks the host of the link and whichever it is sent on to, and the link is kept nowhere. What is fetched stays on this computer.',
    'A sound is answered with its id and what was heard of it, and a library as add_sounds answers a folder.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      link: {
        type: 'string',
        description:
          'The link to the file itself, which begins with https://. One that was made for you often works for a few minutes only, so fetch with it at once.',
      },
      name: {
        type: 'string',
        description: 'What the library is to call it: "Umbrella Rain".',
      },
      library: {
        type: 'boolean',
        description:
          'It is an archive with many sounds in it, such as a .zip, a .7z or a .tar.gz, and gets a folder of its own. Without this it is one sound.',
      },
      page: {
        type: 'string',
        description:
          'The page on which its makers publish it, for everybody to read. Never the link to the file.',
      },
      credit: {
        type: 'string',
        description:
          'What its makers want said wherever it is heard, word for word as they ask it, in 500 letters at most. The report of whatever is made with it repeats that.',
      },
      stop: {
        type: 'boolean',
        description: 'Ends the fetching of the one with this "name". Send the rest as you sent it.',
      },
    },
    required: ['link', 'name'],
    additionalProperties: false,
  },
  reach: 'reach',
  run: (args, host, run) => fetchIt(args as unknown as Asked, host, run),
}
