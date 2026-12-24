(() => {
  const { RULES, assess, period, claim, parseLog, compact, creditFor, union, size, clip, DAY } = Credit;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const num = (n) => Math.round(n).toLocaleString('en-US');
  const cash = (n) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const day = (t) => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  let data = INCIDENTS, own = [], pick = null;
  const now = () => Date.now(), fees = {}, plans = {};
  const planOf = (id) => plans[id] || Object.keys(RULES[id].target)[0];
  const what = (o) => (o.part ? `${RULES[o.id].name} ${o.part}` : RULES[o.id].name);

  function run(id, part, t) {
    const rule = RULES[id], p = period(rule.per, t), fee = fees[`${id}|${part || ''}`] ?? (rule.per === 'quarter' ? 6000 : 2000);
    return { id, part, p, fee, r: assess({ rule, plan: planOf(id), part, incidents: data.vendors[id] || [], own, fee, from: p.from, to: p.to, now: now() }) };
  }
  // This period and the one before it, if its claim window is still open.
  function live() {
    const l = [];
    for (const [id, rule] of Object.entries(RULES)) for (const part of rule.parts || [null]) {
      const a = run(id, part, now()), b = run(id, part, a.p.from - 1);
      if (a.r.verdict !== 'none') l.push(a); if (b.r.verdict !== 'none' && b.r.state === 'open') l.push(b);
    }
    const rank = { due: 0, ask: 1 }; return l.sort((x, y) => rank[x.r.verdict] - rank[y.r.verdict] || y.r.hard / y.r.allowed - x.r.hard / x.r.allowed || y.r.soft - x.r.soft);
  }
  const when = (o) => (o.r.state === 'running' ? `Claim between ${day(o.p.to)} and ${day(o.r.deadline)}` : `Claim by ${day(o.r.deadline)}`);

  function draw() {
    const l = live(); if (!pick || !l.some((o) => key(o) === pick)) pick = l[0] ? key(l[0]) : null;
    const o = l.find((x) => key(x) === pick), due = l.filter((x) => x.r.verdict === 'due');
    if (!o) { $('headline').textContent = 'No credits to claim right now.'; $('sub').textContent = 'Every product here is within its limit for the current period.'; $('claims').innerHTML = ''; $('receipt').innerHTML = '<h3>Nothing due</h3>'; $('letter').textContent = ''; past(); return; }
    $('headline').textContent = o.r.verdict === 'due' ? `${what(o)} went down longer than promised.` : `${what(o)} may owe you a credit.`;
    $('sub').textContent = `${when(o)}. Vendors do not send these credits on their own. You have to ask.`;
    $('claims').innerHTML = l.map((x) => `<button type="button" data-k="${key(x)}" aria-pressed="${key(x) === pick}"><b>${esc(what(x))}</b><span>${x.r.verdict === 'due' ? `${num(x.r.hard)} minutes of outage, ${num(x.r.allowed)} allowed` : `Only if slow periods count: ${num(x.r.soft)} minutes, ${num(x.r.allowed)} allowed`}</span><i>${x.r.creditHard || x.r.creditSoft}%</i></button>`).join('');
    $('feelabel').textContent = `Paid for ${what(o)} in ${o.p.label}`; if (document.activeElement !== $('fee')) $('fee').value = o.fee;
    receipt(o);
    $('letter').textContent = claim({ rule: RULES[o.id], plan: planOf(o.id), part: o.part, result: o.r, label: o.p.label, fee: o.fee });
    $('where').innerHTML = `Send it through ${esc(RULES[o.id].where)}. ${esc(RULES[o.id].note)}`;
    $('logsay').textContent = own.length ? `${own.length} ${own.length === 1 ? 'failure' : 'failures'} read. ${num(o.r.mine)} of your ${num(o.r.mineTotal)} minutes in this period match an incident above.` : '';
    past();
  }
  const key = (o) => `${o.id}|${o.part || ''}|${o.p.from}`;

  function receipt(o) {
    const r = o.r, hard = r.verdict === 'due', items = r.incidents.filter((i) => (hard ? i.hard : i.soft) >= 1), used = hard ? r.hard : r.soft, rule = RULES[o.id];
    const sum = items.reduce((t, i) => t + (hard ? i.hard : i.soft), 0), line = (a, b, c = '') => `<tr class="${c}"><td>${a}</td><td>${b}</td></tr>`;
    const plansHere = Object.keys(rule.target);
    $('receipt').innerHTML = `<h3>${esc(what(o))}</h3><p>${esc(o.p.label)}</p>${plansHere.length > 1 ? `<p><label>Plan <select id="plan">${plansHere.map((p) => `<option${p === planOf(o.id) ? ' selected' : ''}>${p}</option>`).join('')}</select></label></p>` : ''}
      <table>${items.map((i) => line(`<a href="${rule.page}/incidents/${i.x.id}">${new Date(i.x.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })} ${esc(i.x.name)}</a>`, num(hard ? i.hard : i.soft))).join('')}
      ${sum - used >= 1 ? line('Counted twice', `-${num(sum - used)}`) : ''}${line(hard ? 'Minutes of outage' : 'Minutes of outage or slowness', num(used), 'sum')}${line(`Allowed at ${rule.target[planOf(o.id)]}%`, num(r.allowed))}${line('Over by', num(Math.round(used) - Math.round(r.allowed)), 'sum')}${line('Uptime', `${(hard ? r.uptimeHard : r.uptimeSoft).toFixed(3)}%`)}</table>
      <p class="big"><span>Credit, ${r.creditHard || r.creditSoft}%</span><b>${cash(r.money)}</b></p>
      <p>${hard && r.creditSoft > r.creditHard ? `If slow periods count too, it rises to ${r.creditSoft}%.` : hard ? `The credit holds as long as the vendor accepts ${num(r.allowed)} of these ${num(used)} minutes.` : `Only ${num(r.hard)} minutes were marked as a full or partial outage. The rest were marked slow.`}</p>
      <p>${esc(when(o))}.</p><p><a href="${rule.terms}">Read the terms</a></p>${bars(o)}`;
  }
  // The stripe at the foot of the receipt is the period itself: one bar for each day, taller for a worse day.
  function bars(o) {
    const n = Math.round((o.p.to - o.p.from) / DAY), all = Array.from({ length: n }, (_, i) => { const a = o.p.from + i * DAY; return o.r.incidents.length ? size(clip(union(o.r.incidents.flatMap((x) => x.x.spans.filter((s) => !o.part || s[0] === o.part || s[0].endsWith(` - ${o.part}`)).map((s) => [s[2], s[3]]))), a, a + DAY)) : 0; }), top = Math.max(1, ...all);
    return `<svg class="days" viewBox="0 0 ${n * 4} 60" preserveAspectRatio="none" role="img" aria-label="Trouble on ${all.filter(Boolean).length} of ${n} days.">${all.map((m, i) => `<rect x="${i * 4}" width="${m ? 2.6 : 0.8}" height="${m ? 14 + 46 * Math.sqrt(m / top) : 10}"/>`).join('')}</svg>`;
  }

  function past() {
    const ids = Object.keys(RULES).filter((i) => RULES[i].per === 'month'), months = []; let t = period('month', now()).from - 1;
    for (let i = 0; i < 5; i++) { const p = period('month', t); months.unshift(p); t = p.from - 1; }
    let over = 0, cells = 0;
    const body = ids.map((id) => `<tr><th scope="row">${RULES[id].name}</th>${months.map((p) => { const { r } = run(id, null, p.from); cells++; const hot = r.verdict === 'due'; over += hot && r.state === 'closed'; return `<td class="${hot ? 'over' : ''}">${num(r.hard)}<small> of ${num(r.allowed)}</small></td>`; }).join('')}</tr>`).join('');
    $('past').innerHTML = `<thead><tr><td></td>${months.map((p) => `<th scope="col">${p.label.split(' ')[0]}</th>`).join('')}</tr></thead><tbody>${body}</tbody>`;
    $('pastsay').textContent = `Atlassian gives customers 15 days after each month ends. On ${over} of these ${cells} product months, the outage minutes on its status page passed the limit and the window has since closed.`;
  }

  $('claims').onclick = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; pick = b.dataset.k; draw(); [...document.querySelectorAll('[data-k]')].find((x) => x.dataset.k === pick)?.focus({ preventScroll: true }); if (innerWidth < 900) $('receipt').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  $('fee').oninput = () => { const [id, part] = pick.split('|'); fees[`${id}|${part}`] = Math.max(0, +$('fee').value || 0); draw(); };
  $('receipt').onchange = (e) => { if (e.target.id === 'plan') { plans[pick.split('|')[0]] = e.target.value; draw(); } };
  $('log').oninput = () => { own = parseLog($('log').value); draw(); };
  $('copy').onclick = async () => { try { await navigator.clipboard.writeText($('letter').textContent); $('copied').textContent = 'Copied.'; } catch { getSelection().selectAllChildren($('letter')); $('copied').textContent = 'Selected. Press copy.'; } };

  function other() {
    const l = union(parseLog($('oout').value)); if (!l.length) { $('osay').textContent = ''; return; }
    const p = period('month', l[l.length - 1][0]), m = size(clip(l, p.from, p.to)), up = 100 * (1 - m / p.minutes), target = +$('otarget').value, c = creditFor(up, target, [[0, +$('ocredit').value]]);
    $('osay').textContent = `${$('oname').value} was down ${num(m)} minutes in ${p.label}. That is ${up.toFixed(3)}% uptime, and ${num(p.minutes * (1 - target / 100))} minutes were allowed. ${c ? `Credit due: ${cash((+$('ofee').value * c) / 100)}.` : 'No credit is due.'}`;
  }
  for (const id of ['oname', 'otarget', 'ocredit', 'ofee', 'oout']) $(id).oninput = other;

  const said = () => { $('read').textContent = `Last read ${new Date(data.read).toLocaleString('en-US', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`; };
  $('refresh').onclick = async () => {
    $('refresh').disabled = true; $('read').textContent = 'Reading.'; const next = { read: Date.now(), vendors: { ...data.vendors } }, bad = [];
    await Promise.all(Object.entries(RULES).map(async ([id, rule]) => {
      try { const res = await fetch(`${rule.page}/api/v2/incidents.json`); if (!res.ok) throw 0; const fresh = (await res.json()).incidents.map(compact).filter((x) => x.spans.length), ids = new Set(fresh.map((x) => x.id)); next.vendors[id] = [...fresh, ...(data.vendors[id] || []).filter((x) => !ids.has(x.id))].sort((a, b) => b.at - a.at); } catch { bad.push(rule.name); }
    }));
    data = next; $('refresh').disabled = false; draw(); said(); if (bad.length) $('read').textContent += ` Could not reach ${bad.join(', ')}.`;
  };
  draw(); said();
})();
