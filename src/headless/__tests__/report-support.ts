// What the tests of a report share: a document made into sound and reported on,
// and sounds that are plain enough to be reckoned with.

import { type JsonObject } from '../../core/json'
import { issueLine } from '../issues'
import { changePiece } from '../piece/change'
import { checkPiece } from '../piece/check'
import { type PartSound } from '../piece/format'
import { HeldRenders } from '../piece/held'
import { renderPiece, type RenderedPiece } from '../piece/render'
import { type Problem, type Report, type Reported, reportPiece } from '../report'
import { finderOf } from './piece-support'

export interface Made extends Reported {
  /** The document as it is kept, which a change is a change to. */
  readonly document: JsonObject
  readonly rendered: RenderedPiece
}

/** Makes documents into sound and reports on them, and renders no part twice. */
export class Reporter {
  private readonly held = new HeldRenders()
  private readonly finder

  constructor(...sounds: readonly PartSound[]) {
    this.finder = finderOf(...sounds)
  }

  async of(asked: JsonObject): Promise<Made> {
    const { piece, document, issues } = await checkPiece(
      { title: 'A test', ...asked },
      { finder: this.finder },
    )
    if (!piece || !document) throw new Error(issues.map(issueLine).join('\n'))
    const rendered = await renderPiece(piece, { sliceMs: 0, held: this.held })
    return { document, rendered, ...(await reportPiece(rendered, document, { sliceMs: 0 })) }
  }

  /** The same after a change to it. */
  changed(document: JsonObject, change: JsonObject): Promise<Made> {
    return this.of(changePiece(document, change).document)
  }

  /** What is reported once the change a problem names is made. */
  async answered({ document }: Made, { try: change }: Problem): Promise<Report> {
    if (!change) throw new Error('no change is named')
    return (await this.changed(document, change)).report
  }
}

/** The problems of a report in short: each one's code, and the part or the section it is of. */
export const problemsIn = ({ problems }: Pick<Report, 'problems'>): string[] =>
  problems.map(({ code, parts, sections }) => [code, parts?.[0] ?? sections?.[0]].join(' ').trim())
