// =====================================================================
//  v35: A CÂMERA ABERTA LENDO ETIQUETAS (Comparar mercados)
//  A pessoa passa o celular pela prateleira e para meio segundo em cada etiqueta, dentro da moldura. Daqui sai cada etiqueta lida, uma vez só.
//  1) várias vezes por segundo, guarda o quadro mais nítido (a mão sempre treme um pouco) e, com o leitor livre, manda ler;
//  2) só vale a etiqueta inteira dentro da moldura; 3) só registra com certeza: o preço lido de dois jeitos que batem, ou duas leituras iguais;
//  4) se não consegue, não inventa: mostra o que leu e pede para a pessoa conferir (com internet, a IA também tenta).
//  A TV DO AÇOUGUE é outro modo: a moldura fica grande, cada leitura traz muitas linhas (nome e preço) e elas vão se juntando, mesmo que a TV troque de página.
//  Um preço só conta como certo depois de lido igual duas vezes, e nada é registrado antes de a pessoa conferir a lista.
//  O que é registrado, e o que aparece embaixo, quem decide é o mercados.js.
// =====================================================================
const AoVivo = (() => {
  const $ = (id) => document.getElementById(id);
  const FOLGA = .05;            // a imagem que vai para o leitor passa um pouco da moldura (para ver o que está cortado)
  const ESPERA_CONFERIR = 2600; // depois disso numa etiqueta que não dá para ler, pede para conferir
  let V = null; // { op, parado, lendo, ... }

  const aberto = () => !!V;
  const agora = () => performance.now();
  const vibrar = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* opcional */ } };
  /** texto: uma linha, ou [o item, o que o app diz dele]. */
  function balao(texto, tipo = 'ok', ms = 2600) {
    const b = $('etq-balao'); if (!b) return;
    clearTimeout(V && V.relogioBalao);
    b.textContent = Array.isArray(texto) ? texto[1] : texto; if (Array.isArray(texto)) { const s = document.createElement('small'); s.textContent = texto[0]; b.prepend(s); } b.className = 'etq-balao ' + tipo; $('etq-moldura').className = 'etq-moldura ' + tipo;
    if (V && ms) V.relogioBalao = setTimeout(() => { b.classList.add('oculto'); $('etq-moldura').className = 'etq-moldura'; }, ms);
  }
  function dica(texto) { const s = $('etq-sub'); if (s && s.textContent !== texto) s.textContent = texto; }
  /** O que aparece em cima e embaixo (quem monta é o mercados.js). */
  function atualizar() {
    if (!V) return; const o = V.op;
    $('camera-titulo').innerHTML = `<span>${o.titulo()}</span><small id="etq-sub"></small>`; dica(o.sub());
    const c = $('etq-conta'); c.textContent = o.conta(); c.classList.toggle('oculto', !o.conta());
    o.painel($('etq-baixo'));
  }

  // ------------------------------------------------------------------
  //  Os quadros do vídeo
  // ------------------------------------------------------------------
  /** O pedaço do vídeo que está na moldura, em pontos do vídeo (com a folga). */
  function pedaco(v) {
    const vw = v.videoWidth, vh = v.videoHeight; if (!vw || !vh) return null;
    const a = Camera.areaVisivel(vw, vh), t = $('camera').getBoundingClientRect(), m = $('etq-moldura').getBoundingClientRect(); if (!m.width || !t.width) return null;
    const k = a.w / t.width, f = m.width * FOLGA, x = a.x + (m.left - t.left - f) * k, y = a.y + (m.top - t.top - f) * k, w = (m.width + 2 * f) * k, h = (m.height + 2 * f) * k;
    const x0 = Math.max(0, x), y0 = Math.max(0, y); return { x: x0, y: y0, w: Math.min(vw - x0, w - (x0 - x)), h: Math.min(vh - y0, h - (y0 - y)) };
  }
  const W = 96, H = 48;
  /** Uma cópia bem pequena em cinza: serve para saber se mexeu, se está nítido e se ainda é a mesma etiqueta. */
  function miudo(v, p) {
    const c = V.peq || (V.peq = Object.assign(document.createElement('canvas'), { width: W, height: H })), x = V.peqX || (V.peqX = c.getContext('2d', { willReadFrequently: true }));
    x.drawImage(v, p.x, p.y, p.w, p.h, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data, g = new Uint8Array(W * H); let n = 0;
    for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
    for (let y = 1; y < H; y++) for (let q = 1; q < W; q++) { const i = y * W + q, a = g[i] - g[i - 1], b = g[i] - g[i - W]; n += a * a + b * b; }
    return { g, nitido: n / (W * H) };
  }
  function diferenca(a, b) { if (!a || !b) return 255; let s = 0; for (let i = 0; i < a.length; i += 2) s += Math.abs(a[i] - b[i]); return s / (a.length / 2); }
  function guardarQuadro(v, p) {
    const c = V.cheio || (V.cheio = document.createElement('canvas')), k = Math.min(1, (V.tv ? 1920 : 1280) / p.w), w = Math.round(p.w * k), h = Math.round(p.h * k);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } (V.cheioX || (V.cheioX = c.getContext('2d'))).drawImage(v, p.x, p.y, p.w, p.h, 0, 0, w, h);
  }
  const proximoQuadro = (v) => new Promise((ok) => { let foi = false; const fim = () => { if (!foi) { foi = true; ok(); } }; if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(fim); setTimeout(fim, 90); });

  async function rodar() {
    const eu = V, v = $('camera-video'); let antes = null, melhor = null, ultimo = 0;
    while (V === eu) {
      await proximoQuadro(v); if (V !== eu) return;
      const t = agora(); if (t - ultimo < 55) continue; ultimo = t;
      if (eu.parado || document.hidden || v.readyState < 2) { melhor = null; antes = null; continue; }
      const p = pedaco(v); if (!p || p.w < 60) continue;
      let q; try { q = miudo(v, p); } catch (e) { continue; }
      const mexeu = diferenca(q.g, antes); antes = q.g; eu.mexeu = mexeu;
      if (!melhor || t - melhor.t > 420 || q.nitido >= melhor.nitido * .98) { guardarQuadro(v, p); melhor = { t, nitido: q.nitido, g: q.g, mexeu }; }
      if (eu.lendo) continue;
      // a mesma cena que já foi resolvida: não lê de novo (poupa a bateria)
      // (a TV troca de página sem mudar muito a cena: de tempos em tempos, lê de novo)
      if (!eu.forcar && eu.resolvida && diferenca(q.g, eu.resolvida) < (eu.tv ? 4 : 7) && !(eu.tv && t - (eu.leuEm || 0) > 3500)) { eu.cena = null; continue; }
      if (q.nitido < 18) { continue; } // (nada escrito na moldura, ou muito borrado)
      // parou: lê já. Se a mão não para, lê o melhor quadro de vez em quando (o mais nítido costuma dar para ler)
      const parou = mexeu < 9; if (!eu.forcar && !parou && t - (eu.leuEm || 0) < 700) continue;
      eu.forcar = false; eu.lendo = true; eu.leuEm = t; const cena = melhor; melhor = null;
      ler(eu, cena).catch(() => null).then(() => { eu.lendo = false; });
    }
  }

  // ------------------------------------------------------------------
  //  Uma leitura
  // ------------------------------------------------------------------
  /** Tira o que está cortado pelos lados da moldura. Devolve { linhas, corte } (corte: a etiqueta não está inteira). */
  function dentro(r, largura) {
    const f = largura * FOLGA / (1 + 2 * FOLGA), e = f * .55, d = largura - f * .55, corta = (l) => l.x < e || l.x + l.w > d, bons = r.linhas.filter(l => !corta(l)), fora = r.linhas.filter(corta);
    const onde = Etiqueta.ondeEstaOPreco(bons)[0], topo = bons.length ? Math.min(...bons.map(l => l.y)) : 0, pe = bons.length ? Math.max(...bons.map(l => l.y + l.h)) : 0, alto = onde ? onde.l.h : Math.max(0, ...bons.map(l => l.h));
    return { linhas: bons, corte: fora.some(l => l.y + l.h / 2 > topo - alto * .4 && l.y + l.h / 2 < pe + alto * .3 && l.h > alto * .22) };
  }
  const mesma = (a, b) => !!a && !!b && (Etiqueta.parecido(a, b) >= .7 || (a.texto && a.texto === b.texto) || (a.p && a.p === b.p && (!a.tam || !b.tam)));
  async function ler(eu, cena) {
    const c = eu.cheio, W0 = c.width, H0 = c.height; eu.tamanho = [W0, H0];
    const copia = eu.foto || (eu.foto = document.createElement('canvas')), tv = !!eu.tv; // (a imagem desta leitura: a câmera continua trocando a outra; se valer, é a foto da etiqueta)
    if (copia.width !== W0 || copia.height !== H0) { copia.width = W0; copia.height = H0; } (eu.fotoX || (eu.fotoX = copia.getContext('2d'))).drawImage(c, 0, 0);
    const r = await Leitor.ler(await createImageBitmap(copia), { tv }); if (V !== eu || eu.parado || !r || tv !== !!eu.tv) return;
    eu.leituras++; eu.ms = r.ms; if (tv) { lidoDaTV(eu, r, cena); return; }
    // três carnes com preço na mesma imagem: não é uma etiqueta, é a TV (a não ser que a pessoa tenha voltado para Etiquetas)
    if (r.linhas.length >= 6 && Etiqueta.tabela(r.linhas).filter((x) => { const e = Etiqueta.daTabela(x.texto); return e && e.p && e.carne; }).length >= 3) { if (eu.semTV) dica('Parece a TV: toque em 📺'); else { vibrar(55); modoTV(true); } return; }
    const D = dentro(r, W0), pedacos = (r.pedacos || []).filter(p => r.linhas[p.linha] && D.linhas.indexOf(r.linhas[p.linha]) >= 0).map(p => Object.assign({}, p, { linha: D.linhas.indexOf(r.linhas[p.linha]) })), x = D.linhas.length ? Etiqueta.entender(D.linhas, pedacos) : null, t = agora();
    if (eu.op.depurar) eu.op.depurar({ r, D, x });
    if (!x || (!x.nome && !x.preco)) { if (!eu.vazioDesde) eu.vazioDesde = t; if (t - eu.vazioDesde > 3500) dica('Coloque a etiqueta inteira na moldura'); return; }
    eu.vazioDesde = 0;
    if (D.corte) { eu.cortes = (eu.cortes || 0) + 1; if (eu.cortes >= 2) dica('A etiqueta está cortada: afaste um pouco'); return; }
    eu.cortes = 0;
    const maior = Math.max(...D.linhas.map(l => l.h)); dica(maior < H0 * .1 ? 'Chegue mais perto da etiqueta' : eu.op.sub());
    // sem o nome, não dá para saber de qual etiqueta é este preço (pode já ser a próxima): não conta
    if (!x.nome) { if (!eu.semNome) eu.semNome = t; if (t - eu.semNome > 3000) dica('Não li o nome: chegue mais perto'); return; }
    eu.semNome = 0;
    // é a mesma etiqueta das últimas leituras?
    let c1 = eu.cena; if (!c1 || t - c1.em > 1800 || (x.nome && c1.x.nome && !mesma(x, c1.x))) c1 = eu.cena = { desde: t, em: t, votos: {}, n: 0, x, feita: false };
    c1.em = t; c1.n++;
    // o melhor nome lido até agora fica (com o tamanho, se algum quadro mostrou)
    const pts = (y) => (y.nome ? 1 : 0) + (y.p ? 1 : 0) + (y.tam ? (Etiqueta.tamanhoEstranho(y) ? .3 : 1) : 0) + (y.cNome || 0); if (pts(x) >= pts(c1.x)) c1.x = x;
    if (x.preco) { const k = c1.votos[x.preco] = c1.votos[x.preco] || { n: 0, firme: 0, c: 0, outro: 0, duvida: true }; k.n++; k.firme = Math.max(k.firme, x.firme); k.c = Math.max(k.c, x.certeza); if (x.outro) k.outro = x.outro; k.duvida = k.duvida && x.duvida; }
    if (c1.feita) { eu.resolvida = cena.g; return; }
    const lista = Object.keys(c1.votos).map(v => Object.assign({ v: Number(v) }, c1.votos[v])).sort((a, b) => (b.firme === 3) - (a.firme === 3) || b.n - a.n || b.firme - a.firme || b.c - a.c), m = lista[0], so = lista.length < 2 || m.n > lista[1].n || (m.firme === 3 && lista[1].firme < 3);
    // um produto que o app não conhece precisa aparecer igual em duas leituras (uma palavra borrada não vira item)
    const nomeBom = !!c1.x.nome && (c1.x.p ? (c1.x.cNome || 0) >= .72 : (c1.x.cNome || 0) >= .85 && c1.n >= 2 && c1.x.nome.replace(/[^A-Za-zÀ-ú]/g, '').length >= 4), certo = !!m && so && !m.duvida && (m.firme === 3 || (m.firme === 2 && m.c >= .9) || m.n >= 2), tam = (!!c1.x.tam && !Etiqueta.tamanhoEstranho(c1.x)) || c1.n >= (c1.x.tam ? 4 : 2);
    const L = m ? Object.assign({}, c1.x, { preco: m.v, outro: m.outro || 0 }) : Object.assign({}, c1.x, { preco: 0 });
    if (certo && nomeBom && tam) { c1.feita = true; eu.resolvida = cena.g; eu.cena = c1; await valeu(eu, L); return; }
    // não deu: mostra o que leu e pede para conferir
    if (nomeBom && t - c1.desde > ESPERA_CONFERIR && c1.n >= 3) { c1.feita = true; eu.resolvida = cena.g; const ja = eu.op.conferida && eu.op.conferida(L); if (ja && ja.balao) balao(ja.balao, ja.tipo); if (!ja) await conferir(eu, L); }
  }
  // ------------------------------------------------------------------
  //  A TV do açougue
  // ------------------------------------------------------------------
  /** Quanto dois textos são iguais (0 a 1), pelas letras trocadas. */
  function iguais(a, b) { if (a === b) return 1; if (!a || !b) return 0; let v = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { const w = [i]; for (let j = 1; j <= b.length; j++) w[j] = Math.min(v[j] + 1, w[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); v = w; } return 1 - v[b.length] / Math.max(a.length, b.length); }
  const chave = (s) => Etiqueta.sem(s).replace(/\bkg\b/g, ' ').replace(/[^a-z0-9]+/g, '');
  const maisVotado = (m) => Object.keys(m).sort((a, b) => m[b] - m[a] || b.length - a.length)[0];
  /** Junta uma leitura da TV com as de antes. Cada linha: { k, textos: { texto: vezes }, precos: { centavos: vezes }, outro, texto, preco, firme: lida igual duas vezes, clara }. */
  function lidoDaTV(eu, r, cena) {
    const t = agora(), l = Etiqueta.tabela(r.linhas).map(x => { const e = Etiqueta.daTabela(x.texto); return e ? Object.assign(x, { k: chave(x.texto), ch: e.chave }) : null; }).filter(x => x && x.k.length >= 3), T = eu.T, usadas = new Set(); let novas = 0;
    const por = (x, a) => { usadas.add(a); x.em = a; a.textos[x.texto] = (a.textos[x.texto] || 0) + 1; a.precos[x.preco] = (a.precos[x.preco] || 0) + 1; a.c = Math.max(a.c || 0, x.c); if (x.outro) a.outro = x.outro; };
    l.forEach((x) => { const a = T.find(y => !usadas.has(y) && y.k === x.k); if (a) por(x, a); });
    l.filter(x => !x.em).forEach((x) => { const livres = T.filter(y => !usadas.has(y)), a = livres.find(y => x.ch && y.ch === x.ch) || livres.find(y => y.preco === x.preco && iguais(y.k, x.k) >= .8); if (a) por(x, a); }); // (o leitor trocou uma letra do nome)
    l.filter(x => !x.em).forEach((x) => { const a = { k: x.k, ch: x.ch, textos: {}, precos: {}, outro: 0, n: T.length }; T.push(a); por(x, a); novas++; });
    T.forEach((a) => { if (a.meu) { a.firme = a.clara = true; return; } const v = Object.keys(a.precos).sort((x, y) => a.precos[y] - a.precos[x]); a.texto = maisVotado(a.textos); a.k = chave(a.texto); a.preco = Number(v[0]); a.firme = a.precos[v[0]] >= 2 && !(v[1] && a.precos[v[1]] * 2 > a.precos[v[0]]); a.clara = a.firme || (!v[1] && a.c >= .9); }); // (clara: lida uma vez só, mas com certeza; o que a pessoa corrigiu não muda mais)
    if (eu.op.depurar) eu.op.depurar({ r, tv: l });
    if (!l.length) { if (!eu.vazioDesde) eu.vazioDesde = t; if (t - eu.vazioDesde > 3000) dica(r.linhas.length > 5 ? 'Chegue mais perto ou use o zoom' : 'Deixe a TV inteira na moldura'); return; }
    const hs = r.linhas.map(x => x.h).sort((a, b) => a - b), meia = hs[hs.length >> 1] || 0; eu.vazioDesde = 0; dica(meia < 15 ? 'Letra pequena: use o zoom' : eu.op.sub()); eu.parada = novas ? 0 : (eu.parada || 0) + 1;
    const fora = T.filter(a => !a.fora).length, pronta = !novas && (l.every(x => x.em.firme) || eu.parada >= 5);
    if (pronta) { eu.resolvida = cena.g; if (eu.avisou !== fora) { eu.avisou = fora; vibrar(55); balao(['📺 TV do açougue', eu.op.leuTV(fora)], 'ok'); } } else if (novas || fora !== eu.avisou) balao(['📺 TV do açougue', `Lendo… ${fora}`], 'neutro', 4000);
    atualizar();
  }
  /** Liga (ou desliga) o modo da TV. à mão: a pessoa tocou (e, se voltou para Etiquetas, o app não troca mais sozinho). */
  function modoTV(sim, aMao) {
    if (!V) return; V.tv = !!sim; if (aMao && !sim) V.semTV = true; $('etq').classList.toggle('tv', V.tv); V.cena = null; V.resolvida = null; V.vazioDesde = 0; V.parada = 0; clearTimeout(V.relogioBalao); $('etq-balao').classList.add('oculto'); $('etq-moldura').className = 'etq-moldura'; atualizar();
  }
  /** A foto da etiqueta (pequena), para ver depois no item. */
  function fotoPequena(eu, q = .62, largura = 560) {
    const o = eu.foto; if (!o || !o.width) return Promise.resolve(null);
    const k = Math.min(1, largura / o.width), c = document.createElement('canvas'); c.width = Math.round(o.width * k); c.height = Math.round(o.height * k); c.getContext('2d').drawImage(o, 0, 0, c.width, c.height);
    return new Promise(ok => c.toBlob((b) => { c.width = c.height = 0; ok(b); }, 'image/jpeg', q));
  }
  async function valeu(eu, L) {
    const r = await eu.op.registrar(L, () => fotoPequena(eu)); if (V !== eu || !r) return;
    if (r.conferir) { await conferir(eu, L, r); return; } // (leu bem, mas algo não bate: o preço está longe demais, ou não parece o item procurado)
    if (r.vibrar !== false) vibrar(r.tipo === 'duvida' ? [40, 60, 40] : 55);
    balao(r.balao, r.tipo || 'ok'); atualizar();
  }
  async function conferir(eu, L, motivo) {
    vibrar([40, 70, 40]); eu.parado = true; balao((motivo && motivo.balao) || (L.preco ? 'Confira o preço' : 'Não li direito o preço'), 'duvida', 0);
    const foto = await fotoPequena(eu, .8, 900);
    const r = await eu.op.conferir(L, foto, () => fotoPequena(eu), motivo).catch(() => null); if (V !== eu) return;
    eu.parado = false; eu.cena = null; eu.vazioDesde = 0; if (!r) { eu.resolvida = null; $('etq-balao').classList.add('oculto'); $('etq-moldura').className = 'etq-moldura'; } else { balao(r.balao, r.tipo || 'ok'); }
    atualizar();
  }
  /** O toque na moldura: lê já, mesmo com a mão mexendo (e, se não der, pede para conferir). */
  function tocou(e) { if (!V || V.parado) return; const m = $('etq-moldura').getBoundingClientRect(); if (e.clientX < m.left || e.clientX > m.right || e.clientY < m.top || e.clientY > m.bottom) return; V.forcar = true; V.resolvida = null; if (V.cena && V.cena.feita) V.cena = null; }

  /**
   * Abre a câmera. op: { tv: já começa na TV do açougue, linhas: o que já foi lido na TV (a lista é de quem chama: não se perde quando a câmera fecha), leuTV(quantas) → o que o balão diz, titulo(), sub(), conta(), painel(el), registrar(leitura, foto) → { balao, tipo } ou { conferir: motivo }, conferir(leitura, foto, pequena, motivo) → { balao, tipo } ou null, conferida(leitura) → true ou { balao, tipo }: esta etiqueta já tem preço }.
   * A promessa termina quando a câmera fecha.
   */
  async function abrir(op) {
    if (V) return null;
    const eu = V = { op, parado: false, lendo: false, leituras: 0, cena: null, resolvida: null, tv: !!op.tv, T: op.linhas || [] };
    $('etq').classList.remove('oculto'); $('etq').classList.toggle('tv', eu.tv); $('etq-balao').classList.add('oculto'); $('etq-moldura').className = 'etq-moldura'; $('etq-conta').classList.add('oculto'); document.body.classList.add('com-etq');
    let trava = null; const manter = async () => { try { if (V === eu && navigator.wakeLock && document.visibilityState === 'visible') trava = await navigator.wakeLock.request('screen'); } catch (e) { /* opcional */ } };
    document.addEventListener('visibilitychange', manter); $('camera').addEventListener('click', tocou);
    const ligando = Leitor.ligar(); ligando.catch(() => {});
    const fim = Camera.abrir({ titulo: '', modo: 'etiquetas', pronta: async () => {
      if (V !== eu || eu.rodando) return; eu.rodando = true; $('camera-carregando').textContent = 'Preparando o leitor…'; $('camera-carregando').classList.remove('oculto');
      try { await ligando; } catch (e) { if (V === eu) { $('camera-carregando').classList.add('oculto'); balao('O leitor não abriu aqui. Use Digitar ou Falar.', 'duvida', 0); } return; } finally { $('camera-carregando').textContent = 'Preparando a câmera…'; $('camera-carregando').classList.add('oculto'); }
      if (V === eu) { manter(); rodar(); }
    } });
    atualizar();
    await fim;
    if (V === eu) V = null;
    clearTimeout(eu.relogioBalao); document.removeEventListener('visibilitychange', manter); $('camera').removeEventListener('click', tocou); try { if (trava) trava.release(); } catch (e) { /* já soltou */ }
    $('etq').classList.add('oculto'); $('etq').classList.remove('tv'); $('etq-conta').classList.add('oculto'); $('etq-baixo').innerHTML = ''; document.body.classList.remove('com-etq'); [eu.peq, eu.cheio, eu.foto].forEach((c) => { if (c) c.width = c.height = 0; });
    setTimeout(() => { if (!V) Leitor.desligar(); }, 20000); // (quem reabre logo em seguida não espera)
    return true;
  }
  const fechar = () => { if (V) Camera.cancelar(); };
  /** Uma janela abriu por cima (Digitar, Falar): para de ler até ela fechar. */
  const pausar = (sim) => { if (V) { V.parado = !!sim; if (!sim) { V.cena = null; V.vazioDesde = 0; V.resolvida = V.tv ? null : V.resolvida; } } };

  return { abrir, aberto, fechar, atualizar, pausar, balao, modoTV, naTV: () => !!(V && V.tv), _estado: () => V };
})();
