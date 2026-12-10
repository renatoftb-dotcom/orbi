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
  { id: "demolir", nome: "Demolir", texto: "O que sai: paredes, portas e janelas a demolir.", cor: "#b91c1c" },
  { id: "construir", nome: "Construir", texto: "O que se faz novo: paredes, portas e janelas novas.", cor: "#047857" },
];
const po2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
function poAreaPoligono(pts) {
  let A = 0;
  const l = pts || [];
  for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; A += a.x * b.y - b.x * a.y; }
  return Math.abs(A) / 2;
}
// Quantidades de um IFC lido (resultado de tpLerIfc)
function poQuantidadesDoIfc(res) {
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
// O que vai para a matriz da reforma. Só preenche o que o IFC mede com
// segurança: paredes e esquadrias. Piso, forro e revestimento seguem à mão.
function poMatrizDasFases(fases) {
  const dem = fases && fases.demolir && fases.demolir.quantidades;
  const con = fases && fases.construir && fases.construir.quantidades;
  const linhas = [];
  if (dem) {
    linhas.push({ id: "alvenaria", lado: "remover", nome: "Paredes de alvenaria — demolir", valor: dem.paredesM2, unidade: "m²" });
    linhas.push({ id: "esquadria", lado: "remover", nome: "Esquadrias — retirar", valor: dem.portas + dem.janelas, unidade: "un" });
  }
  if (con) {
    linhas.push({ id: "alvenaria", lado: "executar", nome: "Paredes de alvenaria — construir", valor: con.paredesM2, unidade: "m²" });
    linhas.push({ id: "esquadria", lado: "executar", nome: "Esquadrias — instalar", valor: con.portas + con.janelas, unidade: "un" });
  }
  return linhas.filter((l) => l.valor > 0);
}
// O projeto da obra com a matriz preenchida (o resto do projeto fica)
function poAplicarNoProjeto(projeto, linhas) {
  const p = projeto || {};
  const ex = { ...(p.existente || {}) };
  for (const l of linhas || []) ex[l.id] = { ...(ex[l.id] || {}), [l.lado]: l.valor };
  return { ...p, tipoObra: "reforma", existente: ex };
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
async function poLerIfcGuardado(item) {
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
  const res = tpLerIfc(txt);
  if (!res || res.erro) throw new Error((res && res.erro) || "O arquivo não pôde ser lido como IFC.");
  return res;
}

// Um campo de IFC: enviar, ver o resumo, baixar, tirar (e, no Projetar, usar no desenho)
function PoCampoIfc({ rotulo, texto, cor, item, ocupado, travado, aoEnviar, aoTirar, aoBaixar, aoPortal, noPortal, aoUsar }) {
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
      {item ? (
        <>
          <div style={poS.nota}>{item.nome} · {poNumero(item.bytesIfc / 1048576)} MB · enviado em {poData(item.enviadoEm)}{item.enviadoPor ? ` por ${item.enviadoPor}` : ""}{item.programa ? ` · ${item.programa}` : ""}</div>
          {q && (
            <div style={{ fontSize: 12.5, color: "#374151" }} data-po-resumo={rotulo}>
              {q.pavimentos} pavimento(s) · {q.paredes} paredes ({poNumero(q.paredesM)} m · {poNumero(q.paredesM2)} m² sem os vãos) · {q.portas} porta(s) · {q.janelas} janela(s)
              {q.lajesM2 ? ` · laje ${poNumero(q.lajesM2)} m²` : ""}{q.ambientes ? ` · ${q.ambientes} ambiente(s)${q.ambientesM2 ? ` (${poNumero(q.ambientesM2)} m²)` : ""}` : ""}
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
    </div>
  );
}

// embutido: aberto de dentro do Projetar (sem a lista de desenhos); aoUsarNoDesenho(res, rotulo)
// põe o IFC no desenho aberto
function ProjetoDaObra({ obra, obras, cliente, data, save, onObraAtualizada, isMobile, onVoltar, quem, embutido, aoUsarNoDesenho }) {
  const [ocupado, setOcupado] = useState("");
  const lidos = useRef({});   // fase → o que o leitor achou no envio (evita baixar de novo para usar no desenho)
  const [erro, setErro] = useState("");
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
    setOcupado(fase); setErro(""); setAviso("");
    try {
      if (!/\.ifc$/i.test(file.name)) throw new Error("Escolha um arquivo .ifc.");
      const txt = await poLerArquivoTexto(file);
      await new Promise((r) => setTimeout(r, 30));
      let res = null;
      try { res = tpLerIfc(txt); } catch (e) { res = { erro: "O arquivo não pôde ser lido como IFC." }; }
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
      lidos.current[fase] = { public_id: item.public_id, res };
      // substituição: o arquivo de antes sai do armazenamento (não ficam os dois)
      const sobrou = antigo ? await poApagarArquivo(antigo) : 0;
      setAviso(`${file.name} lido e guardado${antigo ? (sobrou ? `. O arquivo anterior saiu da obra, mas não consegui apagá-lo do armazenamento (só administrador apaga)` : `, no lugar de ${antigo.nome}`) : ""}.`
        + `${aoUsarNoDesenho ? " Para levar as paredes para o desenho, use \"Usar no desenho\"." : antigo ? " O desenho e o Orçamento não mudam sozinhos: use \"Usar no desenho\" no Projetar e \"Levar para o Orçamento\" de novo." : ""}`);
    } catch (e) { setErro(e.message || "Não foi possível enviar o IFC."); }
    setOcupado("");
  }
  const rotuloDaFase = (fase) => (fase === "projeto" ? "" : (PO_FASES.find((f) => f.id === fase) || {}).nome || "");
  async function usar(fase, item) {
    if (!aoUsarNoDesenho || !item) return;
    setOcupado(fase); setErro(""); setAviso("");
    try {
      const c = lidos.current[fase];
      const res = c && c.public_id === item.public_id ? c.res : await poLerIfcGuardado(item);
      lidos.current[fase] = { public_id: item.public_id, res };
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
    if (!linhas.length) { setErro("Envie pelo menos o IFC de demolir ou o de construir."); return; }
    setPrevia(linhas);
  }
  function confirmarLevar() {
    const projeto = poAplicarNoProjeto(obra.projeto, previa);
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
              <span style={poS.nota}>{arqs.levadoEm ? `Levado para o Orçamento em ${poData(arqs.levadoEm)}.` : "Paredes e esquadrias do demolir e do construir vão para a matriz da reforma."}</span>
              <button style={poS.btnAzul} onClick={levar} data-po-levar>Levar para o Orçamento</button>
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
            <b style={{ fontSize: 13 }}>Vai para o Orçamento (bloco Construção existente)</b>
            {previa.map((l, i) => (
              <div key={i} style={{ ...poS.linha, fontSize: 13 }}><span>{l.nome}</span><b>{poNumero(l.valor)} {l.unidade}</b></div>
            ))}
            <div style={poS.nota}>Piso, forro, revestimento, banheiros e pintura continuam à mão no Orçamento. O que já estiver digitado nessas linhas é substituído.</div>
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
