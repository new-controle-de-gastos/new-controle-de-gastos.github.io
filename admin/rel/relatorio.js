// Copiado do app de gastos sem mudanças (obra/copiar_rel.py): o Administrador mostra as mesmas telas (rel-ponte.js).
// =====================================================================
//  RELATÓRIO DO VEÍCULO (V7)
//  Menu "+" do veículo > Relatório: Gastos (lista e gráfico) e
//  Desempenho (km rodados, consumo, custo por km e média por tanque).
//  Num veículo compartilhado o relatório soma os gastos de todos
//  (é igual para o dono e para quem recebeu o compartilhamento).
//  As contas ficam em funções puras (calcularGastos e
//  calcularDesempenho), usadas também nos testes.
// =====================================================================
const Relatorio = (() => {
  const $ = (id) => document.getElementById(id);
  const App = () => window.App;
  const U = () => Veiculos._util; // utilidades do veiculos.js (carregado antes)

  const DESPESAS = ['seguro', 'ipva', 'licenciamento', 'multa', 'outros'];
  const NOME_TIPO = { seguro: 'Seguro', ipva: 'IPVA', licenciamento: 'Licenciamento', multa: 'Multa', outros: 'Outros' };
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

  // ------------------------------------------------------------------
  //  Formatação
  // ------------------------------------------------------------------
  const NUM_FMT = {}; // formatadores guardados (v17)
  function numFmt(casas) {
    const k = casas == null ? 'n' : casas;
    return NUM_FMT[k] || (NUM_FMT[k] = casas == null ? new Intl.NumberFormat('pt-BR')
      : new Intl.NumberFormat('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }));
  }
  function num(n, casas) { return numFmt(casas).format(Number(n)); }
  function brl(v) { return 'R$ ' + num(Math.round((Number(v) || 0) * 100) / 100, 2); }
  function km(n) { return numFmt().format(Math.round(n)) + ' km'; }
  /** aaaa-mm-dd -> dd/mm/aa */
  function dataAA(iso) { const p = String(iso || '').split('-'); return p.length === 3 ? `${p[2]}/${p[1]}/${p[0].slice(2)}` : ''; }
  /** aaaa-mm-dd -> dd/mm */
  function mesLongo(chave) { const [a, m] = String(chave).split('-'); return `${MESES[Number(m) - 1]} de ${a}`; }
  function plural(n, um, varios) { return n === 1 ? um : varios.replace('#', n); }
  function diasEntre(de, ate) {
    const [a1, m1, d1] = de.split('-').map(Number);
    const [a2, m2, d2] = ate.split('-').map(Number);
    return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86400000);
  }
  function familia(comb) {
    const c = String(comb || '').toLowerCase();
    if (c.startsWith('etanol')) return 'etanol';
    if (c.startsWith('gasolina')) return 'gasolina';
    return '';
  }
  const valor = (r) => (Number(r.valor) > 0 ? Number(r.valor) : 0);
  const litros = (r) => (Number(r.litros) > 0 ? Number(r.litros) : 0);
  const temKm = (r) => r.hodometro != null && r.hodometro !== '' && isFinite(Number(r.hodometro));
  const ordem = (a, b) => String(a.data || '').localeCompare(String(b.data || '')) ||
    ((temKm(a) && temKm(b)) ? Number(a.hodometro) - Number(b.hodometro) : 0) || (a.criadoEm || 0) - (b.criadoEm || 0);

  // ------------------------------------------------------------------
  //  Contas
  // ------------------------------------------------------------------
  /** Período padrão: do gasto mais velho ao mais novo (sem a Galeria). */
  function periodoPadrao(regs) {
    const datas = regs.filter(r => r.tipo !== 'galeria' && r.data).map(r => r.data).sort();
    return datas.length ? { de: datas[0], ate: datas[datas.length - 1] } : null;
  }
  function noPeriodo(regs, de, ate) {
    return regs.filter(r => r.tipo !== 'galeria' && !r.excluirPendente && r.data && r.data >= de && r.data <= ate);
  }

  /** Gastos do período em 3 grupos (a Galeria fica de fora). */
  function calcularGastos(regs, de, ate) {
    const lista = noPeriodo(regs, de, ate).sort((a, b) => ordem(b, a)); // do mais novo para o mais velho
    const grupo = (filtro) => {
      const itens = lista.filter(filtro);
      return { itens, qtd: itens.length, total: Math.round(itens.reduce((s, r) => s + valor(r), 0) * 100) / 100 };
    };
    const abastecimentos = grupo(r => r.tipo === 'abastecimento');
    const manutencoes = grupo(r => r.tipo === 'manutencao');
    const despesas = grupo(r => DESPESAS.includes(r.tipo));
    const total = Math.round((abastecimentos.total + manutencoes.total + despesas.total) * 100) / 100;
    return { abastecimentos, manutencoes, despesas, total };
  }

  /**
   * Desempenho do período.
   * - Média por tanque(s): de um tanque cheio (com hodômetro) até o próximo tanque cheio; os abastecimentos
   *   do meio (mesmo sem hodômetro) somam os litros no trecho.
   * - Sem nenhum trecho fechado: média aproximada (km entre o primeiro e o último hodômetro dividido pelos
   *   litros colocados depois do primeiro) e a lista "Média aproximada por mês" (cada abastecimento com
   *   hodômetro vale até o próximo com hodômetro e conta no mês em que foi feito).
   */
  // ------------------------------------------------------------------
  //  V11: consumo a cada ~1.000 km.
  //  Os trechos (de um abastecimento com hodômetro ao próximo) são juntados de trás para a frente em blocos de pelo
  //  menos 1.000 km (o bloco mais recente fica sempre completo; a sobra mais antiga, com menos de 1.000 km, fica de fora).
  //  v30: o bloco que começa e termina com o tanque cheio usa os litros que REPUSERAM o que foi gasto (os de depois do começo
  //  até o do fim): conta certa. Nos outros vale a conta aproximada (os litros colocados ANTES de cada trecho): até a v29 ela
  //  valia sempre, e com o tanque cheio dava número impossível (pôs 17 litros e rodou 473 km com o que já estava no tanque).
  //  v33: o app só mostra os números: não desconfia mais do consumo (o mesmo carro faz 5 km/L na cidade e 10 na estrada). Saíram os avisos de
  //  queda, a barra laranja e os "2 tanques juntos".
  // ------------------------------------------------------------------
  const BLOCO_KM = 1000;
  function trechosAprox(abast) {
    const comKm = [];
    abast.forEach((r, i) => { if (temKm(r)) comKm.push(i); });
    const trechos = [];
    for (let k = 0; k < comKm.length - 1; k++) {
      const i = comKm[k];
      const j = comKm[k + 1];
      const L = abast.slice(i, j).reduce((s, r) => s + litros(r), 0);
      const dist = Number(abast[j].hodometro) - Number(abast[i].hodometro);
      if (L > 0 && dist > 0) trechos.push({ de: abast[i].data, ate: abast[j].data, km: dist, litros: L, i, j });
    }
    return trechos;
  }
  /** v29: por que o gráfico de cada ~1.000 km ainda não aparece, e quanto falta. */
  function textoFaltaBlocos(d) {
    const curto = blocosDeConsumo(abastOrdenados(R.regs)).length >= 2; // (com o período inteiro, daria)
    const falta = Math.max(100, Math.ceil((2 * BLOCO_KM - d.kmMedidos) / 100) * 100);
    return (curto ? `Neste período há só ${km(d.kmMedidos)} medidos. Escolha um período maior para ver o gráfico.`
      : `O gráfico aparece com uns ${km(2 * BLOCO_KM)} medidos (para comparar um trecho com o outro). Já são ${km(d.kmMedidos)}: faltam uns ${km(falta)}.`) +
      (d.semMedida ? ` ${plural(d.semMedida, '1 abastecimento sem hodômetro ou sem litros não entra', '# abastecimentos sem hodômetro ou sem litros não entram')} nessa conta.` : '');
  }
  /** v30: como a conta do gráfico foi feita (de tanque cheio a tanque cheio, aproximada, ou um pouco de cada). */
  function textoDosBlocos(blocos) {
    if (blocos.every(b => b.cheio)) return 'Contas de tanque cheio a tanque cheio, em trechos de uns 1.000 km.';
    const conta = 'os km rodados ÷ os litros colocados antes de rodar, em trechos de uns 1.000 km';
    return blocos.some(b => b.cheio) ? `De tanque cheio a tanque cheio, a conta é certa. Onde o tanque não foi completado, ela é aproximada: ${conta}.` : `Conta aproximada: ${conta}.`;
  }
  function blocosDeConsumo(abast) {
    const trechos = trechosAprox(abast);
    const blocos = [];
    let b = null;
    for (let k = trechos.length - 1; k >= 0; k--) {
      const t = trechos[k];
      if (!b) b = { ate: t.ate, km: 0, litros: 0, j: t.j, seguido: true };
      if (b.i != null && b.i !== t.j) b.seguido = false; // falta um trecho no meio (sem litros ou com o km fora de ordem)
      b.km += t.km; b.litros += t.litros; b.de = t.de; b.i = t.i;
      if (b.km >= BLOCO_KM) { blocos.unshift(b); b = null; }
    }
    blocos.forEach((x) => {
      const postos = abast.slice(x.i + 1, x.j + 1);
      x.cheio = x.seguido && !!abast[x.i].tanqueCheio && !!abast[x.j].tanqueCheio && postos.every(r => litros(r) > 0);
      if (x.cheio) x.litros = postos.reduce((s, r) => s + litros(r), 0);
      x.kml = x.km / x.litros;
    });
    return blocos;
  }
  /**
   * v30: trechos de 1.000 km ou mais, só com contas certas (de tanque cheio a tanque cheio), para dizer a melhor e a pior média.
   * São os blocos do gráfico, quando todos são de tanque cheio; senão, os tanques seguidos somados até dar 1.000 km.
   */
  function trechosCheios(d) {
    if (d.blocos.length >= 2 && d.blocos.every(b => b.cheio)) return d.blocos;
    const lista = [];
    let t = null;
    d.tanques.forEach((x) => {
      if (!t) t = { de: x.de, km: 0, litros: 0 };
      t.km += x.km; t.litros += x.litros; t.ate = x.ate;
      if (t.km >= BLOCO_KM) { lista.push(t); t = null; }
    });
    if (t && lista.length) { const u = lista[lista.length - 1]; u.km += t.km; u.litros += t.litros; u.ate = t.ate; }
    lista.forEach((x) => { x.kml = x.km / x.litros; });
    return lista;
  }
  function abastOrdenados(regs) {
    return regs.filter(r => r.tipo === 'abastecimento' && !r.excluirPendente && r.status !== 'aguardando_ia').sort(ordem);
  }
  /** Os trechos de tanque cheio a tanque cheio de uma lista de abastecimentos (em ordem). */
  function tanquesDe(abast) {
    const ancoras = [];
    abast.forEach((r, i) => { if (r.tanqueCheio && temKm(r)) ancoras.push(i); });
    const tanques = [];
    for (let k = 1; k < ancoras.length; k++) {
      const i = ancoras[k - 1];
      const j = ancoras[k];
      const meio = abast.slice(i + 1, j + 1);
      const L = meio.reduce((s, r) => s + litros(r), 0);
      const dist = Number(abast[j].hodometro) - Number(abast[i].hodometro);
      if (!(L > 0) || !(dist > 0)) continue; // trecho sem litros ou com o km fora de ordem: não entra
      const fams = new Set(meio.map(r => familia(r.combustivel)));
      tanques.push({
        de: abast[i].data, ate: abast[j].data, km: dist, litros: L, kml: dist / L, n: meio.length,
        valor: meio.reduce((s, r) => s + valor(r), 0), inicio: abast[i], itens: meio, fecha: abast[j],
        familia: fams.size === 1 ? [...fams][0] : ''
      });
    }
    return { tanques, ancoras };
  }
  /** v33: quanto o veículo fez no tanque que este abastecimento fechou (o mesmo número do relatório); null quando não fecha nenhum. */
  function tanqueQueFecha(regs, id) {
    const t = tanquesDe(abastOrdenados(regs)).tanques.find(x => x.fecha.id === id);
    return t && t.itens.every(r => r.combustivel !== 'GNV') ? { km: t.km, kml: t.kml } : null;
  }

  function calcularDesempenho(regs, de, ate) {
    const periodo = noPeriodo(regs, de, ate);
    const abast = periodo.filter(r => r.tipo === 'abastecimento').sort(ordem);
    const outros = periodo.filter(r => r.tipo !== 'abastecimento');
    const res = { dias: Math.max(1, diasEntre(de, ate) + 1), abastecimentos: abast.length };

    // km rodados: do menor ao maior hodômetro (abastecimentos e manutenções)
    const kms = periodo.filter(r => (r.tipo === 'abastecimento' || r.tipo === 'manutencao') && temKm(r)).map(r => Number(r.hodometro));
    res.kmRodados = kms.length >= 2 ? Math.max(...kms) - Math.min(...kms) : null;
    // v29: por dia entre a primeira e a última leitura do hodômetro (antes dividia pelo período escolhido inteiro)
    const lidos = periodo.filter(r => (r.tipo === 'abastecimento' || r.tipo === 'manutencao') && temKm(r) && r.data).map(r => r.data).sort();
    res.kmPorDia = res.kmRodados != null ? res.kmRodados / (lidos.length >= 2 ? Math.max(1, diasEntre(lidos[0], lidos[lidos.length - 1])) : res.dias) : null;

    // combustível
    const totalComb = abast.reduce((s, r) => s + valor(r), 0);
    const totalL = abast.reduce((s, r) => s + litros(r), 0);
    const comPreco = abast.filter(r => Number(r.precoLitro) > 0);
    const paraMedia = abast.filter(r => valor(r) > 0 && litros(r) > 0);
    res.combustivel = {
      litros: totalL,
      total: totalComb,
      precoMedio: paraMedia.length ? paraMedia.reduce((s, r) => s + valor(r), 0) / paraMedia.reduce((s, r) => s + litros(r), 0) : null,
      barato: comPreco.length ? comPreco.reduce((m, r) => (Number(r.precoLitro) < Number(m.precoLitro) ? r : m)) : null,
      caro: comPreco.length ? comPreco.reduce((m, r) => (Number(r.precoLitro) > Number(m.precoLitro) ? r : m)) : null
    };
    const totalOutros = outros.reduce((s, r) => s + valor(r), 0);

    // ---- trechos de tanque cheio a tanque cheio ----
    const { tanques, ancoras } = tanquesDe(abast);
    res.tanques = tanques;
    const ultimaAncora = ancoras.length ? ancoras[ancoras.length - 1] : -1;
    const depois = ultimaAncora >= 0 ? abast.slice(ultimaAncora + 1) : [];
    res.tanqueAberto = ultimaAncora >= 0 && depois.length ? { desde: abast[ultimaAncora].data, n: depois.length, litros: depois.reduce((s, r) => s + litros(r), 0) } : null;

    // ---- trechos aproximados (de um abastecimento com hodômetro até o próximo com hodômetro) ----
    const comKm = [];
    abast.forEach((r, i) => { if (temKm(r)) comKm.push(i); });
    const trechos = [];
    for (let k = 0; k < comKm.length - 1; k++) {
      const i = comKm[k];
      const j = comKm[k + 1];
      const parte = abast.slice(i, j); // o que foi colocado no início do trecho e os abastecimentos sem km do meio
      const L = parte.reduce((s, r) => s + litros(r), 0);
      const dist = Number(abast[j].hodometro) - Number(abast[i].hodometro);
      if (!(L > 0) || !(dist > 0)) continue;
      trechos.push({ mes: abast[i].data.slice(0, 7), km: dist, litros: L, n: parte.length, itens: parte, valor: parte.reduce((s, r) => s + valor(r), 0), familia: familia(abast[i].combustivel) });
    }
    const aberto = comKm.length ? abast.slice(comKm[comKm.length - 1]) : [];

    res.aproximado = !tanques.length;
    if (tanques.length) {
      const kmT = tanques.reduce((s, t) => s + t.km, 0);
      const lT = tanques.reduce((s, t) => s + t.litros, 0);
      res.consumo = kmT / lT;
    } else if (comKm.length >= 2) {
      const i = comKm[0];
      const j = comKm[comKm.length - 1];
      const L = abast.slice(i + 1, j + 1).reduce((s, r) => s + litros(r), 0);
      const dist = Number(abast[j].hodometro) - Number(abast[i].hodometro);
      res.consumo = L > 0 && dist > 0 ? dist / L : null;
    } else {
      res.consumo = null;
    }
    res.semDados = comKm.length < 2; // menos de 2 abastecimentos com hodômetro: ainda não dá para calcular

    // ---- custo por km ----
    // v29: o combustível usa os MESMOS trechos da média km/L. Antes somava todos os abastecimentos do período, inclusive o que ainda não
    // foi rodado: com 2 abastecimentos dava o dobro, com 6 uns 20% a mais. As outras despesas continuam divididas por todos os km rodados.
    let combKm = null;
    const pagos = tanques.filter(t => t.valor > 0);
    if (pagos.length) combKm = pagos.reduce((s, t) => s + t.valor, 0) / pagos.reduce((s, t) => s + t.km, 0);
    else if (!tanques.length && comKm.length >= 2) {
      const i = comKm[0], j = comKm[comKm.length - 1], dist = Number(abast[j].hodometro) - Number(abast[i].hodometro);
      const gasto = abast.slice(i + 1, j + 1).reduce((s, r) => s + valor(r), 0);
      if (dist > 0 && gasto > 0) combKm = gasto / dist;
    }
    res.custoCombKm = combKm;
    const outrosKm = res.kmRodados > 0 && totalOutros > 0 ? totalOutros / res.kmRodados : 0;
    res.custoTotalKm = totalComb > 0 ? (combKm != null ? combKm + outrosKm : null) : (outrosKm || null);

    // ---- média aproximada por mês (só quando não há trecho de tanque cheio) ----
    if (res.aproximado) {
      const meses = new Map();
      trechos.forEach((t) => {
        const m = meses.get(t.mes) || { mes: t.mes, km: 0, litros: 0, n: 0, itens: [] };
        m.km += t.km; m.litros += t.litros; m.n += t.n; m.itens = m.itens.concat(t.itens);
        meses.set(t.mes, m);
      });
      res.meses = [...meses.values()].sort((a, b) => a.mes.localeCompare(b.mes)).map(m => Object.assign(m, { kml: m.km / m.litros }));
      res.mesAberto = aberto.length && comKm.length ? {
        mes: aberto[0].data.slice(0, 7), desde: aberto[0].data, n: aberto.length, itens: aberto,
        litros: aberto.reduce((s, r) => s + litros(r), 0)
      } : null;
      if (res.mesAberto) res.mesAberto.juntoDeOutro = res.meses.some(m => m.mes === res.mesAberto.mes);
    } else {
      res.meses = [];
      res.mesAberto = null;
    }

    // ---- etanol x gasolina (só quando os dois foram usados) ----
    const fonte = res.aproximado ? trechos : tanques;
    const porFam = {};
    fonte.filter(t => t.familia).forEach((t) => {
      const f = porFam[t.familia] || (porFam[t.familia] = { km: 0, litros: 0, valor: 0 });
      f.km += t.km; f.litros += t.litros; f.valor += t.valor;
    });
    if (porFam.etanol && porFam.gasolina) {
      const lado = (f) => ({ kml: f.km / f.litros, custoKm: f.valor > 0 ? f.valor / f.km : null });
      res.etanolGasolina = { etanol: lado(porFam.etanol), gasolina: lado(porFam.gasolina) };
    } else {
      res.etanolGasolina = null;
    }

    // ---- gráfico "Consumo de cada tanque" (V11: todos os tanques; o gráfico rola para o lado) ----
    res.barras = tanques.map(t => ({ kml: t.kml, data: t.ate }));
    // V11: consumo a cada ~1.000 km
    res.blocos = blocosDeConsumo(abast);
    const kmB = res.blocos.reduce((s, b) => s + b.km, 0);
    res.mediaBlocos = kmB > 0 ? kmB / res.blocos.reduce((s, b) => s + b.litros, 0) : null;
    // v29: para dizer quanto falta, enquanto o gráfico não aparece
    res.kmMedidos = trechosAprox(abast).reduce((s, t) => s + t.km, 0);
    res.semMedida = abast.filter(r => !temKm(r) || !(litros(r) > 0)).length;
    return res;
  }

  // ------------------------------------------------------------------
  //  V8: dados da planilha exportada (as mesmas contas da tela).
  //  O servidor só monta a planilha com o que vai daqui.
  // ------------------------------------------------------------------
  const NOME_PLANILHA = {
    abastecimento: 'Abastecimento', manutencao: 'Manutenção', seguro: 'Seguro', ipva: 'IPVA',
    licenciamento: 'Licenciamento', multa: 'Multa', outros: 'Outros'
  };
  const MES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  function dataLonga(iso) { const p = String(iso || '').split('-'); return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : ''; }
  function linhasTexto(t) { return String(t || '').split('\n').map(s => s.trim()).filter(Boolean).join(' · '); }
  /** V11: "4 × Óleo (R$ 42,90) = R$ 171,60; Filtro de óleo = R$ 38,00". */
  function textoItensMan(r) {
    return (r.itens || []).filter(i => i && i.nome).map((i) => {
      const q = Number(i.qtd) || 1;
      return (q !== 1 ? String(q).replace('.', ',') + ' × ' : '') + i.nome + (q !== 1 && i.unitario != null ? ` (${brl(i.unitario)})` : '') +
        (i.valor != null ? ' = ' + brl(i.valor) : '');
    }).join('; ');
  }
  /** V12: os itens da manutenção (bem resumido), com o desconto quando a soma passa do total. */
  function caixaItensMan(r) {
    const esc = App().esc;
    const it = (r.itens || []).filter(i => i && i.nome);
    const q = (x) => String(Math.round((Number(x) || 1) * 1000) / 1000).replace('.', ',');
    const soma = it.reduce((s, i) => s + (Number(i.valor) || 0), 0);
    const total = Number(valor(r)) || 0;
    const dif = Math.round((soma - total) * 100) / 100;
    return '<div class="man-itens">' + it.map(i => `<div class="mi"><span>${Number(i.qtd || 1) !== 1 ? q(i.qtd) + '× ' : ''}${esc(i.nome)}</span>` +
      `<span>${i.valor != null ? brl(i.valor) : '—'}</span></div>`).join('') +
      (dif >= 0.01 ? `<div class="mi desc"><span>Desconto</span><span>− ${brl(dif)}</span></div>` : '') +
      `<div class="mi tot"><span>Total</span><span>${brl(total)}</span></div></div>`;
  }
  function nomeManutencaoRel(r) {
    if (r.descricao) return String(r.descricao).split('\n')[0].trim();
    const it = (r.itens || []).filter(i => i && i.nome);
    if (!it.length) return 'Manutenção';
    return it[0].nome + (it.length > 1 ? ` e mais ${it.length - 1} ${it.length - 1 === 1 ? 'item' : 'itens'}` : '');
  }
  function descricaoPlanilha(r) {
    const nome = NOME_PLANILHA[r.tipo] || 'Outros';
    if (r.tipo === 'abastecimento') {
      return [r.combustivel, litros(r) ? num(r.litros, 3) + (r.combustivel === 'GNV' ? ' m³' : ' L') : '', r.tanqueCheio ? 'tanque cheio' : '',
        Number(r.desconto) > 0 ? 'desconto ' + brl(r.desconto) : ''] // V11
        .filter(Boolean).join(' · ') || nome;
    }
    if (r.tipo === 'manutencao' && (r.itens || []).length) { // V11: o nome e os itens
      const nome = r.descricao ? linhasTexto(r.descricao) : '';
      const pecas = textoItensMan(r).split('; ');
      let n = pecas.length;
      const texto = () => [nome, pecas.slice(0, n).join('; ') + (n < pecas.length ? ` … e mais ${pecas.length - n}` : '')].filter(Boolean).join(' · ');
      while (n > 1 && texto().length > 300) n--; // v30: antes cortava no meio de uma peça, sem avisar
      return texto();
    }
    if (r.tipo === 'seguro') {
      return [r.seguradora || 'Seguro', r.apolice ? 'apólice ' + r.apolice : '', r.validade ? 'validade ' + dataLonga(r.validade) : '', linhasTexto(r.descricao)]
        .filter(Boolean).join(' · ');
    }
    return linhasTexto(r.descricao) || nome;
  }
  const DIAS_DO_MES = 30.4375;
  /** v30: quantos dias o veículo foi usado dentro do período: do primeiro lançamento dele (se for depois do "De") até o "Até" (ou hoje). */
  function inicioDoUso(regs, de) { const p = periodoPadrao(regs.filter(r => !r.excluirPendente)); return p && p.de > de ? p.de : de; }
  function fimDoUso(regs, de, ate, agora) {
    const a = agora || new Date(), hoje = `${a.getFullYear()}-${String(a.getMonth() + 1).padStart(2, '0')}-${String(a.getDate()).padStart(2, '0')}`;
    if (ate <= hoje) return ate;
    return [hoje, inicioDoUso(regs, de)].concat(noPeriodo(regs, de, ate).map(r => r.data)).sort().pop(); // (um lançamento com data de amanhã também conta)
  }
  function diasDeUso(regs, de, ate, agora) { return Math.max(1, diasEntre(inicioDoUso(regs, de), fimDoUso(regs, de, ate, agora)) + 1); }
  /** Lista de meses (aaaa-mm) de "de" até "ate". */
  function mesesEntre(de, ate) {
    const out = [];
    let a = Number(de.slice(0, 4));
    let m = Number(de.slice(5, 7));
    const fimA = Number(ate.slice(0, 4));
    const fimM = Number(ate.slice(5, 7));
    while ((a < fimA || (a === fimA && m <= fimM)) && out.length < 120) {
      out.push(`${a}-${String(m).padStart(2, '0')}`);
      m++;
      if (m > 12) { m = 1; a++; }
    }
    return out;
  }
  /**
   * Tudo o que a planilha mostra. info: { eu (nome de quem gera), compartilhado, agora (Date) }.
   * Linhas em listas simples (o servidor confere cada coluna).
   */
  function dadosPlanilha(v, regs, de, ate, info = {}) {
    const g = calcularGastos(regs, de, ate);
    const d = calcularDesempenho(regs, de, ate);
    const periodo = noPeriodo(regs, de, ate).sort(ordem);
    const quem = (r) => {
      const p = String(r.participante || '').trim();
      return p || (r.meu === false ? '' : (info.eu || ''));
    };
    const precoDe = (r) => (Number(r.precoLitro) > 0 ? Number(r.precoLitro) : (valor(r) > 0 && litros(r) > 0 ? valor(r) / litros(r) : null));
    const km = (r) => (temKm(r) ? Number(r.hodometro) : null);

    const gastos = periodo.map(r => [r.data, NOME_PLANILHA[r.tipo] || 'Outros', descricaoPlanilha(r), r.local || '', km(r),
      r.formaPagamento || '', quem(r), valor(r)]);
    const abast = periodo.filter(r => r.tipo === 'abastecimento');
    const abastecimentos = abast.map(r => [r.data, r.local || '', r.combustivel || '', litros(r) || null, precoDe(r), valor(r), km(r),
      !!r.tanqueCheio, r.formaPagamento || '', quem(r)]);

    // resumo
    const kms = periodo.filter(r => (r.tipo === 'abastecimento' || r.tipo === 'manutencao') && temKm(r)).map(r => Number(r.hodometro));
    const porTipo = Object.keys(NOME_PLANILHA).map((t) => {
      const itens = periodo.filter(r => r.tipo === t);
      return [NOME_PLANILHA[t], itens.length, Math.round(itens.reduce((s, r) => s + valor(r), 0) * 100) / 100];
    });
    const meses = mesesEntre(de, ate);
    const totalMes = meses.map(m => periodo.filter(r => r.data.slice(0, 7) === m).reduce((s, r) => s + valor(r), 0));
    const destaques = [];
    const maior = periodo.reduce((m, r) => (valor(r) > (m ? valor(m) : 0) ? r : m), null);
    if (maior) destaques.push(['Maior gasto', `${brl(valor(maior))} · ${dataLonga(maior.data)} · ${descricaoPlanilha(maior)}`]); // v30: o valor e a data na frente (o texto comprido é cortado)
    if (meses.length >= 2) {
      const i = totalMes.indexOf(Math.max(...totalMes));
      if (totalMes[i] > 0) destaques.push(['Mês mais caro', `${mesLongo(meses[i])} · ${brl(totalMes[i])}`]);
    }
    const nMeses = diasDeUso(regs, de, ate, info.agora) / DIAS_DO_MES; // v30: pelos dias de uso (antes, um mês começado contava inteiro)
    if (nMeses >= 0.9) destaques.push(['Gasto médio por mês', brl(g.total / nMeses)]);
    const cheios = trechosCheios(d);
    if (cheios.length >= 2) { // v30: em trechos de uns 1.000 km (um tanque só engana quando a bomba desarma antes)
      const melhor = cheios.reduce((m, b) => (b.kml > m.kml ? b : m));
      destaques.push(['Melhor média', `${num(melhor.kml, 1)} km/L em ${num(melhor.km)} km · de ${dataLonga(melhor.de)} a ${dataLonga(melhor.ate)}`]);
    }
    const c = d.combustivel;
    if (c.precoMedio != null) destaques.push(['Preço médio do litro', brl(c.precoMedio)]);
    if (c.barato) destaques.push(['Litro mais barato', `R$ ${num(c.barato.precoLitro, 3)} · ${dataLonga(c.barato.data)}${c.barato.local ? ' · ' + c.barato.local : ''}`]);
    if (c.caro && c.caro !== c.barato) destaques.push(['Litro mais caro', `R$ ${num(c.caro.precoLitro, 3)} · ${dataLonga(c.caro.data)}${c.caro.local ? ' · ' + c.caro.local : ''}`]);

    // desempenho
    const tanques = d.tanques.map(t => [t.de, t.ate, t.km, t.litros, t.n, t.kml, t.valor, t.valor > 0 ? t.valor / t.km : null, false]); // (a última coluna era "rendeu menos que os outros"; o servidor ainda conta com ela)
    let conclusao = '';
    const eg = d.etanolGasolina;
    if (eg && eg.etanol.custoKm != null && eg.gasolina.custoKm != null && eg.etanol.custoKm !== eg.gasolina.custoKm) {
      const barato = eg.etanol.custoKm < eg.gasolina.custoKm ? 'o etanol' : 'a gasolina';
      const dif = Math.abs(eg.etanol.custoKm - eg.gasolina.custoKm) / Math.max(eg.etanol.custoKm, eg.gasolina.custoKm);
      conclusao = `Neste veículo, ${barato} saiu ${dif < 0.1 ? 'um pouco ' : ''}mais ${barato === 'o etanol' ? 'barato' : 'barata'} por km.`;
    }
    const combustivel = abast.length ? [
      ['Litros abastecidos', num(c.litros, 1) + ' L'],
      ['Total em combustível', brl(c.total)],
      ['Preço médio do litro', c.precoMedio != null ? brl(c.precoMedio) : '—']
    ].concat(c.barato ? [['Mais barato', `R$ ${num(c.barato.precoLitro, 3)} · ${dataLonga(c.barato.data)}`]] : [])
      .concat(c.caro ? [['Mais caro', `R$ ${num(c.caro.precoLitro, 3)} · ${dataLonga(c.caro.data)}`]] : []) : [];

    // mês a mês: km pelo hodômetro (do último registro antes do mês até o último do mês)
    const leituras = periodo.filter(r => (r.tipo === 'abastecimento' || r.tipo === 'manutencao') && temKm(r))
      .map(r => ({ mes: r.data.slice(0, 7), km: Number(r.hodometro) }));
    let anterior = null;
    const kmMes = meses.map((m) => {
      const doMes = leituras.filter(x => x.mes === m).map(x => x.km);
      if (!doMes.length) return null;
      const fim = Math.max(...doMes);
      const ini = anterior != null ? anterior : Math.min(...doMes);
      anterior = Math.max(fim, anterior != null ? anterior : fim);
      return fim - ini > 0 ? fim - ini : null;
    });
    const somaMes = (f) => meses.map(m => Math.round(abast.filter(r => r.data.slice(0, 7) === m).reduce((s, r) => s + f(r), 0) * 1000) / 1000);

    return {
      modelo: v.modelo || '', placa: v.placa || '', de, ate, compartilhado: !!info.compartilhado,
      geradoEm: (() => { const a = info.agora || new Date(); return `${String(a.getDate()).padStart(2, '0')}/${String(a.getMonth() + 1).padStart(2, '0')}/${a.getFullYear()} ${String(a.getHours()).padStart(2, '0')}:${String(a.getMinutes()).padStart(2, '0')}`; })(),
      resumo: {
        total: g.total, qtd: periodo.length,
        kmRodados: d.kmRodados, kmIni: kms.length >= 2 ? Math.min(...kms) : null, kmFim: kms.length >= 2 ? Math.max(...kms) : null,
        kmPorDia: d.kmPorDia != null ? Math.round(d.kmPorDia) : null,
        consumo: d.consumo, nTanques: d.tanques.length,
        consumoNota: d.consumo == null ? 'precisa de 2 abastecimentos com hodômetro' : d.aproximado ? 'média aproximada' : 'de tanque cheio a tanque cheio',
        custoTotalKm: d.custoTotalKm, custoCombKm: d.custoCombKm,
        porTipo, destaques
      },
      gastos, abastecimentos,
      desempenho: {
        combustivel, tanques,
        tanqueAberto: d.tanqueAberto ? `Tanque em aberto desde ${dataLonga(d.tanqueAberto.desde)} (${plural(d.tanqueAberto.n, '1 abastecimento', '# abastecimentos')}): fecha no próximo tanque cheio.` : '',
        aproximado: d.aproximado ? d.meses.map(m => [mesLongo(m.mes), m.km, m.litros, m.n, m.kml]) : [],
        etanolGasolina: eg ? [['Etanol', eg.etanol.kml, eg.etanol.custoKm], ['Gasolina', eg.gasolina.kml, eg.gasolina.custoKm]] : [],
        conclusao
      },
      meses: { // (v30: só os últimos 24: a folha do Google nasce com 26 colunas, e com mais meses a planilha de antes não saía)
        nomes: meses.map(m => `${MES_CURTO[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`).slice(-24),
        tipos: Object.keys(NOME_PLANILHA).map(t => [NOME_PLANILHA[t], meses.map(m => Math.round(periodo.filter(r => r.tipo === t && r.data.slice(0, 7) === m).reduce((s, r) => s + valor(r), 0) * 100) / 100).slice(-24)]),
        km: kmMes.slice(-24), litros: somaMes(litros).slice(-24), combustivel: somaMes(valor).slice(-24)
      }
    };
  }

  // ------------------------------------------------------------------
  //  Telas
  // ------------------------------------------------------------------
  const R = { veiculoId: null, de: '', ate: '', atalho: '', ano: 0, aba: 'lista', abertos: new Set(), itensAbertos: new Set(), regs: [], ordem: 'recentes' };

  function limpar() {
    R.veiculoId = null; R.de = ''; R.ate = ''; R.atalho = ''; R.ano = 0; R.aba = 'lista'; R.abertos = new Set(); R.itensAbertos = new Set(); R.assinatura = '';
    $('rg-corpo').innerHTML = ''; $('rd-corpo').innerHTML = '';
  }

  /** Só o que muda as contas (a sincronização não redesenha a tela à toa, nem no meio de um arrastar). */
  function assinatura(regs) {
    const n = (x) => (x == null || x === '' ? null : Number(x));
    return JSON.stringify(regs.map(r => [r.id, r.tipo, r.data || '', n(r.valor), n(r.litros), n(r.precoLitro), n(r.hodometro), !!r.tanqueCheio,
      r.combustivel || '', r.descricao || '', !!r.excluirPendente, n(r.desconto), JSON.stringify(r.itens || [])])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
  }
  async function prepararVeiculo(dados) {
    const v = await U().veiculoAtivo(dados.veiculoId);
    if (!v) return null;
    R.regs = (await U().gastosDo(v.id));
    const ass = assinatura(R.regs);
    R.mudou = ass !== R.assinatura || R.veiculoId !== v.id;
    R.assinatura = ass;
    if (R.veiculoId !== v.id) {
      R.veiculoId = v.id;
      const p = periodoPadrao(R.regs);
      R.de = p ? p.de : '';
      R.ate = p ? p.ate : '';
      R.atalho = '';
      R.abertos = new Set();
    }
    return v;
  }
  function subtitulo(v) { return `${v.modelo} · ${v.placa}`; }

  // ---- v35: "Este mês" e "Ano", em cima do De… Até. As datas acompanham; mudou uma data à mão, nenhum dos dois fica marcado ----
  const hojeIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const contam = () => R.regs.filter(r => r.tipo !== 'galeria' && !r.excluirPendente && r.data);
  /** Os anos que têm gasto neste veículo, e sempre o de agora (é nele que a roleta abre). */
  function anosDoVeiculo() { return [...new Set(contam().map(r => r.data.slice(0, 4)).concat(hojeIso().slice(0, 4)))].filter(a => /^\d{4}$/.test(a)).sort(); }
  function usarAtalho(qual, ano, render) {
    const h = hojeIso(), pre = qual === 'mes' ? h.slice(0, 7) : String(ano), agora = h.startsWith(pre);
    if (!qual) { const p = periodoPadrao(R.regs); R.de = p.de; R.ate = p.ate; } // tocou de novo no que estava marcado: volta ao período completo
    else {
      const ultimo = contam().map(r => r.data).filter(d => d.startsWith(pre)).sort().pop() || ''; // (um gasto com a data de amanhã também entra)
      R.de = qual === 'mes' ? pre + '-01' : pre + '-01-01'; R.ate = agora ? (ultimo > h ? ultimo : h) : pre + '-12-31';
    }
    R.atalho = qual; R.ano = qual === 'ano' ? Number(ano) : 0; R.abertos = new Set(); render();
  }
  function tocarAtalho(b, render) {
    if (b.dataset.atalhoRel === 'mes') { usarAtalho(R.atalho === 'mes' ? '' : 'mes', 0, render); return; }
    escolherAno(anosDoVeiculo(), R.ano || Number(hojeIso().slice(0, 4))).then((a) => { if (a) usarAtalho('ano', a, render); });
  }
  const ALTO_ANO = 56;
  /** A roleta dos anos: arrasta para cima ou para baixo, e o do meio é o escolhido. Devolve o ano ou null. */
  function escolherAno(anos, de) {
    return new Promise((ok) => {
      App().abrirDialogo('<div class="fundo-dialogo folha-fundo"><div class="dialogo g-folha folha-ano" role="dialog" aria-label="Escolha o ano"><div class="puxador" aria-hidden="true"></div><h3>Escolha o ano</h3>' +
        `<div class="roleta-cx"><div class="roleta" id="rol-anos" tabindex="0" role="listbox" aria-label="Ano">${anos.map(a => `<button type="button" role="option" tabindex="-1" data-ano="${a}">${a}</button>`).join('')}</div></div>` +
        '<div class="botoes"><button class="botao" type="button" id="rol-nao">Cancelar</button><button class="botao primario" type="button" id="rol-sim"></button></div></div></div>', () => ok(null), { fora: true });
      const el = $('rol-anos'), bs = [...el.children]; let i = -1;
      const marcar = () => {
        const n = Math.max(0, Math.min(anos.length - 1, Math.round(el.scrollTop / ALTO_ANO))); if (n === i) return;
        if (i >= 0) { try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) { /* opcional */ } }
        i = n; bs.forEach((b, k) => { b.className = k === i ? 'on' : Math.abs(k - i) === 1 ? 'perto' : ''; b.setAttribute('aria-selected', String(k === i)); }); $('rol-sim').textContent = 'Ver ' + anos[i];
      };
      const ir = (n, liso) => el.scrollTo({ top: Math.max(0, Math.min(anos.length - 1, n)) * ALTO_ANO, behavior: liso ? 'smooth' : 'auto' });
      const fim = (a) => { App().fecharDialogo(); ok(a); };
      el.addEventListener('scroll', marcar, { passive: true });
      const comeco = anos.indexOf(String(de)); ir(comeco < 0 ? anos.length - 1 : comeco); marcar(); requestAnimationFrame(() => { ir(comeco < 0 ? anos.length - 1 : comeco); marcar(); });
      // no computador: a seta do teclado e o arrastar com o mouse (no celular, o dedo já rola)
      el.addEventListener('keydown', (e) => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); ir(i + d, true); } if (e.key === 'Enter') { e.preventDefault(); fim(Number(anos[i])); } });
      let m = null; el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') m = { y: e.clientY, s: el.scrollTop, andou: false }; });
      el.addEventListener('pointermove', (e) => { if (!m || !(e.buttons & 1)) return; if (Math.abs(e.clientY - m.y) > 4 && !m.andou) { m.andou = true; el.style.scrollSnapType = 'none'; el.setPointerCapture(e.pointerId); } if (m.andou) el.scrollTop = m.s - (e.clientY - m.y); });
      const largou = () => { if (!m) return; const a = m.andou; m = null; if (a) { el.style.scrollSnapType = ''; ir(Math.round(el.scrollTop / ALTO_ANO), true); el.dataset.arrastou = String(Date.now()); } };
      el.addEventListener('pointerup', largou); el.addEventListener('pointercancel', largou);
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-ano]'); if (!b || Date.now() - Number(el.dataset.arrastou || 0) < 250) return; const k = bs.indexOf(b); if (k === i) fim(Number(anos[i])); else ir(k, true); });
      $('rol-nao').onclick = () => fim(null); $('rol-sim').onclick = () => fim(Number(anos[i])); el.focus({ preventScroll: true });
    });
  }

  function periodoHtml(prefixo) {
    const at = (q, nome) => `<button type="button" class="${R.atalho === q ? 'on' : ''}" data-atalho-rel="${q}" aria-pressed="${R.atalho === q}">${nome}</button>`;
    return `<div class="atalhos-rel">${at('mes', 'Este mês')}${at('ano', R.atalho === 'ano' ? 'Ano ' + R.ano : 'Ano')}</div><div class="periodo">` +
      `<div><label for="${prefixo}-de">De</label><button type="button" class="campo-data" id="${prefixo}-de"></button></div>` +
      `<div><label for="${prefixo}-ate">Até</label><button type="button" class="campo-data" id="${prefixo}-ate"></button></div></div>`;
  }
  function preencherPeriodo(prefixo) {
    U().definirData($(prefixo + '-de'), R.de);
    U().definirData($(prefixo + '-ate'), R.ate);
  }
  function aoMudarPeriodo(prefixo, e, render) {
    const de = $(prefixo + '-de').value;
    const ate = $(prefixo + '-ate').value;
    R.de = de; R.ate = ate; R.atalho = ''; R.ano = 0;
    // "De" depois do "Até" (ou o contrário): o outro acompanha
    if (R.de && R.ate && R.de > R.ate) { if (e.target.id === prefixo + '-de') R.ate = R.de; else R.de = R.ate; }
    R.abertos = new Set();
    render();
  }

  // ---- Relatório (escolher Gastos ou Desempenho) ----
  async function renderMenu(dados) {
    const v = await U().veiculoAtivo(dados.veiculoId);
    if (!v) return false;
    $('rl-sub').textContent = subtitulo(v);
    return true;
  }

  // ---- Gastos ----
  async function renderGastos(dados) {
    const v = await prepararVeiculo(dados);
    if (!v) return false;
    $('rg-sub').textContent = subtitulo(v);
    if (R.mudou || !$('rg-corpo').innerHTML) desenharGastos();
    return true;
  }
  function desenharGastos() {
    const corpo = $('rg-corpo');
    if (!R.de) { corpo.innerHTML = '<div class="vazio">Nenhum gasto lançado neste veículo ainda.</div>'; return; }
    const g = calcularGastos(R.regs, R.de, R.ate);
    let html = periodoHtml('rg') +
      `<div class="abas-rel" role="tablist"><button type="button" role="tab" data-aba="lista" class="${R.aba === 'lista' ? 'ativa' : ''}">Lista</button>` +
      `<button type="button" role="tab" data-aba="grafico" class="${R.aba === 'grafico' ? 'ativa' : ''}">Gráfico</button></div>`;
    if (!g.abastecimentos.qtd && !g.manutencoes.qtd && !g.despesas.qtd) {
      html += '<div class="vazio">Nenhum gasto neste período.</div>';
    } else if (R.aba === 'lista') {
      const grupo = (chave, titulo, dadosG, cab, linha) => {
        const aberto = R.abertos.has(chave) && dadosG.qtd > 0;
        let h = `<div class="grupo${aberto ? ' aberto' : ''}"><button type="button" class="grupo-topo" data-grupo="${chave}"${dadosG.qtd ? '' : ' disabled'}>` +
          `<span>${titulo} <small>(${dadosG.qtd})</small></span><span><b>${brl(dadosG.total)}</b>${dadosG.qtd ? ` <span class="setinha">${aberto ? '▲' : '▼'}</span>` : ''}</span></button>`;
        if (aberto) h += `<div class="tab-rel ${chave}">` + cab + dadosG.itens.map(linha).join('') + '</div>'; // v34: as colunas do tamanho do que está escrito
        return h + '</div>';
      };
      const esc = App().esc;
      html += grupo('abast', '⛽ Abastecimentos', g.abastecimentos,
        '<div class="lin4 cab"><span>Data</span><span>Valor litro</span><span>Litros</span><span>Total</span></div>',
        r => `<div class="lin4 vai"${abreReg(r)}><span>${dataAA(r.data)}</span><span>${Number(r.precoLitro) > 0 ? 'R$ ' + num(r.precoLitro, 3) + '/L' : '—'}</span>` +
          `<span>${litros(r) ? num(r.litros, 3) + ' L' : '—'}</span><b>${brl(valor(r))}</b>${IR}</div>`);
      html += grupo('manut', '🔧 Manutenções', g.manutencoes,
        '<div class="lin4 cab"><span>Data</span><span>Descrição</span><span>Km</span><span>Total</span></div>',
        r => {
          // V12: com 2 itens ou mais, a lista dos itens abre logo abaixo. v34: tocando na descrição; o resto da linha abre a manutenção
          const varios = (r.itens || []).filter(i => i && i.nome).length >= 2;
          const ab = varios && R.itensAbertos.has(r.id);
          return `<div class="lin4 vai${varios ? ' tem-itens' : ''}${ab ? ' aberta' : ''}"${abreReg(r)}><span>${dataAA(r.data)}</span>` +
            (varios ? `<span class="quebra it" data-itens="${esc(r.id)}" role="button" tabindex="0" aria-expanded="${ab}"><span>${esc(nomeManutencaoRel(r))}</span><span class="seta-it">${ab ? '▲' : '▼'}</span></span>`
              : `<span class="quebra">${esc(nomeManutencaoRel(r))}</span>`) +
            `<span>${temKm(r) ? km(r.hodometro).replace(/\s*km$/, '') : '—'}</span><b>${brl(valor(r))}</b>${IR}</div>` + (ab ? caixaItensMan(r) : '');
        });
      html += grupo('desp', '🧾 Despesas', g.despesas,
        '<div class="lin3 cab"><span>Data</span><span>Tipo</span><span>Total</span></div>',
        r => `<div class="lin3 vai"${abreReg(r)}><span>${dataAA(r.data)}</span><span>${esc(NOME_TIPO[r.tipo] || r.tipo)}</span><b>${brl(valor(r))}</b>${IR}</div>`);
      html += `<div class="total-rel">Total <b>${brl(g.total)}</b></div><p class="dica centro">Arraste para o lado para ver o gráfico.</p>`;
    } else {
      const maior = Math.max(g.abastecimentos.total, g.manutencoes.total, g.despesas.total) || 1;
      const barra = (titulo, t) => {
        const pct = g.total > 0 ? Math.round(t / g.total * 100) : 0;
        return `<div class="barra-rel"><div class="barra-topo"><span>${titulo}</span><span><b>${brl(t)}</b> · ${pct}%</span></div>` +
          `<div class="trilho"><div style="width:${Math.max(t > 0 ? 2 : 0, Math.round(t / maior * 100))}%"></div></div></div>`;
      };
      html += '<div class="grafico-rel">' + barra('⛽ Abastecimentos', g.abastecimentos.total) + barra('🔧 Manutenções', g.manutencoes.total) +
        barra('🧾 Despesas', g.despesas.total) + `<div class="total-rel">Total <b>${brl(g.total)}</b></div></div>` +
        '<p class="dica centro">Arraste para o lado para ver a lista.</p>';
    }
    corpo.innerHTML = html;
    preencherPeriodo('rg');
  }
  function trocarAba(aba) {
    if (aba === R.aba) return;
    R.aba = aba;
    desenharGastos();
  }

  // ---- Desempenho ----
  async function renderDesempenho(dados) {
    const v = await prepararVeiculo(dados);
    if (!v) return false;
    $('rd-sub').textContent = subtitulo(v);
    const ordemSalva = await Banco.lerConfig('ordemDesempenho', 'recentes');
    if (ordemSalva !== R.ordem) { R.ordem = ordemSalva; R.mudou = true; }
    if (R.mudou || !$('rd-corpo').innerHTML) desenharDesempenho();
    else rolarGraficosAoFim();
    return true;
  }
  /** v33: tocar na linha abre o abastecimento; o "voltar" cai no mesmo ponto do relatório. */
  const abreReg = (r) => (r && r.id ? ` data-reg="${App().esc(r.id)}" role="button" tabindex="0"` : '');
  const IR = '<i aria-hidden="true">›</i>';
  function linhaDetalhe(r) {
    return `<div class="det-lin vai"${abreReg(r)}><span>${dataAA(r.data)}</span><span>${temKm(r) ? km(r.hodometro) : '—'}</span>` +
      `<span>${litros(r) ? num(r.litros, 1) + ' L' : '—'}</span><span>${Number(r.precoLitro) > 0 ? 'R$ ' + num(r.precoLitro, 2) + '/L' : '—'}</span><i aria-hidden="true">›</i></div>`;
  }
  const CAB_DETALHE = '<div class="det-lin cab"><span>Data</span><span>Hodômetro</span><span>Litros</span><span>Valor litro</span></div>';
  function desenharDesempenho() {
    const corpo = $('rd-corpo');
    if (!R.de) { corpo.innerHTML = '<div class="vazio">Nenhum gasto lançado neste veículo ainda.</div>'; return; }
    const d = calcularDesempenho(R.regs, R.de, R.ate);
    const aprox = d.aproximado && !d.semDados;
    const pre = aprox ? '≈ ' : '';
    let html = periodoHtml('rd');
    html += '<div class="numeros dois">' +
      `<div><small>Km rodados</small><b>${d.kmRodados != null ? km(d.kmRodados) : '—'}</b>${d.kmPorDia != null ? `<small>${num(Math.round(d.kmPorDia), 0)} km por dia</small>` : ''}</div>` +
      `<div><small>Consumo médio</small><b>${d.consumo != null ? pre + num(d.consumo, 1) + ' km/L' : '—'}</b>` +
      (d.consumo == null ? '' : aprox ? '<span class="selo aguardando">média aproximada</span>' : '<small>de tanque cheio a tanque cheio</small>') + '</div>' +
      `<div><small>Custo do combustível</small><b>${d.custoCombKm != null ? brl(d.custoCombKm) + '/km' : '—'}</b></div>` +
      `<div><small>Custo total</small><b>${d.custoTotalKm != null ? brl(d.custoTotalKm) + '/km' : '—'}</b><small>com manutenções e despesas</small></div></div>`;
    if (d.semDados) {
      html += '<div class="grupo"><p class="dica centro sem-margem">Ainda não dá para calcular o consumo: são precisos pelo menos 2 abastecimentos com o hodômetro neste período.</p></div>';
    }
    if (d.abastecimentos) {
      const c = d.combustivel;
      html += '<div class="grupo"><div class="grupo-titulo">⛽ Combustível</div>' +
        `<div class="lin2"><span>Litros abastecidos</span><b>${num(c.litros, 1)} L</b></div>` +
        `<div class="lin2"><span>Preço médio pago</span><b>${c.precoMedio != null ? brl(c.precoMedio) + '/L' : '—'}</b></div>` +
        (c.barato ? `<div class="lin2"><span>Mais barato</span><b>${brl(c.barato.precoLitro)}/L · ${dataAA(c.barato.data)}</b></div>` : '') +
        (c.caro ? `<div class="lin2"><span>Mais caro</span><b>${brl(c.caro.precoLitro)}/L · ${dataAA(c.caro.data)}</b></div>` : '') + '</div>';
    }
    if (d.etanolGasolina) {
      const eg = d.etanolGasolina;
      const custo = (x) => (x.custoKm != null ? brl(x.custoKm) + '/km' : '—');
      let conclusao = '';
      if (eg.etanol.custoKm != null && eg.gasolina.custoKm != null && eg.etanol.custoKm !== eg.gasolina.custoKm) {
        const barato = eg.etanol.custoKm < eg.gasolina.custoKm ? 'o etanol' : 'a gasolina';
        const dif = Math.abs(eg.etanol.custoKm - eg.gasolina.custoKm) / Math.max(eg.etanol.custoKm, eg.gasolina.custoKm);
        conclusao = `<div class="conclusao">✓ No seu veículo, ${barato} saiu ${dif < 0.1 ? 'um pouco ' : ''}mais ${barato === 'o etanol' ? 'barato' : 'barata'} por km.</div>`;
      }
      html += `<div class="grupo"><div class="grupo-titulo">Etanol x gasolina${aprox ? ' <span class="selo aguardando">aproximado</span>' : ''}</div>` +
        '<div class="lin3 cab"><span></span><span>Consumo</span><span>Custo</span></div>' +
        `<div class="lin3"><span>Etanol</span><span>${pre}${num(eg.etanol.kml, 1)} km/L</span><b>${custo(eg.etanol)}</b></div>` +
        `<div class="lin3"><span>Gasolina</span><span>${pre}${num(eg.gasolina.kml, 1)} km/L</span><b>${custo(eg.gasolina)}</b></div>` + conclusao + '</div>';
    }
    if (d.blocos.length >= 2) { // V11: consumo a cada ~1.000 km (valores dentro das barras e a linha da média)
      const maior = Math.max(...d.blocos.map(b => b.kml));
      const alt = Math.round(d.mediaBlocos / maior * 100);
      html += `<div class="grupo"><div class="grupo-titulo">Consumo a cada ~1.000 km${d.blocos.every(b => b.cheio) ? '' : ' <span class="selo aguardando">aproximado</span>'}</div>` +
        '<div class="rolar-graf"><div class="colunas largas">' +
        d.blocos.map(b => `<div class="col"><div class="c" style="height:${Math.max(24, Math.round(b.kml / maior * 100))}px">` +
          `<span class="vin">${num(b.kml, 1)}</span></div><span class="d">${dataAA(b.ate)}</span></div>`).join('') +
        `<div class="linha-media" style="bottom:${alt + 19}px"></div></div></div>` +
        `<div class="legenda-media"><span class="tracejado"></span> média: ${num(d.mediaBlocos, 1)} km/L</div>` +
        `<div class="como-calc">${textoDosBlocos(d.blocos)}</div></div>`;
    } else if (!d.semDados) { // v29: antes o gráfico sumia sem dizer por quê
      html += '<div class="grupo"><div class="grupo-titulo">Consumo a cada ~1.000 km</div>' + `<div class="como-calc" data-falta-blocos>${textoFaltaBlocos(d)}</div></div>`;
    }
    if (d.barras.length) {
      const maior = Math.max(...d.barras.map(b => b.kml));
      html += '<div class="grupo"><div class="grupo-titulo">Consumo de cada tanque</div><div class="rolar-graf"><div class="colunas largas">' +
        d.barras.map(b => `<div class="col"><span class="v">${num(b.kml, 1)}</span><div class="c" style="height:${Math.max(6, Math.round(b.kml / maior * 100))}px"></div>` +
          `<span class="d">${dataAA(b.data)}</span></div>`).join('') + '</div></div></div>';
    }
    if (d.tanques.length) {
      html += `<div class="grupo"><div class="grupo-titulo">Média por tanque(s) ${botaoOrdem()}</div>`;
      const abertoT = d.tanqueAberto ? `<div class="tanque em-aberto"><div><div class="tq-datas">Desde ${dataAA(d.tanqueAberto.desde)}</div>` +
        `<div class="tq-meta">${plural(d.tanqueAberto.n, '1 abastecimento', '# abastecimentos')} · fecha no próximo tanque cheio</div></div><div class="tq-kml">—</div></div>` : '';
      if (R.ordem !== 'antigos') html += abertoT; // o que ainda está aberto é o mais recente
      emOrdem(d.tanques.map((t, i) => [t, i])).forEach(([t, i]) => {
        const chave = 't' + i + '|' + t.de + '|' + t.ate;
        const podeAbrir = t.n > 1;
        const aberto = podeAbrir && R.abertos.has(chave);
        // v33: um abastecimento só: tocar abre ele; dois ou mais: abre a lista, e cada linha abre o dela
        html += `<div class="tanque${aberto ? ' aberto' : ''} abre"${podeAbrir ? ` data-abrir="${chave}" role="button" tabindex="0"` : abreReg(t.fecha)}>` +
          `<div><div class="tq-datas">${dataAA(t.de)} → ${dataAA(t.ate)}</div><div class="tq-meta">${km(t.km)} · ${num(t.litros, 1)} L · ${plural(t.n, '1 abastecimento', '# abastecimentos')}</div></div>` +
          `<div class="tq-kml">${num(t.kml, 1)} <small>km/L</small>${podeAbrir ? ` <span class="setinha">${aberto ? '▲' : '▼'}</span>` : ' <span class="tq-ir" aria-hidden="true">›</span>'}</div></div>`;
        if (aberto) {
          html += '<div class="tq-detalhe">' + CAB_DETALHE +
            `<div class="det-lin inicio"><span>${dataAA(t.inicio.data)}</span><span>${km(t.inicio.hodometro)}</span><span>início (tanque cheio)</span></div>` +
            t.itens.map(linhaDetalhe).join('') + '<div class="det-tag">⛽ tanque cheio</div></div>';
        }
      });
      if (R.ordem === 'antigos') html += abertoT;
      html += '</div>';
    } else if (!d.semDados && (d.meses.length || d.mesAberto)) {
      html += `<div class="grupo"><div class="grupo-titulo">Média aproximada por mês ${botaoOrdem()}</div>`;
      const a = d.mesAberto;
      const abertoM = a ? `<div class="tanque em-aberto"><div><div class="tq-datas">${a.juntoDeOutro ? 'Desde ' + dataAA(a.desde) : mesLongo(a.mes)}</div>` +
        `<div class="tq-meta">${num(a.litros, 1)} L · ${plural(a.n, '1 abastecimento', '# abastecimentos')} · fecha no próximo abastecimento</div></div><div class="tq-kml">—</div></div>` : '';
      if (R.ordem !== 'antigos') html += abertoM;
      emOrdem(d.meses).forEach((m) => {
        const chave = 'm' + m.mes;
        const aberto = R.abertos.has(chave);
        html += `<div class="tanque abre${aberto ? ' aberto' : ''}" data-abrir="${chave}" role="button"><div><div class="tq-datas">${mesLongo(m.mes)}</div>` +
          `<div class="tq-meta">${km(m.km)} · ${num(m.litros, 1)} L · ${plural(m.n, '1 abastecimento', '# abastecimentos')}</div></div>` +
          `<div class="tq-kml">≈ ${num(m.kml, 1)} <small>km/L</small> <span class="setinha">${aberto ? '▲' : '▼'}</span></div></div>`;
        if (aberto) html += '<div class="tq-detalhe">' + CAB_DETALHE + m.itens.map(linhaDetalhe).join('') + '</div>';
      });
      if (R.ordem === 'antigos') html += abertoM;
      html += '</div>';
    }
    corpo.innerHTML = html;
    preencherPeriodo('rd');
    rolarGraficosAoFim();
  }
  // V11: os gráficos abrem no mais recente (à direita); a pessoa arrasta para ver os de antes
  function rolarGraficosAoFim() {
    const graficos = () => document.querySelectorAll('#rd-corpo .rolar-graf');
    const marcar = (x) => x.classList.toggle('mais', x.scrollLeft > 4); // v30: o esfumado da esquerda só aparece quando há barra escondida ali
    graficos().forEach((x) => x.addEventListener('scroll', () => marcar(x), { passive: true }));
    const ir = () => graficos().forEach((x) => { x.scrollLeft = x.scrollWidth; marcar(x); });
    ir();
    requestAnimationFrame(ir);
    setTimeout(ir, 120);
  }
  // V11: ordem das listas (⇅), lembrada
  function botaoOrdem() {
    return `<button class="ordem-btn" type="button" data-ordem>⇅ ${R.ordem === 'antigos' ? 'Mais antigos primeiro' : 'Mais recentes primeiro'}</button>`;
  }
  function emOrdem(lista) { return R.ordem === 'antigos' ? lista : lista.slice().reverse(); }

  /** Telas do relatório: devolve false se o veículo não existe mais. */
  async function preparar(tela, dados) {
    if (tela === 'v-relatorio') return renderMenu(dados || {});
    if (tela === 'v-gastos') return renderGastos(dados || {});
    if (tela === 'v-desempenho') return renderDesempenho(dados || {});
    return false;
  }

  function ligar() {
    $('rl-opcoes').addEventListener('click', (e) => {
      if (e.target.closest('#rl-exportar')) { Exportar.abrir((App().dadosTela() || {}).veiculoId); return; } // V8
      const b = e.target.closest('[data-rel]');
      if (!b) return;
      limpar(); // cada vez que abre, começa no período completo
      Veiculos.ir(b.dataset.rel, { veiculoId: (App().dadosTela() || {}).veiculoId });
    });
    // Gastos: período, abas, grupos e arrastar para o lado
    const rg = $('rg-corpo');
    rg.addEventListener('click', (e) => {
      const li = e.target.closest('[data-itens]');
      if (li) { // V12: abre ou fecha os itens da manutenção
        const id = li.dataset.itens;
        if (R.itensAbertos.has(id)) R.itensAbertos.delete(id); else R.itensAbertos.add(id);
        const y = window.scrollY;
        desenharGastos();
        window.scrollTo(0, y);
        return;
      }
      const g = e.target.closest('[data-reg]'); // v34: o resto da linha abre o gasto
      if (g) { Veiculos.abrirRegistro(g.dataset.reg); return; }
      const b = e.target.closest('button');
      if (!b) return;
      if (b.classList.contains('campo-data')) { U().abrirCalendario(b); return; }
      if (b.dataset.atalhoRel) { tocarAtalho(b, desenharGastos); return; }
      if (b.dataset.aba) { trocarAba(b.dataset.aba); return; }
      if (b.dataset.grupo) {
        if (R.abertos.has(b.dataset.grupo)) R.abertos.delete(b.dataset.grupo); else R.abertos.add(b.dataset.grupo);
        desenharGastos();
      }
    });
    rg.addEventListener('change', (e) => { if (e.target.classList.contains('campo-data')) aoMudarPeriodo('rg', e, desenharGastos); });
    let toque = null;
    $('tela-v-gastos').addEventListener('touchstart', (e) => {
      toque = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, x1: e.touches[0].clientX, y1: e.touches[0].clientY } : null;
    }, { passive: true });
    $('tela-v-gastos').addEventListener('touchmove', (e) => {
      if (toque && e.touches.length === 1) { toque.x1 = e.touches[0].clientX; toque.y1 = e.touches[0].clientY; }
    }, { passive: true });
    const soltar = () => {
      if (!toque) return;
      const dx = toque.x1 - toque.x;
      const dy = toque.y1 - toque.y;
      toque = null;
      if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      trocarAba(dx < 0 ? 'grafico' : 'lista'); // para a esquerda: gráfico; para a direita: lista
    };
    $('tela-v-gastos').addEventListener('touchend', soltar, { passive: true });
    $('tela-v-gastos').addEventListener('touchcancel', soltar, { passive: true });
    // Desempenho: período e abrir os trechos
    const rd = $('rd-corpo');
    rd.addEventListener('click', (e) => {
      const b = e.target.closest('button.campo-data');
      if (b) { U().abrirCalendario(b); return; }
      const at = e.target.closest('[data-atalho-rel]'); if (at) { tocarAtalho(at, desenharDesempenho); return; } // v35
      if (e.target.closest('[data-ordem]')) { // V11: ⇅ inverte a ordem e lembra
        R.ordem = R.ordem === 'antigos' ? 'recentes' : 'antigos';
        Banco.gravarConfig('ordemDesempenho', R.ordem);
        const y = window.scrollY;
        desenharDesempenho();
        window.scrollTo(0, y);
        return;
      }
      const g = e.target.closest('[data-reg]'); // v33
      if (g) { Veiculos.abrirRegistro(g.dataset.reg); return; }
      const t = e.target.closest('[data-abrir]');
      if (!t) return;
      if (R.abertos.has(t.dataset.abrir)) R.abertos.delete(t.dataset.abrir); else R.abertos.add(t.dataset.abrir);
      const y = window.scrollY;
      desenharDesempenho();
      window.scrollTo(0, y);
    });
    rd.addEventListener('change', (e) => { if (e.target.classList.contains('campo-data')) aoMudarPeriodo('rd', e, desenharDesempenho); });
    ['rl-voltar', 'rg-voltar', 'rd-voltar'].forEach((id) => { $(id).onclick = () => App().voltar(); });
  }
  ligar();

  return {
    preparar, limpar, abaAtual: () => R.aba,
    periodoAtual: () => (R.de ? { de: R.de, ate: R.ate } : null),
    dadosPlanilha, mesesEntre, // V11
    // usados nos testes
    calcularGastos, calcularDesempenho, periodoPadrao, blocosDeConsumo, tanqueQueFecha,
    noPeriodo, ordem, diasDeUso, inicioDoUso, fimDoUso, descricaoPlanilha, trechosCheios // v30: usados pela planilha (planilha.js)
  };
})();
