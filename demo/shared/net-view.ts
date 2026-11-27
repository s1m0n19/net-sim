// Disegna una rete del motore al neon: cavi, dispositivi, pacchetti in
// viaggio con la scia, onde quando un frame arriva, scintille quando viene
// scartato.

import type { EthernetFrame } from "../../src/engine/model/frames";
import type { Device, Link } from "../../src/engine/model/network";
import type { Trace } from "../../src/engine/simulator";
import { clamp, ease, glow, neonLine, neonStroke, panel, text, type Ctx } from "./draw";
import { Effects } from "./effects";
import { deviceRadius, drawDevice } from "./icons";
import type { Placement } from "./net-builder";
import { frameColor, frameLabel, ink, isLight, mix, palette, rgba } from "./palette";
import type { Flight, Player } from "./player";

export interface NetViewOptions {
  /** Il colore di un pacchetto; se manca, secondo il contenuto. */
  colorOf?: (frame: EthernetFrame) => string;
  /** L'etichetta accanto a un pacchetto; null per nessuna. */
  labelOf?: (frame: EthernetFrame) => string | null;
  /** Le scritte sotto un dispositivo. */
  captionOf?: (device: Device) => { name: string; sub?: string } | null;
  /** Il colore di un cavo. */
  linkColorOf?: (link: Link) => string;
  /** Ingrandimento dei dispositivi. */
  scale?: number;
}

export class NetView {
  readonly effects = new Effects();
  /** Quanto è comparso ogni dispositivo, da 0 a 1 (per le entrate). */
  readonly reveal = new Map<string, number>();
  /** Quanto è disegnato ogni cavo, da 0 a 1. */
  readonly linkReveal = new Map<string, number>();
  /** Opacità di tutta la rete. */
  alpha = 1;
  /** Mostra le etichette dei pacchetti (si spengono da sole se sono troppi). */
  packetLabels = true;
  /** Mostra nomi e indirizzi. */
  captions = true;
  private activity = new Map<string, number>();
  private heat = new Map<string, number>();

  constructor(
    public player: Player,
    public places: Map<string, Placement>,
    public options: NetViewOptions = {},
  ) {
    player.onTrace((trace) => this.react(trace));
  }

  get network() {
    return this.player.sim.network;
  }

  /** Il posto di un dispositivo. */
  place(deviceId: string): Placement | undefined {
    return this.places.get(deviceId);
  }

  /** Fa lampeggiare un dispositivo. */
  pulse(deviceId: string, amount = 1): void {
    this.activity.set(deviceId, Math.max(this.activity.get(deviceId) ?? 0, amount));
  }

  /** Rende visibile subito tutta la rete. */
  showAll(): void {
    for (const d of this.network.devices) this.reveal.set(d.id, 1);
    for (const l of this.network.links) this.linkReveal.set(l.id, 1);
  }

  private react(trace: Trace): void {
    if (trace.kind === "frame-received") {
      const p = this.places.get(trace.at.deviceId);
      this.pulse(trace.at.deviceId, 1);
      if (p) this.effects.ripple(p.x, p.y, this.colorOf(trace.frame), 70 * (this.options.scale ?? 1), 0.6, 2.5);
    } else if (trace.kind === "frame-dropped") {
      const p = this.places.get(trace.at.deviceId);
      if (p) this.effects.burst(p.x, p.y - 10, palette.red, 10, 160, 0.6, 8);
    } else if (trace.kind === "frame-lost") {
      const p = this.places.get(trace.to.deviceId);
      if (p) this.effects.burst(p.x, p.y, palette.red, 14, 200, 0.7, 9);
    } else if (trace.kind === "table-changed") {
      this.pulse(trace.deviceId, 0.8);
    }
  }

  colorOf(frame: EthernetFrame): string {
    return this.options.colorOf?.(frame) ?? frameColor(frame);
  }

  update(dt: number): void {
    for (const [id, a] of this.activity) this.activity.set(id, Math.max(0, a - dt * 2.2));
    for (const [id, h] of this.heat) this.heat.set(id, Math.max(0, h - dt * 1.6));
    for (const f of this.player.flights) {
      const link = this.linkOf(f);
      if (link) this.heat.set(link.id, Math.min(1, (this.heat.get(link.id) ?? 0) + dt * 4));
    }
    this.effects.update(dt);
  }

  private linkOf(f: Flight): Link | undefined {
    return this.network.links.find(
      (l) =>
        (l.a.deviceId === f.from.deviceId && l.a.portName === f.from.portName) ||
        (l.b.deviceId === f.from.deviceId && l.b.portName === f.from.portName),
    );
  }

