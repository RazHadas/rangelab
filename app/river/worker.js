// Web Worker: solves one river subgame with Noam Brown's MIT river solver compiled to WebAssembly
// (river_solver.js / .wasm, github.com/noambrown/poker_solver at 6a10442; LICENSE.txt). Full-hand mode, #12.
// In:  {id, config: {board, pot, stack, bet_sizes, include_all_in, max_raises, players: [{hands, weights} x2]}, iters}
// Out: {id, players: [{hands, profile}], ms} or {id, error}
import factory from "./river_solver.js";
self.onmessage = async e => {
  const { id, config, iters } = e.data;
  try {
    const t0 = performance.now();
    let log = "";
    const mod = await factory({ print: s => { log += s + "\n"; }, printErr: s => { log += s + "\n"; } });
    mod.FS.writeFile("/cfg.json", JSON.stringify(config));
    mod.callMain(["--config", "/cfg.json", "--algo", "dcfr", "--iters", String(iters || 150), "--eval-interval", String(iters || 150), "--dump-strategy", "/out.json"]);
    const out = JSON.parse(new TextDecoder().decode(mod.FS.readFile("/out.json")));
    const exp = (log.match(/Exploitability \(% of pot\):\s*([\d.]+)%/) || [])[1];
    self.postMessage({ id, players: out.players.map(p => ({ hands: p.hands, profile: p.profile })), exploit: exp ? +exp : null, ms: performance.now() - t0 });
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};
