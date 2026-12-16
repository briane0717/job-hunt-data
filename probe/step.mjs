// Step 16: sample job descriptions to design the scam and junk filter (Dec 16 2026).
// Reads full descriptions from Workable's feed (US), every Lever board the collector knows, a random
// 400 Greenhouse and 200 Ashby boards, and the remote job boards the app reads live.
// Saves one gzipped file: [{s: source, c: company, t: title, l: place, d: description text (first 2500 chars)}].
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const UA = 'Mozilla/5.0 (job-hunt-data probe)';
const targets = JSON.parse(readFileSync('probe/scam-targets.json', 'utf8'));
const out = [];
const log = [];
const text = (h) =>
  String(h || '')
    .replace(/<br\s*\/?>|<\/(p|li|div|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim()
    .slice(0, 2500);
const add = (s, c, t, l, d) => out.push({ s, c: String(c || ''), t: String(t || ''), l: String(l || ''), d: text(d) });
const getJson = async (url) => {
  const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
};
async function pool(items, fn, n = 8) {
  let i = 0, ok = 0, bad = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) {
      const it = items[i++];
      try { await fn(it); ok++; } catch { bad++; }
    }
  }));
  return `${ok} ok, ${bad} failed`;
}

// Workable: one big XML feed with descriptions.
async function workable() {
  const curl = spawn('curl', ['-sS', '--fail', '--compressed', '--max-time', '1500', '-A', UA, 'https://www.workable.com/boards/workable.xml']);
  const tag = (b, name) => {
    const m = b.match(new RegExp(`<${name}>\\s*(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?\\s*</${name}>`));
    return m ? m[1].trim() : '';
  };
  const dec = new TextDecoder();
  let buf = '', n = 0;
  const seen = new Set();
  for await (const chunk of curl.stdout) {
    buf += dec.decode(chunk, { stream: true });
    let end;
    while ((end = buf.indexOf('</job>')) >= 0) {
      const block = buf.slice(buf.lastIndexOf('<job>', end), end);
      buf = buf.slice(end + 6);
      const country = tag(block, 'country').toLowerCase().replace(/[^a-z]/g, '');
      if (country && !['us', 'usa', 'unitedstates', 'unitedstatesofamerica'].includes(country)) continue;
      const url = tag(block, 'url');
      if (seen.has(url)) continue;
      seen.add(url);
      add('workable', tag(block, 'company'), tag(block, 'title'), [tag(block, 'city'), tag(block, 'state')].filter(Boolean).join(', '), tag(block, 'description'));
      n++;
    }
  }
  return `${n} jobs`;
}

const steps = {
  workable,
  lever: () => pool(targets.lever, async (slug) => {
    for (const j of await getJson(`https://api.lever.co/v0/postings/${slug}?mode=json`))
      add('lever', slug, j.text, j.categories?.location, [j.descriptionPlain, ...(j.lists || []).map((x) => x.text + '\n' + x.content), j.additionalPlain].join('\n'));
  }),
  greenhouse: () => pool(targets.greenhouse, async (slug) => {
    const d = await getJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`);
    for (const j of d.jobs || []) add('greenhouse', j.company_name || slug, j.title, j.location?.name, j.content?.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
  }),
  ashby: () => pool(targets.ashby, async (slug) => {
    const d = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
    for (const j of d.jobs || []) add('ashby', slug, j.title, j.location, j.descriptionPlain || j.descriptionHtml);
  }),
  remotive: async () => { const d = await getJson('https://remotive.com/api/remote-jobs'); for (const j of d.jobs) add('remotive', j.company_name, j.title, j.candidate_required_location, j.description); return d.jobs.length; },
  jobicy: async () => { const d = await getJson('https://jobicy.com/api/v2/remote-jobs?count=100&geo=usa'); for (const j of d.jobs) add('jobicy', j.companyName, j.jobTitle, j.jobGeo, j.jobDescription); return d.jobs.length; },
  remoteok: async () => { const d = (await getJson('https://remoteok.com/api')).slice(1); for (const j of d) add('remoteok', j.company, j.position, j.location, j.description); return d.length; },
  himalayas: async () => { const d = await getJson('https://himalayas.app/jobs/api/search?country=US'); const js = d.jobs || []; for (const j of js) add('himalayas', j.companyName, j.title, (j.locationRestrictions || []).join(', '), j.description || j.excerpt); return js.length; },
  workingnomads: async () => { const d = await getJson('https://www.workingnomads.com/api/exposed_jobs/'); for (const j of d) add('workingnomads', j.company_name, j.title, j.location, j.description); return d.length; },
  weworkremotely: async () => {
    const r = await fetch('https://weworkremotely.com/remote-jobs.rss', { headers: { 'user-agent': UA } });
    const x = await r.text();
    let n = 0;
    for (const m of x.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      const g = (t) => (m[1].match(new RegExp(`<${t}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${t}>`)) || [])[1] || '';
      const [company, ...rest] = g('title').split(':');
      add('weworkremotely', company, rest.join(':'), g('region'), g('description').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
      n++;
    }
    return n;
  },
};
for (const [name, fn] of Object.entries(steps)) {
  const t = Date.now();
  try { log.push(`${name}: ${await fn()} (${((Date.now() - t) / 1000).toFixed(0)} s)`); } catch (e) { log.push(`${name}: failed ${e.message}`); }
  console.log(log.at(-1));
}
mkdirSync('probe/out', { recursive: true });
writeFileSync('probe/out/scam-sample.json.gz', gzipSync(JSON.stringify(out)));
writeFileSync('probe/out/scam-sample.txt', `${out.length} jobs\n${log.join('\n')}\n`);
