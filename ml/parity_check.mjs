// Runs the SAME TypeScript evaluator the phone uses and compares it with scikit-learn on 10 rows.
// Needs Node 22 (type stripping). Usage: node ml/parity_check.mjs [--fake]
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const fake = process.argv.includes('--fake');
const root = path.resolve(import.meta.dirname, '..');
const tsFile = fake ? path.join(root, 'ml/fake_out/index.ts') : path.join(root, 'src/ml/index.ts');
const parFile = fake ? path.join(root, 'ml/fake_out/parity.json') : path.join(root, 'ml/parity.json');
const { predictProba } = await import(pathToFileURL(tsFile).href);
const rows = JSON.parse(readFileSync(parFile, 'utf8'));
let worst = 0;
rows.forEach((r, i) => {
  const p = predictProba(r.x);
  const d = Math.max(...p.map((v, c) => Math.abs(v - r.proba[c])));
  worst = Math.max(worst, d);
  console.log(String(i).padStart(2), d < 1e-5 ? 'OK  ' : 'DIFF', d.toExponential(2));
});
console.log(worst < 1e-5 ? `PASS: TypeScript matches Python on ${rows.length} rows` : 'FAIL: mismatch, do not use the model');
process.exit(worst < 1e-5 ? 0 : 1);
