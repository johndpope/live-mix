// A person's own sounds from a program: a folder is read, searched for a loop,
// and the loop opened as samples.
//
//   node own-sounds.ts ~/Music/Samples

import { DiskLibrary } from '@kieranklaassen/live-mix/node'

const [, , folder = '~/Music/Samples'] = process.argv

const library = await DiskLibrary.open()
try {
  // Files that have not changed since the last time are not opened again.
  const { sounds, instruments, read, passed } = await library.add(folder)
  console.log(`${sounds} sounds and ${instruments} instruments, ${read} files read`)
  for (const { count, said } of passed) console.log(`${count} passed over: ${said}`)

  // The best first. `meets` says how well one is what was asked for: under 0.5 it hardly is.
  const { hits } = await library.search({ text: 'dusty break', piece: { bpm: 88 }, limit: 5 })
  const [best] = hits.filter(({ meets }) => meets >= 0.5)
  if (best?.entry.type === 'sound') {
    const { id, name, tempo, beats } = best.entry
    console.log(id, name, best.why.join(', '))
    // What is known says where it is from, and how sure it is from 0 to 1.
    if (tempo) console.log(`${tempo.value} BPM, from the ${tempo.from}, sure to ${tempo.sure}`)
    if (beats) console.log(`${beats.value} beats`)
    const { channels, sampleRate } = await library.audio(id)
    console.log(`${channels.length} channels of ${channels[0].length} samples at ${sampleRate} Hz`)
  }
} finally {
  await library.close()
}
