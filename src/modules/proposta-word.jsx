// ═══════════════════════════════════════════════════════════════
// proposta-word.jsx — "Gerar Word": a proposta em .docx editável
//
// O PDF é a própria tela da proposta impressa (Puppeteer). O Word sai do
// mesmo lugar: percorre a proposta renderizada e escreve cada pedaço como
// parágrafo ou tabela do Word, com fonte, tamanho, cor, negrito, linhas,
// fundo e o logo. Elementos de edição (.no-print) ficam de fora.
//
// Sem biblioteca: o .docx é um zip de XMLs, montado aqui (zip sem
// compressão + CRC32). Parte pura entre os marcadores, testada em node.
// ═══════════════════════════════════════════════════════════════

// ── Proposta Word: parte pura ──
const PW_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function pwCrc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = PW_CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function pwUtf8(s) { return new TextEncoder().encode(String(s)); }

// Zip "stored" (sem compressão): [{ nome, dados: Uint8Array|string }] → Uint8Array
function pwZip(arquivos) {
  const partes = [], central = [];
  let off = 0;
  const u16 = (v) => [v & 0xFF, (v >>> 8) & 0xFF];
  const u32 = (v) => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];
  for (const a of arquivos) {
    const nome = pwUtf8(a.nome);
    const dados = typeof a.dados === "string" ? pwUtf8(a.dados) : a.dados;
    const crc = pwCrc32(dados);
    const local = new Uint8Array([
      ...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21),
      ...u32(crc), ...u32(dados.length), ...u32(dados.length), ...u16(nome.length), ...u16(0),
    ]);
    partes.push(local, nome, dados);
    central.push(new Uint8Array([
      ...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21),
      ...u32(crc), ...u32(dados.length), ...u32(dados.length), ...u16(nome.length), ...u16(0), ...u16(0),
      ...u16(0), ...u16(0), ...u32(0), ...u32(off),
    ]), nome);
    off += local.length + nome.length + dados.length;
  }
  const tamCentral = central.reduce((s, p) => s + p.length, 0);
  const fim = new Uint8Array([
    ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(arquivos.length), ...u16(arquivos.length),
    ...u32(tamCentral), ...u32(off), ...u16(0),
  ]);
  const todas = [...partes, ...central, fim];
  const out = new Uint8Array(todas.reduce((s, p) => s + p.length, 0));
  let p = 0;
  for (const x of todas) { out.set(x, p); p += x.length; }
  return out;
}

