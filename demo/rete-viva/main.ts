// La rete viva: una rete che si costruisce da sola, si riempie di traffico
// vero (ping tra PC qualsiasi, ARP, router che inoltrano), ogni tanto perde
// un cavo, poi si dissolve e rinasce con un'altra forma. Per il proiettore
// del laboratorio di informatica (4:3), in loop senza fine.

import "../shared/fonts";
import { connectLink, disconnectLink, ping } from "../../src/engine/actions";
import type { Device } from "../../src/engine/model/network";
import type { Trace } from "../../src/engine/simulator";
import { Backdrop, clamp, glow, panel, text, vignette, type Ctx } from "../shared/draw";
import { drawBrand, drawQrCorner } from "../shared/hud";
import { NetView } from "../shared/net-view";
import { packetColors, palette } from "../shared/palette";
import { Player } from "../shared/player";
import { createStage, fontsReady, kioskMode, runLoop } from "../shared/stage";
import { buildStar, buildTwoSites, type LivingNetwork } from "./topologies";

const W = 1600;
const H = 1200;
const APPEAR_EVERY = 0.32;
const LIVE_SECONDS = 150;
const COLLAPSE_SECONDS = 4;
const SHAPES = [buildStar, buildTwoSites];

type Phase = "grow" | "live" | "collapse";

interface TickerLine {
  text: string;
  color: string;
  age: number;
}

class LivingDemo {
  private cycle = 0;
  private phase: Phase = "grow";
  private time = 0;
  net!: LivingNetwork;
  player!: Player;
  view!: NetView;
  private nextPing = 0;
  private nextCut = 0;
  private cut: { linkId: string; name: string; until: number } | null = null;
  private stats = { frames: 0, arp: 0, ok: 0, lost: 0 };
  private ticker: TickerLine[] = [];
  private names = new Map<string, string>();

  start(shape = this.cycle): void {
    this.net = SHAPES[shape % SHAPES.length]();
    this.player = new Player(this.net.sim, 0.42);
    this.view = new NetView(this.player, this.net.places, {
      scale: 0.78,
      captionOf: (d: Device) => ({ name: d.name }),
    });
    this.view.packetLabels = false;
    for (const id of this.net.order) this.view.reveal.set(id, 0);
    for (const link of this.net.sim.network.links) this.view.linkReveal.set(link.id, 0);
    this.names = new Map(this.net.sim.network.devices.map((d) => [d.id, d.name]));
    this.player.onTrace((t) => this.react(t));
    this.phase = "grow";
    this.time = 0;
    this.nextPing = 0;
    this.nextCut = 26;
    this.cut = null;
    this.stats = { frames: 0, arp: 0, ok: 0, lost: 0 };
    this.ticker = [];
  }

  private say(text: string, color: string): void {
    this.ticker.unshift({ text, color, age: 0 });
    this.ticker.length = Math.min(this.ticker.length, 5);
  }

  private nameOfIp(ip: string): string {
    const host = this.net.hosts.find((h) => h.ip === ip);
    return host ? (this.names.get(host.id) ?? ip) : ip;
  }

  private react(trace: Trace): void {
    if (trace.kind === "frame-sent") {
      this.stats.frames++;
      if (trace.frame.etherType === "ARP" && trace.frame.payload.operation === "request") {
        const sender = this.net.sim.network.devices.find((d) => d.id === trace.from.deviceId);
        if (sender && sender.kind !== "switch") {
          this.stats.arp++;
          if (Math.random() < 0.3) this.say(`${sender.name} chiede: «chi ha ${trace.frame.payload.targetIp}?»`, packetColors.arpRequest);
        }
      }
    } else if (trace.kind === "ping-result") {
      const from = this.names.get(trace.deviceId) ?? "?";
      const to = this.nameOfIp(trace.targetIp);
      if (trace.outcome === "reply") {
        this.stats.ok++;
        this.say(`✔  ${from} → ${to}: risposta`, packetColors.echoReply);
        const p = this.view.place(trace.deviceId);
        if (p) this.view.effects.burst(p.x, p.y, packetColors.echoReply, 8, 140, 0.6, 7);
      } else {
        this.stats.lost++;
        this.say(`✖  ${from} → ${to}: nessuna risposta`, palette.red);
      }
    }
  }

