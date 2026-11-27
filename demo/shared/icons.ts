// Le sagome dei dispositivi, al neon: PC, server, switch, router.
// Sono disegnate attorno al loro centro; `deviceRadius` dice quanto sono
// grandi, così i pacchetti partono e arrivano dal bordo.

import { glow, neonStroke, type Ctx } from "./draw";
import { mix, palette, rgba } from "./palette";

export type DeviceKind = "pc" | "server" | "switch" | "router";

export interface DeviceLook {
  kind: DeviceKind;
  color: string;
  /** Ingrandimento, 1 = misura normale. */
  scale?: number;
  /** Lampo di attività, da 0 a 1: schermo e luci si accendono. */
  activity?: number;
  /** Spento: grigio e senza bagliore. */
  off?: boolean;
  /** Opacità complessiva, per comparire e sparire. */
  alpha?: number;
}

/**
 * Il raggio approssimato di un dispositivo, per far arrivare i cavi al bordo.
 */
export function deviceRadius(kind: DeviceKind, scale = 1): number {
  return { pc: 40, server: 42, switch: 62, router: 40 }[kind] * scale;
}

/**
 * Disegna un dispositivo.
 */
export function drawDevice(ctx: Ctx, x: number, y: number, look: DeviceLook): void {
  const s = look.scale ?? 1;
  const alpha = look.alpha ?? 1;
  if (alpha <= 0.01) return;
  const color = look.off ? "#4a5175" : look.color;
  const act = look.off ? 0 : (look.activity ?? 0);
  const power = (look.off ? 0.35 : 0.85 + act * 0.8) * alpha;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (!look.off) glow(ctx, 0, 0, 120, color, (0.18 + act * 0.45) * alpha);

  const body = (path: (c: Ctx) => void) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    const grad = ctx.createLinearGradient(0, -50, 0, 50);
    grad.addColorStop(0, mix(palette.panel, color, 0.18 + act * 0.25));
    grad.addColorStop(1, palette.bgDeep);
    ctx.fillStyle = grad;
    ctx.beginPath();
    path(ctx);
    ctx.fill();
    ctx.restore();
    neonStroke(ctx, path, color, 2.4, power);
  };

  switch (look.kind) {
    case "pc": {
      body((c) => c.roundRect(-38, -32, 76, 52, 7));
      // Lo schermo, che si accende con l'attività.
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = rgba(color, 0.12 + act * 0.5);
      ctx.beginPath();
      ctx.roundRect(-31, -25, 62, 38, 4);
      ctx.fill();
      ctx.restore();
      neonStroke(
        ctx,
        (c) => {
          c.moveTo(0, 20);
          c.lineTo(0, 31);
          c.moveTo(-17, 34);
          c.lineTo(17, 34);
        },
        color,
        2.4,
        power,
      );
      break;
    }
    case "server": {
      body((c) => c.roundRect(-28, -42, 56, 84, 7));
      for (let i = 0; i < 3; i++) {
        const yy = -26 + i * 24;
        neonStroke(
          ctx,
          (c) => {
            c.moveTo(-17, yy);
            c.lineTo(8, yy);
          },
          color,
          1.8,
          power * 0.8,
        );
        glow(ctx, 16, yy, 9, i === 1 && act > 0.2 ? palette.lime : color, (0.6 + act) * alpha);
      }
      break;
    }
    case "switch": {
      body((c) => c.roundRect(-62, -24, 124, 48, 9));
      // Le due frecce opposte del simbolo dello switch.
      neonStroke(
        ctx,
        (c) => {
          c.moveTo(-34, -7);
          c.lineTo(30, -7);
          c.moveTo(20, -15);
          c.lineTo(30, -7);
          c.lineTo(20, 1);
          c.moveTo(34, 8);
          c.lineTo(-30, 8);
          c.moveTo(-20, 0);
          c.lineTo(-30, 8);
          c.lineTo(-20, 16);
        },
        color,
        2.2,
        power,
      );
      break;
    }
    case "router": {
      body((c) => c.arc(0, 0, 38, 0, Math.PI * 2));
      // Quattro frecce: due entrano, due escono, come nel simbolo classico.
      neonStroke(
        ctx,
        (c) => {
          c.moveTo(-26, 0);
          c.lineTo(-8, 0);
          c.moveTo(-15, -7);
          c.lineTo(-8, 0);
          c.lineTo(-15, 7);
          c.moveTo(26, 0);
          c.lineTo(8, 0);
          c.moveTo(15, -7);
          c.lineTo(8, 0);
          c.lineTo(15, 7);
          c.moveTo(0, -8);
          c.lineTo(0, -26);
          c.moveTo(-7, -19);
          c.lineTo(0, -26);
          c.lineTo(7, -19);
          c.moveTo(0, 8);
          c.lineTo(0, 26);
          c.moveTo(-7, 19);
          c.lineTo(0, 26);
          c.lineTo(7, 19);
        },
        color,
        2.2,
        power,
      );
      break;
    }
  }
  ctx.restore();
}
