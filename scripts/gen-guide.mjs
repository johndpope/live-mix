// Makes the guide of the tool `music_guide` out of the skills, which are the
// one place its texts are written in:
//
//   skills/<skill>/SKILL.md               what a program loads for an agent (agentskills.io)
//   skills/<skill>/references/<page>.md   what that sends the agent to
//   src/headless/tools/guide/pages.gen.ts the same for a model that has no skill files
//
// Each file is a page, asked for by the name of its file or of its skill. What
// a writer of one has to know, is what this script says of it:
//
//   - A page begins with `# A title`, and then with a sentence that says what it
//     is about. That sentence stands for it in the list of topics, under the
//     first page: of all pages that this one does not name itself.
//   - A link to another page becomes the topic to ask for. A page is named by
//     the SKILL.md beside it, in the order in which the pages are to be listed.
//   - Every skill has `<!-- getting the tools -->` and `<!-- /getting the tools -->`
//     under its first sentence. What stands between them in the first skill is
//     written into all others. It is not in the guide: whoever reads that has
//     the tools already.
//   - What stands between `<!-- kinds: struck, rubbed -->` and `<!-- /kinds -->`
//     is written here, from what the code knows of those kinds of a layer.
//
// The Markdown is formatted on the way. What a page cannot be is told all at
// once, and nothing is written then. Whether its examples are right, is for
// src/headless/__tests__/guide-examples.test.ts.
//
// Usage: node scripts/gen-guide.mjs [--check]
//
// With --check, as in the unit test guide-pages.test.ts, nothing is written: it
// fails where what is committed is not what it would write.

import { existsSync, readFileSync } from 'node:fs'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, posix, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'
import prettier from 'prettier'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const skillsDir = join(root, 'skills')
const pagesFile = join(root, 'src/headless/tools/guide/pages.gen.ts')

/** The skill that the guide begins with. */
const FIRST = 'make-music'

/** The longest page, in characters: one call is to cost a model little. */
const LONGEST_PAGE = 6000
/** The longest sentence in the list of topics. */
const LONGEST_ABOUT = 140

// What the specification of skills asks for (https://agentskills.io/specification.md).
const LONGEST_SKILL_LINES = 500
const LONGEST_NAME = 64
const LONGEST = { description: 1024, compatibility: 500 }
const HEAD_FIELDS = ['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools']

const SKILL_FILE = /^([^/]+)\/SKILL\.md$/
const PAGE_FILE = /^([^/]+)\/references\/[^/]+\.md$/

const inEnglish = (number) => number.toLocaleString('en')
const said = (text) => JSON.stringify(text)

// --- What is written in a page -------------------------------------------------------

