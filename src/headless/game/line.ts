// A spoken line of a bank. People record one with silence at both ends and at
// a level of its own, and in a game that silence is a pause nobody meant. So
// it is cut away here, and how far the line is to be turned up is measured.
// Where the words are and how loud a line is meant to be is the game's own
// rule, which it goes by where no bake did this.

import { type PlanarAudio } from '../../core/render/encode'
import { gainOf, type Recorded, wordsOf } from '../../game/read-line'
import { type BankLine } from '../../game/types'
import { soundId } from '../../library/entry'
import { inside } from '../fields'
import { type Issue } from '../issues'
import { type ToolHost } from '../tools/host'
import { blindReelIn, whyUnmeasured } from '../tools/unmeasured'
import { forGame } from './source'
import { asFiles, inDb, type MadeThing, type Thing } from './thing'

/** How much silence stays at each end, in seconds. */
const SILENCE_SEC = 0.03
/** What is silence: how far it is under the loudest moment of the line, in dB, and in stretches of how long. */
const SILENT_DB = 60
const STRETCH_SEC = 0.01

/** A line, or why it cannot be had. */
export type FoundLine = { readonly thing: Thing } | { readonly missing: string }

/** Finds the recording of a line. Its place is counted from `folder`, where that is given and it is not a whole one. */
export async function lineThing(
  name: string,
  { file }: BankLine & Required<Pick<BankLine, 'file'>>,
  host: ToolHost,
  folder?: string,
): Promise<FoundLine> {
  // No other whole place can be written in a bank.
  const isWhole = folder === undefined || file.startsWith('~/')
  const place = isWhole ? file : `${folder.replace(/[\\/]+$/, '')}/${file}`
  const { openFile } = host
  if (!openFile) return { missing: 'No files are read here.' }
  const missing = whyUnmeasured(await blindReelIn(place, host))
  if (missing !== undefined) return { missing }
  let recorded: PlanarAudio
  try {
    recorded = await openFile(place)
  } catch (error) {
    const said = error instanceof Error ? error.message : String(error)
    return { missing: said.replace(BY_ITS_PLACE, HOW_SENT) }
  }
  return {
    thing: {
      ...{ path: inside('lines', name), kind: 'line', names: [name], goesOn: false, uses: [] },
      content: { line: soundId(recorded.channels, recorded.sampleRate) },
      // It is read once more: a game can have more lines than are to be held at once.
      make: async () => {
        const audio = forGame(spokenIn(await openFile(place)), false)
        const levelDb = inDb(gainOf(heardAs(audio)))
        return {
          sounds: [{ audio, round: false, end: '' }],
          baked: turnedUp(levelDb),
          said: [],
        }
      },
    },
  }
}

/** What a bank has of a line. Made here, it holds on to no more than the level. */
const turnedUp =
  (levelDb: number): MadeThing['baked'] =>
  (files) => ({ ...asFiles(files), levelDb })

/**
 * The issues of a bank, with how a line is sent whose place it cannot have in
 * it. A bank goes to whoever plays the game, so it names nothing outside of its
 * own folder, and whoever sends one knows the whole place of a recording.
 */
export const withFolderSaid = (issues: readonly Issue[]): Issue[] =>
  issues.map((issue) =>
    issue.kind === 'wrong' && /^lines\b.*\.file$/.test(issue.path)
      ? { ...issue, message: `${issue.message}. ${HOW_SENT}` }
      : issue,
  )

const HOW_SENT =
  'Send the whole path of the folder that it is in as "folder", beside the bank, and have its place from there in the bank'
/** What whoever reads a file says of a place that is not a whole one. In a bank that would be refused. */
const BY_ITS_PLACE = 'Name it by its whole path'

const heardAs = ({ channels, sampleRate }: PlanarAudio): Recorded => ({
  ...{ length: channels[0].length, sampleRate, duration: channels[0].length / sampleRate },
  ...{ numberOfChannels: channels.length, getChannelData: (channel) => channels[channel] },
})

/** What is said in a recording, with no more than a little silence before it and after. */
function spokenIn({ channels, sampleRate }: PlanarAudio): PlanarAudio {
  const { from, seconds } = wordsOf(heardAs({ channels, sampleRate }))
  const first = Math.round(from * sampleRate)
  const words = channels.map((each) =>
    each.subarray(first, first + Math.round(seconds * sampleRate)),
  )
  const stretch = Math.max(1, Math.round(STRETCH_SEC * sampleRate))
  const peaks = new Float32Array(Math.ceil(words[0].length / stretch))
  for (const each of words) {
    for (let i = 0; i < each.length; i += 1) {
      const at = Math.floor(i / stretch)
      peaks[at] = Math.max(peaks[at], Math.abs(each[i]))
    }
  }
  const least = peaks.reduce((most, peak) => Math.max(most, peak), 0) * 10 ** (-SILENT_DB / 20)
  const starts = peaks.findIndex((peak) => peak > least)
  if (starts < 0) return { channels: words, sampleRate }
  let ends = peaks.length
  while (peaks[ends - 1] <= least) ends -= 1
  const beside = Math.round(SILENCE_SEC * sampleRate)
  const begin = Math.max(0, starts * stretch - beside)
  return {
    channels: words.map((each) => each.subarray(begin, ends * stretch + beside)),
    sampleRate,
  }
}
