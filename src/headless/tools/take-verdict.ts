// What a call of `keep_verdict` comes to for one thing that was heard: the
// labels that its words and numbers are, what is kept beside them, what there
// is to say of it, and what is wrong. A piece is spoken of by the codes of its
// report, a reel is answered by the numbers of its places, and a trial by
// those of its sounds. Nothing is kept here.

import {
  type Answered,
  answersIn,
  blindAnswers,
  blindLabels,
  choicesIn,
  numbersSaid,
  placeLabels,
} from '../listening/answers'
import {
  type ReelDocument,
  type ReelRecord,
  readReel,
  readTrial,
  reelRecord,
} from '../listening/kept'
import { labelsOf, saidBothWays, type Subject, subjectOf } from '../listening/labels'
import {
  type BlindAnswer,
  isUnseen,
  type KeptVerdict,
  type Label,
  reportSaid,
  type Verdict,
  verdictsOn,
} from '../listening/verdicts'
import { type Report } from '../report'
import { changeTo } from './make'
import { asTold } from './profiles'
import { recordOf, type Records } from './records'
import {
  asideLines,
  choiceLines,
  labelLines,
  truthLines,
  unknownLines,
  unlabelledLine,
} from './say-verdict'
import { type KeptWork, MAKERS, type Works } from './works'

/** What a person said of what they heard, with nothing in it that is empty. */
export interface Said {
  /** Their own words, as they were said. */
  readonly said?: string
  readonly liked: readonly string[]
  readonly wrong: readonly string[]
  readonly fine: readonly string[]
  readonly yes: readonly number[]
  readonly no: readonly number[]
  /** What they never want again. It is told of elsewhere, and is not to be liked as well. */
  readonly reject: readonly string[]
}

/** A version of something that was made here, by the name a person heard it under. */
export interface Heard {
  readonly work: KeptWork
  /** With the number of the variation, where they said which. */
  readonly name: string
}

/** What a verdict is read beside. */
export interface Around {
  readonly works: Works
  readonly records: Records
  /** All that was said before. */
  readonly before: readonly KeptVerdict[]
}

export interface Taken {
  /** What the verdict has of its own, beside what every one of them has. */
  readonly its: Omit<Verdict, 'form' | 'of' | 'kind' | 'title' | 'when' | 'turn' | 'said'>
  /** What it was cut from, where that is something else. */
  readonly cutFrom?: { readonly name: string; readonly isHere: boolean }
  readonly lines: readonly string[]
  readonly wrong: readonly string[]
}

export function takenOf(heard: Heard, said: Said, around: Around): Promise<Taken> {
  const { kind } = heard.work
  if (kind === 'reel') return ofReel(heard, said, around)
  return kind === 'trial' ? Promise.resolve(ofTrial(heard, said)) : ofPiece(heard, said, around)
}

/** What it comes to where a person changed a document so that nothing can be answered in it. */
const unreadable = (work: string, wrong: string): Taken => ({
  ...{ its: { work, labels: [] }, lines: [], wrong: [wrong] },
})

const digestIn = (work: KeptWork): string => recordOf(work).slice(work.name.length + 1)

const likedIn = (liked: readonly string[]): Pick<Verdict, 'liked'> =>
  liked.length > 0 ? { liked } : {}

const hasNumbers = ({ yes, no }: Said): boolean => yes.length + no.length > 0

/** Something with the report that was told of it. The one it is kept with is another where it is read beside recordings. */
const withTold = async (work: KeptWork, records: Records): Promise<KeptWork> => ({
  ...work,
  report: await asTold(work, { records }),
})

// --- A piece ---------------------------------------------------------------------------------------

async function ofPiece(heard: Heard, said: Said, { records }: Around): Promise<Taken> {
  const { name } = heard
  const work = await withTold(heard.work, records)
  const { labels, wrong } = labelsOf(said, subjectOf(work.report))
  const [, what] = MAKERS[work.kind]
  const codes = codesIn(work.report)
  return {
    its: { ...(await besideOf(work, records)), ...likedIn(said.liked), labels },
    lines: [
      ...(labels.length === 0 && said.said !== undefined ? [unlabelledLine(codes)] : []),
      ...labelLines(labels, codes),
      ...changeLines(labels, work),
    ],
    wrong: [
      ...(hasNumbers(said)
        ? [
            `"yes" and "no" answer the places of a reel, and ${name} is ${what}. What was wrong with it goes to "wrong", and a code that was not to "fine".`,
          ]
        : []),
      ...wrong,
      ...saidBothWays(labels),
    ],
  }
}

/** What a report says, by its codes. */
const codesIn = ({ problems, remarks }: Report): string[] => [
  ...new Set([...problems, ...remarks].map(({ code }) => code)),
]

/** What is kept of the work that the labels are of: which one it is, and what its report said. */
async function besideOf(
  work: KeptWork,
  records: Records,
): Promise<Pick<Verdict, 'work' | 'digest' | 'report'>> {
  // What it was read beside is worth less than the words, and is left out where nobody can say it.
  const { profile } = (await records.get('beside', recordOf(work)).catch(() => undefined)) ?? {}
  return {
    ...{ work: work.name, digest: digestIn(work) },
    report: reportSaid(work.report, {
      liveMix: work.liveMix,
      profile: typeof profile === 'string' ? profile : undefined,
    }),
  }
}

/** How a change that answers them is sent, where something was wrong. */
const changeLines = (labels: readonly Label[], { kind, name }: KeptWork): string[] =>
  labels.some(({ heard, aside }) => heard && !aside)
    ? [`A change that answers what is wrong goes to ${MAKERS[kind][0]}: ${changeTo(name)}`]
    : []

// --- A reel ----------------------------------------------------------------------------------------

