# Tonefield

Layer tones, binaural beats and your own frequencies for sessions of 1 to 20 minutes, generated live in your browser. Each tone can also be saved as a WAV file.

Open `index.html` in a browser. There is no build step and there are no dependencies.

## Products

The storefront reads `products.json`. No code change is needed to add a pack, edit a price or go live.

- **Add a pack:** add an entry to `packs` with `name`, `outcome`, `price`, `link`, `live`, `download` and `mixes`. A mix is a list of `layers`: `{ "hz": 450 }`, `{ "hz": 6, "beat": true }` (binaural) or `{ "hz": 727, "shape": "square" }`.
- **Go live:** a product sells only when it has a `link` and `live` is `true` or a date that has passed. To schedule, use a full timestamp with time zone: `"live": "2027-01-15T00:00:00-05:00"`. Modules follow the course's `live` and need their own `link`.
- **Downloads:** `"download": true` puts the acknowledgment checkbox in front of the buy link.
- **Wording:** button labels and the checkbox text are in `copy`. Policy text is in `policies`; replace each `[PLACEHOLDER: ...]`.
- **Launch price:** `launch.endsAt` is one fixed date, shown only while the bundle is live. It must be later than the bundle's go-live date, or the launch price is never offered. Raise the price on Payhip yourself when it passes.
- **Quotes, email, analytics, FAQ:** fill `testimonials` (`quote`, `name`, `likes`; real ones only), `email.action`, `analytics.goatcounter` and the empty `faq` answers. Until `email.action` is set, the signup form is disabled, so "Notify me" collects nothing.
- **Build the files to upload:** `node tools/build-pack.js ../tonefield-products 10` writes every pack's mixes as 10-minute WAVs. Keep that folder out of this repository.

`products.json` is fetched fresh on every visit, so changes show as soon as Pages has built (about half a minute in testing). Scripts and styles can stay cached for up to 10 minutes.

The page must be served over HTTP for the storefront to load (`python -m http.server`). Opened as a file, only the free engine shows.

## Payhip

No test purchase has been made yet. From Payhip's documentation:

| Question | Answer |
|---|---|
| Is a license key issued per sale? | Yes for digital products, with "Generate unique license keys for each sale" turned on. |
| Do membership products issue keys? | Not documented. |
| Is a key disabled on refund? | Yes, automatically ([License Keys](https://help.payhip.com/article/317-software-license-keys-new)). |
| Is a key disabled on subscription cancellation? | Not documented. Payhip does say the member loses access to content hosted on Payhip. |

The site already rechecks a saved key with Payhip on every page load and locks again if Payhip says it is disabled. If Payhip is unreachable, a previously accepted key stays unlocked. There is no browser-side way to ask whether a subscription is still active.

**Do not commit a product secret key.** Payhip says public applications should not expose it and offers another integration on request (contact@payhip.com). With the secret, anyone holding a refunded key could enable it again.

### Test purchase checklist

1. Create a Payhip account and connect a payment method.
2. Create one low-priced digital product with license keys on, and one membership at a low price.
3. Ask contact@payhip.com for the integration for public, browser-only apps, and whether memberships issue keys and disable them on cancellation.
4. Buy both yourself. Confirm the key arrives by email.
5. Test the unlock locally with the secret in an uncommitted `products.json`.
6. Refund the product and cancel the membership. After each, verify the key again and record `enabled` here.
7. Send the product page links for every pack, the bundle, bump, course, modules and membership.

The unlock is an honour system. This is a public static site, so member mixes are readable by anyone who looks. Do not put paid files in this repository.

## Tests

Run the tests with Node:

```
node --test
```

These are sounds for listening, not medical treatment. No tone here is proven to change sleep, focus or health.
