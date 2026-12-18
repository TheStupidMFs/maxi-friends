(() => {
  const STORAGE_KEY = "maxi.build-lab.blueprint.v1";
  const DAY_MS = 24 * 60 * 60 * 1000;
  const careers = [
    ["PERSONAL BRAND", "Identity, story, positioning and content that creates opportunity."],
    ["CREATOR", "Hooks, storytelling, packaging, publishing and analytics."],
    ["STREAMER", "Build a show, a schedule, a clip system and a real community."],
    ["DESIGNER", "Identity systems, client work, presentation and creative direction."],
    ["ARTIST", "Build a recognizable world around releases, content and fans."],
    ["BUILDER", "Use ideas, AI and useful systems to ship products people need."]
  ];
  const roles = {
    CREATOR: ["CONTENT STRATEGIST", "EDITOR", "DESIGNER"],
    STREAMER: ["CLIPPER", "EDITOR", "COMMUNITY LEAD"],
    DESIGNER: ["CREATIVE DIRECTOR", "COPYWRITER", "DEVELOPER"],
    ARTIST: ["CREATIVE DIRECTOR", "CONTENT CREATOR", "RELEASE MANAGER"],
    BUILDER: ["PRODUCT DESIGNER", "DEVELOPER", "EARLY TESTER"],
    COMMUNITY: ["HOST", "CONTENT CREATOR", "OPERATIONS LEAD"]
  };
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const readRecord = () => {
    try {
      const record = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      const created = new Date(record?.blueprint?.createdAt || 0).getTime();
      return Number.isFinite(created) && Date.now() - created < DAY_MS ? record : null;
    } catch { return null; }
  };

  let modal;
  let activeTab = "careers";

  const careerMarkup = () => careers.map(([name, copy]) => `
    <button class="build-career-card" type="button" data-career="${esc(name)}">
      <span class="build-career-mark">${esc(name.slice(0,2))}</span>
      <strong>${esc(name)}</strong>
      <p>${esc(copy)}</p>
      <b>EXPLORE THE PROGRAM</b>
    </button>`).join("");

  function shell() {
    const wrap = document.createElement("div");
    wrap.className = "maxi-build-shell";
    wrap.hidden = true;
    wrap.innerHTML = `
      <div class="maxi-build-backdrop" data-build-close></div>
      <section class="maxi-build-window" role="dialog" aria-modal="true" aria-labelledby="maxi-build-title">
        <header class="maxi-build-top">
          <div class="maxi-build-brand">
            <img src="/assets/app-icon.png" alt="">
            <span><small>MAXI UNIVERSITY</small><strong id="maxi-build-title">BUILD LAB</strong></span>
          </div>
          <button type="button" class="maxi-build-close" data-build-close aria-label="Close Build Lab">×</button>
        </header>
        <div class="maxi-build-stripe"><i></i><i></i><i></i></div>
        <nav class="maxi-build-tabs" aria-label="Build Lab sections">
          <button type="button" data-build-tab="careers" class="active">PURSUE A CAREER</button>
          <button type="button" data-build-tab="invent">QUICK INVENTION</button>
        </nav>
        <main class="maxi-build-body">
          <section data-build-panel="careers">
            <div class="maxi-build-hero">
              <span>TRY THE WORK BEFORE YOU CHASE THE TITLE</span>
              <h2>FIND OUT WHAT YOU ACTUALLY LIKE DOING.</h2>
              <p>Career samplers combine lessons, quizzes and real assignments. The work you finish can become proof across your Maxi Friends profile.</p>
            </div>
            <div class="maxi-build-careers">${careerMarkup()}</div>
            <aside class="maxi-build-mentor">
              <div><small>STUCK ON A LESSON OR CAREER MOVE?</small><h3>REQUEST A MENTOR.</h3><p>Ask for tutoring, portfolio feedback or professional guidance through The Communiti.</p></div>
              <a href="mailto:student@thecommuniti.com?subject=Maxi%20University%20mentorship%20request">ASK FOR HELP</a>
            </aside>
          </section>
          <section data-build-panel="invent" hidden>
            <div class="maxi-build-hero dark">
              <span>ONE BLUEPRINT EVERY 24 HOURS</span>
              <h2>TURN THE THOUGHT INTO A BUILD.</h2>
              <p>Organize the idea, expose the missing pieces and leave with one focused prompt for your preferred AI builder.</p>
            </div>
            <div data-invention-root></div>
          </section>
        </main>
        <footer class="maxi-build-foot"><span>MAXI UNIVERSITY</span><b>POWERED BY THE COMMUNITI</b></footer>
      </section>`;
    document.body.append(wrap);
    wrap.querySelectorAll("[data-build-close]").forEach((el) => el.addEventListener("click", close));
    wrap.querySelectorAll("[data-build-tab]").forEach((button) => button.addEventListener("click", () => setTab(button.dataset.buildTab)));
    wrap.querySelectorAll("[data-career]").forEach((button) => button.addEventListener("click", () => location.assign("/university/")));
    return wrap;
  }

  function entry() {
    if (document.querySelector("[data-maxi-build-entry]")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "maxi-build-entry";
    button.dataset.maxiBuildEntry = "";
    button.innerHTML = '<span>NEW</span><b>BUILD LAB</b><small>LEARN · INVENT · SHIP</small>';
    button.addEventListener("click", open);
    document.body.append(button);
  }

  function open() {
    modal ||= shell();
    modal.hidden = false;
    document.body.classList.add("maxi-build-open");
    setTab(activeTab);
    modal.querySelector(".maxi-build-close")?.focus();
  }
  function close() {
    if (!modal) return;
    modal.hidden = true;
    document.body.classList.remove("maxi-build-open");
  }
  function setTab(tab) {
    activeTab = tab === "invent" ? "invent" : "careers";
    modal.querySelectorAll("[data-build-tab]").forEach((b) => b.classList.toggle("active", b.dataset.buildTab === activeTab));
    modal.querySelectorAll("[data-build-panel]").forEach((p) => p.hidden = p.dataset.buildPanel !== activeTab);
    if (activeTab === "invent") renderInvention();
  }

  function renderInvention() {
    const root = modal.querySelector("[data-invention-root]");
    const record = readRecord();
    if (record) return renderBlueprint(root, record.blueprint);
    root.innerHTML = `
      <form class="maxi-invention-form">
        <label>WHAT DO YOU WANT TO BUILD?<textarea name="idea" required maxlength="500" placeholder="A tool, show, product, campaign or new invention..."></textarea></label>
        <label>WHO IS IT FOR?<input name="audience" required maxlength="220" placeholder="Be specific about the person or community."></label>
        <label>WHAT SHOULD IT HELP THEM DO?<textarea name="outcome" required maxlength="400" placeholder="Describe the result, not only the feature."></textarea></label>
        <fieldset><legend>PRIMARY LANE</legend><div class="maxi-lane-grid">
          ${["CREATOR","STREAMER","DESIGNER","ARTIST","BUILDER","COMMUNITY"].map((x,i)=>`<label><input type="radio" name="lane" value="${x}" ${i===0?"checked":""}><span>${x}</span></label>`).join("")}
        </div></fieldset>
        <button class="maxi-invention-generate" type="submit"><i class="mi mi-spark" aria-hidden="true"></i> CREATE TODAY'S BLUEPRINT</button>
        <small>Your answers stay in this browser unless you choose to share them.</small>
      </form>`;
    root.querySelector("form").addEventListener("submit", generate);
  }

  function generate(event) {
    event.preventDefault();
    if (readRecord()) return renderInvention();
    const data = new FormData(event.currentTarget);
    const idea = String(data.get("idea") || "").trim();
    const audience = String(data.get("audience") || "").trim();
    const outcome = String(data.get("outcome") || "").trim();
    const lane = String(data.get("lane") || "CREATOR");
    if (!idea || !audience || !outcome) return;
    const blueprint = {
      idea, audience, outcome, lane,
      createdAt: new Date().toISOString(),
      firstMove: `Interview three people who match “${audience},” confirm the problem in their own words, then build only the smallest result they would actually try.`,
      roles: roles[lane] || roles.BUILDER,
      prompt: `Act as a practical product strategist, personal-brand advisor and creative director. Help me turn this idea into a simple, credible first release.

IDEA: ${idea}
WHO IT HELPS: ${audience}
DESIRED RESULT: ${outcome}
PRIMARY LANE: ${lane}

Create: (1) a one-sentence positioning statement, (2) the real user problem, (3) the smallest useful version I can ship in seven days, (4) no more than five core features, (5) a step-by-step build plan, (6) the people or skills I need, (7) a launch post, (8) three ways to make money without damaging trust, and (9) the first task I should complete today. Be specific, avoid filler, and challenge weak assumptions.`
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ blueprint }));
    renderBlueprint(event.currentTarget.parentElement, blueprint);
  }

  function renderBlueprint(root, blueprint) {
    root.innerHTML = `
      <article class="maxi-blueprint">
        <header><div><small>TODAY'S INVENTION BLUEPRINT</small><h3></h3></div><b><i class="mi mi-check" aria-hidden="true"></i></b></header>
        <section><span>FIRST REAL MOVE</span><p data-blueprint-first></p></section>
        <section><span>PEOPLE TO FIND</span><div class="maxi-blueprint-roles"></div></section>
        <section><span>YOUR ONE BUILD PROMPT</span><pre data-blueprint-prompt></pre></section>
        <div class="maxi-blueprint-actions">
          <button type="button" data-copy-prompt>COPY PROMPT</button>
          <a href="/work">FIND HELP IN WORK</a>
        </div>
        <a class="maxi-blueprint-mentor" href="mailto:student@thecommuniti.com?subject=Maxi%20University%20project%20review">REQUEST A MENTOR OR PROJECT REVIEW</a>
        <small class="maxi-blueprint-reset">THE INVENTION DESK RESETS 24 HOURS AFTER THIS BLUEPRINT WAS CREATED.</small>
      </article>`;
    root.querySelector("h3").textContent = blueprint.idea;
    root.querySelector("[data-blueprint-first]").textContent = blueprint.firstMove;
    root.querySelector("[data-blueprint-prompt]").textContent = blueprint.prompt;
    const roleRoot = root.querySelector(".maxi-blueprint-roles");
    (blueprint.roles || []).forEach((role) => { const el=document.createElement("b");el.textContent=role;roleRoot.append(el); });
    root.querySelector("[data-copy-prompt]").addEventListener("click", async (event) => {
      try {
        await navigator.clipboard.writeText(blueprint.prompt);
        event.currentTarget.textContent = "COPIED";
      } catch {
        const range=document.createRange();range.selectNodeContents(root.querySelector("[data-blueprint-prompt]"));
        getSelection().removeAllRanges();getSelection().addRange(range);
        event.currentTarget.textContent = "PROMPT SELECTED";
      }
    });
  }

  document.addEventListener("keydown", (event) => { if (event.key === "Escape" && modal && !modal.hidden) close(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", entry, { once: true });
  else entry();
})();