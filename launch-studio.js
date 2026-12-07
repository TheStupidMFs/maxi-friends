(function () {
  "use strict";

  if (window.__maxiLaunchStudio) return;
  window.__maxiLaunchStudio = true;

  const KEYS = {
    projects: "maxi.launch-room.projects.v1",
    profile: "maxi.living-resume.v1",
    designs: "maxi.design-desk.v1",
    activity: "maxi.builder-activity.v1",
  };

  const templates = [
    { key: "merch", icon: "TS", title: "MERCH DROP", copy: "Collect designs, approve a sample and share cleared sales with the creator." },
    { key: "community", icon: "CM", title: "COMMUNITY BEFORE COIN", copy: "Test the story, recruit useful people and prove demand before launch." },
    { key: "content", icon: "CS", title: "CONTENT SERIES", copy: "Build a repeatable show, clip system or campaign with a credited crew." },
    { key: "service", icon: "SV", title: "SERVICE OFFER", copy: "Package a skill, find the first customers and bring collaborators into delivery." },
    { key: "product", icon: "PT", title: "PRODUCT TEST", copy: "Publish the smallest version, collect interest and learn what people will pay for." },
  ];

  let studio;
  let activeTab = "launch";

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[character]));

  const read = (key, fallback) => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "null");
      return value ?? fallback;
    } catch {
      return fallback;
    }
  };

  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const projects = () => read(KEYS.projects, []);
  const designs = () => read(KEYS.designs, []);
  const activities = () => read(KEYS.activity, []);
  const profile = () => read(KEYS.profile, {});
  const formatDate = (value) => new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));

  function recordActivity(type, title, detail) {
    const items = activities();
    items.unshift({ id: crypto.randomUUID?.() || String(Date.now()), type, title, detail, createdAt: new Date().toISOString() });
    write(KEYS.activity, items.slice(0, 40));
  }

  function feedback(message) {
    let toast = document.querySelector(".maxi-studio-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "maxi-studio-toast";
      document.body.append(toast);
    }
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(feedback.timer);
    feedback.timer = setTimeout(() => toast.classList.remove("show"), 1800);
  }

  function copyText(text, success) {
    navigator.clipboard?.writeText(text).then(() => feedback(success)).catch(() => {
      const input = document.createElement("textarea");
      input.value = text;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.append(input);
      input.select();
      document.execCommand("copy");
      input.remove();
      feedback(success);
    });
  }

  function shell() {
    const root = document.createElement("div");
    root.className = "maxi-studio-shell";
    root.hidden = true;
    root.innerHTML = `
      <div class="maxi-studio-backdrop" data-studio-close></div>
      <section class="maxi-studio-window" role="dialog" aria-modal="true" aria-labelledby="maxi-studio-title">
        <header class="maxi-studio-header">
          <div class="maxi-studio-brand">
            <img src="/assets/app-icon.png" alt="">
            <span><small>MAXI FRIENDS</small><strong id="maxi-studio-title">BUILDER STUDIO</strong></span>
          </div>
          <div class="maxi-studio-header-copy"><b>IDEA → WORK → PROOF → REVENUE</b><span>Build before you launch.</span></div>
          <button type="button" class="maxi-studio-close" data-studio-close aria-label="Close Builder Studio">×</button>
        </header>
        <div class="maxi-studio-stripe"><i></i><i></i><i></i></div>
        <div class="maxi-studio-layout">
          <nav class="maxi-studio-nav" aria-label="Builder Studio sections">
            <button type="button" data-studio-tab="launch"><span>LR</span><b>LAUNCH ROOMS</b><small>Turn an idea into a live experiment</small></button>
            <button type="button" data-studio-tab="activity"><span>FL</span><b>BUILD FEED</b><small>Share progress and find openings</small></button>
            <button type="button" data-studio-tab="resume"><span>ID</span><b>LIVING RESUME</b><small>Make your work portable</small></button>
            <button type="button" data-studio-tab="design"><span>DD</span><b>DESIGN DESK</b><small>Submit art for real products</small></button>
            <a href="mailto:student@thecommuniti.com?subject=Maxi%20Mart%20project%20review"><span>TC</span><b>THE COMMUNITI</b><small>Get professional help building it</small></a>
          </nav>
          <main class="maxi-studio-body" data-studio-body></main>
        </div>
      </section>`;
    root.querySelectorAll("[data-studio-close]").forEach((element) => element.addEventListener("click", close));
    root.querySelectorAll("[data-studio-tab]").forEach((button) => button.addEventListener("click", () => setTab(button.dataset.studioTab)));
    document.body.append(root);
    return root;
  }

  function open(tab = "launch") {
    studio ||= shell();
    studio.hidden = false;
    document.documentElement.classList.add("maxi-studio-open");
    setTab(tab);
    studio.querySelector(".maxi-studio-close")?.focus();
  }

  function close() {
    if (!studio) return;
    studio.hidden = true;
    document.documentElement.classList.remove("maxi-studio-open");
  }

  function setTab(tab) {
    const valid = ["launch", "activity", "resume", "design"];
    activeTab = valid.includes(tab) ? tab : "launch";
    studio.querySelectorAll("[data-studio-tab]").forEach((button) => button.classList.toggle("active", button.dataset.studioTab === activeTab));
    render();
  }

  function render() {
    const body = studio.querySelector("[data-studio-body]");
    if (activeTab === "launch") return renderLaunch(body);
    if (activeTab === "activity") return renderActivity(body);
    if (activeTab === "resume") return renderResume(body);
    renderDesign(body);
  }

  function projectCard(project) {
    const needs = project.needs.split(",").map((item) => item.trim()).filter(Boolean);
    return `
      <article class="maxi-project-card" data-project-id="${escapeHtml(project.id)}">
        <header><span>${escapeHtml(project.type.toUpperCase())}</span><b>${escapeHtml(project.stage)}</b></header>
        <h3>${escapeHtml(project.title)}</h3>
        <p>${escapeHtml(project.summary)}</p>
        <div class="maxi-project-goal"><small>PROOF THIS PROJECT NEEDS</small><strong>${escapeHtml(project.goal)}</strong></div>
        <div class="maxi-project-needs">${needs.map((need) => `<span>${escapeHtml(need)}</span>`).join("") || "<span>OPEN COLLABORATION</span>"}</div>
        <div class="maxi-project-terms"><small>CONTRIBUTOR TERMS</small><p>${escapeHtml(project.terms)}</p></div>
        <footer><time>${formatDate(project.createdAt)}</time><button type="button" data-copy-room="${escapeHtml(project.id)}">COPY BUILD BRIEF</button></footer>
      </article>`;
  }

  function roomText(project) {
    return `${project.title}\n\n${project.summary}\n\nGOAL\n${project.goal}\n\nHELP NEEDED\n${project.needs}\n\nCONTRIBUTOR TERMS\n${project.terms}\n\nBuilt in Maxi Friends.`;
  }

  function renderLaunch(root) {
    const items = projects();
    root.innerHTML = `
      <section class="maxi-studio-hero">
        <div><span>BUILD SOMETHING PEOPLE CAN JOIN</span><h2>START WITH THE IDEA.<br>CREATE THE COMMUNITY AROUND IT.</h2><p>Open the goal, the work and the earning terms before asking people to believe in a launch.</p></div>
        <button type="button" data-new-room>START AN IDEA</button>
      </section>
      <section class="maxi-studio-section">
        <header class="maxi-section-head"><div><small>STARTER FORMATS</small><h3>WHAT ARE YOU TESTING?</h3></div><span>NO WALLET REQUIRED FOR A DRAFT</span></header>
        <div class="maxi-template-grid">${templates.map((item) => `
          <button type="button" data-room-template="${item.key}"><span>${item.icon}</span><strong>${item.title}</strong><p>${item.copy}</p><b>USE FORMAT</b></button>`).join("")}</div>
      </section>
      <section class="maxi-studio-section">
        <header class="maxi-section-head"><div><small>YOUR BUILD FLOOR</small><h3>${items.length ? `${items.length} ACTIVE ${items.length === 1 ? "IDEA" : "IDEAS"}` : "YOUR FIRST ROOM STARTS HERE"}</h3></div></header>
        <div class="maxi-project-grid">${items.length ? items.map(projectCard).join("") : `
          <div class="maxi-empty-state"><b>THE FLOOR IS READY.</b><p>Create a focused project page with a goal, open roles and clear contributor terms.</p><button type="button" data-new-room>OPEN YOUR FIRST LAUNCH ROOM</button></div>`}</div>
      </section>`;
    root.querySelectorAll("[data-new-room]").forEach((button) => button.addEventListener("click", () => renderRoomForm(root, "product")));
    root.querySelectorAll("[data-room-template]").forEach((button) => button.addEventListener("click", () => renderRoomForm(root, button.dataset.roomTemplate)));
    root.querySelectorAll("[data-copy-room]").forEach((button) => button.addEventListener("click", () => {
      const item = items.find((project) => project.id === button.dataset.copyRoom);
      if (item) copyText(roomText(item), "BUILD BRIEF COPIED");
    }));
  }

  function renderRoomForm(root, selectedType) {
    const selected = templates.find((item) => item.key === selectedType) || templates[4];
    const defaults = selected.key === "merch"
      ? { goal: "Collect qualified designs, approve one sample and sell the first 25 units.", needs: "Apparel designer, product photographer, referral sellers", terms: "Selected designer receives a published amount from every cleared sale. Final terms are approved before printing." }
      : { goal: "Get ten qualified people to join the waitlist, preorder or request the first version.", needs: "Designer, content creator, early tester", terms: "List the fixed payment, commission or revenue share before anyone contributes." };
    root.innerHTML = `
      <section class="maxi-form-page">
        <button type="button" class="maxi-back-button" data-back-launch>← BACK TO LAUNCH ROOMS</button>
        <div class="maxi-form-intro"><span>${selected.icon}</span><div><small>NEW ${selected.title}</small><h2>MAKE THE IDEA REAL ENOUGH TO TEST.</h2><p>This creates a working draft in this browser. You can copy the complete brief and invite people when it is ready.</p></div></div>
        <form class="maxi-room-form">
          <label>PROJECT NAME<input name="title" maxlength="90" required placeholder="Give people something clear to remember."></label>
          <label>ONE-SENTENCE IDEA<textarea name="summary" maxlength="320" required placeholder="What are you making and who is it for?"></textarea></label>
          <label>WHAT WOULD PROVE IT IS WORTH BUILDING?<textarea name="goal" maxlength="320" required>${escapeHtml(defaults.goal)}</textarea></label>
          <div class="maxi-form-row"><label>CURRENT STAGE<select name="stage"><option>ROUGH IDEA</option><option>RECRUITING</option><option>PROTOTYPING</option><option>PREORDER</option><option>LIVE</option></select></label><label>PROJECT TYPE<input name="type" readonly value="${escapeHtml(selected.title)}"></label></div>
          <label>WHO OR WHAT DO YOU NEED?<input name="needs" maxlength="220" value="${escapeHtml(defaults.needs)}" placeholder="Separate roles with commas."></label>
          <label>HOW CAN CONTRIBUTORS EARN?<textarea name="terms" maxlength="420" required>${escapeHtml(defaults.terms)}</textarea></label>
          <div class="maxi-terms-note"><b>WRITE TERMS PEOPLE CAN UNDERSTAND.</b><span>State whether the reward is fixed pay, commission, revenue share, portfolio credit or a combination.</span></div>
          <button type="submit" class="maxi-primary-action">CREATE LAUNCH ROOM</button>
        </form>
      </section>`;
    root.querySelector("[data-back-launch]").addEventListener("click", () => renderLaunch(root));
    root.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const item = {
        id: crypto.randomUUID?.() || String(Date.now()),
        title: String(data.get("title") || "").trim(),
        summary: String(data.get("summary") || "").trim(),
        goal: String(data.get("goal") || "").trim(),
        stage: String(data.get("stage") || "ROUGH IDEA"),
        type: String(data.get("type") || selected.title),
        needs: String(data.get("needs") || "").trim(),
        terms: String(data.get("terms") || "").trim(),
        createdAt: new Date().toISOString(),
      };
      const items = projects();
      items.unshift(item);
      write(KEYS.projects, items);
      recordActivity("LAUNCH ROOM", `Started ${item.title}`, `Opened contributor roles for ${item.needs || "the first build"}.`);
      renderLaunch(root);
      feedback("LAUNCH ROOM CREATED");
    });
  }

  function renderActivity(root) {
    const items = activities();
    root.innerHTML = `
      <section class="maxi-studio-hero compact"><div><span>WORK IS THE CONTENT</span><h2>SHOW WHAT IS MOVING.</h2><p>Build updates become proof on your profile and give collaborators a reason to respond.</p></div></section>
      <div class="maxi-feed-layout">
        <section>
          <form class="maxi-post-form"><label>POST A BUILD UPDATE<textarea name="body" maxlength="420" required placeholder="What moved today? What do you need next?"></textarea></label><div><select name="type"><option>PROGRESS</option><option>LOOKING FOR HELP</option><option>MILESTONE</option><option>OPEN FOR WORK</option></select><button type="submit">POST UPDATE</button></div></form>
          <div class="maxi-feed">${items.length ? items.map((item) => `
            <article><span>${escapeHtml(item.type)}</span><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.detail)}</p><time>${formatDate(item.createdAt)}</time></article>`).join("") : `
            <div class="maxi-empty-state"><b>YOUR BUILD FEED IS EMPTY.</b><p>Start a Launch Room or post the first update. Completed actions will appear here automatically.</p></div>`}</div>
        </section>
        <aside class="maxi-feed-guide"><small>POSTS THAT CREATE OPPORTUNITY</small><h3>MAKE IT EASY TO HELP.</h3><ul><li>Show what changed</li><li>Name the next obstacle</li><li>Ask for a specific skill</li><li>Link the result</li><li>Publish the earning terms</li></ul></aside>
      </div>`;
    root.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      recordActivity(String(data.get("type") || "PROGRESS"), "Builder update", String(data.get("body") || "").trim());
      renderActivity(root);
      feedback("UPDATE POSTED");
    });
  }

  function profileStats() {
    return {
      rooms: projects().length,
      designs: designs().length,
      updates: activities().length,
      accepted: designs().filter((item) => item.status === "ACCEPTED").length,
    };
  }

  function resumeMarkup(data) {
    const stats = profileStats();
    const skills = String(data.skills || "").split(",").map((item) => item.trim()).filter(Boolean);
    return `
      <article class="maxi-resume-card">
        <header><div class="maxi-resume-avatar">${escapeHtml((data.name || "BU").slice(0, 2).toUpperCase())}</div><div><small>MAXI FRIENDS BUILDER</small><h2>${escapeHtml(data.name || "YOUR NAME")}</h2><p>${escapeHtml(data.headline || "Add a role and the kind of work you want to be known for.")}</p></div><b>${escapeHtml(data.availability || "AVAILABLE")}</b></header>
        <div class="maxi-resume-stats"><span><strong>${stats.rooms}</strong><small>IDEAS STARTED</small></span><span><strong>${stats.designs}</strong><small>DESIGNS SENT</small></span><span><strong>${stats.updates}</strong><small>WORK UPDATES</small></span><span><strong>${stats.accepted}</strong><small>ACCEPTED</small></span></div>
        <section><small>ABOUT THE BUILDER</small><p>${escapeHtml(data.about || "Your story, working style and the value you bring will live here.")}</p></section>
        <section><small>SKILLS</small><div class="maxi-resume-skills">${skills.length ? skills.map((skill) => `<span>${escapeHtml(skill)}</span>`).join("") : "<span>ADD YOUR FIRST SKILL</span>"}</div></section>
        <section><small>FEATURED WORK</small><p>${escapeHtml(data.featured || "Choose one project, result or piece of work that proves what you can do.")}</p></section>
        <section><small>RECENT PROOF</small><div class="maxi-resume-timeline">${activities().slice(0, 4).map((item) => `<div><i></i><span><b>${escapeHtml(item.title)}</b><small>${formatDate(item.createdAt)}</small></span></div>`).join("") || "<p>Start a Launch Room to create the first verified moment on your timeline.</p>"}</div></section>
      </article>`;
  }

  function resumeText(data) {
    const stats = profileStats();
    return `${data.name || "Builder"}\n${data.headline || "Maxi Friends Builder"}\n\n${data.about || ""}\n\nSKILLS\n${data.skills || ""}\n\nFEATURED WORK\n${data.featured || ""}\n\nPROOF\n${stats.rooms} ideas started · ${stats.designs} designs submitted · ${stats.updates} build updates`;
  }

  function renderResume(root) {
    const data = profile();
    root.innerHTML = `
      <section class="maxi-studio-hero compact"><div><span>YOUR WORK SHOULD TRAVEL WITH YOU</span><h2>A RESUME PEOPLE CAN EXPLORE.</h2><p>Turn projects, accepted work and visible progress into a portfolio link worth sharing.</p></div></section>
      <div class="maxi-resume-layout">
        <form class="maxi-resume-form">
          <label>DISPLAY NAME<input name="name" maxlength="60" value="${escapeHtml(data.name || "")}" required></label>
          <label>HEADLINE<input name="headline" maxlength="120" value="${escapeHtml(data.headline || "")}" placeholder="Designer helping Web3 communities look established."></label>
          <label>ABOUT<textarea name="about" maxlength="500" placeholder="How do you work and what should people call you for?">${escapeHtml(data.about || "")}</textarea></label>
          <label>SKILLS<input name="skills" maxlength="260" value="${escapeHtml(data.skills || "")}" placeholder="Brand identity, editing, community strategy"></label>
          <label>FEATURED WORK<textarea name="featured" maxlength="420" placeholder="Describe the brief, your role and the result.">${escapeHtml(data.featured || "")}</textarea></label>
          <label>AVAILABILITY<select name="availability"><option ${data.availability === "AVAILABLE" ? "selected" : ""}>AVAILABLE</option><option ${data.availability === "OPEN TO COLLABORATE" ? "selected" : ""}>OPEN TO COLLABORATE</option><option ${data.availability === "BOOKED" ? "selected" : ""}>BOOKED</option></select></label>
          <button type="submit">SAVE LIVING RESUME</button>
          <button type="button" class="secondary" data-copy-resume>COPY RESUME SUMMARY</button>
        </form>
        <div data-resume-preview>${resumeMarkup(data)}</div>
      </div>`;
    root.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget));
      write(KEYS.profile, values);
      recordActivity("PROFILE", "Updated living resume", "Added new information to a portable Maxi Friends work profile.");
      root.querySelector("[data-resume-preview]").innerHTML = resumeMarkup(values);
      feedback("LIVING RESUME SAVED");
    });
    root.querySelector("[data-copy-resume]").addEventListener("click", () => copyText(resumeText(profile()), "RESUME SUMMARY COPIED"));
  }

  function designCard(item) {
    return `
      <article class="maxi-design-card">
        <div class="maxi-design-art">${item.image ? `<img src="${escapeHtml(item.image)}" alt="Design preview">` : `<span>${escapeHtml(item.title.slice(0, 2).toUpperCase())}</span>`}</div>
        <div><header><span>${escapeHtml(item.product)}</span><b>${escapeHtml(item.status)}</b></header><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.note)}</p><small>PROPOSED CREATOR TERMS</small><strong>${escapeHtml(item.terms)}</strong><time>SUBMITTED ${formatDate(item.createdAt)}</time></div>
      </article>`;
  }

  function renderDesign(root) {
    const items = designs();
    root.innerHTML = `
      <section class="maxi-studio-hero compact"><div><span>FROM DESIGN FILE TO REAL PRODUCT</span><h2>SUBMIT IT. TRACK IT. EARN IF IT SELLS.</h2><p>Every selected design keeps the creator credit and agreed sales terms attached to the product.</p></div><button type="button" data-new-design>SUBMIT A DESIGN</button></section>
      <section class="maxi-design-rules"><div><b>1</b><span><strong>SUBMIT</strong><small>Share the concept and intended product.</small></span></div><div><b>2</b><span><strong>REVIEW</strong><small>The brand requests revisions or selects it.</small></span></div><div><b>3</b><span><strong>SAMPLE</strong><small>Production quality and cost get approved.</small></span></div><div><b>4</b><span><strong>EARN</strong><small>The creator receives the published amount from cleared sales.</small></span></div></section>
      <section class="maxi-studio-section"><header class="maxi-section-head"><div><small>DESIGN FILES</small><h3>${items.length ? "YOUR SUBMISSIONS" : "READY FOR YOUR FIRST DESIGN"}</h3></div></header><div class="maxi-design-grid">${items.length ? items.map(designCard).join("") : `<div class="maxi-empty-state"><b>NO DESIGNS SUBMITTED YET.</b><p>A rough mockup is enough to begin the conversation.</p><button type="button" data-new-design>SUBMIT YOUR FIRST DESIGN</button></div>`}</div></section>`;
    root.querySelectorAll("[data-new-design]").forEach((button) => button.addEventListener("click", () => renderDesignForm(root)));
  }

  function renderDesignForm(root) {
    root.innerHTML = `
      <section class="maxi-form-page">
        <button type="button" class="maxi-back-button" data-back-design>← BACK TO DESIGN DESK</button>
        <div class="maxi-form-intro"><span>DD</span><div><small>NEW DESIGN SUBMISSION</small><h2>SHOW US WHAT SHOULD EXIST.</h2><p>Your draft stays on this device while the submission workflow is being tested.</p></div></div>
        <form class="maxi-room-form">
          <label>DESIGN NAME<input name="title" required maxlength="90" placeholder="Name the concept."></label>
          <div class="maxi-form-row"><label>PRODUCT<select name="product"><option>T-SHIRT</option><option>LONG SLEEVE</option><option>HOODIE</option><option>HAT</option><option>POSTER</option><option>OTHER</option></select></label><label>PREVIEW IMAGE URL<input name="image" type="url" placeholder="Optional public image link"></label></div>
          <label>DESIGN NOTES<textarea name="note" required maxlength="420" placeholder="Explain the concept, placement, colors and intended customer."></textarea></label>
          <label>PROPOSED CREATOR TERMS<input name="terms" required maxlength="180" value="$4 from every cleared sale" placeholder="Example: $4 from every cleared sale"></label>
          <div class="maxi-terms-note"><b>SELECTION DOES NOT BEGIN PRODUCTION AUTOMATICALLY.</b><span>Final artwork, sample quality, product cost and creator terms are approved before the item goes live.</span></div>
          <button type="submit" class="maxi-primary-action">SUBMIT FOR REVIEW</button>
        </form>
      </section>`;
    root.querySelector("[data-back-design]").addEventListener("click", () => renderDesign(root));
    root.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const item = {
        id: crypto.randomUUID?.() || String(Date.now()),
        title: String(data.get("title") || "").trim(), product: String(data.get("product") || "OTHER"),
        image: String(data.get("image") || "").trim(), note: String(data.get("note") || "").trim(),
        terms: String(data.get("terms") || "").trim(), status: "DRAFT · LOCAL", createdAt: new Date().toISOString(),
      };
      const all = designs();
      all.unshift(item);
      write(KEYS.designs, all);
      recordActivity("DESIGN", `Submitted ${item.title}`, `Created a ${item.product.toLowerCase()} concept with proposed terms of ${item.terms}.`);
      renderDesign(root);
      feedback("DESIGN DRAFT SAVED");
    });
  }

  function publicEntry() {
    const welcome = document.querySelector("main.welcome");
    if (!welcome || welcome.querySelector(".maxi-public-builder-entry")) return;
    const ticker = welcome.querySelector(".welcome-ticker");
    const section = document.createElement("section");
    section.className = "maxi-public-builder-entry";
    section.innerHTML = `
      <div><span>NEW · BUILDER STUDIO</span><h2>BRING THE IDEA.<br>BUILD THE PROOF.</h2><p>Create a Launch Room, open contributor roles and begin a living resume before you connect a wallet.</p></div>
      <div><button type="button" data-public-studio="launch">START AN IDEA</button><button type="button" class="secondary" data-public-studio="resume">BUILD MY RESUME</button></div>`;
    section.querySelectorAll("[data-public-studio]").forEach((button) => button.addEventListener("click", () => open(button.dataset.publicStudio)));
    welcome.insertBefore(section, ticker || null);
  }

  function floatingEntry() {
    if (document.querySelector(".maxi-studio-entry")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "maxi-studio-entry";
    button.innerHTML = "<span>NEW</span><b>LAUNCH ROOMS</b><small>IDEA · CREW · PROOF · REVENUE</small>";
    button.addEventListener("click", () => open("launch"));
    document.body.append(button);
  }

  function mount() {
    publicEntry();
    floatingEntry();
  }

  window.MaxiStudio = { open };
  window.addEventListener("maxi:studio-open", (event) => open(event.detail?.tab || "launch"));
  document.addEventListener("keydown", (event) => { if (event.key === "Escape" && studio && !studio.hidden) close(); });
  const observer = new MutationObserver(publicEntry);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
  else mount();
})();
