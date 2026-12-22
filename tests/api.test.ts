import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { get } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { createApp } from '../src/api/app.ts';
import type { Dataset } from '../src/core/dataset.ts';
import { rankBuyers } from '../src/core/rank.ts';
import type { RepeatRates } from '../src/core/record.ts';

const read = <T>(f: string): T => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8')) as T;
const data = read<Dataset>('buyers.json');
const rates = read<RepeatRates>('repeat-rates.json');
const server = createApp(data, rates);
let base = '';
before(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => { server.close(); });

const ok = 'industry=hvac&state=TX&revenue=20000000';

test('serves the same order and scores as the ranking code', async () => {
  const res = await fetch(`${base}/api/buyers?${ok}&limit=100`);
  const body = (await res.json()) as { total: number; buyers: { cik: number; score: number; spending: unknown[] }[] };
  const expected = rankBuyers(data.companies, { industry: 'hvac', state: 'TX', revenue: 20e6 }, rates, data.lastYear - data.firstYear);
  assert.equal(res.status, 200);
  assert.equal(body.total, expected.length);
  assert.deepEqual(body.buyers.map((b) => [b.cik, b.score]), expected.slice(0, 100).map((s) => [s.company.cik, Number(s.score.toFixed(1))]));
  assert.equal(body.buyers[0]!.spending.length, 10);
});

test('limit, field and state are applied', async () => {
  const get = async (q: string) => (await (await fetch(`${base}/api/buyers?${q}`)).json()) as { total: number; seller: { state: string }; buyers: { factors: { field: { match: string } } }[] };
  assert.equal((await get(`${ok}&limit=3`)).buyers.length, 3);
  const same = await get(`${ok}&field=same&limit=100`);
  assert.ok(same.total > 0 && same.buyers.every((b) => b.factors.field.match === 'same'));
  assert.equal((await get('industry=hvac&state=tx&revenue=20000000')).seller.state, 'TX');
});

test('bad input gets a 400 that names the parameter', async () => {
  const cases: [string, string][] = [
    ['revenue=20000000', 'industry'], ['industry=blimps&revenue=20000000', 'industry'], ['industry=hvac', 'revenue'],
    ['industry=hvac&revenue=lots', 'revenue'], ['industry=hvac&revenue=1e7', 'revenue'], ['industry=hvac&revenue=5', 'revenue'],
    ['industry=hvac&revenue=2000000000', 'revenue'], [`${ok}&limit=0`, 'limit'], [`${ok}&limit=101`, 'limit'],
    ['industry=hvac&state=ZZ&revenue=20000000', 'state'], [`${ok}&format=xml`, 'format'], [`${ok}&colour=red`, 'colour'],
    [`${ok}&industry=food`, 'industry'], ['industry=__proto__&revenue=20000000', 'industry'], ['industry=hvac&state=constructor&revenue=20000000', 'state'],
  ];
  await Promise.all(cases.map(async ([query, field]) => {
    const res = await fetch(`${base}/api/buyers?${query}`);
    const body = (await res.json()) as { problems: { field: string; message: string }[] };
    assert.equal(res.status, 400, query);
    assert.ok(body.problems.some((p) => p.field === field && p.message.length > 0), `${query} -> ${JSON.stringify(body)}`);
  }));
});

test('CSV, health, industries, unknown path and wrong method', async () => {
  const csv = await fetch(`${base}/api/buyers?${ok}&format=csv&limit=5`);
  assert.match(csv.headers.get('content-type')!, /text\/csv/);
  assert.equal((await csv.text()).trim().split('\r\n').length, 6);
  assert.equal(((await (await fetch(`${base}/api/health`)).json()) as { companies: number }).companies, data.companies.length);
  assert.ok(((await (await fetch(`${base}/api/industries`)).json()) as unknown[]).length >= 20);
  assert.equal((await fetch(`${base}/nope`)).status, 404);
  const post = await fetch(`${base}/api/buyers?${ok}`, { method: 'POST' });
  assert.deepEqual([post.status, post.headers.get('allow')], [405, 'GET']);
});

test('a malformed request target gets a 400 and the server keeps running', { timeout: 5000 }, async () => {
  // fetch() tidies addresses before sending, so this uses the lower-level client.
  const status = (path: string) => new Promise<number>((resolve, reject) => {
    get({ host: '127.0.0.1', port: (server.address() as AddressInfo).port, path, agent: false, timeout: 1000 }, (res) => { res.resume(); resolve(res.statusCode!); }).on('error', reject).on('timeout', () => reject(new Error(`no answer for ${path}`)));
  });
  for (const path of ['//', '//[', 'http://[', '//example.com/api/health']) assert.equal(await status(path), 400, path);
  assert.equal((await fetch(`${base}/api/health`)).status, 200);
});
