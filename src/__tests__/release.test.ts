// How a release goes out: what the workflow asks npm before it, who in the
// workflow may publish, what npm reads in package.json before it takes a package
// from a workflow, and what has to go along. A release is rare, so a mistake here
// would be found on the day of one.

import { execFile, execFileSync } from 'node:child_process'
import { access, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error a script, which has no types
import lines, { inShort as untyped } from '../../scripts/changelog.mjs'

const root = new URL('../../', import.meta.url)
const read = (path: string) => readFile(new URL(path, root), 'utf8')
const script = fileURLToPath(new URL('scripts/release-due.mjs', root))
const inShort = untyped as (
  change: { id: string; commit?: string; summary: string },
  repo: string,
  from: string,
) => string
/** What the MIT licence says: what is granted, what is to be kept, and that nothing is promised. */
const MIT_LICENCE = (await read('LICENSE'))
  .split('\n\n')
  .slice(-3)
  .map((part) => part.trim().replace(/\s+/g, ' '))

/** What a group of the pattern found in the text. A test whose pattern finds nothing says so. */
function found(pattern: RegExp, text: string | undefined, group = 1): string {
  const words = pattern.exec(text ?? '')?.[group]
  if (words === undefined) throw new Error(`Nothing is found with ${pattern}`)
  return words
}

let folder: string
let npm: Server
let asked: string[]
/** What npm answers, one after another; the last one again and again. */
let answers: { status: number; versions?: readonly string[] }[]

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'live-mix-release-'))
  asked = []
  npm = createServer(({ url }, answer) => {
    asked.push(url ?? '')
    const next = answers.length > 1 ? answers.shift() : answers[0]
    const { status, versions = [] } = next ?? { status: 500, versions: [] }
    answer.writeHead(status, { 'content-type': 'application/json' })
    answer.end(JSON.stringify({ versions: Object.fromEntries(versions.map((v) => [v, {}])) }))
  })
  await new Promise<void>((resolve) => npm.listen(0, '127.0.0.1', resolve))
})

afterEach(async () => {
  await new Promise((resolve) => npm.close(resolve))
  await rm(folder, { recursive: true })
})

/** Asks about 0.2.0 of a package, in a folder with these release texts. */
async function due(...texts: string[]) {
  const registry = `http://127.0.0.1:${(npm.address() as AddressInfo).port}/`
  const pkg = { name: '@try/mix', version: '0.2.0', publishConfig: { registry } }
  const output = join(folder, 'output')
  await mkdir(join(folder, '.changeset'))
  await writeFile(join(folder, 'package.json'), JSON.stringify(pkg))
  await writeFile(output, '')
  for (const file of ['README.md', 'config.json', ...texts]) {
    await writeFile(join(folder, '.changeset', file), '')
  }
  const env = { ...process.env, GITHUB_OUTPUT: output, RELEASE_WAIT_MS: '1' }
  const { code, said } = await new Promise<{ code: number; said: string }>((resolve) => {
    execFile(process.execPath, [script], { cwd: folder, env }, (error, right, wrong) => {
      resolve({ code: error ? Number(error.code) : 0, said: right + wrong })
    })
  })
  return { code, said, told: await readFile(output, 'utf8') }
}

describe('whether a version is due', () => {
  it('is, when npm has the package without this version', async () => {
    answers = [{ status: 200, versions: ['0.1.0'] }]
    const { code, told } = await due()
    expect({ code, told }).toEqual({ code: 0, told: 'due=true\nversion=0.2.0\n' })
    // Without the query the answer may be five minutes old, from before a release.
    expect(asked).toEqual(['/@try%2fmix?write=true'])
  })

  it('is as well when later release texts wait already: the push before may have been overtaken', async () => {
    answers = [{ status: 200, versions: ['0.1.0'] }]
    expect((await due('later.md')).told).toContain('due=true')
  })

  it('is not, when npm has it', async () => {
    answers = [{ status: 200, versions: ['0.1.0', '0.2.0'] }]
    const { code, told } = await due()
    expect({ code, told }).toEqual({ code: 0, told: 'due=false\nversion=0.2.0\n' })
  })

  it('is not, before the first version is published by hand, and says where that is described', async () => {
    answers = [{ status: 404 }]
    const { code, said, told } = await due('waits.md')
    expect({ code, told }).toEqual({ code: 0, told: 'due=false\nversion=0.2.0\n' })
    const place = /see "(.+)" in (\S+\.md)\./
    expect(await read(found(place, said, 2))).toContain(`### ${found(place, said)}\n`)
  })

  it('fails where a release was expected and npm has no such package', async () => {
    answers = [{ status: 404 }]
    const { code, said, told } = await due()
    expect({ code, told }).toEqual({ code: 1, told: '' })
    expect(said).toContain('Nothing was published for 0.2.0.')
  })

  it('asks again when npm does not answer, and four times at most', async () => {
    answers = [{ status: 503 }, { status: 200, versions: ['0.1.0'] }]
    expect((await due()).told).toContain('due=true')
    expect(asked).toHaveLength(2)
  })

  it('fails when npm never answers, and takes that neither for a yes nor for a no', async () => {
    answers = [{ status: 503 }]
    const { code, said, told } = await due('waits.md')
    expect({ code, told, times: asked.length }).toEqual({ code: 1, told: '', times: 4 })
    expect(said).toContain('it answered 503')
  })
})

