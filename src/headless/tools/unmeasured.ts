// What is not measured: a blind reel. What is wrong in it is for the person to
// find who listens, and whoever knows it would lead them. What plays one is
// measured as well, so nothing that is made plays one either.

import { readReel } from '../listening/kept'
import { type ToolHost } from './host'
import { type NamedAudio } from './named-audio'
import { type KeptWork, readWorkName } from './works'

/** Why something that was made here is not measured. Undefined for all that is. */
export const whyUnmeasured = (made: KeptWork | undefined): string | undefined =>
  made && readReel(made)?.blind
    ? `${made.name} is a blind reel, and is not measured: what is wrong in it is for the person to find. Once every place of it has an answer, keep_verdict ${JSON.stringify({ of: made.name })} tells what each was.`
    : undefined

/** The name that a file has without its ending. Undefined for what is no such file. */
export const fileNamed = (id: string): string | undefined => /([^/\\]+)\.wav$/i.exec(id)?.[1]

/** The blind reel that a file is, by its name: those of what was made have their version in it. Undefined for any other. */
export async function blindReelIn(
  place: string,
  { works }: Pick<ToolHost, 'works'>,
): Promise<KeptWork | undefined> {
  const name = fileNamed(place)
  if (name === undefined || readWorkName(name).version === undefined) return undefined
  const found = await works.open(name)
  return 'work' in found && whyUnmeasured(found.work) !== undefined ? found.work : undefined
}

/** What was made here that a call names, by its name or by the place of its file. Undefined for what comes from elsewhere. */
export async function madeHere(
  { id, work }: NamedAudio,
  { works }: Pick<ToolHost, 'works'>,
): Promise<KeptWork | undefined> {
  const file = fileNamed(id)
  if (file === undefined) return work
  const found = await works.open(file)
  return 'work' in found ? found.work : undefined
}
