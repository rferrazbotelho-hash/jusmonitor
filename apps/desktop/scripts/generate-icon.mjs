import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateSync } from "node:zlib";

/**
 * Gera build/icon.png (256x256) e build/icon.ico (PNG-in-ICO 256x256 compatível com Windows 10/11 e NSIS)
 * sem depender de ferramentas nativas externas.
 */
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function generatePng256() {
  const size = 256;
  const raw = Buffer.alloc((size * 4 + 1) * size);

  const setPixel = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = y * (size * 4 + 1) + 1 + x * 4;
    raw[idx] = r;
    raw[idx + 1] = g;
    raw[idx + 2] = b;
    raw[idx + 3] = a;
  };

  const radius = 44;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter none
    for (let x = 0; x < size; x++) {
      // Fundo arredondado navy (#0f172a) com borda sutil (#1e293b)
      const dx = Math.max(radius - x, 0, x - (size - 1 - radius));
      const dy = Math.max(radius - y, 0, y - (size - 1 - radius));
      const dist = Math.hypot(dx, dy);
      if (dist <= radius) {
        const isBorder = dist > radius - 6;
        if (isBorder) {
          setPixel(x, y, 56, 189, 248, 255); // sky-400 accent border
        } else {
          setPixel(x, y, 15, 23, 42, 255); // slate-900
        }
      } else {
        setPixel(x, y, 0, 0, 0, 0);
      }
    }
  }

  // Desenha Balança da Justiça estilizada (branco + azul celeste)
  const fillRect = (x0, y0, x1, y1, r, g, b) => {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) setPixel(x, y, r, g, b, 255);
    }
  };

  // Pilar central
  fillRect(121, 52, 134, 194, 255, 255, 255);
  // Base da balança
  fillRect(72, 186, 184, 202, 255, 255, 255);
  // Barra horizontal superior
  fillRect(62, 74, 194, 86, 255, 255, 255);
  // Coroa superior
  fillRect(114, 44, 141, 58, 56, 189, 248);

  // Prato esquerdo (triângulo + bandeja)
  for (let row = 0; row < 48; row++) {
    const y = 86 + row;
    const spread = Math.floor((row / 48) * 28);
    fillRect(76 - spread, y, 79 - spread, y, 226, 232, 240);
    fillRect(76 + spread, y, 79 + spread, y, 226, 232, 240);
  }
  fillRect(46, 134, 108, 146, 56, 189, 248);

  // Prato direito
  for (let row = 0; row < 48; row++) {
    const y = 86 + row;
    const spread = Math.floor((row / 48) * 28);
    fillRect(178 - spread, y, 181 - spread, y, 226, 232, 240);
    fillRect(178 + spread, y, 181 + spread, y, 226, 232, 240);
  }
  fillRect(148, 134, 210, 146, 56, 189, 248);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function wrapPngAsIco(pngBuf) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(1, 4); // 1 image

  const dir = Buffer.alloc(16);
  dir[0] = 0; // 0 means 256px
  dir[1] = 0; // 0 means 256px
  dir[2] = 0;
  dir[3] = 0;
  dir.writeUInt16LE(1, 4); // color planes
  dir.writeUInt16LE(32, 6); // bits per pixel
  dir.writeUInt32LE(pngBuf.length, 8);
  dir.writeUInt32LE(22, 12); // offset = 6 + 16

  return Buffer.concat([header, dir, pngBuf]);
}

const outDir = resolve(process.cwd(), "build");
mkdirSync(outDir, { recursive: true });
const png = generatePng256();
const ico = wrapPngAsIco(png);
writeFileSync(resolve(outDir, "icon.png"), png);
writeFileSync(resolve(outDir, "icon.ico"), ico);
console.log(`Ícones gerados com sucesso em ${outDir} (PNG: ${png.length}B, ICO: ${ico.length}B)`);
