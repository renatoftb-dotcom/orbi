// ══════════════════════════════════════════════════════════════
// PROJETO DA OBRA — desenhos do Projetar e os arquivos IFC
// ══════════════════════════════════════════════════════════════
// O card "Projeto" da obra junta, num lugar só, o que antes ficava espalhado:
//   - os desenhos do Projetar ligados à obra (abertos ali mesmo);
//   - o IFC do projeto (obra nova) ou os três IFC da reforma, um por fase —
//     EXISTENTE, DEMOLIR e CONSTRUIR (o arquiteto exporta do Revit/ArchiCAD
//     com o filtro de fase).
// O IFC é lido no navegador (tpLerIfc, ifc-import.jsx) e guardado compactado
// (zip, privado) em obra.projetoArquivos. Na reforma, "Levar para o
// Orçamento" põe o que se demole e o que se constrói na matriz da reforma
// (projeto.existente, ver SPEC-REFORMA.md), mostrando os números antes.

const PO_FASES = [
  { id: "existente", nome: "Existente", texto: "O que já está construído hoje.", cor: "#6b7280" },
  { id: "demolir", nome: "Demolir", texto: "O que sai: paredes, muros, portas, pisos, forro e revestimento.", cor: "#b91c1c" },
  { id: "construir", nome: "Construir", texto: "O que se faz novo: paredes, muros, portas, pisos, forro, revestimento e os ambientes refeitos.", cor: "#047857" },
];
const po2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
function poAreaPoligono(pts) {
  let A = 0;
  const l = pts || [];
  for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; A += a.x * b.y - b.x * a.y; }
  return Math.abs(A) / 2;
}
// Quantidades de um IFC lido (resultado de tpLerIfc). Com a leitura do
// arquivo inteiro (res.quantidades: muros, portões, pisos, forro, revestimento,
// ambientes, tipologia) usa ela; arquivo lido antes disso, pelo desenho.
function poQuantidadesDoIfc(res) {
  const Q = res && res.quantidades;
  if (Q) {
    const comodos = {};
    for (const e of Q.espacos || []) {
      const id = typeof tpComodoDoNome === "function" ? tpComodoDoNome(e.nome) : null;
      if (id) comodos[id] = (comodos[id] || 0) + 1;
    }
    const so = (x) => ({ paredes: x.paredes, paredesM: x.paredesM, paredesM2: x.paredesM2, drywallM2: x.drywallM2, murosM2: x.murosM2,
      portas: x.portas, janelas: x.janelas, portoes: x.portoes, pisosM2: x.pisosM2, forroM2: x.forroM2, revestimentoM2: x.revestimentoM2 });
    const F = Q.fasesRevit;
    return { pavimentos: Q.pavimentosHab, tipologia: Q.tipologia || "", paredes: Q.paredes, paredesM: Q.paredesM, paredesM2: Q.paredesM2,
      drywallM2: Q.drywallM2, murosM2: Q.murosM2, portas: Q.portas, janelas: Q.janelas, portoes: Q.portoes,
      pisosM2: Q.pisosM2, lajesM2: Q.pisosM2, coberturaM2: Q.coberturaM2, forroM2: Q.forroM2, revestimentoM2: Q.revestimentoM2,
      ambientes: Q.ambientes, ambientesM2: Q.ambientesM2, banheiros: Q.banheiros, comodos,
      // as fases do Revit no arquivo: o que cada fase criou e o que será demolido
      ...(F ? { fasesRevit: { criadas: F.criadas, demolidas: F.demolidas, demolidos: so(F.demolidos),
        porFaseCriada: Object.fromEntries(Object.entries(F.porFaseCriada || {}).map(([n, x]) => [n, so(x)])) } } : {}) };
  }
  const q = { pavimentos: 0, paredes: 0, paredesM: 0, paredesM2: 0, portas: 0, janelas: 0, lajesM2: 0, ambientes: 0, ambientesM2: 0 };
  for (const p of (res && res.pavimentos) || []) {
    q.pavimentos++;
    for (const w of p.paredes || []) {
      if (w.separador) continue;
      const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), h = Number(w.h) || 0;
      q.paredes++; q.paredesM += L;
      let vaos = 0;
      for (const ab of w.ab || []) {
        vaos += (Number(ab.larg) || 0) * (Number(ab.alt) || 0);
        if (String(ab.tipo || "").startsWith("porta")) q.portas++;
        else if (ab.tipo !== "vao") q.janelas++;
      }
      q.paredesM2 += Math.max(0, L * h - vaos);
    }
    for (const a of p.areas || []) if (a.tipo === "laje") q.lajesM2 += poAreaPoligono(a.pts);
    // IfcSpace do tamanho de um lote (o Revit exporta o terreno como espaço) não é ambiente
    for (const e of p.espacos || []) { const a = e.pts ? poAreaPoligono(e.pts) : 0; if (a > 1500) continue; q.ambientes++; q.ambientesM2 += a; }
  }
  for (const k of ["paredesM", "paredesM2", "lajesM2", "ambientesM2"]) q[k] = po2(q[k]);
  return q;
}
function poNumero(v) { return (Number(v) || 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 }); }
// O que vai para a matriz da reforma, fase a fase (SPEC-REFORMA.md):
// demolir → coluna "Demolir / Desmontar"; construir → "Construir / Instalar".
// Muro e mureta são alvenaria; portão conta como esquadria; piso demolido ou
// novo vale piso e contrapiso (mesma área); banheiro é o ambiente "banheiro/WC".
// O que se demole e o que se constrói, de onde vier: o arquivo da fase ou as
// fases do Revit. O Revit não exporta o que é demolido na fase da vista, mas o
// arquivo do Existente traz esses elementos com "Fase demolida"; no Construir,
// com as fases, só conta o que foi criado depois da fase do Existente.
function poFaseExistente(q) {
  const c = q && q.fasesRevit && q.fasesRevit.criadas; if (!c || !Object.keys(c).length) return "";
  return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
}
function poOrigemDasFases(fases) {
  const ex = fases && fases.existente && fases.existente.quantidades;
  const qd = fases && fases.demolir && fases.demolir.quantidades;
  const qc = fases && fases.construir && fases.construir.quantidades;
  const temAlgo = (x) => !!x && ((x.paredes || 0) + (x.portas || 0) + (x.janelas || 0) + (x.portoes || 0) > 0 || (x.pisosM2 || 0) + (x.forroM2 || 0) + (x.revestimentoM2 || 0) > 0 || (x.paredesM2 || 0) > 0);
  let dem = temAlgo(qd) ? qd : null, demDe = dem ? "arquivo" : "";
  if (!dem && ex && ex.fasesRevit && temAlgo(ex.fasesRevit.demolidos)) {
    dem = ex.fasesRevit.demolidos; demDe = `Existente (Fase demolida: ${Object.keys(ex.fasesRevit.demolidas || {}).join(", ")})`;
  }
  let con = qc || null, conDe = con ? "arquivo" : "";
  const faseEx = poFaseExistente(ex) || (qc && qc.fasesRevit ? Object.keys(qc.fasesRevit.criadas || {}).find((n) => /exist/i.test(n)) || "" : "");
  if (qc && qc.fasesRevit && faseEx) {
    const novas = Object.entries(qc.fasesRevit.porFaseCriada || {}).filter(([n]) => n !== faseEx);
    const soma = {};
    for (const [, x] of novas) for (const [k, v] of Object.entries(x)) soma[k] = po2((soma[k] || 0) + (Number(v) || 0));
    con = { ...soma, banheiros: qc.banheiros || 0, comodos: qc.comodos, pavimentos: qc.pavimentos, tipologia: qc.tipologia };
    conDe = `Construir (criado em ${novas.map(([n]) => n).join(", ") || "outra fase"})`;
  }
  return { dem, demDe, con, conDe };
}
function poMatrizDasFases(fases) {
  const { dem, con } = poOrigemDasFases(fases);
  const linhas = [];
  const lado = (q, ld, verbo) => {
    const esq = (q.portas || 0) + (q.janelas || 0) + (q.portoes || 0);
    const muros = q.murosM2 ? ` (com ${poNumero(q.murosM2)} m² de muro)` : "";
    linhas.push({ id: "alvenaria", lado: ld, nome: `Paredes de alvenaria — ${verbo.parede}${muros}`, valor: q.paredesM2, unidade: "m²" });
    linhas.push({ id: "drywall", lado: ld, nome: `Paredes de drywall — ${verbo.parede}`, valor: q.drywallM2 || 0, unidade: "m²" });
    linhas.push({ id: "esquadria", lado: ld, nome: `Esquadrias — ${verbo.esq}${q.portoes ? ` (${q.portoes} portão${q.portoes > 1 ? "es" : ""})` : ""}`, valor: esq, unidade: "un" });
    linhas.push({ id: "contrapiso", lado: ld, nome: `Contrapiso — ${verbo.piso}`, valor: q.pisosM2 != null ? q.pisosM2 : 0, unidade: "m²" });
    linhas.push({ id: "piso", lado: ld, nome: `Piso — ${verbo.piso}`, valor: q.pisosM2 != null ? q.pisosM2 : 0, unidade: "m²" });
    linhas.push({ id: "forro", lado: ld, nome: `Forro — ${verbo.piso}`, valor: q.forroM2 || 0, unidade: "m²" });
    linhas.push({ id: "revestimento", lado: ld, nome: `Revestimento de parede — ${verbo.piso}`, valor: q.revestimentoM2 || 0, unidade: "m²" });
    linhas.push({ id: "banheiro", lado: ld, nome: `Banheiros — ${verbo.banho}`, valor: q.banheiros || 0, unidade: "un" });
  };
  if (dem) lado(dem, "remover", { parede: "demolir", esq: "retirar", piso: "remover", banho: "desmontar" });
  if (con) lado(con, "executar", { parede: "construir", esq: "instalar", piso: "executar", banho: "montar" });
  return linhas.filter((l) => l.valor > 0);
}
// Tipologia e cômodos que o projeto traz: pavimentos do existente e do
// construir (térrea ou sobrado); cômodos = os ambientes refeitos (construir)
function poLeituraDoProjeto(fases) {
  const ex = fases && fases.existente && fases.existente.quantidades;
  const con = fases && fases.construir && fases.construir.quantidades;
  // só a leitura nova traz a tipologia (arquivo enviado antes contava os níveis do Revit)
  const lidas = [ex, con].filter((q) => q && q.tipologia);
  const pavs = Math.max(0, ...lidas.map((q) => q.pavimentos || 0));
  const tipologia = lidas.length ? (pavs >= 2 ? "Sobrado" : "Térrea") : "";
  const comodos = (con && con.comodos && Object.keys(con.comodos).length) ? con.comodos : null;
  return { tipologia, comodos };
}
// Nome do arquivo que indica outra fase (o EXISTENTE posto em Construir)
function poFaseDoNome(nome) {
  const n = String(nome || "").toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/demol/.test(n)) return "demolir";
  if (/existente|levantamento|atual/.test(n)) return "existente";
  if (/constru|amplia|novo|nova/.test(n)) return "construir";
  return "";
}
// O projeto da obra com a matriz preenchida (o resto do projeto fica);
// leitura (opcional): a tipologia e os cômodos que o projeto traz
function poAplicarNoProjeto(projeto, linhas, leitura) {
  const p = projeto || {};
  const ex = { ...(p.existente || {}) };
  for (const l of linhas || []) ex[l.id] = { ...(ex[l.id] || {}), [l.lado]: l.valor };
  const L = leitura || {};
  return { ...p, tipoObra: "reforma", existente: ex, ...(L.tipologia ? { tipologia: L.tipologia } : {}), ...(L.comodos ? { ambientes: { ...L.comodos } } : {}) };
}
// IFC grande vai em partes de até 9 MB (o armazenamento aceita 10 MB por
// arquivo); para baixar, as partes são juntadas de volta no navegador
const PO_PARTE = 9 * 1024 * 1024;
function poPartesDoTamanho(bytes, parte) {
  const p = parte || PO_PARTE, l = [];
  for (let i = 0; i < bytes; i += p) l.push([i, Math.min(bytes, i + p)]);
  return l;
}
// O programa que gerou o IFC (o cabeçalho FILE_NAME traz o sistema de origem)
function poProgramaDoIfc(txt) {
  const m = /FILE_NAME\s*\(([\s\S]*?)\);/.exec(String(txt || "").slice(0, 4000));
  if (!m) return "";
  const strs = m[1].match(/'(?:[^']|'')*'/g) || [];
  const orig = (strs[5] || strs[4] || "").slice(1, -1).replace(/''/g, "'");
  return orig.replace(/\s+-\s+[\d.]+\s*$/, "").trim().slice(0, 80);
}
// Fases com o mesmo conteúdo (o filtro de fase não foi aplicado na
// exportação): grupos de duas ou mais fases iguais, na ordem de PO_FASES
function poFasesIguais(fases) {
  const grupos = {};
  for (const f of PO_FASES) {
    const it = fases && fases[f.id];
    if (!it || !it.quantidades) continue;
    const k = JSON.stringify(it.quantidades);
    (grupos[k] = grupos[k] || []).push(f.id);
  }
  return Object.values(grupos).filter((g) => g.length > 1);
}
// O IFC como arquivo do portal de cotação
function poArquivoDoPortal(item, rotulo) {
  return { id: item.public_id, url: item.url, public_id: item.public_id, ...(item.partes ? { partes: item.partes } : {}), nomeZip: item.nomeZip,
    nome: `Projeto IFC${rotulo ? " — " + rotulo : ""}`, tipo: "ifc", formato: "zip", bytes: item.bytes };
}
// Trocou ou tirou o IFC de uma fase: o que estava no portal acompanha
// (novo = null tira). Sem o antigo no portal, nada muda.
function poTrocarNoPortal(pub, antigo, novo, rotulo) {
  if (!pub || !antigo || !(pub.arquivos || []).some((a) => a.public_id === antigo.public_id)) return pub;
  const arquivos = [];
  for (const a of pub.arquivos) {
    if (a.public_id !== antigo.public_id) arquivos.push(a);
    else if (novo) arquivos.push(poArquivoDoPortal(novo, rotulo));
  }
  return { ...pub, arquivos };
}
function poEhReforma(obra) {
  return !!(obra && obra.projeto && obra.projeto.tipoObra === "reforma");
}

