// Pure tone synthesis. Each tone is one short seamless loop: playback repeats it
// and the WAV download stitches copies of it, so long sessions stay cheap.
(function (root) {
  const SAMPLE_RATE = 44100;
  const MAX_LOOP_SECONDS = 100;
  const CARRIER_HZ = 220;
  // Below this a pure sine is inaudible or barely audible on phone and laptop
  // speakers, so the frequency pulses a carrier instead (isochronic).
  const PULSE_BELOW_HZ = 60;
  const PEAK = 0.5;
  // A square wave sounds much louder than a sine at the same peak.
  const SQUARE_PEAK = 0.3;
  const FADE_SECONDS = 2;

  function describe(hz, shape = "sine") {
    return hz < PULSE_BELOW_HZ
      ? `${CARRIER_HZ} Hz ${shape} carrier pulsing ${hz} times a second`
      : `${hz} Hz ${shape} wave`;
  }

  // Square wave with smoothed steps (polyBLEP), so aliasing does not add
  // audible tones that were never asked for.
  function square(phase, step) {
    const blep = (p) => {
      if (p < step) return -((p / step - 1) ** 2);
      if (p > 1 - step) return ((p - 1) / step + 1) ** 2;
      return 0;
    };
    const p = phase % 1;
    return (p < 0.5 ? 1 : -1) + blep(p) - blep((p + 0.5) % 1);
  }

  // Shortest whole number of seconds holding a whole number of cycles. Covers
  // two decimal places; finer values repeat with a tiny seam every 100 s.
  function loopSeconds(hz) {
    for (let k = 1; k < MAX_LOOP_SECONDS; k++) {
      if (Math.abs(hz * k - Math.round(hz * k)) < 1e-6) return k;
    }
    return MAX_LOOP_SECONDS;
  }

  function synth(hz, seconds = loopSeconds(hz), rate = SAMPLE_RATE, shape = "sine") {
    const out = new Float32Array(Math.round(seconds * rate));
    const pulsed = hz < PULSE_BELOW_HZ;
    const squared = shape === "square";
    const pitch = pulsed ? CARRIER_HZ : hz;
    const peak = squared ? SQUARE_PEAK : PEAK;
    for (let i = 0; i < out.length; i++) {
      const t = i / rate;
      const wave = squared ? square(pitch * t, pitch / rate) : Math.sin(2 * Math.PI * pitch * t);
      let pulse = 1;
      // Square pulses switch on and off (with short ramps to avoid clicks);
      // sine pulses swell and fade.
      if (pulsed && squared) pulse = Math.min(1, Math.max(0, 0.5 + 4 * Math.sin(2 * Math.PI * hz * t)));
      else if (pulsed) pulse = 0.5 - 0.5 * Math.cos(2 * Math.PI * hz * t);
      out[i] = peak * pulse * wave;
    }
    return out;
  }

  // Left ear hears the carrier, right ear the carrier plus the beat frequency.
  // The beat only arises with headphones, one tone per ear.
  function binaural(beat, seconds = loopSeconds(beat), rate = SAMPLE_RATE) {
    return [synth(CARRIER_HZ, seconds, rate), synth(CARRIER_HZ + beat, seconds, rate)];
  }

  // Several layers ({ hz, beat, shape }) as one loop, scaled so their sum stays
  // within PEAK. Stereo if any layer is a binaural beat.
  function mix(layers, rate = SAMPLE_RATE) {
    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    const seconds = layers.reduce((s, l) => (s * loopSeconds(l.hz)) / gcd(s, loopSeconds(l.hz)), 1);
    const voices = layers.map((l) =>
      l.beat ? binaural(l.hz, seconds, rate) : [synth(l.hz, seconds, rate, l.shape)]);
    const out = voices.some((v) => v.length === 2) ? 2 : 1;
    const scale = 1 / layers.length;
    return Array.from({ length: out }, (_, c) => {
      const sum = new Float32Array(voices[0][0].length);
      for (const voice of voices) {
        const channel = voice[c] ?? voice[0];
        for (let i = 0; i < sum.length; i++) sum[i] += channel[i] * scale;
      }
      return sum;
    });
  }

  // A 16-bit PCM WAV of the looped channels, faded in and out, as a list of
  // buffers for a Blob. The unfaded middle reuses one buffer.
  function wav(channels, seconds, rate = SAMPLE_RATE) {
    const count = channels.length;
    const loop = channels[0].length;
    const total = Math.round(seconds * rate);
    const fade = Math.min(FADE_SECONDS * rate, total / 2);
    const size = total * count * 2;

    const header = new DataView(new ArrayBuffer(44));
    const text = (at, s) => [...s].forEach((c, i) => header.setUint8(at + i, c.charCodeAt(0)));
    text(0, "RIFF");
    header.setUint32(4, 36 + size, true);
    text(8, "WAVEfmt ");
    header.setUint32(16, 16, true);
    header.setUint16(20, 1, true);
    header.setUint16(22, count, true);
    header.setUint32(24, rate, true);
    header.setUint32(28, rate * count * 2, true);
    header.setUint16(32, count * 2, true);
    header.setUint16(34, 16, true);
    text(36, "data");
    header.setUint32(40, size, true);

    const pcm = (start, length) => {
      const out = new Int16Array(length * count);
      for (let i = 0; i < length; i++) {
        const at = start + i;
        const edge = Math.min(1, at / fade, (total - 1 - at) / fade);
        for (let c = 0; c < count; c++) out[i * count + c] = Math.round(channels[c][at % loop] * edge * 32767);
      }
      return out.buffer;
    };

    const parts = [header.buffer];
    let middle;
    for (let start = 0; start < total; start += loop) {
      const length = Math.min(loop, total - start);
      const unfaded = length === loop && start >= fade && start + length <= total - fade;
      parts.push(unfaded ? (middle ??= pcm(start, length)) : pcm(start, length));
    }
    return parts;
  }

  const api = { SAMPLE_RATE, FADE_SECONDS, PEAK, CARRIER_HZ, describe, loopSeconds, synth, binaural, mix, wav };
  if (typeof module !== "undefined") module.exports = api;
  else root.Tones = api;
})(this);
