// A small read-only API over the same ranking code and data the site uses.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { toCsv } from '../core/csv.ts';
import { filingUrl, type Buyer, type Dataset } from '../core/dataset.ts';
import { homeOf, reason } from '../core/explain.ts';
import { INDUSTRIES } from '../core/industries.ts';
import { rankBuyers, type Scored } from '../core/rank.ts';
import type { RepeatRates } from '../core/record.ts';
import { parseBuyersQuery } from './validate.ts';

const round = (v: number, places: number): number => Number(v.toFixed(places));

function present(s: Scored<Buyer>, i: number, data: Dataset) {
  const c = s.company;
  return {
    rank: i + 1,
    cik: c.cik,
    name: c.name,
    ticker: c.ticker || null,
    headOffice: homeOf(c) || null,
    secIndustry: { code: c.sic, name: c.sicName },
    score: round(s.score, 1),
    why: reason(s, data),
    factors: {
      repeatRate: s.repeat.rate,
      repeatRateCompanyYears: s.repeat.n,
      field: { match: s.field, factor: s.fieldFactor, placedByHand: s.placed ?? null },
      size: { note: s.size, factor: s.sizeFactor },
      distance: { miles: s.miles === null ? null : Math.round(s.miles), factor: round(s.distanceFactor, 3) },
    },
    spending: c.spend.map((usd, k) => {
      const fact = c.facts[k];
      return { year: data.firstYear + k, usd, fiscalYearEnd: fact?.[1] ?? null, filing: fact ? filingUrl(c.cik, fact[0]) : null };
    }),
  };
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(body));
}

export function createApp(data: Dataset, rates: RepeatRates): Server {
  const end = data.lastYear - data.firstYear;
  const handle = (req: IncomingMessage, res: ServerResponse): void => {
    if (req.method !== 'GET') {
      res.setHeader('allow', 'GET');
      return send(res, 405, { error: 'Only GET is supported' });
    }
    // "//" and similar targets would make the URL parser throw, or read a host out of the path.
    const target = req.url ?? '/';
    if (!target.startsWith('/') || target.startsWith('//') || !URL.canParse(target, 'http://localhost')) return send(res, 400, { error: 'Malformed address' });
    const url = new URL(target, 'http://localhost');
    if (url.pathname === '/api/health') return send(res, 200, { ok: true, companies: data.companies.length, dataPulled: data.pulled });
    if (url.pathname === '/api/industries') return send(res, 200, INDUSTRIES.map(({ id, label, same, near }) => ({ id, label, sameFieldCodes: same, neighboringCodes: near })));
    if (url.pathname !== '/api/buyers') return send(res, 404, { error: 'Not found. Try /api/industries or /api/buyers' });

    const parsed = parseBuyersQuery(url.searchParams);
    if (!parsed.ok) return send(res, 400, { error: 'Check these parameters', problems: parsed.problems });
    const { industry, state, revenue, field, limit, format } = parsed.query;
    const all = rankBuyers(data.companies, { industry, state, revenue }, rates, end).filter((s) => field === 'any' || s.field === 'same');
    const list = all.slice(0, limit);
    if (format === 'csv') {
      res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="buyers-${industry}.csv"` });
      res.end(toCsv(list, data));
      return;
    }
    send(res, 200, {
      seller: { industry, state: state || null, revenue },
      dataPulled: data.pulled,
      note: 'Past spending reported to the SEC. It does not mean a company wants to buy anything now.',
      total: all.length,
      buyers: list.map((s, i) => present(s, i, data)),
    });
  };
  return createServer((req, res) => {
    try {
      handle(req, res);
    } catch (err) {
      console.error(err);
      if (res.headersSent) res.destroy();
      else send(res, 500, { error: 'Something went wrong on the server' });
    }
  });
}
