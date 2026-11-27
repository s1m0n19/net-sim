// Ciò che resta sempre sullo schermo: logo e nome della scuola, il codice
// QR verso il sito della scuola.

import { brand } from "./brand";
import { glow, measure, neonStroke, text, type Ctx } from "./draw";
import { palette, rgba } from "./palette";
import { encodeQr, type QrMatrix } from "./qr";

const logo = new Image();
logo.src = brand.logoUrl;

let qrMatrix: QrMatrix | null = null;

/** Il codice QR del sito della scuola, calcolato una volta. */
export function schoolQr(): QrMatrix {
  qrMatrix ??= encodeQr(brand.website);
  return qrMatrix;
}

/**
 * Logo e nome della scuola in alto a sinistra.
 *
 * @param size - altezza del logo
 */
export function drawBrand(ctx: Ctx, x: number, y: number, size = 72, alpha = 1, tagline = true): void {
  if (logo.complete && logo.naturalWidth > 0) {
    const w = (logo.naturalWidth / logo.naturalHeight) * size;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(logo, x, y, w, size);
    ctx.restore();
    x += w + 18;
  }
  const kind = { size: size * 0.2, weight: 700, color: palette.muted, alpha, spacing: 2 };
  text(ctx, brand.schoolKind.toUpperCase(), x, y + size * (tagline ? 0.28 : 0.36), kind);
  text(ctx, brand.schoolName, x, y + size * (tagline ? 0.66 : 0.8), { size: size * 0.36, weight: 700, color: palette.text, alpha });
  if (tagline) text(ctx, brand.schoolTagline, x, y + size * 0.96, { size: size * 0.22, weight: 500, color: palette.muted, alpha });
}

/**
 * Disegna il logo da solo, centrato.
 */
export function drawLogo(ctx: Ctx, cx: number, cy: number, size: number, alpha = 1): void {
  if (!logo.complete || logo.naturalWidth === 0) return;
  const w = (logo.naturalWidth / logo.naturalHeight) * size;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(logo, cx - w / 2, cy - size / 2, w, size);
  ctx.restore();
}

/**
 * Un codice QR su una tessera chiara (i lettori vogliono moduli scuri su
 * fondo chiaro), con il bordo luminoso.
 *
 * @param size - lato della tessera, margine compreso
 */
export function drawQr(ctx: Ctx, x: number, y: number, size: number, color = palette.cyan, alpha = 1): void {
  const m = schoolQr();
  const quiet = 3;
  const cell = size / (m.length + quiet * 2);
  glow(ctx, x + size / 2, y + size / 2, size * 0.9, color, 0.35 * alpha);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, size * 0.06);
  ctx.fill();
  // Moduli sempre scuri, in entrambi i temi: i lettori di QR li vogliono così.
  ctx.fillStyle = "#0b1030";
  m.forEach((row, r) =>
    row.forEach((dark, c) => {
      if (dark) ctx.fillRect(x + (c + quiet) * cell, y + (r + quiet) * cell, Math.ceil(cell), Math.ceil(cell));
    }),
  );
  ctx.restore();
  neonStroke(ctx, (c) => c.roundRect(x - 4, y - 4, size + 8, size + 8, size * 0.07), color, 2, alpha);
}

/**
 * Il riquadro piccolo con il QR e l'invito, per un angolo dello schermo.
 */
export function drawQrCorner(ctx: Ctx, x: number, y: number, size: number, alpha = 1): void {
  drawQr(ctx, x, y, size, palette.cyan, alpha);
  text(ctx, "Scopri la scuola", x + size, y + size + 34, { size: 22, weight: 700, color: palette.text, align: "right", alpha });
  text(ctx, brand.websiteLabel, x + size, y + size + 60, { size: fitSize(ctx, brand.websiteLabel, 17, 300), weight: 500, mono: true, color: rgba(palette.cyan, 0.9), align: "right", alpha });
}

/**
 * La misura di carattere più grande, fino a `size`, con cui un testo in
 * monospazio sta nella larghezza data.
 */
export function fitSize(ctx: Ctx, str: string, size: number, width: number): number {
  const w = measure(ctx, str, { size, weight: 500, mono: true });
  return w <= width ? size : Math.floor((size * width) / w);
}