describe('who may publish', () => {
  /** The workflow without its comments: what stands above the jobs, and each job by its name. */
  async function workflow() {
    const text = await read('.github/workflows/release.yml')
    const lines = text.split('\n').filter((line) => !/^\s*#/.test(line))
    const at = lines.indexOf('jobs:')
    const all = lines.slice(at + 1).join('\n')
    const jobs = new Map(
      all.split(/^(?= {2}[a-z-]+:$)/m).map((job) => [found(/^ {2}([a-z-]+):/, job), job]),
    )
    return { head: lines.slice(0, at).join('\n'), jobs }
  }

  it('is a push to main, and nothing else starts the workflow', async () => {
    const { head } = await workflow()
    expect(found(/^on:\n([\s\S]*?)^\S/m, head).trim()).toBe('push:\n    branches: [main]')
  })

  it('is one job: no other can show npm who it is, and each has only the rights it names', async () => {
    const { head, jobs } = await workflow()
    const rights = (text: string) =>
      /^ *permissions:(.*(?:\n +[a-z-]+: \w+)*)/m.exec(text)?.[1]?.trim().split(/\n +/)
    expect(rights(head)).toEqual(['contents: read'])
    expect(Object.fromEntries([...jobs].map(([name, job]) => [name, rights(job)]))).toEqual({
      next: ['contents: write', 'pull-requests: write'],
      pack: undefined,
      publish: ['id-token: write'],
      announce: ['contents: write'],
    })
  })

  it('is a job that runs when a version is due, and runs nothing of this repository', async () => {
    const publish = (await workflow()).jobs.get('publish') ?? ''
    expect(publish).toContain("    needs: pack\n    if: needs.pack.outputs.due == 'true'\n")
    expect([...publish.matchAll(/uses: ([^@\s]+)/g)].map((m) => m[1])).toEqual([
      'actions/download-artifact',
      'actions/setup-node',
    ])
    expect([...publish.matchAll(/run: (.+)/g)].map((m) => m[1])).toEqual(['npm publish ./*.tgz'])
    // The npm of Node 22 cannot show npm who it is.
    expect(Number(found(/node-version: (\d+)/, publish))).toBeGreaterThanOrEqual(24)
  })

  it('is, the first time, a person with the four lines of the page', async () => {
    const { name } = JSON.parse(await read('package.json'))
    const environment = found(/^ {4}environment: (.+)$/m, (await workflow()).jobs.get('publish'))
    const page = await read('docs/contributing.md')
    const lines = found(/^### The first version\n[\s\S]*?^ *```sh\n([\s\S]*?)^ *```/m, page)
    expect(lines.trim().split(/\n */)).toEqual([
      `npx -y npm@12 config delete ${name.split('/')[0]}:registry`,
      'npx -y npm@12 login',
      `npx -y npm@12 publish --allow-git=all --ignore-scripts=false github:${name.slice(1)}#<commit>`,
      `npx -y npm@12 trust github ${name} --repo ${name.slice(1)} --file release.yml --env ${environment} --allow-publish`,
    ])
  })

  it('is not the job of the pull request: its command to publish does nothing', async () => {
    const next = (await workflow()).jobs.get('next')
    expect(found(/^ +publish: (.+)$/m, next)).toBe("'true'")
  })

  it('is told by whoever merges a pull request whose title says what the merge does', async () => {
    const title = found(/title: '(.+)'/, (await workflow()).jobs.get('next'))
    expect(title).toContain('merging it publishes to npm')
    for (const page of ['docs/contributing.md', '.changeset/README.md']) {
      expect((await read(page)).replace(/\s+/g, ' ')).toContain(`"${title}"`)
    }
  })

  it('needs no secret of its own: npm is shown who asks', async () => {
    const { head, jobs } = await workflow()
    const all = [head, ...jobs.values()].join('\n')
    expect(new Set([...all.matchAll(/secrets\S*/g)].map((m) => m[0]))).toEqual(
      new Set(['secrets.GITHUB_TOKEN']),
    )
    expect(all).not.toMatch(/registry-url|_authToken|NODE_AUTH_TOKEN/)
  })

  it('publishes the file that was installed and played before it, and tags it after it', async () => {
    const { jobs } = await workflow()
    expect(jobs.get('pack')).toContain('run: pnpm pack:check --to tmp/package\n')
    expect(jobs.get('pack')).toContain('path: tmp/package/*.tgz\n')
    // Other jobs write to the cache, so what is published takes nothing out of it.
    expect(jobs.get('pack')).not.toMatch(/\bcache\b/)
    expect(jobs.get('announce')).toContain('needs: [pack, publish]\n')
  })
})

describe('the changelog', () => {
  const said = (summary: string, commit?: string) =>
    inShort({ id: 'a-tap', commit, summary }, 'try/mix', 'c0ffee')
  const link = '[The whole text](https://github.com/try/mix/blob/c0ffee/.changeset/a-tap.md).'

  it('has the first paragraph of a change, and a link to the whole text', () => {
    const text = 'A tap drips.\nIt did not.\n\nWhy it does.\n'
    expect(said(text, 'added')).toBe(`A tap drips.\nIt did not. ${link}`)
    expect(said(text.replaceAll('\n', '\r\n'), 'added')).toBe(said(text, 'added'))
  })

  it('has a text of one paragraph as it is', () => {
    expect(said('A tap drips: at last.\n', 'added')).toBe('A tap drips: at last.')
  })

  it('takes the list or the code along that a colon announces, whole, with the link under it', () => {
    for (const shown of [
      'Two taps drip:\n\n- the left one\n- the right one',
      'Two taps drip:\n\n- the left one\n\n- the right one\n\n  and the pipe behind it',
      'A tap drips:\n\n```ts\ntap.open()\n\ntap.drip()\n```',
    ]) {
      expect(said(shown, 'added')).toBe(shown)
      expect(said(`${shown}\n\nWhy they do.`, 'added')).toBe(`${shown}\n\n${link}`)
    }
    const tight = 'Two taps drip:\n- the left one\n- the right one'
    expect(said(`${tight}\n\nWhy they do.`, 'added')).toBe(`${tight}\n\n${link}`)
  })

  it('has a text whole that is in no commit yet, since no link leads to it', () => {
    const text = 'A tap drips.\n\nWhy it does.'
    expect(said(text)).toBe(text)
  })

  it('has in the line of a change the short text, and the link into the commit of now', async () => {
    const commit = { commitUrl: 'https://github.com/try/mix/commit/added', author: null }
    vi.stubEnv('GITHUB_TOKEN', 'made up')
    vi.stubGlobal('fetch', async () =>
      Response.json({ data: { repo__0: { commit__added: commit } } }),
    )
    try {
      const tap = {
        id: 'a-tap',
        commit: 'added',
        summary: 'A tap drips.\n\nWhy it does.',
        releases: [],
      }
      const line = await lines.getReleaseLine(tap, 'patch', { repo: 'try/mix' })
      const now = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' })
      expect(line).toContain(`A tap drips. ${link.replace('c0ffee', now.trim())}`)
      expect(line).not.toContain('Why it does')
    } finally {
      vi.unstubAllEnvs()
      vi.unstubAllGlobals()
    }
  })

  it('is written by scripts/changelog.mjs, and its links name this repository', async () => {
    const [file, { repo }] = JSON.parse(await read('.changeset/config.json')).changelog
    // The path counts from the folder of the texts.
    expect(new URL(file, new URL('.changeset/', root))).toEqual(
      new URL('scripts/changelog.mjs', root),
    )
    expect(Object.keys(lines).sort()).toEqual(['getDependencyReleaseLine', 'getReleaseLine'])
    expect(`@${repo}`).toBe(JSON.parse(await read('package.json')).name)
  })

  it('shows that a change breaks something, and such a change has a minor bump while the version is 0.x', async () => {
    const files = await readdir(new URL('.changeset/', root))
    const early = JSON.parse(await read('package.json')).version.startsWith('0.')
    for (const file of files.filter((name) => name.endsWith('.md') && name !== 'README.md')) {
      const whole = (await read(`.changeset/${file}`)).replaceAll('\r\n', '\n')
      const [, bump, ...text] = whole.split('---\n')
      // In any writing, so that one that is not written as asked for is found too.
      if (!/\bbreaking\b[*,]|\bbreaking:/i.test(text.join())) continue
      expect(said(text.join('---\n'), 'added'), file).toContain('**Breaking:**')
      expect(bump, file).toMatch(early ? /: minor$/m : /: major$/m)
    }
  })
})

describe('what npm reads in package.json', () => {
  it('is a public package of the public registry, from the repository that may publish it', async () => {
    const pkg = JSON.parse(await read('package.json'))
    const registry = 'https://registry.npmjs.org'
    // The scope has a line of its own: one left in the `.npmrc` of whoever publishes, from the time
    // when this package went to another registry, outweighs `registry` and would upload it there.
    // This one outweighs that, for the upload. What npm asks before it goes by `.npmrc` all the same.
    const [scope] = pkg.name.split('/')
    expect(pkg.publishConfig).toEqual({
      [`${scope}:registry`]: registry,
      registry,
      access: 'public',
    })
    // npm compares this address with that of the workflow, and refuses the release where they differ.
    expect(pkg.repository.url).toBe(`git+https://github.com/${pkg.name.slice(1)}.git`)
    expect(pkg.private).toBeUndefined()
    expect(JSON.parse(await read('.changeset/config.json')).access).toBe('public')
  })
})

describe('what goes along', () => {
  it('is a README that npm shows to its end', async () => {
    // npm keeps the first 65,536 characters of one.
    expect((await read('README.md')).length).toBeLessThan(65_536)
  })

  it('is the notices of other people whose code is in the package', async () => {
    expect(JSON.parse(await read('package.json')).files).toContain('THIRD-PARTY-NOTICES.md')
    expect(await read('README.md')).toContain('](./THIRD-PARTY-NOTICES.md)')
    // Whoever ships the page alone would leave out our own licence, and the words that several
    // sections send the reader there for.
    const head = (await read('THIRD-PARTY-NOTICES.md')).split('\n## ')[0].replace(/\s+/g, ' ')
    expect(head).toContain('put a copy of this page and of [LICENSE](./LICENSE) with your app')
  })

  it('names everybody whom the Faust compiler names in what it wrote', async () => {
    const notices = (await read('THIRD-PARTY-NOTICES.md')).replace(/\s+/g, ' ')
    const folder = 'cpp/faust/generated/'
    const files = await readdir(new URL(folder, root))
    const credits = await Promise.all(files.map((file) => read(folder + file)))
    const named = credits.flatMap((text) => [
      ...text.matchAll(/"\w+\.lib\/(\w+):(?:author|copyright)", "([^"<]*[^"<\s])/g),
    ])
    expect(named.length).toBeGreaterThan(10)
    for (const [, what, who] of named) {
      expect(notices).toContain(`\`${what}\``)
      expect(notices).toContain(who)
    }
  })

  it.each([
    ['compressor', 2011],
    ['shaper', 2013],
  ])('has the notice of the %s word for word', async (node, year) => {
    const source = await read(`src/headless/context/nodes/${node}.ts`)
    const notice = found(/\/\*! [^\n]+\n \*\n([\s\S]+?) \*\//, source)
    const words = notice.replace(/^ \* ?/gm, '')
    expect(words).toContain(`Copyright (C) ${year} Google Inc.`)
    expect(await read('THIRD-PARTY-NOTICES.md')).toContain(words)
  })

  // The three parts of the MIT licence, as ours has them.
  const [GRANTED, KEPT, NOTHING_PROMISED] = MIT_LICENCE
  const SAME_WORDS = 'the MIT licence, with the same words as the [licence of Live Mix](./LICENSE)'
  const SUN = 'software is freely granted, provided that this notice is preserved.'

  it.each([
    [
      'The hall reverb and the FET limiter',
      ['`zita_rev1_stereo`, by Julius O. Smith III after the reverb of Fons Adriaensen'],
      ['`zita_in_delay`, `zita_distrib2` and `zita_rev_fdn`'],
      ['Copyright (C) 2003-2017 by Julius O. Smith III', GRANTED, KEPT],
      ['This is, however, not a binding provision of this license.', NOTHING_PROMISED],
    ],
    [
      'The C library in the compiled devices',
      ['Copyright (c) 2010-2014 Emscripten authors, see AUTHORS file.', SAME_WORDS],
      ['Copyright © 2005-2020 Rich Felker, et al.', GRANTED, KEPT, NOTHING_PROMISED],
      ['Copyright (c) 2017-2018, Arm Limited'],
      ['Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.', SUN],
      ['Copyright 2004 Sun Microsystems, Inc. All Rights Reserved.', SUN],
    ],
    [
      'The Ether reverb and the voices of the felt piano',
      ['Copyright (c) 2022 - Raw Material Software Limited', 'ISC license'],
      ['the above copyright notice and this permission notice appear in all copies.'],
      ['JUCE IS PROVIDED "AS IS" WITHOUT ANY WARRANTY', 'Copyright (c) 2017 - ROLI Ltd.'],
      ['Freeverb, by Jezar at Dreampoint'],
    ],
    [
      'The random numbers of the music selector',
      ['Copyright (C) 1997 - 2002, Makoto Matsumoto and Takuji Nishimura,'],
      ['1. Redistributions of source code must retain', '2. Redistributions in binary form must'],
      ['3. The names of its contributors may not be used to endorse', 'ARE DISCLAIMED.'],
      ['EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.'],
    ],
    [
      'The compressors and the wave shaper',
      ['`src/headless/context/nodes/compressor.ts`', '`src/core/devices/native/Compressor.ts`'],
      ['Copyright (C) 2011 Google Inc.', '`src/headless/context/nodes/shaper.ts`'],
      ['Copyright (C) 2013 Google Inc.'],
    ],
    ['The loudness filter', ['libebur128', 'Copyright (c) 2011 Jan Kokemüller', SAME_WORDS]],
    [
      'The separation of a track into stems',
      ['Demucs', 'Copyright (c) Meta Platforms, Inc. and affiliates.', SAME_WORDS],
    ],
    [
      'The visuals',
      ['Copyright © 2020 Martijn Steinrucken', 'Copyright (c)2014 David Hoskins.'],
      [2013, 2014, 2015, 2016, 2017, 2018, 2020].map((year) => `Copyright © ${year} Inigo Quilez`),
      ['Copyright (c) 2026 Mikael Hvidtfeldt Christensen', 'Copyright (c) 2020 Björn Ottosson'],
      // The other tabs of this one forbid every use.
      ['the tab "Common" of "Elephant"', GRANTED, KEPT, NOTHING_PROMISED],
    ],
    [
      'The plug-in host',
      ['JUCE', 'AGPLv3', '`--no-link`', 'Ableton Link', 'GPL, version 2 or later'],
    ],
    ['Pro UI', ['`pro-ui/FROM.json`']],
    [
      'Named, though nothing is asked for them',
      ['Paul Kellett', 'Gerald Bennett and Xavier Rodet', 'Laurent de Soras', 'Olli Niemitalo'],
      ['D. Nehab and H. Hoppe', 'Sam Hocevar', 'Yann Collet', 'Austin Appleby'],
      ['Sebastiano Vigna and David Blackman', 'Nicolas Devillard', 'Jorge Jimenez'],
    ],
  ])('has under "%s" whom it owes a notice, and the words asked for', async (heading, ...parts) => {
    const [, from] = (await read('THIRD-PARTY-NOTICES.md')).split(`\n## ${heading}\n`)
    const section = (from ?? '').split('\n## ')[0].replace(/\s+/g, ' ')
    for (const words of parts.flat()) expect(section).toContain(words)
  })

  it('says where in the repository each of them is, and the files are there', async () => {
    const notices = await read('THIRD-PARTY-NOTICES.md')
    const named = [...notices.matchAll(/`((?:src|cpp|site|native|pro-ui)\/[\w./-]*)`/g)].map(
      ([, path]) => path,
    )
    const shaders = [...notices.matchAll(/`([\w-]+\.glsl)`/g)].map(([, name]) =>
      name === 'common.glsl' ? `src/visuals/${name}` : `src/visuals/shaders/${name}`,
    )
    expect(named.length).toBeGreaterThan(15)
    expect(shaders.length).toBeGreaterThan(20)
    for (const path of [...named, ...shaders])
      await expect(access(new URL(path, root)), path).resolves.toBeUndefined()
  })

  it('is at the head of the sources that go out alone, too', async () => {
    const plain = (text: string) => text.replace(/\n \* ?|\n\/\/ ?/g, ' ').replace(/\s+/g, ' ')
    const vectors = plain((await read('cpp/common/vector_math.h')).slice(0, 2500))
    expect(vectors).toContain('Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.')
    expect(vectors).toContain(SUN)
    const loudness = plain((await read('src/core/analysis/loudness.ts')).slice(0, 2500))
    expect(loudness).toContain('/*! The weighting filter')
    expect(loudness).toContain('Copyright (c) 2011 Jan Kokemüller')
    for (const words of MIT_LICENCE) expect(loudness).toContain(words)
  })
})
