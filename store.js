// Storefront, driven entirely by products.json. Anything without a real value
// there (link, quote, address) stays hidden or reads "Coming soon".
(function (root) {
  const dollars = (n) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

  // The deadline is one fixed date for everyone, so it cannot reset per visitor.
  function countdown(endsAt, now = Date.now()) {
    const left = Math.floor((Date.parse(endsAt) - now) / 1000);
    if (!(left > 0)) return null;
    const pad = (n) => String(n).padStart(2, "0");
    return `${Math.floor(left / 86400)}d ${pad(Math.floor(left / 3600) % 24)}h ${pad(Math.floor(left / 60) % 60)}m ${pad(left % 60)}s`;
  }

  // Purchasable needs a link and a switch: live is true, or a date that has come.
  function isLive({ link, live }, now = Date.now()) {
    return Boolean(link) && (live === true || (typeof live === "string" && Date.parse(live) <= now));
  }

  // Savings count only against packs that are really on sale at those prices.
  function savings(packs, price) {
    if (!packs.length || !packs.every((p) => isLive(p))) return 0;
    const separately = packs.reduce((sum, p) => sum + p.price, 0);
    return Math.max(0, Math.round((separately - price) * 100) / 100);
  }

  const api = { dollars, countdown, isLive, savings };
  if (typeof module !== "undefined") {
    module.exports = api;
    return;
  }
  root.Store = api;

  const $ = (id) => document.getElementById(id);
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  let copy = {};
  const link = (href, label, className) => {
    const a = el("a", label, className);
    a.href = href;
    return a;
  };

  // The buy control for a product: a link when live, otherwise a disabled
  // button with a way to hear about it. Downloads need an acknowledgment first.
  function buy(product, label) {
    const box = el("div", "", "buy-box");
    if (!isLive(product)) {
      const soon = el("button", copy.soon, "buy");
      soon.type = "button";
      soon.disabled = true;
      box.append(soon, link("#signup", copy.notify, "notify"));
      return box;
    }
    const go = link(product.link, label, "buy");
    if (product.download) {
      const agree = el("input");
      agree.type = "checkbox";
      const gate = () => {
        if (agree.checked) go.href = product.link;
        else go.removeAttribute("href");
        go.setAttribute("aria-disabled", String(!agree.checked));
      };
      agree.addEventListener("change", gate);
      gate();
      const wrap = el("label", "", "agree");
      wrap.append(agree, ` ${copy.acknowledge}`);
      box.append(wrap);
    }
    box.append(go);
    return box;
  }
  const stored = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const store = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Private browsing may refuse; the page works without memory.
    }
  };

  function offer(product, price, extra = []) {
    const item = el("li", "", "card");
    item.append(
      el("h3", product.name),
      el("p", product.outcome, "purpose"),
      el("p", (product.mixes ?? []).map((m) => m.name).join(" · "), "basis"),
      el("p", price, "price"),
      ...extra,
      buy(product, copy.buy),
    );
    return item;
  }

  function packs({ packs, bundle, launch }) {
    $("packs").append(...packs.map((p) => offer(p, dollars(p.price))));

    const extra = [];
    const note = el("p", "", "deal");
    const clock = el("p", "", "countdown");
    extra.push(note, clock);
    const card = offer(bundle, "", extra);
    card.classList.add("featured");
    const price = card.querySelector(".price");
    const tick = () => {
      const left = bundle.launchPrice && isLive(bundle) ? countdown(launch.endsAt) : null;
      const now = left ? bundle.launchPrice : bundle.price;
      const saved = savings(packs, now);
      price.textContent = dollars(now);
      note.textContent = saved ? `Save ${dollars(saved)} against buying the packs separately` : "";
      clock.textContent = left ? `Launch price ends in ${left}. Then ${dollars(bundle.price)}.` : "";
      if (left) setTimeout(tick, 1000);
    };
    tick();
    if (bundle.bump && isLive(bundle.bump)) {
      card.append(
        el("p", `Add the ${bundle.bump.name} for ${dollars(bundle.bump.price)}:`, "bump"),
        buy(bundle.bump, copy.bumpBuy),
      );
    }
    $("packs").append(card);
  }

  function course({ course }) {
    $("course-name").textContent = course.name;
    $("course-outcome").textContent = `${course.outcome}. ${dollars(course.modulePrice)} a module or ${dollars(course.price)} for all nine.`;
    $("course-buy").append(buy(course, copy.courseBuy));
    const done = new Set(stored("tonefield-done", []));
    const badges = () => {
      const earned = course.badges.filter((_, i) => [0, 1, 2].every((j) => done.has(i * 3 + j)));
      $("badges").textContent = earned.length ? `Badges: ${earned.join(", ")}` : "Complete three modules to earn a badge.";
    };
    $("modules").append(
      ...course.modules.map((module, i) => {
        const item = el("li");
        const label = el("label");
        const box = el("input");
        box.type = "checkbox";
        box.checked = done.has(i);
        box.addEventListener("change", () => {
          box.checked ? done.add(i) : done.delete(i);
          store("tonefield-done", [...done]);
          badges();
        });
        label.append(box, ` ${module.name}`);
        item.append(label);
        // Modules share the course switch. Until then the button above speaks for all.
        const product = { link: module.link, live: course.live, download: course.download };
        if (isLive(product)) item.append(buy(product, copy.moduleBuy));
        return item;
      }),
    );
    badges();
  }

  // Payhip license keys, checked straight from the browser. This is an honour
  // lock: a static site cannot stop someone who reads its source.
  async function verify(secret, key) {
    const url = `https://payhip.com/api/v2/license/verify?license_key=${encodeURIComponent(key)}`;
    const response = await fetch(url, { headers: { "product-secret-key": secret } });
    if (!response.ok && response.status >= 500) throw new Error("Payhip is unavailable");
    const body = await response.json().catch(() => ({}));
    return body.data?.enabled === true;
  }

  function room({ membership }) {
    $("room-name").textContent = membership.name;
    $("room-outcome").textContent = `${membership.outcome}. ${dollars(membership.foundingPrice ?? membership.price)} a month.`;
    $("room-buy").append(buy(membership, copy.join));
    if (!membership.licenseSecret) return;
    $("license").hidden = false;

    let open = false;
    const unlock = () => {
      if (open) return;
      open = true;
      $("minutes").add(new Option("30 min", 30));
      $("room-mixes").append(...membership.mixes.map(card));
      $("license").hidden = true;
      $("license-status").textContent = "Unlocked. 30-minute sessions are now in the session length list.";
    };
    const check = async (key, remembered) => {
      try {
        if (await verify(membership.licenseSecret, key)) {
          store("tonefield-license", key);
          unlock();
        } else {
          store("tonefield-license", null);
          $("license-status").textContent = "That code is not active.";
        }
      } catch {
        // Offline: trust a code that was accepted before.
        if (remembered) unlock();
        else $("license-status").textContent = "Could not reach Payhip. Try again.";
      }
    };
    $("license").addEventListener("submit", (e) => {
      e.preventDefault();
      check($("license-key").value.trim(), false);
    });
    const saved = stored("tonefield-license", null);
    if (saved) check(saved, true);
  }

  function extras({ testimonials, email, analytics, faq, policies }) {
    $("policies").append(
      ...policies.map((policy) => {
        const item = el("section");
        item.id = policy.id;
        item.append(el("h3", policy.title), el("p", policy.text, "note"));
        return item;
      }),
    );
    // Only real quotes from real listeners belong in products.json.
    if (testimonials.length) {
      $("proof").hidden = false;
      let i = 0;
      const show = () => {
        const t = testimonials[i++ % testimonials.length];
        $("quote").textContent = `“${t.quote}”`;
        $("quote-by").textContent = `${t.name}${t.likes ? ` · ♥ ${t.likes}` : ""}`;
      };
      show();
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) setInterval(show, 7000);
    }
    $("signup-offer").textContent = email.offer;
    if (email.action) $("signup-form").action = email.action;
    else {
      for (const control of $("signup-form").elements) control.disabled = true;
      $("signup-closed").textContent = copy.signupClosed;
    }
    if (analytics.goatcounter) {
      const script = el("script");
      script.async = true;
      script.src = "https://gc.zgo.at/count.js";
      script.dataset.goatcounter = analytics.goatcounter;
      document.body.append(script);
      $("notice").hidden = Boolean(stored("tonefield-notice", false));
      $("notice").querySelector("button").addEventListener("click", () => {
        store("tonefield-notice", true);
        $("notice").hidden = true;
      });
    }
    $("faq").append(
      ...faq.filter((f) => f.a).map((f) => {
        const item = el("details");
        item.append(el("summary", f.q), el("p", f.a));
        return item;
      }),
    );
  }

  if (stored("tonefield-visited", false)) $("welcome").hidden = false;
  store("tonefield-visited", true);

  // A fresh query each visit: GitHub Pages lets browsers and its CDN keep
  // files for ten minutes, and prices must not lag.
  fetch(`products.json?v=${Date.now()}`)
    .then((response) => response.json())
    .then((config) => {
      copy = config.copy;
      for (const section of [packs, course, room, extras]) section(config);
      document.body.classList.add("store-ready");
    })
    // Opened as a local file, or a typo in the JSON: the free engine still works.
    .catch((error) => console.warn("Storefront unavailable:", error.message));
})(this);
