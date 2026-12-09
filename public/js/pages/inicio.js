import { api } from '../api.js';
import { initShell, escapeHtml, getInitials, roleLabel, formatDateTime, showToast } from '../ui.js';

let currentUser = null;

async function loadData() {
  const [postsRes, vagasRes, estagiosRes] = await Promise.all([
    api.getPosts(),
    api.getVagas(),
    api.getEstagios()
  ]);

  document.getElementById('statVagasLeft').textContent = vagasRes.vagas.length;
  document.getElementById('statEstagiosLeft').textContent = estagiosRes.estagios.length;

  renderPosts(postsRes.posts);
  renderRecentVagas(vagasRes.vagas);
}

function renderPosts(posts) {
  const container = document.getElementById('feedLista');
  if (!posts || posts.length === 0) {
    container.innerHTML = `
      <div class="panel empty-state">
        <h3>Ainda não existem publicações</h3>
        <p>Partilhe a primeira atualização institucional acima ou explore as vagas disponíveis.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = posts.map(p => {
    const canDelete = currentUser && p.user_id === currentUser.id;
    return `
      <article class="panel post-card">
        <div class="post-header">
          <div class="post-author">
            <div class="user-avatar" style="width: 38px; height: 38px;">${escapeHtml(getInitials(p.author_name))}</div>
            <div>
              <div style="font-weight: 600; font-size: 0.9375rem;">${escapeHtml(p.author_name)}</div>
              <div style="font-size: 0.75rem; color: var(--ink-muted);">
                ${escapeHtml(roleLabel(p.author_role))} • ${escapeHtml(p.author_institution)} • ${escapeHtml(formatDateTime(p.created_at))}
              </div>
            </div>
          </div>
          ${canDelete ? `<button type="button" class="btn btn-danger-ghost btn-sm btn-del-post" data-id="${p.id}">Remover</button>` : ''}
        </div>
        <p class="post-content">${escapeHtml(p.content)}</p>
      </article>
    `;
  }).join('');

  container.querySelectorAll('.btn-del-post').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        await api.deletePost(btn.dataset.id);
        showToast('Publicação removida');
        await loadData();
      } catch (err) {
        showToast(err.message, true);
      }
    });
  });
}

function renderRecentVagas(vagas) {
  const container = document.getElementById('vagasLaterais');
  if (!vagas || vagas.length === 0) {
    container.innerHTML = `<p style="font-size: 0.8125rem; color: var(--ink-muted);">Nenhuma vaga publicada ainda.</p>`;
    return;
  }

  container.innerHTML = vagas.slice(0, 4).map(v => `
    <a href="/vagas.html?id=${v.id}" class="live-vaga-row" style="padding: 12px;">
      <div>
        <div style="font-weight: 600; font-size: 0.875rem;">${escapeHtml(v.title)}</div>
        <div style="font-size: 0.75rem; color: var(--ink-secondary);">${escapeHtml(v.company)}</div>
      </div>
      <span class="badge badge-blue">${escapeHtml(v.area)}</span>
    </a>
  `).join('');
}

async function init() {
  currentUser = await initShell({ activeNav: 'inicio', requireAuth: true });
  if (!currentUser) return;

  const initials = getInitials(currentUser.name);
  document.getElementById('avatarCard').textContent = initials;
  document.getElementById('avatarComposer').textContent = initials;
  document.getElementById('nomeCard').textContent = currentUser.name;
  document.getElementById('subtituloCard').textContent = currentUser.institution;
  document.getElementById('emailCard').textContent = currentUser.email;

  document.getElementById('formNovoPost').addEventListener('submit', async e => {
    e.preventDefault();
    const textarea = document.getElementById('textoPost');
    const btn = document.getElementById('btnPublicarPost');
    const content = textarea.value.trim();
    if (!content) return;

    btn.disabled = true;
    try {
      await api.createPost(content);
      textarea.value = '';
      showToast('Publicação partilhada');
      await loadData();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  await loadData();
}

init();
