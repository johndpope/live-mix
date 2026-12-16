// All the tools, in the order a client lists them: first how it is done, then what
// there is to make things of, how more of it gets in and gets its right names, then
// the making, then the measuring. And what a client is told once, before it has
// called any of them.

import { addSounds } from './add-sounds'
import { describeSoundsTool } from './describe-sounds'
import { fetchSounds } from './fetch-sounds'
import { findSoundsTool } from './find-sounds'
import { labelSound } from './label-sound'
import { makeMusic } from './make-music'
import { makeSound } from './make-sound'
import { measureAudio } from './measure-audio'
import { musicGuide } from './music-guide'
import { soundFoldersTool } from './sound-folders'
import { type HeadlessTool } from './tool'

export const HEADLESS_TOOLS: readonly HeadlessTool[] = [
  musicGuide,
  findSoundsTool,
  soundFoldersTool,
  describeSoundsTool,
  addSounds,
  fetchSounds,
  labelSound,
  makeMusic,
  makeSound,
  measureAudio,
]

/** What a client tells its model of these tools before any is called. */
export const TOOL_INSTRUCTIONS =
  'Live Mix makes music and sound effects from documents that you write, with the sounds a person owns and those that come with it. Begin with music_guide: it has the whole format and how to write and mix well. Nothing here is heard by you. What you get back was measured, so when the report finds nothing wrong any more, ask the person to listen.'
