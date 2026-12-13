// Pure tone synthesis. Playback and WAV download both use these samples.
(function (root) {
  const SAMPLE_RATE = 44100;
  const SECONDS = 60;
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

  function synth(hz, seconds = SECONDS, rate = SAMPLE_RATE, shape = "sine") {
    const out = new Float32Array(Math.round(seconds * rate));
    const fade = Math.min(FADE_SECONDS, seconds / 2) * rate;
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
      const edge = Math.min(1, i / fade, (out.length - 1 - i) / fade);
      out[i] = peak * edge * pulse * wave;
    }
    return out;
  }

  // Left ear hears the carrier, right ear the carrier plus the beat frequency.
  // The beat only arises with headphones, one tone per ear.
  function binaural(beat, seconds = SECONDS, rate = SAMPLE_RATE) {
    return [synth(CARRIER_HZ, seconds, rate), synth(CARRIER_HZ + beat, seconds, rate)];
  }

  // 16-bit PCM WAV from equal-length channels.
  function wav(channels, rate = SAMPLE_RATE) {
    const block = channels.length * 2;
    const size = channels[0].length * block;
    const view = new DataView(new ArrayBuffer(44 + size));
    const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
    text(0, "RIFF");
    view.setUint32(4, 36 + size, true);
    text(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels.length, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * block, true);
    view.setUint16(32, block, true);
    view.setUint16(34, 16, true);
    text(36, "data");
    view.setUint32(40, size, true);
    channels.forEach((samples, c) =>
      samples.forEach((s, i) => view.setInt16(44 + i * block + c * 2, Math.round(s * 32767), true)));
    return view.buffer;
  }

  const api = { SAMPLE_RATE, SECONDS, PEAK, describe, synth, binaural, wav, CARRIER_HZ };
  if (typeof module !== "undefined") module.exports = api;
  else root.Tones = api;
})(this);