/** What was said of a reel, held against what it asks and what the piece's report says. */
interface OfReel {
  readonly reel: ReelDocument
  /** Absent where it is not here any more. */
  readonly piece?: KeptWork
  readonly subject: Subject
  readonly answered: Answered
  /** What their words come to, as if they were said of the piece. */
  readonly words: readonly Label[]
}

async function ofReel({ work, name }: Heard, said: Said, around: Around): Promise<Taken> {
  const reel = readReel(work)
  if (!reel) {
    return unreadable(
      work.name,
      `What ${name} asks cannot be read any more: its document was changed. make_reel makes another.`,
    )
  }
  const { works, records, before } = around
  const found = await works.open(reel.of)
  const piece = 'work' in found ? await withTold(found.work, records) : undefined
  const subject = piece ? subjectOf(piece.report) : askedAbout(reel)
  const { answered, wrong } = answersIn(name, reel.places, said)
  const { labels: words, wrong: unread } = labelsOf(said, subject)
  const its = { reel, piece, subject, answered, words }
  const { labels, blind, lines } = reel.blind
    ? ofBlind(its, await reelRecord(records, work).catch(() => undefined), wasTold(work, before))
    : ofPlain(its)
  return {
    its: {
      ...(piece ? await besideOf(piece, records) : { work: reel.of }),
      ...{ ...likedIn(said.liked), labels, ...(blind && { blind }) },
    },
    cutFrom: { name: reel.of, isHere: piece !== undefined },
    lines: [...lines, ...(piece ? changeLines(labels, piece) : [])],
    wrong: [...wrong, ...unread, ...saidBothWays(reel.blind ? words : labels)],
  }
}

/** What the places of a reel ask about, which is all that is known of a report that is gone. */
const askedAbout = ({ places }: ReelDocument): Subject => ({
  claims: places.flatMap(({ code, at }) =>
    code === undefined ? [] : [{ code, of: [], within: [], at: at ? [at] : [], told: true }],
  ),
  ...{ parts: [], sections: [] },
})

type FromReel = Pick<Taken, 'lines'> & Pick<Verdict, 'labels' | 'blind'>

function ofPlain({ reel: { places }, piece, subject, answered, words }: OfReel): FromReel {
  // Whether a report that is gone said something no place asks about is not known.
  const spoken = piece
    ? words
    : words.map((label) =>
        label.told || isUnseen(label) ? label : { ...label, aside: true as const },
      )
  const labels = [...spoken, ...placeLabels(places, answered, subject.claims)]
  return {
    labels,
    lines: [
      ...(answered.size > 0
        ? []
        : [
            `None of its places has an answer in that. It has ${numbersSaid(places)}: those they said yes to go to "yes", and the others to "no".`,
          ]),
      ...labelLines(labels, piece && codesIn(piece.report)),
      ...unknownLines(labels),
    ],
  }
}

/** Whether a person was told before what the places of a blind reel were. */
const wasTold = (reel: KeptWork, before: readonly KeptVerdict[]): boolean =>
  verdictsOn(reel, before).some(({ blind = [] }) => blind.some(({ truth }) => truth !== undefined))

function ofBlind(
  { reel, piece, subject, answered, words }: OfReel,
  record: ReelRecord | undefined,
  isLate: boolean,
): FromReel {
  const { truth } = record ?? {}
  const blind = blindAnswers(answered, truth ?? [], isLate)
  const labels = blindLabels(words, blind, subject.claims)
  return {
    ...{ labels, blind },
    lines: [
      ...placesLines(reel, record, blind, { isLate, of: piece?.name }),
      ...labelLines(labels, piece && codesIn(piece.report)),
      ...asideLines(labels, piece?.name),
    ],
  }
}

/** What there is to say of the places of a blind reel. What they were is told once there are answers. */
function placesLines(
  { places }: ReelDocument,
  record: ReelRecord | undefined,
  answers: readonly BlindAnswer[],
  { isLate, of }: { readonly isLate: boolean; readonly of: string | undefined },
): string[] {
  if (!record?.truth) {
    return ['What each place was is not known here any more, so no answer to it counts.']
  }
  if (answers.length > 0) return truthLines(record, answers, { isLate, of })
  if (isLate) return []
  return [
    `What each place was is told once their answers are in "yes" and "no": ask for all of ${numbersSaid(places)} at once.`,
  ]
}

// --- A trial ---------------------------------------------------------------------------------------

function ofTrial({ work, name }: Heard, said: Said): Taken {
  const trial = readTrial(work)
  if (!trial) {
    return unreadable(
      work.name,
      `What was tried in ${name} cannot be read any more: its document was changed. try_sounds makes another.`,
    )
  }
  const { sounds, other, wrong } = choicesIn(name, trial, said)
  const has = numbersSaid(trial.sounds)
  const how = 'What they liked goes to "liked" by its number, and what they did not to "wrong".'
  const named = [...sounds, ...other.liked, ...other.wrong, ...said.reject]
  return {
    its: {
      ...{ work: work.name, digest: digestIn(work), ...likedIn(other.liked) },
      labels: other.wrong.map((words) => ({ words, heard: true, told: false })),
      chosen: { as: trial.as, sounds },
    },
    lines:
      named.length === 0
        ? [`None of its sounds was chosen in that. It has ${has}. ${how}`]
        : choiceLines(trial.as, sounds, { ...other, has, isRejected: said.reject.length > 0 }),
    wrong: [
      ...(hasNumbers(said)
        ? [
            `"yes" and "no" answer the places of a reel, and ${name} is a trial. It has ${has}. ${how}`,
          ]
        : []),
      ...(said.fine.length > 0
        ? [`"fine" takes codes of a report, and in a trial there are none to answer. ${how}`]
        : []),
      ...wrong,
    ],
  }
}
