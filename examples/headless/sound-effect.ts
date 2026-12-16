// Sound effects out of recipes: three doors that creak, no two alike, and a
// heavier one made by changing the recipe they came from.

import { writeFile } from 'node:fs/promises'

import { encodeWav } from '@kieranklaassen/live-mix'
import {
  issueLine,
  readRecipe,
  recipeNamed,
  renderSound,
  reportSound,
  reportText,
} from '@kieranklaassen/live-mix/headless'
import '@kieranklaassen/live-mix/node'

const creak = recipeNamed('door-creak')
if (!creak) throw new Error('There is no such recipe.')

// 0 is the recipe as it is written, and every number after it is another door.
for (const variation of [0, 1, 2]) {
  const audio = await renderSound(creak.recipe, { variation })
  await writeFile(`door-${variation}.wav`, new Uint8Array(encodeWav(audio, { bitDepth: 24 })))
}

// A recipe is plain data. This one says only what is different from the one in `from`.
const { value: heavy, issues } = readRecipe({
  from: 'door-creak',
  title: 'Heavy door',
  seconds: 3,
  space: 'stone cellar',
})
if (!heavy) throw new Error(issues.map(issueLine).join('\n'))
const audio = await renderSound(heavy)
await writeFile('heavy-door.wav', new Uint8Array(encodeWav(audio, { bitDepth: 24 })))
const { report } = await reportSound(heavy.title, { audio })
console.log(reportText(report))
