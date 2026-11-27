// La postazione interattiva: i visitatori toccano la rete e la vedono
// reagire. Mandano un ping da un computer all'altro, tagliano un cavo,
// spengono un dispositivo, scatenano una tempesta di broadcast. Tutto è
// calcolato dal simulatore di net-sim; qui, a differenza dell'app, si
// racconta a parole che cosa sta succedendo.
//
// Pensata per un PC del laboratorio con mouse o schermo tattile (16:9). Se
// nessuno la tocca per un po', gioca da sola e invita a provare.

import "../shared/fonts";
import { connectLink, disconnectLink, ping, powerOff, powerOn } from "../../src/engine/actions";
import type { Device, Host, Link } from "../../src/engine/model/network";
import type { Trace } from "../../src/engine/simulator";
import { wrap } from "../shared/caption";
import { Backdrop, clamp, ease, glow, neonStroke, panel, text, vignette, type Ctx } from "../shared/draw";
import { drawBrand, drawQr, fitSize } from "../shared/hud";
import { deviceRadius } from "../shared/icons";
import { NetBuilder } from "../shared/net-builder";
import { NetView } from "../shared/net-view";
import { ink, packetColors, palette, rgba } from "../shared/palette";
import { Player } from "../shared/player";
import { createStage, fontsReady, kioskMode, runLoop, type Stage } from "../shared/stage";
import { brand } from "../shared/brand";

const W = 1600;
const H = 900;
const LAN_A = palette.cyan;
const LAN_B = palette.magenta;
const ATTRACT_AFTER = 35;
const RESET_AFTER = 75;

type Mode = "ping" | "cut" | "power";

interface Button {
  id: Mode | "storm" | "reset";
  label: string;
  hint: string;
  color: string;
  y: number;
}

const BUTTONS: Button[] = [
  { id: "ping", label: "Manda un ping", hint: "tocca due computer", color: palette.cyan, y: 120 },
  { id: "cut", label: "Taglia un cavo", hint: "tocca un cavo", color: palette.orange, y: 214 },
  { id: "power", label: "Spegni / accendi", hint: "tocca un dispositivo", color: palette.lime, y: 308 },
  { id: "storm", label: "Scatena la tempesta!", hint: "chiudi un anello di switch", color: palette.red, y: 402 },
  { id: "reset", label: "Ricomincia", hint: "rete come nuova", color: palette.violet, y: 496 },
];
const BX = 1190;
const BW = 370;
const BH = 80;

function buildNetwork() {
  return (
    new NetBuilder()
      // Rete A: tre switch, uno di riserva per la tempesta.
      .pc("pc1", "PC1", "192.168.1.10", { x: 110, y: 175, color: LAN_A }, { gateway: "192.168.1.1" })
      .pc("pc2", "PC2", "192.168.1.11", { x: 110, y: 395, color: LAN_A }, { gateway: "192.168.1.1" })
      .switch("sw1", "SW1", 6, { x: 340, y: 300, color: LAN_A })
      .switch("sw3", "SW3", 6, { x: 260, y: 545, color: LAN_A })
      .switch("sw4", "SW4", 6, { x: 530, y: 545, color: LAN_A })
      .pc("pc3", "PC3", "192.168.1.12", { x: 110, y: 660, color: LAN_A }, { gateway: "192.168.1.1" })
      .pc("pc4", "PC4", "192.168.1.13", { x: 690, y: 660, color: LAN_A }, { gateway: "192.168.1.1" })
      // Il router e la rete B, con il server.
      .router("r1", "R1", [{ ip: "192.168.1.1" }, { ip: "192.168.2.1" }], { x: 640, y: 300, color: palette.violet })
      .switch("sw2", "SW2", 6, { x: 900, y: 300, color: LAN_B })
      .pc("pc5", "PC5", "192.168.2.10", { x: 1080, y: 170, color: LAN_B }, { gateway: "192.168.2.1" })
      .pc("pc6", "PC6", "192.168.2.11", { x: 1080, y: 430, color: LAN_B }, { gateway: "192.168.2.1" })
      .pc("srv", "SERVER", "192.168.2.20", { x: 930, y: 590, color: LAN_B }, { gateway: "192.168.2.1", server: true })
      .link("pc1", "sw1")
      .link("pc2", "sw1")
      .link("sw1", "r1")
      .link("sw1", "sw3")
      .link("sw1", "sw4")
      .link("sw3", "sw4", { id: "reserve", connected: false })
      .link("pc3", "sw3")
      .link("pc4", "sw4")
      .link("r1", "sw2")
      .link("pc5", "sw2")
      .link("pc6", "sw2")
      .link("srv", "sw2")
      .build()
  );
}

