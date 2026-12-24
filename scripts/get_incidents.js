// Saves recent incidents from each status page to data/incidents.js. Run: node scripts/get_incidents.js
const fs = require('node:fs'), path = require('node:path');
const { RULES, compact } = require('../src/credit.js');
const get = async (u) => { for (let i = 0; ; i++) { const r = await fetch(u); if (r.ok) return r.json(); if (r.status === 404) return null; if (i > 2) throw new Error(`${r.status} ${u}`); await new Promise((d) => setTimeout(d, 1500)); } };
(async () => {
  const out = { read: Date.now(), vendors: {} };
  for (const [id, rule] of Object.entries(RULES)) {
    const recent = (await get(`${rule.page}/api/v2/incidents.json`)).incidents, have = new Set(recent.map((x) => x.id));
    // The incident list stops at fifty. The history page fills in the rest of the last six months.
    for (const p of [1, 2]) for (const m of (await get(`${rule.page}/history.json?page=${p}`)).months) for (const x of m.incidents) {
      if (have.has(x.code)) continue; have.add(x.code);
      const one = await get(`${rule.page}/api/v2/incidents/${x.code}.json`); if (one) recent.push(one.incident);
    }
    const from = Date.UTC(2026, 6, 1);
    out.vendors[id] = recent.map(compact).filter((x) => x.spans.length && x.at >= from).sort((a, b) => b.at - a.at);
    console.log(id, recent.length, 'read,', out.vendors[id].length, 'kept');
  }
  fs.writeFileSync(path.join(__dirname, '../data/incidents.js'), `window.INCIDENTS=${JSON.stringify(out)};\n`);
})();
