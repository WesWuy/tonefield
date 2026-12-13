# Tonefield

Layer tones, binaural beats and your own frequencies for sessions of 1 to 20 minutes, generated live in your browser. Each tone can also be saved as a WAV file.

Open `index.html` in a browser. There is no build step and there are no dependencies.

## Products

The storefront reads `products.json`. No code change is needed to add a pack or edit a price.

- **Add a pack:** add an entry to `packs` with `name`, `outcome`, `price`, `link` and `mixes`. A mix is a list of `layers`: `{ "hz": 450 }`, `{ "hz": 6, "beat": true }` (binaural) or `{ "hz": 727, "shape": "square" }`.
- **Sell something:** create the product on Payhip and paste its URL into `link`. An empty link shows "Coming soon".
- **Build the files to upload:** `node tools/build-pack.js ../tonefield-products 10` writes every pack's mixes as 10-minute WAVs. Keep that folder out of this repository.
- **Launch price:** `launch.endsAt` is one fixed date. Raise the price on Payhip yourself when it passes.
- **Membership unlock:** enable license keys on the Payhip product and put its product secret key in `membership.licenseSecret`.
- **Quotes, email, analytics, FAQ:** fill `testimonials` (`quote`, `name`, `likes`; real ones only), `email.action`, `analytics.goatcounter` and the empty `faq` answers. Empty values stay hidden.

The page must be served over HTTP for the storefront to load (`python -m http.server`). Opened as a file, only the free engine shows.

The unlock is an honour system. This is a public static site, so member mixes and the license secret are readable by anyone who looks. Do not put paid files in this repository.

## Tests

Run the tests with Node:

```
node --test
```

These are sounds for listening, not medical treatment. No tone here is proven to change sleep, focus or health.
