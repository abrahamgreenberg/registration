// Sets package.json's version to today's date: YYYY.M.D.rev.
// Chrome rejects leading zeros, so month and day are not padded.
// Same day as the current version -> rev + 1; otherwise rev = 1.
import { readFileSync, writeFileSync } from 'node:fs';

const path = new URL('../package.json', import.meta.url);
const pkg = JSON.parse(readFileSync(path, 'utf8'));

const now = new Date();
const date = `${now.getFullYear()}.${now.getMonth() + 1}.${now.getDate()}`;

const [y, m, d, rev] = String(pkg.version).split('.');
const sameDay = `${y}.${m}.${d}` === date && /^\d+$/.test(rev ?? '');
pkg.version = `${date}.${sameDay ? Number(rev) + 1 : 1}`;

writeFileSync(path, `${JSON.stringify(pkg, null, 2)}\n`);
console.log(pkg.version);
