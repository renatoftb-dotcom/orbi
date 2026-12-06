// ═══════════════════════════════════════════════════════════════
// ASSISTENTE DO IMÓVEL (documentação do serviço)
// Uma conversa com a IA dentro de cada imóvel: a pessoa pergunta, debate e
// pede mudanças; a IA responde e propõe ações (documentos do checklist,
// serviço, campos da ficha). As ações aparecem marcadas para conferir e só
// são gravadas quando a pessoa clica em Executar — cada uma pela rota da
// documentação, com as mesmas regras de sempre. A conversa (só o texto)
// fica guardada no imóvel.
// ═══════════════════════════════════════════════════════════════

// ── Assistente do imóvel: parte pura ───────────────────────────
// o que a IA recebe do imóvel; CPF e RG não vão (só se estão preenchidos)
const IA_SENSIVEL = /(^|_)(cpf|rg)(_|$)/;
// o diagnóstico e, junto, o que foi lido com dúvida (para a pessoa confirmar na conversa)
function iaDiagnosticoComDuvidas(leitura) {
  const L = leitura || {};
  const rot = {}; (typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).forEach((c) => { rot[c.id] = c.rotulo; });
  const linhas = [];
  const poe = (id, x, unid) => { if (x && x.confianca === "baixa" && String(x.valor || "").trim() && !IA_SENSIVEL.test(id)) linhas.push(`${unid ? `${unid} — ` : ""}${rot[id] || id} [${id}]: ${x.valor}${x.observacao ? ` (${x.observacao})` : ""}`); };
  Object.entries(L.campos || {}).forEach(([id, x]) => poe(id, x));
  (L.unidades || []).forEach((u) => Object.entries((u && u.campos) || {}).forEach(([id, x]) => poe(id, x, u.designacao)));
  const base = String(L.diagnostico || "");
  return (linhas.length ? `${base}\n\nLIDO COM DÚVIDA (ainda não está na ficha; quando a pessoa confirmar ou corrigir, grave com fichaCampo/fichaUnidade):\n${linhas.slice(0, 60).join("\n")}` : base).slice(0, 8000);
}
function iaContextoDoImovel({ doc, item, servicoDaProposta }) {
  const d = doc || {};
  const it = item || {};
  const modelo = typeof dcModeloDoItem === "function" ? dcModeloDoItem(it) : "";
  const ctx = {
    imovel: it.nome || "", servico: (it.servico && it.servico.nome) || "", servicoDaProposta: servicoDaProposta || "",
    servicos: (typeof DC_SERVICOS !== "undefined" ? DC_SERVICOS : []).map(({ id, nome }) => ({ id, nome })),
    projeto: it.projeto ? { conjunto: it.projeto.conjunto || {}, unidades: it.projeto.unidades || [] } : null,
    documentos: (it.entradas || []).map((e) => ({ id: e.id, nome: e.nome, quem: e.fonte === "cartorio" ? "cartorio" : (e.quem || "escritorio"), feito: !!e.feito,
      arquivos: (e.arquivos || []).length, emitidoEm: e.emitidoEm || "", validadeDias: Number(e.validadeDias) || 0, seHouver: e.obrigatorio === false, obs: e.obs || "" })),
    campos: [], camposDaUnidade: [], unidades: [],
    // o diagnóstico da leitura dos documentos, para a conversa continuar dele
    diagnostico: iaDiagnosticoComDuvidas(((d.leituras || {})[it.id]) || {}),
  };
  if (modelo && typeof fcCamposDoModelo === "function" && typeof fcMontar === "function" && typeof fcSugestoes === "function") {
    const campos = fcCamposDoModelo(modelo);
    const m = fcMontar({ ficha: ((d.fichas || {})[it.id]) || {}, sugestoes: fcSugestoes({ doc: d, alvo: it.id, modeloId: modelo, cliente: {}, escritorio: {} }), modeloId: modelo });
    const mostra = (id, o, formato) => {
      const v = o && o[id] && o[id].valor;
      if (v == null || v === "") return "";
      if (IA_SENSIVEL.test(id)) return "(preenchido)";
      return typeof fcFormatar === "function" ? String(fcFormatar(v, formato)) : String(v);
    };
    ctx.campos = campos.filter((c) => c.nivel !== "unidade").map((c) => ({ id: c.id, rotulo: c.rotulo, formato: c.formato, valor: mostra(c.id, m.conj, c.formato),
      ...(Array.isArray(c.valores) ? { valores: c.valores } : {}) }));
    const doUnid = campos.filter((c) => c.nivel === "unidade");
    ctx.camposDaUnidade = doUnid.map((c) => ({ id: c.id, rotulo: c.rotulo, formato: c.formato }));
    ctx.unidades = (m.unidades || []).map((u) => {
      const valores = {};
      doUnid.forEach((c) => { const v = mostra(c.id, u.campos, c.formato); if (v) valores[c.id] = v; });
      return { chave: u.chave, designacao: mostra("unidade_designacao", u.campos, "texto"), valores };
    });
  }
  return ctx;
}
// Uma ação da IA → as ações da documentação. A ficha junta tudo num
// gravarFicha só (no fim). formatos: { campoId: formato }
function iaAcoesParaDocumentacao(acoes, itemId, formatos) {
  const fs = formatos || {};
  const val = (v, id) => (typeof fcValorDigitado === "function" ? fcValorDigitado(v, fs[id]) : v);
  const nomeServico = (id) => ((typeof DC_SERVICOS !== "undefined" ? DC_SERVICOS : []).find((s) => s.id === id) || {}).nome || id;
  const lista = [];
  const campos = {}, unidades = {};
  for (const a of acoes || []) {
    if (!a) continue;
    if (a.tipo === "addDocumento") lista.push({ acao: "addEntrada", itemId, nome: a.nome, quem: a.quem === "cliente" ? "cliente" : "escritorio" });
    else if (a.tipo === "removerDocumento") lista.push({ acao: "removerEntrada", itemId, entradaId: a.documentoId });
    else if (a.tipo === "renomearDocumento") lista.push({ acao: "renomearEntrada", itemId, entradaId: a.documentoId, nome: a.nome, ...(a.quem ? { quem: a.quem } : {}) });
    else if (a.tipo === "marcarDocumento" || a.tipo === "desmarcarDocumento") lista.push({ acao: "marcarEntrada", itemId, entradaId: a.documentoId, feito: a.tipo === "marcarDocumento" });
    else if (a.tipo === "emissaoDocumento") lista.push({ acao: "emissaoEntrada", itemId, entradaId: a.documentoId, emitidoEm: a.data });
    else if (a.tipo === "servico") lista.push({ acao: "servicoDoItem", itemId, servico: a.servico, nome: nomeServico(a.servico) });
    else if (a.tipo === "renomearImovel") lista.push({ acao: "renomearItem", itemId, nome: a.nome });
    else if (a.tipo === "fichaCampo") campos[a.campo] = val(a.valor, a.campo);
    else if (a.tipo === "fichaUnidade") { unidades[a.unidade] = { ...(unidades[a.unidade] || {}), [a.campo]: val(a.valor, a.campo) }; }
  }
  if (Object.keys(campos).length || Object.keys(unidades).length) lista.push({ acao: "gravarFicha", alvo: itemId, campos, unidades });
  return lista;
}
const IA_ROTULO_ACAO = { addDocumento: "Documento novo", removerDocumento: "Tirar documento", renomearDocumento: "Renomear documento", marcarDocumento: "Marcar concluído",
  desmarcarDocumento: "Desmarcar", emissaoDocumento: "Data de emissão", servico: "Serviço", fichaCampo: "Ficha", fichaUnidade: "Ficha da unidade", renomearImovel: "Renomear imóvel",
  diagnostico: "Diagnóstico", checklist: "Checklist", pecas: "Peças", quadros: "Quadros NBR" };
