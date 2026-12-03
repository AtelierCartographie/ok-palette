/**
 * Benchmark of `categorical()` for growing palette sizes (Node ≥ 22.18):
 *
 *   pnpm bench:categorical                # sizes 20 → 10 000
 *   pnpm bench:categorical 1000 9178      # chosen sizes
 *   pnpm bench:categorical --src <dir>    # another copy of src/ (e.g. v0.4.0)
 *
 * Prints a Markdown table (options × size → milliseconds). After a global
 * warm-up, each size runs once, then the median of several runs (at most 30,
 * within ~2 s) is kept. The cache of `categorical()` is bypassed: every run computes the
 * palette. To compare with a release:
 *
 *   git worktree add /tmp/okp-0.4.0 v0.4.0
 *   pnpm bench:categorical --src /tmp/okp-0.4.0/src
 */
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { CategoricalColorOptions, CSSColor } from "../src/index";

const COUNTS = [20, 100, 500, 1000, 2000, 10000];

const args = process.argv.slice(2);
const srcIndex = args.indexOf("--src");
const srcDir = srcIndex >= 0 ? resolve(args.splice(srcIndex, 2)[1]) : resolve(import.meta.dirname, "../src");
const counts = args.length ? args.map(Number) : COUNTS;

const url = (file: string) => pathToFileURL(`${srcDir}/${file}`).href;
const { categorical, presets } = await import(url("index.ts"));
// Uncached generator when there is one (releases before the cache have none)
const module = await import(url("categorical.ts"));
const generate: (n: number, o: CategoricalColorOptions) => CSSColor[] =
  module.generateCategorical ?? categorical;

const CASES: [string, CategoricalColorOptions][] = [
  ["vif", presets.vif],
  ["pastel", presets.pastel],
  ["sepia", presets.sepia],
  ["vif, baseColor, p3", { ...presets.vif, baseColor: "#e63946", gamut: "p3" }],
  ["vif, cmyk-coated", { ...presets.vif, gamut: "cmyk-coated" }],
];

function median(fn: () => void, budgetMs = 2000): number {
  fn();
  const times: number[] = [];
  const start = performance.now();
  while (times.length < 30 && (times.length < 3 || performance.now() - start < budgetMs)) {
    const t0 = performance.now();
    fn();
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  return times[Math.floor(times.length / 2)];
}

// Global warm-up, so that the first rows are not measured before V8 has
// optimized the hot functions
for (let k = 0; k < 20; k++) for (const [, options] of CASES) generate(500, options);

const format = (ms: number) => (ms < 10 ? ms.toFixed(ms < 1 ? 2 : 1) : Math.round(ms).toString());

console.log(`| options | ${counts.map((n) => `n = ${n.toLocaleString("fr")}`).join(" | ")} |`);
console.log(`| --- | ${counts.map(() => "---:").join(" | ")} |`);
for (const [name, options] of CASES) {
  const cells = counts.map((n) => format(median(() => generate(n, options))));
  console.log(`| ${name} | ${cells.join(" | ")} |`);
}
