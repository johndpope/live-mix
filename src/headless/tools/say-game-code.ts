// What the code of a game needs to play a folder that was baked, as the end of the answer
// of a bake. Whoever baked it is not the one who builds the game, or is not alone in that.
// So the player, the press that wakes it and the names of this very bank go out with the
// folder. The page `game-code` of the guide has the same lines with all that can stand in
// them, and `say-game-code.test.ts` holds the two together.

import { type GameBank } from '../../game/types'

/** How many names of a kind are told behind the first. */
const NAMED = 12

const INSTALL = 'npm install --allow-git=root github:kieranklaassen/live-mix'
const DEVICE_IMPORTS = [
  "import { NODE_DEVICES } from '@kieranklaassen/live-mix'",
  "import { describeStockWasmDevice } from '@kieranklaassen/live-mix/dsp'",
]
const DEVICE =
  'const device = (id) => describeStockWasmDevice(id) ?? NODE_DEVICES.find((each) => each.id === id)'
const HOW_THINGS_ARE =
  'How things are. Say it as often as you like, with null for none, and a dial from 0 to 1.'
/** The page that has all of it. */
export const CODE_PAGE = 'game-code'

/** A name as the code has it. */
const text = (name: string): string => (/['\\\n]/.test(name) ? JSON.stringify(name) : `'${name}'`)

/** A call with the first of some names, and the others behind it. Nothing where there is none. */
function called(names: readonly string[], call: (name: string) => string): string[] {
  if (names.length === 0) return []
  const [first, ...others] = names.map(text)
  const more = others.length > NAMED ? [`${others.length - NAMED} more`] : []
  const rest = [...others.slice(0, NAMED), ...more]
  return [`${call(first)}${rest.length === 0 ? '' : ` // or ${rest.join(', ')}`}`]
}

/** Lines that belong together, under what is said of them. */
const under = (said: string, lines: readonly string[]): string[] =>
  lines.length === 0 ? [] : ['', `// ${said}`, ...lines]

/** The code that a game has for a bank whose folder is served at `base`. */
export function gameCode(base: string, bank: GameBank): string {
  const { music = {}, sounds = {}, dials = {} } = bank
  const [its, played] = [Object.values(music), Object.keys(sounds)]
  const own = new Set(its.flatMap(({ player }) => (player === undefined ? [] : [text(player)])))
  const isLive = its.some(({ parts }) => parts !== undefined)
  const more = [...(own.size > 0 ? ['players'] : []), ...(isLive ? ['device'] : [])]
  const names = (field: 'music' | 'ambience' | 'rooms' | 'dials' | 'stings' | 'lines'): string[] =>
    Object.keys(bank[field] ?? {})
  return [
    "import { createGameAudio } from '@kieranklaassen/live-mix/game'",
    ...(isLive ? DEVICE_IMPORTS : []),
    '',
    `const base = ${text(base)}`,
    'const bank = await (await fetch(`${base}bank.json`)).json()',
    ...(own.size > 0
      ? [
          '// The game plays these itself. In the place of each null goes a function of its own.',
          `const players = { ${[...own].map((name) => `${name}: null`).join(', ')} }`,
        ]
      : []),
    ...(isLive ? ['// What the music that is played live is played with.', DEVICE] : []),
    `const audio = createGameAudio({ ${['bank', 'base', ...more].join(', ')} })`,
    '// A browser lets nothing sound before a press.',
    "for (const press of ['pointerdown', 'keydown']) addEventListener(press, () => audio.wake())",
    ...under(HOW_THINGS_ARE, [
      ...called(names('music'), (name) => `audio.music(${name})`),
      ...called(names('ambience'), (name) => `audio.ambience(${name})`),
      ...called(names('rooms'), (name) => `audio.room(${name})`),
      // Where the bank has it begin: with any other place the game would begin there.
      ...called(names('dials'), (name) => `audio.dial(${name}, ${Object.values(dials)[0]})`),
    ]),
    'await audio.prepare()',
    ...under(
      'What goes on. Say it with every picture: 1.6 seconds after the last word of it, it ends.',
      called(
        played.filter((name) => sounds[name].held),
        (name) => `audio.hold(${name}, ${name})`,
      ),
    ),
    ...under('What happens once.', [
      ...called(
        played.filter((name) => !sounds[name].held),
        (name) => `audio.play(${name})`,
      ),
      ...called(names('stings'), (name) => `audio.sting(${name})`),
      ...called(names('lines'), (name) => `audio.say(${name})`),
    ]),
  ].join('\n')
}

/** The address of a folder on the page of a game: in `game_audio` as it stands there, and by its own name where it is anywhere else. */
export const baseOf = (folder: string, name: string): string =>
  folder.replaceAll('\\', '/').endsWith(`/game_audio/${name}`)
    ? `/game_audio/${name}/`
    : `/${name}/`

/** What the person gets with the folder: what there is to `know` of it, and the code. */
export const codeLines = (base: string, bank: GameBank, know: readonly string[] = []): string[] => [
  '',
  'For the person, with the folder: pass this on as it stands. The names in it are those of this bank.',
  ...know,
  ...['```sh', INSTALL, '```', '```js', gameCode(base, bank), '```'],
]

/** The same as a file of its own, which lies in the folder. */
export const playText = (base: string, bank: GameBank): string =>
  [
    '# How a game plays this folder',
    '',
    'bake_game_audio wrote this for the bank beside it, and writes it again when the names in that are others. It is left as it is once somebody has changed it. `base` is where the page finds the folder.',
    ...['', '```sh', INSTALL, '```', '', '```js', gameCode(base, bank), '```', ''],
  ].join('\n')
