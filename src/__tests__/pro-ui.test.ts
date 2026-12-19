// `pro-ui/` is a copy of one commit elsewhere (docs/pro-ui.md). A change made
// to it here would be lost with the next copy, so this fails before that.

import { readdirSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../core/json'

// @ts-expect-error a script, which has no types
import { hashOfProUi as untyped } from '../../scripts/bring-pro-ui.mjs'

const hashOfProUi = untyped as () => string
const root = new URL('../../', import.meta.url)
const json = (path: string) => JSON.parse(readFileSync(new URL(path, root), 'utf8')) as JsonObject

describe('Pro UI', () => {
  it('is as the commit has it that it was brought from', () => {
    const { commit, hash } = json('pro-ui/FROM.json')
    expect(commit).toMatch(/^[0-9a-f]{40}$/)
    expect(hashOfProUi()).toBe(hash)
  })

  it('has an entry of the package for each part, and for each of its own', () => {
    const { exports } = json('package.json')
    const parts = readdirSync(new URL('pro-ui/src/parts', root)).map((f) => f.replace('.js', ''))
    const own = Object.keys(json('pro-ui/package.json').exports as JsonObject).map((name) =>
      name.slice(1),
    )
    for (const name of [...own, ...parts.map((part) => `/${part}`)]) {
      expect(exports, name).toHaveProperty([`./pro-ui${name}`])
    }
  })
})
