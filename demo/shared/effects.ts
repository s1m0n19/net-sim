// Effetti passeggeri: onde, scintille, scritte che salgono, lampi.
// Ognuno vive per un po' e poi sparisce da sé.

import { clamp, ease, glow, LIGHT_BLEND, neonStroke, text, type Ctx } from "./draw";
import { isLight, palette } from "./palette";

interface Ripple {
  kind: "ripple";
  x: number;
  y: number;
  color: string;
  age: number;
  life: number;
  radius: number;
  width: number;
}

interface Particle {
  kind: "particle";
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  age: number;
  life: number;
  size: number;
}

interface FloatText {
  kind: "text";
  x: number;
  y: number;
  str: string;
  color: string;
  age: number;
  life: number;
  size: number;
}

type Effect = Ripple | Particle | FloatText;

export class Effects {
  private items: Effect[] = [];
  /** Intensità del lampo a tutto schermo, da 0 a 1. */
  flash = 0;
  flashColor = palette.text;
  /** Quanto trema la scena, in pixel. */
  shake = 0;

  /** Un'onda circolare che si allarga. */
  ripple(x: number, y: number, color: string, radius = 80, life = 0.8, width = 3): void {
    this.items.push({ kind: "ripple", x, y, color, radius, life, width, age: 0 });
  }

  /** Una manciata di scintille in tutte le direzioni. */
  burst(x: number, y: number, color: string, count = 18, speed = 260, life = 0.9, size = 10): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.65);
      this.items.push({
        kind: "particle",
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        color,
        age: 0,
        life: life * (0.6 + Math.random() * 0.4),
        size: size * (0.6 + Math.random() * 0.6),
      });
    }
  }

  /** Una scritta che sale e svanisce. */
  float(x: number, y: number, str: string, color: string, size = 24, life = 1.4): void {
    this.items.push({ kind: "text", x, y, str, color, size, life, age: 0 });
  }

  /** Un lampo a tutto schermo. */
  flashScreen(color: string, amount = 1): void {
    this.flashColor = color;
    this.flash = Math.max(this.flash, amount);
  }

  get count(): number {
    return this.items.length;
  }

  clear(): void {
    this.items = [];
    this.flash = 0;
    this.shake = 0;
  }

  update(dt: number): void {
    for (const e of this.items) {
      e.age += dt;
      if (e.kind === "particle") {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vx *= Math.pow(0.15, dt);
        e.vy *= Math.pow(0.15, dt);
      } else if (e.kind === "text") {
        e.y -= 40 * dt;
      }
    }
    this.items = this.items.filter((e) => e.age < e.life);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.shake = Math.max(0, this.shake - dt * 30);
  }

  draw(ctx: Ctx): void {
    for (const e of this.items) {
      const t = clamp(e.age / e.life);
      if (e.kind === "ripple") {
        const r = e.radius * ease.out(t);
        neonStroke(ctx, (c) => c.arc(e.x, e.y, Math.max(r, 1), 0, Math.PI * 2), e.color, e.width, 1 - t);
      } else if (e.kind === "particle") {
        glow(ctx, e.x, e.y, e.size * (1.6 - t), e.color, 1 - t);
      } else {
        text(ctx, e.str, e.x, e.y, {
          size: e.size,
          weight: 700,
          color: e.color,
          align: "center",
          alpha: t < 0.15 ? t / 0.15 : 1 - ease.in(t),
          glow: 14,
        });
      }
    }
  }

  /** Il lampo a tutto schermo, da disegnare per ultimo. */
  drawFlash(ctx: Ctx, w: number, h: number): void {
    if (this.flash <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = LIGHT_BLEND;
    ctx.globalAlpha = this.flash * (isLight ? 0.3 : 0.6);
    ctx.fillStyle = this.flashColor;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}
