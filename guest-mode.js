(() => {
  const SESSION_KEY = 'maxi.employee.session.v1';
  const SIGNIN_KEY = 'maxi.guest.signin';
  const RETURN_KEY = 'maxi.auth.return';
  const isGuest = () => !localStorage.getItem(SESSION_KEY);

  function openSignIn() {
    sessionStorage.setItem(RETURN_KEY, location.pathname + location.search + location.hash);
    sessionStorage.setItem(SIGNIN_KEY, '1');
    window.location.assign('/');
  }

  function continueAsGuest() {
    sessionStorage.removeItem(SIGNIN_KEY);
    sessionStorage.removeItem('mf.pendingWatch');
    let destination = sessionStorage.getItem(RETURN_KEY) || '/';
    if (protectedRoutes.test(destination) || destination.includes('watchlist=1')) destination = '/';
    sessionStorage.removeItem(RETURN_KEY);
    window.location.assign(destination);
  }

  function ensureModal() {
    let modal = document.querySelector('.guest-auth-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.className = 'guest-auth-modal';
    modal.hidden = true;
    modal.innerHTML = `
      <button class="guest-auth-backdrop" type="button" aria-label="Close sign-in"></button>
      <section role="dialog" aria-modal="true" aria-labelledby="guest-auth-title">
        <button class="guest-auth-close" type="button" aria-label="Close">×</button>
        <small>JOIN THE NETWORK</small>
        <h2 id="guest-auth-title">Sign in to participate.</h2>
        <p>Browsing is open. Connect your wallet when you want to post, follow, message, apply, stream or build your reputation.</p>
        <button class="guest-auth-primary" type="button">SIGN IN WITH WALLET →</button>
        <button class="guest-auth-secondary" type="button">KEEP BROWSING</button>
        <span>Free sign-in · No transaction · Never share your seed phrase</span>
      </section>`;
    document.body.appendChild(modal);
    const close = () => { modal.hidden = true; document.body.classList.remove('guest-modal-open'); };
    modal.querySelector('.guest-auth-backdrop').addEventListener('click', close);
    modal.querySelector('.guest-auth-close').addEventListener('click', close);
    modal.querySelector('.guest-auth-primary').addEventListener('click', openSignIn);
    modal.querySelector('.guest-auth-secondary').addEventListener('click', close);
    return modal;
  }

  function showPrompt() {
    const modal = ensureModal();
    modal.hidden = false;
    document.body.classList.add('guest-modal-open');
  }

  function decorateApp() {
    const signinMode = isGuest() && sessionStorage.getItem(SIGNIN_KEY) && location.pathname === '/';
    document.body.classList.toggle('maxi-wallet-signin', Boolean(signinMode));

    if (isGuest() && protectedRoutes.test(location.pathname)) {
      sessionStorage.setItem(RETURN_KEY, location.pathname + location.search + location.hash);
      sessionStorage.setItem(SIGNIN_KEY, '1');
      window.location.replace('/');
      return;
    }

    if (!isGuest()) {
      document.body.classList.remove('maxi-guest');
      sessionStorage.removeItem(SIGNIN_KEY);
      const destination = sessionStorage.getItem(RETURN_KEY);
      if (destination && destination !== '/' && location.pathname === '/') {
        sessionStorage.removeItem(RETURN_KEY);
        window.location.replace(destination);
      }
      return;
    }
    document.body.classList.add('maxi-guest');

    document.querySelectorAll('.primary-nav a[href="/profile"], .clock-button, .utility-label, .utility-nav, .manager-link, .sidebar-upgrade').forEach(element => {
      element.setAttribute('aria-hidden', 'true');
      element.setAttribute('tabindex', '-1');
    });

    const topbar = document.querySelector('.topbar');
    if (topbar && !topbar.querySelector('.guest-top-actions')) {
      const actions = document.createElement('div');
      actions.className = 'guest-top-actions';
      actions.innerHTML = '<button type="button" data-guest-signin>SIGN IN</button><button type="button" class="guest-create" data-guest-signin>START CREATING</button>';
      actions.querySelectorAll('[data-guest-signin]').forEach(button => button.addEventListener('click', showPrompt));
      topbar.appendChild(actions);
    }

    const card = document.querySelector('.welcome-card');
    if (card && signinMode) {
      if (!card.querySelector('.wallet-signin-brand')) {
        const brand = document.createElement('div');
        brand.className = 'wallet-signin-brand';
        brand.innerHTML = '<img src="/assets/maxi-mart-social-icon.png" alt="Maxi Friends"><span>MAXI FRIENDS</span><h1>Sign in to Maxi Friends</h1><p>Connect your Solana wallet to create, follow, message and stream. Signing in is free and never moves funds.</p>';
        card.prepend(brand);
      }
    }
    if (card && signinMode && !card.querySelector('.guest-browse-button')) {
      const browse = document.createElement('button');
      browse.type = 'button';
      browse.className = 'guest-browse-button';
      browse.textContent = 'CONTINUE AS GUEST';
      browse.addEventListener('click', continueAsGuest);
      card.appendChild(browse);
    }
  }

  const protectedRoutes = /^\/(inbox|holder-chat|profile|connections|career|wallet|alerts|clock-in|manager|creator-studio)(\/|$)/;
  const protectedAction = /^(offer a service|my work desk|post|reply|comment|like|repost|apply|join|follow|unfollow|interested|skip|pass|message|inquire|clock in|start creating|create|publish|fund|hire|book|save|bookmark|send|connect wallet|notify me)/i;

  document.addEventListener('click', event => {
    if (!isGuest()) return;
    const target = event.target.closest('a,button');
    if (!target || target.closest('.guest-auth-modal') || target.matches('[data-guest-signin],.guest-browse-button')) return;
    if(target.matches('.reply-action'))return;
    const href = target.getAttribute('href') || '';
    const label = (target.textContent || '').trim().replace(/\s+/g, ' ');
    const protectedSelector = target.matches('.clock-button,.top-icon,.top-profile,.profile-chip,.signout,.composer button,.comments-panel footer button,.follow-back,.send-button,.post-actions button,.post-action,.quick-actions button,.team-actions button,.profile-actions button');
    if (protectedRoutes.test(href) || protectedSelector || protectedAction.test(label)) {
      event.preventDefault();
      event.stopPropagation();
      if(target.closest('.mf-menu'))target.closest('.mf-menu').close()
      showPrompt();
    }
  }, true);

  const observer = new MutationObserver(decorateApp);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', decorateApp);
  decorateApp();
})();