  private revealedHosts() {
    return this.net.hosts.filter((h) => (this.view.reveal.get(h.id) ?? 0) >= 1);
  }

  private sendRandomPing(): void {
    const hosts = this.revealedHosts();
    const pcs = hosts.filter((h) => h.id !== "srv");
    if (pcs.length < 2) return;
    const src = pcs[Math.floor(Math.random() * pcs.length)];
    const roll = Math.random();
    let candidates = hosts.filter((h) => h.id !== src.id);
    if (roll < 0.3) candidates = candidates.filter((h) => h.id === "srv");
    else if (roll < 0.5) candidates = candidates.filter((h) => h.lan === src.lan);
    else candidates = candidates.filter((h) => h.lan !== src.lan);
    if (candidates.length === 0) candidates = hosts.filter((h) => h.id !== src.id);
    const dst = candidates[Math.floor(Math.random() * candidates.length)];
    this.player.act(ping(src.id, dst.ip, 1));
  }

  private cutRandomCable(): void {
    const pcs = this.net.hosts.filter((h) => h.id !== "srv");
    const victim = pcs[Math.floor(Math.random() * pcs.length)];
    const link = this.net.sim.network.links.find((l) => l.a.deviceId === victim.id || l.b.deviceId === victim.id);
    if (!link) return;
    this.player.act(disconnectLink(link.id));
    const name = this.names.get(victim.id) ?? "?";
    this.cut = { linkId: link.id, name, until: this.time + 8 };
    this.say(`✂  il cavo di ${name} si è staccato`, palette.orange);
    const p = this.view.place(victim.id);
    if (p) {
      this.view.effects.burst(p.x, p.y, palette.red, 30, 300, 1, 10);
      this.view.effects.float(p.x, p.y - 50, "cavo staccato!", palette.orange, 24, 2.2);
    }
  }

  update(dt: number): void {
    this.time += dt;
    for (const line of this.ticker) line.age += dt;
    const t = this.time;

    if (this.phase === "grow") {
      this.net.order.forEach((id, i) => {
        const before = this.view.reveal.get(id) ?? 0;
        const now = clamp((t - i * APPEAR_EVERY) / 0.5);
        this.view.reveal.set(id, now);
        if (before === 0 && now > 0) {
          const p = this.view.place(id)!;
          this.view.effects.ripple(p.x, p.y, p.color, 110, 0.8, 3);
          this.view.effects.burst(p.x, p.y, p.color, 10, 160, 0.7, 7);
        }
      });
      for (const link of this.net.sim.network.links) {
        const ia = this.net.order.indexOf(link.a.deviceId);
        const ib = this.net.order.indexOf(link.b.deviceId);
        this.view.linkReveal.set(link.id, clamp((t - Math.max(ia, ib) * APPEAR_EVERY - 0.2) / 0.5));
      }
      // Il traffico comincia già mentre la rete cresce.
      if (t > 4 && t > this.nextPing) {
        this.sendRandomPing();
        this.nextPing = t + 0.8 + Math.random() * 1.2;
      }
      if (t > this.net.order.length * APPEAR_EVERY + 1.5) {
        this.phase = "live";
        this.time = 0;
        this.nextPing = 0;
        this.say(`${this.net.title}: ${this.net.hosts.length} computer, rete completa`, palette.cyan);
      }
    } else if (this.phase === "live") {
      if (t > this.nextPing) {
        this.sendRandomPing();
        // Il traffico cresce col passare del tempo.
        const busy = Math.min(1, t / 60);
        this.nextPing = t + (0.9 - busy * 0.55) * (0.5 + Math.random());
      }
      if (t > this.nextCut && !this.cut) {
        this.cutRandomCable();
        this.nextCut = t + 28 + Math.random() * 10;
      }
      if (this.cut && t > this.cut.until) {
        this.player.act(connectLink(this.cut.linkId));
        this.say(`🔌  il cavo di ${this.cut.name} è di nuovo collegato`, palette.lime);
        const link = this.net.sim.network.links.find((l) => l.id === this.cut!.linkId)!;
        const p = this.view.place(link.a.deviceId);
        if (p) this.view.effects.ripple(p.x, p.y, palette.lime, 120, 1, 4);
        this.cut = null;
      }
      if (t > LIVE_SECONDS) {
        this.phase = "collapse";
        this.time = 0;
        for (const id of this.net.order) {
          const p = this.view.place(id)!;
          this.view.effects.burst(p.x, p.y, p.color, 6, 240, 1.2, 9);
        }
      }
    } else {
      const k = clamp(t / COLLAPSE_SECONDS);
      this.view.alpha = 1 - k;
      if (t > COLLAPSE_SECONDS + 0.6) {
        this.cycle++;
        this.start();
        this.view.alpha = 1;
      }
    }
    this.player.update(dt);
    this.view.update(dt);
  }

