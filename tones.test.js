const test = require("node:test");
const assert = require("node:assert");
const { synth, binaural, wav, loopSeconds, mix, PEAK } = require("./tones.js");
const { countdown, isLive, savings } = require("./store.js");

const crossings = (a) => a.reduce((n, v, i) => n + (i > 0 && a[i - 1] < 0 && v >= 0), 0);
const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);

// Decode the Blob parts that wav() returns.
const decode = (parts) => {
  const bytes = Buffer.concat(parts.map((p) => Buffer.from(p)));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  return { view, length: bytes.length, at: (i) => view.getInt16(44 + i * 2, true) };
};

test("audible tone has the requested pitch and level", () => {
  const a = synth(450, 10, 8000);
  assert.ok(Math.abs(crossings(a) - 4500) <= 2);
  assert.ok(a.every((v) => Math.abs(v) <= PEAK));
});

test("loops hold whole cycles, so repeating them leaves no seam", () => {
  assert.strictEqual(loopSeconds(450), 1);
  assert.strictEqual(loopSeconds(7.83), 100);
  for (const hz of [2, 7.83, 450.5]) {
    const k = loopSeconds(hz);
    const twice = synth(hz, k * 2, 8000);
    const once = synth(hz, k, 8000);
    assert.ok(once.every((v, i) => Math.abs(v - twice[i + once.length]) < 1e-4), `${hz} Hz`);
  }
});

test("sub-60 Hz pulses a carrier at that rate", () => {
  const a = synth(2, 10, 8000);
  const at = (seconds) => rms(a.subarray(seconds * 8000 - 200, seconds * 8000 + 200));
  assert.ok(at(5) < 0.05, "silent at pulse trough");
  assert.ok(at(5.25) > 0.3, "loud at pulse crest");
});

test("wav lasts the whole session, fades at the ends and matches its header", () => {
  const loop = [synth(100, 1, 8000)];
  const { view, length, at } = decode(wav(loop, 20 * 60, 8000));
  const total = 20 * 60 * 8000;
  assert.strictEqual(length, 44 + total * 2);
  assert.strictEqual(view.getUint32(24, true), 8000);
  assert.strictEqual(view.getUint32(40, true), total * 2);
  assert.strictEqual(at(0), 0);
  assert.strictEqual(Math.abs(at(total - 1)), 0);
  assert.strictEqual(at(600 * 8000 + 20), Math.round(loop[0][20] * 32767));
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
  const { view, at } = decode(wav([left, right], 10, 8000));
  assert.strictEqual(view.getUint16(22, true), 2);
  assert.strictEqual(view.getUint32(40, true), left.length * 4);
  assert.strictEqual(at(30001 * 2 + 1), Math.round(right[30001] * 32767));
});

test("a mix stays within peak, is stereo only with a beat, and loops all layers", () => {
  const stereo = mix([{ hz: 6, beat: true }, { hz: 7.83 }], 800);
  assert.strictEqual(stereo.length, 2);
  assert.strictEqual(stereo[0].length, 100 * 800);
  assert.ok(stereo[1].every((v) => Math.abs(v) <= PEAK));
  assert.strictEqual(mix([{ hz: 100 }, { hz: 200 }], 8000).length, 1);
});

test("countdown ends for good and savings need packs really on sale", () => {
  const end = "2027-01-02T00:00:00Z";
  assert.strictEqual(countdown(end, Date.parse("2027-01-01T00:00:00Z")), "1d 00h 00m 00s");
  assert.strictEqual(countdown(end, Date.parse(end) + 1), null);
  const packs = [{ price: 9.99, link: "a", live: true }, { price: 12.99, link: "b", live: true }];
  assert.strictEqual(savings(packs, 19.99), 2.99);
  assert.strictEqual(savings([{ price: 9.99, link: "" }], 5), 0);
});

test("products.json holds playable mixes", () => {
  const products = require("./products.json");
  for (const { name, layers } of [...products.packs, products.membership].flatMap((p) => p.mixes)) {
    assert.ok(layers.length && layers.every((l) => l.hz >= 1 && l.hz <= 10000), name);
  }
});

test("a product sells only with a link and a switch that is on or due", () => {
  const due = "2027-01-15T00:00:00-05:00";
  assert.ok(!isLive({ link: "", live: true }));
  assert.ok(!isLive({ link: "a", live: false }));
  assert.ok(isLive({ link: "a", live: true }));
  assert.ok(!isLive({ link: "a", live: due }, Date.parse(due) - 1));
  assert.ok(isLive({ link: "a", live: due }, Date.parse(due)));
});
