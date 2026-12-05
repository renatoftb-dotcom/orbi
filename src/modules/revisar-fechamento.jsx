// ═══════════════════════════════════════════════════════════════
// REVISAR FECHAMENTO
// O cliente pede mais um serviço ou outra forma de pagar depois do Ganho:
// o orçamento continua ganho, e o fechamento é revisado aqui — serviços e
// valores, e as parcelas (à vista, parceladas ou por etapas, como "20% de
// entrada, 40% na conclusão da documentação, 40% na conclusão do serviço").
// O fechamento anterior fica no histórico (orc.fechamentosAnteriores), a
// parcela já recebida não muda, e o contrato fica marcado para gerar de novo.
// ═══════════════════════════════════════════════════════════════

// ── Revisar fechamento: parte pura ─────────────────────────────
const RF_TIPOS = [
  { id: "avista", rotulo: "À vista" },
  { id: "parcelado", rotulo: "Parcelado" },
  { id: "etapas", rotulo: "Por etapas" },
];
const RF_ETAPAS_PADRAO = [
  { nome: "Entrada", pct: 20, naConclusao: false },
  { nome: "Conclusão da documentação", pct: 40, naConclusao: true },
  { nome: "Conclusão do serviço", pct: 40, naConclusao: true },
];
const rfCent = (x) => Math.round((Number(x) || 0) * 100) / 100;
function rfLer(txt) {
  if (typeof txt === "number") return txt;
  let t = String(txt == null ? "" : txt).replace(/R\$|%|\s/g, "");
  if (!t) return 0;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
}
function rfSomaDias(iso, dias) {
  const d = new Date(String(iso).slice(0, 10) + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
function rfSomaMeses(iso, meses) {
  const [a, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + meses, 1, 12));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0, 12)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimo));
  return alvo.toISOString().slice(0, 10);
}
// A parcela já recebida não se mexe: tem lançamento no financeiro ligado a ela
function rfRecebida(orc, p, i, lancamentos) {
  if (p && p.recebida) return true;
  const n = Number(p && p.numero) || i + 1;
  return (lancamentos || []).some((l) => l && l.origem && l.origem.tipo === "projeto" && l.origem.parte === "recebido" && l.origem.orcId === (orc && orc.id) && Number(l.origem.parcela) === n);
}
// O que está fechado hoje, pronto para editar
function rfEstadoInicial(orc, lancamentos) {
  const f = (orc && orc.fechamento) || {};
  const servicos = typeof cpServicos === "function" ? cpServicos(orc) : [];
  const linhas = servicos.map((s, i) => ({ chave: `s${i}`, origem: s.tipo || "extra", id: s.id || "", descricao: s.descricao, valor: rfCent(s.valor) }));
  const total = rfCent(linhas.reduce((t, l) => t + l.valor, 0)) || rfCent(f.valorTotalFechado);
  const ps = ((f.condicao && f.condicao.parcelas) || []).filter((p) => p && Number(p.valor) > 0);
  const parcelas = ps.map((p, i) => ({ chave: `p${i}`, numero: Number(p.numero) || i + 1, nome: String(p.nome || "").trim() || `Parcela ${i + 1}`,
    pct: total > 0 ? Math.round(Number(p.valor) / total * 10000) / 100 : 0, valor: rfCent(p.valor), data: String(p.data || "").slice(0, 10),
    naConclusao: !p.data && !!p.quando, travada: rfRecebida(orc, p, i, lancamentos) }));
  const t = (f.condicao && f.condicao.tipo) || "";
  const tipo = t === "etapas" ? "etapas" : ps.length > 1 ? "parcelado" : "avista";
  return { linhas, parcelas, tipo };
}
// Valores a partir dos percentuais: a última parcela livre fecha os centavos
function rfRecalcular(parcelas, total) {
  const T = rfCent(total);
  const livres = parcelas.filter((p) => !p.travada);
  const fixo = rfCent(parcelas.filter((p) => p.travada).reduce((s, p) => s + p.valor, 0));
  const out = parcelas.map((p) => (p.travada ? { ...p, pct: T > 0 ? Math.round(p.valor / T * 10000) / 100 : 0 } : { ...p, valor: rfCent(T * (Number(p.pct) || 0) / 100) }));
  const somaPct = Math.round(out.reduce((s, p) => s + (Number(p.pct) || 0), 0) * 100) / 100;
  if (livres.length && Math.abs(somaPct - 100) < 0.011) {
    const ult = out.map((p) => !p.travada).lastIndexOf(true);
    const outros = rfCent(out.reduce((s, p, i) => (i === ult ? s : s + p.valor), 0));
    out[ult] = { ...out[ult], valor: rfCent(T - outros) };
  }
  void fixo;
  return out;
}
// Parcelas sugeridas pela forma de pagamento (as já recebidas ficam)
function rfPreset(tipo, total, parcelasAtuais, hojeISO, qtd) {
  const travadas = (parcelasAtuais || []).filter((p) => p.travada);
  const T = rfCent(total);
  const fixo = travadas.reduce((s, p) => s + p.valor, 0);
  const resto = T > 0 ? Math.max(0, (T - fixo) / T) : 1; // fração do total ainda a definir
  const hoje = String(hojeISO || new Date().toISOString()).slice(0, 10);
  let novas;
  if (tipo === "etapas") novas = RF_ETAPAS_PADRAO.map((e, i) => ({ nome: e.nome, pct: e.pct, data: e.naConclusao ? "" : rfSomaDias(hoje, 3), naConclusao: e.naConclusao }));
  else if (tipo === "parcelado") {
    const n = Math.max(2, Math.min(24, parseInt(qtd, 10) || 3));
    const base = Math.floor(10000 / n) / 100;
    novas = Array.from({ length: n }, (_, i) => ({ nome: `Parcela ${travadas.length + i + 1}`, pct: i === n - 1 ? Math.round((100 - base * (n - 1)) * 100) / 100 : base, data: rfSomaMeses(rfSomaDias(hoje, 3), i), naConclusao: false }));
  } else novas = [{ nome: "Pagamento único", pct: 100, data: rfSomaDias(hoje, 3), naConclusao: false }];
  const ajustadas = novas.map((p, i) => ({ ...p, chave: `n${Date.now().toString(36)}${i}`, pct: Math.round(p.pct * resto * 100) / 100, travada: false }));
  // os percentuais ajustados têm de fechar 100 com os das recebidas
  const out = rfRecalcular([...travadas, ...ajustadas], T);
  const soma = Math.round(out.reduce((s, p) => s + p.pct, 0) * 100) / 100;
  if (ajustadas.length && Math.abs(soma - 100) > 0 && Math.abs(soma - 100) < 0.05) {
    const i = out.length - 1;
    out[i] = { ...out[i], pct: Math.round((out[i].pct + 100 - soma) * 100) / 100 };
    return rfRecalcular(out, T);
  }
  return out;
}
function rfConferir(estado) {
  const e = estado || {};
  const linhas = (e.linhas || []).filter((l) => String(l.descricao || "").trim() || rfLer(l.valor));
  const total = rfCent(linhas.reduce((s, l) => s + rfLer(l.valor), 0));
  const erros = [];
  if (!linhas.length) erros.push("Inclua pelo menos um serviço.");
  if (linhas.some((l) => !String(l.descricao || "").trim())) erros.push("Dê nome a todos os serviços.");
  if (linhas.some((l) => !(rfLer(l.valor) > 0))) erros.push("Informe o valor de todos os serviços.");
  const ps = e.parcelas || [];
  if (!ps.length) erros.push("Inclua pelo menos uma parcela.");
  const somaPct = Math.round(ps.reduce((s, p) => s + (Number(p.pct) || 0), 0) * 100) / 100;
  const somaV = rfCent(ps.reduce((s, p) => s + (Number(p.valor) || 0), 0));
  if (ps.length && Math.abs(somaV - total) > 0.009) erros.push(`As parcelas somam ${somaPct.toLocaleString("pt-BR")}% (R$ ${somaV.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}); têm de fechar 100% do total.`);
  if (ps.some((p) => !String(p.nome || "").trim())) erros.push("Dê nome a todas as parcelas.");
  if (ps.some((p) => !p.travada && !p.naConclusao && !/^\d{4}-\d{2}-\d{2}$/.test(String(p.data || "")))) erros.push("Cada parcela precisa de data ou de \"na conclusão\".");
  return { total, erros };
}
// O orçamento com o fechamento revisado
function rfAplicar(orc, estado, opcoes) {
  const o = orc || {};
  const f = o.fechamento || {};
  const op = opcoes || {};
  const agora = op.agora || new Date().toISOString();
  const linhas = (estado.linhas || []).filter((l) => String(l.descricao || "").trim() && rfLer(l.valor) > 0);
  const total = rfCent(linhas.reduce((s, l) => s + rfLer(l.valor), 0));
  const somaDe = (origem) => rfCent(linhas.filter((l) => l.origem === origem).reduce((s, l) => s + rfLer(l.valor), 0));
  const extras = linhas.filter((l) => !["arq", "eng", "marc"].includes(l.origem))
    .map((l, i) => ({ id: l.id || `srv${Date.now().toString(36)}${i}`, descricao: String(l.descricao).trim(), valor: rfCent(rfLer(l.valor)) }));
  // números das parcelas: as recebidas mantêm o seu (o financeiro liga por ele)
  const usados = new Set((estado.parcelas || []).filter((p) => p.travada).map((p) => p.numero));
  let prox = 1;
  const parcelas = (estado.parcelas || []).map((p) => {
    let numero = p.travada ? p.numero : 0;
    if (!numero) { while (usados.has(prox)) prox++; numero = prox; usados.add(prox); }
    const nm = String(p.nome || "").trim();
    const quando = !p.data && p.naConclusao ? (!nm || /^(entrada|sinal)\b/i.test(nm) ? "na assinatura do contrato" : `na ${nm.charAt(0).toLowerCase()}${nm.slice(1)}`) : "";
    return { numero, nome: String(p.nome || "").trim(), pct: Number(p.pct) || 0, valor: rfCent(p.valor), data: p.naConclusao ? "" : String(p.data || "").slice(0, 10),
      ...(quando ? { quando } : {}), ...(p.travada ? { recebida: true } : {}) };
  });
  const tipo = estado.tipo || "avista";
  const label = tipo === "etapas" ? "Por etapas" : tipo === "parcelado" ? `Parcelado ${parcelas.length}x` : "À vista";
  const mesmoTotal = Math.abs(total - (Number(f.valorTotalFechado) || 0)) < 0.009;
  const novoF = { ...f,
    valorArqFechado: somaDe("arq"), valorEngFechado: somaDe("eng"), valorMarcFechado: somaDe("marc"),
    servicosAdicionais: extras, valorTotalFechado: total, descontoRs: mesmoTotal ? (Number(f.descontoRs) || 0) : 0,
    condicao: { ...(f.condicao || {}), tipo, label, parcelas },
    revisadoEm: agora, revisao: (Number(f.revisao) || 0) + 1, ...(String(op.motivo || "").trim() ? { motivoRevisao: String(op.motivo).trim() } : {}) };
  const anteriores = [...(o.fechamentosAnteriores || []), { ...f, substituidoEm: agora }];
  const contrato = o.contrato && o.contrato.geradoEm ? { ...o.contrato, desatualizado: true } : o.contrato;
  return { ...o, fechamento: novoF, fechamentosAnteriores: anteriores, ...(contrato ? { contrato } : {}) };
}
// ── Revisar fechamento: fim da parte pura ──────────────────────

