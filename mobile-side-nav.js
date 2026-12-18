(() => {
  const MOBILE = matchMedia("(max-width: 820px)");
  const norm = (value) => String(value || "").replace(/\s+/g, " ").trim().toUpperCase();
  let shell;

  const featureGroups = [
    {
      label: "MAIN FLOOR",
      items: [
        ["floor", "home", "FLOOR", "Feed, posts and activity"],
        ["work", "book", "WORK", "Jobs, services and work desk"],
        ["quick", "watch", "QUICK FIND", "People and workforce discovery"],
        ["teams", "live", "TEAMS", "Teams and Project Radar"],
        ["profile", "person", "PROFILE", "Identity, work and reputation"],
      ],
    },
    {
      label: "BUILD & LEARN",
      items: [
        ["launch", "R", "LAUNCH ROOMS", "Turn an idea into a live experiment"],
        ["manuals", "M", "MAXI MANUALS", "Publish and sell your expertise"],
        ["radio", "music", "FOCUS RADIO", "Music, soundscapes and timers"],
        ["activity", "F", "BUILD FEED", "Progress, openings and milestones"],
        ["resume", "ID", "LIVING RESUME", "Interactive proof of your work"],
        ["design", "D", "DESIGN DESK", "Submit art for real products"],
        ["build", "spark", "BUILD LAB", "Learn, invent and ship"],
        ["university", "U", "MAXI UNIVERSITY", "Career programs and classes"],
      ],
    },
    {
      label: "EMPLOYEE DESK",
      items: [
        ["clock", "clock", "CLOCK IN", "Record today’s availability"],
        ["alerts", "!", "ALERTS", "Updates that need attention"],
        ["inbox", "mail", "WORK INBOX", "Private work conversations"],
        ["wallet", "W", "WALLET & ACCOUNT", "Verification and account tools"],
      ],
    },
  ];

  const candidates = () => [...document.querySelectorAll("button,[role='button'],a")];

  function visible(element) {
    if (!element || element.closest(".maxi-mobile-nav")) return false;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
  }

  function clickLabel(labels) {
    const wanted = labels.map(norm);
    const nodes = candidates().filter(visible);
    const exact = nodes.find((node) => wanted.includes(norm(node.textContent)));
    const partial = nodes.find((node) => wanted.some((label) => norm(node.textContent).startsWith(label)));
    const target = exact || partial;
    if (!target) return false;
    target.click();
    return true;
  }

  function findText(labels) {
    const wanted = labels.map(norm);
    return [...document.querySelectorAll("button,[role='button'],a,h1,h2,h3,strong,span,p")]
      .filter(visible)
      .find((node) => wanted.some((label) => norm(node.textContent) === label || norm(node.textContent).startsWith(label)));
  }

  function close() {
    if (!shell) return;
    shell.classList.remove("is-open");
    document.documentElement.classList.remove("maxi-nav-open");
    shell.querySelector(".maxi-mobile-nav-trigger")?.focus({ preventScroll: true });
  }

  function open() {
    shell ||= create();
    shell.classList.add("is-open");
    document.documentElement.classList.add("maxi-nav-open");
    shell.querySelector(".maxi-mobile-nav-close")?.focus({ preventScroll: true });
  }

  function navigate(key) {
    close();
    if (key === "manuals") {
      if (window.MaxiManuals) window.MaxiManuals.open("library");
      else window.dispatchEvent(new CustomEvent("maxi:manuals-open", { detail: { view: "library" } }));
      return;
    }
    if (key === "radio") {
      if (window.MaxiRadio) window.MaxiRadio.open();
      else window.dispatchEvent(new CustomEvent("maxi:radio-open"));
      return;
    }
    if (["launch", "activity", "resume", "design"].includes(key)) {
      if (window.MaxiStudio) window.MaxiStudio.open(key);
      else window.dispatchEvent(new CustomEvent("maxi:studio-open", { detail: { tab: key } }));
      return;
    }
    const direct = {
      floor: ["FLOOR"],
      work: ["WORK"],
      quick: ["QUICK", "QUICK FIND"],
      teams: ["TEAMS"],
      profile: ["PROFILE"],
    };
    if (direct[key]) {
      clickLabel(direct[key]);
      return;
    }
    if (key === "build") {
      const launcher = document.querySelector("[data-maxi-build-entry]");
      if (launcher) launcher.click();
      return;
    }
    if (key === "university") {
      location.href = "/university/";
      return;
    }
    if (key === "projects") {
      if (!clickLabel(["TEAMS"])) clickLabel(["QUICK"]);
      setTimeout(() => findText(["PROJECT RADAR", "EXPLORE THE DIRECTORY"])?.scrollIntoView({ behavior: "smooth", block: "start" }), 180);
      return;
    }
    if (key === "clock") {
      clickLabel(["PROFILE"]);
      setTimeout(() => {
        const clock = findText(["CLOCK IN", "PUNCH IN", "DAILY AVAILABILITY", "TIME CLOCK"]);
        if (clock) clock.scrollIntoView({ behavior: "smooth", block: "center" });
        else {
          clickLabel(["FLOOR"]);
          setTimeout(() => findText(["PUNCH IN", "CLOCK IN", "TIME CLOCK"])?.scrollIntoView({ behavior: "smooth", block: "center" }), 160);
        }
      }, 180);
      return;
    }
    if (key === "alerts") {
      const alertButton = candidates().filter(visible).find((node) =>
        /alert|notification/i.test(node.getAttribute("aria-label") || "") ||
        ["ALERTS", "NOTIFICATIONS"].includes(norm(node.textContent))
      );
      alertButton?.click();
      return;
    }
    if (key === "inbox") {
      if (!clickLabel(["INBOX", "WORK INBOX"])) {
        clickLabel(["WORK"]);
        setTimeout(() => clickLabel(["MY WORK DESK", "INBOX", "WORK INBOX"]), 180);
      }
      return;
    }
    if (key === "wallet") {
      clickLabel(["PROFILE"]);
      setTimeout(() => findText(["ACCOUNT & VERIFICATION", "WALLET", "MY NFTS", "MAXI ID"])?.scrollIntoView({ behavior: "smooth", block: "center" }), 180);
    }
  }

  function create() {
    const root = document.createElement("div");
    root.className = "maxi-mobile-nav";
    root.innerHTML = `
      <button class="maxi-mobile-nav-trigger" type="button" aria-label="Open all Maxi Friends features" aria-expanded="false">
        <i></i><i></i><i></i>
      </button>
      <button class="maxi-mobile-nav-backdrop" type="button" aria-label="Close feature menu"></button>
      <aside class="maxi-mobile-nav-drawer" role="dialog" aria-modal="true" aria-labelledby="maxi-mobile-nav-title">
        <header class="maxi-mobile-nav-head">
          <img src="/assets/app-icon.png" alt="">
          <div><small>MAXI FRIENDS</small><strong id="maxi-mobile-nav-title">ALL FEATURES</strong></div>
          <button class="maxi-mobile-nav-close" type="button" aria-label="Close feature menu">×</button>
        </header>
        <div class="maxi-mobile-nav-status"><b></b><span>EMPLOYEE SYSTEM ONLINE</span></div>
        <nav aria-label="Maxi Friends features">
          ${featureGroups.map((group) => `
            <section>
              <h2>${group.label}</h2>
              ${group.items.map(([key, icon, title, copy]) => `
                <button type="button" data-maxi-nav="${key}">
                  <span class="maxi-mobile-nav-icon"><i aria-hidden="true" class="mi mi-${icon}"></i></span>
                  <span><strong>${title}</strong><small>${copy}</small></span>
                  <b><i class="mi mi-next" aria-hidden="true"></i></b>
                </button>`).join("")}
            </section>`).join("")}
        </nav>
        <footer>MAXI FRIENDS · POWERED BY THE STUPID MFs</footer>
      </aside>`;
    root.querySelector(".maxi-mobile-nav-trigger").addEventListener("click", open);
    root.querySelector(".maxi-mobile-nav-backdrop").addEventListener("click", close);
    root.querySelector(".maxi-mobile-nav-close").addEventListener("click", close);
    root.querySelectorAll("[data-maxi-nav]").forEach((button) =>
      button.addEventListener("click", () => navigate(button.dataset.maxiNav))
    );
    document.body.append(root);
    return root;
  }

  function mount() {
    if (!MOBILE.matches || document.querySelector(".maxi-mobile-nav")) return;
    shell = create();
  }

  addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
  MOBILE.addEventListener?.("change", (event) => {
    if (event.matches) mount();
    else close();
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
  else mount();
})();