// ── Assistente do imóvel: fim da parte pura ────────────────────

function AssistenteDoImovel({ orc, doc, item, agir, servicoDaProposta, isMobile, onFechar }) {
  // conversa: [{ autor: "voce"|"ia", texto, acoes?, executadas? }]
  const [conversa, setConversa] = useState(() => (Array.isArray(item && item.conversa) ? item.conversa : []).map((m) => ({ autor: m.autor, texto: m.texto })));
  const [entrada, setEntrada] = useState("");
  const [pensando, setPensando] = useState(false);
  const [executando, setExecutando] = useState(false);
  const fimRef = useRef(null);
  useEffect(() => { if (fimRef.current && fimRef.current.scrollIntoView) fimRef.current.scrollIntoView({ block: "nearest" }); }, [conversa.length, pensando]);
  const guardar = (ms) => agir({ acao: "conversaItem", itemId: item.id, mensagens: ms.map((m) => ({ autor: m.autor, texto: m.texto })) }, "conversa:" + item.id);
  const iUltima = (() => { for (let i = conversa.length - 1; i >= 0; i--) if (conversa[i].acoes) return conversa[i].executadas ? -1 : i; return -1; })();

  const enviar = async () => {
    const texto = String(entrada || "").trim();
    if (!texto || pensando) return;
    const antes = conversa.map((m) => ({ autor: m.autor, texto: m.texto }));
    const comPergunta = [...conversa, { autor: "voce", texto }];
    setConversa(comPergunta); setEntrada(""); setPensando(true);
    try {
      const r = await api.ia.comandoImovel({ pedido: texto, contexto: iaContextoDoImovel({ doc, item, servicoDaProposta }), historico: antes });
      const x = (r && r.imovel) || {};
      const resp = [x.mensagem, x.duvida].filter(Boolean).join("\n\n") || "Sem resposta.";
      const nova = [...comPergunta, { autor: "ia", texto: resp, ...(x.acoes && x.acoes.length ? { acoes: x.acoes.map((a, i) => ({ ...a, chave: `a${comPergunta.length}_${i}`, marcada: true })) } : {}) }];
      setConversa(nova);
      guardar(nova);
    } catch (e) {
      setConversa((cv) => [...cv, { autor: "ia", texto: (e && e.message) || "A IA não conseguiu responder.", erro: true }]);
    } finally { setPensando(false); }
  };
  const marcar = (chave, marcada) => setConversa((cv) => cv.map((m, i) => (i === iUltima ? { ...m, acoes: m.acoes.map((a) => (a.chave === chave ? { ...a, marcada } : a)) } : m)));
  const executar = async () => {
    const m = conversa[iUltima]; if (!m) return;
    const escolhidas = m.acoes.filter((a) => a.marcada);
    if (!escolhidas.length) return;
    const formatos = {};
    (typeof DC_CAMPOS !== "undefined" ? DC_CAMPOS : []).forEach((c) => { formatos[c.id] = c.formato; });
    const lista = iaAcoesParaDocumentacao(escolhidas, item.id, formatos);
    setExecutando(true);
    let ok = 0, falhas = 0;
    for (const a of lista) { (await agir(a, "ia:" + item.id)) ? ok++ : falhas++; }
    setExecutando(false);
    const resumo = falhas ? `Executei ${ok} de ${lista.length}; ${falhas} não ${falhas === 1 ? "passou" : "passaram"} (veja o aviso acima).` : `Feito: ${escolhidas.map((a) => a.descricao).join("; ")}.`;
    const nova = [...conversa.map((x, i) => (i === iUltima ? { ...x, executadas: true } : x)), { autor: "ia", texto: resumo, feito: !falhas }];
    setConversa(nova);
    guardar(nova);
  };
  const novaConversa = () => { setConversa([]); setEntrada(""); guardar([]); };

  const azul = typeof AZUL_VK !== "undefined" ? AZUL_VK : "#0474f4";
  const btn = { background: "#fff", color: "#111827", border: "1px solid rgba(38,36,33,0.18)", borderRadius: 8, height: 32, padding: "0 12px",
    fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" };
  const btnP = { ...btn, background: "#111827", color: "#fff", border: "none" };
  return (
    <div data-vk-imovel-ia={item.id} style={{ marginTop: 10, border: "1px solid #e5e7eb", borderRadius: 12, padding: isMobile ? 10 : 12, background: "#f8fafc", display: "grid", gap: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: "#111827" }}>Assistente do imóvel</div>
        <button type="button" data-vk-imovel-ia-fechar="1" onClick={onFechar} style={{ ...btn, height: 28 }}>Fechar</button>
      </div>
      {conversa.length === 0 && (
        <div style={{ fontSize: 12.5, color: "#6b7280", lineHeight: 1.5 }}>
          Converse sobre este imóvel: peça uma análise do que falta, tire dúvidas de cartório ou peça mudanças no checklist e na ficha. A IA propõe as ações e você escolhe o que executar.</div>
      )}
      <div style={{ display: "grid", gap: 8, maxHeight: isMobile ? 440 : 520, overflowY: "auto", paddingRight: 2 }}>
        {conversa.map((m, i) => (m.autor === "voce" ? (
          <div key={i} data-vk-imovel-ia-msg="voce" style={{ justifySelf: "end", maxWidth: "88%", background: "#111827", color: "#fff", borderRadius: "12px 12px 4px 12px", padding: "8px 11px", fontSize: 13, lineHeight: 1.45, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.texto}</div>
        ) : (
          <div key={i} data-vk-imovel-ia-msg="ia" style={{ justifySelf: "start", width: "100%", boxSizing: "border-box", background: "#fff", border: "1px solid #e5e7eb", borderRadius: "12px 12px 12px 4px", padding: "8px 11px", display: "grid", gap: 6 }}>
            <div style={{ fontSize: 13, color: m.erro ? "#b91c1c" : m.feito ? "#047857" : "#111827", lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.texto}</div>
            {m.acoes && i !== iUltima && <div style={{ fontSize: 11.5, color: "#9ca3af" }}>{m.acoes.length} {m.acoes.length === 1 ? "ação proposta" : "ações propostas"}{m.executadas ? " · executadas" : ""}</div>}
            {m.acoes && i === iUltima && (
              <div data-vk-imovel-ia-acoes="1" style={{ display: "grid", gap: 6 }}>
                {m.acoes.map((a) => (
                  <label key={a.chave} data-vk-imovel-ia-acao={a.tipo} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12.5, color: "#111827", background: "#fafafb", border: "1px solid #e5e7eb", borderRadius: 8, padding: "6px 8px", cursor: "pointer" }}>
                    <input type="checkbox" checked={a.marcada} onChange={(ev) => marcar(a.chave, ev.target.checked)} style={{ width: 15, height: 15, margin: "2px 0 0", accentColor: "#111827", flexShrink: 0 }} />
                    <span style={{ minWidth: 0 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 700, color: "#1d4ed8", background: "#dbeafe", borderRadius: 4, padding: "0 5px", marginRight: 6 }}>{IA_ROTULO_ACAO[a.tipo] || a.tipo}</span>
                      {a.descricao}
                      {(a.tipo === "fichaCampo" || a.tipo === "fichaUnidade") && a.valor ? <span style={{ color: "#4b5563" }}>{` → ${a.valor}`}</span> : null}
                    </span>
                  </label>
                ))}
                <div><button type="button" data-vk-imovel-ia-executar="1" style={btnP} disabled={executando || !m.acoes.some((a) => a.marcada)} onClick={executar}>{executando ? "Executando…" : "Executar as marcadas"}</button></div>
              </div>
            )}
          </div>
        )))}
        {pensando && <div data-vk-imovel-ia-pensando="1" style={{ fontSize: 12.5, color: "#6b7280", padding: "4px 2px" }}>A IA está analisando o imóvel…</div>}
        <div ref={fimRef} />
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
        <textarea data-vk-imovel-ia-entrada="1" rows={2} value={entrada} onChange={(ev) => setEntrada(ev.target.value)}
          onKeyDown={(ev) => { if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); enviar(); } }}
          placeholder="Digite sua mensagem sobre este imóvel"
          style={{ flex: 1, minWidth: 0, boxSizing: "border-box", border: "1px solid #d1d5db", borderRadius: 10, padding: "8px 10px", fontSize: 13, fontFamily: "inherit", resize: "vertical", lineHeight: 1.45, background: "#fff" }} />
        <button type="button" data-vk-imovel-ia-enviar="1" style={{ ...btnP, height: 38, background: String(entrada).trim() && !pensando ? azul : "#93c5fd" }} disabled={!String(entrada).trim() || pensando} onClick={enviar}>Enviar</button>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {conversa.length > 0 ? <button type="button" data-vk-imovel-ia-nova="1" onClick={novaConversa}
          style={{ background: "none", border: "none", padding: 0, color: "#6b7280", fontSize: 12, cursor: "pointer", fontFamily: "inherit", textDecoration: "underline" }}>Nova conversa</button> : <span />}
        <span style={{ fontSize: 11, color: "#9ca3af" }}>Confira antes de executar: a IA pode errar.</span>
      </div>
    </div>
  );
}
