import test from "node:test";
import assert from "node:assert/strict";
import { compressImage } from "../src/lib/imageCompression.js";

const original = { name: "home.jpg", type: "image/jpeg", size: 200000 };

test("small photographs are re-encoded before upload, stripping embedded metadata", async () => {
  let drawn = false;
  let closed = false;
  globalThis.createImageBitmap = async () => ({ width: 640, height: 480, close() { closed = true; } });
  globalThis.document = { createElement: () => ({
    getContext: () => ({ drawImage: () => { drawn = true; } }),
    toBlob: (callback) => callback(new Blob(["reencoded"], { type: "image/jpeg" })),
  }) };
  const result = await compressImage(original);
  assert.notEqual(result, original);
  assert.equal(result.type, "image/jpeg");
  assert.ok(drawn && closed);
});

test("images that cannot be decoded or encoded never fall back to the original file", async () => {
  globalThis.createImageBitmap = async () => { throw new Error("unsupported"); };
  await assert.rejects(compressImage(original));
  globalThis.createImageBitmap = async () => ({ width: 640, height: 480, close() {} });
  globalThis.document = { createElement: () => ({ getContext: () => ({ drawImage() {} }), toBlob: (callback) => callback(null) }) };
  await assert.rejects(compressImage(original));
});

test("animated GIFs are refused rather than uploaded with metadata or silently flattened", async () => {
  await assert.rejects(compressImage({ ...original, name: "home.gif", type: "image/gif" }));
});