function pwXml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
    // caracteres de controle não cabem no XML do Word
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}
// "rgb(17, 24, 39)" / "rgba(0,0,0,0.5)" → "111827" (null = transparente)
function pwCor(css) {
  const m = String(css || "").match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
  if (p.length >= 4 && p[3] < 0.15) return null;
  const hex = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return (hex(p[0]) + hex(p[1]) + hex(p[2])).toUpperCase();
}
// Fonte da tela → fonte que o Word tem
function pwFonte(familia) {
  // vale a primeira fonte da lista: "Inter, …, sans-serif" é sem serifa
  const primeira = String(familia || "").toLowerCase().split(",")[0].replace(/["']/g, "").trim();
  if (/georgia|times|garamond|^serif$/.test(primeira)) return "Georgia";
  return "Arial";
}
const PW_PX_TWIP = 15;          // 1px = 0,75pt = 15 twips
const PW_PX_EMU = 9525;         // 1px = 9525 EMU
const PW_LARGURA_TWIP = 9638;   // A4 com 2 cm de margem dos lados (17 cm)

// Run de texto: { texto, b, i, cor, px, fonte, quebra }
function pwRun(r) {
  if (r.quebra) return "<w:r><w:br/></w:r>";
  if (r.imagem) return r.imagem;
  const props = [
    `<w:rFonts w:ascii="${r.fonte}" w:hAnsi="${r.fonte}" w:cs="${r.fonte}"/>`,
    r.b ? "<w:b/>" : "", r.i ? "<w:i/>" : "",
    r.cor ? `<w:color w:val="${r.cor}"/>` : "",
    `<w:sz w:val="${Math.max(10, Math.round((r.px || 13) * 1.5))}"/>`,
    `<w:szCs w:val="${Math.max(10, Math.round((r.px || 13) * 1.5))}"/>`,
    // a ordem dos itens do rPr é a do esquema do Word (shd depois do tamanho)
    r.fundo ? `<w:shd w:val="clear" w:color="auto" w:fill="${r.fundo}"/>` : "",
  ].join("");
  return `<w:r><w:rPr>${props}</w:rPr><w:t xml:space="preserve">${pwXml(r.texto)}</w:t></w:r>`;
}
// Parágrafo: { runs, alinha, antes, depois, linhaAbaixo, fundo, recuo }
function pwParagrafo(p) {
  const pPr = [
    p.linhaAbaixo ? `<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="${p.linhaAbaixo}"/></w:pBdr>` : "",
    p.fundo ? `<w:shd w:val="clear" w:color="auto" w:fill="${p.fundo}"/>` : "",
    `<w:spacing w:before="${Math.round(p.antes || 0)}" w:after="${Math.round(p.depois == null ? 60 : p.depois)}" w:line="276" w:lineRule="auto"/>`,
    p.recuo ? `<w:ind w:left="${Math.round(p.recuo)}"/>` : "",
    p.alinha && p.alinha !== "left" ? `<w:jc w:val="${p.alinha === "right" ? "right" : p.alinha === "center" ? "center" : "both"}"/>` : "",
  ].join("");
  return `<w:p><w:pPr>${pPr}</w:pPr>${(p.runs || []).map(pwRun).join("")}</w:p>`;
}
// Tabela: { larguras: [twips], linhas: [[{ blocos: [xml], fundo, bordas: {top,left,bottom,right: cor} }]] }
function pwTabela(t) {
  const borda = (lado, cor) => cor ? `<w:${lado} w:val="single" w:sz="6" w:space="0" w:color="${cor}"/>` : `<w:${lado} w:val="nil"/>`;
  const grade = t.larguras.map((w) => `<w:gridCol w:w="${Math.max(200, Math.round(w))}"/>`).join("");
  const linhas = t.linhas.map((linha) => "<w:tr>" + linha.map((c, i) => {
    const b = c.bordas || {};
    const tcPr = `<w:tcW w:w="${Math.max(200, Math.round(t.larguras[i] || 0))}" w:type="dxa"/>`
      + `<w:tcBorders>${borda("top", b.top)}${borda("left", b.left)}${borda("bottom", b.bottom)}${borda("right", b.right)}</w:tcBorders>`
      + (c.fundo ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.fundo}"/>` : "")
      + (c.vAlinha ? `<w:vAlign w:val="${c.vAlinha}"/>` : "");
    const corpo = (c.blocos && c.blocos.length) ? c.blocos.join("") : "<w:p/>";
    // célula precisa terminar em parágrafo
    const fecha = /<\/w:tbl>$/.test(corpo) ? "<w:p/>" : "";
    return `<w:tc><w:tcPr>${tcPr}</w:tcPr>${corpo}${fecha}</w:tc>`;
  }).join("") + "</w:tr>").join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="${Math.round(t.larguras.reduce((s, w) => s + w, 0))}" w:type="dxa"/>`
    + `<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr>`
    + `<w:tblGrid>${grade}</w:tblGrid>${linhas}</w:tbl>`;
}
function pwImagemXml(rid, id, larguraPx, alturaPx) {
  const cx = Math.round(larguraPx * PW_PX_EMU), cy = Math.round(alturaPx * PW_PX_EMU);
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/>`
    + `<wp:docPr id="${id}" name="Imagem ${id}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">`
    + `<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">`
    + `<pic:nvPicPr><pic:cNvPr id="${id}" name="imagem${id}.png"/><pic:cNvPicPr/></pic:nvPicPr>`
    + `<pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
    + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>`
    + `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

// Larguras das colunas (twips) para itens lado a lado na tela.
// O texto no Word sai no tamanho de leitura (13px → 9,75pt), maior que a
// página encolhida para o A4; por isso um item de uma linha só ("Apenas
// Arquitetura  R$ 20.000,00", "Antecipado") fica com a largura que o texto
// pede, e as colunas que quebram linha dividem o resto.
function pwLargurasDasColunas(itens, alvo) {
  const natural = itens.map((it) => Math.max(300, it.larguraPx * PW_PX_TWIP + 240));
  const prop = (lista, total) => { const s = lista.reduce((t, w) => t + w, 0) || 1; return lista.map((w) => (w / s) * total); };
  const fixos = itens.map((it) => !!it.umaLinha);
  const somaFix = natural.reduce((t, w, i) => t + (fixos[i] ? w : 0), 0);
  const flex = itens.map((it, i) => (fixos[i] ? 0 : Math.max(1, it.larguraPx)));
  const temFlex = flex.some((w) => w > 0);
  if (!temFlex || somaFix > alvo * 0.7) {
    // tudo de uma linha (ou não cabe): proporcional ao que o texto pede
    return prop(natural, alvo);
  }
  const resto = alvo - somaFix;
  const partes = prop(flex.map((w) => w), resto);
  return itens.map((_, i) => (fixos[i] ? natural[i] : partes[i]));
}

// Monta o .docx: corpo (xml dos blocos) + imagens [{ rid, dados: Uint8Array }]
function pwMontarDocx(corpoXml, imagens, titulo) {
  const imgs = imagens || [];
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">`
    + `<w:body>${corpoXml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>`
    + `<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + `<Relationship Id="rIdEstilos" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
    + imgs.map((im) => `<Relationship Id="${im.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${im.rid}.png"/>`).join("")
    + `</Relationships>`;
  const estilos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">`
    + `<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="20"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault>`
    + `<w:pPrDefault><w:pPr><w:spacing w:after="60"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>`
    + `<w:style w:type="table" w:default="1" w:styleId="TabelaNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/></w:tblPr></w:style>`
    + `</w:styles>`;
  const tipos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`
    + `<Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>`
    + `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>`
    + `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>`
    + `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>`
    + `</Types>`;
  const raiz = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>`
    + `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>`
    + `</Relationships>`;
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">`
    + `<dc:title>${pwXml(titulo || "Proposta")}</dc:title></cp:coreProperties>`;
  return pwZip([
    { nome: "[Content_Types].xml", dados: tipos },
    { nome: "_rels/.rels", dados: raiz },
    { nome: "docProps/core.xml", dados: core },
    { nome: "word/document.xml", dados: doc },
    { nome: "word/_rels/document.xml.rels", dados: rels },
    { nome: "word/styles.xml", dados: estilos },
    ...imgs.map((im) => ({ nome: `word/media/${im.rid}.png`, dados: im.dados })),
  ]);
}
// ── Proposta Word: fim da parte pura ──

// ── Leitura da tela (navegador) ─────────────────────────────────
// Estilo calculado no documento do próprio elemento (a cópia fica num iframe)
function pwCs(el) { return el.ownerDocument.defaultView.getComputedStyle(el); }
// Percorre a proposta renderizada e devolve { corpo, imagensPendentes }.
function pwLerProposta(raiz) {
  const pendentes = [];
  let nImg = 0;
  let escala = 1;

  const fora = (el) => {
    if (el.nodeType !== 1) return false;
    if (el.classList.contains("no-print") || el.getAttribute("data-no-print") === "true") return true;
    if (/^(BUTTON|SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SELECT)$/.test(el.tagName)) return true;
    const cs = pwCs(el);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return true;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0 && el.tagName !== "BR") return true;
    return false;
  };
  const vazio = (el) => !String(el.textContent || "").trim() && !el.querySelector("img,input,textarea");
  // Linha decorativa: div vazia, fina, com fundo (o "────" dos títulos)
  const linhaDecorativa = (el) => {
    if (!vazio(el)) return false;
    const r = el.getBoundingClientRect();
    const cs = pwCs(el);
    const cor = pwCor(cs.backgroundColor) || (parseFloat(cs.borderTopWidth) > 0 ? pwCor(cs.borderTopColor) : null);
    return !!cor && (r.height <= 3 || r.width <= 3);
  };
  const corDaLinha = (el) => { const cs = pwCs(el); return pwCor(cs.backgroundColor) || pwCor(cs.borderTopColor) || "E5E7EB"; };
  const filhosVisiveis = (el) => Array.from(el.children).filter((c) => !fora(c));
  const temTextoDireto = (el) => Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim());

  // Fundo atrás do texto: o do próprio elemento ou de um pai até o parágrafo
  function fundoDoTexto(pai) {
    let x = pai;
    for (let k = 0; x && k < 4; k++, x = x.parentElement) {
      const f = pwCor(pwCs(x).backgroundColor);
      if (f && f !== "FFFFFF") return x.getBoundingClientRect().width < 260 ? f : null;
      if (/^(TD|TABLE)$/.test(x.tagName)) break;
    }
    return null;
  }
  // Runs de um elemento "em linha" (texto corrido com spans)
  function runsDe(el) {
    const runs = [];
    const anda = (n) => {
      if (n.nodeType === 3) {
        const pai = n.parentElement;
        const cs = pwCs(pai);
        let t = n.textContent;
        const pre = /pre/.test(cs.whiteSpace);
        if (!pre) t = t.replace(/\s+/g, " ");
        if (cs.textTransform === "uppercase") t = t.toUpperCase();
        if (!t) return;
        const base = { b: (parseInt(cs.fontWeight, 10) || 400) >= 600, i: cs.fontStyle === "italic",
          cor: pwCor(cs.color), px: parseFloat(cs.fontSize) || 13, fonte: pwFonte(cs.fontFamily), fundo: fundoDoTexto(pai) };
        if (pre && t.includes("\n")) {
          t.split("\n").forEach((parte, k) => { if (k) runs.push({ quebra: true }); if (parte) runs.push({ ...base, texto: parte }); });
        } else runs.push({ ...base, texto: t });
        return;
      }
      if (n.nodeType !== 1 || fora(n)) return;
      if (n.tagName === "BR") { runs.push({ quebra: true }); return; }
      if (n.tagName === "IMG") { const im = imagem(n); if (im) runs.push({ imagem: im }); return; }
      if (n.tagName === "INPUT" || n.tagName === "TEXTAREA") {
        const cs = pwCs(n);
        const v = String(n.value || "");
        if (v) runs.push({ texto: v, b: (parseInt(cs.fontWeight, 10) || 400) >= 600, cor: pwCor(cs.color), px: parseFloat(cs.fontSize) || 13, fonte: pwFonte(cs.fontFamily) });
        return;
      }
      // item de flex/grid ao lado do anterior ganha um espaço; um bloco de
      // verdade dentro do texto corrido vira quebra de linha
      const paiCs = n.parentElement ? pwCs(n.parentElement) : null;
      const paiLinha = paiCs && /flex|grid/.test(paiCs.display) && !/column/.test(paiCs.flexDirection);
      if (runs.length && paiLinha) {
        const ult = runs[runs.length - 1];
        if (ult.texto != null && !/\s$/.test(ult.texto)) runs.push({ ...ult, texto: " ", fundo: null });
      } else if (runs.length && /^(block|flex|grid|list-item|table)$/.test(pwCs(n).display)) {
        runs.push({ quebra: true });
      }
      n.childNodes.forEach(anda);
    };
    el.childNodes.forEach(anda);
    // apara espaços nas pontas
    while (runs.length && runs[0].texto != null && !runs[0].texto.trim()) runs.shift();
    while (runs.length && runs[runs.length - 1].texto != null && !runs[runs.length - 1].texto.trim()) runs.pop();
    while (runs.length && runs[0].quebra) runs.shift();
    while (runs.length && runs[runs.length - 1].quebra) runs.pop();
    if (runs.length && runs[0].texto) runs[0] = { ...runs[0], texto: runs[0].texto.replace(/^\s+/, "") };
    const u = runs.length - 1;
    if (u >= 0 && runs[u].texto) runs[u] = { ...runs[u], texto: runs[u].texto.replace(/\s+$/, "") };
    return runs;
  }

  function imagem(img) {
    const r = img.getBoundingClientRect();
    if (!r.width || !r.height || !img.src) return null;
    nImg++;
    const rid = "rIdImg" + nImg;
    // mesma proporção da página na tela (largura da proposta = largura útil do A4)
    const f = escala / PW_PX_TWIP;
    pendentes.push({ rid, img, w: r.width, h: r.height });
    return pwImagemXml(rid, nImg, r.width * f, r.height * f);
  }

  function paragrafoDe(el, extra) {
    const cs = pwCs(el);
    const runs = (el.tagName === "INPUT" || el.tagName === "TEXTAREA")
      ? (String(el.value || "").trim() ? [{ texto: String(el.value).trim(), b: (parseInt(cs.fontWeight, 10) || 400) >= 600, cor: pwCor(cs.color), px: parseFloat(cs.fontSize) || 13, fonte: pwFonte(cs.fontFamily) }] : [])
      : runsDe(el);
    if (!runs.length) return [];
    const flexLinha = /flex/.test(cs.display) && !/column/.test(cs.flexDirection);
    const jc = cs.justifyContent || "";
    const alinha = flexLinha && /end|right/.test(jc) ? "right"
      : flexLinha && jc === "center" ? "center"
      : cs.textAlign === "end" || cs.textAlign === "right" ? "right" : cs.textAlign === "center" ? "center" : "left";
    const bordaBaixo = parseFloat(cs.borderBottomWidth) > 0 && pwCor(cs.borderBottomColor) ? pwCor(cs.borderBottomColor) : null;
    return [pwParagrafo({
      runs, alinha,
      antes: Math.min(360, (parseFloat(cs.marginTop) || 0) * PW_PX_TWIP * 0.6),
      depois: Math.min(360, 40 + (parseFloat(cs.marginBottom) || 0) * PW_PX_TWIP * 0.6),
      linhaAbaixo: (extra && extra.linhaAbaixo) || bordaBaixo,
    })];
  }

  // Vários pedaços curtos numa linha: um parágrafo, separados por espaço
  function paragrafoDeLinha(el, filhos, linhaAbaixo) {
    const runs = [];
    filhos.forEach((c) => {
      const cs = pwCs(c);
      const rs = (c.tagName === "INPUT" || c.tagName === "TEXTAREA")
        ? (String(c.value || "").trim() ? [{ texto: String(c.value).trim(), b: (parseInt(cs.fontWeight, 10) || 400) >= 600, cor: pwCor(cs.color), px: parseFloat(cs.fontSize) || 13, fonte: pwFonte(cs.fontFamily) }] : [])
        : runsDe(c);
      if (!rs.length) return;
      if (runs.length) runs.push({ ...rs[0], texto: " ", fundo: null, imagem: null, quebra: false });
      runs.push(...rs);
    });
    if (!runs.length) return [];
    const cs = pwCs(el);
    const jc = cs.justifyContent || "";
    const alinha = /end|right/.test(jc) || cs.textAlign === "right" || cs.textAlign === "end" ? "right" : jc === "center" || cs.textAlign === "center" ? "center" : "left";
    const bordaBaixo = parseFloat(cs.borderBottomWidth) > 0 && pwCor(cs.borderBottomColor) ? pwCor(cs.borderBottomColor) : null;
    return [pwParagrafo({
      runs, alinha,
      antes: Math.min(360, (parseFloat(cs.marginTop) || 0) * PW_PX_TWIP * 0.6),
      depois: Math.min(360, 40 + (parseFloat(cs.marginBottom) || 0) * PW_PX_TWIP * 0.6),
      linhaAbaixo: linhaAbaixo || bordaBaixo,
    })];
  }

  // Agrupa filhos lado a lado em linhas (pela posição na tela)
  function linhasDe(filhos) {
    const itens = filhos.map((el) => ({ el, r: el.getBoundingClientRect() })).sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left);
    const linhas = [];
    for (const it of itens) {
      const atual = linhas[linhas.length - 1];
      if (atual && it.r.top < atual.fundo - 2) { atual.itens.push(it); atual.fundo = Math.max(atual.fundo, it.r.bottom); }
      else linhas.push({ itens: [it], fundo: it.r.bottom });
    }
    linhas.forEach((l) => l.itens.sort((a, b) => a.r.left - b.r.left));
    return linhas;
  }

  // O item cabe numa linha só na tela? (aí a coluna dele não pode encolher)
  function emUmaLinha(el) {
    if (!String(el.textContent || "").trim()) return false;
    // retângulos de cada pedaço de texto; os que se sobrepõem na vertical
    // estão na mesma linha (fontes de tamanhos diferentes no mesmo baseline)
    const d = el.ownerDocument;
    const rs = [];
    const w = d.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!n.textContent.trim() || (n.parentElement && fora(n.parentElement))) continue;
      const rng = d.createRange();
      rng.selectNodeContents(n);
      Array.from(rng.getClientRects()).forEach((x) => { if (x.width > 0 && x.height > 0) rs.push(x); });
    }
    rs.sort((a, b) => a.top - b.top);
    let linhas = 0, fundo = -Infinity;
    rs.forEach((x) => { if (x.top >= fundo - 2) { linhas++; fundo = x.bottom; } else fundo = Math.max(fundo, x.bottom); });
    return linhas === 1;
  }

  function bordasDe(el) {
    const cs = pwCs(el);
    const lado = (l) => (parseFloat(cs["border" + l + "Width"]) >= 1 ? pwCor(cs["border" + l + "Color"]) : null);
    return { top: lado("Top"), left: lado("Left"), bottom: lado("Bottom"), right: lado("Right") };
  }

  // <table> de verdade (o contrato): vira tabela do Word, linha a linha,
  // com as colunas na proporção da tela e as bordas de cada célula
  function tabelaHtml(el) {
    const trs = Array.from(el.querySelectorAll("tr")).filter((tr) => !fora(tr) && tr.closest("table") === el);
    const linhas = trs.map((tr) => Array.from(tr.children).filter((c) => /^(TD|TH)$/.test(c.tagName) && !fora(c)));
    const largura = linhas.reduce((m, l) => (l.length > m.length ? l : m), []);
    if (!largura.length) return [];
    const totalPx = largura.reduce((s, c) => s + c.getBoundingClientRect().width, 0) || 1;
    const alvo = Math.min(PW_LARGURA_TWIP, el.getBoundingClientRect().width * escala);
    const larguras = largura.map((c) => alvo * (c.getBoundingClientRect().width / totalPx));
    return [pwTabela({
      larguras,
      linhas: linhas.filter((l) => l.length === largura.length).map((l) => l.map((c) => {
        const f = pwCor(pwCs(c).backgroundColor);
        return { blocos: paragrafoDe(c), fundo: f && f !== "FFFFFF" ? f : null, bordas: bordasDe(c) };
      })),
    }), pwParagrafo({ runs: [], depois: 60 })];
  }

  // Quebra de página marcada na tela (o anexo do contrato começa em folha nova)
  const quebraAntes = (el) => {
    const cs = pwCs(el);
    return cs.breakBefore === "page" || cs.pageBreakBefore === "always";
  };

  function visita(el) {
    if (fora(el)) return [];
    if (el.tagName === "TABLE") return tabelaHtml(el);
    if (quebraAntes(el) && el !== raiz) {
      const resto = visitaSemQuebra(el);
      return resto.length ? ['<w:p><w:r><w:br w:type="page"/></w:r></w:p>', ...resto] : resto;
    }
    return visitaSemQuebra(el);
  }
  function visitaSemQuebra(el) {
    if (el.tagName === "IMG") { const im = imagem(el); return im ? [pwParagrafo({ runs: [{ imagem: im }] })] : []; }
    if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || temTextoDireto(el)) return paragrafoDe(el);
    let filhos = filhosVisiveis(el);
    if (!filhos.length) return [];
    // títulos de seção "TEXTO ─────": a linha vira traço embaixo do título
    const linhas0 = filhos.filter(linhaDecorativa);
    let linhaAbaixo = null;
    if (linhas0.length) {
      const resto = filhos.filter((c) => !linhaDecorativa(c));
      if (resto.length && linhasDe(filhos).length === 1) { linhaAbaixo = corDaLinha(linhas0[0]); filhos = resto; }
      else if (!resto.length) return [pwParagrafo({ runs: [], linhaAbaixo: corDaLinha(linhas0[0]), depois: 120 })];
      else filhos = filhos.filter((c) => !(linhaDecorativa(c) && c.getBoundingClientRect().width <= 3));
    }
    const linhas = linhasDe(filhos);
    const folha = (c) => c.tagName === "INPUT" || c.tagName === "TEXTAREA"
      || !Array.from(c.querySelectorAll("div,p,ul,ol,li,table,img,section")).some((d) => !fora(d));
    if (linhas.length === 1 && filhos.length > 1 && filhos.every(folha)) {
      return paragrafoDeLinha(el, filhos, linhaAbaixo);
    }
    const ladoALado = linhas.some((l) => l.itens.length > 1);
    if (!ladoALado) {
      const out = [];
      filhos.forEach((c) => {
        if (linhaDecorativa(c)) { out.push(pwParagrafo({ runs: [], linhaAbaixo: corDaLinha(c), depois: 80 })); return; }
        out.push(...visita(c));
      });
      if (linhaAbaixo && out.length === 1) return filhos.length === 1 ? (temTextoDireto(filhos[0]) || filhos[0].tagName === "INPUT" ? paragrafoDe(filhos[0], { linhaAbaixo }) : out) : out;
      if (linhaAbaixo && filhos.length === 1) return paragrafoDe(filhos[0], { linhaAbaixo });
      return out;
    }
    // lado a lado → tabela (uma por linha quando as colunas mudam)
    const out = [];
    const fundoEl = pwCor(pwCs(el).backgroundColor);
    const tabelaDe = (grupo) => {
      const rEl = el.getBoundingClientRect();
      const its = grupo[0].itens;
      const csEl = pwCs(el);
      const util = rEl.width - (parseFloat(csEl.paddingLeft) || 0) - (parseFloat(csEl.paddingRight) || 0);
      const alvo = Math.min(PW_LARGURA_TWIP, (util || rEl.width) * escala);
      // grade (grid) tem colunas definidas: segue a proporção da tela;
      // flex ("um de cada lado") segue o que o texto pede
      const ehGrade = /grid/.test(csEl.display);
      const larguras = pwLargurasDasColunas(its.map((it) => ({ larguraPx: it.r.width, umaLinha: !ehGrade && emUmaLinha(it.el) })), alvo);
      return pwTabela({
        larguras,
        linhas: grupo.map((l) => l.itens.map((it) => {
          const cs = pwCs(it.el);
          const f = pwCor(cs.backgroundColor) || (fundoEl && fundoEl !== "FFFFFF" ? fundoEl : null);
          const campo = it.el.tagName === "INPUT" || it.el.tagName === "TEXTAREA";
          return { blocos: visita(it.el), fundo: !campo && f && f !== "FFFFFF" ? f : null, bordas: campo ? {} : bordasDe(it.el),
            vAlinha: cs.alignSelf === "center" || pwCs(el).alignItems === "center" ? "center" : null };
        })),
      });
    };
    let grupo = [];
    const fecha = () => { if (grupo.length) { out.push(tabelaDe(grupo)); grupo = []; } };
    linhas.forEach((l) => {
      if (l.itens.length === 1) { fecha(); out.push(...visita(l.itens[0].el)); return; }
      if (grupo.length && grupo[0].itens.length !== l.itens.length) fecha();
      grupo.push(l);
    });
    fecha();
    if (linhaAbaixo) out.push(pwParagrafo({ runs: [], linhaAbaixo, depois: 80 }));
    return out;
  }

  // A largura da folha na tela (o bloco mais alto, sem o recuo interno)
  // corresponde à largura útil do A4
  const pagina = Array.from(raiz.children).filter((c) => !fora(c))
    .sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height)[0] || raiz;
  const csPag = pwCs(pagina);
  const largBase = Math.max(320, pagina.getBoundingClientRect().width - (parseFloat(csPag.paddingLeft) || 0) - (parseFloat(csPag.paddingRight) || 0));
  escala = PW_LARGURA_TWIP / largBase;

  const corpo = visita(raiz).join("");
  return { corpo, pendentes };
}

