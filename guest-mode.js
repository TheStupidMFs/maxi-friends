(() => {
  const SESSION_KEY = 'maxi.employee.session.v1';
  const SIGNIN_KEY = 'maxi.guest.signin';
  const RETURN_KEY = 'maxi.auth.return';
  const isGuest = () => !localStorage.getItem(SESSION_KEY);

  function openSignIn() {
    if(window.maxiSignIn)return window.maxiSignIn()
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
    window.location.assign(new URL(destination, location.origin).origin===location.origin?destination:"/");
  }

  function ensureModal() {
    let modal = document.querySelector('.guest-auth-modal');
    if (modal) return modal;
    modal = document.createElement('dialog');
    modal.className = 'guest-auth-modal';
    modal.setAttribute('aria-labelledby', 'guest-auth-title');
    modal.setAttribute('aria-describedby', 'guest-auth-info');
    modal.innerHTML = `
      <div class="guest-auth-grip">
        <img src="/assets/maxi-wordmark.svg" width="82" height="29" alt="Maxi Friends">
        <button class="guest-auth-close" type="button" aria-label="Close sign-in">
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4l12 12M4 16 16 4" stroke="currentColor" stroke-width="2"/></svg>
        </button>
      </div>
      <div class="guest-art" aria-hidden="true">
        <svg viewBox="0 0 300 90" fill="none">
          <path d="M5 65 47 43 68 51 114 26 174 48 218 26 244 37 292 8m-16 1 16-1-3 16" stroke="#1943dc" stroke-width="3" stroke-linejoin="round"/>
          <path fill="#ffd328" d="M59 0q1 16 15 16-14 1-15 16-1-15-16-16Q58 16 59 0M245 47q2 13 14 14-12 1-14 14-1-13-14-14 13-1 14-14"/>
        </svg>
        <img src="/assets/Icy.jpg" alt=""><img src="/assets/Fooly.jpg" alt=""><img src="/assets/konrad.jpg" alt="">
      </div>
      <h2 id="guest-auth-title" tabindex="-1" autofocus>Join the <em>Floor.</em></h2>
      <p id="guest-auth-info">Sign in with Google, email or your wallet to join the conversation.</p>
      <button class="guest-auth-primary" type="button">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M20 7H5a2 2 0 0 1 0-4h13v4M3 5v14q0 2 2 2h15v-5m0-9v4m1 0h-5a2.5 2.5 0 0 0 0 5h5z"/></svg>
        Sign in with wallet
      </button>
      <button class="guest-auth-secondary" type="button">Keep browsing</button>
      <small>Free sign-in · No transaction<br>Never share your seed phrase.<br>By signing in you confirm you’re 18+ and agree to the <a href="/terms/">Terms</a>. See our <a href="/privacy/">Privacy Policy</a> or <a href="/support/">get help</a>.</small>`;
    document.body.appendChild(modal);
    const close = () => modal.close();
    const grip = modal.querySelector('.guest-auth-grip');
    let start;
    grip.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0 || e.target.closest('button')) return;
      start = e.clientY;
      grip.setPointerCapture(e.pointerId);
    });
    grip.addEventListener('pointermove', e => {
      if (start != null && grip.hasPointerCapture(e.pointerId)) {
        modal.style.transform = 'translateY(' + Math.max(0, e.clientY - start) + 'px)';
      }
    });
    grip.addEventListener('pointerup', e => {
      if (start != null && grip.hasPointerCapture(e.pointerId) && e.clientY - start > 65) close();
    });
    grip.addEventListener('lostpointercapture', () => { start = null; modal.style.transform = ''; });
    modal.addEventListener('click', e => {
      if (e.target !== modal) return;
      const r = modal.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
    });
    modal.querySelector('.guest-auth-close').addEventListener('click', close);
    modal.querySelector('.guest-auth-primary').addEventListener('click', openSignIn);
    modal.querySelector('.guest-auth-secondary').addEventListener('click', close);
    return modal;
  }

  function showPrompt() {
    if(window.maxiSignIn)return window.maxiSignIn()
    ensureModal().showModal();
  }

  // Several shell updates can land before a slow sign-in navigation
  // commits. Issuing replace again cancels the previous request.
  let signInPending = false;
  function decorateApp() {
    const signinMode = isGuest() && sessionStorage.getItem(SIGNIN_KEY) && location.pathname === '/';
    document.body.classList.toggle('maxi-wallet-signin', Boolean(signinMode));

    // The wallet prompt is replaced in place by the new-profile form.
    const wallet = signinMode && window.maxiSignIn && document.querySelector('.mf-entrance .mf-entry > button.mf-enter');
    const account = document.getElementById('mf-use-account');
    if (!wallet) {
      account?.remove();
    } else if (!account) {
      const hint = wallet.parentElement.querySelector(':scope > small');
      if (hint) {
        hint.id = 'mf-wallet-hint';
        wallet.setAttribute('aria-describedby', hint.id);
      }
      const other = document.createElement('button');
      other.id = 'mf-use-account';
      other.type = 'button';
      other.textContent = 'Use email or Google';
      other.onclick = showPrompt;
      (hint || wallet).after(other);
    }
    if (isGuest() && protectedRoutes.test(location.pathname)) {
      if (signInPending) return;
      sessionStorage.setItem(RETURN_KEY, location.pathname + location.search + location.hash);
      sessionStorage.setItem(SIGNIN_KEY, '1');
      sessionStorage.setItem('mf.chooseLogin', '1');
      signInPending = true;
      window.location.replace('/');
      return;
    }

    if (!isGuest()) {
      document.body.classList.remove('maxi-guest');
      sessionStorage.removeItem(SIGNIN_KEY);
      const destination = sessionStorage.getItem(RETURN_KEY);
      if (destination && destination !== '/' && location.pathname === '/' && new URL(destination,location.origin).origin===location.origin) {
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
      actions.innerHTML = '<button type="button" class="guest-create" data-guest-signin>Sign in</button>';
      actions.querySelectorAll('[data-guest-signin]').forEach(button => button.addEventListener('click', openSignIn));
      topbar.appendChild(actions);
    }

  }

  document.addEventListener('click',event=>{
    if(event.target.closest('[data-explore-floor]'))continueAsGuest()
  })

  const protectedRoutes = /^\/(inbox|holder-chat|profile|connections|career|wallet|alerts|clock-in|manager|creator-studio)(\/|$)/;
  const protectedAction = /^(request to join|offer a service|my work desk|post|reply|comment|like|repost|apply|join|follow|unfollow|interested|skip|pass|message|inquire|clock in|start creating|create|publish|fund|hire|book|save|bookmark|send|connect wallet|notify me)/i;

  document.addEventListener('click', event => {
    if (!isGuest()) return;
    const target = event.target.closest('a,button');
    if (!target || target.closest('.mf-entrance,.mf-pane6') || target.closest('.guest-auth-modal') || target.matches('[data-guest-signin],.guest-browse-button')) return;
    if(target.matches('button[data-shake],.reply-action, .share-action, .floor-thread [data-kind], .mint-upgrade-link, .sidebar-upgrade, a[target="_blank"]') || target.closest('.mf-holder-choice'))return;
    if(target.closest('.profile-page .ps-tabs,.profile-page .ps-more,.profile-page .profile-tabs,.profile-page .ps-card'))return;
    if(/^\/people\/\d+/.test(target.getAttribute('href') || ''))return;
    const href = target.getAttribute('href') || '';
    const label = (target.textContent || '').trim().replace(/\s+/g, ' ');
    const protectedSelector = target.matches('.clock-button,.top-icon,.top-profile,.profile-chip,.signout,.composer button,.comments-panel footer button,.follow-back,.send-button,.post-actions button,.post-action,.quick-actions button,.team-actions button,.profile-actions button');
    if (protectedRoutes.test(href) || protectedSelector || protectedAction.test(label)) {
      event.preventDefault();
      event.stopPropagation();
      if(protectedRoutes.test(href)&&target.origin===location.origin)sessionStorage.setItem(RETURN_KEY,href)
      if(target.closest('.mf-menu'))target.closest('.mf-menu').close()
      showPrompt();
    }
  }, true);

  const observer = new MutationObserver(decorateApp);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', decorateApp);
  decorateApp();
})();
