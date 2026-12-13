const test = require("node:test");
const assert = require("node:assert");
const { synth, binaural, wav, PEAK } = require("./tones.js");

const crossings = (a) => a.reduce((n, v, i) => n + (i > 0 && a[i - 1] < 0 && v >= 0), 0);
const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);

test("audible tone has the requested pitch, level and silent edges", () => {
  const a = synth(450, 10, 8000);
  assert.ok(Math.abs(crossings(a) - 4500) <= 2);
  assert.ok(a.every((v) => Math.abs(v) <= PEAK));
  assert.strictEqual(Math.abs(a[0]), 0);
  assert.strictEqual(Math.abs(a.at(-1)), 0);
});

test("sub-60 Hz pulses a carrier at that rate", () => {
  const a = synth(2, 10, 8000);
  const at = (seconds) => rms(a.subarray(seconds * 8000 - 200, seconds * 8000 + 200));
  assert.ok(at(5) < 0.05, "silent at pulse trough");
  assert.ok(at(5.25) > 0.3, "loud at pulse crest");
});

test("wav header matches the data", () => {
  const view = new DataView(wav([synth(100, 1, 8000)], 8000));
  assert.strictEqual(view.byteLength, 44 + 16000);
  assert.strictEqual(view.getUint32(24, true), 8000);
  assert.strictEqual(view.getUint32(40, true), 16000);
});

test("square tone has the requested pitch and stays within peak", () => {
  const a = synth(727, 10, 44100, "square");
  assert.ok(Math.abs(crossings(a) - 7270) <= 2);
  assert.ok(a.every((v) => Math.abs(v) <= PEAK));
  assert.ok(rms(a) > 0.25, "flat tops, not a sine");
});

test("sub-60 Hz square tone switches fully on and off", () => {
  const a = synth(20, 10, 8000, "square");
  const at = (seconds) => rms(a.subarray(seconds * 8000 - 20, seconds * 8000 + 20));
  assert.ok(at(5.0125) > 0.25, "on");
  assert.ok(at(5.0375) < 0.01, "off");
});

test("binaural ears differ by the beat frequency and stay separate in the wav", () => {
  const [left, right] = binaural(10, 10, 8000);
  assert.ok(Math.abs(crossings(right) - crossings(left) - 100) <= 2);
  const view = new DataView(wav([left, right], 8000));
  assert.strictEqual(view.getUint16(22, true), 2);
  assert.strictEqual(view.getUint32(40, true), left.length * 4);
  assert.strictEqual(view.getInt16(44 + 30001 * 4 + 2, true), Math.round(right[30001] * 32767));
});
