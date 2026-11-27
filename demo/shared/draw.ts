// Gli strumenti di disegno al neon: bagliori, linee luminose, testi, fondo.
//
// Il bagliore si ottiene sommando la luce (composizione "lighter") di più
// passate dello stesso tratto, larghe e trasparenti fuori, sottili e
// chiare dentro. È più leggero di `shadowBlur`, che sui PC del laboratorio
// costerebbe troppo con centinaia di pacchetti.
//
// Nel tema chiaro la luce sommata al bianco darebbe bianco: lì le passate
// si sovrappongono normalmente, come colore e non come luce.

/** La composizione per gli effetti di luce, secondo il tema. */
export const LIGHT_BLEND: GlobalCompositeOperation = isLight ? "source-over" : "lighter";

import { isLight, mix, palette, rgba } from "./palette";

export type Ctx = CanvasRenderingContext2D;

const sprites = new Map<string, HTMLCanvasElement>();

/**
 * Un alone luminoso rotondo, preparato una volta e riusato.
 *
 * @param color - il colore
 * @param radius - il raggio in pixel logici
 * @returns un canvas da disegnare centrato
 */
export function glowSprite(color: string, radius: number): HTMLCanvasElement {
  const key = `${color}/${Math.round(radius)}`;
  let sprite = sprites.get(key);
  if (sprite !== undefined) return sprite;
  sprite = document.createElement("canvas");
  const size = Math.ceil(radius * 2);
  sprite.width = size;
  sprite.height = size;
  const g = sprite.getContext("2d")!;
  const grad = g.createRadialGradient(radius, radius, 0, radius, radius, radius);
  if (isLight) {
    grad.addColorStop(0, rgba(mix(color, "#ffffff", 0.25), 1));
    grad.addColorStop(0.15, rgba(color, 0.85));
    grad.addColorStop(0.35, rgba(color, 0.42));
    grad.addColorStop(0.65, rgba(color, 0.13));
    grad.addColorStop(1, rgba(color, 0));
  } else {
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.12, mix(color, "#ffffff", 0.5));
    grad.addColorStop(0.3, rgba(color, 0.6));
    grad.addColorStop(0.6, rgba(color, 0.14));
    grad.addColorStop(1, rgba(color, 0));
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  sprites.set(key, sprite);
  return sprite;
}

/**
 * Disegna un alone luminoso, sommando la luce a ciò che c'è sotto.
 *
 * @param ctx - il contesto
 * @param x - centro
 * @param y - centro
 * @param radius - raggio
 * @param color - colore
 * @param alpha - intensità da 0 a 1
 */
