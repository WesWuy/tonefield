const PRESETS = [
  { name: "Clear Sight", purpose: "Quiet reflection", hz: 852, basis: "Solfeggio tradition" },
  { name: "Low Tide", purpose: "Winding down", hz: 2, basis: "Delta range" },
  { name: "Bright Line", purpose: "Settling into work", hz: 40, basis: "Gamma range" },
  { name: "Ground Wire", purpose: "Coming back to the room", hz: 7.83, basis: "Schumann resonance" },
  { name: "Turn of Page", purpose: "Starting something new", hz: 450, basis: "Original pick" },
];

// Numbers that circulate in Rife-device frequency lists. Keep them free of
// ailment names: no tone here treats anything.
const rifePreset = (hz) => ({
  name: `Rife ${hz}`,
  purpose: "Historical list entry",
  hz,
  basis: "Rife frequency lists",
  shape: "square",
});
const RIFE = [20, 465, 727, 787, 880].map(rifePreset);

// One band at a time: two beats in the same ears blur each other.
const BANDS = [
  ["Delta", 2, "Associated with deep sleep"],
  ["Theta", 6, "Associated with drowsiness and daydreaming"],
  ["Alpha", 10, "Associated with relaxed wakefulness"],
  ["Beta", 20, "Associated with active thinking"],
  ["Gamma", 40, "Associated with intense concentration"],
].map(([name, hz, purpose]) => ({ name, hz, purpose, beat: true }));

const $ = (id) => document.getElementById(id);
let context, gain, frame;
const playing = new Map(); // play button -> voice
let startedAt = 0; // context times at which the whole session starts and ends
let endsAt = 0;

const sessionSeconds = () => $("minutes").value * 60;
const mmss = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

function card(preset) {
  const item = $("card").content.firstElementChild.cloneNode(true);
  if (preset.layers) item.querySelector(".hz").textContent = `${preset.layers.length} layers`;
  else item.querySelector(".hz b").textContent = preset.hz;
  item.querySelector("h2").textContent = preset.name;
  item.querySelector(".purpose").textContent = preset.purpose ?? "Member mix";
  item.querySelector(".basis").textContent = preset.layers
    ? preset.layers.map((l) => `${l.hz} Hz${l.beat ? " binaural" : ""}`).join(" + ")
    : preset.beat
    ? `Left ear ${Tones.CARRIER_HZ} Hz · right ear ${Tones.CARRIER_HZ + preset.hz} Hz`
    : `${preset.basis} · ${Tones.describe(preset.hz)}`;
  const play = item.querySelector(".play");
  play.setAttribute("aria-label", `Play ${preset.name}`);
  wire(item, preset, play);
  return item;
}

// A Rife entry is a toggle that adds its tone to the mix or takes it out.
function chip(preset) {
  const item = $("chip").content.firstElementChild.cloneNode(true);
  const toggle = item.querySelector(".toggle");
  dress(toggle, preset);
  wire(item, preset, toggle);
  return item;
}

function dress(toggle, preset) {
  toggle.textContent = `${preset.hz} Hz`;
  toggle.setAttribute("aria-pressed", "false");
}

// The long list has toggles only; five Download buttons are plenty.
function numberToggle(hz) {
  const item = document.createElement("li");
  const toggle = item.appendChild(document.createElement("button"));
  toggle.type = "button";
  toggle.className = "toggle";
  const preset = rifePreset(hz);
  dress(toggle, preset);
  listen(preset, toggle);
  return item;
}

function listen(preset, button) {
  button.addEventListener("click", () => (playing.has(button) ? stop(button) : start(preset, button)));
}

function wire(item, preset, button) {
  listen(preset, button);
  const save = item.querySelector(".save");
  save.setAttribute("aria-label", `Download ${preset.name} as WAV`);
  save.addEventListener("click", () => download(preset));
}

// Toggles keep their label and show state; Play buttons swap their text.
function mark(button, name, on) {
  if (button.hasAttribute("aria-pressed")) return button.setAttribute("aria-pressed", String(on));
  button.textContent = on ? "Stop" : "Play";
  button.setAttribute("aria-label", `${button.textContent} ${name}`);
}

// Each tone peaks at Tones.PEAK, so turn the mix down once the sum could clip.
function level() {
  return $("volume").value * Math.min(1, 1 / (Tones.PEAK * playing.size || 1));
}

function update() {
  gain?.gain.setTargetAtTime(level(), context.currentTime, 0.05);
  const names = [...playing.values()].map((v) => (v.hz ? `${v.name} · ${v.hz} Hz` : v.name));
  $("now").textContent = names.join(" + ") || "Nothing playing";
  $("stop-all").hidden = playing.size < 2;
  document.body.classList.toggle("playing", playing.size > 0);
  cancelAnimationFrame(frame);
  tick();
}

