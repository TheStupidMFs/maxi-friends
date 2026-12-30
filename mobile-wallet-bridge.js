(() => {
  const MOBILE_RE = /Android|iPhone|iPad|iPod/i;
  const isMobile = MOBILE_RE.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 900);
  const norm = (value) => String(value || "").replace(/\s+/g, " ").trim().toUpperCase();

  const icons = {
    android: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.6 9.48l1.84-3.18a.63.63 0 10-1.09-.63l-1.87 3.24A11.4 11.4 0 0012 8a11.4 11.4 0 00-4.48.91L5.65 5.67a.63.63 0 10-1.09.63L6.4 9.48A9.16 9.16 0 002.4 17h19.2a9.16 9.16 0 00-4-7.52zM7.6 14.2a1 1 0 110-2 1 1 0 010 2zm8.8 0a1 1 0 110-2 1 1 0 010 2z"/></svg>`,
    apple: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.05 12.54c-.02-2.28 1.86-3.39 1.95-3.44a4.19 4.19 0 00-3.3-1.79c-1.39-.15-2.74.83-3.45.83-.73 0-1.82-.81-3-.79a4.38 4.38 0 00-3.68 2.25c-1.6 2.77-.41 6.84 1.12 9.08.77 1.1 1.66 2.32 2.83 2.28 1.14-.05 1.57-.73 2.95-.73 1.37 0 1.77.73 2.96.7 1.23-.02 2-1.1 2.74-2.21a9.05 9.05 0 001.25-2.55 3.95 3.95 0 01-2.37-3.63zM14.8 5.84a4.04 4.04 0 00.92-2.9 4.12 4.12 0 00-2.67 1.38 3.84 3.84 0 00-.95 2.79 3.4 3.4 0 002.7-1.27z"/></svg>`
  };

  function upgradeStoreCards() {
    document.querySelectorAll("a,button,div").forEach((node) => {
      if (node.dataset.mmStoreIcon === "1") return;
      const text = norm(node.textContent);
      let type = "";
      if (text.includes("DOWNLOAD BETA APK") && text.includes("ANDROID")) type = "android";
      else if (text.includes("COMING SOON") && (text.includes("IOS") || text.includes("IPHONE"))) type = "apple";
      if (!type || node.children.length > 12) return;

      const candidates = [...node.querySelectorAll("svg")];
      const target = candidates.find((svg) => {
        const box = svg.getBoundingClientRect();
        return box.width > 20 && box.height > 20;
      });
      const host = target?.parentElement || [...node.children].find((el) => {
        const box = el.getBoundingClientRect();
        return box.width >= 38 && box.width <= 90 && box.height >= 38 && box.height <= 90;
      });
      if (!host) return;
      host.classList.add("mm-platform-mark", `mm-platform-mark--${type}`);
      host.innerHTML = icons[type];
      node.dataset.mmStoreIcon = "1";
    });
  }

  function closeSheet() {
    document.querySelector(".mm-wallet-sheet")?.remove();
    document.documentElement.classList.remove("mm-wallet-open");
  }

  function copyLink(button,current) {
    navigator.clipboard?.writeText(current).then(() => {
      const old = button.textContent;
      button.textContent = "LINK COPIED";
      setTimeout(() => (button.textContent = old), 1400);
    });
  }

  function showWalletSheet() {
    closeSheet();
    const back=sessionStorage.getItem('maxi.auth.return')||''
    const current = location.origin+'/?signin=wallet'+((back==='/maximalist/#daily'||/^\/(markets|live|shift|membership|desk|district|boiler|boardroom)\/?(\?|$)/.test(back))?'&back='+encodeURIComponent(back.split('#')[0]):'');
    const phantom = `https://phantom.app/ul/browse/${encodeURIComponent(current)}?ref=${encodeURIComponent(location.origin)}`;
    const solflare = `https://solflare.com/ul/v1/browse/${encodeURIComponent(current)}?ref=${encodeURIComponent(location.origin)}`;
    const sheet = document.createElement("div");
    sheet.className = "mm-wallet-sheet";
    sheet.innerHTML = `
      <button class="mm-wallet-backdrop" type="button" aria-label="Close wallet chooser"></button>
      <section class="mm-wallet-panel" role="dialog" aria-modal="true" aria-labelledby="mm-wallet-title">
        <div class="mm-wallet-handle"></div>
        <button class="mm-wallet-close" type="button" aria-label="Close">×</button>
        <p class="mm-wallet-kicker">MAXI FRIENDS</p>
        <h2 id="mm-wallet-title">OPEN IN YOUR WALLET</h2>
        <p class="mm-wallet-copy">Choose the wallet you use. Maxi Friends will reopen there so you can sign in.</p>
        <a class="mm-wallet-option mm-wallet-option--phantom" href="${phantom}">
          <span class="mm-wallet-logo"><i class="mi mi-wallet" aria-hidden="true"></i></span><span><strong>PHANTOM</strong><small>Open Maxi Friends</small></span><b><i class="mi mi-next" aria-hidden="true"></i></b>
        </a>
        <a class="mm-wallet-option mm-wallet-option--solflare" href="${solflare}">
          <span class="mm-wallet-logo"><i class="mi mi-wallet" aria-hidden="true"></i></span><span><strong>SOLFLARE</strong><small>Open Maxi Friends</small></span><b><i class="mi mi-next" aria-hidden="true"></i></b>
        </a>
        <button class="mm-wallet-copy-link" type="button">COPY LINK FOR ANOTHER WALLET</button>
        <p class="mm-wallet-safe">Signing in is free and never moves funds.</p>
      </section>`;
    sheet.querySelector(".mm-wallet-backdrop").addEventListener("click", closeSheet);
    sheet.querySelector(".mm-wallet-close").addEventListener("click", closeSheet);
    sheet.querySelector(".mm-wallet-copy-link").addEventListener("click", (e) => copyLink(e.currentTarget,current));
    document.body.appendChild(sheet);
    document.documentElement.classList.add("mm-wallet-open");
  }

  function hasInjectedSolanaWallet() {
    const providers = [
      window.phantom?.solana,
      window.solflare,
      window.backpack,
      window.solana,
    ].filter(Boolean);
    return providers.some((provider) =>
      typeof provider.connect === "function" &&
      (typeof provider.signMessage === "function" || provider.isPhantom || provider.isSolflare || provider.isBackpack)
    );
  }

  if (isMobile) {
    document.addEventListener("click", (event) => {
      const button = event.target.closest("button,a");
      if (!button || !norm(button.textContent).includes("CONNECT SOLANA WALLET")) return;
      // Inside a wallet browser, allow the actual Maxi connector to request the signature.
      if (hasInjectedSolanaWallet()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      showWalletSheet();
    }, true);
  }

  const observer = new MutationObserver(upgradeStoreCards);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  addEventListener("DOMContentLoaded", upgradeStoreCards);
  setTimeout(upgradeStoreCards, 700);
})();