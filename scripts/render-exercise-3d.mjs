// Draws the 3D exercise demonstrations with Edge headless, straight from the source files.
//   node scripts/render-exercise-3d.mjs --pictures [--only key,key]
//     the pictures of the sheets and lists (public/images/exercises/3d/<key>.webp and <key>-s.webp); raise PICTURES in catalog.ts after a change
//   node scripts/render-exercise-3d.mjs --review <folder> [--only key,key] [--views trois,profil] [--at 0,1] [--columns 4]
//     contact sheets to check the poses, one line of text per picture (reach errors, wrists)
import http from "node:http";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";
import ts from "typescript";

const root = process.cwd(), option = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const review = option("review", null), only = option("only", null)?.split(","), W = review ? 380 : 640, H = review ? 330 : 480;
const views = option("views", "trois,profil").split(","), places = option("at", "0,1").split(",").map(Number), columns = Number(option("columns", 4));
const edge = process.env.QA_EDGE_PATH || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

const page = `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#101017}canvas{display:block;width:${W}px;height:${H}px}</style><canvas id="c"></canvas>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">
import { createExerciseScene, loadBody } from "/lib/exercises/motion/scene.js";
import { DEMONSTRATED } from "/lib/exercises/motion/catalog.js";
try { const scene = createExerciseScene(document.getElementById("c"), await loadBody(), { reduced: true, bottom: ${review ? 6 : 0} }); window.scene = scene; window.keys = DEMONSTRATED; } catch (error) { window.failed = String(error.stack); }
let shown = "";
window.take = (key, p, view, zoom) => {
  if (shown !== key) { scene.show(key); shown = key; }
  scene.draw(p, 1); scene.look(view, true);
  const { camera, controls } = scene; camera.position.sub(controls.target).multiplyScalar(zoom).add(controls.target); controls.update(); scene.render();
  const J = scene.pose(); return { url: document.getElementById("c").toDataURL("image/png"), miss: +J.miss.toFixed(3), wrist: Math.round(J.wrist), turn: Math.round(J.turn.L) };
};
</script>`;
const compile = async (name) => ts.transpileModule(await readFile(path.join(root, "src/lib", `${name}.ts`), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText.replace(/from "\.\/([\w-]+)"/g, 'from "./$1.js"').replace(/from "@\/lib\/([\w/-]+)"/g, 'from "/lib/$1.js"');
const server = http.createServer(async (request, response) => {
  const { pathname } = new URL(request.url, "http://x"), send = (type, body) => { response.setHeader("Content-Type", type); response.end(body); };
  if (pathname === "/") return send("text/html", page);
  const own = pathname.match(/^\/lib\/([\w/-]+)\.js$/); if (own) return send("text/javascript", await compile(own[1]));
  const file = pathname.startsWith("/three/") ? path.join(root, "node_modules", pathname) : path.join(root, "public", pathname);
  if (existsSync(file)) return send(file.endsWith(".js") ? "text/javascript" : "application/octet-stream", await readFile(file));
  response.writeHead(404); response.end();
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const debug = 9000 + Math.floor(Math.random() * 900), profile = await mkdtemp(path.join(os.tmpdir(), "edge-3d-"));
const browser = spawn(edge, ["--headless=new", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-first-run", `--remote-debugging-port=${debug}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
let target;
for (let i = 0; i < 80 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).find((t) => t.type === "page"); } catch { /* starting */ } }
const socket = new WebSocket(target.webSocketDebuggerUrl); await new Promise((done) => socket.addEventListener("open", done));
let id = 0; const waiting = new Map();
socket.addEventListener("message", ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) { waiting.get(m.id)?.(m.result); waiting.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") console.error(m.params.exceptionDetails.exception?.description);
  if (m.method === "Runtime.consoleAPICalled" && /error|warn/.test(m.params.type)) console.error(m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 900));
});
const send = (method, params = {}) => new Promise((done) => { waiting.set(++id, done); socket.send(JSON.stringify({ id, method, params })); });
const run = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
const backdrop = (w, h) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><radialGradient id="g" cx=".5" cy=".42" r=".72"><stop offset="0" stop-color="#2a2a40"/><stop offset=".62" stop-color="#17171f"/><stop offset="1" stop-color="#101017"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
try {
  await send("Runtime.enable"); await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false }); await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/` });
  for (let i = 0; i < 150 && !(await run("!!(window.scene || window.failed)")); i++) await sleep(200);
  const failed = await run("window.failed || ''"); if (failed) throw new Error(failed);
  const keys = (await run("window.keys")).filter((k) => !only || only.includes(k.replace("strength-", "")) || only.includes(k)), take = async (key, p, view, zoom) => { const shot = await run(`take(${JSON.stringify(key)}, ${p}, ${JSON.stringify(view)}, ${zoom})`); return { ...shot, image: Buffer.from(shot.url.split(",")[1], "base64") }; };
  if (review) {
    await mkdir(review, { recursive: true });
    const shots = [];
    for (const key of keys) for (const p of places) for (const view of views) { const { image, miss, wrist, turn } = await take(key, p, view, 1); shots.push({ image, text: `${key.replace("strength-", "")} · ${p} · ${view} · écart ${miss} · poignet ${wrist}° · rotation ${turn}°` }); }
    const per = columns * 4;
    for (let n = 0; n * per < shots.length; n++) {
      const list = shots.slice(n * per, (n + 1) * per), h = Math.ceil(list.length / columns) * (H + 18);
      const layers = list.flatMap(({ image, text }, i) => { const left = (i % columns) * W, top = Math.floor(i / columns) * (H + 18); return [{ input: image, left, top }, { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="18"><text x="6" y="13" font-family="Arial" font-size="11" fill="#fff">${text}</text></svg>`), left, top: top + H }]; });
      const file = path.join(review, `poses-${n + 1}.png`); await sharp({ create: { width: W * columns, height: h, channels: 3, background: "#1b1b27" } }).composite(layers).png().toFile(file); console.log(file);
    }
  } else {
    const folder = path.join(root, "public/images/exercises/3d"); await mkdir(folder, { recursive: true }); let bytes = 0;
    for (const key of keys) {
      const { image } = await take(key, option("at", null) ? places[0] : .8, "trois", .9), file = await sharp(backdrop(W, H)).composite([{ input: image }]).webp({ quality: 82 }).toBuffer();
      const square = await sharp(file).extract({ left: (W - H) / 2, top: 0, width: H, height: H }).resize(192, 192).webp({ quality: 78 }).toBuffer();
      bytes += file.length + square.length; await writeFile(path.join(folder, `${key}.webp`), file); await writeFile(path.join(folder, `${key}-s.webp`), square);
    }
    console.log(`${keys.length} pictures, ${Math.round(bytes / 1024)} KB`);
  }
} finally { socket.close(); browser.kill(); server.close(); }
process.exit(0);
