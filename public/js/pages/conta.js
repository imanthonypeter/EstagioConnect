import { api } from '../api.js';
import { showToast, initPageTransitions } from '../ui.js';

const HEADINGS = {
  entrar: {
    title: 'Bem-vindo de volta!',
    subtitle: 'Inicie sessão para gerir vagas, estágios e termos digitais.'
  },
  cadastrar: {
    title: 'Criar conta',
    subtitle: 'Registe o seu perfil de estudante, empresa ou escola.'
  },
  recuperar: {
    title: 'Recuperar acesso',
    subtitle: 'Defina uma nova palavra-passe para a sua conta registada.'
  }
};

const FORMS = {
  entrar: 'formEntrar',
  cadastrar: 'formCadastrar',
  recuperar: 'formRecuperar'
};

const SLIDES = [
  {
    title: 'Conecte a escola. Integre a empresa. Formalize o estágio.',
    desc: 'Da publicação da vaga técnica à assinatura eletrónica do Termo de Compromisso, tudo num fluxo único e auditável.'
  },
  {
    title: 'Vagas alinhadas com cada curso técnico.',
    desc: 'Empresas acolhedoras publicam oportunidades reais e estudantes submetem candidaturas acompanhadas pela coordenação.'
  },
  {
    title: 'Termo de Compromisso assinado no navegador.',
    desc: 'Formalize planos de estágio sem papelada dispersa, com código único de validação e registo cronológico.'
  }
];

let activeTab = 'entrar';
let switchTimer = null;

function applyStagger(formEl) {
  Array.from(formEl.children).forEach((child, idx) => {
    child.style.setProperty('--stagger', String(idx));
  });
}

function switchTab(nextTab, immediate = false) {
  if (!FORMS[nextTab] || (nextTab === activeTab && !immediate)) return;

  const prevEl = document.getElementById(FORMS[activeTab]);
  const nextEl = document.getElementById(FORMS[nextTab]);
  const headEl = document.querySelector('.auth-card-head');
  const meta = HEADINGS[nextTab] || HEADINGS.entrar;

  activeTab = nextTab;
  clearTimeout(switchTimer);

  if (immediate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    Object.values(FORMS).forEach(id => {
      const el = document.getElementById(id);
      el.classList.add('hidden');
      el.classList.remove('is-exiting', 'is-entering');
    });
    nextEl.classList.remove('hidden');
    document.getElementById('authHeading').textContent = meta.title;
    document.getElementById('authSubheading').textContent = meta.subtitle;
    return;
  }

  prevEl.classList.remove('is-entering');
  prevEl.classList.add('is-exiting');
  headEl.classList.add('is-switching');

  switchTimer = setTimeout(() => {
    prevEl.classList.add('hidden');
    prevEl.classList.remove('is-exiting');

    document.getElementById('authHeading').textContent = meta.title;
    document.getElementById('authSubheading').textContent = meta.subtitle;
    headEl.classList.remove('is-switching');

    applyStagger(nextEl);
    nextEl.classList.remove('hidden');
    nextEl.classList.add('is-entering');

    const firstInput = nextEl.querySelector('input, select');
    if (firstInput) firstInput.focus({ preventScroll: true });
  }, 140);
}

function setSlide(index) {
  const slide = SLIDES[index] || SLIDES[0];
  const contentEl = document.querySelector('.auth-slide-content');

  document.querySelectorAll('.auth-dot').forEach((dot, idx) => {
    dot.classList.toggle('is-active', idx === index);
  });

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.getElementById('authSlideTitle').textContent = slide.title;
    document.getElementById('authSlideDesc').textContent = slide.desc;
    return;
  }

  contentEl.classList.add('is-fading');
  setTimeout(() => {
    document.getElementById('authSlideTitle').textContent = slide.title;
    document.getElementById('authSlideDesc').textContent = slide.desc;
    contentEl.classList.remove('is-fading');
  }, 180);
}

function updateRegisterLabels() {
  const role = document.getElementById('cadTipo').value;
  const lblNome = document.getElementById('labelCadNome');
  const lblInst = document.getElementById('labelCadInst');
  const inpNome = document.getElementById('cadNome');
  const inpInst = document.getElementById('cadInst');

  if (role === 'aluno') {
    lblNome.textContent = 'Nome completo do estudante';
    inpNome.placeholder = 'Ex: Carlos Manuel';
    lblInst.textContent = 'Escola e curso técnico';
    inpInst.placeholder = 'Ex: Instituto Médio Politécnico • Informática';
  } else if (role === 'empresa') {
    lblNome.textContent = 'Nome da empresa';
    inpNome.placeholder = 'Ex: TechAngola Sistemas Lda';
    lblInst.textContent = 'NIF e setor de atividade';
    inpInst.placeholder = 'Ex: NIF 540123456 • Tecnologia';
  } else {
    lblNome.textContent = 'Nome da instituição ou orientador';
    inpNome.placeholder = 'Ex: Instituto Médio Politécnico';
    lblInst.textContent = 'Código institucional / Departamento';
    inpInst.placeholder = 'Ex: Coordenação de Estágios';
  }
}

