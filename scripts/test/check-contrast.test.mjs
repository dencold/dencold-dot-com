import { test } from "node:test";
import assert from "node:assert/strict";
import { oklchToLinearRgb, inGamut, contrastRatio, parseTokens, checkContrast } from "../check-contrast.mjs";

const cream = oklchToLinearRgb(96.8, 0.016, 90);
const navy = oklchToLinearRgb(19, 0.026, 265);

test("contrast of the accent against Almanac's grounds", () => {
  assert.equal(contrastRatio(oklchToLinearRgb(52, 0.24, 281), cream).toFixed(2), "5.58");
  assert.equal(contrastRatio(oklchToLinearRgb(76, 0.12, 282), navy).toFixed(2), "8.40");
  assert.equal(contrastRatio(cream, oklchToLinearRgb(52, 0.24, 281)).toFixed(2), "5.58");
});

test("inGamut rejects colors outside sRGB", () => {
  assert.equal(inGamut(oklchToLinearRgb(76, 0.12, 282)), true);
  assert.equal(inGamut(oklchToLinearRgb(76, 0.15, 282)), false);
});

test("parseTokens reads light-dark oklch pairs", () => {
  const tokens = parseTokens(":root {\n  --color-accent: light-dark(oklch(52% 0.24 281), oklch(76% 0.12 282));\n}");
  assert.deepEqual(tokens.get("--color-accent"), { light: [52, 0.24, 281], dark: [76, 0.12, 282] });
});

test("checkContrast flags a low-contrast accent and passes a good one", () => {
  const base = [
    "--color-background: light-dark(oklch(96.8% 0.016 90), oklch(19% 0.026 265));",
    "--color-text: light-dark(oklch(22.5% 0.03 265), oklch(94% 0.015 90));",
    "--color-accent-strong: light-dark(oklch(44% 0.22 281), oklch(84% 0.08 283));",
    "--color-accent-soft: light-dark(oklch(92.4% 0.035 281), oklch(30% 0.07 281));",
    "--color-accent-contrast: light-dark(oklch(98.4% 0.008 90), oklch(19% 0.026 265));",
    "--color-inverse-background: light-dark(oklch(22.5% 0.03 265), oklch(14% 0.022 265));",
    "--color-inverse-accent: light-dark(oklch(76% 0.12 282), oklch(76% 0.12 282));",
    "--color-chart-1: light-dark(oklch(52% 0.24 281), oklch(76% 0.12 282));",
    "--astro-code-background: light-dark(oklch(94.6% 0.02 88), oklch(16% 0.024 265));",
    "--astro-code-token-keyword: light-dark(oklch(46% 0.22 281), oklch(76% 0.12 282));",
  ].join("\n");
  const good = `${base}\n--color-accent: light-dark(oklch(52% 0.24 281), oklch(76% 0.12 282));`;
  const bad = `${base}\n--color-accent: light-dark(oklch(70% 0.15 281), oklch(76% 0.12 282));`;
  assert.deepEqual(checkContrast(good), []);
  assert.ok(checkContrast(bad).some((message) => message.includes("--color-accent on --color-background (light)")));
});
