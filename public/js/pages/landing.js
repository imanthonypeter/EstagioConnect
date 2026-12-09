import { api } from '../api.js';
import { initShell, escapeHtml } from '../ui.js';

async function init() {
  const user = await initShell({ activeNav: 'landing', requireAuth: false });

  if (user) {
    document.querySelectorAll('[data-vagas-link]').forEach(el => {
      el.setAttribute('href', '/vagas.html');
    });
  }

  const container = document.getElementById('heroLiveVagas');
  try {
    const stats = await api.getPublicStats();
    if (user) {
      const { vagas } = await api.getVagas();
      if (vagas && vagas.length > 0) {
        container.innerHTML = vagas.slice(0, 4).map(v => `
          <a href="/vagas.html?id=${v.id}" class="bloom-vaga-pill">
            <span>${escapeHtml(v.title)}</span>
            <span class="badge badge-blue">${escapeHtml(v.area)}</span>
          </a>
        `).join('');
        return;
      }
    }

    container.innerHTML = `
      <span class="badge badge-blue">${stats.vagas} vagas disponíveis</span>
      <span class="badge badge-green">${stats.signedTermos} termos assinados</span>
      <a href="${user ? '/vagas.html' : '/conta.html?tab=entrar&next=/vagas.html'}" class="btn btn-secondary btn-sm">
        ${user ? 'Aceder às vagas' : 'Entrar para ver vagas'}
      </a>
    `;
  } catch {
    container.innerHTML = `
      <a href="/conta.html?tab=entrar&next=/vagas.html" class="btn btn-secondary btn-sm">Entrar para ver vagas</a>
    `;
  }
}

init();
