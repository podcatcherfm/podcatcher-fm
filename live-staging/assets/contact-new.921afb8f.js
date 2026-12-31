// podcatcher.fm contact form.
// Sends to data-endpoint (our Cloudflare relay, contact-relay/worker.js) as JSON; the relay files it in GoHighLevel.
// With no data-endpoint, Send opens the visitor's own email app with everything filled in (the address is never shown on the page).
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const form = $("[data-form]"); if (!form) return;
  const msg = $("[data-msg]");
  const TO = ["contact", "podcatcher.fm"].join("@");

  // the link can choose the topic: /contact?topic=early | general | production | podcast | privacy
  const want = new URLSearchParams(location.search).get("topic");
  const pick = want && $(`input[name=topic][value="${want.replace(/[^a-z]/g, "")}"]`, form);
  if (pick) pick.checked = true;

  const topic = () => form.topic.value;
  const LABEL = { early: "What gets skipped when the week is full?", general: "Your question", production: "Tell us about the project",
                  podcast: "Tell us about the show", privacy: "Anything else we should know?" };
  const SUBJECT = { early: "Early access", general: "Question", production: "Media production",
                    podcast: "Podcast production", privacy: "Privacy request" };
  const apply = () => {
    const t = topic();
    $$("[data-path]", form).forEach((q) => { const p = q.dataset.path.split(" "); q.classList.toggle("off", !(p.includes("all") || p.includes(t))); });
    $("[data-msg-label]").textContent = LABEL[t] || "Message";
    if (t === "early") $("[data-msg-label]").insertAdjacentHTML("beforeend", " <small>Optional</small>");
    $("[data-send]").textContent = t === "privacy" ? "Send request" : t === "early" ? "Request access" : "Send";
    form.message.required = t === "general" || t === "production";
    form.message.rows = t === "general" ? 8 : 4;
  };
  // "+ Add another": as many links as they like (social channels, or the links a privacy request is about)
  $$("[data-add]", form).forEach((b) => b.addEventListener("click", () => {
    const box = $(`[data-links="${b.dataset.add}"]`, form), first = $("input", box);
    if ($$("input", box).length >= 12) return;
    const n = first.cloneNode(); n.value = ""; n.placeholder = "https://"; box.appendChild(n); n.focus();
  }));
  // early access asks for one link of any kind; somebody who hasn't started ticks that instead
  const link = $("[data-find] input[name=listen_link]", form), none = $("[data-find] input[name=has_show]", form);
  const started = () => { link.disabled = none.checked; if (none.checked) { link.value = ""; link.classList.remove("bad"); } };
  form.addEventListener("change", (e) => { if (e.target.name === "topic") apply(); if (e.target === none) started(); });
  apply();

  const collect = () => {
    const out = { topic: SUBJECT[topic()], page: location.href };
    $$(".q:not(.off)", form).forEach((q) => $$("input, select, textarea", q).forEach((el) => {
      if (!el.name || el.name === "topic" || el.name === "company_site") return;
      if (el.type === "checkbox") { if (el.checked) out[el.name] = [...(out[el.name] || []), el.value]; }
      else if (el.closest("[data-links]")) { if (el.value.trim()) out[el.name] = [...(out[el.name] || []), el.value.trim()]; }
      else if (el.type === "radio") { if (el.checked) out[el.name] = el.value; }
      else if (el.value.trim()) out[el.name] = el.value.trim();
    }));
    Object.keys(out).forEach((k) => Array.isArray(out[k]) && (out[k] = out[k].join(k === "socials" || k === "about_links" ? "\n" : ", ")));
    return out;
  };

  const NAMES = { name: "Name", email: "Email", who_early: "About them", show: "Show or company", show_link: "Link",
                  cadence: "Releases", has_show: "Has a show", host: "Podcast host", rss: "RSS feed", listen_link: "Spotify/Apple",
                  socials: "Social channels", about_links: "Links", confirm: "Confirmed identity",
                  company: "Company", need: "Needs", stage: "Show stage", where: "Recording",
                  pneed: "Needs", date: "Date", location: "Location", episodes: "Episodes a month", budget: "Budget",
                  request: "Request", who: "They are", about: "About", message: "Message" };

  let busy = false;   // one send at a time: a second tap while it is on its way does nothing
  form.addEventListener("submit", async (e) => {
    e.preventDefault(); if (busy) return; msg.textContent = "";
    if (form.company_site.value) return;                          // bots fill the hidden field
    let ok = true;
    $$(".q:not(.off) [required]", form).forEach((el) => {
      const bad = el.type === "email" ? !/^\S+@\S+\.\S+$/.test(el.value) : !el.value.trim();
      el.classList.toggle("bad", bad); if (bad) ok = false;
    });
    if (topic() === "early") { const bad = !none.checked && !link.value.trim(); link.classList.toggle("bad", bad); if (bad) ok = false; }
    if (topic() === "privacy" && (!form.request.value || !form.confirm.checked)) ok = false;
    if (!ok) { msg.textContent = "A couple of things still need filling in."; return; }
    const data = collect(), url = form.dataset.endpoint;
    if (topic() === "early" && data.message) data.message = `What gets skipped when the week is full: ${data.message}`;
    if (url) {
      busy = true; const late = new AbortController(), clock = setTimeout(() => late.abort(), 25000);
      try { const r = await fetch(url, { signal: late.signal, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }); if (!r.ok) throw 0; }
      catch { msg.textContent = "That didn't send. Try again in a minute."; return; }
      finally { busy = false; clearTimeout(clock); }
    } else {
      // no webhook yet: hand it to the visitor's email app, already written
      const body = Object.entries(data).filter(([k]) => k !== "topic" && k !== "page")
        .map(([k, v]) => `${NAMES[k] || k}: ${v}`).join("\n");
      location.href = `mailto:${TO}?subject=${encodeURIComponent("Podcatcher: " + data.topic + " from " + (data.name || ""))}&body=${encodeURIComponent(body)}`;
    }
    $("[data-done-text]").textContent = topic() === "privacy" ? "We'll email you to confirm it's you, then get back to you soon."
      : url ? "We'll get back to you soon." : "Your email app should have opened with everything filled in. Hit send there and we'll get back to you soon.";
    if (topic() === "early") { $("[data-done-title]").textContent = "You're on the list."; $("[data-done-text]").textContent = "We let shows in a few at a time, and you'll hear from us by email. Until then, see what your clips could look like."; $("[data-done-try]").hidden = false; }
    form.classList.add("sent"); $("[data-done]").hidden = false; $("[data-done-title]").focus({ preventScroll: true }); $("[data-done]").scrollIntoView({ block: "center" });
  });
})();
