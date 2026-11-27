// Scena 1: la rete si accende, poi PC1 fa un ping a PC2. Si vedono ARP in
// broadcast, lo switch che inonda e impara, la risposta, il ping diretto.

import { ping } from "../../src/engine/actions";
import type { Switch } from "../../src/engine/model/network";
import { macEntries } from "../../src/engine/model/vlans";
import type { Trace } from "../../src/engine/simulator";
import { clamp, type Ctx } from "../shared/draw";
import { NetBuilder, type BuiltNetwork } from "../shared/net-builder";
import { palette } from "../shared/palette";
import { NetScene, shared } from "./scene";

// Quando compare ciascun dispositivo, in secondi.
const APPEAR: Record<string, number> = { sw1: 0.8, pc1: 1.7, pc2: 2.3, pc3: 2.9, pc4: 3.5 };
const PING_AT = 11;

export class LanScene extends NetScene {
  name = "Una LAN";
  duration = 44;
  protected tickSeconds = 0.95;
  private pinged = false;
  private online = false;
  private newestMac = -1;

  protected build(): BuiltNetwork {
    return new NetBuilder()
      .switch("sw1", "SW1", 8, { x: 630, y: 500, color: palette.violet })
      .pc("pc1", "PC1", "192.168.1.10", { x: 220, y: 270, color: palette.cyan })
      .pc("pc2", "PC2", "192.168.1.11", { x: 1040, y: 270, color: palette.cyan })
      .pc("pc3", "PC3", "192.168.1.12", { x: 220, y: 720, color: palette.blue })
      .pc("pc4", "PC4", "192.168.1.13", { x: 1040, y: 720, color: palette.blue })
      .link("pc1", "sw1")
      .link("pc2", "sw1")
      .link("pc3", "sw1")
      .link("pc4", "sw1")
      .build();
  }

  start(): void {
    super.start();
    this.pinged = false;
    this.online = false;
    this.newestMac = -1;
    for (const id of Object.keys(APPEAR)) this.view.reveal.set(id, 0);
    for (const link of this.view.network.links) this.view.linkReveal.set(link.id, 0);
  }

  protected onTrace(trace: Trace): void {
    const sw = this.view.network.devices.find((d) => d.id === "sw1") as Switch;
    if (trace.kind === "frame-sent") {
      const frame = trace.frame;
      if (frame.etherType === "ARP" && frame.payload.operation === "request") {
        if (trace.from.deviceId === "pc1") {
          this.once("arp", {
            kicker: "ARP · indirizzi",
            title: "«Chi ha 192.168.1.11?»",
            sub: "PC1 conosce l'indirizzo IP di PC2 ma non il suo indirizzo fisico (MAC): lo chiede a tutti, in broadcast.",
            color: palette.amber,
          });
        } else if (trace.from.deviceId === "sw1" && !this.hasSaid("flood")) {
          const p = this.view.place("sw1")!;
          this.view.effects.ripple(p.x, p.y, palette.amber, 520, 1.3, 5);
          this.once("flood", {
            kicker: "Switch",
            title: "Non sa dov'è PC2: lo manda a tutti",
            sub: "Intanto impara qualcosa: PC1 si trova sulla porta Fa0/1. Lo scrive nella sua tabella.",
            color: palette.amber,
          });
        }
      } else if (frame.etherType === "ARP") {
        this.once("reply", {
          kicker: "ARP · risposta",
          title: "PC2 risponde solo a PC1",
          sub: "«192.168.1.11 sono io: ecco il mio MAC.» Lo switch sa già dove mandarla.",
          color: palette.lime,
        });
      } else if (frame.payload.payload.type === "echo-request") {
        shared.echoFrame ??= frame;
        this.once("echo", {
          kicker: "Ping · ICMP",
          title: "Ora il ping va dritto a PC2",
          sub: "Lo switch ha imparato dove stanno i due PC: niente più broadcast, solo il cavo giusto.",
          color: palette.cyan,
        });
      }
    } else if (trace.kind === "frame-dropped" && trace.at.deviceId !== "sw1") {
      const p = this.view.place(trace.at.deviceId);
      if (p) this.view.effects.float(p.x, p.y - 60, "non è per me", palette.muted, 22, 1.6);
    } else if (trace.kind === "ping-result" && trace.outcome === "reply") {
      const p = this.view.place("pc1")!;
      this.view.effects.float(p.x, p.y - 64, "✔ risposta!", palette.magenta, 30, 1.8);
      this.view.effects.burst(p.x, p.y, palette.magenta, 26, 300, 1.1, 12);
      this.once("pong", {
        kicker: "Ping · risposta",
        title: "Andata e ritorno: la rete funziona!",
        sub: "Tutto questo dura pochi millisecondi. Nella realtà succede milioni di volte al secondo.",
        color: palette.magenta,
      });
    } else if (trace.kind === "table-changed" && trace.table === "mac") {
      this.newestMac = macEntries(sw).length - 1;
    }
  }

  update(dt: number, t: number): void {
    // Le entrate: prima i dispositivi, poi i cavi che si disegnano.
    for (const [id, at] of Object.entries(APPEAR)) this.view.reveal.set(id, clamp((t - at) / 0.6));
    for (const link of this.view.network.links) {
      const at = Math.max(APPEAR[link.a.deviceId], APPEAR[link.b.deviceId]) + 0.4;
      this.view.linkReveal.set(link.id, clamp((t - at) / 0.8));
    }
    if (t > 0.6 && !this.hasSaid("intro")) {
      this.once("intro", {
        kicker: "Un viaggio dentro la rete",
        title: "Come viaggiano i dati?",
        sub: "Ciò che vedrete lo calcola net-sim, il simulatore di reti che usiamo in laboratorio.",
        color: palette.cyan,
      });
    }
    if (t > 5.4 && !this.online) {
      this.online = true;
      const p = this.view.place("sw1")!;
      this.view.effects.ripple(p.x, p.y, palette.violet, 700, 1.6, 6);
      for (const id of Object.keys(APPEAR)) this.view.pulse(id, 1);
    }
    if (t > 6.5 && !this.hasSaid("lan")) {
      this.once("lan", {
        kicker: "Una rete locale",
        title: "Quattro PC e uno switch",
        sub: "Lo switch collega i computer della stessa stanza. PC1 vuole parlare con PC2.",
        color: palette.violet,
      });
    }
    if (t > PING_AT && !this.pinged) {
      this.pinged = true;
      this.player.act(ping("pc1", "192.168.1.11", 2));
    }
    super.update(dt, t);
  }

  protected drawAbove(ctx: Ctx): void {
    const sw = this.view.network.devices.find((d) => d.id === "sw1") as Switch;
    const names = new Map<string, string>();
    for (const d of this.view.network.devices) if (d.kind === "host") names.set(d.ports[0].mac, d.name);
    const rows = macEntries(sw).map((e) => [`${e.mac.slice(-8)}  ${names.get(e.mac) ?? ""}`, e.port]);
    const shown = this.pinged ? 1 : 0;
    this.view.table(ctx, 1190, 380, "TABELLA MAC · SW1", rows, palette.violet, shown, this.newestMac);
  }
}
