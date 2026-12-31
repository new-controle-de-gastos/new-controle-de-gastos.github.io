// Controle de Gastos em Viagem - v32: falar em vez de digitar (o campo "Observações" do lançamento).
// 1º, o reconhecimento de voz do próprio navegador: escreve na hora e não gasta a IA. Onde ele não existe ou não funciona,
// o app grava, o servidor escreve o que foi falado e o áudio é jogado fora. Nos dois casos, só o texto fica.
'use strict';

const Fala = (() => {
  const App_ = () => window.App;
  const MAXIMO_S = 120; // a gravação para sozinha (dá perto de 2.000 letras)
  let semNavegador = !(window.SpeechRecognition || window.webkitSpeechRecognition);
  let A = null; // o que está acontecendo: { campo, botao, caixa, estado, aoMudar, base, modo: 'ouvindo' | 'gravando' | 'escrevendo', rec, relogio, parando, promessa }

  const ocupada = () => !!A;
  function mostrar(modo, texto) {
    if (!A) return;
    A.modo = modo;
    A.caixa.classList.toggle('ouvindo', modo === 'ouvindo' || modo === 'gravando');
    A.botao.textContent = modo === 'escrevendo' ? '…' : '■';
    A.botao.disabled = modo === 'escrevendo';
    A.botao.setAttribute('aria-label', 'Parar');
    A.estado.className = 'obs-estado' + (modo === 'escrevendo' ? ' escrevendo' : '');
    A.estado.innerHTML = '<i></i><span></span>';
    A.estado.lastChild.textContent = texto;
  }
  /** Terminou: o botão volta a ser o microfone. recado: o que aconteceu, se não deu; perdeu: falou e o texto não saiu. */
  function fim(recado, perdeu) {
    const a = A;
    if (!a) return;
    A = null;
    clearInterval(a.relogio); clearTimeout(a.guarda);
    a.caixa.classList.remove('ouvindo');
    a.botao.textContent = '🎤';
    a.botao.disabled = false;
    a.botao.setAttribute('aria-label', a.rotulo);
    a.estado.className = 'obs-estado' + (recado ? ' recado' : ' oculto');
    a.estado.textContent = recado || '';
    a.pronto(!perdeu);
  }
  /** O texto de antes + o que foi falado (com o espaço e a letra maiúscula no lugar certo). */
  function juntar(base, falado) {
    const f = String(falado || '').replace(/\s+/g, ' ').trim();
    if (!f) return base;
    const comeca = !base.trim() || /[.!?\n]\s*$/.test(base);
    return base + (!base || /\s$/.test(base) ? '' : ' ') + (comeca ? f.charAt(0).toUpperCase() + f.slice(1) : f);
  }
  function escrever(falado) {
    const max = Number(A.campo.getAttribute('maxlength')) || 2000;
    A.campo.value = juntar(A.base, falado).slice(0, max);
    A.campo.scrollTop = A.campo.scrollHeight;
    A.aoMudar();
  }

  // ---- o reconhecimento de voz do navegador ----
  /** O Android às vezes repete, em cada pedaço, o que já tinha mandado ("olá", "olá tudo", "olá tudo bem"): fica só o último. */
  function textoDe(resultados) {
    let t = '';
    for (const r of Array.from(resultados)) {
      const p = String((r[0] && r[0].transcript) || '').replace(/\s+/g, ' ').trim();
      if (p) t = p.toLowerCase().startsWith(t.toLowerCase()) ? p : (t + ' ' + p).trim();
    }
    return t;
  }
  async function ouvir() {
    const a = A;
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    let r;
    try { r = new Rec(); } catch (e) { semNavegador = true; return gravar(); }
    r.lang = 'pt-BR';
    r.interimResults = true;
    r.continuous = false; // (com true, o Android repete frases; aqui, uma pausa recomeça sozinho)
    let texto = '';
    let erro = '';
    let comecou = false;
    a.rec = r;
    r.onstart = () => { comecou = true; clearTimeout(a.guarda); if (A === a && !a.parando) mostrar('ouvindo', 'Ouvindo… toque para parar'); };
    r.onresult = (e) => { if (A !== a) return; texto = textoDe(e.results); if (texto) { a.falou = true; escrever(texto); } };
    r.onerror = (e) => { erro = (e && e.error) || 'erro'; };
    r.onend = async () => {
      clearTimeout(a.guarda);
      if (A !== a) return;
      a.rec = null;
      a.base = a.campo.value;
      if (a.parando) return fim(a.falou || a.semRecado ? '' : 'Não ouvi nada. Toque no 🎤 e fale.');
      if (erro === 'not-allowed') return semPermissao();
      if (erro && erro !== 'no-speech' && erro !== 'aborted' && !a.falou) { if (erro !== 'network') semNavegador = true; return gravar(); } // aqui não funciona: grava
      if (texto && a.vezes < 40) { a.vezes++; return ouvir(); } // só uma pausa: continua ouvindo
      return fim(a.falou ? '' : 'Não ouvi nada. Toque no 🎤 e fale.');
    };
    try { r.start(); } catch (e) { semNavegador = true; return gravar(); }
    // alguns navegadores aceitam o pedido e nunca respondem
    if (await Permissoes.estado('microphone') === 'sim' && A === a && !comecou) {
      a.guarda = setTimeout(() => { if (A !== a || comecou) return; semNavegador = true; r.onend = null; try { r.abort(); } catch (e) { /* já parou */ } a.rec = null; gravar(); }, 5000);
    }
    return null;
  }
  async function semPermissao() {
    const a = A;
    const op = a.op;
    a.semRecado = true;
    fim('');
    if (await Permissoes.relembrar('microphone')) comecar(op);
  }

  // ---- grava, e o servidor escreve ----
  async function gravar() {
    const a = A;
    if (!Gravador.suportado() || !Api.urlConfigurada()) return fim('Este navegador não deixa falar aqui. Digite.');
    try {
      await Gravador.iniciar();
    } catch (e) {
      if (e && e.name === 'NotAllowedError') return semPermissao();
      return fim('Não foi possível usar o microfone. Digite.');
    }
    if (A !== a) { Gravador.cancelar(); return null; }
    const tique = () => { if (A !== a || a.modo !== 'gravando') return; const s = Gravador.segundos(); mostrar('gravando', `Gravando ${App_().fmtDuracao(s)}… toque para parar`); if (s >= MAXIMO_S) parar(); };
    mostrar('gravando', 'Gravando 0:00… toque para parar');
    a.relogio = setInterval(tique, 500);
    if (a.parando) return parar();
    return null;
  }
  async function transcrever() {
    const a = A;
    clearInterval(a.relogio);
    mostrar('escrevendo', 'Escrevendo o que você falou…');
    const g = await Gravador.parar();
    if (A !== a) return;
    if (!g) return fim('Não ouvi nada. Toque no 🎤 e fale.');
    try {
      const r = await Api.chamar('transcrever', { base64: Api.paraBase64(new Uint8Array(await g.blob.arrayBuffer())), mime: g.blob.type || 'audio/webm' }, { tempoMs: 60000 });
      if (A !== a) return;
      if (r && r.texto) { escrever(r.texto); return fim(''); }
      return fim('Não entendi o que foi falado. Fale de novo ou digite.', true);
    } catch (e) {
      if (A !== a) return;
      return fim(e && /^ia_/.test(e.codigo || '') ? 'A IA está ocupada agora. Digite ou tente daqui a pouco.' : navigator.onLine ? 'Não deu para escrever o que você falou. Digite ou tente de novo.' : 'A internet caiu: não deu para escrever o que você falou. Digite.', true);
    }
  }

  /** op: { campo, botao, caixa, estado, aoMudar } */
  function comecar(op) {
    if (A) return A.promessa;
    if (Gravador.gravando()) { App_().toast('Termine a gravação que está em andamento antes.'); return Promise.resolve(false); }
    let pronto;
    const promessa = new Promise((ok) => { pronto = ok; });
    A = Object.assign({ op, base: op.campo.value, vezes: 0, falou: false, parando: false, rotulo: op.botao.getAttribute('aria-label') || 'Falar', pronto, promessa }, op);
    if (!navigator.onLine) { fim('Sem internet não dá para escrever o que você fala. Digite aqui.'); return promessa; }
    mostrar('ouvindo', 'Abrindo o microfone…');
    if (semNavegador) gravar(); else ouvir();
    return promessa;
  }
  /** Para de ouvir. Devolve a promessa de quando o texto estiver no campo (false = falou e o texto não saiu; o recado fica embaixo do campo). */
  function parar() {
    const a = A;
    if (!a) return Promise.resolve(true);
    if (a.modo === 'escrevendo') return a.promessa;
    a.parando = true;
    if (a.modo === 'gravando') { transcrever(); return a.promessa; }
    if (a.rec) {
      try { a.rec.stop(); } catch (e) { fim(''); }
      setTimeout(() => { if (A === a && a.modo === 'ouvindo') { try { a.rec && a.rec.abort(); } catch (e) { /* já parou */ } fim(''); } }, 2500); // (não respondeu: fica o que já foi escrito)
    }
    return a.promessa;
  }
  /** Saiu da tela: para tudo, sem mexer em mais nada. */
  function cancelar() {
    const a = A;
    if (!a) return;
    A = null;
    clearInterval(a.relogio); clearTimeout(a.guarda);
    if (a.rec) { a.rec.onend = null; a.rec.onresult = null; try { a.rec.abort(); } catch (e) { /* já parou */ } }
    if (a.modo === 'gravando' || a.modo === 'escrevendo') Gravador.cancelar();
    a.caixa.classList.remove('ouvindo');
    a.botao.textContent = '🎤'; a.botao.disabled = false; a.botao.setAttribute('aria-label', a.rotulo);
    a.estado.className = 'obs-estado oculto'; a.estado.textContent = '';
    a.pronto(false);
  }
  // o app foi para o segundo plano: para de ouvir (o que já foi falado fica)
  document.addEventListener('visibilitychange', () => { if (document.hidden && A && A.modo !== 'escrevendo') parar(); });
  return { comecar, parar, cancelar, ocupada, _juntar: juntar, _textoDe: textoDe, _semNavegador: (v) => { if (v !== undefined) semNavegador = v; return semNavegador; } };
})();
