// La storia: un film in loop di circa tre minuti per il proiettore del
// laboratorio di sistemi e reti (4:3). Le scene si susseguono con una
// dissolvenza; il simulatore di ogni scena riparte da capo a ogni giro.

import "../shared/fonts";
import { brand } from "../shared/brand";
import { Backdrop, clamp, text, vignette, type Ctx } from "../shared/draw";
import { drawBrand } from "../shared/hud";
import { palette, rgba } from "../shared/palette";
import { createStage, fontsReady, kioskMode, runLoop } from "../shared/stage";
import { FinaleScene } from "./scene-finale";
import { LanScene } from "./scene-lan";
import { PacketScene } from "./scene-packet";
import { RouterScene } from "./scene-router";
import { H, W, type Scene } from "./scene";
import { StormScene } from "./scene-storm";
import { VlanScene } from "./scene-vlan";

const FADE = 0.7;

const scenes: Scene[] = [new LanScene(), new PacketScene(), new RouterScene(), new VlanScene(), new StormScene(), new FinaleScene()];
const total = scenes.reduce((sum, s) => sum + s.duration, 0);

// In sviluppo, ?scena=3&t=10 parte dalla quarta scena al decimo secondo.
const params = new URLSearchParams(location.search);
let index = Number(params.get("scena") ?? 0) % scenes.length;
let time = 0;
const skipTo = Number(params.get("t") ?? 0);

async function main(): Promise<void> {
  kioskMode();
  await fontsReady();
  const stage = createStage(document.getElementById("app")!, W, H);
  const backdrop = new Backdrop(W, H);

  scenes[index].start();
  // Per gli screenshot: si fa avanzare la scena a passi piccoli.
  for (let s = 0; s < skipTo; s += 1 / 30) {
    time += 1 / 30;
    scenes[index].update(1 / 30, time);
    backdrop.update(1 / 30);
  }

  runLoop((dt) => {
    time += dt;
    let scene = scenes[index];
    if (time >= scene.duration) {
      index = (index + 1) % scenes.length;
      time = 0;
      scene = scenes[index];
      scene.start();
    }
    backdrop.update(dt);
    scene.update(dt, time);
    draw(stage.ctx, scene, backdrop);
  });
}

function draw(ctx: Ctx, scene: Scene, backdrop: Backdrop): void {
  backdrop.draw(ctx);
  scene.draw(ctx, time);
  vignette(ctx, W, H, 0.4);
  drawHud(ctx);

  // Dissolvenza all'inizio e alla fine di ogni scena.
  const fade = Math.min(clamp(time / FADE), clamp((scene.duration - time) / FADE));
  if (fade < 1) {
    ctx.save();
    ctx.fillStyle = rgba(palette.bgDeep, 1 - fade);
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

function drawHud(ctx: Ctx): void {
  if (!(scenes[index] instanceof FinaleScene)) drawBrand(ctx, 48, 36, 70);
  text(ctx, brand.lab.toUpperCase(), W - 48, 82, { size: 20, weight: 700, color: palette.muted, align: "right", spacing: 4 });

  // La barra di avanzamento: un segmento per scena.
  const x0 = 48;
  const width = W - 96;
  const y = H - 30;
  let x = x0;
  scenes.forEach((s, i) => {
    const w = (s.duration / total) * width - 8;
    ctx.save();
    ctx.fillStyle = rgba(palette.muted, 0.22);
    ctx.fillRect(x, y, w, 4);
    const done = i < index ? 1 : i === index ? clamp(time / s.duration) : 0;
    ctx.fillStyle = palette.cyan;
    ctx.shadowColor = palette.cyan;
    ctx.shadowBlur = 8;
    ctx.fillRect(x, y, w * done, 4);
    ctx.restore();
    text(ctx, s.name.toUpperCase(), x, y - 12, { size: 15, weight: 600, color: i === index ? palette.text : palette.muted, alpha: i === index ? 0.95 : 0.5, spacing: 2 });
    x += w + 8;
  });
}

void main();
