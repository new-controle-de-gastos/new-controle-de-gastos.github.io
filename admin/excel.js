// =====================================================================
//  v21: MONTA UM ARQUIVO DO EXCEL (.xlsx) AQUI MESMO, sem passar pelo servidor.
//  Um .xlsx é um zip com páginas em XML. Aqui só tem o necessário: várias abas, títulos, filtro, primeira linha parada, datas, dinheiro e linhas listradas.
//  Excel.criar([aba, ...]) devolve o arquivo (Blob). Cada aba é uma destas:
//    { nome, colunas: [{ t: 'Data', tipo: 'data' }], linhas: [[valor, ...]] }          tabela com filtro
//    { nome, livre: [[{ v, s }, ...], ...], larguras: [28, 14, ...], mesclar: ['A1:F1'] }   página montada à mão
// =====================================================================
const Excel = (() => {
  // ---- os jeitos de mostrar uma célula (a ordem é o número do estilo no styles.xml) ----
  const NUMFMT = { data: 'dd/mm/yyyy', hora: 'hh:mm', momento: 'dd/mm/yyyy hh:mm', dinheiro: '#,##0.00', litro: '#,##0.000', inteiro: '#,##0', mes: 'mmm/yyyy', pct: '0%' };
  const idFmt = {};
  Object.keys(NUMFMT).forEach((k, i) => { idFmt[k] = 164 + i; });
  // f: fonte (0 normal, 1 cabeçalho, 2 título, 3 cinza, 4 negrito, 5 seção) · b: fundo (0 nada, 2 azul) · l: linhas em volta (0 nenhuma, 1 fina, 2 total) · a: alinhamento
  const ESTILOS = {
    nada: {}, texto: { l: 1 }, longo: { l: 1, quebra: 1 }, data: { l: 1, n: 'data', a: 'center' }, hora: { l: 1, n: 'hora', a: 'center' }, momento: { l: 1, n: 'momento', a: 'center' }, dinheiro: { l: 1, n: 'dinheiro' }, litro: { l: 1, n: 'litro' },
    inteiro: { l: 1, n: 'inteiro' }, mes: { l: 1, n: 'mes', a: 'left' }, pct: { l: 1, n: 'pct' }, cab: { f: 1, b: 2, l: 1 }, cabNum: { f: 1, b: 2, l: 1, a: 'right' }, titulo: { f: 2 }, sub: { f: 3 }, secao: { f: 5 },
    total: { f: 4, l: 2 }, totalNum: { f: 4, l: 2, n: 'dinheiro' }, totalInt: { f: 4, l: 2, n: 'inteiro' }, totalPct: { f: 4, l: 2, n: 'pct' }, negrito: { l: 1, f: 4 }, dinheiroNegrito: { l: 1, f: 4, n: 'dinheiro' }
  };
  const NUM = {};
  Object.keys(ESTILOS).forEach((k, i) => { NUM[k] = i; });
  const TIPOS_NUM = ['dinheiro', 'litro', 'inteiro', 'pct'];

  // (o XML não aceita os caracteres de controle; e uma célula vai até 32.767 letras)
  const xe = (s) => String(s).slice(0, 32000).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function coluna(i) { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; }
  /** O número do Excel para uma data (o relógio de quem lê: 1 = 01/01/1900). */
  function serial(d) { return (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()) - Date.UTC(1899, 11, 30)) / 86400000; }

  function estilosXml() {
    const fonte = (tam, cor, negrito) => `<font>${negrito ? '<b/>' : ''}<sz val="${tam}"/><color rgb="FF${cor}"/><name val="Calibri"/><family val="2"/></font>`;
    const lado = (n, cor) => `<${n} style="thin"><color rgb="FF${cor}"/></${n}>`;
    const xf = (e) => `<xf numFmtId="${e.n ? idFmt[e.n] : 0}" fontId="${e.f || 0}" fillId="${e.b || 0}" borderId="${e.l || 0}" xfId="0" applyFont="1" applyFill="1" applyBorder="1"${e.n ? ' applyNumberFormat="1"' : ''} applyAlignment="1">` +
      `<alignment vertical="${e.quebra ? 'top' : 'center'}"${e.a ? ` horizontal="${e.a}"` : ''}${e.quebra ? ' wrapText="1"' : ''}/></xf>`;
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      `<numFmts count="${Object.keys(NUMFMT).length}">${Object.keys(NUMFMT).map(k => `<numFmt numFmtId="${idFmt[k]}" formatCode="${NUMFMT[k]}"/>`).join('')}</numFmts>` +
      `<fonts count="6">${fonte(11, '1C242C')}${fonte(11, 'FFFFFF', 1)}${fonte(18, '1D3A5C', 1)}${fonte(11, '6B7785')}${fonte(11, '1D3A5C', 1)}${fonte(13, '1D3A5C', 1)}</fonts>` +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1D3A5C"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      `<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border>${lado('left', 'DDE4EA')}${lado('right', 'DDE4EA')}${lado('top', 'DDE4EA')}${lado('bottom', 'DDE4EA')}<diagonal/></border>` +
      `<border>${lado('left', 'DDE4EA')}${lado('right', 'DDE4EA')}<top style="medium"><color rgb="FF1D3A5C"/></top>${lado('bottom', 'DDE4EA')}<diagonal/></border></borders>` +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      `<cellXfs count="${Object.keys(ESTILOS).length}">${Object.keys(ESTILOS).map(k => xf(ESTILOS[k])).join('')}</cellXfs>` +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '<dxfs count="1"><dxf><fill><patternFill patternType="solid"><fgColor rgb="FFF1F6FB"/><bgColor rgb="FFF1F6FB"/></patternFill></fill></dxf></dxfs></styleSheet>';
  }

  /** Uma célula. As palavras ficam numa lista só (sharedStrings): é o que todos os programas leem. */
  function celula(ref, v, s, palavras) {
    if (v == null || v === '' || (typeof v === 'number' && !isFinite(v))) return `<c r="${ref}" s="${s}"/>`;
    if (v instanceof Date) return isNaN(v) ? `<c r="${ref}" s="${s}"/>` : `<c r="${ref}" s="${s}"><v>${Math.round(serial(v) * 1e8) / 1e8}</v></c>`;
    if (typeof v === 'number') return `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
    const t = String(v);
    palavras.usos++;
    if (!palavras.mapa.has(t)) palavras.mapa.set(t, palavras.mapa.size);
    return `<c r="${ref}" s="${s}" t="s"><v>${palavras.mapa.get(t)}</v></c>`;
  }
  /** O tamanho que o valor ocupa na tela (para a largura da coluna). */
  function comprimento(v, tipo) {
    if (v == null || v === '') return 0;
    if (tipo === 'data') return 10;
    if (tipo === 'hora') return 5;
    if (tipo === 'momento') return 16;
    if (typeof v === 'number') return (tipo === 'dinheiro' ? 3 : tipo === 'litro' ? 4 : 0) + Math.ceil(String(Math.trunc(Math.abs(v))).length * 4 / 3) + 1;
    return String(v).split('\n').reduce((m, l) => Math.max(m, l.length), 0);
  }

  function abaXml(aba, primeira, palavras) {
    const partes = [], larg = [];
    let fim = '';
    if (aba.livre) {
      aba.livre.forEach((lin, i) => {
        const alto = (lin[0] || {}).s === 'titulo' ? ' ht="28" customHeight="1"' : '';
        partes.push(`<row r="${i + 1}"${alto}>${lin.map((c, k) => (c ? celula(coluna(k) + (i + 1), c.v, NUM[c.s || 'nada'], palavras) : '')).join('')}</row>`);
      });
      (aba.larguras || []).forEach((l, i) => { larg[i] = l; });
      if ((aba.mesclar || []).length) fim += `<mergeCells count="${aba.mesclar.length}">${aba.mesclar.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`;
    } else {
      const cols = aba.colunas, ult = coluna(cols.length - 1), n = aba.linhas.length + 1;
      partes.push(`<row r="1" ht="21" customHeight="1">${cols.map((c, k) => celula(coluna(k) + '1', c.t, NUM[TIPOS_NUM.includes(c.tipo) ? 'cabNum' : 'cab'], palavras)).join('')}</row>`);
      cols.forEach((c, k) => { larg[k] = c.t.length + 5; });
      aba.linhas.forEach((lin, i) => {
        partes.push(`<row r="${i + 2}">${cols.map((c, k) => {
          larg[k] = Math.max(larg[k], comprimento(lin[k], c.tipo) + 2);
          return celula(coluna(k) + (i + 2), lin[k], NUM[c.tipo || 'texto'], palavras);
        }).join('')}</row>`);
      });
      cols.forEach((c, k) => { larg[k] = Math.min(larg[k], c.max || 46); });
      fim += `<autoFilter ref="A1:${ult}${n}"/>`;
      if (n > 1) fim += `<conditionalFormatting sqref="A2:${ult}${n}"><cfRule type="expression" dxfId="0" priority="1"><formula>MOD(ROW(),2)=1</formula></cfRule></conditionalFormatting>`; // listras (continuam certas ao ordenar)
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
      `<sheetViews><sheetView${aba.livre ? ' showGridLines="0"' : ''}${primeira ? ' tabSelected="1"' : ''} workbookViewId="0">${aba.livre ? '' : '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/>'}</sheetView></sheetViews>` +
      `<sheetFormatPr defaultRowHeight="17" customHeight="1"/><cols>${larg.map((l, i) => `<col min="${i + 1}" max="${i + 1}" width="${l}" customWidth="1"/>`).join('')}</cols>` +
      `<sheetData>${partes.join('')}</sheetData>${fim}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${aba.livre ? 'portrait' : 'landscape'}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  }

  // ---- o zip ----
  let TAB = null;
  function crc32(b) {
    if (!TAB) { TAB = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; TAB[i] = c >>> 0; } }
    let c = 0xFFFFFFFF;
    for (let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  /** Aperta (deflate). Num navegador antigo, sem isso, vai sem apertar: o arquivo só fica maior. */
  async function apertar(b) {
    if (typeof CompressionStream === 'undefined') return null;
    try {
      const r = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
      return r.length < b.length ? r : null;
    } catch (e) { return null; }
  }
  async function zip(arquivos) {
    const d = new Date(), hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const pedacos = [], central = [];
    let pos = 0, tamCentral = 0;
    for (const [nome, texto] of arquivos) {
      const cru = new TextEncoder().encode(texto), n = new TextEncoder().encode(nome), menor = await apertar(cru), dados = menor || cru;
      const campos = (v) => { v.setUint16(0, 20, true); v.setUint16(2, 0x0800, true); v.setUint16(4, menor ? 8 : 0, true); v.setUint16(6, hora, true); v.setUint16(8, dia, true); v.setUint32(10, crc32(cru), true); v.setUint32(14, dados.length, true); v.setUint32(18, cru.length, true); v.setUint16(22, n.length, true); };
      const cab = new Uint8Array(30 + n.length), vc = new DataView(cab.buffer);
      vc.setUint32(0, 0x04034b50, true); campos(new DataView(cab.buffer, 4)); cab.set(n, 30);
      const cen = new Uint8Array(46 + n.length), ve = new DataView(cen.buffer);
      ve.setUint32(0, 0x02014b50, true); ve.setUint16(4, 20, true); campos(new DataView(cen.buffer, 6)); ve.setUint32(42, pos, true); cen.set(n, 46);
      pedacos.push(cab, dados); central.push(cen);
      pos += cab.length + dados.length; tamCentral += cen.length;
    }
    const fim = new Uint8Array(22), vf = new DataView(fim.buffer);
    vf.setUint32(0, 0x06054b50, true); vf.setUint16(8, central.length, true); vf.setUint16(10, central.length, true); vf.setUint32(12, tamCentral, true); vf.setUint32(16, pos, true);
    return new Blob([...pedacos, ...central, fim], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  async function criar(abas, { autor = 'Controle de Gastos' } = {}) {
    const palavras = { mapa: new Map(), usos: 0 }, MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', cab = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    const paginas = abas.map((a, i) => abaXml(a, i === 0, palavras));
    const nomes = abas.map((a, i) => (a.livre ? '' : `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xe(a.nome)}'!$A$1:$${coluna(a.colunas.length - 1)}$${a.linhas.length + 1}</definedName>`)).join('') +
      abas.map((a, i) => (a.livre ? '' : `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${xe(a.nome)}'!$1:$1</definedName>`)).join('');
    return await zip([
      ['[Content_Types].xml', cab + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
        abas.map((a, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>'],
      ['_rels/.rels', cab + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
      ['docProps/core.xml', cab + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>${xe(autor)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`],
      ['xl/workbook.xml', cab + `<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="12000" activeTab="0"/></bookViews><sheets>${abas.map((a, i) => `<sheet name="${xe(a.nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${nomes ? `<definedNames>${nomes}</definedNames>` : ''}</workbook>`],
      ['xl/_rels/workbook.xml.rels', cab + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${abas.map((a, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}` +
        `<Relationship Id="rId${abas.length + 1}" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId${abas.length + 2}" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
      ['xl/styles.xml', estilosXml()],
      ['xl/sharedStrings.xml', cab + `<sst xmlns="${MAIN}" count="${palavras.usos}" uniqueCount="${palavras.mapa.size}">${[...palavras.mapa.keys()].map(t => `<si><t xml:space="preserve">${xe(t)}</t></si>`).join('')}</sst>`],
      ...paginas.map((p, i) => [`xl/worksheets/sheet${i + 1}.xml`, p])
    ]);
  }

  return { criar, coluna };
})();
if (typeof window !== 'undefined') window.Excel = Excel;
if (typeof module !== 'undefined') module.exports = Excel; // (para o teste)
