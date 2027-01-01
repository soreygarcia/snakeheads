// For the double-click files: 0 when everything is ready to open, 3 when `npm ci` is needed, 4 when Node.js is too old.
import { readFileSync } from 'node:fs';

const [major, minor] = process.versions.node.split('.').map(Number);
if (!((major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major > 22)) process.exit(4);

const packages = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')).packages;
try {
  const wanted = packages('../package-lock.json');
  const have = packages('../node_modules/.package-lock.json');
  // Those for other systems are left out when installing.
  const ready = Object.entries(wanted).every(([name, x]) => !name || (have[name] ? have[name].version === x.version : x.optional || x.peer));
  process.exit(ready ? 0 : 3);
} catch {
  process.exit(3);
}
