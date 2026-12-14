import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../pointoff/index.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
if (!scripts.length) throw new Error('Application scripts not found');
for (const [i, script] of scripts.entries()) new vm.Script(script[1], { filename: `pointoff/index.html:script${i + 1}` });
console.log(`PASS ${scripts.length} application scripts parse`);
