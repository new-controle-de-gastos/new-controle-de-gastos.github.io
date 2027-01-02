// =====================================================================
//  v31: CARTÕES E A FATURA
//  O lançamento continua guardando "banco" (o nome do cartão) e "titular" (de quem é). O cartão cadastrado diz o resto: o tipo, o dia que fecha,
//  o dia que vence, os 4 últimos números e a cor. Ele é achado pelo nome (ou por um apelido: os outros jeitos que a pessoa já escreveu, como "xp" e
//  "Xp") e pelo titular. Ficam neste celular e no servidor, como as contas fixas.
//  No formulário, a pergunta começa SEMPRE por "De quem é o cartão?"; se o cartão não existe, cadastra ali mesmo.
// =====================================================================
const Cartoes = (() => {
  const App = () => window.App;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => App().esc(s);
  const brl = (v) => App().brl(Math.round((Number(v) || 0) * 100) / 100);
  const TELAS = ['cartoes', 'cartao'];
  const CORES = ['preto', 'prata', 'roxo', 'laranja', 'azul', 'verde', 'verm']; // v32: prata
  const CORES_AUTO = CORES.filter(c => c !== 'prata').concat('prata'); // a ordem em que o app escolhe sozinho (a prata só depois das outras)
  const NOME_COR = { preto: 'preto', prata: 'prata', roxo: 'roxo', laranja: 'laranja', azul: 'azul', verde: 'verde', verm: 'vermelho' };
  const TIPOS = [['credito', 'Crédito'], ['debito', 'Débito'], ['vale', 'Vale']];
  const NOME_TIPO = { credito: 'crédito', debito: 'débito', vale: 'vale' };
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const ICONES = { 'Alimentação': '🍽️', 'Combustível': '⛽', 'Hospedagem': '🏨', 'Transporte': '🚌', 'Passeios': '🎡', 'Compras': '🛍️', 'Outros': '📌' };
  const VALES = /^(caju|ticket|alelo|sodexo|pluxee|vr|va|flash|swile|ben|greencard|vegas|up|valerefeicao|valealimentacao|vale)/;
  let guardados = null;

  // ------------------------------------------------------------------
  //  Os nomes
  // ------------------------------------------------------------------
  const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  /** "Nu Croma", "NuCroma" e "nucroma" são o mesmo nome. */
  const chave = (s) => semAcento(s).replace(/[^a-z0-9]+/g, '');
  const partes = (s) => semAcento(s).split(/[^a-z0-9]+/).filter(Boolean);
  /** "João", "JOÃO" e "João da Silva" são a mesma pessoa: o nome mais curto está inteiro no mais comprido, começando igual. */
  function mesmaPessoa(a, b) {
    let x = partes(a), y = partes(b);
    if (!x.length || !y.length) return false;
    if (x.length > y.length) [x, y] = [y, x];
    return x[0] === y[0] && x.every(w => y.includes(w));
  }
  const ehCartao = (meio) => /credito|debito|cartao|vale|refeicao|alimentacao|voucher/.test(semAcento(meio));
  const ehDebito = (meio) => /debito/.test(semAcento(meio));
  const ehCredito = (meio) => ehCartao(meio) && !ehDebito(meio);
  const formaDe = (meio) => (ehDebito(meio) ? 'debito' : /vale|refeicao|alimentacao|voucher/.test(semAcento(meio)) ? 'vale' : 'credito');
  const primeiro = (n) => String(n || '').trim().split(/\s+/)[0] || '';
  /** "maria" e "MARIA" -> "Maria" (o que já está bem escrito fica como está). */
  function bonito(n) {
    const t = String(n || '').replace(/\s+/g, ' ').trim();
    return t && (t === t.toLowerCase() || (t === t.toUpperCase() && t.length > 3)) ? t.toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()) : t;
  }
  function novoCodigo() { return 'ct' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  // ------------------------------------------------------------------
  //  Guardar
  // ------------------------------------------------------------------
  async function carregar() {
    if (!guardados) guardados = ((await Banco.lerConfig('cartoes', [])) || []).filter(x => x && x.id);
    return guardados;
  }
  async function gravar(lista) { guardados = lista; await Banco.gravarConfig('cartoes', lista); }
  async function ativos() {
    return (await carregar()).filter(x => !x.excluido).sort((a, b) => String(a.titular).localeCompare(b.titular) || String(a.nome).localeCompare(b.nome));
  }
  async function salvarVarios(lista) {
    const l = (await carregar()).slice(), agora = Date.now();
    lista.forEach((c) => {
      const novo = Object.assign({}, c, { alteradoEm: agora, sync: 'pendente' }), i = l.findIndex(x => x.id === c.id);
      if (i >= 0) l[i] = novo; else l.push(novo);
    });
    await gravar(l);
    App().agendarSync(800);
  }
  const salvarUm = (c) => salvarVarios([c]);
  function invalidar() { guardados = null; }

  /** O cartão de um gasto ({ meio, banco, titular }), ou null. Sem titular, só se não houver dúvida. */
  function achar(g, lista) {
    const b = chave(g.banco);
    if (!b) return null;
    const l = lista.filter(c => (chave(c.nome) === b || (c.apelidos || []).some(a => chave(a) === b)) && (!String(g.titular || '').trim() || mesmaPessoa(c.titular, g.titular)));
    return l.length === 1 ? l[0] : l.find(c => semAcento(c.titular) === semAcento(g.titular)) || null;
  }
  /** Para os relatórios: o nome certo do cartão e do titular ("xp" e "Xp" saem como "XP"). */
  async function nomesCertos() {
    const lista = await ativos();
    return (banco, titular, meio) => {
      const c = lista.length && ehCartao(meio) ? achar({ banco, titular }, lista) : null;
      return c ? { banco: c.nome, titular: c.titular } : { banco: banco || '', titular: titular || '' };
    };
  }

  // ------------------------------------------------------------------
  //  O que foi gasto em cada cartão (lançamentos e gastos dos veículos que a pessoa lançou)
  // ------------------------------------------------------------------
  const diaDe = (ms) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  async function gastos() {
    const lista = await ativos(), l = [];
    if (!lista.length) return { lista, itens: l };
    (await Banco.todos('lancamentos')).forEach((x) => {
      if (x.excluirPendente || x.valorTotal == null || !ehCartao(x.meioPagamento)) return;
      const c = achar({ banco: x.banco, titular: x.titular }, lista);
      if (c) l.push({ c: c.id, dia: diaDe(Hora.de(x)), quando: Hora.de(x), valor: Number(x.valorTotal), credito: ehCredito(x.meioPagamento), forma: formaDe(x.meioPagamento), nome: x.descricao || x.estabelecimento || 'Lançamento', loja: x.descricao && x.estabelecimento && chave(x.descricao) !== chave(x.estabelecimento) ? x.estabelecimento : '', icone: ICONES[x.categoria] || '📌', alvo: { tipo: 'lanc', id: x.id } });
    });
    const veic = {};
    (await Banco.todos('veiculos')).forEach((v) => { veic[v.id] = v.modelo || ''; });
    (await Banco.todos('registros')).forEach((r) => {
      if (r.excluirPendente || r.meu === false || r.valor == null || !r.data || !ehCartao(r.formaPagamento)) return;
      const c = achar({ banco: r.banco, titular: r.titular }, lista);
      if (!c) return;
      const [a, m, d] = r.data.split('-').map(Number), nome = Veiculos.nomeDoTipo ? Veiculos.nomeDoTipo(r) : 'Gasto do veículo';
      l.push({ c: c.id, dia: new Date(a, m - 1, d), quando: new Date(a, m - 1, d, 12).getTime(), valor: Number(r.valor), credito: ehCredito(r.formaPagamento), forma: formaDe(r.formaPagamento), nome: nome + (veic[r.veiculoId] ? ' (' + veic[r.veiculoId] + ')' : ''), icone: r.tipo === 'abastecimento' ? '⛽' : '🚗', alvo: { tipo: 'reg', id: r.id, veiculoId: r.veiculoId } });
    });
    l.sort((a, b) => b.quando - a.quando);
    return { lista, itens: l };
  }

  /**
   * v33: quanto cada cartão é usado: é a ordem em que os cartões e as pessoas aparecem (o mais usado na frente; o recém-cadastrado no fim).
   * cartoes(lista, meio): primeiro conta o uso naquela forma de pagamento (no débito, o cartão que ela mais usa no débito); meio null = ainda não se sabe.
   */
  function contarUsos(itens) {
    const m = {}, zero = { n: 0, quando: 0 };
    itens.forEach((x) => { const u = m[x.c] || (m[x.c] = { n: 0, quando: 0 }); u.n++; u[x.forma] = (u[x.forma] || 0) + 1; u.quando = Math.max(u.quando, x.quando); });
    const u = (c) => m[c.id] || zero;
    return {
      itens: itens.length,
      cartoes(lista, meio = null) {
        const k = meio === null ? 'n' : formaDe(meio);
        return lista.slice().sort((a, b) => (u(b)[k] || 0) - (u(a)[k] || 0) || u(b).n - u(a).n || u(b).quando - u(a).quando || (a.criadoEm || 0) - (b.criadoEm || 0) || String(a.nome).localeCompare(b.nome));
      },
      pessoa(nome, lista) {
        const l = lista.filter(c => mesmaPessoa(c.titular, nome));
        return { n: l.reduce((s, c) => s + u(c).n, 0), quando: Math.max(0, ...l.map(c => u(c).quando)), desde: Math.min(...l.map(c => c.criadoEm || 0)) };
      }
    };
  }

  // ------------------------------------------------------------------
  //  A fatura: do dia seguinte ao fechamento de um mês até o fechamento do outro. O nome é o do mês em que ela vence.
  //  Sem o dia que fecha (ou no débito e no vale), é o gasto do mês.
  // ------------------------------------------------------------------
  const noDia = (a, m, d) => new Date(a, m, Math.min(d, new Date(a, m + 1, 0).getDate())); // (dia 31 em fevereiro vira o último dia)
  const temFatura = (c) => c.tipo === 'credito' && !!c.fecha;
  /** k = 0: a de agora; -1: a anterior... */
  function periodo(c, k = 0, hoje = new Date()) {
    const h = diaDe(hoje.getTime());
    if (!temFatura(c)) {
      const de = new Date(h.getFullYear(), h.getMonth() + k, 1);
      return { fatura: false, de, ate: new Date(de.getFullYear(), de.getMonth() + 1, 0), mes: de.getMonth(), ano: de.getFullYear() };
    }
    const m = h.getMonth() + (h > noDia(h.getFullYear(), h.getMonth(), c.fecha) ? 1 : 0) + k;
    const ate = noDia(h.getFullYear(), m, c.fecha), antes = noDia(h.getFullYear(), m - 1, c.fecha);
    const vence = c.vence ? noDia(ate.getFullYear(), ate.getMonth() + (c.vence > c.fecha ? 0 : 1), c.vence) : null, r = vence || ate;
    return { fatura: true, de: new Date(antes.getFullYear(), antes.getMonth(), antes.getDate() + 1), ate, vence, mes: r.getMonth(), ano: r.getFullYear(), faltam: Math.round((ate - h) / 864e5) };
  }
  function daFatura(c, p, itens) {
    const l = itens.filter(x => x.c === c.id && x.dia >= p.de && x.dia <= p.ate && (!p.fatura || x.credito));
    return { itens: l, total: Math.round(l.reduce((s, x) => s + x.valor, 0) * 100) / 100 };
  }
  const dm = (d) => String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
  const fechaEm = (n) => (n <= 0 ? 'fecha hoje' : n === 1 ? 'fecha amanhã' : `fecha em ${n} dias`);

  // ------------------------------------------------------------------
  //  Pedaços de tela
  // ------------------------------------------------------------------
  const mini = (c) => `<span class="ct-mini ct-${esc(c && c.cor) || 'azul'}" aria-hidden="true"></span>`;
  const bolinha = (n) => `<i aria-hidden="true">${esc((primeiro(n)[0] || '?').toUpperCase())}</i>`;
  /** O nome de quem usa o app, do jeito que está nos cartões dela. */
  function meuNome(lista, eu) { const minha = lista.find(c => mesmaPessoa(c.titular, eu)); return minha ? minha.titular : bonito(primeiro(eu)); }
  /** As pessoas que têm cartão, da que mais usa para a que menos usa (v33; no empate, quem usa o app primeiro); atual: a do lançamento que está aberto. */
  function pessoas(lista, eu, atual, usos) {
    const r = [], por = (n) => { if (n && !r.some(x => mesmaPessoa(x, n))) r.push(n); };
    por(meuNome(lista, eu));
    lista.forEach(c => por(c.titular));
    const u = new Map(r.map(n => [n, usos.pessoa(n, lista)]));
    r.sort((a, b) => u.get(b).n - u.get(a).n || mesmaPessoa(b, eu) - mesmaPessoa(a, eu) || u.get(b).quando - u.get(a).quando || u.get(a).desde - u.get(b).desde || a.localeCompare(b));
    por(bonito(atual));
    return r;
  }
  /** v33: os nomes e os cartões ficam numa linha só, que anda para o lado: ao desenhar de novo ela fica onde estava, e o escolhido aparece inteiro. */
  function acertarLinha(linha, x) {
    if (!linha) return;
    const ir = () => {
      linha.scrollLeft = x;
      const s = linha.querySelector('.sel');
      if (!s) return;
      const l = linha.getBoundingClientRect(), b = s.getBoundingClientRect(), folga = 14;
      if (b.right > l.right - folga) linha.scrollLeft += Math.min(b.right - l.right + folga, b.left - l.left - folga); // (um nome comprido demais: vale o começo)
      else if (b.left < l.left + folga) linha.scrollLeft -= l.left + folga - b.left;
    };
    if (linha.clientWidth) { ir(); return; }
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(() => { if (linha.clientWidth) { obs.disconnect(); ir(); } }); // a tela ainda vai aparecer
    obs.observe(linha);
  }

  /**
   * A caixa "De quem é o cartão?" dentro de um formulário. el: onde ela fica; ler/gravar: o banco e o titular que o formulário guarda; meio: a forma de
   * pagamento escolhida (na tela da foto ainda não se sabe). Devolve { ver } (desenha de novo; true se a caixa está à mostra).
   */
  function caixa(el, { ler, gravar: guardar, meio, opcional = false, aoMudar = null }) {
    let usos = null;
    const dono = async () => { const p = await Perfil.obter(); return (p && p.nome) || ''; };
    async function lerUsos() { try { usos = contarUsos((await gastos()).itens); } catch (e) { usos = contarUsos([]); } } // (sem a ordem de uso)
    let minha = 0;
    async function ver({ recarregar = false } = {}) {
      const vez = ++minha, m = meio();
      if (m !== null && !ehCartao(m)) { el.classList.add('oculto'); el.innerHTML = ''; return false; }
      el.classList.remove('oculto');
      if (recarregar || !usos || !usos.itens) await lerUsos();
      const lista = await ativos(), eu = await dono(), v = ler();
      if (vez !== minha) return true;
      const atual = String(v.titular || '').trim(), quem = pessoas(lista, eu, atual, usos), c = achar(v, lista);
      let sel = atual ? quem.find(x => mesmaPessoa(x, atual)) || '' : c ? c.titular : '';
      if (!sel && quem.length === 1 && lista.length && !v.banco) sel = quem[0]; // só uma pessoa: os cartões dela já aparecem
      let h = `<h5>${opcional ? 'Pagou com qual cartão? <small>opcional</small>' : 'De quem é o cartão?'}</h5><div class="ct-pess">` +
        quem.map(n => `<button type="button" class="ct-p${n === sel ? ' sel' : ''}" data-quem="${esc(n)}" aria-pressed="${n === sel}">${bolinha(n)}${esc(n)}</button>`).join('') +
        '<button type="button" class="ct-p mais" data-outra="1" aria-label="Outra pessoa">+ Outra</button></div>';
      if (sel) {
        const dela = usos.cartoes(lista.filter(x => mesmaPessoa(x.titular, sel)), m);
        const solto = v.banco && !c;
        h += `<h5 class="dois">${dela.length || solto ? `Qual cartão ${de(sel)}?` : `Nenhum cartão ${de(sel)} ainda`}</h5><div class="ct-cc" data-de="${esc(sel)}">` +
          dela.map(x => `<button type="button" class="ct-c${c && x.id === c.id ? ' sel' : ''}" data-cartao="${esc(x.id)}" aria-pressed="${!!c && x.id === c.id}">${mini(x)}<b>${esc(x.nome)}</b><small>${x.final ? 'final ' + esc(x.final) : NOME_TIPO[x.tipo]}</small></button>`).join('') +
          (solto ? `<button type="button" class="ct-c sel solto" data-solto="1"><span class="ct-mini ct-solto" aria-hidden="true"></span><b>${esc(v.banco)}</b><small>cadastrar</small></button>` : '') +
          '<button type="button" class="ct-c novo" data-novo="1"><span aria-hidden="true">+</span>Novo cartão</button></div>';
      }
      if (opcional) h += '<small class="ct-dica">✨ Se o final do cartão sair na nota, a IA escolhe sozinha.</small>';
      const p0 = el.querySelector('.ct-pess'), c0 = el.querySelector('.ct-cc'), xp = p0 ? p0.scrollLeft : 0, xc = c0 && c0.dataset.de === sel ? c0.scrollLeft : 0;
      el.innerHTML = h;
      acertarLinha(el.querySelector('.ct-pess'), xp);
      acertarLinha(el.querySelector('.ct-cc'), xc);
      return true;
    }
    function mudar(banco, titular) { guardar({ banco, titular }); if (aoMudar) aoMudar(); ver(); }
    async function cadastrar(d) {
      const tipo = ehDebito(meio()) ? 'debito' : 'credito';
      const c = await abrirCadastro(Object.assign({ tipo }, d), { usar: opcional ? 'Salvar e usar nesta nota' : 'Salvar e usar neste gasto' });
      if (c) mudar(c.nome, c.titular); else ver();
    }
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      e.preventDefault();
      const v = ler();
      if (b.dataset.outra) { cadastrar({ titular: '' }); return; }
      if (b.dataset.quem) {
        const lista = await ativos(), c = achar(v, lista), dela = lista.filter(x => mesmaPessoa(x.titular, b.dataset.quem));
        if (c && mesmaPessoa(c.titular, b.dataset.quem) && v.titular) return; // já é dela
        mudar(dela.length === 1 ? dela[0].nome : c || !v.banco || lista.length ? '' : v.banco, b.dataset.quem);
        return;
      }
      if (b.dataset.cartao) {
        const c = (await ativos()).find(x => x.id === b.dataset.cartao);
        if (c) mudar(b.classList.contains('sel') ? '' : c.nome, c.titular); // tocar de novo tira
        return;
      }
      const sel = el.querySelector('.ct-p.sel');
      if (b.dataset.novo) cadastrar({ titular: sel ? sel.dataset.quem : '' });
      if (b.dataset.solto) cadastrar({ titular: sel ? sel.dataset.quem : '', nome: v.banco });
    });
    return { ver };
  }
  /** "do João", "da Ana": pelo fim do primeiro nome (na dúvida, "de"). */
  function de(n) {
    const p = primeiro(n), s = semAcento(p);
    if (/^(luca|juca|joshua|noa|garcia|costa|sousa|souza)$/.test(s)) return 'do ' + p;
    return (/a$/.test(s) ? 'da ' : /(o|or|os|el|ul|an|on|im|ur|ir|er|ar)$/.test(s) ? 'do ' : 'de ') + p;
  }

  // ------------------------------------------------------------------
  //  "Novo cartão" e "Editar cartão" (uma folha por cima da tela, sem sair do gasto)
  // ------------------------------------------------------------------
  /** Devolve o cartão salvo, ou null (fechou ou excluiu). */
  function abrirCadastro(dados, { usar = 'Salvar' } = {}) {
    return new Promise(async (ok) => {
      const lista = await ativos(), p = await Perfil.obter(), editando = !!dados.id, eu = (p && p.nome) || '';
      const usadas = lista.map(c => c.cor);
      const c = Object.assign({ id: novoCodigo(), titular: '', nome: '', tipo: 'credito', fecha: null, vence: null, final: '', apelidos: [], criadoEm: Date.now(), cor: CORES_AUTO.find(x => !usadas.includes(x)) || CORES_AUTO[lista.length % CORES_AUTO.length] }, dados);
      let quem = c.titular, tipo = c.tipo, cor = c.cor, outra = !quem, pronto = false;
      const fim = (r) => { if (!pronto) { pronto = true; ok(r); } };
      const gente = pessoas(lista, eu, quem, contarUsos((await gastos()).itens));
      const numero = (id, rotulo, v, max) => `<div><label for="${id}">${rotulo}</label><input id="${id}" inputmode="numeric" autocomplete="off" maxlength="${max}" placeholder="opcional" value="${v || ''}"><small class="ct-erro" id="${id}-erro" role="alert"></small></div>`;
      App().abrirDialogo('<div class="fundo-dialogo folha-fundo"><div class="dialogo g-folha ct-folha" role="dialog" aria-label="' + (editando ? 'Editar cartão' : 'Novo cartão') + '"><div class="puxador" aria-hidden="true"></div>' +
        `<h3>${editando ? 'Editar cartão' : 'Novo cartão'}</h3><p class="sub">Só o nome já basta. O resto é opcional.</p>` +
        '<label id="ct-l-quem">De quem é</label><div class="ct-pess" id="ct-quem" role="group" aria-labelledby="ct-l-quem"></div>' +
        '<input id="ct-outra" class="oculto" maxlength="60" autocomplete="off" autocapitalize="words" placeholder="Nome da pessoa" aria-label="Nome da pessoa">' +
        `<label for="ct-nome">Nome do cartão</label><input id="ct-nome" maxlength="40" autocomplete="off" autocapitalize="words" placeholder="Ex.: Nubank" value="${esc(c.nome)}">` +
        '<label id="ct-l-tipo">Tipo</label><div class="ct-seg" id="ct-tipo" role="group" aria-labelledby="ct-l-tipo">' + TIPOS.map(([k, n]) => `<button type="button" data-tipo="${k}">${n}</button>`).join('') + '</div>' +
        '<div class="ct-tres" id="ct-tres">' + numero('ct-fecha', 'Fecha dia:', c.fecha, 2) + numero('ct-vence', 'Vence dia:', c.vence, 2) + numero('ct-final', '4 últimos nº:', esc(c.final), 4) + '</div>' +
        '<small class="dica" id="ct-dica"></small>' +
        '<label id="ct-l-cor">Cor</label><div class="ct-cores" id="ct-cor" role="group" aria-labelledby="ct-l-cor">' + CORES.map(k => `<button type="button" class="ct-${k}" data-cor="${k}" aria-label="${NOME_COR[k]}"></button>`).join('') + '</div>' +
        '<label>Como vai ficar</label><div id="ct-amostra"></div>' + // v32
        '<p class="erro" id="ct-erro"></p>' +
        `<div class="ct-botoes"><button class="botao primario grande" type="button" id="ct-salvar">${esc(usar)}</button>` +
        (editando ? '<button class="botao perigo" type="button" id="ct-excluir">Excluir este cartão</button>' : '') +
        '<button class="botao ct-leve" type="button" id="ct-cancelar">Cancelar</button></div></div></div>', () => fim(null));
      /** v32: o cartão inteiro, do jeito que está sendo preenchido. */
      const amostra = () => {
        const nome = $('ct-nome').value.replace(/\s+/g, ' ').trim() || 'Nome do cartão', final = $('ct-final').value, dono = outra ? bonito($('ct-outra').value) || 'Nome da pessoa' : quem;
        $('ct-amostra').innerHTML = `<div class="ct-grande ct-${cor}" role="img" aria-label="${esc(`${nome}, ${NOME_TIPO[tipo]}, ${NOME_COR[cor]}`)}"><i aria-hidden="true"></i><b>${esc(nome)}</b><em>${NOME_TIPO[tipo]}</em>` +
          `<span>${final.length === 4 ? '•••• ' + esc(final) : '••••'}</span><small>${esc(dono || '')}</small></div>`;
      };
      const pintar = () => {
        const x = $('ct-quem').scrollLeft;
        $('ct-quem').innerHTML = gente.map(n => `<button type="button" class="ct-p${!outra && quem && mesmaPessoa(n, quem) ? ' sel' : ''}" data-quem="${esc(n)}">${bolinha(n)}${esc(n)}</button>`).join('') + `<button type="button" class="ct-p mais${outra ? ' sel' : ''}" data-outra="1" aria-label="Outra pessoa">+ Outra</button>`;
        acertarLinha($('ct-quem'), x);
        $('ct-outra').classList.toggle('oculto', !outra);
        [...$('ct-tipo').children].forEach((b) => { b.classList.toggle('on', b.dataset.tipo === tipo); b.setAttribute('aria-pressed', b.dataset.tipo === tipo); });
        [...$('ct-cor').children].forEach((b) => { b.classList.toggle('on', b.dataset.cor === cor); b.setAttribute('aria-pressed', b.dataset.cor === cor); });
        $('ct-tres').classList.toggle('um', tipo !== 'credito'); // o débito e o vale não têm fatura
        $('ct-dica').textContent = tipo === 'credito' ? 'Com o dia que fecha, o app monta a fatura; sem ele, mostra o gasto do mês. Com os 4 últimos números, a IA pode reconhecer o cartão na nota.'
          : 'Com os 4 últimos números, a IA pode reconhecer o cartão na nota.';
        amostra();
      };
      pintar();
      ['ct-nome', 'ct-outra'].forEach(id => $(id).addEventListener('input', amostra));
      // só número; o dia de 1 a 31; e o final, ou os 4 números ou nenhum
      const CAMPOS = [['ct-fecha', 2], ['ct-vence', 2], ['ct-final', 4]];
      const erroDe = (id) => {
        const v = $(id).value;
        if (!v || (tipo !== 'credito' && id !== 'ct-final')) return '';
        if (id === 'ct-final') return v.length === 4 ? '' : v.length === 3 ? 'Faltou 1 número: são 4' : `Faltaram ${4 - v.length} números: são 4`;
        return Number(v) >= 1 && Number(v) <= 31 ? '' : 'O dia vai de 1 a 31';
      };
      const mostrarErro = (id) => { const t = erroDe(id); $(id + '-erro').textContent = t; $(id).classList.toggle('com-erro', !!t); return t; };
      const travar = () => { $('ct-salvar').disabled = CAMPOS.some(([id]) => $(id).classList.contains('com-erro')); };
      CAMPOS.forEach(([id, max]) => {
        const el = $(id);
        el.addEventListener('input', () => {
          const limpo = el.value.replace(/\D/g, '').slice(0, max);
          if (limpo !== el.value) el.value = limpo;
          if (el.classList.contains('com-erro') || Number(limpo) > 31 && id !== 'ct-final') mostrarErro(id);
          travar();
          if (id === 'ct-final') amostra();
        });
        el.addEventListener('blur', () => { if (!$(id)) return; mostrarErro(id); travar(); });
      });
      $('ct-quem').onclick = (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.outra) { outra = true; pintar(); $('ct-outra').focus(); } else { outra = false; quem = b.dataset.quem; pintar(); }
      };
      $('ct-tipo').onclick = (e) => { const b = e.target.closest('button'); if (b) { tipo = b.dataset.tipo; pintar(); CAMPOS.forEach(([id]) => { if ($(id).value) mostrarErro(id); }); travar(); } };
      $('ct-cor').onclick = (e) => { const b = e.target.closest('button'); if (b) { cor = b.dataset.cor; pintar(); } };
      $('ct-cancelar').onclick = () => { App().fecharDialogo(); fim(null); };
      if (editando) {
        $('ct-excluir').onclick = async () => {
          App().fecharDialogo({ passar: true });
          if (await App().confirmar(`Excluir o cartão ${c.nome} ${de(c.titular)}? Os gastos já lançados continuam como estão.`, 'Excluir', 'Cancelar', { perigo: true })) { await salvarUm(Object.assign({}, c, { excluido: true })); App().toast('Cartão excluído.'); fim({ excluido: true }); } else fim(null);
        };
      }
      $('ct-salvar').onclick = async () => {
        const nome = $('ct-nome').value.replace(/\s+/g, ' ').trim(), t = (outra ? bonito($('ct-outra').value) : quem || '').trim();
        const erro = (m, id) => { $('ct-erro').textContent = m; if (id) $(id).focus(); };
        if (!t) { erro('Diga de quem é o cartão.', outra ? 'ct-outra' : ''); return; }
        if (!nome) { erro('Digite o nome do cartão.', 'ct-nome'); return; }
        const ruim = CAMPOS.map(([id]) => id).filter(id => mostrarErro(id));
        travar();
        if (ruim.length) { $(ruim[0]).focus(); return; }
        const conhecida = gente.find(x => mesmaPessoa(x, t)) || t; // "João da Silva" é o João que já tem cartão aqui
        const igual = (await ativos()).find(x => x.id !== c.id && mesmaPessoa(x.titular, conhecida) && (chave(x.nome) === chave(nome) || (x.apelidos || []).some(a => chave(a) === chave(nome))));
        if (igual) { erro(`Já existe o cartão ${igual.nome} ${de(igual.titular)}.`, 'ct-nome'); return; }
        const credito = tipo === 'credito', dia = (id) => (credito && $(id).value ? Number($(id).value) : null);
        const apelidos = [...new Set((c.apelidos || []).concat(dados.nome && dados.nome !== nome ? [dados.nome] : []))].filter(a => a !== nome).slice(-12);
        const pronto2 = Object.assign({}, c, { titular: conhecida, nome, tipo, cor, fecha: dia('ct-fecha'), vence: dia('ct-vence'), final: $('ct-final').value, apelidos });
        App().fecharDialogo();
        await salvarUm(pronto2);
        App().toast(editando ? 'Cartão alterado.' : 'Cartão cadastrado.');
        fim(pronto2);
      };
      if (outra) setTimeout(() => { const f = $('ct-outra'); if (f) f.focus(); }, 120);
      else if (!editando && !c.nome) setTimeout(() => { const f = $('ct-nome'); if (f) f.focus(); }, 120);
    });
  }

  // ------------------------------------------------------------------
  //  A primeira vez: os cartões que já aparecem nos lançamentos, com os nomes repetidos juntos
  // ------------------------------------------------------------------
  async function achados() {
    const p = await Perfil.obter(), eu = (p && p.nome) || '', lista = await ativos(), m = [];
    const gastosDeCartao = (await Banco.todos('lancamentos')).filter(l => !l.excluirPendente && String(l.banco || '').trim() && ehCartao(l.meioPagamento));
    // primeiro os que dizem de quem é; os outros entram depois, no único dono daquele cartão (ou em quem usa o app)
    gastosDeCartao.sort((a, b) => (String(b.titular || '').trim() ? 1 : 0) - (String(a.titular || '').trim() ? 1 : 0)).forEach((l) => {
      const b = chave(l.banco), t = String(l.titular || '').trim();
      if (!b) return;
      let g = t ? m.find(x => x.b === b && mesmaPessoa(x.quem, t)) : null;
      if (!t) { const s = m.filter(x => x.b === b); g = s.length === 1 ? s[0] : s.find(x => mesmaPessoa(x.quem, eu)); }
      if (!g) { g = { b, quem: t || primeiro(eu), nomes: {}, n: 0, deb: 0 }; m.push(g); }
      if (t && (partes(t).length < partes(g.quem).length || (partes(t).length === partes(g.quem).length && bonito(t) === t && bonito(g.quem) !== g.quem))) g.quem = t; // fica o nome mais curto ("João")
      const nome = String(l.banco).replace(/\s+/g, ' ').trim();
      g.nomes[nome] = (g.nomes[nome] || 0) + 1; g.n++;
      if (ehDebito(l.meioPagamento)) g.deb++;
    });
    const maiusculas = (s) => (s === s.toUpperCase() && s.length > 4 ? 0.5 : (s.match(/[A-ZÀ-Ý]/g) || []).length); // "XP" ganha de "Xp"; "Nubank" ganha de "NUBANK"
    return m.filter(g => !achar({ banco: Object.keys(g.nomes)[0], titular: g.quem }, lista)).sort((a, b) => b.n - a.n).slice(0, 20).map((g, i) => {
      const jeitos = Object.keys(g.nomes).sort((a, b) => maiusculas(b) - maiusculas(a) || g.nomes[b] - g.nomes[a]), nome = /[A-ZÀ-Ý]/.test(jeitos[0]) ? jeitos[0] : bonito(jeitos[0]);
      return { n: g.n, jeitos, c: { id: novoCodigo() + i, titular: bonito(g.quem), nome, tipo: VALES.test(g.b) ? 'vale' : g.deb > g.n / 2 ? 'debito' : 'credito', fecha: null, vence: null, final: '', cor: CORES_AUTO[(lista.length + i) % CORES_AUTO.length], apelidos: jeitos.filter(x => x !== nome).slice(0, 12), criadoEm: Date.now() } };
    });
  }
  const eAte = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : l[0] || '');
  /** A folha "Achei seus cartões". Devolve quantos foram cadastrados. */
  async function oferecer(prontos) {
    const l = prontos || await achados();
    if (!l.length) return 0;
    const donos = [...new Set(l.map(x => x.c.titular))], fora = new Set();
    return new Promise((ok) => {
      const botao = () => { const n = l.length - fora.size; return !n ? 'Nenhum' : n === 1 ? 'Cadastrar o cartão' : `Cadastrar os ${n}`; };
      App().abrirDialogo('<div class="fundo-dialogo folha-fundo"><div class="dialogo g-folha ct-folha" role="dialog" aria-label="Achei seus cartões"><div class="puxador" aria-hidden="true"></div>' +
        '<h3>Achei seus cartões 👀</h3><p class="sub">Eles já estavam nos seus lançamentos. Juntei os nomes repetidos e deixei tudo pronto: é só confirmar.</p>' +
        donos.map(d => `<div class="ct-dono">${bolinha(d)}${esc(d)}</div>` + l.filter(x => x.c.titular === d).map((x) => {
          const jeitos = x.jeitos.filter((j, i, a) => a.indexOf(j) === i);
          return `<button type="button" class="ct-linha marcavel on" data-achado="${esc(x.c.id)}" aria-pressed="true"><span class="ct-cx" aria-hidden="true">✓</span>${mini(x.c)}<span class="t"><b>${esc(x.c.nome)}</b><small>${App().plural(x.n, '1 lançamento', '# lançamentos')}${jeitos.length > 1 ? ' · juntei ' + esc(eAte(jeitos.slice(0, 4).map(j => '“' + j + '”'))) : ''}</small></span></button>`;
        }).join('')).join('') +
        `<div class="ct-botoes"><button class="botao primario grande" type="button" id="ct-todos">${botao()}</button><button class="botao ct-leve" type="button" id="ct-agora-nao">Agora não</button></div></div></div>`, () => ok(0));
      $('dialogo').querySelectorAll('[data-achado]').forEach((b) => {
        b.onclick = () => { const id = b.dataset.achado, on = fora.has(id); if (on) fora.delete(id); else fora.add(id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); $('ct-todos').textContent = botao(); $('ct-todos').disabled = fora.size === l.length; };
      });
      $('ct-agora-nao').onclick = () => { App().fecharDialogo(); ok(0); };
      $('ct-todos').onclick = async () => {
        const quais = l.filter(x => !fora.has(x.c.id)).map(x => x.c);
        App().fecharDialogo();
        await salvarVarios(quais);
        App().toast(quais.length === 1 ? 'Cartão cadastrado. Toque nele para pôr o dia que fecha.' : 'Cartões cadastrados. Toque em cada um para pôr o dia que fecha.', 5000);
        ok(quais.length);
      };
    });
  }
  /** Uma vez só, na tela inicial e sem nada aberto por cima: quem já paga com cartão e ainda não tem nenhum cadastrado (nem em outro celular). */
  const jaOfereceu = async () => !!(await Banco.lerConfig('cartoesOferta', null)) || (await carregar()).length > 0;
  let oferecendo = false;
  async function talvezOferecer() {
    if (oferecendo || Base.antiga || App().telaAtual() !== 'inicio' || $('dialogo').firstElementChild) return;
    oferecendo = true;
    try {
      if (await jaOfereceu() || !(await Banco.lerConfig('cartoesRecebidos', false))) return;
      const l = await achados();
      if (!l.length || App().telaAtual() !== 'inicio' || $('dialogo').firstElementChild) return;
      await Banco.gravarConfig('cartoesOferta', Date.now());
      if (await oferecer(l)) ir();
    } finally { oferecendo = false; }
  }

  // ------------------------------------------------------------------
  //  As telas (v32: abrem por Configurações › Cartões; antes havia um quadro no Início)
  // ------------------------------------------------------------------
  function ehTela(t) { return TELAS.includes(t); }
  async function ir() { await renderLista(); App().mostrarTela('cartoes'); }
  async function abrir(id, k = 0) { if (await renderFatura(id, k)) App().mostrarTela('cartao', { dados: { id, k } }); }
  async function mostrar(t, dados) {
    if (t === 'cartao' && dados && await renderFatura(dados.id, dados.k || 0)) { App().mostrarTela('cartao', { empilhar: false, dados }); return; }
    await renderLista(); App().mostrarTela('cartoes', { empilhar: false });
  }
  async function aoSincronizar() {
    const t = App().telaAtual();
    if (t === 'cartoes') renderLista();
    else if (t === 'cartao') { const d = App().dadosTela(); if (d) renderFatura(d.id, d.k || 0); }
  }
  const linhaCartao = (c, sub, v) => `<button type="button" class="ct-linha" data-abrir="${esc(c.id)}">${mini(c)}<span class="t"><b>${esc(c.nome)}</b><small>${sub}</small></span><span class="v">${v}</span></button>`;
  async function renderLista() {
    const { lista, itens } = await gastos(), abertas = lista.filter(temFatura), p0 = await Perfil.obter();
    const total = abertas.reduce((s, c) => s + daFatura(c, periodo(c), itens).total, 0);
    $('ct-sub').textContent = abertas.length ? `Faturas abertas: ${brl(total)}` : lista.length ? 'Gasto em ' + MESES[new Date().getMonth()] : 'de quem é, quando fecha e quanto já foi';
    const novos = await achados();
    const usos = contarUsos(itens); // v33: as pessoas e os cartões na ordem de uso
    const donos = [...new Set(pessoas(lista, (p0 && p0.nome) || '', '', usos).filter(n => lista.some(c => c.titular === n)).concat(lista.map(c => c.titular)))], falta = lista.some(c => c.tipo === 'credito' && !c.fecha);
    $('ct-corpo').innerHTML = (lista.length ? donos.map(d => `<div class="ct-dono">${bolinha(d)}${esc(d)}</div><div class="ct-cart">` + usos.cartoes(lista.filter(c => c.titular === d)).map((c) => {
      const p = periodo(c), f = daFatura(c, p, itens);
      const sub = p.fatura ? `<span${p.faltam <= 1 ? ' class="ct-ja"' : ''}>${fechaEm(p.faltam)}</span> (${dm(p.ate)})${p.vence ? '<br>vence em ' + dm(p.vence) : ''}`
        : `${c.tipo !== 'credito' ? NOME_TIPO[c.tipo] + ' · ' : ''}gasto em ${MESES[p.mes]}${c.tipo === 'credito' ? '<br><u>pôr o dia que fecha</u>' : ''}`;
      return linhaCartao(c, sub, brl(f.total));
    }).join('') + '</div>').join('') : '<div class="ct-vazio">Nenhum cartão cadastrado ainda.</div>') +
      (novos.length ? `<button class="botao ct-achei" type="button" id="ct-achei">👀 ${novos.length === 1 ? 'Achei 1 cartão' : `Achei ${novos.length} cartões`} nos seus lançamentos</button>` : '') +
      '<button class="botao ct-mais" type="button" id="ct-novo">+ Novo cartão</button>' +
      (lista.length ? `<p class="dica ct-meio">${falta ? 'Toque num cartão para ver os gastos e pôr o dia que fecha.' : 'Toque num cartão para ver a fatura.'}</p>` : '<p class="dica ct-meio">Você também pode cadastrar na hora de lançar: escolha Crédito ou Débito e toque em “+ Novo cartão”.</p>');
  }
  async function renderFatura(id, k) {
    const { lista, itens } = await gastos(), c = lista.find(x => x.id === id);
    if (!c) return false;
    const p = periodo(c, k), f = daFatura(c, p, itens), a = daFatura(c, periodo(c, k - 1), itens), tem = itens.some(x => x.c === c.id && x.dia < p.de);
    $('ct-f-titulo').textContent = `${c.nome} · ${c.titular}`;
    $('ct-f-sub').textContent = [c.final ? 'final ' + c.final : '', c.tipo !== 'credito' ? NOME_TIPO[c.tipo] : '', c.fecha && p.fatura ? 'fecha dia ' + c.fecha : '', c.vence && p.fatura ? 'vence dia ' + c.vence : ''].filter(Boolean).join(' · ') || 'crédito';
    const nome = (x) => (x.fatura ? 'Fatura de ' : '') + MESES[x.mes] + (x.ano !== new Date().getFullYear() && !(x.fatura && k === 0) ? ' de ' + x.ano : ''), maiuscula = (s) => s[0].toUpperCase() + s.slice(1);
    const depois = new Date(p.ate.getFullYear(), p.ate.getMonth(), p.ate.getDate() + 1);
    let aviso = '';
    if (p.fatura && k === 0) aviso = `🗓️ ${maiuscula(fechaEm(p.faltam))}. O que comprar a partir de ${dm(depois)} cai na fatura de ${MESES[periodo(c, 1).mes]}.`;
    else if (p.fatura && p.vence) aviso = `🗓️ Fechou em ${dm(p.ate)} e ${p.vence < diaDe(Date.now()) ? 'venceu' : 'vence'} em ${dm(p.vence)}.`;
    else if (!p.fatura && c.tipo === 'credito') aviso = '🗓️ Ponha o <b>dia que fecha</b> (no lápis ✏️) para ver a fatura certinha.';
    $('ct-f-corpo').innerHTML = `<div class="ct-nav"><button type="button" class="botao pequeno" data-k="-1"${tem ? '' : ' disabled'} aria-label="Anterior">‹</button><div><b>${maiuscula(nome(p))}</b><small>${dm(p.de)} a ${dm(p.ate)}${p.fatura ? k === 0 ? ' · aberta' : ' · fechada' : ''}</small></div><button type="button" class="botao pequeno" data-k="1"${k < 0 ? '' : ' disabled'} aria-label="Próxima">›</button></div>` +
      `<div class="numeros ct-num"><div><small>${k === 0 ? 'Até agora' : 'Total'}</small><b>${brl(f.total)}</b></div><div><small>${p.fatura ? 'Fatura anterior' : 'Mês anterior'}</small><b>${brl(a.total)}</b></div></div>` +
      (aviso ? `<div class="ct-aviso">${aviso}</div>` : '') +
      (f.itens.length ? '<div class="ct-cart">' + f.itens.map((x, i) => `<button type="button" class="ct-linha" data-item="${i}"><span class="ic" aria-hidden="true">${x.icone}</span><span class="t"><b>${esc(x.nome)}</b><small>${dm(x.dia)}${x.loja ? ' · ' + esc(x.loja) : ''}</small></span><span class="v">${brl(x.valor)}</span></button>`).join('') +
        `<div class="ct-linha total"><span class="t"><b>Total</b><small>${App().plural(f.itens.length, '1 gasto', '# gastos')}</small></span><span class="v">${brl(f.total)}</span></div></div>` : `<div class="ct-vazio">Nenhum gasto ${p.fatura ? 'nesta fatura' : 'neste mês'}.</div>`) +
      '<p class="dica ct-meio">Só entra o que foi lançado no app.</p>';
    $('ct-f-corpo').onclick = (e) => {
      const n = e.target.closest('[data-k]'), i = e.target.closest('[data-item]');
      if (n && !n.disabled) { const novo = k + Number(n.dataset.k); renderFatura(id, novo).then(() => App().mostrarTela('cartao', { empilhar: false, dados: { id, k: novo } })); }
      else if (i) { const g = f.itens[Number(i.dataset.item)]; if (g.alvo.tipo === 'lanc') App().abrirLancamento(g.alvo.id); else App().abrirVer({ tipo: 'reg', id: g.alvo.id, veiculoId: g.alvo.veiculoId }); }
    };
    $('ct-f-editar').onclick = async () => { const r = await abrirCadastro(c); if (r && r.excluido) App().voltar(); else if (r) renderFatura(id, k); };
    return true;
  }
  document.addEventListener('DOMContentLoaded', () => {
    if (!$('ct-corpo')) return;
    $('ct-corpo').addEventListener('click', async (e) => {
      if (e.target.closest('#ct-novo')) { const p = await Perfil.obter(), l = await ativos(); const c = await abrirCadastro({ titular: meuNome(l, (p && p.nome) || '') }); if (c) renderLista(); return; }
      if (e.target.closest('#ct-achei')) { if (await oferecer()) renderLista(); return; }
      const b = e.target.closest('[data-abrir]');
      if (b) abrir(b.dataset.abrir);
    });
    $('ct-voltar').onclick = () => App().voltar();
    $('ct-f-voltar').onclick = () => App().voltar();
  });

  // ------------------------------------------------------------------
  //  Sincronização (o servidor guarda os cartões de cada conta)
  // ------------------------------------------------------------------
  async function prepararEnvio({ enviar = true } = {}) {
    if (!enviar) return [];
    return ListasDaConta.preparar('cartoes', (await carregar()).filter(x => x.sync === 'pendente'));
  }
  async function aplicarResposta(r, enviados) {
    const antes = await ListasDaConta.base('cartoes');
    if (!(await Banco.lerConfig('cartoesRecebidos', false))) await Banco.gravarConfig('cartoesRecebidos', true); // (o servidor já disse o que a conta tem)
    const atual = await carregar(); // (daqui até gravar não espera nada: o que a pessoa mudar agora não se perde)
    const j = ListasDaConta.juntar(antes, r.cartoes, atual, enviados);
    if (j.mudou) await gravar(j.nova);
    await ListasDaConta.guardarBase('cartoes', j.base, antes);
    if (j.mudou) aoSincronizar();
  }
  async function sincronizar({ enviar = true } = {}) {
    const corpo = await prepararEnvio({ enviar });
    let r;
    try { r = await Api.chamar('cartoes', { cartoes: corpo }, { tempoMs: 30000 }); } catch (e) { if (e && e.codigo === 'acao_desconhecida') return { antigo: true }; throw e; }
    await aplicarResposta(r, corpo);
    return { enviados: corpo.length };
  }
  async function pendentes() { return (await carregar()).filter(x => x.sync === 'pendente').length; }

  /** O cartão que tem este final ("4821"), para a leitura da nota no veículo. */
  async function peloFinal(final) { const l = /^\d{4}$/.test(final || '') ? (await ativos()).filter(c => c.final === final) : []; return l.length === 1 ? l[0] : null; }

  return { ehTela, ir, abrir, mostrar, ativos, achar, caixa, ehCartao, mesmaPessoa, nomesCertos, talvezOferecer, jaOfereceu, oferecer, achados, peloFinal,
    sincronizar, prepararEnvio, aplicarResposta, pendentes, invalidar, _periodo: periodo, _cadastro: abrirCadastro, _salvar: salvarVarios, _gastos: gastos };
})();
