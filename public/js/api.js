async function request(url, options = {}) {
  const config = {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  };

  const response = await fetch(url, config);
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const err = new Error(data?.error || `Erro na requisição (${response.status})`);
    err.status = response.status;
    err.code = data?.code || null;
    throw err;
  }

  return data;
}

export const api = {
  getPublicStats: () => request('/api/stats/public'),

  getMe: () => request('/api/auth/me'),
  login: (email, password) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  register: (payload) =>
    request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  recover: (email, newPassword) =>
    request('/api/auth/recover', { method: 'POST', body: JSON.stringify({ email, newPassword }) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),

  getPosts: () => request('/api/posts'),
  createPost: (content) =>
    request('/api/posts', { method: 'POST', body: JSON.stringify({ content }) }),
  deletePost: (id) => request(`/api/posts/${id}`, { method: 'DELETE' }),

  getVagas: () => request('/api/vagas'),
  createVaga: (payload) =>
    request('/api/vagas', { method: 'POST', body: JSON.stringify(payload) }),
  deleteVaga: (id) => request(`/api/vagas/${id}`, { method: 'DELETE' }),

  getEstagios: () => request('/api/estagios'),
  applyVaga: (vagaId) =>
    request('/api/estagios', { method: 'POST', body: JSON.stringify({ vagaId }) }),
  signEstagio: (id, signatureData) =>
    request(`/api/estagios/${id}/sign`, { method: 'POST', body: JSON.stringify({ signatureData }) }),

  getMensagens: () => request('/api/mensagens'),
  sendMensagem: (content, channel = 'geral') =>
    request('/api/mensagens', { method: 'POST', body: JSON.stringify({ content, channel }) }),

  getRegistos: () => request('/api/registos')
};
