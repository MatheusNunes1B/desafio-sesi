/**
 * auth.js
 * Gerencia sessão via Supabase Auth no lado do cliente.
 * Expõe o objeto global `Auth` para as demais páginas.
 */

const Auth = (() => {

  /* ── Rotas por perfil ────────────────────────────────────────── */
  const ROUTES = {
    aluno:       '/pages/home.html',
    responsavel: '/pages/responsavel.html',
    admin:       '/pages/admin.html',
  };

  /* ── Sessão atual (cache em memória) ─────────────────────────── */
  let _session = null;
  let _profile  = null;

  /**
   * Inicializa o listener de mudança de sessão.
   * Chame isso no topo de cada página protegida.
   */
  async function init() {
    const { data: { session } } = await _supabase.auth.getSession();
    _session = session;

    _supabase.auth.onAuthStateChange((_event, sess) => {
      _session = sess;
    });

    return _session;
  }

  /* ── Getters ─────────────────────────────────────────────────── */
  function getSession()  { return _session; }
  function getUser()     { return _session?.user ?? null; }
  function getProfile()  { return _profile; }

  /* ── Busca o perfil na tabela `profiles` ─────────────────────── */
  async function fetchProfile(userId) {
    const { data, error } = await _supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error) throw error;
    _profile = data;
    return data;
  }

  /* ── Login com RM ou e-mail ──────────────────────────────────── */
  async function loginWithRM(rmOrEmail, password) {
    // Normaliza: se for só número, monta e-mail fictício interno
    const isRM    = /^\d+$/.test(rmOrEmail.trim());
    const email   = isRM
      ? `rm${rmOrEmail.trim()}@sesi.internal`
      : rmOrEmail.trim().toLowerCase();

    const { data, error } = await _supabase.auth.signInWithPassword({ email, password });

    if (error) {
      // Mensagens amigáveis em PT-BR
      if (error.message.includes('Invalid login'))
        throw new Error('RM/e-mail ou senha incorretos.');
      if (error.message.includes('Email not confirmed'))
        throw new Error('Confirme seu e-mail antes de entrar.');
      throw new Error(error.message);
    }

    _session = data.session;
    const profile = await fetchProfile(data.user.id);
    return { session: data.session, profile };
  }

  /* ── Logout ──────────────────────────────────────────────────── */
  async function logout() {
    await _supabase.auth.signOut();
    _session = null;
    _profile  = null;
    window.location.href = '/index.html';
  }

  /* ── Guards ──────────────────────────────────────────────────── */

  /**
   * Use em páginas protegidas: redireciona para login se não tiver sessão.
   */
  async function requireAuth(allowedRoles = []) {
    const session = await init();
    if (!session) {
      window.location.href = '/index.html';
      return null;
    }

    const profile = await fetchProfile(session.user.id);

    if (allowedRoles.length && !allowedRoles.includes(profile.role)) {
      window.location.href = ROUTES[profile.role] ?? '/index.html';
      return null;
    }

    return profile;
  }

  /**
   * Use na página de login: redireciona para home se já logado.
   */
  async function requireGuest() {
    const session = await init();
    if (!session) return;

    try {
      const profile = await fetchProfile(session.user.id);
      redirectByRole(profile.role);
    } catch {
      // Sessão existe mas perfil não — deixa na tela de login
    }
  }

  /**
   * Redireciona o usuário para a rota correta pelo papel (role).
   */
  function redirectByRole(role) {
    window.location.href = ROUTES[role] ?? '/index.html';
  }

  /* ── Toast helper ────────────────────────────────────────────── */
  function showToast(msg, type = '') {
    const t = document.createElement('div');
    t.className = `toast${type ? ' ' + type : ''}`;
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3000);
  }

  /* ── API pública ─────────────────────────────────────────────── */
  return { init, getSession, getUser, getProfile, fetchProfile, loginWithRM, logout, requireAuth, requireGuest, redirectByRole, showToast };

})();