export function glow(ctx: Ctx, x: number, y: number, radius: number, color: string, alpha = 1): void {
  if (alpha <= 0.01 || radius <= 0.5) return;
  const sprite = glowSprite(color, Math.max(8, Math.min(radius, 400)));
  ctx.save();
  ctx.globalCompositeOperation = LIGHT_BLEND;
  ctx.globalAlpha = Math.min(alpha * (isLight ? 0.8 : 1), 1);
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

/**
 * Ripassa un tracciato con un tratto al neon.
 *
 * @param ctx - il contesto
 * @param path - disegna il tracciato (beginPath è già fatto)
 * @param color - colore
 * @param width - spessore del nucleo
 * @param power - intensità da 0 a 1 (o più, per un lampo)
 */
export function neonStroke(ctx: Ctx, path: (ctx: Ctx) => void, color: string, width = 3, power = 1): void {
  if (power <= 0.01) return;
  // Sul chiaro un tratto tenue sparisce: si rinforza.
  if (isLight) power = Math.min(1, power * 1.7);
  ctx.save();
  ctx.globalCompositeOperation = LIGHT_BLEND;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // Nel tema chiaro: un alone tenue e un tubo pieno con un filo chiaro dentro.
  const passes: [number, number, string][] = isLight
    ? [
        [width * 6, 0.06, color],
        [width * 2.6, 0.15, color],
        [width * 1.3, 0.9, color],
        [width * 0.45, 0.55, mix(color, "#ffffff", 0.6)],
      ]
    : [
        [width * 8, 0.05, color],
        [width * 3.5, 0.16, color],
        [width * 1.6, 0.5, color],
        [width * 0.7, 0.9, mix(color, "#ffffff", 0.55)],
      ];
  for (const [w, a, c] of passes) {
    ctx.beginPath();
    path(ctx);
    ctx.lineWidth = w;
    ctx.strokeStyle = rgba(c, Math.min(a * power, 1));
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Una linea al neon tra due punti.
 */
export function neonLine(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, width = 3, power = 1): void {
  neonStroke(
    ctx,
    (c) => {
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
    },
    color,
    width,
    power,
  );
}

export interface TextStyle {
  size: number;
  weight?: number;
  color?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  mono?: boolean;
  /** Raggio del bagliore attorno alle lettere; 0 per nessuno. */
  glow?: number;
  glowColor?: string;
  alpha?: number;
  /** Spaziatura tra le lettere, in pixel. */
  spacing?: number;
}

/**
 * Il font di un testo.
 *
 * @param style - lo stile
 * @returns la stringa da assegnare a ctx.font
 */
export function fontOf(style: TextStyle): string {
  const family = style.mono ? '"IBM Plex Mono", ui-monospace, monospace' : '"IBM Plex Sans", system-ui, sans-serif';
  return `${style.weight ?? 400} ${style.size}px ${family}`;
}

/**
 * Scrive un testo, eventualmente luminoso.
 */
export function text(ctx: Ctx, str: string, x: number, y: number, style: TextStyle): void {
  ctx.save();
  ctx.font = fontOf(style);
  ctx.textAlign = style.align ?? "left";
  ctx.textBaseline = style.baseline ?? "alphabetic";
  ctx.globalAlpha = style.alpha ?? 1;
  if (style.spacing) ctx.letterSpacing = `${style.spacing}px`;
  ctx.fillStyle = style.color ?? palette.text;
  if (style.glow) {
    ctx.shadowColor = style.glowColor ?? style.color ?? palette.text;
    // Sul chiaro un bagliore pieno sfoca le lettere: resta solo un'ombra lieve.
    ctx.shadowBlur = isLight ? style.glow * 0.25 : style.glow;
  }
  ctx.fillText(str, x, y);
  ctx.restore();
}

/**
 * La larghezza di un testo.
 */
export function measure(ctx: Ctx, str: string, style: TextStyle): number {
  ctx.save();
  ctx.font = fontOf(style);
  if (style.spacing) ctx.letterSpacing = `${style.spacing}px`;
  const w = ctx.measureText(str).width;
  ctx.restore();
  return w;
}

/**
 * Un riquadro scuro e semitrasparente con il bordo luminoso, per tabelle e
 * didascalie.
 */
export function panel(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, alpha = 1, radius = 18): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, rgba(palette.panel, 0.92));
  grad.addColorStop(1, rgba(palette.bgDeep, 0.92));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.restore();
  neonStroke(ctx, (c) => c.roundRect(x, y, w, h, radius), color, 1.6, 0.7 * alpha);
}

// Funzioni di andamento: da 0 a 1, più naturali di una retta.
export const ease = {
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t: number) => 1 - Math.pow(1 - t, 3),
  in: (t: number) => t * t * t,
  outBack: (t: number) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
};

/** Limita un numero tra due estremi. */
export function clamp(v: number, lo = 0, hi = 1): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Un generatore di numeri casuali con seme: le demo si ripetono uguali. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Il fondo: un cielo notturno con una griglia di punti e polvere luminosa
 * che sale piano, per dare movimento anche quando la rete è ferma.
 */
export class Backdrop {
  private motes: { x: number; y: number; r: number; speed: number; phase: number; color: string }[] = [];
  private time = 0;

  /** Il pavimento a griglia in prospettiva, che scorre verso chi guarda. */
  floor = true;

