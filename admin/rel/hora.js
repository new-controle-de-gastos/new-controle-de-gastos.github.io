// Copiado do app de gastos sem mudanças (obra/copiar_rel.py): o Administrador mostra as mesmas telas (rel-ponte.js).
// =====================================================================
//  A HORA DE ONDE A PESSOA ESTAVA (v29)
//  "dataHora" é um instante (o mesmo no mundo todo); "fuso" são os minutos do lugar onde foi lançado (-180 = Brasília, -240 = Manaus).
//  Hora.de(l) devolve um valor que, mostrado neste aparelho, dá a data e a hora do relógio DE LÁ: o jantar das 23h30 em Manaus continua
//  às 23h30 do mesmo dia depois que a pessoa volta para casa. Sem fuso (lançado antes da v29), fica como sempre foi.
// =====================================================================
const Hora = (() => {
  const MIN = 60000;
  /** O fuso deste aparelho naquela data. */
  const daqui = (ms) => -new Date(ms || Date.now()).getTimezoneOffset();
  const tem = (l) => !!l && l.fuso !== null && l.fuso !== undefined && l.fuso !== '' && Number.isInteger(Number(l.fuso)) && Math.abs(Number(l.fuso)) <= 840;
  function de(l, ms) {
    const t = ms === undefined ? l && l.dataHora : ms;
    if (!t || !tem(l)) return t;
    const relogio = Number(t) + Number(l.fuso) * MIN; // a data e a hora do relógio de lá, como se fosse o horário de Londres
    return relogio - daqui(relogio - daqui(relogio) * MIN) * MIN;
  }
  /** O contrário: x é o que este aparelho entende do que a pessoa escreveu no formulário (a hora de lá). */
  function para(l, x) {
    if (!x || !tem(l) || Number(l.fuso) === daqui(l.dataHora || x)) return x;
    return x + daqui(x) * MIN - Number(l.fuso) * MIN;
  }
  /** Minutos de diferença entre o relógio de lá e o daqui (0 = igual, ou não se sabe). */
  const diferenca = (l) => (tem(l) && l.dataHora ? Number(l.fuso) - daqui(l.dataHora) : 0);
  /** "no horário de lá (1 h a menos que aqui)" ou "". */
  function explica(l) {
    const d = diferenca(l);
    if (!d) return '';
    const h = Math.floor(Math.abs(d) / 60), m = Math.abs(d) % 60;
    return `no horário de lá (${[h ? h + ' h' : '', m ? m + ' min' : ''].filter(Boolean).join(' ')} a ${d < 0 ? 'menos' : 'mais'} que aqui)`;
  }
  return { de, para, daqui, tem, diferenca, explica };
})();