class Station {
  player!: Player;
  view!: NetView;
  mode: Mode = "ping";
  private source: string | null = null;
  private narration = "";
  private narrationColor: string = palette.text;
  private narrationAge = 0;
  private banner: { text: string; sub: string; color: string; age: number } | null = null;
  private idle = 0;
  private attract = false;
  private attractNext = 0;
  private storming = false;
  private meltdownAt: number | null = null;
  private stormPingAt: number | null = null;
  private time = 0;
  private changed = false;
  private hover: { x: number; y: number } | null = null;

  constructor(stage: Stage) {
    this.reset();
    const canvas = stage.canvas;
    canvas.addEventListener("pointerdown", (e) => {
      const p = stage.toStage(e.clientX, e.clientY);
      this.wake();
      this.tap(p.x, p.y);
    });
    canvas.addEventListener("pointermove", (e) => {
      this.hover = stage.toStage(e.clientX, e.clientY);
    });
    window.addEventListener("keydown", () => this.wake());
  }

  reset(): void {
    const { sim, places } = buildNetwork();
    this.player = new Player(sim, 0.55);
    this.view = new NetView(this.player, places, { scale: 0.92 });
    this.player.onTrace((t) => this.react(t));
    this.source = null;
    this.storming = false;
    this.meltdownAt = null;
    this.stormPingAt = null;
    this.banner = null;
    this.changed = false;
    this.narrate("Scegli che cosa fare con i pulsanti a destra, poi tocca la rete.", palette.cyan);
  }

  private wake(): void {
    this.idle = 0;
    if (this.attract) {
      this.attract = false;
      this.reset();
    }
  }

  private narrate(str: string, color: string): void {
    this.narration = str;
    this.narrationColor = color;
    this.narrationAge = 0;
  }

  private show(textStr: string, sub: string, color: string): void {
    this.banner = { text: textStr, sub, color, age: 0 };
  }

  private nameOf(id: string): string {
    return this.player.sim.network.devices.find((d) => d.id === id)?.name ?? id;
  }

  private hostByIp(ip: string): Host | undefined {
    return this.player.sim.network.devices.find((d): d is Host => d.kind === "host" && d.ip === ip);
  }

  // Racconta a parole i fatti della simulazione, uno alla volta.
  private react(trace: Trace): void {
    if (this.storming) {
      if (trace.kind === "simulation-suspended") this.meltdown();
      return;
    }
    if (trace.kind === "frame-sent") {
      const from = this.player.sim.network.devices.find((d) => d.id === trace.from.deviceId);
      const f = trace.frame;
      if (!from) return;
      if (f.etherType === "ARP") {
        if (f.payload.operation === "request" && from.kind !== "switch") {
          this.narrate(`${from.name} chiede a tutti: «Chi ha l'indirizzo ${f.payload.targetIp}?»  (ARP, in broadcast)`, packetColors.arpRequest);
        } else if (f.payload.operation === "reply" && from.kind !== "switch") {
          this.narrate(`${from.name} risponde: «${f.payload.senderIp} sono io, ecco il mio indirizzo MAC!»`, packetColors.arpReply);
        } else if (from.kind === "switch" && f.payload.operation === "request") {
          this.narrate(`${from.name} non sa dov'è il destinatario: manda la richiesta su tutti i cavi.`, packetColors.arpRequest);
        }
      } else {
        const icmp = f.payload.payload;
        if (from.kind === "router") {
          this.narrate(`Il router ${from.name} legge l'indirizzo IP e passa il pacchetto all'altra rete.`, palette.violet);
        } else if (from.kind === "host" && icmp.type === "echo-request") {
          this.narrate(`${from.name} manda il ping verso ${this.hostByIp(f.payload.dstIp)?.name ?? f.payload.dstIp}…`, packetColors.echoRequest);
        } else if (from.kind === "host" && icmp.type === "echo-reply") {
          this.narrate(`${from.name} ha ricevuto il ping e risponde!`, packetColors.echoReply);
        }
      }
    } else if (trace.kind === "ping-result" && trace.sequence === 1) {
      const from = this.nameOf(trace.deviceId);
      const to = this.hostByIp(trace.targetIp)?.name ?? trace.targetIp;
      const p = this.view.place(trace.deviceId);
      if (trace.outcome === "reply") {
        this.show(`${to} ha risposto a ${from}!`, "La rete funziona: andata e ritorno.", packetColors.echoReply);
        if (p) {
          this.view.effects.burst(p.x, p.y, packetColors.echoReply, 40, 380, 1.2, 12);
          this.view.effects.ripple(p.x, p.y, packetColors.echoReply, 200, 1, 5);
        }
      } else {
        const broken = this.player.sim.network.links.some((l) => !l.connected && l.id !== "reserve") || this.player.sim.network.devices.some((d) => !d.powered);
        this.show(
          `Nessuna risposta da ${to}`,
          broken ? "Forse c'è un cavo tagliato o un dispositivo spento sulla strada?" : "Il pacchetto non è arrivato a destinazione.",
          palette.red,
        );
        if (p) this.view.effects.burst(p.x, p.y, palette.red, 30, 300, 1, 11);
      }
    }
  }

