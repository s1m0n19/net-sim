// Il palcoscenico: un canvas con una misura logica fissa (per esempio
// 1600×1200, cioè 4:3) adattato alla finestra senza deformarlo. Tutto il
// disegno usa le coordinate logiche; il resto della finestra resta del
// colore del fondo.

import { palette } from "./palette";

export interface Stage {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Misura logica. */
  width: number;
  height: number;
  /** Converte un punto della finestra in coordinate logiche. */
  toStage(clientX: number, clientY: number): { x: number; y: number };
}

/**
 * Crea il palcoscenico dentro un elemento e lo tiene adattato alla sua misura.
 *
 * @param host - l'elemento che lo contiene (occupa tutto il suo spazio)
 * @param width - larghezza logica
 * @param height - altezza logica
 * @returns il palcoscenico
 */
export function createStage(host: HTMLElement, width: number, height: number): Stage {
  const canvas = document.createElement("canvas");
  canvas.style.position = "absolute";
  host.appendChild(canvas);
  const ctx = canvas.getContext("2d")!;
  let scale = 1;
  let left = 0;
  let top = 0;

  const fit = () => {
    const box = host.getBoundingClientRect();
    scale = Math.min(box.width / width, box.height / height);
    const cssW = width * scale;
    const cssH = height * scale;
    left = (box.width - cssW) / 2;
    top = (box.height - cssH) / 2;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.style.left = `${left}px`;
    canvas.style.top = `${top}px`;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  };
  fit();
  new ResizeObserver(fit).observe(host);

  return {
    canvas,
    ctx,
    width,
    height,
    toStage(clientX, clientY) {
      const box = host.getBoundingClientRect();
      return { x: (clientX - box.left - left) / scale, y: (clientY - box.top - top) / scale };
    },
  };
}

/**
 * Fa girare un ciclo di animazione. Il passo è limitato, così una scheda
 * rimasta in sottofondo non fa fare salti enormi alla scena.
 *
 * @param frame - chiamata a ogni fotogramma con il tempo trascorso (in
 *   secondi) dal fotogramma precedente
 */
export function runLoop(frame: (dt: number) => void): void {
  let last = performance.now();
  const tick = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    frame(dt);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/**
 * Comportamento da chiosco: F o doppio clic per lo schermo intero, il
 * puntatore che sparisce dopo qualche secondo fermo.
 *
 * @param hideCursor - se nascondere il puntatore quando è fermo
 */
export function kioskMode(hideCursor = true): void {
  document.body.style.background = palette.bgDeep;
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen().catch(() => {});
  };
  window.addEventListener("keydown", (event) => {
    if (event.key === "f" || event.key === "F") toggle();
  });
  if (!hideCursor) return;
  window.addEventListener("dblclick", toggle);
  let timer = 0;
  const wake = () => {
    document.body.style.cursor = "";
    clearTimeout(timer);
    timer = window.setTimeout(() => (document.body.style.cursor = "none"), 2500);
  };
  window.addEventListener("mousemove", wake);
  wake();
}

/**
 * Aspetta che i caratteri siano pronti, perché il canvas non ridisegna da
 * solo quando arrivano.
 */
export async function fontsReady(): Promise<void> {
  await Promise.all([
    document.fonts.load('700 40px "IBM Plex Sans"'),
    document.fonts.load('600 40px "IBM Plex Sans"'),
    document.fonts.load('400 40px "IBM Plex Sans"'),
    document.fonts.load('500 40px "IBM Plex Mono"'),
  ]).catch(() => {});
}
