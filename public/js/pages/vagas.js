import { api } from '../api.js';
import { initShell, escapeHtml, formatDateTime, showToast } from '../ui.js';

let currentUser = null;
let allVagas = [];
let selectedId = null;

function canPublishVagas() {
  return currentUser && ['empresa', 'escola'].includes(currentUser.role);
}

function getFilteredVagas() {
  const q = document.getElementById('filtroBusca').value.trim().toLowerCase();
  const area = document.getElementById('filtroArea').value;

  return allVagas.filter(v => {
    const matchesArea = !area || v.area === area;
    const matchesQuery =
      !q ||
      v.title.toLowerCase().includes(q) ||
      v.company.toLowerCase().includes(q) ||
      v.location.toLowerCase().includes(q);
    return matchesArea && matchesQuery;
  });
}

function renderVagas() {
  const filtered = getFilteredVagas();
  const listCol = document.getElementById('listaVagasColuna');
  const detailCol = document.getElementById('detalheVagaColuna');

  if (filtered.length === 0) {
    listCol.innerHTML = `
      <div class="panel empty-state" style="padding: 32px 20px;">
        <h3>Nenhuma vaga encontrada</h3>
        <p>${
          allVagas.length === 0
            ? canPublishVagas()
              ? 'Clique em "+ Publicar vaga" para registar a primeira oportunidade.'
              : 'Ainda não existem vagas publicadas pelas empresas parceiras.'
            : 'Tente ajustar os filtros de pesquisa.'
        }</p>
      </div>
    `;
    detailCol.innerHTML = `<p style="font-size: 0.875rem; color: var(--ink-muted);">Os detalhes da vaga selecionada aparecerão aqui.</p>`;
    return;
  }

  if (!filtered.some(v => v.id === selectedId)) {
    selectedId = filtered[0].id;
  }

  listCol.innerHTML = filtered.map(v => `
    <button type="button" class="vaga-item ${v.id === selectedId ? 'is-selected' : ''}" data-id="${v.id}">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
        <div style="font-family: var(--font-display); font-weight: 700; font-size: 0.9375rem; color: var(--ink);">${escapeHtml(v.title)}</div>
        <span class="badge badge-blue">${escapeHtml(v.area)}</span>
      </div>
      <div style="font-size: 0.8125rem; font-weight: 600; color: var(--accent); margin-top: 4px;">${escapeHtml(v.company)}</div>
      <div style="font-size: 0.75rem; color: var(--ink-muted); margin-top: 4px;">${escapeHtml(v.location)} • ${escapeHtml(v.hours)}</div>
    </button>
  `).join('');

  listCol.querySelectorAll('.vaga-item').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedId = Number(btn.dataset.id);
      renderVagas();
    });
  });

  const v = filtered.find(item => item.id === selectedId) || filtered[0];
  const isStudent = currentUser && currentUser.role === 'aluno';
  const canDelete = currentUser && (v.user_id === currentUser.id || currentUser.role === 'escola') && canPublishVagas();

  detailCol.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 18px;">
      <div style="border-bottom: 1px solid var(--border); padding-bottom: 18px;">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px;">
          <span class="badge badge-blue">${escapeHtml(v.area)}</span>
          <span style="font-size: 0.75rem; color: var(--ink-muted);">Publicada em ${escapeHtml(formatDateTime(v.created_at))}</span>
        </div>
        <h2 style="font-size: 1.5rem; margin-top: 12px;">${escapeHtml(v.title)}</h2>
        <div style="font-size: 0.9375rem; font-weight: 600; color: var(--ink-secondary); margin-top: 4px;">${escapeHtml(v.company)}</div>
        <div style="font-size: 0.8125rem; color: var(--ink-muted); margin-top: 6px;">
          ${escapeHtml(v.location)} • Carga horária: <strong style="color: var(--ink);">${escapeHtml(v.hours)}</strong>
        </div>
      </div>

      <div>
        <h3 style="font-size: 0.875rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ink-muted); margin-bottom: 8px;">Plano de atividades</h3>
        <p style="font-size: 0.9375rem; color: var(--ink); line-height: 1.65; white-space: pre-wrap;">${escapeHtml(v.description)}</p>
      </div>

      <div style="display: flex; flex-wrap: wrap; gap: 10px; padding-top: 8px;">
        ${isStudent ? `<button type="button" id="btnCandidatarVaga" class="btn btn-primary">Candidatar-se ao estágio</button>` : ''}
        ${canDelete ? `<button type="button" id="btnRemoverVaga" class="btn btn-danger-ghost">Remover vaga</button>` : ''}
      </div>
    </div>
  `;

  const btnApply = document.getElementById('btnCandidatarVaga');
  if (btnApply) {
    btnApply.addEventListener('click', async () => {
      btnApply.disabled = true;
      try {
        await api.applyVaga(v.id);
        showToast('Candidatura registada com sucesso');
        window.location.href = '/estagios.html';
      } catch (err) {
        showToast(err.message, true);
        btnApply.disabled = false;
      }
    });
  }

  const btnRemove = document.getElementById('btnRemoverVaga');
  if (btnRemove) {
    btnRemove.addEventListener('click', async () => {
      try {
        await api.deleteVaga(v.id);
        showToast('Vaga removida');
        await loadVagas();
      } catch (err) {
        showToast(err.message, true);
      }
    });
  }
}

async function loadVagas() {
  try {
    const res = await api.getVagas();
    allVagas = res.vagas || [];
    renderVagas();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function init() {
  // Strict authentication required for /vagas.html
  currentUser = await initShell({ activeNav: 'vagas', requireAuth: true });
  if (!currentUser) return;

  const params = new URLSearchParams(window.location.search);
  const paramId = Number(params.get('id'));
  if (paramId) selectedId = paramId;

  const btnToggle = document.getElementById('btnToggleFormVaga');
  const form = document.getElementById('formNovaVaga');

  // Strict RBAC: only empresa or escola can publish vagas
  if (!canPublishVagas()) {
    btnToggle.classList.add('hidden');
    form.classList.add('hidden');
  } else {
    const toggleForm = show => {
      if (typeof show === 'boolean') {
        form.classList.toggle('hidden', !show);
      } else {
        form.classList.toggle('hidden');
      }
    };

    btnToggle.addEventListener('click', () => toggleForm());
    document.getElementById('btnCloseFormVaga').addEventListener('click', () => toggleForm(false));
    document.getElementById('btnCancelFormVaga').addEventListener('click', () => toggleForm(false));

    if (currentUser.role === 'empresa') {
      document.getElementById('vagaEmpresa').value = currentUser.name;
    }

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = document.getElementById('btnSubmitVaga');
      btn.disabled = true;
      try {
        const payload = {
          title: document.getElementById('vagaTitulo').value.trim(),
          company: document.getElementById('vagaEmpresa').value.trim(),
          area: document.getElementById('vagaArea').value,
          location: document.getElementById('vagaLocal').value.trim(),
          hours: document.getElementById('vagaHoras').value.trim(),
          description: document.getElementById('vagaDesc').value.trim()
        };
        const { vaga } = await api.createVaga(payload);
        selectedId = vaga.id;
        form.reset();
        toggleForm(false);
        showToast('Vaga publicada com sucesso');
        await loadVagas();
      } catch (err) {
        showToast(err.message, true);
      } finally {
        btn.disabled = false;
      }
    });
  }

  document.getElementById('filtroBusca').addEventListener('input', renderVagas);
  document.getElementById('filtroArea').addEventListener('change', renderVagas);

  await loadVagas();
}

init();
