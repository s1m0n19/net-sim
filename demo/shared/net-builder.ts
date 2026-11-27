// Costruisce le reti delle demo con i dispositivi veri del motore di
// net-sim: la simulazione che si vede è quella dell'app, non un'imitazione.

import type { Ipv4Address } from "../../src/engine/model/addresses";
import {
  createHost,
  createRouter,
  createSwitch,
  type Device,
  type Link,
  type StaticRoute,
  type SwitchConfig,
} from "../../src/engine/model/network";
import type { Vlan } from "../../src/engine/model/vlans";
import { Simulator } from "../../src/engine/simulator";
import type { DeviceKind } from "./icons";

export interface Point {
  x: number;
  y: number;
}

/** Come si disegna un dispositivo: dove e di che colore. */
export interface Placement extends Point {
  kind: DeviceKind;
  color: string;
}

type PortOptions = Omit<SwitchConfig["ports"][number], "name" | "mac">;

/** Una rete pronta: il simulatore e il posto di ogni dispositivo. */
export interface BuiltNetwork {
  sim: Simulator;
  places: Map<string, Placement>;
}

/**
 * Raccoglie dispositivi e cavi, poi crea il simulatore.
 */
export class NetBuilder {
  private devices: Device[] = [];
  private links: Link[] = [];
  private macs = 0;
  readonly places = new Map<string, Placement>();

  private mac(): string {
    const n = ++this.macs;
    const hex = (v: number) => v.toString(16).padStart(2, "0");
    return `02:00:00:${hex((n >> 16) & 255)}:${hex((n >> 8) & 255)}:${hex(n & 255)}`;
  }

  /**
   * Un PC (o un server) con una scheda di rete.
   *
   * @param id - identificativo
   * @param name - nome, per esempio "PC1"
   * @param ip - indirizzo, con maschera /24 se non si dice altro
   * @param at - posizione e colore
   * @param options - gateway, maschera, ruolo
   */
  pc(
    id: string,
    name: string,
    ip: Ipv4Address,
    at: Point & { color: string },
    options: { gateway?: Ipv4Address; mask?: Ipv4Address; server?: boolean } = {},
  ): this {
    this.devices.push(
      createHost({
        id,
        name,
        ports: [{ name: "Fa0", mac: this.mac() }],
        ip,
        mask: options.mask ?? "255.255.255.0",
        gateway: options.gateway ?? null,
        role: options.server ? "server" : "pc",
      }),
    );
    this.places.set(id, { ...at, kind: options.server ? "server" : "pc" });
    return this;
  }

  /**
   * Uno switch con porte Fa0/1, Fa0/2, …
   *
   * @param ports - quante porte
   * @param options - VLAN e configurazione delle singole porte, per numero
   */
  switch(
    id: string,
    name: string,
    ports: number,
    at: Point & { color: string },
    options: { vlans?: Vlan[]; port?: Record<number, PortOptions> } = {},
  ): this {
    this.devices.push(
      createSwitch({
        id,
        name,
        ports: Array.from({ length: ports }, (_, i) => ({
          name: `Fa0/${i + 1}`,
          mac: this.mac(),
          ...(options.port?.[i + 1] ?? {}),
        })),
        vlans: options.vlans,
      }),
    );
    this.places.set(id, { ...at, kind: "switch" });
    return this;
  }

  /**
   * Un router con interfacce Gi0/0, Gi0/1, … tutte accese.
   *
   * @param interfaces - indirizzo e maschera di ciascuna
   * @param routes - rotte statiche
   */
  router(
    id: string,
    name: string,
    interfaces: { ip: Ipv4Address; mask?: Ipv4Address }[],
    at: Point & { color: string },
    routes: StaticRoute[] = [],
  ): this {
    this.devices.push(
      createRouter({
        id,
        name,
        ports: interfaces.map((iface, i) => ({
          name: `Gi0/${i}`,
          mac: this.mac(),
          ip: iface.ip,
          mask: iface.mask ?? "255.255.255.0",
          enabled: true,
        })),
        routes,
      }),
    );
    this.places.set(id, { ...at, kind: "router" });
    return this;
  }

  /**
   * Un cavo tra due dispositivi. Se la porta non si dice, prende la prima
   * libera.
   */
  link(a: string, b: string, options: { aPort?: string; bPort?: string; id?: string; connected?: boolean } = {}): this {
    this.links.push({
      id: options.id ?? `l${this.links.length + 1}`,
      a: { deviceId: a, portName: options.aPort ?? this.freePort(a) },
      b: { deviceId: b, portName: options.bPort ?? this.freePort(b) },
      connected: options.connected ?? true,
    });
    return this;
  }

  private freePort(deviceId: string): string {
    const device = this.devices.find((d) => d.id === deviceId);
    if (device === undefined) throw new Error(`Dispositivo sconosciuto: ${deviceId}`);
    const used = new Set(
      this.links.flatMap((l) => [l.a, l.b]).filter((p) => p.deviceId === deviceId).map((p) => p.portName),
    );
    const port = device.ports.find((p) => !used.has(p.name));
    if (port === undefined) throw new Error(`${device.name} non ha porte libere.`);
    return port.name;
  }

  /**
   * Crea il simulatore con la rete raccolta.
   */
  build(): BuiltNetwork {
    return { sim: new Simulator({ devices: this.devices, links: this.links }), places: this.places };
  }
}
