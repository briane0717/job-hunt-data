// Step 19: after the fixes, list again the Workable postings the scam check leaves out (title, company, the sentence that tripped it).
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { plainText, scamText } from '../collector/scam.mjs';
const curl = spawn('curl', ['-sS', '--fail', '--compressed', '--max-time', '1500', '-A', 'Mozilla/5.0', 'https://www.workable.com/boards/workable.xml']);
const tag = (b, name) => { const m = b.match(new RegExp(`<${name}>\\s*(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?\\s*</${name}>`)); return m ? m[1].trim() : ''; };
const dec = new TextDecoder();
let buf = '';
const out = [];
for await (const chunk of curl.stdout) {
  buf += dec.decode(chunk, { stream: true });
  let end;
  while ((end = buf.indexOf('</job>')) >= 0) {
    const block = buf.slice(buf.lastIndexOf('<job>', end), end);
    buf = buf.slice(end + 6);
    const place = [tag(block, 'city'), tag(block, 'state')].join(', ');
    const d = tag(block, 'description');
    if (!scamText(d, place)) continue;
    const t = plainText(d);
    const why = t.split(/(?<=[.!?])\s+|\n+/).find((s) => scamText(s, place)) || t.slice(0, 300);
    out.push(`${tag(block, 'title')} | ${tag(block, 'company')} | ${tag(block, 'country')} ${place} | ${tag(block, 'url')}\n   ${why.slice(0, 400)}`);
  }
}
writeFileSync('probe/out/scam-workable.txt', out.join('\n') + '\n');
