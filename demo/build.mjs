// Costruisce le tre demo, ciascuna in un unico file HTML in dist-demo/,
// nel tema scuro e in quello chiaro.
import { renameSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "vite";

const here = import.meta.dirname;
rmSync(resolve(here, "../dist-demo"), { recursive: true, force: true });
// Ogni demo in due temi: chiaro (storia-chiaro.html) e scuro (storia.html).
// Prima il chiaro, che si rinomina: il file scuro, costruito dopo, non lo
// sovrascrive.
for (const theme of ["chiaro", "scuro"]) {
  for (const page of ["storia", "rete-viva", "postazione"]) {
    process.env.DEMO_PAGE = page;
    process.env.DEMO_THEME = theme;
    await build({ configFile: resolve(here, "vite.config.ts"), logLevel: "warn" });
    const name = theme === "chiaro" ? `${page}-chiaro.html` : `${page}.html`;
    if (theme === "chiaro") renameSync(resolve(here, `../dist-demo/${page}.html`), resolve(here, `../dist-demo/${name}`));
    console.log(`dist-demo/${name}`);
  }
}