// Os arquivos guardados de um IFC (uma ou várias partes)
function poIdsDoArquivo(item) {
  if (!item) return [];
  const l = item.partes && item.partes.length ? item.partes.map((p) => p.public_id) : [item.public_id];
  return l.filter(Boolean);
}
// Reforma no desenho: o arquivo usado mais o que só o outro tem — do Existente,
// as paredes que ficam e as a demolir (o Revit não as exporta na fase nova, e
// com o filtro "Mostrar novo" nem o existente que fica); do Construir, as
// paredes novas e os ambientes. Os dois são lidos com a mesma origem (transf),
// então se sobrepõem; parede no mesmo eixo e ambiente de mesmo nome no mesmo
// lugar não entram de novo.
function poJuntarFasesNoDesenho(base, outro, pega) {
  if (!base || !outro || !(base.pavimentos || []).length || !(outro.pavimentos || []).length) return base;
  const d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const direta = (a, b) => d(a.a, b.a) + d(a.b, b.b), inversa = (a, b) => d(a.a, b.b) + d(a.b, b.a);
  const igual = (a, b) => Math.min(direta(a, b), inversa(a, b)) < 0.05;
  // portas/janelas de uma parede levadas para a outra (mesmo eixo), sem repetir as que já estão lá
  const comAberturas = (alvo, de) => {
    const inv = inversa(alvo, de) < direta(alvo, de), L = Math.hypot(alvo.b.x - alvo.a.x, alvo.b.y - alvo.a.y);
    const ja = alvo.ab || [], extra = (de.ab || []).map((o) => ({ ...o, x: Math.round((inv ? L - o.x : o.x) * 1000) / 1000 }))
      .filter((o) => !ja.some((p) => Math.abs(p.x - o.x) < ((p.larg || 0) + (o.larg || 0)) / 2));
    return extra.length ? { ...alvo, ab: [...ja, ...extra] } : alvo;
  };
  const pavimentos = base.pavimentos.map((p) => ({ ...p, paredes: [...(p.paredes || [])] }));
  let n = 0, mesmas = 0, mudou = false;
  for (const q of outro.pavimentos) {
    const ws = (q.paredes || []).filter(pega);
    const alvo = pavimentos.reduce((b, p) => (!b || Math.abs((p.nivel || 0) - (q.nivel || 0)) < Math.abs((b.nivel || 0) - (q.nivel || 0)) ? p : b), null);
    if (!alvo || Math.abs((alvo.nivel || 0) - (q.nivel || 0)) > 1.5) continue;
    for (const w of ws) {
      const k = alvo.paredes.findIndex((x) => igual(x, w));
      if (k < 0) { alvo.paredes.push(w); n++; continue; }
      const x = alvo.paredes[k], exW = w.fase === "existente" && !w.demolir, exX = x.fase === "existente" && !x.demolir;
      // a mesma parede como existente (que fica) num arquivo e "nova" no outro:
      // vale a existente — não se constrói onde já há parede de pé; as portas e
      // janelas novas dela vão para a existente
      if (x.fase === "nova" && exW) { alvo.paredes[k] = comAberturas({ ...w }, x); mesmas++; mudou = true; }
      else if (w.fase === "nova" && exX) { const y = comAberturas(x, w); if (y !== x) alvo.paredes[k] = y; mesmas++; mudou = true; }
    }
    // lajes, telhados e pisos que só o outro arquivo tem
    const areaP = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; };
    const cen = (P) => P.reduce((s, a) => ({ x: s.x + a.x / P.length, y: s.y + a.y / P.length }), { x: 0, y: 0 });
    const cob = (a) => (a.tipo === "laje" || a.tipo === "telhado" || a.tipo === "contrapiso") && a.pts && a.pts.length >= 3;
    const jaCob = (alvo.areas || []).filter(cob);
    const cobNovas = (q.areas || []).filter(cob).filter((a) => !jaCob.some((x) => x.tipo === a.tipo && d(cen(x.pts), cen(a.pts)) < 0.3 && Math.abs(areaP(x.pts) - areaP(a.pts)) < 0.05 * areaP(a.pts) + 0.5));
    if (cobNovas.length) { alvo.areas = [...(alvo.areas || []), ...cobNovas]; mudou = true; }
    const esp = alvo.espacos || [];
    const novos = (q.espacos || []).filter((e) => e.ponto && !esp.some((x) => x.nome === e.nome && x.ponto && Math.hypot(x.ponto.x - e.ponto.x, x.ponto.y - e.ponto.y) < 1));
    if (novos.length) { alvo.espacos = [...esp, ...novos]; mudou = true; }
  }
  return n || mudou ? { ...base, pavimentos, juntadas: n, ...(mesmas ? { mesmas } : {}) } : base;
}

