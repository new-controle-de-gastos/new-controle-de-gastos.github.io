// =====================================================================
//  v35: O LEITOR DE ETIQUETAS (letras e números), num processo separado para a câmera não travar.
//  Dois modelos gratuitos do PaddleOCR (licença Apache 2.0) rodando no ONNX Runtime Web (Microsoft, licença MIT), tudo no próprio celular:
//  1) "achar": onde há linhas de texto na imagem; 2) "ler": o que está escrito em cada linha. Os arquivos chegam prontos de leitor.js.
//  Recebe { tipo: 'abrir', motor, wasm, achar, ler, letras } e { tipo: 'ler', id, imagem (ImageBitmap), tv: a TV do açougue, com muitas linhas }; devolve { tipo: 'lido', id, linhas, ms }.
//  Cada linha: { t: texto, c: certeza de 0 a 1, x, y (canto de cima), w, h (na imagem recebida), g: inclinação }.
//  3) O preço é lido de novo por pedaços (os reais grandes e os centavos pequenos no alto, cada um de uma vez): duas leituras que precisam bater.
// =====================================================================
'use strict';
if (typeof importScripts === 'function' && typeof Etiqueta === 'undefined') importScripts('etiqueta.js');
let ort = null, sAchar = null, sLer = null, letras = [];
const LADO = 640, LADO_TV = 960; // a imagem é reduzida para este tamanho (o lado maior) antes de achar as linhas
const ALTURA = 48;      // e cada linha é lida com esta altura
const tela = (w, h) => new OffscreenCanvas(w, h);
const ctxDe = (c) => c.getContext('2d', { willReadFrequently: true });

async function abrir(d) {
  const url = URL.createObjectURL(new Blob([d.motor], { type: 'text/javascript' }));
  ort = await import(url); ort = ort.default && ort.default.InferenceSession ? ort.default : ort;
  ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmBinary = d.wasm; ort.env.logLevel = 'error';
  const op = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  sAchar = await ort.InferenceSession.create(new Uint8Array(d.achar), op);
  sLer = await ort.InferenceSession.create(new Uint8Array(d.ler), op);
  letras = Array.from(d.letras);
  URL.revokeObjectURL(url);
  // aquece: a primeira leitura de verdade já sai na velocidade normal
  const c = tela(640, 320), x = ctxDe(c); x.fillStyle = '#fff'; x.fillRect(0, 0, 640, 320); x.fillStyle = '#000'; x.font = 'bold 60px sans-serif'; x.fillText('ARROZ 5KG', 60, 120); x.fillText('24,99', 60, 240); await ler(c);
}
const rodar = async (s, dados, dims) => { const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', dados, dims) }); return r[s.outputNames[0]]; };
/** Os pontos da tela para o modelo: azul, verde e vermelho, cada um de -1 a 1 (mesma conta nos dois modelos). */
function paraTensor(ctx, w, h, larg) {
  const p = ctx.getImageData(0, 0, w, h).data, n = larg * h, f = new Float32Array(3 * n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, o = y * larg + x; f[o] = p[i + 2] / 127.5 - 1; f[n + o] = p[i + 1] / 127.5 - 1; f[2 * n + o] = p[i] / 127.5 - 1; }
  return f;
}

// ---------------------------------------------------------------------
//  1) achar as linhas
// ---------------------------------------------------------------------
/** O menor retângulo (pode ser inclinado) em volta dos pontos: { cx, cy, w, h, g }. */
function retangulo(pts) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const vira = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), meio = (l) => { const r = []; for (const p of l) { while (r.length > 1 && vira(r[r.length - 2], r[r.length - 1], p) <= 0) r.pop(); r.push(p); } r.pop(); return r; };
  const c = meio(pts).concat(meio(pts.slice().reverse())); if (c.length < 3) return null;
  let melhor = null;
  for (let i = 0; i < c.length; i++) {
    const a = c[i], b = c[(i + 1) % c.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!d) continue;
    const ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d; let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of c) { const u = p[0] * ux + p[1] * uy, v = -p[0] * uy + p[1] * ux; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    const area = (u1 - u0) * (v1 - v0);
    if (!melhor || area < melhor.area) { const mu = (u0 + u1) / 2, mv = (v0 + v1) / 2; melhor = { area, cx: mu * ux - mv * uy, cy: mu * uy + mv * ux, w: u1 - u0, h: v1 - v0, g: Math.atan2(uy, ux) }; }
  }
  if (!melhor) return null;
  // a linha está sempre deitada (a etiqueta está de pé): a inclinação fica entre -45 e 45 graus
  while (melhor.g > Math.PI / 4) { melhor.g -= Math.PI / 2; [melhor.w, melhor.h] = [melhor.h, melhor.w]; }
  while (melhor.g < -Math.PI / 4) { melhor.g += Math.PI / 2; [melhor.w, melhor.h] = [melhor.h, melhor.w]; }
  melhor.volta = c; return melhor;
}
/** A caixa em volta dos mesmos pontos, com outra inclinação. */
function caixaEm(volta, g) {
  const ux = Math.cos(g), uy = Math.sin(g); let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const p of volta) { const u = p[0] * ux + p[1] * uy, v = -p[0] * uy + p[1] * ux; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
  const mu = (u0 + u1) / 2, mv = (v0 + v1) / 2; return { cx: mu * ux - mv * uy, cy: mu * uy + mv * ux, w: u1 - u0, h: v1 - v0, g };
}
/**
 * Uma linha curta com os centavos no alto ("1,49") não enche a caixa dela, e a menor caixa sai torta uns 12 graus: o 1 ficava com cara de 7. As linhas compridas da etiqueta
 * (o nome) dizem a inclinação certa, e as curtas que discordam delas são endireitadas. Valem as mais perto: na TV vista de baixo, cada linha tem a sua inclinação.
 */
