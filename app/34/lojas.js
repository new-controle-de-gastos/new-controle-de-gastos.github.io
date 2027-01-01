// Controle de Gastos em Viagem - v32: a lista de lojas que aparece enquanto a pessoa digita o Estabelecimento.
// Na hora, sem a internet: primeiro as localizações dela (qualquer pedaço do nome), depois as lojas online conhecidas.
// As de perto (que vêm da internet) entram embaixo, quando chegam (app.js, procurarLocal).
// v34: quem pergunta ao mapa aberto (OpenStreetMap, pelo Photon) é o celular: ele recusa os servidores de nuvem, como o nosso.
'use strict';

const Lojas = (() => {
  // Lojas online que o app sugere. "mista" = também tem loja de rua: só vira online se a pessoa tocar nela aqui
  // (o nome digitado sozinho não decide; as que decidem sozinhas estão em Lugares.conhecidaOnline).
  const SO_ONLINE = ['Mercado Livre', 'Shopee', 'Amazon', 'iFood', 'AliExpress', 'Shein', 'Temu', 'TikTok Shop', 'KaBuM!', 'Netshoes', 'Dafiti', 'Enjoei', 'OLX', 'Elo7', 'MadeiraMadeira',
    'Rappi', 'Zé Delivery', 'aiqfome', '99Food', 'Keeta', 'Netflix', 'Spotify', 'Prime Video', 'Disney+', 'HBO Max', 'Globoplay', 'YouTube Premium', 'Paramount+', 'Crunchyroll', 'Deezer', 'Google Play', 'Google One',
    'App Store', 'iCloud', 'Microsoft 365', 'Canva', 'ChatGPT', 'Steam', 'PlayStation Store', 'Xbox', 'Nintendo eShop', 'Booking.com', 'Airbnb', 'Decolar', 'ClickBus', 'Buser', 'Sympla', 'Ingresso.com', 'Ticketmaster',
    'Eventim', 'Hotmart', 'Udemy', 'Alura', 'Estante Virtual', 'eBay', 'Etsy', 'Petlove', 'Pichau'];
  const MISTAS = ['Magazine Luiza (Magalu)', 'Casas Bahia', 'Americanas', 'Renner', 'Riachuelo', 'C&A', 'Centauro', 'Decathlon', 'Leroy Merlin', 'Fast Shop', 'O Boticário', 'Natura', 'Avon', 'Sephora', 'Nike', 'Adidas',
    'Samsung', 'Apple', 'Petz', 'Cobasi', 'Droga Raia', 'Drogasil', 'Pague Menos', 'Havan', 'Kalunga', 'LATAM', 'GOL', 'Azul Linhas Aéreas'];
  const TODAS = SO_ONLINE.map(nome => ({ nome })).concat(MISTAS.map(nome => ({ nome, mista: true })));

  /** O nome sem acento e sem pontuação, com a posição de cada letra no nome escrito (para destacar o pedaço certo). */
  function plano(t) {
    const letras = [];
    const onde = [];
    const s = String(t || '');
    for (let i = 0; i < s.length; i++) {
      const c = s[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (/^[a-z0-9]+$/.test(c)) for (const x of c) { letras.push(x); onde.push(i); }
      else if (c && letras.length && letras[letras.length - 1] !== ' ') { letras.push(' '); onde.push(i); }
    }
    return { s: letras.join(''), onde };
  }
  /** Só uma letra de diferença (trocada, a mais, a menos ou fora do lugar). */
  function quaseIgual(a, b) {
    if (a === b) return true;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    const x = a.slice(i);
    const y = b.slice(i);
    return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
  }
  /**
   * O quanto o nome combina com o que foi digitado (menor = melhor): 0 começa com; 1 é o começo de uma palavra; 2 está no meio;
   * 3 tem todas as palavras digitadas; 4 uma letra errada. null = não combina. ini/fim: o pedaço para destacar.
   */
  function combina(nome, digitado) {
    const q = plano(digitado).s.trim();
    const n = plano(nome);
    if (!q || !n.s) return null;
    const trecho = (nota, i, tam) => ({ nota, ini: n.onde[i], fim: n.onde[Math.min(i + tam, n.onde.length) - 1] + 1 });
    if (n.s.startsWith(q)) return trecho(0, 0, q.length);
    let i = (' ' + n.s).indexOf(' ' + q);
    if (i >= 0) return trecho(1, i, q.length);
    i = n.s.indexOf(q);
    if (i >= 0) return trecho(2, i, q.length);
    const junto = q.replace(/ /g, ''); // "mercadolivre", "casasbahia"
    if (junto.length >= 5 && n.s.replace(/ /g, '').startsWith(junto)) return { nota: 1, ini: 0, fim: String(nome).length };
    const palavras = q.split(' ');
    if (palavras.length > 1 && palavras.every(p => (' ' + n.s).includes(' ' + p))) { const k = (' ' + n.s).indexOf(' ' + palavras[0]); return trecho(3, k, palavras[0].length); }
    if (q.length < 4) return null;
    for (let w = 0; w < n.s.length; w = n.s.indexOf(' ', w) + 1 || n.s.length) {
      for (const tam of [q.length, q.length + 1, q.length - 1]) if (w + tam <= n.s.length && quaseIgual(q, n.s.substr(w, tam))) return trecho(4, w, tam);
    }
    return null;
  }
  const chave = (t) => plano(t).s.trim();
  /** As da pessoa, sem repetir (a mesma loja em duas categorias é uma linha só). */
  async function minhas(cat) {
    const juntas = new Map();
    const ordem = (a, b) => ((b.categoria === cat) - (a.categoria === cat)) || (b.fav - a.fav) || (b.qtd - a.qtd) || String(b.ultima).localeCompare(String(a.ultima)) || a.nome.localeCompare(b.nome);
    for (const g of (await Lugares.indice()).filter(x => x.nome && x.categoria !== 'oficina').sort(ordem)) {
      const k = chave(g.nome) + '|' + (g.online ? 'online' : chave(g.endereco).slice(0, 24));
      const antes = juntas.get(k);
      if (antes) { antes.qtd += g.qtd; antes.fav = antes.fav || g.fav; } else juntas.set(k, { g, qtd: g.qtd, fav: g.fav });
    }
    // a mesma loja, uma vez com o endereço e outra sem: fica a que tem o endereço
    const todas = [...juntas.values()];
    return todas.filter((x) => {
      if (x.g.online || x.g.endereco || Lugares.temPonto(x.g)) return true;
      const irmas = todas.filter(y => y !== x && !y.g.online && y.g.endereco && chave(y.g.nome) === chave(x.g.nome));
      if (irmas.length !== 1) return true;
      irmas[0].qtd += x.qtd; irmas[0].fav = irmas[0].fav || x.fav;
      return false;
    });
  }
  /** "Avenida Brasil, 1500 - Centro, Piraju - SP, 18800-000" → "Avenida Brasil, 1500, Piraju" (para caber na linha). */
  function curto(endereco) {
    const t = String(endereco || '').replace(/\b\d{5}-?\d{3}\b/g, '').replace(/,?\s*Brasil\s*$/i, '').replace(/[\s,]+$/, '');
    const rua = t.split(' - ')[0].trim();
    const m = t.match(/([^,\-–]+?)\s*[-–,]\s*([A-Z]{2})$/);
    const cidade = m && m[1].trim().length > 2 && !/\d/.test(m[1]) ? m[1].trim() : '';
    return rua && cidade && !rua.toLowerCase().includes(cidade.toLowerCase()) ? `${rua}, ${cidade}` : rua || t;
  }
  function linhaDe(x) {
    const g = x.g;
    const vezes = x.qtd ? (x.qtd === 1 ? '1 lançamento' : x.qtd + ' lançamentos') : 'cadastrada por você';
    return [g.online ? 'Loja online' : curto(g.endereco), vezes].filter(Boolean).join(' · ');
  }
  /** O que mostrar para o texto digitado (vazio = as que a pessoa mais usa). */
  async function sugerir(texto, cat) {
    const lista = await minhas(cat);
    const da = (x, c) => ({ id: x.g.id, nome: x.g.nome, ic: x.g.online ? '🌐' : x.fav ? '⭐' : Lugares.infoCat(x.g.categoria).ic, linha: linhaDe(x), ini: c ? c.ini : 0, fim: c ? c.fim : 0 });
    if (!chave(texto)) return lista.filter(x => x.qtd > 0 && (x.g.categoria !== 'posto' || cat === 'posto')).slice(0, 5).map(x => da(x, null));
    const achadas = [];
    for (const x of lista) {
      let c = combina(x.g.nome, texto);
      let outro = '';
      if (!c || c.nota > 2) { // um nome que ela já teve (ou o de uma repetida que foi juntada)
        for (const n of (x.g.nomes || []).concat(x.g.apelidos || [])) { const d = combina(n, texto); if (d && d.nota <= 2 && (!c || d.nota < c.nota)) { c = { nota: d.nota + 0.5, ini: 0, fim: 0 }; outro = n; } }
      }
      if (c) achadas.push({ c, l: Object.assign(da(x, c), outro ? { linha: `Também “${outro}” · ` + linhaDe(x) } : {}) });
    }
    const certas = achadas.filter(x => x.c.nota < 4);
    const uso = (certas.length ? certas : achadas).sort((a, b) => a.c.nota - b.c.nota).slice(0, 5).map(x => x.l); // (o sort não muda a ordem de quem empata: a mais usada na frente)
    const jaMostra = new Set(uso.filter(x => x.ic === '🌐').map(x => chave(x.nome)));
    let online = TODAS.filter(o => !jaMostra.has(chave(nomeLimpo(o.nome)))).map(o => ({ o, c: combina(o.nome, texto) })).filter(x => x.c && (x.c.nota === 0 || chave(texto).length >= 4)); // (com 3 letras, só o começo do nome: "mer" de "Americanas" só atrapalha)
    if (certas.length || online.some(x => x.c.nota < 4)) online = online.filter(x => x.c.nota < 4);
    return uso.concat(online.sort((a, b) => a.c.nota - b.c.nota).slice(0, Math.max(1, 6 - uso.length)).slice(0, 3)
      .map(x => ({ online: nomeLimpo(x.o.nome), nome: x.o.nome, ic: '🌐', linha: x.o.mista ? 'Loja online: só se a compra foi pela internet' : 'Loja online', ini: x.c.ini, fim: x.c.fim })));
  }
  const nomeLimpo = (n) => n.replace(/\s*\(.*\)$/, ''); // "Magazine Luiza (Magalu)" → "Magazine Luiza"
  const E = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function linhaHtml(x, atributo) {
    const nome = x.fim > x.ini ? E(x.nome.slice(0, x.ini)) + '<em>' + E(x.nome.slice(x.ini, x.fim)) + '</em>' + E(x.nome.slice(x.fim)) : E(x.nome);
    return `<button type="button" ${atributo}><span class="sg-i" aria-hidden="true">${x.ic}</span><span class="sg-t"><b>${nome}</b><small>${E(x.linha)}</small></span></button>`;
  }
  /** perto: null (não procura) ou { titulo, estado: 'procurando' | 'nada' | '', lista } */
  function html(texto, linhas, perto) {
    const t = String(texto || '').trim();
    const igual = t && linhas.concat((perto && perto.lista) || []).some(x => chave(x.nome) === chave(t));
    let h = linhas.length ? `<div class="sg-h">${t ? 'Toque para escolher' : 'As que você mais usa'}</div>` + linhas.map((x, i) => linhaHtml(x, `data-sg="${i}"`)).join('') : '';
    if (t && perto) {
      h += `<div class="sg-h perto"><span>📍 ${E(perto.titulo)}</span>` + (perto.estado === 'procurando' ? '<span class="sg-p" role="status"><i></i>procurando…</span>' : perto.estado === 'nada' ? '<span class="sg-p">nada com esse nome</span>' : '') + '</div>' +
        (perto.lista || []).map((x, i) => linhaHtml(x, `data-sgp="${i}"`)).join('');
    }
    if (t && !igual) h += `<button type="button" class="sg-mesmo" data-sg-mesmo><span class="sg-i" aria-hidden="true">✏️</span><span class="sg-t"><b>Usar “${E(t)}” assim mesmo</b></span></button>`;
    return h;
  }

  // ------------------------------------------------------------------
  //  v34: o mapa aberto, perguntado daqui. O que ele achou vai no pedido ao servidor (mapa), que confere os nomes e junta com o Google.
  // ------------------------------------------------------------------
  const RAIO_KM = 25;
  let descanso = 0; // recusou ou não respondeu: fica 10 minutos sem perguntar (o Google continua)
  /** q: o que procurar; perto: { lat, lng } ou null; ruas: só ruas, casas, bairros e cidades. Devolve os achados (poucos campos), ou undefined se ele não respondeu. */
  async function mapaAberto(q, { perto = null, ruas = false, tempoMs = 2500 } = {}) {
    if (Date.now() < descanso || !navigator.onLine) return undefined;
    let u = 'https://photon.komoot.io/api/?limit=' + (ruas ? 12 : 15) + (ruas ? '&layer=house&layer=street&layer=district&layer=city' : '') + '&q=' + encodeURIComponent(q);
    if (perto) {
      const lat = Number(perto.lat), lng = Number(perto.lng), g = RAIO_KM / 111, gl = g / Math.max(0.2, Math.cos(lat * Math.PI / 180));
      u += `&lat=${lat.toFixed(3)}&lon=${lng.toFixed(3)}` + (ruas ? '' : '&bbox=' + [lng - gl, lat - g, lng + gl, lat + g].map(n => n.toFixed(3)).join(','));
    }
    const c = new AbortController(), r = setTimeout(() => c.abort(), tempoMs);
    try {
      const x = await fetch(u, { signal: c.signal, credentials: 'omit' });
      if (!x.ok) throw new Error('recusou');
      return ((await x.json()).features || []).slice(0, 15).map((f) => {
        const p = f.properties || {}, o = (f.geometry || {}).coordinates || [];
        return { n: p.name, k: p.osm_key, r: p.street, h: p.housenumber, b: p.district, c: p.city || p.town || p.village, u: p.state, p: p.countrycode, lat: Number(o[1]), lng: Number(o[0]) };
      }).filter(a => isFinite(a.lat) && isFinite(a.lng));
    } catch (e) {
      descanso = Date.now() + 10 * 60000;
      return undefined;
    } finally { clearTimeout(r); }
  }
  return { sugerir, html, combina, chave, curto, mapaAberto, _quaseIgual: quaseIgual, _todas: TODAS, _descansou: () => { descanso = 0; } };
})();