// UI — daqui para baixo é tela (JSX). Os testes cortam neste marcador.
const poS = {
  card: { background: "#fff", border: "1px solid rgba(38,36,33,0.14)", borderRadius: 14, padding: 14, minWidth: 0 },
  h2: { fontSize: 14, fontWeight: 700, margin: 0, color: "#111827" },
  mut: { fontSize: 12.5, color: "#4b5563", lineHeight: 1.5 },
  nota: { fontSize: 11.5, color: "#6b7280" },
  btn: { padding: "7px 12px", borderRadius: 9, border: "1.5px solid #d1d5db", background: "#fff", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", color: "#111827", textDecoration: "none", display: "inline-block" },
  linha: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" },
};
poS.btnAzul = { ...poS.btn, background: "#0474f4", borderColor: "#0474f4", color: "#fff" };
function poData(iso) { try { return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } }
function poLerArquivoTexto(file) {
  return new Promise((ok, erro) => {
    const fr = new FileReader();
    fr.onerror = () => erro(new Error("Não consegui abrir o arquivo."));
    fr.onload = () => ok(String(fr.result || ""));
    fr.readAsText(file, "ISO-8859-1");
  });
}

// Baixa um arquivo guardado em partes: busca cada uma e entrega o arquivo
// inteiro (linkDe: endereço de abrir de cada parte)
async function poBaixarPartes(urls, nome, linkDe) {
  const pedacos = [];
  for (const u of urls) {
    const l = linkDe ? await linkDe(u) : u;
    const r = await fetch(l);
    if (!r.ok) throw new Error("parte não abriu");
    pedacos.push(await r.arrayBuffer());
  }
  const blob = new Blob(pedacos, { type: "application/zip" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = nome || "projeto.zip";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// Apaga do armazenamento o IFC que saiu (substituído ou tirado): devolve
// quantas partes não saíram (o servidor só deixa administrador apagar)
async function poApagarArquivo(item) {
  let falhas = 0;
  for (const id of poIdsDoArquivo(item)) {
    try { await api.uploads.remove(id); } catch (e) { falhas++; }
  }
  return falhas;
}

// Lê de volta um IFC guardado (uma ou várias partes do zip) e devolve o
// resultado do leitor — para usar o arquivo no desenho do Projetar
async function poLerIfcGuardado(item, opcoes) {
  const urls = item.partes && item.partes.length > 1 ? item.partes.map((p) => p.url) : [item.url];
  const pedacos = [];
  for (const u of urls) {
    const l = typeof linkDoPapel === "function" ? await linkDoPapel(u) : u;
    const r = await fetch(l);
    if (!r.ok) throw new Error("Não consegui abrir o arquivo guardado.");
    pedacos.push(await r.arrayBuffer());
  }
  const JSZip = await carregarJSZip();
  const zip = await JSZip.loadAsync(new Blob(pedacos));
  const nome = Object.keys(zip.files).find((n) => /\.ifc$/i.test(n));
  if (!nome) throw new Error("O arquivo guardado não tem um .ifc dentro.");
  const txt = await zip.files[nome].async("string");
  const res = tpLerIfc(txt, { aceitarSemPavimento: true, ...(opcoes || {}) });
  if (!res || res.erro) throw new Error((res && res.erro) || "O arquivo não pôde ser lido como IFC.");
  res.fonte = new Blob([await zip.files[nome].async("uint8array")]);
  return res;
}

// Um campo de IFC: enviar, ver o resumo, baixar, tirar (e, no Projetar, usar no desenho)
function PoCampoIfc({ rotulo, texto, cor, item, ocupado, travado, aoEnviar, aoTirar, aoBaixar, aoPortal, noPortal, aoUsar, erro, nota }) {
  const q = item && item.quantidades;
  return (
    <div data-po-fase={rotulo} style={{ border: "1px solid #eef0f3", borderRadius: 12, padding: 10, display: "grid", gap: 6 }}>
      <div style={poS.linha}>
        <span><b style={{ color: cor || "#111827" }}>{rotulo}</b>{texto && <span style={{ ...poS.nota, marginLeft: 6 }}>{texto}</span>}</span>
        <label style={{ ...poS.btn, cursor: ocupado ? "wait" : travado ? "not-allowed" : "pointer", opacity: ocupado || travado ? 0.6 : 1 }}>{ocupado ? "Lendo…" : item ? "Substituir" : "Enviar o IFC"}
          {/* um envio por vez: dois ao mesmo tempo gravariam a obra um por cima do outro */}
          <input type="file" accept=".ifc,.IFC" style={{ display: "none" }} disabled={!!(ocupado || travado)} data-po-enviar={rotulo} data-po-substituir={item ? rotulo : undefined}
            onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) aoEnviar(f); }} /></label>
      </div>
      {erro && <div data-po-erro={rotulo} style={{ fontSize: 12.5, color: "#b91c1c", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 8, padding: "6px 8px" }}>{erro}</div>}
      {item ? (
        <>
          <div style={poS.nota}>{item.nome} · {poNumero(item.bytesIfc / 1048576)} MB · enviado em {poData(item.enviadoEm)}{item.enviadoPor ? ` por ${item.enviadoPor}` : ""}{item.programa ? ` · ${item.programa}` : ""}</div>
          {q && (
            <div style={{ fontSize: 12.5, color: "#374151" }} data-po-resumo={rotulo}>
              {q.tipologia ? `${q.tipologia} · ` : q.pavimentos ? `${q.pavimentos} pavimento(s) · ` : ""}{q.paredes} paredes ({poNumero(q.paredesM2)} m² de alvenaria sem os vãos{q.murosM2 ? `, ${poNumero(q.murosM2)} m² de muro` : ""}{q.drywallM2 ? `; ${poNumero(q.drywallM2)} m² de drywall` : ""})
              {` · ${q.portas} porta(s) · ${q.janelas} janela(s)`}{q.portoes ? ` · ${q.portoes} portão(ões)` : ""}
              {q.lajesM2 ? ` · piso ${poNumero(q.lajesM2)} m²` : ""}{q.forroM2 ? ` · forro ${poNumero(q.forroM2)} m²` : ""}{q.revestimentoM2 ? ` · revestimento ${poNumero(q.revestimentoM2)} m²` : ""}
              {q.ambientes ? ` · ${q.ambientes} ambiente(s)${q.ambientesM2 ? ` (${poNumero(q.ambientesM2)} m²)` : ""}` : ""}{q.banheiros ? `, ${q.banheiros} banheiro(s)` : ""}
            </div>
          )}
          {(item.avisos || []).length > 0 && <div style={poS.nota}>{item.avisos.join(" ")}</div>}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {aoUsar && <button style={{ ...poS.btn, color: "#0474f4", borderColor: "#bfdbfe" }} onClick={aoUsar} disabled={!!travado} data-po-usar={rotulo}>Usar no desenho</button>}
            <button style={poS.btn} onClick={aoBaixar}>Baixar</button>
            {aoPortal && <button style={poS.btn} onClick={aoPortal} disabled={noPortal}>{noPortal ? "No portal de cotação" : "Pôr no portal de cotação"}</button>}
            <button style={{ ...poS.btn, color: "#b91c1c" }} onClick={aoTirar}>Tirar</button>
          </div>
        </>
      ) : <div style={poS.nota}>Nenhum arquivo ainda.</div>}
      {nota && <div data-po-nota={rotulo} style={{ fontSize: 12.5, color: "#1e3a8a", background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 8, padding: "6px 8px", lineHeight: 1.45 }}>{nota}</div>}
    </div>
  );
}

// embutido: aberto de dentro do Projetar (sem a lista de desenhos); aoUsarNoDesenho(res, rotulo)
// põe o IFC no desenho aberto
function ProjetoDaObra({ obra, obras, cliente, data, save, onObraAtualizada, isMobile, onVoltar, quem, embutido, aoUsarNoDesenho }) {
  const [ocupado, setOcupado] = useState("");
  const lidos = useRef({});   // fase → o que o leitor achou no envio (evita baixar de novo para usar no desenho)
  const [erro, setErro] = useState("");
  const [erroFase, setErroFase] = useState(null); // { fase, msg }: o erro aparece no campo da fase
  const [aviso, setAviso] = useState("");
  const [previa, setPrevia] = useState(null);   // linhas a levar para o Orçamento
  const reforma = poEhReforma(obra);
  const arqs = obra.projetoArquivos || {};
  const fases = arqs.fases || {};

  function gravar(obraNova) {
    const fatia = (obras || []).map((o) => (o.id === obra.id ? obraNova : o));
    const todas = typeof mesclarPorCliente === "function"
      ? mesclarPorCliente(data.obras, obra.clienteId, fatia)
      : (data.obras || []).map((o) => (o.id === obra.id ? obraNova : o));
    save({ ...data, obras: todas });
    if (onObraAtualizada) onObraAtualizada(obraNova);
  }
  function trocarTipo(novo) {
    const projeto = { ...(obra.projeto || {}), tipoObra: novo };
    gravar({ ...obra, projeto });
    setAviso(novo === "reforma" ? "Obra marcada como reforma: envie os IFC das três fases." : "Obra marcada como obra nova.");
  }
  // lê, compacta e guarda um IFC (fase = "existente" | "demolir" | "construir" | "projeto")
  async function enviar(fase, file) {
    setOcupado(fase); setErro(""); setAviso(""); setErroFase(null);
    try {
      if (!/\.ifc$/i.test(file.name)) throw new Error("Escolha um arquivo .ifc.");
      // o nome do arquivo diz outra fase (ex.: "…EXISTENTE.ifc" em Construir): confirma
      const pelaNome = fase !== "projeto" ? poFaseDoNome(file.name) : "";
      if (pelaNome && pelaNome !== fase) {
        const nomeF = (id) => (PO_FASES.find((f) => f.id === id) || {}).nome || id;
        const ok = await dialogo.confirmar({ titulo: `Este arquivo é da fase ${nomeF(pelaNome)}?`,
          mensagem: `O nome "${file.name}" parece ser da fase ${nomeF(pelaNome)}, e você está enviando em ${nomeF(fase)}. Enviar mesmo assim?`,
          confirmar: `Enviar em ${nomeF(fase)}`, cancelar: "Cancelar" });
        if (!ok) { setOcupado(""); return; }
      }
      const txt = await poLerArquivoTexto(file);
      await new Promise((r) => setTimeout(r, 30));
      let res = null;
      try { res = tpLerIfc(txt, { aceitarSemPavimento: true, ...(reforma ? { reforma: true } : {}) }); } catch (e) { res = { erro: `O arquivo não pôde ser lido como IFC (${(e && e.message) || "erro na leitura"}).` }; }
      if (res && res.erro && fase !== "projeto" && /Não achei paredes/.test(res.erro))
        res = { erro: fase === "demolir"
          ? "Não achei nada para medir neste arquivo. O Revit não exporta o que é demolido na própria fase da vista: exporte o Existente com \"Exportar conjuntos de propriedades do Revit\" marcado, que o VICKE tira o Demolir dele (pela Fase demolida)."
          : "Não achei nada para medir neste arquivo (paredes, portas, janelas, pisos, forro ou revestimento). Confira se ele saiu da vista 3D da fase, com o filtro de fase e \"Exportar somente elementos visíveis\"." };
      if (!res || res.erro) throw new Error((res && res.erro) || "O arquivo não pôde ser lido como IFC.");
      const JSZip = await carregarJSZip();
      const zip = new JSZip();
      zip.file(file.name, txt, { binary: false });
      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 9 } });
      const nomeZip = file.name.replace(/\.ifc$/i, "") + ".zip";
      const cortes = poPartesDoTamanho(blob.size);
      if (cortes.length > 12) throw new Error("O IFC compactado passou de 100 MB. Exporte sem o que não é do projeto (mobiliário, entorno, armaduras) e tente de novo.");
      const partes = [];
      for (let k = 0; k < cortes.length; k++) {
        if (cortes.length > 1) setAviso(`Enviando a parte ${k + 1} de ${cortes.length}…`);
        const [i0, i1] = cortes[k];
        const up = await api.uploads.send(new File([blob.slice(i0, i1)], cortes.length > 1 ? `${nomeZip}.${String(k + 1).padStart(3, "0")}` : nomeZip, { type: "application/zip" }), "projeto_ifc");
        partes.push({ url: up.url, public_id: up.public_id, bytes: up.bytes || (i1 - i0) });
      }
      const item = { url: partes[0].url, public_id: partes[0].public_id, ...(partes.length > 1 ? { partes } : {}), nome: file.name, nomeZip, bytes: blob.size, bytesIfc: file.size,
        enviadoEm: new Date().toISOString(), enviadoPor: quem || "", programa: poProgramaDoIfc(txt) || (res.resumo && res.resumo.programa) || "",
        quantidades: poQuantidadesDoIfc(res), avisos: (res.avisos || []).slice(0, 6) };
      const novos = fase === "projeto" ? { ...arqs, ifc: item } : { ...arqs, fases: { ...fases, [fase]: item } };
      const antigo = fase === "projeto" ? arqs.ifc : fases[fase];
      const pub = poTrocarNoPortal(obra.portalEmpreiteiro, antigo, item, rotuloDaFase(fase));
      gravar({ ...obra, projetoArquivos: novos, ...(pub !== obra.portalEmpreiteiro ? { portalEmpreiteiro: pub } : {}) });
      res.fonte = file; // para a conferência (ifc-conferencia.jsx) quando for usado no desenho
      lidos.current[fase] = { public_id: item.public_id, res };
      // substituição: o arquivo de antes sai do armazenamento (não ficam os dois)
      const sobrou = antigo ? await poApagarArquivo(antigo) : 0;
      setAviso(`${file.name} lido e guardado${antigo ? (sobrou ? `. O arquivo anterior saiu da obra, mas não consegui apagá-lo do armazenamento (só administrador apaga)` : `, no lugar de ${antigo.nome}`) : ""}.`
        + `${aoUsarNoDesenho ? " Para levar as paredes para o desenho, use \"Usar no desenho\"." : antigo ? " O desenho e o Orçamento não mudam sozinhos: use \"Usar no desenho\" no Projetar e \"Levar para o Orçamento\" de novo." : ""}`);
    } catch (e) {
      const msg = (e && e.message) || "Não foi possível enviar o IFC.";
      setErro(msg); setErroFase({ fase, msg: `${file.name}: ${msg}` });
      if (typeof console !== "undefined") console.error("[projeto-obra] IFC", fase, e);
    }
    setOcupado("");
  }
  const rotuloDaFase = (fase) => (fase === "projeto" ? "" : (PO_FASES.find((f) => f.id === fase) || {}).nome || "");
  // de onde sai o que se demole e o que se constrói (arquivo da fase ou fases do Revit)
  const origem = poOrigemDasFases(fases);
  const resumoQ = (q) => [q.paredes ? `${q.paredes} parede(s), ${poNumero(q.paredesM2)} m²` : "", (q.portas || 0) + (q.janelas || 0) + (q.portoes || 0) ? `${(q.portas || 0) + (q.janelas || 0) + (q.portoes || 0)} esquadria(s)` : "",
    q.pisosM2 ? `piso ${poNumero(q.pisosM2)} m²` : "", q.forroM2 ? `forro ${poNumero(q.forroM2)} m²` : "", q.revestimentoM2 ? `revestimento ${poNumero(q.revestimentoM2)} m²` : ""].filter(Boolean).join(" · ") || "nada";
  const notaDaFase = (id) => {
    if (id === "demolir" && origem.dem && origem.demDe !== "arquivo") return `Vem do ${origem.demDe}: ${resumoQ(origem.dem)}. O Revit não exporta o que é demolido na fase da vista, então não precisa deste arquivo.`;
    if (id === "construir" && origem.con && origem.conDe !== "arquivo") return `Pelas fases do Revit, conta só o novo — ${origem.conDe}: ${resumoQ(origem.con)}.`;
    return "";
  };
  // obra ligada a um desenho do Projetar: o desenho manda no orçamento (o "Levar" sai)
  const doDesenho = !!(obra && (obra.projetoDesenhoId || ((obra.projeto || {}).origemDesenho || {}).projetoId));
  async function usar(fase, item) {
    if (!aoUsarNoDesenho || !item) return;
    setOcupado(fase); setErro(""); setAviso("");
    try {
      const c = lidos.current[fase];
      let res = c && c.public_id === item.public_id && !!(c.res && c.res.reforma) === reforma ? c.res : await poLerIfcGuardado(item, reforma ? { reforma: true } : null);
      lidos.current[fase] = { public_id: item.public_id, res };
      // reforma: o Construir leva também as paredes a demolir do Existente (e o Existente, as novas do Construir)
      const outraF = fase === "construir" ? "existente" : fase === "existente" ? "construir" : null;
      if (outraF && fases[outraF] && res.transf) {
        try {
          const r2 = await poLerIfcGuardado(fases[outraF], { reforma: true, transf: res.transf });
          // só junta arquivos do mesmo modelo (o mesmo IfcProject): de outro projeto, cada um fica no seu
          if (res.projetoIfc && r2.projetoIfc === res.projetoIfc) { const f1 = res.fonte, f2 = r2.fonte; res = poJuntarFasesNoDesenho(res, r2, () => true); if (res.juntadas) res = { ...res, fonte: [f1, f2].filter(Boolean), conferenciaIfc: undefined }; }
          if (res.juntadas) res = { ...res, juntadasDe: rotuloDaFase(outraF) };
        } catch (e) { /* segue só com este arquivo */ }
      }
      setOcupado("");
      await aoUsarNoDesenho(res, rotuloDaFase(fase) || "Projeto");
    } catch (e) { setOcupado(""); setErro(e.message || "Não consegui usar o arquivo no desenho."); }
  }
  async function tirar(fase) {
    const ok = await dialogo.confirmar({ titulo: "Tirar este IFC?", mensagem: "O arquivo é apagado do projeto da obra e do portal de cotação. O que já foi levado para o Orçamento e para o desenho continua lá.", confirmar: "Tirar", destrutivo: true });
    if (!ok) return;
    const novos = fase === "projeto" ? (() => { const { ifc, ...r } = arqs; return r; })() : { ...arqs, fases: (() => { const { [fase]: _f, ...r } = fases; return r; })() };
    const saiu = fase === "projeto" ? arqs.ifc : fases[fase];
    const pub = poTrocarNoPortal(obra.portalEmpreiteiro, saiu, null);
    gravar({ ...obra, projetoArquivos: novos, ...(pub !== obra.portalEmpreiteiro ? { portalEmpreiteiro: pub } : {}) });
    const sobrou = await poApagarArquivo(saiu);
    setAviso(sobrou ? "O IFC saiu da obra, mas não consegui apagá-lo do armazenamento (só administrador apaga)." : "IFC apagado.");
  }
  async function baixar(item) {
    try {
      if (item.partes && item.partes.length > 1) {
        setAviso("Juntando as partes do arquivo…");
        await poBaixarPartes(item.partes.map((p) => p.url), item.nomeZip || "projeto.zip", (u) => (typeof linkDoPapel === "function" ? linkDoPapel(u) : u));
        setAviso("");
        return;
      }
      const l = typeof linkDoPapel === "function" ? await linkDoPapel(item.url, item.nomeZip || item.nome) : item.url;
      window.open(l + (l.indexOf("?") >= 0 ? "&" : "?") + "baixar=1", "_blank", "noopener");
    } catch (e) { setErro("Não consegui abrir o arquivo."); }
  }
  // o IFC vai para a lista de arquivos do portal (o prestador baixa o zip)
  const noPortal = (item) => !!(obra.portalEmpreiteiro && (obra.portalEmpreiteiro.arquivos || []).some((a) => a.public_id === item.public_id));
  function porNoPortal(item, rotulo) {
    const pub = obra.portalEmpreiteiro || (typeof pePublicacaoInicial === "function" ? pePublicacaoInicial(obra) : { etapas: [], dados: [] });
    const novo = poArquivoDoPortal(item, rotulo);
    // um IFC por fase no portal: o de antes, com o mesmo nome, sai
    gravar({ ...obra, portalEmpreiteiro: { ...pub, arquivos: [...(pub.arquivos || []).filter((a) => !(a.tipo === "ifc" && a.nome === novo.nome)), novo] } });
    setAviso(`O IFC${rotulo ? " (" + rotulo + ")" : ""} está na lista de arquivos do portal de cotação${pub.publicadoEm ? "" : " — aparece quando a obra for publicada"}.`);
  }
  function levar() {
    const linhas = poMatrizDasFases(fases);
    const leitura = poLeituraDoProjeto(fases);
    if (!linhas.length && !leitura.tipologia) { setErro("Envie pelo menos o IFC de demolir ou o de construir."); return; }
    setPrevia({ linhas, leitura });
  }
  function confirmarLevar() {
    const projeto = poAplicarNoProjeto(obra.projeto, previa.linhas, previa.leitura);
    gravar({ ...obra, projeto, projetoArquivos: { ...arqs, levadoEm: new Date().toISOString(), levadoPor: quem || "" } });
    setPrevia(null);
    setAviso("A matriz da reforma foi preenchida. Abra o Orçamento da obra, confira o bloco Construção existente e gere o orçamento.");
  }
  const temDesenho = typeof TpProjetosDoCliente === "function" && typeof tpEmpresaAtual === "function" && typeof TP_EMPRESA_PILOTO !== "undefined" && tpEmpresaAtual() === TP_EMPRESA_PILOTO;
  const sinc = obra.projeto && obra.projeto.origemDesenho && obra.projeto.origemDesenho.projetoId;

  return (
    <div data-po-painel style={{ display: "grid", gap: 12 }}>
      <button onClick={onVoltar} style={{ background: "none", border: "none", padding: 0, fontSize: 13, color: "#4b5563", cursor: "pointer", fontFamily: "inherit", justifySelf: "start" }}>{embutido ? "← Voltar ao desenho" : "← Voltar"}</button>
      <div>
        <div style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>Projeto</div>
        <div style={poS.mut}>{embutido ? `Os arquivos IFC da obra ${obra.nome || ""}: os mesmos do card Projeto da obra. "Usar no desenho" troca as paredes e os ambientes deste desenho pelos do arquivo.` : "Os desenhos do Projetar e os arquivos IFC desta obra. O projeto sai daqui para o Orçamento, para o 3D e para o portal de cotação."}</div>
      </div>
      {erro && <div style={{ ...poS.card, color: "#b91c1c", fontSize: 13 }}>{erro}</div>}
      {aviso && <div style={{ ...poS.card, fontSize: 13 }}>{aviso}</div>}

      <div style={{ ...poS.card, display: "grid", gap: 8 }}>
        <div style={poS.linha}><h2 style={poS.h2}>Tipo da obra</h2>
          <span style={{ display: "flex", gap: 6 }}>
            {[["nova", "Obra nova"], ["reforma", "Reforma"]].map(([v, t]) => (
              <button key={v} data-po-tipo={v} onClick={() => (reforma ? v === "nova" : v === "reforma") && trocarTipo(v)}
                aria-pressed={(reforma ? "reforma" : "nova") === v}
                style={{ ...poS.btn, ...((reforma ? "reforma" : "nova") === v ? { borderColor: "#0474f4", background: "#0474f4", color: "#fff", fontWeight: 600 } : { color: "#6b7280" }) }}>{t}</button>
            ))}
          </span></div>
        <div style={poS.nota}>{reforma ? "Reforma: o projeto entra em três IFC, um por fase — existente, demolir e construir." : "Obra nova: um IFC do projeto."}</div>
      </div>

      <div style={{ ...poS.card, display: "grid", gap: 8 }} data-po-ifc>
        <h2 style={poS.h2}>{reforma ? "Arquivos IFC por fase" : "Arquivo IFC do projeto"}</h2>
        <div style={poS.nota}>Exporte do Revit ou do ArchiCAD{reforma ? " com o filtro de fase (uma exportação por fase)" : ""}. O VICKE lê o arquivo e guarda compactado com a obra.</div>
        {reforma ? PO_FASES.map((f) => (
          <PoCampoIfc key={f.id} rotulo={f.nome} texto={f.texto} cor={f.cor} item={fases[f.id]} ocupado={ocupado === f.id} travado={!!ocupado}
            erro={erroFase && erroFase.fase === f.id ? erroFase.msg : ""}
            nota={notaDaFase(f.id)}
            aoEnviar={(file) => enviar(f.id, file)} aoTirar={() => tirar(f.id)} aoBaixar={() => baixar(fases[f.id])}
            aoPortal={() => porNoPortal(fases[f.id], f.nome)} noPortal={fases[f.id] ? noPortal(fases[f.id]) : false}
            aoUsar={aoUsarNoDesenho ? () => usar(f.id, fases[f.id]) : null} />
        )) : (
          <PoCampoIfc rotulo="Projeto" item={arqs.ifc} ocupado={ocupado === "projeto"} travado={!!ocupado}
            aoEnviar={(file) => enviar("projeto", file)} aoTirar={() => tirar("projeto")} aoBaixar={() => baixar(arqs.ifc)}
            aoPortal={() => porNoPortal(arqs.ifc, "")} noPortal={arqs.ifc ? noPortal(arqs.ifc) : false}
            aoUsar={aoUsarNoDesenho ? () => usar("projeto", arqs.ifc) : null} />
        )}
        {reforma && (
          <div style={{ display: "grid", gap: 6, marginTop: 4 }}>
            <div style={poS.linha}>
              {doDesenho
                ? <span style={poS.nota} data-po-do-desenho>O orçamento desta obra vem do desenho do Projetar, que manda sozinho: o novo vai para os blocos e o que se demole, para a Construção existente. Para mudar, use "Usar no desenho" no Projetar.</span>
                : <>
                  <span style={poS.nota}>{arqs.levadoEm ? `Levado para o Orçamento em ${poData(arqs.levadoEm)}.` : "O demolir e o construir vão para a matriz da reforma (paredes, muros, esquadrias, pisos, forro, revestimento, banheiros); a tipologia e os cômodos vêm do projeto."}</span>
                  <button style={poS.btnAzul} onClick={levar} data-po-levar>Levar para o Orçamento</button>
                </>}
            </div>
            {poFasesIguais(fases).map((g) => (
              <div key={g.join("-")} data-po-fases-iguais style={{ ...poS.nota, color: "#92400e" }}>
                Os IFC {g.map((id) => (PO_FASES.find((f) => f.id === id) || {}).nome).join(g.length > 2 ? ", " : " e ").replace(/, ([^,]*)$/, " e $1")} têm o mesmo conteúdo: o filtro de fase não foi aplicado na exportação. No Revit, exporte cada fase a partir de uma vista com a fase e o filtro de fase dela, marcando "Exportar somente os elementos visíveis na vista".
              </div>
            ))}
            {sinc && <div style={{ ...poS.nota, color: "#92400e" }}>Esta obra está ligada a um desenho do Projetar, que preenche os blocos de obra nova (paredes, área, laje). Na reforma esses blocos valem só para a parte nova (ampliação): confira no Orçamento.</div>}
          </div>
        )}
        {previa && (
          <div style={{ border: "1px solid #bfdbfe", background: "#eff6ff", borderRadius: 12, padding: 10, display: "grid", gap: 6 }} data-po-previa>
            <b style={{ fontSize: 13 }}>Vai para o Orçamento (blocos Geral e Construção existente)</b>
            {previa.leitura.tipologia && <div style={{ ...poS.linha, fontSize: 13 }} data-po-previa-tipologia><span>Tipologia (bloco Geral)</span><b>{previa.leitura.tipologia}</b></div>}
            {previa.leitura.comodos && (
              <div style={{ ...poS.linha, fontSize: 13 }} data-po-previa-comodos><span>Cômodos refeitos (bloco Geral)</span>
                <b>{Object.entries(previa.leitura.comodos).map(([id, n]) => `${n}× ${typeof NOME_AMBIENTE === "function" ? NOME_AMBIENTE(id) : id}`).join(", ")}</b></div>
            )}
            {previa.linhas.map((l, i) => (
              <div key={i} style={{ ...poS.linha, fontSize: 13 }}><span>{l.nome}</span><b>{poNumero(l.valor)} {l.unidade}</b></div>
            ))}
            <div style={poS.nota}>O que o arquivo não traz (pintura, e piso, forro ou revestimento que não foram modelados) continua à mão no Orçamento. O que já estiver digitado nas linhas acima é substituído.</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button style={poS.btnAzul} onClick={confirmarLevar} data-po-confirmar>Levar</button>
              <button style={poS.btn} onClick={() => setPrevia(null)}>Cancelar</button>
            </div>
          </div>
        )}
      </div>

      {temDesenho && !embutido ? (
        <TpProjetosDoCliente key={"obra-" + obra.id} cliente={cliente} data={data} save={save} obra={obra} />
      ) : null}
    </div>
  );
}