function endireitar(R) {
  const l = R.filter(r => r.w > r.h * 5); if (!l.length) return;
  R.forEach((r) => {
    if (r.w >= r.h * 4.5) return; const q = l.slice().sort((a, b) => Math.abs(a.cy - r.cy) - Math.abs(b.cy - r.cy)).slice(0, 4).sort((a, b) => a.g - b.g), meio = q.reduce((s, x) => s + x.w, 0) / 2;
    let s = 0, g = q[0].g; for (const x of q) { s += x.w; if (s >= meio) { g = x.g; break; } } if (Math.abs(r.g - g) > .035) Object.assign(r, caixaEm(r.volta, g));
  });
}
async function acharLinhas(img, lado = LADO) {
  const k = Math.min(lado / Math.max(img.width, img.height), 1.6), w = Math.max(32, Math.round(img.width * k / 32) * 32), h = Math.max(32, Math.round(img.height * k / 32) * 32);
  const c = tela(w, h), x = ctxDe(c); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h);
  const m = (await rodar(sAchar, paraTensor(x, w, h, w), [1, 3, h, w])).data, visto = new Uint8Array(w * h), fila = new Int32Array(w * h), R = [], fx = img.width / w, fy = img.height / h;
  for (let i0 = 0; i0 < m.length; i0++) {
    if (visto[i0] || m[i0] <= .3) continue;
    let a = 0, b = 0, soma = 0; fila[b++] = i0; visto[i0] = 1; const borda = [];
    while (a < b) {
      const i = fila[a++], px = i % w, py = (i - px) / w; soma += m[i]; let fora = px === 0 || py === 0 || px === w - 1 || py === h - 1;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = px + dx, ny = py + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const j = ny * w + nx; if (m[j] > .3) { if (!visto[j]) { visto[j] = 1; fila[b++] = j; } } else fora = true; }
      if (fora) { borda.push([px, py], [px + 1, py], [px, py + 1], [px + 1, py + 1]); }
    }
    if (b < 12 || soma / b < .5) continue;
    const r = retangulo(borda); if (!r || r.w < 3 || r.h < 3) continue;
    R.push(r);
  }
  endireitar(R);
  return R.map((r) => { const d = r.w * r.h * 1.65 / (2 * (r.w + r.h)); return { cx: r.cx * fx, cy: r.cy * fy, w: (r.w + 2 * d) * fx, h: (r.h + 2 * d) * fy, g: r.g }; }); // o modelo marca só o miolo da linha: cresce até as pontas das letras
}

