// Where the sound of games is written on this computer: a folder for each game
// under the output folder, which the game ships as it is. Its files are kept
// as everything there is: written where nobody looks, and then given their
// names, so that whoever reads one has the old one whole or the new one.
//
// What is in such a folder can have come with somebody's game. So no link is
// followed out of it, and no name in it leads anywhere else.

import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'

import { type Encode, type GameFolder, type Games } from '../headless/game/games'
import { encodeWith, findFfmpeg } from './library/ffmpeg'
import { codeOf, holderSaid, Lock } from './library/lock'
import { inOwnFolder } from './library/program'
import {
  contentOf,
  DOCUMENT_MB,
  IS_A_LINK,
  look,
  notRead,
  Stage,
  writingInto,
} from './output/files'

/** The folder that has those of all games. Nothing that is made is ever called so, and an address can have it. */
const ALL = 'game_audio'
/** What is in such a folder while something is baked into it. */
const LOCK = '.bake.lock'

/** The folders of the games under an output folder. `ffmpeg` is its whole path, or null for none. It is looked for unless given. */
export const gamesIn = (out: string, ffmpeg?: string | null): Games => ({
  folder: (name) => folderAt(join(out, ALL, name), out),
  encode: encodeBy(ffmpeg),
})

// --- The folder ---------------------------------------------------------------------------

function folderAt(path: string, out: string): GameFolder {
  /** Where a file of the folder is. */
  const placeOf = (file: string): string => {
    const place = resolve(path, file)
    if (place.startsWith(path + sep)) return place
    throw new Error(`"${file}" leads outside of "${path}", and a game keeps its files in there.`)
  }
  return {
    path,
    async hold() {
      await followNoLink(path, out)
      const got = await Lock.take(join(path, LOCK))
      if (got instanceof Lock) return got
      return {
        wrong: `Another program is baking into "${path}" just now: ${holderSaid(got)}. Bake again once it is done.`,
      }
    },
    async files() {
      await followNoLink(path, out)
      return filesIn(path)
    },
    async read(file) {
      const place = placeOf(file)
      await followNoLink(dirname(place), out)
      const content = await contentOf(place, DOCUMENT_MB)
      if (typeof content === 'string') throw new Error(content)
      return new TextDecoder().decode(content)
    },
    write: (file, content) =>
      writingInto(path, async () => {
        const place = placeOf(file)
        await followNoLink(dirname(place), out)
        const stage = await Stage.in(path)
        try {
          await stage.write('', content)
          await mkdir(dirname(place), { recursive: true })
          await rename(stage.path(''), place)
        } finally {
          await stage.leave()
        }
      }),
    async remove(file) {
      const place = placeOf(file)
      await followNoLink(dirname(place), out)
      const there = await look(place)
      if (!there?.isFile()) return undefined
      await unlink(place)
      return there.size
    },
  }
}

/** Sees that nothing on the way to a folder is a link. Where the way ends before it, there is none. */
async function followNoLink(folder: string, out: string): Promise<void> {
  let here = out
  for (const step of relative(out, folder).split(sep)) {
    here = join(here, step)
    const there = await look(here)
    if (!there) return
    if (there.isSymbolicLink()) {
      throw new Error(`"${here}" ${IS_A_LINK} Put the folder itself in the place of the link.`)
    }
  }
}

/** The files in a folder and in those inside it, without what is hidden: nothing of a game is. */
async function filesIn(folder: string, within = ''): Promise<string[]> {
  const files: string[] = []
  const entries = await readdir(folder, { withFileTypes: true }).catch((error: unknown) => {
    if (codeOf(error) === 'ENOENT') return []
    throw new Error(`${notRead(folder, error)}.`)
  })
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const file = `${within}${entry.name.normalize('NFC')}`
    if (entry.isDirectory()) files.push(...(await filesIn(join(folder, entry.name), `${file}/`)))
    else files.push(file)
  }
  return files
}

// --- What packs a sound ---------------------------------------------------------------------

const encodeBy =
  (ffmpeg: string | null | undefined): Encode =>
  (wav, { format, kbps, signal }) => {
    const path = ffmpeg === undefined ? findFfmpeg() : ffmpeg
    if (path === null) {
      const said =
        'Only ffmpeg packs sound, and none was found on this computer. Install it, and bake again.'
      return Promise.reject(new Error(said))
    }
    return inOwnFolder('ffmpeg', async (folder) => {
      const [from, to] = ['in.wav', 'out'].map((name) => join(folder, name))
      await writeFile(from, wav)
      const written = format === 'opus' ? 'webm' : format
      await encodeWith(path, from, to, { format: written, kbps, signal })
      return new Uint8Array(await readFile(to))
    })
  }
