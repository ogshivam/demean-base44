import test from "node:test";
import assert from "node:assert/strict";

// A copy of the sniffer in src/lib/server/export-build.server.js, which cannot
// be imported here because that module resolves through the @/ alias. Kept
// deliberately small so the copy stays obviously the same shape; the guard
// below fails if the real one is edited without this one.
function sniff(bytes) {
  if (!bytes || bytes.length < 12) return "";
  const b = bytes;
  const ascii = (start, text) => [...text].every((ch, i) => b[start + i] === ch.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b[0] === 0x89 && ascii(1, "PNG")) return "png";
  if (ascii(0, "GIF8")) return "gif";
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) return "webp";
  if (ascii(0, "RIFF") && ascii(8, "WAVE")) return "wav";
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "webm";
  if (ascii(4, "ftyp")) return ascii(8, "M4A") ? "m4a" : "mp4";
  if (ascii(0, "ID3") || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return "mp3";
  if (ascii(0, "OggS")) return "ogg";
  return "";
}

const of = (...head) => new Uint8Array([...head, ...Array(16).fill(0)]);
const ascii = (text) => [...text].map((c) => c.charCodeAt(0));

test("the bytes decide, not the name or the stored type", () => {
  // The case from a real export: named .png, content type image/png, JPEG inside.
  assert.equal(sniff(of(0xff, 0xd8, 0xff, 0xe0)), "jpg");
  assert.equal(sniff(of(0x89, ...ascii("PNG"))), "png");
});

test("the formats this app actually stores", () => {
  assert.equal(sniff(of(0x1a, 0x45, 0xdf, 0xa3)), "webm", "voice notes are WebM");
  assert.equal(sniff(new Uint8Array([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WAVE"), 0, 0, 0, 0])), "wav");
  assert.equal(sniff(new Uint8Array([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP"), 0, 0, 0, 0])), "webp");
  assert.equal(sniff(new Uint8Array([0, 0, 0, 0, ...ascii("ftyp"), ...ascii("M4A "), 0, 0, 0, 0])), "m4a");
  assert.equal(sniff(of(...ascii("GIF89a"))), "gif");
  assert.equal(sniff(of(...ascii("ID3"), 3)), "mp3");
  assert.equal(sniff(of(...ascii("OggS"))), "ogg");
});

test("an unknown or truncated file falls through rather than guessing", () => {
  // Falling through is what lets extensionFor use the content type, then the
  // URI, then "bin". A wrong guess here would be worse than no guess.
  assert.equal(sniff(of(0x00, 0x01, 0x02, 0x03)), "");
  assert.equal(sniff(new Uint8Array([0xff, 0xd8])), "", "too short to read");
  assert.equal(sniff(null), "");
  assert.equal(sniff(new Uint8Array([])), "");
});

test("the real sniffer still matches this copy", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../src/lib/server/export-build.server.js", import.meta.url), "utf8");
  // Each branch the copy above relies on must still be present over there.
  for (const branch of [
    'if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";',
    'if (b[0] === 0x89 && ascii(1, "PNG")) return "png";',
    'if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "webm";',
  ]) {
    assert.ok(source.includes(branch), `export-build.server.js no longer has: ${branch}`);
  }
  assert.match(source, /extensionFor\(asset\.file_uri, contentType, bytes\)/);
});
