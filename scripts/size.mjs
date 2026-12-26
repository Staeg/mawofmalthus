// Fails the build when the download budget in PLAN.md is exceeded.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk('dist').map(p => ({ p, z: gzipSync(readFileSync(p)).length }));
const html = readFileSync('dist/index.html', 'utf8');
const total = files.reduce((a, f) => a + f.z, 0);
const menu = files.filter(f => f.p.endsWith('index.html') || html.includes(f.p.split(/[\\/]/).pop())).reduce((a, f) => a + f.z, 0);
for (const f of files.sort((a, b) => b.z - a.z)) console.log((f.z / 1024).toFixed(1).padStart(8) + ' KB  ' + f.p);
console.log(`menu ${(menu / 1024).toFixed(1)} KB (max 400), total ${(total / 1024).toFixed(1)} KB (max 1024)`);
if (menu > 400 * 1024 || total > 1024 * 1024) { console.error('Size budget exceeded'); process.exit(1); }
