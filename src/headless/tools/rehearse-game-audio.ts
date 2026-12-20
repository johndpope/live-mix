// The tool that plays the sound of a game before there is a game. A bank goes
// in with a script of what the game does and when, and a sound file comes out
// with a picture and a report of what happened. The two are kept together as a
// version of the title of the bank. So the next call sends only what is
// different, and the bank is baked by its name.

import { type JsonObject, sameJson } from '../../core/json'
import { readBank } from '../../game/bank'
import { given, isMap } from '../../game/bank-reader'
import { type GameBank } from '../../game/types'
import { askedIn, isAsked, placesIn, unaskedIn } from '../game/asked'
import { changedBank } from '../game/change-bank'
import { clashesToMend } from '../game/clashes'
import { withFolderSaid } from '../game/line'
import { howMadeSaid } from '../game/make-things'
import { hashOf } from '../game/record'
import { rehearse, type RehearsalOrder } from '../game/rehearse'
import { readScript } from '../game/script'
import { partOf, readStretch } from '../game/stretch'
import { thingsOf } from '../game/things'
import { toMend } from '../game/to-mend'
import { pinned } from '../game/versions'
import { type Issue, stops } from '../issues'
import { mendLines } from '../report/mend-words'
import { listedShort } from '../report/say'
import { amount, counted, quoted } from '../say'
import { type ToolHost } from './host'
import { type Craft, makeWith, type Read } from './make'
import { playedInBank } from './played'
import { type CallRun, type HeadlessTool, refused, type ToolAnswer } from './tool'

/** How much of the way it is when it was played and measured. The rest goes by while it is drawn. */
const MEASURED = 0.97
/** How many things are named in a row. */
const NAMED = 12

const UNTITLED: Issue = {
  ...{ kind: 'wrong', path: 'title' },
  message: 'is missing, and the rehearsals of a game are kept under it, such as "Harbour town"',
}

// --- The document -----------------------------------------------------------------------------

/** Reads what is kept: a bank with the script that is played on it. */
async function readRehearsal(document: JsonObject, host: ToolHost): Promise<Read<RehearsalOrder>> {
  const { script, seconds, folder, stretch: part, ...others } = document
  const { value: bank, issues: inBank } = readBank(document.bank)
  const issues = withFolderSaid(inBank)
  // Not even a change could be made to what is none.
  if (!bank) return { thing: null, document: null, issues }

  // A change can give the bank another title, and what is kept goes by that one.
  const { title = '' } = bank
  const kept = { ...document, title }
  // Where something could not be read of it, what the script names is there all the same.
  const named = stops(issues) ? (document.bank as unknown as GameBank) : bank
  const { value: read, issues: inScript } = readScript({ script, seconds }, named)
  const spoken = read && !stops(issues) ? askedIn(read.calls, bank).lines : undefined
  const found = await thingsOf(withLines(bank, spoken), host, {
    folder: folder as string | undefined,
  })
  const { value: stretch, issues: ofIt } = readStretch(part, read?.seconds)
  const all = [
    ...(title === '' ? [UNTITLED] : []),
    ...[issues, found.issues, inScript, ofIt].flat(),
  ]
  if (!read || stops(all)) {
    // A change to a piece is made in what is kept, and the next one goes on from there, as in make_music.
    const left = pinned(document.bank as unknown as GameBank, found.changed)
    return { thing: null, document: { ...kept, bank: left }, issues: all }
  }

  const { things, missing } = found
  const { asked } = partOf(read, stretch, bank, things)
  return {
    thing: { bank, things, missing, script: read, stretch },
    document: {
      ...{ ...others, ...given({ script, seconds, folder }), title, bank: pinned(bank, things) },
      ...(stretch && { stretch: [stretch.from, stretch.to] }),
    },
    issues: all,
    // A file can be another one tomorrow under the same name, and only what is played is heard.
    recordings: things
      .filter((thing) => isAsked(asked, thing))
      .map(({ content }) => hashOf(content)),
  }
}

/**
 * A bank with only those of its lines that are said. Each line is a file, which
 * is read whole to be known, and a game has hundreds of them where a script says
 * three. What is wrong with a line itself is told in any case.
 */
const withLines = (bank: GameBank, spoken: ReadonlySet<string> = new Set()): GameBank =>
  bank.lines === undefined
    ? bank
    : {
        ...bank,
        lines: Object.fromEntries(
          Object.entries(bank.lines).filter(
            ([name, { file }]) => file === undefined || spoken.has(name),
          ),
        ),
      }

