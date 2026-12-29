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

function LicitacaoCartao({ i, isMobile }) {
  const [aberta, setAberta] = useState(false);
  const longa = i.objeto.length > 200;
  const perto = licInstante(i.fecha) - Date.now() < 5 * 864e5;
  const link = { color: LIC_AZUL, fontSize: 13, fontWeight: 600, textDecoration: "none", padding: isMobile ? "8px 0" : 0 };
  const proposta = licLink(i.sistema);
  return (
    <div data-lic-item="1" style={{ background: "#fff", border: LIC_BORDA, borderRadius: 16, padding: "14px 16px", display: "flex", flexDirection: isMobile ? "column" : "row", gap: isMobile ? 10 : 24 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: "#111827", lineHeight: 1.45, overflowWrap: "anywhere",
          ...(aberta || !longa ? {} : { display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }) }}>
          {i.nova && <span style={{ color: LIC_AZUL, border: `1px solid ${LIC_AZUL}`, borderRadius: 6, fontSize: 11, padding: "1px 6px", marginRight: 7 }}>Nova</span>}
          {i.objeto}
        </div>
        <div style={{ fontSize: 12, color: "#4b5563", marginTop: 5, overflowWrap: "anywhere" }}>
          {[i.orgao, i.cidade + (i.uf ? "/" + i.uf : ""), i.modalidade + (i.numero ? " nº " + i.numero : "")].filter(Boolean).join(" · ")}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", columnGap: 18, rowGap: 4, marginTop: 8, alignItems: "center" }}>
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
  const [ordem, setOrdem] = useState("prazo");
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
      const d = await api.licitacoes.listar({ area, tipo, busca, uf, ordem, novas: novas ? "1" : "", inicio: inicio || "" });
      if (n !== pedido.current) return; // chegou atrasada: outro filtro já foi pedido
      setR(d); setErro("");
      setItens((a) => (inicio ? [...a, ...d.itens.filter((x) => !a.some((y) => y.id === x.id))] : d.itens));
    } catch (e) { if (n === pedido.current && !silencioso) setErro(e.message || "Não foi possível carregar as licitações"); }
    finally { if (n === pedido.current) setCarregando(false); }
  }, [area, tipo, busca, uf, ordem, novas]);
  useEffect(() => { carregar(0); }, [carregar]);

  // com a busca rodando, atualiza sozinha enquanto a lista está no começo
  const rodando = !!(r && r.rodando);
  const noComeco = itens.length <= 30;
  useEffect(() => {
    if (!rodando || !noComeco) return;
    const t = setInterval(() => { if (!document.hidden) carregar(0, true); }, 30000);
    return () => clearInterval(t);
  }, [rodando, noComeco, carregar]);

  async function buscarAgora() {
    setPedindo(true); setErro("");
    try { await api.licitacoes.buscar(); setR((x) => ({ ...(x || {}), rodando: true })); }
    catch (e) { setErro(e.message || "Não foi possível iniciar a busca"); }
    finally { setPedindo(false); }
  }

  const A = LIC_AREAS.find((a) => a.k === area);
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
      <div role="tablist" style={{ display: "flex", gap: 10, marginBottom: 12 }}>
        {LIC_AREAS.map((a) => {
          const on = a.k === area;
          return (
            <button key={a.k} role="tab" aria-selected={on} data-lic-area={a.k} onClick={() => { setArea(a.k); setTipo(a.tipos[0].k); }}
              style={{ ...btn, height: 46, fontSize: 15, flex: isMobile ? 1 : "0 0 200px", border: `1.5px solid ${on ? LIC_AZUL : "rgba(38,36,33,0.14)"}`, color: on ? LIC_AZUL : "#4b5563" }}>
              {a.rot} ({licNum(a.tipos.reduce((s, t) => s + (cont[t.k] || 0), 0))})
            </button>
          );
        })}
      </div>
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

      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "minmax(0, 1fr) 170px 190px auto", gap: 10, alignItems: "center", marginBottom: 12 }}>
        <input aria-label="Buscar" placeholder="Digite uma palavra, órgão ou cidade" value={texto} onChange={(e) => setTexto(e.target.value)} style={{ ...campo, gridColumn: isMobile ? "1 / -1" : "auto", width: "100%" }} />
        <select aria-label="Estado" value={uf} onChange={(e) => setUf(e.target.value)} style={{ ...campo, width: "100%" }}>
          <option value="">Todos os estados</option>
          {((r && r.ufs) || []).map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
        <select aria-label="Ordem" value={ordem} onChange={(e) => setOrdem(e.target.value)} style={{ ...campo, width: "100%" }}>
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
          {itens.map((i) => <LicitacaoCartao key={i.id} i={i} isMobile={isMobile} />)}
        </div>
        {r && itens.length < r.total && <button style={{ ...btn, marginTop: 14 }} disabled={carregando} onClick={() => carregar(itens.length)}>{carregando ? "Carregando…" : "Mostrar mais"}</button>}
      </>)}
    </div>
  );
}
