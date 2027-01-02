// =====================================================================
//  v33: "É A MESMA LOJA?"
//  O mesmo nome com 2 ou mais endereços (ou um nome só parecido no mesmo endereço): a pessoa vê no mapa e responde, uma vez só.
//  Os passos: 1 = é a mesma? (com 3 ou mais: quais são a mesma?) · 2 = qual é o endereço certo? (ou: qual nome fica?) · 3 = os nomes das que são diferentes.
//  Os endereços perto um do outro dividem um mapa; os que ficam longe têm um mapa cada. Cada mapa arrasta e aumenta (com dois dedos) sozinho.
//  Nada é gravado antes de a pessoa confirmar, e nenhuma compra some nem muda: o que muda é onde ela é contada.
// =====================================================================
const MesmaLoja = (() => {
  const App = () => window.App;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => App().esc(s);
  const PERTO_M = 1200; // até aqui, os endereços dividem o mesmo mapa
  let E = null;         // a pergunta aberta: { n, tipo, l: [os lugares, com o número deles], passo, sel, marcadas, mapas, juntou, p: as palavras }
  let conta = 0;

  // ------------------------------------------------------------------
  //  As palavras (loja, posto, oficina ou lugar) e os endereços
  // ------------------------------------------------------------------
  function palavras(cat) {
    const [um, varios, m] = cat === 'posto' ? ['posto', 'postos', true] : cat === 'oficina' ? ['oficina', 'oficinas', false] : ['Alimentação', 'Compras', 'Mercado'].includes(cat) ? ['loja', 'lojas', false] : ['lugar', 'lugares', true];
    const [c1, cn, cm] = cat === 'posto' ? ['abastecimento', 'abastecimentos', true] : cat === 'oficina' ? ['manutenção', 'manutenções', false] : ['compra', 'compras', false];
    return { um, varios, m, a: m ? 'o' : 'a', A: m ? 'O' : 'A', uma: m ? 'um' : 'uma', duas: m ? 'dois' : 'duas', mesma: m ? 'o mesmo' : 'a mesma', outra: m ? 'outro' : 'outra', c1, cn, cm };
  }
  /** "R. Hemitério de Araújo, 105 - Jd Jurumirim, Piraju - SP" → a rua com o número, o bairro e a cidade. */
  function pedacos(e) {
    const cidade = Lugares.cidadeDoTexto(e);
    let t = Lugares.limparEndereco(e);
    if (cidade) t = t.replace(/[\s,\-–]*[^,\-–]+?\s*[-–,]\s*[A-Z]{2}$/, '');
    const m = /^(.*?\d+[A-Za-z]?)(?=\s*(?:[,\-–]|$))/.exec(t), rua = (m ? m[1] : t.split(/\s[-–]\s|,\s/)[0]).trim();
    return { rua, bairro: t.slice(rua.length).replace(/^[\s,\-–]+/, ''), cidade };
  }
  function comEndereco(x, endereco) { const p = pedacos(endereco); return Object.assign(x, { endereco: endereco || '', rua: p.rua, bairro: p.bairro, cidade: p.cidade || x.cidade || '' }); }
  const inteiro = (x) => [x.rua, x.bairro].filter(Boolean).join(' - ') || x.cidade || (Lugares.temPonto(x) ? 'Marcada no mapa' : 'Sem o endereço');
  const onde = (x) => [x.bairro, x.cidade].filter(Boolean).join(', ');
  const metros = (d) => (d < 1000 ? `${Math.max(10, Math.round(d / 10) * 10)} metros` : d < 10000 ? `${(d / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(d / 1000)} km`);
  const compras = (x) => (!x.qtd ? `nenhum${E.p.cm ? '' : 'a'} ${E.p.c1} ainda` : x.qtd === 1 ? `1 ${E.p.c1}${x.ultima ? ', em ' + Lugares.dataBR(x.ultima) : ''}` : `${x.qtd} ${E.p.cn}${x.ultima ? `, ${E.p.cm ? 'o último' : 'a última'} em ${Lugares.dataBR(x.ultima)}` : ''}`);
  /** "A 1, a 2 e a 4" */
  const listaN = (ns) => ns.map((n, i) => (i ? E.p.a : E.p.A) + ' ' + n).join(', ').replace(/, (?=[^,]*$)/, ' e ');
  const juntas = (n) => (n < 2 ? 'Nada é apagado.' : `${E.p.cm ? 'Os' : 'As'} ${n} ${E.p.cn} passam a contar junt${E.p.cm ? 'os' : 'as'}. Nada é apagado.`);
  const L1 = (n) => E.l[n - 1];
  const muitas = () => E.l.length > 2;
  const nomesIguais = () => E.l.every(x => x.nome.toLowerCase() === E.l[0].nome.toLowerCase());

  // ------------------------------------------------------------------
  //  Os mapas
  // ------------------------------------------------------------------
  const bola = (n) => `<span class="me-n p${(n - 1) % 6 + 1}" aria-hidden="true">${n}</span>`;
  /** dx: dois alfinetes no mesmo ponto ficam um ao lado do outro. */
  const pino = (n, fraco, dx = 0) => L.divIcon({ className: 'me-pino p' + ((n - 1) % 6 + 1) + (fraco ? ' fraco' : ''), iconSize: [40, 54], iconAnchor: [20 + dx, 51],
    html: '<svg viewBox="-1 -3 36 49" aria-hidden="true"><ellipse cx="17" cy="43" rx="8" ry="3" fill="rgba(0,0,0,.25)"/><path d="M17 42 C 10 28, 1 21, 1 14 A 16 16 0 1 1 33 14 C 33 21, 24 28, 17 42 Z"/></svg><b>' + n + '</b>' });
  const ALVO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><circle cx="12" cy="12" r="6.6" fill="none" stroke="currentColor" stroke-width="2.1"/><circle cx="12" cy="12" r="2.7" fill="currentColor"/></svg>';
  /** O lugar do mapa, com os dois botões dele: Expandir (vira Recolher, no mesmo canto) e a mira (volta ao começo). */
  const caixaMapa = (id, alto) => `<div class="me-mm" id="cx-${id}"><div id="${id}" class="me-mini" style="height:${alto}px"></div><button type="button" class="me-bt exp sempre-claro" data-expandir="${id}">⤢ Expandir mapa</button>` +
    `<button type="button" class="me-bt cen sempre-claro" data-centro="${id}" aria-label="Centralizar o mapa" title="Centralizar">${ALVO}</button></div>`;
  function tirarMapas() {
    ((E && E.mapas) || []).forEach((x) => { try { x.m.remove(); } catch (e) { /* já saiu */ } });
    if (E) E.mapas = [];
  }
  /** Os números com ponto no mapa, em grupos de quem fica perto (cada grupo tem um mapa). */
  function grupos(ns) {
    const r = [];
    ns.filter(n => Lugares.temPonto(L1(n))).forEach((n) => {
      const perto = r.filter(g => g.some(k => Lugares.distancia(L1(k), L1(n)) <= PERTO_M));
      perto.forEach(g => r.splice(r.indexOf(g), 1));
      r.push([].concat(...perto, n).sort((a, b) => a - b));
    });
    return r.sort((a, b) => a[0] - b[0]);
  }
  const emCima = (n) => { const x = L1(n), l = E.l.filter(y => Lugares.temPonto(y) && Lugares.distancia(x, y) < 12); return l.length > 1 ? (l.length - 1 - 2 * l.indexOf(x)) * 15 : 0; };
  /**
   * v34: cada mapa só enxerga os dedos que estão nele. O Leaflet conta os dedos da tela inteira: com um dedo em cada mapa, o primeiro
   * parava e o segundo achava que os dois dedos eram dele (e aumentava torto). Assim, os dois andam ao mesmo tempo, cada um com o seu dedo.
   */
  function soOsDedosDele(m) {
    const caixa = m.getContainer(), D = L.Draggable, d = m.dragging._draggable, z = m.touchZoom;
    const dela = (l) => Array.from(l || []).filter(t => caixa.contains(t.target));
    const so = (e) => (!e.touches ? e : { type: e.type, target: e.target, touches: dela(e.touches), changedTouches: dela(e.changedTouches), shiftKey: e.shiftKey, which: e.which, button: e.button,
      cancelable: e.cancelable, preventDefault: () => e.preventDefault(), stopPropagation: () => e.stopPropagation() });
    const meu = (e, x) => !e.touches || x.changedTouches.length > 0;
    d.disable(); z.disable();
    const { _onDown, _onMove, _onUp, finishDrag } = d, { _onTouchStart, _onTouchMove, _onTouchEnd } = z;
    let arrastando = false; // (a trava do Leaflet é uma só para todos os mapas: aqui cada mapa tem a dele)
    d.finishDrag = function (n) { arrastando = false; return finishDrag.call(this, n); };
    d._onDown = function (e) { const outro = D._dragging; D._dragging = arrastando ? this : false; _onDown.call(this, so(e)); arrastando = D._dragging === this; if (!arrastando && outro && outro !== this) D._dragging = outro; };
    d._onMove = function (e) { const x = so(e); if (meu(e, x)) _onMove.call(this, x); };
    d._onUp = function (e) { const x = so(e); if (meu(e, x)) _onUp.call(this, x); };
    z._onTouchStart = function (e) { _onTouchStart.call(this, so(e)); };
    z._onTouchMove = function (e) { _onTouchMove.call(this, so(e)); };
    z._onTouchEnd = function (e) { const x = so(e); if (meu(e, x)) _onTouchEnd.call(this, x); };
    d.enable(); z.enable();
  }
  /** ns: os endereços deste mapa; os outros aparecem fracos, para quem andar até lá. */
  function criarMapa(id, ns, aoTocar) {
    const m = L.map(id, { zoomControl: false });
    soOsDedosDele(m);
    m.attributionControl.setPrefix(false);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
    const x = { id, ns, m, pinos: new Map() };
    E.l.forEach((g) => {
      if (!Lugares.temPonto(g)) return;
      const k = L.marker([g.lat, g.lng], { icon: pino(g.n, !ns.includes(g.n), emCima(g.n)), zIndexOffset: ns.includes(g.n) ? 500 : 0, keyboard: false }).addTo(m);
      if (aoTocar && ns.includes(g.n)) k.on('click', () => aoTocar(g.n));
      x.pinos.set(g.n, k);
    });
    x.inicio = (anima) => {
      const alto = m.getSize().y, cx = ns.map(n => [L1(n).lat, L1(n).lng]);
      if (ns.length > 1) m.fitBounds(cx, { paddingTopLeft: [32, alto > 260 ? 100 : 62], paddingBottomRight: [36, alto > 260 ? 40 : 14], maxZoom: 18, animate: !!anima });
      else m.setView(m.unproject(m.project(cx[0], 17).subtract([0, 14]), 17), 17, { animate: !!anima });
    };
    x.inicio();
    E.mapas.push(x);
  }
  /** Os alfinetes em destaque (os outros do mapa ficam fracos). */
  function destacar(fortes) {
    E.mapas.forEach(x => x.pinos.forEach((k, n) => { const f = x.ns.includes(n) && fortes.includes(n); k.setIcon(pino(n, !f, emCima(n))); k.setZIndexOffset(f ? 500 : 0); }));
  }
  const cheio = () => { const e = document.querySelector('#tela-mesma .me-mm.cheio'); return e ? e.id.slice(3) : ''; };
  function tamanho(id, abre) {
    const cx = $('cx-' + id), x = E && E.mapas.find(y => y.id === id);
    if (!cx || !x) return;
    const c = x.m.getCenter(), z = x.m.getZoom(), topo = $('tela-mesma').querySelector('.topo');
    cx.classList.toggle('cheio', abre);
    cx.querySelector('.exp').textContent = abre ? '⤡ Recolher mapa' : '⤢ Expandir mapa';
    cx.style.top = abre ? topo.offsetHeight + 'px' : '';
    document.body.classList.toggle('sem-rolagem', abre);
    if (abre) { // o endereço fica embaixo do mapa: com ele aberto, vai para o alto da tela
      E.titulos = [$('me-titulo').textContent, $('me-sub').textContent];
      if (x.ns.length === 1) titulo(L1(x.ns[0]).rua || inteiro(L1(x.ns[0])), onde(L1(x.ns[0])));
    } else if (E.titulos) titulo(...E.titulos);
    x.m.invalidateSize({ pan: false });
    x.m.setView(c, z, { animate: false });
  }
  function recolher() { const id = cheio(); if (id) tamanho(id, false); }
  function expandir(id) {
    if (cheio()) { recolher(); App().fecharCamada(); } else { App().abrirCamada('mapa-grande'); tamanho(id, true); }
  }

  // ------------------------------------------------------------------
  //  A tela
  // ------------------------------------------------------------------
  function titulo(t, s) { $('me-titulo').textContent = t; $('me-sub').textContent = s; }
  /** Um mapa por grupo e, embaixo de cada um, as linhas dos endereços dele. Quem não está no mapa vai no fim. alto: [um mapa só, vários]. */
  function montar(t, s, ns, linha, resto, { alto = [330, 188], aoTocar = null } = {}) {
    const y = window.scrollY, igual = E.desenhado === E.passo, gs = grupos(ns), fora = ns.filter(n => !Lugares.temPonto(L1(n)));
    recolher(); tirarMapas(); E.desenhado = E.passo; titulo(t, s);
    $('me-corpo').innerHTML = (gs.length === 1 ? caixaMapa('me-m0', alto[0]) + gs[0].map(linha).join('') : gs.map((g, i) => `<div class="me-par">${caixaMapa('me-m' + i, alto[1])}${g.map(linha).join('')}</div>`).join('')) + fora.map(linha).join('') + resto;
    gs.forEach((g, i) => criarMapa('me-m' + i, g, aoTocar));
    window.scrollTo(0, igual ? y : 0);
  }
  /** O que falta em quem não está no mapa. */
  const semMapa = (x) => (Lugares.temPonto(x) || E.tipo === 'nome' ? '' : `<span class="me-falta">${x.procurando ? 'procurando no mapa…' : `Não achei no mapa. <span class="link-pequeno" role="button" tabindex="0" data-marcar="${x.n}">Marcar</span>`}</span>`);
  const comCidade = (x) => [inteiro(x), x.cidade !== inteiro(x) ? x.cidade : ''].filter(Boolean).join(', ');
  /** A linha de um lugar: b (forte) e s (embaixo); atributo: vira um botão de escolher; marca: o quadradinho ou a bolinha. */
  function cartao(n, b, s, { atributo = '', marca = '' } = {}) {
    const dentro = `${bola(n)}<div><b>${esc(b)}</b><small>${esc(s)}</small>${semMapa(L1(n))}</div>`;
    return atributo ? `<button type="button" class="me-card op" ${atributo} aria-pressed="false">${dentro}${marca}</button>` : `<div class="me-card">${dentro}</div>`;
  }
  /** No passo 1: o endereço em cima; se os nomes não são iguaizinhos, o nome. */
  function daLista(n, op) {
    const x = L1(n), nome = E.tipo === 'nome' || !nomesIguais();
    return cartao(n, nome ? x.nome : inteiro(x), [nome ? comCidade(x) : x.cidade !== inteiro(x) ? x.cidade : '', compras(x)].filter(Boolean).join(' · '), op);
  }
  const DEPOIS = '<button type="button" class="link-pequeno me-depois" data-me="depois">Responder depois</button>';

  // 1 · É a mesma? (com 3 ou mais: quais são a mesma?)
  function passo1() {
    const p = E.p, todos = E.l.map(x => x.n);
    if (!muitas()) {
      const [a, b] = E.l, d = Lugares.temPonto(a) && Lugares.temPonto(b) ? Lugares.distancia(a, b) : null;
      montar(`É ${p.mesma} ${p.um}?`, E.tipo === 'nome' ? 'Nomes parecidos no mesmo endereço' : nomesIguais() ? a.nome : `${a.nome} · ${b.nome}`, todos, n => daLista(n),
        (E.tipo === 'nome' ? `<p class="me-dist">${p.A}s ${p.duas} estão no mesmo endereço.</p>` : d === null ? '<p class="me-dist"></p>' : `<p class="me-dist">Ficam a uns <b>${metros(d)}</b> ${p.uma} d${p.a} ${p.outra}.</p>`) +
        `<div class="me-bts"><button type="button" class="botao primario" data-me="sim">Sim, é ${p.mesma}</button><button type="button" class="botao" data-me="nao">Não, são ${p.duas}</button></div>` + DEPOIS, { alto: E.tipo === 'nome' ? [250, 188] : undefined });
      return;
    }
    montar(`Quais são ${p.mesma} ${p.um}?`, nomesIguais() ? `${E.l[0].nome} · ${E.l.length} endereços` : `${E.l.length} endereços com o mesmo nome`, todos, n => daLista(n, { atributo: `data-marca="${n}"`, marca: '<i class="q" aria-hidden="true"></i>' }), '<div id="me-pe"></div>', { alto: [300, 172], aoTocar: marcar });
    pintar1();
  }
  function pintar1() {
    const k = E.marcadas, p = E.p, sobram = E.l.filter(x => !k.has(x.n)), v = Math.max(0, k.size);
    E.l.forEach((x) => { const b = document.querySelector(`#me-corpo [data-marca="${x.n}"]`), s = k.has(x.n); if (!b) return; b.classList.toggle('sel', s); b.setAttribute('aria-pressed', s); b.querySelector('.q').textContent = s ? '✓' : ''; });
    $('me-pe').innerHTML = `<p class="me-dist">${v < 2 ? `Marque ${p.a}s que são ${p.mesma} ${p.um}.` : `${listaN([...k].sort((a, b) => a - b))} viram ${p.uma} só.${!sobram.length ? '' : sobram.length === 1 ? ` ${p.A} ${sobram[0].n} continua separad${p.a}.` : ` ${p.A}s ${p.outra}s continuam separad${p.a}s.`}`}</p>` +
      `<button type="button" class="botao primario grande me-ok" data-me="sim"${v < 2 ? ' disabled' : ''}>${v < 2 ? `Juntar ${p.a}s marcad${p.a}s` : `Juntar ${p.a}s ${v} marcad${p.a}s`}</button><button type="button" class="botao me-ok2" data-me="nao">São tod${p.a}s diferentes</button>` + DEPOIS;
  }
  function marcar(n) { if (E.marcadas.has(n)) E.marcadas.delete(n); else E.marcadas.add(n); pintar1(); }
  const asMarcadas = () => (muitas() && E.tipo !== 'juntar' ? [...E.marcadas].sort((a, b) => a - b) : E.l.map(x => x.n));

  // 2 · Qual é o endereço certo? (ou, no mesmo endereço, qual nome fica?)
  function passo2() {
    const ns = asMarcadas(), n = ns.reduce((s, k) => s + L1(k).qtd, 0), r = '<i class="r" aria-hidden="true"></i>';
    if (!E.sel || (E.sel !== 'mapa' && !ns.includes(E.sel))) E.sel = ns[0];
    if (E.tipo === 'nome') {
      montar('Qual nome fica?', 'Toque no nome', ns, k => cartao(k, L1(k).nome, compras(L1(k)), { atributo: `data-op="${k}"`, marca: r }), `<p class="me-dist">${juntas(n)}</p><button type="button" class="botao primario grande me-ok" data-me="juntar">Juntar com este nome</button>`, { alto: [220, 150], aoTocar: escolher });
    } else {
      montar('Qual é o endereço certo?', 'Toque no alfinete ou no endereço', ns, k => cartao(k, L1(k).rua || inteiro(L1(k)), onde(L1(k)), { atributo: `data-op="${k}"`, marca: r }),
        `<button type="button" class="me-card op" data-op="mapa" aria-pressed="false"><span class="me-n m" aria-hidden="true">🗺️</span><div><b>${ns.length === 2 ? 'Nenhum dos dois' : 'Nenhum deles'}</b><small>Marque o lugar certo no mapa</small></div>${r}</button>` +
        `<p class="me-dist">${juntas(n)}</p><button type="button" class="botao primario grande me-ok" data-me="juntar">Juntar com este endereço</button>`, { alto: [330, 150], aoTocar: escolher });
    }
    pintar2();
  }
  function pintar2() {
    document.querySelectorAll('#me-corpo [data-op]').forEach((b) => { const s = b.dataset.op === String(E.sel); b.classList.toggle('sel', s); b.setAttribute('aria-pressed', s); });
    const ns = asMarcadas();
    destacar(E.mapas.length === 1 && E.sel !== 'mapa' && E.tipo !== 'nome' ? [E.sel] : ns);
  }
  function escolher(n) { E.sel = n; pintar2(); }
  /** "Nenhum dos dois": o alfinete vermelho no meio do mapa, os endereços fracos, e dá para escrever a rua. */
  async function marcarOutro() {
    const antes = E.sel, e = E, ns = asMarcadas(), g = L1(antes > 0 && Lugares.temPonto(L1(antes)) ? antes : ns.find(n => Lugares.temPonto(L1(n))) || ns[0]);
    E.sel = 'mapa'; pintar2();
    const p = await Lugares.escolherNoMapa({ titulo: 'Marque o lugar certo', sub: g.nome, lat: g.lat, lng: g.lng, botao: 'Juntar com este endereço', pontos: ns.map(L1).filter(Lugares.temPonto), buscar: true });
    if (E !== e) return;
    if (p) juntar(p); else { E.sel = antes; pintar2(); }
  }

  // 3 · Os nomes das que são diferentes
  function passo3() {
    const ns = E.separadas, p = E.p, muitos = grupos(ns).length > 1;
    const de = (n) => { const x = L1(n); return [x.cidade, x.bairro, x.rua.replace(/,.*$/, '').replace(/^(r\.?|rua|av\.?|avenida|al\.?|alameda|p[cç]a\.?|praça) (d[aeo]s? )?/i, '')]; };
    // a sugestão: a cidade, se só essa é de lá; senão o bairro; senão a rua
    const sugestao = (n) => { const v = de(n).find((t, k) => t && !ns.some(x => x !== n && de(x)[k].toLowerCase() === t.toLowerCase())) || ''; return v && !L1(n).nome.toLowerCase().includes(v.toLowerCase()) ? `${L1(n).nome} ${v}`.slice(0, 60) : ''; };
    const campo = (n) => { const x = L1(n), s = sugestao(n); return `<div class="me-campo"><label for="me-nome${n}">${bola(n)} ${esc(muitos ? comCidade(x) : x.rua || inteiro(x))}</label><input id="me-nome${n}" value="${esc(x.nome)}" maxlength="60" autocapitalize="words" autocomplete="off">${s ? `<button type="button" class="me-sug" data-sug="${n}" data-v="${esc(s)}">Usar “${esc(s)}”</button>` : '<div class="me-vao"></div>'}</div>`; };
    const dois = ns.length === 2;
    montar(E.juntou ? 'Pronto, juntou' : dois ? `São ${p.duas} ${p.varios}` : `São ${ns.length} ${p.varios}`,
      E.juntou ? (dois ? `${p.A} ${p.outra} continua separad${p.a}. Quer mudar o nome?` : `${p.A}s ${p.outra}s continuam separad${p.a}s. Quer mudar os nomes?`) : 'Quer mudar o nome para não confundir?', ns, campo,
      '<button type="button" class="botao primario grande me-ok" data-me="nomes">Salvar os nomes</button><button type="button" class="botao me-ok2" data-me="ficar">Deixar como está</button>' +
      (E.juntou && !dois ? '' : `<p class="me-dist me-c">O app não pergunta de novo sobre ess${dois ? `${p.a === 'a' ? 'as duas' : 'es dois'}` : p.a === 'a' ? 'as' : 'es'}.</p>`), { alto: [250, 132] });
  }

  // ------------------------------------------------------------------
  //  Gravar
  // ------------------------------------------------------------------
  let gravando = false;
  async function gravar(fn) {
    if (gravando) return;
    gravando = true;
    try { await fn(); } catch (e) { App().toast('Não consegui guardar agora. Tente de novo.'); throw e; } finally { gravando = false; }
  }
  /** certo: { endereco, lat, lng } marcado no mapa (ou nada: vale o que está escolhido). */
  const juntar = (certo = null) => gravar(async () => {
    const e = E, ns = asMarcadas(), fica = E.sel > 0 ? L1(E.sel) : L1(ns[0]), nome = E.tipo === 'nome' ? fica.nome : '', sobram = E.l.filter(x => !ns.includes(x.n)), total = ns.reduce((s, n) => s + L1(n).qtd, 0);
    const r = await Lugares.juntarTudo(ns.map(n => L1(n).g), { nome, fica: E.tipo === 'juntar' ? E.l[0].g : null, certo: E.tipo === 'nome' ? null : certo || { endereco: fica.endereco, lat: fica.lat, lng: fica.lng } });
    if (E !== e) return;
    E.juntou = true;
    if (!sobram.length) {
      App().toast(total > 1 ? `Pronto: ${E.p.cm ? 'os' : 'as'} ${total} ${E.p.cn} contam junt${E.p.cm ? 'os' : 'as'}.` : 'Pronto, juntei.', 4000);
      sair();
      return;
    }
    // a que juntou fica com o número do endereço escolhido; as que sobraram são diferentes dela
    Object.assign(fica, { g: { id: r.id, guardado: true, nomes: [] }, nome: r.nome, qtd: total, ultima: ns.map(n => L1(n).ultima).sort().pop() || '' });
    if (certo) comEndereco(Object.assign(fica, { lat: certo.lat, lng: certo.lng, cidade: '' }), certo.endereco);
    for (const x of sobram) x.g = { id: (await Lugares.saoDiferentes([fica.g, x.g]))[1], guardado: true, nomes: [] };
    if (E !== e) return;
    ns.filter(n => n !== fica.n).forEach((n) => { L1(n).lat = null; L1(n).lng = null; }); // (os endereços que saíram não aparecem mais)
    E.separadas = [fica.n].concat(sobram.map(x => x.n)).sort((a, b) => a - b);
    irPara(3);
  });
  const separadas = (comNomes) => gravar(async () => {
    const l = E.separadas.map(L1), nomes = comNomes ? E.separadas.map(n => $('me-nome' + n).value.replace(/\s+/g, ' ').trim()) : [];
    const vazio = comNomes ? E.separadas.find((n, i) => nomes[i].length < 2) : 0;
    if (vazio) { App().toast('Escreva o nome.'); $('me-nome' + vazio).focus(); return; }
    const mudou = nomes.some((n, i) => n !== l[i].nome);
    if (!E.juntou || mudou || l.some(x => x.marcado)) {
      const ids = await Lugares.saoDiferentes(l.map(x => x.g), nomes, { anotar: !E.juntou });
      for (const x of l) if (x.marcado) await Lugares.guardar({ id: ids[l.indexOf(x)], guardado: true }, { lat: x.lat, lng: x.lng, pontoManual: true }); // (marcou no mapa aqui: fica marcada)
    }
    App().toast(mudou ? 'Nomes salvos.' : E.juntou ? 'Pronto.' : 'Certo, fica como está.');
    sair();
  });

  // ------------------------------------------------------------------
  //  Abrir, andar pelos passos e sair
  // ------------------------------------------------------------------
  function desenhar() { if (E) (E.passo === 1 ? passo1 : E.passo === 2 ? passo2 : passo3)(); }
  function irPara(passo) { E.passo = passo; App().mostrarTela('mesma', { dados: { n: E.n, passo } }); desenhar(); }
  /** O "voltar" caiu num passo de antes. Depois de gravar (ou se a pergunta já fechou), não há para onde voltar: a tela de baixo é a lista. */
  async function preparar(dados) {
    if (!E || E.n !== (dados || {}).n || E.juntou) return false;
    E.passo = dados.passo; E.desenhado = 0;
    setTimeout(desenhar, 0);
    return true;
  }
  function sair() { fechar(); App().voltar(); }
  function fechar() { recolher(); tirarMapas(); E = null; }
  /** tipo: 'endereco' (o mesmo nome em endereços diferentes), 'nome' (nome parecido no mesmo endereço) ou 'juntar' (a pessoa mandou juntar: a primeira é a que fica). */
  function abrir({ tipo = 'endereco', lugares }) {
    if (typeof L === 'undefined' || Sync.conexao() === 'offline') { App().toast('O mapa precisa de internet. Tente de novo quando ela voltar.', 4000); return false; }
    fechar();
    E = { n: ++conta, tipo, passo: 1, sel: 0, marcadas: new Set(), mapas: [], juntou: false, separadas: [], p: palavras(lugares[0].categoria),
      l: lugares.slice(0, 12).map((g, i) => comEndereco({ n: i + 1, g, nome: g.nome, lat: g.lat, lng: g.lng, qtd: g.qtd, ultima: g.ultima }, g.endereco)) };
    if (tipo !== 'endereco') E.sel = 1;
    completar();
    irPara(tipo === 'juntar' ? 2 : 1);
    return true;
  }
  /** O que falta para mostrar: o ponto de quem só tem o endereço escrito, e a cidade de quem só tem o ponto. */
  async function completar() {
    const e = E;
    let mudou = false;
    await Promise.all(e.l.map(async (x) => {
      try {
        if (!Lugares.temPonto(x) && x.endereco) {
          x.procurando = true;
          const perto = e.l.find(y => y !== x && Lugares.temPonto(y));
          const r = await Lugares.procurarEndereco(Lugares.limparEndereco(x.endereco), perto || null, 12000);
          const k = (r.lista || []).find(y => y.tipo !== 'cidade' && (!x.cidade || !y.cidade || semAcento(y.cidade) === semAcento(x.cidade)));
          if (k && !Lugares.temPonto(x)) { x.lat = k.lat; x.lng = k.lng; if (!x.cidade && k.cidade) x.cidade = k.cidade; mudou = true; }
        } else if (Lugares.temPonto(x) && !x.cidade) {
          const r = await Api.chamar('endereco', { lat: x.lat, lng: x.lng }, { tempoMs: 9000 }), t = (r && r.endereco) || '';
          if (t && !x.endereco) { comEndereco(x, t); mudou = true; } else if (t) { x.cidade = Lugares.cidadeDoTexto(t); mudou = mudou || !!x.cidade; }
        }
      } catch (erro) { /* sem isso: a pessoa responde pelo endereço escrito, ou marca no mapa */ }
      if (x.procurando) { x.procurando = false; mudou = true; }
    }));
    if (mudou && E === e && !cheio() && !Lugares.mapaAberto() && !(E.passo === 3 && document.activeElement && document.activeElement.id.startsWith('me-nome'))) desenhar();
  }
  const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  async function marcarNoMapa(n) {
    const e = E, x = L1(n), perto = E.l.find(y => Lugares.temPonto(y));
    const p = await Lugares.escolherNoMapa({ titulo: 'Marcar no mapa', sub: inteiro(x), lat: perto && perto.lat, lng: perto && perto.lng, pontos: E.l.filter(Lugares.temPonto), buscar: true });
    if (!p || E !== e) return;
    x.lat = p.lat; x.lng = p.lng; x.marcado = true;
    if (!x.endereco) comEndereco(x, p.endereco);
    desenhar();
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!$('tela-mesma')) return;
    $('me-voltar').onclick = () => App().voltar();
    $('me-corpo').addEventListener('click', (e) => {
      if (!E) return;
      const q = (s) => e.target.closest(s), exp = q('[data-expandir]'), cen = q('[data-centro]'), op = q('[data-op]'), mk = q('[data-marca]'), sug = q('[data-sug]'), me = q('[data-me]'), marcarEste = q('[data-marcar]');
      if (marcarEste) { e.stopPropagation(); marcarNoMapa(Number(marcarEste.dataset.marcar)); return; }
      if (exp) { expandir(exp.dataset.expandir); return; }
      if (cen) { const x = E.mapas.find(y => y.id === cen.dataset.centro); if (x) x.inicio(true); return; }
      if (mk) { marcar(Number(mk.dataset.marca)); return; }
      if (op) { if (op.dataset.op === 'mapa') marcarOutro(); else escolher(Number(op.dataset.op)); return; }
      if (sug) { $('me-nome' + sug.dataset.sug).value = sug.dataset.v; return; }
      if (!me || me.disabled) return;
      const qual = me.dataset.me;
      if (qual === 'depois') sair();
      else if (qual === 'sim') irPara(2);
      else if (qual === 'juntar') { if (E.sel === 'mapa') marcarOutro(); else juntar(); }
      else if (qual === 'nomes') separadas(true);
      else if (qual === 'ficar') separadas(false);
      else if (qual === 'nao') { E.separadas = E.l.map(x => x.n); if (E.tipo === 'nome') separadas(false); else irPara(3); } // (no mesmo endereço, os nomes já são diferentes)
    });
  });

  return { abrir, preparar, palavras, cheio, recolher, bola, pino, _E: () => E, _pedacos: pedacos };
})();
