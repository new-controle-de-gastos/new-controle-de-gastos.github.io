// =====================================================================
//  v31: RETROSPECTIVA ("Seu 2026 em números"): o ano da pessoa numa página comprida, como uma nota fiscal
//  - abre pelo botão de Lançamentos › Calendário › Ano (sempre) e pelo convite do Início (só de 20/12 a 31/01; o ✕ fecha, e naquele ano não volta);
//  - os números são os mesmos do calendário do ano: tudo o que a pessoa lançou (lançamentos, gastos dos veículos e dos grupos);
//  - "Compartilhar" desenha uma nota pequena (uma imagem), com ou sem os valores. Nada sai do celular sem a pessoa mandar.
//  A nota é sempre clara (é um papel), mesmo com o app no Escuro ou no Azul.
// =====================================================================
const Retro = (() => {
  const App = () => window.App;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => App().esc(s);
  const brl = (v) => App().brl(Math.round((Number(v) || 0) * 100) / 100);
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const ICONES = { 'Alimentação': '🛒', 'Combustível': '⛽', 'Compras': '🛍️', 'Transporte': '🚗', 'Passeios': '🎡', 'Hospedagem': '🏨', 'Veículo': '🔧', 'Acerto': '🤝', 'Outros': '📦', 'Sem categoria': '📌' };
  const maiuscula = (s) => s[0].toUpperCase() + s.slice(1);
  const num = (v, casas = 0) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
  const E = { ano: null, r: null, esconder: true, blob: null, url: '' };

  // ------------------------------------------------------------------
  //  As contas
  // ------------------------------------------------------------------
  async function calcular(ano) {
    const { itens, eu } = await RelLanc.coletar();
    const l = itens.filter(x => new Date(x.quando || 0).getFullYear() === ano), com = l.filter(x => x.valor != null);
    const meses = Array(12).fill(0), usados = Array(12).fill(false), dias = {}, cats = {}, lugares = {};
    com.forEach((x) => {
      const d = new Date(x.quando), k = d.getMonth() * 100 + d.getDate(), c = x.categoria || 'Sem categoria', v = Number(x.valor);
      meses[d.getMonth()] += v; dias[k] = (dias[k] || 0) + v; cats[c] = (cats[c] || 0) + v;
    });
    l.forEach((x) => {
      usados[new Date(x.quando).getMonth()] = true;
      const n = String(x.estabelecimento || '').replace(/\s+/g, ' ').trim();
      if (!n) return;
      const k = Lugares._normalizar(n) || n, g = lugares[k] || (lugares[k] = { n: 0, valor: 0, nomes: {} });
      g.n++; g.valor += Number(x.valor) || 0; g.nomes[n] = (g.nomes[n] || 0) + 1;
    });
    const total = com.reduce((s, x) => s + Number(x.valor), 0);
    // as categorias, da maior para a menor; se forem muitas, as últimas se juntam
    let c = Object.entries(cats).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    if (c.length > 8) { const resto = c.slice(7); c = c.slice(0, 7).concat([['Todas as outras', resto.reduce((s, x) => s + x[1], 0)]]); }
    const maisCaro = Object.entries(dias).sort((a, b) => b[1] - a[1])[0];
    let mm = -1;
    meses.forEach((v, i) => { if (v > 0 && (mm < 0 || v > meses[mm])) mm = i; });
    const lanc = l.filter(x => x.tipo === 'lanc' && x.status !== 'aguardando_ia');
    return {
      ano, eu, n: l.length, total, meses, mesMaisCaro: mm, de: usados.indexOf(true), ate: usados.lastIndexOf(true),
      categorias: c.map(([nome, valor]) => ({ nome, valor, icone: ICONES[nome] || '🏷️' })),
      lugares: Object.values(lugares).sort((a, b) => b.n - a.n || b.valor - a.valor).slice(0, 3).map(g => ({ nome: Object.entries(g.nomes).sort((a, b) => b[1] - a[1])[0][0], n: g.n })),
      diaMaisCaro: maisCaro ? { dia: new Date(ano, Math.floor(maisCaro[0] / 100), maisCaro[0] % 100), valor: maisCaro[1] } : null,
      estrada: await naEstrada(ano),
      fotos: lanc.filter(x => x.como === 'foto').length, falados: lanc.filter(x => x.como === 'voz').length, arquivos: lanc.filter(x => x.como === 'arquivo').length
    };
  }
  /** Os km, os litros e o consumo do ano, com as mesmas contas do relatório Desempenho de cada veículo. */
  async function naEstrada(ano) {
    const regs = (await Banco.todos('registros')).filter(r => !r.excluirPendente && r.tipo !== 'galeria'), hoje = App().chaveDia(Date.now());
    const de = `${ano}-01-01`, ate = `${ano}-12-31` < hoje ? `${ano}-12-31` : hoje, veiculos = [];
    let barato = null, litros = 0;
    for (const v of (await Banco.todos('veiculos')).filter(x => !x.excluirPendente)) {
      const dele = regs.filter(r => r.veiculoId === v.id);
      if (!dele.some(r => r.meu !== false && r.data >= de && r.data <= ate)) continue; // (só os veículos em que a pessoa lançou algo no ano)
      const d = Relatorio.calcularDesempenho(dele, de, ate), b = d.combustivel.barato;
      litros += d.combustivel.litros || 0;
      if (b && (!barato || Number(b.precoLitro) < Number(barato.precoLitro))) barato = b;
      if (d.kmRodados > 0) veiculos.push({ nome: v.modelo || 'Veículo', moto: v.tipo === 'moto', km: d.kmRodados, consumo: d.consumo });
    }
    veiculos.sort((a, b) => b.km - a.km);
    return { km: veiculos.reduce((s, v) => s + v.km, 0), litros, veiculos, barato: barato ? { preco: Number(barato.precoLitro), combustivel: barato.combustivel || '' } : null };
  }

  // ------------------------------------------------------------------
  //  A tela
  // ------------------------------------------------------------------
  function ehTela(t) { return t === 'retro'; }
  async function abrir(ano) { await montar(ano); App().mostrarTela('retro', { dados: { ano } }); window.scrollTo(0, 0); }
  async function mostrar(t, dados) { const ano = (dados && dados.ano) || new Date().getFullYear(); if (E.ano !== ano) await montar(ano); App().mostrarTela('retro', { empilhar: false, dados: { ano } }); }
  const linha = (a, b) => `<div class="rt-l"><span>${a}</span><b>${b}</b></div>`;
  const parte = (titulo, h) => (h ? `<hr><h4>${titulo}</h4>${h}` : '');
  async function montar(ano) {
    const r = await calcular(ano), h = new Date(), acabou = ano < h.getFullYear() || (h.getMonth() === 11 && h.getDate() >= 20);
    E.ano = ano; E.r = r;
    $('rt-titulo').textContent = `Seu ${ano} em números`;
    $('rt-sub').textContent = r.de < 0 ? 'nada lançado' : r.de === r.ate ? `só ${MESES[r.de]}` : `de ${MESES[r.de]} a ${MESES[r.ate]}`;
    $('rt-mandar').classList.toggle('oculto', !r.n);
    const max = Math.max(1, ...r.meses), maxCat = Math.max(1, ...r.categorias.map(c => c.valor)), e = r.estrada;
    const meses = !r.total ? '' : '<div class="rt-meses">' + r.meses.map((v, i) => `<div><i style="height:${v > 0 ? Math.max(2, Math.round(v / max * 92)) : 0}px"${i === r.mesMaisCaro ? ' class="mais"' : ''}>${i === r.mesMaisCaro ? `<b>R$&nbsp;${num(v)}</b>` : ''}</i>${MESES[i][0].toUpperCase()}</div>`).join('') +
      `</div><p class="rt-nota">${r.meses.filter(v => v > 0).length > 1 ? `${maiuscula(MESES[r.mesMaisCaro])} foi o mês mais caro.` : ''}</p>`;
    const estrada = (e.km ? linha('Km rodados', num(e.km) + ' km') : '') + (e.veiculos.length > 1 ? e.veiculos.map(v => linha(`${v.moto ? '🏍️' : '🚗'} ${esc(v.nome)}`, `${num(v.km)} km${v.consumo ? ' · ' + num(v.consumo, 1) + ' km/L' : ''}`)).join('') : '') +
      (e.litros ? linha('Litros', num(e.litros) + ' L') : '') + (e.veiculos.length === 1 && e.veiculos[0].consumo ? linha('Consumo médio', num(e.veiculos[0].consumo, 1) + ' km/L') : '') +
      (e.barato ? linha('Litro mais barato', `R$&nbsp;${num(e.barato.preco, 2)}${/etanol|álcool|diesel|gnv/i.test(e.barato.combustivel) ? ` <small>${esc(e.barato.combustivel.split(' ')[0].toLowerCase())}</small>` : ''}`) : '');
    $('rt-corpo').innerHTML = !r.n ? `<div class="rt-papel sempre-claro"><h3>RETROSPECTIVA ${ano}</h3><hr><p class="rt-nota rt-c">Nenhum gasto lançado em ${ano}.</p></div>`
      : `<div class="rt-papel sempre-claro"><h3>RETROSPECTIVA ${ano}</h3><p class="rt-quem">${esc(r.eu)} · ${App().plural(r.n, '1 lançamento', '# lançamentos')}</p><hr>` +
        `<p class="rt-quem">Total do ano</p><div class="rt-total">${brl(r.total)}</div>` +
        parte('Mês a mês', meses) +
        parte('Para onde foi', r.categorias.map(c => `<div class="rt-cat">${linha(`${c.icone} ${esc(c.nome)}`, brl(c.valor))}<div class="rt-barra"><i style="width:${Math.max(1, c.valor / maxCat * 100).toFixed(1)}%"></i></div></div>`).join('')) +
        parte(r.lugares.length > 1 ? 'Seus lugares' : 'Seu lugar', r.lugares.map((x, i) => linha(`${['🥇', '🥈', '🥉'][i]} ${esc(x.nome)}`, App().plural(x.n, '1 vez', '# vezes'))).join('')) +
        parte('O dia mais caro', r.diaMaisCaro ? linha(`${r.diaMaisCaro.dia.getDate() === 1 ? '1º' : r.diaMaisCaro.dia.getDate()} de ${MESES[r.diaMaisCaro.dia.getMonth()]}, ${SEMANA[r.diaMaisCaro.dia.getDay()]}`, brl(r.diaMaisCaro.valor)) : '') +
        parte('Na estrada', estrada) +
        parte('A IA trabalhou bastante', (r.fotos ? linha('Notas lidas por foto', num(r.fotos)) : '') + (r.arquivos ? linha('Notas lidas por arquivo', num(r.arquivos)) : '') + (r.falados ? linha('Gastos falados', num(r.falados)) : '')) +
        `<hr><h3 class="rt-fim">${acabou ? `OBRIGADO, VOLTE EM ${ano + 1} 😄` : 'ATÉ AQUI. O ANO AINDA NÃO ACABOU 😄'}</h3></div>` +
        '<button type="button" class="botao primario grande" id="rt-compartilhar">📤 Compartilhar</button>';
    if ($('rt-compartilhar')) $('rt-compartilhar').onclick = compartilhar;
  }

  // ------------------------------------------------------------------
  //  Compartilhar: a imagem
  // ------------------------------------------------------------------
  function linhasDaImagem(r, esconder) {
    const c = r.categorias[0], l = [['Lançamentos', num(r.n)]];
    if (r.lugares[0]) l.push(['Lugar do ano', r.lugares[0].nome]);
    if (c) l.push(['Onde mais gastei', c.nome + (esconder ? '' : ' · R$ ' + num(c.valor))]);
    if (r.estrada.km) l.push(['Na estrada', num(r.estrada.km) + ' km']);
    return { linhas: l, total: esconder ? 'R$ ••••••' : brl(r.total) };
  }
  function desenhar(r, esconder) {
    const { linhas, total } = linhasDaImagem(r, esconder), W = 1080, X = 130, L = W - 2 * X, dentro = 58, passo = 84, alto = 158 + linhas.length * passo + 196, H = 90 + alto + 120;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), sans = 'Roboto, system-ui, -apple-system, "Segoe UI", Arial, sans-serif';
    c.fillStyle = '#dfe7ef'; c.fillRect(0, 0, W, H);
    // o papel, com a ponta picotada
    const y0 = 90, y1 = y0 + alto, dente = 20;
    c.save(); c.shadowColor = 'rgba(30, 50, 80, .26)'; c.shadowBlur = 40; c.shadowOffsetY = 14; c.fillStyle = '#fdfcf8';
    c.beginPath(); c.moveTo(X, y0); c.lineTo(X + L, y0); c.lineTo(X + L, y1);
    const n = Math.round(L / (dente * 2));
    for (let i = 0; i < n; i++) { const a = X + L - i * (L / n); c.lineTo(a - L / n / 2, y1 + dente); c.lineTo(a - L / n, y1); }
    c.closePath(); c.fill(); c.restore();
    const e = X + dentro, d = X + L - dentro;
    const tracejado = (y) => { c.save(); c.strokeStyle = '#b9c1ca'; c.lineWidth = 4; c.setLineDash([17, 12]); c.beginPath(); c.moveTo(e, y); c.lineTo(d, y); c.stroke(); c.restore(); };
    c.textBaseline = 'alphabetic'; c.textAlign = 'center'; c.fillStyle = '#23303d'; c.font = '700 54px "DejaVu Sans Mono", "Roboto Mono", "Courier New", monospace';
    c.fillText('MEU ' + r.ano, W / 2, y0 + 98); tracejado(y0 + 140);
    /** Diminui a letra até caber; se nem assim, corta com "…". */
    const caber = (t, larg) => {
      for (let f = 37; f > 28 && c.measureText(t).width > larg; f--) c.font = `700 ${f - 1}px ${sans}`; 
      if (c.measureText(t).width <= larg) return t;
      let s = t; while (s.length > 1 && c.measureText(s + '…').width > larg) s = s.slice(0, -1);
      return s.trimEnd() + '…';
    };
    linhas.forEach(([a, b], i) => {
      const y = y0 + 140 + passo * i + 66;
      c.textAlign = 'left'; c.fillStyle = '#23303d'; c.font = `400 37px ${sans}`; c.fillText(a, e, y); const w = c.measureText(a).width;
      c.textAlign = 'right'; c.font = `700 37px ${sans}`; c.fillText(caber(b, d - e - w - 28), d, y);
    });
    const yt = y0 + 140 + passo * linhas.length + 30;
    tracejado(yt); c.fillStyle = '#1d3a5c'; c.font = `800 50px ${sans}`; c.textAlign = 'left'; c.fillText('TOTAL', e, yt + 88); c.textAlign = 'right'; c.fillText(total, d, yt + 88);
    return cv;
  }
  async function refazerImagem() {
    const cv = desenhar(E.r, E.esconder);
    E.blob = await new Promise(ok => cv.toBlob(ok, 'image/png'));
    if (E.url) URL.revokeObjectURL(E.url);
    E.url = URL.createObjectURL(E.blob);
    const img = $('rt-img');
    if (img) { img.src = E.url; img.alt = linhasDaImagem(E.r, E.esconder).linhas.map(x => x.join(': ')).join('; '); }
  }
  const arquivo = () => new File([E.blob], `Meu_${E.ano}.png`, { type: 'image/png' });
  function podeMandar() { try { return !!(navigator.canShare && navigator.canShare({ files: [arquivo()] })); } catch (e) { return false; } }
  async function compartilhar() {
    if (!E.r || !E.r.n) return;
    E.esconder = true; // (começa sempre escondendo: só mostra os valores quem quiser)
    E.blob = null;
    App().abrirDialogo('<div class="fundo-dialogo folha-fundo"><div class="dialogo g-folha" role="dialog" aria-label="Compartilhar"><div class="puxador" aria-hidden="true"></div>' +
      '<h3>Compartilhar</h3><p class="sub">Sai como uma imagem, para mandar a quem você quiser.</p><div class="rt-moldura"><img id="rt-img" alt=""></div>' +
      '<button type="button" class="rt-esconder" id="rt-esconder" role="switch" aria-checked="true"><span><b>Esconder os valores</b><small>Mostra só os lugares, os km e as quantidades</small></span><i aria-hidden="true"></i></button>' +
      '<button class="botao primario grande" type="button" id="rt-manda" disabled>📤 Mandar a imagem</button><p class="rt-msg" id="rt-msg"></p></div></div>', () => { if (E.url) { URL.revokeObjectURL(E.url); E.url = ''; } });
    const manda = $('rt-manda');
    await refazerImagem();
    if (!$('rt-manda')) return; // fechou
    manda.disabled = false;
    if (!podeMandar()) manda.textContent = '💾 Baixar a imagem';
    $('rt-esconder').onclick = async () => { E.esconder = !E.esconder; $('rt-esconder').setAttribute('aria-checked', E.esconder); await refazerImagem(); };
    manda.onclick = async () => {
      const f = arquivo();
      if (podeMandar()) {
        try { await navigator.share({ files: [f], title: `Meu ${E.ano}` }); App().fecharDialogo(); return; } catch (e) { if (e && e.name === 'AbortError') return; } // (fechou a lista do celular)
      }
      const a = document.createElement('a'), u = URL.createObjectURL(f);
      a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 60000);
      if ($('rt-msg')) $('rt-msg').textContent = '💾 Imagem baixada: fica na pasta Downloads.';
    };
  }

  // ------------------------------------------------------------------
  //  O convite do Início (só de 20/12 a 31/01) e o botão do calendário do ano
  // ------------------------------------------------------------------
  /** O ano do convite de hoje, ou null fora da época: de 20/12 a 31/12, o ano que está acabando; em janeiro, o que acabou. */
  function anoDoConvite(h = new Date()) { return h.getMonth() === 11 && h.getDate() >= 20 ? h.getFullYear() : h.getMonth() === 0 ? h.getFullYear() - 1 : null; }
  async function convite(h) {
    const ano = anoDoConvite(h);
    if (!ano || Base.antiga || Number(await Banco.lerConfig('retroFechada', 0)) >= ano) return '';
    const noAno = (ms) => new Date(ms || 0).getFullYear() === ano;
    const n = (await Banco.todos('lancamentos')).filter(l => !l.excluirPendente && noAno(Hora.de(l))).length + (await Banco.todos('registros')).filter(r => !r.excluirPendente && r.meu !== false && String(r.data || '').startsWith(ano + '-')).length;
    if (n < 5) return ''; // quem mal começou ainda não tem uma retrospectiva
    return `<div class="rt-convite" role="button" tabindex="0" data-retro="${ano}"><span class="ic" aria-hidden="true">🧾</span><div><b>Seu ${ano} em números</b><small>A “nota fiscal” do seu ano está pronta.</small></div>` +
      '<span class="ver">Ver</span><button type="button" class="x" data-retro-fechar aria-label="Fechar">✕</button></div>';
  }
  async function fecharConvite(ano) { await Banco.gravarConfig('retroFechada', ano); }
  const botaoDoAno = (ano) => `<button type="button" class="rt-botao" data-cal="retro"><span class="ic" aria-hidden="true">🧾</span><span class="tx"><b>Retrospectiva de ${ano}</b><small>a “nota fiscal” do ano</small></span><span class="seta" aria-hidden="true">›</span></button>`;
  document.addEventListener('DOMContentLoaded', () => {
    if (!$('rt-corpo')) return;
    $('rt-voltar').onclick = () => App().voltar();
    $('rt-mandar').onclick = compartilhar;
    const c = $('ini-retro');
    c.addEventListener('click', async (e) => {
      const el = c.querySelector('[data-retro]');
      if (!el) return;
      const ano = Number(el.dataset.retro);
      if (e.target.closest('[data-retro-fechar]')) { c.innerHTML = ''; await fecharConvite(ano); App().toast('Fechado. Ela continua em Lançamentos › Calendário › Ano.', 4500); return; }
      abrir(ano);
    });
    c.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-retro]')) { e.preventDefault(); e.target.click(); } });
  });
  return { ehTela, abrir, mostrar, convite, botaoDoAno, _calcular: calcular, _anoDoConvite: anoDoConvite, _desenhar: desenhar, _linhas: linhasDaImagem };
})();
