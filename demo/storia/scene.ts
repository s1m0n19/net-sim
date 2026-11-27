// Le scene della storia e ciò che hanno in comune.

import type { EthernetFrame } from "../../src/engine/model/frames";
import type { Trace } from "../../src/engine/simulator";
import { Caption, type CaptionText } from "../shared/caption";
import type { Ctx } from "../shared/draw";
import type { BuiltNetwork } from "../shared/net-builder";
import { NetView, type NetViewOptions } from "../shared/net-view";
import { Player } from "../shared/player";

export const W = 1600;
export const H = 1200;

/** Una scena: dura un tempo fisso e ricomincia da capo a ogni giro. */
export interface Scene {
  /** Il titolo breve, per la barra di avanzamento. */
  name: string;
  /** Durata in secondi. */
  duration: number;
  start(): void;
  update(dt: number, t: number): void;
  draw(ctx: Ctx, t: number): void;
}

/** Ciò che una scena passa alle successive (il frame da aprire). */
export const shared: { echoFrame: EthernetFrame | null } = { echoFrame: null };

/**
 * Una scena con una rete del simulatore e una didascalia. La rete si
 * ricostruisce a ogni giro, così ogni volta riparte appena accesa.
 */
export abstract class NetScene implements Scene {
  abstract name: string;
  abstract duration: number;
  player!: Player;
  view!: NetView;
  readonly caption = new Caption(120, 905, 1380);
  /** I tipi di eventi già commentati, per farlo una volta sola. */
  private said = new Set<string>();

  protected abstract build(): BuiltNetwork;
  protected abstract tickSeconds: number;
  protected viewOptions(): NetViewOptions {
    return {};
  }
  /** Reagisce alle tracce della simulazione (per le didascalie). */
  protected onTrace(_trace: Trace): void {}

  start(): void {
    const { sim, places } = this.build();
    this.player = new Player(sim, this.tickSeconds);
    this.view = new NetView(this.player, places, { scale: 1.2, ...this.viewOptions() });
    this.player.onTrace((trace) => this.onTrace(trace));
    this.caption.set(null);
    this.said.clear();
  }

  /** Mostra una didascalia la prima volta che succede una cosa. */
  protected once(key: string, caption: CaptionText): void {
    if (this.said.has(key)) return;
    this.said.add(key);
    this.caption.set(caption);
  }

  protected hasSaid(key: string): boolean {
    return this.said.has(key);
  }

  update(dt: number, _t: number): void {
    this.player.update(dt);
    this.view.update(dt);
    this.caption.update(dt);
  }

  draw(ctx: Ctx, _t: number): void {
    const shake = this.view.effects.shake;
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    this.drawBehind(ctx);
    this.view.draw(ctx);
    this.drawAbove(ctx);
    ctx.restore();
    this.caption.draw(ctx);
    this.view.effects.drawFlash(ctx, W, H);
  }

  protected drawBehind(_ctx: Ctx): void {}
  protected drawAbove(_ctx: Ctx): void {}
}
