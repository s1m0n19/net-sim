// I colori dei due temi raggiungono i contrasti di WCAG 2.2 AA per le
// coppie che l'interfaccia usa davvero (D-115): 4,5:1 per il testo, 3:1
// per i segni grafici che servono a capire, come il bordo di un campo.

import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

// Il file si legge da disco: Vitest non elabora i CSS, e con ?raw darebbe
// una stringa vuota.
const tokens = readFileSync(new URL("../../src/ui/theme/tokens.css", import.meta.url), "utf8");

// I colori di un blocco di tokens.css, per nome.
function colorsOf(block: RegExp): Record<string, string> {
  const body = tokens.match(block)?.[1] ?? "";
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
}

const LIGHT = /:root \{([\s\S]*?)\n\}/;
const DARK = /:root\[data-theme="dark"\] \{([\s\S]*?)\n\}/;
const DARK_FROM_SYSTEM = /:root:not\(\[data-theme="light"\]\) \{([\s\S]*?)\n {2}\}/;

// I ruoli (--up, --selection…) rimandano a un altro token con var(): si
// scrivono una volta sola, e prendono il colore del tema in uso.
const ROLES = [...(tokens.match(LIGHT)?.[1] ?? "").matchAll(/--([\w-]+):\s*var\(--([\w-]+)\)/g)];
function withRoles(colors: Record<string, string>): Record<string, string> {
  const all = { ...colors };
  for (const [, role, target] of ROLES) all[role] = all[target];
  return all;
}

const THEMES = { chiaro: withRoles(colorsOf(LIGHT)), scuro: withRoles(colorsOf(DARK)) };

// Tutte le dichiarazioni di un blocco, anche ombre e percentuali.
function declarationsOf(block: RegExp): Record<string, string> {
  return Object.fromEntries([...(tokens.match(block)?.[1] ?? "").matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]));
}

// Luminanza relativa e rapporto di contrasto, come li definisce WCAG.
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

// [testo o segno, sfondo, a che cosa serve, contrasto minimo]
const PAIRS: [string, string, string, number][] = [
  ["ink", "surface", "il testo", 4.5],
  ["muted", "surface", "il testo attenuato", 4.5],
  ["muted", "surface-2", "il testo attenuato negli eventi e nelle interfacce", 4.5],
  ["muted", "canvas", "le scritte attenuate del disegno e i segnaposto dei campi", 4.5],
  ["accent", "surface", "un pulsante acceso", 4.5],
  ["accent", "canvas", "la porta scelta e i segni sul disegno", 4.5],
  ["accent", "surface-2", "l'accento sulle superfici secondarie", 4.5],
  ["on-accent", "accent-fill", "il testo dei pulsanti principali", 4.5],
  ["accent-fill", "surface", "il fondo di un pulsante acceso o di una casella spuntata", 3],
  ["selection", "canvas", "il contorno della selezione", 3],
  ["cable", "canvas", "i cavi", 3],
  ["canvas", "arp", "la sigla ARP", 4.5],
  ["canvas", "icmp", "la sigla ICMP", 4.5],
  ["arp", "canvas", "la scritta ARP sul disegno", 4.5],
  ["icmp", "canvas", "la scritta ICMP sul disegno", 4.5],
  ["up", "surface", "«accesa»", 4.5],
  ["up", "surface-2", "«accesa» nel riquadro dell'interfaccia", 4.5],
  ["down", "surface", "gli errori e «spenta»", 4.5],
  ["down", "surface-2", "«spenta» nel riquadro dell'interfaccia", 4.5],
  ["field-border", "surface", "il bordo di un campo", 3],
  ["field-border", "canvas", "il bordo di un campo, sul suo fondo", 3],
  ["accent", "surface", "il contorno del fuoco da tastiera", 3],
  ...(["success", "warning", "error", "info"] as const).flatMap((state) =>
    ["surface", "surface-2", "canvas"].map((back): [string, string, string, number] => [state, back, `lo stato ${state}`, 4.5]),
  ),
  ["disabled", "surface", "il segno di ciò che è disabilitato", 3],
  ...(["pc", "switch", "router", "server", "tool"] as const).flatMap((category) =>
    ["surface", "surface-2", "canvas"].map((back): [string, string, string, number] => [`category-${category}`, back, `la categoria ${category}`, 4.5]),
  ),
  ...(["blue", "green", "yellow", "red", "purple"] as const).map(
    (color): [string, string, string, number] => [`annotation-${color}`, "canvas", `il bordo di un'annotazione ${color}`, 3],
  ),
];

describe("i contrasti dei colori", () => {
  for (const [theme, colors] of Object.entries(THEMES)) {
    test(`nel tema ${theme} ogni coppia raggiunge il minimo`, () => {
      for (const [fg, bg, use, min] of PAIRS) {
        expect(colors[fg], `--${fg} nel tema ${theme}`).toBeDefined();
        expect(colors[bg], `--${bg} nel tema ${theme}`).toBeDefined();
        expect(contrast(colors[fg], colors[bg]), `${use}: --${fg} su --${bg}`).toBeGreaterThanOrEqual(min);
      }
    });
  }

  test("il tema scuro scelto dal sistema e quello scelto con il pulsante hanno gli stessi colori", () => {
    const fromSystem = declarationsOf(DARK_FROM_SYSTEM);
    expect(Object.keys(fromSystem).length).toBeGreaterThan(10);
    expect(fromSystem).toEqual(declarationsOf(DARK));
  });

  test("ogni colore del tema chiaro ha il suo corrispondente scuro, tranne il marchio", () => {
    const light = Object.keys(colorsOf(LIGHT)).filter((name) => !name.startsWith("brand-"));
    expect(Object.keys(colorsOf(DARK)).sort()).toEqual(light.sort());
  });

  test("i colori dei protocolli sono quelli di sempre, fuori dal marchio", () => {
    expect([THEMES.chiaro.arp, THEMES.chiaro.icmp, THEMES.scuro.arp, THEMES.scuro.icmp]).toEqual(["#a65f00", "#7a3fd0", "#f0b04a", "#c09bff"]);
  });

  test("il colore di una categoria non è quello di uno stato", () => {
    for (const colors of Object.values(THEMES)) {
      const states = ["success", "warning", "error", "info", "selection", "disabled"].map((name) => colors[name]);
      for (const category of ["pc", "switch", "router", "server", "tool"]) expect(states).not.toContain(colors[`category-${category}`]);
    }
  });

  test("ogni token usato dai componenti è definito", () => {
    const files = import.meta.glob("../../src/ui/**/*.svelte", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
    const sources = Object.values(files);
    expect(sources.length).toBeGreaterThan(20);
    const defined = new Set([tokens, ...sources].flatMap((text) => [...text.matchAll(/(--[\w-]+)\s*[:=]/g)].map((m) => m[1])));
    const used = new Set([tokens, ...sources].flatMap((text) => [...text.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1])));
    expect([...used].filter((name) => !defined.has(name))).toEqual([]);
  });
});
