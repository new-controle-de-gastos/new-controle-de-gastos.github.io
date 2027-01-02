// =====================================================================
//  BANCO LOCAL (IndexedDB): guarda lançamentos, fotos e áudios no
//  aparelho até que sejam enviados ao servidor. Na V4 entram os
//  veículos e os gastos de cada um ("registros").
// =====================================================================
const Banco = (() => {
  const NOME = Base.banco; // 'controle-gastos' (o app de teste tem o dele)
  const VERSAO = 2; // 2 = V4 (veículos)
  let conexao = null;
  let desativado = false; // depois de "Remover app" o banco não é criado de novo

  function abrir() {
    if (desativado) return Promise.reject(new Error('O app foi removido deste celular.'));
    if (conexao) return Promise.resolve(conexao);
    return new Promise((ok, falha) => {
      const req = indexedDB.open(NOME, VERSAO);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('lancamentos')) db.createObjectStore('lancamentos', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('arquivos')) {
          const s = db.createObjectStore('arquivos', { keyPath: 'id' });
          s.createIndex('lancamentoId', 'lancamentoId', { unique: false });
        }
        if (!db.objectStoreNames.contains('config')) db.createObjectStore('config', { keyPath: 'chave' });
        // V4: veículos e os gastos de cada veículo (as fotos e o áudio deles ficam em "arquivos")
        if (!db.objectStoreNames.contains('veiculos')) db.createObjectStore('veiculos', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('registros')) {
          const r = db.createObjectStore('registros', { keyPath: 'id' });
          r.createIndex('veiculoId', 'veiculoId', { unique: false });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        conexao = db;
        db.onversionchange = () => { db.close(); if (conexao === db) conexao = null; };
        // v17: o Android/Chrome pode fechar a conexão (app muito tempo em segundo plano, pouco espaço).
        // Sem isto, toda leitura dava erro até reabrir o app.
        db.onclose = () => { if (conexao === db) conexao = null; };
        ok(db);
      };
      req.onerror = () => falha(req.error);
      req.onblocked = () => falha(new Error('O banco local está em uso por outra aba. Feche as outras abas do app.'));
    });
  }

  /** v17: roda com a conexão; se ela estava fechando ("InvalidStateError"), abre de novo e tenta mais uma vez. */
  async function comConexao(fn) {
    try {
      return await fn(await abrir());
    } catch (e) {
      if (!e || e.name !== 'InvalidStateError' || desativado) throw e;
      conexao = null;
      return fn(await abrir());
    }
  }

  function pedido(r) {
    return new Promise((ok, falha) => {
      r.onsuccess = () => ok(r.result);
      r.onerror = () => falha(r.error);
    });
  }

  // depois de "Remover app", leituras voltam vazias e gravações não fazem nada
  // (algo que ainda estava em andamento não recria o banco nem dá erro)
  async function obter(store, chave) {
    if (desativado) return undefined;
    return comConexao(db => pedido(db.transaction(store).objectStore(store).get(chave)));
  }

  async function todos(store) {
    if (desativado) return [];
    return comConexao(db => pedido(db.transaction(store).objectStore(store).getAll()));
  }

  async function porIndice(store, indice, valor) {
    if (desativado) return [];
    return comConexao(db => pedido(db.transaction(store).objectStore(store).index(indice).getAll(valor)));
  }

  // ------------------------------------------------------------------
  //  v29: A LISTA DO QUE FALTA FAZER (enviar, excluir, ler). De minuto em minuto o app lia tudo o que está guardado, várias vezes, só para ver se
  //  havia algo para mandar. Agora lê tudo uma vez e depois acompanha cada gravação. Para nada ficar esquecido (duas janelas do app abertas, por
  //  exemplo), a lista é refeita de 10 em 10 minutos, quando o app volta para a frente, quando a pessoa toca nas setas e antes de sair da conta.
  // ------------------------------------------------------------------
  const PRECISA = {
    lancamentos: (o) => o.sync === 'pendente' || !!o.excluirPendente || o.status === 'aguardando_ia',
    veiculos: (o) => o.sync === 'pendente' || !!o.excluirPendente,
    registros: (o) => o.sync === 'pendente' || !!o.excluirPendente || (o.status === 'aguardando_ia' && !!(o.lerVoz || o.lerNota)) || !!o.localPendente,
    arquivos: (o) => (!o.enviado && !o.remover && !!o.blob) || !!o.remover
  };
  const REFAZER_MS = 10 * 60000;
  let fila = null;     // { em, lojas: { lancamentos: Set de códigos, ... } }
  let montando = null; // a lista está sendo feita agora
  let mexidas = null;  // o que foi gravado enquanto ela era feita
  function anotar(m) {
    if (!PRECISA[m[0]]) return;
    if (mexidas) mexidas.push(m);
    if (fila) aplicarMexida(fila.lojas, m);
  }
  function aplicarMexida(lojas, [store, id, tem]) { if (id === undefined) lojas[store].clear(); else if (tem) lojas[store].add(id); else lojas[store].delete(id); }
  async function montarFila() {
    mexidas = [];
    try {
      const lojas = {};
      for (const s in PRECISA) lojas[s] = new Set((await todos(s)).filter(PRECISA[s]).map(o => o.id));
      mexidas.forEach(m => aplicarMexida(lojas, m));
      fila = { em: Date.now(), lojas };
    } finally { mexidas = null; }
  }
  /** O que precisa de alguma coisa nesta loja, do jeito que está guardado agora. */
  async function queFalta(store) {
    if (desativado) return [];
    if (!fila || Math.abs(Date.now() - fila.em) > REFAZER_MS) {
      if (!montando) montando = montarFila().finally(() => { montando = null; });
      await montando;
    }
    const ids = fila ? [...fila.lojas[store]] : null;
    if (!ids || ids.length > 80) return (await todos(store)).filter(PRECISA[store]);
    const l = [];
    for (const id of ids) { const o = await obter(store, id); if (o && PRECISA[store](o)) l.push(o); }
    return l;
  }
  /** Da próxima vez, lê tudo de novo. */
  function refazerFila() { fila = null; }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refazerFila(); });

  async function escrever(store, fn, mexeu) {
    if (desativado) return;
    return comConexao(db => new Promise((ok, falha) => {
      const t = db.transaction(store, 'readwrite');
      fn(t.objectStore(store));
      const m = mexeu ? mexeu() : null; // (o que foi gravado de verdade: o objeto pode mudar logo depois)
      t.oncomplete = () => { if (m) anotar(m); ok(); };
      t.onerror = () => falha(t.error);
      t.onabort = () => falha(t.error || new Error('Gravação cancelada'));
    }));
  }

  /**
   * v17: grava várias coisas DE UMA VEZ (tudo ou nada: o lançamento nunca fica sem as fotos) e só responde depois
   * de estar gravado de verdade no armazenamento do celular ("strict": vale até se a bateria acabar logo depois).
   * operacoes: [['lancamentos', obj], ['arquivos', obj], ['apagar', 'arquivos', id], ...]
   */
  async function gravarJunto(operacoes) {
    if (desativado || !operacoes.length) return;
    const stores = [...new Set(operacoes.map(o => (o[0] === 'apagar' ? o[1] : o[0])))];
    return comConexao(db => new Promise((ok, falha) => {
      const t = db.transaction(stores, 'readwrite', { durability: 'strict' });
      const ms = [];
      for (const o of operacoes) {
        if (o[0] === 'apagar') { t.objectStore(o[1]).delete(o[2]); ms.push([o[1], o[2], false]); }
        else { t.objectStore(o[0]).put(o[1]); ms.push([o[0], o[1].id, !!PRECISA[o[0]] && PRECISA[o[0]](o[1])]); }
      }
      t.oncomplete = () => { ms.forEach(anotar); ok(); };
      t.onerror = () => falha(t.error);
      t.onabort = () => falha(t.error || new Error('Gravação cancelada'));
    }));
  }

  /** v29: lê, muda e grava numa transação só: nada que a pessoa salve no mesmo instante se perde. fn devolve o objeto (ou null, para deixar como está). */
  async function mudar(store, id, fn) {
    if (desativado) return null;
    return comConexao(db => new Promise((ok, falha) => {
      const t = db.transaction(store, 'readwrite');
      const s = t.objectStore(store);
      let saiu = null, m = null, erro = null;
      const r = s.get(id);
      r.onsuccess = () => {
        try {
          saiu = (r.result && fn(r.result)) || null;
          if (saiu) { s.put(saiu); m = [store, id, !!PRECISA[store] && PRECISA[store](saiu)]; }
        } catch (e) { erro = e; t.abort(); }
      };
      t.oncomplete = () => { if (m) anotar(m); ok(saiu); };
      t.onerror = () => falha(erro || t.error);
      t.onabort = () => falha(erro || t.error || new Error('Gravação cancelada'));
    }));
  }

  const gravar = (store, obj) => escrever(store, s => s.put(obj), () => [store, obj.id, !!PRECISA[store] && PRECISA[store](obj)]).then(() => obj);
  const apagar = (store, chave) => escrever(store, s => s.delete(chave), () => [store, chave, false]);
  const limpar = (store) => escrever(store, s => s.clear(), () => [store, undefined, false]);

  async function lerConfig(chave, padrao) {
    const r = await obter('config', chave);
    return r === undefined ? padrao : r.valor;
  }
  const gravarConfig = (chave, valor) => gravar('config', { chave, valor });

  /** "Remover app": fecha e apaga o banco inteiro deste celular. */
  function apagarTudo() {
    desativado = true;
    if (conexao) { try { conexao.close(); } catch (e) { /* já fechado */ } conexao = null; }
    if (typeof Perfil !== 'undefined') Perfil._cache = null;
    return new Promise((ok) => {
      let feito = false;
      const fim = () => { if (!feito) { feito = true; ok(); } };
      try {
        const r = indexedDB.deleteDatabase(NOME);
        r.onsuccess = fim;
        r.onerror = fim;
        r.onblocked = () => setTimeout(fim, 1500);
      } catch (e) {
        fim();
      }
      setTimeout(fim, 5000);
    });
  }

  return { abrir, obter, todos, queFalta, refazerFila, porIndice, gravar, mudar, gravarJunto, apagar, limpar, lerConfig, gravarConfig, apagarTudo };
})();