function evaluateStrength(value) {
  const bar = document.getElementById('forcaBarra');
  const text = document.getElementById('forcaTexto');

  if (!value) {
    bar.style.width = '0%';
    text.textContent = 'Mín. 8 caracteres';
    return;
  }
  if (value.length < 8) {
    bar.style.width = '35%';
    bar.style.backgroundColor = '#DC2626';
    text.textContent = 'Fraca';
  } else if (value.length < 11) {
    bar.style.width = '70%';
    bar.style.backgroundColor = '#D97706';
    text.textContent = 'Média';
  } else {
    bar.style.width = '100%';
    bar.style.backgroundColor = '#006E54';
    text.textContent = 'Forte';
  }
}

async function init() {
  initPageTransitions();

  const params = new URLSearchParams(window.location.search);
  const nextUrl = params.get('next') || '/inicio.html';

  try {
    const res = await api.getMe();
    if (res?.user) {
      window.location.replace(nextUrl);
      return;
    }
  } catch {
    // Not logged in
  }

  const initialTab = params.get('tab');
  if (['entrar', 'cadastrar', 'recuperar'].includes(initialTab)) {
    switchTab(initialTab, true);
  }

  document.querySelectorAll('[data-switch]').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.switch));
  });
  document.getElementById('btnForgotLink').addEventListener('click', () => switchTab('recuperar'));
  document.getElementById('cadTipo').addEventListener('change', updateRegisterLabels);
  document.getElementById('cadSenha').addEventListener('input', e => evaluateStrength(e.target.value));

  // Password visibility toggles
  document.querySelectorAll('.btn-toggle-pw').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      if (!input) return;
      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';
      btn.setAttribute('aria-label', isPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe');
    });
  });

  // Left panel slide dots
  let slideIdx = 0;
  document.querySelectorAll('.auth-dot').forEach(dot => {
    dot.addEventListener('click', () => {
      slideIdx = Number(dot.dataset.slide);
      setSlide(slideIdx);
    });
  });
  setInterval(() => {
    slideIdx = (slideIdx + 1) % SLIDES.length;
    setSlide(slideIdx);
  }, 5500);

  // Login
  document.getElementById('formEntrar').addEventListener('submit', async e => {
    e.preventDefault();
    const alertBox = document.getElementById('authAlert');
    const btn = document.getElementById('btnSubmitLogin');
    alertBox.classList.add('hidden');
    btn.disabled = true;

    try {
      const email = document.getElementById('loginEmail').value.trim();
      const password = document.getElementById('loginSenha').value;
      const { user: loggedUser } = await api.login(email, password);
      showToast(`Sessão iniciada como ${loggedUser.name}`);
      window.location.href = nextUrl;
    } catch (err) {
      alertBox.textContent = err.message;
      alertBox.classList.remove('hidden');
      showToast(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  // Register
  document.getElementById('formCadastrar').addEventListener('submit', async e => {
    e.preventDefault();
    const alertBox = document.getElementById('cadAlert');
    const btn = document.getElementById('btnSubmitRegister');
    alertBox.classList.add('hidden');
    btn.disabled = true;

    try {
      const payload = {
        role: document.getElementById('cadTipo').value,
        name: document.getElementById('cadNome').value.trim(),
        institution: document.getElementById('cadInst').value.trim(),
        email: document.getElementById('cadEmail').value.trim(),
        password: document.getElementById('cadSenha').value
      };
      const { user: createdUser } = await api.register(payload);
      showToast(`Conta criada. Bem-vindo, ${createdUser.name}`);
      window.location.href = nextUrl;
    } catch (err) {
      alertBox.textContent = err.message;
      alertBox.classList.remove('hidden');
      showToast(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  // Recover
  document.getElementById('formRecuperar').addEventListener('submit', async e => {
    e.preventDefault();
    const alertBox = document.getElementById('recAlert');
    const btn = document.getElementById('btnSubmitRecover');
    alertBox.classList.add('hidden');
    btn.disabled = true;

    try {
      const email = document.getElementById('recEmail').value.trim();
      const newPassword = document.getElementById('recNovaSenha').value;
      await api.recover(email, newPassword);
      showToast('Palavra-passe atualizada com sucesso');
      e.target.reset();
      switchTab('entrar');
    } catch (err) {
      alertBox.textContent = err.message;
      alertBox.classList.remove('hidden');
      showToast(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });
}

init();
