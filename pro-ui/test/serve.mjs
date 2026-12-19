import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
export const serve = (root, port = 0) => new Promise((ok) => {
  const s = createServer(async (q, a) => {
    try { const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); const b = await readFile(join(root, p)); a.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' }); a.end(b); } catch { a.writeHead(404); a.end(); }
  }).listen(port, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, close: () => s.close() }));
});
