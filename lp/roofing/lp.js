/* Roofing LP: three-step estimate form (#form01), sent through GomesLeads (Web3Forms + lead webhook), then redirected to thank-you/ */
(() => {
  const form = document.getElementById("form01");
  if (!form) return;

  const steps = [...form.querySelectorAll(".step")];
  const segs = [...form.querySelectorAll(".progress__seg")];
  const status = form.querySelector("[data-step-status]");
  const fail = form.querySelector("[data-fail]");
  const submit = form.querySelector("[data-submit]");
  let current = 0;

  const rules = {
    zip_code: (v) => /^\d{5}$/.test(v),
    service: (v) => v !== "",
    first_name: (v) => v.length > 0,
    last_name: (v) => v.length > 0,
    phone: (v) => v.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "").length === 10,
    email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v),
    address: (v) => v.length > 3,
  };

  const check = (input) => {
    const ok = (rules[input.name] || (() => true))(input.value.trim());
    input.closest(".field").classList.toggle("is-invalid", !ok);
    input.setAttribute("aria-invalid", String(!ok));
    return ok;
  };

  // the service is picked with buttons that fill a hidden input, so focus goes to the first visible control
  const firstControl = (el) => el.querySelector("input:not([type=hidden]), select, .choice");

  const validStep = (i) => {
    const inputs = [...steps[i].querySelectorAll("input, select")];
    const bad = inputs.filter((el) => !check(el));
    if (bad.length) (bad[0].type === "hidden" ? firstControl(bad[0].closest(".field")) : bad[0]).focus();
    return bad.length === 0;
  };

  const show = (i, dir = 1) => {
    steps[current].hidden = true;
    steps[current].classList.remove("is-active", "is-back");
    current = i;
    const step = steps[current];
    step.hidden = false;
    step.classList.add("is-active");
    step.classList.toggle("is-back", dir < 0);
    segs.forEach((s, n) => s.classList.toggle("is-on", n <= current));
    status.textContent = `Step ${current + 1} of ${steps.length}`;
    firstControl(step).focus({ preventScroll: true });
  };

  form.addEventListener("click", (e) => {
    if (e.target.closest("[data-next]") && validStep(current)) show(current + 1, 1);
    if (e.target.closest("[data-back]")) show(current - 1, -1);

    // step 2: one tap picks the service and moves straight to the contact step
    const choice = e.target.closest("[data-service]");
    if (choice) {
      form.service.value = choice.dataset.service;
      form.querySelectorAll("[data-service]").forEach((b) => b.setAttribute("aria-pressed", String(b === choice)));
      check(form.service);
      const at = current;
      setTimeout(() => { if (current === at) show(current + 1, 1); }, 220);
    }
  });

  // Enter on steps 1 and 2 advances instead of submitting the whole form
  form.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && current < steps.length - 1 && e.target.matches("input")) {
      e.preventDefault();
      if (validStep(current)) show(current + 1, 1);
    }
  });

  // re-check a field as soon as the visitor fixes it
  form.addEventListener("input", (e) => {
    const field = e.target.closest(".field");
    if (field && field.classList.contains("is-invalid")) check(e.target);
  });
  form.addEventListener("change", (e) => { if (e.target.matches("select")) check(e.target); });

  form.zip_code.addEventListener("input", (e) => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 5); });

  // US phone mask: (774) 381-4481, a leading country code 1 is dropped
  const maskPhone = (v) => {
    let d = v.replace(/\D/g, "");
    if (d.length > 10 && d[0] === "1") d = d.slice(1);
    d = d.slice(0, 10);
    if (d.length < 4) return d.length ? `(${d}` : "";
    if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
    return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  };
  form.phone.addEventListener("input", (e) => {
    const el = e.target;
    // let backspace remove the mask characters instead of fighting the cursor
    if (e.inputType === "deleteContentBackward" && /[)\s-]$/.test(el.value)) return;
    el.value = maskPhone(el.value);
  });

  const thankYouUrl = () => {
    const base = location.href.split(/[?#]/)[0].replace(/index\.html$/, "");
    return new URL("thank-you/", base.endsWith("/") ? base : base + "/").href;
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (current < steps.length - 1) { if (validStep(current)) show(current + 1, 1); return; }
    if (!validStep(current)) return;

    // bots are dropped quietly, never sent to thank-you/ (it fires the Ads conversion)
    const spam = window.GomesAntispam ? GomesAntispam.verdict(form) : (form.botcheck.checked ? "bot" : "");
    fail.hidden = true;
    if (spam === "bot") return;
    if (spam) { console.warn("[GomesLeads] Blocked by antispam:", spam); fail.hidden = false; return; }

    submit.disabled = true;
    submit.classList.add("is-sending");

    const data = Object.fromEntries(new FormData(form));
    if (window.GomesAntispam) GomesAntispam.clean(data);
    data.name = `${data.first_name} ${data.last_name}`.trim();
    data.page = location.href;

    try {
      await GomesLeads.send(form, data);
      if (window.GomesAntispam) GomesAntispam.sent();
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ event: "lead_submit", form_id: GomesLeads.FORM_ID, service: data.service });
      // a short pause lets the Meta Lead and the GTM tags leave before the page changes
      setTimeout(() => { location.href = thankYouUrl(); }, 400);
    } catch (err) {
      fail.hidden = false;
      submit.disabled = false;
      submit.classList.remove("is-sending");
    }
  });

  // every "estimate" CTA lands on the form and puts the cursor in the active step
  document.querySelectorAll("[data-to-form]").forEach((a) => {
    a.addEventListener("click", () => {
      setTimeout(() => firstControl(steps[current]).focus({ preventScroll: true }), 450);
    });
  });
})();

