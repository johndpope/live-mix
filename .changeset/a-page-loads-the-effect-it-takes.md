---
'@kieranklaassen/live-mix': patch
---

A page that takes one effect out of `./dsp` loads that effect. It loaded every
device, preset, sound and chain of the entry with it, 2.1 MB of script. With the
bundler that Vite builds with, a reverb alone is 50 KB minified now, and the
engine with it 252 KB. esbuild still keeps the records of the other devices: 974
KB with the engine, where it was 2.3 MB. `pnpm pack:check` holds a page with one
effect to 64 KB.