// Imagem da tela → PNG (o Word não lê webp/svg)
function pwImagemPng(img, w, h) {
  return new Promise((ok) => {
    const desenha = (fonte) => {
      try {
        const c = document.createElement("canvas");
        const k = 2;
        c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        c.getContext("2d").drawImage(fonte, 0, 0, c.width, c.height);
        c.toBlob((b) => { if (!b) return ok(null); b.arrayBuffer().then((ab) => ok(new Uint8Array(ab))).catch(() => ok(null)); }, "image/png");
      } catch (e) { ok(null); }
    };
    const nova = new Image();
    nova.crossOrigin = "anonymous";
    nova.onload = () => desenha(nova);
    nova.onerror = () => ok(null);
    nova.src = img.currentSrc || img.src;
  });
}

// Cópia da proposta num iframe fora da tela, na largura do computador:
// no celular o Word sai igual ao PDF, e não empilhado como na tela pequena.
async function pwCopiaNoComputador(raiz) {
  const ifr = document.createElement("iframe");
  ifr.setAttribute("aria-hidden", "true");
  ifr.style.cssText = "position:fixed;left:-12000px;top:0;width:1100px;height:1600px;border:0;";
  document.body.appendChild(ifr);
  const d = ifr.contentDocument;
  d.open(); d.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body></body></html>'); d.close();
  document.querySelectorAll('style, link[rel="stylesheet"]').forEach((n) => d.head.appendChild(d.importNode(n, true)));
  d.body.style.margin = "0";
  d.body.style.background = "#fff";
  const copia = d.importNode(raiz, true);
  d.body.appendChild(copia);
  // campos: o valor digitado não vem na cópia
  const orig = raiz.querySelectorAll("input,textarea");
  const novos = copia.querySelectorAll("input,textarea");
  orig.forEach((o, i) => { const c = novos[i]; if (!c) return; c.value = o.value; if (c.tagName === "TEXTAREA") c.textContent = o.value; else c.setAttribute("value", o.value); });
  // espera estilos e imagens
  const esperaImg = Array.from(copia.querySelectorAll("img")).map((im) => im.complete ? null
    : new Promise((ok) => { im.onload = ok; im.onerror = ok; setTimeout(ok, 4000); })).filter(Boolean);
  await Promise.all(esperaImg);
  await new Promise((ok) => setTimeout(ok, 150));
  return { copia, remover: () => { try { ifr.remove(); } catch (e) { /* já saiu */ } } };
}

// Gera e baixa o .docx da proposta que está na tela
async function gerarWordDaProposta(raiz, nomeArquivo) {
  if (!raiz) throw new Error("Proposta não encontrada na tela");
  let leitura, fora = null;
  try {
    fora = await pwCopiaNoComputador(raiz);
    leitura = pwLerProposta(fora.copia);
  } catch (e) {
    console.warn("[gerar-word] cópia fora da tela falhou, usando a tela:", e);
    leitura = pwLerProposta(raiz);
  }
  const { corpo, pendentes } = leitura;
  let xml = corpo;
  const imagens = [];
  for (const p of pendentes) {
    const dados = await pwImagemPng(p.img, p.w, p.h);
    if (dados) imagens.push({ rid: p.rid, dados });
    else xml = xml.replace(new RegExp(`<w:r><w:drawing>(?:(?!</w:drawing>).)*r:embed="${p.rid}"(?:(?!</w:drawing>).)*</w:drawing></w:r>`), "");
  }
  if (fora) fora.remover();
  const bytes = pwMontarDocx(xml, imagens, nomeArquivo);
  const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = (nomeArquivo || "proposta") + ".docx";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return blob;
}
