// Writes every pack mix as a WAV for upload to Payhip.
// Usage: node tools/build-pack.js <output folder> [minutes]
const fs = require("node:fs");
const path = require("node:path");
const Tones = require("../tones.js");
const { packs } = require("../products.json");

const [out, minutes = "10"] = process.argv.slice(2);
if (!out || !(Number(minutes) > 0)) {
  console.error("Usage: node tools/build-pack.js <output folder> [minutes]");
  process.exit(1);
}
const slug = (s) => s.toLowerCase().replace(/\W+/g, "-");
for (const pack of packs) {
  const folder = path.join(out, slug(pack.name));
  fs.mkdirSync(folder, { recursive: true });
  for (const mix of pack.mixes) {
    const file = path.join(folder, `${slug(mix.name)}-${minutes}min.wav`);
    const parts = Tones.wav(Tones.mix(mix.layers), minutes * 60);
    fs.writeFileSync(file, Buffer.concat(parts.map((p) => Buffer.from(p))));
    console.log(file);
  }
}