  private tap(x: number, y: number): void {
    // I pulsanti.
    for (const b of BUTTONS) {
      if (x >= BX && x <= BX + BW && y >= b.y && y <= b.y + BH) {
        this.press(b.id);
        return;
      }
    }
    if (this.storming) return;
    const device = this.deviceAt(x, y);
    if (this.mode === "ping") {
      if (!device || device.kind !== "host") {
        if (device) this.narrate("Il ping parte da un computer: tocca un PC o il server.", palette.muted);
        return;
      }
      if (this.source === null || this.source === device.id) {
        this.source = device.id;
        this.narrate(`Partenza: ${device.name}. Ora tocca il computer a cui mandare il ping.`, palette.cyan);
        this.view.pulse(device.id, 1);
      } else {
        const target = device as Host;
        this.player.act(ping(this.source, target.ip!, 2));
        this.source = null;
      }
    } else if (this.mode === "cut") {
      const link = this.linkAt(x, y);
      if (!link || link.id === "reserve") return;
      this.changed = true;
      const a = this.view.place(link.a.deviceId)!;
      const b = this.view.place(link.b.deviceId)!;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      if (link.connected) {
        this.player.act(disconnectLink(link.id));
        this.view.effects.burst(mx, my, palette.orange, 30, 320, 0.9, 10);
        this.narrate(`Cavo tagliato tra ${this.nameOf(link.a.deviceId)} e ${this.nameOf(link.b.deviceId)}. Prova a mandare un ping che ci passa!`, palette.orange);
      } else {
        this.player.act(connectLink(link.id));
        this.view.effects.ripple(mx, my, palette.lime, 120, 0.9, 4);
        this.narrate(`Cavo ricollegato tra ${this.nameOf(link.a.deviceId)} e ${this.nameOf(link.b.deviceId)}.`, palette.lime);
      }
    } else if (this.mode === "power" && device) {
      this.changed = true;
      const p = this.view.place(device.id)!;
      if (device.powered) {
        this.player.act(powerOff(device.id));
        this.view.effects.burst(p.x, p.y, palette.muted, 16, 200, 0.8, 8);
        this.narrate(`${device.name} spento: non riceve e non inoltra più niente.`, palette.muted);
      } else {
        this.player.act(powerOn(device.id));
        this.view.effects.ripple(p.x, p.y, palette.lime, 140, 0.9, 4);
        this.narrate(`${device.name} riacceso: le sue tabelle ripartono vuote.`, palette.lime);
      }
    }
  }

  private press(id: Button["id"]): void {
    if (id === "reset") {
      this.reset();
      return;
    }
    if (id === "storm") {
      this.startStorm();
      return;
    }
    if (this.storming) return;
    this.mode = id;
    this.source = null;
    const hint = {
      ping: "Tocca il computer da cui far partire il ping.",
      cut: "Tocca un cavo per tagliarlo. Toccalo di nuovo per ricollegarlo.",
      power: "Tocca un PC, uno switch o il router per spegnerlo o riaccenderlo.",
    }[id];
    this.narrate(hint, BUTTONS.find((b) => b.id === id)!.color);
  }

  startStorm(): void {
    if (this.storming) return;
    this.reset();
    this.storming = true;
    this.changed = true;
    // Il cavo di riserva chiude l'anello SW1 – SW3 – SW4.
    this.player.act(connectLink("reserve"));
    const p = this.view.place("sw3")!;
    const q = this.view.place("sw4")!;
    this.view.effects.burst((p.x + q.x) / 2, p.y, palette.red, 30, 300, 1, 10);
    this.narrate("Qualcuno ha collegato un cavo in più tra SW3 e SW4: ora gli switch formano un anello…", palette.orange);
    this.stormPingAt = this.time + 1.8;
  }

