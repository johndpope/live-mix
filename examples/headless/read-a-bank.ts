// What is wrong with a bank, all of it at once, and what a game can play of it
// all the same.

import { readBank } from '@kieranklaassen/live-mix/game'
import { issueLine } from '@kieranklaassen/live-mix/headless'

const { value, issues } = readBank({
  sounds: { step: { sond: 'footstep-snow' }, door: { sound: 'door-creak', level: 40 } },
})
for (const issue of issues) console.log(issueLine(issue))
console.log(`left to play: ${Object.keys(value?.sounds ?? {}).join(', ')}`)
