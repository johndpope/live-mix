// Pictures of a piece of markup, to look at what was made:
//   node test/look.mjs sheet.html out.png [--scheme paper] [--size finger] [--width 900] [--forced yes] [--run "code"] [--lib tmp/out/pro-ui.js]
// `sheet.html` holds only what goes in the body. `--run` runs in the page after it, with `ui` there.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [sheet, out, ...rest] = process.argv.slice(2), how = {};
for (let i = 0; i < rest.length; i += 2) how[rest[i].slice(2)] = rest[i + 1];
const site = await serve(new URL('..', import.meta.url).pathname), browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(how.width ?? 900), height: Number(how.height ?? 600) }, deviceScaleFactor: 1.5, hasTouch: how.size === 'finger', ...(how.forced && { forcedColors: 'active', colorScheme: 'dark' }) });
page.on('pageerror', (e) => console.log('error:', e.message)); page.on('console', (m) => /error|warn/.test(m.type()) && console.log(m.type(), m.text()));
await page.goto(`${site.url}/test/blank.html${how.lib ? `?lib=${how.lib}` : ''}`);
await page.waitForFunction(() => window.ready);
await page.evaluate(async ([html, { scheme = 'graphite', size, run }]) => {
  Object.assign(document.documentElement.dataset, { proScheme: scheme, ...(size && { proSize: size }) });
  document.body.style.cssText = 'margin:0;padding:16px;background:var(--pro-ground);color:var(--pro-text);font:var(--pro-text-size)/var(--pro-leading) var(--pro-font)';
  document.querySelector('#at').innerHTML = html;
  if (run) await new Function('ui', `return (async () => { ${run} })()`)(window.ui);
  await new Promise((r) => setTimeout(r, 300));
}, [readFileSync(sheet, 'utf8'), how]);
if (how.forced) await page.setViewportSize({ width: Number(how.width ?? 900), height: await page.evaluate(() => document.body.scrollHeight) });
await page.screenshot({ path: out, fullPage: !how.forced });
await browser.close(); site.close();
