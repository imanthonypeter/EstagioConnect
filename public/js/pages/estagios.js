import { api } from '../api.js';
import { initShell, escapeHtml, formatDateTime, showToast } from '../ui.js';

let currentUser = null;
let estagiosList = [];
let activeSignId = null;
let hasDrawn = false;

const canvas = document.getElementById('canvasAssinatura');
const ctx = canvas.getContext('2d');
let drawing = false;

function getPos(e) {
  const rect = canvas.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  return {
    x: (clientX - rect.left) * (canvas.width / rect.width),
    y: (clientY - rect.top) * (canvas.height / rect.height)
  };
}

function clearCanvas() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  hasDrawn = false;
}

canvas.addEventListener('mousedown', e => {
  drawing = true;
  hasDrawn = true;
  const p = getPos(e);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
});

canvas.addEventListener('mousemove', e => {
  if (!drawing) return;
  const p = getPos(e);
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#1B66B1';
  ctx.lineTo(p.x, p.y);
  ctx.stroke();
});

window.addEventListener('mouseup', () => {
  drawing = false;
});

canvas.addEventListener(
  'touchstart',
  e => {
    drawing = true;
    hasDrawn = true;
    const p = getPos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  },
  { passive: false }
);

canvas.addEventListener(
  'touchmove',
  e => {
    if (!drawing) return;
    e.preventDefault();
    const p = getPos(e);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1B66B1';
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  },
  { passive: false }
);

canvas.addEventListener('touchend', () => {
  drawing = false;
});

function openSignModal(id) {
  const item = estagiosList.find(e => e.id === id);
  if (!item) return;

  activeSignId = id;
  document.getElementById('documentoTermoPreview').innerHTML = `
    <div><strong>Termo de Compromisso #${item.id}</strong></div>
    <p style="margin-top: 6px;">
      Formalização do estágio curricular de <strong>${escapeHtml(item.student_name)}</strong> (${escapeHtml(item.school)}) referente à oportunidade <strong>${escapeHtml(item.vaga_title)} — ${escapeHtml(item.company)}</strong> (${escapeHtml(item.hours)}).
    </p>
  `;
  clearCanvas();
  document.getElementById('modalAssinatura').classList.add('is-open');
}

function closeSignModal() {
  document.getElementById('modalAssinatura').classList.remove('is-open');
  activeSignId = null;
}

function openViewModal(id) {
  const item = estagiosList.find(e => e.id === id);
  if (!item) return;

  document.getElementById('verTermoConteudo').innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center;">
      <strong>Termo #${item.id}</strong>
      <span class="mono-code badge badge-green">${escapeHtml(item.ref_code)}</span>
    </div>
    <p style="margin-top: 8px;">
      Estudante: <strong>${escapeHtml(item.student_name)}</strong> (${escapeHtml(item.school)})<br/>
      Vaga: <strong>${escapeHtml(item.vaga_title)}</strong> — ${escapeHtml(item.company)} (${escapeHtml(item.hours)})<br/>
      Assinado por: <strong>${escapeHtml(item.signed_by || '—')}</strong> em ${escapeHtml(formatDateTime(item.signed_at))}
    </p>
  `;

  const imgBox = document.getElementById('verTermoAssinaturaImg');
  if (item.signature_data) {
    imgBox.innerHTML = `<img src="${escapeHtml(item.signature_data)}" alt="Assinatura eletrónica" style="max-height: 120px; margin-inline: auto;" />`;
  } else {
    imgBox.innerHTML = `<span style="font-size: 0.8125rem; color: var(--ink-muted);">Assinatura registada</span>`;
  }

  document.getElementById('modalVerTermo').classList.add('is-open');
}

function closeViewModal() {
  document.getElementById('modalVerTermo').classList.remove('is-open');
}

function renderEstagios() {
  const tbody = document.getElementById('tabelaEstagiosBody');
  if (!estagiosList || estagiosList.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5">
          <div class="empty-state" style="padding: 36px 16px;">
            <h3>Nenhum estágio ou candidatura registada</h3>
            <p>Explore as vagas disponíveis e submeta a primeira candidatura para iniciar o processo de formalização.</p>
            <a href="/vagas.html" class="btn btn-primary btn-sm">Ir para vagas</a>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = estagiosList.map(item => `
    <tr>
      <td>
        <div style="font-weight: 600;">${escapeHtml(item.student_name)}</div>
        <div style="font-size: 0.75rem; color: var(--ink-muted);">${escapeHtml(item.school)}</div>
      </td>
      <td>
        <div style="font-weight: 500;">${escapeHtml(item.vaga_title)}</div>
        <div style="font-size: 0.75rem; color: var(--ink-muted);">${escapeHtml(item.company)} • ${escapeHtml(item.hours)}</div>
      </td>
      <td>
        <span class="badge ${item.signed ? 'badge-green' : 'badge-amber'}">${escapeHtml(item.status)}</span>
      </td>
      <td class="mono-code">${escapeHtml(item.ref_code)}</td>
      <td style="text-align: right;">
        ${
          !item.signed
            ? currentUser && ['empresa', 'escola'].includes(currentUser.role)
              ? `<button type="button" class="btn btn-emerald btn-sm btn-open-sign" data-id="${item.id}">Aprovar e assinar</button>`
              : `<span class="badge badge-neutral">Aguarda validação</span>`
            : `<button type="button" class="btn btn-secondary btn-sm btn-view-signed" data-id="${item.id}">Ver termo</button>`
        }
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('.btn-open-sign').forEach(btn => {
    btn.addEventListener('click', () => openSignModal(Number(btn.dataset.id)));
  });
  tbody.querySelectorAll('.btn-view-signed').forEach(btn => {
    btn.addEventListener('click', () => openViewModal(Number(btn.dataset.id)));
  });
}

async function loadEstagios() {
  try {
    const res = await api.getEstagios();
    estagiosList = res.estagios || [];
    renderEstagios();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function init() {
  currentUser = await initShell({ activeNav: 'estagios', requireAuth: true });
  if (!currentUser) return;

  document.getElementById('btnFecharModal').addEventListener('click', closeSignModal);
  document.getElementById('btnLimparAssinatura').addEventListener('click', clearCanvas);
  document.getElementById('btnFecharVerTermo').addEventListener('click', closeViewModal);

  document.getElementById('btnConfirmarAssinatura').addEventListener('click', async () => {
    if (!activeSignId) return;
    if (!hasDrawn) {
      showToast('Desenhe a assinatura no campo indicado', true);
      return;
    }
    const btn = document.getElementById('btnConfirmarAssinatura');
    btn.disabled = true;
    try {
      const signatureData = canvas.toDataURL('image/png');
      await api.signEstagio(activeSignId, signatureData);
      closeSignModal();
      showToast('Termo aprovado e assinado com sucesso');
      await loadEstagios();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  await loadEstagios();
}

init();
