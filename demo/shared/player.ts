// Fa avanzare il simulatore vero a tempo, per l'animazione.
//
// Il motore è a eventi discreti: un frame impiega un tick per attraversare
// un cavo. Qui un tick dura `tickSeconds` secondi: per tutto quel tempo i
// frame partiti si vedono viaggiare lungo i cavi, poi si fa un passo del
// simulatore, che li consegna e produce i frame del tick dopo.
//
// Le azioni chieste mentre dei frame sono in viaggio aspettano la fine del
// tick, così nessun pacchetto compare a metà di un cavo.

import type { Action } from "../../src/engine/actions";
import type { EthernetFrame } from "../../src/engine/model/frames";
import type { PortRef } from "../../src/engine/model/network";
import type { Simulator, Trace } from "../../src/engine/simulator";

/** Un frame in viaggio su un cavo durante il tick corrente. */
export interface Flight {
  frameId: number;
  from: PortRef;
  to: PortRef;
  frame: EthernetFrame;
  conversationId: number;
}

export class Player {
  /** I frame in viaggio in questo tick. */
  flights: Flight[] = [];
  /** A che punto è il tick, da 0 a 1. */
  progress = 0;
  paused = false;
  private clock = 0;
  private pending: Action[] = [];
  private listeners: ((trace: Trace) => void)[] = [];

  constructor(
    public sim: Simulator,
    public tickSeconds = 0.8,
  ) {}

  /**
   * Ascolta le tracce del simulatore, nel momento in cui accadono a schermo.
   */
  onTrace(listener: (trace: Trace) => void): void {
    this.listeners.push(listener);
  }

  /** C'è ancora qualcosa da far succedere. */
  get busy(): boolean {
    return this.flights.length > 0 || this.sim.canStep() || this.pending.length > 0;
  }

  /**
   * Esegue un'azione del motore: subito se la rete è ferma, altrimenti
   * alla fine del tick in corso.
   */
  act(action: Action): void {
    if (this.flights.length === 0) {
      this.clock = 0;
      this.absorb(this.sim.dispatch(action));
    } else {
      this.pending.push(action);
    }
  }

  /**
   * Fa passare il tempo.
   *
   * @param dt - secondi trascorsi
   */
  update(dt: number): void {
    if (this.paused) return;
    if (!this.busy) {
      this.progress = 0;
      return;
    }
    this.clock += dt;
    while (this.clock >= this.tickSeconds) {
      this.clock -= this.tickSeconds;
      this.advance();
      if (!this.busy) {
        this.clock = 0;
        break;
      }
    }
    this.progress = Math.min(this.clock / this.tickSeconds, 1);
  }

  /** Riporta la rete ferma e pulita, come appena accesa. */
  reset(): void {
    this.sim.reset();
    this.flights = [];
    this.pending = [];
    this.clock = 0;
    this.progress = 0;
  }

  private advance(): void {
    this.flights = [];
    if (this.sim.canStep()) this.absorb(this.sim.step());
    for (const action of this.pending.splice(0)) {
      try {
        this.absorb(this.sim.dispatch(action));
      } catch {
        // Un'azione non più valida (un dispositivo sparito): la si lascia cadere.
      }
    }
  }

  private absorb(traces: Trace[]): void {
    for (const trace of traces) {
      if (trace.kind === "frame-sent") {
        this.flights.push({
          frameId: trace.frameId,
          from: trace.from,
          to: trace.to,
          frame: trace.frame,
          conversationId: trace.conversationId,
        });
      }
      for (const listener of this.listeners) listener(trace);
    }
  }
}
