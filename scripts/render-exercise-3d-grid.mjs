// Visual review of the 3D exercise figures: every movement, at its start and effort poses, in one
// grid rendered by Edge headless (SwiftShader WebGL). Writes PNG pages to the folder given (default .next/qa).
// Usage: node scripts/render-exercise-3d-grid.mjs [outDir] [--only key1,key2] [--pose a|b|both]
import http from "node:http";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import ts from "typescript";

const root = process.cwd();
const outDir = path.resolve(process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : ".next/qa");
const onlyArg = process.argv.indexOf("--only"), only = onlyArg > 0 ? process.argv[onlyArg + 1].split(",") : null;
const poseArg = process.argv.indexOf("--pose"), poses = poseArg > 0 ? process.argv[poseArg + 1] : "both";
const edge = process.env.QA_EDGE_PATH || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

// The engine, transpiled to browser modules.
const modules = {};
for (const name of ["solve", "library", "scene"]) {
  const source = await readFile(path.join(root, "src/lib/exercises/motion", `${name}.ts`), "utf8");
  modules[`/motion/${name}.js`] = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
    .replace(/from "\.\/(\w+)"/g, 'from "./$1.js"');
}
// The scene exposes a still renderer; the page also needs the pose phase for the start picture.
const page = `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#0b0b10;color:#ededf2;font:12px system-ui}main{display:grid;grid-template-columns:repeat(4,320px);gap:6px;padding:6px}figure{margin:0;background:radial-gradient(80% 70% at 50% 35%,#1f1c40,#0d0d15);border-radius:10px;overflow:hidden}figure img{display:block;width:320px;height:240px}figcaption{padding:4px 8px}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<main id="grid"></main>
<script type="module">
import { MOTIONS } from "/motion/library.js";
import { renderStill } from "/motion/scene.js";
const only = ${JSON.stringify(only)}, poses = ${JSON.stringify(poses)};
const keys = Object.keys(MOTIONS).filter((k) => !only || only.includes(k));
for (const key of keys) {
  for (const [label, p] of [["A", 0], ["B", 1]]) {
    if (poses !== "both" && poses.toUpperCase() !== label) continue;
    const motion = MOTIONS[key], pose = p === 0 ? { ...motion, B: motion.A } : { ...motion, A: motion.B };
    const fig = document.createElement("figure");
    fig.innerHTML = '<img alt=""><figcaption></figcaption>';
    fig.querySelector("img").src = renderStill(key + label, pose);
    fig.querySelector("figcaption").textContent = key.replace("strength-", "") + " · " + label;
    document.getElementById("grid").append(fig);
    await new Promise((r) => setTimeout(r, 0));
  }
}
document.body.dataset.done = String(document.querySelectorAll("figure").length);
</script>`;

const types = { ".js": "text/javascript", ".html": "text/html" };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/") { res.setHeader("Content-Type", "text/html"); res.end(page); return; }
  if (modules[url.pathname]) { res.setHeader("Content-Type", "text/javascript"); res.end(modules[url.pathname]); return; }
  if (url.pathname.startsWith("/three/")) {
    const file = path.join(root, "node_modules", url.pathname.slice(1));
    if (existsSync(file)) { res.setHeader("Content-Type", types[path.extname(file)] || "application/octet-stream"); res.end(await readFile(file)); return; }
  }
  res.writeHead(404); res.end();
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port, debug = 9000 + Math.floor(Math.random() * 500);
const profile = await mkdtemp(path.join(os.tmpdir(), "edge-grid-"));
const browser = spawn(edge, ["--headless=new", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-first-run", `--remote-debugging-port=${debug}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 60 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).find((t) => t.type === "page"); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const pending = new Map(), errors = [];
ws.addEventListener("message", (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d.result); pending.delete(d.id); }
  if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1310, height: 1000, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: `http://127.0.0.1:${port}/` });
let done = 0;
for (let i = 0; i < 240 && !done; i++) { await sleep(500); done = Number((await send("Runtime.evaluate", { expression: "document.body?.dataset.done || 0", returnByValue: true })).result.value); }
await mkdir(outDir, { recursive: true });
const height = (await send("Runtime.evaluate", { expression: "document.body.scrollHeight", returnByValue: true })).result.value;
const files = [];
for (let y = 0, n = 1; y < height; y += 1000, n++) {
  const { data } = await send("Page.captureScreenshot", { format: "png", clip: { x: 0, y, width: 1310, height: Math.min(1000, height - y), scale: 1 }, captureBeyondViewport: true });
  const file = path.join(outDir, `exercise-3d-grid-${n}.png`); await writeFile(file, Buffer.from(data, "base64")); files.push(file);
}
console.log(JSON.stringify({ figures: done, files, errors }, null, 1));
ws.close(); browser.kill(); server.close();