// v29: AS LISTAS DA CONTA (localizações, contas fixas, cartões e Radar). Junto de cada lista fica a última versão que veio do servidor ("…Base"): assim o app
// manda só o que a pessoa mudou em cada item, e o servidor junta com o que outro celular mudou (antes valia o item inteiro do relógio mais adiantado).
const ListasDaConta = (() => {
  const igual = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
  const limpo = (x) => { const o = Object.assign({}, x); delete o.sync; return o; };
  /** O que vai para o servidor: os itens pendentes, cada um com o que mudou ("mudou") e a hora da versão de onde partiu ("baseEm"). */
  async function preparar(chave, pendentes) {
    if (!pendentes.length) return [];
    const b = await base(chave);
    return pendentes.map((x) => {
      const o = limpo(x), s = b[x.id];
      if (!s) return o; // novo, ou de antes da v29: vale o item inteiro, como antes
      const mudou = Object.keys(Object.assign({}, s, o)).filter(k => k !== 'id' && k !== 'alteradoEm' && !igual(o[k], s[k]));
      return Object.assign(o, { mudou, baseEm: s.alteradoEm || 0 });
    });
  }
  const base = async (chave) => (await Banco.lerConfig(chave + 'Base', null)) || {};
  /**
   * A resposta do servidor (a lista inteira da conta) com a daqui (atual). antes: a base de até agora; enviados: o que foi neste pedido.
   * Devolve { nova, base }: a lista nova, com o que mudou durante o envio ainda na fila. Não espera nada: quem chama lê, junta e grava sem ninguém no meio.
   */
  function juntar(antes, doServidor, atual, enviados) {
    const servidor = new Map((doServidor || []).map(x => [x.id, x])), foram = new Map((enviados || []).map(x => [x.id, x]));
    const base = {}, nova = [], vistos = new Set();
    atual.forEach((x) => {
      const s = servidor.get(x.id), e = foram.get(x.id);
      vistos.add(x.id);
      if (!s) { nova.push(x); return; } // ainda não chegou ao servidor
      if (x.sync === 'pendente' && !(e && e.alteradoEm === x.alteradoEm)) { // a pessoa mudou durante o envio (ou este ainda não foi)
        if (e) { const o = Object.assign({}, x); Object.keys(s).forEach((k) => { if (k !== 'alteradoEm' && igual(x[k], e[k])) o[k] = s[k]; }); nova.push(o); base[x.id] = s; }
        else { nova.push(x); if (antes[x.id]) base[x.id] = antes[x.id]; }
        return;
      }
      nova.push(Object.assign({}, s, { sync: 'ok' })); base[x.id] = s;
    });
    servidor.forEach((s, id) => { if (!vistos.has(id)) { nova.push(Object.assign({}, s, { sync: 'ok' })); base[id] = s; } });
    return { nova, base, mudou: !igual(nova, atual) };
  }
  const guardarBase = async (chave, nova, antes) => { if (!igual(nova, antes)) await Banco.gravarConfig(chave + 'Base', nova); };
  /** Quem já usava o app antes da v29: o que está aqui e já tinha sido enviado é a base. */
  let comecou = false;
  async function comecar() {
    if (comecou) return;
    comecou = true;
    for (const chave of ['lugares', 'contasFixas', 'cartoes', 'radar', 'mercados']) {
      if ((await Banco.lerConfig(chave + 'Base', null)) !== null) continue;
      const v = await Banco.lerConfig(chave, null), l = Array.isArray(v) ? v : (v && v.itens) || [], b = {};
      l.forEach((x) => { if (x && x.id && x.sync !== 'pendente') b[x.id] = limpo(x); });
      await Banco.gravarConfig(chave + 'Base', b);
    }
  }
  /** Uma cópia de segurança foi restaurada: o servidor pode ter uma versão mais velha, e cada item vai inteiro de novo. */
  const esquecer = (chave) => Banco.apagar('config', chave + 'Base');
  return { comecar, preparar, base, juntar, guardarBase, esquecer, CHAVES: ['lugaresBase', 'contasFixasBase', 'cartoesBase', 'radarBase', 'mercadosBase'] };
})();

// Perfil deste aparelho: identificador do aparelho, código do grupo e a conta
// conectada (contaId, nome e a sessão "token"; sem token = precisa entrar).
const Perfil = {
  _cache: null,
  async obter() {
    if (!this._cache) this._cache = await Banco.lerConfig('perfil', null);
    return this._cache;
  },
  async salvar(p) {
    this._cache = p;
    await Banco.gravarConfig('perfil', p);
    return p;
  }
};

function novoId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
