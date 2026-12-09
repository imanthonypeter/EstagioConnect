import { initShell } from '../ui.js';

async function init() {
  await initShell({ activeNav: 'sobre', requireAuth: false });
}

init();
