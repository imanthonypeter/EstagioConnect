const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const db = require('./db/database');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const SESSION_TTL_DAYS = 7;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

// --- Helpers ---
function sendJson(res, statusCode, data, extraHeaders = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(payload);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    const MAX_BYTES = 1024 * 1024; // 1 MB
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      cookies[key] = decodeURIComponent(val);
    }
  }
  return cookies;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

function verifyPassword(password, salt, expectedHash) {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function generateRefCode(prefix = 'EC') {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function addRegisto(userId, authorName, action, refCode = generateRefCode()) {
  const stmt = db.prepare(
    `INSERT INTO registos (user_id, author_name, action, ref_code) VALUES (?, ?, ?, ?)`
  );
  stmt.run(userId ?? null, authorName, action, refCode);
  return refCode;
}

function getAuthUser(req) {
  const cookies = parseCookies(req);
  const token = cookies.ec_session;
  if (!token) return null;

  const row = db.prepare(`
    SELECT u.id, u.name, u.institution, u.email, u.role, u.created_at, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);

  if (!row) return null;
  if (new Date(row.expires_at) <= new Date()) {
    db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    institution: row.institution,
    email: row.email,
    role: row.role,
    created_at: row.created_at,
    token
  };
}

function createSessionCookie(token, maxAgeSeconds) {
  return `ec_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

function clearSessionCookie() {
  return `ec_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`;
}

// --- API Router ---
async function handleApi(req, res, pathname) {
  const method = req.method;

  // Health
  if (method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, timestamp: new Date().toISOString() });
  }

  // Public platform stats (100% real from SQLite)
  if (method === 'GET' && pathname === '/api/stats/public') {
    const usersCount = db.prepare(`SELECT COUNT(*) as c FROM users`).get().c;
    const vagasCount = db.prepare(`SELECT COUNT(*) as c FROM vagas`).get().c;
    const estagiosCount = db.prepare(`SELECT COUNT(*) as c FROM estagios`).get().c;
    const signedCount = db.prepare(`SELECT COUNT(*) as c FROM estagios WHERE signed = 1`).get().c;
    return sendJson(res, 200, {
      users: usersCount,
      vagas: vagasCount,
      estagios: estagiosCount,
      signedTermos: signedCount
    });
  }

  // Auth: Me
  if (method === 'GET' && pathname === '/api/auth/me') {
    const user = getAuthUser(req);
    if (!user) return sendJson(res, 401, { error: 'Não autenticado.' });
    const { token, ...safeUser } = user;
    return sendJson(res, 200, { user: safeUser });
  }

  // Auth: Register
  if (method === 'POST' && pathname === '/api/auth/register') {
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim();
    const institution = String(body.institution || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const role = String(body.role || '');

    if (!name || !institution || !email || password.length < 8) {
      return sendJson(res, 400, { error: 'Preencha todos os campos obrigatórios. A palavra-passe deve ter pelo menos 8 caracteres.' });
    }
    if (!['aluno', 'empresa', 'escola'].includes(role)) {
      return sendJson(res, 400, { error: 'Tipo de conta inválido.' });
    }

    const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
    if (existing) {
      return sendJson(res, 409, { error: 'Já existe uma conta registada com este e-mail.' });
    }

    const { hash, salt } = hashPassword(password);
    const result = db.prepare(`
      INSERT INTO users (name, institution, email, password_hash, password_salt, role)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(name, institution, email, hash, salt, role);

    const userId = Number(result.lastInsertRowid);
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86400 * 1000).toISOString();
    db.prepare(`INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)`).run(token, userId, expiresAt);

    addRegisto(userId, name, `Nova conta registada: ${name} (${email})`);

    return sendJson(
      res,
      201,
      { user: { id: userId, name, institution, email, role } },
      { 'Set-Cookie': createSessionCookie(token, SESSION_TTL_DAYS * 86400) }
    );
  }

  // Auth: Login
  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!email || !password) {
      return sendJson(res, 400, { error: 'Introduza o e-mail e a palavra-passe.' });
    }

    const user = db.prepare(`SELECT * FROM users WHERE email = ?`).get(email);
    if (!user) {
      return sendJson(res, 404, { error: 'Nenhuma conta encontrada com este e-mail.', code: 'ACCOUNT_NOT_FOUND' });
    }

    if (!verifyPassword(password, user.password_salt, user.password_hash)) {
      return sendJson(res, 401, { error: 'Palavra-passe incorreta.' });
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86400 * 1000).toISOString();
    db.prepare(`INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)`).run(token, user.id, expiresAt);

    addRegisto(user.id, user.name, `Início de sessão efetuado por ${user.name}`);

    return sendJson(
      res,
      200,
      {
        user: {
          id: user.id,
          name: user.name,
          institution: user.institution,
          email: user.email,
          role: user.role
        }
      },
      { 'Set-Cookie': createSessionCookie(token, SESSION_TTL_DAYS * 86400) }
    );
  }

  // Auth: Recover password
  if (method === 'POST' && pathname === '/api/auth/recover') {
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const newPassword = String(body.newPassword || '');

    if (!email || newPassword.length < 8) {
      return sendJson(res, 400, { error: 'Introduza o e-mail e uma nova palavra-passe (mín. 8 caracteres).' });
    }

    const user = db.prepare(`SELECT id, name FROM users WHERE email = ?`).get(email);
    if (!user) {
      return sendJson(res, 404, { error: 'Nenhuma conta encontrada com este e-mail.' });
    }

    const { hash, salt } = hashPassword(newPassword);
    db.prepare(`UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?`).run(hash, salt, user.id);
    db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(user.id);

    addRegisto(user.id, user.name, `Palavra-passe redefinida para ${email}`);
    return sendJson(res, 200, { ok: true, message: 'Palavra-passe atualizada com sucesso.' });
  }

  // Auth: Logout
  if (method === 'POST' && pathname === '/api/auth/logout') {
    const user = getAuthUser(req);
    if (user) {
      db.prepare(`DELETE FROM sessions WHERE token = ?`).run(user.token);
    }
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie() });
  }

  // Public Contact Form Submission
  if (method === 'POST' && pathname === '/api/contactos') {
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const phone = String(body.phone || '').trim();
    const subject = String(body.subject || 'Parceria institucional').trim();
    const organization = String(body.organization || '').trim();
    const message = String(body.message || '').trim();

    if (!name || !email || !message) {
      return sendJson(res, 400, { error: 'Preencha o nome, e-mail e mensagem.' });
    }

    const result = db.prepare(`
      INSERT INTO contacts (name, email, phone, subject, organization, message)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(name, email, phone, subject, organization, message);

    const refCode = addRegisto(null, name, `Contacto recebido (${subject}) de ${email}`);
    return sendJson(res, 201, { id: Number(result.lastInsertRowid), refCode, ok: true });
  }

  // --- Protected Routes Below (401 if unauthenticated) ---
  const currentUser = getAuthUser(req);
  if (!currentUser) {
    return sendJson(res, 401, { error: 'Autenticação obrigatória para aceder a este recurso.' });
  }

  // Vagas: Authenticated GET (all roles can view/search once logged in)
  if (method === 'GET' && pathname === '/api/vagas') {
    const vagas = db.prepare(`
      SELECT v.*, u.name as author_name, u.role as author_role
      FROM vagas v
      JOIN users u ON u.id = v.user_id
      ORDER BY v.id DESC
    `).all();
    return sendJson(res, 200, { vagas });
  }

  // Posts
  if (method === 'GET' && pathname === '/api/posts') {
    const posts = db.prepare(`
      SELECT p.id, p.user_id, p.content, p.created_at, u.name as author_name, u.institution as author_institution, u.role as author_role
      FROM posts p
      JOIN users u ON u.id = p.user_id
      ORDER BY p.id DESC
    `).all();
    return sendJson(res, 200, { posts });
  }

  if (method === 'POST' && pathname === '/api/posts') {
    const body = await readJsonBody(req);
    const content = String(body.content || '').trim();
    if (!content) return sendJson(res, 400, { error: 'Escreva uma mensagem antes de publicar.' });

    const result = db.prepare(`INSERT INTO posts (user_id, content) VALUES (?, ?)`).run(currentUser.id, content);
    const post = db.prepare(`
      SELECT p.id, p.user_id, p.content, p.created_at, u.name as author_name, u.institution as author_institution, u.role as author_role
      FROM posts p
      JOIN users u ON u.id = p.user_id
      WHERE p.id = ?
    `).get(Number(result.lastInsertRowid));

    return sendJson(res, 201, { post });
  }

  const deletePostMatch = pathname.match(/^\/api\/posts\/(\d+)$/);
  if (method === 'DELETE' && deletePostMatch) {
    const postId = Number(deletePostMatch[1]);
    const post = db.prepare(`SELECT user_id FROM posts WHERE id = ?`).get(postId);
    if (!post) return sendJson(res, 404, { error: 'Publicação não encontrada.' });
    if (post.user_id !== currentUser.id) return sendJson(res, 403, { error: 'Sem permissão para eliminar esta publicação.' });

    db.prepare(`DELETE FROM posts WHERE id = ?`).run(postId);
    return sendJson(res, 200, { ok: true });
  }

  // Vagas: Create (RBAC: empresa or escola only)
  if (method === 'POST' && pathname === '/api/vagas') {
    if (!['empresa', 'escola'].includes(currentUser.role)) {
      return sendJson(res, 403, { error: 'Apenas empresas acolhedoras ou instituições podem publicar vagas.' });
    }

    const body = await readJsonBody(req);
    const title = String(body.title || '').trim();
    const company = String(body.company || '').trim();
    const area = String(body.area || '').trim();
    const location = String(body.location || '').trim();
    const hours = String(body.hours || '').trim();
    const description = String(body.description || '').trim();

    if (!title || !company || !area || !location || !hours || !description) {
      return sendJson(res, 400, { error: 'Preencha todos os campos da vaga.' });
    }

    const result = db.prepare(`
      INSERT INTO vagas (user_id, title, company, area, location, hours, description)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(currentUser.id, title, company, area, location, hours, description);

    const vagaId = Number(result.lastInsertRowid);
    addRegisto(currentUser.id, currentUser.name, `Vaga publicada: ${title} (${company})`);

    const vaga = db.prepare(`
      SELECT v.*, u.name as author_name, u.role as author_role
      FROM vagas v
      JOIN users u ON u.id = v.user_id
      WHERE v.id = ?
    `).get(vagaId);

    return sendJson(res, 201, { vaga });
  }

  const deleteVagaMatch = pathname.match(/^\/api\/vagas\/(\d+)$/);
  if (method === 'DELETE' && deleteVagaMatch) {
    if (!['empresa', 'escola'].includes(currentUser.role)) {
      return sendJson(res, 403, { error: 'Sem permissão para remover vagas.' });
    }
    const vagaId = Number(deleteVagaMatch[1]);
    const vaga = db.prepare(`SELECT user_id, title FROM vagas WHERE id = ?`).get(vagaId);
    if (!vaga) return sendJson(res, 404, { error: 'Vaga não encontrada.' });
    if (vaga.user_id !== currentUser.id && currentUser.role !== 'escola') {
      return sendJson(res, 403, { error: 'Apenas o autor ou a instituição pode remover esta vaga.' });
    }

    db.prepare(`DELETE FROM vagas WHERE id = ?`).run(vagaId);
    addRegisto(currentUser.id, currentUser.name, `Vaga removida: ${vaga.title}`);
    return sendJson(res, 200, { ok: true });
  }

  // Estágios: List (RBAC scoped by role)
  if (method === 'GET' && pathname === '/api/estagios') {
    let estagios;
    if (currentUser.role === 'aluno') {
      estagios = db.prepare(`SELECT * FROM estagios WHERE student_id = ? ORDER BY id DESC`).all(currentUser.id);
    } else if (currentUser.role === 'empresa') {
      estagios = db.prepare(`
        SELECT e.* FROM estagios e
        JOIN vagas v ON v.id = e.vaga_id
        WHERE v.user_id = ?
        ORDER BY e.id DESC
      `).all(currentUser.id);
    } else {
      estagios = db.prepare(`SELECT * FROM estagios ORDER BY id DESC`).all();
    }
    return sendJson(res, 200, { estagios });
  }

  // Estágios: Candidatura (RBAC: aluno only)
  if (method === 'POST' && pathname === '/api/estagios') {
    if (currentUser.role !== 'aluno') {
      return sendJson(res, 403, { error: 'Apenas estudantes podem submeter candidaturas a vagas.' });
    }

    const body = await readJsonBody(req);
    const vagaId = Number(body.vagaId);
    const vaga = db.prepare(`SELECT * FROM vagas WHERE id = ?`).get(vagaId);
    if (!vaga) return sendJson(res, 404, { error: 'Vaga não encontrada.' });

    const duplicate = db.prepare(`SELECT id FROM estagios WHERE vaga_id = ? AND student_id = ?`).get(vagaId, currentUser.id);
    if (duplicate) {
      return sendJson(res, 409, { error: 'Já submeteu uma candidatura para esta vaga.' });
    }

    const result = db.prepare(`
      INSERT INTO estagios (vaga_id, student_id, student_name, school, company, vaga_title, hours)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(vaga.id, currentUser.id, currentUser.name, currentUser.institution, vaga.company, vaga.title, vaga.hours);

    const estagioId = Number(result.lastInsertRowid);
    addRegisto(currentUser.id, currentUser.name, `Candidatura submetida para ${vaga.title} (${vaga.company})`);

    const estagio = db.prepare(`SELECT * FROM estagios WHERE id = ?`).get(estagioId);
    return sendJson(res, 201, { estagio });
  }

  // Estágios: Sign Termo (RBAC: empresa owner or escola only)
  const signMatch = pathname.match(/^\/api\/estagios\/(\d+)\/sign$/);
  if (method === 'POST' && signMatch) {
    if (!['empresa', 'escola'].includes(currentUser.role)) {
      return sendJson(res, 403, { error: 'Apenas a empresa acolhedora ou a instituição pode aprovar e assinar o termo.' });
    }

    const estagioId = Number(signMatch[1]);
    const body = await readJsonBody(req);
    const signatureData = String(body.signatureData || '');

    const estagio = db.prepare(`
      SELECT e.*, v.user_id as vaga_owner_id
      FROM estagios e
      JOIN vagas v ON v.id = e.vaga_id
      WHERE e.id = ?
    `).get(estagioId);

    if (!estagio) return sendJson(res, 404, { error: 'Estágio não encontrado.' });
    if (currentUser.role === 'empresa' && estagio.vaga_owner_id !== currentUser.id) {
      return sendJson(res, 403, { error: 'Apenas a empresa proprietária da vaga ou a instituição pode assinar este termo.' });
    }
    if (estagio.signed) return sendJson(res, 409, { error: 'Este termo já foi assinado.' });
    if (!signatureData.startsWith('data:image/png;base64,')) {
      return sendJson(res, 400, { error: 'Desenhe a sua assinatura eletrónica antes de aprovar.' });
    }

    const refCode = generateRefCode('EC');
    const signedAt = new Date().toISOString();

    db.prepare(`
      UPDATE estagios
      SET signed = 1, status = 'Aprovado e assinado', signature_data = ?, ref_code = ?, signed_by = ?, signed_at = ?
      WHERE id = ?
    `).run(signatureData, refCode, currentUser.name, signedAt, estagioId);

    addRegisto(currentUser.id, currentUser.name, `Termo #${estagioId} aprovado e assinado (${refCode})`, refCode);

    const updated = db.prepare(`SELECT * FROM estagios WHERE id = ?`).get(estagioId);
    return sendJson(res, 200, { estagio: updated });
  }

  // Mensagens: List & Send
  if (method === 'GET' && pathname === '/api/mensagens') {
    const mensagens = db.prepare(`
      SELECT m.id, m.user_id, m.channel, m.content, m.created_at, u.name as author_name, u.role as author_role, u.institution as author_institution
      FROM mensagens m
      JOIN users u ON u.id = m.user_id
      ORDER BY m.id ASC
    `).all();
    return sendJson(res, 200, { mensagens });
  }

  if (method === 'POST' && pathname === '/api/mensagens') {
    const body = await readJsonBody(req);
    const content = String(body.content || '').trim();
    const channel = String(body.channel || 'geral').trim();
    if (!content) return sendJson(res, 400, { error: 'Escreva uma mensagem.' });

    const result = db.prepare(`INSERT INTO mensagens (user_id, channel, content) VALUES (?, ?, ?)`).run(currentUser.id, channel, content);
    const mensagem = db.prepare(`
      SELECT m.id, m.user_id, m.channel, m.content, m.created_at, u.name as author_name, u.role as author_role, u.institution as author_institution
      FROM mensagens m
      JOIN users u ON u.id = m.user_id
      WHERE m.id = ?
    `).get(Number(result.lastInsertRowid));

    return sendJson(res, 201, { mensagem });
  }

  // Registos: Audit Log (RBAC scoped)
  if (method === 'GET' && pathname === '/api/registos') {
    const registos = currentUser.role === 'escola'
      ? db.prepare(`SELECT * FROM registos ORDER BY id DESC LIMIT 200`).all()
      : db.prepare(`SELECT * FROM registos WHERE user_id = ? ORDER BY id DESC LIMIT 200`).all(currentUser.id);
    return sendJson(res, 200, { registos });
  }

  return sendJson(res, 404, { error: 'Endpoint não encontrado.' });
}

// --- Static File Server ---
function serveStatic(req, res, pathname) {
  let cleanPath = pathname === '/' ? '/index.html' : pathname;

  // Support clean routes without .html (e.g. /vagas -> /vagas.html)
  if (!path.extname(cleanPath)) {
    const htmlCandidate = path.join(PUBLIC_DIR, `${cleanPath}.html`);
    if (fs.existsSync(htmlCandidate)) {
      cleanPath = `${cleanPath}.html`;
    }
  }

  const resolvedPath = path.normalize(path.join(PUBLIC_DIR, cleanPath));
  if (!resolvedPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Acesso negado.');
    return;
  }

  fs.readFile(resolvedPath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h1>404 — Página não encontrada</h1><p><a href="/">Voltar ao início</a></p>');
      return;
    }
    const ext = path.extname(resolvedPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

// --- Request Handler & Server Entrypoint ---
async function requestHandler(req, res) {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url.pathname);
    } else {
      serveStatic(req, res, url.pathname);
    }
  } catch (err) {
    if (err.message === 'PAYLOAD_TOO_LARGE') {
      return sendJson(res, 413, { error: 'Conteúdo demasiado grande.' });
    }
    if (err.message === 'INVALID_JSON') {
      return sendJson(res, 400, { error: 'Formato JSON inválido.' });
    }
    console.error('[Server Error]', err);
    return sendJson(res, 500, { error: 'Erro interno do servidor.' });
  }
}

if (require.main === module) {
  const server = http.createServer(requestHandler);
  server.listen(PORT, () => {
    console.log(`EstágioConnect ativo em http://localhost:${PORT}`);
  });
}

module.exports = requestHandler;
