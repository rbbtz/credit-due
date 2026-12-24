const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../src/credit.js');
const t = (s) => Date.parse(`${s}Z`), up = (at, ...a) => ({ display_at: `${at}Z`, affected_components: a.map(([name, new_status]) => ({ name, new_status })) });
const incident = (id, ...u) => ({ id, name: id, impact: 'major', started_at: u[0].display_at, resolved_at: u[u.length - 1].display_at, incident_updates: u });
const one = C.compact(incident('a', up('2026-11-04T10:00', ['Pull Requests', 'partial_outage']), up('2026-11-04T11:00', ['Pull Requests', 'degraded_performance']), up('2026-11-04T11:30', ['Pull Requests', 'operational'])));
const q = C.period('quarter', t('2026-11-04T00:00')), rule = C.RULES.github;
const run = (incidents, more = {}) => C.assess({ rule, plan: 'Enterprise Cloud', part: 'Pull Requests', incidents, fee: 1000, from: q.from, to: q.to, now: t('2027-01-10T00:00'), ...more });

test('keeps how long each part spent in each state', () => assert.deepEqual(one.spans.map((s) => [s[1], (s[3] - s[2]) / 60000]), [['partial_outage', 60], ['degraded_performance', 30]]));
test('a part still down when the incident is resolved closes at that time', () => {
  const x = C.compact({ ...incident('b', up('2026-11-04T10:00', ['Issues', 'major_outage']), up('2026-11-04T10:20')), resolved_at: '2026-11-04T10:40Z' });
  assert.equal((x.spans[0][3] - x.spans[0][2]) / 60000, 40);
});
test('overlapping incidents count a minute once', () => {
  const two = C.compact(incident('c', up('2026-11-04T10:30', ['Pull Requests', 'major_outage']), up('2026-11-04T11:10', ['Pull Requests', 'operational'])));
  assert.equal(run([one, two]).hard, 70);
});
test('quarters allow 132 minutes at 99.9 percent', () => assert.equal(Math.round(run([]).allowed), 132));
test('tiers follow the published table', () => {
  const tiers = C.RULES.jira.tiers.Enterprise, f = (u) => C.creditFor(u, 99.95, tiers);
  assert.deepEqual([99.95, 99.92, 99.9, 99.5, 98, 94].map(f), [0, 5, 5, 10, 25, 50]);
});
test('says when a claim depends on slow periods counting', () => {
  const slow = C.compact(incident('d', up('2026-11-05T10:00', ['Pull Requests', 'degraded_performance']), up('2026-11-05T13:00', ['Pull Requests', 'operational'])));
  assert.equal(run([slow]).verdict, 'ask'); assert.equal(run([one]).verdict, 'none'); assert.equal(run([one, slow]).creditSoft, 10);
});
test('the claim window opens when the period ends and closes on the last day', () => {
  const at = (n) => run([one], { now: t(n) }).state;
  assert.deepEqual([at('2026-12-31T23:00'), at('2027-01-01T00:00'), at('2027-01-30T23:00'), at('2027-01-31T00:00')], ['running', 'open', 'open', 'closed']);
});
test('an incident is clipped to the period', () => {
  const x = C.compact(incident('e', up('2026-09-30T23:00', ['Pull Requests', 'major_outage']), up('2026-10-01T01:00', ['Pull Requests', 'operational'])));
  assert.equal(run([x]).hard, 60);
});
test('your own log is matched against the incidents', () => {
  const r = run([one], { own: C.parseLog('2026-11-04 10:30, 2026-11-04 12:00\nnot a line') }); assert.equal(r.mine, 60); assert.equal(r.mineTotal, 90);
});
test('the claim lists each incident and asks for their figure', () => {
  const big = C.compact(incident('f', up('2026-11-06T10:00', ['Pull Requests', 'major_outage']), up('2026-11-06T13:00', ['Pull Requests', 'operational']))), r = run([big]);
  const s = C.claim({ rule, plan: 'Enterprise Cloud', part: 'Pull Requests', result: r, label: q.label, fee: 1000 });
  assert.match(s, /180 minutes/); assert.match(s, /10% credit, or \$100\.00/); assert.match(s, /incidents\/f/); assert.doesNotMatch(s, /[–—]/);
});
