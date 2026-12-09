import { api } from './api.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getInitials(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .map(part => part[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'EC';
}

export function roleLabel(role) {
  const map = {
    aluno: 'Estudante',
    empresa: 'Empresa',
    escola: 'Instituição / Orientador'
  };
  return map[role] || role;
}

export function formatDateTime(isoStr) {
  if (!isoStr) return '—';
  const normalized = isoStr.includes('T') ? isoStr : isoStr.replace(' ', 'T') + 'Z';
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return isoStr;
  return date.toLocaleString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function formatTime(isoStr) {
  if (!isoStr) return '';
  const normalized = isoStr.includes('T') ? isoStr : isoStr.replace(' ', 'T') + 'Z';
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
}

let toastTimer = null;
export function showToast(message, isError = false) {
  let toast = document.getElementById('globalToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'globalToast';
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.innerHTML = `<span class="toast-dot"></span><span id="globalToastText"></span>`;
    document.body.appendChild(toast);
  }

  toast.classList.toggle('is-error', isError);
  document.getElementById('globalToastText').textContent = message;
  toast.classList.add('is-visible');

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 3200);
}

const LOGO_SVG = `
  <svg width="38" height="22" viewBox="0 0 140 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="48" cy="40" r="27" stroke="#1B66B1" stroke-width="9.5"/>
    <circle cx="48" cy="40" r="4.8" fill="#1B66B1"/>
    <circle cx="92" cy="40" r="27" stroke="#008264" stroke-width="9.5"/>
    <circle cx="92" cy="40" r="4.8" fill="#008264"/>
    <path d="M70 19.8C74.5 25.1 77.2 32.0 77.2 40C77.2 48.0 74.5 54.9 70 60.2" stroke="#1B66B1" stroke-width="9.5" stroke-linecap="round"/>
  </svg>
`;

