// =====================================================================
//  v35: COMPARAR MERCADOS (o organizador escolhe quem tem, no Administrador: o servidor diz quem é; nos outros celulares nada disto aparece)
//  No primeiro mercado, cada etiqueta lida vira um item da lista. No segundo, o app mostra o que falta ver e diz, na hora, se leva dali ou se no outro é
//  mais barato. No fim, "Onde comprar": o que levar de cada um e se vale a pena voltar. O item é o produto e o tamanho ("Arroz 5 kg"); dentro dele ficam
//  as marcas, com o preço de cada uma nos dois mercados. As carnes vendidas por quilo ficam juntas numa linha só ("Carne").
//  Tudo fica no celular (funciona sem internet) e vai para o servidor quando der. Cada comparação e cada item é um objeto: { tipo: 'comp' } tem os
//  mercados; { tipo: 'item' } tem os preços, cada um com o mercado (m), o valor em centavos (v) e o que estava na etiqueta (t). Nenhum preço é apagado:
//  ele é marcado como tirado (x), para dois celulares não desfazerem um o trabalho do outro.
// =====================================================================
const Mercados = (() => {
  const App = () => window.App, $ = (id) => document.getElementById(id), esc = (s) => App().esc(s);
  const TELAS = ['mercados', 'mercado-qual', 'mercado-novo', 'mercado-item', 'mercado-onde', 'mercado-antes'];
  const ehTela = (t) => TELAS.includes(t), podeSair = async () => true;
  const VALE_MS = 20 * 3600000; // uma comparação parada há mais que isto não volta sozinha (a compra já foi)
  const R = (c) => 'R$\u00a0' + Etiqueta.reais(c), N = (c) => Etiqueta.reais(c), P = (n, um, v) => App().plural(n, um, v);
  const sem = (s) => Etiqueta.sem(s).replace(/[^a-z0-9]+/g, '');
  let itens = null;    // tudo o que é desta conta, na memória
  let ultimos = [];    // o que foi registrado agora (para "Desfazer o último"): [{ item, preco, novo, m }]
  let atualId = '';    // a comparação aberta

  // ------------------------------------------------------------------
  //  Guardar e enviar
  // ------------------------------------------------------------------
  /** Esta conta tem a função? (vem do servidor, junto com as versões do app) */
  async function ligado() { const v = await Banco.lerConfig('versoesApp', null); return !!(v && Array.isArray(v.recursos) && v.recursos.includes('mercados')); }
  async function carregar() { if (!itens) { const g = await Banco.lerConfig('mercados', null); if (!itens) itens = (g && g.itens) || []; } return itens; }
  let gravando = Promise.resolve();
  const gravar = () => (gravando = gravando.then(() => Banco.gravarConfig('mercados', { itens: itens || [] }), () => Banco.gravarConfig('mercados', { itens: itens || [] })));
  const codigo = (c) => c + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  /** Mexe na lista de uma vez só (fn recebe a lista) e manda depois. */
  async function mudar(fn, atraso = 2500) { await carregar(); const r = fn(itens); await gravar(); App().agendarSync(atraso); return r; }
  const tocar = (x) => { x.alteradoEm = Math.max(Date.now(), (x.alteradoEm || 0) + 1); x.sync = 'pendente'; return x; };
  function invalidar() { itens = null; ultimos = []; atualId = ''; }
  const pendentes = async () => (await carregar()).filter(x => x.sync === 'pendente').length;
  async function prepararEnvio({ enviar = true } = {}) {
    if (!(await ligado())) return null;
    const pend = enviar ? (await carregar()).filter(x => x.sync === 'pendente').slice(0, 500) : [], l = await ListasDaConta.preparar('mercados', pend);
    return { corpo: { itens: l, desde: (await Banco.lerConfig('mercadosDesde', 0)) || 0 }, alts: l };
  }
  /** Dois mapas { código: { …, a: hora } }: ficam todos; no que está nos dois, vale o mais novo (a mesma conta do servidor). */
  function juntarPorHora(a, b) { const r = Object.assign({}, a); Object.keys(b || {}).forEach((k) => { if (!r[k] || (b[k].a || 0) >= (r[k].a || 0)) r[k] = b[k]; }); return r; }
  async function aplicarResposta(r, prep) {
    const enviados = (prep && prep.alts) || [], antes = await ListasDaConta.base('mercados'), lista = await carregar(), veio = new Map((r.itens || []).map(x => [x.id, x]));
    const j = ListasDaConta.juntar(antes, r.itens, lista, enviados), foram = new Map(enviados.map(x => [x.id, x]));
    j.nova.forEach((x) => {
      const s = veio.get(x.id);
      if (x.sync === 'pendente' && s) ['precos', 'mercados'].forEach((k) => { if (s[k]) x[k] = juntarPorHora(s[k], x[k]); });
      if (x.sync === 'pendente' && !s && foram.has(x.id) && foram.get(x.id).alteradoEm === x.alteradoEm) x.sync = 'recusado'; // (o servidor não aceitou: fica aqui e não insiste)
    });
    if (j.mudou || (r.itens || []).length) {
      // quem está com um item na mão (uma janela aberta) continua com o mesmo: o que a pessoa tocar depois da sincronização não se perde
      const aqui = new Map(lista.map(x => [x.id, x]));
      itens = j.nova.map((x) => { const y = aqui.get(x.id); if (!y || y === x) return x; Object.keys(y).forEach((k) => { if (!(k in x)) delete y[k]; }); return Object.assign(y, x); }); await gravar();
    }
    await ListasDaConta.guardarBase('mercados', Object.assign({}, antes, j.base), antes); // (volta só o que mudou: o resto da base continua)
    if (r.agora) await Banco.gravarConfig('mercadosDesde', r.agora);
    if ((r.itens || []).length) aoSincronizar();
  }
  async function sincronizar({ enviar = true } = {}) { // (o servidor que não conhece o pedido único)
    const p = await prepararEnvio({ enviar }); if (!p) return; const r = await Api.chamar('mercados', p.corpo, { tempoMs: 60000 }); await aplicarResposta(r, p);
  }

  // ------------------------------------------------------------------
  //  As contas
  // ------------------------------------------------------------------
  const doComp = (id) => (itens || []).filter(x => x.tipo === 'item' && x.comp === id && !x.excluido);
  const comps = () => (itens || []).filter(x => x.tipo === 'comp' && !x.excluido).sort((a, b) => b.criadoEm - a.criadoEm);
  const compDe = (id) => (itens || []).find(x => x.id === id && x.tipo === 'comp' && !x.excluido) || null;
  const GENERICAS = /^((super|hiper|mini)?mercados?|mercadinhos?|supermercad\w*|super|atacadistas?|atacarejo)$/, LIGAM = /^(d[aeo]s?|e)$/;
  /** O nome curto de cada um, para onde o espaço é pouco: sem "Supermercado" e sem a cidade que os dois repetem no fim ("Max Supermercados Ourinhos" e "Amigão Ourinhos": Max e Amigão). */
  function breves(nomes) {
    const W = nomes.map(n => String(n || '').trim().split(/\s+/)), fim = (w) => sem(w[w.length - 1]); while (W.length > 1 && W.every(w => w.length > 1) && W.every(w => fim(w) === fim(W[0]))) W.forEach(w => w.pop());
    const r = W.map((w, i) => { const f = w.filter(x => !GENERICAS.test(sem(x))); while (f.length && LIGAM.test(sem(f[0]))) f.shift(); while (f.length && LIGAM.test(sem(f[f.length - 1]))) f.pop(); return f.join(' ') || nomes[i]; });
    return new Set(r.map(sem)).size === r.length ? r : nomes;
  }
  /** Os mercados da comparação, na ordem em que entraram: [{ id, n: o nome, b: o nome curto, la, ln, o }] */
  function mercadosDe(c) { const l = Object.keys((c && c.mercados) || {}).map(k => Object.assign({ id: k }, c.mercados[k])).filter(m => !m.x).sort((a, b) => a.o - b.o || a.a - b.a).slice(0, 2), b = breves(l.map(m => m.n)); l.forEach((m, i) => { m.b = b[i]; }); return l; }
  const mexeuEm = (c) => doComp(c.id).reduce((m, x) => Math.max(m, x.alteradoEm || 0), c.alteradoEm || 0);
  /** A comparação de agora (a mais nova, se ainda vale), ou null. */
  function compAtual() { if (atualId) { const c = compDe(atualId); if (c) return c; } const c = comps()[0]; return c && !c.encerrada && Date.now() - mexeuEm(c) < VALE_MS ? c : null; }
  const precosDe = (it, m) => Object.keys(it.precos || {}).map(k => Object.assign({ id: k }, it.precos[k])).filter(p => !p.x && (!m || p.m === m));
  /** Quanto este preço dá no tamanho do item (só muda quando a pessoa juntou tamanhos diferentes). */
  function noTamanho(it, p) { if (!p.tam || !it.tam || p.tam.u !== it.tam.u || it.tam.u === 'kg') return p.v; const q = (t) => t.n * (t.x || 1); return p.v * q(it.tam) / q(p.tam); }
  /** O preço que vale num mercado: o mais barato das etiquetas lidas lá. */
  function melhor(it, m) { return precosDe(it, m).sort((a, b) => noTamanho(it, a) - noTamanho(it, b) || a.em - b.em)[0] || null; }
  /** { a, b: os preços nos dois mercados (ou null), vence: 'a' | 'b' | 'igual' | '', dif: centavos } */
  function duelo(it, a, b) { if (!a || !b) return { a, b, vence: '', dif: 0 }; const d = Math.round(noTamanho(it, a) - noTamanho(it, b)); return { a, b, vence: d < 0 ? 'a' : d > 0 ? 'b' : 'igual', dif: Math.abs(d) }; }
  const placar = (it, ms) => duelo(it, ms[0] ? melhor(it, ms[0].id) : null, ms[1] ? melhor(it, ms[1].id) : null);
  const nomeDe = (it) => Etiqueta.nomeComTamanho(it), nomeComp = (c) => mercadosDe(c).map(m => m.b).join(' × ') || 'Comparação';

  // ---- as marcas ----
  /** A marca conta neste item? Numa cerveja conta: "Cerveja Skol" e "Cerveja Brahma" são dois itens, que a lista mostra juntos. No arroz não: as marcas ficam dentro do item. */
  const contaMarca = (it) => { const q = Etiqueta.produto(it.p); return !q || q.marca; };
  const tipoDe = (it, q) => { const t = q.tipos.find(x => x.id === it.t); return t ? (t.comum ? '' : t.nome) : String(it.t || '').toUpperCase(); };
  /** O nome na lista, sem a marca: "Cerveja 350 ml" (a marca vai embaixo). */
  function titulo(it) { const q = Etiqueta.produto(it.p); if (!q || !q.marca) return nomeDe(it); const t = tipoDe(it, q); return Etiqueta.nomeComTamanho({ nome: q.nome + (t ? ' ' + t : ''), tam: it.tam, p: it.p }); }
  /** A marca de um item em que ela conta: "Cerveja Skol" → "Skol". */
  function soMarca(it) { const q = Etiqueta.produto(it.p); if (!q || !q.marca) return ''; const t = tipoDe(it, q); let n = String(it.nome || ''); if (sem(n).startsWith(sem(q.nome))) n = n.slice(q.nome.length).trim(); if (t && n.toLowerCase().endsWith(t.toLowerCase())) n = n.slice(0, -t.length).trim(); return n; }
  /** A marca deste preço: { nome, ws }. A que a pessoa escreveu (b) vale mais que a da etiqueta. */
  function marcaDoPreco(it, p) { if (contaMarca(it)) return { nome: soMarca(it), ws: [] }; if (p.b) { const m = Etiqueta.marcaDe(p.b); return { nome: p.b, ws: m.ws.length ? m.ws : [sem(p.b)] }; } return Etiqueta.marcaDe(p.s, it.p); }
  /** O que mostrar embaixo do nome: a marca. */
  const marca = (it, p) => (p ? marcaDoPreco(it, p).nome : '');
  const mesmaMarca = (it, p, k) => contaMarca(it) || Etiqueta.marcasBatem(marcaDoPreco(it, p).ws, k.ws) === 2;
  /**
   * As marcas de um item nos mercados ms, da mais barata para a mais cara: [{ nome, ws, ps: os preços, a e b: o melhor em cada mercado, vence, dif }].
   * A mesma marca escrita de dois jeitos ("TIO JOAO T1" e "T JOAO") é uma linha só. "Pilão" num mercado e "Pilão Extra Forte" no outro também, se não houver outra parecida.
   */
  function marcasDe(it, ms) {
    const G = [], conta = contaMarca(it), barato = (x, y) => noTamanho(it, x) - noTamanho(it, y) || x.em - y.em;
    precosDe(it).filter(p => ms.some(m => m.id === p.m)).sort((x, y) => x.em - y.em).forEach((p) => { const k = marcaDoPreco(it, p); let g = conta ? G[0] : G.find(x => Etiqueta.marcasBatem(x.ws, k.ws) === 2); if (!g) { g = { nome: k.nome, ws: k.ws, ps: [] }; G.push(g); } if (p.b) g.nome = p.b; g.ps.push(p); });
    if (ms.length > 1 && !conta) {
      const so = (g) => (g.ps.every(p => p.m === g.ps[0].m) ? g.ps[0].m : ''), par = (g) => G.filter(h => h !== g && so(h) && so(h) !== so(g) && Etiqueta.marcasBatem(g.ws, h.ws) === 1);
      G.filter(so).map(g => [g, par(g)]).filter(([g, l]) => l.length === 1 && par(l[0]).length === 1 && G.indexOf(g) < G.indexOf(l[0])).map(([g, l]) => [g, l[0]]).forEach(([g, h]) => { if (h.ws.length < g.ws.length) { g.nome = h.nome; g.ws = h.ws; } g.ps = g.ps.concat(h.ps); G.splice(G.indexOf(h), 1); });
    }
    G.forEach((g) => { const d = ms.map(m => g.ps.filter(p => p.m === m.id).sort(barato)[0] || null); Object.assign(g, duelo(it, d[0] || null, d[1] || null)); g.menor = Math.min(...g.ps.map(p => noTamanho(it, p))); });
    return G.sort((x, y) => x.menor - y.menor || x.nome.localeCompare(y.nome));
  }

  // ---- o que aparece junto na lista ----
  const ehCarne = (it) => it.g === 'carne' || (!!it.tam && it.tam.u === 'kg' && Etiqueta.ehCarne(it.p));
  /** As linhas da lista: [{ it } ou { g: { k, nome } }, l: os itens dela]. As carnes por quilo são uma linha só; as marcas da mesma coisa (cerveja, chocolate…) também. */
  function linhasDe(c) {
    const R = [], por = {}, por1 = (k, nome, it) => { if (!por[k]) { por[k] = { g: { k, nome }, l: [] }; R.push(por[k]); } por[k].l.push(it); };
    doComp(c.id).forEach((it) => { const q = Etiqueta.produto(it.p); if (ehCarne(it)) por1('carne', 'Carne', it); else if (q && q.marca) por1('p:' + titulo(it), titulo(it), it); else R.push({ it, l: [it] }); });
    R.forEach((r) => { if (r.g && r.g.k !== 'carne' && r.l.length === 1) { r.it = r.l[0]; r.g = null; } }); return R;
  }
  /** Nos itens l, quantas vezes cada mercado ganhou: { a, b, iguais, n: quantos têm preço nos dois }. */
  function vitorias(l, ms) { const r = { a: 0, b: 0, iguais: 0, n: 0 }; l.forEach((it) => { const v = placar(it, ms).vence; if (v) { r.n++; r[v === 'igual' ? 'iguais' : v]++; } }); return r; }
  /** No segundo mercado, uma linha está: 'falta' (há o que ver aqui), 'dois' (já dá para comparar) ou 'so' (só tem preço aqui). Na Carne, basta ter visto alguma: nem todo corte existe nos dois. */
  function pe(r, c, o) { const aq = (it) => !!melhor(it, c.atual); if (r.g && r.g.k === 'carne' ? !r.l.some(aq) : !r.l.every(aq)) return 'falta'; return r.l.some(it => aq(it) && melhor(it, o.id)) ? 'dois' : 'so'; }
  /** O que já foi visto aqui do que há no outro mercado: { base: as linhas que têm preço lá, faltam: quantas ainda não foram vistas aqui }. */
  function andamento(c, R = linhasDe(c)) { const o = outroDe(c), base = o ? R.filter(r => r.l.some(it => melhor(it, o.id))) : []; return { base, faltam: base.filter(r => pe(r, c, o) === 'falta').length }; }
  const faltaDe = ({ faltam, base }) => `${faltam === 1 ? 'Falta 1' : 'Faltam ' + faltam} de ${base.length}`;
  /** As somas: só entram nos totais os itens com preço nos dois mercados. A Carne fica fora (o app não sabe quantos quilos a pessoa vai levar). */
  function somas(c) {
    const ms = mercadosDe(c), todos = doComp(c.id), l = todos.filter(it => !ehCarne(it)), r = { ms, aqui: ms.findIndex(m => m.id === c.atual), a: 0, b: 0, melhor: 0, dois: [], soA: [], soB: [], levaA: [], levaB: [], carne: todos.filter(ehCarne) }; if (r.aqui < 0) r.aqui = ms.length - 1;
    l.forEach((it) => {
      const p = placar(it, ms);
      if (p.a && p.b) { r.dois.push(it); r.a += p.a.v; r.b += p.b.v; const k = p.vence === 'igual' ? (r.aqui === 1 ? 'b' : 'a') : p.vence; r.melhor += p[k].v; (k === 'a' ? r.levaA : r.levaB).push({ it, p: p[k], dif: p.dif }); }
      else if (p.a) r.soA.push({ it, p: p.a }); else if (p.b) r.soB.push({ it, p: p.b });
    });
    return r;
  }

  // ------------------------------------------------------------------
  //  Registrar um preço
  // ------------------------------------------------------------------
  /** Em qual item da comparação esta etiqueta entra? O mesmo texto volta para o mesmo item (mesmo que a pessoa tenha separado ou juntado). */
  function acharItem(l, x, m) {
    let bom = null, nota = 0; const tx = sem(x.texto), talvez = [];
    l.forEach((it) => {
      const ps = precosDe(it), igual = tx.length > 5 && ps.some(p => sem(p.t) === tx && Etiqueta.mesmoTamanho(p.tam || it.tam, x.tam)), eu = (t) => ({ p: it.p, tipo: it.t, tam: it.tam, nome: it.nome, texto: t });
      const s = igual ? 2 : Math.max(Etiqueta.parecido(eu(it.nome), x), ...ps.slice(0, 8).map(p => Etiqueta.parecido(Object.assign(eu(p.t), p.tam ? { tam: p.tam } : {}), x)));
      if (s === Etiqueta.FRACO) { if (!melhor(it, m)) talvez.push(it); return; } // ("Pernil" aqui e "Pernil com osso" lá: é ele, se não houver outro; aqui mesmo, são dois cortes)
      if (s >= .7 && (s > nota || (s === nota && !melhor(it, m) && melhor(bom, m)))) { bom = it; nota = s; }
    });
    return bom || (talvez.length === 1 ? talvez[0] : null);
  }
  /**
   * Registra um preço no mercado de agora. L: o que Etiqueta entendeu, com "preco" em centavos (e "b", a marca que a pessoa escreveu). op: { c: 'foto' | 'tv' | 'digitou' | 'falou' | 'ia', alvo: id do item que a pessoa escolheu, g: 'carne' (o que estava na TV do açougue) }.
   * Devolve { item, id, novo: o item nasceu agora, repetido }.
   */
  async function registrar(L, { c = 'foto', alvo = '', foto = null, g = '' } = {}) {
    await carregar(); const comp = compAtual(); if (!comp) return null;
    const m = comp.atual, l = doComp(comp.id); let it = alvo ? l.find(x => x.id === alvo) : acharItem(l, L, m), novo = false; const agora = Date.now();
    // a mesma etiqueta de novo: o mesmo preço e a mesma marca (duas marcas com o mesmo preço são dois preços). Se uma das leituras não pegou a marca, é a mesma, e a marca fica
    const k = it && marcaDoPreco(it, { s: L.sub || '', b: L.b || '' }), iguaisAqui = it ? precosDe(it, m).filter(p => p.v === L.preco && agora - p.em < 3 * 3600000) : [], rep = iguaisAqui.find(p => mesmaMarca(it, p, k)) || iguaisAqui.find(p => mesmaEtiqueta(it, p, k, L.texto, .8));
    if (rep) {
      const tinha = marcaDoPreco(it, rep).ws; if (!contaMarca(it) && !rep.b && k.ws.length && (!tinha.length || (Etiqueta.marcaConhecida(k.ws) && !Etiqueta.marcaConhecida(tinha)))) await mudar(() => { it.precos = Object.assign({}, it.precos, { [rep.id]: Object.assign({}, it.precos[rep.id], { t: L.texto || L.nome, s: L.sub || '', a: Math.max(agora, (rep.a || 0) + 1) }, L.b ? { b: L.b } : {}) }); tocar(it); });
      return { item: it, id: rep.id, repetido: true, ha: agora - Math.max(rep.em, rep.visto || 0) };
    }
    const id = codigo('p'), p = Object.assign({ m, v: L.preco, t: L.texto || L.nome, s: L.sub || '', c, em: agora, a: agora }, L.outro ? { o: L.outro } : {}, L.b ? { b: L.b } : {});
    if (it && L.tam && it.tam && !Etiqueta.mesmoTamanho(it.tam, L.tam)) p.tam = L.tam;
    await mudar((todos) => {
      if (!it) { it = Object.assign({ id: codigo('mi'), tipo: 'item', comp: comp.id, nome: L.nome, p: L.p || '', t: L.tipo || '', tam: L.tam || null, pego: false, precos: {}, criadoEm: agora, excluido: false }, g ? { g } : {}); todos.push(it); novo = true; }
      if (!it.tam && L.tam) it.tam = L.tam;
      it.precos = Object.assign({}, it.precos, { [id]: p }); tocar(it);
    }, AoVivo.aberto() ? 12000 : 2500);
    ultimos.push({ item: it.id, preco: id, novo, m }); ultimos = ultimos.slice(-30);
    if (foto) Promise.resolve(foto).then(b => b && Fotos.guardar(id, b)).catch(() => {});
    return { item: it, id, novo };
  }
  async function tirarPreco(itemId, precoId) {
    await mudar(() => { const it = itens.find(x => x.id === itemId); if (!it || !it.precos[precoId]) return; it.precos = Object.assign({}, it.precos, { [precoId]: Object.assign({}, it.precos[precoId], { x: true, a: Date.now() }) }); tocar(it); });
    Fotos.tirar(precoId);
  }
  /** "Desfazer o último": o preço sai e, se o item nasceu com ele, o item sai junto. */
  async function desfazer() {
    const u = ultimos.pop(); if (!u) return null; const it = (await carregar()).find(x => x.id === u.item); if (!it) return null;
    await tirarPreco(u.item, u.preco); if (!precosDe(it).length) await mudar(() => { it.excluido = true; tocar(it); }); return it;
  }
  async function corrigir(itemId, precoId, v) { await mudar(() => { const it = itens.find(x => x.id === itemId); if (!it || !it.precos[precoId]) return; it.precos = Object.assign({}, it.precos, { [precoId]: Object.assign({}, it.precos[precoId], { v, a: Date.now() }) }); tocar(it); }); }
  /** "Não é a mesma coisa": estes preços vão para um item só deles, com o nome da própria etiqueta. */
  async function separar(itemId, ids) {
    return await mudar(() => {
      const it = itens.find(x => x.id === itemId); if (!it) return null; const agora = Date.now(), vao = {}, ficam = Object.assign({}, it.precos); let nome = '', tam = it.tam, sub = '', t = '';
      ids.forEach((k) => { const p = ficam[k]; if (!p || p.x) return; const d = Etiqueta.produtoDe(p.t) || {}; nome = nome || d.nome || it.nome; sub = sub || p.s || d.sub || ''; tam = p.tam || d.tam || tam; t = t || d.tipo || ''; vao[codigo('p')] = Object.assign({}, p, { a: agora, de: k }); ficam[k] = Object.assign({}, p, { x: true, a: agora }); });
      if (!Object.keys(vao).length) return null;
      if (sem(nome) === sem(it.nome) && sub) nome = nome + ' ' + sub; // ("Arroz" e "Arroz Prato Fino T1": os dois nomes precisam ser diferentes)
      Object.keys(vao).forEach((k) => { Fotos.copiar(vao[k].de, k); delete vao[k].de; });
      const n = tocar(Object.assign({ id: codigo('mi'), tipo: 'item', comp: it.comp, nome: nome.slice(0, 100), p: '', t: '', tam, pego: false, precos: vao, criadoEm: agora, excluido: false }, ehCarne(it) ? { g: 'carne' } : {})); itens.push(n); it.precos = ficam; tocar(it); return n;
    });
  }
  /** Junta o item B no A (o A dá o nome). Tamanhos diferentes: cada preço lembra o dele, e a comparação é por quilo ou litro. */
  async function juntar(aId, bId) {
    return await mudar(() => {
      const a = itens.find(x => x.id === aId), b = itens.find(x => x.id === bId); if (!a || !b || a === b) return null; const agora = Date.now(), ps = Object.assign({}, a.precos), fica = Object.assign({}, b.precos);
      Object.keys(b.precos).forEach((k) => { const p = b.precos[k]; if (p.x) return; const n = codigo('p'), tam = p.tam || b.tam; ps[n] = Object.assign({}, p, { a: agora }, tam && a.tam && !Etiqueta.mesmoTamanho(a.tam, tam) ? { tam } : {}); if (!tam || Etiqueta.mesmoTamanho(a.tam, tam)) delete ps[n].tam; fica[k] = Object.assign({}, p, { x: true, a: agora }); Fotos.copiar(k, n); });
      a.precos = ps; if (!a.tam && b.tam) a.tam = b.tam; tocar(a); b.precos = fica; b.excluido = true; tocar(b); return a;
    });
  }

  // ---- as fotos das etiquetas: pequenas, só neste celular, por 60 dias ----
  const Fotos = (() => {
    const G = Base.chave('etiquetas-fotos'), U = (id) => Base.raiz + 'etiqueta-foto/' + encodeURIComponent(id); const tem = () => !!window.caches;
    async function guardar(id, b) { if (tem()) await (await caches.open(G)).put(U(id), new Response(b, { headers: { 'Content-Type': 'image/jpeg', 'X-Em': String(Date.now()) } })); }
    async function ler(id) { try { const r = tem() && await (await caches.open(G)).match(U(id)); return r ? await r.blob() : null; } catch (e) { return null; } }
    const tirar = (id) => { if (tem()) caches.open(G).then(c => c.delete(U(id))).catch(() => {}); };
    const copiar = (de, para) => { ler(de).then(b => b && guardar(para, b)).catch(() => {}); };
    async function limpar(tudo) { if (!tem()) return; try { if (tudo) { await caches.delete(G); return; } const c = await caches.open(G); for (const k of await c.keys()) { const r = await c.match(k); if (Date.now() - Number((r && r.headers.get('X-Em')) || 0) > 60 * 86400000) await c.delete(k); } } catch (e) { /* segue */ } }
    return { guardar, ler, tirar, copiar, limpar };
  })();

  // ------------------------------------------------------------------
  //  Os mercados que o app já conhece
  // ------------------------------------------------------------------
  const CADEIAS = /\b(amigao|muffat\w*|savegnago|tauste|dalben|covabra|condor|angeloni|bistek|zaffari|spani|giassi|stok center|pao de acucar|prezunic|zona sul|verdemar|cidade cancao|oba hortifruti|max supermercados)\b/;
  /** Padaria e açougue são "mercado" para o Radar; aqui não (a não ser que o nome também diga que é mercado: "Mercado e Padaria Central"). */
  const soPadaria = (n) => /\b(padaria|panific\w*|confeitaria|acougue|casa de carnes|frigorifico)\b/.test(Lugares._normalizar(n)) && !/mercad|atacad/.test(Lugares._normalizar(n));
  const nomeDeMercado = (n) => !soPadaria(n) && (CADEIAS.test(Lugares._normalizar(n)) || Radar._tipoLoja({ itens: [] }, n) === 'mercado');
  /** Esta compra foi num mercado? O que a nota disse, o nome ou, sem nenhum dos dois, os itens (a maioria é coisa de mercado). */
  function compraDeMercado(l) {
    const n = l.estabelecimento; if (!n || l.excluirPendente || l.online || Lugares.conhecidaOnline(n) || soPadaria(n)) return false; if (l.tipoLoja) return l.tipoLoja === 'mercado'; if (nomeDeMercado(n)) return true;
    const I = l.itens || [], nn = Lugares._normalizar(n); if (I.length < 4 || /farma|drog|hotel|pousada|restaur|lanch|bar\b|posto/.test(nn)) return false; const sabe = I.filter((x) => { const e = Etiqueta.produtoDe(x.nome || x.descricao || ''); return e && e.p; }).length; return sabe >= 3 && sabe * 2 >= I.length;
  }
  /** "Av. Brasil, 453, Vila Nova, Piraju, SP" → "Av. Brasil, 453, Piraju": a rua, o número e a cidade (o bairro não cabe na linha). */
  function enderecoCurto(e) {
    const x = String(e || '').replace(/\b\d{5}-?\d{3}\b/g, '').replace(/,?\s*Brasil\s*$/i, '').replace(/[\s,\-–]+$/, ''), m = /^(.*?)[\s,\-–]*([^,\-–/]+?)\s*[-–,/]\s*([A-Z]{2})$/.exec(x); if (!m || /\d/.test(m[2])) return Lojas.curto(e);
    const p = m[1].split(/\s+[-–]\s+|\s*,\s*/).filter(Boolean); return [p[0], /^\d+\s?[a-z]?$/i.test(p[1] || '') ? p[1] : '', m[2].trim()].filter(Boolean).join(', ');
  }
  let comprou = null, comprouEm = 0; // os mercados dos gastos, com o endereço da nota (vale 1 minuto: a lista de gastos pode ser grande)
  async function mercadosDosGastos() {
    if (comprou && Date.now() - comprouEm < 60000) return comprou; const s = new Map();
    (await Banco.todos('lancamentos')).forEach((l) => { if (compraDeMercado(l)) { const k = sem(l.estabelecimento), e = l.endereco && l.enderecoDe !== 'gps' ? l.endereco : ''; if (!s.get(k)) s.set(k, e); } }); // (o endereço do GPS é de onde a pessoa lançou)
    comprou = s; comprouEm = Date.now(); return s;
  }
  /** [{ n, end, la, ln, d: metros ou null }]: das comparações, das localizações salvas e dos gastos em mercado; o mais perto primeiro. */
  async function conhecidos(pos) {
    const l = [], por = (n, la, ln, end, peso) => {
      const k = sem(n), p = la ? { lat: Number(la), lng: Number(ln) } : null; if (!k) return;
      // o mesmo nome (em outro lugar é outra loja) ou o mesmo endereço, com número (a razão social da nota e o nome da fachada): é um só
      let a = l.find(x => x.k === k && (!p || !x.la || Lugares.distancia(p, { lat: x.la, lng: x.ln }) < 300)) || (/\d/.test(end || '') && l.find(x => /\d/.test(x.end) && Lugares.mesmoEndereco(x.end, end))); if (!a) { a = { k, n, la: null, ln: null, end: '', peso: 0 }; l.push(a); }
      a.peso += peso; if (!a.la && p) { a.la = p.lat; a.ln = p.lng; } if (!a.end && end) a.end = end;
    };
    (await carregar()).filter(x => x.tipo === 'comp' && !x.excluido).slice(-30).forEach(c => mercadosDe(c).forEach(x => por(x.n, x.la, x.ln, '', 20)));
    try {
      const gastos = await mercadosDosGastos(), usados = new Set(l.map(x => x.k));
      (await Lugares.indice()).filter(g => !g.online).sort((a, b) => !!b.guardado - !!a.guardado || (b.qtd || 0) - (a.qtd || 0)).forEach((g) => {
        const nomes = [g.nome].concat(g.nomes || [], g.apelidos || []).map(sem); if (!usados.has(sem(g.nome)) && !nomes.some(n => gastos.has(n)) && !nomeDeMercado(g.nome)) return;
        const certo = g.guardado && !g.pontoAprendido; por(g.nome, certo ? g.lat : null, certo ? g.lng : null, g.endereco || nomes.map(n => gastos.get(n)).find(Boolean), 2 + (g.qtd || 0)); // (o ponto aprendido pelos gastos é de onde a pessoa lançou: pode ser a casa dela)
      });
    } catch (e) { /* sem as localizações */ }
    l.forEach((x) => { x.d = pos && x.la ? Lugares.distancia({ lat: pos.lat, lng: pos.lng }, { lat: x.la, lng: x.ln }) : null; });
    // sem o ponto no mapa, mas na mesma cidade dos que estão perto: vem antes dos de longe
    const cidade = (x) => sem(Lugares.cidadeDoTexto(x.end) || ''), perto = l.filter(x => x.d !== null && x.d < 30000).sort((a, b) => a.d - b.d).find(cidade), minha = perto ? cidade(perto) : '', ordem = (x) => (x.d !== null ? (x.d < 30000 ? 0 : 2) : minha && cidade(x) === minha ? 1 : 3);
    return l.sort((a, b) => ordem(a) - ordem(b) || (a.d || 0) - (b.d || 0) || b.peso - a.peso);
  }
  const metros = (d) => (d < 950 ? Math.max(10, Math.round(d / 10) * 10) + ' m' : (d < 9950 ? (d / 1000).toFixed(1).replace('.', ',') : Math.round(d / 1000)) + ' km');

  // ------------------------------------------------------------------
  //  Janelas
  // ------------------------------------------------------------------
  function folha(html, aoAbrir, aoVoltar) {
    App().abrirDialogo('<div class="fundo-dialogo folha-fundo mk-fundo"><div class="dialogo g-folha mk-folha" role="dialog"><div class="puxador" aria-hidden="true"></div>' + html + '</div></div>', () => { soltar(); if (aoVoltar) aoVoltar(); }, { fora: true });
    const f = document.querySelector('#dialogo .mk-folha'), soltar = acimaDoTeclado(f); f.addEventListener('click', (e) => { if (e.target.closest('[data-folha="fechar"]')) { fechar(); if (aoVoltar) aoVoltar(); } });
    const fechar = () => { soltar(); if (document.body.contains(f)) App().fecharDialogo(); }; if (aoAbrir) aoAbrir(f, fechar); return fechar;
  }
  /** O teclado do celular cobre o que está embaixo: a janela sobe junto com ele. */
  function acimaDoTeclado(el) {
    const v = window.visualViewport; if (!v) return () => {}; const por = () => { const k = Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop)); el.style.marginBottom = k > 60 ? k + 'px' : ''; el.style.maxHeight = k > 60 ? Math.round(v.height - 10) + 'px' : ''; };
    v.addEventListener('resize', por); v.addEventListener('scroll', por); por(); return () => { v.removeEventListener('resize', por); v.removeEventListener('scroll', por); };
  }
  // ------------------------------------------------------------------
  //  Adicionar mercado: escolher um dos que o app já conhece ou cadastrar (nome e endereço). dados da tela: { para: 'm1' | 'm2', mesma: com a lista da última vez }
  // ------------------------------------------------------------------
  const PERTO = 250; // metros: até aqui, a pessoa está no mercado
  let onde = null, ondeEm = 0, opcoes = [], mercadoAqui = null, pular = false; // onde o celular está (vale 2 minutos) | pular: já escolheu, então a tela do meio não aparece na volta
  const permitiuGps = async () => (await Permissoes.estado('geolocation')) === 'sim';
  async function ondeEstou(pedir, denovo) {
    if (!denovo && onde && Date.now() - ondeEm < 120000) return onde; if (!pedir && !(await permitiuGps())) return null;
    const p = await App().obterLocalizacao(pedir ? 15000 : 9000); if (p) { onde = p; ondeEm = Date.now(); } return p;
  }
  const primeiroDe = (d, campo = 'n') => { const c = compAtual(); return d && d.para === 'm2' && c ? (mercadosDe(c)[0] || {})[campo] || '' : ''; };
  async function adicionar(para, mesma) { const d = { para, mesma: !!mesma }, fora = sem(primeiroDe(d)); ir((await conhecidos(null)).some(x => sem(x.n) !== fora) ? 'mercado-qual' : 'mercado-novo', d); }
  const comecar = (mesma) => adicionar('m1', mesma), outroMercado = () => adicionar('m2');
  async function renderQual(d) {
    d = d || {}; await carregar(); const fora = primeiroDe(d), l = (await conhecidos(onde)).filter(x => sem(x.n) !== sem(fora)), aqui = l[0] && l[0].d !== null && l[0].d < PERTO ? l[0] : null, resto = l.filter(x => x !== aqui), todos = resto.length <= 8 || d.todos;
    $('mkq-sub').textContent = fora ? `o segundo, para comparar com ${primeiroDe(d, 'b')}` : 'em qual você está?';
    opcoes = l; const linha = (x) => `<button type="button" class="mk-mer${x === aqui ? ' aqui' : ''}" data-mkq="${l.indexOf(x)}"><span class="ic" aria-hidden="true">🏪</span><span class="t"><b>${esc(x.n)}</b>${x.end ? `<small>${esc(enderecoCurto(x.end))}</small>` : ''}</span>${x !== aqui && x.d !== null ? `<span class="d">a ${metros(x.d)}</span>` : ''}</button>`;
    const h = (aqui ? '<h3>📍 VOCÊ ESTÁ AQUI</h3>' + linha(aqui) : '') + (resto.length ? `<h3>${aqui ? 'OUTROS MERCADOS' : 'SEUS MERCADOS'}</h3>` + (todos ? resto : resto.slice(0, 7)).map(linha).join('') : '') + (todos ? '' : `<button type="button" class="botao mk-largo" data-mkq-todos>Ver todos (${resto.length})</button>`) +
      '<button type="button" class="botao mk-tracejado" data-mkq-novo>➕ Cadastrar outro mercado</button>';
    trocar($('mkq-corpo'), h);
  }
  /** Escolheu (ou cadastrou) o mercado: vira o primeiro de uma comparação nova, ou o segundo da que está aberta, e a lista abre. daqui: { mesma }, quando veio da primeira tela ("Começar neste mercado"): não há tela para voltar. */
  async function usarMercado(m, daqui) {
    const d = daqui || App().dadosTela() || {}, c = compAtual(), agora = Date.now(), dados = (o) => Object.assign({ n: m.n, o, a: agora }, m.la ? { la: Number(m.la), ln: Number(m.ln) } : {});
    if (d.para === 'm2' && c) await mudar(() => { c.mercados = Object.assign({}, c.mercados, { m2: dados(2) }); c.atual = 'm2'; tocar(c); });
    else {
      const id = codigo('mc'), u = d.mesma && comps().find(x => doComp(x.id).length), de = u ? doComp(u.id).sort((x, y) => x.criadoEm - y.criadoEm) : [];
      await mudar((l) => {
        comps().forEach((x) => { if (!x.encerrada) { x.encerrada = true; tocar(x); } });
        l.push(tocar({ id, tipo: 'comp', mercados: { m1: dados(1) }, atual: 'm1', encerrada: false, criadoEm: agora, excluido: false }));
        de.forEach((x, k) => l.push(tocar(Object.assign({ id: codigo('mi'), tipo: 'item', comp: id, nome: x.nome, p: x.p, t: x.t, tam: x.tam, pego: false, precos: {}, criadoEm: agora + k, excluido: false }, x.g ? { g: x.g } : {}))));
      });
      atualId = id;
    }
    ultimos = []; if (daqui) { await render(); return true; } limparNovo(); pular = true; App().voltar(); return true;
  }

  // ---- cadastrar: o nome traz os de perto (pela internet), já com o endereço; o endereço também dá para digitar, pegar pelo GPS ou marcar no mapa
  const Cad = { nome: '', end: '', ponto: null, vez: 0, vezE: 0, rel: 0, relE: 0, meus: [], perto: [], ends: [], mudou: 0 }; // (fica, se a pessoa sair da tela e voltar)
  // As sugestões empurram os botões para baixo: com o dedo na tela elas esperam, e o que acabou de chegar embaixo do dedo não vale como toque
  let dedo = false, naFila = [], ocupado = false;
  const semODedo = () => (dedo ? new Promise(ok => naFila.push(ok)) : Promise.resolve()), acabouDeMudar = () => Date.now() - Cad.mudou < 350;
  function soltou() { if (!dedo) return; dedo = false; setTimeout(() => { if (!dedo) naFila.splice(0).forEach(f => f()); }, 80); }
  /** Dois toques seguidos valem um só (fn devolve true quando vai sair da tela: espera ela sumir). */
  async function umaVez(fn) { if (ocupado) return; ocupado = true; let saiu = false; try { saiu = await fn(); } finally { if (saiu) setTimeout(() => { ocupado = false; }, 500); else ocupado = false; } }
  const jaProcurei = new Map();
  function limparNovo() { pararBuscas(); Object.assign(Cad, { nome: '', end: '', ponto: null }); }
  /** Troca o que está na tela só se mudou mesmo (e marca a hora). */
  function trocar(el, h) { if (el.posto === h) return; el.posto = h; el.innerHTML = h; Cad.mudou = Date.now(); }
  const esconder = (id) => { const e = $(id); trocar(e, ''); e.classList.add('oculto'); };
  function pararBuscas() { clearTimeout(Cad.rel); clearTimeout(Cad.relE); Cad.vez++; Cad.vezE++; }
  function mostrarPonto() { const e = $('mkn-ponto'), p = Cad.ponto; e.textContent = !p ? '' : p.de === 'gps' ? '✓ Marcado onde você está agora' : '✓ Marcado no mapa'; e.classList.toggle('ok', !!p); }
  function abrirNovo() {
    $('mkn-nome').value = Cad.nome; $('mkn-end').value = Cad.end; $('mkn-erro').textContent = ''; esconder('mkn-nomes'); esconder('mkn-ends'); mostrarPonto(); if (!Cad.nome) setTimeout(() => { if (App().telaAtual() === 'mercado-novo') $('mkn-nome').focus({ preventScroll: true }); }, 80); ondeEstou(false);
  }
  function porNome(v) { Cad.nome = v; $('mkn-nome').value = v; $('mkn-erro').textContent = ''; }
  function porEndereco(v, ponto) { Cad.end = v; $('mkn-end').value = v; if (ponto !== undefined) Cad.ponto = ponto; mostrarPonto(); }
  async function lojasDePerto(nome) {
    const p = onde, cidade = p ? '' : await Lugares.cidadeDoDia(Date.now()); if (!p && !cidade) return null; const k = Lugares._normalizar(nome) + '|' + (p ? p.lat.toFixed(2) + ',' + p.lng.toFixed(2) : cidade); if (jaProcurei.has(k)) return jaProcurei.get(k);
    const mapa = await Lojas.mapaAberto(p ? nome : `${nome} ${cidade.replace(/ - [A-Z]{2}$/, '')}`, { perto: p }), r = await Api.chamar('procurarLoja', Object.assign({ nome, lista: true, mapa }, p ? { lat: p.lat, lng: p.lng } : { cidade }), { tempoMs: 15000 }), l = (r && r.lista) || (r && r.achou ? [r.achou] : []); jaProcurei.set(k, l); return l;
  }
  async function sugerirNomes() {
    const t = $('mkn-nome').value.trim(), vez = ++Cad.vez, el = $('mkn-nomes'), fora = sem(primeiroDe(App().dadosTela())); clearTimeout(Cad.rel); Cad.perto = []; if (!t) { esconder('mkn-nomes'); return; }
    const meus = (await conhecidos(onde)).map(x => ({ x, c: Lojas.combina(x.n, t) })).filter(y => y.c && y.c.nota < 3 && sem(y.x.n) !== fora).slice(0, 3).map(y => ({ m: y.x, nome: y.x.n, ic: '🏪', linha: [y.x.end ? enderecoCurto(y.x.end) : '', 'já está na sua lista'].filter(Boolean).join(' · '), ini: y.c.ini, fim: y.c.fim })); if (vez !== Cad.vez) return; Cad.meus = meus;
    const por = async (perto) => { await semODedo(); if (vez !== Cad.vez) return; const h = Lojas.html(t, Cad.meus, perto); trocar(el, h); el.classList.toggle('oculto', !h); }, titulo = onde ? 'Perto de você' : 'No mapa';
    if (Lugares._normalizar(t).length < 3 || !navigator.onLine || !Api.urlConfigurada()) { por(null); return; }
    por({ titulo, estado: 'procurando', lista: [] });
    Cad.rel = setTimeout(async () => {
      let l = null; try { l = await lojasDePerto(t); } catch (e) { l = null; } if (vez !== Cad.vez) return; if (!l) { por(null); return; }
      Cad.perto = l.filter(x => !Cad.meus.some(y => sem(y.nome) === sem(x.nome) && (!y.m.la || Lugares.distancia({ lat: y.m.la, lng: y.m.ln }, x) < 300))).slice(0, 5);
      por({ titulo, estado: Cad.perto.length ? '' : 'nada', lista: Cad.perto.map(x => ({ nome: x.nome, ic: '🛒', linha: [x.m != null ? Lugares.textoDistancia(x.m) : '', x.endereco ? Lojas.curto(x.endereco) : x.regiao].filter(Boolean).join(' · ') || 'no mapa', ini: 0, fim: 0 })) });
    }, 600);
  }
  /** Sem o endereço, ele chega depois (o ponto já está marcado). */
  async function enderecoDoPonto(p) { try { const r = await Api.chamar('endereco', { lat: p.lat, lng: p.lng }, { tempoMs: 9000 }); if (r && r.endereco && Cad.ponto === p && !$('mkn-end').value.trim()) porEndereco(String(r.endereco).replace(/,?\s*Brasil\s*$/i, '')); } catch (e) { /* fica só o ponto */ } }
  function escolherNome(b) {
    if (acabouDeMudar()) return; Cad.vez++; clearTimeout(Cad.rel);
    if (b.dataset.sg !== undefined) { const x = Cad.meus[Number(b.dataset.sg)]; if (x) umaVez(() => usarMercado(x.m)); return; } // (já está cadastrado: é ele)
    const x = b.dataset.sgp !== undefined && Cad.perto[Number(b.dataset.sgp)]; esconder('mkn-nomes'); $('mkn-nome').blur();
    if (x) { porNome(x.nome); const p = { lat: Number(x.lat), lng: Number(x.lng), de: 'lista' }; porEndereco(String(x.endereco || '').replace(/,?\s*Brasil\s*$/i, ''), p); if (!x.endereco) enderecoDoPonto(p); } else $('mkn-end').focus();
  }
  function sugerirEnderecos() {
    const t = $('mkn-end').value.replace(/\s+/g, ' ').trim(), vez = ++Cad.vezE, el = $('mkn-ends'); clearTimeout(Cad.relE); if (Lugares._normalizar(t).replace(/ /g, '').length < 5 || !navigator.onLine || !Api.urlConfigurada()) { esconder('mkn-ends'); return; }
    Cad.relE = setTimeout(async () => {
      let l = []; try { l = (await Lugares.procurarEndereco(t, onde || undefined, 12000)).lista || []; } catch (e) { l = []; } await semODedo(); if (vez !== Cad.vezE) return; Cad.ends = l.slice(0, 4);
      trocar(el, Cad.ends.map((x, i) => `<button type="button" data-sge="${i}"><span class="sg-i" aria-hidden="true">📍</span><span class="sg-t"><b>${esc(x.nome)}</b><small>${esc(x.regiao)}</small></span></button>`).join('')); el.classList.toggle('oculto', !Cad.ends.length);
    }, 700);
  }
  function escolherEndereco(x) {
    if (acabouDeMudar()) return; const num = x.tipo === 'numero' ? '' : (/,?\s(\d{1,5})\b(?!.*\b\d)/.exec($('mkn-end').value) || [])[1] || ''; Cad.vezE++; esconder('mkn-ends'); $('mkn-end').blur();
    porEndereco([x.nome + (num && !String(x.nome).includes(num) ? ', ' + num : ''), x.regiao].filter(Boolean).join(', '), x.tipo === 'cidade' ? null : { lat: Number(x.lat), lng: Number(x.lng), de: 'lista' });
  }
  async function estouNele() {
    const b = $('mkn-aqui'), era = b.textContent; b.disabled = true; b.textContent = '📍 Procurando…'; ondeEm = 0; const p = await ondeEstou(true); b.disabled = false; b.textContent = era; if (App().telaAtual() !== 'mercado-novo') return;
    if (!p) { const r = Permissoes.recadoGps(); App().toast(r ? r.titulo : 'O celular não disse onde você está. Tente de novo.', 5000); return; } Cad.vezE++; esconder('mkn-ends'); const q = { lat: p.lat, lng: p.lng, de: 'gps' }; porEndereco('', q); enderecoDoPonto(q);
  }
  async function marcarNoMapa() {
    const p = Cad.ponto || onde || {}, r = await Lugares.escolherNoMapa({ lat: p.lat === undefined ? null : p.lat, lng: p.lng === undefined ? null : p.lng, titulo: 'Onde fica o mercado?', sub: Cad.nome, botao: 'Usar este lugar', buscar: true }); if (!r || App().telaAtual() !== 'mercado-novo') return;
    Cad.vezE++; esconder('mkn-ends'); porEndereco(r.endereco || Cad.end, { lat: r.lat, lng: r.lng, de: 'mapa' });
  }
  async function salvarNovo() {
    pararBuscas(); esconder('mkn-nomes'); esconder('mkn-ends'); const nome = $('mkn-nome').value.replace(/\s+/g, ' ').trim(), end = $('mkn-end').value.replace(/\s+/g, ' ').trim(), erro = (x) => { $('mkn-erro').textContent = x; }, fora = primeiroDe(App().dadosTela()), p = Cad.ponto;
    if (nome.length < 2) { erro('Escreva o nome do mercado.'); $('mkn-nome').focus(); return; } if (fora && sem(nome) === sem(fora)) { erro('Este já é o primeiro mercado. Escreva o nome do outro.'); return; }
    const cs = (await App().listas()).categorias, usada = (await Lugares.indice()).find(g => !g.online && nomeDeMercado(g.nome) && cs.includes(g.categoria)), cat = cs.includes('Mercado') ? 'Mercado' : usada ? usada.categoria : ['Alimentação', 'Compras', 'Outros'].find(c => cs.includes(c)) || cs[0];
    const r = await Lugares.checarNovo({ nome, cat, endereco: end, ponto: p });
    if (r) { const e = await Lugares.perguntarDuplicado(r, nome, { k: 'merc', singular: 'mercado' }); if (!e) return; if (e === 'usar') { const g = r.igual || r.parecido, falta = Object.assign(end && !g.endereco ? { endereco: end } : {}, p && !Lugares.temPonto(g) ? { lat: p.lat, lng: p.lng, pontoManual: true } : {}); if (Object.keys(falta).length) { await Lugares.guardar(g, falta); Lugares.invalidar(); App().agendarSync(800); } return usarMercado({ n: g.nome, la: falta.lat || g.lat, ln: falta.lng || g.lng }); } } // (o endereço que a pessoa escreveu fica nela)
    await Lugares.guardar({ id: '', nome, categoria: cat, endereco: '', lat: null, lng: null, cnpj: '', favorito: null, nomes: [], guardado: false }, Object.assign({ endereco: end, pontoManual: !!p }, p ? { lat: p.lat, lng: p.lng } : {}));
    Lugares.invalidar(); App().agendarSync(800); App().toast('Mercado cadastrado'); return usarMercado({ n: nome, la: p ? p.lat : null, ln: p ? p.lng : null });
  }
  async function estouEm(id) { const c = compAtual(); if (!c || c.atual === id) return; await mudar(() => { c.atual = id; tocar(c); }); ultimos = []; render(); }

  // ------------------------------------------------------------------
  //  O leitor: baixa uma vez
  // ------------------------------------------------------------------
  let semLeitor = ''; // '' | 'falta' | 'baixando' | 'sem' (este celular não consegue) | 'erro'
  async function prepararLeitor() {
    if (!Leitor.suportado() || !Camera.suportada()) { semLeitor = 'sem'; desenharLeitor(); return; }
    if (await Leitor.guardado()) { semLeitor = ''; desenharLeitor(); return; }
    semLeitor = 'falta'; if (Leitor.baixandoAgora() !== null || Sync.conexao() === 'wifi') baixarLeitor(); else desenharLeitor(); // (no Wi-Fi baixa sozinho; nos dados móveis, pergunta)
  }
  async function baixarLeitor(aoAndar) {
    semLeitor = 'baixando'; desenharLeitor();
    try { await Leitor.baixar((v) => { if (aoAndar) aoAndar(v); desenharLeitor(v); }); semLeitor = ''; desenharLeitor(); return true; } catch (e) { semLeitor = e && e.codigo === 'sem_suporte' ? 'sem' : 'erro'; desenharLeitor(); return false; }
  }
  function desenharLeitor(v) {
    const el = $('mk-leitor'); if (!el) return; const pct = Math.round((v === undefined ? Leitor.baixandoAgora() || 0 : v) * 100);
    const h = semLeitor === 'baixando' ? `<div class="mk-baixa"><span>Baixando o leitor de etiquetas… ${pct}%</span><div class="mk-barra"><i style="width:${pct}%"></i></div><small>É uma vez só. Depois funciona sem internet.</small></div>`
      : semLeitor === 'falta' || semLeitor === 'erro' ? `<div class="mk-baixa"><span>${semLeitor === 'erro' ? 'Não consegui baixar o leitor de etiquetas.' : 'Falta baixar o leitor de etiquetas.'}</span><small>São ${Leitor.TAMANHO_MB} MB, uma vez só. Depois funciona sem internet.</small><button type="button" class="botao" data-mk="baixar">⬇️ ${semLeitor === 'erro' ? 'Tentar de novo' : 'Baixar agora'}</button></div>`
      : semLeitor === 'sem' ? '<div class="mk-baixa"><span>Este navegador não consegue ler etiquetas pela câmera.</span><small>Use Digitar ou Falar.</small></div>' : '';
    if (el.innerHTML !== h) el.innerHTML = h;
  }
  /** Antes de abrir a câmera: o leitor está aqui? Se não, baixa (mostrando quanto falta). */
  async function leitorPronto() {
    if (await Leitor.guardado()) { semLeitor = ''; desenharLeitor(); return true; }
    if (!Leitor.suportado() || !Camera.suportada()) { await App().avisar('Este navegador não consegue ler etiquetas pela câmera. Use Digitar ou Falar.'); return false; }
    if (!navigator.onLine) { await App().avisar('O leitor de etiquetas ainda não está neste celular, e agora não há internet para baixar. Use Digitar ou Falar por enquanto.'); return false; }
    return await new Promise((ok) => {
      let fim = false; const dar = (x) => { if (!fim) { fim = true; ok(x); } };
      folha(`<h3>📷 Leitor de etiquetas</h3><p class="sub">São ${Leitor.TAMANHO_MB} MB, uma vez só. Depois ele funciona sem internet.</p><div id="mk-b1"><button type="button" class="botao primario mk-largo" id="mk-b2">⬇️ Baixar agora</button></div><div class="botoes"><button class="botao" type="button" data-folha="fechar">Agora não</button></div>`, (f, fechar) => {
        const ja = async () => {
          $('mk-b1').innerHTML = '<div class="mk-baixa"><span id="mk-b3">Baixando… 0%</span><div class="mk-barra"><i id="mk-b4" style="width:0%"></i></div></div>';
          const deu = await baixarLeitor((v) => { const a = $('mk-b3'), b = $('mk-b4'); if (a) a.textContent = `Baixando… ${Math.round(v * 100)}%`; if (b) b.style.width = Math.round(v * 100) + '%'; });
          if (fim) return; if (deu) { fechar(); dar(true); } else if ($('mk-b1')) { $('mk-b1').innerHTML = '<p class="erro">Não consegui baixar. Confira a internet.</p><button type="button" class="botao primario mk-largo" id="mk-b2">Tentar de novo</button>'; $('mk-b2').onclick = ja; }
        };
        $('mk-b2').onclick = ja; if (semLeitor === 'baixando' || Sync.conexao() === 'wifi') ja();
      }, () => dar(false));
    });
  }

  // ------------------------------------------------------------------
  //  A câmera aberta
  // ------------------------------------------------------------------
  let alvo = ''; // o item que a pessoa tocou ("📷 preço"): a próxima etiqueta é dele
  const outroDe = (c) => mercadosDe(c).find(m => m.id !== c.atual) || null, aquiDe = (c) => mercadosDe(c).find(m => m.id === c.atual) || { n: '', b: '', id: c.atual };
  /** O nome com a marca: "Arroz 5 kg · Solito" (numa cerveja, a marca já está no nome). */
  const comMarca = (it, p) => nomeDe(it) + (!contaMarca(it) && marca(it, p) ? ' · ' + marca(it, p) : '');
  /** Compara o preço lido com o do outro mercado: { balao, tipo }. A mesma marca, se ela foi vista lá; se não foi, a mais barata de lá. */
  function veredito(c, r) {
    const it = r.item, o = outroDe(c), v = Object.assign({ id: r.id }, it.precos[r.id]), la = o ? melhor(it, o.id) : null; if (!la) return { balao: [comMarca(it, v), `✓ ${R(v.v)}`], tipo: 'ok' };
    const k = marcaDoPreco(it, v), mesma = contaMarca(it) ? la : precosDe(it, o.id).filter(p => mesmaMarca(it, p, k)).sort((x, y) => noTamanho(it, x) - noTamanho(it, y))[0], q = mesma || la, d = Math.round(noTamanho(it, q) - noTamanho(it, v)), nm = `${comMarca(it, v)} · ${R(v.v)}`;
    if (d > 0) return { balao: [nm, melhor(it, c.atual).id === r.id && noTamanho(it, la) > noTamanho(it, v) ? `Leve daqui · ${R(d)} a menos` : `${R(d)} a menos que no ${o.b}`], tipo: 'ok' };
    if (d < 0) return { balao: [nm, mesma || !marca(it, la) ? `No ${o.b} é ${R(-d)} a menos` : `No ${o.b} tem ${marca(it, la)} por ${R(la.v)}`], tipo: 'caro' };
    return { balao: [nm, `Mesmo preço do ${o.b}`], tipo: 'neutro' };
  }
  /** O preço está muito longe do do outro mercado (ou de outra etiqueta do mesmo item)? Aí pode ser leitura errada: melhor conferir. */
  function estranho(c, L, it) { const ps = it ? precosDe(it).filter(p => !p.tam) : []; if (!ps.length || (L.tam && it.tam && !Etiqueta.mesmoTamanho(L.tam, it.tam))) return false; const m = ps.reduce((s, p) => s + p.v, 0) / ps.length; return L.preco > m * 3 || L.preco * 3 < m; }
  let conferidas = []; // as etiquetas que a pessoa conferiu agora: [{ id do preço, item, m, t: o texto, lido: o preço que o leitor leu }] (numa etiqueta ruim o leitor erra sempre igual: não pergunta de novo)
  /** Só o que interessa do texto da etiqueta: sem o código, as datas e "PCT". */
  const nucleo = (t) => sem(String(t || '').replace(/\d{1,2}\/\d{1,2}(\/\d{2,4})?/g, ' ').replace(/\b\d{5,}\b/g, ' ').replace(/\b(PCT|UND?|CX|COD|FD|EAN)\b/gi, ' '));
  /** É a mesma etiqueta, lida com uma letra trocada na marca? Duas marcas que o app conhece (Liza e Soya) nunca são a mesma; se uma das leituras não pegou a marca, pode ser. k: a marca da leitura nova. */
  function mesmaEtiqueta(it, p, k, texto, quanto) { if (mesmaMarca(it, p, k)) return true; const m = marcaDoPreco(it, p).ws; return !m.length || !k.ws.length || (!p.b && !(Etiqueta.marcaConhecida(m) && Etiqueta.marcaConhecida(k.ws)) && iguais(p.t, texto) >= quanto); }
  /** Quanto dois textos são iguais (0 a 1), pelas letras trocadas: a mesma etiqueta nem sempre é lida letra por letra igual (1 em cada 5 pode mudar); outra marca muda mais que isso. */
  function iguais(a, b) {
    a = nucleo(a); b = nucleo(b); if (!a || !b) return 0; if (a === b) return 1; let v = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) { const w = [i]; for (let j = 1; j <= b.length; j++) w[j] = Math.min(v[j] + 1, w[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); v = w; }
    return 1 - v[b.length] / Math.max(a.length, b.length);
  }
  function jaConferida(L) {
    const c = compAtual(); if (!c || !conferidas.length) return false; const it = acharItem(doComp(c.id), L, c.atual); if (!it) return false;
    return conferidas.some((x) => { const p = x.m === c.atual && x.item === it.id && it.precos[x.id]; if (!p || p.x) return false; const s = iguais(x.t, L.texto); return s >= .8 || (s >= .6 && !!L.preco && x.lido === L.preco); });
  }
  /** O preço que esta mesma etiqueta (o mesmo texto) já tem neste mercado, ou null. */
  function daMesma(L, it, m, quanto = .9) { const agora = Date.now(), k = it && marcaDoPreco(it, { s: L.sub || '' }); return !it || nucleo(L.texto).length < 6 ? null : precosDe(it, m).find(p => agora - p.em < 3 * 3600000 && iguais(p.t, L.texto) >= quanto && mesmaEtiqueta(it, p, k, L.texto, quanto)) || null; }
  const jaEsta = (r) => ({ balao: `${comMarca(r.item, r.item.precos[r.id])} já está: ${R(r.item.precos[r.id].v)}`, tipo: 'neutro', vibrar: false });
  async function daCamera(L, foto) {
    const c = compAtual(); if (!c || jaConferida(L)) return null; const l = doComp(c.id), a = alvo && l.find(x => x.id === alvo);
    if (a) { // procurando um item: é ele mesmo?
      const s = Etiqueta.parecido({ p: a.p, tipo: a.t, tam: a.tam, nome: a.nome, texto: a.nome }, L), achou = acharItem(l, L, c.atual);
      // é outro da lista, ou outro produto: registra à parte e continua procurando. Parece ele, mas algo não bate (o tamanho, ou um nome que o app não conhece): pergunta
      if (s < .7 && achou !== a) { if (!achou && (a.p === L.p || !a.p || !L.p)) return { conferir: 'outro', balao: 'É este o que você procura?' }; }
      else { if (estranho(c, L, a)) return { conferir: 'longe' }; const r = await registrar(L, { c: 'foto', alvo: a.id, foto: foto() }); alvo = ''; return r && (r.repetido ? jaEsta(r) : veredito(c, r)); }
    }
    const it = acharItem(l, L, c.atual), p0 = daMesma(L, it, c.atual); if (p0 && p0.v !== L.preco) return { conferir: 'mudou', antes: p0.id }; // (a mesma etiqueta com outro preço: uma das duas leituras está errada)
    if (estranho(c, L, it)) return { conferir: 'longe' };
    const r = await registrar(L, { c: 'foto', foto: foto() }); if (!r) return null;
    return r.repetido ? (r.ha > 9000 ? jaEsta(r) : null) : veredito(c, r);
  }
  const linhaMini = (it, preco, extra, novo) => `<div class="mk-ln${novo ? ' novo' : ''}"><div class="t"><b>${esc(titulo(it))}</b><small>${esc(extra)}</small></div>${preco}</div>`;
  const pilula = (v, ganha) => `<span class="mk-pr${ganha ? ' me' : ''}">${v === null ? '–' : N(v)}</span>`;
  const modos = (tv) => `<div class="etq-modo"><button type="button" class="${tv ? '' : 'on'}" data-etq="etiquetas" aria-pressed="${!tv}">🏷️ Etiquetas</button><button type="button" class="${tv ? 'on' : ''}" data-etq="tv" aria-pressed="${!!tv}">📺 TV do açougue</button></div>`;
  function painel(el) {
    if (AoVivo.naTV()) { painelTV(el); return; }
    const c = compAtual(); if (!c || !el) return; const ms = mercadosDe(c), o = outroDe(c), l = doComp(c.id), cot = o && l.some(it => melhor(it, o.id)), daqui = ultimos.filter(u => u.m === c.atual).slice().reverse();
    const vistos = daqui.map((u) => { const it = l.find(x => x.id === u.item), p = it && it.precos[u.preco]; return p && !p.x ? { it, p } : null; }).filter(Boolean); // (cada etiqueta lida, com a marca dela)
    const a = alvo && l.find(x => x.id === alvo), botoes = '<div class="mk-tres"><button type="button" class="botao" data-etq="digitar">⌨️ Digitar</button><button type="button" class="botao" data-etq="falar">🎤 Falar</button><button type="button" class="botao primario" data-etq="pronto">Pronto</button></div>';
    let h = '';
    if (a) { const la = o && melhor(a, o.id); h = `<h3>PROCURANDO</h3><div class="mk-lst"><div class="mk-ln novo"><div class="t"><b>${esc(nomeDe(a))}</b><small>${la ? `No ${esc(o.b)}: ${R(la.v)}${marca(a, la) ? ' · ' + esc(marca(a, la)) : ''}` : 'A próxima etiqueta vale para ele'}</small></div><button type="button" class="link-pequeno" data-etq="largar">Parar</button></div></div>`; }
    else if (cot) {
      const faltam = l.filter(it => melhor(it, o.id) && !melhor(it, c.atual) && !ehCarne(it)), mostra = vistos.slice(0, faltam.length > 1 ? 1 : 2).map(x => [x.it, x.p]).concat(faltam.slice(0, 3).map(it => [it, null])).slice(0, 3);
      h = `<h3>COMPARANDO COM O ${esc(o.b.toUpperCase())}</h3><div class="mk-lst"><div class="mk-ln cab"><div class="t"></div><span class="mk-pr">${esc(o.b)}</span><span class="mk-pr">Aqui</span></div>` + mostra.map(([it, aq], k) => {
        const mais = melhor(it, o.id), igual = aq && !contaMarca(it) ? precosDe(it, o.id).filter(p => mesmaMarca(it, p, marcaDoPreco(it, aq))).sort((x, y) => x.v - y.v)[0] : null, la = igual || mais, p = duelo(it, la, aq).vence, m = aq ? marca(it, aq) : marca(it, la);
        return linhaMini(it, pilula(la ? la.v : null, p === 'a') + (aq ? pilula(aq.v, p === 'b') : '<span class="mk-pr fa">📷</span>'), aq ? [m || (la ? '' : 'agora'), la && !igual && !contaMarca(it) && marca(it, la) ? `lá: ${marca(it, la)}` : ''].filter(Boolean).join(' · ') : 'falta ver aqui' + (m ? ' · ' + m : ''), !!aq && k === 0);
      }).join('') + '</div>';
    } else if (vistos.length) h = '<h3>REGISTRADOS AGORA</h3><div class="mk-lst">' + vistos.slice(0, 3).map(({ it, p }, k) => linhaMini(it, `<span class="v">${N(p.v)}</span>`, marca(it, p), k === 0)).join('') + '</div>';
    else h = '<p class="mk-como">Aponte para a etiqueta do preço e pare um instante. O item entra sozinho e o celular vibra.</p>';
    if (!a) h = modos(false) + h; h += daqui.length && !a ? '<button type="button" class="mk-desf" data-etq="desfazer">↩ Desfazer o último</button>' : '<div class="mk-vao"></div>';
    el.innerHTML = h + botoes;
  }
  // ---- a TV do açougue: a câmera junta as linhas, e a pessoa confere a lista antes de registrar ----
  const lidas = []; let lidasOnde = ''; // o que foi lido na TV e ainda não foi registrado (não se perde se a câmera fechar), e em qual mercado
  const daTV = () => lidas.filter(x => !x.fora), nomeDaTV = (x) => { const e = Etiqueta.daTabela(x.texto); return !e ? x.texto : e.carne ? e.nome : nomeDe(e); }, quantasDaTV = (n) => P(n, '1 carne', '# carnes');
  function painelTV(el) {
    const l = daTV(), ult = l.slice(-3).reverse(), resto = l.length - ult.length;
    el.innerHTML = modos(true) + (l.length ? `<h3>LI NA TV</h3><div class="mk-lst">${ult.map((x, k) => `<div class="mk-ln"><div class="t"><b>${esc(nomeDaTV(x))}</b><small>${[x.firme ? '' : 'conferindo…', k === ult.length - 1 && resto ? 'e mais ' + resto : ''].filter(Boolean).join(' · ')}</small></div><span class="v">${N(x.preco)}</span></div>`).join('')}</div><p class="dica mk-dica">A TV troca de página? Continue apontando: eu vou juntando.</p>` : '<p class="mk-como">Aponte para a TV, com ela inteira na moldura. Longe? Aproxime com dois dedos. O app lê todas de uma vez.</p>') +
      `<div class="mk-dois"><button type="button" class="botao" data-etq="pronto">${l.length ? 'Cancelar' : 'Fechar'}</button>${l.length ? `<button type="button" class="botao primario" data-etq="conferir">Conferir ${l.length === 1 ? 'a carne' : 'as ' + l.length}</button>` : ''}</div>`;
  }
  let registrouTV = false;
  /** Registrou a TV: mostra a Carne. */
  function mostrarCarne(c) { registrouTV = false; if (!ehTela(App().telaAtual())) return; if ((App().dadosTela() || {}).grupo !== 'carne' && doComp(c.id).some(ehCarne)) setTimeout(() => ir('mercado-item', { grupo: 'carne', comp: c.id }), 60); else render(); }
  /** A lista para conferir: tocar numa linha corrige, o × tira. "Ler mais" volta para a câmera (a TV pode ter outra página). */
  async function conferirTV() {
    const c = compAtual(); if (!c || !daTV().length) return; let aberta = null;
    await new Promise((ok) => folha('<div id="mk-tv"></div>', (f, fechar) => {
      const el = $('mk-tv'), rol = () => { const r = $('mk-tvl'); return r ? r.scrollTop : 0; };
      const ver = () => {
        const l = daTV(), onde = rol(); el.innerHTML = `<h3>📺 Li ${quantasDaTV(l.length)}</h3><p class="sub">No <b>${esc(aquiDe(c).n)}</b>, o preço do quilo. Confira: errou alguma? Toque nela.</p><div class="mk-lst" id="mk-tvl">${l.map((x) => x === aberta ? `<div class="mk-tved"><input id="mk-tvn" value="${esc(nomeDaTV(x))}" maxlength="80" autocomplete="off" aria-label="Nome"><input id="mk-tvp" class="caixa-registradora" data-casas="2" inputmode="numeric" autocomplete="off" value="${N(x.preco)}" aria-label="Preço do quilo"><button type="button" class="botao primario" data-tv="ok">OK</button></div>`
          : `<div class="mk-ln" data-tv="abrir" data-n="${x.n}" role="button" tabindex="0"><div class="t"><b>${esc(nomeDaTV(x))}</b><small>${x.clara || x.meu ? '' : '<i class="mk-duv">confira o preço</i>'}</small></div><span class="v">${N(x.preco)}</span><button type="button" class="mk-x" data-tv="tirar" data-n="${x.n}" aria-label="Tirar ${esc(nomeDaTV(x))}">×</button></div>`).join('')}</div>` +
          `<div class="mk-dois"><button type="button" class="botao" data-tv="mais">📷 Ler mais</button><button type="button" class="botao primario" data-tv="registrar" ${l.length ? '' : 'disabled'}>Registrar ${l.length || ''}</button></div>`; $('mk-tvl').scrollTop = onde;
        const i = $('mk-tvp'); if (i) { Veiculos._util.caixaRegistradora(i); i.dataset.substituir = '1'; i.focus({ preventScroll: true }); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); guardar(); } }); }
      };
      const guardar = () => { if (!aberta) return true; const n = $('mk-tvn').value.replace(/\s+/g, ' ').trim(), v = Etiqueta.centavos($('mk-tvp').value); if (n.length < 2 || !(v > 0)) { $(n.length < 2 ? 'mk-tvn' : 'mk-tvp').focus(); return false; } if (n !== nomeDaTV(aberta)) aberta.texto = n; aberta.preco = v; aberta.meu = true; aberta = null; ver(); return true; };
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-tv]'); if (!b) return; const q = b.dataset.tv, x = lidas.find(y => String(y.n) === b.dataset.n);
        if (q === 'ok') { guardar(); return; } if (q === 'tirar') { if (aberta === x) aberta = null; x.fora = true; ver(); return; } if (q === 'abrir') { if (!guardar()) return; aberta = x; ver(); return; }
        if (!guardar()) return; if (q === 'mais') { fechar(); ok(); if (!AoVivo.aberto()) abrirCamera('carne'); return; }
        if (q === 'registrar') { b.disabled = true; const n = await registrarTV(); fechar(); ok(); if (n) { lidas.length = 0; App().toast(`${P(n, '1 carne registrada', '# carnes registradas')} no ${aquiDe(c).b}`); if (AoVivo.aberto()) { registrouTV = true; AoVivo.fechar(); } else mostrarCarne(c); } }
      });
      ver();
    }, ok));
  }
  /** Registra tudo o que está na lista. As que têm par certo no outro mercado primeiro ("Pernil" só pega o "Pernil com osso" se ninguém mais for ele). */
  async function registrarTV() {
    const c = compAtual(), l = daTV().map((x) => { const e = Etiqueta.daTabela(x.texto); return e ? { L: Object.assign({}, e, { preco: x.preco, outro: x.outro || 0, texto: x.texto }), g: e.carne ? 'carne' : '' } : null; }).filter(Boolean), eu = (it) => ({ p: it.p, tipo: it.t, tam: it.tam, nome: it.nome, texto: it.nome }), certo = ({ L }) => doComp(c.id).some(it => Etiqueta.parecido(eu(it), L) > Etiqueta.FRACO);
    let n = 0; for (const x of l.filter(certo).concat(l.filter(y => !certo(y)))) { const r = await registrar(x.L, { c: 'tv', g: x.g }); if (r) n++; } return n;
  }
  /** "É este o que você procura?": leu bem, mas o nome ou o tamanho não bate com o item procurado. */
  async function perguntarSeEste(L, pequena, a) {
    const c = compAtual(), el = $('etq-baixo'), o = outroDe(c), la = o ? melhor(a, o.id) : null, tam = L.tam && a.tam && !Etiqueta.mesmoTamanho(L.tam, a.tam);
    return await new Promise((ok) => {
      el.innerHTML = `<h3>VOCÊ PROCURA</h3><div class="mk-lst"><div class="mk-ln"><div class="t"><b>${esc(nomeDe(a))}</b><small>${la ? `No ${esc(o.b)}: ${R(la.v)}` : ''}</small></div></div></div><h3>A ETIQUETA</h3><div class="mk-lst"><div class="mk-ln novo"><div class="t"><b>${esc(nomeDe(L))}</b><small>${esc(L.sub || '')}</small></div><span class="v">${N(L.preco)}</span></div></div>` +
        `<div class="mk-dois"><button type="button" class="botao" data-conf="outro">É outro item</button><button type="button" class="botao primario" data-conf="este">É este mesmo</button></div>`;
      const clique = async (e) => {
        const b = e.target.closest('[data-conf]'); if (!b) return; el.removeEventListener('click', clique); const este = b.dataset.conf === 'este';
        // "é este mesmo": vale o tamanho que a pessoa procurava (o da etiqueta foi lido errado). "É outro item": entra à parte, e continua procurando
        const r = await registrar(Object.assign({}, L, este && tam ? { tam: a.tam } : {}), { c: 'foto', alvo: este ? a.id : '', foto: pequena() }); if (este) alvo = ''; ok(r && (r.repetido ? jaEsta(r) : veredito(c, r)));
      };
      el.addEventListener('click', clique);
    });
  }
  /** "Confira": o app leu a etiqueta, mas não tem certeza do preço. Devolve { balao, tipo } ou null (ler de novo). */
  async function conferirNaCamera(L, foto, pequena, motivo) {
    const proc = motivo && motivo.conferir === 'outro' && doComp((compAtual() || {}).id).find(x => x.id === alvo); if (proc) return await perguntarSeEste(L, pequena, proc);
    const c = compAtual(); if (!c) return null; const el = $('etq-baixo'), l = doComp(c.id), a = alvo && l.find(x => x.id === alvo), it = a || acharItem(l, L, c.atual), o = outroDe(c), la = it && o ? melhor(it, o.id) : null, lida = { texto: L.texto, preco: L.preco }, velho = motivo && motivo.antes && it ? it.precos[motivo.antes] : null; let veioDaIA = false, mexeu = false;
    return await new Promise((ok) => {
      const fim = (x) => { soltar(); el.removeEventListener('click', clique); ok(x); };
      el.innerHTML = `<h3>CONFIRA</h3><div class="mk-conf"><div class="t"><b>${esc(Etiqueta.nomeComTamanho(L) || 'Etiqueta')}</b><small>${esc(L.sub || '')}${velho ? `${L.sub ? ' · ' : ''}antes li ${N(velho.v)}` : la ? `${L.sub ? ' · ' : ''}no ${esc(o.b)}: ${N(la.v)}` : ''}</small></div><input id="etq-preco" class="caixa-registradora" data-casas="2" inputmode="numeric" autocomplete="off" placeholder="0,00" aria-label="Preço" value="${L.preco ? N(L.preco) : ''}"></div>` +
        `<p class="mk-ia oculto" id="etq-ia"></p><div class="mk-dois"><button type="button" class="botao" data-conf="nao">📷 Ler de novo</button><button type="button" class="botao primario" data-conf="sim">Está certo</button></div>`;
      const soltar = acimaDoTeclado(el), campo = $('etq-preco'); Veiculos._util.caixaRegistradora(campo); if (L.preco) campo.dataset.substituir = '1'; campo.addEventListener('input', () => { mexeu = true; }); campo.addEventListener('keydown', () => { mexeu = true; }); if (!L.preco) setTimeout(() => campo.focus({ preventScroll: true }), 60);
      const clique = async (e) => {
        const b = e.target.closest('[data-conf]'); if (!b) return; if (b.dataset.conf === 'nao') { fim(null); return; }
        const v = Etiqueta.centavos(campo.value); if (!(v > 0)) { campo.focus(); return; }
        const mesma = velho && !velho.x ? (await corrigir(it.id, motivo.antes, v), pequena().then(b => b && Fotos.guardar(motivo.antes, b)).catch(() => {}), { item: it, id: motivo.antes, antes: null }) : null; // (é a mesma etiqueta: o preço dela é trocado, não vira mais um)
        const r = mesma || await registrar(Object.assign({}, L, { preco: v }), { c: veioDaIA && !mexeu ? 'ia' : mexeu ? 'digitou' : 'foto', alvo: a ? a.id : '', foto: pequena() }); if (a) alvo = ''; if (r) conferidas = conferidas.concat({ id: r.id, item: r.item.id, m: c.atual, t: lida.texto, lido: lida.preco || 0 }).slice(-60); fim(r ? (r.repetido ? { balao: [comMarca(r.item, r.item.precos[r.id]), '✓ ' + R(v)], tipo: 'ok' } : veredito(c, r)) : null);
      };
      el.addEventListener('click', clique);
      // com internet, a IA também tenta ler a foto (só preenche o campo: quem confirma é a pessoa)
      if (navigator.onLine && foto) {
        const s = $('etq-ia'); s.textContent = '✨ A IA está lendo a etiqueta…'; s.classList.remove('oculto');
        lerComIA(foto).then((x) => { if (!document.body.contains(s)) return; if (x && x.preco && !mexeu && !campo.value.replace(/\D/g, '')) { campo.value = N(x.preco); campo.dataset.substituir = '1'; veioDaIA = true; } else if (x && x.preco && !mexeu && Etiqueta.centavos(campo.value) !== x.preco) { s.textContent = `✨ A IA leu ${R(x.preco)}. Confira.`; return; } s.textContent = x && x.preco ? `✨ A IA leu ${R(x.preco)}. Está certo?` : 'Não deu para ler. Digite o preço.'; if (x && x.nome && !L.p && x.p) Object.assign(L, x, { preco: L.preco }); }).catch(() => { if (document.body.contains(s)) s.classList.add('oculto'); });
      }
    });
  }
  async function lerComIA(foto) {
    const r = await Api.chamar('lerEtiqueta', { arquivos: [{ mime: 'image/jpeg', base64: Api.paraBase64(new Uint8Array(await foto.arrayBuffer())) }] }, { tempoMs: 20000 });
    const l = ((r && r.itens) || []).filter(x => x.preco || x.texto), x = l.find(y => y.preco && y.texto) || l[0]; return x ? Object.assign({}, x.texto ? Etiqueta.produtoDe(x.texto) : {}, { preco: x.preco || 0, outro: x.outro || 0 }) : null;
  }
  /** itemId: a próxima etiqueta é dele; 'carne': já abre no modo da TV do açougue. */
  async function abrirCamera(itemId = '') {
    const c = compAtual(), tv = itemId === 'carne'; if (!c || AoVivo.aberto()) return; if (!(await leitorPronto())) return; alvo = tv ? '' : itemId; registrouTV = false; const el = $('etq-baixo'), onde1 = c.id + ' ' + c.atual; if (lidasOnde !== onde1) { lidas.length = 0; lidasOnde = onde1; }
    const clique = async (e) => {
      const b = e.target.closest('[data-etq]'); if (!b) return; const q = b.dataset.etq;
      if (q === 'etiquetas' || q === 'tv') { AoVivo.modoTV(q === 'tv', true); return; } if (q === 'conferir') { AoVivo.pausar(true); await conferirTV(); AoVivo.pausar(false); AoVivo.atualizar(); return; }
      if (q === 'pronto') { if (daTV().length) { AoVivo.pausar(true); const s = await App().confirmar(`Sair sem registrar ${P(daTV().length, 'a carne lida', 'as # carnes lidas')}?`, 'Sair', 'Continuar', { perigo: true }); AoVivo.pausar(false); if (!s) return; lidas.length = 0; } AoVivo.fechar(); } if (q === 'largar') { alvo = ''; AoVivo.atualizar(); }
      if (q === 'desfazer') { const it = await desfazer(); if (it) AoVivo.balao(`↩ ${nomeDe(it)} saiu`, 'neutro', 1800); AoVivo.atualizar(); }
      if (q === 'digitar' || q === 'falar') { AoVivo.pausar(true); await (q === 'digitar' ? digitar(alvo) : falar()); alvo = ''; AoVivo.pausar(false); AoVivo.atualizar(); }
    };
    el.addEventListener('click', clique);
    const daqui = () => linhasDe(c).filter(r => r.l.some(it => melhor(it, c.atual))).length;
    await AoVivo.abrir({
      tv, linhas: lidas, leuTV: (n) => 'Li ' + quantasDaTV(n), titulo: () => '📍 ' + esc(aquiDe(c).b), conta: () => { const n = daqui(); return n ? P(n, '1 item', '# itens') : ''; },
      sub: () => { if (AoVivo.naTV()) return 'Aponte para a TV inteira'; const q = andamento(c); return !q.base.length ? 'Pare em cada etiqueta' : q.faltam ? faltaDe(q) : 'Você já viu todos'; },
      painel, registrar: daCamera, conferir: conferirNaCamera, conferida: (L) => { const x = compAtual(), it = x && acharItem(doComp(x.id), L, x.atual), p = it && daMesma(L, it, x.atual, .8); return p ? (Date.now() - p.em > 9000 ? jaEsta({ item: it, id: p.id }) : true) : jaConferida(L); } // (já tem preço aqui: uma leitura duvidosa não incomoda de novo, só diz que já está)
    });
    el.removeEventListener('click', clique); alvo = ''; if (registrouTV) { mostrarCarne(c); return; }
    if (daTV().length && ehTela(App().telaAtual())) { render(); setTimeout(() => { if (!AoVivo.aberto()) conferirTV(); }, 120); return; } // (fechou a câmera sem registrar: a lista aparece para conferir, e nada se perde)
    if (ehTela(App().telaAtual())) render();
  }

  // ------------------------------------------------------------------
  //  Digitar
  // ------------------------------------------------------------------
  const TAMANHOS = { g: ['100 g', '250 g', '500 g', '1 kg', '2 kg', '5 kg'], ml: ['500 ml', '900 ml', '1 L', '1,5 L', '2 L', '5 L'], rolos: ['4 rolos', '8 rolos', '12 rolos', '16 rolos'], un: ['6 un', '12 un', '20 un', '30 un'] };
  const LIQUIDO = /oleo|azeite|vinagre|leite$|leite-de-coco|suco$|agua|cerveja|refriger|coca|guarana|fanta|sprite|pepsi|vinho|energ|detergente|desinfetante|limpador|amaciante|alcool|sabao-liquido|shampoo|condicionador|iogurte|bebida|molho-de-soja/;
  /** Pergunta o produto, o tamanho, a marca (se a pessoa quiser) e o preço; "Salvar e digitar outro" continua. Devolve quantos entraram. */
  async function digitar(itemId = '') {
    const c = compAtual(); if (!c) return 0; let n = 0; const o = outroDe(c), a0 = itemId && doComp(c.id).find(x => x.id === itemId);
    await new Promise((ok) => {
      folha(`<h3>⌨️ Digitar</h3><p class="sub">No <b>${esc(aquiDe(c).n)}</b>.</p><label for="mk-nome">Produto e tamanho</label><input id="mk-nome" autocomplete="off" autocapitalize="sentences" maxlength="80" placeholder="Ex.: arroz 5 kg" value="${a0 ? esc(titulo(a0)) : ''}"><div class="mk-chips" id="mk-sug"></div>` +
        '<label for="mk-marca">Marca <small>(se quiser)</small></label><input id="mk-marca" autocomplete="off" autocapitalize="words" maxlength="40" placeholder="Ex.: Solito"><div class="mk-chips" id="mk-sugm"></div>' +
        '<label for="mk-preco">Preço</label><input id="mk-preco" class="caixa-registradora" data-casas="2" inputmode="numeric" autocomplete="off" placeholder="0,00"><p class="erro" id="mk-err"></p><p class="mk-ok oculto" id="mk-foi"></p>' +
        '<div class="botoes coluna"><button class="botao primario" type="button" id="mk-mais1">Salvar e digitar outro</button><button class="botao" type="button" id="mk-fim">Salvar e fechar</button></div>', (f, fechar) => {
        const nome = $('mk-nome'), mar = $('mk-marca'), preco = $('mk-preco'); let escolhido = a0 ? a0.id : ''; Veiculos._util.caixaRegistradora(preco); if (a0 && contaMarca(a0)) mar.value = soMarca(a0);
        const junto = Etiqueta.digitado, ler = () => Etiqueta.produtoDe(junto((nome.value + ' ' + mar.value).trim())), chip = (x, d) => `<button type="button" class="chip" ${d}>${esc(x)}</button>`;
        const sugerir = () => {
          const t = sem(nome.value), l = doComp(c.id), faltam = l.filter(it => !melhor(it, c.atual)), d = Etiqueta.produtoDe(junto(nome.value)); let h = '';
          if (!t) h = faltam.slice(0, 8).map(it => chip(nomeDe(it), `data-mk-it="${esc(it.id)}"`)).join('');
          else if (!escolhido) {
            const na = l.filter(it => sem(nomeDe(it)).includes(t)).slice(0, 4); h = na.map(it => chip(nomeDe(it), `data-mk-it="${esc(it.id)}"`)).join('');
            if (d && !d.tam) { const q = Etiqueta.produto(d.p), ps = q && q.conta ? (q.conta === 'rolos' ? TAMANHOS.rolos : TAMANHOS.un) : Etiqueta.ehCarne(d.p) ? ['por kg'] : d.p ? (LIQUIDO.test(d.p) ? TAMANHOS.ml : TAMANHOS.g) : null; if (ps) h += ps.map(x => chip(x, `data-mk-tam="${x}"`)).join(''); }
            if (t.length >= 2 && !(d && d.p)) h += Etiqueta.produtos.filter(p => !p.marca && sem(p.nome).startsWith(t)).slice(0, 4).map(p => chip(p.nome, `data-mk-prod="${esc(p.nome)}"`)).join('');
          }
          $('mk-sug').innerHTML = h;
          // as marcas que este item já tem (as que faltam ver aqui primeiro)
          const it = escolhido ? l.find(x => x.id === escolhido) : d && d.p ? acharItem(l, Object.assign({}, d, { texto: '' }), c.atual) : null, G = it && !contaMarca(it) && !mar.value.trim() ? marcasDe(it, mercadosDe(c)).filter(g => g.nome) : [], aqui = (g) => g.ps.some(p => p.m === c.atual);
          $('mk-sugm').innerHTML = G.sort((x, y) => aqui(x) - aqui(y)).slice(0, 6).map(g => chip(g.nome, `data-mk-mar="${esc(g.nome)}"`)).join('');
        };
        nome.addEventListener('input', () => { escolhido = ''; $('mk-err').textContent = ''; sugerir(); }); mar.addEventListener('input', sugerir); preco.addEventListener('input', () => { $('mk-err').textContent = ''; });
        f.addEventListener('click', (e) => {
          const b = e.target.closest('.chip'); if (!b) return;
          if (b.dataset.mkIt) { const it = doComp(c.id).find(x => x.id === b.dataset.mkIt); if (it) { nome.value = titulo(it); if (contaMarca(it)) mar.value = soMarca(it); escolhido = it.id; sugerir(); preco.focus(); } }
          if (b.dataset.mkTam) { nome.value = nome.value.trim() + ' ' + b.dataset.mkTam.replace('por kg', 'kg'); sugerir(); preco.focus(); } if (b.dataset.mkProd) { nome.value = b.dataset.mkProd + ' '; nome.focus(); sugerir(); } if (b.dataset.mkMar) { mar.value = b.dataset.mkMar; sugerir(); preco.focus(); }
        });
        const salvar = async () => {
          const d = ler(), v = Etiqueta.centavos(preco.value), b = mar.value.replace(/\s+/g, ' ').trim(); if (!nome.value.trim() || !d || !d.nome) { $('mk-err').textContent = 'Escreva o produto.'; nome.focus(); return false; } if (!(v > 0)) { $('mk-err').textContent = 'Escreva o preço.'; preco.focus(); return false; }
          const r = await registrar(Object.assign({}, d, { preco: v, texto: (nome.value.trim() + ' ' + b).trim() }, b ? { b } : {}), { c: 'digitou', alvo: escolhido }); if (!r) return false; n++;
          const x = r.repetido ? { balao: `${comMarca(r.item, r.item.precos[r.id])} já estava por ${R(v)}`, tipo: 'neutro' } : veredito(c, r); const p = $('mk-foi'); if (p) { const b = [].concat(x.balao); p.textContent = /^✓ /.test(b[1] || '') ? `✓ ${b[0]} · ${b[1].slice(2)}` : b.join(': '); p.className = 'mk-ok ' + x.tipo; } return true;
        };
        $('mk-mais1').onclick = async () => { if (await salvar()) { nome.value = ''; mar.value = ''; preco.value = ''; escolhido = ''; sugerir(); nome.focus(); } }; $('mk-fim').onclick = async () => { if (!nome.value.trim() && !preco.value && n) { fechar(); ok(); return; } if (await salvar()) { fechar(); ok(); } };
        nome.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); mar.focus(); } }); mar.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); preco.focus(); } }); preco.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('mk-mais1').click(); } });
        sugerir(); setTimeout(() => (!a0 ? nome : melhor(a0, c.atual) && !contaMarca(a0) ? mar : preco).focus(), 60);
      }, ok);
    });
    if (!AoVivo.aberto() && ehTela(App().telaAtual())) render(); return n;
  }

  // ------------------------------------------------------------------
  //  Falar
  // ------------------------------------------------------------------
  async function falar() {
    const c = compAtual(); if (!c) return 0; let n = 0;
    await new Promise((ok) => {
      const sair = () => { Fala.cancelar(); ok(); };
      folha(`<h3>🎤 Falar os preços</h3><p class="sub">No <b>${esc(aquiDe(c).n)}</b>. Diga o produto, o tamanho e o preço. Pode falar vários, um atrás do outro.</p><div class="mk-fala" id="mk-fcaixa"><textarea id="mk-ftexto" rows="3" maxlength="1500" placeholder="Ex.: arroz 5 quilos 24,99, feijão 1 quilo 7,98"></textarea><button type="button" class="obs-mic" id="mk-fmic" aria-label="Falar">🎤</button></div><div class="obs-estado oculto" id="mk-fest"></div>` +
        '<div id="mk-fitens"></div><div class="botoes"><button class="botao" type="button" id="mk-fnao">Cancelar</button><button class="botao primario" type="button" id="mk-fsim" disabled>Registrar</button></div>', (f, fechar) => {
        const t = $('mk-ftexto'), achados = () => Etiqueta.deFala(t.value);
        const ver = () => {
          const r = achados(), b = $('mk-fsim'); if (!b) return; b.disabled = !r.itens.length; b.textContent = r.itens.length > 1 ? `Registrar ${r.itens.length} itens` : 'Registrar';
          $('mk-fitens').innerHTML = (r.itens.length ? '<div class="mk-lst">' + r.itens.map(x => `<div class="mk-ln"><div class="t"><b>${esc(Etiqueta.nomeComTamanho(x))}</b><small>${esc(x.sub || (x.tam ? '' : 'sem o tamanho'))}</small></div><span class="v">${N(x.preco)}</span></div>`).join('') + '</div>' : '') + (r.sobra && t.value.trim() ? `<p class="dica">${r.itens.length ? 'Falta o preço de' : 'Falta o preço:'} “${esc(r.sobra)}”.</p>` : '');
        };
        t.addEventListener('input', ver); $('mk-fmic').onclick = () => { if (Fala.ocupada()) Fala.parar(); else Fala.comecar({ campo: t, botao: $('mk-fmic'), caixa: $('mk-fcaixa'), estado: $('mk-fest'), aoMudar: ver }); };
        $('mk-fnao').onclick = () => { Fala.cancelar(); fechar(); ok(); };
        $('mk-fsim').onclick = async () => { if (Fala.ocupada()) await Fala.parar(); const r = achados(); if (!r.itens.length) return; $('mk-fsim').disabled = true; for (const x of r.itens) { const y = await registrar(x, { c: 'falou' }); if (y) n++; } fechar(); ok(); App().toast(P(n, 'Pronto: 1 item registrado.', 'Pronto: # itens registrados.')); };
        ver(); setTimeout(() => { if ($('mk-fmic')) $('mk-fmic').click(); }, 250);
      }, sair);
    });
    if (!AoVivo.aberto() && ehTela(App().telaAtual())) render(); return n;
  }

  // ------------------------------------------------------------------
  //  As telas
  // ------------------------------------------------------------------
  const ICONE_VOZ = { foto: '', tv: '📺 lido na TV', ia: '✨ lido pela IA', digitou: '⌨️ digitado', falou: '🎤 falado' };
  const quandoFoi = (ms) => { const d = new Date(ms); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; };
  const cabecalho = (ms, comSeta) => `<div class="mk-ln cab"><div class="t"></div>${ms.map(m => `<span class="mk-pr">${esc(m.b)}</span>`).join('')}${comSeta ? '<span class="seta"></span>' : ''}</div>`, seta = '<span class="seta" aria-hidden="true">›</span>';
  const daCarne = (l) => (l.length === 1 ? `${esc(l[0].nome)}, preço por quilo` : `${l.length} carnes, preço por quilo`);
  /** Uma linha com um mercado só: o nome, as marcas (quantas são e qual é a mais barata) e o preço. */
  function linhaDeUm(r, m) {
    const l = r.l.filter(it => melhor(it, m)).sort((a, b) => melhor(a, m).v - melhor(b, m).v), it = l[0]; if (r.g && r.g.k === 'carne') return `<button type="button" class="mk-ln" data-mk-grupo="carne"><div class="t"><b>Carne</b><small>${daCarne(l)}</small></div>${seta}</button>`;
    const todos = r.g ? l.map(soMarca) : marcasDe(it, [{ id: m }]).map(g => g.nome), nomes = todos.filter(Boolean), sub = nomes.length > 1 ? `${nomes.length} ${Etiqueta.ehFeira(it.p) ? 'tipos' : 'marcas'}${todos[0] ? ' · a mais barata: ' + todos[0] : ''}` : nomes[0] || '';
    return `<button type="button" class="mk-ln" ${r.g && l.length > 1 ? `data-mk-grupo="${esc(r.g.k)}"` : `data-mk-item="${esc(it.id)}"`}><div class="t"><b>${esc(titulo(it))}</b><small>${esc(sub)}</small></div><span class="v">${N(melhor(it, m).v)}</span>${seta}</button>`;
  }
  const quemGanha = (v, ms) => [[ms[0].b, v.a], [ms[1].b, v.b]].filter(x => x[1]).sort((x, y) => y[1] - x[1]).map(([n, q], i) => `${esc(n)} ${i ? '' : 'mais barato '}em ${q}`).concat(v.iguais ? P(v.iguais, '1 igual', '# iguais') : []).join(' · ');
  /** Uma linha com os dois mercados: o preço de cada um (o mais barato das marcas) ou, na Carne e nas marcas juntas, quantas vezes cada um ganha. */
  function linhaDeDois(r, ms, c) {
    const ver = (id, nome) => `<button type="button" class="mk-pr fa" data-mk-ver="${esc(id)}" aria-label="Ler o preço de ${esc(nome)}">📷 preço</button>`;
    if (r.g) {
      const carne = r.g.k === 'carne', o = outroDe(c), la = r.l.filter(it => melhor(it, o.id)), falta = la.filter(it => !melhor(it, c.atual)).length, v = vitorias(r.l, ms), q = carne ? 'carnes' : 'marcas', sub = falta && falta < la.length && !carne ? `${falta === 1 ? 'falta 1' : 'faltam ' + falta} de ${la.length} marcas` : v.n ? quemGanha(v, ms) : falta ? `${P(falta, '1 ' + q.slice(0, -1), '# ' + q)} lá` : P(r.l.length, '1 ' + q.slice(0, -1), '# ' + q);
      return `<div class="mk-ln" data-mk-grupo="${esc(r.g.k)}" role="button" tabindex="0"><div class="t"><b>${esc(r.g.nome)}</b><small>${sub}</small></div>${carne ? (v.n || !falta ? '' : ver('carne', 'as carnes')) : falta ? ver('', r.g.nome) : ''}${seta}</div>`;
    }
    const it = r.it, p = placar(it, ms), falta = (m) => (m.id === c.atual ? ver(it.id, nomeDe(it)) : '<span class="mk-pr">–</span>'), cel = (x, k, m) => (x ? `<span class="mk-pr${p.vence === k ? ' me' : ''}">${N(x.v)}</span>` : falta(m)), nomes = marcasDe(it, ms).map(g => g.nome).filter(Boolean);
    return `<div class="mk-ln" data-mk-item="${esc(it.id)}" role="button" tabindex="0"><div class="t"><b>${esc(titulo(it))}</b><small>${esc(nomes.length > 1 ? nomes.length + (Etiqueta.ehFeira(it.p) ? ' tipos' : ' marcas') : nomes[0] || '')}</small></div>${cel(p.a, 'a', ms[0])}${cel(p.b, 'b', ms[1])}</div>`;
  }
  let htmlInstalar = '';
  /** "Instale o app" (só enquanto não estiver instalado): nesta conta ele fica aqui, no alto, e não na tela inicial. */
  function avisoInstalar() { const h = Instalar.htmlInicio(); if (h === htmlInstalar) return; htmlInstalar = h; $('mk-instalar').innerHTML = h; }
  async function renderLista() {
    await carregar(); const c = compAtual(), corpo = $('mk-corpo'), rodape = $('mk-pe'); if (!corpo) return; atualId = c ? c.id : ''; avisoInstalar();
    $('mk-mais').classList.toggle('oculto', !c);
    if (!c) { // nada aberto: começar
      const ant = comps().filter(x => doComp(x.id).length), u = ant[0];
      $('mk-sub').textContent = 'dois mercados perto um do outro'; rodape.classList.add('oculto');
      // já está num mercado que o app conhece: começa nele com um toque
      const perto = (await conhecidos(onde))[0], aqui1 = perto && perto.d !== null && perto.d < PERTO ? perto : null, intro = '<div class="mk-intro"><ol><li><b>Adicione o mercado</b> em que você está e passe a câmera pelas etiquetas: cada uma vira um item da lista.</li><li><b>No segundo</b>, o app mostra o que falta ver e diz se leva dali ou se no outro é mais barato.</li><li><b>No fim</b>, ele diz o que comprar em cada um e se vale a pena voltar.</li></ol><p>O tamanho conta: arroz de 5 kg e de 1 kg são itens diferentes. As marcas ficam dentro do item, com o preço de cada uma.</p></div>';
      mercadoAqui = aqui1; const h = (aqui1 ? `<h3>📍 VOCÊ ESTÁ AQUI</h3><button type="button" class="mk-mer aqui" data-mk="aqui"><span class="ic" aria-hidden="true">🏪</span><span class="t"><b>${esc(aqui1.n)}</b>${aqui1.end ? `<small>${esc(enderecoCurto(aqui1.end))}</small>` : ''}</span></button><div class="mk-acoes colada"><button type="button" class="botao primario" data-mk="aqui">Começar neste mercado</button><button type="button" class="botao" data-mk="comecar">🏪 Adicionar outro mercado</button>` : '<div id="mk-leitor"></div>' + intro + '<div class="mk-acoes"><button type="button" class="botao primario" data-mk="comecar">🏪 Adicionar mercado</button>') +
        (u ? '<button type="button" class="botao" data-mk="mesma">🔁 Começar com a lista da última vez</button>' : '') + '</div>' + (aqui1 ? '<div id="mk-leitor"></div>' + (u ? '' : intro) : '') + (ant.length ? '<h3>COMPARAÇÕES ANTERIORES</h3>' + listaAnteriores(ant.slice(0, 5)) + (ant.length > 5 ? '<button type="button" class="botao mk-largo" data-mk="anteriores">Ver todas</button>' : '') : '');
      if (App().telaAtual() !== 'mercados') return; trocar(corpo, h);
      desenharLeitor(); return;
    }
    const ms = mercadosDe(c), aqui = aquiDe(c), o = outroDe(c), linhas = linhasDe(c), em = (r, f) => Math.max(...r.l.map(f)), carne1 = (f) => (a, b) => !!(b.g && b.g.k === 'carne') - !!(a.g && a.g.k === 'carne') || f(a, b), novas = carne1((a, b) => em(b, x => x.criadoEm) - em(a, x => x.criadoEm)), velhas = carne1((a, b) => em(a, x => x.criadoEm) - em(b, x => x.criadoEm)); rodape.classList.remove('oculto');
    $('mk-sub').textContent = `📍 ${aqui.b} · ${ms.findIndex(m => m.id === c.atual) + 1}º mercado`;
    let h = '<div id="mk-leitor"></div>';
    if (!o) {
      const vistos = linhas.filter(r => r.l.some(it => melhor(it, c.atual))).sort(novas), falta = linhas.filter(r => !vistos.includes(r)).sort(velhas);
      h += `<div class="mk-abas"><span class="on">${esc(aqui.n)}<small>${P(vistos.length, '1 item', '# itens')}</small></span><button type="button" class="mais" data-mk="outro">+ Outro<br>mercado</button></div>`;
      if (falta.length) h += '<h3>FALTA VER AQUI</h3><div class="mk-lst">' + falta.map(r => `<div class="mk-ln" ${r.g ? `data-mk-grupo="${esc(r.g.k)}"` : `data-mk-item="${esc(r.it.id)}"`} role="button" tabindex="0"><div class="t"><b>${esc(r.g ? r.g.nome : titulo(r.it))}</b><small>${esc(r.g ? P(r.l.length, r.l[0].nome, r.g.k === 'carne' ? '# carnes' : '# marcas') : soMarca(r.it))}</small></div><button type="button" class="mk-pr fa" data-mk-ver="${r.g ? (r.g.k === 'carne' ? 'carne' : '') : esc(r.it.id)}">📷 preço</button></div>`).join('') + '</div>';
      h += vistos.length ? '<h3>O QUE VOCÊ JÁ VIU AQUI</h3><div class="mk-lst">' + vistos.map(r => linhaDeUm(r, c.atual)).join('') + '</div>' : falta.length ? '' : '<div class="vazio">Toque em <b>📷 Etiqueta</b> e passe pelas prateleiras.<br>Cada etiqueta vira um item aqui.</div>';
      if (vistos.length) h += '<p class="dica mk-dica">Chegou no outro mercado? Toque em <b>+ Outro mercado</b>.</p>';
    } else {
      const { base, faltam } = andamento(c, linhas), q = (x) => linhas.filter(r => pe(r, c, o) === x), ult = (it) => (melhor(it, c.atual) || { em: 0 }).em, falta = q('falta').sort(velhas), dois = q('dois').sort(carne1((a, b) => em(b, ult) - em(a, ult))), so = q('so').sort(novas), feitos = base.length - faltam;
      if (base.length) h += `<div class="mk-faltam${faltam ? '' : ' fim'}"><span>${faltam ? faltaDe({ faltam, base }) : `✓ Você já viu ${base.length === 1 ? 'o item' : 'os ' + base.length}`}</span><div class="mk-barra"><i style="width:${Math.round(feitos / base.length * 100)}%"></i></div></div>`;
      if (linhas.some(r => r.l.some(it => placar(it, ms).vence))) h += `<button type="button" class="botao mk-largo${faltam ? '' : ' primario'}" data-mk="onde">🧾 Onde comprar cada coisa</button>`;
      if (falta.length) h += '<h3>FALTA VER AQUI</h3><div class="mk-lst">' + cabecalho(ms) + falta.map(r => linhaDeDois(r, ms, c)).join('') + '</div>';
      if (dois.length) h += '<h3>JÁ COMPARADOS</h3><div class="mk-lst">' + (falta.length ? '' : cabecalho(ms)) + dois.map(r => linhaDeDois(r, ms, c)).join('') + '</div>';
      if (so.length) h += `<h3>SÓ VI AQUI</h3><div class="mk-lst">${so.map(r => linhaDeUm(r, c.atual)).join('')}</div>`;
      if (!linhas.length) h += '<div class="vazio">Toque em <b>📷 Etiqueta</b> e passe pelas prateleiras.</div>';
    }
    corpo.posto = null; corpo.innerHTML = h; desenharLeitor();
  }
  function listaAnteriores(l) {
    return '<div class="mk-lst">' + l.map((c) => { const s = somas(c), n = linhasDe(c).length, ec = s.ms.length > 1 && s.dois.length ? Math.max(0, Math.min(s.a, s.b) - s.melhor) : 0; return `<button type="button" class="mk-ln" data-mk-comp="${esc(c.id)}"><div class="t"><b>${esc(nomeComp(c))}</b><small>${quandoFoi(c.criadoEm)} · ${P(n, '1 item', '# itens')}${ec ? ' · economia de ' + R(ec) : ''}</small></div><span class="seta" aria-hidden="true">›</span></button>`; }).join('') + '</div>';
  }
  async function renderAntes() { await carregar(); $('mka-corpo').innerHTML = listaAnteriores(comps()); return true; }

  /** O que você já pagou por um item parecido, pelas notas (Radar de Preços). */
  async function doRadar(it) {
    try {
      const P0 = await Radar._produtos(), eu = { p: it.p, tipo: it.t, tam: it.tam, nome: it.nome, texto: it.nome }, l = [];
      P0.grupos.forEach(g => g.compras.forEach((k) => { const d = Etiqueta.produtoDe(k.nome); if (d && !k.porPeso === (!it.tam || it.tam.u !== 'kg') && Etiqueta.parecido(eu, d) >= .7) l.push(k); })); return l.sort((a, b) => b.quando - a.quando).slice(0, 3);
    } catch (e) { return []; }
  }
  const nenhum = '<span class="mk-pr">–</span>', celula = (x, ganha) => (x ? `<span class="mk-pr${ganha ? ' me' : ''}">${N(x.v)}</span>` : nenhum);
  /** O item: quem ganha, as marcas com o preço de cada uma (nos dois mercados) e o que dá para fazer. */
  async function renderItem(dados) {
    await carregar(); if (dados && dados.grupo) return renderGrupo(dados);
    const it = itens.find(x => x.id === (dados && dados.id) && !x.excluido), c = it && compDe(it.comp); if (!it || !c) return false;
    const ms = mercadosDe(c), p = placar(it, ms), G = marcasDe(it, ms), dois = ms.length > 1, conta = contaMarca(it), por = (x) => { const u = x && Etiqueta.porMedida(x.v, x.tam || it.tam, it.p); return u ? `${R(Math.round(u.v))} por ${u.de}` : ''; };
    const nomes = G.filter(g => g.nome).length, tipos = Etiqueta.ehFeira(it.p), plural = (n) => P(n, tipos ? '1 tipo' : '1 marca', tipos ? '# tipos' : '# marcas');
    $('mki-titulo').textContent = nomeDe(it); $('mki-sub').textContent = (dois ? nomeComp(c) : ms[0] ? 'no ' + ms[0].b : '') + (!conta && nomes ? ' · ' + plural(nomes) : ''); let h = '';
    if (p.a && p.b) {
      const v = p.vence === 'a' ? ms[0] : ms[1], x = p.vence === 'a' ? p.a : p.b, qual = !conta && G.length > 1 ? marca(it, x) : '', dt = (p.a.tam || p.b.tam) ? ' <small>(tamanhos diferentes: comparado pela medida)</small>' : '';
      h += p.vence === 'igual' ? '<div class="mk-ver n"><big>Mesmo preço</big><span>nos dois mercados</span></div>' : `<div class="mk-ver"><big>${esc(v.b)}</big><span>${R(p.dif)} mais barato${qual ? ', levando ' + esc(qual) : ''}${dt}</span></div>`;
    }
    const linha = (g) => {
      const um = g.ps.slice().sort((x, y) => noTamanho(it, x) - noTamanho(it, y))[0], tam = g.ps.some(x => x.tam) ? [...new Set(g.ps.map(x => Etiqueta.textoDoTamanho(x.tam || it.tam, it.p)))].join(' e ') : '', sub = [dois && !tam ? '' : tam || por(um), um.o && !dois ? `outro preço na etiqueta: ${R(um.o)}` : ''].filter(Boolean).join(' · ');
      return `<button type="button" class="mk-ln" data-mk-marca="${esc(g.ps[0].id)}"><div class="t"><b>${esc(g.nome || (G.length > 1 ? 'Sem marca' : it.nome))}</b><small>${esc(sub)}</small></div>${dois ? celula(g.a, g.vence === 'a') + celula(g.b, g.vence === 'b') : celula(um, G.length > 1 && g === G[0])}${seta}</button>`;
    };
    if (G.length) h += `<h3>${conta || !nomes ? 'PREÇO' + (dois ? 'S' : '') : tipos ? 'TIPOS' : 'MARCAS'}</h3><div class="mk-lst">${dois ? cabecalho(ms, true) : ''}${G.map(linha).join('')}</div><p class="dica mk-dica">Toque ${conta || !nomes ? 'no preço' : tipos ? 'num tipo' : 'numa marca'} para ver a etiqueta ou corrigir.</p>`;
    else h += '<div class="vazio">Ainda sem preço.</div>';
    const aberta = compAtual() === c, tem = melhor(it, c.atual);
    if (aberta) h += `<div class="mk-dois"><button type="button" class="botao${tem ? '' : ' primario'}" data-mk-ver="${esc(it.id)}">📷 ${tem && !conta && !tipos ? 'Outra marca' : 'Etiqueta'}</button><button type="button" class="botao" data-mki="digitar">⌨️ Digitar</button></div>`;
    h += '<div id="mki-radar"></div><div class="mk-acoes">' + (doComp(c.id).length > 1 ? '<button type="button" class="botao" data-mki="juntar">🔗 Juntar com outro item</button>' : '') + '<button type="button" class="botao" data-mki="nome">🏷️ Mudar o nome ou o tamanho</button><button type="button" class="botao" data-mki="excluir">🗑️ Tirar da lista</button></div>';
    $('mki-corpo').innerHTML = h;
    doRadar(it).then((l) => { const el = $('mki-radar'); if (el && l.length) el.innerHTML = '<h3>📡 DO SEU RADAR DE PREÇOS</h3><div class="mk-lst">' + l.map(k => `<div class="mk-ln"><div class="t"><b>Você pagou ${App().brl(k.unit)}</b><small>${esc(k.loja)} · ${quandoFoi(k.quando)}</small></div></div>`).join('') + '</div>'; });
    return true;
  }
  /** O que aparece junto na lista: a Carne (o quilo de cada corte) ou as marcas da mesma coisa. Cada linha é um item. */
  async function renderGrupo(dados) {
    const c = compDe(dados.comp) || compAtual(), r = c && linhasDe(c).find(x => x.g ? x.g.k === dados.grupo : x.it && 'p:' + titulo(x.it) === dados.grupo); if (!r) return false;
    const ms = mercadosDe(c), dois = ms.length > 1, carne = r.g && r.g.k === 'carne', v = vitorias(r.l, ms), nome = (it) => (carne ? it.nome : soMarca(it) || it.nome), mais = carne ? 'mais baratas' : 'mais barato', n = r.l.length, barato = (it) => Math.min(...ms.map(m => melhor(it, m.id)).filter(Boolean).map(x => x.v), 1e12);
    $('mki-titulo').textContent = carne ? 'Carne' : titulo(r.l[0]); $('mki-sub').textContent = `${dois ? nomeComp(c) : ms[0] ? 'no ' + ms[0].b : ''} · ${P(n, carne ? '1 carne' : '1 marca', carne ? '# carnes' : '# marcas')}${carne ? ', por quilo' : ''}`; let h = '';
    if (v.n) {
      const [g, q] = v.a >= v.b ? [[ms[0].b, v.a], [ms[1].b, v.b]] : [[ms[1].b, v.b], [ms[0].b, v.a]], resto = [q[1] && g[1] !== q[1] ? `${esc(q[0])}: ${q[1]}` : '', v.iguais ? `${v.iguais === 1 ? 'igual' : 'iguais'}: ${v.iguais}` : ''].filter(Boolean).join(' · ');
      h += `<div class="mk-ver az"><big>${!g[1] ? 'Mesmo preço' : g[1] === q[1] ? `${esc(g[0])}: ${g[1]} · ${esc(q[0])}: ${q[1]}` : `${esc(g[0])}: ${g[1]} ${carne ? P(g[1], 'mais barata', 'mais baratas') : 'mais barato'}`}</big><span>${!g[1] ? 'nos dois mercados' : [g[1] === q[1] ? mais + ' em cada um' : '', resto].filter(Boolean).join(' · ')}</span></div>`;
    }
    const l = r.l.slice().sort(carne ? (a, b) => a.nome.localeCompare(b.nome, 'pt-BR') : (a, b) => barato(a) - barato(b)), vazio = `<span class="mk-pr">–</span>`, linha = (it) => { const p = placar(it, ms), m = carne ? marcasDe(it, ms).filter(g => g.nome) : [], sub = m.length > 1 ? m.length + ' marcas' : m.length ? m[0].nome : ''; return `<button type="button" class="mk-ln" data-mk-item="${esc(it.id)}"><div class="t"><b>${esc(nome(it))}</b><small>${esc(sub)}</small></div>${dois ? celula(p.a, p.vence === 'a') + celula(p.b, p.vence === 'b') : p.a ? celula(p.a, !carne && it === l[0] && n > 1) : vazio}${seta}</button>`; };
    h += `<h3>${carne ? 'PREÇO POR QUILO' : 'MARCAS'}</h3><div class="mk-lst">${dois ? cabecalho(ms, true) : ''}${l.map(linha).join('')}</div>`;
    if (compAtual() === c) h += `<div class="mk-dois">${carne ? '<button type="button" class="botao primario" data-mk-ver="carne">📺 Ler a TV</button><button type="button" class="botao" data-mk-ver="">📷 Etiqueta</button>' : '<button type="button" class="botao primario" data-mk-ver="">📷 Etiqueta</button><button type="button" class="botao" data-mki="digitar">⌨️ Digitar</button>'}</div>`;
    $('mki-corpo').innerHTML = h; return true;
  }
  /** Uma marca do item: as etiquetas dela, e o que a pessoa pode corrigir. pid: um dos preços dela. */
  async function janelaDaMarca(id, pid) {
    const it = (await carregar()).find(x => x.id === id), c = it && compDe(it.comp); if (!c) return; const ms = mercadosDe(c), G = marcasDe(it, ms), g = G.find(x => x.ps.some(p => p.id === pid)); if (!g) return;
    const nm = (m) => (ms.find(x => x.id === m) || {}).b || '', ps = g.ps.slice().sort((a, b) => b.em - a.em), conta = contaMarca(it);
    const q = await new Promise((ok) => folha(`<h3>${esc(g.nome || nomeDe(it))}</h3><p class="sub">${g.nome && !conta ? esc(nomeDe(it)) : conta ? '' : 'Sem a marca.'}</p><div class="mk-lst">${ps.map(x => `<div class="mk-ln"><span class="mk-foto" data-mk-foto="${esc(x.id)}"></span><div class="t"><b>${esc(x.t || it.nome)}</b><small>${esc(nm(x.m))}${ICONE_VOZ[x.c] ? ' · ' + ICONE_VOZ[x.c] : ''}${x.o ? ' · outro preço: ' + N(x.o) : ''}</small></div><button type="button" class="mk-pr fa" data-mkm="corrigir" data-p="${esc(x.id)}" aria-label="Corrigir o preço ${N(x.v)}">✏️ ${N(x.v)}</button><button type="button" class="mk-x" data-mkm="tirar" data-p="${esc(x.id)}" aria-label="Tirar este preço">×</button></div>`).join('')}</div>` +
      `<div class="mk-acoes">${conta ? '' : `<button type="button" class="botao" data-mkm="marca">🏷️ ${g.nome ? 'Mudar' : 'Dizer'} ${Etiqueta.ehFeira(it.p) ? 'o tipo' : 'a marca'}</button>`}${G.length > 1 || ps.length > 1 ? `<button type="button" class="botao" data-mkm="separar">✂️ Não é ${esc(nomeDe(it))}: separar</button>` : ''}</div><div class="botoes"><button class="botao primario" type="button" data-folha="fechar">Fechar</button></div>`, (f, fechar) => {
      ps.forEach((x) => { if (x.c !== 'falou') Fotos.ler(x.id).then((b) => { const s = f.querySelector(`[data-mk-foto="${x.id}"]`); if (b && s) { s.innerHTML = `<img alt="Foto da etiqueta" src="${App().urlDe(b)}">`; s.onclick = () => { fechar(); ok({ q: 'foto', p: x }); }; } }); });
      f.addEventListener('click', (e) => { const b = e.target.closest('[data-mkm]'); if (!b) return; fechar(); ok({ q: b.dataset.mkm, p: ps.find(x => x.id === b.dataset.p) }); });
    }, () => ok(null)));
    if (!q) return; const de = () => render();
    if (q.q === 'foto') { await verFoto(q.p.id, q.p.t); return; }
    if (q.q === 'corrigir') { await corrigirPreco(it, q.p, nm(q.p.m)); de(); return; }
    if (q.q === 'tirar') { if (!(await App().confirmar(`Tirar o preço ${R(q.p.v)} (${q.p.t || it.nome})?`, 'Tirar', 'Cancelar', { perigo: true }))) return; await tirarPreco(id, q.p.id); de(); return; }
    if (q.q === 'marca') { await App().dialogoCampos({ titulo: Etiqueta.ehFeira(it.p) ? 'Qual é o tipo?' : 'Qual é a marca?', texto: nomeDe(it), campos: [{ id: 'mk-nm', rotulo: Etiqueta.ehFeira(it.p) ? 'Tipo' : 'Marca', valor: g.nome }], aoConfirmar: async (v) => { const m = String(v['mk-nm'] || '').replace(/\s+/g, ' ').trim().slice(0, 40); if (!m) return 'Escreva a marca.'; await mudar(() => { const agora = Date.now(); it.precos = Object.assign({}, it.precos); ps.forEach((x) => { it.precos[x.id] = Object.assign({}, it.precos[x.id], { b: m, a: Math.max(agora, (it.precos[x.id].a || 0) + 1) }); }); tocar(it); }); return ''; } }); de(); return; }
    if (q.q === 'separar') { let ids = ps.map(x => x.id); if (G.length === 1) { const e = await App().escolher(`Qual não é ${nomeDe(it)}?`, ps.map(x => ({ texto: `${x.t} · ${nm(x.m)}`.slice(0, 70), valor: x.id })).concat({ texto: 'Cancelar', valor: null })); if (!e) return; ids = [e]; } const n = await separar(id, ids); if (n) App().toast(`Separado: “${nomeDe(n)}” agora é outro item.`); de(); }
  }
  async function corrigirPreco(it, p, onde) {
    await new Promise((ok) => folha(`<h3>✏️ Corrigir o preço</h3><p class="sub">${esc(p.t)} · ${esc(onde)}</p><input id="mk-cor" class="caixa-registradora" data-casas="2" inputmode="numeric" autocomplete="off" value="${N(p.v)}" aria-label="Preço"><div class="botoes"><button class="botao" type="button" data-folha="fechar">Cancelar</button><button class="botao primario" type="button" id="mk-corok">Salvar</button></div>`, (f, fechar) => {
      const i = $('mk-cor'); Veiculos._util.caixaRegistradora(i); i.dataset.substituir = '1'; const s = async () => { const v = Etiqueta.centavos(i.value); if (!(v > 0)) { i.focus(); return; } await corrigir(it.id, p.id, v); fechar(); ok(); }; $('mk-corok').onclick = s; i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); s(); } }); setTimeout(() => i.focus(), 60);
    }, ok));
  }
  async function verFoto(id, t) { const b = await Fotos.ler(id); if (!b) return; folha(`<h3>${esc(t || 'Etiqueta')}</h3><img class="mk-grande" alt="Foto da etiqueta" src="${App().urlDe(b)}"><div class="botoes"><button class="botao primario" type="button" data-folha="fechar">Fechar</button></div>`); }
  async function acaoDoItem(q) {
    if (q === 'digitar' && (App().dadosTela() || {}).grupo) { await digitar(); return; }
    const id = (App().dadosTela() || {}).id, it = (await carregar()).find(x => x.id === id), c = it && compDe(it.comp); if (!it || !c) return; const ms = mercadosDe(c), de = () => renderItem({ id });
    if (q === 'digitar') { await digitar(id); de(); return; }
    if (q === 'juntar') {
      const eu = { p: it.p, tipo: it.t, nome: it.nome, texto: it.nome }, l = doComp(c.id).filter(x => x !== it).map(x => ({ x, s: Etiqueta.parecido(eu, { p: x.p, tipo: x.t, nome: x.nome, texto: x.nome }) + (sem(x.nome).slice(0, 4) === sem(it.nome).slice(0, 4) ? .5 : 0) + (ms.some(m => melhor(it, m.id) && !melhor(x, m.id)) ? .2 : 0) })).sort((a, b) => b.s - a.s || a.x.nome.localeCompare(b.x.nome));
      await new Promise((ok) => folha(`<h3>🔗 Juntar com qual?</h3><p class="sub">O nome que fica é <b>${esc(nomeDe(it))}</b>.</p><div class="mk-lst">${l.map(({ x }) => `<button type="button" class="mk-ln" data-mk-j="${esc(x.id)}"><div class="t"><b>${esc(nomeDe(x))}</b><small>${ms.map(m => { const p = melhor(x, m.id); return p ? esc(m.b) + ': ' + N(p.v) : ''; }).filter(Boolean).join(' · ')}</small></div></button>`).join('')}</div><div class="botoes"><button class="botao" type="button" data-folha="fechar">Cancelar</button></div>`, (f, fechar) => { f.addEventListener('click', async (e) => { const b = e.target.closest('[data-mk-j]'); if (!b) return; fechar(); await juntar(id, b.dataset.mkJ); App().toast('Pronto: os dois agora são um item só.'); ok(); }); }, ok)); de(); return;
    }
    if (q === 'nome') {
      await App().dialogoCampos({ titulo: 'Nome e tamanho', texto: 'O tamanho pode ser escrito junto: “arroz 5 kg”.', campos: [{ id: 'mk-nn', rotulo: 'Item', valor: nomeDe(it) }], aoConfirmar: async (v) => { const t = String(v['mk-nn'] || '').trim(), d = Etiqueta.produtoDe(Etiqueta.digitado(t)); if (!d) return 'Escreva o nome do item.'; await mudar(() => { const livre = d.p && !d.sub, era = ehCarne(it); it.nome = livre ? d.nome : t.replace(/\s*(?:\d[\d.,]*\s*(kg|g|ml|l|un|rolos?)|(?:o|por)\s+(?:kg|quilo))\s*$/i, '').slice(0, 100) || d.nome; it.p = livre ? d.p : ''; it.t = livre ? d.tipo : ''; if (d.tam || !/\d/.test(t)) it.tam = d.tam; if (era && !it.p && it.tam && it.tam.u === 'kg') it.g = 'carne'; tocar(it); }); return ''; } }); de(); return;
    }
    if (q === 'excluir') { if (!(await App().confirmar(`Tirar “${nomeDe(it)}” da lista?`, 'Tirar', 'Cancelar', { perigo: true }))) return; await mudar(() => { it.excluido = true; tocar(it); }); App().voltar(); }
  }
  async function renderOnde() {
    await carregar(); const d = App().dadosTela && App().dadosTela(), c = (d && d.comp && compDe(d.comp)) || compAtual(); if (!c) return false; const s = somas(c), [A, B] = s.ms; if (!A || !B) return false; const aqui = s.ms[s.aqui], la = s.ms[1 - s.aqui], levaAqui = s.aqui ? s.levaB : s.levaA, levaLa = s.aqui ? s.levaA : s.levaB, tudoAqui = s.aqui ? s.b : s.a, ganho = tudoAqui - s.melhor;
    $('mko-sub').textContent = `${nomeComp(c)} · ${P(s.dois.length, '1 item', '# itens')}`;
    const lin = (x) => `<button type="button" class="mk-ln ck${x.it.pego ? ' ok' : ''}" data-mk-pego="${esc(x.it.id)}" aria-pressed="${!!x.it.pego}"><span class="q">${x.it.pego ? '✓' : ''}</span><div class="t"><b>${esc(titulo(x.it))}</b>${marca(x.it, x.p) ? `<small>${esc(marca(x.it, x.p))}</small>` : ''}</div><span class="v">${N(x.p.v)}</span></button>`, bl = (t, l) => (l.length ? `<h3>${t} · ${P(l.length, '1 ITEM', '# ITENS')}</h3><div class="mk-lst">${l.map(lin).join('')}</div>` : '');
    const vc = vitorias(s.carne, s.ms), carne = s.carne.length ? `<h3>CARNE, POR QUILO</h3><div class="mk-lst"><button type="button" class="mk-ln" data-mk-grupo="carne"><div class="t"><b>Carne</b><small>${vc.n ? quemGanha(vc, s.ms) : P(s.carne.length, '1 carne', '# carnes')}</small></div>${seta}</button></div>` : '';
    let h = !s.dois.length ? '' : `<div class="mk-tot"><div>Tudo no ${esc(A.n)} <b>${R(s.a)}</b></div><div>Tudo no ${esc(B.n)} <b>${R(s.b)}</b></div><div class="me">Cada coisa no mais barato <b>${R(s.melhor)}</b></div></div>`;
    if (s.dois.length) h += `<div class="mk-dic">💡 ${!levaLa.length ? `Tudo aqui no ${esc(aqui.b)} é mais barato ou igual. <b>Não precisa voltar.</b>` : !levaAqui.length ? `Tudo é mais barato no ${esc(la.b)}: economiza <b>${R(ganho)}</b>.` : `Voltar ao ${esc(la.b)} para pegar ${P(levaLa.length, '1 item', '# itens')} economiza <b>${R(ganho)}</b>.`}</div>`;
    h += bl('LEVE DO ' + esc(aqui.b.toUpperCase()), levaAqui) + bl('NO ' + esc(la.b.toUpperCase()), levaLa) + bl('SÓ VI NO ' + esc(A.b.toUpperCase()), s.soA) + bl('SÓ VI NO ' + esc(B.b.toUpperCase()), s.soB);
    h += carne; if (s.dois.length && s.soA.length + s.soB.length + s.carne.length) h += `<p class="dica mk-dica">Os totais contam só os itens com preço nos dois mercados${s.carne.length ? ', sem a Carne (o app não sabe quantos quilos você vai levar)' : ''}.</p>`;
    $('mko-corpo').innerHTML = h; return true;
  }
  async function menu() {
    const c = compAtual(); if (!c) return; const o = outroDe(c), e = await App().escolher(nomeComp(c), [
      ...(o ? [{ texto: `📍 Estou no ${o.b} agora`, valor: 'vai' }, { texto: '🧾 Onde comprar cada coisa', valor: 'onde' }] : [{ texto: '🏪 Adicionar outro mercado', valor: 'outro' }]),
      { texto: '✏️ Mudar o nome de um mercado', valor: 'nome' }, { texto: '✅ Terminar e começar outra', valor: 'nova' }, ...(comps().length > 1 ? [{ texto: '🗂️ Comparações anteriores', valor: 'anteriores' }] : []), { texto: '🗑️ Excluir esta comparação', valor: 'excluir' }, { texto: 'Fechar', valor: null }]);
    if (e === 'vai') estouEm(o.id); if (e === 'outro') outroMercado(); if (e === 'onde') ir('mercado-onde', { comp: c.id }); if (e === 'anteriores') ir('mercado-antes', {});
    if (e === 'nome') { const ms = mercadosDe(c); await App().dialogoCampos({ titulo: 'Nome dos mercados', campos: ms.map(m => ({ id: 'mk-n-' + m.id, rotulo: m.o + 'º mercado', valor: m.n })), aoConfirmar: async (v) => { const n = {}; for (const m of ms) { const t = String(v['mk-n-' + m.id] || '').trim().slice(0, 40); if (!t) return 'Escreva o nome.'; n[m.id] = Object.assign({}, c.mercados[m.id], { n: t, a: Date.now() }); } await mudar(() => { c.mercados = Object.assign({}, c.mercados, n); tocar(c); }); return ''; } }); render(); }
    if (e === 'nova') { await mudar(() => { c.encerrada = true; tocar(c); }); atualId = ''; ultimos = []; render(); }
    if (e === 'excluir' && await App().confirmar(`Excluir a comparação ${nomeComp(c)}, com ${P(doComp(c.id).length, '1 item', '# itens')}?`, 'Excluir', 'Cancelar', { perigo: true })) { await mudar((l) => { doComp(c.id).forEach((x) => { x.excluido = true; tocar(x); }); c.excluido = true; tocar(c); }); atualId = ''; ultimos = []; render(); }
  }
  async function render() {
    const t = App().telaAtual(); if (t === 'mercados') await renderLista(); if (t === 'mercado-item' && !(await renderItem(App().dadosTela()))) App().voltar(); if (t === 'mercado-onde' && !(await renderOnde())) App().voltar(); if (t === 'mercado-antes') await renderAntes(); if (t === 'mercado-qual') await renderQual(App().dadosTela());
  }
  async function mostrar(tela, dados, empilhar = false) {
    if (!(await ligado())) { App().exibirInicio(); return; } if (pular && !empilhar && tela === 'mercado-qual') { App().voltar(); return; } if (tela === 'mercados') pular = false;
    await carregar(); App().mostrarTela(tela, { empilhar, dados: dados || null }); await render(); if (tela === 'mercado-novo') abrirNovo(); if (tela === 'mercado-qual') ondeEstou(false, true).then(p => { if (p && App().telaAtual() === 'mercado-qual') semODedo().then(() => renderQual(App().dadosTela())); });
    if (tela === 'mercados') { if (!abriu) { abriu = true; Banco.gravarConfig('mercadosAbriu', true); } prepararLeitor(); Fotos.limpar(false); if (!compAtual()) ondeEstou(false).then((p) => { if (p && App().telaAtual() === 'mercados' && !compAtual()) semODedo().then(() => { if (App().telaAtual() === 'mercados' && !compAtual()) renderLista(); }); }); } // (já sabe onde está: oferece começar no mercado em que a pessoa está)
  }
  const ir = (tela, dados) => mostrar(tela, dados, true);
  function aoSincronizar() { if (App().telaAtual && ehTela(App().telaAtual()) && !AoVivo.aberto() && !document.querySelector('#dialogo .mk-folha')) render().catch(() => {}); }
  let abriu = true; // ("novo" no cartão da tela inicial, até a pessoa abrir pela primeira vez)
  /** O cartão da tela inicial: null = esta conta não tem (o cartão nem aparece). */
  async function resumoInicio() {
    if (!(await ligado())) return null; await carregar(); abriu = !!(await Banco.lerConfig('mercadosAbriu', false)) || comps().length > 0; const c = compAtual(); if (!c) { const u = comps()[0]; return u && doComp(u.id).length ? `Última: <b>${esc(nomeComp(u))}</b> · ${quandoFoi(u.criadoEm)}` : 'O preço de dois mercados perto um do outro'; }
    const o = outroDe(c); if (!o) return `<b>${esc(aquiDe(c).b)}</b> · ${P(linhasDe(c).filter(r => r.l.some(it => melhor(it, c.atual))).length, '1 item', '# itens')}`;
    const q = andamento(c); return `<b>${esc(nomeComp(c))}</b> · ${q.faltam ? faltaDe(q).toLowerCase() : 'pronto para comprar'}`;
  }
  function iniciar() {
    $('mk-voltar').onclick = $('mkq-voltar').onclick = $('mkn-voltar').onclick = $('mki-voltar').onclick = $('mko-voltar').onclick = $('mka-voltar').onclick = () => App().voltar(); $('mk-mais').onclick = () => menu();
    const abrirItem = (e) => { const v = e.target.closest('[data-mk-ver]'); if (v) { abrirCamera(v.dataset.mkVer); return true; } const g = e.target.closest('[data-mk-grupo]'); if (g) { const d = App().dadosTela() || {}, c = compDe(d.comp) || compAtual(); ir('mercado-item', { grupo: g.dataset.mkGrupo, comp: c ? c.id : '' }); return true; } const i = e.target.closest('[data-mk-item]'); if (i) { ir('mercado-item', { id: i.dataset.mkItem }); return true; } return false; };
    const abrirComp = (id) => { const c = compDe(id); if (!c) return; if (mercadosDe(c).length > 1) ir('mercado-onde', { comp: id }); else { mudar(() => { c.encerrada = false; tocar(c); }).then(() => { atualId = id; if (App().telaAtual() === 'mercados') render(); else App().voltar(); }); } };
    $('mk-corpo').addEventListener('click', async (e) => {
      if (abrirItem(e)) return; const p = e.target.closest('[data-mk-comp]'); if (p) { abrirComp(p.dataset.mkComp); return; } const b = e.target.closest('[data-mk]'); if (!b) return; const q = b.dataset.mk;
      if (q === 'aqui' || (q === 'mesma' && mercadoAqui)) { const m = mercadoAqui; if (m && !acabouDeMudar()) umaVez(() => usarMercado(m, { mesma: q === 'mesma' })); return; } if (acabouDeMudar() && !compAtual()) return; if (q === 'comecar') comecar(); if (q === 'mesma') comecar(true); if (q === 'outro') outroMercado(); if (q === 'onde') ir('mercado-onde', { comp: compAtual().id }); if (q === 'baixar') baixarLeitor(); if (q === 'anteriores') ir('mercado-antes', {});
    });
    $('mkq-corpo').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mkq]'); if (b && acabouDeMudar()) return; if (b) { const x = opcoes[Number(b.dataset.mkq)]; if (x) umaVez(() => usarMercado(x)); return; }
      const d = App().dadosTela() || {}; if (e.target.closest('[data-mkq-novo]')) ir('mercado-novo', { para: d.para, mesma: d.mesma }); if (e.target.closest('[data-mkq-todos]')) renderQual(Object.assign({}, d, { todos: true }));
    });
    $('mkn-nome').addEventListener('input', () => { Cad.nome = $('mkn-nome').value; $('mkn-erro').textContent = ''; sugerirNomes(); }); $('mkn-nome').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); esconder('mkn-nomes'); $('mkn-end').focus(); } });
    $('mkn-end').addEventListener('input', () => { Cad.end = $('mkn-end').value; if (Cad.ponto && Cad.ponto.de === 'lista') { Cad.ponto = null; mostrarPonto(); } sugerirEnderecos(); }); $('mkn-end').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('mkn-end').blur(); } }); $('mkn-end').addEventListener('focus', () => { Cad.vez++; clearTimeout(Cad.rel); esconder('mkn-nomes'); });
    $('mkn-nomes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) escolherNome(b); }); $('mkn-ends').addEventListener('click', (e) => { const b = e.target.closest('[data-sge]'), x = b && Cad.ends[Number(b.dataset.sge)]; if (x) escolherEndereco(x); });
    $('mkn-aqui').onclick = () => { if (!acabouDeMudar()) estouNele(); }; $('mkn-mapa').onclick = () => { if (!acabouDeMudar()) marcarNoMapa(); }; $('mkn-salvar').onclick = () => umaVez(salvarNovo);
    ['tela-mercado-novo', 'tela-mercado-qual', 'tela-mercados'].forEach(k => $(k).addEventListener('pointerdown', () => { dedo = true; })); ['pointerup', 'pointercancel'].forEach(k => window.addEventListener(k, soltou));
    $('mk-corpo').addEventListener('keydown', (e) => { if (e.target.matches('div[data-mk-item], div[data-mk-grupo]') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.target.click(); } });
    $('mk-pe').addEventListener('click', (e) => { const b = e.target.closest('[data-mk-pe]'); if (!b) return; if (b.dataset.mkPe === 'etiqueta') abrirCamera(); if (b.dataset.mkPe === 'digitar') digitar(); if (b.dataset.mkPe === 'falar') falar(); });
    $('mka-corpo').addEventListener('click', (e) => { const p = e.target.closest('[data-mk-comp]'); if (p) abrirComp(p.dataset.mkComp); });
    $('mki-corpo').addEventListener('click', async (e) => { if (abrirItem(e)) return; const m = e.target.closest('[data-mk-marca]'); if (m) { await janelaDaMarca((App().dadosTela() || {}).id, m.dataset.mkMarca); return; } const b = e.target.closest('[data-mki]'); if (b) acaoDoItem(b.dataset.mki); });
    $('mko-corpo').addEventListener('click', async (e) => { if (abrirItem(e)) return; const b = e.target.closest('[data-mk-pego]'); if (!b) return; const it = itens.find(x => x.id === b.dataset.mkPego); if (!it) return; await mudar(() => { it.pego = !it.pego; tocar(it); }); b.classList.toggle('ok', it.pego); b.setAttribute('aria-pressed', String(it.pego)); b.querySelector('.q').textContent = it.pego ? '✓' : ''; });
  }
  iniciar();
  return {
    ehTela, podeSair, mostrar, ir, aoSincronizar, resumoInicio, novo: () => !abriu, ligado, avisoInstalar, sincronizar, prepararEnvio, aplicarResposta, pendentes, invalidar, abrir: () => ir('mercados', {}), esquecerFotos: () => Fotos.limpar(true),
    // usados nos testes
    _itens: () => itens, _registrar: registrar, _veredito: veredito, _somas: somas, _placar: placar, _mercadosDe: mercadosDe, _comp: compAtual, _achar: acharItem, _juntar: juntar, _separar: separar, _desfazer: desfazer, _comecar: async (n1, n2) => { await carregar(); const id = codigo('mc'), agora = Date.now(); await mudar(l => l.push(tocar({ id, tipo: 'comp', mercados: Object.assign({ m1: { n: n1, o: 1, a: agora } }, n2 ? { m2: { n: n2, o: 2, a: agora } } : {}), atual: 'm1', encerrada: false, criadoEm: agora, excluido: false }))); atualId = id; ultimos = []; }, _estouEm: estouEm, _breves: breves, _conhecidos: conhecidos, _ondeEsqueca: () => { onde = null; }, _camera: abrirCamera, _lidas: lidas
  };
})();
