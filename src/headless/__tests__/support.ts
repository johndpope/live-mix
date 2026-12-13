// The library's own files for tests that run its sources, where they lie in
// other places than in a build: device modules as they are committed, and
// worklets bundled as the build bundles them.

import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

import { setAssetReader } from '../../dsp/assets'

const dsp = new URL('../../dsp/', import.meta.url)

async function bundled(worklet: string): Promise<Uint8Array<ArrayBuffer>> {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL(`worklets/${worklet}.processor.ts`, dsp))],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    write: false,
  })
  return new Uint8Array(outputFiles[0].contents)
}

export function readAssetsFromSource(): void {
  const worklets = new Map<string, Promise<Uint8Array<ArrayBuffer>>>()
  setAssetReader((href) => {
    const [, kind, name] = /\/(wasm|worklets)\/([^/]+)\.\w+$/.exec(href) ?? []
    if (kind === 'wasm') return readFile(new URL(`wasm/${name}.wasm`, dsp))
    if (kind !== 'worklets') return undefined
    const worklet = worklets.get(name) ?? bundled(name)
    worklets.set(name, worklet)
    return worklet
  })
}
