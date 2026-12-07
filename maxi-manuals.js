(function () {
  "use strict";

  if (window.__maxiManuals) return;
  window.__maxiManuals = true;

  const MANUALS_KEY = "maxi.manuals.v1";
  const PROFILE_KEY = "maxi.living-resume.v1";
  const ACTIVITY_KEY = "maxi.builder-activity.v1";
  let modal;
  let activeView = "library";

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[character]));

  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; }
    catch { return fallback; }
  }

  function write(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function manuals() { return read(MANUALS_KEY, []); }
  function profile() { return read(PROFILE_KEY, {}); }

  function recordActivity(title, detail) {
    const items = read(ACTIVITY_KEY, []);
    items.unshift({ id: crypto.randomUUID?.() || String(Date.now()), type: "EXPERTISE", title, detail, createdAt: new Date().toISOString() });
    write(ACTIVITY_KEY, items.slice(0, 40));
  }

  function formatDate(value) {
    return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
  }

  function feedback(message) {
    let toast = document.querySelector(".maxi-manual-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "maxi-manual-toast";
      document.body.append(toast);
    }
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(feedback.timer);
    feedback.timer = setTimeout(() => toast.classList.remove("show"), 1800);
  }

  function createShell() {
    const root = document.createElement("div");
    root.className = "maxi-manual-shell";
    root.hidden = true;
    root.innerHTML = `
      <div class="maxi-manual-backdrop" data-manual-close></div>
      <section class="maxi-manual-window" role="dialog" aria-modal="true" aria-labelledby="maxi-manual-title">
        <header class="maxi-manual-head">
          <div><small>MAXI FRIENDS KNOWLEDGE SHOP</small><h1 id="maxi-manual-title">MAXI MANUALS</h1></div>
          <span>WHAT ARE YOU A MAXI OF?</span>
          <button type="button" data-manual-close aria-label="Close Maxi Manuals">×</button>
        </header>
        <div class="maxi-manual-stripe"><i></i><i></i><i></i></div>
        <nav><button type="button" data-manual-view="library">EXPLORE</button><button type="button" data-manual-view="publish">SELL YOUR EXPERTISE</button><button type="button" data-manual-view="mine">MY MANUALS</button></nav>
        <main data-manual-body></main>
      </section>`;
    root.querySelectorAll("[data-manual-close]").forEach((button) => button.addEventListener("click", close));
    root.querySelectorAll("[data-manual-view]").forEach((button) => button.addEventListener("click", () => setView(button.dataset.manualView)));
    document.body.append(root);
    return root;
  }

  function open(view = "library") {
    modal ||= createShell();
    modal.hidden = false;
    document.documentElement.classList.add("maxi-manual-open");
    setView(view);
    modal.querySelector("[data-manual-close]")?.focus();
  }

  function close() {
    if (!modal) return;
    modal.hidden = true;
    document.documentElement.classList.remove("maxi-manual-open");
  }

  function setView(view) {
    activeView = ["library", "publish", "mine"].includes(view) ? view : "library";
    modal.querySelectorAll("[data-manual-view]").forEach((button) => button.classList.toggle("active", button.dataset.manualView === activeView));
    if (activeView === "publish") renderPublish();
    else if (activeView === "mine") renderMine();
    else renderLibrary();
  }

  function card(item) {
    return `
      <article class="maxi-manual-card" data-manual-id="${escapeHtml(item.id)}">
        <div class="maxi-manual-cover"><span>${escapeHtml(item.expertise.slice(0, 2).toUpperCase())}</span><small>${escapeHtml(item.format)}</small></div>
        <div><header><span>${escapeHtml(item.kind)}</span><b>${item.kind === "FREE INSIGHT" ? "FREE" : `$${escapeHtml(item.price || "0")}`}</b></header><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.summary)}</p><small>BY ${escapeHtml(item.creator || "MAXI FRIENDS BUILDER")} · UPDATED ${formatDate(item.createdAt)}</small><button type="button" data-read-manual="${escapeHtml(item.id)}">${item.kind === "FREE INSIGHT" ? "READ INSIGHT" : "VIEW MANUAL"}</button></div>
      </article>`;
  }

  function renderLibrary() {
    const root = modal.querySelector("[data-manual-body]");
    const items = manuals();
    root.innerHTML = `
      <section class="maxi-manual-hero"><div><span>KNOW SOMETHING USEFUL?</span><h2>TURN EXPERIENCE INTO SOMETHING PEOPLE CAN USE.</h2><p>Publish a free insight, package a paid manual or build an audience around the skill you have already earned.</p></div><button type="button" data-start-manual>SELL YOUR EXPERTISE</button></section>
      <section class="maxi-manual-formats"><article><b>01</b><h3>FREE INSIGHT</h3><p>Share an article that proves what you know and brings people to your profile.</p></article><article><b>02</b><h3>PAID MANUAL</h3><p>Package a guide, checklist, tutorial, book or template into a sellable product.</p></article><article><b>03</b><h3>EXPERT ACCESS</h3><p>Build toward subscriber updates, reviews and direct help after your work earns trust.</p></article></section>
      <section class="maxi-manual-section"><header><div><small>KNOWLEDGE LIBRARY</small><h2>${items.length ? "BUILDER-PUBLISHED EXPERTISE" : "PUBLISH THE FIRST MANUAL"}</h2></div></header><div class="maxi-manual-grid">${items.length ? items.map(card).join("") : `<div class="maxi-manual-empty"><strong>THE SHELVES ARE OPEN.</strong><p>Your first useful article or manual can become part of your Living Resume and a product you share anywhere.</p><button type="button" data-start-manual>PUBLISH SOMETHING USEFUL</button></div>`}</div></section>`;
    root.querySelectorAll("[data-start-manual]").forEach((button) => button.addEventListener("click", () => setView("publish")));
    root.querySelectorAll("[data-read-manual]").forEach((button) => button.addEventListener("click", () => renderDetail(button.dataset.readManual)));
  }

  function renderPublish() {
    const root = modal.querySelector("[data-manual-body]");
    const builder = profile();
    root.innerHTML = `
      <section class="maxi-manual-publish-head"><span>SELL YOUR EXPERTISE</span><h2>WHAT ARE YOU A MAXI OF?</h2><p>Start with something specific enough to help one person get a real result.</p></section>
      <form class="maxi-manual-form">
        <div class="maxi-manual-row"><label>CREATOR<input name="creator" maxlength="60" value="${escapeHtml(builder.name || "")}" required placeholder="Your name or builder identity"></label><label>EXPERTISE<input name="expertise" maxlength="80" required placeholder="OBS setup, brand strategy, video editing..."></label></div>
        <label>TITLE<input name="title" maxlength="110" required placeholder="The Streamer Setup Manual"></label>
        <div class="maxi-manual-row"><label>PRODUCT TYPE<select name="kind"><option>FREE INSIGHT</option><option>PAID MANUAL</option></select></label><label>FORMAT<select name="format"><option>ARTICLE</option><option>GUIDE</option><option>CHECKLIST</option><option>TEMPLATE</option><option>BOOK</option><option>TUTORIAL</option></select></label></div>
        <label>WHAT RESULT WILL THE READER GET?<textarea name="summary" maxlength="360" required placeholder="Explain the outcome clearly."></textarea></label>
        <label>WHY SHOULD THEY LEARN THIS FROM YOU?<textarea name="proof" maxlength="420" required placeholder="Your experience, completed work or measurable result."></textarea></label>
        <label>FREE PREVIEW<textarea name="preview" maxlength="900" required placeholder="Give readers a useful section before they decide to continue."></textarea></label>
        <label>FULL CONTENT<textarea name="content" maxlength="12000" required placeholder="Write or paste the guide, article, checklist or tutorial here."></textarea></label>
        <div class="maxi-manual-row"><label>PRICE IN USD<input name="price" type="number" min="0" max="500" step="1" value="12"></label><label>FUTURE UPDATES<select name="updates"><option>INCLUDED</option><option>NOT INCLUDED</option></select></label></div>
        <div class="maxi-manual-quality"><b>MAKE IT WORTH SAVING.</b><span>Specific steps, real screenshots, templates and experience beat generic advice. Drafts stay in this browser during the MVP.</span></div>
        <button type="submit">SAVE MANUAL DRAFT</button>
      </form>`;
    root.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(event.currentTarget));
      const item = { ...data, id: crypto.randomUUID?.() || String(Date.now()), status: "DRAFT · LOCAL", createdAt: new Date().toISOString() };
      if (item.kind === "FREE INSIGHT") item.price = "0";
      const items = manuals();
      items.unshift(item);
      write(MANUALS_KEY, items);
      recordActivity(`Published ${item.title}`, `Packaged expertise in ${item.expertise} as a ${item.kind.toLowerCase()}.`);
      setView("mine");
      feedback("MANUAL DRAFT SAVED");
    });
  }

  function renderMine() {
    const root = modal.querySelector("[data-manual-body]");
    const items = manuals();
    root.innerHTML = `
      <section class="maxi-manual-publish-head"><span>YOUR KNOWLEDGE SHOP</span><h2>MY MANUALS</h2><p>Every published insight becomes proof of expertise on your Maxi Friends profile.</p></section>
      <section class="maxi-manual-section"><div class="maxi-manual-grid">${items.length ? items.map(card).join("") : `<div class="maxi-manual-empty"><strong>YOU HAVE NOT PUBLISHED YET.</strong><p>Begin with one problem you can help somebody solve today.</p><button type="button" data-start-manual>CREATE MY FIRST MANUAL</button></div>`}</div></section>`;
    root.querySelector("[data-start-manual]")?.addEventListener("click", () => setView("publish"));
    root.querySelectorAll("[data-read-manual]").forEach((button) => button.addEventListener("click", () => renderDetail(button.dataset.readManual)));
  }

  function renderDetail(id) {
    const root = modal.querySelector("[data-manual-body]");
    const item = manuals().find((manual) => manual.id === id);
    if (!item) return renderLibrary();
    root.innerHTML = `
      <button type="button" class="maxi-manual-back" data-back-manual>← BACK TO LIBRARY</button>
      <article class="maxi-manual-detail">
        <header><div><span>${escapeHtml(item.kind)} · ${escapeHtml(item.format)}</span><h2>${escapeHtml(item.title)}</h2><p>${escapeHtml(item.summary)}</p></div><aside><small>CREATED BY</small><strong>${escapeHtml(item.creator)}</strong><b>${item.kind === "FREE INSIGHT" ? "FREE" : `$${escapeHtml(item.price)}`}</b></aside></header>
        <section><small>WHY THIS CREATOR?</small><p>${escapeHtml(item.proof)}</p></section>
        <section class="maxi-manual-preview"><small>FREE PREVIEW</small><p>${escapeHtml(item.preview)}</p></section>
        ${item.kind === "FREE INSIGHT" ? `<section><small>FULL INSIGHT</small><p>${escapeHtml(item.content)}</p></section>` : `<section class="maxi-manual-locked"><b>PAID MANUAL DRAFT</b><p>Checkout and buyer access connect during the backend stage. The full content is already saved in this browser.</p><span>FUTURE UPDATES · ${escapeHtml(item.updates)}</span></section>`}
      </article>`;
    root.querySelector("[data-back-manual]").addEventListener("click", renderLibrary);
  }

  function injectStudioEntry() {
    const nav = document.querySelector(".maxi-studio-nav");
    if (nav && !nav.querySelector("[data-open-manuals]")) {
      const link = nav.querySelector("a");
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.openManuals = "";
      button.innerHTML = "<span>MM</span><b>MAXI MANUALS</b><small>Sell what you know</small>";
      button.addEventListener("click", () => open("library"));
      nav.insertBefore(button, link || null);
    }
    const actions = document.querySelector(".maxi-public-builder-entry>div:last-child");
    if (actions && !actions.querySelector("[data-public-manuals]")) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary";
      button.dataset.publicManuals = "";
      button.textContent = "SELL MY EXPERTISE";
      button.addEventListener("click", () => open("publish"));
      actions.append(button);
    }
  }

  window.MaxiManuals = { open };
  window.addEventListener("maxi:manuals-open", (event) => open(event.detail?.view || "library"));
  document.addEventListener("keydown", (event) => { if (event.key === "Escape" && modal && !modal.hidden) close(); });
  const observer = new MutationObserver(injectStudioEntry);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", injectStudioEntry, { once: true });
  else injectStudioEntry();
})();