  constructor(
    private width: number,
    private height: number,
    count = 70,
    colors: string[] = [palette.blue, palette.violet, palette.cyan],
  ) {
    const rand = seededRandom(7);
    for (let i = 0; i < count; i++) {
      this.motes.push({
        x: rand() * width,
        y: rand() * height,
        r: 1 + rand() * 2.5,
        speed: 6 + rand() * 18,
        phase: rand() * Math.PI * 2,
        color: colors[i % colors.length],
      });
    }
  }

  update(dt: number): void {
    this.time += dt;
    for (const m of this.motes) {
      m.y -= m.speed * dt;
      if (m.y < -10) {
        m.y = this.height + 10;
      }
    }
  }

  private drawFloor(ctx: Ctx): void {
    const { width: w, height: h } = this;
    const horizon = h * 0.47;
    const vx = w / 2;
    ctx.save();
    ctx.globalCompositeOperation = LIGHT_BLEND;
    // Le linee che vanno verso il punto di fuga.
    for (let i = -14; i <= 14; i++) {
      const xBottom = vx + i * w * 0.16;
      const grad = ctx.createLinearGradient(0, horizon, 0, h);
      grad.addColorStop(0, rgba(palette.violet, 0));
      grad.addColorStop(1, rgba(palette.magenta, 0.22));
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(vx + i * 6, horizon);
      ctx.lineTo(xBottom, h);
      ctx.stroke();
    }
    // Le linee trasversali, sempre più fitte verso l'orizzonte, che scorrono.
    const scroll = (this.time * 0.18) % 1;
    for (let k = 0; k < 14; k++) {
      const z = (k + 1 - scroll) / 14;
      const y = horizon + (h - horizon) * Math.pow(z, 2.2);
      ctx.strokeStyle = rgba(palette.magenta, 0.26 * z);
      ctx.lineWidth = 1 + z;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
    glow(ctx, vx, horizon, w * 0.5, palette.violet, 0.12);
  }

  draw(ctx: Ctx, tint: string = palette.bgGlow, gridAlpha = 1): void {
    const { width: w, height: h } = this;
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.bgDeep;
    ctx.fillRect(0, 0, w, h);
    const grad = ctx.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, Math.max(w, h) * 0.75);
    grad.addColorStop(0, rgba(tint, 0.85));
    grad.addColorStop(0.45, rgba(palette.bg, 0.95));
    grad.addColorStop(1, palette.bgDeep);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Due aurore di colore che vagano piano dietro a tutto.
    ctx.restore();
    const t = this.time;
    glow(ctx, w * (0.3 + 0.15 * Math.sin(t * 0.07)), h * (0.3 + 0.1 * Math.cos(t * 0.05)), w * 0.55, palette.magenta, 0.1);
    glow(ctx, w * (0.7 + 0.15 * Math.cos(t * 0.06)), h * (0.35 + 0.1 * Math.sin(t * 0.08)), w * 0.55, palette.cyan, 0.1);
    if (this.floor) this.drawFloor(ctx);
    ctx.save();

    // Griglia di punti, che respira piano.
    const step = 50;
    ctx.fillStyle = rgba(palette.grid, (0.5 + 0.15 * Math.sin(this.time * 0.6)) * gridAlpha);
    for (let y = step / 2; y < h; y += step) {
      for (let x = step / 2; x < w; x += step) {
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }
    ctx.restore();

    for (const m of this.motes) {
      const a = 0.25 + 0.25 * Math.sin(this.time * 1.3 + m.phase);
      glow(ctx, m.x, m.y, m.r * 7, m.color, a);
    }
  }
}

/**
 * Oscura i bordi dello schermo, per concentrare lo sguardo al centro.
 */
export function vignette(ctx: Ctx, w: number, h: number, strength = 0.65): void {
  ctx.save();
  const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  // Sul chiaro i bordi si velano di un blu tenue invece di annerirsi.
  const edge = isLight ? `rgba(70, 90, 160, ${strength * 0.4})` : `rgba(0,0,0,${strength})`;
  grad.addColorStop(0, isLight ? "rgba(70, 90, 160, 0)" : "rgba(0,0,0,0)");
  grad.addColorStop(1, edge);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
