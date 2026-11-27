// Le didascalie grandi in basso, leggibili dal fondo dell'aula: una riga
// piccola colorata sopra, il titolo che si scrive da sé, una spiegazione.

import { clamp, ease, glow, measure, text, type Ctx } from "./draw";
import { mix, palette, rgba } from "./palette";

export interface CaptionText {
  kicker?: string;
  title: string;
  sub?: string;
  color?: string;
}

export class Caption {
  private current: CaptionText | null = null;
  private previous: CaptionText | null = null;
  private age = 0;
  private prevAge = 0;

  constructor(
    private x: number,
    private y: number,
    private width: number,
    private titleSize = 56,
  ) {}

  /** Cambia la didascalia; la stessa non riparte. */
  set(next: CaptionText | null): void {
    if (next && this.current && next.title === this.current.title && next.sub === this.current.sub) return;
    this.previous = this.current;
    this.prevAge = 0;
    this.current = next;
    this.age = 0;
  }

  get text(): CaptionText | null {
    return this.current;
  }

  update(dt: number): void {
    this.age += dt;
    this.prevAge += dt;
  }

  draw(ctx: Ctx, alpha = 1): void {
    if (this.previous && this.prevAge < 0.35) {
      this.drawOne(ctx, this.previous, 99, (1 - this.prevAge / 0.35) * alpha, -this.prevAge * 60);
    }
    if (this.current) {
      const fadeIn = clamp((this.age - 0.15) / 0.35);
      this.drawOne(ctx, this.current, this.age - 0.15, fadeIn * alpha, (1 - ease.out(fadeIn)) * 30);
    }
  }

  private drawOne(ctx: Ctx, c: CaptionText, age: number, alpha: number, dy: number): void {
    if (alpha <= 0.01) return;
    const color = c.color ?? palette.cyan;
    const x = this.x;
    let y = this.y + dy;
    // La barra colorata a sinistra.
    ctx.save();
    ctx.globalAlpha = alpha;
    const grad = ctx.createLinearGradient(0, y - 20, 0, y + 150);
    grad.addColorStop(0, color);
    grad.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = grad;
    ctx.fillRect(x - 28, y - 22, 6, c.sub ? 170 : 110);
    ctx.restore();
    glow(ctx, x - 25, y - 10, 40, color, 0.5 * alpha);

    if (c.kicker) {
      text(ctx, c.kicker.toUpperCase(), x, y, { size: 24, weight: 700, color, alpha, spacing: 4, glow: 12 });
      y += 66;
    } else {
      y += 40;
    }
    // Il titolo si scrive una lettera alla volta.
    const shown = Math.max(0, Math.floor(age * 48));
    const title = c.title.slice(0, shown);
    text(ctx, title, x, y, { size: this.titleSize, weight: 700, color: palette.text, alpha, glow: 18, glowColor: rgba(color, 0.8) });
    if (shown < c.title.length && Math.floor(age * 6) % 2 === 0) {
      const w = measure(ctx, title, { size: this.titleSize, weight: 700 });
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fillRect(x + w + 6, y - this.titleSize * 0.75, 5, this.titleSize * 0.85);
      ctx.restore();
    }
    if (c.sub) {
      const subAlpha = clamp((age - c.title.length / 48) / 0.5) * alpha;
      const lines = wrap(ctx, c.sub, this.width, 32);
      lines.forEach((line, i) => {
        text(ctx, line, x, y + 54 + i * 42, { size: 32, weight: 400, color: mix(palette.text, color, 0.25), alpha: subAlpha });
      });
    }
  }
}

/**
 * Divide un testo in righe che stanno in una larghezza.
 */
export function wrap(ctx: Ctx, str: string, width: number, size: number, weight = 400): string[] {
  const words = str.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const tryLine = line ? `${line} ${word}` : word;
    if (measure(ctx, tryLine, { size, weight }) > width && line) {
      lines.push(line);
      line = word;
    } else {
      line = tryLine;
    }
  }
  if (line) lines.push(line);
  return lines;
}
