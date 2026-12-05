// ═══════════════════════════════════════════════════════════════
// DOCUMENTAÇÃO DO SERVIÇO
// Checklist de documentos do serviço fechado: itens (ex.: Galpão 1, 2, 3 e
// 4 de uma instituição de condomínio), em cada item os documentos pedidos
// (projeto aprovado, matrícula, habite-se…) e em cada documento os arquivos.
// "Documentos gerais" vale para o serviço inteiro. O escritório monta e
// marca o que está concluído; o cliente vê tudo, anexa e pede documento.
// Toda mudança vai pelo servidor (POST /api/orcamentos/:id/documentacao),
// uma ação por vez, para um não apagar o que o outro acabou de mandar.
// ═══════════════════════════════════════════════════════════════

// ── Documentação: parte pura ───────────────────────────────────
const DC_ID_GERAL = "geral";
function dcNormalizar(doc) {
  const d = doc && typeof doc === "object" ? doc : {};
  const itens = (Array.isArray(d.itens) ? d.itens : []).filter((i) => i && i.id)
    .map((i) => ({ ...i, entradas: (i.entradas || []).filter((e) => e && e.id).map((e) => ({ ...e, arquivos: (e.arquivos || []).filter((a) => a && a.id) })) }));
  if (!itens.some((i) => i.id === DC_ID_GERAL)) itens.unshift({ id: DC_ID_GERAL, nome: "Documentos gerais", entradas: [] });
  return { ...d, itens };
}
// "Galpão" × 4 → Galpão 1, Galpão 2, Galpão 3, Galpão 4 (continuando a
// numeração se já houver "Galpão 2")
function dcNomesEmSerie(base, qtd, existentes) {
  const b = String(base || "").trim();
  const n = Math.max(1, Math.min(50, parseInt(qtd, 10) || 1));
  if (!b) return [];
  if (n === 1 && !(existentes || []).some((x) => new RegExp(`^${b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\d+$`, "i").test(x))) return [b];
  const usados = (existentes || []).map((x) => { const m = new RegExp(`^${b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} (\\d+)$`, "i").exec(String(x || "")); return m ? Number(m[1]) : 0; });
  const ini = Math.max(0, ...usados) + 1;
  return Array.from({ length: n }, (_, k) => `${b} ${ini + k}`);
}
// Números do projeto em pt-BR, sem zeros sobrando: 61,374 · 68,85003
function dcNum(v, casas) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return "—";
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: casas == null ? 4 : casas });
}
// Confere o que a IA leu do projeto: a fração ideal de cada unidade é a
// proporção da área construída sobre o terreno (68,85 = 61,374 / 212,5046 ×
// 238,39). Se o projeto não trouxer a fração, o VICKE calcula; se trouxer
// diferente da proporção, avisa. As somas têm de fechar com o terreno, a
// área total e os 100%.
function dcConferirProjeto(projeto) {
  const p = projeto || {};
  const conj = p.conjunto || {};
  const us = (p.unidades || []).filter((u) => u && String(u.nome || "").trim());
  const terreno = Number(conj.areaTerreno) || 0;
  const somaAreas = us.reduce((s, u) => s + (Number(u.areaConstruida) || 0), 0);
  const r6 = (x) => Math.round(x * 1e6) / 1e6;
  const unidades = us.map((u) => {
    const area = Number(u.areaConstruida) || 0;
    const prop = terreno > 0 && somaAreas > 0 && area > 0 ? r6(area / somaAreas * terreno) : 0;
    let lida = Number(u.fracaoIdeal) || 0;
    const pctLido = Number(u.fracaoPercentual) || 0;
    // a fração lida não bate com a proporção, mas o % lido bate: a leitura
    // pegou a coluna errada (ex.: a área construída) — vale o % × terreno
    const pelaPct = terreno > 0 && pctLido > 0 ? r6(pctLido / 100 * terreno) : 0;
    let corrigida = false;
    if (lida && prop && Math.abs(lida - prop) > 0.01 && pelaPct && Math.abs(pelaPct - prop) <= 0.01) { lida = prop; corrigida = true; }
    const fracao = lida || pelaPct || prop;
    const pct = pctLido || (terreno > 0 && fracao > 0 ? r6(fracao / terreno * 100) : 0);
    return { nome: String(u.nome).trim(), areaConstruida: area, areaPrivativaUtil: Number(u.areaPrivativaUtil) || 0,
      fracaoIdeal: fracao, fracaoPercentual: pct, fracaoCalculada: !(Number(u.fracaoIdeal) || 0) && !pelaPct && prop > 0, fracaoCorrigida: corrigida, fracaoProporcional: prop,
      diverge: !!(lida && prop && Math.abs(lida - prop) > 0.01) };
  });
  const somaFracoes = r6(unidades.reduce((s, u) => s + u.fracaoIdeal, 0));
  const somaPct = r6(unidades.reduce((s, u) => s + u.fracaoPercentual, 0));
  const avisos = [];
  const total = Number(conj.areaConstruidaTotal) || 0;
  if (total && Math.abs(somaAreas - total) > 0.01) avisos.push(`A soma das áreas das unidades (${dcNum(somaAreas)} m²) é diferente da área total do projeto (${dcNum(total)} m²).`);
  if (terreno && unidades.some((u) => u.fracaoIdeal) && Math.abs(somaFracoes - terreno) > 0.01) avisos.push(`A soma das frações (${dcNum(somaFracoes, 5)} m²) não fecha com o terreno (${dcNum(terreno)} m²).`);
  if (unidades.some((u) => u.fracaoPercentual) && Math.abs(somaPct - 100) > 0.01) avisos.push(`A soma dos percentuais dá ${dcNum(somaPct, 5)}%, e não 100%.`);
  if (unidades.some((u) => u.fracaoCorrigida)) avisos.push("A fração lida de algumas unidades não fechava; o VICKE usou o percentual do projeto × o terreno (marcadas com ✓). Confira.");
  unidades.filter((u) => u.diverge).forEach((u) => avisos.push(`${u.nome}: a fração do projeto (${dcNum(u.fracaoIdeal, 5)} m²) não é proporcional à área (${dcNum(u.fracaoProporcional, 5)} m²) — confira se o critério é outro.`));
  if (!terreno) avisos.push("O projeto não trouxe a área do terreno: a fração ideal não pôde ser calculada.");
  return { conjunto: { ...conj }, unidades, somaAreas: r6(somaAreas), somaFracoes, somaPct, avisos };
}
// "61,374" / "61.374,5" / "28,88%" → número
function dcLerNumero(txt) {
  let t = String(txt == null ? "" : txt).replace(/[%\s]/g, "").replace(/m²|m2/gi, "");
  if (!t) return 0;
  if (t.indexOf(",") >= 0) t = t.replace(/\./g, "").replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
// Nome sugerido para o item que recebe o projeto: o lote e a quadra
function dcNomeDoProjeto(conj) {
  const c = conj || {};
  const lq = [c.lote && `Lote ${c.lote}`, c.quadra && `Quadra ${c.quadra}`].filter(Boolean).join(" ");
  return lq || String(c.endereco || "").trim().slice(0, 60) || "Projeto";
}
function dcDataBR(iso) {
  const d = String(iso || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split("-").reverse().join("/") : "";
}
// O que está escrito no orçamento sobre o serviço, para sugerir o modelo
function dcTextosDoServico(orc) {
  const o = orc || {};
  const f = o.fechamento || {};
  const ts = [o.referencia, o.tipo, o.subtipo, ...(f.etapasFechadas || []).map((e) => e && e.nome)];
  try { if (typeof cpServicos === "function") cpServicos(o).forEach((x) => ts.push(x.descricao)); } catch (e) { /* sem serviços */ }
  try { if (typeof cpEscopo === "function") cpEscopo(o).forEach((x) => ts.push(x.titulo)); } catch (e) { /* sem escopo */ }
  return ts.filter((x) => typeof x === "string" && x.trim());
}
function dcProgresso(doc) {
  const d = dcNormalizar(doc);
  let total = 0, feitos = 0, arquivos = 0;
  d.itens.forEach((i) => i.entradas.forEach((e) => { total++; if (e.feito) feitos++; arquivos += e.arquivos.length; }));
  return { total, feitos, arquivos };
}
// ── Documentação: fim da parte pura ────────────────────────────

const DC_ACEITA = "application/pdf,image/jpeg,image/png,image/webp";
const DC_ETAPAS_IA = { fila: "Na fila da IA…", ligando: "Preparando a leitura…", lendo: "Lendo o projeto…", conferindo: "Conferindo os dados…",
  reconectando: "Reconectando ao servidor…", sem_sinal: "Sem sinal — a leitura continua no servidor…" };

function DocumentacaoDoServico({ orc, modo, podeEditar, isMobile, aoMudar }) {
  const ehCliente = modo === "cliente";
  const pode = ehCliente || !!podeEditar;
  const [doc, setDoc] = useState(() => dcNormalizar(orc && orc.documentacao));
  useEffect(() => { if (typeof aoMudar === "function") aoMudar(doc); }, [doc]);
  const [ocupado, setOcupado] = useState("");   // id do que está gravando/enviando
  const [erro, setErro] = useState("");
  const [novoItem, setNovoItem] = useState(null); // { nome, qtd, copiarDe }
  const [novaEntrada, setNovaEntrada] = useState({}); // itemId → { nome, quem, todos }
  const [fechados, setFechados] = useState({});
  const [renomeando, setRenomeando] = useState(null); // { itemId, nome }
  // checklist do modelo do serviço (instituição, incorporação…)
  const modelosOk = typeof DC_MODELOS !== "undefined" && typeof dcDocsDoModelo === "function";
  const sugerido = useMemo(() => (modelosOk ? dcModeloSugerido(dcTextosDoServico(orc)) : ""), [orc]);
  const [escolhaModelo, setEscolhaModelo] = useState(null); // { id, lista } com o cartão aberto
  const [modeloDispensado, setModeloDispensado] = useState(false);
  const iaOk = typeof useIaDisponivel === "function" ? useIaDisponivel() : false;
  const [assistente, setAssistente] = useState({});   // { itemId: true } = conversa aberta
  const [obsAberta, setObsAberta] = useState({});
  const [emissao, setEmissao] = useState(null); // { entradaId, valor }
  // leitura do projeto pela IA: { etapa } lendo; { conferido, arquivo } para conferir
  const ia = !ehCliente && typeof useIaDisponivel === "function" ? useIaDisponivel() : false;
  const [leitura, setLeitura] = useState(null);
  const [arrastando, setArrastando] = useState(false);
  const projetoRef = useRef(null);
  const inputRef = useRef(null);
  const alvoRef = useRef(null);
  // a documentação de agora (o cliente ou o escritório podem ter mexido)
  useEffect(() => {
    let vivo = true;
    if (!orc || !orc.id || typeof api === "undefined" || !api.orcamentos || !api.orcamentos.get) return;
    Promise.resolve(api.orcamentos.get(orc.id)).then((o) => { if (vivo && o) setDoc(dcNormalizar(o.documentacao)); }).catch(() => {});
    return () => { vivo = false; };
  }, [orc && orc.id]);

  const agir = async (acao, chave) => {
    setErro(""); setOcupado(chave || acao.acao);
    try {
      const r = await api.orcamentos.documentacao(orc.id, acao);
      setDoc(dcNormalizar(r && r.documentacao));
      return true;
    } catch (e) { setErro((e && e.message) || "Não consegui gravar. Tente de novo."); return false; }
    finally { setOcupado(""); }
  };
  const escolherArquivos = (itemId, entradaId) => { alvoRef.current = { itemId, entradaId }; if (inputRef.current) inputRef.current.click(); };
  const enviar = async (files) => {
    const alvo = alvoRef.current; const lista = Array.from(files || []);
    if (!alvo || !lista.length) return;
    const ruins = lista.filter((f) => !/^(application\/pdf|image\/(jpeg|png|webp))$/.test(f.type));
    if (ruins.length) { setErro(`Use PDF ou imagem (JPG, PNG, WEBP): ${ruins.map((f) => f.name).join(", ")}`); return; }
    setErro(""); setOcupado("arq:" + alvo.entradaId);
    try {
      for (const f of lista) {
        const arq = typeof enviarAnexo === "function" ? await enviarAnexo(f, "comprovante_pagamento") : null;
        if (!arq) throw new Error("O envio de arquivos não está disponível.");
        const r = await api.orcamentos.documentacao(orc.id, { acao: "anexar", itemId: alvo.itemId, entradaId: alvo.entradaId, arquivo: arq });
        setDoc(dcNormalizar(r && r.documentacao));
      }
    } catch (e) { setErro((e && e.message) || "O arquivo não subiu."); }
    finally { setOcupado(""); }
  };
  const abrir = async (a) => {
    const janela = window.open("", "_blank");
    try {
      const l = typeof linkDoPapel === "function" ? await linkDoPapel(a.url, a.nome) : a.url;
      if (janela) janela.location.href = l; else window.location.href = l;
    } catch (e) {
      if (janela) janela.close();
      setErro((e && e.message) || "Não abriu o arquivo.");
    }
  };
  const confirmar = async (titulo, mensagem) => (typeof dialogo !== "undefined" && dialogo.confirmar
    ? dialogo.confirmar({ titulo, mensagem, confirmar: "Tirar", destrutivo: true }) : window.confirm(titulo));

  const prog = dcProgresso(doc);
  // o cartão do modelo abre sozinho quando o serviço sugere um e ainda não foi aplicado
  const cartaoModelo = !ehCliente && pode && modelosOk
    ? (escolhaModelo || (doc.itens.length <= 1 && !doc.modelo && !doc.modeloRemovidoEm && sugerido && !modeloDispensado ? { id: sugerido, lista: false } : null)) : null;
  // serviço a executar em cada imóvel: o que a proposta sugere
  const sugServ = typeof dcServicoSugerido === "function" ? dcServicoSugerido(typeof dcTextosDoServico === "function" ? dcTextosDoServico(orc) : []) : "";
  const servicosOk = modelosOk && typeof DC_SERVICOS !== "undefined";
  const temAssistente = !ehCliente && pode && iaOk && typeof AssistenteDoImovel === "function";
  const abrirChecklist = (it, modelo) => {
    setEscolhaModelo({ id: modelo || dcModeloDoItem(it) || (doc.modelo && doc.modelo.id) || sugerido || DC_MODELOS[0].id, lista: false, alvo: it.id });
    setTimeout(() => { const el = document.querySelector("[data-vk-doc-modelo]"); if (el && el.scrollIntoView) el.scrollIntoView({ block: "center", behavior: "smooth" }); }, 50);
  };
  const azul = typeof AZUL_VK !== "undefined" ? AZUL_VK : "#0474f4";
  const card = { background: "#fff", border: "1px solid rgba(38,36,33,0.12)", borderRadius: 14, padding: isMobile ? 12 : 16 };
  const btn = { background: "#fff", color: "#111827", border: "1px solid rgba(38,36,33,0.18)", borderRadius: 8, height: 32, padding: "0 12px",
    fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" };
  const btnP = { ...btn, background: "#111827", color: "#fff", border: "none" };
  const btnLink = { background: "none", border: "none", padding: "2px 4px", color: azul, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" };
  const inp = { height: 34, border: "1px solid rgba(38,36,33,0.18)", borderRadius: 8, padding: "0 10px", fontSize: 13, fontFamily: "inherit", minWidth: 0, boxSizing: "border-box", background: "#fff" };
  const outros = doc.itens.filter((i) => i.id !== DC_ID_GERAL);

  // certidão com prazo: emitida em, vence em; o escritório informa a emissão
  const validadeDaEntrada = (it, e) => {
    const v = typeof dcValidade === "function" ? dcValidade(e) : null;
    const cor = v ? (v.situacao === "vencida" ? "#b91c1c" : v.situacao === "vencendo" ? "#b45309" : "#047857") : "#6b7280";
    if (emissao && emissao.entradaId === e.id) {
      const gravar = async () => { const ok = await agir({ acao: "emissaoEntrada", itemId: it.id, entradaId: e.id, emitidoEm: emissao.valor || "" }, "d:" + e.id); if (ok) setEmissao(null); };
      return (
        <div data-vk-doc-emissao-form={e.id} style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
          <span style={{ fontSize: 12, color: "#4b5563" }}>Emitida em</span>
          <input type="date" value={emissao.valor || ""} onChange={(ev) => setEmissao({ ...emissao, valor: ev.target.value })} style={{ ...inp, height: 30, width: 150 }} />
          <button type="button" style={{ ...btn, height: 30 }} disabled={!!ocupado} onClick={gravar}>{ocupado === "d:" + e.id ? "Gravando…" : "Gravar"}</button>
          <button type="button" style={{ ...btnLink, color: "#4b5563", fontWeight: 500 }} onClick={() => setEmissao(null)}>Cancelar</button>
        </div>
      );
    }
    return (
      <div data-vk-doc-validade={e.id} style={{ fontSize: 11.5, color: cor, marginTop: 4, display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <span>{v ? `Emitida em ${dcDataBR(e.emitidoEm)} · ${v.situacao === "vencida" ? "venceu em" : "vence em"} ${dcDataBR(v.vence)}${v.situacao === "vencendo" ? ` (faltam ${v.faltam} ${v.faltam === 1 ? "dia" : "dias"})` : ""}`
          : (ehCliente ? `Precisa ter sido emitida há menos de ${e.validadeDias} dias` : `Validade de ${e.validadeDias} dias`)}</span>
        {!ehCliente && pode && <button type="button" data-vk-doc-emissao={e.id} style={{ ...btnLink, fontSize: 11.5, padding: 0 }}
          onClick={() => setEmissao({ entradaId: e.id, valor: String(e.emitidoEm || "").slice(0, 10) })}>{v ? "alterar" : "informar emissão"}</button>}
      </div>
    );
  };
  const linhaEntrada = (it, e) => {
    const meuArq = (a) => !ehCliente || (a.perfil === "cliente" && a.usuarioId && a.usuarioId === ((typeof getUsuarioAtual === "function" && getUsuarioAtual()) || {}).id);
    return (
      <div key={e.id} data-vk-doc-entrada={e.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "9px 0", borderTop: "1px solid #f1f2f4" }}>
        <input type="checkbox" checked={!!e.feito} disabled={ehCliente || !pode || !!ocupado} title={ehCliente ? (e.feito ? "Concluído" : "Pendente") : "Marcar como concluído"}
          onChange={(ev) => agir({ acao: "marcarEntrada", itemId: it.id, entradaId: e.id, feito: ev.target.checked }, "m:" + e.id)}
          style={{ marginTop: 3, width: 16, height: 16, accentColor: "#047857", cursor: ehCliente ? "default" : "pointer", flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ fontSize: 13.5, color: "#111827", fontWeight: 500, textDecoration: e.feito ? "line-through" : "none", textDecorationColor: "#9ca3af" }}>{e.nome}</span>
            <span style={{ fontSize: 10.5, fontWeight: 600, color: e.quem === "cliente" ? "#b45309" : "#4b5563", background: e.quem === "cliente" ? "#fef3c7" : "#f3f4f6", borderRadius: 999, padding: "2px 8px" }}>
              {e.quem === "cliente" ? (ehCliente ? "você envia" : "cliente envia") : (e.fonte === "cartorio" && !ehCliente ? "cartório" : "escritório")}</span>
            {e.obrigatorio === false && <span style={{ fontSize: 10.5, color: "#6b7280", border: "1px solid #e5e7eb", borderRadius: 999, padding: "1px 7px" }}>se houver</span>}
            {!ehCliente && e.obs && <button type="button" data-vk-doc-obs={e.id} title="Orientação" aria-label={"Orientação sobre " + e.nome}
              onClick={() => setObsAberta((m) => ({ ...m, [e.id]: !m[e.id] }))}
              style={{ width: 18, height: 18, borderRadius: 999, border: "1px solid #d1d5db", background: obsAberta[e.id] ? "#111827" : "#fff", color: obsAberta[e.id] ? "#fff" : "#4b5563", fontSize: 11, fontWeight: 700, lineHeight: "16px", padding: 0, cursor: "pointer" }}>?</button>}
          </div>
          {!ehCliente && e.obs && obsAberta[e.id] && <div data-vk-doc-obs-texto={e.id} style={{ fontSize: 12, color: "#4b5563", lineHeight: 1.5, marginTop: 4, background: "#f8fafc", borderRadius: 8, padding: "6px 8px" }}>{e.obs}</div>}
          {e.validadeDias > 0 && validadeDaEntrada(it, e)}
          {e.arquivos.length > 0 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
              {e.arquivos.map((a) => (
                <span key={a.id} data-vk-doc-arquivo={a.id} style={{ display: "inline-flex", alignItems: "center", gap: 4, maxWidth: "100%", border: "1px solid #e5e7eb", borderRadius: 8, padding: "3px 4px 3px 8px", fontSize: 12, background: "#fafafb" }}>
                  <button type="button" onClick={() => abrir(a)} title={`${a.nome}${a.por ? " · enviado por " + a.por : ""}`}
                    style={{ ...btnLink, padding: 0, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: isMobile ? 190 : 260 }}>{a.nome}</button>
                  {a.perfil === "cliente" && !ehCliente && <span style={{ fontSize: 10.5, color: "#b45309" }}>cliente</span>}
                  {pode && meuArq(a) && <button type="button" aria-label={"Tirar " + a.nome} disabled={!!ocupado}
                    onClick={async () => { if (await confirmar("Tirar este arquivo?", a.nome)) agir({ acao: "removerArquivo", itemId: it.id, entradaId: e.id, arquivoId: a.id }, "r:" + a.id); }}
                    style={{ border: "none", background: "none", color: "#6b7280", cursor: "pointer", fontSize: 14, lineHeight: 1, padding: "0 4px" }}>×</button>}
                </span>
              ))}
            </div>
          )}
        </div>
        <div style={{ display: "flex", gap: 2, alignItems: "center", flexShrink: 0 }}>
          {pode && <button type="button" data-vk-doc-anexar={e.id} style={btnLink} disabled={!!ocupado} onClick={() => escolherArquivos(it.id, e.id)}>
            {ocupado === "arq:" + e.id ? "Enviando…" : "Anexar"}</button>}
          {!ehCliente && pode && <button type="button" aria-label={"Tirar " + e.nome} disabled={!!ocupado}
            onClick={async () => { if (await confirmar("Tirar este documento do checklist?", e.arquivos.length ? `${e.nome} — os ${e.arquivos.length} arquivo(s) anexados saem junto.` : e.nome)) agir({ acao: "removerEntrada", itemId: it.id, entradaId: e.id }, "x:" + e.id); }}
            style={{ border: "none", background: "none", color: "#9ca3af", cursor: "pointer", fontSize: 16, padding: "0 6px" }}>×</button>}
        </div>
      </div>
    );
  };

  const formEntrada = (it) => {
    // fechado, é só um "+ Documento"; o formulário abre ao clicar
    if (!novaEntrada[it.id]) {
      return (
        <div style={{ paddingTop: 8, borderTop: it.entradas.length ? "1px solid #f1f2f4" : "none" }}>
          <button type="button" data-vk-doc-abrir-entrada={it.id} style={{ ...btnLink, padding: "2px 0" }}
            onClick={() => setNovaEntrada((m) => ({ ...m, [it.id]: { nome: "", quem: ehCliente ? "cliente" : "escritorio", todos: false } }))}>+ Documento</button>
        </div>
      );
    }
    const f = novaEntrada[it.id];
    const muda = (x) => setNovaEntrada((m) => ({ ...m, [it.id]: { ...f, ...x } }));
    const salvar = async () => {
      if (!String(f.nome || "").trim()) return;
      const ids = !ehCliente && f.todos ? outros.map((x) => x.id) : [it.id];
      const ok = await agir({ acao: "addEntrada", itemId: it.id, itemIds: ids, nome: f.nome, quem: f.quem }, "e:" + it.id);
      if (ok) setNovaEntrada((m) => ({ ...m, [it.id]: { nome: "", quem: f.quem, todos: f.todos } }));
    };
    return (
      <div data-vk-doc-nova-entrada={it.id} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", paddingTop: 10, borderTop: "1px solid #f1f2f4" }}>
        <input style={{ ...inp, flex: "1 1 200px" }} value={f.nome} placeholder="Digite o nome do documento" autoFocus
          onChange={(ev) => muda({ nome: ev.target.value })} onKeyDown={(ev) => { if (ev.key === "Enter") salvar(); }} />
        {!ehCliente && (
          <Selecao value={f.quem} onChange={(ev) => muda({ quem: ev.target.value })} style={{ ...inp, width: isMobile ? "100%" : 150 }}>
            <option value="escritorio">Escritório faz</option>
            <option value="cliente">Cliente envia</option>
          </Selecao>
        )}
        {!ehCliente && it.id !== DC_ID_GERAL && outros.length > 1 && (
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#4b5563", cursor: "pointer" }}>
            <input type="checkbox" checked={!!f.todos} onChange={(ev) => muda({ todos: ev.target.checked })} style={{ accentColor: "#111827" }} />
            em todos os itens
          </label>
        )}
        <button type="button" style={btn} disabled={!String(f.nome || "").trim() || !!ocupado} onClick={salvar}>
          {ocupado === "e:" + it.id ? "Gravando…" : "Adicionar"}</button>
        <button type="button" style={{ ...btnLink, color: "#4b5563", fontWeight: 500 }} onClick={() => setNovaEntrada((m) => { const n = { ...m }; delete n[it.id]; return n; })}>Cancelar</button>
      </div>
    );
  };

  const cartaoItem = (it) => {
    const feitos = it.entradas.filter((e) => e.feito).length;
    const fechado = !!fechados[it.id];
    return (
      <div key={it.id} data-vk-doc-item={it.id} style={{ ...card, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: isMobile ? 4 : 8, flexWrap: isMobile ? "wrap" : "nowrap" }}>
          <button type="button" onClick={() => setFechados((m) => ({ ...m, [it.id]: !fechado }))} aria-expanded={!fechado}
            style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", gap: 8, flex: isMobile && it.id !== DC_ID_GERAL ? "1 1 100%" : 1, minWidth: 0, textAlign: "left" }}>
            <span style={{ color: "#6b7280", fontSize: 11, width: 10 }}>{fechado ? "▸" : "▾"}</span>
            <span style={{ fontSize: 14, fontWeight: 700, color: "#111827", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{it.nome}</span>
            <span style={{ fontSize: 11.5, color: it.entradas.length && feitos === it.entradas.length ? "#047857" : "#6b7280", whiteSpace: "nowrap" }}>
              {it.entradas.length ? `${feitos}/${it.entradas.length}` : "vazio"}</span>
            {it.modelo && !it.servico && !isMobile && <span data-vk-doc-item-modelo={it.id} style={{ fontSize: 11, color: "#1d4ed8", background: "#eff6ff", borderRadius: 999, padding: "1px 8px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{it.modelo.nome || "checklist do modelo"}</span>}
          </button>
          {!ehCliente && pode && modelosOk && (it.modelo || (it.id === DC_ID_GERAL && (doc.modelo || it.entradas.some((e) => e.modeloId)))) && (
            <button type="button" data-vk-doc-item-checklist={it.id} style={{ ...btnLink, color: "#4b5563", fontWeight: 500 }} disabled={!!ocupado}
              onClick={() => abrirChecklist(it)}>Checklist</button>
          )}
          {temAssistente && it.id !== DC_ID_GERAL && (
            <button type="button" data-vk-imovel-ia-abrir={it.id} style={{ ...btnLink, fontWeight: 600 }}
              onClick={() => { setAssistente((m) => ({ ...m, [it.id]: !m[it.id] })); setFechados((m) => ({ ...m, [it.id]: false })); }}>{assistente[it.id] ? "Fechar IA" : "Conversar com a IA"}</button>
          )}
          {!ehCliente && pode && it.id !== DC_ID_GERAL && (
            <>
              <button type="button" style={{ ...btnLink, color: "#4b5563", fontWeight: 500 }} disabled={!!ocupado}
                onClick={() => setRenomeando({ itemId: it.id, nome: it.nome })}>Renomear</button>
              <button type="button" aria-label={"Tirar " + it.nome} disabled={!!ocupado}
                onClick={async () => { if (await confirmar(`Tirar ${it.nome}?`, it.entradas.length ? "Os documentos e arquivos deste item saem junto." : "")) agir({ acao: "removerItem", itemId: it.id }, "i:" + it.id); }}
                style={{ border: "none", background: "none", color: "#9ca3af", cursor: "pointer", fontSize: 16, padding: "0 6px" }}>×</button>
            </>
          )}
        </div>
        {it.id !== DC_ID_GERAL && servicosOk && (pode || it.servico) && (() => {
          const sv = it.servico ? dcServico(it.servico.id) : null;
          const mod = sv && sv.modelo;
          const temChecklist = !!it.modelo || it.entradas.some((e) => e.modeloId);
          return (
            <div data-vk-doc-item-servico={it.id} style={{ marginTop: 8, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12.5, color: "#4b5563" }}>
              <span style={{ whiteSpace: "nowrap", fontWeight: 600, color: "#111827" }}>Serviço a executar</span>
              {pode && !ehCliente ? (
                <span style={{ width: isMobile ? "100%" : 280, minWidth: 0 }}>
                  <Selecao value={it.servico ? it.servico.id : ""} disabled={!!ocupado}
                    onChange={(ev) => { const x = dcServico(ev.target.value); agir({ acao: "servicoDoItem", itemId: it.id, servico: x ? x.id : "", nome: x ? x.nome : "" }, "sv:" + it.id); }}
                    style={{ ...inp, width: "100%" }}>
                    <option value="">Escolha o serviço</option>
                    {DC_SERVICOS.map((x) => <option key={x.id} value={x.id}>{x.id === sugServ && !it.servico ? `${x.nome} · pela proposta` : x.nome}</option>)}
                  </Selecao>
                </span>
              ) : <span style={{ color: "#111827" }}>{(sv && sv.nome) || (it.servico && it.servico.nome)}</span>}
              {ocupado === "sv:" + it.id && <span style={{ color: "#6b7280" }}>Gravando…</span>}
              {pode && !ehCliente && mod && !temChecklist && (
                <button type="button" data-vk-doc-item-aplicar-checklist={it.id} style={{ ...btn, height: 30 }} disabled={!!ocupado} onClick={() => abrirChecklist(it, mod)}>Montar checklist</button>
              )}
              {pode && !ehCliente && sv && !mod && <span style={{ color: "#6b7280" }}>Este serviço ainda não tem checklist pronto: monte com “+ Documento”.</span>}
            </div>
          );
        })()}
        {temAssistente && assistente[it.id] && it.id !== DC_ID_GERAL && (
          <AssistenteDoImovel key={"ia" + it.id} orc={orc} doc={doc} item={it} agir={agir} isMobile={isMobile}
            servicoDaProposta={typeof dcTextosDoServico === "function" ? dcTextosDoServico(orc).filter(Boolean).join(" · ").slice(0, 600) : ""}
            onFechar={() => setAssistente((m) => ({ ...m, [it.id]: false }))} />
        )}
        {it.dados && (it.dados.areaConstruida || it.dados.fracaoIdeal) ? (
          <div data-vk-doc-item-dados={it.id} style={{ fontSize: 12, color: "#4b5563", marginTop: 6, display: "flex", gap: 12, flexWrap: "wrap" }}>
            {it.dados.areaConstruida ? <span>Área construída <b style={{ color: "#111827", fontWeight: 600 }}>{dcNum(it.dados.areaConstruida)} m²</b></span> : null}
            {it.dados.areaPrivativaUtil ? <span>Área útil <b style={{ color: "#111827", fontWeight: 600 }}>{dcNum(it.dados.areaPrivativaUtil)} m²</b></span> : null}
            {it.dados.fracaoIdeal ? <span>Fração ideal <b style={{ color: "#111827", fontWeight: 600 }}>{dcNum(it.dados.fracaoIdeal, 5)} m²</b>{it.dados.fracaoPercentual ? ` (${dcNum(it.dados.fracaoPercentual, 5)}%)` : ""}{it.dados.fracaoCalculada ? " · calculada" : ""}</span> : null}
          </div>
        ) : null}
        {it.projeto && (
          <div data-vk-doc-item-projeto={it.id} style={{ marginTop: 8, background: "#f8fafc", borderRadius: 10, padding: "8px 10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={{ fontSize: 12, color: "#4b5563", minWidth: 0 }}>
                {[it.projeto.conjunto && it.projeto.conjunto.areaTerreno ? `Terreno ${dcNum(it.projeto.conjunto.areaTerreno)} m²` : "",
                  it.projeto.conjunto && it.projeto.conjunto.areaConstruidaTotal ? `construído ${dcNum(it.projeto.conjunto.areaConstruidaTotal)} m²` : "",
                  it.projeto.conjunto ? enderecoConj(it.projeto.conjunto) : ""].filter(Boolean).join(" · ")}
              </div>
              {!ehCliente && pode && <button type="button" data-vk-doc-limpar-item={it.id} style={{ ...btnLink, color: "#4b5563", fontWeight: 500 }} disabled={!!ocupado}
                onClick={async () => { if (await confirmar(`Limpar os dados do projeto de ${it.nome}?`, "Saem as unidades, áreas e frações lidas. O arquivo anexado em Projeto fica.")) agir({ acao: "limparProjeto", itemId: it.id }, "limpar:" + it.id); }}>Limpar</button>}
            </div>
            {(it.projeto.unidades || []).length > 0 && (
              <div style={{ overflowX: "auto", marginTop: 4 }}>
                <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 380 }}>
                  <thead><tr><th style={th}>Unidade</th><th style={{ ...th, textAlign: "right" }}>Construída</th><th style={{ ...th, textAlign: "right" }}>Útil</th><th style={{ ...th, textAlign: "right" }}>Fração (m²)</th><th style={{ ...th, textAlign: "right" }}>%</th></tr></thead>
                  <tbody>
                    {it.projeto.unidades.map((u, k) => (
                      <tr key={k}><td style={td}>{u.nome}</td><td style={{ ...td, textAlign: "right" }}>{dcNum(u.areaConstruida)}</td><td style={{ ...td, textAlign: "right" }}>{dcNum(u.areaPrivativaUtil)}</td>
                        <td style={{ ...td, textAlign: "right" }}>{dcNum(u.fracaoIdeal, 5)}{u.fracaoCalculada ? "*" : ""}</td><td style={{ ...td, textAlign: "right" }}>{u.fracaoPercentual ? dcNum(u.fracaoPercentual, 5) + "%" : "—"}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
        {renomeando && renomeando.itemId === it.id && (
          <div data-vk-doc-renomear={it.id} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            <input style={{ ...inp, flex: "1 1 200px" }} value={renomeando.nome} autoFocus placeholder="Digite o nome do item"
              onChange={(ev) => setRenomeando({ ...renomeando, nome: ev.target.value })}
              onKeyDown={async (ev) => { if (ev.key === "Enter" && String(renomeando.nome).trim()) { if (await agir({ acao: "renomearItem", itemId: it.id, nome: renomeando.nome }, "n:" + it.id)) setRenomeando(null); } }} />
            <button type="button" style={btn} disabled={!String(renomeando.nome || "").trim() || !!ocupado}
              onClick={async () => { if (await agir({ acao: "renomearItem", itemId: it.id, nome: renomeando.nome }, "n:" + it.id)) setRenomeando(null); }}>Salvar</button>
            <button type="button" style={btn} onClick={() => setRenomeando(null)}>Cancelar</button>
          </div>
        )}
        {!fechado && (
          <div style={{ marginTop: 6 }}>
            {it.entradas.length === 0 && <div style={{ fontSize: 12.5, color: "#6b7280", padding: "6px 0 8px" }}>{ehCliente ? "Nenhum documento pedido aqui ainda." : "Nenhum documento neste item. Adicione abaixo o que precisa ser reunido."}</div>}
            {it.entradas.map((e) => linhaEntrada(it, e))}
            {pode && formEntrada(it)}
          </div>
        )}
      </div>
    );
  };

  // Projeto arrastado ou escolhido: sobe o arquivo e a IA lê, ao mesmo tempo
  const lerProjeto = async (f) => {
    if (!f || leitura) return;
    if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(f.type)) { setErro("Use o projeto em PDF ou imagem (JPG, PNG, WEBP)."); return; }
    setErro(""); setLeitura({ etapa: "ligando", nome: f.name });
    try {
      const [arq, r] = await Promise.all([
        typeof enviarAnexo === "function" ? enviarAnexo(f, "comprovante_pagamento") : Promise.resolve(null),
        api.ia.lerProjeto(f, (pg) => setLeitura((x) => (x && !x.conferido ? { ...x, etapa: (pg && pg.etapa) || x.etapa } : x))),
      ]);
      const bruto = (r && r.projeto) || { conjunto: {}, unidades: [] };
      const conferido = dcConferirProjeto(bruto);
      if (!conferido.unidades.length && !conferido.conjunto.areaTerreno) {
        setLeitura(null); setErro("A leitura não achou unidades nem quadro de áreas neste arquivo."); return;
      }
      // o projeto é de um item (com as suas unidades) — o padrão — ou cada unidade vira item
      const outrosAgora = doc.itens.filter((i) => i.id !== DC_ID_GERAL);
      setLeitura({ bruto, arquivo: arq, nome: f.name, documentos: bruto.documentos || [],
        destino: { modo: "item", itemId: outrosAgora.length ? outrosAgora[0].id : "", novoNome: dcNomeDoProjeto(bruto.conjunto) } });
    } catch (e) { setLeitura(null); setErro((e && e.message) || "Não consegui ler o projeto."); }
  };
  const aplicarProjeto = async () => {
    const c = leitura && leitura.bruto ? dcConferirProjeto(leitura.bruto) : null;
    if (!c) return;
    const d = leitura.destino || {};
    const destino = d.modo === "itens" ? null : { modo: "item", itemId: d.itemId || "", novoNome: d.itemId ? "" : d.novoNome };
    if (destino && !destino.itemId && !String(destino.novoNome || "").trim()) { setErro("Dê um nome ao item que recebe o projeto."); return; }
    const ok = await agir({ acao: "aplicarProjeto", conjunto: c.conjunto, arquivo: leitura.arquivo, destino,
      unidades: c.unidades.map((u) => ({ nome: u.nome, areaConstruida: u.areaConstruida, areaPrivativaUtil: u.areaPrivativaUtil,
        fracaoIdeal: u.fracaoIdeal, fracaoPercentual: u.fracaoPercentual, fracaoCalculada: u.fracaoCalculada })) }, "projeto");
    if (ok) setLeitura(null);
  };

  const criarItens = async () => {
    const f = novoItem || {};
    const nomes = dcNomesEmSerie(f.nome, f.qtd, outros.map((i) => i.nome));
    if (!nomes.length) return;
    const ok = await agir({ acao: "addItens", nomes, copiarDe: f.copiarDe || "" }, "novoItem");
    if (ok) setNovoItem(null);
  };

  const podeLer = !ehCliente && pode && ia === true;
  const dadosConj = doc.dados || null;
  const c = leitura && leitura.bruto ? dcConferirProjeto(leitura.bruto) : null;
  // corrigir um número da leitura antes de aplicar
  const mudaUnidade = (i, campo, txt) => setLeitura((l) => {
    const us = (l.bruto.unidades || []).slice();
    us[i] = { ...us[i], [campo]: dcLerNumero(txt) };
    return { ...l, bruto: { ...l.bruto, unidades: us } };
  });
  const mudaDestino = (x) => setLeitura((l) => ({ ...l, destino: { ...(l.destino || {}), ...x } }));
  const celula = (i, campo, v, casas) => (
    <input data-vk-doc-cel={`${i}:${campo}`} key={`${i}:${campo}:${v}`} defaultValue={v ? dcNum(v, casas) : ""} inputMode="decimal"
      onBlur={(ev) => mudaUnidade(i, campo, ev.target.value)} onKeyDown={(ev) => { if (ev.key === "Enter") ev.currentTarget.blur(); }}
      style={{ width: 96, height: 28, border: "1px solid transparent", borderRadius: 6, padding: "0 6px", textAlign: "right", fontSize: 12.5, fontFamily: "inherit", background: "transparent" }}
      onFocus={(ev) => { ev.currentTarget.style.borderColor = "rgba(38,36,33,0.25)"; ev.currentTarget.style.background = "#fff"; }} />
  );
  const th = { textAlign: "left", fontSize: 11, color: "#4b5563", fontWeight: 600, padding: "6px 8px", borderBottom: "1px solid #e5e7eb", whiteSpace: "nowrap" };
  const td = { fontSize: 12.5, color: "#111827", padding: "6px 8px", borderBottom: "1px solid #f1f2f4", whiteSpace: "nowrap" };
  // colar o projeto (Ctrl+V): arquivo copiado no computador ou imagem da área
  // de transferência. Vale na página toda, menos quando se digita num campo.
  const arquivoColado = (ev) => {
    const cd = ev && ev.clipboardData; if (!cd) return null;
    const fs = Array.from(cd.files || []);
    if (fs.length) return fs[0];
    const it = Array.from(cd.items || []).find((x) => x.kind === "file");
    return it ? it.getAsFile() : null;
  };
  const lerProjetoRef = useRef(null);
  lerProjetoRef.current = podeLer && !leitura ? lerProjeto : null;
  useEffect(() => {
    const colar = (ev) => {
      const alvo = ev.target;
      if (alvo && (alvo.closest && alvo.closest("input, textarea, [contenteditable='true'], [contenteditable='']"))) return;
      if (!lerProjetoRef.current) return;
      const f = arquivoColado(ev);
      if (!f) return;
      ev.preventDefault();
      lerProjetoRef.current(f);
    };
    document.addEventListener("paste", colar);
    return () => document.removeEventListener("paste", colar);
  }, []);
  const linhaConj = (rot, v) => (v ? <div style={{ fontSize: 12.5, color: "#111827" }}><span style={{ color: "#6b7280" }}>{rot}: </span>{v}</div> : null);
  const enderecoConj = (d) => [d.endereco, d.lote && `Lote ${d.lote}`, d.quadra && `Quadra ${d.quadra}`, d.loteamento, [d.cidade, d.uf].filter(Boolean).join("/")].filter(Boolean).join(", ");

  return (
    <div data-vk-documentacao="1" style={{ display: "grid", gap: 12, position: "relative", outline: arrastando ? `2px dashed ${azul}` : "none", outlineOffset: 6, borderRadius: 14 }}
      onDragOver={podeLer ? (ev) => { if (Array.from(ev.dataTransfer.types || []).includes("Files")) { ev.preventDefault(); if (!arrastando) setArrastando(true); } } : undefined}
      onDragLeave={podeLer ? (ev) => { if (!ev.currentTarget.contains(ev.relatedTarget)) setArrastando(false); } : undefined}
      onDrop={podeLer ? (ev) => { ev.preventDefault(); setArrastando(false); const f = (ev.dataTransfer.files || [])[0]; if (f) lerProjeto(f); } : undefined}>
      <input ref={projetoRef} type="file" accept={DC_ACEITA} style={{ display: "none" }} data-vk-doc-projeto-input="1"
        onChange={(ev) => { const f = (ev.target.files || [])[0]; ev.target.value = ""; if (f) lerProjeto(f); }} />
      <input ref={inputRef} type="file" multiple accept={DC_ACEITA} style={{ display: "none" }} data-vk-doc-input="1"
        onChange={(ev) => { const fs = ev.target.files; enviar(fs); ev.target.value = ""; }} />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Documentação</div>
          <div data-vk-doc-progresso="1" style={{ fontSize: 12, color: "#4b5563", marginTop: 2 }}>
            {prog.total ? `${prog.feitos} de ${prog.total} documentos concluídos · ${prog.arquivos} ${prog.arquivos === 1 ? "arquivo" : "arquivos"}` : (ehCliente ? "Os documentos do serviço aparecem aqui." : "Monte o checklist: crie os itens do serviço e os documentos de cada um.")}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {podeLer && !leitura && <button type="button" data-vk-doc-ler-projeto="1" style={btn} title="Também dá para arrastar o arquivo do projeto para cá"
            onClick={() => projetoRef.current && projetoRef.current.click()}>Ler projeto</button>}
          {!ehCliente && pode && modelosOk && !cartaoModelo && <button type="button" data-vk-doc-abrir-modelo="1" style={btn}
            onClick={() => setEscolhaModelo({ id: (doc.modelo && doc.modelo.id) || ((outros.find((i) => i.modelo) || {}).modelo || {}).id || sugerido || DC_MODELOS[0].id, lista: false,
              ...(doc.modelo && !outros.some((i) => i.modelo) ? { alvo: DC_ID_GERAL } : {}) })}>Checklist do modelo</button>}
          {!ehCliente && pode && !novoItem && <button type="button" data-vk-doc-novo-item="1" style={btnP} onClick={() => setNovoItem({ nome: "", qtd: 1, copiarDe: "" })}>+ Itens</button>}
        </div>
      </div>
      {podeLer && !leitura && !dadosConj && (
        <div data-vk-doc-solta="1" role="button" tabIndex={0} title="Clique para escolher, ou cole (Ctrl+V) o arquivo copiado"
          onClick={() => projetoRef.current && projetoRef.current.click()}
          onKeyDown={(ev) => { if ((ev.key === "Enter" || ev.key === " ") && projetoRef.current) { ev.preventDefault(); projetoRef.current.click(); } }}
          style={{ fontSize: 12, color: "#4b5563", border: "1px dashed rgba(38,36,33,0.22)", borderRadius: 10, padding: "10px 12px", background: "#fafafb", cursor: "pointer" }}>
          Arraste, cole (Ctrl+V) ou clique para escolher o projeto (PDF): a IA lê o quadro de áreas e as frações, cria um item para cada unidade e anexa o arquivo em Projeto.
        </div>
      )}
      {leitura && !c && (
        <div data-vk-doc-lendo="1" style={{ ...card, fontSize: 13, color: "#111827" }}>{DC_ETAPAS_IA[leitura.etapa] || "Lendo o projeto…"} <span style={{ color: "#6b7280" }}>· {leitura.nome}</span></div>
      )}
      {c && (
        <div data-vk-doc-conferir="1" style={{ ...card, display: "grid", gap: 10, border: `1.5px solid ${azul}` }}>
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827" }}>Confira o que a leitura encontrou</div>
            <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>{leitura.nome}{leitura.documentos && leitura.documentos.length ? ` · ${leitura.documentos.join(", ")}` : ""}</div>
          </div>
          <div style={{ display: "grid", gap: 2 }}>
            {linhaConj("Projeto", c.conjunto.titulo)}
            {linhaConj("Proprietário", [c.conjunto.proprietario, c.conjunto.documentoProprietario].filter(Boolean).join(" · "))}
            {linhaConj("Local", enderecoConj(c.conjunto))}
            {linhaConj("Terreno", c.conjunto.areaTerreno ? `${dcNum(c.conjunto.areaTerreno)} m²` : "")}
            {linhaConj("Área construída total", c.conjunto.areaConstruidaTotal ? `${dcNum(c.conjunto.areaConstruidaTotal)} m²` : "")}
            {linhaConj("Autor", [c.conjunto.autor, c.conjunto.registroAutor].filter(Boolean).join(" · "))}
          </div>
          {c.unidades.length > 0 && (
            <div style={{ overflowX: "auto" }}>
              <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 460 }}>
                <thead><tr><th style={th}>Unidade</th><th style={{ ...th, textAlign: "right" }}>Área construída</th><th style={{ ...th, textAlign: "right" }}>Área útil</th>
                  <th style={{ ...th, textAlign: "right" }}>Fração ideal (m²)</th><th style={{ ...th, textAlign: "right" }}>%</th></tr></thead>
                <tbody>
                  {c.unidades.map((u, i) => (
                    <tr key={i} data-vk-doc-unidade={u.nome}>
                      <td style={td}>{u.nome}</td>
                      <td style={{ ...td, textAlign: "right" }}>{celula(i, "areaConstruida", u.areaConstruida, 4)}</td>
                      <td style={{ ...td, textAlign: "right" }}>{celula(i, "areaPrivativaUtil", u.areaPrivativaUtil, 4)}</td>
                      <td style={{ ...td, textAlign: "right", color: u.diverge ? "#b45309" : "#111827" }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>{celula(i, "fracaoIdeal", u.fracaoIdeal, 5)}{u.fracaoCalculada ? "*" : u.fracaoCorrigida ? "✓" : ""}</span></td>
                      <td style={{ ...td, textAlign: "right" }}>{celula(i, "fracaoPercentual", u.fracaoPercentual, 5)}</td>
                    </tr>
                  ))}
                  <tr><td style={{ ...td, fontWeight: 700 }}>Total</td><td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{dcNum(c.somaAreas)}</td><td style={td} />
                    <td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{dcNum(c.somaFracoes, 5)}</td><td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{c.somaPct ? dcNum(c.somaPct, 5) + "%" : "—"}</td></tr>
                </tbody>
              </table>
            </div>
          )}
          <div style={{ fontSize: 11.5, color: "#4b5563" }}>Clique num número para corrigir a leitura. {c.unidades.some((u) => u.fracaoCalculada) ? "* Calculada pelo VICKE: a área construída da unidade sobre a área construída total, vezes o terreno." : ""}</div>
          {c.avisos.length > 0
            ? <div data-vk-doc-avisos="1" style={{ fontSize: 12, color: "#b45309", lineHeight: 1.5 }}>{c.avisos.map((t, i) => <div key={i}>{t}</div>)}</div>
            : <div data-vk-doc-confere="1" style={{ fontSize: 12, color: "#047857" }}>As áreas fecham com o total, as frações com o terreno e os percentuais com 100%.</div>}
          <div data-vk-doc-destino="1" style={{ display: "grid", gap: 8, background: "#f8fafc", borderRadius: 10, padding: 10 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: "#111827" }}>Onde entram estes dados?</div>
            <label style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12.5, color: "#111827", cursor: "pointer" }}>
              <input type="radio" name="dc-destino" checked={(leitura.destino || {}).modo !== "itens"} onChange={() => mudaDestino({ modo: "item" })} />
              <span>O projeto é de um item, com {c.unidades.length === 1 ? "esta unidade" : `estas ${c.unidades.length} unidades`}:</span>
              {(leitura.destino || {}).modo !== "itens" && (
                <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                  <Selecao value={(leitura.destino || {}).itemId || "__novo__"} onChange={(ev) => mudaDestino({ itemId: ev.target.value === "__novo__" ? "" : ev.target.value })}
                    style={{ ...inp, height: 30, width: isMobile ? "100%" : 200, fontSize: 12.5 }}>
                    {outros.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
                    <option value="__novo__">Novo item…</option>
                  </Selecao>
                  {!(leitura.destino || {}).itemId && (
                    <input data-vk-doc-destino-nome="1" value={(leitura.destino || {}).novoNome || ""} placeholder="Digite o nome do item"
                      onChange={(ev) => mudaDestino({ novoNome: ev.target.value })} style={{ ...inp, height: 30, width: isMobile ? "100%" : 200, fontSize: 12.5 }} />
                  )}
                </span>
              )}
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "#111827", cursor: "pointer" }}>
              <input type="radio" name="dc-destino" checked={(leitura.destino || {}).modo === "itens"} onChange={() => mudaDestino({ modo: "itens" })} />
              <span>Cada unidade vira um item do serviço</span>
            </label>
            <div style={{ fontSize: 11.5, color: "#4b5563" }}>O arquivo entra em “Projeto” {(leitura.destino || {}).modo === "itens" ? "nos Documentos gerais" : "do item escolhido"}.</div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" data-vk-doc-aplicar-projeto="1" style={btnP} disabled={!!ocupado} onClick={aplicarProjeto}>{ocupado === "projeto" ? "Aplicando…" : "Aplicar"}</button>
            <button type="button" style={btn} disabled={!!ocupado} onClick={() => setLeitura(null)}>Descartar</button>
          </div>
        </div>
      )}
      {dadosConj && (dadosConj.areaTerreno || dadosConj.titulo) && (
        <div data-vk-doc-conjunto="1" style={{ ...card, display: "grid", gap: 2 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Dados do projeto</div>
            {!ehCliente && pode && <button type="button" data-vk-doc-limpar-conjunto="1" style={{ ...btnLink, color: "#4b5563", fontWeight: 500 }} disabled={!!ocupado}
              onClick={async () => { if (await confirmar("Limpar os dados lidos do projeto?", "Saem os dados do projeto e as áreas e frações dos itens. O arquivo anexado em Projeto fica.")) agir({ acao: "limparProjeto" }, "limpar"); }}>Limpar</button>}
          </div>
          {linhaConj("Projeto", dadosConj.titulo)}
          {linhaConj("Proprietário", [dadosConj.proprietario, dadosConj.documentoProprietario].filter(Boolean).join(" · "))}
          {linhaConj("Local", enderecoConj(dadosConj))}
          {linhaConj("Terreno", dadosConj.areaTerreno ? `${dcNum(dadosConj.areaTerreno)} m²` : "")}
          {linhaConj("Área construída total", dadosConj.areaConstruidaTotal ? `${dcNum(dadosConj.areaConstruidaTotal)} m²` : "")}
          {linhaConj("Autor", [dadosConj.autor, dadosConj.registroAutor].filter(Boolean).join(" · "))}
        </div>
      )}
      {prog.total > 0 && (
        <div style={{ height: 6, background: "#eef0f3", borderRadius: 999, overflow: "hidden" }}>
          <div style={{ width: `${Math.round(prog.feitos / prog.total * 100)}%`, height: "100%", background: "#047857" }} />
        </div>
      )}
      {cartaoModelo && (() => {
        const m = DC_MODELOS.find((x) => x.id === cartaoModelo.id) || DC_MODELOS[0];
        const { gerais, porUnidade } = dcDocsDoModelo(m.id);
        const todos = [...gerais, ...porUnidade];
        const jaTem = (i, d) => i.entradas.some((x) => x.modeloId === d.modeloId || String(x.nome || "").trim().toLowerCase() === d.nome.trim().toLowerCase());
        // o checklist vai dentro de um imóvel (item): um que já existe ou um novo
        const geral = doc.itens.find((i) => i.id === DC_ID_GERAL);
        const legado = geral && (doc.modelo || geral.entradas.some((e) => e.modeloId)) ? geral : null;
        const alvoId = cartaoModelo.alvo || ((outros.find((i) => !i.modelo) || outros[0] || {}).id) || "novo";
        const alvo = alvoId === "novo" ? null : doc.itens.find((i) => i.id === alvoId) || null;
        const nomeNovo = String(cartaoModelo.nomeNovo || "");
        const novos = alvo ? (alvo.id === DC_ID_GERAL ? 0 : todos.filter((d) => !jaTem(alvo, d)).length) : todos.length;
        const muda = (x) => setEscolhaModelo({ ...cartaoModelo, alvo: alvoId, ...x });
        const fechar = () => { setEscolhaModelo(null); setModeloDispensado(true); };
        const aplicar = async () => {
          const ok = await agir({ acao: "aplicarModelo", modelo: m.id, nomeModelo: m.nome, documentos: todos,
            ...(alvo ? { itemId: alvo.id } : { novoItem: nomeNovo.trim() }) }, "modelo");
          if (ok) { setEscolhaModelo(null); setModeloDispensado(true); }
        };
        const grupo = (d) => (d.quem === "cliente" ? "cliente envia" : d.fonte === "cartorio" ? "cartório" : "escritório");
        // desfazer o checklist do imóvel: saem os documentos do modelo ainda vazios
        const doModelo = alvo ? alvo.entradas.filter((e) => e.modeloId) : [];
        const usados = doModelo.filter((e) => e.arquivos.length || e.feito || e.emitidoEm).length;
        const vazios = doModelo.length - usados;
        const remover = async () => {
          const onde = alvo.id === DC_ID_GERAL ? "de Documentos gerais" : `de ${alvo.nome}`;
          const sim = await (typeof dialogo !== "undefined" && dialogo.confirmar
            ? dialogo.confirmar({ titulo: `Remover o checklist ${onde}?`, confirmar: "Remover", destrutivo: true,
                mensagem: `Saem ${vazios} ${vazios === 1 ? "documento" : "documentos"} que vieram do modelo e ainda estão vazios.${usados ? ` ${usados} que já ${usados === 1 ? "tem" : "têm"} arquivo, data de emissão ou ${usados === 1 ? "está marcado fica" : "estão marcados ficam"} no checklist.` : ""} Os documentos que você criou à mão não mudam.` })
            : window.confirm("Remover o checklist?"));
          if (!sim) return;
          const ok = await agir({ acao: "removerModelo", itemId: alvo.id }, "remover-modelo");
          if (ok) setEscolhaModelo({ ...cartaoModelo, alvo: alvo.id === DC_ID_GERAL ? undefined : alvo.id });
        };
        return (
          <div data-vk-doc-modelo="1" style={{ ...card, display: "grid", gap: 10, border: `1.5px solid ${azul}` }}>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827" }}>Checklist de documentos</div>
              <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 2 }}>
                {sugerido === m.id && !outros.some((i) => i.modelo) ? "Pelo serviço fechado na proposta, o modelo é este. Escolha o imóvel e aplique." : "Escolha o tipo de serviço e o imóvel que recebe o checklist."}</div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ width: isMobile ? "100%" : 280 }}>
                <Selecao value={m.id} onChange={(ev) => muda({ id: ev.target.value })} style={{ ...inp, width: "100%" }} data-vk-doc-modelo-tipo="1">
                  {DC_MODELOS.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                </Selecao>
              </span>
              <span data-vk-doc-modelo-alvo="1" style={{ width: isMobile ? "100%" : 260 }}>
                <Selecao value={alvoId} onChange={(ev) => muda({ alvo: ev.target.value })} style={{ ...inp, width: "100%" }}>
                  {outros.map((i) => <option key={i.id} value={i.id}>{`${i.nome}${i.modelo ? " · já tem checklist" : ""}`}</option>)}
                  <option value="novo">Novo imóvel</option>
                  {legado && <option value={DC_ID_GERAL}>Documentos gerais · checklist antigo</option>}
                </Selecao>
              </span>
              {!alvo && (
                <input data-vk-doc-modelo-novo="1" style={{ ...inp, flex: "1 1 200px" }} value={nomeNovo} placeholder="Digite o nome do imóvel"
                  onChange={(ev) => muda({ nomeNovo: ev.target.value })} />
              )}
            </div>
            <div data-vk-doc-modelo-resumo="1" style={{ fontSize: 12.5, color: "#111827", lineHeight: 1.5 }}>
              {alvo && alvo.id === DC_ID_GERAL
                ? "Este é o checklist aplicado antes em Documentos gerais. Remova e aplique de novo dentro do imóvel."
                : <>{todos.length} documentos ({todos.filter((d) => d.quem === "cliente").length} o cliente envia, {todos.filter((d) => d.fonte === "cartorio").length} de cartório ou órgão, {todos.filter((d) => d.quem !== "cliente" && d.fonte !== "cartorio").length} o escritório produz), dentro de {alvo ? alvo.nome : (nomeNovo.trim() || "o imóvel novo")}.
                  {" "}{novos === 0 ? "Tudo já está no checklist deste imóvel." : alvo && novos < todos.length ? `Entram ${novos}; o que já está no checklist não se repete.` : ""}</>}
            </div>
            <button type="button" data-vk-doc-modelo-ver="1" style={{ ...btnLink, justifySelf: "start", padding: 0 }} onClick={() => muda({ lista: !cartaoModelo.lista })}>
              {cartaoModelo.lista ? "Esconder a lista" : "Ver a lista"}</button>
            {cartaoModelo.lista && (
              <div data-vk-doc-modelo-lista="1" style={{ display: "grid", gap: 4, fontSize: 12.5, color: "#111827", maxHeight: 320, overflowY: "auto", background: "#f8fafc", borderRadius: 10, padding: "8px 10px" }}>
                {todos.map((d) => (
                  <div key={d.modeloId} style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "baseline" }}>
                    <span style={{ minWidth: 0 }}>{d.nome}{d.obrigatorio ? "" : " · se houver"}</span>
                    <span style={{ fontSize: 11, color: "#6b7280", whiteSpace: "nowrap" }}>{grupo(d)}</span>
                  </div>
                ))}
              </div>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {!(alvo && alvo.id === DC_ID_GERAL) && (
                <button type="button" data-vk-doc-modelo-aplicar="1" style={btnP} disabled={!!ocupado || novos === 0 || (!alvo && !nomeNovo.trim())} onClick={aplicar}>{ocupado === "modelo" ? "Aplicando…" : "Aplicar checklist"}</button>
              )}
              <button type="button" data-vk-doc-modelo-fechar="1" style={btn} onClick={fechar}>{escolhaModelo ? "Cancelar" : "Agora não"}</button>
              {alvo && (alvo.modelo || vazios > 0 || alvo.id === DC_ID_GERAL) && (
                <button type="button" data-vk-doc-modelo-remover="1" style={{ ...btn, color: "#b91c1c", borderColor: "#fecaca", marginLeft: isMobile ? 0 : "auto" }}
                  disabled={!!ocupado} onClick={remover}>{ocupado === "remover-modelo" ? "Removendo…" : "Remover checklist"}</button>
              )}
            </div>
          </div>
        );
      })()}
      {novoItem && (
        <div data-vk-doc-form-item="1" style={{ ...card, display: "grid", gap: 10, background: "#f8fafc" }}>
          <div style={{ fontSize: 12.5, color: "#4b5563" }}>Itens do serviço, por exemplo cada galpão ou cada unidade. Com quantidade maior que 1, saem numerados.</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <input style={{ ...inp, flex: "2 1 200px" }} value={novoItem.nome} placeholder="Digite o nome do item" autoFocus
              onChange={(ev) => setNovoItem({ ...novoItem, nome: ev.target.value })} onKeyDown={(ev) => { if (ev.key === "Enter") criarItens(); }} />
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#4b5563" }}>
              Quantidade
              <input style={{ ...inp, width: 64 }} inputMode="numeric" value={novoItem.qtd} onChange={(ev) => setNovoItem({ ...novoItem, qtd: ev.target.value.replace(/\D/g, "").slice(0, 2) })} />
            </label>
            {outros.some((i) => i.entradas.length) && (
              <Selecao value={novoItem.copiarDe} onChange={(ev) => setNovoItem({ ...novoItem, copiarDe: ev.target.value })} style={{ ...inp, width: isMobile ? "100%" : 220 }}>
                <option value="">Sem documentos</option>
                {outros.filter((i) => i.entradas.length).map((i) => <option key={i.id} value={i.id}>{`Documentos de ${i.nome}`}</option>)}
              </Selecao>
            )}
          </div>
          {String(novoItem.nome || "").trim() && (
            <div style={{ fontSize: 12, color: "#4b5563" }}>Vai criar: {dcNomesEmSerie(novoItem.nome, novoItem.qtd, outros.map((i) => i.nome)).join(", ")}</div>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" data-vk-doc-criar-itens="1" style={btnP} disabled={!String(novoItem.nome || "").trim() || !!ocupado} onClick={criarItens}>{ocupado === "novoItem" ? "Criando…" : "Criar"}</button>
            <button type="button" style={btn} onClick={() => setNovoItem(null)}>Cancelar</button>
          </div>
        </div>
      )}
      {erro && <div style={{ fontSize: 12.5, color: "#b91c1c" }}>{erro}</div>}
      {doc.itens.map(cartaoItem)}
    </div>
  );
}