// ---------------------------------------------------------------------
//  2) ler uma linha
// ---------------------------------------------------------------------
async function lerLinha(img, r) {
  const k = ALTURA / r.h, w = Math.max(16, Math.min(1200, Math.round(r.w * k))), larg = Math.max(96, Math.ceil(w / 8) * 8), c = tela(w, ALTURA), x = ctxDe(c);
  x.imageSmoothingQuality = 'high'; x.translate(w / 2, ALTURA / 2); x.scale(k, k); x.rotate(-r.g); x.drawImage(img, -r.cx, -r.cy);
  const f = paraTensor(x, w, ALTURA, larg), sai = await rodar(sLer, f, [1, 3, ALTURA, larg]), T = sai.dims[1], N = sai.dims[2], d = sai.data; let ant = 0, t = [], soma = 0;
  for (let i = 0; i < T; i++) { let j = 0, v = d[i * N]; for (let n = 1; n < N; n++) if (d[i * N + n] > v) { v = d[i * N + n]; j = n; } if (j && j !== ant) { t.push([letras[j - 1], (i + .5) * larg / T]); soma += v; } ant = j; }
  if (!t.length) return null;
  // o modelo quase nunca escreve o espaço: mede o vão sem tinta entre cada letra e a anterior (e o Etiqueta diz onde uma palavra acaba)
  const cinza = new Float32Array(w * ALTURA); for (let y = 0; y < ALTURA; y++) for (let q = 0; q < w; q++) cinza[y * w + q] = f[larg * ALTURA + y * larg + q];
  const tinta = new Float32Array(w); let maior = 0; for (let q = 0; q < w; q++) { let a = 9, b = -9; for (let y = 6; y < ALTURA - 6; y++) { const v = cinza[y * w + q]; if (v < a) a = v; if (v > b) b = v; } tinta[q] = b - a; if (b - a > maior) maior = b - a; }
  const vazio = maior * .38, V = [0]; for (let i = 1; i < t.length; i++) { let m = 0, n = 0; for (let q = Math.round(t[i - 1][1]); q <= t[i][1] && q < w; q++) { if (tinta[q] < vazio) { n++; if (n > m) m = n; } else n = 0; } V.push(m); }
  const s = Etiqueta.espacar(t.map(x => x[0]), V);
  return Object.assign({ t: s.replace(/\s+/g, ' ').trim(), c: soma / t.length }, self.DEPURAR ? { ls: t.map(x => x[0]), vaos: V } : {});
}
// ---------------------------------------------------------------------
//  3) o preço por pedaços
// ---------------------------------------------------------------------
/** Um pedaço da imagem, sem a inclinação: u e v são as distâncias até o centro da linha r (deitada). */
function recorte(img, r, u0, v0, u1, v1, alt) {
  const s = Math.min(alt / (v1 - v0), 900 / (u1 - u0)), w = Math.max(8, Math.round((u1 - u0) * s)), h = Math.max(8, Math.round((v1 - v0) * s)), c = tela(w, h), x = ctxDe(c);
  x.imageSmoothingQuality = 'high'; x.scale(s, s); x.translate(-u0, -v0); x.rotate(-r.g); x.translate(-r.cx, -r.cy); x.drawImage(img, 0, 0);
  const p = x.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h); for (let i = 0; i < g.length; i++) { const k = i * 4; g[i] = p[k + 3] < 128 ? 255 : (p[k] * 299 + p[k + 1] * 587 + p[k + 2] * 114) / 1000; }
  return { w, h, s, u0, v0, g, fora: (i) => p[i * 4 + 3] < 128 };
}
/** O que é tinta (1) e o que é papel (0). A tinta é sempre a menor parte. */
function tintaDe(R) {
  const H = new Uint32Array(256), n = R.g.length; let tot = 0, soma = 0; for (let i = 0; i < n; i++) if (!R.fora(i)) { H[R.g[i]]++; tot++; soma += R.g[i]; }
  let w0 = 0, s0 = 0, melhor = -1, corte = 128; for (let k = 0; k < 256; k++) { w0 += H[k]; if (!w0) continue; const w1 = tot - w0; if (!w1) break; s0 += k * H[k]; const d = s0 / w0 - (soma - s0) / w1, v = w0 * w1 * d * d; if (v > melhor) { melhor = v; corte = k; } }
  let esc = 0; for (let k = 0; k <= corte; k++) esc += H[k]; const escura = esc <= tot / 2, b = new Uint8Array(n);
  for (let i = 0; i < n; i++) b[i] = !R.fora(i) && (R.g[i] <= corte) === escura ? 1 : 0;
  return b;
}
/** As peças de tinta (cada algarismo é uma): { x0, y0, x1, y1, h, w }. */
function pecas(b, w, h) {
  const v = new Uint8Array(w * h), fila = new Int32Array(w * h), L = [];
  for (let i0 = 0; i0 < b.length; i0++) {
    if (!b[i0] || v[i0]) continue; let a = 0, n = 0, x0 = w, y0 = h, x1 = 0, y1 = 0; fila[n++] = i0; v[i0] = 1;
    while (a < n) { const i = fila[a++], x = i % w, y = (i - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (b[j] && !v[j]) { v[j] = 1; fila[n++] = j; } } }
    if (n >= 14 && y1 - y0 >= 4) L.push({ x0, y0, x1: x1 + 1, y1: y1 + 1, w: x1 - x0 + 1, h: y1 - y0 + 1, n });
  }
  return L;
}
/**
 * O 1 sem o pé (como o da Montserrat) e o 7 enganam o leitor, e as duas leituras erram juntas. A forma desempata: no 1, a ponta de baixo fica embaixo da ponta direita de cima;
 * no 7, bem mais para a esquerda. Devolve a distância entre as duas, em alturas do algarismo.
 */