  draw(ctx: Ctx): void {
    // Un alone per ogni rete locale, sotto i suoi dispositivi.
    for (const d of this.net.sim.network.devices) {
      const p = this.view.place(d.id)!;
      if (d.kind === "switch") glow(ctx, p.x, p.y, 230, p.color, 0.12 * (this.view.reveal.get(d.id) ?? 0) * this.view.alpha);
    }
    this.view.draw(ctx);
  }

  drawHud(ctx: Ctx): void {
    drawBrand(ctx, 44, 34, 64, 1, false);
    text(ctx, "RETE VIVA", W - 44, 70, { size: 34, weight: 700, align: "right", color: palette.text, spacing: 6, glow: 18, glowColor: palette.cyan });
    text(ctx, this.net.title, W - 44, 104, { size: 22, weight: 500, align: "right", color: palette.cyan });

    // I contatori, che salgono: una fila in alto al centro.
    const tiles: [string, number, string][] = [
      ["frame inviati", this.stats.frames, palette.blue],
      ["richieste ARP", this.stats.arp, packetColors.arpRequest],
      ["ping riusciti", this.stats.ok, packetColors.echoReply],
      ["persi", this.stats.lost, palette.red],
    ];
    tiles.forEach(([label, value, color], i) => {
      const x = 540 + i * 136;
      const y = 28;
      panel(ctx, x, y, 126, 76, color, 0.9, 14);
      text(ctx, String(value), x + 63, y + 43, { size: 32, weight: 700, mono: true, align: "center", color, glow: 12 });
      text(ctx, label.toUpperCase(), x + 63, y + 64, { size: 12, weight: 700, align: "center", color: palette.muted, spacing: 1 });
    });

    // La cronaca, in basso a sinistra.
    this.ticker.forEach((line, i) => {
      const alpha = clamp(line.age / 0.3) * (1 - i * 0.17);
      text(ctx, line.text, 44, H - 50 - i * 32, { size: 22, weight: 600, color: line.color, alpha, glow: i === 0 ? 10 : 0 });
    });

    // La legenda dei colori, in basso al centro.
    const legend: [string, string][] = [
      ["ARP richiesta", packetColors.arpRequest],
      ["ARP risposta", packetColors.arpReply],
      ["ping", packetColors.echoRequest],
      ["risposta", packetColors.echoReply],
    ];
    let lx = 640;
    for (const [label, color] of legend) {
      glow(ctx, lx, H - 34, 18, color, 1);
      text(ctx, label, lx + 16, H - 27, { size: 18, weight: 500, color: palette.muted });
      lx += 36 + label.length * 9.5;
    }

    drawQrCorner(ctx, W - 44 - 150, H - 250, 150);
  }
}

async function main(): Promise<void> {
  kioskMode();
  await fontsReady();
  const stage = createStage(document.getElementById("app")!, W, H);
  const backdrop = new Backdrop(W, H, 60);
  backdrop.floor = false;
  const demo = new LivingDemo();
  // In sviluppo: ?forma=1&t=40 per vedere una forma a un certo punto.
  const params = new URLSearchParams(location.search);
  demo.start(Number(params.get("forma") ?? 0));
  for (let s = 0; s < Number(params.get("t") ?? 0); s += 1 / 30) {
    demo.update(1 / 30);
    backdrop.update(1 / 30);
  }
  runLoop((dt) => {
    backdrop.update(dt);
    demo.update(dt);
    const ctx = stage.ctx;
    backdrop.draw(ctx);
    demo.draw(ctx);
    vignette(ctx, W, H, 0.38);
    demo.drawHud(ctx);
  });
}

void main();
