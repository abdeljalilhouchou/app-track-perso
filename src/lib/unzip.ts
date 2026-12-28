/** Opens a gzipped file in the browser; older phones get a small library for it. */
export async function unzip(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  if (typeof DecompressionStream === "function") return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  return (await import("three/addons/libs/fflate.module.js")).gunzipSync(bytes);
}