function pontas(b, w, p) {
  const direita = (de, ate) => { let m = -1; for (let y = Math.round(p.y0 + p.h * de); y < p.y0 + p.h * ate; y++) for (let x = p.x1 - 1; x > m && x >= p.x0; x--) if (b[y * w + x]) { m = x; break; } return m; };
  const c = direita(.03, .2), q = direita(.8, .97); return c < 0 || q < 0 ? null : (c - q) / p.h;
}
const UM_SETE = { 1: (d) => d < .26, 7: (d) => d > .13 };
/** Os algarismos lidos (um para cada peça) têm a forma deles? */
function formaBate(b, w, ps, algs) { return algs.length !== ps.length || ps.every((p, i) => { const f = UM_SETE[algs[i]]; if (!f) return true; const d = pontas(b, w, p); if (self.DEPURAR) (self.PONTAS = self.PONTAS || []).push([algs[i], d === null ? null : Number(d.toFixed(3))]); return d === null || f(d); }); }
const soNumeros = (s) => s.toUpperCase().replace(/\s/g, '').replace(/^R?[S$](?=[\dOIL])/, '').replace(/^R5(?=\d)/, '').replace(/^R/, '').replace(/O|Q|D/g, '0').replace(/I|L|\||!/g, '1').replace(/[^\d]/g, '');
/**
 * r: a caixa do número maior da etiqueta (ou só a dos centavos, quando os reais não foram achados). Devolve { v: centavos, certo, forma: os algarismos têm a forma deles, c } ou null.
 * Separa as peças pela altura: as altas são os reais; as duas pequenas à direita são os centavos. Sem peças pequenas, procura a vírgula entre elas.
 */
