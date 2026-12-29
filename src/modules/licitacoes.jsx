// ═══════════════════════════════════════════════════════════════
// LICITAÇÕES — radar das licitações abertas no Brasil (só Padovan)
// ═══════════════════════════════════════════════════════════════
// A busca roda no servidor de madrugada (vicke-backend/jobs/
// licitacoes-coletor.js), na fonte oficial (PNCP). Aqui só se consulta:
// duas abas, Projetos e Obras, com os filtros resolvidos no servidor, 30
// por vez. As rotas /api/licitacoes/* só respondem para a empresa liberada.

const LIC_AZUL = "#0474f4";
const LIC_BORDA = "1px solid rgba(38,36,33,0.14)";
const LIC_AREAS = [
  { k: "projetos", rot: "Projetos", tipos: [{ k: "arquitetura", rot: "Arquitetura e edificações" }, { k: "engenharia", rot: "Infraestrutura e outros" }] },
  { k: "obras", rot: "Obras", tipos: [{ k: "execucao", rot: "Só execução" }, { k: "obra", rot: "Com projeto incluso" }] },
];

const licInstante = (s) => (s ? Date.parse(/(Z|[+-]\d\d:\d\d)$/.test(s) ? s : s + "-03:00") : NaN);
const licData = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}${s.length > 10 ? ` às ${s.slice(11, 16)}` : ""}` : "");
const licValor = (v) => (v > 1 ? "R$ " + Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "Valor não informado");
const licNum = (n) => Number(n || 0).toLocaleString("pt-BR");
// o endereço vem do sistema do órgão: só abre http(s)
function licLink(u) {
  const s = String(u || "").trim();
  if (/^https?:\/\//i.test(s)) return s;
  return /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(s) ? "https://" + s : "";
}
function licFaltam(fecha) {
  const ms = licInstante(fecha) - Date.now();
  if (!(ms >= 0)) return "";
  const d = Math.floor(ms / 864e5);
  return d < 1 ? "Menos de 1 dia" : `${d === 1 ? "Falta" : "Faltam"} ${d} ${d === 1 ? "dia" : "dias"}`;
}

const LIC_SITUACAO = {
  participar: "Participar", falta_pouco: "Falta pouco", nao: "Não participar",
  boa: "Boa para começar", avaliar: "Avaliar", dificil: "Difícil agora",
};
const LIC_EXIG = { falta: "Falta", falta_rapido: "Providenciar", conferir: "Conferir", fazer: "Preencher", tem: "Vocês têm" };
const LIC_ETAPA = { fila: "Na fila", ligando: "Baixando o edital", lendo: "Lendo o edital", conferindo: "Conferindo", reconectando: "Reconectando", sem_sinal: "Sem sinal, tentando" };

// ── O resultado da leitura do edital ──────────────────────────
function LicitacaoAnalise({ a, isMobile }) {
  const [tudo, setTudo] = useState(false);
  const tit = { fontSize: 13, fontWeight: 700, color: "#111827", margin: "16px 0 6px" };
  const p = { fontSize: 13, color: "#111827", lineHeight: 1.5, margin: 0, overflowWrap: "anywhere" };
  const pend = a.exigencias.filter((e) => e.situacao !== "tem");
  const lista = tudo ? a.exigencias : pend;
  const bloco = (t, l) => (l && l.length ? <><div style={tit}>{t}</div><ul style={{ margin: 0, paddingLeft: 18 }}>{l.map((x, n) => <li key={n} style={{ ...p, marginBottom: 3 }}>{x}</li>)}</ul></> : null);
  const dado = (t, v) => (v ? <div style={{ ...p, marginBottom: 3 }}><span style={{ color: "#4b5563" }}>{t}: </span>{v}</div> : null);
  return (
    <div data-lic-analise="1" style={{ borderTop: LIC_BORDA, marginTop: 14, paddingTop: 14 }}>
      <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>{LIC_SITUACAO[a.veredito]}</div>
      <p style={{ ...p, color: "#4b5563", marginTop: 2 }}>{a.motivo}</p>
      {a.desatualizada && <p style={{ ...p, color: LIC_AZUL, marginTop: 6 }}>A documentação mudou depois desta leitura. Leia de novo para comparar os atestados e a equipe.</p>}
      <p style={{ ...p, marginTop: 10 }}>{a.resumo}</p>
      <div style={{ marginTop: 10 }}>
        {dado("Julgamento", a.criterio)}{dado("Enviar em", a.ondeEnviar)}{dado("Propostas até", a.prazoPropostas)}{dado("Execução", a.prazoExecucao)}{dado("Pagamento", a.pagamento)}
      </div>
      <div style={tit}>{tudo ? `Exigências (${a.exigencias.length})` : pend.length ? `O que falta ou precisa conferir (${pend.length})` : "Exigências"}</div>
      <div>
        {lista.map((e, n) => (
          <div key={n} style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "110px minmax(0, 1fr)", columnGap: 14, padding: "8px 0", borderTop: n ? "1px solid rgba(38,36,33,0.08)" : "none" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: e.situacao === "falta" ? "#111827" : e.situacao === "tem" ? "#4b5563" : LIC_AZUL, lineHeight: 1.6 }}>{LIC_EXIG[e.situacao]}</div>
            <div>
              <p style={p}>{e.d}{!e.impede && <span style={{ color: "#4b5563" }}> (não impede de participar)</span>}</p>
              {(e.porque || e.pagina > 0) && <p style={{ ...p, fontSize: 12, color: "#4b5563" }}>{[e.porque, e.pagina > 0 ? `${e.documento}, p. ${e.pagina}` : ""].filter(Boolean).join(" · ")}</p>}
            </div>
          </div>
        ))}
      </div>
      {pend.length < a.exigencias.length && <button onClick={() => setTudo(!tudo)} style={{ background: "none", border: "none", padding: isMobile ? "10px 0" : "6px 0", color: LIC_AZUL, fontWeight: 600, fontSize: 13, fontFamily: "inherit", cursor: "pointer" }}>{tudo ? "Mostrar só o que falta" : `Ver todas as ${a.exigencias.length} exigências`}</button>}
      {bloco("O que entregar", a.entregas)}
      {bloco("Pontuação técnica", a.pontuacao)}
      {bloco("Atenção", a.riscos)}
      {bloco("Não encontrado nos arquivos", [...(a.naoEncontrado || []), ...(a.naoLidos || []).map((x) => `Arquivo não lido: ${x}`)])}
      <p style={{ ...p, fontSize: 12, color: "#4b5563", marginTop: 14 }}>Lido por IA em {licData(a.em ? new Date(Date.parse(a.em) - 3 * 3600e3).toISOString().slice(0, 16) : "")}. Confira no edital antes de decidir.</p>
    </div>
  );
}

function LicitacaoCartao({ i, isMobile, podeAnalisar, aoAnalisar }) {
  const [analise, setAnalise] = useState(null);
  const [verAnalise, setVerAnalise] = useState(false);
  const [lendo, setLendo] = useState(null);
  const [erro, setErro] = useState("");
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  async function abrir() {
    if (verAnalise) { setVerAnalise(false); return; }
    setErro("");
    try { const a = await api.licitacoes.analise(i.id); if (vivo.current) { setAnalise(a); setVerAnalise(!!a); } }
    catch (e) { if (vivo.current) setErro(e.message || "Não foi possível abrir a análise"); }
  }
  async function analisar() {
    setErro(""); setLendo({ etapa: "ligando" });
    try {
      await api.licitacoes.analisar(i.id, (p) => { if (vivo.current) setLendo(p); });
      const a = await api.licitacoes.analise(i.id);
      if (vivo.current) { setAnalise(a); setVerAnalise(!!a); }
      if (a && aoAnalisar) aoAnalisar(i.id, { veredito: a.veredito, motivo: a.motivo });
    } catch (e) { if (vivo.current) setErro(e.message || "Não foi possível ler o edital"); }
    finally { if (vivo.current) setLendo(null); }
  }
  const sit = i.analise ? i.analise.veredito : i.triagem ? i.triagem.nivel : "";
  const porques = i.analise ? [i.analise.motivo] : i.triagem ? [...i.triagem.contra, ...i.triagem.pro] : [];
  const [aberta, setAberta] = useState(false);
  const longa = i.objeto.length > 200;
  const perto = licInstante(i.fecha) - Date.now() < 5 * 864e5;
  const link = { color: LIC_AZUL, fontSize: 13, fontWeight: 600, textDecoration: "none", padding: isMobile ? "8px 0" : 0 };
  const proposta = licLink(i.sistema);
  return (
    <div data-lic-item="1" style={{ background: "#fff", border: LIC_BORDA, borderRadius: 16, padding: "14px 16px" }}>
     <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", gap: isMobile ? 10 : 24 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: "#111827", lineHeight: 1.45, overflowWrap: "anywhere",
          ...(aberta || !longa ? {} : { display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }) }}>
          {i.nova && <span style={{ color: LIC_AZUL, border: `1px solid ${LIC_AZUL}`, borderRadius: 6, fontSize: 11, padding: "1px 6px", marginRight: 7 }}>Nova</span>}
          {i.objeto}
        </div>
        <div style={{ fontSize: 12, color: "#4b5563", marginTop: 5, overflowWrap: "anywhere" }}>
          {[i.orgao, i.cidade + (i.uf ? "/" + i.uf : ""), i.modalidade + (i.numero ? " nº " + i.numero : "")].filter(Boolean).join(" · ")}
        </div>
        {sit && <div data-lic-situacao={sit} style={{ fontSize: 13, color: "#4b5563", marginTop: 8, lineHeight: 1.45 }}>
          <b style={{ color: sit === "participar" || sit === "boa" || sit === "falta_pouco" ? LIC_AZUL : "#111827" }}>{LIC_SITUACAO[sit]}{i.analise ? "" : " (sem ler o edital)"}</b>{porques.length ? ". " + porques.join(". ").replace(/\.+$/, "") + "." : ""}
        </div>}
        <div style={{ display: "flex", flexWrap: "wrap", columnGap: 18, rowGap: 4, marginTop: 8, alignItems: "center" }}>
          {i.triagem && i.analise && <button onClick={abrir} style={{ ...link, background: "none", border: "none", cursor: "pointer", fontFamily: "inherit" }}>{verAnalise ? "Fechar análise" : "Ver análise"}</button>}
          {i.triagem && podeAnalisar && !lendo && <button onClick={analisar} style={{ ...link, background: "none", border: "none", cursor: "pointer", fontFamily: "inherit" }}>{i.analise ? "Ler de novo" : "Analisar edital"}</button>}
          {lendo && <span role="status" style={{ fontSize: 13, color: "#4b5563" }}>{LIC_ETAPA[lendo.etapa] || "Lendo o edital"}… {lendo.decorridoMs > 1000 ? `${Math.round(lendo.decorridoMs / 1000)} s` : ""}</span>}
          <a href={licLink(i.link)} target="_blank" rel="noopener noreferrer" style={link}>Ver edital</a>
          {proposta && <a href={proposta} target="_blank" rel="noopener noreferrer" style={link}>Enviar proposta</a>}
          {(i.tambem || []).map((u, n) => <a key={u} href={licLink(u)} target="_blank" rel="noopener noreferrer" style={link}>{i.tambem.length > 1 ? `Outra publicação ${n + 1}` : "Outra publicação"}</a>)}
          {longa && <button onClick={() => setAberta(!aberta)} style={{ ...link, background: "none", border: "none", padding: isMobile ? "8px 0" : 0, cursor: "pointer", fontFamily: "inherit" }}>{aberta ? "Recolher" : "Ler tudo"}</button>}
        </div>
      </div>
      <div style={{ width: isMobile ? "auto" : 190, flexShrink: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>{licValor(i.valor)}</div>
        <div style={{ fontSize: 12, color: "#111827", marginTop: 4 }}>{i.fecha ? "Propostas até " + licData(i.fecha) : "Prazo não informado"}</div>
        <div style={{ fontSize: 12, marginTop: 2, color: perto ? LIC_AZUL : "#4b5563", fontWeight: perto ? 700 : 400 }}>{licFaltam(i.fecha)}</div>
      </div>
     </div>
      {erro && <div role="alert" style={{ fontSize: 13, color: "#dc2626", marginTop: 10 }}>{erro}</div>}
      {verAnalise && analise && <LicitacaoAnalise a={analise} isMobile={isMobile} />}
    </div>
  );
}

// ── Documentação do escritório ────────────────────────────────
// O que vocês têm pronto. É com isto que cada edital é comparado.
const LIC_TIPO_AT = { residencial: "Residencial", comercial: "Comercial", industrial: "Industrial", educacao: "Educação", saude: "Saúde", publico: "Prédio público", restauro: "Restauro", urbanismo: "Urbanismo", outro: "Outro" };
const LIC_PARC = { estrutural: "Estrutural", eletrico: "Elétrico", hidrossanitario: "Hidrossanitário", incendio: "Incêndio", climatizacao: "Climatização", orcamento: "Orçamento", topografia: "Topografia" };
const licLerNum = (s) => { const n = Number(String(s || "").replace(/[^\d,]/g, "").replace(",", ".")); return Number.isFinite(n) ? n : 0; };
// número em pt-BR: livre enquanto digita, formatado ao sair
function LicNumero({ valor, casas, aoMudar, ...resto }) {
  const f = (v) => (v ? Number(v).toLocaleString("pt-BR", { minimumFractionDigits: casas || 0, maximumFractionDigits: casas || 0 }) : "");
  const [t, setT] = useState(f(valor));
  const foco = useRef(false);
  useEffect(() => { if (!foco.current) setT(f(valor)); }, [valor]);
  return <input {...resto} inputMode="decimal" value={t} onFocus={() => { foco.current = true; }} onChange={(e) => { setT(e.target.value); aoMudar(licLerNum(e.target.value)); }} onBlur={() => { foco.current = false; setT(f(licLerNum(t))); }} />;
}
function LicitacoesDocumentos({ isMobile, podeEditar }) {
  const [p, setP] = useState(null);
  const [docs, setDocs] = useState([]);
  const [estado, setEstado] = useState("");
  const espera = useRef(null), pendente = useRef(null);
  useEffect(() => {
    let vivo = true;
    api.licitacoes.perfil().then((r) => { if (vivo) { setP(r.perfil); setDocs(r.docs); } }).catch((e) => { if (vivo) setEstado(e.message || "Não foi possível carregar"); });
    return () => { vivo = false; if (pendente.current) enviar(); };
  }, []);
  async function enviar() {
    clearTimeout(espera.current);
    const x = pendente.current; pendente.current = null;
    if (!x) return;
    try { await api.licitacoes.salvarPerfil(x); if (!pendente.current) setEstado("Salvo"); }
    catch (e) { if (!pendente.current) pendente.current = x; setEstado("Não salvou: " + (e.message || "tente de novo")); }
  }
  function mudar(novo) {
    setP(novo); pendente.current = novo; setEstado("Salvando…");
    clearTimeout(espera.current); espera.current = setTimeout(enviar, 900);
  }
  if (!p) return <div style={{ fontSize: 13, color: "#4b5563" }}>{estado || "Carregando…"}</div>;
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), em30 = new Date(Date.now() + 27 * 864e5).toISOString().slice(0, 10);
  const campo = { fontFamily: "inherit", fontSize: isMobile ? 16 : 13, height: isMobile ? 44 : 36, padding: "0 10px", border: LIC_BORDA, borderRadius: 12, background: "#fff", color: "#111827", boxSizing: "border-box", width: "100%", minWidth: 0 };
  const cartao = { background: "#fff", border: LIC_BORDA, borderRadius: 16, padding: "14px 16px", marginBottom: 14 };
  const h = { fontSize: 15, fontWeight: 700, margin: 0 }, sub = { fontSize: 13, color: "#4b5563", margin: "2px 0 12px", lineHeight: 1.45 };
  const rot = { display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 };
  const check = { width: 18, height: 18, minHeight: 0, margin: 0, accentColor: LIC_AZUL, flexShrink: 0 };
  const btn = { fontFamily: "inherit", fontSize: 13, fontWeight: 600, height: isMobile ? 44 : 36, padding: "0 14px", border: LIC_BORDA, borderRadius: 12, background: "#fff", color: "#111827", cursor: "pointer" };
  const doc = (k, x) => mudar({ ...p, docs: { ...p.docs, [k]: { ...p.docs[k], ...x } } });
  const at = (id, x) => mudar({ ...p, atestados: p.atestados.map((a) => (a.id === id ? { ...a, ...x } : a)) });
  const regra = (x) => mudar({ ...p, regras: { ...p.regras, ...x } });
  const prontos = docs.filter((d) => p.docs[d.k].tem && !(p.docs[d.k].validade && p.docs[d.k].validade < hoje)).length;
  return (
    <fieldset disabled={!podeEditar} style={{ border: "none", margin: 0, padding: 0, minWidth: 0 }} data-lic-docs="1">
      <div role="status" style={{ fontSize: 12, color: /^Não/.test(estado) ? "#dc2626" : "#4b5563", minHeight: 18, marginBottom: 8 }}>{estado}{/^Não salvou/.test(estado) && <button onClick={enviar} style={{ background: "none", border: "none", color: LIC_AZUL, fontWeight: 600, fontFamily: "inherit", fontSize: 12, cursor: "pointer" }}>Tentar de novo</button>}</div>
      <section style={cartao}>
        <h3 style={h}>Documentos ({prontos} de {docs.length} prontos)</h3>
        <p style={sub}>Marque o que já têm. A validade avisa quando renovar.</p>
        {docs.map((d, n) => {
          const x = p.docs[d.k], venc = x.tem && x.validade ? (x.validade < hoje ? "Vencido" : x.validade <= em30 ? "Vence em breve" : "") : "";
          return (
            <div key={d.k} style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "minmax(0, 1fr) 110px 160px", columnGap: 12, rowGap: 6, alignItems: "center", padding: "7px 0", borderTop: n ? "1px solid rgba(38,36,33,0.08)" : "none", minHeight: isMobile ? 44 : 36 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, cursor: "pointer", minHeight: isMobile ? 36 : 0 }}><input type="checkbox" style={check} checked={x.tem} onChange={(e) => doc(d.k, { tem: e.target.checked })} />{d.rot}</label>
              {(!isMobile || venc) && <span style={{ fontSize: 12, fontWeight: 700, color: venc === "Vencido" ? "#dc2626" : LIC_AZUL }}>{venc}</span>}
              {d.vence && x.tem ? <input type="date" aria-label={`Validade: ${d.rot}`} value={x.validade} onChange={(e) => doc(d.k, { validade: e.target.value })} style={campo} /> : !isMobile && <span />}
            </div>
          );
        })}
      </section>
      <section style={cartao}>
        <h3 style={h}>Atestados de projetos</h3>
        <p style={sub}>Liste os projetos concluídos. Só contam na análise depois de assinados pelo cliente. Com a CAT-A do CAU, valem mais.</p>
        {p.atestados.map((a) => (
          <div key={a.id} data-lic-atestado="1" style={{ borderTop: "1px solid rgba(38,36,33,0.08)", padding: "12px 0", display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "2fr 1.5fr 1fr 1fr 90px 80px 1.2fr auto", gap: 10, alignItems: "end" }}>
            <label style={{ gridColumn: isMobile ? "1 / -1" : "auto" }}><span style={rot}>Projeto</span><input style={campo} placeholder="Digite o nome do projeto" value={a.titulo} onChange={(e) => at(a.id, { titulo: e.target.value })} /></label>
            <label style={{ gridColumn: isMobile ? "1 / -1" : "auto" }}><span style={rot}>Cliente</span><input style={campo} placeholder="Digite o nome do cliente" value={a.cliente} onChange={(e) => at(a.id, { cliente: e.target.value })} /></label>
            <label><span style={rot}>Cliente é</span><select style={campo} value={a.de} onChange={(e) => at(a.id, { de: e.target.value })}><option value="empresa">Empresa</option><option value="orgao">Órgão público</option><option value="pessoa">Pessoa física</option></select></label>
            <label><span style={rot}>Tipo</span><select style={campo} value={a.tipo} onChange={(e) => at(a.id, { tipo: e.target.value })}>{Object.entries(LIC_TIPO_AT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label><span style={rot}>Área (m²)</span><LicNumero style={campo} valor={a.m2} aoMudar={(v) => at(a.id, { m2: v })} /></label>
            <label><span style={rot}>Ano</span><input style={campo} inputMode="numeric" maxLength={4} value={a.ano || ""} onChange={(e) => at(a.id, { ano: e.target.value.replace(/\D/g, "") })} /></label>
            <label><span style={rot}>Situação</span><select style={campo} value={a.situacao} onChange={(e) => at(a.id, { situacao: e.target.value })}><option value="pedir">A pedir</option><option value="assinado">Assinado</option><option value="cat">Com CAT-A</option></select></label>
            <button style={btn} onClick={async () => { if (await dialogo.confirmar({ titulo: "Remover atestado?", mensagem: a.titulo || "Atestado sem nome", confirmar: "Remover", destrutivo: true })) mudar({ ...p, atestados: p.atestados.filter((x) => x.id !== a.id) }); }}>Remover</button>
          </div>
        ))}
        <button style={{ ...btn, marginTop: 6 }} onClick={() => setP({ ...p, atestados: [...p.atestados, { id: "at" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), titulo: "", cliente: "", de: "empresa", tipo: "comercial", m2: 0, ano: "", situacao: "pedir" }] })}>+ Atestado</button>
      </section>
      <section style={cartao}>
        <h3 style={h}>Parceiros para os complementares</h3>
        <p style={sub}>Marque os que já têm profissional certo para assinar.</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 22px" }}>
          {Object.entries(LIC_PARC).map(([k, v]) => <label key={k} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, minHeight: isMobile ? 36 : 0, cursor: "pointer" }}><input type="checkbox" style={check} checked={!!p.parceiros[k]} onChange={(e) => mudar({ ...p, parceiros: { ...p.parceiros, [k]: e.target.checked } })} />{v}</label>)}
        </div>
      </section>
      <section style={cartao}>
        <h3 style={h}>Regras</h3>
        <p style={sub}>Valor em branco quer dizer sem limite. Não vale para credenciamento, em que o valor é dividido entre todos.</p>
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, minmax(0, 220px))", gap: 12 }}>
          <label><span style={rot}>Valor mínimo (R$)</span><LicNumero casas={2} style={campo} valor={p.regras.valorMin} aoMudar={(v) => regra({ valorMin: v })} /></label>
          <label><span style={rot}>Valor máximo (R$)</span><LicNumero casas={2} style={campo} valor={p.regras.valorMax} aoMudar={(v) => regra({ valorMax: v })} /></label>
          <label><span style={rot}>Editais lidos sozinho por dia</span><select style={campo} value={p.regras.porDia} onChange={(e) => regra({ porDia: Number(e.target.value) })}>{[0, 3, 5, 10, 20].map((n) => <option key={n} value={n}>{n || "Nenhum"}</option>)}</select></label>
        </div>
      </section>
    </fieldset>
  );
}

function LicitacoesRadar({ usuario }) {
  const [isMobile, setIsMobile] = useState(() => { try { return window.innerWidth < 768; } catch { return false; } });
  useEffect(() => {
    const f = () => { try { setIsMobile(window.innerWidth < 768); } catch {} };
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);

  const [area, setArea] = useState("projetos");
  const [tipo, setTipo] = useState("arquitetura");
  const [texto, setTexto] = useState("");
  const [busca, setBusca] = useState("");
  const [uf, setUf] = useState("");
  const [ordem, setOrdem] = useState("indicadas");
  const [situacao, setSituacao] = useState("");
  const perm = getPermissoes("projetos");
  const [novas, setNovas] = useState(false);
  const [r, setR] = useState(null);
  const [itens, setItens] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [pedindo, setPedindo] = useState(false);
  const pedido = useRef(0);

  // espera parar de digitar para consultar
  useEffect(() => { const t = setTimeout(() => setBusca(texto.trim()), 350); return () => clearTimeout(t); }, [texto]);

  const carregar = useCallback(async (inicio, silencioso) => {
    const n = ++pedido.current;
    if (!silencioso) { setCarregando(true); setErro(""); }
    try {
      const d = await api.licitacoes.listar({ area, tipo, busca, uf, ordem: area === "obras" && ordem === "indicadas" ? "prazo" : ordem, situacao: area === "projetos" ? situacao : "", novas: novas ? "1" : "", inicio: inicio || "" });
      if (n !== pedido.current) return; // chegou atrasada: outro filtro já foi pedido
      setR(d); setErro("");
      setItens((a) => (inicio ? [...a, ...d.itens.filter((x) => !a.some((y) => y.id === x.id))] : d.itens));
    } catch (e) { if (n === pedido.current && !silencioso) setErro(e.message || "Não foi possível carregar as licitações"); }
    finally { if (n === pedido.current) setCarregando(false); }
  }, [area, tipo, busca, uf, ordem, situacao, novas]);
  useEffect(() => { if (area !== "docs") carregar(0); }, [carregar, area]);

  // com a busca rodando, atualiza sozinha enquanto a lista está no começo
  const rodando = !!(r && r.rodando);
  const noComeco = itens.length <= 30;
  useEffect(() => {
    if (!rodando || !noComeco || area === "docs") return;
    const t = setInterval(() => { if (!document.hidden && !document.querySelector("[data-lic-analise]")) carregar(0, true); }, 30000);
    return () => clearInterval(t);
  }, [rodando, noComeco, carregar, area]);

  async function buscarAgora() {
    setPedindo(true); setErro("");
    try { await api.licitacoes.buscar(); setR((x) => ({ ...(x || {}), rodando: true })); }
    catch (e) { setErro(e.message || "Não foi possível iniciar a busca"); }
    finally { setPedindo(false); }
  }

  const A = LIC_AREAS.find((a) => a.k === area) || LIC_AREAS[0];
  const emDocs = area === "docs";
  const cont = (r && r.contagem) || {};
  const nuncaRodou = !!(r && !r.lidaEm);
  const podeBuscar = usuario && usuario.nivel === "admin";
  const falhas = (r && r.falhas) || [];
  const campo = { fontFamily: "inherit", fontSize: isMobile ? 16 : 13, height: isMobile ? 44 : 38, padding: "0 12px", border: LIC_BORDA, borderRadius: 12, background: "#fff", color: "#111827", boxSizing: "border-box", minWidth: 0 };
  const btn = { fontFamily: "inherit", fontSize: 13, fontWeight: 600, height: isMobile ? 44 : 38, padding: "0 16px", border: LIC_BORDA, borderRadius: 12, background: "#fff", color: "#111827", cursor: "pointer" };

  return (
    <div data-lic-tela="1" style={{ maxWidth: VK_PAGINA_MAX, margin: 0, fontFamily: "'Inter', system-ui, sans-serif", color: "#111827", padding: isMobile ? "16px 14px 60px" : "24px 32px 60px", boxSizing: "border-box" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>Licitações</div>
          <div style={{ fontSize: 13, color: "#4b5563", marginTop: 2 }}>
            {rodando ? "Buscando no PNCP agora. Leva mais de uma hora e pode fechar a tela." : r && r.lidaEm ? `Abertas no Brasil inteiro. Fonte: PNCP, atualizado em ${licData(r.lidaEm)}` : "Abertas no Brasil inteiro. Fonte: PNCP"}
          </div>
        </div>
        {podeBuscar && r && !rodando && <button style={{ ...btn, opacity: pedindo ? 0.6 : 1 }} disabled={pedindo} onClick={buscarAgora}>{pedindo ? "Iniciando…" : "Buscar agora"}</button>}
      </div>

      {/* abas: Projetos e Obras, sempre separadas */}
      <div role="tablist" style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
        {LIC_AREAS.map((a) => {
          const on = a.k === area;
          return (
            <button key={a.k} role="tab" aria-selected={on} data-lic-area={a.k} onClick={() => { setArea(a.k); setTipo(a.tipos[0].k); }}
              style={{ ...btn, height: 46, fontSize: 15, flex: isMobile ? 1 : "0 0 200px", border: `1.5px solid ${on ? LIC_AZUL : "rgba(38,36,33,0.14)"}`, color: on ? LIC_AZUL : "#4b5563" }}>
              {a.rot} ({licNum(a.tipos.reduce((s, t) => s + (cont[t.k] || 0), 0))})
            </button>
          );
        })}
        <button role="tab" aria-selected={emDocs} data-lic-area="docs" onClick={() => setArea("docs")}
          style={{ ...btn, height: 46, fontSize: 15, flex: isMobile ? "1 1 100%" : "0 0 200px", border: `1.5px solid ${emDocs ? LIC_AZUL : "rgba(38,36,33,0.14)"}`, color: emDocs ? LIC_AZUL : "#4b5563" }}>Documentação</button>
      </div>
      {emDocs ? <LicitacoesDocumentos isMobile={isMobile} podeEditar={perm.podeEditar} /> : (<>
      <div style={{ display: "flex", flexWrap: "wrap", columnGap: 22, borderBottom: LIC_BORDA, marginBottom: 14 }}>
        {A.tipos.map((t) => {
          const on = t.k === tipo;
          return (
            <button key={t.k} data-lic-tipo={t.k} onClick={() => setTipo(t.k)}
              style={{ fontFamily: "inherit", fontSize: 13, fontWeight: on ? 600 : 400, background: "none", border: "none", borderBottom: `2px solid ${on ? LIC_AZUL : "transparent"}`, color: on ? LIC_AZUL : "#4b5563", padding: isMobile ? "12px 0" : "9px 0", cursor: "pointer" }}>
              {t.rot} ({licNum(cont[t.k])})
            </button>
          );
        })}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : area === "projetos" ? "minmax(0, 1fr) 160px 170px 170px auto" : "minmax(0, 1fr) 170px 190px auto", gap: 10, alignItems: "center", marginBottom: 12 }}>
        <input aria-label="Buscar" placeholder="Digite uma palavra, órgão ou cidade" value={texto} onChange={(e) => setTexto(e.target.value)} style={{ ...campo, gridColumn: isMobile ? "1 / -1" : "auto", width: "100%" }} />
        <select aria-label="Estado" value={uf} onChange={(e) => setUf(e.target.value)} style={{ ...campo, width: "100%" }}>
          <option value="">Todos os estados</option>
          {((r && r.ufs) || []).map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
        {area === "projetos" && <select aria-label="Situação" value={situacao} onChange={(e) => setSituacao(e.target.value)} style={{ ...campo, width: "100%" }}>
          <option value="">Todas as situações</option>
          {["participar", "falta_pouco", "nao", "boa", "avaliar", "dificil"].map((k) => <option key={k} value={k}>{LIC_SITUACAO[k]}</option>)}
        </select>}
        <select aria-label="Ordem" value={area === "obras" && ordem === "indicadas" ? "prazo" : ordem} onChange={(e) => setOrdem(e.target.value)} style={{ ...campo, width: "100%" }}>
          {area === "projetos" && <option value="indicadas">Mais indicadas</option>}
          <option value="prazo">Prazo próximo</option>
          <option value="publicada">Mais recentes</option>
          <option value="valor">Maior valor</option>
        </select>
        <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, minHeight: isMobile ? 44 : 38, cursor: "pointer", whiteSpace: "nowrap" }}>
          <input type="checkbox" checked={novas} onChange={(e) => setNovas(e.target.checked)} style={{ width: 16, height: 16, minHeight: 0, margin: 0, accentColor: LIC_AZUL }} /> Só novas
        </label>
      </div>

      {erro && <div role="alert" style={{ fontSize: 13, color: "#dc2626", marginBottom: 12 }}>{erro} <button onClick={() => carregar(0)} style={{ background: "none", border: "none", color: LIC_AZUL, fontWeight: 600, fontFamily: "inherit", fontSize: 13, cursor: "pointer" }}>Tentar de novo</button></div>}
      {!rodando && falhas.length > 0 && <div style={{ fontSize: 12, color: "#4b5563", marginBottom: 12 }}>Pode faltar alguma licitação. {falhas.slice(0, 3).join("; ")}{falhas.length > 3 ? ` e mais ${falhas.length - 3}` : ""}.</div>}

      {nuncaRodou ? (
        <div style={{ background: "#fff", border: LIC_BORDA, borderRadius: 16, padding: "28px 18px", fontSize: 13, color: "#4b5563" }}>
          {rodando ? "Os primeiros resultados aparecem em alguns minutos." : "A primeira busca ainda não foi feita. Ela roda sozinha toda madrugada" + (podeBuscar ? ", ou você pode começar agora em Buscar agora." : ".")}
        </div>
      ) : (<>
        <div style={{ fontSize: 12, color: "#4b5563", marginBottom: 10, opacity: carregando ? 0.6 : 1 }}>
          {!r && carregando ? "Carregando…" : r ? (r.total ? `${licNum(r.total)} ${r.total === 1 ? "licitação" : "licitações"}` : "Nenhuma licitação com esses filtros.") : ""}
        </div>
        <div style={{ display: "grid", gap: 10, opacity: carregando && itens.length ? 0.6 : 1 }}>
          {itens.map((i) => <LicitacaoCartao key={i.id} i={i} isMobile={isMobile} podeAnalisar={perm.podeEditar} aoAnalisar={(id, analise) => setItens((l) => l.map((x) => (x.id === id ? { ...x, analise } : x)))} />)}
        </div>
        {r && itens.length < r.total && <button style={{ ...btn, marginTop: 14 }} disabled={carregando} onClick={() => carregar(itens.length)}>{carregando ? "Carregando…" : "Mostrar mais"}</button>}
      </>)}
      </>)}
    </div>
  );
}
