// The sound of a game in its page. The bank is a file the game ships, and the
// game says what happens in it by the names in there.

import { createGameAudio } from '@kieranklaassen/live-mix/game'

const folder = '/game_audio/mountain-hut/'
const bank: unknown = await (await fetch(`${folder}bank.json`)).json()
export const audio = createGameAudio({ bank, base: folder })

// While the game loads: what the first minute needs. It settles within five seconds and never fails.
await audio.prepare()

// A browser lets sound begin from a click or a key, so each of them says so.
for (const press of ['pointerdown', 'keydown']) addEventListener(press, () => audio.wake())

/** The player comes out of the hut, into the storm. */
export function goOutside(): void {
  audio.room('open')
  audio.ambience('outside')
  audio.music('evening')
}

/** Called with every picture that is drawn. */
export function everyFrame(storm: number, wolves: number, fire: { x: number; metres: number }) {
  audio.dial('storm', storm)
  audio.dial('danger', wolves > 0 ? 1 : 0)
  audio.hold('fire', 'hut-fire', { x: fire.x, distance: fire.metres })
}

/** A foot comes down. `x` goes from -1 at the left edge of the picture to 1 at the right. */
export const step = (who: string, x: number, metres: number, weight: number): void =>
  audio.play('step', { id: who, x, distance: metres, strength: weight })
