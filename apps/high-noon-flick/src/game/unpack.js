// 圧縮したモデル（.glbz）を、ふつうの glb に戻す。詰める側は tools/pack.mjs。
// 中身は gzip。数値は「丸めて整数にする → 前の頂点との差にする → バイトの桁ごとに並べ替える」の順で詰めてある。
const T = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

/** gzip を展開したあとの並び（Uint8Array）→ glb の ArrayBuffer */
export function decode(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset), hl = dv.getUint32(0, true), jl = dv.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + hl))), json = u8.subarray(8 + hl, 8 + hl + jl);
  const jp = (jl + 3) & ~3, out = new ArrayBuffer(28 + jp + head.bin), o8 = new Uint8Array(out), od = new DataView(out), base = 28 + jp;
  od.setUint32(0, 0x46546C67, true); od.setUint32(4, 2, true); od.setUint32(8, out.byteLength, true);
  od.setUint32(12, jp, true); od.setUint32(16, 0x4E4F534A, true); o8.fill(32, 20, 20 + jp); o8.set(json, 20);
  od.setUint32(20 + jp, head.bin, true); od.setUint32(24 + jp, 0x004E4942, true);
  let p = 8 + hl + jl;
  for (const [kind, off, n, c, planes, type, q] of head.parts) {
    if (kind === 'raw') { o8.set(u8.subarray(p, p + n), base + off); p += n; continue; }
    // 桁ごとの並びから整数に戻す
    const N = n * c, v = new Int32Array(N);
    for (let k = 0; k < c; k++) for (let b = 0; b < planes; b++) { const s = b * 8; for (let i = 0, j = k; i < n; i++, j += c) v[j] |= u8[p++] << s; }
    for (let j = 0; j < N; j++) { const z = v[j]; v[j] = ((z >>> 1) ^ -(z & 1)) + (j >= c ? v[j - c] : 0); }
    if (kind === 'int') { new T[type](out, base + off, N).set(v); continue; }
    const f = new Float32Array(out, base + off, kind === 'oct' ? n * 3 : N);
    if (kind === 'grid') for (let j = 0; j < N; j++) f[j] = v[j] / q;
    else if (kind === 'sqrt') for (let j = 0; j < N; j++) f[j] = (v[j] / q) ** 2;
    else if (kind === 'unit') for (let j = 0; j < N; j += c) { let s = 0; for (let k = 0; k < c; k++) s += v[j + k]; for (let k = 0; k < c; k++) f[j + k] = s ? v[j + k] / s : 0; }
    else if (kind === 'oct') for (let i = 0; i < n; i++) {
      let x = v[i * 2] / q, y = v[i * 2 + 1] / q; const z = 1 - Math.abs(x) - Math.abs(y), t = Math.max(-z, 0);
      x += x >= 0 ? -t : t; y += y >= 0 ? -t : t; const l = Math.hypot(x, y, z);
      f[i * 3] = x / l; f[i * 3 + 1] = y / l; f[i * 3 + 2] = z / l;
    }
  }
  return out;
}

export async function fetchModel(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return decode(new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
}
