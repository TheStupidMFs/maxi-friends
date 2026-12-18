(() => {
  const API = "https://maxi-friends-beta.foolyonsol.workers.dev";
  const TOKEN_KEY = "maxi.employee.session.v1";
  const state = { mode: "posts", loading: false };

  const api = async (path) => {
    const headers = { "Content-Type": "application/json" };
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(API + path, { headers });
    window.MFAccount?.checkResponse(token,response);
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data?.success === false) throw new Error(data?.error || `Network error ${response.status}`);
    return data;
  };

  const list = (data, ...keys) => {
    if (Array.isArray(data)) return data;
    for (const key of keys) if (Array.isArray(data?.[key])) return data[key];
    return [];
  };

  const avatar = (item) => item.avatarUrl || item.authorAvatarUrl || item.nftImage || "/assets/maxi.svg";
  const name = (item) => item.displayName || item.author || item.authorName || "Maxi Friends employee";
  const username = (item) => item.username || item.authorUsername || "";
  const when = (value) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };

  function empty(message) {
    const el = document.createElement("div");
    el.className = "profile-activity-empty";
    const stamp = document.createElement("span");
    stamp.textContent = "MAXI FRIENDS • ACTIVITY FILE";
    const p = document.createElement("p");
    p.textContent = message;
    el.append(stamp, p);
    return el;
  }

  function card(item, kind) {
    const article = document.createElement("article");
    article.className = "stream-row profile-post profile-activity-card";

    const img = document.createElement("img");
    img.src = avatar(item);
    img.alt = "";

    const body = document.createElement("div");
    const heading = document.createElement("b");
    const handle = username(item);
    heading.textContent = `${name(item)} ${handle ? "@" + handle : ""} · ${when(item.createdAt)}`;

    const badge = document.createElement("span");
    badge.className = "activity-kind";
    badge.textContent = kind === "reposts" ? "REPOSTED" : "REPLIED";
    heading.prepend(badge);

    const copy = document.createElement("p");
    copy.textContent = item.body || item.text || item.comment || item.content || "";

    body.append(heading, copy);

    if (/^https:\/\/maxifriends\.com\/live\/clip\/\?id=[a-f0-9]{32}\.\d+\.\d+$/.test(item.mediaUrl)) {
      const link=document.createElement('a');
      link.href=item.mediaUrl;
      link.textContent='Watch clip';
      body.append(link);
    } else if (item.mediaUrl) {
      const media = document.createElement("img");
      media.className = "profile-post-media";
      media.src = item.mediaUrl;
      media.alt = "Post attachment";
      body.append(media);
    }

    const meta = document.createElement("small");
    if (kind === "reposts") {
      meta.textContent = `${item.likeCount || item.likes || 0} likes · ${item.commentCount || item.comments || 0} replies · ${item.repostCount || item.reposts || 0} reposts`;
    } else {
      meta.textContent = item.postBody ? `Reply to: ${item.postBody}` : "Floor reply";
    }
    body.append(meta);
    const authorId = Number(item.authorEmployeeId ?? item.employeeId);
    if (Number.isSafeInteger(authorId) && authorId > 0) {
      const author = document.createElement("a");
      author.className = "mf-author";
      author.href = "/people/" + authorId;
      img.alt = name(item) + " profile";
      img.width = img.height = 42;
      img.style.cssText = "object-fit:cover;border-radius:50%";
      author.append(img);
      article.append(author, body);
    } else article.append(img, body);
    return article;
  }

  async function getReposts() {
    const data = await api("/floor/posts?limit=100");
    return list(data, "items", "posts").filter((post) => post.reposted === true);
  }

  async function getReplies() {
    const data = await api("/floor/comments?mine=1&limit=100");
    return list(data, "items", "comments", "replies");
  }

  function ensureResults(stream) {
    let results = stream.querySelector(":scope > .profile-activity-results");
    if (!results) {
      results = document.createElement("div");
      results.className = "profile-activity-results";
      stream.append(results);
    }
    return results;
  }

  async function show(mode) {
    state.mode = mode;
    const stream = document.querySelector(".own-profile .profile-stream");
    if (!stream) return;
    const results = ensureResults(stream);
    if (mode === "posts") {
      stream.classList.remove("activity-filtering");
      results.replaceChildren();
      return;
    }
    stream.classList.add("activity-filtering");
    results.replaceChildren(empty("Checking your activity file…"));
    state.loading = true;
    try {
      const items = mode === "reposts" ? await getReposts() : await getReplies();
      if (state.mode !== mode || !results.isConnected) return;
      results.replaceChildren();
      if (!items.length) {
        results.append(empty(mode === "reposts" ? "Posts you repost will appear here." : "Replies you leave on the Floor will appear here."));
      } else {
        items.forEach((item) => results.append(card(item, mode)));
      }
    } catch (error) {
      if (state.mode !== mode || !results.isConnected) return;
      results.replaceChildren(empty(error?.message || "This activity could not be loaded."));
    } finally {
      state.loading = false;
    }
  }

  function enhanceProfile() {
    const tabs = document.querySelector(".own-profile .profile-tabs");
    if (!tabs || tabs.dataset.activityEnhanced) return;
    const postsButton = [...tabs.querySelectorAll("button")].find((button) => button.textContent.trim() === "Posts");
    if (!postsButton) return;

    tabs.dataset.activityEnhanced = "true";
    postsButton.classList.add("profile-posts-original");

    const activity = document.createElement("div");
    activity.className = "profile-activity-menu";

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "profile-activity-trigger";
    trigger.setAttribute("aria-label", "Show replies or reposts");
    trigger.setAttribute("aria-haspopup", "menu");
    trigger.setAttribute("aria-expanded", "false");
    trigger.innerHTML = '<i class="mi mi-more" aria-hidden="true"></i>';

    const menu = document.createElement("div");
    menu.className = "profile-activity-popover";
    menu.setAttribute("role", "menu");
    menu.hidden = true;

    [["replies", "Replies"], ["reposts", "Reposts"]].forEach(([mode, label]) => {
      const option = document.createElement("button");
      option.type = "button";
      option.setAttribute("role", "menuitem");
      option.textContent = label;
      option.addEventListener("click", () => {
        postsButton.click();
        show(mode);
        menu.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
      });
      menu.append(option);
    });

    const closeMenu = () => {
      menu.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
    };

    trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      const opening = menu.hidden;
      menu.hidden = !opening;
      trigger.setAttribute("aria-expanded", String(opening));
    });
    menu.addEventListener("click", (event) => event.stopPropagation());
    document.addEventListener("click", closeMenu);

    postsButton.addEventListener("click", () => {
      state.mode = "posts";
      show("posts");
      closeMenu();
    });

    [...tabs.querySelectorAll("button")].filter((button) => button !== postsButton).forEach((button) => {
      button.addEventListener("click", () => {
        state.mode = "posts";
        closeMenu();
      });
    });

    activity.append(trigger, menu);
    tabs.append(activity);
  }

  function ensureSignOut() {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    const profile = document.querySelector(".own-profile");
    if (!profile || profile.querySelector(".maxi-signout-button")) return;
    const host = profile.querySelector(".profile-actions") || profile.querySelector(".profile-identity");
    if (!host) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "maxi-signout-button";
    button.textContent = "Sign out";
    button.addEventListener("click", () => {
      if(window.MFAccount)return window.MFAccount.leave();
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem("maxi.guest.signin");
      sessionStorage.removeItem("maxi.auth.return");
      location.replace("/");
    });
    host.append(button);
  }

  function markClock() {
    const card = document.querySelector(".clock-card");
    if (!card || card.dataset.vintageClock) return;
    card.dataset.vintageClock = "true";
    const lamp = document.createElement("div");
    lamp.className = "time-clock-lamp";
    lamp.innerHTML = "<i></i><span>TIME RECORDER ONLINE</span>";
    card.prepend(lamp);
    const slot = document.createElement("div");
    slot.className = "time-card-slot";
    slot.setAttribute("aria-hidden", "true");
    slot.innerHTML = "<span>EMPLOYEE TIME CARD</span><b>MAXI FRIENDS</b>";
    card.prepend(slot);
  }


  /* Contextual back navigation for secondary Maxi Friends screens. */
  const backRoutes = [
    { test: /^\/work\/.+/, parent: "/work", label: "Back to Work Services" },
    { test: /^\/teams\/.+/, parent: "/teams", label: "Back to Teams" },
    { test: /^\/inbox\/.+/, parent: "/inbox", label: "Back to Inbox" },
    { test: /^\/people\/.+/, parent: "/quick-find", label: "Back to Quick Find" }
  ];

  function currentBackRoute() {
    const path = location.pathname.replace(/\/$/, "");
    return backRoutes.find((route) => route.test.test(path));
  }

  function enhanceBackNavigation() {
    const route = currentBackRoute();
    const existing = document.querySelector(".maxi-context-back");
    if (!route) {
      existing?.remove();
      return;
    }

    const page = document.querySelector("main .page, .app-main .page, .page");
    const heading = page?.querySelector(":scope > .page-head") || document.querySelector(".page-head");
    const host = page || heading?.parentElement;
    if (!host) return;

    let button = existing;
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.className = "maxi-context-back";
      button.innerHTML = '<span aria-hidden="true"><i class="mi mi-back" aria-hidden="true"></i></span><b></b>';
      button.addEventListener("click", () => {
        const target = button.dataset.parent;
        const referrer = document.referrer;
        const sameAppReferrer = referrer && new URL(referrer, location.href).origin === location.origin && new URL(referrer, location.href).pathname.startsWith("/");
        if (sameAppReferrer && history.length > 1) history.back();
        else location.assign(target);
      });
    }

    if (button.dataset.parent !== route.parent) button.dataset.parent = route.parent;
    const label = button.querySelector("b");
    if (label.textContent !== route.label) label.textContent = route.label;
    if (button.parentElement !== host || (heading && button.nextElementSibling !== heading)) {
      host.insertBefore(button, heading || host.firstChild);
    }
  }

  addEventListener("popstate", enhanceBackNavigation);

  let enhancementFrame = 0;
  const observer = new MutationObserver(() => {
    if (enhancementFrame) return;
    enhancementFrame = requestAnimationFrame(() => {
      enhancementFrame = 0;
      enhanceProfile();
      ensureSignOut();
      markClock();
      enhanceBackNavigation();
    });
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  enhanceProfile();
  ensureSignOut();
  markClock();
  enhanceBackNavigation();
})();
