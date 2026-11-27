// Scena 4: VLAN e trunk. Due switch, due reti separate (Studenti e
// Docenti) sugli stessi apparati; tra gli switch un trunk 802.1Q dove ogni
// frame porta l'etichetta della sua VLAN.

import { ping } from "../../src/engine/actions";
import type { EthernetFrame } from "../../src/engine/model/frames";
import type { Trace } from "../../src/engine/simulator";
import { neonLine, text, type Ctx } from "../shared/draw";
import { NetBuilder, type BuiltNetwork } from "../shared/net-builder";
import type { NetViewOptions } from "../shared/net-view";
import { frameLabel, palette, vlanColors } from "../shared/palette";
import { NetScene } from "./scene";

const STUDENTS = vlanColors[10];
const TEACHERS = vlanColors[20];
const VLANS = [
  { id: 10, name: "STUDENTI" },
  { id: 20, name: "DOCENTI" },
];
const SWITCH_PORTS = { 1: { vlan: 10 }, 2: { vlan: 20 }, 8: { mode: "trunk" as const } };

// La VLAN di un frame, dal suo indirizzo IP: 192.168.10.x o 192.168.20.x.
function vlanOf(frame: EthernetFrame): number {
  const ip = frame.etherType === "ARP" ? frame.payload.senderIp : frame.payload.srcIp;
  return Number(ip.split(".")[2]);
}

export class VlanScene extends NetScene {
  name = "VLAN e trunk";
  duration = 28;
  protected tickSeconds = 0.8;
  private pinged = false;

  protected build(): BuiltNetwork {
    return new NetBuilder()
      .switch("sw1", "SW1", 8, { x: 480, y: 510, color: palette.violet }, { vlans: VLANS, port: SWITCH_PORTS })
      .switch("sw2", "SW2", 8, { x: 1120, y: 510, color: palette.violet }, { vlans: VLANS, port: SWITCH_PORTS })
      .pc("pc1", "PC1", "192.168.10.10", { x: 170, y: 290, color: STUDENTS })
      .pc("pc2", "PC2", "192.168.20.10", { x: 170, y: 730, color: TEACHERS })
      .pc("pc3", "PC3", "192.168.10.11", { x: 1430, y: 290, color: STUDENTS })
      .pc("pc4", "PC4", "192.168.20.11", { x: 1430, y: 730, color: TEACHERS })
      .link("pc1", "sw1", { bPort: "Fa0/1" })
      .link("pc2", "sw1", { bPort: "Fa0/2" })
      .link("pc3", "sw2", { bPort: "Fa0/1" })
      .link("pc4", "sw2", { bPort: "Fa0/2" })
      .link("sw1", "sw2", { aPort: "Fa0/8", bPort: "Fa0/8", id: "trunk" })
      .build();
  }

  protected viewOptions(): NetViewOptions {
    return {
      colorOf: (frame) => vlanColors[vlanOf(frame)] ?? palette.blue,
      labelOf: (frame) => (frame.vlanTag !== undefined ? `802.1Q · VLAN ${frame.vlanTag}` : frameLabel(frame)),
      linkColorOf: (link) => {
        if (link.id === "trunk") return palette.violet;
        return link.a.deviceId === "pc1" || link.a.deviceId === "pc3" ? STUDENTS : TEACHERS;
      },
    };
  }

  start(): void {
    super.start();
    this.pinged = false;
  }

  protected onTrace(trace: Trace): void {
    if (trace.kind === "frame-sent" && trace.frame.vlanTag !== undefined) {
      this.once("trunk", {
        kicker: "Trunk 802.1Q",
        title: "Un solo cavo, più VLAN",
        sub: "Sul cavo tra gli switch ogni frame porta un'etichetta con il numero della sua VLAN. All'uscita viene tolta.",
        color: palette.violet,
      });
    } else if (trace.kind === "ping-result" && trace.outcome === "reply") {
      const p = this.view.place(trace.deviceId)!;
      const color = trace.deviceId === "pc1" ? STUDENTS : TEACHERS;
      this.view.effects.float(p.x, p.y - 64, "✔", color, 40, 1.6);
      this.view.effects.burst(p.x, p.y, color, 20, 260, 1, 11);
      this.once("separate", {
        kicker: "Reti separate",
        title: "Ognuno resta nella sua VLAN",
        sub: "I computer degli studenti non vedono quelli dei docenti, anche se usano gli stessi switch e lo stesso cavo.",
        color: STUDENTS,
      });
    }
  }

  update(dt: number, t: number): void {
    if (t > 0.4 && !this.hasSaid("intro")) {
      this.once("intro", {
        kicker: "VLAN · reti virtuali",
        title: "Studenti e docenti, reti separate",
        sub: "Gli stessi switch ospitano due reti che non si parlano: turchese per gli studenti, rosa per i docenti.",
        color: TEACHERS,
      });
    }
    if (t > 2.4 && !this.pinged) {
      this.pinged = true;
      this.player.act(ping("pc1", "192.168.10.11", 1));
      this.player.act(ping("pc2", "192.168.20.11", 1));
    }
    super.update(dt, t);
  }

  protected drawBehind(ctx: Ctx): void {
    // Il trunk come una strada a più corsie: una per VLAN.
    const a = this.view.place("sw1")!;
    const b = this.view.place("sw2")!;
    neonLine(ctx, a.x, a.y - 9, b.x, b.y - 9, STUDENTS, 1.6, 0.4);
    neonLine(ctx, a.x, a.y + 9, b.x, b.y + 9, TEACHERS, 1.6, 0.4);
    text(ctx, "VLAN 10 · STUDENTI", 170, 205, { size: 22, weight: 700, color: STUDENTS, align: "center", spacing: 2 });
    text(ctx, "VLAN 20 · DOCENTI", 170, 650, { size: 22, weight: 700, color: TEACHERS, align: "center", spacing: 2 });
  }

  protected drawAbove(ctx: Ctx): void {
    text(ctx, "TRUNK 802.1Q", 800, 465, { size: 24, weight: 700, color: palette.violet, align: "center", spacing: 4, glow: 14 });
  }
}
