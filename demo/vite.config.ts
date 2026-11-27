// Le demo per l'open day: tre pagine a sé, fuori dall'app.
//
// In sviluppo (`npm run dev:demo`) si servono come un sito normale. Per la
// costruzione (`npm run build:demo`, vedi build.mjs) ogni pagina diventa un
// unico file HTML con dentro script, stili, caratteri e logo: si apre con
// un doppio clic, anche su un PC senza internet.

import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";

const root = resolve(import.meta.dirname);
const page = process.env.DEMO_PAGE;

// Mette dentro l'HTML lo script e il foglio di stile prodotti da Vite. Uno
// script incluso così è "classico", e funziona anche aprendo il file dal
// disco (file://), dove i moduli verrebbero bloccati.
function inlineEverything(): Plugin {
  return {
    name: "demo-inline",
    enforce: "post",
    generateBundle(_options, bundle) {
      const html = Object.values(bundle).find((f) => f.type === "asset" && f.fileName.endsWith(".html"));
      if (!html || html.type !== "asset") return;
      let source = String(html.source);
      for (const [name, file] of Object.entries(bundle)) {
        if (file.type === "chunk") {
          const code = file.code.replace(/<\/script/gi, "<\\/script");
          // In fondo al body: uno script classico non aspetta che la pagina sia pronta.
          source = source.replace(new RegExp(`<script[^>]*src="[^"]*${escape(name)}"[^>]*></script>`), "");
          source = source.replace("</body>", () => `<script>${code}</script>\n</body>`);
          delete bundle[name];
        } else if (file.fileName.endsWith(".css")) {
          source = source.replace(new RegExp(`<link[^>]*href="[^"]*${escape(name)}"[^>]*>`), () => `<style>${String(file.source)}</style>`);
          delete bundle[name];
        }
      }
      html.source = source;
    },
  };
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export default defineConfig({
  root,
  base: "./",
  define: { __DEMO_THEME__: JSON.stringify(process.env.DEMO_THEME ?? "") },
  server: { port: 5174 },
  plugins: page ? [inlineEverything()] : [],
  build: {
    outDir: resolve(root, "../dist-demo"),
    emptyOutDir: false,
    // Caratteri e logo dentro il file, come dati.
    assetsInlineLimit: () => true,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: page
      ? { input: resolve(root, `${page}.html`), output: { format: "iife" } }
      : undefined,
  },
});