/** Blocks and spans of code, in which nothing means anything here. A span ends in its own paragraph. */
const CODE =
  /^( *)(`{3,})[^\n]*\n(?:[\s\S]*?\n)??\1\2[ \t]*$|(`+)(?!`)(?:(?!\n\n)[\s\S])+?(?<!`)\3(?!`)/gm
/** What stands in for one while the rest is worked on: a sign that no text has. */
const HELD = /\uE000(\d+)\uE000/g

/** Works on a text without its code. */
function besideCode(text, work) {
  const code = []
  const rest = text.replace(CODE, (one) => `\uE000${code.push(one) - 1}\uE000`)
  return work(rest).replace(HELD, (_, number) => code[number])
}

const GETTING = /<!-- getting the tools -->[\s\S]*?<!-- \/getting the tools -->/g
const KINDS = /<!-- kinds: (.*?) -->[\s\S]*?<!-- \/kinds -->/g
const MARK = /<!--\s*([\s\S]*?)\s*-->/g
const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g
const HEAD = /^---\n([\s\S]*?)\n---\n/

const topicOf = (path) => SKILL_FILE.exec(path)?.[1] ?? posix.basename(path, '.md')
const isElsewhere = (target) => /^[a-z][a-z0-9+.-]*:/i.test(target)

/** The pages that a file leads to, by their paths, in the order in which it names them. */
function linksIn(text, path) {
  const links = []
  besideCode(text, (rest) =>
    rest.replace(LINK, (_, __, target) => {
      if (!isElsewhere(target)) links.push({ target, to: posix.join(posix.dirname(path), target) })
      return ''
    }),
  )
  return links
}

/** A file as a page of the guide. */
function pageText(text, path) {
  const page = besideCode(text.replace(HEAD, ''), (rest) =>
    rest
      .replace(GETTING, '')
      .replace(MARK, '')
      .replace(LINK, (link, words, target) => {
        if (isElsewhere(target)) return link
        const topic = topicOf(posix.join(posix.dirname(path), target))
        const asked = `topic ${said(topic)}`
        return words === topic ? asked : `${words} (${asked})`
      })
      .replace(/\n{3,}/g, '\n\n'),
  )
  return page.trim()
}

/** The sentence a page begins with, under its title. Nothing where it begins with anything else. */
function aboutOf(page) {
  const [, first = ''] = page.split(/\n{2,}/)
  if (/^(?:[-*+>|#]|\d+[.)]\s|```)/.test(first)) return undefined
  return /^.+?[.!?](?=\s|$)/s.exec(first)?.[0].replace(/\s+/g, ' ')
}

// --- What is wrong with one ------------------------------------------------------------

/** A text that is nothing else in YAML, where it stands behind the name of its field. */
const PLAIN = /^[\p{L}\p{N}](?:(?!: | #).)*[^:\s]$|^[\p{L}\p{N}]$/u

/** The fields at the head of a skill, and what is wrong with them. */
function readHead(text, wrong) {
  const [, head] = HEAD.exec(text) ?? []
  if (head === undefined) {
    wrong('does not begin with its name and its description between two lines of ---')
    return undefined
  }
  const fields = {}
  for (const line of head.split('\n')) {
    // What belongs to a person's own `metadata` is nobody's concern here.
    if (/^ +\S/.test(line)) continue
    const [, name, value] = /^([\w-]+):(?: +(.*?))?\s*$/.exec(line) ?? []
    if (name === undefined || !HEAD_FIELDS.includes(name)) {
      wrong(
        `has ${said(name ?? line)} at its head, and a skill has ${HEAD_FIELDS.join(', ')} there`,
      )
      continue
    }
    fields[name] = value ?? ''
    if (name === 'metadata' || value === undefined || PLAIN.test(value)) continue
    try {
      fields[name] = unquoted(value)
    } catch {
      wrong(`has a ${said(name)} that is something else in YAML: put it between quotes`)
    }
  }
  return fields
}

/** A text of YAML without its quotes, which are of two kinds. It throws where there are none. */
const unquoted = (value) =>
  /^'(?:[^']|'')*'$/.test(value)
    ? value.slice(1, -1).replaceAll("''", "'")
    : String(JSON.parse(value))

function checkHead(text, folder, wrong) {
  const fields = readHead(text, wrong)
  if (!fields) return
  const { name } = fields
  if (name !== folder) {
    wrong(`says that its name is ${said(name ?? '')}, and it is in the folder ${said(folder)}`)
  } else if (name.length > LONGEST_NAME || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) {
    wrong(
      `has the name ${said(name)}, and one is of small letters and digits with single dashes between them, ${LONGEST_NAME} at most`,
    )
  }
  if (!fields.description) wrong('has no description: what it does, and when it is to be used')
  for (const [field, most] of Object.entries(LONGEST)) {
    const { length = 0 } = fields[field] ?? ''
    if (length > most) {
      wrong(
        `has a ${field} of ${inEnglish(length)} characters, and ${inEnglish(most)} are the most`,
      )
    }
  }
  const lines = text.split('\n').length
  if (lines > LONGEST_SKILL_LINES) {
    wrong(
      `is ${lines} lines long, and a skill is under ${LONGEST_SKILL_LINES} lines: move a part of it to references/`,
    )
  }
}