/* Hero background slideshow of finished roofs: crossfades every 5s; arrows, dots and a pause button.
   Autoplay stops for reduced motion, the pause button, focus on the controls or a hidden tab. */
(() => {
  const root = document.querySelector("[data-shots]");
  if (!root) return;
  const slides = [...root.querySelector("[data-shots-track]").children];
  const bar = root.querySelector(".shots__bar");
  const dotsBox = root.querySelector("[data-shots-dots]");
  const pauseBtn = root.querySelector("[data-shots-pause]");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let index = 0, timer = 0, paused = false;

  const dots = slides.map((_, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "shots__dot";
    b.setAttribute("aria-label", `Photo ${i + 1} of ${slides.length}`);
    b.addEventListener("click", () => go(i));
    dotsBox.append(b);
    return b;
  });

  function go(i) {
    index = (i + slides.length) % slides.length;
    slides.forEach((s, n) => {
      s.classList.toggle("is-on", n === index);
      s.setAttribute("aria-hidden", String(n !== index));
    });
    dots.forEach((d, n) => d.setAttribute("aria-current", String(n === index)));
    // warm the next photo so the fade never lands on a blank slide
    const next = slides[(index + 1) % slides.length].querySelector("img");
    if (next.loading === "lazy") next.loading = "eager";
    restart();
  }

  const running = () => !paused && !still.matches && !document.hidden && !bar.contains(document.activeElement);
  function restart() {
    clearTimeout(timer);
    if (running()) timer = setTimeout(() => go(index + 1), 5000);
  }

  root.querySelector("[data-shots-prev]").addEventListener("click", () => go(index - 1));
  root.querySelector("[data-shots-next]").addEventListener("click", () => go(index + 1));
  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.setAttribute("aria-pressed", String(paused));
    pauseBtn.setAttribute("aria-label", paused ? "Play the photos" : "Pause the photos");
    restart();
  });
  bar.addEventListener("focusin", restart);
  bar.addEventListener("focusout", () => setTimeout(restart));
  document.addEventListener("visibilitychange", restart);
  still.addEventListener("change", restart);

  go(0);
})();