async function precoPorPedacos(img, r, soCentavos, larga) {
  const A = r.h, R = soCentavos ? recorte(img, r, -r.w / 2 - (larga ? 6 : 3.2) * A, -A * .8, r.w / 2 + .6 * A, A * 2.2, 170) : recorte(img, r, -r.w / 2 - (larga ? 2.4 : .9) * A, -A * .74, r.w / 2 + 1.7 * A, A * .74, 150);
  const T = tintaDe(R), L = pecas(T, R.w, R.h).filter(p => p.w < R.w * .5 && !(p.y0 <= 1 && p.y1 >= R.h - 1)), meio = soCentavos ? 0 : (0 - R.v0) * R.s, uDe = (x) => x / R.s + R.u0;
  const daLinha = (p) => soCentavos || (uDe(p.x1) > -r.w / 2 - .1 * A && uDe(p.x0) < r.w / 2 + .1 * A && p.y0 < meio && p.y1 > meio);
  const altas = L.filter(p => daLinha(p) && p.w <= p.h * 2.6 && p.h >= R.h * (soCentavos ? .2 : .28)); if (!altas.length) return null;
  const hs = altas.map(p => p.h).sort((a, b) => b - a), H = hs.find((h, i) => i + 1 < hs.length && hs[i + 1] > h * .9 && h > hs[0] / 1.3) || hs[0], igual = (p, q) => Math.abs(p.h - q.h) < H * .16 && Math.abs(p.y1 - q.y1) < H * .16;
  const G = altas.filter(p => p.h > H * .84 && p.h < H * 1.3).sort((a, b) => a.x0 - b.x0); if (!G.length) return null;
  // os reais: as altas vizinhas
  let grupo = [G[G.length - 1]]; for (let i = G.length - 2; i >= 0; i--) { if (igual(G[i], grupo[0]) && grupo[0].x0 - G[i].x1 < H * .55) grupo.unshift(G[i]); else break; }
  if (grupo[0].x0 <= 1 && !larga) return await precoPorPedacos(img, r, soCentavos, true); // (o começo ficou de fora do recorte)
  const ult = grupo[grupo.length - 1], base = ult.y1, topo = ult.y0;
  // (uma peça grande logo antes dos reais, que não entrou no grupo: pode ser um algarismo que escapou)
  const escapou = L.some(p => grupo.indexOf(p) < 0 && p.x1 <= grupo[0].x0 + H * .1 && grupo[0].x0 - p.x1 < H * .6 && p.h > H * .55 && p.h < H * 1.7 && Math.min(p.y1, base) - Math.max(p.y0, topo) > p.h * .5);
  const pequenas = L.filter(p => p.x0 >= ult.x1 - H * .12 && p.x0 < ult.x1 + H * 1.9 && p.h >= H * .24 && p.h <= H * .8 && p.y0 > topo - H * .2 && p.y1 < base + H * .2 && p.w <= p.h * 2.4).sort((a, b) => a.x0 - b.x0);
  const lerGrupo = async (g) => { const x0 = Math.min(...g.map(p => p.x0)), x1 = Math.max(...g.map(p => p.x1)), y0 = Math.min(...g.map(p => p.y0)), y1 = Math.max(...g.map(p => p.y1)), h = (y1 - y0), m = h * .16, u = uDe((x0 + x1) / 2), v = (y0 + y1) / 2 / R.s + R.v0, c = Math.cos(r.g), s = Math.sin(r.g); return await lerLinha(img, { cx: r.cx + u * c - v * s, cy: r.cy + u * s + v * c, w: (x1 - x0 + 2 * m) / R.s, h: (h + 2 * m) / R.s, g: r.g }); };
  // os centavos: duas pequenas lado a lado, na mesma altura (embaixo delas pode estar escrito "UN" ou "KG")
  const fileiras = []; pequenas.forEach((p) => { const f = fileiras.find(q => { const z = q[q.length - 1]; return Math.abs((z.y0 + z.y1) / 2 - (p.y0 + p.y1) / 2) < Math.max(z.h, p.h) * .35 && p.x0 - z.x1 < Math.max(z.h, p.h) * .6 && Math.abs(z.h - p.h) < Math.max(z.h, p.h) * .28; }); if (f) f.push(p); else fileiras.push([p]); });
  for (const f of fileiras.filter(x => x.length === 2 || x.length === 1).sort((a, b) => b.length - a.length || a[0].y0 - b[0].y0)) {
    if (f.length === 1 && f[0].w < f[0].h * .9) continue; // (um só: dois algarismos grudados)
    const cen = await lerGrupo(f), cd = cen ? soNumeros(cen.t) : ''; if (cd.length !== 2) continue;
    const rea = await lerGrupo(grupo), rt = rea ? rea.t.replace(/\s/g, '') : '', rd = soNumeros(rt); if (!rd || rd.length > 4) return null;
    return { v: Number(rd) * 100 + Number(cd), certo: !escapou && f.length === 2 && rt.replace(/[.,']/g, '').length === grupo.length, forma: formaBate(T, R.w, grupo, rd) && formaBate(T, R.w, f, cd), c: Math.min(cen.c, rea.c), H: H / R.s };
  }
  // tudo do mesmo tamanho: a vírgula (uma peça baixinha, no pé) com dois algarismos depois
  const q = grupo, virg = L.filter(p => p.h < H * .42 && p.y0 > base - H * .32 && p.x0 > q[0].x0 && p.x1 < ult.x1), d = virg.map(p => q.filter(z => z.x0 > p.x0 + p.w * .3).length);
  if (q.length >= 3 && d.indexOf(2) >= 0) { const tudo = await lerGrupo(q), n = tudo ? soNumeros(tudo.t) : ''; if (n.length >= 3 && n.length <= 6) return { v: Number(n), certo: !escapou && tudo.t.replace(/[\s.,']/g, '').length === q.length, forma: formaBate(T, R.w, q, n), c: tudo.c, H: H / R.s }; }
  return null;
}

async function ler(img, tv) {
  const t0 = performance.now(), R = (await acharLinhas(img, tv ? LADO_TV : LADO)).filter(r => r.w * r.h > 60).sort((a, b) => b.h - a.h).slice(0, tv ? 90 : 24), t1 = performance.now(), L = [];
  for (const r of R) { const l = await lerLinha(img, r); if (l && l.t && l.c > .45) L.push(Object.assign(l, { x: r.cx - r.w / 2, y: r.cy - r.h / 2, w: r.w, h: r.h, g: r.g })); }
  L.sort((a, b) => a.y - b.y); if (tv) return { linhas: L, pedacos: [], e: null, ms: Math.round(performance.now() - t0), msAchar: Math.round(t1 - t0), msPreco: 0 }; // (na TV são muitos preços: quem confere é a leitura seguinte)
  // cada número que pode ser o preço é lido de novo por pedaços; vale o de algarismos mais altos (o do atacado e o "de" são menores)
  const t2 = performance.now(), pedacos = [];
  for (const o of Etiqueta.ondeEstaOPreco(L)) {
    const r = { cx: o.l.x + o.l.w / 2, cy: o.l.y + o.l.h / 2, w: o.l.w, h: o.l.h, g: o.l.g || 0 }; let p = await precoPorPedacos(img, r, o.soCentavos);
    if (!p && !o.soCentavos && o.poucos) p = await precoPorPedacos(img, r, true);
    if (!p && !o.soCentavos && !o.poucos) { // não deu por pedaços: lê a mesma linha de novo, com outro recorte
      const l = await lerLinha(img, Object.assign({}, r, { w: r.w + r.h * .22, h: r.h * 1.14 })), v = l && Etiqueta.precoDaLinha(Object.assign({}, o.l, { t: l.t, c: l.c })); if (v) p = { v, certo: false, c: l.c, H: o.l.h * .62, repete: true };
    }
    if (p) pedacos.push(Object.assign(p, { linha: L.indexOf(o.l) }));
  }
  return { linhas: L, pedacos, e: Etiqueta.entender(L, pedacos), ms: Math.round(performance.now() - t0), msAchar: Math.round(t1 - t0), msPreco: Math.round(performance.now() - t2) };
}

let fila = Promise.resolve();
self.onmessage = (e) => {
  const d = e.data || {};
  fila = fila.then(async () => {
    if (d.tipo === 'abrir') { const t = performance.now(); await abrir(d); self.postMessage({ tipo: 'aberto', ms: Math.round(performance.now() - t) }); }
    if (d.tipo === 'ler') { const r = await ler(d.imagem, d.tv); if (d.imagem.close) d.imagem.close(); self.postMessage(Object.assign({ tipo: 'lido', id: d.id }, r)); }
  }).catch((x) => self.postMessage({ tipo: 'erro', id: d.id, de: d.tipo, mensagem: String((x && x.message) || x) }));
};
