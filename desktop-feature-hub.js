(function () {
  "use strict";

  if (window.__maxiDesktopFeatureHub) return;
  window.__maxiDesktopFeatureHub = true;

  var tools = [
    { action: "launch", icon: "LR", title: "Launch Rooms", sub: "Turn ideas into projects" },
    { action: "manuals", icon: "MM", title: "Maxi Manuals", sub: "Sell what you know" },
    { action: "resume", icon: "ID", title: "Living Resume", sub: "Interactive proof of work" },
    { action: "design", icon: "DD", title: "Design Desk", sub: "Submit art for products" },
    { action: "build", icon: "BL", title: "Build Lab", sub: "Learn · invent · ship" },
    { action: "inbox", icon: "IN", title: "Work Inbox", sub: "Messages & offers" }
  ];

  function normalize(value) {
    return (value || "").replace(/\s+/g, " ").trim().toLowerCase();
  }

  function visible(el) {
    return !!(el && el.getClientRects && el.getClientRects().length);
  }

  function findClickable(label) {
    var wanted = normalize(label);
    return Array.from(document.querySelectorAll("button,a,[role='button']")).find(function (el) {
      var text = normalize(el.textContent || el.getAttribute("aria-label"));
      return visible(el) && (text === wanted || text.indexOf(wanted) !== -1);
    });
  }

  function feedback(message) {
    var toast = document.querySelector(".maxi-tool-feedback");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "maxi-tool-feedback";
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(feedback.timer);
    feedback.timer = setTimeout(function () { toast.classList.remove("show"); }, 1800);
  }

  function openBuildLab(tabLabel) {
    var entry = document.querySelector("[data-maxi-build-entry],.maxi-build-entry");
    if (!entry) return feedback("Build Lab is still loading.");
    entry.click();
    if (tabLabel) {
      setTimeout(function () {
        var tab = Array.from(document.querySelectorAll(".maxi-build-tabs button")).find(function (button) {
          return normalize(button.textContent).indexOf(normalize(tabLabel)) !== -1;
        });
        if (tab) tab.click();
      }, 80);
    }
  }

  function activate(action) {
    if (action === "manuals") {
      if (window.MaxiManuals) return window.MaxiManuals.open("library");
      window.dispatchEvent(new CustomEvent("maxi:manuals-open", { detail: { view: "library" } }));
      return;
    }
    if (action === "radio") {
      if (window.MaxiRadio) return window.MaxiRadio.open();
      window.dispatchEvent(new CustomEvent("maxi:radio-open"));
      return;
    }
    if (["launch", "activity", "resume", "design"].includes(action)) {
      if (window.MaxiStudio) return window.MaxiStudio.open(action);
      window.dispatchEvent(new CustomEvent("maxi:studio-open", { detail: { tab: action } }));
      return;
    }
    if (action === "build") return openBuildLab();
    if (action === "university") return openBuildLab("pursue a career");
    if (action === "invent") return openBuildLab("quick invention");

    var labels = {
      passport: "Career Passport",
      inbox: "Inbox",
      clock: "Clock In"
    };
    var target = findClickable(labels[action]);
    if (!target) return feedback(labels[action] + " is unavailable on this account.");
    target.click();
  }

  function createHub() {
    if (window.innerWidth < 901 || document.querySelector(".maxi-desktop-tools")) return;
    var topbar = document.querySelector(".app-shell .topbar");
    if (!topbar || !topbar.parentNode) return;

    var hub = document.createElement("div");
    hub.className = "maxi-desktop-tools";
    hub.setAttribute("aria-label", "Maxi Friends feature shortcuts");

    tools.forEach(function (tool) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "maxi-desktop-tool";
      button.dataset.action = tool.action;
      button.innerHTML = '<span class="maxi-desktop-tool-icon">' + tool.icon + '</span><strong>' + tool.title + '</strong><small>' + tool.sub + '</small>';
      button.addEventListener("click", function () { activate(tool.action); });
      hub.appendChild(button);
    });

    topbar.insertAdjacentElement("afterend", hub);
  }

  var observer = new MutationObserver(createHub);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("resize", createHub, { passive: true });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", createHub);
  else createHub();
})();