const REHEARSALS: Craft<RehearsalOrder> = {
  kind: 'rehearsal',
  field: 'bank',
  read: readRehearsal,
  change({ seconds, ...before }, { bank: change = {}, ...beside }) {
    const { bank, issues } = changedBank(before.bank, change)
    return {
      document: {
        ...before,
        // How long it lasts goes with what is done in it.
        ...(beside.script === undefined && seconds !== undefined && { seconds }),
        ...{ ...beside, bank },
      },
      issues,
    }
  },
  lacks({ bank }) {
    return isMap(bank) && bank.title !== undefined ? undefined : quoted('title')
  },
  /** One moment of a script is not meant to be as loud as another, or as all of it. */
  unlike({ stretch = null }, { stretch: its = null }) {
    if (sameJson(stretch, its)) return undefined
    const [from, to] = Array.isArray(stretch) ? stretch.map(Number) : []
    const heard = to === undefined ? 'all' : `the seconds ${amount(from)} to ${amount(to)}`
    return `is ${heard} of the script: a change shows beside a version of the same seconds`
  },
  /** What a change can name of the bank is in the report. A script is a list, and nothing in a list has a name. */
  holds({ script, stretch }) {
    const cues = Array.isArray(script) ? counted(script.length, 'cue') : 'none'
    const whole = stretch === undefined ? '' : ' "stretch": [0] has all of it heard again.'
    return `script: ${cues}. To change it, send all of it in "script" beside "from".${whole}`
  },
  beside: { script: '[…]', seconds: '…', stretch: '[…]', folder: '"…"' },
  outline({ bank, script, stretch, missing, things }) {
    const { asked } = partOf(script, stretch, bank, things)
    const places = placesIn(asked)
    const others = stretch ? [] : unaskedIn(asked, bank)
    const what = places.length === 0 ? 'nothing that is in the bank' : listedShort(places, NAMED)
    const heard = stretch
      ? `Of its ${amount(script.seconds)} s those from ${amount(stretch.from)} to ${amount(stretch.to)} are heard, and in them it`
      : `It lasts ${amount(script.seconds)} s, and`
    return [
      `${heard} asks for ${what}.`,
      ...places.flatMap((place) => {
        const why = missing.get(place)
        return why === undefined ? [] : [`- ${place}: It would not be heard. ${why}`]
      }),
      ...things
        .filter((thing) => isAsked(asked, thing))
        .flatMap(({ path, foretold = [] }) => foretold.map((said) => `- ${path}: ${said}`)),
      ...(others.length === 0 ? [] : [`never asked for: ${listedShort(others, NAMED)}`]),
    ].join('\n')
  },
  plays: ({ bank }) => (isMap(bank) ? playedInBank(bank) : []),
  /** What there is to put right in its bank, but for where a dial leaves a hole: that is only heard once it is made. */
  async before({ bank, things }, _document, host, { signal }) {
    const { clashes } = await clashesToMend(bank, things, host, { signal })
    const mends = await toMend(bank, things, { clashes })
    const [first, ...others] = mends
    if (!first) return { lines: [] }
    const its = others.length === 0 ? 'one thing is' : `${mends.length} things are`
    return { wrong: `${its} to be put right in its bank`, lines: mendLines(mends) }
  },
  async make(order, _document, host, run) {
    const { audio, report, picture, things } = await rehearse(order, host, run)
    run.onProgress(MEASURED, 'drawing')
    const took = things.made + things.there === 0 ? undefined : howMadeSaid(things)
    return { audio: [audio], report, picture: await picture(), took }
  },
}

/** A change is one to the bank, and what stands beside it takes the place of what stood there. */
async function rehearseNamed(
  { bank, change, script, seconds, folder, stretch, ...how }: JsonObject,
  host: ToolHost,
  run: CallRun,
): Promise<ToolAnswer> {
  const beside = given({ script, seconds, folder, stretch })
  const isBeside = Object.keys(beside).length > 0
  if (isBeside && [bank, change, how.from].every((each) => each === undefined)) {
    return refused(
      'A script is played on a bank. Send "bank" beside it, or in "from" the name of a rehearsal that has one.',
    )
  }
  const isChange = change !== undefined || (isBeside && bank === undefined)
  const args: JsonObject = {
    ...how,
    ...(bank !== undefined && { bank: { bank, ...beside } }),
    ...(isChange && { change: { bank: change ?? {}, ...beside } }),
  }
  return makeWith(REHEARSALS, args, host, run)
}

// --- The tool ---------------------------------------------------------------------------------

export const rehearseGameAudio: HeadlessTool = {
  name: 'rehearse_game_audio',
  title: 'Rehearse the sound of a game',
  description: [
    'Plays the sound of a game before there is a game. A bank is all of it in one document, by name, and a script says what the game does and when. Read music_guide under "make-game-audio" first. The least of a call:',
    '{"bank":{"title":"Harbour town","sounds":{"step":{"sound":"footstep-gravel"}}},"script":[{"at":0,"play":"step","every":0.5,"until":6}]}',
    'The answer is a WAV file and what happened in it: when music and layers changed, what played and what was dropped, and why, how far the rest was under each spoken line, and what is missing. Each is kept as a version of the title, and the next call is a change to the bank, another script, or both:',
    '{"from":"harbour-town@1","change":{"sounds":{"step":{"level":-3}}}}',
    'The guide has a bank under "game-bank" and "game-music", and a script and its report under "game-script".',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      bank: {
        type: 'object',
        description: 'A whole bank. The rehearsal is kept under its title.',
      },
      script: {
        type: 'array',
        items: { type: 'object' },
        description: 'What the game does, as a list of cues.',
      },
      seconds: {
        type: 'number',
        description: 'How long it lasts. A little longer than its last cue unless given.',
      },
      stretch: {
        type: 'array',
        items: { type: 'number' },
        description:
          'Only these seconds of the script are heard, as they are in the whole: [14, 18], or [14] for all after that. Changes keep to them until [0] has all of it heard again.',
      },
      folder: {
        type: 'string',
        description: 'Where the files of the lines are counted from, as /home/ada/voices.',
      },
      from: {
        type: 'string',
        description:
          'harbour-town@2, harbour-town for the newest, or harbour-town@draft for one that was not made.',
      },
      change: {
        type: 'object',
        description:
          'What is different in its bank, written as a bank is. null takes a thing away.',
      },
      check: {
        type: 'boolean',
        description: 'Tells what is wrong and what is asked for, and makes nothing.',
      },
      picture: {
        type: 'boolean',
        description: 'Shows its picture, which is always kept.',
      },
      stop: { type: 'boolean', description: 'Ends the making of the one in "from".' },
    },
    additionalProperties: false,
  },
  reach: 'open',
  run: (args, host, run) => rehearseNamed(args, host, run),
}