/** What is wrong with the marks of a text, as it is once all that is written here is in it. */
function checkMarks(text, wrong) {
  besideCode(text, (rest) => {
    if (hasIndentedCode(rest)) {
      wrong('has code that is only indented, which no test runs: put it between ``` marks')
    }
    const left = rest.replace(GETTING, '').replace(KINDS, '')
    for (const [mark, what] of left.matchAll(MARK)) {
      const [name] = what.split(':')
      wrong(
        ['getting the tools', 'kinds'].includes(name)
          ? `has ${mark} and no <!-- /${name} --> behind it`
          : `has ${mark}, which means nothing here`,
      )
    }
    return ''
  })
}

/** Whether a text has a block that Markdown takes for code by its four spaces. What belongs to a list has them too. */
function hasIndentedCode(text) {
  const blocks = text.split(/\n{2,}/)
  return blocks.some((block, index) => {
    if (!block.startsWith('    ')) return false
    const over = blocks.slice(0, index).findLast((before) => !before.startsWith('  '))
    return !/^(?:[-*+]|\d+[.)]) /.test(over ?? '')
  })
}

function checkPage(page, wrong) {
  const about = aboutOf(page)
  if (!/^# \S/.test(page)) wrong('does not begin with a title: # What it is called')
  else if (about === undefined) {
    wrong('does not say in a sentence what it is about, right under its title')
  } else if (about.length > LONGEST_ABOUT) {
    wrong(
      `begins with a sentence of ${about.length} characters, which stands for it in the list of topics: ${LONGEST_ABOUT} are the most`,
    )
  }
}

// --- All of them --------------------------------------------------------------------------

/** The skills that some files belong to, in the order in which they are listed. */
const skillsOf = (paths) =>
  [...new Set(paths.map((path) => path.split('/')[0]))].sort(
    (a, b) => Number(b === FIRST) - Number(a === FIRST) || (a < b ? -1 : 1),
  )

/** The files in the order in which their pages are listed: each skill, and then what it names. */
function inOrder(files, links) {
  const all = [...files.keys()]
  return skillsOf(all).flatMap((skill) => {
    const file = `${skill}/SKILL.md`
    const named = [...new Set((links.get(file) ?? []).map(({ to }) => to))]
    const its = all.filter((path) => PAGE_FILE.exec(path)?.[1] === skill).sort()
    const listed = named.filter((path) => its.includes(path))
    return [file, ...listed, ...its.filter((path) => !listed.includes(path))]
  })
}

/** Writes what the code knows of the kinds of a layer between the marks that name them. */
function withKinds(files, kinds, { problems, wrongIn }) {
  const named = new Set()
  const filled = files.map(([path, text]) => [
    path,
    besideCode(text, (rest) =>
      rest.replace(KINDS, (_, list) => {
        const names = list.split(', ')
        const known = names.filter((name) => Object.hasOwn(kinds, name))
        for (const name of names) {
          named.add(name)
          if (known.includes(name)) continue
          wrongIn(path)(`names the kind ${said(name)}, and there is none`)
        }
        const all = known.map((name) => kinds[name])
        return [`<!-- kinds: ${list} -->`, ...all, '<!-- /kinds -->'].join('\n\n')
      }),
    ),
  ])
  const left = Object.keys(kinds).filter((name) => !named.has(name))
  if (left.length > 0) {
    problems.push(`No page has ${left.join(', ')} between <!-- kinds: … --> marks.`)
  }
  return filled
}

/** Writes into every skill how the tools are got, as the first one says it. */
function withTools(files) {
  const texts = new Map(files)
  const [first] = skillsOf([...texts.keys()])
  const [getting] = texts.get(`${first}/SKILL.md`)?.match(GETTING) ?? []
  if (getting === undefined) return files
  return files.map(([path, text]) => [path, text.replace(GETTING, () => getting)])
}

/**
 * What the files under skills/ come to, each by its path from there: the same
 * files, formatted and with what is written here in them, the pages of the
 * guide, and all that is wrong with them, in whole sentences.
 */
export async function guideOf(written, kinds = {}) {
  const problems = []
  const wrongIn = (path) => (what) => void problems.push(`skills/${path} ${what}.`)

  const isPage = (path) => SKILL_FILE.test(path) || PAGE_FILE.test(path)
  for (const path of written.keys()) {
    if (isPage(path)) continue
    wrongIn(path)(
      'is read by nobody: a page is skills/<skill>/SKILL.md or lies in references/ beside that',
    )
  }
  const ours = [...written].filter(([path]) => isPage(path))
  for (const [path, text] of ours) {
    // To be formatted is to be closed, with all that stands behind it in it.
    besideCode(text, (rest) => {
      if (/^ *```/m.test(rest)) wrongIn(path)('has a block of code that is not closed')
      return ''
    })
  }
  const filled = withKinds(withTools(ours), kinds, { problems, wrongIn })
  const files = new Map(
    await Promise.all(
      filled.map(async ([path, text]) => [path, await format(join(skillsDir, path), text)]),
    ),
  )

  const links = new Map([...files].map(([path, text]) => [path, linksIn(text, path)]))
  const topics = new Map()
  const pages = inOrder(files, links).map((path) => {
    const wrong = wrongIn(path)
    const text = files.get(path) ?? ''
    const page = pageText(text, path)
    const topic = topicOf(path)
    const [, folder] = SKILL_FILE.exec(path) ?? []

    if (folder !== undefined) {
      checkHead(text, folder, wrong)
      if (!text.includes('<!-- getting the tools -->')) {
        wrong(
          'does not say how to get the tools: put <!-- getting the tools --> and <!-- /getting the tools --> under its first sentence, and what the first skill says there is written between them',
        )
      }
    }
    checkMarks(text, wrong)
    checkPage(page, wrong)
    for (const { target, to } of links.get(path) ?? []) {
      if (!files.has(to)) wrong(`leads to ${target}, and there is no such page`)
    }
    const beside = `${path.split('/')[0]}/SKILL.md`
    if (folder === undefined && !links.get(beside)?.some(({ to }) => to === path)) {
      wrong(`is named nowhere in skills/${beside}, so nobody who reads that finds it`)
    }
    if (topics.has(topic)) {
      wrong(
        `has the name of skills/${topics.get(topic)}, and a page is asked for by its name alone`,
      )
    } else topics.set(topic, path)
    return { path, topic, text: page }
  })

  const [first, ...others] = pages
  const unnamed = others.filter(({ topic }) => !first.text.includes(`topic ${said(topic)}`))
  if (unnamed.length > 0) first.text += `\n\n${listOf(unnamed)}`
  for (const { path, text } of pages) {
    if (text.length <= LONGEST_PAGE) continue
    wrongIn(path)(
      `is ${inEnglish(text.length)} characters long as a page of the guide, and ${inEnglish(LONGEST_PAGE)} are the most: move a part of it to a page of its own`,
    )
  }
  return { files, pages: pages.map(({ topic, text }) => ({ topic, text })), problems }
}

/** The pages that the first does not name in its text, for the end of that one. */
const listOf = (pages) =>
  [
    '## More topics',
    '',
    `Each topic named above is a page, and so are these. \`music_guide\` answers with one when it is sent, as in \`{"topic": ${said(pages[0].topic)}}\`:`,
    '',
    ...pages.map(({ topic, text }) => `- ${topic}: ${aboutOf(text) ?? ''}`),
  ].join('\n')

// --- What the code knows ---------------------------------------------------------------------

/** How long each of them lasts. */
const LASTS = {
  'goes on': 'It goes on for its `seconds`.',
  'rings out': 'It ends by itself.',
  'as asked': 'It comes once, or again and again for its `seconds`.',
}

/** Every kind of a sound effect's layer, with all that can be said of it. */
async function kindsInCode() {
  const { KINDS: kinds, handleSaid } = await sources()
  return Object.fromEntries(
    Object.entries(kinds).map(([name, { about, lasts, handles }]) => [
      name,
      [
        `## ${name}`,
        `${about} ${LASTS[lasts]}`,
        Object.entries(handles)
          .map(([handle, what]) => `- ${handleSaid(handle, what)}`)
          .join('\n'),
      ].join('\n\n'),
    ]),
  )
}

/** What is needed of the sources, as one script in a folder of its own. */
async function sources() {
  const folder = await mkdtemp(join(tmpdir(), 'live-mix-guide-'))
  const outfile = join(folder, 'sources.mjs')
  try {
    await build({
      stdin: {
        contents: `
          export { KINDS } from './src/headless/sound/kinds'
          export { handleSaid } from './src/headless/tools/say-settings'`,
        resolveDir: root,
      },
      ...{ outfile, bundle: true, format: 'esm', platform: 'node', target: 'es2022' },
    })
    return await import(pathToFileURL(outfile).href)
  } finally {
    await rm(folder, { recursive: true })
  }
}

// --- What is written ------------------------------------------------------------------------------

/** All Markdown under skills/, by its path from there. */
async function writtenFiles() {
  const all = await readdir(skillsDir, { recursive: true })
  const paths = all
    .map((path) => path.replaceAll('\\', '/'))
    .filter((path) => path.endsWith('.md'))
    .sort()
  return new Map(
    await Promise.all(
      paths.map(async (path) => [path, await readFile(join(skillsDir, path), 'utf8')]),
    ),
  )
}

const inTemplate = (text) => `\`${text.replace(/\\|`|\$(?=\{)/g, '\\$&')}\``

const pagesModule = (
  pages,
) => `// Generated by scripts/gen-guide.mjs from the Markdown under skills/. Do not edit.

import { type GuidePage } from './page'

export const GUIDE_PAGES: readonly GuidePage[] = [
${pages.map(({ topic, text }) => `  { topic: ${said(topic)}, text: ${inTemplate(text)} },`).join('\n')}
]
`

async function format(path, source) {
  const config = (await prettier.resolveConfig(path)) ?? {}
  return prettier.format(source, { ...config, filepath: path })
}

/** What is to lie at each path. */
async function generate() {
  const written = await writtenFiles()
  const { files, pages, problems } = await guideOf(written, await kindsInCode())
  if (problems.length > 0) {
    throw new Error(
      ['gen-guide: the guide cannot be made.', ...problems.map((each) => `- ${each}`)].join('\n'),
    )
  }
  const outputs = [
    ...[...files].map(([path, text]) => [join(skillsDir, path), text]),
    [pagesFile, await format(pagesFile, pagesModule(pages))],
  ]
  return { pages, outputs }
}

const isStale = ([path, source]) => !existsSync(path) || readFileSync(path, 'utf8') !== source

/** The files that are not what would be written, by their paths in the repository. */
export async function staleOutputs() {
  const { outputs } = await generate()
  return outputs.filter(isStale).map(([path]) => relative(root, path))
}

async function main() {
  if (process.argv.includes('--check')) {
    const stale = await staleOutputs()
    if (stale.length > 0) {
      console.error('gen-guide: stale generated files (run node scripts/gen-guide.mjs):')
      for (const path of stale) console.error(`  ${path}`)
      process.exit(1)
    }
    console.log('gen-guide: generated files are up to date')
    return
  }
  const { pages, outputs } = await generate()
  const stale = outputs.filter(isStale)
  for (const [path, source] of stale) await writeFile(path, source)
  console.log(`gen-guide: ${pages.length} page(s), ${stale.length} file(s) written`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(error.message ?? error)
    process.exit(1)
  })
}