function stop(button) {
  const voice = playing.get(button);
  if (!voice) return;
  voice.source.onended = null;
  voice.source.stop();
  playing.delete(button);
  mark(button, voice.name, false);
  update();
}

const stopAll = () => [...playing.keys()].forEach(stop);

async function start(preset, button) {
  context ??= new AudioContext();
  await context.resume();
  if (playing.has(button)) return; // double click while resume() was pending
  if (preset.beat) [...playing].forEach(([other, voice]) => voice.beat && stop(other));
  if (!gain) {
    gain = context.createGain();
    gain.connect(context.destination);
    gain.gain.value = $("volume").value;
  }
  // The first tone opens the session; later ones join it and end with it.
  const channels = render(preset);
  const buffer = context.createBuffer(channels.length, channels[0].length, Tones.SAMPLE_RATE);
  channels.forEach((samples, i) => buffer.copyToChannel(samples, i));
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const now = context.currentTime;
  if (!playing.size) {
    startedAt = now;
    endsAt = now + sessionSeconds();
  }
  const envelope = context.createGain();
  envelope.gain.value = 0;
  source.connect(envelope).connect(gain);
  source.onended = () => stop(button);
  source.start();
  const voice = { source, envelope, name: preset.name, hz: preset.hz, beat: preset.beat };
  schedule(voice);
  playing.set(button, voice);
  mark(button, preset.name, true);
  update();
}

// Fade a voice in from wherever it is now and out at the end of the session.
// Safe to call again when the session length changes.
function schedule({ source, envelope }) {
  const now = context.currentTime;
  const fade = Math.min(Tones.FADE_SECONDS, (endsAt - now) / 2);
  const level = envelope.gain.value;
  envelope.gain.cancelScheduledValues(now);
  envelope.gain.setValueAtTime(level, now);
  envelope.gain.linearRampToValueAtTime(1, now + fade);
  envelope.gain.setValueAtTime(1, endsAt - fade);
  envelope.gain.linearRampToValueAtTime(0, endsAt);
  source.stop(endsAt);
}

// A new length counts from the session start. If that much has already
// passed, the session fades out now.
function resize() {
  if (playing.size) {
    endsAt = Math.max(startedAt + sessionSeconds(), context.currentTime + Tones.FADE_SECONDS);
    playing.forEach(schedule);
  }
  cancelAnimationFrame(frame);
  tick();
}

function tick() {
  const total = sessionSeconds();
  const left = playing.size ? Math.max(0, endsAt - context.currentTime) : total;
  $("clock").textContent = mmss(Math.ceil(left));
  $("progress").max = total;
  $("progress").value = total - left;
  if (playing.size) frame = requestAnimationFrame(tick);
}

// Channels for a preset: two where there is a binaural beat, one otherwise.
const render = (preset) =>
  preset.layers
    ? Tones.mix(preset.layers)
    : preset.beat
    ? Tones.binaural(preset.hz)
    : [Tones.synth(preset.hz, Tones.loopSeconds(preset.hz), Tones.SAMPLE_RATE, preset.shape)];

function download(preset) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(Tones.wav(render(preset), sessionSeconds()), { type: "audio/wav" }));
  const what = preset.layers
    ? preset.name.toLowerCase().replace(/\W+/g, "-")
    : `${preset.beat ? "binaural-" : ""}${preset.hz}hz${preset.shape ? `-${preset.shape}` : ""}`;
  link.download = `tonefield-${what}-${$("minutes").value}min.wav`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

$("presets").append(...PRESETS.map(card));
$("bands").append(...BANDS.map(card));
$("rife").append(...RIFE.map(chip));
$("rife-all").append(...RIFE_ALL.map(numberToggle));
$("rife-count").textContent = RIFE_ALL.length;
$("rife-find").addEventListener("input", (e) => {
  const wanted = e.target.value.trim();
  RIFE_ALL.forEach((hz, i) => ($("rife-all").children[i].hidden = !String(hz).startsWith(wanted)));
});
$("volume").addEventListener("input", update);
for (let m = 1; m <= 20; m++) $("minutes").add(new Option(`${m} min`, m, m === 5, m === 5));
$("minutes").addEventListener("change", resize);
$("stop-all").addEventListener("click", stopAll);
$("custom").addEventListener("submit", (e) => {
  e.preventDefault();
  const hz = Number($("custom-hz").value);
  const preset = { name: "Your tone", purpose: "Picked by you", hz, basis: "Custom" };
  const old = $("custom-slot").querySelector(".play");
  if (old) stop(old);
  $("custom-slot").replaceChildren(card(preset));
  $("custom-slot").querySelector(".play").click();
});
