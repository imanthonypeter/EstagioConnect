import { api } from '../api.js';
import { initShell, escapeHtml, formatDateTime, showToast } from '../ui.js';

let allRegistos = [];

function renderRegistos() {
  const q = document.getElementById('filtroRegistos').value.trim().toLowerCase();
  const filtered = allRegistos.filter(r =>
    !q ||
    r.author_name.toLowerCase().includes(q) ||
    r.action.toLowerCase().includes(q) ||
    r.ref_code.toLowerCase().includes(q)
  );

  const tbody = document.getElementById('tabelaRegistosBody');
  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" style="padding: 36px 16px; text-align: center; color: var(--ink-muted);">
          Sem registos correspondentes.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map(r => `
    <tr>
      <td style="font-size: 0.8125rem; color: var(--ink-secondary); white-space: nowrap;">${escapeHtml(formatDateTime(r.created_at))}</td>
      <td style="font-weight: 600;">${escapeHtml(r.author_name)}</td>
      <td>${escapeHtml(r.action)}</td>
      <td class="mono-code" style="color: var(--accent);">${escapeHtml(r.ref_code)}</td>
    </tr>
  `).join('');
}

async function init() {
  const user = await initShell({ activeNav: 'registos', requireAuth: true });
  if (!user) return;

  document.getElementById('filtroRegistos').addEventListener('input', renderRegistos);

  try {
    const res = await api.getRegistos();
    allRegistos = res.registos || [];
    renderRegistos();
  } catch (err) {
    showToast(err.message, true);
  }
}

init();
