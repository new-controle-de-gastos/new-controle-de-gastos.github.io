// =====================================================================
//  v32: AS JANELAS DAS CONFIGURAÇÕES
//  Nas Configurações, cada assunto é uma linha. Tocou, abre uma tela com "O que é" e "Para que serve" e, embaixo, as opções.
//  Nas telas que são listas (Minhas localizações e Gastos mensais fixos), a explicação pode ser escondida depois de lida; o "?" do alto mostra de novo.
// =====================================================================
const Ajustes = (() => {
  const App = () => window.App;
  const $ = (id) => document.getElementById(id);
  const TELAS = ['cfg-grupos', 'cfg-dados', 'cfg-limpeza'];
  const TEXTOS = {
    lugares: {
      oque: 'Os lugares onde você já gastou: postos, mercados, oficinas, lojas. O app guarda sozinho, conforme você lança, e você também pode cadastrar.',
      itens: [['⭐', 'Favoritar', 'Toque na estrela das que você quer em cima. As outras vão pela quantidade de vezes: usou mais, sobe na lista.'],
        ['📍', 'Marcar no mapa', 'Quando você estiver lá, o app já reconhece.'],
        ['✏️', 'Corrigir', 'Toque na localização para mudar o nome, a categoria ou o endereço.'],
        ['🔗', 'Juntar as repetidas', 'Nome e endereço iguais contam juntos, sozinhos. Com dois endereços, o app mostra o mapa e pergunta.']]
    },
    fixos: {
      oque: 'Gastos que se repetem todo mês: aluguel, internet, academia. Você cadastra uma vez só.',
      itens: [['📅', 'Lembrar no calendário', 'Aparece no dia certo, tracejado, na tela Lançamentos.'],
        ['✓', 'Lançar com um toque', 'Pagou? Toque nele e em “Já paguei: lançar”.'],
        ['⏭️', 'Pular um mês', '“Este mês não” tira só daquele mês.'],
        ['🧮', 'Não mexe nos totais', 'Só entra na soma depois que você lançar.']]
    },
    grupos: {
      oque: 'Um lugar para dividir despesas entre várias pessoas: uma viagem, uma república, um churrasco.',
      itens: [['🧑‍🤝‍🧑', 'Juntar quem participa', 'Pode colocar até quem não tem o app.'],
        ['💸', 'Lançar cada despesa', 'Quem pagou e a parte de cada um, igual ou diferente.'],
        ['⚖️', 'Fazer o acerto', 'Mostra quem deve para quem e o que já foi pago.']]
    },
    camera: {
      oque: 'Aqui você escolhe com qual câmera o app fotografa as notas e quais lentes aparecem nela.',
      itens: [['📸', 'Câmera do app', 'Abre na hora, com foco, flash e o recorte da nota.'],
        ['📱', 'Câmera do celular', 'Use se a do app der problema neste aparelho.'],
        ['🔍', 'Lentes', 'O app descobre uma vez só as que o seu celular libera.']]
    },
    dados: {
      titulo: 'Bom saber',
      oque: 'O app guarda tudo no celular e manda uma cópia para o servidor. Aqui você escolhe se ele faz isso só no Wi-Fi ou também no 4G/5G.',
      itens: [['🪶', 'Gasta pouco', 'Um lançamento usa uns 5 KB, e uma foto, menos de 1 MB.'],
        ['🔒', 'Nada se perde', 'Sem internet, o gasto fica guardado no celular e vai depois.']]
    },
    limpeza: {
      titulo: 'Bom saber',
      oque: 'Apaga deste celular as fotos e os áudios que já foram enviados, para liberar espaço.',
      itens: [['🧾', 'Os gastos continuam aqui', 'Nenhum lançamento é apagado.'],
        ['☁️', 'As fotos ficam no servidor', 'Dá para ver de novo quando tiver internet.']]
    }
  };
  const LISTAS = { lugares: 'lg-corpo', fixos: 'cf-corpo' }; // as telas em que a explicação pode ser escondida
  let lidas = null; // as que a pessoa já escondeu (fica guardado neste celular)
  const abertas = new Set(); // as que ela pediu para ver de novo, pelo "?"

  function html(k) {
    const t = TEXTOS[k], esc = App().esc;
    return `<section class="oque" data-oque="${k}"><h4>O que é</h4><p>${esc(t.oque)}</p><h4>${esc(t.titulo || 'Para que serve')}</h4><ul>` +
      t.itens.map(([ic, b, s]) => `<li><i aria-hidden="true">${ic}</i><div><b>${esc(b)}</b><small>${esc(s)}</small></div></li>`).join('') + '</ul>' +
      (LISTAS[k] ? `<button type="button" class="oque-ok" data-entendi="${k}">Entendi, esconder</button>` : '') + '</section>';
  }
  /** A explicação de uma tela de lista: vazia se a pessoa já leu e escondeu. */
  async function explicacao(k) {
    if (!lidas) { try { lidas = new Set((await Banco.lerConfig('explicacoesLidas', [])) || []); } catch (e) { lidas = new Set(); } }
    return lidas.has(k) && !abertas.has(k) ? '' : html(k);
  }
  /** Entrou na tela de novo (não é uma volta): o que ela abriu pelo "?" fecha. */
  function entrou(k) { abertas.delete(k); }
  document.addEventListener('click', async (e) => {
    const ok = e.target.closest('[data-entendi]');
    if (ok) {
      const k = ok.dataset.entendi;
      abertas.delete(k);
      if (!lidas) lidas = new Set();
      lidas.add(k);
      ok.closest('.oque').remove();
      await Banco.gravarConfig('explicacoesLidas', Array.from(lidas));
      return;
    }
    const aj = e.target.closest('[data-ajuda]');
    if (aj) {
      const k = aj.dataset.ajuda, corpo = $(LISTAS[k]), aberta = corpo.querySelector('.oque');
      if (aberta) { abertas.delete(k); if (lidas && lidas.has(k)) aberta.remove(); } else { abertas.add(k); corpo.insertAdjacentHTML('afterbegin', html(k)); }
      window.scrollTo(0, 0);
    }
  });

  // ---- as telas que só existem por causa das Configurações ----
  function ehTela(t) { return TELAS.includes(t); }
  function preparar(tela) {
    const k = tela.slice(4), onde = document.querySelector(`#tela-${tela} [data-explica]`);
    if (onde && !onde.firstChild) onde.innerHTML = html(k);
  }
  async function ir(tela) { preparar(tela); await App().prepararAjuste(tela); App().mostrarTela(tela); }
  async function mostrar(tela) { preparar(tela); await App().prepararAjuste(tela); App().mostrarTela(tela, { empilhar: false }); }

  return { html, explicacao, entrou, ehTela, ir, mostrar };
})();
