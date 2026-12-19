// The document beside the sound of a version, and that of a draft: what it was
// made from and all that was said of it, as JSON for a person to read. A person
// may also have changed it. So what is wrong with one is said in a sentence,
// and it is used only when it is whole.

import { isJsonObject } from '../../core/json'
import { type Report } from '../../headless/report/types'
import { KINDS } from '../../headless/tools/memory-works'
import { type Draft, type Work } from '../../headless/tools/works'
import { contentOf, DOCUMENT_MB } from './files'

/** The form the documents are in. A later one may mean something else by the same words. */
const FORMAT = 1

/** What a document says of a version. */
export interface Version extends Work {
  /** How many sounds it has. One of them can be deleted, and then this still counts it. */
  readonly variations: number
}

type DraftFields = Omit<Draft, 'name'>

/** What is said of a thing beside what it is. */
export interface Circumstances {
  /** The version of live-mix that made it. */
  readonly liveMix: string
  readonly name: string
  readonly made: Date
}

/** The text of a document, with what a person looks for first at its top. */
export function documentText(of: Version | DraftFields, where: Circumstances): string {
  const { kind, title, document, from, against, ...its }: Partial<Version> & DraftFields = of
  const { liveMix = where.liveMix, variations, recordings, report } = its
  const fields = {
    ...{ format: FORMAT, liveMix, kind, name: where.name, from, against },
    ...{ made: where.made.toISOString(), title, variations, recordings, document, report },
  }
  const text = `${JSON.stringify(fields, null, 2)}\n`
  const mb = Math.ceil(Buffer.byteLength(text) / 2 ** 20)
  if (mb > DOCUMENT_MB) {
    throw new Error(
      `"${where.name}" cannot be kept: its document takes ${mb} MB, and ${DOCUMENT_MB} is the most. Leave out what it can do without.`,
    )
  }
  return text
}

type Fields = Readonly<Record<string, unknown>>

/** Reads the document of a version, or says what is wrong with it. */
export async function readVersion(path: string): Promise<Version | string> {
  const fields = await fieldsIn(path)
  if (typeof fields === 'string') return fields
  const { liveMix, variations, recordings, report } = fields
  const lacks = lackOf(fields, {
    variations: Number.isInteger(variations) && Number(variations) >= 0,
    report: isReport(report),
  })
  if (lacks !== undefined) return `"${path}" ${lacks}`
  return {
    ...{ ...draftOf(fields), ...originOf(fields) },
    ...{ variations: variations as number, report: report as Report },
    ...(typeof liveMix === 'string' ? { liveMix } : {}),
    ...(isTexts(recordings) ? { recordings } : {}),
  }
}

/** The figures of a whole sound that every report has. One that nobody can tell is null. */
const FIGURES = [
  'seconds',
  'sampleRate',
  'channels',
  'loudness',
  'loudest',
  'peak',
  'range',
  'width',
]

/** Whether something has what every report has, whichever version of live-mix wrote it. */
function isReport(value: unknown): boolean {
  if (!isJsonObject(value) || !isJsonObject(value.whole)) return false
  const { problems, remarks, whole } = value
  const areSaid = (list: unknown): boolean =>
    Array.isArray(list) &&
    list.every((each) => isJsonObject(each) && [each.code, each.said].every(isText))
  return (
    [problems, remarks].every(areSaid) &&
    FIGURES.every((figure) => whole[figure] === null || typeof whole[figure] === 'number') &&
    [whole.balance, whole.silence].every((each) => Array.isArray(each))
  )
}

const isText = (value: unknown): value is string => typeof value === 'string'

const isTexts = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every(isText)

/** Reads the document of a draft, or says what is wrong with it. */
export async function readDraft(path: string): Promise<DraftFields | string> {
  const fields = await fieldsIn(path)
  if (typeof fields === 'string') return fields
  const lacks = lackOf(fields)
  if (lacks !== undefined) return `"${path}" ${lacks}`
  const { against } = fields
  return {
    ...{ ...draftOf(fields), ...originOf(fields) },
    ...(typeof against === 'string' ? { against } : {}),
  }
}

/** What a list has of a document: what it is of, when it was kept, and how long its sound is. */
export interface ListedDocument extends DraftFields {
  /** In milliseconds since 1970. 0 where it does not say it. */
  readonly made: number
  readonly seconds?: number
}

/** Reads what a list has of a document. Nothing for one that cannot be read. */
export async function readListed(path: string): Promise<ListedDocument | undefined> {
  const fields = await fieldsIn(path)
  if (typeof fields === 'string' || lackOf(fields) !== undefined) return undefined
  const { whole } = (fields.report ?? {}) as Partial<Report>
  return {
    ...{ ...draftOf(fields), made: Date.parse(String(fields.made)) || 0 },
    ...(whole && { seconds: whole.seconds }),
  }
}

/**
 * Whether a document stops before the bracket that closes it, which has a line
 * of its own. So does one that is still being written, or that nobody will
 * finish. One that a person broke mostly goes on to its end.
 */
export async function isCutOff(path: string): Promise<boolean> {
  const content = await contentOf(path, DOCUMENT_MB)
  return typeof content !== 'string' && !/\n\}\s*$/.test(new TextDecoder().decode(content))
}

const draftOf = ({ kind, title, document }: Fields) => ({ kind, title, document }) as DraftFields

/** What it begins from, where it says that. */
const originOf = ({ from }: Fields) => (typeof from === 'string' ? { from } : {})

function lackOf(fields: Fields, more: Readonly<Record<string, boolean>> = {}): string | undefined {
  const { kind, title, document } = fields
  const has = {
    kind: KINDS.some((each) => each === kind),
    title: typeof title === 'string',
    document: isJsonObject(document),
    ...more,
  }
  const lacks = Object.entries(has).find(([, is]) => !is)
  return lacks && `has no "${lacks[0]}" that can be read.`
}

async function fieldsIn(path: string): Promise<Fields | string> {
  const content = await contentOf(path, DOCUMENT_MB)
  if (typeof content === 'string') return content
  let fields: unknown
  try {
    fields = JSON.parse(new TextDecoder().decode(content))
  } catch (error) {
    return `"${path}" is not JSON any more: ${(error as Error).message}.`
  }
  const its = (fields ?? {}) as Fields
  const { format, liveMix } = its
  if (typeof format !== 'number') return `"${path}" is not a document that was kept here.`
  return format === FORMAT
    ? its
    : `"${path}" was kept in format ${format} by live-mix ${String(liveMix)}, and this one reads format ${FORMAT}: a later live-mix is needed.`
}
