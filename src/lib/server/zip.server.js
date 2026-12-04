/**
 * A minimal ZIP writer: no dependency, no compression.
 *
 * Every file Demean exports is already compressed (JPEG, WebP, WebM, M4A) or is
 * plain text, so storing rather than deflating keeps the code small and the
 * bytes identical to what was stored. Nothing here touches the network.
 */

const TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index += 1) {
    crc = TABLE[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function concat(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  parts.forEach((part) => {
    out.set(part, offset);
    offset += part.length;
  });
  return out;
}

const encoder = new TextEncoder();
// 1980-01-01, the earliest date a ZIP can express. Fixed so the same input
// always produces the same bytes.
const DOS_DATE = 0x0021;

export function createZip() {
  const entries = [];
  const chunks = [];
  let offset = 0;

  return {
    add(name, input) {
      const data = typeof input === "string" ? encoder.encode(input) : new Uint8Array(input);
      const nameBytes = encoder.encode(name);
      const crc = crc32(data);

      const local = new Uint8Array(30 + nameBytes.length);
      const view = new DataView(local.buffer);
      view.setUint32(0, 0x04034b50, true);
      view.setUint16(4, 20, true);
      view.setUint16(6, 0x0800, true); // names are UTF-8
      view.setUint16(8, 0, true); // stored, not deflated
      view.setUint16(10, 0, true);
      view.setUint16(12, DOS_DATE, true);
      view.setUint32(14, crc, true);
      view.setUint32(18, data.length, true);
      view.setUint32(22, data.length, true);
      view.setUint16(26, nameBytes.length, true);
      view.setUint16(28, 0, true);
      local.set(nameBytes, 30);

      chunks.push(local, data);
      entries.push({ nameBytes, crc, size: data.length, offset });
      offset += local.length + data.length;
      return this;
    },

    get count() {
      return entries.length;
    },

    finish() {
      const directoryStart = offset;
      const directory = entries.map((entry) => {
        const record = new Uint8Array(46 + entry.nameBytes.length);
        const view = new DataView(record.buffer);
        view.setUint32(0, 0x02014b50, true);
        view.setUint16(4, 20, true);
        view.setUint16(6, 20, true);
        view.setUint16(8, 0x0800, true);
        view.setUint16(10, 0, true);
        view.setUint16(12, 0, true);
        view.setUint16(14, DOS_DATE, true);
        view.setUint32(16, entry.crc, true);
        view.setUint32(20, entry.size, true);
        view.setUint32(24, entry.size, true);
        view.setUint16(28, entry.nameBytes.length, true);
        view.setUint32(42, entry.offset, true);
        record.set(entry.nameBytes, 46);
        return record;
      });
      const directorySize = directory.reduce((sum, record) => sum + record.length, 0);

      const end = new Uint8Array(22);
      const view = new DataView(end.buffer);
      view.setUint32(0, 0x06054b50, true);
      view.setUint16(8, entries.length, true);
      view.setUint16(10, entries.length, true);
      view.setUint32(12, directorySize, true);
      view.setUint32(16, directoryStart, true);

      return concat([...chunks, ...directory, end]);
    },
  };
}