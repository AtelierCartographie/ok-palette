/**
 * Large categorical palettes (`pnpm test`): the fast search gives the same
 * colors as 0.4.0, the cache returns independent copies, and the
 * nearest-color index is exact.
 *
 * `fixtures/categorical-0.4.0.json` was generated with v0.4.0: the first 20
 * colors of 63 palettes (presets vif, pastel and sepia × temperature × gamut,
 * and with `baseColor`), and a SHA-256 of 3 000-color palettes.
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { categorical, presets, temperature } from "../src/index";
import type { CategoricalColorOptions, Gamut } from "../src/index";
import { generateCategorical } from "../src/categorical";
import { NearestIndex } from "../src/nearest";
import { deltaEOK, oklchToOklab, type Oklab } from "../src/oklab";

const fixture: { palettes: Record<string, string[]>; large: Record<string, string> } = JSON.parse(
  readFileSync(new URL("./fixtures/categorical-0.4.0.json", import.meta.url), "utf8")
);

/** Options of a fixture key: "<preset> <temperature> <gamut> [baseColor]" */
function optionsOf(key: string): CategoricalColorOptions {
  const [preset, temp, gamut, baseColor] = key.split(" ");
  return {
    ...presets[preset as keyof typeof presets],
    ...temperature[temp as keyof typeof temperature],
    gamut: gamut as Gamut,
    ...(baseColor ? { baseColor } : {}),
  };
}

describe("categorical() is unchanged since 0.4.0", () => {
  test("every palette of 1 to 20 colors (vif, pastel, sepia)", () => {
    for (const [key, expected] of Object.entries(fixture.palettes)) {
      for (let n = 1; n <= 20; n++) {
        assert.deepEqual(categorical(n, optionsOf(key)), expected.slice(0, n), `${key}, ${n} colors`);
      }
    }
  });

  test("3 000 colors (vif, pastel, sepia)", () => {
    for (const preset of ["vif", "pastel", "sepia"] as const) {
      const colors = generateCategorical(3000, presets[preset]);
      const hash = createHash("sha256").update(colors.join("\n")).digest("hex");
      assert.equal(hash, fixture.large[`${preset} srgb`], preset);
    }
  });
});

describe("categorical() on large palettes", () => {
  test("10 000 colors, all distinct and valid", () => {
    const colors = categorical(10_000, presets.vif);
    assert.equal(colors.length, 10_000);
    assert.equal(new Set(colors).size, 10_000);
    for (const c of colors) assert.match(c, /^oklch\(\d+(\.\d+)?% \d\.\d{3} \d+\.\d{2}\)$/);
  });

  test("the cache returns the same colors, as independent copies", () => {
    const options: CategoricalColorOptions = { ...presets.pastel, hueOffset: 12.5 };
    const first = categorical(1000, options);
    assert.deepEqual(first, generateCategorical(1000, options));
    first[0] = "red";
    const again = categorical(1000, options);
    assert.notEqual(again[0], "red");
    assert.deepEqual(categorical(300, options), again.slice(0, 300));
    assert.deepEqual(categorical(1200, options), generateCategorical(1200, options));
    // Another option, another palette
    assert.notDeepEqual(categorical(1000, { ...options, gamut: "p3" }), again);
  });
});

describe("NearestIndex", () => {
  // Deterministic pseudo-random numbers
  let seed = 42;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /** Colors on a few lightness planes, like categorical levels */
  function randomColor(planes: number): [Oklab, number] {
    const l = Math.round((0.4 + 0.5 * Math.floor(random() * planes) / planes) * 100) / 100;
    const c = random() < 0.05 ? 0 : 0.3 * random();
    const h = random() * 360;
    return [oklchToOklab(l, c, h), h];
  }

  test("same distance as a scan of every color", () => {
    for (const planes of [1, 3, 11]) {
      const index = new NearestIndex(3000);
      const added: Oklab[] = [];
      for (let i = 0; i < 3000; i++) {
        const [query, hue] = randomColor(planes);
        const expected = added.reduce((min, o) => Math.min(min, deltaEOK(query, o)), 1);
        assert.equal(index.nearest(query, hue), expected, `${planes} planes, ${i} colors`);
        // Early stop: the result is exact, or ≤ the threshold like the exact one
        const enough = expected * (0.5 + random());
        const early = index.nearest(query, hue, enough);
        if (early !== expected) assert.ok(early <= enough && expected <= enough);
        const [lab, h] = randomColor(planes);
        index.add(lab, h);
        added.push(lab);
      }
    }
  });
});
