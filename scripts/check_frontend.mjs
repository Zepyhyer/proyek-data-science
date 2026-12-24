import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FRONTEND = path.join(ROOT, 'frontend');
const require = createRequire(path.join(FRONTEND, 'package.json'));
const esbuild = require('esbuild');

const srcFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(jsx?|mjs)$/.test(entry.name)) srcFiles.push(full);
  }
}
walk(path.join(FRONTEND, 'src'));

const errors = [];
for (const file of srcFiles) {
  const code = fs.readFileSync(file, 'utf8');
  if (code.includes('dangerouslySetInnerHTML') || /\beval\s*\(/.test(code)) {
    errors.push(`${path.relative(ROOT, file)}: penggunaan pola tidak aman (dangerouslySetInnerHTML/eval)`);
  }
  for (const m of code.matchAll(/<label\b([^>]*)>([\s\S]*?)<\/label>/g)) {
    const [, attrs, body] = m;
    if (!/htmlFor\s*=/.test(attrs) && !/<(input|select|textarea|Select|S)\b/.test(body)) {
      const line = code.slice(0, m.index).split('\n').length;
      errors.push(`${path.relative(ROOT, file)}:${line}: <label> tanpa htmlFor atau kontrol form di dalamnya`);
    }
  }
}

// Verify full bundle parse with esbuild
esbuild.buildSync({
  entryPoints: [path.join(FRONTEND, 'src', 'main.jsx')],
  bundle: true,
  write: false,
  format: 'esm',
  loader: { '.css': 'empty' },
});

if (errors.length) {
  console.error('Frontend check gagal:\n' + errors.join('\n'));
  process.exit(1);
}
console.log(`PASS check_frontend.mjs: ${srcFiles.length} file JSX/JS terverifikasi bersih.`);
