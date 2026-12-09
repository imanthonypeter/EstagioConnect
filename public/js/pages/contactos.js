import { initShell, showToast } from '../ui.js';

async function init() {
  await initShell({ activeNav: 'contactos', requireAuth: false });

  const form = document.getElementById('formContacto');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = document.getElementById('btnEnviarContacto');
    btn.disabled = true;

    try {
      const payload = {
        name: document.getElementById('cNome').value.trim(),
        email: document.getElementById('cEmail').value.trim(),
        phone: document.getElementById('cTelefone').value.trim(),
        subject: document.getElementById('cAssunto').value,
        organization: document.getElementById('cOrg').value.trim(),
        message: document.getElementById('cMensagem').value.trim()
      };

      const res = await fetch('/api/contactos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Erro ao enviar mensagem.');

      form.reset();
      showToast(`Mensagem registada com sucesso (${data.refCode})`);
    } catch (err) {
      showToast(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });
}

init();
