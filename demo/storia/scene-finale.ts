// L'ultima scena: la scuola. Logo, nome, laboratorio e il codice QR che
// porta al sito della scuola. Attorno al logo girano i pacchetti.

import { brand } from "../shared/brand";
import { clamp, ease, glow, text, type Ctx } from "../shared/draw";
import { Effects } from "../shared/effects";
import { drawLogo, drawQr } from "../shared/hud";
import { packetColors, palette } from "../shared/palette";
import { W, type Scene } from "./scene";

const ORBIT = [packetColors.echoRequest, packetColors.echoReply, packetColors.arpRequest, packetColors.arpReply, palette.violet, palette.teal];

export class FinaleScene implements Scene {
  name = "La scuola";
  duration = 18;
  private effects = new Effects();
  private burst = false;

  start(): void {
    this.effects.clear();
    this.burst = false;
  }

  update(dt: number, t: number): void {
    if (t > 0.5 && !this.burst) {
      this.burst = true;
      this.effects.ripple(W / 2, 250, palette.cyan, 600, 1.4, 5);
      this.effects.burst(W / 2, 250, palette.cyan, 30, 500, 1.4, 12);
    }
    this.effects.update(dt);
  }

  draw(ctx: Ctx, t: number): void {
    const a = (delay: number) => clamp((t - delay) / 0.7);
    const cx = W / 2;
    // I pacchetti in orbita attorno al logo.
    for (let i = 0; i < 18; i++) {
      const angle = t * 0.7 + (i / 18) * Math.PI * 2;
      const r = 190 + 14 * Math.sin(t * 2 + i);
      const x = cx + Math.cos(angle) * r * 1.25;
      const y = 250 + Math.sin(angle) * r * 0.55;
      glow(ctx, x, y, 26, ORBIT[i % ORBIT.length], 0.8 * a(0.3));
    }
    glow(ctx, cx, 250, 300, palette.blue, 0.3 * a(0.2));
    drawLogo(ctx, cx, 250, 200 * ease.outBack(a(0.3)), a(0.3));

    text(ctx, brand.schoolKind.toUpperCase(), cx, 405, { size: 24, weight: 700, align: "center", color: palette.muted, alpha: a(0.8), spacing: 6 });
    text(ctx, brand.schoolName, cx, 470, { size: 64, weight: 700, align: "center", alpha: a(0.9), glow: 22, glowColor: palette.blue });
    text(ctx, brand.schoolTagline, cx, 515, { size: 30, weight: 500, align: "center", color: palette.muted, alpha: a(1.2) });
    text(ctx, brand.lab.toUpperCase(), cx, 575, { size: 26, weight: 700, align: "center", color: palette.violet, alpha: a(1.5), spacing: 5, glow: 12 });

    const qrSize = 300;
    const qx = 420;
    const qy = 640;
    drawQr(ctx, qx, qy, qrSize, palette.cyan, a(2.2));
    const tx = qx + qrSize + 60;
    text(ctx, "Inquadra il codice", tx, qy + 70, { size: 30, weight: 500, color: palette.muted, alpha: a(2.6) });
    text(ctx, "Scopri la", tx, qy + 140, { size: 58, weight: 700, alpha: a(2.8) });
    text(ctx, "nostra scuola", tx, qy + 205, { size: 58, weight: 700, color: palette.cyan, alpha: a(2.8), glow: 18 });
    text(ctx, brand.websiteLabel, tx, qy + 268, { size: 28, weight: 500, mono: true, color: palette.text, alpha: a(3.1) });

    text(ctx, "Le animazioni sono calcolate da net-sim, il simulatore di reti del laboratorio", cx, 1110, {
      size: 22,
      weight: 500,
      align: "center",
      color: palette.muted,
      alpha: a(3.5) * 0.85,
    });
    this.effects.draw(ctx);
  }
}
