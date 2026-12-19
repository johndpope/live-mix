// Brings Pro UI (`pro-ui/`) from the repository it is worked on in, as it stood
// at one commit there:
//
//   node scripts/bring-pro-ui.mjs <a checkout of EveryInc/everycut> [commit, or origin/main]
//
// `pro-ui/` is that commit's and nothing in it is changed here: a change made
// here would be lost with the next one that is brought. `pro-ui/FROM.json` says
// which commit it is and what its files come to, and
// `src/__tests__/pro-ui.test.ts` fails when they come to something else.

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const library = join(root, 'pro-ui')
const from = join(library, 'FROM.json')

// What measured its looks while it was made, which nobody who uses it needs.
const LEFT_OUT = ['measure']
// What a build or a test writes there, and what this script does.
const NOT_BROUGHT = /^(?:dist|tmp)\/|^FROM\.json$/

/** What the brought files come to, as they stand on the disk. */
export function hashOfProUi() {
  const word = createHash('sha256')
  const files = readdirSync(library, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(library, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .filter((file) => !NOT_BROUGHT.test(file))
    .sort()
  for (const file of files) word.update(`${file}\n`).update(readFileSync(join(library, file)))
  return word.digest('hex')
}

function bring(checkout, at = 'origin/main') {
  const git = (...args) =>
    execFileSync('git', ['-C', checkout, ...args], { maxBuffer: 256 * 1024 * 1024 })
  const commit = git('rev-parse', '--verify', `${at}^{commit}`).toString().trim()
  const files = git('archive', '--format=tar', `${commit}:pro-ui`)
  if (existsSync(library)) rmSync(library, { recursive: true })
  mkdirSync(library)
  const without = LEFT_OUT.map((folder) => `--exclude=${folder}`)
  execFileSync('tar', ['-xf', '-', '-C', library, ...without], { input: files })
  const said = { repository: 'EveryInc/everycut', commit, hash: hashOfProUi() }
  writeFileSync(from, `${JSON.stringify(said, null, 2)}\n`)
  console.log(`Pro UI is as ${commit} has it`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [checkout, at] = process.argv.slice(2)
  if (!checkout) throw new Error('Say where a checkout of EveryInc/everycut is')
  bring(resolve(checkout), at)
}
