// =====================================================================
//  v31: A COR DO APP (Padrão do celular, Claro, Escuro ou Azul)
//  Carrega no começo da página, antes de qualquer coisa aparecer, para a tela não piscar na cor errada. As cores de cada jeito estão no
//  cores.css (feito pelo obra/cores.py). A escolha fica neste celular. O Administrador usa este mesmo arquivo, com a escolha dele.
// =====================================================================
const Cor = (() => {
  const raiz = document.documentElement, eu = document.currentScript;
  const CHAVE = (eu && eu.dataset.chave) || 'cor';
  const PC = !!window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches, ONDE = PC ? 'computador' : 'celular';
  const NOMES = { celular: 'Padrão do ' + ONDE, claro: 'Claro', escuro: 'Escuro', azul: 'Azul' };
  const BARRA = { claro: '#1d3a5c', escuro: '#0b0b0c', azul: '#14263c' }; // a barra de cima do celular (a mesma cor do topo do app)
  const escuroNoCelular = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  let semGuardar = ''; // (navegador que não deixa guardar: vale enquanto o app estiver aberto)

  function escolha() {
    let v = semGuardar;
    try { v = localStorage.getItem(CHAVE) || v; } catch (e) { /* sem armazenamento */ }
    return NOMES[v] ? v : 'celular';
  }
  /** A cor que está valendo: claro, escuro ou azul. */
  const atual = () => { const v = escolha(); return v !== 'celular' ? v : escuroNoCelular && escuroNoCelular.matches ? 'escuro' : 'claro'; };
  function aplicar() {
    const c = atual();
    if (c === 'claro') raiz.removeAttribute('data-cor'); else if (raiz.getAttribute('data-cor') !== c) raiz.setAttribute('data-cor', c);
    raiz.style.colorScheme = c === 'claro' ? 'only light' : 'dark'; // (os campos de data, as listas e o fundo antes de a página carregar; "only": o navegador não escurece por conta dele)
    const m = document.querySelector('meta[name="theme-color"]');
    if (m && !raiz.classList.contains('app-teste') && m.content !== BARRA[c]) m.content = BARRA[c];
  }
  function escolher(v) {
    semGuardar = v;
    try { if (v === 'celular') localStorage.removeItem(CHAVE); else localStorage.setItem(CHAVE, v); } catch (e) { /* vale enquanto estiver aberto */ }
    aplicar();
  }
  aplicar();
  if (escuroNoCelular) { if (escuroNoCelular.addEventListener) escuroNoCelular.addEventListener('change', aplicar); else if (escuroNoCelular.addListener) escuroNoCelular.addListener(aplicar); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) aplicar(); }); // o celular pode ter mudado com o app parado
  window.addEventListener('storage', (e) => { if (e.key === CHAVE) aplicar(); });

  // ------------------------------------------------------------------
  //  A folha "Cor do app": quatro telinhas; tocou, trocou na hora
  // ------------------------------------------------------------------
  const TELINHA = { claro: ['#f4f7fa', '#1d3a5c', '#ffffff', '#d5dde5', '#1d3a5c', '#b4c0cc'], azul: ['#0e1a29', '#14263c', '#1b2f47', '#35506d', '#e8eff6', '#7189a1'], escuro: ['#000000', '#1b1b1d', '#1a1a1c', '#3a3a3f', '#f1f1f3', '#7c7c84'] };
  function telinha(c) {
    const [pag, topo, cartao, linha, forte, fraco] = TELINHA[c];
    return `<rect width="80" height="104" fill="${pag}"/><rect width="80" height="20" fill="${topo}"/><rect x="8" y="7.5" width="30" height="5" rx="2.5" fill="#fff" opacity=".9"/>` +
      [27, 53, 79].map(y => `<rect x="7" y="${y}" width="66" height="21" rx="5" fill="${cartao}" stroke="${linha}"/><rect x="13" y="${y + 5.5}" width="30" height="4" rx="2" fill="${forte}"/><rect x="13" y="${y + 12.5}" width="44" height="3.4" rx="1.7" fill="${fraco}"/>`).join('');
  }
  const desenho = (v) => (v === 'celular' ? '<defs><clipPath id="cor-corte"><path d="M80 0V104H0Z"/></clipPath></defs>' + telinha('claro') + '<g clip-path="url(#cor-corte)">' + telinha('escuro') + '</g>' : telinha(v));
  const opcoesHtml = () => Object.keys(NOMES).map(v => `<button type="button" class="cor-op${v === escolha() ? ' on' : ''}" data-cor-op="${v}" aria-pressed="${v === escolha()}"><svg viewBox="0 0 80 104" aria-hidden="true">${desenho(v)}</svg><span>${NOMES[v]}</span></button>`).join('');
  const folhaHtml = () => '<h3>Cor do app</h3><p class="sub cor-sub">Toque em uma para trocar na hora.</p>' +
    `<div class="cor-ops" id="cor-ops">${opcoesHtml()}</div>` +
    `<div class="cor-nota">${PC ? '💻' : '📱'} <b>Padrão do ${ONDE}:</b> se o ${ONDE} estiver no modo escuro, o app fica escuro também. Se mudar, o app muda junto.</div>`;
  /** Liga os toques das quatro telinhas; aoTrocar: para a tela de trás mostrar o nome novo. */
  function ligar(aoTrocar) {
    const el = document.getElementById('cor-ops');
    if (!el) return;
    el.onclick = (e) => {
      const b = e.target.closest('[data-cor-op]');
      if (!b) return;
      escolher(b.dataset.corOp);
      el.innerHTML = opcoesHtml();
      const f = el.querySelector('.on');
      if (f) f.focus({ preventScroll: true });
      if (aoTrocar) aoTrocar();
    };
  }
  return { escolha, atual, escolher, aplicar, nome: () => NOMES[escolha()], folhaHtml, ligar };
})();
