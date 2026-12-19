// The sound of a game behind one object: `@kieranklaassen/live-mix/game`.
//
// This entry has the engine and nothing that comes with sounds of its own. All
// the instruments that play music note by note are together several times as
// large as this, so a game hands in those it uses (`GameAudioOptions.device`).

export { readBank } from './bank'
export {
  type ChangeTime,
  createGameAudio,
  type GameAudio,
  type GameAudioOptions,
  type GameAudioState,
} from './game-audio'
export { type DescribeDevice } from './notes'
export { type GameNames } from './ready'
export { type SpaceName, SPACES } from './spaces'
export type * from './types'
