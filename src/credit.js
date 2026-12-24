/* Turns public status page history into service credit claims. No page code, so it runs anywhere. */
(function (root) {
  'use strict';
  const MIN = 60000, DAY = 86400000;
  const LEVEL = { major_outage: 3, partial_outage: 2, degraded_performance: 1 };
  const HARD = ['major_outage', 'partial_outage'], ANY = [...HARD, 'degraded_performance'];

  // The published terms, with the date each page was read. "per" is how uptime is measured.
  const TIERS_ATLASSIAN = [[99, 10], [95, 25], [0, 50]];
  const ATLASSIAN = { per: 'month', days: 15, target: { Premium: 99.9, Enterprise: 99.95 }, tiers: { Premium: TIERS_ATLASSIAN, Enterprise: [[99.9, 5], ...TIERS_ATLASSIAN] }, terms: 'https://www.atlassian.com/legal/sla/service-credits', where: 'support.atlassian.com', note: 'Atlassian counts a minute as down when more than 5 percent of requests fail. Its own monitoring decides.' };
  const RULES = {
    github: { name: 'GitHub', page: 'https://www.githubstatus.com', per: 'quarter', days: 30, target: { 'Enterprise Cloud': 99.9 }, tiers: { 'Enterprise Cloud': [[99, 10], [0, 25]] }, parts: ['Pull Requests', 'Issues', 'Git Operations', 'API Requests', 'Webhooks', 'Pages'], terms: 'https://docs.github.com/en/site-policy/site-policy-deprecated/github-enterprise-service-level-agreement', where: 'support.github.com', note: 'GitHub counts a minute as down when more than 5 percent of requests fail or its monitoring shows the service was unavailable. Actions and Packages are measured by your own failed runs, so they are left out here.' },
    jira: { name: 'Jira', page: 'https://jira-software.status.atlassian.com', ...ATLASSIAN },
    confluence: { name: 'Confluence', page: 'https://confluence.status.atlassian.com', ...ATLASSIAN },
    jsm: { name: 'Jira Service Management', page: 'https://jira-service-management.status.atlassian.com', ...ATLASSIAN },
    bitbucket: { name: 'Bitbucket', page: 'https://bitbucket.status.atlassian.com', ...ATLASSIAN, target: { Premium: 99.9 }, tiers: { Premium: TIERS_ATLASSIAN } },
  };

  const time = (s) => Date.parse(s);

  // A status page incident lists every change to every part. This keeps how long each part spent in each state.
  function compact(x) {
    const ups = [...(x.incident_updates || [])].sort((a, b) => time(a.display_at || a.created_at) - time(b.display_at || b.created_at));
    const now = {}, spans = [], end = time(x.resolved_at || '') || (ups.length ? time(ups[ups.length - 1].display_at || ups[ups.length - 1].created_at) : 0);
    const close = (part, t) => { const c = now[part]; if (c && LEVEL[c.state] && t > c.from) spans.push([part, c.state, c.from, t]); };
    for (const u of ups) {
      const t = time(u.display_at || u.created_at);
      for (const a of u.affected_components || []) {
        // Shared incidents name parts as "Group - Part".
        const part = a.name.trim(), c = now[part];
        if (!c || c.state !== a.new_status) { close(part, t); now[part] = { state: a.new_status, from: t }; }
      }
    }
    for (const part in now) close(part, end);
    return { id: x.id, name: x.name, impact: x.impact, at: time(x.started_at || x.created_at), spans };
  }

  // Overlapping incidents must not count the same minute twice.
  function union(list) {
    const s = list.filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]), out = [];
    for (const [a, b] of s) { const l = out[out.length - 1]; if (l && a <= l[1]) l[1] = Math.max(l[1], b); else out.push([a, b]); }
    return out;
  }
  const size = (list) => list.reduce((t, [a, b]) => t + (b - a) / MIN, 0);
  const clip = (list, from, to) => list.map(([a, b]) => [Math.max(a, from), Math.min(b, to)]).filter(([a, b]) => b > a);
  const spansOf = (incidents, part, states) => union(incidents.flatMap((x) => x.spans.filter((s) => (!part || s[0] === part || s[0].endsWith(` - ${part}`)) && states.includes(s[1])).map((s) => [s[2], s[3]])));
  const overlap = (a, b) => size(a.flatMap(([f, t]) => clip(b, f, t)));

  function period(per, t) {
    const d = new Date(t), y = d.getUTCFullYear(), m = d.getUTCMonth(), first = per === 'quarter' ? m - (m % 3) : m, n = per === 'quarter' ? 3 : 1;
    const from = Date.UTC(y, first, 1), to = Date.UTC(y, first + n, 1);
    const label = per === 'quarter' ? `${['January to March', 'April to June', 'July to September', 'October to December'][first / 3]} ${y}` : new Date(from).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    return { from, to, label, minutes: (to - from) / MIN };
  }

  const creditFor = (uptime, target, tiers) => (uptime >= target ? 0 : (tiers.find(([floor]) => uptime >= floor) || tiers[tiers.length - 1])[1]);

  /* One product, one period. "hard" minutes were marked as an outage. "soft" adds minutes marked as slow or degraded.
     A vendor may count fewer, so the result says how many must count before a credit is due. */
  function assess({ rule, plan, part, incidents, own, fee, from, to, now }) {
    const total = (to - from) / MIN, seen = Math.min(to, now), target = rule.target[plan], tiers = rule.tiers[plan];
    const hard = clip(spansOf(incidents, part, HARD), from, to), soft = clip(spansOf(incidents, part, ANY), from, to);
    const up = (m) => 100 * (1 - m / total);
    const allowed = total * (1 - target / 100), h = size(hard), s = size(soft);
    const creditHard = creditFor(up(h), target, tiers), creditSoft = creditFor(up(s), target, tiers);
    const deadline = to + rule.days * DAY - 1;
    return {
      total, allowed, hard: h, soft: s, uptimeHard: up(h), uptimeSoft: up(s), creditHard, creditSoft,
      money: ((fee || 0) * (creditHard || creditSoft)) / 100,
      verdict: creditHard ? 'due' : creditSoft ? 'ask' : 'none',
      mine: own && own.length ? overlap(union(clip(own, from, to)), soft) : 0, mineTotal: own && own.length ? size(union(clip(own, from, to))) : 0,
      deadline, state: now > deadline ? 'closed' : now < to ? 'running' : 'open', days: Math.ceil((deadline - now) / DAY), seen,
      incidents: incidents.map((x) => ({ x, hard: size(clip(spansOf([x], part, HARD), from, to)), soft: size(clip(spansOf([x], part, ANY), from, to)) })).filter((i) => i.soft > 0).sort((a, b) => b.hard - a.hard || b.soft - a.soft),
    };
  }

  const stamp = (t) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
  const mins = (m) => `${Math.round(m).toLocaleString('en-US')} ${Math.round(m) === 1 ? 'minute' : 'minutes'}`;

  function claim({ rule, plan, part, result: r, label, fee }) {
    const what = part ? `${rule.name} ${part}` : rule.name, lead = r.verdict === 'due' ? r.hard : r.soft;
    const kind = r.verdict === 'due' ? 'an outage' : 'an outage or degraded';
    const shown = r.incidents.filter((i) => (r.verdict === 'due' ? i.hard : i.soft) >= 1);
    return [
      `We are requesting a service credit for ${what} for ${label}.`, '',
      `Our ${plan} plan commits to ${rule.target[plan]}% uptime, which allows ${mins(r.allowed)} of downtime in that period. Your status page marked ${what} as ${kind} for ${mins(lead)}. If those minutes count, uptime was ${(r.verdict === 'due' ? r.uptimeHard : r.uptimeSoft).toFixed(3)}%.`, '',
      'Incidents (all times UTC):',
      ...shown.map((i) => `${stamp(i.x.at)}  ${mins(r.verdict === 'due' ? i.hard : i.soft)}  ${i.x.name}  ${rule.page}/incidents/${i.x.id}`), '',
      ...(r.mineTotal ? [`Our own monitoring recorded ${mins(r.mineTotal)} of failures in this period. ${mins(r.mine)} of them fall inside the incidents above.`, ''] : []),
      `Under the published tiers this is a ${r.creditHard || r.creditSoft}% credit${fee ? `, or $${r.money.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} on $${(+fee).toLocaleString('en-US')} paid` : ''}. If your records show a different figure, please send the uptime you measured and how you measured it.`,
    ].join('\n');
  }

  // Failure windows from the customer's own monitoring: a start and an end on each line.
  function parseLog(text) {
    const out = [];
    for (const l of text.split(/\r?\n/)) {
      const t = (l.match(/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?/g) || []).map((x) => time(/Z$|[+-]\d{2}:?\d{2}$/.test(x) ? x.replace(' ', 'T') : `${x.replace(' ', 'T')}Z`));
      if (t.length >= 2 && t[1] > t[0]) out.push([t[0], t[1]]);
    }
    return out;
  }

  const api = { RULES, compact, union, size, clip, spansOf, period, creditFor, assess, claim, parseLog, MIN, DAY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Credit = api;
})(typeof window === 'undefined' ? globalThis : window);
