// Scena 2: dentro il pacchetto. Il frame del ping della scena precedente,
// quello vero, si apre come una matrioska: Ethernet, IP, ICMP.

import type { EthernetFrame } from "../../src/engine/model/frames";
import { Caption } from "../shared/caption";
import { clamp, ease, glow, measure, neonStroke, panel, text, type Ctx } from "../shared/draw";
import { Effects } from "../shared/effects";
import { ink, palette, rgba } from "../shared/palette";
import { W, shared, type Scene } from "./scene";

// Se la scena precedente non ne ha catturato uno, un frame d'esempio.
const FALLBACK: EthernetFrame = {
  dstMac: "02:00:00:00:00:02",
  srcMac: "02:00:00:00:00:01",
  etherType: "IPv4",
  payload: {
    srcIp: "192.168.1.10",
    dstIp: "192.168.1.11",
    ttl: 128,
    protocol: "ICMP",
    payload: { type: "echo-request", identifier: 1, sequence: 1 },
  },
};

interface Layer {
  at: number;
  box: [number, number, number, number];
  color: string;
  tag: string;
  level: string;
  fields: [string, string][];
}

export class PacketScene implements Scene {
  name = "Il pacchetto";
  duration = 22;
  private caption = new Caption(120, 905, 1380);
  private effects = new Effects();
  private layers: Layer[] = [];
  private burstDone = new Set<number>();

  start(): void {
    const frame = shared.echoFrame ?? FALLBACK;
    const ipFrame = frame.etherType === "IPv4" ? frame : FALLBACK;
    if (ipFrame.etherType !== "IPv4") return;
    const ip = ipFrame.payload;
    const icmp = ip.payload;
    this.layers = [
      {
        at: 2.2,
        box: [150, 150, 1300, 660],
        color: palette.amber,
        tag: "ETHERNET",
        level: "livello 2 · collegamento",
        fields: [
          ["MAC destinazione", frame.dstMac],
          ["MAC sorgente", frame.srcMac],
          ["tipo", "IPv4"],
        ],
      },
      {
        at: 5.4,
        box: [210, 330, 1180, 450],
        color: palette.violet,
        tag: "IP",
        level: "livello 3 · rete",
        fields: [
          ["IP sorgente", ip.srcIp],
          ["IP destinazione", ip.dstIp],
          ["TTL", String(ip.ttl)],
        ],
      },
      {
        at: 8.6,
        box: [270, 510, 1060, 240],
        color: palette.cyan,
        tag: "ICMP",
        level: "il messaggio",
        fields: [
          ["tipo", icmp.type === "echo-request" ? "echo request (ping)" : icmp.type],
          ["numero", "sequence" in icmp ? String(icmp.sequence) : "1"],
        ],
      },
    ];
    this.caption.set(null);
    this.effects.clear();
    this.burstDone.clear();
  }

  update(dt: number, t: number): void {
    if (t > 0.5 && !this.caption.text) {
      this.caption.set({
        kicker: "Dentro il pacchetto",
        title: "Una busta dentro l'altra",
        sub: "Ogni livello aggiunge la sua intestazione con gli indirizzi che gli servono: si chiama incapsulamento.",
        color: palette.amber,
      });
    }
    if (t > 13 && this.caption.text?.title !== "Il TTL: una scadenza") {
      this.caption.set({
        kicker: "Un dettaglio furbo",
        title: "Il TTL: una scadenza",
        sub: "Ogni router lo abbassa di uno. Se arriva a zero il pacchetto muore: così non gira per sempre.",
        color: palette.violet,
      });
    }
    this.layers.forEach((layer, i) => {
      if (t > layer.at && !this.burstDone.has(i)) {
        this.burstDone.add(i);
        const [x, y, w, h] = layer.box;
        this.effects.burst(x + 40, y + 40, layer.color, 30, 420, 1.1, 12);
        this.effects.ripple(x + w / 2, y + h / 2, layer.color, 500, 1.0, 4);
      }
    });
    this.effects.update(dt);
    this.caption.update(dt);
  }

  draw(ctx: Ctx, t: number): void {
    // La sfera del pacchetto che si avvicina, prima di aprirsi.
    const grow = clamp(t / 2.2);
    if (t < 2.6) {
      const r = 20 + ease.in(grow) * 260;
      glow(ctx, W / 2, 470, r * 2.2, palette.cyan, 1 - clamp((t - 2.2) / 0.4));
      glow(ctx, W / 2, 470, r * 0.5, "#ffffff", 1 - clamp((t - 2.2) / 0.4));
    }
    for (const layer of this.layers) this.drawLayer(ctx, layer, t);
    // Il TTL lampeggia quando se ne parla.
    if (t > 13) {
      const ipLayer = this.layers[1];
      const pulse = 0.5 + 0.5 * Math.sin(t * 6);
      const [x, y, w] = ipLayer.box;
      const fx = x + 30 + ((w - 60) / 3) * 2;
      glow(ctx, fx + 50, y + 135, 110, palette.violet, 0.3 + 0.35 * pulse);
    }
    this.effects.draw(ctx);
    this.caption.draw(ctx);
  }

  private drawLayer(ctx: Ctx, layer: Layer, t: number): void {
    const k = clamp((t - layer.at) / 0.9);
    if (k <= 0) return;
    const e = ease.outBack(k);
    const [bx, by, bw, bh] = layer.box;
    const cx = bx + bw / 2;
    const cy = by + bh / 2;
    const w = bw * e;
    const h = bh * e;
    const x = cx - w / 2;
    const y = cy - h / 2;
    panel(ctx, x, y, w, h, layer.color, clamp(k * 1.5), 22);
    glow(ctx, x, y, 90, layer.color, 0.5 * k);
    if (k < 0.6) return;
    const a = clamp((k - 0.6) / 0.4);
    // La linguetta con il nome del livello.
    const tagStyle = { size: 28, weight: 700, color: layer.color, alpha: a, spacing: 3, glow: 12 };
    const tagW = measure(ctx, layer.tag, tagStyle) + 30;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = rgba(layer.color, 0.2);
    ctx.beginPath();
    ctx.roundRect(bx + 26, by + 22, tagW, 44, 10);
    ctx.fill();
    ctx.restore();
    neonStroke(ctx, (c) => c.roundRect(bx + 26, by + 22, tagW, 44, 10), layer.color, 1.6, a);
    text(ctx, layer.tag, bx + 41, by + 54, tagStyle);
    text(ctx, layer.level, bx + 26 + tagW + 20, by + 52, { size: 22, weight: 500, color: palette.muted, alpha: a });

    // I campi, che compaiono uno alla volta come se si scrivessero.
    const colW = (bw - 60) / layer.fields.length;
    layer.fields.forEach(([label, value], i) => {
      const fx = bx + 30 + i * colW;
      const fy = by + 110;
      const appear = t - layer.at - 0.9 - i * 0.45;
      if (appear <= 0) return;
      const fa = clamp(appear / 0.3) * a;
      text(ctx, label.toUpperCase(), fx, fy, { size: 18, weight: 600, color: ink(layer.color, 0.3), alpha: fa, spacing: 2 });
      const chars = Math.floor(appear * 40);
      text(ctx, value.slice(0, chars), fx, fy + 40, { size: 30, weight: 500, mono: true, color: palette.text, alpha: fa, glow: 10, glowColor: layer.color });
    });
  }
}
