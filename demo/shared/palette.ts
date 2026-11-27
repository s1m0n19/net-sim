// La palette delle demo, in un punto solo: neon su un fondo notturno.
// È volutamente diversa da quella dell'app: qui conta farsi notare da
// lontano, su un proiettore.

import type { EthernetFrame } from "../../src/engine/model/frames";

// Il tema: scuro (il primo, per i proiettori in aula buia) o chiaro. Si
// sceglie con ?tema=chiaro nell'indirizzo, oppure alla costruzione (vedi
// build.mjs, che produce anche i file "-chiaro").
function chosenTheme(): "scuro" | "chiaro" {
  const fromUrl = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("tema");
  const fromBuild = typeof __DEMO_THEME__ === "undefined" ? "" : __DEMO_THEME__;
  return (fromUrl ?? fromBuild) === "chiaro" ? "chiaro" : "scuro";
}

/** Il tema in uso. */
export const theme = chosenTheme();
/** Vero se il tema è chiaro: la luce non si somma, i colori si sovrappongono. */
export const isLight = theme === "chiaro";

const dark = {
  bg: "#0b1233",
  bgDeep: "#070b22",
  bgGlow: "#202f70",
  grid: "#2a3c90",
  text: "#f3f6ff",
  muted: "#a3afe6",
  panel: "#141e4e",

  cyan: "#29e7ff",
  magenta: "#ff3dd8",
  amber: "#ffbe2e",
  lime: "#8bff5a",
  violet: "#a27dff",
  red: "#ff3b5c",
  orange: "#ff7a2e",
  blue: "#3d8bff",
  teal: "#2ef2c0",
  pink: "#ff5fa2",
  gold: "#ffd84a",
};

// Nel tema chiaro i colori sono più saturi e più scuri, per staccarsi dal
// fondo; il fondo non è bianco puro, che sul proiettore abbaglia.
const light: typeof dark = {
  bg: "#eaf0fd",
  bgDeep: "#d9e2f7",
  bgGlow: "#ffffff",
  grid: "#b4c2ea",
  text: "#131a3d",
  muted: "#55618f",
  panel: "#ffffff",

  cyan: "#0094d0",
  magenta: "#cf1897",
  amber: "#e08400",
  lime: "#259a3a",
  violet: "#6a4ded",
  red: "#dc2647",
  orange: "#ea5c10",
  blue: "#2c66dc",
  teal: "#06a088",
  pink: "#dd427c",
  gold: "#c49300",
};

export const palette = isLight ? light : dark;

/** I colori dei pacchetti, secondo che cosa portano. */
export const packetColors = {
  arpRequest: palette.amber,
  arpReply: palette.lime,
  echoRequest: palette.cyan,
  echoReply: palette.magenta,
  icmpError: palette.orange,
};

/** I colori delle VLAN, per numero; le altre prendono il blu. */
export const vlanColors: Record<number, string> = {
  10: palette.teal,
  20: palette.pink,
  30: palette.gold,
};

/** Colori distinti per le reti locali della rete viva. */
export const lanColors = [palette.cyan, palette.magenta, palette.lime, palette.amber, palette.violet, palette.teal, palette.pink, palette.blue];

/**
 * Il colore di un frame secondo il suo contenuto.
 *
 * @param frame - il frame
 * @returns il colore del pacchetto
 */
export function frameColor(frame: EthernetFrame): string {
  if (frame.etherType === "ARP") {
    return frame.payload.operation === "request" ? packetColors.arpRequest : packetColors.arpReply;
  }
  const icmp = frame.payload.payload;
  if (icmp.type === "echo-request") return packetColors.echoRequest;
  if (icmp.type === "echo-reply") return packetColors.echoReply;
  return packetColors.icmpError;
}

/**
 * Una breve etichetta per un frame, da mostrare accanto al pacchetto.
 *
 * @param frame - il frame
 * @returns per esempio "ARP?", "PING", "PONG"
 */
export function frameLabel(frame: EthernetFrame): string {
  if (frame.etherType === "ARP") return frame.payload.operation === "request" ? "ARP ?" : "ARP !";
  const icmp = frame.payload.payload;
  if (icmp.type === "echo-request") return "PING";
  if (icmp.type === "echo-reply") return "PONG";
  return "ICMP";
}

/**
 * Un colore spostato verso quello del testo: più chiaro nel tema scuro, più
 * scuro in quello chiaro. Serve alle scritte colorate, che devono leggersi.
 *
 * @param color - il colore, #rrggbb
 * @param t - quanto spostarlo, da 0 a 1
 * @returns il colore risultante
 */
export function ink(color: string, t: number): string {
  return mix(color, palette.text, t);
}

/**
 * Un colore con trasparenza.
 *
 * @param hex - colore nella forma #rrggbb
 * @param alpha - opacità da 0 a 1
 * @returns il colore come rgba(...)
 */
export function rgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/**
 * Mescola due colori.
 *
 * @param a - primo colore, #rrggbb
 * @param b - secondo colore, #rrggbb
 * @param t - quanto del secondo, da 0 a 1
 * @returns il colore risultante, #rrggbb
 */
export function mix(a: string, b: string, t: number): string {
  const na = parseInt(a.slice(1), 16);
  const nb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((na >> shift) & 255) * (1 - t) + ((nb >> shift) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}
