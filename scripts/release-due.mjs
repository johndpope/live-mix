// Asks npm whether the version that package.json names is to be published, and
// tells the workflow that asked (.github/workflows/release.yml) by `due` and
// `version`. It is due when npm has the package, and not that version of it.
//
// npm takes a release out of a workflow only for a package that it has already.
// The first version is published by hand, and until then nothing is due here
// (docs/contributing.md, "The first version"). A push that names a version and
// leaves no release text waiting comes from a merged version pull request: whoever
// merged it expects a release, so that one fails where npm has no package yet.
//
// It needs nothing installed, and reads the folder it is started in.

import { appendFileSync, readdirSync, readFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'

const { name, version, publishConfig } = JSON.parse(readFileSync('package.json', 'utf8'))
const waiting = readdirSync('.changeset').filter(
  (file) => file.endsWith('.md') && file !== 'README.md',
)
const published = await versionsOnNpm()

let due = false
if (published) {
  due = !published.includes(version)
  console.log(`${name} ${version} ${due ? 'is not on npm yet: it is due.' : 'is on npm.'}`)
} else {
  const first =
    `npm has no ${name} yet, and its first version is published by hand: ` +
    'see "The first version" in docs/contributing.md.'
  if (waiting.length === 0) {
    console.error(`${first} Nothing was published for ${version}.`)
    process.exit(1)
  }
  console.log(first)
}
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `due=${due}\nversion=${version}\n`)
}

/**
 * Every version of the package that npm has, or null where it has no such package.
 * An answer of npm's is kept on its way for five minutes. With `write=true`, as npm's
 * own commands ask before they change a package, it comes from the registry itself.
 */
async function versionsOnNpm() {
  const registry = publishConfig.registry.replace(/\/$/, '')
  const address = `${registry}/${name.replace('/', '%2f')}?write=true`
  for (let tries = 1; ; tries += 1) {
    let said
    try {
      const answer = await fetch(address, { signal: AbortSignal.timeout(30_000) })
      if (answer.status === 404) return null
      if (answer.ok) return Object.keys((await answer.json()).versions)
      said = `it answered ${answer.status}`
    } catch (error) {
      said = error.cause?.message ?? error.message
    }
    if (tries === 4) {
      console.error(`npm was asked four times for the versions of ${name}: ${said}.`)
      process.exit(1)
    }
    await wait(Number(process.env.RELEASE_WAIT_MS ?? 2_000) * 2 ** (tries - 1))
  }
}