  private meltdown(): void {
    this.meltdownAt = this.time;
    const fx = this.view.effects;
    fx.flashScreen(palette.red, 1);
    fx.shake = 24;
    for (const id of ["sw1", "sw3", "sw4"]) {
      const p = this.view.place(id)!;
      fx.burst(p.x, p.y, palette.orange, 40, 600, 1.6, 13);
      fx.ripple(p.x, p.y, palette.red, 600, 1.6, 7);
    }
    this.show("TEMPESTA DI BROADCAST!", "La rete è bloccata. Le reti vere usano lo Spanning Tree Protocol per evitarlo.", palette.red);
    this.narrate("Il simulatore si è fermato: troppi frame che girano in tondo. Tra poco la rete si ripara da sola.", palette.red);
  }

  private deviceAt(x: number, y: number): Device | undefined {
    let best: Device | undefined;
    let bestDist = Infinity;
    for (const d of this.player.sim.network.devices) {
      const p = this.view.place(d.id)!;
      const dist = Math.hypot(p.x - x, p.y - y);
      const r = deviceRadius(p.kind, 0.92) + 18;
      if (dist < r && dist < bestDist) {
        best = d;
        bestDist = dist;
      }
    }
    return best;
  }

  private linkAt(x: number, y: number): Link | undefined {
    let best: Link | undefined;
    let bestDist = 26;
    for (const l of this.player.sim.network.links) {
      const a = this.view.place(l.a.deviceId)!;
      const b = this.view.place(l.b.deviceId)!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy), 0.15, 0.85);
      const dist = Math.hypot(a.x + dx * t - x, a.y + dy * t - y);
      if (dist < bestDist) {
        best = l;
        bestDist = dist;
      }
    }
    return best;
  }

  update(dt: number): void {
    this.time += dt;
    this.idle += dt;
    this.narrationAge += dt;
    if (this.banner) {
      this.banner.age += dt;
      if (this.banner.age > 4) this.banner = null;
    }
    if (this.storming && this.stormPingAt !== null && this.time > this.stormPingAt) {
      this.stormPingAt = null;
      // Una richiesta ARP verso un indirizzo che nessuno ha: gira per sempre.
      this.player.act(ping("pc3", "192.168.1.99", 1));
      this.narrate("PC3 manda una richiesta in broadcast… e gli switch se la rimbalzano all'infinito!", palette.red);
    }
    if (this.storming) {
      const n = this.player.flights.length;
      if (this.meltdownAt === null) this.player.tickSeconds = Math.max(0.18, 0.55 - n * 0.04);
      if (this.meltdownAt !== null && this.time - this.meltdownAt > 6) this.reset();
    }
    // Nessuno tocca: dopo un po' la rete torna nuova e gioca da sola.
    if (this.idle > RESET_AFTER && this.changed && !this.attract) this.reset();
    if (this.idle > ATTRACT_AFTER && !this.attract) {
      this.attract = true;
      this.attractNext = 0;
    }
    if (this.attract && !this.storming) {
      this.attractNext -= dt;
      if (this.attractNext <= 0 && !this.player.busy) {
        const hosts = this.player.sim.network.devices.filter((d): d is Host => d.kind === "host");
        const a = hosts[Math.floor(Math.random() * hosts.length)];
        let b = hosts[Math.floor(Math.random() * hosts.length)];
        if (b.id === a.id) b = hosts[(hosts.indexOf(a) + 1) % hosts.length];
        this.player.act(ping(a.id, b.ip!, 1));
        this.attractNext = 3;
      }
    }
    this.player.update(dt);
    this.view.update(dt);
  }

  draw(ctx: Ctx): void {
    const shake = this.view.effects.shake;
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    // Le due reti come aree colorate.
    glow(ctx, 330, 470, 420, LAN_A, 0.14);
    glow(ctx, 980, 390, 300, LAN_B, 0.14);
    this.drawHoverHint(ctx);
    this.view.draw(ctx);
    if (this.source) {
      const p = this.view.place(this.source)!;
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 6);
      neonStroke(ctx, (c) => c.arc(p.x, p.y, 58 + pulse * 6, 0, Math.PI * 2), palette.cyan, 3, 1);
      text(ctx, "PARTENZA", p.x, p.y - 72, { size: 18, weight: 700, color: palette.cyan, align: "center", spacing: 2 });
    }
    ctx.restore();
    this.view.effects.drawFlash(ctx, W, H);
  }

  // Sotto il puntatore, ciò che si può toccare si illumina.
  private drawHoverHint(ctx: Ctx): void {
    if (!this.hover || this.attract || this.storming) return;
    const { x, y } = this.hover;
    if (this.mode === "cut") {
      const link = this.linkAt(x, y);
      if (link && link.id !== "reserve") {
        const a = this.view.place(link.a.deviceId)!;
        const b = this.view.place(link.b.deviceId)!;
        neonStroke(
          ctx,
          (c) => {
            c.moveTo(a.x, a.y);
            c.lineTo(b.x, b.y);
          },
          palette.orange,
          5,
          0.8,
        );
      }
    } else {
      const d = this.deviceAt(x, y);
      if (d && (this.mode === "power" || d.kind === "host")) {
        const p = this.view.place(d.id)!;
        glow(ctx, p.x, p.y, 110, this.mode === "power" ? palette.lime : palette.cyan, 0.4);
      }
    }
  }

  drawHud(ctx: Ctx): void {
    drawBrand(ctx, 36, 22, 56, 1, false);
    text(ctx, "Prova tu: gioca con la rete!", 640, 64, { size: 40, weight: 700, align: "center", glow: 20, glowColor: palette.cyan });

    for (const b of BUTTONS) {
      const active = b.id === this.mode && !this.storming;
      const hot = this.hover && this.hover.x >= BX && this.hover.x <= BX + BW && this.hover.y >= b.y && this.hover.y <= b.y + BH;
      ctx.save();
      ctx.fillStyle = active ? rgba(b.color, 0.28) : rgba(palette.panel, hot ? 0.95 : 0.8);
      ctx.beginPath();
      ctx.roundRect(BX, b.y, BW, BH, 18);
      ctx.fill();
      ctx.restore();
      neonStroke(ctx, (c) => c.roundRect(BX, b.y, BW, BH, 18), b.color, active ? 2.6 : 1.6, active ? 1.2 : hot ? 1 : 0.6);
      if (active) glow(ctx, BX + 30, b.y + BH / 2, 60, b.color, 0.6);
      this.icon(ctx, b.id, BX + 42, b.y + BH / 2, b.color);
      text(ctx, b.label, BX + 82, b.y + 38, { size: 27, weight: 700, color: palette.text });
      text(ctx, b.hint, BX + 82, b.y + 64, { size: 18, weight: 500, color: ink(b.color, 0.3) });
    }

    // Il QR verso il sito della scuola.
    drawQr(ctx, BX, 612, 140, palette.cyan);
    text(ctx, "Scopri la", BX + 165, 672, { size: 24, weight: 500, color: palette.muted });
    text(ctx, "nostra scuola", BX + 165, 708, { size: 30, weight: 700, color: palette.cyan });
    text(ctx, brand.websiteLabel, BX, 782, { size: fitSize(ctx, brand.websiteLabel, 20, BW), weight: 500, mono: true, color: palette.text });

    // Il racconto di ciò che succede, in basso.
    const nx = 40;
    const ny = 790;
    panel(ctx, nx, ny, 1110, 90, this.narrationColor, 0.95, 18);
    const a = clamp(this.narrationAge / 0.25);
    wrap(ctx, this.narration, 1060, 26, 600).slice(0, 2).forEach((line, i, lines) => {
      text(ctx, line, nx + 26, ny + (lines.length === 1 ? 55 : 39 + i * 32), { size: 26, weight: 600, color: ink(this.narrationColor, 0.35), alpha: a });
    });

    if (this.banner) this.drawBanner(ctx);
    if (this.attract) this.drawAttract(ctx);
  }

  private drawBanner(ctx: Ctx): void {
    const b = this.banner!;
    const k = ease.outBack(clamp(b.age / 0.35));
    const out = clamp((4 - b.age) / 0.4);
    const w = 680;
    const h = 104;
    const x = 600 - w / 2;
    const y = 92 + (1 - k) * -30;
    panel(ctx, x, y, w, h, b.color, out, 20);
    glow(ctx, 600, y + h / 2, 330, b.color, 0.25 * out);
    text(ctx, b.text, 600, y + 48, { size: 34, weight: 700, align: "center", color: palette.text, alpha: out, glow: 18, glowColor: b.color });
    wrap(ctx, b.sub, w - 40, 19, 500)
      .slice(0, 2)
      .forEach((line, i) => text(ctx, line, 600, y + 78 + i * 22, { size: 19, weight: 500, align: "center", color: ink(b.color, 0.4), alpha: out }));
  }

  private drawAttract(ctx: Ctx): void {
    const pulse = 0.6 + 0.4 * Math.sin(this.time * 3);
    ctx.save();
    ctx.fillStyle = rgba(palette.bgDeep, 0.35);
    ctx.fillRect(0, 0, 1160, 780);
    ctx.restore();
    panel(ctx, 230, 400, 760, 120, palette.cyan, 1, 26);
    glow(ctx, 610, 460, 420, palette.cyan, 0.25 * pulse);
    text(ctx, "Tocca lo schermo per giocare!", 610, 472, { size: 44, weight: 700, align: "center", glow: 24 * pulse, glowColor: palette.cyan });
  }

  private icon(ctx: Ctx, id: Button["id"], x: number, y: number, color: string): void {
    const draw = (path: (c: Ctx) => void) => neonStroke(ctx, path, color, 2.6, 1);
    if (id === "ping") {
      draw((c) => {
        c.arc(x - 8, y, 6, 0, Math.PI * 2);
        c.moveTo(x + 2, y - 10);
        c.arc(x - 8, y, 14, -0.7, 0.7);
        c.moveTo(x + 9, y - 16);
        c.arc(x - 8, y, 22, -0.7, 0.7);
      });
    } else if (id === "cut") {
      draw((c) => {
        c.arc(x - 9, y + 10, 6, 0, Math.PI * 2);
        c.moveTo(x + 15, y + 10);
        c.arc(x + 9, y + 10, 6, 0, Math.PI * 2);
        c.moveTo(x - 5, y + 5);
        c.lineTo(x + 12, y - 16);
        c.moveTo(x + 5, y + 5);
        c.lineTo(x - 12, y - 16);
      });
    } else if (id === "power") {
      draw((c) => {
        c.arc(x, y + 2, 15, -Math.PI / 2 + 0.6, Math.PI * 1.5 - 0.6);
        c.moveTo(x, y - 18);
        c.lineTo(x, y - 2);
      });
    } else if (id === "storm") {
      draw((c) => {
        c.moveTo(x + 4, y - 20);
        c.lineTo(x - 10, y + 3);
        c.lineTo(x + 1, y + 3);
        c.lineTo(x - 4, y + 20);
        c.lineTo(x + 10, y - 4);
        c.lineTo(x - 1, y - 4);
        c.closePath();
      });
    } else {
      draw((c) => {
        c.arc(x, y, 15, -Math.PI * 0.2, Math.PI * 1.4);
        c.moveTo(x + 12, y - 16);
        c.lineTo(x + 13, y - 6);
        c.lineTo(x + 3, y - 7);
      });
    }
  }
}