function ModalRevisarFechamento({ orc, data, isMobile, onClose, onSalvar }) {
  const lancs = (data && data.lancamentos) || [];
  const [estado, setEstado] = useState(() => rfEstadoInicial(orc, lancs));
  const [textos, setTextos] = useState({}); // o que está sendo digitado nos valores/percentuais
  const [qtd, setQtd] = useState("3");
  const [motivo, setMotivo] = useState("");
  const [gravando, setGravando] = useState(false);
  const conf = rfConferir(estado);
  const total = conf.total;
  const moeda = (v) => "R$ " + (Number(v) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const azul = typeof AZUL_VK !== "undefined" ? AZUL_VK : "#0474f4";
  const inp = { height: 34, border: "1px solid rgba(38,36,33,0.18)", borderRadius: 8, padding: "0 10px", fontSize: 13, fontFamily: "inherit", minWidth: 0, boxSizing: "border-box", background: "#fff", width: "100%" };
  const btn = { background: "#fff", color: "#111827", border: "1px solid rgba(38,36,33,0.18)", borderRadius: 8, height: 34, padding: "0 14px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" };
  const btnLink = { background: "none", border: "none", padding: "2px 0", color: azul, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" };
  const rot = { fontSize: 11.5, color: "#4b5563", fontWeight: 600 };

  // mudar serviços muda o total: as parcelas seguem pelos percentuais
  const mudaLinhas = (fn) => setEstado((e) => { const linhas = fn(e.linhas); const t = rfConferir({ ...e, linhas }).total; return { ...e, linhas, parcelas: rfRecalcular(e.parcelas, t) }; });
  const mudaParcela = (chave, x) => setEstado((e) => ({ ...e, parcelas: rfRecalcular(e.parcelas.map((p) => (p.chave === chave ? { ...p, ...x } : p)), total) }));
  const escolherTipo = (tipo) => setEstado((e) => ({ ...e, tipo, parcelas: rfPreset(tipo, total, e.parcelas, undefined, qtd) }));
  const texto = (k, v, casas) => (textos[k] !== undefined ? textos[k] : (Number(v) || 0).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }));
  const salvar = async () => {
    if (conf.erros.length) return;
    setGravando(true);
    try { await onSalvar(rfAplicar(orc, estado, { motivo })); } finally { setGravando(false); }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Revisar fechamento" data-vk-revisar-fechamento="1"
      style={{ position: "fixed", inset: 0, zIndex: 1300, background: "rgba(17,24,39,0.45)", display: "flex", alignItems: isMobile ? "flex-end" : "center", justifyContent: "center", padding: isMobile ? 0 : 16 }}>
      <div style={{ background: "#fff", borderRadius: isMobile ? "14px 14px 0 0" : 14, width: "100%", maxWidth: 740, maxHeight: isMobile ? "92vh" : "90vh", overflowY: "auto", boxSizing: "border-box",
        padding: isMobile ? 14 : 20, boxShadow: "0 18px 40px rgba(0,0,0,0.18)", display: "grid", gap: 16 }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>Revisar fechamento · {orc.id}</div>
          <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 4 }}>O orçamento continua ganho. O fechamento atual vai para o histórico e o contrato fica para gerar de novo.</div>
        </div>

        <div data-vk-rf-servicos="1" style={{ display: "grid", gap: 8 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827" }}>Serviços</div>
          {estado.linhas.map((l) => (
            <div key={l.chave} data-vk-rf-servico={l.chave} style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 110px 28px" : "1fr 150px 28px", gap: 8, alignItems: "center" }}>
              <input style={inp} value={l.descricao} placeholder="Digite o nome do serviço" onChange={(ev) => mudaLinhas((ls) => ls.map((x) => (x.chave === l.chave ? { ...x, descricao: ev.target.value } : x)))} />
              <input style={{ ...inp, textAlign: "right" }} inputMode="decimal" value={texto("s:" + l.chave, l.valor, 2)} placeholder="Digite o valor"
                onFocus={() => setTextos((t) => ({ ...t, ["s:" + l.chave]: l.valor ? String(l.valor).replace(".", ",") : "" }))}
                onChange={(ev) => { const v = ev.target.value; setTextos((t) => ({ ...t, ["s:" + l.chave]: v })); mudaLinhas((ls) => ls.map((x) => (x.chave === l.chave ? { ...x, valor: rfCent(rfLer(v)) } : x))); }}
                onBlur={() => setTextos((t) => { const n = { ...t }; delete n["s:" + l.chave]; return n; })} />
              <button type="button" aria-label={"Tirar " + (l.descricao || "serviço")} onClick={() => mudaLinhas((ls) => ls.filter((x) => x.chave !== l.chave))}
                style={{ border: "none", background: "none", color: "#9ca3af", cursor: "pointer", fontSize: 18, padding: 0 }}>×</button>
            </div>
          ))}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <button type="button" data-vk-rf-add-servico="1" style={btnLink}
              onClick={() => mudaLinhas((ls) => [...ls, { chave: "x" + Date.now().toString(36), origem: "extra", id: "", descricao: "", valor: 0 }])}>+ Serviço</button>
            <div data-vk-rf-total="1" style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Total {moeda(total)}</div>
          </div>
        </div>

        <div data-vk-rf-pagamento="1" style={{ display: "grid", gap: 10 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827" }}>Pagamento</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            {RF_TIPOS.map((t) => (
              <button key={t.id} type="button" data-vk-rf-tipo={t.id} onClick={() => escolherTipo(t.id)}
                style={{ ...btn, height: 32, background: estado.tipo === t.id ? "#111827" : "#fff", color: estado.tipo === t.id ? "#fff" : "#111827", border: estado.tipo === t.id ? "1px solid #111827" : btn.border }}>{t.rotulo}</button>
            ))}
            {estado.tipo === "parcelado" && (
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "#4b5563" }}>
                em <input style={{ ...inp, width: 54 }} inputMode="numeric" value={qtd} onChange={(ev) => { const v = ev.target.value.replace(/\D/g, "").slice(0, 2); setQtd(v); if (Number(v) >= 2) setEstado((e) => ({ ...e, parcelas: rfPreset("parcelado", total, e.parcelas, undefined, v) })); }} /> vezes
              </label>
            )}
          </div>
          {!isMobile && estado.parcelas.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 64px 110px 220px 28px", gap: 8, ...rot }}>
              <span>Referente a</span><span style={{ textAlign: "right" }}>%</span><span style={{ textAlign: "right" }}>Valor</span><span>Vencimento</span><span />
            </div>
          )}
          {estado.parcelas.map((p, i) => (
            <div key={p.chave} data-vk-rf-parcela={i + 1} style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 64px 28px" : "1fr 64px 110px 220px 28px", gap: 8, alignItems: "center",
              borderTop: isMobile ? "1px solid #f1f2f4" : "none", paddingTop: isMobile ? 8 : 0 }}>
              <input style={inp} value={p.nome} disabled={p.travada} placeholder="Digite a que se refere" onChange={(ev) => mudaParcela(p.chave, { nome: ev.target.value })} />
              <input style={{ ...inp, textAlign: "right" }} inputMode="decimal" disabled={p.travada} value={texto("p:" + p.chave, p.pct, 0).replace(/,00$/, "")}
                onFocus={() => setTextos((t) => ({ ...t, ["p:" + p.chave]: String(p.pct).replace(".", ",") }))}
                onChange={(ev) => { const v = ev.target.value; setTextos((t) => ({ ...t, ["p:" + p.chave]: v })); mudaParcela(p.chave, { pct: rfLer(v) }); }}
                onBlur={() => setTextos((t) => { const n = { ...t }; delete n["p:" + p.chave]; return n; })} />
              {!isMobile && <span style={{ textAlign: "right", fontSize: 13, fontWeight: 600, color: "#111827" }}>{moeda(p.valor)}</span>}
              {!isMobile && vencimento(p)}
              <button type="button" aria-label={"Tirar " + p.nome} disabled={p.travada} onClick={() => setEstado((e) => ({ ...e, parcelas: rfRecalcular(e.parcelas.filter((x) => x.chave !== p.chave), total) }))}
                style={{ border: "none", background: "none", color: p.travada ? "transparent" : "#9ca3af", cursor: p.travada ? "default" : "pointer", fontSize: 18, padding: 0 }}>×</button>
              {isMobile && (
                <div style={{ gridColumn: "1 / -1", display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
                  {vencimento(p)}
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{moeda(p.valor)}</span>
                </div>
              )}
            </div>
          ))}
          <button type="button" data-vk-rf-add-parcela="1" style={{ ...btnLink, justifySelf: "start" }}
            onClick={() => setEstado((e) => ({ ...e, parcelas: rfRecalcular([...e.parcelas, { chave: "n" + Date.now().toString(36), nome: e.tipo === "etapas" ? "" : `Parcela ${e.parcelas.length + 1}`, pct: 0, valor: 0, data: "", naConclusao: e.tipo === "etapas", travada: false }], total) }))}>
            + Parcela</button>
        </div>

        <label style={{ display: "grid", gap: 4 }}>
          <span style={rot}>Motivo da revisão (opcional)</span>
          <input style={inp} value={motivo} placeholder="Digite o motivo" onChange={(ev) => setMotivo(ev.target.value)} data-vk-rf-motivo="1" />
        </label>

        {conf.erros.length > 0 && <div data-vk-rf-erros="1" style={{ fontSize: 12.5, color: "#b45309", lineHeight: 1.5 }}>{conf.erros.map((t, i) => <div key={i}>{t}</div>)}</div>}

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
          <button type="button" data-vk-rf-cancelar="1" style={btn} onClick={onClose}>Cancelar</button>
          <button type="button" data-vk-rf-salvar="1" disabled={!!conf.erros.length || gravando} onClick={salvar}
            style={{ ...btn, background: conf.erros.length ? "#93c5fd" : azul, color: "#fff", border: "1px solid transparent" }}>{gravando ? "Gravando…" : "Salvar revisão"}</button>
        </div>
      </div>
    </div>
  );

  // vencimento: data ou "na conclusão" (etapa que ainda não tem data)
  function vencimento(p) {
    if (p.travada) return <span style={{ fontSize: 12, fontWeight: 600, color: "#047857" }}>recebida</span>;
    return (
      <div style={{ display: "flex", gap: 6, alignItems: "center", minWidth: 0 }}>
        {p.naConclusao
          ? <span style={{ fontSize: 12.5, color: "#111827" }}>na conclusão</span>
          : <input type="date" style={{ ...inp, width: isMobile ? 150 : 140, flexShrink: 0, height: 32 }} value={p.data || ""} onChange={(ev) => mudaParcela(p.chave, { data: ev.target.value })} />}
        <button type="button" title={p.naConclusao ? "Pôr uma data" : "Vence na conclusão da etapa"} data-vk-rf-quando={p.chave}
          onClick={() => mudaParcela(p.chave, { naConclusao: !p.naConclusao, data: p.naConclusao ? "" : "" })}
          style={{ ...btnLink, fontSize: 11.5, whiteSpace: "nowrap" }}>{p.naConclusao ? "pôr data" : "na conclusão"}</button>
      </div>
    );
  }
}
