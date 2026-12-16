// The files that make this repository a plug-in of an agent program, which no
// compiler and no other test reads: that they say what is so here, and that the
// skills are where such a program looks for them.

import { readdir, readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'

const root = new URL('../../', import.meta.url)

interface Package {
  readonly name: string
  readonly license: string
  readonly bin: Readonly<Record<string, string>>
  readonly files: readonly string[]
}
interface Plugin {
  readonly name: string
  readonly license: string
  readonly mcpServers: Readonly<Record<string, { command: string; args: readonly string[] }>>
}
interface Marketplace {
  readonly name: string
  readonly plugins: readonly { readonly name: string; readonly source: string }[]
}

const read = async <T>(path: string): Promise<T> =>
  JSON.parse(await readFile(new URL(path, root), 'utf8')) as T

const ofPackage = () => read<Package>('package.json')
const ofPlugin = () => read<Plugin>('.claude-plugin/plugin.json')

describe('the repository as a plug-in', () => {
  it('has the name of its program, and is offered under it from the root', async () => {
    const [{ bin, license }, plugin] = await Promise.all([ofPackage(), ofPlugin()])
    expect(Object.keys(bin)).toEqual([plugin.name])
    expect(plugin.license).toBe(license)
    const { name, plugins } = await read<Marketplace>('.claude-plugin/marketplace.json')
    expect(name).toBe(plugin.name)
    expect(plugins.map((each) => [each.name, each.source])).toEqual([[plugin.name, './']])
  })

  it('starts the server of the package that it is, and nothing else', async () => {
    const [{ name }, plugin] = await Promise.all([ofPackage(), ofPlugin()])
    expect(plugin.mcpServers).toEqual({
      [plugin.name]: { command: 'npx', args: ['-y', name, 'mcp'] },
    })
  })

  it('offers its server to who installs the plug-in, and not to who works on this repository', async () => {
    // A program that opens the repository reads this file at its root and starts what it names.
    await expect(read('.mcp.json')).rejects.toThrow('ENOENT')
  })

  it('has skills, which the package brings as well', async () => {
    const skills = await readdir(new URL('skills/', root))
    expect(skills).toContain('make-music')
    expect((await ofPackage()).files).toContain('skills')
  })
})