  private revealOf(id: string): number {
    return this.reveal.get(id) ?? 1;
  }

  /** Il punto sul bordo di un dispositivo verso un altro punto. */
  private edge(deviceId: string, toward: { x: number; y: number }): { x: number; y: number } {
    const p = this.places.get(deviceId)!;
    const r = deviceRadius(p.kind, this.options.scale ?? 1) * 0.85;
    const dx = toward.x - p.x;
    const dy = toward.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    // Lo switch è largo e basso: lungo la verticale il bordo è più vicino.
    const squash = p.kind === "switch" ? 0.45 + 0.55 * Math.abs(dx / d) : 1;
    return { x: p.x + (dx / d) * r * squash, y: p.y + (dy / d) * r * squash };
  }

  draw(ctx: Ctx): void {
    if (this.alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = 1;
    this.drawLinks(ctx);
    this.drawFlights(ctx);
    this.drawDevices(ctx);
    this.effects.draw(ctx);
    ctx.restore();
  }

  private drawLinks(ctx: Ctx): void {
    for (const link of this.network.links) {
      const a = this.places.get(link.a.deviceId);
      const b = this.places.get(link.b.deviceId);
      if (!a || !b) continue;
      const shown = (this.linkReveal.get(link.id) ?? 1) * Math.min(this.revealOf(link.a.deviceId), this.revealOf(link.b.deviceId)) * this.alpha;
      if (shown <= 0.01) continue;
      const color = this.options.linkColorOf?.(link) ?? mix(a.color, b.color, 0.5);
      const progress = clamp(this.linkReveal.get(link.id) ?? 1);
      const ex = a.x + (b.x - a.x) * progress;
      const ey = a.y + (b.y - a.y) * progress;
      if (!link.connected) {
        // Cavo staccato: due monconi rossi con un vuoto in mezzo.
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const gap = 0.12;
        neonLine(ctx, a.x, a.y, mx - (b.x - a.x) * gap, my - (b.y - a.y) * gap, palette.red, 2.2, 0.45 * shown);
        neonLine(ctx, mx + (b.x - a.x) * gap, my + (b.y - a.y) * gap, b.x, b.y, palette.red, 2.2, 0.45 * shown);
        continue;
      }
      const heat = this.heat.get(link.id) ?? 0;
      neonLine(ctx, a.x, a.y, ex, ey, color, 2.8 * (this.options.scale ?? 1), (0.42 + heat * 0.6) * shown);
      if (progress < 1) glow(ctx, ex, ey, 30, color, shown);
    }
  }

  private drawFlights(ctx: Ctx): void {
    const flights = this.player.flights;
    const many = flights.length > 24;
    const p = this.player.progress;
    const eased = 0.5 - Math.cos(Math.PI * p) / 2;
    for (const f of flights) {
      if (!this.places.get(f.from.deviceId) || !this.places.get(f.to.deviceId)) continue;
      const to = this.places.get(f.to.deviceId)!;
      const from = this.places.get(f.from.deviceId)!;
      const start = this.edge(f.from.deviceId, to);
      const end = this.edge(f.to.deviceId, from);
      const color = this.colorOf(f.frame);
      // Con tanti frame sullo stesso cavo, ognuno un po' spostato: si vede
      // lo sciame invece di un punto solo.
      const crowd = flights.length > 8;
      const len = Math.hypot(end.x - start.x, end.y - start.y) || 1;
      const side = crowd ? (((f.frameId * 37) % 13) - 6) * 3.5 : 0;
      const lag = crowd ? (((f.frameId * 17) % 9) / 9) * 0.18 : 0;
      const nx = (-(end.y - start.y) / len) * side;
      const ny = ((end.x - start.x) / len) * side;
      const at = (t: number) => {
        const k = Math.max(0, Math.min(1, t * (1 + lag) - lag));
        return { x: start.x + (end.x - start.x) * k + nx, y: start.y + (end.y - start.y) * k + ny };
      };
      // La scia: un tratto luminoso e copie sempre più deboli dietro al pacchetto.
      const s = this.options.scale ?? 1;
      const trail = many ? 4 : 12;
      const tail = at(Math.max(0, eased - trail * 0.022));
      const q = at(eased);
      if (!many) neonLine(ctx, tail.x, tail.y, q.x, q.y, color, 3 * s, 0.55 * this.alpha);
      for (let k = trail; k >= 1; k--) {
        const t = eased - k * 0.022;
        if (t <= 0) continue;
        const g = at(t);
        glow(ctx, g.x, g.y, (many ? 18 : 30) * s * (1 - k / (trail + 2)), color, 0.45 * (1 - k / (trail + 1)) * this.alpha);
      }
      glow(ctx, q.x, q.y, (many ? 34 : 62) * s, color, this.alpha);
      if (isLight) {
        // Sul chiaro il pacchetto ha un nucleo pieno, che si stacca dal fondo.
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(q.x, q.y, (many ? 6 : 10) * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(q.x, q.y, (many ? 2.5 : 4) * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        glow(ctx, q.x, q.y, (many ? 9 : 14) * s, "#ffffff", 0.95 * this.alpha);
      }
      if (this.packetLabels && !many) {
        const label = this.options.labelOf ? this.options.labelOf(f.frame) : frameLabel(f.frame);
        if (label) this.chip(ctx, q.x, q.y - 40 * s, label, color);
      }
    }
  }

  /** Un'etichetta a pillola, sopra un pacchetto. */
  chip(ctx: Ctx, x: number, y: number, label: string, color: string): void {
    ctx.save();
    ctx.font = '600 17px "IBM Plex Mono", monospace';
    const w = ctx.measureText(label).width + 18;
    ctx.globalAlpha = 0.9 * this.alpha;
    ctx.fillStyle = rgba(palette.bgDeep, 0.85);
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 14, w, 28, 14);
    ctx.fill();
    ctx.restore();
    neonStroke(ctx, (c) => c.roundRect(x - w / 2, y - 14, w, 28, 14), color, 1.2, 0.8 * this.alpha);
    text(ctx, label, x, y + 1, { size: 17, weight: 600, mono: true, color, align: "center", baseline: "middle", alpha: this.alpha });
  }

  private drawDevices(ctx: Ctx): void {
    const scale = this.options.scale ?? 1;
    for (const device of this.network.devices) {
      const p = this.places.get(device.id);
      if (!p) continue;
      const r = this.revealOf(device.id);
      if (r <= 0.01) continue;
      const pop = ease.outBack(clamp(r));
      drawDevice(ctx, p.x, p.y, {
        kind: p.kind,
        color: p.color,
        scale: scale * pop,
        activity: this.activity.get(device.id) ?? 0,
        off: !device.powered,
        alpha: clamp(r * 1.5) * this.alpha,
      });
      if (!this.captions) continue;
      const caption = this.options.captionOf ? this.options.captionOf(device) : defaultCaption(device);
      if (!caption) continue;
      const below = p.y + deviceRadius(p.kind, scale) * (p.kind === "switch" ? 0.55 : 1) + 28 * scale;
      const a = clamp(r * 2 - 1) * this.alpha;
      text(ctx, caption.name, p.x, below, { size: 24 * scale, weight: 700, align: "center", color: palette.text, alpha: a });
      if (caption.sub) {
        text(ctx, caption.sub, p.x, below + 26 * scale, { size: 19 * scale, weight: 500, mono: true, align: "center", color: ink(p.color, 0.45), alpha: a * 0.9 });
      }
    }
  }

  /** Un riquadro con una tabella, attaccato a un punto della scena. */
  table(ctx: Ctx, x: number, y: number, title: string, rows: string[][], color: string, alpha = 1, highlight = -1): void {
    if (alpha <= 0.01) return;
    const rowH = 34;
    const w = 380;
    const h = 64 + Math.max(rows.length, 1) * rowH;
    panel(ctx, x, y, w, h, color, alpha);
    text(ctx, title, x + 20, y + 38, { size: 22, weight: 700, color, alpha, spacing: 1 });
    if (rows.length === 0) {
      text(ctx, "(vuota)", x + 20, y + 38 + rowH, { size: 19, mono: true, color: palette.muted, alpha });
    }
    rows.forEach((row, i) => {
      const yy = y + 38 + (i + 1) * rowH;
      if (i === highlight) glow(ctx, x + w / 2, yy - 7, 160, color, 0.25 * alpha);
      text(ctx, row[0], x + 20, yy, { size: 19, mono: true, weight: 500, color: palette.text, alpha });
      if (row[1]) text(ctx, row[1], x + w - 20, yy, { size: 19, mono: true, weight: 500, color: ink(color, 0.4), align: "right", alpha });
    });
  }
}

function defaultCaption(device: Device): { name: string; sub?: string } {
  if (device.kind === "host") return { name: device.name, sub: device.ip ?? undefined };
  return { name: device.name };
}
