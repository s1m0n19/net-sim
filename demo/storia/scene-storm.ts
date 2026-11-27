// Scena 5, il gran finale: tre switch in anello e una tempesta di
// broadcast. È il simulatore vero a moltiplicare i frame e a fermarsi
// quando riconosce la tempesta; qui si accelera il tempo e si fa esplodere.

import { ping } from "../../src/engine/actions";
import type { Trace } from "../../src/engine/simulator";
import { clamp, glow, text, type Ctx } from "../shared/draw";
import { NetBuilder, type BuiltNetwork } from "../shared/net-builder";
import type { NetViewOptions } from "../shared/net-view";
import { mix, palette } from "../shared/palette";
import { NetScene, W } from "./scene";

const PING_AT = 4;

export class StormScene extends NetScene {
  name = "La tempesta";
  duration = 22;
  protected tickSeconds = 1.2;
  private pinged = false;
  private meltdownAt: number | null = null;
  private time = 0;
  private peak = 0;
  private embers: { x: number; y: number; vx: number; vy: number; color: string }[] = [];

  protected build(): BuiltNetwork {
    return new NetBuilder()
      .switch("sw1", "SW1", 4, { x: 560, y: 260, color: palette.orange })
      .switch("sw2", "SW2", 4, { x: 1040, y: 260, color: palette.orange })
      .switch("sw3", "SW3", 4, { x: 560, y: 650, color: palette.orange })
      .switch("sw4", "SW4", 4, { x: 1040, y: 650, color: palette.orange })
      .pc("pc1", "PC1", "192.168.1.10", { x: 200, y: 455, color: palette.cyan })
      .pc("pc2", "PC2", "192.168.1.11", { x: 1400, y: 455, color: palette.cyan })
      // Ogni switch collegato a tutti gli altri: tante strade, tanti anelli.
      .link("sw1", "sw2")
      .link("sw1", "sw3")
      .link("sw1", "sw4")
      .link("sw2", "sw3")
      .link("sw2", "sw4")
      .link("sw3", "sw4")
      .link("pc1", "sw3")
      .link("pc2", "sw2")
      .build();
  }

  protected viewOptions(): NetViewOptions {
    return { labelOf: () => null };
  }

  start(): void {
    super.start();
    this.pinged = false;
    this.meltdownAt = null;
    this.peak = 0;
    this.embers = [];
    this.player.tickSeconds = this.tickSeconds;
    this.view.packetLabels = false;
    this.view.alpha = 1;
  }

  protected onTrace(trace: Trace): void {
    if (trace.kind === "simulation-suspended") {
      this.meltdown();
    }
  }

  private meltdown(): void {
    this.meltdownAt = this.time;
    const fx = this.view.effects;
    fx.flashScreen(palette.red, 1);
    fx.shake = 26;
    // Ogni frame in viaggio esplode in scintille.
    for (const f of this.player.flights.slice(0, 120)) {
      const a = this.view.place(f.from.deviceId)!;
      const b = this.view.place(f.to.deviceId)!;
      const t = Math.random();
      fx.burst(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, Math.random() < 0.5 ? palette.amber : palette.red, 3, 520, 1.6, 12);
    }
    for (const id of ["sw1", "sw2", "sw3", "sw4"]) {
      const p = this.view.place(id)!;
      fx.ripple(p.x, p.y, palette.red, 900, 1.8, 8);
      fx.burst(p.x, p.y, palette.orange, 40, 700, 1.8, 14);
    }
    for (let i = 0; i < 90; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = 40 + Math.random() * 160;
      this.embers.push({ x: W / 2, y: 520, vx: Math.cos(angle) * v * 3, vy: Math.sin(angle) * v * 2, color: Math.random() < 0.5 ? palette.red : palette.amber });
    }
    this.caption.set({
      kicker: "Rete bloccata",
      title: "La rete è sommersa!",
      sub: "Per questo le reti vere usano lo Spanning Tree Protocol: trova gli anelli e spegne i cavi di troppo.",
      color: palette.red,
    });
  }

  update(dt: number, t: number): void {
    this.time = t;
    if (t > 0.4 && !this.hasSaid("intro")) {
      this.once("intro", {
        kicker: "Attenzione",
        title: "Quattro switch, tutti collegati…",
        sub: "Sembra un'idea furba: se un cavo si rompe, c'è sempre un'altra strada. Proviamo.",
        color: palette.orange,
      });
    }
    if (t > PING_AT && !this.pinged) {
      this.pinged = true;
      // Un indirizzo che nessuno ha: la richiesta ARP gira senza fine.
      this.player.act(ping("pc1", "192.168.1.99", 1));
    }
    const n = this.player.flights.length;
    this.peak = Math.max(this.peak, n);
    if (n >= 6) {
      this.once("storm", {
        kicker: "Tempesta di broadcast",
        title: "…e il broadcast non si ferma più",
        sub: "Ogni switch lo rimanda su tutti gli altri cavi: le copie girano in tondo e raddoppiano a ogni passo.",
        color: palette.red,
      });
    }
    // Il tempo accelera man mano che la tempesta cresce.
    if (this.pinged && this.meltdownAt === null) {
      this.player.tickSeconds = n < 12 ? 1.2 : n < 60 ? 0.85 : 0.6;
      if (n > 10) this.view.effects.shake = Math.max(this.view.effects.shake, Math.min(12, n / 12));
    }
    for (const e of this.embers) {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.vx *= Math.pow(0.4, dt);
      e.vy = e.vy * Math.pow(0.4, dt) + 30 * dt;
    }
    super.update(dt, t);
  }

  protected drawBehind(ctx: Ctx): void {
    // Il cielo si arrossa con la tempesta.
    const heat = this.meltdownAt !== null ? 1 : clamp(this.player.flights.length / 60);
    if (heat > 0) {
      const pulse = 0.8 + 0.2 * Math.sin(this.time * 9);
      glow(ctx, W / 2, 500, 900, palette.red, 0.35 * heat * pulse);
    }
  }

  protected drawAbove(ctx: Ctx): void {
    const n = this.meltdownAt !== null ? this.peak : this.player.flights.length;
    if (this.pinged) {
      const color = mix(palette.amber, palette.red, clamp(n / 40));
      text(ctx, "FRAME IN CIRCOLO", W - 110, 210, { size: 22, weight: 700, color: palette.muted, align: "right", spacing: 3 });
      text(ctx, String(n), W - 110, 300, { size: 96, weight: 700, mono: true, color, align: "right", glow: 30 });
    }
    const fade = this.meltdownAt === null ? 1 : clamp(1 - (this.time - this.meltdownAt - 2) / 5);
    for (const e of this.embers) glow(ctx, e.x, e.y, 14, e.color, 0.8 * fade);
    if (this.meltdownAt !== null) {
      const k = clamp((this.time - this.meltdownAt) / 0.6);
      this.view.alpha = 1 - 0.65 * k;
      text(ctx, "TEMPESTA DI BROADCAST", W / 2, 490, {
        size: 84,
        weight: 700,
        color: palette.text,
        align: "center",
        glow: 40,
        glowColor: palette.red,
        alpha: k * (0.75 + 0.25 * Math.sin(this.time * 12)),
        spacing: 4,
      });
    }
  }
}
