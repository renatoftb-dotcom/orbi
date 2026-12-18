// ═══════════════════════════════════════════════════════════════
// MÓDULO DO SERVIÇO (projeto ganho)
// O orçamento de projeto que virou Ganho passa a ser um serviço do
// escritório, com página própria: entra-se clicando no projeto ganho (aba
// Projetos do cliente). Começa com o Orçamento (o que foi fechado: serviços,
// valores, parcelas, escopo e a proposta) e o Contrato; as próximas partes
// do serviço entram como novas abas em SP_ABAS.
// ═══════════════════════════════════════════════════════════════

const SP_ABAS = [
  { k: "orcamento", rotulo: "Orçamento" },
  { k: "imoveis", rotulo: "Imóveis" },
  { k: "contrato", rotulo: "Contrato" },
  // os desenhos do Projetar ligados a este serviço (teste-projeto.jsx)
  { k: "desenho", rotulo: "Desenho" },
];

// ── Módulo do serviço: parte pura ──────────────────────────────
function spDataBR(iso) {
  const d = String(iso || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split("-").reverse().join("/") : "";
}
function spMoeda(v) {
  return "R$ " + (Number(v) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function spTituloDoServico(orc) {
  const o = orc || {};
  return [o.tipo || "Projeto", o.subtipo].filter(Boolean).join(" — ");
}
// O resumo do que foi fechado no Ganho, para a aba Orçamento
function spResumoDoFechamento(orc, lancamentos) {
  const o = orc || {};
  const f = o.fechamento || {};
  // a parcela paga em permuta: entregue quando a entrega já foi lançada
  const entregues = new Set(typeof parcelasDosProjetos === "function"
    ? parcelasDosProjetos([{ ...o, status: "ganho" }], [], lancamentos || []).filter((x) => x.permuta && x.recebida).map((x) => x.numero) : []);
  const servicos = typeof cpServicos === "function" ? cpServicos(o) : [];
  const total = Number(f.valorTotalFechado) || servicos.reduce((s, x) => s + (Number(x.valor) || 0), 0);
  const parcelas = ((f.condicao || {}).parcelas || []).filter((p) => p && (Number(p.valor) || 0) > 0)
    .map((p, i) => {
      const emPermuta = !!(p.permuta && (p.permuta.destino === "obra" || p.permuta.destino === "escritorio"));
      return { n: i + 1, nome: String(p.nome || "").trim() || `Parcela ${i + 1}`, data: p.data || "", quando: String(p.quando || ""), valor: Number(p.valor) || 0,
        recebida: !emPermuta && !!p.recebida,
        ...(emPermuta ? { permuta: p.permuta, entregue: entregues.has(Number(p.numero) || i + 1) } : {}) };
    });
  const emPermuta = parcelas.filter((p) => p.permuta);
  const rotuloBase = (f.condicao || {}).label || (parcelas.length === 1 ? "Parcela única" : parcelas.length ? `Parcelado ${parcelas.length}x` : "");
  const props = o.propostas || [];
  const fechada = props.length ? props[props.length - 1] : null;
  return {
    total, servicos, parcelas,
    desconto: Number(f.descontoRs) > 0.009 ? Number(f.descontoRs) : 0,
    comImposto: !!f.incluirImposto,
    condicao: emPermuta.length && emPermuta.length === parcelas.length ? "Permuta"
      : emPermuta.length ? `${rotuloBase.replace(/\s*\+ permuta$/, "")} + permuta` : rotuloBase,
    permuta: emPermuta.reduce((s, p) => s + p.valor, 0),
    permutaEntregue: emPermuta.filter((p) => p.entregue).reduce((s, p) => s + p.valor, 0),
    ganhoEm: String(f.fechadoEm || o.ganhoEm || o.concluidoEm || "").slice(0, 10),
    versao: f.versaoFechada || (fechada && fechada.versao) || "",
    temProposta: !!fechada,
    escopo: (typeof cpEscopo === "function" ? cpEscopo(o) : []).map((b) => b.titulo).filter(Boolean),
    recebido: parcelas.filter((p) => p.recebida).reduce((s, p) => s + p.valor, 0),
    revisadoEm: String(f.revisadoEm || "").slice(0, 10),
  };
}
// ── Módulo do serviço: fim da parte pura ───────────────────────

function ServicoDoProjeto({ orc, cliente, data, save, isMobile, onVoltar, onAbrirOrcamento }) {
  const perm = typeof getPermissoes === "function" ? getPermissoes("projetos") : { podeEditar: true, podeExcluir: false };
  const [aba, setAba] = useState("orcamento");
  const [vendoProposta, setVendoProposta] = useState(null);
  const [contratoAberto, setContratoAberto] = useState(false);   // true | "alterar"
  const [revisando, setRevisando] = useState(false);
  // a documentação como está agora (a aba Documentação avisa quando muda):
  // escolher o serviço do imóvel já mostra a aba Ficha, sem recarregar
  const [docVivo, setDocVivo] = useState(null);
  // a aba Imóveis é o espaço simplificado; o checklist e a ficha completos ficam a um clique
  const [detalhado, setDetalhado] = useState(false);
  const [versaoEspaco, setVersaoEspaco] = useState(0);
  if (!orc) return null;
  const r = spResumoDoFechamento(orc, (data || {}).lancamentos);
  const ondePermuta = (x) => {
    if (!x) return "";
    if (x.destino === "escritorio") return "no escritório";
    const ob = (((data || {}).obras) || []).find((o) => o && o.id === x.obraId);
    return ob ? `na obra ${ob.nome || ""}`.trim() : "na obra";
  };
  // a Ficha (dados das peças) só aparece em serviço de instituição/incorporação
  const docAtual = docVivo || orc.documentacao;
  const temFicha = typeof FichaDoCondominio === "function" && !!((docAtual && docAtual.modelo)
    || ((docAtual && docAtual.itens) || []).some((i) => i && (i.servico || i.modelo))
    || (typeof dcModeloSugerido === "function" && typeof dcTextosDoServico === "function" && dcModeloSugerido(dcTextosDoServico(orc))));
  const temEspaco = typeof EspacoDosImoveis === "function" || typeof DocumentacaoDoServico === "function";
  // o Projetar só aparece para a empresa piloto (TpProjetosDoCliente devolve nada nas outras)
  const temDesenho = typeof TpProjetosDoCliente === "function" && typeof tpEmpresaAtual === "function" && typeof TP_EMPRESA_PILOTO !== "undefined" && tpEmpresaAtual() === TP_EMPRESA_PILOTO;
  const ct = orc.contrato || null;
  const esc = (data && data.escritorio) || {};
  const quemAssina = ct && typeof assinanteDoEscritorio === "function" ? assinanteDoEscritorio(esc, ct.assinante) : null;
  const gravarOrc = (novo) => save({ ...data, orcamentosProjeto: (data.orcamentosProjeto || []).map((x) => (x.id === novo.id ? novo : x)) }).catch(console.error);

  const azul = typeof AZUL_VK !== "undefined" ? AZUL_VK : "#0474f4";
  const card = { background: "#fff", border: "1px solid rgba(38,36,33,0.12)", borderRadius: 14, padding: isMobile ? 14 : 18 };
  const h2 = { fontSize: 13.5, fontWeight: 700, color: "#111827", margin: "0 0 10px" };
  const btn = { background: "#fff", color: "#111827", border: "1px solid rgba(38,36,33,0.18)", borderRadius: 8, height: 34, padding: "0 14px",
    fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" };
  const btnP = { ...btn, background: "#111827", color: "#fff", border: "none" };
  const tile = (titulo, valor, sub, cor) => (
    <div style={{ ...card, padding: "12px 14px" }}>
      <div style={{ fontSize: 11.5, color: "#4b5563" }}>{titulo}</div>
      <div style={{ fontSize: isMobile ? 15 : 17, fontWeight: 700, color: cor || "#111827", marginTop: 2 }}>{valor}</div>
      {sub && <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>{sub}</div>}
    </div>
  );
  const linha = (esq, dir, forte, k) => (
    <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderTop: "1px solid #f1f2f4", fontSize: 13, fontWeight: forte ? 700 : 400, color: "#111827" }}>
      <span style={{ minWidth: 0 }}>{esq}</span><span style={{ whiteSpace: "nowrap" }}>{dir}</span>
    </div>
  );
  const verProposta = () => {
    const lista = orc.propostas || [];
    if (!lista.length) return;
    setVendoProposta({ ...lista[lista.length - 1], clienteNome: (cliente && cliente.nome) || "Cliente", _orcOrigem: orc });
  };

  return (
    <div data-vk-ui="1" data-vk-servico="1" style={{ padding: isMobile ? "16px" : "28px 32px", background: "#fafafb", minHeight: "100%", fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}>
      <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
        <button onClick={onVoltar} style={{ background: "none", border: "none", padding: 0, color: "#4b5563", cursor: "pointer", fontFamily: "inherit", fontSize: 13, justifySelf: "start" }}>
          ← {(cliente && cliente.nome) || "Voltar"}</button>
        {/* cabeçalho do serviço */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div style={{ minWidth: 0, flex: "1 1 260px" }}>
            <div style={{ fontSize: 11.5, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.4, fontWeight: 600 }}>Serviço · {orc.id}</div>
            <div data-vk-servico-titulo="1" style={{ fontSize: isMobile ? 20 : 23, fontWeight: 800, color: "#111827", letterSpacing: "-0.01em", marginTop: 2 }}>{spTituloDoServico(orc)}</div>
            <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 4, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ color: "#16a34a", fontWeight: 700 }}>Ganho</span>
              {r.ganhoEm && <span>em {spDataBR(r.ganhoEm)}</span>}
              {orc.referencia && orc.referencia !== "(sem referência)" && <span>· {orc.referencia}</span>}
            </div>
          </div>
          <div style={{ textAlign: isMobile ? "left" : "right" }}>
            <div style={{ fontSize: 11.5, color: "#4b5563" }}>Valor fechado</div>
            <div style={{ fontSize: isMobile ? 19 : 22, fontWeight: 800, color: "#111827" }}>{spMoeda(r.total)}</div>
          </div>
        </div>

        {/* abas do serviço (novas partes entram em SP_ABAS) */}
        <div role="tablist" style={{ display: "flex", gap: 6, borderBottom: "1px solid #e5e7eb", overflowX: "auto" }}>
          {SP_ABAS.filter((a) => (a.k !== "imoveis" || temEspaco) && (a.k !== "desenho" || temDesenho)).map((a) => (
            <button key={a.k} role="tab" aria-selected={aba === a.k} data-vk-servico-aba={a.k} onClick={() => setAba(a.k)}
              style={{ background: "none", border: "none", borderBottom: `2px solid ${aba === a.k ? azul : "transparent"}`, color: aba === a.k ? azul : "#4b5563",
                fontWeight: aba === a.k ? 700 : 500, fontSize: isMobile ? 13 : 13.5, padding: isMobile ? "8px 8px" : "8px 12px", cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap", marginBottom: -1 }}>
              {a.rotulo}</button>
          ))}
        </div>

        {aba === "orcamento" && (
          <div data-vk-servico-orcamento="1" style={{ display: "grid", gap: 14 }}>
            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4, 1fr)", gap: 10 }}>
              {tile("Valor fechado", spMoeda(r.total), r.desconto ? `desconto de ${spMoeda(r.desconto)}` : (r.comImposto ? "com impostos" : ""))}
              {tile("Recebido no ganho", spMoeda(r.recebido), [r.total - r.recebido - r.permuta > 0.009 ? `a receber ${spMoeda(Math.max(0, r.total - r.recebido - r.permuta))}` : "",
                r.permuta > 0 ? `em permuta ${spMoeda(r.permuta)}` : ""].filter(Boolean).join(" · "), r.recebido > 0 ? "#047857" : null)}
              {tile("Pagamento", r.condicao || "—", [r.parcelas.length ? `${r.parcelas.length} ${r.parcelas.length === 1 ? "parcela" : "parcelas"}` : "",
                r.permuta > 0 ? (r.permutaEntregue >= r.permuta - 0.009 ? "permuta entregue" : `entrega ${ondePermuta((r.parcelas.find((p) => p.permuta && !p.entregue) || {}).permuta)}`) : ""].filter(Boolean).join(" · "))}
              {tile("Proposta fechada", r.versao || (r.temProposta ? "enviada" : "—"), [r.ganhoEm ? `ganho em ${spDataBR(r.ganhoEm)}` : "", r.revisadoEm ? `revisado em ${spDataBR(r.revisadoEm)}` : ""].filter(Boolean).join(" · "))}
            </div>

            <div style={card}>
              <h2 style={h2}>Serviços contratados</h2>
              {r.servicos.length === 0 && <div style={{ fontSize: 12.5, color: "#6b7280" }}>O fechamento deste orçamento não tem a divisão por serviço.</div>}
              {r.servicos.map((s, i) => linha(s.descricao, spMoeda(s.valor), false, i))}
              {r.servicos.length > 0 && linha("Total", spMoeda(r.total), true, "t")}
              {(r.desconto > 0 || r.comImposto) && (
                <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 6 }}>
                  {[r.desconto > 0 ? `Já com o desconto de ${spMoeda(r.desconto)}.` : "", r.comImposto ? "Inclui os impostos." : ""].filter(Boolean).join(" ")}
                </div>
              )}
            </div>

            <div style={card}>
              <h2 style={h2}>Parcelas</h2>
              {r.parcelas.length === 0 && <div style={{ fontSize: 12.5, color: "#6b7280" }}>Sem parcelas no fechamento.</div>}
              {r.parcelas.map((p) => (
                <div key={p.n} data-vk-servico-parcela={p.n} style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr auto" : "1fr 120px 120px 110px", gap: 8, alignItems: "center",
                  padding: "8px 0", borderTop: "1px solid #f1f2f4", fontSize: 13, color: "#111827" }}>
                  <span style={{ minWidth: 0 }}><b style={{ fontWeight: 600 }}>{p.n}ª</b> · {p.nome}{isMobile && (p.data || p.quando) ? <span style={{ color: "#6b7280" }}> · {p.data ? spDataBR(p.data) : p.quando}</span> : null}
                    {p.permuta ? <span data-vk-servico-permuta="1" style={{ display: "block", fontSize: 11.5, color: "#0474f4" }}>
                      Permuta: {String(p.permuta.descricao || "").trim() || "material ou serviço"} · {ondePermuta(p.permuta)}{isMobile ? (p.entregue ? " · entregue" : " · a entregar") : ""}</span> : null}</span>
                  {!isMobile && <span style={{ color: "#4b5563" }}>{p.data ? spDataBR(p.data) : p.quando || "—"}</span>}
                  <span style={{ textAlign: "right", fontWeight: 600 }}>{spMoeda(p.valor)}</span>
                  {!isMobile && <span style={{ textAlign: "right", fontSize: 11.5, fontWeight: 600, color: p.recebida || p.entregue ? "#047857" : p.permuta ? "#0474f4" : "#6b7280" }}>
                    {p.permuta ? (p.entregue ? "entregue" : "a entregar") : p.recebida ? "recebida" : "a receber"}</span>}
                </div>
              ))}
            </div>

            {r.escopo.length > 0 && (
              <div style={card}>
                <h2 style={h2}>Etapas do escopo</h2>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {r.escopo.map((t, i) => (
                    <span key={i} style={{ fontSize: 12, color: "#111827", background: "#f3f4f6", borderRadius: 999, padding: "5px 10px" }}>{i + 1}. {t}</span>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {r.temProposta && typeof PropostaVisualizer === "function" && <button data-vk-servico-ver-proposta="1" style={btnP} onClick={verProposta}>Ver proposta</button>}
              {perm.podeEditar && typeof ModalRevisarFechamento === "function" && <button data-vk-servico-revisar="1" style={btn} onClick={() => setRevisando(true)}>Revisar fechamento</button>}
              {perm.podeEditar && onAbrirOrcamento && <button data-vk-servico-editar="1" style={btn} onClick={() => onAbrirOrcamento(cliente, orc, "editar")}>Editar orçamento</button>}
            </div>
          </div>
        )}

        {aba === "imoveis" && !detalhado && typeof EspacoDosImoveis === "function" && (
          <EspacoDosImoveis key={"esp" + versaoEspaco} orc={orc} cliente={cliente} escritorio={esc} podeEditar={!!perm.podeEditar} isMobile={isMobile} />
        )}
        {aba === "imoveis" && (detalhado || typeof EspacoDosImoveis !== "function") && (
          <div style={{ display: "grid", gap: 16 }}>
            {typeof DocumentacaoDoServico === "function" && <DocumentacaoDoServico orc={orc} modo="escritorio" podeEditar={!!perm.podeEditar} isMobile={isMobile} aoMudar={setDocVivo} />}
            {temFicha && <FichaDoCondominio orc={orc} cliente={cliente} escritorio={esc} podeEditar={!!perm.podeEditar} isMobile={isMobile} />}
          </div>
        )}
        {aba === "imoveis" && typeof EspacoDosImoveis === "function" && (
          <button type="button" data-vk-servico-detalhado="1" onClick={() => { if (detalhado) setVersaoEspaco((v) => v + 1); setDetalhado((v) => !v); }}
            style={{ background: "none", border: "none", padding: 0, color: "#6b7280", fontSize: 12, cursor: "pointer", fontFamily: "inherit", textDecoration: "underline", justifySelf: "start" }}>
            {detalhado ? "Voltar ao espaço simplificado" : "Abrir checklist e ficha completos"}</button>
        )}

        {aba === "desenho" && temDesenho && cliente && (
          <div data-vk-servico-desenho="1"><TpProjetosDoCliente key={orc.id} cliente={cliente} data={data} save={save} servico={orc} /></div>
        )}

        {aba === "contrato" && (
          <div data-vk-servico-contrato="1" style={card}>
            <h2 style={h2}>Contrato de prestação de serviços</h2>
            {ct && ct.desatualizado && (
              <div data-vk-servico-contrato-desatualizado="1" style={{ fontSize: 12.5, color: "#b45309", background: "#fffbeb", border: "1px solid #fcd34d", borderRadius: 10, padding: "8px 10px", marginBottom: 12 }}>
                O fechamento foi revisado depois deste contrato. Gere o contrato de novo para ele sair com os serviços e as parcelas atuais.</div>
            )}
            {ct && ct.geradoEm ? (
              <div style={{ display: "grid", gap: 4, fontSize: 13, color: "#111827", marginBottom: 12 }}>
                <div>Contrato nº <b>{ct.numero || "—"}</b>{Number(ct.versao) > 1 ? ` · versão ${ct.versao}` : ""}{ct.data ? ` · data ${spDataBR(ct.data)}` : ""}</div>
                {Number(ct.versao) > 1 && (
                  <div data-vk-servico-contrato-versao="1" style={{ color: "#4b5563" }}>Alterado em {spDataBR(ct.alteradoEm)}{ct.motivo ? ` — pedido: “${ct.motivo}”` : ""}
                    {ct.pendenteGerar ? <span style={{ color: "#b45309" }}> · falta gerar o PDF/Word desta versão</span> : null}</div>
                )}
                <div style={{ color: "#4b5563" }}>Gerado em {spDataBR(ct.geradoEm)}{quemAssina ? ` · assina pelo escritório: ${quemAssina.nome} (${quemAssina.tipo === "procurador" ? "procurador" : "representante legal"})` : ""}
                  {` · ${ct.testemunhas === false ? "sem" : "com"} testemunhas`}</div>
              </div>
            ) : (
              <div style={{ fontSize: 12.5, color: "#4b5563", marginBottom: 12 }}>O contrato ainda não foi gerado. Ele sai preenchido com o fechamento deste orçamento, o cadastro do cliente e o do escritório.</div>
            )}
            {typeof ModalContratoDoProjeto === "function" && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button data-vk-servico-abrir-contrato="1" style={btnP} onClick={() => setContratoAberto(true)}>{ct && ct.desatualizado ? "Gerar contrato de novo" : ct && ct.geradoEm ? "Abrir contrato" : "Gerar contrato"}</button>
                {ct && ct.geradoEm && !ct.desatualizado && perm.podeEditar && (
                  <button data-vk-servico-alterar-contrato="1" style={btn} onClick={() => setContratoAberto("alterar")}>Alterar a pedido do cliente</button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {contratoAberto && typeof ModalContratoDoProjeto === "function" && (
        <ModalContratoDoProjeto orc={orc} data={data} isMobile={isMobile} iniciarAlteracao={contratoAberto === "alterar"} onClose={() => setContratoAberto(false)}
          aoGuardar={perm.podeEditar ? (novo) => gravarOrc({ ...orc, contrato: novo.contrato }) : null} />
      )}
      {revisando && typeof ModalRevisarFechamento === "function" && (
        <ModalRevisarFechamento orc={orc} data={data} isMobile={isMobile} onClose={() => setRevisando(false)}
          onSalvar={async (novo) => { await gravarOrc(novo); setRevisando(false); if (typeof toast !== "undefined" && toast.sucesso) toast.sucesso("Fechamento revisado"); }} />
      )}
      {vendoProposta && typeof PropostaVisualizer === "function" && (
        <PropostaVisualizer proposta={vendoProposta} versoes={orc.propostas || []}
          aoTrocarVersao={(i) => { const l = orc.propostas || []; if (l[i]) setVendoProposta({ ...l[i], clienteNome: vendoProposta.clienteNome, _orcOrigem: orc }); }}
          onFechar={() => setVendoProposta(null)}
          onEditar={perm.podeEditar && onAbrirOrcamento ? () => { setVendoProposta(null); onAbrirOrcamento(cliente, orc, "editar"); } : undefined} />
      )}
    </div>
  );
}

// ── Área do cliente: os serviços dele ──────────────────────────
// O cliente final vê os serviços fechados (orçamentos ganhos) e, dentro de
// cada um, a documentação: acompanha o checklist e anexa o que é dele.
function spServicosDoCliente(data, clienteId) {
  return ((data && data.orcamentosProjeto) || []).filter((o) => o && o.clienteId === clienteId && o.status === "ganho");
}
function ServicosDoClienteFinal({ cliente, data, isMobile }) {
  const servicos = spServicosDoCliente(data, cliente && cliente.id);
  const [aberto, setAberto] = useState(() => (servicos.length === 1 ? servicos[0].id : null));
  if (!servicos.length) return null;
  const orc = aberto ? servicos.find((o) => o.id === aberto) : null;
  const card = { background: "#fff", border: "1px solid rgba(38,36,33,0.12)", borderRadius: 14, padding: isMobile ? 14 : 16 };
  return (
    <div data-vk-cliente-servicos="1" style={{ display: "grid", gap: 12, marginBottom: 20 }}>
      {!orc && (
        <>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Seus serviços</div>
          {servicos.map((o) => {
            const p = typeof dcProgresso === "function" ? dcProgresso(o.documentacao) : { total: 0, feitos: 0 };
            return (
              <button key={o.id} type="button" data-vk-cliente-servico={o.id} onClick={() => setAberto(o.id)}
                style={{ ...card, textAlign: "left", cursor: "pointer", fontFamily: "inherit", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 14, fontWeight: 700, color: "#111827" }}>{spTituloDoServico(o)}</span>
                  <span style={{ display: "block", fontSize: 12, color: "#4b5563", marginTop: 2 }}>{p.total ? `Documentação: ${p.feitos} de ${p.total} concluídos` : "Documentação do serviço"}</span>
                </span>
                <span style={{ color: "#6b7280" }}>›</span>
              </button>
            );
          })}
        </>
      )}
      {orc && (
        <div data-vk-cliente-servico-aberto={orc.id} style={{ display: "grid", gap: 12 }}>
          {servicos.length > 1 && <button type="button" onClick={() => setAberto(null)} style={{ background: "none", border: "none", padding: 0, color: "#4b5563", cursor: "pointer", fontFamily: "inherit", fontSize: 13, justifySelf: "start" }}>← Seus serviços</button>}
          <div>
            <div style={{ fontSize: 11.5, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.4, fontWeight: 600 }}>Serviço</div>
            <div style={{ fontSize: isMobile ? 18 : 20, fontWeight: 800, color: "#111827" }}>{spTituloDoServico(orc)}</div>
          </div>
          {typeof DocumentacaoDoServico === "function" && <DocumentacaoDoServico orc={orc} modo="cliente" isMobile={isMobile} />}
        </div>
      )}
    </div>
  );
}