async function main(): Promise<void> {
  kioskMode(false);
  await fontsReady();
  const stage = createStage(document.getElementById("app")!, W, H);
  stage.canvas.style.touchAction = "none";
  const backdrop = new Backdrop(W, H, 50);
  backdrop.floor = false;
  const station = new Station(stage);
  // In sviluppo: ?prova=ping|taglia|tempesta|attesa prepara una situazione.
  const params = new URLSearchParams(location.search);
  const scenario = params.get("prova");
  const advance = (seconds: number) => {
    for (let s = 0; s < seconds; s += 1 / 30) station.update(1 / 30);
  };
  if (scenario === "ping") {
    station.player.act(ping("pc1", "192.168.2.20", 2));
    advance(Number(params.get("t") ?? 5));
  } else if (scenario === "taglia") {
    station.mode = "cut";
    station.player.act(disconnectLink("l3"));
    station.player.act(ping("pc2", "192.168.2.11", 1));
    advance(Number(params.get("t") ?? 3));
  } else if (scenario === "tempesta") {
    station.startStorm();
    advance(Number(params.get("t") ?? 6));
  } else if (scenario === "attesa") {
    advance(ATTRACT_AFTER + 4);
  }
  runLoop((dt) => {
    backdrop.update(dt);
    station.update(dt);
    const ctx = stage.ctx;
    backdrop.draw(ctx);
    station.draw(ctx);
    vignette(ctx, W, H, 0.32);
    station.drawHud(ctx);
  });
}

void main();
