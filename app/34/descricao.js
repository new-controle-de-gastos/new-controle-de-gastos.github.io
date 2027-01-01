// Controle de Gastos em Viagem - v34: a descrição do lançamento é o que foi comprado (a loja aparece embaixo, na lista).
// Quando a nota não diz o produto (só o comprovante do cartão), o servidor descobre o tipo da loja (descAuto: 'loja') ou não acha nada ('nada'),
// e o formulário pergunta "O que você comprou?". Deixou em branco: fica a descrição automática, que acompanha os itens que a pessoa puser.
'use strict';

const Descricao = (() => {
  const $ = (id) => document.getElementById(id);
  const plano = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const mesmo = (a, b) => !!plano(a) && plano(a) === plano(b);
  const daNota = (l) => !!l && (l.origem === 'foto' || l.origem === 'arquivo');
  /** A nota não disse o produto, e ninguém respondeu ainda. */
  const pergunta = (l) => daNota(l) && (l.descAuto === 'loja' || l.descAuto === 'nada') && !(l.itens || []).length;
  /** Na lista: não achou nada sobre a loja, e está para revisar: a pergunta fica no lugar da descrição. */
  const semResposta = (l) => pergunta(l) && l.status === 'revisar' && !String(l.descricao || '').trim();
  const PERGUNTA_LISTA = 'O que foi esta compra?';

  // ------------------------------------------------------------------
  //  A descrição pelos itens (as mesmas regras do servidor: descricaoPelosItens_, em 52_nota)
  // ------------------------------------------------------------------
  const NAO_E_PRODUTO = /\b(couvert|taxa de entrega|entrega|frete|sacolas?|gorjeta|garcom|taxa (de )?servico)\b/;
  const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  /** "Bateria 9V" no meio da frase vira "bateria 9V"; "Coca-Cola 2L" e "Queijo Minas" ficam como estão. */
  const noMeio = (s) => (/^[A-ZÀ-Ý][a-zà-ÿ]+(?: (?:\d\S*|[a-zà-ÿ][a-zà-ÿ0-9]*))*$/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
  function cortar(s, n) {
    const t = String(s || '').replace(/\s+/g, ' ').trim();
    if (t.length <= n) return t;
    const c = t.slice(0, n + 1);
    const i = c.lastIndexOf(' ');
    return (i > n * 0.5 ? c.slice(0, i) : t.slice(0, n)).replace(/[\s,.;:\-–]+$/, '');
  }
  const comQtd = (i, meio) => (Number.isInteger(i.qtd) && i.qtd > 1 && (!i.unidade || i.unidade === 'un') ? i.qtd + ' ' : '') + (meio ? noMeio : maiuscula)(cortar(i.nome, 40));
  /** Um produto: o nome dele. Dois: os dois. Mais: o assunto (se houver) ou os dois primeiros e quantos faltam. */
  function dosItens(itens, assunto = '') {
    const l = (itens || []).filter(i => String(i.nome || '').trim() && !(Number(i.valor) < 0));
    const p = l.filter(i => !i.auto && !NAO_E_PRODUTO.test(plano(i.nome)));
    const x = p.length ? p : l.filter(i => !i.auto);
    if (!x.length) return '';
    if (x.length === 1) return comQtd(x[0]);
    const dois = comQtd(x[0]) + (x.length === 2 ? ' e ' : ', ') + comQtd(x[1], true);
    if (x.length === 2 && dois.length <= 60) return dois;
    return assunto || dois + (x.length > 2 ? ` e mais ${x.length - 2}` : '');
  }

  // ------------------------------------------------------------------
  //  As respostas prontas (as que valem para a loja, o servidor usa sozinho na próxima nota de lá)
  // ------------------------------------------------------------------
  const PRONTAS = {
    alimentacao: ['', 'Lanche', 'Mercado', 'Feira', 'Bebidas'], combustivel: ['Gasolina', 'Etanol', 'Diesel'], hospedagem: ['Diária', 'Hospedagem'],
    transporte: ['Estacionamento', 'Pedágio', 'Passagem', 'Táxi', 'Balsa'], passeios: ['Ingresso', 'Passeio', 'Lembrança'], compras: ['Roupas', 'Remédios', 'Presente', 'Para casa']
  };
  const OUTRAS = ['Presente', 'Cabelo', 'Remédios', 'Conserto'];
  function refeicao(ms) { const d = new Date(ms); const h = d.getHours() + d.getMinutes() / 60; return h >= 3 && h < 10.5 ? 'Café da manhã' : h >= 10.5 && h < 18 ? 'Almoço' : 'Jantar'; }
  const prontas = (categoria, ms) => (PRONTAS[plano(categoria)] || OUTRAS).map(t => t || refeicao(ms));
  /** O que a pessoa escreveu no último lançamento desta loja. */
  async function ultimaResposta(l) {
    const doc = String(l.notaDoc || '').replace(/\D/g, '');
    const r = (await Banco.todos('lancamentos')).filter(x => x.id !== l.id && !x.excluirPendente && x.status === 'confirmado' && !x.descAuto && String(x.descricao || '').trim() &&
      !mesmo(x.descricao, x.estabelecimento) && !mesmo(x.descricao, x.notaNome) &&
      ((doc && String(x.notaDoc || '').replace(/\D/g, '') === doc) || mesmo(x.notaNome, l.notaNome) || mesmo(x.estabelecimento, l.estabelecimento)))
      .sort((a, b) => (b.dataHora || 0) - (a.dataHora || 0));
    return r.length ? String(r[0].descricao).trim() : '';
  }

  // ------------------------------------------------------------------
  //  No formulário
  // ------------------------------------------------------------------
  let F = null; // com a pergunta aberta: { l, padrao, ultima }
  let op = { itens: () => [], aoMudar: () => {} };
  const PADRAO_CAMPO = 'Ex.: Almoço no restaurante';
  /** O que fica se a pessoa não responder: os itens que ela pôs, ou a descrição automática. */
  function semEscrever() { return F ? dosItens(op.itens(), F.padrao) || F.padrao : ''; }
  /** O texto do campo (vazio, com a pergunta aberta = a descrição automática). */
  function valor() { return $('f-desc').value.trim() || semEscrever(); }
  /** Foi a pessoa que escreveu o que está no campo? */
  function escreveu() { return !F || !!$('f-desc').value.trim(); }
  const aberta = () => !!F;

  function desenhar() {
    if (!F) return;
    const E = window.App.esc;
    const fica = semEscrever();
    const cartao = typeof Cartoes !== 'undefined' && Cartoes.ehCartao($('f-meio').value);
    const nada = !F.padrao;
    $('f-perg-s').innerHTML = (nada ? 'Não achei nada sobre esta loja. Toque numa resposta, escreva ou fale.' : (cartao ? 'Este é só o comprovante do cartão: não diz o produto.' : 'Esta nota não diz o produto.') + ' Escreva ou fale.') +
      (fica ? ` Se deixar em branco, fica <b>“${E(fica)}”</b>.` : '');
    const atual = $('f-desc').value.trim();
    const lista = (nada ? prontas($('f-cat').value, Hora.de(F.l)) : []).map(t => ({ t, rotulo: t }));
    if (F.ultima && F.ultima.length <= 60 && !mesmo(F.ultima, fica) && !lista.some(x => mesmo(x.t, F.ultima))) lista.unshift({ t: F.ultima, rotulo: 'Da última vez: ' + F.ultima });
    $('f-perg-r').innerHTML = lista.map(x => `<button type="button" class="chip${mesmo(x.t, atual) ? ' on' : ''}" data-resposta="${E(x.t)}" aria-pressed="${mesmo(x.t, atual)}">${E(x.rotulo)}</button>`).join('');
    $('f-perg-r').classList.toggle('oculto', !lista.length);
  }
  /**
   * Põe o campo Descrição no lugar (normal) ou vira a pergunta, em cima. original: a descrição automática, quando l.descricao já é o que a pessoa
   * escreveu (um rascunho recuperado).
   */
  function montar(l, novo, original) {
    const perg = !novo && pergunta(l);
    const cx = $('f-desc-caixa');
    F = perg ? { l, padrao: String(original !== undefined ? original : l.descricao || '').trim(), ultima: '' } : null;
    cx.classList.toggle('perg', perg);
    $('f-desc-rot').classList.toggle('oculto', perg);
    ['f-perg', 'f-desc-mic'].forEach(id => $(id).classList.toggle('oculto', !perg));
    $('f-desc-estado').classList.add('oculto');
    if (perg) $('f-data-rot').before(cx); else $('f-data-caixa').after(cx);
    $('f-desc').value = perg && mesmo(l.descricao, F.padrao) ? '' : l.descricao || '';
    $('f-desc').placeholder = perg ? (F.padrao ? 'Ex.: pasta térmica e bateria 9V' : 'Ex.: queijo e verduras') : PADRAO_CAMPO;
    if (!perg) return;
    desenhar();
    const f = F;
    ultimaResposta(l).then((t) => { if (F === f && t) { f.ultima = t; desenhar(); } }).catch(() => { /* sem a última resposta */ });
  }

  /** o: { itens(): os itens do formulário, aoMudar(): a pessoa mudou a resposta } */
  function ligar(o) {
    op = Object.assign(op, o);
    $('f-perg-r').addEventListener('click', (e) => {
      const b = e.target.closest('[data-resposta]');
      if (!b || !F) return;
      if (Fala.ocupada()) Fala.cancelar();
      const c = $('f-desc');
      c.value = mesmo(c.value, b.dataset.resposta) ? '' : b.dataset.resposta; // (tocar de novo desmarca)
      c.dispatchEvent(new Event('input', { bubbles: true }));
    });
    $('f-desc').addEventListener('input', desenhar);
    $('f-desc').addEventListener('pointerdown', () => { if (Fala.ocupada()) Fala.parar(); }); // vai digitar: para de ouvir
    $('f-desc-mic').onclick = () => {
      if (Fala.ocupada()) { Fala.parar(); return; }
      Fala.comecar({ campo: $('f-desc'), botao: $('f-desc-mic'), caixa: $('f-desc-caixa'), estado: $('f-desc-estado'), aoMudar: () => { desenhar(); op.aoMudar(); } });
    };
    ['f-cat', 'f-meio'].forEach(id => $(id).addEventListener('change', desenhar));
  }
  return { pergunta, semResposta, daNota, mesmo, dosItens, montar, valor, escreveu, aberta, desenhar, ligar, PERGUNTA_LISTA, _prontas: prontas };
})();
