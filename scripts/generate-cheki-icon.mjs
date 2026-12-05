/**
 * A안 체키 브랜드 아이콘 생성기 — app/icon.png · app/favicon.ico · app/apple-icon.png
 *
 * 심볼은 lib/cheki/brand.ts 가 엔진에서 뽑은 실제 픽셀을 쓴다 (화면의 ChekiLogo 와 같은 원본).
 * 생성된 파일은 저장소에 커밋하므로 보통은 다시 돌릴 일이 없고, 로고 픽셀이 바뀔 때만 실행한다.
 *
 *   node scripts/generate-cheki-icon.mjs
 */
import { deflateSync } from "node:zlib";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);

/** tests/load-module.mjs 와 같은 방식 — TS 모듈을 CommonJS 로 즉석 변환해 읽는다 */
function loadTs(relativePath, cache = new Map()) {
  const filename = path.resolve(root, relativePath);
  if (cache.has(filename)) return cache.get(filename).exports;
  const loaded = { exports: {} };
  cache.set(filename, loaded);
  const code = ts.transpileModule(readFileSync(filename, "utf8"), {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const localRequire = (specifier) => {
    if (specifier.startsWith("@/") || specifier.startsWith(".")) {
      const resolved = specifier.startsWith("@/")
        ? path.resolve(root, specifier.slice(2))
        : path.resolve(path.dirname(filename), specifier);
      return loadTs(`${resolved}.ts`, cache);
    }
    return require(specifier);
  };
  new Function("require", "module", "exports", code)(localRequire, loaded, loaded.exports);
  return loaded.exports;
}

const { chekiMark, CHEKI_BRAND, CHEKI_MARK_RADIUS, CHEKI_MARK_VIEW } = loadTs("lib/cheki/brand.ts");

const mark = chekiMark();

const hexToRgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/**
 * 뱃지 한 장을 RGBA 로 그린다.
 * - 캐릭터는 정수배(픽셀 1개 = s×s 실제 픽셀)로만 확대해 도트가 뭉개지지 않는다.
 * - 모서리는 픽셀당 4×4 서브샘플로 부드럽게 깎는다.
 */
function renderBadge(size, { square = false } = {}) {
  const data = new Uint8ClampedArray(size * size * 4);
  const cobalt = hexToRgb(CHEKI_BRAND.cobalt);
  const radius = square ? 0 : (CHEKI_MARK_RADIUS / CHEKI_MARK_VIEW) * size;
  const SS = 4;

  const insideRounded = (x, y) => {
    if (radius <= 0) return true;
    const cx = Math.min(Math.max(x, radius), size - radius);
    const cy = Math.min(Math.max(y, radius), size - radius);
    return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let hits = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          if (insideRounded(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS)) hits++;
        }
      }
      if (!hits) continue;
      const i = (y * size + x) * 4;
      data[i] = cobalt[0];
      data[i + 1] = cobalt[1];
      data[i + 2] = cobalt[2];
      data[i + 3] = Math.round((hits / (SS * SS)) * 255);
    }
  }

  const scale = Math.max(1, Math.round(size / CHEKI_MARK_VIEW));
  const drawW = mark.width * scale;
  const drawH = mark.height * scale;
  const originX = Math.round((size - drawW) / 2);
  // 끝이 뾰족해 시선이 아래로 쏠리므로 위 여백을 남기는 쪽이 균형이 맞다
  const originY = Math.max(0, Math.min(size - drawH, Math.round((size - drawH) * 0.3)));

  for (const run of mark.runs) {
    const [r, g, b] = hexToRgb(run.color);
    const x0 = originX + run.x * scale;
    const y0 = originY + run.y * scale;
    for (let dy = 0; dy < scale; dy++) {
      for (let dx = 0; dx < run.width * scale; dx++) {
        const x = x0 + dx;
        const y = y0 + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const i = (y * size + x) * 4;
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    }
  }

  return data;
}

/* ───────── PNG · ICO 인코더 (의존성 없이) ───────── */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/** PNG 를 담는 ICO 컨테이너 (Vista 이후 표준) */
function encodeIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  let offset = 6 + entries.length * 16;
  const dir = [];
  for (const { size, png } of entries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    dir.push(entry);
  }
  return Buffer.concat([header, ...dir, ...entries.map((entry) => entry.png)]);
}

/* ───────── 쓰기 ───────── */

mkdirSync(path.resolve(root, "app"), { recursive: true });
const outputs = [
  { file: "app/icon.png", size: 512, square: false },
  { file: "app/apple-icon.png", size: 180, square: true },
];
for (const { file, size, square } of outputs) {
  writeFileSync(path.resolve(root, file), encodePng(size, renderBadge(size, { square })));
  console.log(`wrote ${file} (${size}×${size})`);
}

writeFileSync(
  path.resolve(root, "app/favicon.ico"),
  encodeIco([32, 48].map((size) => ({ size, png: encodePng(size, renderBadge(size)) }))),
);
console.log("wrote app/favicon.ico (32 · 48)");
