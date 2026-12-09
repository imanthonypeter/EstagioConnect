import { api } from '../api.js';
import { initShell, escapeHtml, roleLabel, formatTime, showToast } from '../ui.js';

let currentUser = null;
let lastCount = -1;

function renderMessages(mensagens) {
  const box = document.getElementById('listaMensagensChat');
  if (!mensagens || mensagens.length === 0) {
    box.innerHTML = `
      <div class="empty-state" style="margin: auto;">
        <h3>Nenhuma mensagem enviada ainda</h3>
        <p>Inicie o acompanhamento escrevendo a primeira mensagem abaixo.</p>
      </div>
    `;
    return;
  }

  const shouldScroll = mensagens.length !== lastCount;
  lastCount = mensagens.length;

  box.innerHTML = mensagens.map(m => {
    const isMine = currentUser && m.user_id === currentUser.id;
    return `
      <div class="chat-msg ${isMine ? 'is-mine' : 'is-other'}">
        <div class="chat-meta">
          ${escapeHtml(m.author_name)} (${escapeHtml(roleLabel(m.author_role))}) • ${escapeHtml(formatTime(m.created_at))}
        </div>
        <div class="chat-bubble">${escapeHtml(m.content)}</div>
      </div>
    `;
  }).join('');

  if (shouldScroll) {
    box.scrollTop = box.scrollHeight;
  }
}

async function loadMessages() {
  try {
    const res = await api.getMensagens();
    renderMessages(res.mensagens || []);
  } catch (err) {
    showToast(err.message, true);
  }
}

async function init() {
  currentUser = await initShell({ activeNav: 'mensagens', requireAuth: true });
  if (!currentUser) return;

  document.getElementById('formMensagem').addEventListener('submit', async e => {
    e.preventDefault();
    const input = document.getElementById('inputMensagem');
    const btn = document.getElementById('btnEnviarMensagem');
    const content = input.value.trim();
    if (!content) return;

    btn.disabled = true;
    try {
      await api.sendMensagem(content);
      input.value = '';
      await loadMessages();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      btn.disabled = false;
      input.focus();
    }
  });

  await loadMessages();
  setInterval(loadMessages, 4000);
}

init();
