// Adds a content hash to every local script and stylesheet address, so a browser
// never mixes files from two releases. Run before each commit: npm run stamp
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const hash = (file) => createHash('sha256').update(readFileSync(file, 'utf8').replaceAll('\r\n', '\n')).digest('hex').slice(0, 8);
const stamp = (file, pattern) => {
  const before = readFileSync(file, 'utf8');
  const after = before.replace(pattern, (_, open, path) => `${open}${path}?v=${hash(path)}`);
  if (after !== before) writeFileSync(file, after);
};
// app.js loads one bundle itself, so it is stamped first.
stamp('js/app.js', /(s\.src = ')(js\/[\w.-]+\.js)(?:\?v=\w+)?/g);
stamp('index.html', /((?:src|href)=")((?:js|css|vendor)\/[\w./-]+\.(?:js|css))(?:\?v=\w+)?/g);
