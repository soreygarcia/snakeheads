// Checks that every dependency (runtime and build tools) uses an approved
// open-source license, and writes the full license texts of the libraries that
// are bundled into the app to public/THIRD_PARTY_LICENSES.txt.
// Run with `npm run licenses` (it also runs before every build).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** OSI-approved licenses we accept. Anything else fails the build. */
const ALLOWED = new Set(['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'MPL-2.0', '0BSD', 'CC0-1.0']);

const root = fileURLToPath(new URL('..', import.meta.url));
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));

const problems = [];
const bundled = [];
for (const [path, info] of Object.entries(lock.packages)) {
  if (!path) continue;
  const name = path.split('node_modules/').pop();
  const license = info.license ?? '(none)';
  const ok = license.split(/\s+OR\s+/).some((l) => ALLOWED.has(l.replace(/[()]/g, '')));
  if (!ok) problems.push(`${name}@${info.version}: ${license}`);
  if (!info.dev) bundled.push({ name, version: info.version, license, dir: join(root, path) });
}

if (problems.length) {
  console.error('Dependencies with a license that is not on the open-source allow list:');
  for (const p of problems) console.error('  ' + p);
  process.exit(1);
}

function licenseText(dir) {
  const file = readdirSync(dir).find((f) => /^(license|licence|copying)(\.|$)/i.test(f));
  return file ? readFileSync(join(dir, file), 'utf8').trim() : null;
}

bundled.sort((a, b) => a.name.localeCompare(b.name));
const sections = bundled.map(({ name, version, license, dir }) => {
  const text = existsSync(dir) ? licenseText(dir) : null;
  if (!text) problems.push(`${name}: no license file found`);
  return `${'='.repeat(78)}\n${name} ${version} (${license})\nhttps://www.npmjs.com/package/${name}\n${'-'.repeat(78)}\n${text ?? ''}\n`;
});
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}

const header = `SnakeHeads includes the following open-source software.
Thank you to their authors and contributors.
`;
writeFileSync(join(root, 'public', 'THIRD_PARTY_LICENSES.txt'), `${header}\n${sections.join('\n')}`);
console.log(`licenses: ${Object.keys(lock.packages).length - 1} packages checked, ${bundled.length} bundled notices written.`);
