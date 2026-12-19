// The demo as one file, for a place that takes one page: `node demo/page.mjs <out>`
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const { rolldown } = await import(process.env.ROLLDOWN ?? 'rolldown');
const text = (f) => readFileSync(f, 'utf8');
const { output } = await (await rolldown({ input: 'demo/demo.js' })).generate({ format: 'esm', minify: true });
const about = 'A working library of controls for professional software: knobs, faders, number fields, a timeline, a stage and curves, all dragged, turned, typed and undone the same way. Four views, a video editor, a sound view, an ambient music room and every control, dark or light. Also called a component gallery, a design system or a storybook.';
const parts = readdirSync('demo/parts').filter((f) => f.endsWith('.html')).map((f) => `<template id="part-${f.slice(0, -5)}">${text(`demo/parts/${f}`)}</template>`).join('\n');
writeFileSync(process.argv[2], text('demo/index.html')
  .replace('</body>', () => `${parts}\n</body>`)
  .replace(/<title>.*<\/title>/, (t) => `${t}\n<meta name="claude:search" content="${about}">`)
  .replace(/<link rel="stylesheet" href="\.\.\/dist[^>]*>/, () => `<style>${text('dist/pro-ui.css')}</style>`)
  .replace(/<link rel="stylesheet" href="demo[^>]*>/, () => `<style>${text('demo/demo.css')}</style>`)
  .replace(/<script [^>]*demo\.js"><\/script>/, () => `<script type="module">${output[0].code.replaceAll('</script', '<\\/script')}</script>`));
