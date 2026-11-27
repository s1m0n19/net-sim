// Le forme della rete viva: ogni giro ne costruisce una diversa. Le reti
// sono vere (router, switch, PC con indirizzi e gateway, rotte statiche):
// il traffico che si vede lo calcola il simulatore.

import type { StaticRoute } from "../../src/engine/model/network";
import { NetBuilder, type BuiltNetwork } from "../shared/net-builder";
import { lanColors, palette } from "../shared/palette";

export interface LivingNetwork extends BuiltNetwork {
  /** Il nome della forma, per la scritta in alto. */
  title: string;
  /** In che ordine compaiono i dispositivi. */
  order: string[];
  /** I PC (e il server), con il loro indirizzo. */
  hosts: { id: string; ip: string; lan: number }[];
}

const CX = 800;
const CY = 600;
const SITE_X = [600, 1000];
const SITE_Y = 575;

/**
 * La stella: un router al centro, sei reti attorno, ciascuna con il suo
 * switch e i suoi PC. In una rete c'è il server.
 */
export function buildStar(): LivingNetwork {
  const b = new NetBuilder();
  const lans = 6;
  const pcsPerLan = 4;
  b.router(
    "r1",
    "R1",
    Array.from({ length: lans }, (_, k) => ({ ip: `10.0.${k + 1}.1` })),
    { x: CX, y: CY, color: palette.violet },
  );
  const order = ["r1"];
  const hosts: LivingNetwork["hosts"] = [];
  let pcNumber = 0;
  for (let k = 0; k < lans; k++) {
    const angle = -Math.PI / 2 + (k / lans) * Math.PI * 2 + Math.PI / lans;
    const color = lanColors[k % lanColors.length];
    const sw = `sw${k + 1}`;
    b.switch(sw, `SW${k + 1}`, 8, { x: CX + Math.cos(angle) * 330, y: CY + Math.sin(angle) * 215, color });
    b.link("r1", sw);
    order.push(sw);
    for (let i = 0; i < pcsPerLan; i++) {
      const spread = ((i - (pcsPerLan - 1) / 2) / pcsPerLan) * ((Math.PI * 2) / lans) * 0.95;
      const a = angle + spread;
      const server = k === 0 && i === 1;
      const id = server ? "srv" : `pc${++pcNumber}`;
      const ip = `10.0.${k + 1}.${10 + i}`;
      const r = i % 2 === 0 ? 1 : 0.88;
      b.pc(
        id,
        server ? "SERVER" : `PC${pcNumber}`,
        ip,
        { x: CX + Math.cos(a) * 640 * r, y: CY + Math.sin(a) * 405 * r, color },
        { gateway: `10.0.${k + 1}.1`, server },
      );
      b.link(id, sw);
      order.push(id);
      hosts.push({ id, ip, lan: k });
    }
  }
  return { ...b.build(), title: "Una rete a stella", order, hosts };
}

/**
 * Due sedi unite da due router, con le rotte statiche per arrivare alle
 * reti dell'altra parte.
 */
export function buildTwoSites(): LivingNetwork {
  const b = new NetBuilder();
  const perSite = 3;
  const pcsPerLan = 3;
  const routes = (site: number): StaticRoute[] =>
    Array.from({ length: perSite }, (_, k) => ({
      network: `10.0.${(1 - site) * perSite + k + 1}.0`,
      mask: "255.255.255.0",
      nextHop: site === 0 ? "10.0.100.2" : "10.0.100.1",
    }));
  const order: string[] = [];
  const hosts: LivingNetwork["hosts"] = [];
  let pcNumber = 0;
  for (let site = 0; site < 2; site++) {
    const rx = SITE_X[site];
    const rid = `r${site + 1}`;
    b.router(
      rid,
      `R${site + 1}`,
      [{ ip: site === 0 ? "10.0.100.1" : "10.0.100.2" }, ...Array.from({ length: perSite }, (_, k) => ({ ip: `10.0.${site * perSite + k + 1}.1` }))],
      { x: rx, y: SITE_Y, color: palette.violet },
      routes(site),
    );
    order.push(rid);
  }
  b.link("r1", "r2", { aPort: "Gi0/0", bPort: "Gi0/0" });
  for (let site = 0; site < 2; site++) {
    const rx = site === 0 ? SITE_X[0] : SITE_X[1];
    for (let k = 0; k < perSite; k++) {
      const lan = site * perSite + k;
      const color = lanColors[lan % lanColors.length];
      // Gli switch ad arco attorno al loro router, verso l'esterno.
      const toward = (site === 0 ? Math.PI : 0) + (k - 1) * (site === 0 ? -0.8 : 0.8);
      const sx = rx + Math.cos(toward) * 250;
      const sy = SITE_Y + Math.sin(toward) * 250;
      const sw = `sw${lan + 1}`;
      b.switch(sw, `SW${lan + 1}`, 8, { x: sx, y: sy, color });
      b.link(`r${site + 1}`, sw);
      order.push(sw);
      for (let i = 0; i < pcsPerLan; i++) {
        const server = lan === 4 && i === 1;
        const id = server ? "srv" : `pc${++pcNumber}`;
        const ip = `10.0.${lan + 1}.${10 + i}`;
        // I PC a ventaglio attorno al loro switch.
        const a = toward + (i - 1) * 0.62;
        b.pc(
          id,
          server ? "SERVER" : `PC${pcNumber}`,
          ip,
          { x: sx + Math.cos(a) * 175, y: sy + Math.sin(a) * 175, color },
          { gateway: `10.0.${lan + 1}.1`, server },
        );
        b.link(id, sw);
        order.push(id);
        hosts.push({ id, ip, lan });
      }
    }
  }
  return { ...b.build(), title: "Due sedi, due router", order, hosts };
}
