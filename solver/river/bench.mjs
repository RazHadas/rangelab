// Runs the WebAssembly river solver on each config in this folder and prints time + exploitability.
// Usage: node bench.mjs <dir with river_solver.js/.wasm> <iters> <config.json ...>
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
const [dir, iters, ...configs] = process.argv.slice(2);
const factory = (await import(new URL(`file:///${dir.replace(/\\/g, "/")}/river_solver.js`).href)).default;
for (const cfg of configs) {
  let out = "";
  const mod = await factory({ print: s => { out += s + "\n"; }, printErr: s => { out += s + "\n"; } });
  mod.FS.writeFile("/cfg.json", readFileSync(cfg));
  const t0 = performance.now();
  mod.callMain(["--config", "/cfg.json", "--algo", "dcfr", "--iters", iters, "--eval-interval", iters, "--dump-strategy", "/out.json"]);
  const ms = performance.now() - t0;
  const size = mod.FS.readFile("/out.json").length;
  const exp = (out.match(/Exploitability \(% of pot\):\s*([\d.]+)%/) || [])[1];
  console.log(`${basename(cfg).padEnd(20)} wasm ${(ms / 1000).toFixed(2)} s  exploitability ${exp}% of pot  strategy ${Math.round(size / 1024)} KB`);
}
