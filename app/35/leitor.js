// =====================================================================
//  v35: O LEITOR DE ETIQUETAS NESTE CELULAR
//  Lê letras e números (não é leitor de código de barras). É baixado uma vez só e fica guardado: depois funciona sem internet.
//  Os arquivos pesados moram numa pasta própria do site (leitor/1/), fora das pastas das versões: uma versão nova do app não baixa tudo de novo.
//  Quem lê é o leitor-fundo.js, num processo separado (a câmera não trava). Aqui: baixar, conferir, guardar, abrir e pedir a leitura.
// =====================================================================
const Leitor = (() => {
  const PASTA = 'leitor/1/', LISTA = 'leitor.json';
  const GAVETA = Base.chave('leitor-de-etiquetas-1'); // (não começa com "gastos-": o sw.js apaga as gavetas de versões antigas do app)
  const TAMANHO_MB = '9,5';
  let fundo = null;       // { w, aberto: Promise, esperando: Map, n }
  let baixando = null;    // { promessa, parte: 0 a 1, ouvintes }
  let pronto = null;      // null = ainda não conferiu

  const suportado = () => !!(window.Worker && window.caches && window.DecompressionStream && window.OffscreenCanvas && window.createImageBitmap && window.WebAssembly && crypto.subtle);
  const url = (n) => Base.raiz + PASTA + n;
  const abrirGaveta = () => caches.open(GAVETA);
  async function lista(c) { const r = await c.match(url(LISTA)); return r ? r.json() : null; }
  /** O leitor está inteiro neste celular? */
  async function guardado() {
    if (pronto) return true;
    if (!suportado()) return false;
    try {
      const c = await abrirGaveta(), l = await lista(c); if (!l) return false;
      const tem = new Set((await c.keys()).map(r => r.url));
      pronto = Object.keys(l.arquivos).every(n => tem.has(url(n)));
    } catch (e) { pronto = false; }
    return pronto;
  }
  const hex = (b) => Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
  async function trazer(n, info, aoAndar) {
    const r = await fetch(url(n), { cache: 'no-cache' }); if (!r.ok) throw new Error(n + ': ' + r.status);
    const partes = []; let tam = 0;
    if (r.body && r.body.getReader) { const l = r.body.getReader(); for (;;) { const { done, value } = await l.read(); if (done) break; partes.push(value); tam += value.length; aoAndar(tam); } } else { const b = new Uint8Array(await r.arrayBuffer()); partes.push(b); aoAndar(b.length); }
    const b = new Uint8Array(await new Blob(partes).arrayBuffer());
    if (info && hex(await crypto.subtle.digest('SHA-256', b)) !== info.resumo) throw new Error(n + ': veio pela metade');
    return b;
  }
  /** Baixa o que falta. aoAndar(0 a 1). Quem chama de novo no meio acompanha o mesmo download. */
  function baixar(aoAndar) {
    if (baixando) { if (aoAndar) { baixando.ouvintes.push(aoAndar); aoAndar(baixando.parte); } return baixando.promessa; }
    const B = baixando = { parte: 0, ouvintes: aoAndar ? [aoAndar] : [] };
    const andar = (v) => { B.parte = v; B.ouvintes.forEach((f) => { try { f(v); } catch (e) { /* a tela já fechou */ } }); };
    B.promessa = (async () => {
      if (!suportado()) throw Object.assign(new Error('sem suporte'), { codigo: 'sem_suporte' });
      const c = await abrirGaveta(), l = JSON.parse(new TextDecoder().decode(await trazer(LISTA, null, () => {}))), nomes = Object.keys(l.arquivos), total = nomes.reduce((s, n) => s + l.arquivos[n].tamanho, 0), tem = new Set((await c.keys()).map(r => r.url)); let feito = 0;
      const antes = await lista(c).catch(() => null); await c.put(url(LISTA), new Response(JSON.stringify(l))); // (se a internet cair no meio, da próxima vez só baixa o que faltou)
      for (const n of nomes) {
        if (!(tem.has(url(n)) && antes && antes.arquivos[n] && antes.arquivos[n].resumo === l.arquivos[n].resumo)) {
          const b = await trazer(n, l.arquivos[n], (t) => andar((feito + t) / total));
          await c.put(url(n), new Response(b, { headers: { 'Content-Type': 'application/octet-stream' } }));
        }
        feito += l.arquivos[n].tamanho; andar(feito / total);
      }
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* opcional */ }
      pronto = true; return true;
    })();
    B.promessa.catch(() => {}).then(() => { if (baixando === B) baixando = null; });
    return B.promessa;
  }
  async function aberto(n) { const r = await (await abrirGaveta()).match(url(n)); if (!r) { pronto = null; throw Object.assign(new Error('falta ' + n), { codigo: 'falta' }); } return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
  /** Liga o leitor (leva 1 a 2 segundos na primeira vez; depois ele fica ligado até a câmera fechar). */
  function ligar() {
    if (fundo) return fundo.aberto;
    const F = fundo = { w: null, esperando: new Map(), n: 0, aberto: null };
    F.aberto = (async () => {
      const l = await lista(await abrirGaveta()); if (!l) throw Object.assign(new Error('sem leitor'), { codigo: 'falta' });
      const [motor, wasm, achar, ler] = await Promise.all(['motor.js.gz', 'motor.wasm.gz', 'achar.onnx.gz', 'ler.onnx.gz'].map(aberto));
      if (fundo !== F) throw new Error('fechado');
      F.w = new Worker('leitor-fundo.js');
      await new Promise((ok, falha) => {
        const r = setTimeout(() => falha(new Error('demorou')), 45000);
        F.w.onmessage = (e) => {
          const d = e.data || {};
          if (d.tipo === 'aberto') { clearTimeout(r); ok(); return; }
          if (d.tipo === 'erro' && d.de === 'abrir') { clearTimeout(r); falha(new Error(d.mensagem)); return; }
          const fim = F.esperando.get(d.id); if (!fim) return; F.esperando.delete(d.id); fim(d.tipo === 'lido' ? d : null);
        };
        F.w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); clearTimeout(r); F.esperando.forEach(fim => fim(null)); F.esperando.clear(); falha(new Error((e && e.message) || 'o leitor parou')); if (fundo === F) fundo = null; };
        F.w.postMessage({ tipo: 'abrir', motor, wasm, achar, ler, letras: l.letras }, [motor, wasm, achar, ler]);
      });
      return true;
    })();
    F.aberto.catch(() => { if (fundo === F) { if (F.w) F.w.terminate(); fundo = null; } });
    return F.aberto;
  }
  /** Lê uma imagem (ImageBitmap, que é entregue ao leitor). tv: a TV do açougue (muitas linhas, sem conferir cada preço). Devolve { linhas, e: o que Etiqueta.entender achou, ms } ou null. */
  async function ler(imagem, { tv = false } = {}) {
    await ligar(); const F = fundo; if (!F || !F.w) return null;
    const id = ++F.n; return new Promise((ok) => { F.esperando.set(id, ok); F.w.postMessage({ tipo: 'ler', id, imagem, tv }, [imagem]); });
  }
  /** A câmera fechou: devolve a memória do celular. */
  function desligar() { const F = fundo; fundo = null; if (!F) return; if (F.w) F.w.terminate(); F.esperando.forEach(fim => fim(null)); F.esperando.clear(); }
  async function apagar() { desligar(); pronto = null; try { await caches.delete(GAVETA); } catch (e) { /* não havia */ } }

  return { suportado, guardado, baixar, ligar, ler, desligar, apagar, baixandoAgora: () => (baixando ? baixando.parte : null), TAMANHO_MB, _GAVETA: GAVETA };
})();
