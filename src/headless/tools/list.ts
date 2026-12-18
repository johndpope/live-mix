// All the tools, in the order a client lists them: first how it is done, then what
// there is to make things of, how more of it gets in, gets its right names and
// becomes an instrument, then the making, then the measuring and the reading of
// notes, and last what a person hears and says. And what a client is told once,
// before it has called any of them.

import { addSounds } from './add-sounds'
import { bakeGameAudio } from './bake-game-audio'
import { describeSoundsTool } from './describe-sounds'
import { fetchSounds } from './fetch-sounds'
import { findSoundsTool } from './find-sounds'
import { keepVerdict } from './keep-verdict'
import { labelSound } from './label-sound'
import { makeInstrument } from './make-instrument'
import { makeMusic } from './make-music'
import { makeProfile } from './make-profile'
import { makeReel } from './make-reel'
import { makeSound } from './make-sound'
import { measureAudio } from './measure-audio'
import { musicGuide } from './music-guide'
import { readNotes } from './read-notes'
import { rehearseGameAudio } from './rehearse-game-audio'
import { soundFoldersTool } from './sound-folders'
import { type HeadlessTool } from './tool'
import { trySounds } from './try-sounds'

export const HEADLESS_TOOLS: readonly HeadlessTool[] = [
  musicGuide,
  findSoundsTool,
  soundFoldersTool,
  describeSoundsTool,
  trySounds,
  addSounds,
  fetchSounds,
  labelSound,
  makeInstrument,
  makeMusic,
  makeSound,
  rehearseGameAudio,
  bakeGameAudio,
  measureAudio,
  readNotes,
  makeProfile,
  makeReel,
  keepVerdict,
]

/** What a client tells its model of these tools before any is called. */
export const TOOL_INSTRUCTIONS =
  'Live Mix makes music and sound effects from documents that you write, with the sounds a person owns and those that come with it. Begin with music_guide: it has the whole format and how to write and mix well. The sound of a game has a page of its own there, "make-game-audio": rehearse_game_audio plays it before there is a game, and bake_game_audio makes the files. Nothing here is heard by you. What you get back was measured, so when the report finds nothing wrong any more, ask the person to listen: try_sounds plays them sounds side by side, make_reel cuts out the seconds in doubt, and keep_verdict keeps what they say.'
