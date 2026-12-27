#!/usr/bin/env node
// Fails if an accent color in src/styles/tokens.css falls below 4.5:1 against
// what it sits on, in light or dark mode, or lies outside sRGB.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const MIN = 4.5;
/** [foreground, background]: each pair is checked in light and dark mode. */
const PAIRS = [
  ["--color-accent", "--color-background"],
  ["--color-accent-strong", "--color-background"],
  ["--color-text", "--color-accent-soft"],
  ["--color-accent", "--color-accent-soft"],
  ["--color-accent-contrast", "--color-accent"],
  ["--color-inverse-accent", "--color-inverse-background"],
  ["--astro-code-token-keyword", "--astro-code-background"],
];
const GAMUT = ["--color-accent", "--color-accent-strong", "--color-accent-soft", "--color-inverse-accent", "--color-chart-1", "--astro-code-token-keyword"];

export function oklchToLinearRgb(L, C, h) {
  const l0 = L / 100;
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (l0 + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (l0 - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (l0 - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export const inGamut = (rgb) => rgb.every((channel) => channel >= -0.001 && channel <= 1.001);

export function contrastRatio(a, b) {
  const luminance = (rgb) => {
    const [r, g, bl] = rgb.map((channel) => Math.min(1, Math.max(0, channel)));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

const OKLCH = String.raw`oklch\(\s*([\d.]+)%\s+([\d.]+)\s+([\d.]+)\s*\)`;
export function parseTokens(css) {
  const tokens = new Map();
  const pattern = new RegExp(String.raw`(--[\w-]+)\s*:\s*light-dark\(\s*${OKLCH}\s*,\s*${OKLCH}\s*\)`, "g");
  for (const [, name, ...values] of css.matchAll(pattern)) {
    const [l1, c1, h1, l2, c2, h2] = values.map(Number);
    tokens.set(name, { light: [l1, c1, h1], dark: [l2, c2, h2] });
  }
  return tokens;
}

export function checkContrast(css) {
  const tokens = parseTokens(css);
  const errors = [];
  for (const name of new Set([...PAIRS.flat(), ...GAMUT])) {
    if (!tokens.has(name)) errors.push(`${name} is missing or isn't light-dark(oklch(…), oklch(…))`);
  }
  if (errors.length) return errors;
  for (const [fg, bg] of PAIRS) {
    for (const mode of ["light", "dark"]) {
      const ratio = contrastRatio(oklchToLinearRgb(...tokens.get(fg)[mode]), oklchToLinearRgb(...tokens.get(bg)[mode]));
      if (ratio < MIN) errors.push(`${fg} on ${bg} (${mode}): ${ratio.toFixed(2)}:1, needs ${MIN}:1`);
    }
  }
  for (const name of GAMUT) {
    for (const mode of ["light", "dark"]) {
      if (!inGamut(oklchToLinearRgb(...tokens.get(name)[mode]))) errors.push(`${name} (${mode}) is outside sRGB`);
    }
  }
  return errors;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = checkContrast(readFileSync(process.argv[2] ?? "src/styles/tokens.css", "utf8"));
  for (const error of errors) console.error(error);
  console.log(errors.length ? `${errors.length} color problems.` : "Accent colors: contrast and range OK.");
  process.exit(errors.length ? 1 : 0);
}