export async function initShell({ activeNav = '', requireAuth = false } = {}) {
  let user = null;
  try {
    const res = await api.getMe();
    user = res.user;
  } catch {
    user = null;
  }

  if (requireAuth && !user) {
    const next = encodeURIComponent(window.location.pathname);
    window.location.replace(`/conta.html?tab=entrar&next=${next}`);
    return null;
  }

  const header = document.getElementById('siteHeader');
  if (header) {
    const navHtml = user
      ? `
        <nav class="nav-links" id="mainNavLinks" aria-label="Navegação principal">
          <a href="/inicio.html" class="nav-link ${activeNav === 'inicio' ? 'is-active' : ''}">Início</a>
          <a href="/vagas.html" class="nav-link ${activeNav === 'vagas' ? 'is-active' : ''}">Vagas</a>
          <a href="/estagios.html" class="nav-link ${activeNav === 'estagios' ? 'is-active' : ''}">Estágios</a>
          <a href="/mensagens.html" class="nav-link ${activeNav === 'mensagens' ? 'is-active' : ''}">Mensagens</a>
          <a href="/registos.html" class="nav-link ${activeNav === 'registos' ? 'is-active' : ''}">Registos</a>
        </nav>
        <div class="nav-actions">
          <div class="user-chip">
            <div class="user-avatar">${escapeHtml(getInitials(user.name))}</div>
            <div class="user-meta">
              <span class="user-name">${escapeHtml(user.name)}</span>
              <span class="user-role">${escapeHtml(roleLabel(user.role))}</span>
            </div>
          </div>
          <button type="button" id="btnLogout" class="btn btn-danger-ghost btn-sm">Sair</button>
          <button type="button" id="btnMobileMenu" class="mobile-menu-btn" aria-label="Abrir menu" aria-expanded="false">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          </button>
        </div>
      `
      : `
        <nav class="nav-links" id="mainNavLinks" aria-label="Navegação pública">
          <a href="/" class="nav-link ${activeNav === 'landing' ? 'is-active' : ''}">Início</a>
          <a href="/sobre.html" class="nav-link ${activeNav === 'sobre' ? 'is-active' : ''}">Sobre Nós</a>
          <a href="/faqs.html" class="nav-link ${activeNav === 'faqs' ? 'is-active' : ''}">FAQs</a>
          <a href="/contactos.html" class="nav-link ${activeNav === 'contactos' ? 'is-active' : ''}">Contactos</a>
        </nav>
        <div class="nav-actions">
          <a href="/conta.html?tab=entrar" class="btn btn-ghost btn-sm">Entrar</a>
          <a href="/conta.html?tab=cadastrar" class="btn btn-primary btn-sm">Criar conta</a>
          <button type="button" id="btnMobileMenu" class="mobile-menu-btn" aria-label="Abrir menu" aria-expanded="false">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          </button>
        </div>
      `;

    header.innerHTML = `
      <div class="wrap header-inner">
        <a href="${user ? '/inicio.html' : '/'}" class="brand-link">
          ${LOGO_SVG}
          <span class="brand-wordmark"><span class="blue">Estágio</span><span class="green">Connect</span></span>
        </a>
        ${navHtml}
      </div>
    `;

    const mobileBtn = document.getElementById('btnMobileMenu');
    const navLinks = document.getElementById('mainNavLinks');
    if (mobileBtn && navLinks) {
      mobileBtn.addEventListener('click', () => {
        const open = navLinks.classList.toggle('is-mobile-open');
        mobileBtn.setAttribute('aria-expanded', String(open));
      });
    }

    const logoutBtn = document.getElementById('btnLogout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        try {
          await api.logout();
          window.location.href = '/';
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }
  }

  const footer = document.getElementById('siteFooter');
  if (footer) {
    const vagasHref = user ? '/vagas.html' : '/conta.html?tab=entrar&next=/vagas.html';
    footer.innerHTML = `
      <div class="wrap">
        <div class="footer-grid">
          <div>
            <a href="${user ? '/inicio.html' : '/'}" class="brand-link">
              ${LOGO_SVG}
              <span class="brand-wordmark"><span class="blue">Estágio</span><span class="green">Connect</span></span>
            </a>
            <p class="footer-brand-desc">
              Plataforma institucional para gestão de estágios curriculares entre escolas técnicas, empresas acolhedoras e estudantes.
            </p>
          </div>

          <div>
            <div class="footer-col-title">Plataforma</div>
            <nav class="footer-col-list" aria-label="Links da plataforma">
              <a href="/" class="footer-link">Início</a>
              <a href="/sobre.html" class="footer-link">Sobre Nós</a>
              <a href="/faqs.html" class="footer-link">FAQs</a>
              <a href="/contactos.html" class="footer-link">Contactos</a>
            </nav>
          </div>

          <div>
            <div class="footer-col-title">Acesso</div>
            <nav class="footer-col-list" aria-label="Links de acesso">
              <a href="/conta.html?tab=entrar" class="footer-link">Entrar</a>
              <a href="/conta.html?tab=cadastrar" class="footer-link">Criar conta</a>
              <a href="${vagasHref}" class="footer-link">Área de vagas</a>
            </nav>
          </div>

          <div>
            <div class="footer-col-title">Legal</div>
            <nav class="footer-col-list" aria-label="Links legais">
              <a href="/termos.html" class="footer-link">Termos e Condições</a>
              <a href="/privacidade.html" class="footer-link">Política de Privacidade</a>
              <a href="/cookies.html" class="footer-link">Política de Cookies</a>
              <button type="button" id="btnManageCookies" class="footer-link">Gerir cookies</button>
            </nav>
          </div>
        </div>

        <div class="footer-bottom">
          <span>© 2026 EstágioConnect. Todos os direitos reservados.</span>
        </div>
      </div>
    `;
  }

  initCookieBanner();
  initPageTransitions();
  initSmoothScroll();
  return user;
}

