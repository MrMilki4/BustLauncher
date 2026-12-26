const asar = require('@electron/asar');
const fs = require('fs');
const path = require('path');

const pkg = process.argv[2] || 'resources/app.asar';
const list = asar.listPackage(pkg);
const files = [];
const dirs = [];
for (const entry of list) {
  const norm = entry.replace(/^[\\/]+/, '').replace(/\\/g, '/');
  try {
    const st = asar.statFile(pkg, norm);
    if (st && typeof st.size === 'number') files.push(norm); else dirs.push(norm);
  } catch (e) {
    dirs.push(norm);
  }
}
const local = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    const rel = path.relative('asar_extract', p).split(path.sep).join('/');
    if (e.isDirectory()) walk(p); else local.push(rel);
  }
})('asar_extract');

console.log('pkg', pkg, 'files', files.length, 'local', local.length);
console.log('onlyAsar:', files.filter((f) => !local.includes(f)).slice(0, 40));
console.log('onlyLocal:', local.filter((f) => !files.includes(f)).slice(0, 40));
const unpacked = list.filter((s) => s.includes('app.asar.unpacked'));
console.log('unpacked refs:', unpacked.slice(0, 10), 'exists:', fs.existsSync(pkg + '.unpacked'));
