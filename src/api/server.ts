import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Dataset } from '../core/dataset.ts';
import type { RepeatRates } from '../core/record.ts';
import { createApp } from './app.ts';

const read = <T>(file: string): T => JSON.parse(readFileSync(join(import.meta.dirname, '../../data', file), 'utf8')) as T;
const port = Number(process.env['PORT'] ?? 8787);

createApp(read<Dataset>('buyers.json'), read<RepeatRates>('repeat-rates.json')).listen(port, '127.0.0.1', () => {
  console.log(`http://localhost:${port}/api/buyers?industry=hvac&state=TX&revenue=20000000`);
});