export function initSmoothScroll() {
  if (window.__ecSmoothScrollBound) return;
  window.__ecSmoothScrollBound = true;

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.matchMedia('(pointer: coarse)').matches) return;

  let currentY = window.scrollY;
  let targetY = window.scrollY;
  let rafId = null;
  let lastTime = 0;
  let isTicking = false;

  const getMaxScroll = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

  const hasScrollableParent = el => {
    let node = el;
    while (node && node !== document.body && node !== document.documentElement) {
      const style = window.getComputedStyle(node);
      const overflowY = style.overflowY;
      if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 1) {
        return true;
      }
      node = node.parentElement;
    }
    return false;
  };

  const step = now => {
    if (!lastTime) lastTime = now;
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    // Frame-rate independent exponential damping (Lenis-style feel)
    const factor = 1 - Math.exp(-10.5 * dt);
    currentY += (targetY - currentY) * factor;

    isTicking = true;
    window.scrollTo(0, currentY);
    isTicking = false;

    if (Math.abs(targetY - currentY) > 0.35) {
      rafId = requestAnimationFrame(step);
    } else {
      isTicking = true;
      window.scrollTo(0, targetY);
      isTicking = false;
      currentY = targetY;
      rafId = null;
      lastTime = 0;
    }
  };

  const startLoop = () => {
    if (!rafId) {
      lastTime = 0;
      rafId = requestAnimationFrame(step);
    }
  };

  window.addEventListener(
    'wheel',
    e => {
      if (e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (hasScrollableParent(e.target)) return;

      e.preventDefault();
      let delta = e.deltaY;
      if (e.deltaMode === 1) delta *= 32;
      else if (e.deltaMode === 2) delta *= window.innerHeight;

      targetY = Math.min(getMaxScroll(), Math.max(0, targetY + delta));
      startLoop();
    },
    { passive: false }
  );

  // Sync if user drags scrollbar, uses keyboard, or anchor jumps
  window.addEventListener(
    'scroll',
    () => {
      if (!isTicking && !rafId) {
        currentY = window.scrollY;
        targetY = window.scrollY;
      }
    },
    { passive: true }
  );

  // Smooth anchor scrolling
  document.addEventListener('click', e => {
    const link = e.target.closest('a[href^="#"]');
    if (!link) return;
    const id = link.getAttribute('href').slice(1);
    if (!id) return;
    const targetEl = document.getElementById(id);
    if (!targetEl) return;

    e.preventDefault();
    const top = targetEl.getBoundingClientRect().top + window.scrollY - 72;
    targetY = Math.min(getMaxScroll(), Math.max(0, top));
    startLoop();
  });
}

export function initCookieBanner() {
  const CONSENT_KEY = 'ec_cookie_consent_v1';
  let banner = document.getElementById('ecCookieBanner');

  if (!banner) {
    banner = document.createElement('aside');
    banner.id = 'ecCookieBanner';
    banner.className = 'cookie-banner';
    banner.setAttribute('aria-label', 'Preferências de cookies');
    banner.innerHTML = `
      <div class="cookie-banner-copy">
        <strong>Cookies e sessão:</strong> Utilizamos cookies estritamente necessários para manter a sua sessão autenticada e melhorar a experiência na plataforma. Consulte a <a href="/cookies.html">Política de Cookies</a>.
      </div>
      <div class="cookie-banner-actions">
        <button type="button" id="btnCookieEssential" class="btn btn-secondary btn-sm">Apenas essenciais</button>
        <button type="button" id="btnCookieAccept" class="btn btn-primary btn-sm">Aceitar todos</button>
      </div>
    `;
    document.body.appendChild(banner);
  }

  const saveConsent = level => {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ level, savedAt: new Date().toISOString() }));
    banner.classList.remove('is-visible');
    showToast(level === 'all' ? 'Preferências de cookies guardadas' : 'Apenas cookies essenciais ativos');
  };

  document.getElementById('btnCookieEssential').addEventListener('click', () => saveConsent('essential'));
  document.getElementById('btnCookieAccept').addEventListener('click', () => saveConsent('all'));

  const manageBtn = document.getElementById('btnManageCookies');
  if (manageBtn) {
    manageBtn.addEventListener('click', () => {
      banner.classList.add('is-visible');
    });
  }

  if (!localStorage.getItem(CONSENT_KEY)) {
    requestAnimationFrame(() => {
      setTimeout(() => banner.classList.add('is-visible'), 250);
    });
  }
}

export function initPageTransitions() {
  if (window.__ecTransitionsBound) return;
  window.__ecTransitionsBound = true;

  // Reset leaving state on bfcache restore
  window.addEventListener('pageshow', () => {
    document.body.classList.remove('is-leaving');
  });

  // Clean fade-out fallback when native CSS @view-transition is not active
  document.addEventListener('click', e => {
    const link = e.target.closest('a[href]');
    if (!link) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.defaultPrevented) return;
    if (link.target && link.target !== '_self') return;

    const href = link.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;

    const url = new URL(href, window.location.origin);
    if (url.origin !== window.location.origin) return;
    if (url.pathname === window.location.pathname && url.hash) return;

    // Let native CSS @view-transition handle it if supported
    if ('onpagereveal' in window) return;

    e.preventDefault();
    document.body.classList.add('is-leaving');
    setTimeout(() => {
      window.location.href = url.href;
    }, 130);
  });
}
