// Scena 3: due reti e un router. PC1 fa un ping a un PC dell'altra rete: il
// pacchetto passa dal gateway, il router sceglie l'uscita e abbassa il TTL.

import { ping } from "../../src/engine/actions";
import type { EthernetFrame } from "../../src/engine/model/frames";
import type { Trace } from "../../src/engine/simulator";
import { glow, text, type Ctx } from "../shared/draw";
import { NetBuilder, type BuiltNetwork } from "../shared/net-builder";
import type { NetViewOptions } from "../shared/net-view";
import { frameLabel, palette } from "../shared/palette";
import { NetScene } from "./scene";

const LAN_A = palette.cyan;
const LAN_B = palette.magenta;
const PING_AT = 2.2;

export class RouterScene extends NetScene {
  name = "Il router";
  duration = 30;
  protected tickSeconds = 0.72;
  private pinged = false;

  protected build(): BuiltNetwork {
    return new NetBuilder()
      .pc("pc1", "PC1", "192.168.1.10", { x: 160, y: 300, color: LAN_A }, { gateway: "192.168.1.1" })
      .pc("pc2", "PC2", "192.168.1.11", { x: 160, y: 700, color: LAN_A }, { gateway: "192.168.1.1" })
      .switch("sw1", "SW1", 4, { x: 420, y: 500, color: LAN_A })
      .router("r1", "R1", [{ ip: "192.168.1.1" }, { ip: "192.168.2.1" }], { x: 800, y: 500, color: palette.violet })
      .switch("sw2", "SW2", 4, { x: 1180, y: 500, color: LAN_B })
      .pc("pc3", "PC3", "192.168.2.10", { x: 1440, y: 300, color: LAN_B }, { gateway: "192.168.2.1" })
      .pc("pc4", "PC4", "192.168.2.11", { x: 1440, y: 700, color: LAN_B }, { gateway: "192.168.2.1" })
      .link("pc1", "sw1")
      .link("pc2", "sw1")
      .link("sw1", "r1")
      .link("r1", "sw2")
      .link("pc3", "sw2")
      .link("pc4", "sw2")
      .build();
  }

  protected viewOptions(): NetViewOptions {
    return {
      // Sui pacchetti IP si vede il TTL, che il router abbassa.
      labelOf: (frame: EthernetFrame) => (frame.etherType === "IPv4" ? `${frameLabel(frame)} · TTL ${frame.payload.ttl}` : frameLabel(frame)),
    };
  }

  start(): void {
    super.start();
    this.pinged = false;
  }

  protected onTrace(trace: Trace): void {
    if (trace.kind === "frame-sent" && trace.from.deviceId === "r1") {
      if (trace.frame.etherType === "IPv4") {
        const p = this.view.place("r1")!;
        this.view.effects.float(p.x, p.y - 80, "TTL − 1", palette.violet, 30, 1.6);
        this.view.effects.ripple(p.x, p.y, palette.violet, 240, 0.9, 4);
        this.once("route", {
          kicker: "Router · instradamento",
          title: "Il router sceglie la strada",
          sub: "Legge l'IP di destinazione, guarda la sua tabella e lo inoltra nell'altra rete. E il TTL scende di uno.",
          color: palette.violet,
        });
      } else if (trace.frame.etherType === "ARP" && trace.frame.payload.operation === "request") {
        this.once("router-arp", {
          kicker: "Router · ARP",
          title: "Anche il router chiede: «Chi ha .11?»",
          sub: "Per consegnare il pacchetto nell'altra rete deve conoscere il MAC di PC4.",
          color: palette.amber,
        });
      }
    } else if (trace.kind === "frame-sent" && trace.from.deviceId === "pc1" && trace.frame.etherType === "ARP") {
      this.once("gw", {
        kicker: "Gateway",
        title: "PC4 è in un'altra rete…",
        sub: "192.168.2.11 non è nella rete di PC1: il pacchetto va consegnato al gateway, il router. Prima serve il suo MAC.",
        color: palette.cyan,
      });
    } else if (trace.kind === "ping-result" && trace.outcome === "reply") {
      const p = this.view.place("pc1")!;
      this.view.effects.float(p.x, p.y - 64, "✔ risposta!", palette.magenta, 30, 1.8);
      this.view.effects.burst(p.x, p.y, palette.magenta, 26, 300, 1.1, 12);
      this.once("done", {
        kicker: "Internet funziona così",
        title: "Di router in router, fino a destinazione",
        sub: "Internet è fatta di milioni di reti unite da router. Ognuno fa un passo e passa la mano al successivo.",
        color: palette.magenta,
      });
    }
  }

  update(dt: number, t: number): void {
    if (t > 0.4 && !this.hasSaid("intro")) {
      this.once("intro", {
        kicker: "Due reti",
        title: "Come si passa da una rete all'altra?",
        sub: "A sinistra la rete 192.168.1.0, a destra la 192.168.2.0. In mezzo, un router.",
        color: palette.violet,
      });
    }
    if (t > PING_AT && !this.pinged) {
      this.pinged = true;
      this.player.act(ping("pc1", "192.168.2.11", 1));
    }
    super.update(dt, t);
  }

  protected drawBehind(ctx: Ctx): void {
    // Le due reti, come aree colorate.
    glow(ctx, 290, 500, 380, LAN_A, 0.16);
    glow(ctx, 1310, 500, 380, LAN_B, 0.16);
    text(ctx, "RETE 192.168.1.0/24", 290, 190, { size: 22, weight: 700, color: LAN_A, align: "center", spacing: 3, alpha: 0.85 });
    text(ctx, "RETE 192.168.2.0/24", 1310, 190, { size: 22, weight: 700, color: LAN_B, align: "center", spacing: 3, alpha: 0.85 });
  }

  protected drawAbove(ctx: Ctx): void {
    this.view.table(
      ctx,
      610,
      180,
      "TABELLA DI ROUTING · R1",
      [
        ["192.168.1.0/24", "Gi0/0"],
        ["192.168.2.0/24", "Gi0/1"],
      ],
      palette.violet,
      this.hasSaid("route") ? 1 : 0.0,
      this.hasSaid("route") ? 1 : -1,
    );
  }
}
