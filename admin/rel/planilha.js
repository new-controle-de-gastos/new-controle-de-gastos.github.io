// Copiado do app de gastos sem mudanças (obra/copiar_rel.py): o Administrador mostra as mesmas telas (rel-ponte.js).
// =====================================================================
//  v30: A PLANILHA DO VEÍCULO (Relatório › Exportar planilha)
//  As contas e o DESENHO inteiro (textos, cores, larguras, quadros e
//  gráficos) são feitos aqui, com as mesmas contas das telas
//  (relatorio.js e pneus.js). O ajudante do Google só passa o desenho
//  para a planilha (ajudante.gs, desenharPlanilha_): para mudar a
//  planilha, basta mudar este arquivo.
//   - montar():    Resumo, Mês a mês, Gastos, Abastecimentos,
//                  Desempenho, Manutenção e Meus veículos;
//   - historico(): só o que foi feito no veículo, sem nenhum valor
//                  (para mostrar na hora de vender).
// =====================================================================
const Planilha = (() => {
  const NOME = { abastecimento: 'Abastecimento', manutencao: 'Manutenção', seguro: 'Seguro', ipva: 'IPVA', licenciamento: 'Licenciamento', multa: 'Multa', outros: 'Outros' };
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  // cores: a do gráfico, o fundo claro e a da letra de cada tipo
  const COR = {
    'Abastecimento': ['#2f6fb0', '#e6eef8', '#24588d'], 'Manutenção': ['#d9822b', '#fbeedf', '#a85c12'], 'IPVA': ['#2a9d8f', '#e2f3f1', '#1d7268'],
    'Seguro': ['#7a5cc7', '#eee9f9', '#5d43a3'], 'Licenciamento': ['#b58a12', '#f8f1dc', '#80610a'], 'Multa': ['#c0392b', '#f8e3e1', '#a02c20'], 'Outros': ['#8a96a3', '#eef0f3', '#5b6672']
  };
  const AZUL = '#1d3a5c', CINZA = '#6b7785', ZEBRA = '#f6f8fb', FUNDO_TOTAL = '#dfe8f1', LINHA = '#e3e7eb', VERDE = '#1f7a45', LARANJA = '#b45f06', FUNDO_LARANJA = '#fdebd3', APAGADO = '#8a96a3';
  // formatos dos números
  const F = {
    data: 'dd/mm/yyyy', int: '0', rs: '"R$" #,##0.00', rs0: '"R$" #,##0', rsz: '"R$" #,##0.00;-"R$" #,##0.00;"–"', km: '#,##0" km"', l: '#,##0.0" L"', m3: '#,##0.0" m³"',
    kml: '0.0" km/L"', kmlAprox: '"≈ "0.0" km/L"', pct: '0.0%', n1: '0.0'
  };

  // ------------------------------------------------------------------
  //  Números, datas e nomes
  // ------------------------------------------------------------------
  const nb = (x) => Number(x) || 0;
  const soma = (l, f) => l.reduce((s, x) => s + f(x), 0);
  const cent = (n) => Math.round(n * 100) / 100 || 0;
  const num = (n, c = 0) => { const p = nb(n).toFixed(c).split('.'); return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (p[1] ? ',' + p[1] : ''); };
  const brl = (n) => 'R$ ' + num(n, 2);
  const dBR = (iso) => String(iso || '').split('-').reverse().join('/');
  const t0 = (iso) => Date.parse(iso + 'T12:00:00Z');
  const dias = (a, b) => Math.round((t0(b) - t0(a)) / 86400000);
  const maisDias = (iso, n) => new Date(t0(iso) + n * 86400000).toISOString().slice(0, 10);
  const isoDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const mesDe = (iso) => MES[Number(iso.slice(5, 7)) - 1];
  const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const juntar = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1]);
  const conta = (n, um, varios) => num(n) + ' ' + (n === 1 ? um : varios);
  const maiusc = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  /** "3 anos e 6 meses", "8 meses", "20 dias". */
  function tempo(a, b) {
    if (!a || !b || b < a) return '';
    const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
    let m = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
    if (m < 1) { const n = dias(a, b); return !n ? 'hoje' : n === 1 ? '1 dia' : n + ' dias'; }
    const anos = Math.floor(m / 12);
    m %= 12;
    return [anos ? (anos === 1 ? '1 ano' : anos + ' anos') : '', m ? (m === 1 ? '1 mês' : m + ' meses') : ''].filter(Boolean).join(' e ');
  }

  // ---- o lugar: nome curto + cidade ("Auto Posto X — Rua tal, 949, Vila, Ourinhos, SP" → "Auto Posto X · Ourinhos-SP") ----
  function cidade(endereco) {
    const s = String(endereco || '').replace(/,?\s*Brasil\s*$/i, '').replace(/,?\s*\d{5}-?\d{3}\s*$/, '').trim();
    const m = /^(.*?)[\s]*[-,/][\s]*([A-Za-z]{2})$/.exec(s);
    if (!m) return '';
    let c = m[1].split(/\s-\s|,/).pop().trim();
    if (/\d|:/.test(c)) c = c.split(' ').pop();
    return c ? c + '-' + m[2].toUpperCase() : '';
  }
  function lugar(texto) {
    const s = String(texto || '').replace(/\s+/g, ' ').trim();
    if (!s) return { nome: '', cidade: '' };
    const i = s.indexOf(' — ');
    if (i > 0) {
      const nome = s.slice(0, i).replace(/\s+(ltda|s\/a|eireli|epp|me)\b.*$/i, '').trim() || s.slice(0, i).trim(), c = cidade(s.slice(i + 3));
      return { nome, cidade: c && semAcento(nome).includes(semAcento(c.slice(0, -3))) ? '' : c }; // "… de Ourinhos" não repete "Ourinhos-SP"
    }
    const c = /,/.test(s) ? cidade(s) : '';
    if (/^[2-9CFGHJMPQRVWX]{4,8}\+[2-9CFGHJMPQRVWX]{2,3}/i.test(s)) return { nome: 'Posto sem nome', cidade: c }; // só o código do mapa
    if (c) return { nome: s.split(/\s-\s/)[0].trim(), cidade: c };
    const p = s.split(' - ');
    return { nome: p.length === 2 && semAcento(p[0]) === semAcento(p[1]) ? p[0].trim() : s, cidade: '' };
  }
  const lugarTxt = (t) => { const l = lugar(t); return [l.nome, l.cidade].filter(Boolean).join(' · '); };

  // ---- peças e serviços: nomes parecidos contam como a mesma coisa ----
  const REGRAS = [
    [/filtro.*oleo/, 'Filtro de óleo'], [/filtro.*comb/, 'Filtro de combustível'], [/filtro.*(cabine|ar.?cond|polen)/, 'Filtro de cabine'], [/filtro.*\bar\b/, 'Filtro de ar'],
    [/\boleo\b(?!.*(bengala|freio|cambio|direcao|diferencial|hidraul|suspens|garfo))/, 'Troca de óleo'], [/\bvelas?\b/, 'Velas'], [/pastilha/, 'Pastilha de freio'],
    [/correia dentada/, 'Correia dentada'], [/alinhamento|balanceamento/, 'Alinhamento'], [/\bbateria\b/, 'Bateria'], [/amortecedor/, 'Amortecedor'], [/revisao/, 'Revisão']
  ];
  const CONHECIDAS = ['Troca de óleo', 'Filtro de óleo', 'Filtro de combustível', 'Filtro de ar', 'Filtro de cabine', 'Revisão', 'Correia dentada', 'Velas', 'Pastilha de freio', 'Amortecedor', 'Bateria', 'Alinhamento']; // na ordem em que aparecem
  const semParenteses = (n) => String(n || '').replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim();
  const ehMaoDeObra = (n) => /mao de obra/.test(semAcento(n));
  const ehPneu = (n) => /\bpneus?\b/.test(semAcento(n));
  function pecaDe(nome) {
    const s = semAcento(semParenteses(nome));
    if (!s || ehMaoDeObra(s) || ehPneu(s)) return null;
    const r = REGRAS.find(x => x[0].test(s));
    return r ? r[1] : maiusc(semParenteses(nome));
  }
  const itensDe = (r) => (r.itens || []).filter(i => i && i.nome);

  // ------------------------------------------------------------------
  //  As contas (o que cada aba mostra)
  // ------------------------------------------------------------------
  function contas(v, regs, de, ate, info) {
    const Rel = Relatorio, V = (r) => (Number(r.valor) > 0 ? Number(r.valor) : 0), L$ = (r) => (Number(r.litros) > 0 ? Number(r.litros) : 0);
    const KM = (r) => (r.hodometro != null && r.hodometro !== '' && isFinite(Number(r.hodometro)) ? Number(r.hodometro) : null);
    const agora = info.agora || new Date(), hoje = isoDe(agora);
    const todos = regs.filter(r => r.tipo !== 'galeria' && !r.excluirPendente && r.data).sort(Rel.ordem);
    const L = Rel.noPeriodo(regs, de, ate).sort(Rel.ordem);
    const d = Rel.calcularDesempenho(regs, de, ate);
    const total = cent(soma(L, V));
    // os dias de uso: do primeiro lançamento do veículo (se for depois do "De") até o "Até" (ou hoje)
    const ini = Rel.inicioDoUso(regs, de), fim = Rel.fimDoUso(regs, de, ate, agora), nDias = Rel.diasDeUso(regs, de, ate, agora), nMes = nDias / 30.4375;
    const abast = L.filter(r => r.tipo === 'abastecimento'), man = L.filter(r => r.tipo === 'manutencao'), temHod = (r) => /abastecimento|manutencao/.test(r.tipo) && KM(r) != null;
    const kms = L.filter(temHod), kmAgora = todos.filter(temHod).reduce((m, r) => Math.max(m, KM(r)), 0) || null;
    const kmDe = (a, b) => { // km rodados entre duas datas, pelo hodômetro (da última leitura antes até a última dentro)
      const antes = kms.filter(r => r.data < a).map(KM), dentro = kms.filter(r => r.data >= a && r.data <= b).map(KM);
      if (!dentro.length) return null;
      const i = antes.length ? Math.max(...antes) : Math.min(...dentro), f = Math.max(...dentro);
      return f > i ? f - i : null;
    };
    const consumoDe = (a, b) => { const t = d.tanques.filter(x => x.ate >= a && x.ate <= b); return t.length ? soma(t, x => x.km) / soma(t, x => x.litros) : null; };
    const precoDe = (l) => { const p = l.filter(r => V(r) > 0 && L$(r) > 0); return p.length ? soma(p, V) / soma(p, L$) : null; };
    const tipos = Object.keys(NOME).filter(t => L.some(r => (NOME[r.tipo] ? r.tipo : 'outros') === t)), doTipo = (l, t) => l.filter(r => (NOME[r.tipo] ? r.tipo : 'outros') === t);
    const quem = (r) => { const p = String(r.participante || '').trim(); return p || (r.meu === false ? '' : (info.eu || '')); };

    // ---- tanque a tanque: dois vizinhos que se compensam (num deles a bomba desarmou antes) não são queda de consumo ----
    const media = (l) => soma(l, x => x.km) / soma(l, x => x.litros);
    const tanques = d.tanques.map((t, i, a) => {
      const o = a.filter(x => x !== t), m = o.length ? media(o) : t.kml;
      return { de: t.de, ate: t.ate, km: t.km, litros: t.litros, n: t.n, kml: t.kml, valor: t.valor, baixo: a.length >= 2 && t.kml < m * .8, alto: a.length > 2 && t.kml > m * 1.2, par: null };
    });
    for (let i = 0; i + 1 < tanques.length; i++) {
      const a = tanques[i], b = tanques[i + 1];
      if (a.par || b.par || !((a.baixo && b.alto) || (a.alto && b.baixo))) continue;
      const o = tanques.filter(t => t !== a && t !== b);
      if (o.length < 4) continue; // com poucos tanques não dá para afirmar
      const j = media([a, b]);
      if (Math.abs(j / media(o) - 1) <= .1) a.par = b.par = j;
    }
    const trechos = Rel.trechosCheios(d);
    const melhor = trechos.length >= 2 ? trechos.reduce((m, t) => (t.kml > m.kml ? t : m)) : null, pior = trechos.length >= 2 ? trechos.reduce((m, t) => (t.kml < m.kml ? t : m)) : null;

    // ---- meses e anos ----
    let meses = Rel.mesesEntre(ini, fim);
    const comGasto = new Set(L.map(r => r.data.slice(0, 7)));
    if ([...comGasto].some(m => !meses.includes(m))) meses = [...comGasto].sort(); // (mais de 10 anos: só os meses com lançamento)
    const linha = (nome, l, a, b) => ({
      nome, porTipo: tipos.map(t => cent(soma(doTipo(l, t), V))), total: cent(soma(l, V)), km: kmDe(a, b), litros: soma(doTipo(l, 'abastecimento'), L$), preco: precoDe(doTipo(l, 'abastecimento')), kml: consumoDe(a, b)
    });
    const doMes = meses.map(m => Object.assign(linha(`${MES[Number(m.slice(5)) - 1]}/${m.slice(2, 4)}`, L.filter(r => r.data.slice(0, 7) === m), m + '-01', m + '-31'), { mes: m }));
    const anos = [...new Set(meses.map(m => m.slice(0, 4)))].map((y) => {
      const a = y + '-01-01' < ini ? ini : y + '-01-01', b = y + '-12-31' > fim ? fim : y + '-12-31', l = L.filter(r => r.data.slice(0, 4) === y), x = linha(y, l, y + '-01-01', y + '-12-31'), nm = (dias(a, b) + 1) / 30.4375;
      return Object.assign(x, { ano: y, de: a, ate: b, inteiro: a === y + '-01-01' && b === y + '-12-31', porMes: nm >= .9 ? x.total / nm : null, porKm: x.km ? x.total / x.km : null, comb: cent(soma(doTipo(l, 'abastecimento'), V)), man: cent(soma(doTipo(l, 'manutencao'), V)) });
    });
    const ini12 = maisDias(fim, -364), doze = nMes >= 13 ? soma(L.filter(r => r.data >= ini12), V) / 12 : null;

    // ---- quadro por tipo, com o custo por km de cada um ----
    const kmR = d.kmRodados;
    const porTipo = tipos.map((t) => {
      const l = doTipo(L, t), s = cent(soma(l, V));
      return { tipo: t, nome: NOME[t], n: l.length, valor: s, pct: total ? s / total : 0, km: t === 'abastecimento' ? d.custoCombKm : (d.custoTotalKm != null && kmR > 0 ? s / kmR : null) };
    }).sort((a, b) => b.valor - a.valor);

    // ---- frases curtas ----
    const nomeMan = (r) => {
      const it = itensDe(r);
      if (r.descricao || !it.length) return r.descricao ? String(r.descricao).split('\n')[0].trim() : 'Manutenção';
      const o = it.length > 2 ? it.filter(i => !ehMaoDeObra(i.nome)).sort((a, b) => nb(b.valor) - nb(a.valor)).slice(0, 2) : it;
      return o.map(i => semParenteses(i.nome)).join(', ') + (it.length > o.length ? ` e mais ${it.length - o.length}` : '');
    };
    const unidade = (r) => (r.combustivel === 'GNV' ? ' m³' : ' L');
    const umaLinha = (t) => String(t || '').split('\n').map(s => s.trim()).filter(Boolean).join(' · ');
    const desc = (r) => {
      if (r.tipo === 'abastecimento') return [r.combustivel, L$(r) ? num(r.litros, 3) + unidade(r) : '', r.tanqueCheio ? 'tanque cheio' : ''].filter(Boolean).join(' · ') || 'Abastecimento';
      if (r.tipo === 'manutencao') { const n = itensDe(r).length; return nomeMan(r) + (r.descricao && n > 1 ? ` · ${n} itens` : ''); }
      if (r.tipo === 'seguro') return [r.seguradora || 'Seguro', r.apolice ? 'apólice ' + r.apolice : '', r.validade ? 'validade ' + dBR(r.validade) : '', umaLinha(r.descricao)].filter(Boolean).join(' · ');
      return umaLinha(r.descricao) || NOME[r.tipo] || 'Outros';
    };
    const maior = L.reduce((m, r) => (V(r) > (m ? V(m) : 0) ? r : m), null);
    const doMaior = (r) => {
      const n = itensDe(r).length;
      return [brl(V(r)), NOME[r.tipo] || 'Outros', lugar(r.local).nome, r.tipo === 'seguro' ? r.seguradora : n > 1 ? n + ' itens' : r.tipo === 'manutencao' ? nomeMan(r).replace(/^Manutenção$/, '') : umaLinha(r.descricao).slice(0, 80), dBR(r.data)].filter(Boolean).join(' · ');
    };
    const comPreco = abast.filter(r => V(r) > 0 && L$(r) > 0).map(r => ({ r, p: V(r) / L$(r) }));
    const extremo = (s) => { // o litro mais barato (1) e o mais caro (-1): a data da última vez e quantas vezes
      if (new Set(comPreco.map(x => x.p.toFixed(2))).size < 2) return null;
      const e = comPreco.reduce((m, x) => (s * x.p < s * m.p ? x : m)), igual = comPreco.filter(x => Math.abs(x.p - e.p) < .005), u = igual[igual.length - 1].r;
      return [brl(e.p), dBR(u.data), lugar(u.local).nome].filter(Boolean).join(' · ') + (igual.length > 1 ? ` (${igual.length} vezes)` : '');
    };
    const caro = nMes >= 3 && total > 0 ? doMes.reduce((m, x) => (x.total > m.total ? x : m)) : null;
    const comDesc = abast.filter(r => nb(r.desconto) > 0);
    const destaques = [
      maior && ['Maior gasto', doMaior(maior)],
      caro && ['Mês mais caro', `${brl(caro.total)} · ${caro.nome}`],
      melhor && ['Melhor média', `${num(melhor.kml, 1)} km/L em ${num(melhor.km)} km · de ${dBR(melhor.de)} a ${dBR(melhor.ate)}`],
      pior && pior !== melhor && ['Pior média', `${num(pior.kml, 1)} km/L em ${num(pior.km)} km · de ${dBR(pior.de)} a ${dBR(pior.ate)}`],
      extremo(1) && ['Litro mais barato', extremo(1)], extremo(-1) && ['Litro mais caro', extremo(-1)],
      comDesc.length && ['Descontos', `${brl(soma(comDesc, r => nb(r.desconto)))} em ${conta(comDesc.length, 'abastecimento', 'abastecimentos')}`]
    ].filter(Boolean);

    // ---- o que costuma ter todo ano e não aparece ----
    const faltam = nDias >= 330 ? ['ipva', 'licenciamento', 'seguro'].filter(t => !tipos.includes(t)).map(t => NOME[t]) : [];
    const anosSem = nDias >= 330 ? ['ipva', 'licenciamento'].filter(t => tipos.includes(t)).map(t => [NOME[t],
      anos.filter(a => (a.inteiro || a.ate >= a.ano + '-06-30') && a.de <= a.ano + '-03-01' && !L.some(r => r.tipo === t && r.data.slice(0, 4) === a.ano)).map(a => a.ano)]).filter(x => x[1].length) : [];

    // ---- postos ----
    const grupos = new Map();
    abast.forEach((r) => {
      const l = lugar(r.local), nome = l.nome || 'Sem local', k = semAcento(nome);
      if (!grupos.has(k)) grupos.set(k, { nome, l: [], cidade: '' });
      const g = grupos.get(k);
      g.l.push(r);
      if (l.cidade) g.cidade = l.cidade;
    });
    const postos = [...grupos.values()].map(g => ({ nome: g.nome + (g.cidade ? ' · ' + g.cidade : ''), curto: g.nome, n: g.l.length, litros: soma(g.l, L$), valor: cent(soma(g.l, V)), media: precoDe(g.l), ultimo: precoDe([g.l[g.l.length - 1]]) })).sort((a, b) => b.valor - a.valor);

    // ---- peças e serviços: a última vez de cada uma (com todos os lançamentos do veículo, não só os do período) ----
    const pecas = new Map();
    todos.filter(r => r.tipo === 'manutencao').forEach((r) => {
      const it = itensDe(r), nomes = it.map(i => [pecaDe(i.nome), i.valor]);
      if (r.descricao && (!it.length || /revis/.test(semAcento(r.descricao))) && !nomes.some(x => x[0] === 'Revisão')) nomes.push([pecaDe(String(r.descricao).split('\n')[0]), it.length ? null : r.valor]);
      const vistos = new Set();
      nomes.forEach(([p, val]) => {
        if (!p) return;
        const k = semAcento(p);
        if (!pecas.has(k)) pecas.set(k, { nome: p, v: [], gasto: 0 });
        const g = pecas.get(k);
        g.gasto += nb(val);
        if (!vistos.has(k)) { vistos.add(k); g.v.push({ data: r.data, km: KM(r) }); }
      });
    });
    const ultimas = [...pecas.values()].filter(g => g.v.length > 1 || CONHECIDAS.includes(g.nome)).map((g) => {
      const a = g.v[0], u = g.v[g.v.length - 1], n = g.v.length, mediaKm = n > 1 && a.km != null && u.km != null && u.km > a.km ? Math.round((u.km - a.km) / (n - 1)) : null, mediaDias = n > 1 ? dias(a.data, u.data) / (n - 1) : null;
      const rodou = u.km != null && kmAgora != null && kmAgora >= u.km ? kmAgora - u.km : null;
      return { nome: g.nome, n, data: u.data, km: u.km, rodou, faz: tempo(u.data, hoje), mediaKm, mediaDias, gasto: cent(g.gasto),
        passou: CONHECIDAS.includes(g.nome) && mediaKm > 0 && ((rodou != null && rodou > mediaKm) || dias(u.data, hoje) > mediaDias) };
    }).sort((a, b) => { const o = (g) => { const i = CONHECIDAS.indexOf(g.nome); return i < 0 ? 99 : i; }; return b.n - a.n || o(a) - o(b) || (a.data < b.data ? 1 : a.data > b.data ? -1 : 0); });
    const visitas = man.slice().reverse().map((r) => {
      const itens = itensDe(r).map(i => [String(i.nome), nb(i.qtd) || 1, i.unitario != null && i.unitario !== '' ? nb(i.unitario) : null, i.valor != null && i.valor !== '' ? nb(i.valor) : null]);
      const dif = itens.length ? cent(V(r) - soma(itens, i => nb(i[3]))) : 0; // o desconto, ou o que ninguém detalhou
      return { data: r.data, local: lugarTxt(r.local), km: KM(r), titulo: r.descricao ? String(r.descricao).split('\n')[0].trim() : '', valor: V(r), itens, dif };
    });
    const gastosCom = new Map();
    man.forEach((r) => {
      const it = itensDe(r);
      (it.some(i => nb(i.valor)) ? it : [{ nome: r.descricao ? String(r.descricao).split('\n')[0] : 'Manutenção', valor: r.valor }]).forEach((i) => {
        const n = ehMaoDeObra(i.nome) ? 'Mão de obra' : ehPneu(i.nome) ? 'Pneus' : pecaDe(i.nome);
        if (n) gastosCom.set(n, (gastosCom.get(n) || 0) + nb(i.valor));
      });
    });
    const maiores = [...gastosCom.entries()].filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 7).map(x => [x[0], cent(x[1])]);

    // ---- pneus de agora (as contas são as da tela Pneus) ----
    const porTroca = new Map();
    if (typeof Pneus !== 'undefined' && Pneus._historico) {
      Object.entries(Pneus._historico(v, regs).atual).forEach(([p, e]) => { if (e) { if (!porTroca.has(e.chave)) porTroca.set(e.chave, { e, pos: [] }); porTroca.get(e.chave).pos.push(p); } });
    }
    const pneus = [...porTroca.values()].map(({ e, pos }) => ({ onde: Pneus._nomeGrupo(pos), marca: [e.marca, e.medida].filter(Boolean).join(' '), data: e.data, km: e.km, rodou: e.km != null && kmAgora != null && kmAgora >= e.km ? kmAgora - e.km : null, faz: e.data ? tempo(e.data, hoje) : '' }));

    // ---- km rodados desde o abastecimento anterior, e o consumo no que fechou o tanque ----
    const rodou = new Map();
    let ult = null;
    abast.forEach((r) => { const k = KM(r); if (k == null) return; if (ult != null && k > ult) rodou.set(r, k - ult); ult = k; });
    const fecha = new Map();
    d.tanques.forEach((t, i) => fecha.set(t.itens[t.itens.length - 1], tanques[i]));

    const eg = d.etanolGasolina;
    let conclusao = '';
    if (eg && eg.etanol.custoKm != null && eg.gasolina.custoKm != null && eg.etanol.custoKm !== eg.gasolina.custoKm) {
      const et = eg.etanol.custoKm < eg.gasolina.custoKm, dif = Math.abs(eg.etanol.custoKm - eg.gasolina.custoKm) / Math.max(eg.etanol.custoKm, eg.gasolina.custoKm);
      conclusao = `Neste veículo, ${et ? 'o etanol' : 'a gasolina'} saiu ${dif < 0.1 ? 'um pouco ' : ''}mais ${et ? 'barato' : 'barata'} por km.`;
    }
    const gnv = abast.length > 0 && abast.every(r => r.combustivel === 'GNV');
    const p = Rel.periodoPadrao(todos);
    return {
      v, de, ate, hoje, tudo: !!p && de <= p.de && ate >= p.ate, nDias, nMes, total, qtd: L.length, tipos: tipos.map(t => NOME[t]), eu: info.eu || '', compartilhado: !!info.compartilhado,
      geradoEm: `${dBR(hoje)} ${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`,
      periodo: `${dBR(de)} a ${dBR(ate)} (${tempo(de, maisDias(ate, 1))})`, usado: tempo(ini, maisDias(fim, 1)),
      titulo: [v.montadora, v.modelo, v.ano].filter(Boolean).join(' ') + (v.placa ? ' · ' + v.placa : ''),
      ficha: [v.cor, nb(v.tanque) > 0 ? 'tanque de ' + num(v.tanque, nb(v.tanque) % 1 ? 1 : 0) + ' L' : '', kmAgora ? 'hodômetro: ' + num(kmAgora) + ' km' : ''].filter(Boolean).join(' · '),
      kmR, kmAgora, consumo: d.consumo, aproximado: d.aproximado, faltaConsumo: Math.max(1, 2 - abast.filter(r => KM(r) != null).length), custoKm: d.custoTotalKm, combKm: d.custoCombKm, porMes: nMes >= .9 ? total / nMes : null, porDia: total / nDias, doze,
      kmMes: kmR && nMes >= .9 ? kmR / nMes : null, kmDia: d.kmPorDia, autonomia: d.consumo && nb(v.tanque) > 0 ? Math.round(d.consumo * nb(v.tanque) / 10) * 10 : null,
      porTipo, anos, doMes, destaques, faltam, anosSem, postos, ultimas, visitas, maiores, pneus, tanques, blocos: d.blocos, tanqueAberto: d.tanqueAberto,
      porMesAprox: d.aproximado ? d.meses : [], etanolGasolina: eg, conclusao, preco: precoDe(abast), litros: soma(abast, L$), gastoComb: cent(soma(abast, V)), fmtL: gnv ? F.m3 : F.l, unidade: gnv ? 'm³' : 'litros',
      gastos: L.map(r => ({ data: r.data, tipo: NOME[r.tipo] || 'Outros', desc: desc(r), local: lugarTxt(r.local), km: KM(r), pag: r.formaPagamento || '', quem: quem(r), valor: V(r) })),
      abast: abast.map((r) => {
        const t = fecha.get(r);
        return { data: r.data, posto: lugarTxt(r.local), comb: r.combustivel || '', litros: L$(r) || null, gnv: r.combustivel === 'GNV', bomba: nb(r.precoLitro) || null, desc: nb(r.desconto) || null, pago: V(r) > 0 && L$(r) ? V(r) / L$(r) : null, valor: V(r), km: KM(r),
          rodou: rodou.get(r) || null, cheio: !!r.tanqueCheio, kml: t ? t.kml : null, par: t ? t.par : null, baixo: t ? t.baixo : false, pag: r.formaPagamento || '' };
      })
    };
  }

  // ------------------------------------------------------------------
  //  A folha: guarda o que vai em cada célula e devolve o desenho pronto
  //  Estilo: bg (fundo), c (cor da letra), b (negrito), t (tamanho), f (formato), h (l, c ou r), q (quebra a linha)
  // ------------------------------------------------------------------
  class Folha {
    constructor(nome, cor, larguras) { Object.assign(this, { nome, cor, larguras, cel: new Map(), nl: 0, nc: larguras.length, juntas: [], bordas: new Map(), alturas: {}, graficos: [], filtro: null, congela: 0, oculta: false }); }
    _c(l, c) {
      const k = l * 1000 + c;
      let x = this.cel.get(k);
      if (!x) { this.cel.set(k, x = { v: null, e: {} }); this.nl = Math.max(this.nl, l); this.nc = Math.max(this.nc, c); }
      return x;
    }
    por(l, c, v, e) { const x = this._c(l, c); if (v !== undefined) x.v = v; if (e) Object.assign(x.e, e); return this; }
    estilo(l, c, nl, nc, e) { for (let i = 0; i < nl; i++) for (let j = 0; j < nc; j++) Object.assign(this._c(l + i, c + j).e, e); return this; }
    linha(l, c, valores, e) { valores.forEach((v, i) => this.por(l, c + i, v, Array.isArray(e) ? e[i] : e)); return this; }
    juntar(l, c, nl, nc, v, e) { this.estilo(l, c, nl, nc, e || {}); this.por(l, c, v); if (nl * nc > 1) this.juntas.push([l, c, nl, nc]); return this; }
    borda(l, c, nl, nc, lados, cor, esp) { const k = lados + '|' + cor + '|' + esp; if (!this.bordas.has(k)) this.bordas.set(k, []); this.bordas.get(k).push([l, c, nl, nc]); return this; }
    alt(l, h, n = 1) { for (let i = 0; i < n; i++) this.alturas[l + i] = h; return this; }
    grafico(g) { this.graficos.push(g); return this; }
    plano() {
      const estilos = [], indice = new Map(), v = [], e = [];
      for (let l = 1; l <= this.nl; l++) {
        const lv = [], le = [];
        for (let c = 1; c <= this.nc; c++) {
          const x = this.cel.get(l * 1000 + c);
          if (!x) { lv.push(null); le.push(-1); continue; }
          const st = Object.assign({}, x.e);
          if (typeof x.v === 'number' && !st.f) st.f = F.int;
          const k = JSON.stringify(st, Object.keys(st).sort());
          if (!indice.has(k)) { indice.set(k, estilos.length); estilos.push(st); }
          lv.push(typeof x.v === 'number' ? (isFinite(x.v) ? Math.round(x.v * 1e6) / 1e6 : null) : x.v);
          le.push(indice.get(k));
        }
        v.push(lv); e.push(le);
      }
      const h = []; // linhas seguidas com a mesma altura vão juntas
      Object.keys(this.alturas).map(Number).sort((a, b) => a - b).forEach((l) => { const u = h[h.length - 1]; if (u && u[0] + u[1] === l && u[2] === this.alturas[l]) u[1]++; else h.push([l, 1, this.alturas[l]]); });
      return { n: this.nome, cor: this.cor, w: this.larguras, h, cg: this.congela, oculta: this.oculta || undefined, v, e, est: estilos, j: this.juntas, b: [...this.bordas].map(([k, r]) => { const p = k.split('|'); return [p[0], p[1], p[2], r]; }), filtro: this.filtro || undefined, g: this.graficos };
    }
  }
  const D = (iso) => (iso ? { d: iso } : null); // data de verdade (dá para ordenar e filtrar)
  const letra = (n) => String.fromCharCode(64 + n);
  const somaVisivel = (c, l1, l2) => ({ f: `=SUBTOTAL(9,${letra(c)}${l1}:${letra(c)}${l2})` }); // soma só o que o filtro deixa aparecer
  const vazio = (x) => (x == null ? '—' : x);

  // ---- pedaços que se repetem ----
  function topo(s, titulo, sub, nc) {
    s.juntar(1, 1, 1, nc, titulo, { t: 18, b: 1, c: AZUL }).alt(1, 38);
    s.juntar(2, 1, 1, nc, sub, { c: CINZA }).alt(2, 22);
  }
  /** Cartões de números grandes (3 linhas, 2 colunas cada). item: [nome, valor, nota, cor, formato] */
  function cartoes(s, l, lista) {
    const e = ' '; // um respiro entre a barra colorida e o texto
    lista.forEach(([nome, valor, nota, cor, fmt], k) => {
      const c = 1 + k * 2, n = typeof valor === 'number';
      s.juntar(l, c, 1, 2, e + nome.toUpperCase(), { t: 9, c: CINZA, bg: ZEBRA });
      s.juntar(l + 1, c, 1, 2, n ? valor : e + valor, { t: 17, b: 1, c: cor, bg: ZEBRA, h: 'l', f: n ? (fmt.charAt(0) === '"' ? '"' + e + fmt.slice(1) : '"' + e + '"' + fmt) : '@' });
      s.juntar(l + 2, c, 1, 2, e + (nota || ''), { t: 9, c: '#66727e', bg: ZEBRA });
      s.borda(l, c, 3, 1, 'l', cor, 'grossa');
    });
    s.alt(l, 24).alt(l + 1, 34).alt(l + 2, 24);
  }
  function secao(s, l, texto, nc) { s.juntar(l, 1, 1, nc, texto, { t: 13, b: 1, c: AZUL }).alt(l, 28); }
  function cabecalho(s, l, c, nomes, al, alt = 26) { nomes.forEach((n, i) => s.por(l, c + i, n, { bg: AZUL, c: '#ffffff', b: 1, h: al[i] })); s.alt(l, alt); }
  /** Linhas com zebra. cols: [alinhamento, formato]; devolve a linha seguinte. */
  function corpo(s, l, c, linhas, al, fmt, alt = 23) {
    linhas.forEach((x, i) => { x.forEach((v, j) => s.por(l + i, c + j, v, { bg: i % 2 ? ZEBRA : '#ffffff', h: al[j], f: fmt[j] })); s.alt(l + i, alt); });
    if (linhas.length) s.borda(l, c, linhas.length, linhas[0].length, 'bh', LINHA, 'fina');
    return l + linhas.length;
  }
  function total(s, l, c, valores, al, fmt, alt = 24, e) {
    valores.forEach((v, j) => s.por(l, c + j, v, Object.assign({ bg: FUNDO_TOTAL, b: 1, h: al[j], f: fmt[j] }, e)));
    s.borda(l, c, 1, valores.length, 't', AZUL, 'media').alt(l, alt);
  }
  function nota(s, l, texto, nc) { s.juntar(l, 1, 1, nc, texto, { c: CINZA, q: 1 }).alt(l, texto.length > nc * 15 + 5 ? 36 : 20); }
  const tabelaVazia = (s, l, texto, nc) => { s.juntar(l, 1, 1, nc, texto, { c: CINZA }); };

  /** Os números que os gráficos leem ficam numa aba escondida. */
  function novosDados() {
    const s = new Folha('Dados dos gráficos', '#c9d1da', []);
    s.oculta = true;
    let col = 1;
    return { folha: s, tabela(cab, linhas, fmts) {
      const c = col;
      s.linha(1, c, cab, { b: 1 });
      linhas.forEach((x, i) => x.forEach((v, j) => s.por(2 + i, c + j, v, { f: fmts[j] })));
      col += cab.length + 1;
      return [['dados', 1, c, linhas.length + 1, cab.length]];
    } };
  }

  // ------------------------------------------------------------------
  //  As abas
  // ------------------------------------------------------------------
  function abaResumo(d, dados) {
    const s = new Folha('Resumo', AZUL, [128, 104, 112, 104, 112, 112, 112, 112, 112, 112]);
    topo(s, d.titulo, d.ficha, 10);
    s.estilo(2, 1, 1, 10, { t: 11, c: '#33424f' });
    s.juntar(3, 1, 1, 10, `Período: ${d.periodo} · gerado em ${d.geradoEm}${d.eu ? ' por ' + d.eu : ''}${d.compartilhado ? ' · veículo compartilhado (soma os gastos de todos)' : ''}`, { c: CINZA }).alt(3, 20).alt(4, 12);
    const aprox = d.aproximado && d.consumo != null;
    cartoes(s, 5, [
      ['Total gasto', d.total, conta(d.qtd, 'lançamento', 'lançamentos'), AZUL, F.rs],
      d.porMes != null ? ['Por mês, em média', d.porMes, d.doze != null ? 'últimos 12 meses: ' + brl(d.doze) : brl(d.porDia) + ' por dia', '#5b6b7a', F.rs]
        : ['Por dia, em média', d.porDia, 'por mês: só com 1 mês de uso', '#5b6b7a', F.rs],
      ['Km rodados', vazio(d.kmR), d.kmR == null ? 'faltam 2 hodômetros' : d.kmMes ? num(d.kmMes) + ' km por mês' : num(d.kmDia) + ' km por dia', '#2f6fb0', F.km],
      ['Consumo médio', vazio(d.consumo), d.consumo == null ? (d.faltaConsumo === 1 ? 'falta 1 abastecimento' : 'faltam 2 abastecimentos') : d.autonomia ? 'tanque cheio roda uns ' + num(d.autonomia) + ' km' : aprox ? 'média aproximada' : '', VERDE, aprox ? F.kmlAprox : F.kml],
      ['Custo por km', vazio(d.custoKm), d.custoKm == null ? 'aparece com o consumo' : d.combKm != null && d.custoKm - d.combKm > 0.005 ? 'só combustível: ' + brl(d.combKm) : d.combKm != null ? 'tudo é combustível' : 'sem abastecimentos', '#d9822b', F.rs]
    ]);
    s.alt(8, 14);
    // para onde foi o dinheiro
    const al = ['l', 'c', 'r', 'r', 'r'], fm = ['@', F.int, F.rs, F.pct, F.rs];
    cabecalho(s, 9, 1, ['Tipo de gasto', 'Lançamentos', 'Valor', '% do total', 'Por km'], al);
    let l = corpo(s, 10, 1, d.porTipo.map(t => [t.nome, t.n, t.valor, t.pct, vazio(t.km)]), al, fm);
    d.porTipo.forEach((t, i) => s.estilo(10 + i, 1, 1, 1, { c: COR[t.nome][2], b: 1 }));
    total(s, l, 1, ['Total', d.qtd, d.total, d.total ? 1 : 0, vazio(d.custoKm)], al, fm);
    // destaques
    l += 2;
    if (d.destaques.length) {
      s.juntar(l, 1, 1, 5, 'Destaques', { bg: AZUL, c: '#ffffff', b: 1 }).alt(l, 26);
      d.destaques.forEach((x, i) => {
        const k = l + 1 + i, bg = i % 2 ? ZEBRA : '#ffffff';
        s.por(k, 1, x[0], { bg, b: 1, c: AZUL }).juntar(k, 2, 1, 4, x[1], { bg, q: 1 }).alt(k, x[1].length > 66 ? 36 : 23);
      });
      l += 1 + d.destaques.length;
    }
    // à direita: a rosca (2 tipos ou mais) ou onde o dinheiro ficou (um tipo só)
    const comValor = d.porTipo.filter(t => t.valor > 0);
    if (comValor.length >= 2) {
      s.grafico({ t: 'PIE', f: [['', 10, 1, comValor.length, 1], ['', 10, 3, comValor.length, 1]], p: [9, 6, 16, 0], o: { title: 'Para onde foi o dinheiro', pieHole: .55, pieSliceText: 'percentage', colors: comValor.map(t => COR[t.nome][0]), legend: { position: 'right' }, width: 540, height: 300 } });
    } else if (d.postos.length >= 2) {
      s.grafico({ t: 'BAR', cab: 1, f: dados.tabela(['Posto', 'Gastou'], d.postos.slice(0, 6).map(p => [p.curto, p.valor]), ['@', F.rs0]), p: [9, 6, 16, 0], o: { title: 'Onde o dinheiro ficou (R$ por posto)', colors: ['#2f6fb0'], legend: { position: 'none' }, series: { 0: { dataLabel: 'value' } }, width: 540, height: 300 } });
    }
    // ano a ano
    l = Math.max(l, 23) + 1;
    if (d.anos.length >= 2) {
      const a2 = ['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r'], f2 = ['@', F.rsz, F.rsz, F.rsz, F.rs, F.rs, F.km, F.kml, F.rs, F.rs], s2 = (k) => soma(d.anos, a => a[k]);
      secao(s, l, 'Ano a ano', 10);
      cabecalho(s, l + 1, 1, ['Ano', 'Combustível', 'Manutenção', 'Outros gastos', 'Total', 'Por mês', 'Km rodados', 'Consumo', 'Custo por km', 'Litro (média)'], a2);
      const nomeAno = (a) => a.ano + (a.de.slice(5) !== '01-01' ? ' · desde ' + mesDe(a.de) : a.ate.slice(5) !== '12-31' ? ' · até ' + mesDe(a.ate) : '');
      const f = corpo(s, l + 2, 1, d.anos.map(a => [nomeAno(a), a.comb, a.man, cent(a.total - a.comb - a.man), a.total, a.porMes, a.km, a.kml, a.porKm, a.preco]), a2, f2);
      s.estilo(l + 2, 1, d.anos.length, 1, { b: 1 }).estilo(l + 2, 5, d.anos.length, 1, { b: 1 });
      total(s, f, 1, ['Tudo', s2('comb'), s2('man'), cent(d.total - s2('comb') - s2('man')), d.total, d.porMes, d.kmR, d.aproximado ? null : d.consumo, d.custoKm, d.preco], a2, f2);
      l = f + 2;
    }
    if (d.doMes.length >= 3 && d.total > 0) {
      const u = d.doMes.slice(-12), us = d.tipos.map((t, i) => [t, i]).filter(x => u.some(m => m.porTipo[x[1]] > 0));
      s.grafico({ t: 'COLUMN', cab: 1, f: dados.tabela(['Mês'].concat(us.map(x => x[0])), u.map(m => [m.nome].concat(us.map(x => m.porTipo[x[1]]))), ['@'].concat(us.map(() => F.rs0))), p: [l, 1, 0, 0],
        o: { title: 'Gasto por mês' + (d.doMes.length > 12 ? ' · últimos 12 meses' : ''), isStacked: true, colors: us.map(x => COR[x[0]][0]), legend: { position: us.length > 1 ? 'top' : 'none' }, width: 1116, height: 260 } });
      l += 13;
    }
    const p = d.faltam.length ? [juntar(d.faltam) + ' (nenhum no período)'] : [];
    d.anosSem.forEach(x => p.push(x[0] + ' de ' + juntar(x[1])));
    if (p.length) s.juntar(l, 1, 1, 10, `ℹ️ O que não aparece neste relatório: ${p.join('; ')}. Se você pagou, vale lançar: sem isso o custo por km fica menor do que o de verdade.`, { bg: '#fff8e1', c: '#6b5300', q: 1 }).alt(l, 40);
    return s;
  }

  /** Uma linha por mês, o mais novo em cima, com o total de cada ano. */
  function abaMeses(d) {
    const nt = d.tipos.length, nc = nt + 6, junta = Math.max(nc, 8), rep = (x) => d.tipos.map(() => x);
    const s = new Folha('Mês a mês', '#d9822b', [112].concat(rep(112), [118, 108, 92, 108, 104]));
    topo(s, 'Mês a mês', 'O mês mais novo fica em cima. Quanto mais forte a cor, maior o gasto daquele tipo. Período: ' + d.periodo, junta);
    const al = ['l'].concat(rep('r'), ['r', 'r', 'r', 'r', 'r']), fm = ['@'].concat(rep(F.rsz), [F.rsz, F.km, d.fmtL, F.rs, F.kml]);
    cabecalho(s, 3, 1, ['Mês'].concat(d.tipos, ['Total', 'Km rodados', d.unidade === 'm³' ? 'm³' : 'Litros', 'Litro (média)', 'Consumo']), al);
    s.congela = 3;
    const maior = d.tipos.map((_, i) => d.doMes.reduce((x, m) => Math.max(x, m.porTipo[i]), 0)), linha = (x, nome) => [nome].concat(x.porTipo, [x.total, x.km, x.litros || null, x.preco, x.kml]);
    let l = 4;
    d.anos.slice().reverse().forEach((a) => {
      if (d.anos.length > 1) { total(s, l, 1, linha(a, a.ano), al, fm, 26, { c: AZUL }); l++; }
      d.doMes.filter(m => m.mes.slice(0, 4) === a.ano).reverse().forEach((m) => {
        linha(m, m.nome).forEach((v, j) => s.por(l, 1 + j, v, { h: al[j], f: fm[j], c: '#1f2a36' }));
        m.porTipo.forEach((v, i) => s.estilo(l, 2 + i, 1, 1, v > 0 ? { bg: misturar('#ffffff', COR[d.tipos[i]][0], .07 + (maior[i] ? v / maior[i] : 0) * .36) } : { c: '#aab3bd' }));
        s.estilo(l, nt + 2, 1, 1, { b: 1 }).borda(l, 1, 1, nc, 'b', LINHA, 'fina').alt(l, 22);
        l++;
      });
    });
    total(s, l, 1, ['Tudo'].concat(d.tipos.map((_, i) => cent(soma(d.doMes, m => m.porTipo[i]))), [d.total, d.kmR, d.litros || null, d.preco, d.aproximado ? null : d.consumo]), al, fm, 26);
    nota(s, l + 1, 'Km rodados: pelo hodômetro. Consumo: só nos meses em que um tanque cheio fechou a conta.', junta);
    return s;
  }
  function misturar(a, b, t) { // a cor fica mais forte conforme t (0 a 1)
    const x = (c) => [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16)), pa = x(a), pb = x(b);
    return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * Math.max(0, Math.min(1, t))).toString(16).padStart(2, '0')).join('');
  }

  function abaGastos(d) {
    const g = d.gastos.slice().reverse(), n = g.length, pag = g.some(x => x.pag), quem = new Set(g.map(x => x.quem)).size > 1;
    const cols = [['Data', 98, 'c', F.data, x => D(x.data)], ['Tipo', 128, 'l', '@', x => x.tipo], ['Descrição', 360, 'l', '@', x => x.desc], ['Local', 320, 'l', '@', x => x.local], ['Hodômetro', 118, 'r', F.km, x => x.km]]
      .concat(pag ? [['Pagamento', 118, 'c', '@', x => x.pag]] : [], quem ? [['Lançado por', 170, 'l', '@', x => x.quem]] : [], [['Valor', 118, 'r', F.rs, x => x.valor]]), nc = cols.length;
    const s = new Folha('Gastos', '#2f6fb0', cols.map(c => c[1]));
    topo(s, 'Todos os gastos', 'O mais novo fica em cima. Toque na setinha do título para filtrar: o total soma só o que aparece.' + (d.visitas.length ? ' As peças de cada oficina estão na aba Manutenção.' : ''), nc);
    lista(s, cols, g, ['Total', null, conta(n, 'lançamento', 'lançamentos')], { Valor: 1 });
    g.forEach((x, i) => s.estilo(5 + i, 2, 1, 1, { bg: COR[x.tipo][1], c: COR[x.tipo][2], b: 1 }));
    s.estilo(5, nc, n, 1, { b: 1 });
    return s;
  }
  /** Lista com o total em cima (linha 3), o título com o filtro (linha 4) e os dados. somas: { coluna: 1 (soma o que aparece) ou o valor } */
  function lista(s, cols, dados, comeco, somas) {
    const n = dados.length, al = cols.map(c => c[2]), nc = cols.length;
    total(s, 3, 1, cols.map((c, i) => (i < comeco.length && !(c[0] in somas) ? comeco[i] : c[0] in somas ? (somas[c[0]] === 1 ? somaVisivel(i + 1, 5, 4 + n) : somas[c[0]]) : null)), al, cols.map((c, i) => (i < comeco.length ? '@' : c[3])), 26);
    cabecalho(s, 4, 1, cols.map(c => c[0]), al.map(x => (x === 'r' ? 'c' : x)));
    s.congela = 4;
    corpo(s, 5, 1, dados.map(x => cols.map(c => c[4](x))), al, cols.map(c => c[3]), 22);
    s.filtro = [4, 1, n + 1, nc];
  }

  function abaAbastecimentos(d) {
    const a = d.abast.slice().reverse(), n = a.length, temDesc = a.filter(x => x.desc).length >= n * .1, temPag = a.some(x => x.pag), um = a.every(x => x.comb === a[0].comb) && a[0].comb, preco = temDesc ? 'Pagou por litro' : 'Valor do litro';
    const cols = [['Data', 98, 'c', F.data, x => D(x.data)], ['Posto', 320, 'l', '@', x => x.posto]]
      .concat(um ? [] : [['Combustível', 134, 'l', '@', x => x.comb]], [['Litros', 86, 'r', d.fmtL, x => x.litros]],
        temDesc ? [['Na bomba', 112, 'r', F.rs, x => x.bomba], ['Desconto', 108, 'r', F.rs, x => x.desc]] : [],
        [[preco, 132, 'r', F.rs, x => x.pago], ['Valor', 104, 'r', F.rs, x => x.valor], ['Hodômetro', 118, 'r', F.km, x => x.km], ['Rodou', 92, 'r', F.km, x => x.rodou], ['Tanque', 94, 'c', '@', x => (x.cheio ? 'cheio' : '')], ['Consumo', 108, 'r', F.kml, x => x.kml]],
        temPag ? [['Pagamento', 118, 'c', '@', x => x.pag]] : []), ix = (t) => cols.findIndex(c => c[0] === t) + 1;
    const s = new Folha('Abastecimentos', '#2a9d8f', cols.map(c => c[1]));
    topo(s, 'Abastecimentos' + (um ? ' · ' + um : ''), '"Rodou" é desde o abastecimento anterior. O consumo aparece quando o tanque é cheio, contando desde o último tanque cheio.', cols.length);
    lista(s, cols, a, ['Total', conta(n, 'abastecimento', 'abastecimentos')], { Litros: 1, Desconto: 1, [preco]: d.preco, Valor: 1, Rodou: 1, Consumo: d.aproximado ? null : d.consumo });
    a.forEach((x, i) => {
      const l = 5 + i;
      if (x.gnv && d.fmtL !== F.m3 && x.litros) s.estilo(l, ix('Litros'), 1, 1, { f: F.m3 });
      if (x.cheio) s.estilo(l, ix('Tanque'), 1, 1, { c: VERDE, b: 1 });
      if (x.kml != null) s.estilo(l, ix('Consumo'), 1, 1, x.par ? { c: '#7a8794' } : x.baixo ? { c: LARANJA, bg: FUNDO_LARANJA, b: 1 } : { c: VERDE, b: 1 });
    });
    s.estilo(5, ix('Valor'), n, 1, { b: 1 });
    return s;
  }

  function abaDesempenho(d, dados) {
    const s = new Folha('Desempenho', VERDE, [100, 100, 100, 92, 100, 104, 104, 96, 24]), aprox = d.aproximado && d.consumo != null;
    topo(s, 'Desempenho', `Período: ${d.periodo} · ${d.tanques.length ? 'contas de tanque cheio a tanque cheio' : 'média aproximada: nenhum trecho começou e terminou com o tanque cheio'}`, 8);
    s.alt(3, 10);
    cartoes(s, 4, [
      ['Consumo médio', vazio(d.consumo), d.consumo == null ? (d.faltaConsumo === 1 ? 'falta 1 abastecimento' : 'faltam 2 abastecimentos') : aprox ? 'média aproximada' : conta(d.tanques.length, 'tanque medido', 'tanques medidos'), VERDE, aprox ? F.kmlAprox : F.kml],
      ['Com o tanque cheio', vazio(d.autonomia), d.autonomia ? 'é o que ele roda, mais ou menos' : 'precisa do tamanho do tanque', '#2f6fb0', F.km],
      ['Combustível por km', vazio(d.combKm), d.combKm ? 'R$ ' + num(d.combKm * 100) + ' a cada 100 km' : '', '#7a5cc7', F.rs],
      [d.unidade === 'm³' ? 'm³, em média' : 'Litro, em média', vazio(d.preco), num(d.litros) + ' ' + d.unidade + ' · ' + brl(d.gastoComb), '#d9822b', F.rs]
    ]);
    s.alt(7, 14);
    let l = 8;
    if (d.postos.length) {
      const al = ['l', 'l', 'l', 'c', 'r', 'r', 'r', 'r'];
      secao(s, l, 'Onde abasteceu', 8);
      cabecalho(s, l + 1, 1, ['Posto', null, null, 'Vezes', 'Litros', 'Gastou', 'Litro (média)', 'Último preço'], al);
      s.juntas.push([l + 1, 1, 1, 3]);
      l = corpo(s, l + 2, 1, d.postos.slice(0, 7).map(p => [p.nome, null, null, p.n, p.litros || null, p.valor, p.media, p.ultimo]), al, ['@', '@', '@', F.int, d.fmtL, F.rs, F.rs, F.rs]);
      d.postos.slice(0, 7).forEach((_, i) => s.juntas.push([l - 1 - i, 1, 1, 3]));
      const resto = d.postos.slice(7);
      if (resto.length) { nota(s, l, `E mais ${conta(resto.length, 'posto', 'postos')}: ${brl(soma(resto, p => p.valor))} em ${conta(soma(resto, p => p.n), 'vez', 'vezes')}.`, 8); l++; }
      l++;
    }
    if (d.etanolGasolina) {
      const eg = d.etanolGasolina, al = ['l', 'r', 'r'];
      secao(s, l, 'Etanol × gasolina' + (d.aproximado ? ' (aproximado)' : ''), 8);
      cabecalho(s, l + 1, 1, ['Combustível', 'Consumo', 'Por km'], al);
      l = corpo(s, l + 2, 1, [['Etanol', eg.etanol.kml, vazio(eg.etanol.custoKm)], ['Gasolina', eg.gasolina.kml, vazio(eg.gasolina.custoKm)]], al, ['@', F.kml, F.rs]);
      s.estilo(l - 2, 1, 2, 1, { b: 1 }).estilo(l - 2, 3, 2, 1, { b: 1 });
      if (d.conclusao) { s.juntar(l, 1, 1, 8, '✓ ' + d.conclusao, { bg: '#e8f5ec', c: '#1f5f38', b: 1 }).alt(l, 24); l++; }
      l++;
    }
    if (d.tanques.length) {
      const al = ['c', 'c', 'r', 'r', 'c', 'r', 'r', 'r'], T = d.tanques.slice().reverse();
      secao(s, l, 'Tanque a tanque', 8);
      cabecalho(s, l + 1, 1, ['De', 'Até', 'Km rodados', 'Litros', 'Abastec.', 'Consumo', 'Valor', 'Por km'], al);
      l = corpo(s, l + 2, 1, T.map(t => [D(t.de), D(t.ate), t.km, t.litros, t.n, t.kml, t.valor || null, t.valor > 0 ? t.valor / t.km : null]), al, [F.data, F.data, F.km, d.fmtL, F.int, F.kml, F.rs, F.rs], 22);
      T.forEach((t, i) => s.estilo(l - T.length + i, 6, 1, 1, t.par ? { c: '#7a8794', bg: '#eef0f3' } : t.baixo ? { c: LARANJA, bg: FUNDO_LARANJA, b: 1 } : { c: VERDE, b: 1 }));
      const nt = [];
      if (T.some(t => t.par)) nt.push('Em cinza: dois tanques vizinhos que se compensam (a bomba desarmou antes em um deles). Somados, dão a média normal: não é defeito.');
      if (T.some(t => t.baixo && !t.par)) nt.push('Em laranja: rendeu menos de 80% da média dos outros.');
      if (d.tanqueAberto) nt.push(`Tanque em aberto desde ${dBR(d.tanqueAberto.desde)}: fecha no próximo tanque cheio.`);
      if (nt.length) nota(s, l, nt.join(' '), 8);
    } else if (d.porMesAprox.length) {
      const al = ['l', 'r', 'r', 'c', 'r'];
      secao(s, l, 'Média aproximada por mês', 8);
      cabecalho(s, l + 1, 1, ['Mês', 'Km rodados', 'Litros', 'Abastec.', 'Consumo'], al);
      l = corpo(s, l + 2, 1, d.porMesAprox.slice().reverse().map(m => [`${MES[Number(m.mes.slice(5)) - 1]}/${m.mes.slice(2, 4)}`, m.km, m.litros, m.n, m.kml]), al, ['@', F.km, d.fmtL, F.int, F.kmlAprox], 22);
      nota(s, l, 'Para a conta certa, marque "Tanque cheio" quando completar o tanque.', 8);
    } else {
      nota(s, l, 'O consumo aparece com 2 abastecimentos com o hodômetro.', 8);
    }
    // à direita: o consumo a cada ~1.000 km (os mesmos trechos do gráfico do app) e o preço do litro
    const comBlocos = d.blocos.length >= 2, certo = d.blocos.every(b => b.cheio);
    if (comBlocos) {
      const cols = d.blocos.slice(-24), ate = (b) => (d.nMes < 6 ? 'até ' + b.ate.slice(8, 10) + '/' + b.ate.slice(5, 7) : mesDe(b.ate) + '/' + b.ate.slice(2, 4)), nomes = cols.map(ate);
      nomes.forEach((n, i) => { if (nomes.indexOf(n) !== i) nomes[i] = `${n} (${nomes.slice(0, i).filter(x => x.split(' (')[0] === n).length + 1})`; }); // dois trechos no mesmo mês
      s.grafico({ t: 'COLUMN', cab: 1, f: dados.tabela(['Até', 'km/L'], cols.map((b, i) => [nomes[i], b.kml]), ['@', F.n1]), p: [4, 10, 6, 0],
        o: { title: `Consumo a cada ~1.000 km (km/L)${certo ? '' : ', aproximado'}${d.consumo ? ' · média ' + num(d.consumo, 1) : ''}`, colors: [VERDE], legend: { position: 'none' }, series: { 0: { dataLabel: 'value' } }, vAxes: { 0: { viewWindow: { min: 0 } } }, width: 520, height: 280 } });
    }
    const pr = d.abast.filter(x => x.pago);
    if (pr.length >= 4) {
      s.grafico({ t: 'LINE', cab: 1, f: dados.tabela(['Data', 'R$ por litro'], pr.map(x => [D(x.data), Math.round(x.pago * 1000) / 1000]), [F.data, F.rs]), p: comBlocos ? [16, 10, 6, 30] : [4, 10, 6, 0],
        o: { title: 'Quanto pagou no litro · último: ' + brl(pr[pr.length - 1].pago), colors: ['#2f6fb0'], legend: { position: 'none' }, pointSize: pr.length > 30 ? 3 : 6, width: 520, height: 260 } });
    }
    return s;
  }

  function abaManutencao(d, dados) {
    const s = new Folha('Manutenção', '#a85c12', [300, 66, 104, 108, 100, 140, 160, 108]);
    topo(s, 'Manutenção · ' + brl(soma(d.visitas, v => v.valor)), conta(d.visitas.length, 'manutenção', 'manutenções') + ' no período' + (d.kmAgora ? ` · hodômetro de agora: ${num(d.kmAgora)} km` : ''), 8);
    s.alt(3, 10);
    let l = 4;
    if (d.ultimas.length) {
      const al = ['l', 'c', 'c', 'r', 'r', 'c', 'c', 'r'], U = d.ultimas.slice(0, 14);
      const dura = (u) => (u.mediaKm ? `${num(u.mediaKm)} km · ${conta(Math.max(1, Math.round(u.mediaDias / 30.44)), 'mês', 'meses')}` : u.n === 1 ? '1ª vez' : '—');
      secao(s, l, 'Quando foi a última vez de cada coisa', 8);
      cabecalho(s, l + 1, 1, ['Peça ou serviço', 'Vezes', 'Última vez', 'Hodômetro', 'Já rodou', 'Faz', 'Costuma durar', 'Já gastou'], al);
      l = corpo(s, l + 2, 1, U.map(u => [u.nome, u.n, D(u.data), u.km, u.rodou, u.faz, dura(u), u.gasto || null]), al, ['@', F.int, F.data, F.km, F.km, '@', '@', F.rs]);
      U.forEach((u, i) => {
        const k = l - U.length + i;
        s.estilo(k, 1, 1, 1, { b: 1 });
        if (u.passou) s.estilo(k, 5, 1, 2, { bg: FUNDO_LARANJA, c: LARANJA, b: 1 });
        if (!u.mediaKm) s.estilo(k, 7, 1, 1, { c: APAGADO });
      });
      const nt = [];
      if (U.some(u => u.passou)) nt.push('Em laranja: já passou do que costuma durar neste veículo (pelo que está lançado).');
      if (!d.tudo) nt.push('Este quadro conta todos os lançamentos do veículo, não só os do período.');
      if (nt.length) { nota(s, l, nt.join(' '), 8); s.alt(l, 20); l++; }
      l++;
    }
    if (d.pneus.length) {
      const al = ['l', 'l', 'l', 'l', 'c', 'r', 'r', 'c'];
      secao(s, l, 'Pneus de agora', 8);
      cabecalho(s, l + 1, 1, ['Pneu', 'Marca e medida', null, null, 'Colocado em', 'Hodômetro', 'Já rodou', 'Faz'], al);
      l = corpo(s, l + 2, 1, d.pneus.map(p => [p.onde, p.marca || '—', null, null, D(p.data), p.km, p.rodou, p.faz]), al, ['@', '@', '@', '@', F.data, F.km, F.km, '@']);
      for (let i = 0; i <= d.pneus.length; i++) s.juntas.push([l - 1 - i, 2, 1, 3]);
      s.estilo(l - d.pneus.length, 1, d.pneus.length, 1, { b: 1 });
      l++;
    }
    if (!d.visitas.length) return s;
    secao(s, l, 'Tudo o que foi feito, item por item', 4);
    cabecalho(s, l + 1, 1, ['Peça ou serviço', 'Qtd.', 'Cada um', 'Valor'], ['l', 'c', 'r', 'r']);
    if (d.maiores.length >= 3) {
      s.grafico({ t: 'BAR', cab: 1, f: dados.tabela(['Peça ou serviço', 'Gastou'], d.maiores, ['@', F.rs0]), p: [l + 1, 5, 18, 0],
        o: { title: 'No que mais gastou', colors: ['#d9822b'], legend: { position: 'none' }, series: { 0: { dataLabel: 'value' } }, width: 488, height: 60 + 40 * d.maiores.length } });
    }
    l += 2;
    const fq = '#,##0.##';
    d.visitas.forEach((v) => {
      const t = [dBR(v.data), v.titulo, v.local, v.km != null ? num(v.km) + ' km' : ''].filter(Boolean).join(' · '), e = { bg: '#fbeedf', b: 1, c: '#8a4a0c' };
      s.juntar(l, 1, 1, 3, t, Object.assign({ q: 1 }, e)).por(l, 4, v.valor, Object.assign({ f: F.rs, h: 'r' }, e)).alt(l, t.length > 66 ? 40 : 25);
      l++;
      const linhas = v.itens.concat(v.dif <= -0.01 ? [['Desconto', null, null, v.dif]] : v.dif >= 0.01 && v.itens.some(i => i[3] != null) ? [['Não detalhado nos itens', null, null, v.dif]] : []);
      linhas.forEach((i) => {
        const longo = i[0].length > 46;
        s.por(l, 1, '   ' + i[0], { h: 'l', q: longo ? 1 : undefined }).por(l, 2, i[1], { h: 'c', f: nb(i[1]) % 1 ? fq : F.int }).por(l, 3, i[2], { h: 'r', f: F.rsz }).por(l, 4, i[3], { h: 'r', f: i[3] < 0 ? '"− R$" #,##0.00;"− R$" #,##0.00' : F.rsz }).alt(l, longo ? 36 : 21);
        l++;
      });
      if (linhas.length) s.borda(l - linhas.length, 1, linhas.length, 4, 'bh', '#eef0f3', 'fina');
    });
    return s;
  }

  /** Os veículos lado a lado, cada um com o seu período. */
  function abaVeiculos(lista, d) {
    const n = lista.length, s = new Folha('Meus veículos', '#5b6b7a', [230].concat(lista.map(() => 200)));
    topo(s, 'Meus veículos, lado a lado', d.tudo ? 'Cada um com o seu período. Em verde, o menor custo.' : `Só o que foi lançado de ${dBR(d.de)} a ${dBR(d.ate)}. Em verde, o menor custo.`, n + 1);
    s.alt(3, 10);
    const doTipo = (x, f) => { const t = x.porTipo.filter(f); return t.length && t.every(y => y.km != null) ? soma(t, y => y.km) : null; };
    const linhas = [['Período', x => x.usado, '@'], ['Total gasto', x => x.total, F.rs], ['Por mês, em média', x => x.porMes, F.rs, 1], ['Km rodados', x => x.kmR, F.km], ['Km por mês', x => x.kmMes, F.km], ['Consumo médio', x => x.consumo, F.kml], ['Custo por km', x => x.custoKm, F.rs, 1],
      ['  combustível', x => x.combKm, F.rs], ['  manutenção', x => doTipo(x, t => t.tipo === 'manutencao'), F.rs], ['  IPVA, licenciamento e outros', x => doTipo(x, t => !/manutencao|abastecimento/.test(t.tipo)), F.rs], ['100 km custam', x => (x.custoKm == null ? null : x.custoKm * 100), F.rs, 1]];
    const al = ['l'].concat(lista.map(() => 'r'));
    cabecalho(s, 4, 1, [null].concat(lista.map(x => x.v.modelo + (x.v.placa ? ' · ' + x.v.placa : ''))), al, 30);
    linhas.forEach((x, i) => {
      const l = 5 + i, sub = x[0].charAt(0) === ' ', forte = /Custo por km|100 km/.test(x[0]), v = lista.map(x[1]), nums = v.filter(y => typeof y === 'number' && y > 0), menor = Math.min(...nums), bg = i % 2 ? ZEBRA : '#ffffff';
      s.por(l, 1, x[0], { bg, h: 'l', b: sub ? 0 : 1, c: AZUL });
      v.forEach((y, k) => s.por(l, 2 + k, vazio(y), Object.assign({ bg, h: 'r', f: typeof y === 'number' ? x[2] : '@', b: forte ? 1 : 0 }, x[3] && nums.length > 1 && y === menor ? { bg: '#e3f4e8', c: '#1f6b3b', b: 1 } : null)));
      s.alt(l, 26);
    });
    s.borda(5, 1, linhas.length, n + 1, 'bh', LINHA, 'fina');
    return s;
  }

  /** O que foi feito no veículo, sem nenhum valor (nem os escritos na descrição). */
  function folhaHistorico(d) {
    const semValor = (t) => String(t || '').replace(/\(?\s*(R\$\s*\d[\d.,]*|\d[\d.,]*\s*reais)\s*\)?/gi, ' ').replace(/\s+/g, ' ').replace(/\s+([·,;:])/g, '$1').replace(/^[\s·,;:=-]+|[\s·,;:=-]+$/g, '').trim();
    const s = new Folha('Histórico', '#5b6b7a', [100, 110, 236, 640]);
    topo(s, 'Histórico de manutenção', [d.titulo, d.ficha].filter(Boolean).join(' · '), 4);
    s.estilo(2, 1, 1, 4, { t: 11, c: '#33424f' }).alt(3, 10);
    const o = d.ultimas.find(u => u.nome === 'Troca de óleo'), p = d.pneus.filter(x => x.data).slice().sort((a, b) => (a.data < b.data ? 1 : -1))[0];
    const fatos = [
      d.consumo && !d.aproximado ? `Consumo medido: ${num(d.consumo, 1)} km/L, em ${num(soma(d.tanques, t => t.km))} km` : '',
      o ? `Última troca de óleo: ${dBR(o.data)}${o.km != null ? `, com ${num(o.km)} km` : ''}` : '',
      p ? `Pneus${/^Os /.test(p.onde) ? '' : ` (${p.onde.toLowerCase()})`}: ${p.marca ? p.marca + ', ' : ''}colocados em ${dBR(p.data)}` : ''
    ].filter(Boolean);
    fatos.forEach((x, i) => s.juntar(4 + i, 1, 1, 4, ' ✓ ' + x, { bg: '#e8f5ec', c: '#1f5f38', b: 1 }).alt(4 + i, 26));
    const l = 5 + fatos.length, al = ['c', 'c', 'l', 'l'];
    s.alt(l - 1, 12);
    cabecalho(s, l, 1, ['Data', 'Hodômetro', 'Onde', 'O que foi feito'], al);
    const linhas = d.visitas.map(v => [D(v.data), v.km, v.local || '—', [semValor(v.titulo)].concat(v.itens.filter(i => !ehMaoDeObra(i[0])).map(i => (i[1] > 1 ? num(i[1], i[1] % 1 ? 1 : 0) + '× ' : '') + semValor(semParenteses(i[0])))).filter(Boolean).join(' · ') || 'Manutenção']);
    const f = corpo(s, l + 1, 1, linhas, al, [F.data, F.km, '@', '@']);
    linhas.forEach((x, i) => { s.estilo(l + 1 + i, 3, 1, 2, { q: 1 }).alt(l + 1 + i, 12 + 17 * Math.max(1, Math.ceil(x[3].length / 100), Math.ceil(x[2].length / 34))); });
    s.juntar(f + 1, 1, 1, 4, `Feito com os lançamentos do app Controle de Gastos em ${dBR(d.hoje)}.`, { t: 9, c: CINZA });
    return s;
  }

  // ------------------------------------------------------------------
  //  O pedido pronto (vai para o servidor, que passa para o ajudante)
  // ------------------------------------------------------------------
  function nomeArquivo(v, resto) {
    const limpar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
    return `${limpar(v.modelo) || 'Veiculo'}_${limpar(v.placa) || 'sem-placa'}_${resto}`;
  }
  const mesAno = (iso) => mesDe(iso) + iso.slice(2, 4);
  /** info: { eu, compartilhado, agora, outros: [{ v, regs }] } (os outros veículos da pessoa, para a aba Meus veículos). */
  function montar(v, regs, de, ate, info = {}) {
    const d = contas(v, regs, de, ate, info), dados = novosDados(), abas = [abaResumo(d, dados), abaMeses(d), abaGastos(d)];
    if (d.abast.length) abas.push(abaAbastecimentos(d));
    if (d.abast.length >= 2) abas.push(abaDesempenho(d, dados));
    if (d.visitas.length || d.ultimas.length || d.pneus.length) abas.push(abaManutencao(d, dados));
    const outros = (info.outros || []).filter(o => o.v && o.v.id !== v.id).map((o) => {
      const p = Relatorio.periodoPadrao(d.tudo ? o.regs : Relatorio.noPeriodo(o.regs, de, ate));
      return p && contas(o.v, o.regs, p.de, p.ate, { agora: info.agora });
    }).filter(x => x && x.total > 0).sort((a, b) => b.total - a.total).slice(0, 7);
    if (outros.length && d.total > 0) abas.push(abaVeiculos([d].concat(outros), d));
    if (dados.folha.nl) abas.push(dados.folha);
    return { v: 1, nome: nomeArquivo(v, 'relatorio_' + (de.slice(0, 7) === ate.slice(0, 7) ? mesAno(de) : mesAno(de) + '-' + mesAno(ate))), abas: abas.map(a => a.plano()) };
  }
  function historico(v, regs, de, ate, info = {}) {
    const d = contas(v, regs, de, ate, info);
    return { v: 1, so: 'historico', nome: nomeArquivo(v, 'historico_de_manutencao'), abas: [folhaHistorico(d).plano()] };
  }

  return { montar, historico, _contas: contas, _lugar: lugar, _peca: pecaDe };
})();
