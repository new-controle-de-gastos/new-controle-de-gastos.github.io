// =====================================================================
//  MOLDURA JÁ AJUSTADA (v30): acha a nota na foto para a tela de recorte
//  abrir com a moldura em volta dela. Tudo no próprio celular: sem
//  internet e sem IA. Papel = claro, quase sem cor, com letras miúdas e
//  borda reta. Regra de ouro: nunca cortar a nota. Na dúvida devolve null
//  (a moldura abre na foto inteira, como sempre foi).
// =====================================================================
const Moldura = (() => {
  const PONTOS = 80000; // a foto é examinada bem pequena (uns 240 x 330)
  const FOLGA = 0.018;  // espaço que sobra em volta da nota

  // ---------------- contas com a imagem ----------------
  const linear = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; linear[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  const curva = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

  /** máximo (ou mínimo) numa janela de 2r+1, primeiro nas linhas e depois nas colunas */
  function extremo(o, w, h, r, maior) {
    const n = w * h; const a = new Float32Array(n); const b = new Float32Array(n);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let v = o[y * w + x];
        for (let k = Math.max(0, x - r), f = Math.min(w - 1, x + r); k <= f; k++) { const q = o[y * w + k]; if (maior ? q > v : q < v) v = q; }
        a[y * w + x] = v;
      }
    }
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r); const y1 = Math.min(h - 1, y + r);
      for (let x = 0; x < w; x++) {
        let v = a[y * w + x];
        for (let k = y0; k <= y1; k++) { const q = a[k * w + x]; if (maior ? q > v : q < v) v = q; }
        b[y * w + x] = v;
      }
    }
    return b;
  }
  /** média numa janela de 2r+1 (com a borda repetida) */
  function media(o, w, h, r) {
    const n = w * h; const a = new Float32Array(n); const b = new Float32Array(n); const d = 2 * r + 1;
    for (let y = 0; y < h; y++) {
      const l = y * w; let s = 0;
      for (let k = -r; k <= r; k++) s += o[l + Math.min(w - 1, Math.max(0, k))];
      for (let x = 0; x < w; x++) { a[l + x] = s / d; s += o[l + Math.min(w - 1, x + r + 1)] - o[l + Math.max(0, x - r)]; }
    }
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += a[Math.min(h - 1, Math.max(0, k)) * w + x];
      for (let y = 0; y < h; y++) { b[y * w + x] = s / d; s += a[Math.min(h - 1, y + r + 1) * w + x] - a[Math.max(0, y - r) * w + x]; }
    }
    return b;
  }

  /** claridade e cor do PAPEL em cada ponto (sem as letras), e onde há letras */
  function separar(px, w, h) {
    const n = w * h; const L = new Float32Array(n); const A = new Float32Array(n); const B = new Float32Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const r = linear[px[p]]; const g = linear[px[p + 1]]; const b = linear[px[p + 2]];
      const x = curva((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505); const y = curva(0.2126 * r + 0.7152 * g + 0.0722 * b); const z = curva((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
      L[i] = 116 * y - 16; A[i] = 500 * (x - y); B[i] = 200 * (y - z);
    }
    const fechada = extremo(extremo(L, w, h, 4, true), w, h, 4, false); // tira as letras (e o que for mais fino que elas)
    const peso = new Float32Array(n); const a = new Float32Array(n); const b = new Float32Array(n); const letra = new Float32Array(n); const risco = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const d = fechada[i] - L[i]; const q = Math.exp(-(d * d) / 36) + 1e-3;
      peso[i] = q; a[i] = A[i] * q; b[i] = B[i] * q; letra[i] = d > 9 ? 1 : 0; risco[i] = d > 4.5 ? 1 : 0;
    }
    const mp = media(peso, w, h, 3); const ma = media(a, w, h, 3); const mb = media(b, w, h, 3);
    for (let i = 0; i < n; i++) { ma[i] /= mp[i]; mb[i] /= mp[i]; }
    const claro = media(media(fechada, w, h, 1), w, h, 1);
    return { L, claro, a: ma, b: mb, letras: media(letra, w, h, 7), risco };
  }

  /** o quanto o papel muda de cor em cada ponto (as bordas da nota) */
  function mudanca(c, w, h) {
    const g = new Float32Array(w * h);
    for (const [o, p] of [[c.claro, 1], [c.a, 2.56], [c.b, 2.56]]) {
      for (let y = 0; y < h; y++) {
        const s = Math.max(0, y - 1) * w; const m = y * w; const i = Math.min(h - 1, y + 1) * w;
        for (let x = 0; x < w; x++) {
          const e = Math.max(0, x - 1); const d = Math.min(w - 1, x + 1);
          const gx = (o[s + d] + 2 * o[m + d] + o[i + d] - o[s + e] - 2 * o[m + e] - o[i + e]) / 8;
          const gy = (o[i + e] + 2 * o[i + x] + o[i + d] - o[s + e] - 2 * o[s + x] - o[s + d]) / 8;
          g[m + x] += p * (gx * gx + gy * gy);
        }
      }
    }
    for (let i = 0; i < g.length; i++) g[i] = Math.sqrt(g[i]);
    return g;
  }

  // ---------------- formas ----------------
  /** contorno convexo dos pontos de uma região (pelo começo e o fim de cada linha) */
  function envolver(esq, dir, y0) {
    const p = [];
    for (let k = 0; k < esq.length; k++) if (dir[k] >= 0) { p.push([esq[k], y0 + k], [dir[k] + 1, y0 + k], [esq[k], y0 + k + 1], [dir[k] + 1, y0 + k + 1]); }
    p.sort((m, n) => m[0] - n[0] || m[1] - n[1]);
    const cruz = (o, m, n) => (m[0] - o[0]) * (n[1] - o[1]) - (m[1] - o[1]) * (n[0] - o[0]);
    const meia = (l) => { const s = []; for (const q of l) { while (s.length > 1 && cruz(s[s.length - 2], s[s.length - 1], q) <= 0) s.pop(); s.push(q); } s.pop(); return s; };
    return meia(p).concat(meia(p.slice().reverse()));
  }
  function areaDe(q) { let s = 0; for (let i = 0; i < q.length; i++) { const a = q[i]; const b = q[(i + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }
  /** o menor retângulo (torto, se for preciso) que contém a forma */
  function retangulo(q) {
    let m = null;
    for (let i = 0; i < q.length; i++) {
      const a = q[i]; const b = q[(i + 1) % q.length]; const c = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (c < 1e-6) continue;
      const ux = (b[0] - a[0]) / c; const uy = (b[1] - a[1]) / c; let u0 = 1e9; let u1 = -1e9; let v0 = 1e9; let v1 = -1e9;
      for (const p of q) { const u = p[0] * ux + p[1] * uy; const v = -p[0] * uy + p[1] * ux; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
      const area = (u1 - u0) * (v1 - v0);
      if (!m || area < m.area) m = { area, ux, uy, u0, u1, v0, v1 };
    }
    return m;
  }

  /** separa a máscara em regiões e devolve cada uma com o tamanho, a caixa e a forma */
  function regioes(mascara, w, h, minimo) {
    const n = w * h; const rot = new Int32Array(n); const fila = new Int32Array(n); const r = []; let k = 0;
    for (let s = 0; s < n; s++) {
      if (!mascara[s] || rot[s]) continue;
      k++; let i = 0; let f = 0; fila[f++] = s; rot[s] = k; let x0 = w; let x1 = 0; let y0 = h; let y1 = 0;
      while (i < f) {
        const p = fila[i++]; const x = p % w; const y = (p - x) / w;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && mascara[p - 1] && !rot[p - 1]) { rot[p - 1] = k; fila[f++] = p - 1; }
        if (x < w - 1 && mascara[p + 1] && !rot[p + 1]) { rot[p + 1] = k; fila[f++] = p + 1; }
        if (y > 0 && mascara[p - w] && !rot[p - w]) { rot[p - w] = k; fila[f++] = p - w; }
        if (y < h - 1 && mascara[p + w] && !rot[p + w]) { rot[p + w] = k; fila[f++] = p + w; }
      }
      if (f >= minimo) r.push({ id: k, n: f, x0, y0, x1, y1, pontos: fila.slice(0, f) });
    }
    return r;
  }

  /** medidas de uma região: forma, cor, letras, posição. A região entra sem os furos (letras, QR Code, carimbo). */
  function medir(r, c, w, h) {
    const bw = r.x1 - r.x0 + 3; const bh = r.y1 - r.y0 + 3; const m = new Uint8Array(bw * bh); // 1 = região, 2 = fora
    for (const p of r.pontos) { const x = p % w; const y = (p - x) / w; m[(y - r.y0 + 1) * bw + x - r.x0 + 1] = 1; }
    const f = new Int32Array(bw * bh); let i = 0; let t = 0; f[t++] = 0; m[0] = 2;
    while (i < t) {
      const p = f[i++]; const x = p % bw;
      if (x > 0 && !m[p - 1]) { m[p - 1] = 2; f[t++] = p - 1; }
      if (x < bw - 1 && !m[p + 1]) { m[p + 1] = 2; f[t++] = p + 1; }
      if (p >= bw && !m[p - bw]) { m[p - bw] = 2; f[t++] = p - bw; }
      if (p < bw * (bh - 1) && !m[p + bw]) { m[p + bw] = 2; f[t++] = p + bw; }
    }
    const alt = r.y1 - r.y0 + 1; const esq = new Int32Array(alt).fill(1e6); const dir = new Int32Array(alt).fill(-1);
    let area = 0; let letras = 0; let sx = 0; let sy = 0; const passo = Math.max(1, Math.round(r.n / 2500)); const cl = new Float32Array(3600); const ca = new Float32Array(3600); const cb = new Float32Array(3600); let k = 0;
    for (let y = 0; y < alt; y++) {
      for (let x = 0; x < bw - 2; x++) {
        if (m[(y + 1) * bw + x + 1] === 2) continue;
        const X = x + r.x0; const Y = y + r.y0; const p = Y * w + X;
        area++; letras += c.letras[p]; sx += X; sy += Y; if (X < esq[y]) esq[y] = X; if (X > dir[y]) dir[y] = X;
        if (area % passo === 0 && k < 3600) { cl[k] = c.claro[p]; ca[k] = c.a[p]; cb[k] = c.b[p]; k++; }
      }
    }
    const forma = envolver(esq, dir, r.y0); const ret = retangulo(forma); const casco = areaDe(forma);
    return { area, forma, ret, reto: area / Math.max(1, ret.area), solido: area / Math.max(1, casco), cheio: r.n / area, letras: letras / area, claro: meioDe(cl, k), a: meioDe(ca, k), b: meioDe(cb, k),
      cx: sx / area / w, cy: sy / area / h, x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, m, bw, bh };
  }
  const degrau = (v, meio, larg) => 1 / (1 + Math.exp(-(v - meio) / larg));
  /** quanto a região parece uma nota (0 a pouco mais de 1) */
  function notaDe(q, c, w, h, claroFora) {
    const cor = Math.hypot(q.a, q.b); const lados = (q.x0 <= 0) + (q.x1 >= w - 1); const topo = (q.y0 <= 0) + (q.y1 >= h - 1); const centro = 1 - Math.min(1, Math.hypot(q.cx - 0.5, q.cy - 0.5) / 0.6);
    let n = q.reto * q.solido * (0.35 + Math.min(1, q.letras / 0.10)) * (0.4 + centro) * degrau(q.claro, 52, 7) * (1 - degrau(cor, 22, 5)) * (1 - 0.22 * (lados + topo)) *
      (0.6 + Math.min(0.6, Math.max(-0.12, (q.claro - claroFora) / 40))) * Math.sqrt(Math.min(1, q.area / (w * h) / 0.12));
    if (lados === 2 && topo) n *= 0.35;
    return n;
  }
  /** o valor do meio de uma lista */
  function meioDe(l, n) { const o = l.subarray(0, n); o.sort(); return o[n >> 1]; }
  /** a cor típica (o meio) do que está fora: a mesa. dentro(x, y) diz se o ponto é da nota. Com "soL", só a claridade. */
  function mesaDe(dentro, c, w, h, soL) {
    const passo = 4; const teto = Math.ceil(w / passo) * Math.ceil(h / passo); const l = new Float32Array(teto); const a = new Float32Array(teto); const b = new Float32Array(teto); let n = 0;
    for (let y = 1; y < h; y += passo) for (let x = 1; x < w; x += passo) if (!dentro(x, y)) { const p = y * w + x; l[n] = c.claro[p]; a[n] = c.a[p]; b[n] = c.b[p]; n++; }
    if (n < 12) return null;
    return soL ? { L: meioDe(l, n) } : { L: meioDe(l, n), a: meioDe(a, n), b: meioDe(b, n) };
  }
  const dentroDa = (q) => (x, y) => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1 && q.m[(y - q.y0 + 1) * q.bw + x - q.x0 + 1] !== 2;

  // ---------------- a nota continua depois da dobra ou da sombra? ----------------
  /** cor média do papel numa fila de pontos: do lugar u, v0 a u, v1 (nas direções do retângulo). Devolve null se quase tudo cai fora da foto. */
  function fila(c, w, h, r, u, v0, v1, k, deitada) {
    let n = 0; let L = 0; let a = 0; let b = 0; let t = 0;
    for (let i = 0; i < k; i++) {
      const v = v0 + (v1 - v0) * (i + 0.5) / k; const uu = deitada ? v : u; const vv = deitada ? u : v;
      const x = Math.round(uu * r.ux - vv * r.uy - 0.5); const y = Math.round(uu * r.uy + vv * r.ux - 0.5);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const p = y * w + x; n++; L += c.claro[p]; a += c.a[p]; b += c.b[p]; t += c.letras[p];
    }
    return n < k * 0.5 ? null : { L: L / n, a: a / n, b: b / n, letras: t / n };
  }
  const distancia = (p, q) => Math.sqrt((p.L - q.L) * (p.L - q.L) + 2.5 * ((p.a - q.a) * (p.a - q.a) + (p.b - q.b) * (p.b - q.b)));
  const mesmoPapel = (p, q, larga) => Math.abs(p.a - q.a) < 5.5 && Math.abs(p.b - q.b) < 6.5 && p.L - q.L > (larga ? -44 : -26) && p.L - q.L < (larga ? 24 : 13);

  /** Estica o retângulo enquanto o papel continuar: mesma cor (ou na sombra) por dentro e outra coisa dos lados. */
  function esticar(q, c, w, h) {
    const r = Object.assign({}, q.ret); const papel = { L: q.claro, a: q.a, b: q.b }; let mudou = true; let voltas = 0;
    while (mudou && voltas++ < 4) {
      mudou = false;
      for (const lado of ['u0', 'u1', 'v0', 'v1']) {
        const deitada = lado[0] === 'v'; const lo = deitada ? r.u0 : r.v0; const hi = deitada ? r.u1 : r.v1; const larg = hi - lo; const comp = deitada ? r.v1 - r.v0 : r.u1 - r.u0;
        if (larg < 12 || comp < 8) continue;
        const s = lado[1] === '0' ? -1 : 1; const folga = Math.max(5, 0.05 * Math.max(w, h)); let bom = 0; let falha = 0; let ate = r[lado];
        // a cor dos lados, ao longo da parte que já é nota
        const fl = [[lo - 9, lo - 4], [hi + 4, hi + 9]];
        for (let d = 2; d < 2 * Math.max(w, h); d += 1.5) {
          const u = r[lado] + s * d; const dentro = fila(c, w, h, r, u, lo + larg * 0.12, hi - larg * 0.12, 24, deitada);
          if (!dentro) { if (bom >= 4) ate = r[lado] + s * (d + 3); break; }
          let ok = mesmoPapel(dentro, papel, true);
          if (ok) {
            let dif = 0; let vistos = 0;
            for (const [f0, f1] of fl) { const f = fila(c, w, h, r, u, f0, f1, 4, deitada); if (!f) continue; vistos++; if (distancia(dentro, f) > 7) dif++; }
            const temLetras = dentro.letras > 0.5 * q.letras; const naSombra = papel.L - dentro.L >= 26 || dentro.L - papel.L >= 13; // (ou no claro)
            ok = vistos === 0 ? dentro.letras > 0.04 && (!naSombra || temLetras) : (dif === vistos && (!naSombra || temLetras || vistos === 2)) || (dif > 0 && temLetras);
          }
          if (ok) { bom++; falha = 0; if (bom >= 5) { ate = u; } } else { falha += 1.5; if (bom < 5) bom = 0; if (falha > folga) break; }
        }
        if (Math.abs(ate - r[lado]) > 1) { r[lado] = ate; mudou = true; }
      }
    }
    return r;
  }
  /** confere cada lado: há mesmo uma borda ali (outra cor do lado de fora)? e fora da caixa ainda parece papel com letras? */
  function bordas(r, cx, papel, letras, c, w, h) {
    const longe = 0.03 * Math.max(w, h); const mesa = mesaDe((x, y) => x >= cx.x0 - longe && x < cx.x1 + longe && y >= cx.y0 - longe && y < cx.y1 + longe, c, w, h);
    const lados = {}; const alcance = Math.max(8, 0.12 * Math.max(w, h));
    for (const lado of ['u0', 'u1', 'v0', 'v1']) {
      const deitada = lado[0] === 'v'; const lo = deitada ? r.u0 : r.v0; const hi = deitada ? r.u1 : r.v1; const s = lado[1] === '0' ? -1 : 1; const K = 14; let vistos = 0; let nitidos = 0; let n = 0; let m = 0;
      for (let i = 0; i < K; i++) {
        const a = lo + (hi - lo) * (0.06 + 0.88 * i / K); const b = lo + (hi - lo) * (0.06 + 0.88 * (i + 1) / K);
        const fora = fila(c, w, h, r, r[lado] + s * 5, a, b, 4, deitada);
        if (fora) {
          const fora2 = fila(c, w, h, r, r[lado] + s * 8, a, b, 4, deitada) || fora; const dentro = fila(c, w, h, r, r[lado] - s * 5, a, b, 4, deitada) || papel;
          vistos++; if (Math.max(distancia(dentro, fora), distancia(dentro, fora2)) > 6.5) nitidos++;
        }
        for (let d = 3; d < alcance; d += 3) {
          const u = r[lado] + s * d; const v = (a + b) / 2; const uu = deitada ? v : u; const vv = deitada ? u : v; const x = Math.round(uu * r.ux - vv * r.uy - 0.5); const y = Math.round(uu * r.uy + vv * r.ux - 0.5);
          if (x < 0 || y < 0 || x >= w || y >= h) break;
          if (x >= cx.x0 && x < cx.x1 && y >= cx.y0 && y < cx.y1) continue; // está dentro da moldura: não é cortado
          n++; const p = y * w + x; const cor = { L: c.claro[p], a: c.a[p], b: c.b[p] };
          if (mesmoPapel(cor, papel, true) && c.letras[p] > 0.45 * letras && !(mesa && distancia(cor, mesa) < 7)) m++; // a mesa pintada (granito) não conta
        }
      }
      lados[lado] = { vistos: vistos / K, nitido: vistos ? nitidos / vistos : 1, papelFora: n > 20 ? m / n : 0 };
    }
    return lados;
  }
  /** a parte de um polígono que fica dentro da foto */
  function aparar(q, w, h) {
    for (const [e, lim, maior] of [[0, 0, true], [0, w, false], [1, 0, true], [1, h, false]]) {
      const s = [];
      for (let i = 0; i < q.length; i++) {
        const a = q[i]; const b = q[(i + 1) % q.length]; const da = maior ? a[e] >= lim : a[e] <= lim; const db = maior ? b[e] >= lim : b[e] <= lim;
        if (da) s.push(a);
        if (da !== db) { const t = (lim - a[e]) / (b[e] - a[e]); s.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
      }
      q = s;
    }
    return q;
  }
  /** a caixa reta que contém a região e o retângulo esticado, sem sair da foto */
  function caixaDe(q, r, w, h) {
    const k = aparar(cantos(r), w, h).concat(q.forma); const xs = k.map((p) => p[0]); const ys = k.map((p) => p[1]);
    return { x0: Math.max(0, Math.min(...xs)), y0: Math.max(0, Math.min(...ys)), x1: Math.min(w, Math.max(...xs)), y1: Math.min(h, Math.max(...ys)) };
  }
  /** os quatro cantos de um retângulo torto */
  function cantos(r) { return [[r.u0, r.v0], [r.u1, r.v0], [r.u1, r.v1], [r.u0, r.v1]].map(([u, v]) => [u * r.ux - v * r.uy, u * r.uy + v * r.ux]); }

  /** mesa clara e lisa, da cor do papel: não dá para ver a borda, mas dá para ver onde estão as letras. A moldura fica em volta de TODAS elas. */
  function pelasLetras(c, w, h) {
    const n = w * h; const dens = media(c.risco, w, h, 4); const m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = dens[i] > 0.05 ? 1 : 0;
    let x0 = w; let y0 = h; let x1 = 0; let y1 = 0; let soma = 0; let q = 0;
    for (const r of regioes(m, w, h, 0.0008 * n)) { if (r.x0 < x0) x0 = r.x0; if (r.y0 < y0) y0 = r.y0; if (r.x1 > x1) x1 = r.x1; if (r.y1 > y1) y1 = r.y1; for (const p of r.pontos) { soma += c.letras[p]; q++; } }
    if (!q) return null;
    const area = (x1 - x0 + 1) * (y1 - y0 + 1) / n;
    if (soma / q < 0.07 || q / n / area < 0.45 || area < 0.06) return null; // pouca letra, ou espalhada: não é uma nota
    return { x0, y0, x1: x1 + 1, y1: y1 + 1 };
  }
  /** a folga em volta, sem sair da foto; null se a moldura ficaria do tamanho da foto */
  function comFolga(cx, f, w, h) {
    const s = { x0: Math.max(0, cx.x0 / w - f), y0: Math.max(0, cx.y0 / h - f), x1: Math.min(1, cx.x1 / w + f), y1: Math.min(1, cx.y1 / h + f) };
    for (const k of ['x0', 'y0']) if (s[k] < 0.03) s[k] = 0; // quase na beirada: deixa a foto até o fim
    for (const k of ['x1', 'y1']) if (s[k] > 0.97) s[k] = 1;
    return (s.x1 - s.x0) * (s.y1 - s.y0) > 0.93 ? null : s;
  }

  const CORTES = [1.2, 1.7, 2.3, 3.0, 4.0, 5.2];
  /** procura a nota numa imagem já pequena (px = RGBA). Devolve { nota, x0, y0, x1, y1 } em pedaços da foto, ou null (não achou, ou ficou em dúvida). */
  function procurar(px, w, h, dbg) {
    const c = separar(px, w, h); const g = mudanca(c, w, h); const n = w * h; const lista = []; const sai = (motivo) => { if (dbg) dbg.motivo = motivo; return null; };
    for (const t of CORTES) {
      const m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = g[i] < t ? 1 : 0;
      for (const r of regioes(m, w, h, 0.03 * n)) {
        const q = medir(r, c, w, h); const mesa = mesaDe(dentroDa(q), c, w, h, true); q.nota = notaDe(q, c, w, h, mesa ? mesa.L : q.claro); q.corte = t; lista.push(q);
      }
    }
    lista.sort((a, b) => b.nota - a.nota);
    let e = null;
    for (const q of lista.slice(0, 6)) {
      const r = esticar(q, c, w, h); const cresceu = (r.u1 - r.u0) * (r.v1 - r.v0) / Math.max(1, q.ret.area);
      const nota = q.nota * Math.sqrt(Math.min(1, cresceu * q.area / n / 0.35) / Math.min(1, q.area / n / 0.35)); // a parte que faltava conta no tamanho
      if (!e || nota > e.nota) e = { q, r, nota, cresceu };
    }
    const semBorda = () => { // não achou a borda do papel: tenta pelas letras
      const l = pelasLetras(c, w, h); const s = l && comFolga(l, 0.05, w, h); if (dbg) dbg.letrasSo = !!s; return s;
    };
    if (!e) { sai('nada'); return semBorda(); }
    const papel = { L: e.q.claro, a: e.q.a, b: e.q.b }; let cx = caixaDe(e.q, e.r, w, h);
    for (const q of lista) { // a mesma nota, só que inteira: nos cortes maiores o vinco da dobra some
      if (q === e.q || q.nota < 0.55 * e.nota || q.reto < 0.84 || q.solido < 0.9 || !mesmoPapel({ L: q.claro, a: q.a, b: q.b }, papel)) continue;
      const k = caixaDe(q, q.ret, w, h); const lx = Math.min(k.x1, cx.x1) - Math.max(k.x0, cx.x0); const ly = Math.min(k.y1, cx.y1) - Math.max(k.y0, cx.y0);
      if (lx <= 0 || ly <= 0 || lx * ly < 0.9 * (cx.x1 - cx.x0) * (cx.y1 - cx.y0) || (k.x1 - k.x0) * (k.y1 - k.y0) < 1.03 * (cx.x1 - cx.x0) * (cx.y1 - cx.y0)) continue;
      const r = esticar(q, c, w, h); e = { q, r, nota: Math.max(e.nota, q.nota), cresceu: (r.u1 - r.u0) * (r.v1 - r.v0) / Math.max(1, q.ret.area) }; cx = caixaDe(q, r, w, h);
    }
    const { q, r } = e; 
    if (dbg) Object.assign(dbg, { nota: e.nota, corte: q.corte, reto: q.reto, solido: q.solido, letras: q.letras, claro: q.claro, cor: Math.hypot(q.a, q.b), area: q.area / n, cheio: q.cheio, cresceu: e.cresceu, forma: q.forma });
    if (e.nota < 0.42) { sai('nota baixa'); return semBorda(); }
    if (q.letras < 0.045) { sai('sem letras'); return semBorda(); } // reflexo do sol, parede, guardanapo
    if (q.cheio < 0.83) return sai('não é papel'); // tem coisas grandes dentro (o mostrador da bomba)
    // lado sem borda nítida, ou com cara de nota do lado de fora: abre esse lado até o fim da foto
    let abertos = 0; const lados = bordas(r, cx, papel, q.letras, c, w, h);
    for (const lado of Object.keys(lados)) {
      const l = lados[lado]; if (l.vistos <= 0.25) continue;
      if (l.nitido < 0.5 || l.papelFora > 0.25) { r[lado] += (lado[1] === '0' ? -1 : 1) * 2 * Math.max(w, h); abertos++; }
    }
    if (dbg) dbg.abertos = abertos;
    if (abertos > 2) return sai('sem bordas');
    if (abertos) cx = caixaDe(q, r, w, h);
    const s = comFolga(cx, e.cresceu > 1.05 ? FOLGA * 1.6 : FOLGA, w, h);
    if (!s) return sai('já ocupa a foto');
    return s;
  }

  /** acha a nota numa tela (canvas) já com a foto. Devolve { x0, y0, x1, y1 } em pedaços da foto, ou null (fica a foto inteira). */
  function achar(tela) {
    const e = Math.min(1, Math.sqrt(PONTOS / (tela.width * tela.height))); const w = Math.round(tela.width * e); const h = Math.round(tela.height * e);
    if (w < 60 || h < 60) return null;
    const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(tela, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data; c.width = c.height = 0;
    return procurar(px, w, h);
  }

  return { achar, PONTOS, FOLGA, separar, mudanca, regioes, envolver, areaDe, retangulo, extremo, media, medir, notaDe, mesaDe, esticar, procurar };
})();
if (typeof module !== 'undefined') module.exports = Moldura;
