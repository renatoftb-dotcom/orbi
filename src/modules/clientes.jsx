// ═══════════════════════════════════════════════════════════════
// CLIENTES — Kanban + visual minimalista
// ═══════════════════════════════════════════════════════════════
// Helpers de permissão (getUsuarioAtual, getNivelUsuario, getPermissoes)
// agora vivem em shared.jsx — centralizados e sem duplicação.

// Diagnóstico em dev: `__vickeDebugAuth()` no console mostra o que o app acha do seu usuário.
// Mantido no clientes.jsx por ser o módulo mais usado durante debug.
// Em produção (build), o Vite remove o bloco via DCE quando import.meta.env.DEV é false.
if (typeof window !== "undefined" && typeof import.meta !== "undefined" && import.meta.env && import.meta.env.DEV) {
  window.__vickeDebugAuth = () => {
    const u = getUsuarioAtual();
    const n = getNivelUsuario();
    const p = getPermissoes();
    console.log("=== Vicke Auth Debug ===");
    console.log("Token JWT decodado:", u);
    console.log("Nível efetivo:", n);
    console.log("Permissões:", p);
    return { usuario: u, nivel: n, permissoes: p };
  };
}

// Paleta oficial do Vicke (grafite + cobre) — ver memória "vicke_paleta_cores".
// Azul de interação: borda do campo/cartão em foco, hover e seleção.
const AZUL_VK = "#0474f4";

const C = {
  input:    { border:"1.5px solid rgba(38,36,33,0.16)", borderRadius: 12, padding:"9px 12px", fontSize:13.5, color:"#111827", outline:"none", background:"#fff", fontFamily:"inherit", width:"100%", boxSizing:"border-box" },
  label:    { fontSize:12, color:"#4b5563", fontWeight:600, display:"block", marginBottom:5 },
  btn:      { background:"#111827", color:"#fff", border:"none", borderRadius: 12, padding:"9px 20px", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"inherit" },
  btnSec:   { background:"#fff", color:"#111827", border:"1.5px solid rgba(38,36,33,0.16)", borderRadius: 12, padding:"9px 16px", fontSize:13, cursor:"pointer", fontFamily:"inherit" },
  btnGhost: { background:"none", border:"none", color:"#4b5563", cursor:"pointer", fontFamily:"inherit", fontSize:13 },
  // Botao de acao de uma linha da lista: pequeno, para nao competir com o
  // que a linha diz. O que nao e de todo dia mora no menu "···" ao lado.
  btnLinha: { background:"#fff", color:"#111827", border:"1.5px solid rgba(38,36,33,0.16)", borderRadius:10, padding:"6px 12px", fontSize:12, height:30, cursor:"pointer", fontFamily:"inherit", flexShrink:0 },
  btnLinhaToque: { background:"#fff", color:"#111827", border:"1.5px solid rgba(38,36,33,0.16)", borderRadius:10, padding:"0 16px", fontSize:13.5, height:44, cursor:"pointer", fontFamily:"inherit", flexShrink:0 },
  tag:      (cor) => ({ fontSize:11, fontWeight:600, padding:"2px 8px", borderRadius:6, background:cor+"18", color:cor }),
  grid2:    { display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 },
  grid3:    { display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:14 },
  secTit:   { fontSize:12.5, fontWeight:700, color:"#111827", marginBottom:14 },
  divider:  { border:"none", borderTop:"1px solid rgba(38,36,33,0.08)", margin:"20px 0" },
  row:      { display:"flex", justifyContent:"space-between", padding:"8px 0", borderBottom:"1px solid #f9fafb" },
};

// Colunas do Kanban: 2 estados baseados no campo `ativo` do cliente.
// - ativos: cliente com trabalhos em aberto ou potencial
// - inativos: cliente sem serviço em aberto há 3 meses (automático via backend)
//             ou manualmente desativado
// O campo `key` é a string comparada a `(cliente.ativo !== false) ? "ativos" : "inativos"`.
const COLUNAS = [
  { key:"ativos",   label:"Ativos",   cor:"#10b981" },
  { key:"inativos", label:"Inativos", cor:"#9ca3af" },
];

// Helper: retorna a key da coluna a partir do cliente
function colunaDoCliente(c) {
  return (c?.ativo === false) ? "inativos" : "ativos";
}

// ═══════════════════════════════════════════════════════════════
// Helper: statusCliente(cliente, data) → retorna chips + status
// ═══════════════════════════════════════════════════════════════
// Retorna:
//   {
//     chips: [{ tipo, estado, info, alerta }...],  // serviços ativos
//     inativaEm: N ou null,                         // dias até inativar (se sem serviço)
//     temAtividade: boolean,                        // false = nada aberto
//   }
// Prioridade de chips: orçamento > projeto > obra
// "Serviço ativo" = mantém cliente ativo (não conta prazo de inativação)
function statusCliente(cliente, data) {
  // Proteção: se data é null/undefined ou cliente é inválido, retorna vazio
  if (!cliente || !data) {
    return { chips: [], inativaEm: null, temAtividade: false };
  }
  const chips = [];
  const orcamentos = (data.orcamentosProjeto || []).filter(o => o.clienteId === cliente.id);
  const projetos   = (data.projetos || []).filter(p => p.clienteId === cliente.id);
  const obras      = (data.obras || []).filter(o => o.clienteId === cliente.id);

  // ── ORÇAMENTOS ATIVOS (rascunho ou aberto) ────────────────
  const orcsRascunho = orcamentos.filter(o => o.status === "rascunho");
  const orcsAbertos  = orcamentos.filter(o => o.status === "aberto");

  // Classifica os abertos: enviados (com proposta em dia) x abertos-sem-proposta
  const enviados = [];
  const abertosSemProposta = [];
  for (const orc of orcsAbertos) {
    const propostas = orc.propostas || [];
    if (propostas.length > 0) {
      const ultima = propostas[propostas.length - 1];
      if (ultima.enviadaEm) {
        const msEnv = new Date(ultima.enviadaEm).getTime();
        const diasPassados = Math.floor((Date.now() - msEnv) / (1000 * 60 * 60 * 24));
        const diasExp = 30 - diasPassados;
        if (diasExp > 0) {
          enviados.push({ orc, diasExp });
          continue;
        }
      }
    }
    abertosSemProposta.push(orc);
  }

  // Agrupa enviados: 1 chip só com contagem e menor prazo
  if (enviados.length > 0) {
    const minDias = Math.min(...enviados.map(e => e.diasExp));
    chips.push({
      tipo: enviados.length > 1 ? `${enviados.length} Orçamentos` : "1 Orçamento",
      estado: "Enviado",
      info: `Exp. ${minDias}d`,
      alerta: minDias <= 7 ? "vermelho" : (minDias <= 15 ? "amarelo" : null),
    });
  }

  // Abertos sem proposta enviada
  if (abertosSemProposta.length > 0) {
    chips.push({
      tipo: abertosSemProposta.length > 1 ? `${abertosSemProposta.length} Orçamentos` : "1 Orçamento",
      estado: "Aberto",
    });
  }

  // Rascunhos
  if (orcsRascunho.length > 0) {
    chips.push({
      tipo: orcsRascunho.length > 1 ? `${orcsRascunho.length} Orçamentos` : "1 Orçamento",
      estado: "Rascunho",
    });
  }

  // ── PROJETOS EM ANDAMENTO ─────────────────────────────────
  // Agrupa por etapa
  const ETAPAS_LABEL = {
    briefing: "Briefing",
    preliminar: "Preliminar",
    prefeitura: "Prefeitura",
    executivo: "Executivo",
    engenharia: "Engenharia",
  };
  const projsPorEtapa = {};
  for (const p of projetos) {
    const et = p.colunaEtapa || "briefing";
    projsPorEtapa[et] = (projsPorEtapa[et] || 0) + 1;
  }
  for (const et of Object.keys(projsPorEtapa)) {
    const n = projsPorEtapa[et];
    chips.push({
      tipo: n > 1 ? `${n} Projetos` : "1 Projeto",
      estado: ETAPAS_LABEL[et] || et,
    });
  }

  // ── OBRAS EM ANDAMENTO ────────────────────────────────────
  const obrasAndamento = obras.filter(o => o.status !== "concluida");
  const obrasConcluidas = obras.filter(o => o.status === "concluida");
  if (obrasAndamento.length > 0) {
    chips.push({
      tipo: obrasAndamento.length > 1 ? `${obrasAndamento.length} Obras` : "1 Obra",
      estado: "Em andamento",
    });
  }
  if (obrasConcluidas.length > 0 && chips.length === 0) {
    // Só mostra obras concluídas se não tem nada ativo
    chips.push({
      tipo: obrasConcluidas.length > 1 ? `${obrasConcluidas.length} Obras` : "1 Obra",
      estado: "Concluída",
    });
  }

  const temAtividade = chips.length > 0 && !chips.every(c => c.estado === "Concluída");

  // ── SEM ATIVIDADE ─────────────────────────────────────────
  // Calcula data do último serviço concluído (orçamento perdido/ganho, obra concluída, etc)
  let inativaEm = null;
  if (!temAtividade) {
    // Data mais recente de conclusão
    let ultimaConclusao = null;
    for (const o of orcamentos) {
      const d = o.concluidoEm || o.expirouEm;
      if (d && (!ultimaConclusao || d > ultimaConclusao)) ultimaConclusao = d;
    }
    for (const o of obras) {
      const d = o.concluidaEm;
      if (d && (!ultimaConclusao || d > ultimaConclusao)) ultimaConclusao = d;
    }
    // Fallback: criação do cliente
    if (!ultimaConclusao) ultimaConclusao = cliente.criadoEm || cliente.desde || new Date().toISOString();

    const diasPassados = Math.floor((Date.now() - new Date(ultimaConclusao).getTime()) / (1000 * 60 * 60 * 24));
    inativaEm = 90 - diasPassados;
  }

  return { chips, inativaEm, temAtividade };
}

// ── Visita: entrar como o cliente, e voltar ─────────────────────
// O token de visita vem assinado pelo servidor (2 h, só para admin do
// escritório dono do cliente). Enquanto ela dura, o login do escritório fica
// guardado à parte para a volta ser um clique — e o recarregamento é de
// propósito: o app inteiro relê o perfil do zero, sem sobra do estado antigo.
const VISITA_TOKEN = "vicke-visita-token";
const VISITA_USER  = "vicke-visita-user";

function guardarLoginDoEscritorio() {
  try {
    const t = localStorage.getItem("vicke-token"), u = localStorage.getItem("vicke-user");
    if (t) localStorage.setItem(VISITA_TOKEN, t);
    if (u) localStorage.setItem(VISITA_USER, u);
  } catch (e) { /* navegador sem storage: a volta será pelo login */ }
}

function entrarComoCliente(resposta) {
  guardarLoginDoEscritorio();
  localStorage.setItem("vicke-token", resposta.token);
  localStorage.setItem("vicke-user", JSON.stringify(resposta.usuario));
  window.location.href = "/";
}

function temVoltaDaVisita() {
  try { return !!localStorage.getItem(VISITA_TOKEN); } catch (e) { return false; }
}

function voltarDaVisita() {
  try {
    const t = localStorage.getItem(VISITA_TOKEN), u = localStorage.getItem(VISITA_USER);
    localStorage.removeItem(VISITA_TOKEN); localStorage.removeItem(VISITA_USER);
    if (t) localStorage.setItem("vicke-token", t); else localStorage.removeItem("vicke-token");
    if (u) localStorage.setItem("vicke-user", u); else localStorage.removeItem("vicke-user");
  } catch (e) { /* sem storage, cai no login */ }
  window.location.href = "/";
}

// ── Acesso do cliente à obra dele ────────────────────────────────
// O escritório cria um login (perfil "cliente") amarrado a este cadastro.
// Com ele, o cliente entra no mesmo site e só enxerga as obras dele: pode
// dar baixa em conta, lançar despesa, registrar aporte e dar aceite — o
// cadastro da obra e os contratos continuam sendo do escritório.
function AcessoDoCliente({ cliente, card, secTit, btn, btnSec, isMobile }) {
  const perm = getPermissoes();
  const [acesso, setAcesso] = useState(undefined); // undefined = carregando
  // O e-mail já vem do cadastro do cliente; o escritório só ajusta se quiser outro.
  const [email, setEmail] = useState(cliente.email || "");
  const [senhaNova, setSenhaNova] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    setEmail(cliente.email || "");
    if (!perm.isAdmin) { setAcesso(null); return; }
    api.clientes.acesso.get(cliente.id)
      .then(a => { if (vivo) setAcesso(a || null); })
      .catch(() => { if (vivo) setAcesso(null); });
    return () => { vivo = false; };
  }, [cliente.id]);

  if (!perm.isAdmin) return null;

  const rodar = (fn) => {
    setErro(""); setOcupado(true);
    fn().catch(e => setErro(e.message || "Não foi possível concluir")).finally(() => setOcupado(false));
  };
  const criar = () => rodar(() => api.clientes.acesso.criar(cliente.id, email.trim())
    .then(a => { setAcesso({ ...a, ativo: true }); setSenhaNova(a.senha_temporaria); setEmail(""); }));
  const resetar = () => rodar(() => api.clientes.acesso.resetar(cliente.id)
    .then(a => setSenhaNova(a.senha_temporaria)));
  const alternar = () => rodar(() => api.clientes.acesso.ativar(cliente.id, !acesso.ativo)
    .then(a => setAcesso({ ...acesso, ativo: a.ativo })));
  const entrar = () => rodar(() => api.clientes.acesso.entrar(cliente.id).then(entrarComoCliente));

  return (
    <div style={card}>
      <div style={secTit}>Acesso do cliente</div>
      {acesso === undefined ? (
        <div style={{ fontSize: 12.5, color: "#4b5563" }}>Carregando…</div>
      ) : acesso === null ? (
        <>
          <div style={{ fontSize: 12.5, color: "#4b5563", marginBottom: 10 }}>
            Crie um login para {cliente.nome} acompanhar as obras dele: contas a pagar, extrato mensal, contratos e cronograma.
            Ele registra pagamentos, lança despesas e dá aceites; o cadastro da obra e os contratos continuam com você.
          </div>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr auto", gap: 10, alignItems: "center" }}>
            <input style={C.input} type="email" value={email} onChange={e => setEmail(e.target.value)}
              placeholder="e-mail do cliente" />
            <button style={btn} disabled={ocupado || !email.trim()} onClick={criar}>Criar acesso</button>
          </div>
          <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 6 }}>
            {cliente.email
              ? "E-mail do cadastro do cliente — dá para trocar aqui se o acesso for de outra pessoa."
              : "O cadastro deste cliente ainda não tem e-mail. Informe um aqui (ele também não será salvo no cadastro)."}
          </div>
        </>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: 16, marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 11, color: "#4b5563", marginBottom: 3 }}>E-mail de acesso</div>
              <div style={{ fontSize: 13, color: "#111827", fontWeight: 600 }}>{acesso.email}</div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: "#4b5563", marginBottom: 3 }}>Situação</div>
              <div style={{ fontSize: 13, color: "#111827", fontWeight: 600 }}>{acesso.ativo ? "Ativo" : "Desativado"}</div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: "#4b5563", marginBottom: 3 }}>Último acesso</div>
              <div style={{ fontSize: 13, color: "#111827", fontWeight: 600 }}>
                {acesso.ultimo_login ? new Date(acesso.ultimo_login).toLocaleString("pt-BR") : "nunca entrou"}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button style={btn} disabled={ocupado || !acesso.ativo} onClick={entrar}
              title={acesso.ativo ? "Abre o ambiente do cliente com os dados dele, sem senha" : "Reative o acesso para poder entrar"}>
              Entrar como o cliente
            </button>
            <button style={btnSec} disabled={ocupado} onClick={resetar}>Gerar nova senha</button>
            <button style={btnSec} disabled={ocupado} onClick={alternar}>{acesso.ativo ? "Desativar acesso" : "Reativar acesso"}</button>
          </div>
          <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 8 }}>
            Entrar como o cliente abre o ambiente dele exatamente como ele vê, sem precisar da senha — e continua funcionando depois que ele trocar a senha.
            A visita dura 2 horas, fica registrada no histórico e não conta como acesso dele.
          </div>
        </>
      )}
      {senhaNova && (
        <div style={{ marginTop: 12, border: `1.5px solid ${AZUL_VK}`, borderRadius: 12, padding: "10px 12px", background: "#fff" }}>
          <div style={{ fontSize: 11.5, color: "#4b5563" }}>Senha inicial — anote e passe ao cliente; ela não aparece de novo. Ele troca no primeiro acesso.</div>
          <div style={{ fontSize: 16, fontWeight: 700, color: "#111827", letterSpacing: 1, marginTop: 4 }}>{senhaNova}</div>
        </div>
      )}
      {erro && <div style={{ marginTop: 10, fontSize: 12, color: "#dc2626" }}>{erro}</div>}
    </div>
  );
}

function CadastroPanel({ cliente, data, waLink, isMobile, colunaAtual, onEditar, onRemover, onMoverColuna }) {
  const [abertos, setAbertos] = useState({ financeiro:false });
  const toggle = k => setAbertos(p => ({...p, [k]:!p[k]}));
  const cpfCliente = cliente.cpfCnpj || cliente.id;
  const lancsCli = (data.receitasFinanceiro||[]).filter(r => r.clienteId === cpfCliente || r.clienteId === cliente.id);
  const totalContabil = lancsCli.filter(r=>r.contabil1==="Receita Total"&&r.tipoConta!=="Conta Redutora").reduce((s,r)=>s+(r.valor||0),0);
  const totalRecebido = lancsCli.filter(r=>r.recebimento==="Recebido").reduce((s,r)=>s+(r.valor||0),0);
  const totalReceber  = lancsCli.filter(r=>r.recebimento==="A Receber").reduce((s,r)=>s+(r.valor||0),0);
  const fmtV = v => "R$ " + v.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
  // Paleta oficial do Vicke (grafite + cobre) — ver memória "vicke_paleta_cores".
  const VK = { grafite:"#111827", cobre:AZUL_VK, inkSoft:"#4b5563" };
  const secTit = { fontSize:12.5, fontWeight:700, color:VK.grafite, marginBottom:14 };
  const secBtn = () => ({ width:"100%", display:"flex", justifyContent:"space-between", alignItems:"center", background:"none", border:"none", borderBottom:"1px solid rgba(38,36,33,0.08)", padding:"12px 0", cursor:"pointer", fontFamily:"inherit", color:VK.grafite, fontSize:13, fontWeight:600 });
  const card = { border:"1px solid rgba(38,36,33,0.12)", borderRadius:16, padding: isMobile ? "16px" : "18px 20px", marginBottom:16, background:"#fff", boxShadow:"0 4px 16px -10px rgba(38,36,33,0.25)" };
  const btn = { background:VK.grafite, color:"#fff", border:"none", borderRadius:9, padding:"9px 20px", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"inherit" };
  const btnSec = { background:"#fff", color:VK.grafite, border:"1.5px solid rgba(38,36,33,0.16)", borderRadius:9, padding:"9px 16px", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"inherit" };
  const inputSel = { border:"1.5px solid rgba(38,36,33,0.16)", borderRadius:9, padding:"7px 12px", fontSize:12, color:VK.grafite, background:"#fff", fontFamily:"inherit", cursor:"pointer", outline:"none" };

  return (
    <div>
      {/* Ações */}
      <div style={{ ...card, display:"flex", alignItems:"center", gap:10, flexWrap:"wrap" }}>
        <Selecao value={colunaAtual} onChange={e=>onMoverColuna(e.target.value)} style={inputSel}>
          {COLUNAS.map(x=><option key={x.key} value={x.key}>{x.label}</option>)}
        </Selecao>
        <button style={btnSec} onClick={onEditar}>Editar</button>
        <div style={{ flex:1 }} />
        <button style={{ background:"none", border:"none", color:"#dc2626", cursor:"pointer", fontFamily:"inherit", fontSize:13 }} onClick={onRemover}>Remover cliente</button>
      </div>

      <AcessoDoCliente cliente={cliente} card={card} secTit={secTit} btn={btn} btnSec={btnSec} isMobile={isMobile} />

      {/* Dados principais */}
      <div style={card}>
        <div style={secTit}>Dados principais</div>
        <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4, 1fr)", gap:16 }}>
          <div>
            <div style={{fontSize:11,color:VK.inkSoft,marginBottom:3}}>Tipo</div>
            <div style={{fontSize:13,color:VK.grafite,fontWeight:600}}>{cliente.tipo==="PJ"?"Pessoa jurídica":"Pessoa física"}</div>
          </div>
          <div>
            <div style={{fontSize:11,color:VK.inkSoft,marginBottom:3}}>{cliente.tipo==="PJ"?"CNPJ":"CPF"}</div>
            <div style={{fontSize:13,color:VK.grafite,fontWeight:600}}>{cliente.cpfCnpj||"—"}</div>
          </div>
          <div>
            <div style={{fontSize:11,color:VK.inkSoft,marginBottom:3}}>E-mail</div>
            <div style={{fontSize:13,color:VK.grafite,fontWeight:600,overflow:"hidden",textOverflow:"ellipsis"}}>{cliente.email||"—"}</div>
          </div>
          <div>
            <div style={{fontSize:11,color:VK.inkSoft,marginBottom:3}}>Cliente desde</div>
            <div style={{fontSize:13,color:VK.grafite,fontWeight:600}}>{cliente.desde ? new Date(cliente.desde).toLocaleDateString("pt-BR") : "—"}</div>
          </div>
        </div>
      </div>

      {/* Endereço e contatos */}
      <div style={card}>
        <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: isMobile ? 20 : 28 }}>
          <div>
            <div style={secTit}>Endereço</div>
            {[["CEP",cliente.cep],["Logradouro",`${cliente.logradouro||""}${cliente.numero?", "+cliente.numero:""}${cliente.complemento?" - "+cliente.complemento:""}`],["Bairro",cliente.bairro],["Cidade",`${cliente.cidade||""} — ${cliente.estado||""}`],
              ...(cliente.representanteNome ? [["Representante", `${cliente.representanteNome}${cliente.representanteCpf?` · CPF ${cliente.representanteCpf}`:""}`]] : [])].map(([l,v])=>(
              <div key={l} style={{ display:"flex", justifyContent:"space-between", padding:"8px 0", borderBottom:"1px solid rgba(38,36,33,0.06)" }}><span style={{fontSize:12,color:VK.inkSoft}}>{l}</span><span style={{fontSize:13,color:VK.grafite}}>{v||"—"}</span></div>
            ))}
          </div>
          <div>
            <div style={secTit}>Contatos</div>
            {cliente.contatos?.map(ct=>(
              <div key={ct.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"8px 0", borderBottom:"1px solid rgba(38,36,33,0.06)" }}>
                <div style={{ minWidth:0, flex:1 }}>
                  <div style={{fontSize:13,fontWeight:600,color:VK.grafite}}>{ct.nome} <span style={{fontWeight:400,color:VK.inkSoft}}>({ct.cargo})</span></div>
                  <div style={{fontSize:12,color:VK.inkSoft,marginTop:2}}>{ct.telefone}</div>
                </div>
                {ct.whatsapp && ct.telefone && (
                  <a href={waLink(ct.telefone)} target="_blank" rel="noopener noreferrer"
                    style={{fontSize:12,color:"#111827",textDecoration:"none",background:"#fff",border:"1.5px solid rgba(38,36,33,0.16)",borderRadius:6,padding:"4px 10px",flexShrink:0,fontWeight:600}}>WhatsApp</a>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Financeiro */}
      <div style={card}>
        <button style={secBtn()} onClick={()=>toggle("financeiro")}>
          <span>Financeiro</span>
          <span style={{fontSize:11,color:VK.inkSoft}}>{abertos.financeiro?"▲":"▼"}</span>
        </button>
        {abertos.financeiro&&(
          <div style={{paddingTop:16}}>
            {lancsCli.length===0?<p style={{color:VK.inkSoft,fontSize:13,margin:0}}>Nenhum lançamento.</p>:(
              <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr 1fr", gap:10 }}>
                {[["Receita total",totalContabil,"#111827"],["Recebido",totalRecebido,"#111827"],["A receber",totalReceber,"#111827"]].map(([l,v,cor])=>(
                  <div key={l} style={{border:"1.5px solid rgba(38,36,33,0.14)",borderRadius:14,padding:"14px"}}>
                    <div style={{fontSize:11,color:VK.inkSoft,fontWeight:600,textTransform:"uppercase",letterSpacing:0.5,marginBottom:6}}>{l}</div>
                    <div style={{fontSize:16,fontWeight:700,color:cor}}>{fmtV(v)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Clientes({ data, save, onAbrirOrcamento, abrirClienteDetail, onClienteDetailAberto, abrirCadastroNovo, onCadastroNovoAberto, onClienteSalvoVoltarOrcamento }) {
  // IMPORTANTE: Todos os hooks devem ser declarados ANTES de qualquer return condicional.
  // Ordem dos hooks deve ser constante entre renders (regra do React).
  const perm = getPermissoes("clientes");
  const [abrindoOrcamento, setAbrindoOrcamento] = useState(false);
  const [view, setView]               = useState("list");
  // Para onde o "Voltar" leva: a lista (padrão) ou o Kanban, se foi ele o escolhido.
  const [telaInicial, setTelaInicial] = useState("list");
  const [sel, setSel]                 = useState(null);
  const [busca, setBusca]             = useState("");
  const [dragId, setDragId]           = useState(null);
  const [dragOver, setDragOver]       = useState(null);
  const [isMobile, setIsMobile]       = useState(typeof window !== "undefined" && window.innerWidth < 768);
  const [abaKanban, setAbaKanban]     = useState("ativos");

  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  // Ao retornar do orçamento, re-abre o detail do cliente que estava aberto
  useEffect(() => {
    if (abrirClienteDetail && data?.clientes) {
      // Pega a versão mais recente do cliente (em data) para não usar objeto stale
      const atualizado = data.clientes.find(c => c.id === abrirClienteDetail.id) || abrirClienteDetail;
      setSel(atualizado);
      setView("detail");
      // Quem volta do orçamento veio da aba Projetos — é lá que o projeto
      // recém-gerado aparece, com a proposta. Cair no Cadastro obrigava a
      // procurar o caminho de novo.
      setAbaCliente("projetos");
      if (onClienteDetailAberto) onClienteDetailAberto();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abrirClienteDetail]);

  // Flag interna: quando o cadastro vem do fluxo de Novo Orçamento, ao salvar
  // não voltamos pra kanban — abrimos o orçamento pra esse cliente direto.
  const [veioDeNovoOrcamento, setVeioDeNovoOrcamento] = useState(false);

  // Ao receber sinal do módulo Orçamentos, abre direto o formulário de novo cliente
  useEffect(() => {
    if (abrirCadastroNovo) {
      // Inline (emptyCliente é declarado mais abaixo, não dá pra referenciar aqui)
      // Veio da busca do Novo Orçamento com o nome digitado: já entra preenchido.
      setForm({
        tipo:"PF", nome: typeof abrirCadastroNovo === "string" ? abrirCadastroNovo : "", cpfCnpj:"", email:"", cep:"", logradouro:"", numero:"",
        complemento:"", bairro:"", cidade:"", estado:"SP",
        representanteNome:"", representanteCpf:"",
        contatos:[{ id:uid(), nome:"", telefone:"", cargo:"", whatsapp:false }],
        observacoes:"", ativo:true, desde: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10),
        status:"",
        servicos:{ projeto:false, acompanhamentoObra:false, gestaoObra:false, empreendimento:false }
      });
      setView("form");
      setVeioDeNovoOrcamento(true);
      if (onCadastroNovoAberto) onCadastroNovoAberto();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abrirCadastroNovo]);


  // Interação em azul: borda do campo, do botão e do cartão em hover e foco.
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.querySelector("style[data-vk-ui-css]")) return;
    const tag = document.createElement("style");
    tag.setAttribute("data-vk-ui-css", "1");
    tag.textContent = `
      [data-vk-ui="1"] input:hover,
      [data-vk-ui="1"] select:hover,
      [data-vk-ui="1"] textarea:hover,
      [data-vk-ui="1"] button:hover { border-color:${AZUL_VK} !important; }
      [data-vk-ui="1"] input:focus,
      [data-vk-ui="1"] select:focus,
      [data-vk-ui="1"] textarea:focus {
        border-color:${AZUL_VK} !important; box-shadow:0 0 0 3px rgba(4,116,244,0.18); outline:none;
      }`;
    document.head.appendChild(tag);
  }, []);
  const emptyCliente = {
    tipo:"PF", nome:"", cpfCnpj:"", email:"", cep:"", logradouro:"", numero:"",
    complemento:"", bairro:"", cidade:"", estado:"SP",
    representanteNome:"", representanteCpf:"",
    contatos:[{ id:uid(), nome:"", telefone:"", cargo:"", whatsapp:false }],
    observacoes:"", ativo:true, desde: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10),
    status:"",
    servicos:{ projeto:false, acompanhamentoObra:false, gestaoObra:false, empreendimento:false },
    // Só preenchido quando o cadastro é de empreendimento — é o imóvel.
    empreendimento:{ tipo:"Residencial", implantacao:"Horizontal", unidades:"", area:"", padrao:"Médio", matricula:"" }
  };
  const [form, setForm] = useState(emptyCliente);
  const [abaCliente, setAbaCliente] = useState("cadastro");
  // o serviço (projeto ganho) aberto na página própria
  const [servicoId, setServicoId] = useState(null);

  // Early return: só DEPOIS de todos os hooks serem declarados (regra do React)
  if (abrindoOrcamento) return null;

  // Proteção: se data ainda não carregou, renderiza loading
  if (!data || !Array.isArray(data.clientes)) {
    return (
      <div data-vk-ui="1" style={{ padding:"24px 28px", fontFamily:"'Inter', system-ui, -apple-system, sans-serif" }}>
        <h2 style={{ color:"#111827", fontWeight:700, fontSize:22, margin:0, letterSpacing:-0.5 }}>Clientes</h2>
        <div style={{ color:"#4b5563", fontSize:13, marginTop:4 }}>Carregando…</div>
      </div>
    );
  }

  function openNew()     { setForm(emptyCliente); setView("form"); }
  function openEdit(c)   { setForm(c); setView("form"); }
  function openDetail(c) { setSel(c); setView("detail"); }

  function saveCliente() {
    const souEmp = !!(form.servicos || {}).empreendimento;
    if (!form.nome?.trim()) {
      dialogo.alertar({ titulo: souEmp ? "Informe o nome do empreendimento" : "Informe o nome do cliente", tipo: "aviso" });
      return;
    }
    const ehNovo = !form.id;
    const clienteFinal = ehNovo ? { ...form, id: uid() } : form;
    const novos = ehNovo
      ? [...data.clientes, clienteFinal]
      : data.clientes.map(c => c.id === form.id ? clienteFinal : c);

    // Empreendimento já nasce com a obra. Não existe empreendimento sem obra:
    // é o escritório construindo para vender, e é na obra que o custo mora.
    // Só cria se ainda não houver nenhuma — editar o cadastro não duplica.
    const jaTemObra = (data.obras || []).some(o => o && o.clienteId === clienteFinal.id);
    const obras = (souEmp && !jaTemObra)
      ? [...(data.obras || []), {
          id: uid(), clienteId: clienteFinal.id, nome: clienteFinal.nome,
          status: "planejamento", dataInicio: clienteFinal.desde || "", dataFim: "",
          responsavel: "", descricao: "Obra do empreendimento, criada junto com o cadastro.",
          ativo: true, clientePagaDireto: false, enderecoProprio: false,
          cep: clienteFinal.cep || "", logradouro: clienteFinal.logradouro || "",
          numero: clienteFinal.numero || "", complemento: clienteFinal.complemento || "",
          bairro: clienteFinal.bairro || "", cidade: clienteFinal.cidade || "",
          estado: clienteFinal.estado || "",
        }]
      : (data.obras || []);

    save({ ...data, clientes: novos, obras });
    // Fluxo "Novo Orçamento → Cadastrar Cliente": após salvar, vai direto
    // pra tela de orçamento desse cliente em vez de voltar pra kanban.
    if (ehNovo && veioDeNovoOrcamento && onClienteSalvoVoltarOrcamento) {
      setVeioDeNovoOrcamento(false);
      onClienteSalvoVoltarOrcamento(clienteFinal);
      return;
    }
    setView(telaInicial);
  }

  async function removeCliente(id) {
    const c = data.clientes.find(x => x.id === id);
    const nome = c?.nome || "este cliente";

    // Conta orçamentos vinculados a este cliente
    const orcsDoCliente = (data.orcamentosProjeto || []).filter(o => o.clienteId === id);
    const qtdOrcs = orcsDoCliente.length;

    let mensagem = `${nome} será removido. Esta ação não pode ser desfeita.`;
    if (qtdOrcs > 0) {
      mensagem = `${nome} será removido com TODOS os ${qtdOrcs} orçamento${qtdOrcs !== 1 ? "s" : ""} vinculado${qtdOrcs !== 1 ? "s" : ""}.\n\n⚠️  Esta ação não pode ser desfeita.`;
    }
    // Cliente com obra: a obra tem financeiro próprio (e manda lançamentos
    // para o escritório) — remove-se a obra antes, pelo módulo Obras.
    const obrasDoCliente = (data.obras || []).filter(o => o && o.clienteId === id);
    if (obrasDoCliente.length) {
      dialogo.alertar({ titulo: "Cliente com obra", tipo: "aviso",
        mensagem: `${nome} tem ${obrasDoCliente.length === 1 ? "uma obra" : `${obrasDoCliente.length} obras`} no VICKE. Remova ${obrasDoCliente.length === 1 ? "a obra" : "as obras"} antes de remover o cliente.` });
      return;
    }
    // Orçamento ganho com recebimento lançado: os lançamentos saem junto
    let lancsSem = data.lancamentos || [];
    let saemLancs = 0;
    if (typeof lancamentosSemOrcamento === "function") {
      for (const o of orcsDoCliente) {
        const v = lancamentosSemOrcamento({ ...data, lancamentos: lancsSem }, o.id);
        if (v.trava) { dialogo.alertar({ titulo: "Não dá para remover ainda", mensagem: `${o.id}: ${v.trava}`, tipo: "aviso" }); return; }
        if (v.removidos.length || v.devolvidos) { lancsSem = v.lancamentos; saemLancs += v.removidos.length; }
      }
    }
    if (saemLancs) mensagem += `\n\n${saemLancs} lançamentos de recebimento de projeto saem do financeiro do escritório.`;

    const ok = await dialogo.confirmar({
      titulo: "Remover cliente?",
      mensagem,
      confirmar: qtdOrcs > 0 ? "Remover cliente e orçamentos" : "Remover",
      destrutivo: true,
    });
    if (!ok) return;

    // Se houver orçamentos, remove-os também
    const novosOrcs = qtdOrcs > 0
      ? (data.orcamentosProjeto || []).filter(o => o.clienteId !== id)
      : data.orcamentosProjeto;

    save({
      ...data,
      clientes: data.clientes.filter(c => c.id !== id),
      orcamentosProjeto: novosOrcs,
      ...(lancsSem !== (data.lancamentos || []) ? { lancamentos: lancsSem } : {}),
    });
    setView(telaInicial);
  }

  function moverCliente(id, novaColuna) {
    const agora = new Date().toISOString();
    const novos = data.clientes.map(c => {
      if (c.id !== id) return c;
      if (novaColuna === "inativos") {
        // Inativa manualmente
        const obs = c.observacoes || "";
        const dataFmt = new Date().toLocaleDateString("pt-BR");
        const marcador = `[${dataFmt}] Cliente inativado manualmente.`;
        return {
          ...c,
          ativo: false,
          inativadoEm: agora,
          inativadoAutomaticamente: false,
          observacoes: obs.includes(marcador) ? obs : (obs ? `${obs}\n\n${marcador}` : marcador),
        };
      } else {
        // Reativa (ativos)
        return {
          ...c,
          ativo: true,
          inativadoEm: null,
          inativadoAutomaticamente: false,
        };
      }
    });
    save({ ...data, clientes: novos });
  }

  function waLink(telefone, msg = "") {
    const num = telefone.replace(/\D/g, "");
    const numero = num.startsWith("55") ? num : `55${num}`;
    return `https://wa.me/${numero}${msg ? "?text="+encodeURIComponent(msg) : ""}`;
  }

  async function buscarCEP(cep) {
    const clean = cep.replace(/\D/g, "");
    if (clean.length !== 8) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
      const d = await r.json();
      if (!d.erro) setForm(f => ({ ...f, logradouro: d.logradouro, bairro: d.bairro, cidade: d.localidade, estado: d.uf }));
    } catch {}
  }

  // ── Card de cliente — reutilizado em mobile e desktop ────────
  function ClienteCard({ c, mobile }) {
    const status = statusCliente(c, data);
    const isInativo = colunaDoCliente(c) === "inativos";

    // Texto secundário (linha 2 do card)
    const renderStatusLinha = () => {
      // Cliente inativo: mostra quando foi inativado
      if (isInativo) {
        if (c.inativadoAutomaticamente && c.inativadoEm) {
          const meses = Math.floor((Date.now() - new Date(c.inativadoEm).getTime()) / (1000 * 60 * 60 * 24 * 30));
          return <span style={{ color:"#4b5563" }}>Inativo há {meses} {meses === 1 ? "mês" : "meses"} · automático</span>;
        }
        if (c.inativadoEm) {
          return <span style={{ color:"#4b5563" }}>Inativado em {new Date(c.inativadoEm).toLocaleDateString("pt-BR", { day:"2-digit", month:"short" }).replace(".", "")}</span>;
        }
        return <span style={{ color:"#4b5563" }}>Inativo</span>;
      }

      // Sem atividade: mostra "cliente inativa em X dias"
      if (!status.temAtividade) {
        if (status.inativaEm != null) {
          if (status.inativaEm <= 0) {
            return <span style={{ color:"#111827", fontWeight:600 }}>Será inativado em breve</span>;
          }
          if (status.inativaEm <= 15) {
            return <span style={{ color:"#111827", fontWeight:600 }}>Inativa em {status.inativaEm} dias</span>;
          }
          if (status.inativaEm <= 30) {
            return <span style={{ color:"#4b5563" }}>Inativa em {status.inativaEm} dias</span>;
          }
          return <span style={{ color:"#4b5563" }}>Sem serviço ativo</span>;
        }
        return <span style={{ color:"#4b5563" }}>Novo cliente</span>;
      }

      // Cliente com serviços ativos: renderiza chips
      return status.chips.map((chip, i) => {
        const corAlerta = chip.alerta === "vermelho" ? "#111827" : null;
        return (
          <span key={i} style={{ color:"#111827" }}>
            {i > 0 && <span style={{ color:"#4b5563", margin:"0 6px" }}>·</span>}
            <span>{chip.tipo}</span>
            <span style={{ color:"#4b5563" }}> ({chip.estado})</span>
            {chip.info && (
              <span style={{ color:corAlerta || "#4b5563", marginLeft:4, fontWeight: corAlerta ? 600 : 400 }}>
                {chip.info}
              </span>
            )}
          </span>
        );
      });
    };

    return (
      <div
        onClick={() => openDetail(c)}
        style={{
          background:"#fff", border:"1px solid rgba(38,36,33,0.14)", borderRadius: 12,
          padding:"10px 14px", marginBottom:6, cursor:"pointer",
          display:"flex", alignItems:"center", justifyContent:"space-between", gap:10,
          transition:"border-color 0.15s, box-shadow 0.15s",
        }}
        onMouseEnter={e=>{ e.currentTarget.style.borderColor=AZUL_VK; e.currentTarget.style.boxShadow="0 0 0 3px rgba(4,116,244,0.12)"; }}
        onMouseLeave={e=>{ e.currentTarget.style.borderColor="rgba(38,36,33,0.14)"; e.currentTarget.style.boxShadow="none"; }}>
        <div style={{ flex:1, minWidth:0, display:"flex", flexDirection:"column", gap:2 }}>
          <div style={{ fontSize:13, fontWeight:600, color:"#111827", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
            {c.nome}
          </div>
          <div style={{ fontSize:11.5, lineHeight:1.4, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
            {renderStatusLinha()}
          </div>
        </div>
        <div style={{ display:"flex", gap:4, alignItems:"center", flexShrink:0 }} onClick={e=>e.stopPropagation()}>
          {mobile ? (
            <Selecao
              value={colunaDoCliente(c)}
              onChange={e => { e.stopPropagation(); moverCliente(c.id, e.target.value); }}
              onClick={e => e.stopPropagation()}
              style={{ fontSize:11, color:"#4b5563", background:"#fff", border:"1.5px solid rgba(38,36,33,0.16)", borderRadius:5, padding:"4px 6px", cursor:"pointer", fontFamily:"inherit" }}>
              {COLUNAS.map(col => <option key={col.key} value={col.key}>{col.label}</option>)}
            </Selecao>
          ) : (
            <button onClick={e=>{e.stopPropagation();openEdit(c);}}
              style={{ fontSize:11, color:"#4b5563", background:"none", border:"none", cursor:"pointer", fontFamily:"inherit", padding:"4px 6px" }}
              title="Editar">⋯</button>
          )}
        </div>
      </div>
    );
  }

  // ── KANBAN ───────────────────────────────────────────────────
  if (view === "kanban") {
    const filtrados = data.clientes.filter(c => {
      if (!busca) return true;
      const b = busca.toLowerCase();
      return c.nome.toLowerCase().includes(b) || (c.cpfCnpj||"").includes(b) || (c.cidade||"").toLowerCase().includes(b);
    }).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    // ── MOBILE: abas por coluna ──────────────────────────────
    if (isMobile) {
      const colAtual = COLUNAS.find(x => x.key === abaKanban) || COLUNAS[0];
      const cardsAba = filtrados.filter(c => colunaDoCliente(c) === abaKanban);
      return (
        <div data-vk-ui="1" style={{ fontFamily:"'Inter', system-ui, -apple-system, sans-serif", minHeight:"calc(100vh - 53px)", display:"flex", flexDirection:"column" }}>
          {/* Header mobile */}
          <div style={{ padding:"16px 16px 0", display:"flex", flexDirection:"column", gap:12 }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <div>
                <div style={{ fontSize:17, fontWeight:700, color:"#111827" }}>Clientes</div>
                <div style={{ fontSize:12, color:"#4b5563" }}>{data.clientes.length} cadastrado{data.clientes.length!==1?"s":""}</div>
              </div>
              {perm.podeEditar && <button style={C.btn} onClick={openNew}>+ Novo</button>}
            </div>
            <input style={{ ...C.input }} placeholder="Buscar cliente..." value={busca} onChange={e=>setBusca(e.target.value)} />
          </div>

          {/* Abas */}
          <div style={{ display:"flex", overflowX:"auto", padding:"12px 16px 0", gap:0, borderBottom:"1px solid #f3f4f6" }}>
            {COLUNAS.map(col => {
              const count = filtrados.filter(c => colunaDoCliente(c) === col.key).length;
              const ativa = abaKanban === col.key;
              return (
                <button key={col.key} onClick={() => setAbaKanban(col.key)}
                  style={{ flexShrink:0, padding:"10px 16px", fontSize:13, fontWeight: ativa ? 700 : 400,
                    color: ativa ? "#111827" : "#4b5563",
                    background:"transparent", border:"none", borderBottom: ativa ? `2px solid ${AZUL_VK}` : "2px solid transparent",
                    cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", gap:6 }}>
                  
                  {col.label}
                  <span style={{ fontSize:11, background:"#f3f4f6", color: ativa ? "#111827" : "#4b5563", borderRadius: 14, padding:"1px 7px", fontWeight:600 }}>{count}</span>
                </button>
              );
            })}
          </div>

          {/* Cards da aba ativa */}
          <div style={{ flex:1, overflowY:"auto", padding:"12px 16px" }}>
            {cardsAba.length === 0 ? (
              <div style={{ textAlign:"center", padding:"48px 0", color:"#4b5563", fontSize:13 }}>
                <div style={{ fontSize:28, marginBottom:8 }}>—</div>
                Nenhum cliente em {colAtual.label}
              </div>
            ) : (
              cardsAba.map(c => <ClienteCard key={c.id} c={c} mobile={true} />)
            )}
          </div>
        </div>
      );
    }

    // ── DESKTOP: kanban 4 colunas ────────────────────────────
    return (
      <div data-vk-ui="1" style={{ padding:"24px 28px", fontFamily:"'Inter', system-ui, -apple-system, sans-serif", minHeight:"calc(100vh - 53px)", display:"flex", flexDirection:"column" }}>
        {/* Header */}
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:20 }}>
          <div>
            <div style={{ fontSize:18, fontWeight:700, color:"#111827" }}>Clientes</div>
            <div style={{ fontSize:13, color:"#4b5563", marginTop:2 }}>{data.clientes.length} cadastrado{data.clientes.length!==1?"s":""}</div>
          </div>
          <div style={{ display:"flex", gap:8, alignItems:"center" }}>
            <input style={{ ...C.input, width:220 }} placeholder="Buscar..." value={busca} onChange={e=>setBusca(e.target.value)} />
            <button style={C.btnSec} onClick={() => { setTelaInicial("list"); setView("list"); }}>Lista</button>
            {perm.podeEditar && <button style={C.btn} onClick={openNew}>+ Novo cliente</button>}
          </div>
        </div>

        {/* Kanban 4 colunas */}
        <div style={{ display:"grid", gridTemplateColumns:"repeat(2, 1fr)", gap:12, flex:1, overflowY:"auto", maxWidth:VK_PAGINA_MAX }}>
          {COLUNAS.map(col => {
            const cards = filtrados.filter(c => colunaDoCliente(c) === col.key);
            const isOver = dragOver === col.key;
            return (
              <div key={col.key}
                style={{ background:"#fafafa", border:`1px solid ${isOver ? AZUL_VK : "#f3f4f6"}`, borderRadius: 16, display:"flex", flexDirection:"column", transition:"border-color 0.15s, background 0.15s" }}
                onDragOver={e => { e.preventDefault(); setDragOver(col.key); }}
                onDragLeave={() => setDragOver(null)}
                onDrop={e => { e.preventDefault(); if (dragId) moverCliente(dragId, col.key); setDragId(null); setDragOver(null); }}>
                {/* Header coluna */}
                <div style={{ padding:"14px 16px", borderBottom:"1px solid #f3f4f6", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                    
                    <span style={{ fontSize:13, fontWeight:600, color:"#111827" }}>{col.label}</span>
                  </div>
                  <span style={{ fontSize:12, color:"#4b5563", background:"#f3f4f6", borderRadius: 14, padding:"1px 8px" }}>{cards.length}</span>
                </div>
                {/* Cards */}
                <div style={{ flex:1, overflowY:"auto", padding:"10px 10px" }}>
                  {cards.map(c => (
                    <div key={c.id}
                      draggable
                      onDragStart={() => setDragId(c.id)}
                      onDragEnd={() => { setDragId(null); setDragOver(null); }}
                      style={{ opacity: dragId===c.id ? 0.4 : 1, transition:"opacity 0.15s", cursor:"grab", minWidth:0, overflow:"hidden" }}>
                      <ClienteCard c={c} mobile={false} />
                    </div>
                  ))}
                  {cards.length === 0 && (
                    <div style={{ textAlign:"center", padding:"24px 0", color:"#4b5563", fontSize:12 }}>
                      Arraste um cliente aqui
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ── LISTA ───────────────────────────────────────────────────
  // A tela de entrada dos clientes: alfabética e sempre na mesma ordem, com
  // a busca no alto. O Kanban (por situação) continua a um clique.
  if (view === "list") {
    // Na linha, só o nome completo. CPF/CNPJ, cidade, contato e obra
    // continuam valendo na busca, sem ocupar a lista.
    const itensLista = data.clientes.map(c => {
      const obrasDoCli = (data.obras || []).filter(o => o && o.clienteId === c.id).map(o => o.nome || o.referencia || "");
      return {
        id: c.id, titulo: c.nome,
        busca: [c.cpfCnpj, c.cidade, c.email, (c.contatos || []).map(ct => ct && ct.nome).join(" "), obrasDoCli.join(" ")].filter(Boolean).join(" "),
        cliente: c,
      };
    });
    return (
      <div data-vk-ui="1" style={{ padding: isMobile ? "16px" : "28px 32px", fontFamily:"'Inter', system-ui, -apple-system, sans-serif" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14, gap:8, maxWidth:VK_PAGINA_MAX }}>
          <div style={{ minWidth:0 }}>
            <div style={{ fontSize:18, fontWeight:700, color:"#111827" }}>Clientes</div>
          </div>
          <div style={{ display:"flex", gap:8, flexShrink:0 }}>
            {!isMobile && <button style={C.btnSec} onClick={()=>{ setTelaInicial("kanban"); setView("kanban"); }}>Kanban</button>}
            {perm.podeEditar && <button style={C.btn} onClick={openNew}>{isMobile ? "+ Novo" : "+ Novo cliente"}</button>}
          </div>
        </div>
        <ListaDeSelecao isMobile={isMobile} itens={itensLista} nomeDoItem={["cliente", "clientes"]}
          placeholder={isMobile ? "Procurar cliente…" : "Procurar cliente pelo nome, CPF/CNPJ, cidade ou obra…"}
          aoEscolher={(it) => openDetail(it.cliente)}
          vazio="Nenhum cliente cadastrado." />
      </div>
    );
  }

  // ── DETALHE ─────────────────────────────────────────────────
  if (view === "detail" && sel && servicoId && typeof ServicoDoProjeto === "function") {
    const clienteS = data.clientes.find(c => c.id === sel.id) || sel;
    const orcS = (data.orcamentosProjeto || []).find(o => o.id === servicoId);
    if (orcS) return (
      <ServicoDoProjeto orc={orcS} cliente={clienteS} data={data} save={save} isMobile={isMobile}
        onVoltar={() => { setServicoId(null); setAbaCliente("projetos"); }}
        onAbrirOrcamento={(c, orc, modo) => { setAbrindoOrcamento(true); onAbrirOrcamento(c, orc, modo); }} />
    );
  }
  if (view === "detail" && sel) {
    const cliente = data.clientes.find(c => c.id === sel.id) || sel;
    const iniciais = cliente.nome.split(" ").map(n=>n[0]).slice(0,2).join("").toUpperCase();
    const corAv = cliente.tipo==="PJ"?"#7c3aed":"#2563eb";
    const col = COLUNAS.find(x=>x.key===colunaDoCliente(cliente))||COLUNAS[0];

    const VKD = { fundo:"#fafafb", grafite:"#111827", cobre:AZUL_VK, cobreClaro:"#eef5ff", inkSoft:"#4b5563" };
    const SYS_FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
    return (
      <div className="vk-client-detail" data-vk-ui="1" style={{ padding: isMobile ? "16px" : "28px 32px", background:VKD.fundo, minHeight:"100%", fontFamily:SYS_FONT }}>
        <style>{`
          .vk-client-detail input:hover, .vk-client-detail select:hover, .vk-client-detail textarea:hover {
            border-color:${AZUL_VK} !important;
          }
          .vk-client-detail input:focus, .vk-client-detail select:focus, .vk-client-detail textarea:focus,
          .vk-client-detail button:focus-visible {
            border-color:${AZUL_VK} !important;
            box-shadow:0 0 0 3px rgba(4,116,244,0.18);
            outline:none;
          }
        `}</style>
        <div style={{ maxWidth:VK_PAGINA_MAX, margin:0 }}>
          {/* Header */}
          <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:24, flexWrap:"wrap" }}>
            <button style={{ background:"none", border:"none", color:VKD.inkSoft, cursor:"pointer", fontFamily:"inherit", fontSize:13 }} onClick={()=>{ setView(telaInicial); setAbaCliente("cadastro"); }}>← Voltar</button>
          </div>

          {/* Cliente Info — só o nome */}
          <div style={{ display:"flex", alignItems:"center", gap:14, marginBottom:28 }}>
            <div style={{ width: isMobile ? 48 : 56, height: isMobile ? 48 : 56, borderRadius:14, background:VKD.cobreClaro, color:VKD.cobre, display:"flex", alignItems:"center", justifyContent:"center", fontSize: isMobile ? 16 : 20, fontWeight:600, flexShrink:0, fontFamily:SYS_FONT }}>{iniciais}</div>
            <div style={{ fontFamily:SYS_FONT, fontSize: isMobile ? 19 : 23, fontWeight:700, color:VKD.grafite, overflow:"hidden", textOverflow:"ellipsis", letterSpacing:"-0.01em" }}>{cliente.nome}</div>
          </div>

          {/* Navegação de abas com cards */}
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: isMobile ? 12 : 16, marginBottom:28 }}>
            {[
              { id:"cadastro", titulo:"Cadastro" },
              { id:"projetos", titulo:"Projetos" },
              { id:"obras", titulo:"Obras" },
            ].map(aba => (
              <button
                key={aba.id}
                onClick={() => setAbaCliente(aba.id)}
                style={{
                  border: abaCliente === aba.id ? `1.5px solid ${VKD.cobre}` : "1.5px solid rgba(38,36,33,0.16)",
                  borderRadius: 16,
                  padding: "20px",
                  background: "#fff",
                  boxShadow: abaCliente === aba.id ? "0 0 0 3px rgba(4,116,244,0.16)" : "none",
                  cursor: "pointer",
                  fontFamily: SYS_FONT,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  transition: "all 0.2s ease",
                }}
                onMouseEnter={e => {
                  if (abaCliente !== aba.id) {
                    e.currentTarget.style.borderColor = AZUL_VK;
                    e.currentTarget.style.boxShadow = "0 1px 3px rgba(38,36,33,0.08)";
                  }
                }}
                onMouseLeave={e => {
                  if (abaCliente !== aba.id) {
                    e.currentTarget.style.borderColor = "rgba(38,36,33,0.16)";
                    e.currentTarget.style.boxShadow = "none";
                  }
                }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: abaCliente === aba.id ? VKD.cobre : VKD.grafite }}>{aba.titulo}</div>
              </button>
            ))}
          </div>

        {/* Conteúdo da aba selecionada */}
        {abaCliente === "cadastro" && (
          <CadastroPanel
            cliente={cliente}
            data={data}
            waLink={waLink}
            isMobile={isMobile}
            colunaAtual={colunaDoCliente(cliente)}
            onEditar={()=>openEdit(cliente)}
            onRemover={()=>removeCliente(cliente.id)}
            onMoverColuna={v=>moverCliente(cliente.id, v)}
          />
        )}

        {abaCliente === "projetos" && (
          <>
            <ProjetosPanel cliente={cliente} data={data} save={save} onAbrirOrcamento={(c, orc, modo) => { setAbrindoOrcamento(true); onAbrirOrcamento(c, orc, modo); }}
              onAbrirServico={(orc) => setServicoId(orc.id)} />
            {/* Projetar (teste-projeto.jsx): desenhos deste cliente — só a empresa piloto vê */}
            {typeof TpProjetosDoCliente === "function" && <TpProjetosDoCliente key={cliente.id} cliente={cliente} data={data} save={save} />}
          </>
        )}

        {abaCliente === "obras" && (
          <GestaoObraPanel cliente={cliente} data={data} save={save} isMobile={isMobile} />
        )}
        </div>
      </div>
    );
  }

  // ── FORMULÁRIO ───────────────────────────────────────────────
  // Paleta oficial do Vicke (grafite + cobre) — ver memória de projeto
  // "vicke_paleta_cores". Técnica visual herdada do teste com o Morada do
  // Sol (fundo levemente colorido, borda neutra translúcida, foco com glow,
  // seções em uppercase com cor de destaque), mas cores próprias do Vicke.
  const VK = {
    fundo:      "#fafafb",
    grafite:    "#111827",
    cobre:      AZUL_VK,
    cobreClaro: "#eef5ff",
    ink:        "#111827",
    inkSoft:    "#4b5563",
  };
  // Cliente final ou empreendimento: o mesmo cadastro, perguntas diferentes.
  const ehEmp = !!(form.servicos || {}).empreendimento;
  const emp = { tipo:"Residencial", implantacao:"Horizontal", unidades:"", area:"", padrao:"Médio", matricula:"", ...(form.empreendimento || {}) };
  const setEmp = (k, v) => setForm({ ...form, empreendimento: { ...emp, [k]: v } });
  const FC = {
    input:  { border:"1.5px solid rgba(38,36,33,0.16)", borderRadius:9, height:46, padding:"0 14px", fontSize:15, color:"#111827", outline:"none", background:"#fff", fontFamily:"'Inter', system-ui, sans-serif", width:"100%", boxSizing:"border-box" },
    label:  { fontSize:12, color:"#4b5563", fontWeight:600, display:"block", marginBottom:6 },
    secTit: { fontSize:12.5, fontWeight:700, color:"#111827", marginBottom:16 },
    btn:    { background:VK.grafite, color:"#fff", border:"none", borderRadius:9, height:48, padding:"0 24px", fontSize:15, fontWeight:600, cursor:"pointer", fontFamily:"'Inter', system-ui, sans-serif" },
    btnSec: { background:"#fff", color:"#111827", boxShadow:"inset 0 0 0 1.5px rgba(38,36,33,0.16)", border:"none", borderRadius:9, height:42, padding:"0 20px", fontSize:13.5, fontWeight:600, cursor:"pointer", fontFamily:"'Inter', system-ui, sans-serif" },
    btnGhost: { background:"none", border:"none", color:VK.inkSoft, cursor:"pointer", fontFamily:"'Inter', system-ui, sans-serif", fontSize:13 },
    divider: { border:"none", borderTop:"1px solid rgba(38,36,33,0.1)", margin:"22px 0" },
  };
  return (
    <div data-vk-ui="1" style={{ padding: isMobile ? "24px 16px 60px" : "40px 32px", background:VK.fundo, minHeight:"100%", fontFamily:"'Inter', system-ui, -apple-system, sans-serif" }}>
      <style>{`
        .vk-fc-input:hover, .vk-fc-tipo:hover { border-color:#0474f4 !important; }
        .vk-fc-input:focus { border-color:#0474f4 !important; box-shadow:0 0 0 3px rgba(4,116,244,0.18); outline:none; }
        .vk-fc-tipo.ativo { border-color:#0474f4 !important; background:#fff !important; box-shadow:0 0 0 2px rgba(4,116,244,0.16); }
        .vk-fc-check { accent-color:#111827; }
      `}</style>
      <div style={{ maxWidth:640, margin:"0 auto", background:"#fff", borderRadius:16, padding: isMobile ? "22px 18px 26px" : "28px 26px 32px", boxShadow:"0 18px 50px -28px rgba(38,36,33,0.35)" }}>
        <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:8 }}>
          <button style={FC.btnGhost} onClick={()=>setView(telaInicial)}>← Voltar</button>
        </div>
        <div style={{ fontFamily:"'Inter', system-ui, sans-serif", fontSize:24, fontWeight:800, letterSpacing:"-0.02em", color:VK.grafite, margin:"0 0 8px" }}>{form.id ? (ehEmp ? "Editar empreendimento" : "Editar cliente") : (ehEmp ? "Novo empreendimento" : "Novo cliente")}</div>
        {/* Cliente final ou empreendimento do escritório. Não é um detalhe do
            cadastro: muda o que se pergunta. Cliente tem CPF, representante e
            contatos; empreendimento é um imóvel — tipo, unidades, metragem,
            padrão e matrícula. O financeiro lê este mesmo tique para saber que
            o dinheiro dele é investimento, não resultado do mês. */}
        <div style={{ marginBottom:16, marginTop:20 }}>
          <div style={FC.secTit}>O que é este cadastro</div>
          <div style={{ display:"flex", gap:8 }}>
            {[[false,"Cliente final"],[true,"Empreendimento"]].map(([v,l])=>(
              <button key={String(v)} className={"vk-fc-tipo" + (ehEmp===v ? " ativo" : "")}
                onClick={()=>setForm({...form, servicos:{...(form.servicos||{}), empreendimento:v}})}
                style={{ border:"1.5px solid rgba(38,36,33,0.14)", borderRadius:10, height:42, padding:"0 18px", fontSize:13.5, fontWeight:600, background:"#fff", color:VK.grafite, cursor:"pointer", fontFamily:"'Inter', system-ui, sans-serif" }}>{l}</button>
            ))}
          </div>
          {ehEmp && (
            <div style={{ fontSize:11.5, color:"#4b5563", marginTop:8 }}>
              Construção para venda. O investimento não entra no resultado do mês; o lucro aparece quando vende.
            </div>
          )}
        </div>
        {/* ── Empreendimento: o cadastro é do imóvel ─────────────── */}
        {ehEmp && (
          <>
            <hr style={FC.divider} />
            <div style={{ marginBottom:16 }}>
              <div style={FC.secTit}>Dados principais</div>
              <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "2fr 1fr", gap:12, marginBottom:12 }}>
                <div><label style={FC.label}>Nome do empreendimento</label><input className="vk-fc-input" style={FC.input} value={form.nome} onChange={e=>setForm({...form,nome:e.target.value})} placeholder="ex.: Residencial Jardim Europa" /></div>
                <div><label style={FC.label}>Matrícula</label><input className="vk-fc-input" style={FC.input} value={emp.matricula} onChange={e=>setEmp("matricula",e.target.value)} placeholder="nº da matrícula" /></div>
              </div>
              <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "1fr 1fr 1fr 1fr", gap:12, marginBottom:12 }}>
                <div>
                  <label style={FC.label}>Tipo</label>
                  <Selecao className="vk-fc-input" style={{...FC.input,cursor:"pointer"}} value={emp.tipo} onChange={e=>setEmp("tipo",e.target.value)}>
                    {["Residencial","Comercial","Misto"].map(v=><option key={v}>{v}</option>)}
                  </Selecao>
                </div>
                <div>
                  <label style={FC.label}>Implantação</label>
                  <Selecao className="vk-fc-input" style={{...FC.input,cursor:"pointer"}} value={emp.implantacao} onChange={e=>setEmp("implantacao",e.target.value)}>
                    {["Horizontal","Vertical"].map(v=><option key={v}>{v}</option>)}
                  </Selecao>
                </div>
                <div><label style={FC.label}>Unidades</label><input className="vk-fc-input" style={FC.input} inputMode="numeric" value={emp.unidades} onChange={e=>setEmp("unidades",e.target.value)} placeholder="quantas" /></div>
                <div><label style={FC.label}>Metragem (m²)</label><input className="vk-fc-input" style={FC.input} inputMode="decimal" value={emp.area} onChange={e=>setEmp("area",e.target.value)} placeholder="área construída" /></div>
              </div>
              <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap:12, marginBottom:12 }}>
                <div>
                  <label style={FC.label}>Padrão</label>
                  <Selecao className="vk-fc-input" style={{...FC.input,cursor:"pointer"}} value={emp.padrao} onChange={e=>setEmp("padrao",e.target.value)}>
                    {["MCMV","Médio","Alto"].map(v=><option key={v}>{v}</option>)}
                  </Selecao>
                </div>
                <div><label style={FC.label}>Início</label><input className="vk-fc-input" style={FC.input} type="date" value={form.desde} onChange={e=>setForm({...form,desde:e.target.value})} /></div>
              </div>
              <label style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer",fontSize:13,color:VK.inkSoft}}>
                <input className="vk-fc-check" type="checkbox" checked={form.ativo} onChange={e=>setForm({...form,ativo:e.target.checked})} /> Em andamento
              </label>
            </div>
          </>
        )}
        {/* Documentos do cliente lidos pela IA preenchem os campos abaixo (cadastro-ia.jsx) */}
        {!ehEmp && typeof LeitorDeCadastro === "function" && (
          <div style={{ marginBottom:16 }}>
            <LeitorDeCadastro form={form} setForm={setForm} isMobile={isMobile} />
          </div>
        )}
        {!ehEmp && (
        <div style={{ marginBottom:16 }}>
          <div style={FC.secTit}>Tipo de pessoa</div>
          <div style={{ display:"flex", gap:8 }}>
            {[["PF","Pessoa física"],["PJ","Pessoa jurídica"]].map(([v,l])=>(
              <button key={v} className={"vk-fc-tipo" + (form.tipo===v ? " ativo" : "")} onClick={()=>setForm({...form,tipo:v})}
                style={{ border:"1.5px solid rgba(38,36,33,0.14)", borderRadius:10, height:42, padding:"0 18px", fontSize:13.5, fontWeight:600, background:"#fff", color:VK.grafite, cursor:"pointer", fontFamily:"'Inter', system-ui, sans-serif" }}>{l}</button>
            ))}
          </div>
        </div>
        )}
        {!ehEmp && <hr style={FC.divider} />}
        {!ehEmp && (
        <div style={{ marginBottom:16 }}>
          <div style={FC.secTit}>Dados principais</div>
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap:12, marginBottom:12 }}>
            <div><label style={FC.label}>{form.tipo==="PJ"?"Razão social":"Nome completo"}</label><input className="vk-fc-input" data-tutorial-id="cliente-nome" style={FC.input} value={form.nome} onChange={e=>setForm({...form,nome:e.target.value})} /></div>
            <div><label style={FC.label}>{form.tipo==="PJ"?"CNPJ":"CPF"}</label><input className="vk-fc-input" style={FC.input} value={form.cpfCnpj} onChange={e=>setForm({...form,cpfCnpj:e.target.value})} /></div>
          </div>
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap:12, marginBottom:12 }}>
            <div><label style={FC.label}>E-mail</label><input className="vk-fc-input" style={FC.input} type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} /></div>
            <div><label style={FC.label}>Cliente desde</label><input className="vk-fc-input" style={FC.input} type="date" value={form.desde} onChange={e=>setForm({...form,desde:e.target.value})} /></div>
          </div>
          {/* Quem assina pelo cliente — é o que sai no preâmbulo dos contratos. */}
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "2fr 1fr", gap:12, marginBottom:12 }}>
            <div>
              <label style={FC.label}>Representante legal</label>
              <input className="vk-fc-input" style={FC.input} value={form.representanteNome || ""} onChange={e=>setForm({...form,representanteNome:e.target.value})} placeholder={form.tipo==="PJ" ? "quem assina pela empresa" : "deixe em branco se assina o próprio"} />
            </div>
            <div>
              <label style={FC.label}>CPF do representante</label>
              <input className="vk-fc-input" style={FC.input} value={form.representanteCpf || ""} onChange={e=>setForm({...form,representanteCpf:e.target.value})} placeholder="000.000.000-00" />
            </div>
          </div>
          <div style={{ fontSize:11.5, color:"#4b5563", marginBottom:12 }}>Usado no preâmbulo e na assinatura dos contratos gerados.</div>
          <label style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer",fontSize:13,color:VK.inkSoft}}>
            <input className="vk-fc-check" type="checkbox" checked={form.ativo} onChange={e=>setForm({...form,ativo:e.target.checked})} /> Cliente ativo
          </label>
        </div>
        )}
        <hr style={FC.divider} />
        <div style={{ marginBottom:16 }}>
          <div style={FC.secTit}>Endereço</div>
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "1fr 1fr 1fr", gap:10, marginBottom:10 }}>
            <div><label style={FC.label}>CEP</label><input className="vk-fc-input" style={FC.input} value={form.cep} onChange={e=>{setForm({...form,cep:e.target.value});buscarCEP(e.target.value);}} placeholder="00000-000" /></div>
            <div><label style={FC.label}>Número</label><input className="vk-fc-input" style={FC.input} value={form.numero} onChange={e=>setForm({...form,numero:e.target.value})} /></div>
            {!isMobile && <div><label style={FC.label}>Complemento</label><input className="vk-fc-input" style={FC.input} value={form.complemento} onChange={e=>setForm({...form,complemento:e.target.value})} /></div>}
          </div>
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr 1fr", gap:10, marginBottom:10 }}>
            <div><label style={FC.label}>Logradouro</label><input className="vk-fc-input" style={FC.input} value={form.logradouro} onChange={e=>setForm({...form,logradouro:e.target.value})} /></div>
            {isMobile && <div><label style={FC.label}>Complemento</label><input className="vk-fc-input" style={FC.input} value={form.complemento} onChange={e=>setForm({...form,complemento:e.target.value})} /></div>}
            <div><label style={FC.label}>Bairro</label><input className="vk-fc-input" style={FC.input} value={form.bairro} onChange={e=>setForm({...form,bairro:e.target.value})} /></div>
            <div><label style={FC.label}>Cidade</label><input className="vk-fc-input" style={FC.input} value={form.cidade} onChange={e=>setForm({...form,cidade:e.target.value})} /></div>
          </div>
          <div style={{maxWidth:120}}><label style={FC.label}>Estado</label><Selecao className="vk-fc-input" style={{...FC.input,cursor:"pointer"}} value={form.estado} onChange={e=>setForm({...form,estado:e.target.value})}>{ESTADOS_BR.map(e=><option key={e}>{e}</option>)}</Selecao></div>
        </div>
        {!ehEmp && <hr style={FC.divider} />}
        {!ehEmp && (
        <div style={{ marginBottom:20 }}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
            <div style={FC.secTit}>Contatos</div>
            <button style={FC.btnSec} onClick={()=>setForm({...form,contatos:[...form.contatos,{id:uid(),nome:"",telefone:"",cargo:"",whatsapp:false}]})}>+ Adicionar</button>
          </div>
          {form.contatos?.map((ct,i)=>(
            <div key={ct.id} style={{border:"1px dashed rgba(38,36,33,0.18)",borderRadius:10,padding:"14px",marginBottom:10}}>
              <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "1fr 1fr 1fr", gap:10, marginBottom:10 }}>
                <div style={isMobile ? { gridColumn:"1 / -1" } : {}}><label style={FC.label}>Nome</label><input className="vk-fc-input" style={FC.input} value={ct.nome} onChange={e=>setForm({...form,contatos:form.contatos.map((x,j)=>j===i?{...x,nome:e.target.value}:x)})} /></div>
                <div><label style={FC.label}>Telefone</label><input className="vk-fc-input" style={FC.input} value={ct.telefone} onChange={e=>setForm({...form,contatos:form.contatos.map((x,j)=>j===i?{...x,telefone:e.target.value}:x)})} /></div>
                <div><label style={FC.label}>Cargo</label><input className="vk-fc-input" style={FC.input} value={ct.cargo} onChange={e=>setForm({...form,contatos:form.contatos.map((x,j)=>j===i?{...x,cargo:e.target.value}:x)})} /></div>
              </div>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <label style={{display:"flex",alignItems:"center",gap:6,cursor:"pointer",fontSize:13,color:VK.inkSoft}}>
                  <input className="vk-fc-check" type="checkbox" checked={ct.whatsapp} onChange={e=>setForm({...form,contatos:form.contatos.map((x,j)=>j===i?{...x,whatsapp:e.target.checked}:x)})} />
                  <span style={{color:"#111827"}}>WhatsApp</span>
                </label>
                {form.contatos.length>1&&<button style={{...FC.btnGhost,color:"#dc2626",fontSize:12}} onClick={()=>setForm({...form,contatos:form.contatos.filter((_,j)=>j!==i)})}>Remover</button>}
              </div>
            </div>
          ))}
        </div>
        )}
        <hr style={FC.divider} />
        <div style={{marginBottom:28}}>
          <div style={FC.secTit}>Observações internas</div>
          <textarea className="vk-fc-input" style={{...FC.input, height:"auto", padding:"12px 14px", resize:"vertical"}} value={form.observacoes} onChange={e=>setForm({...form,observacoes:e.target.value})} rows={3} />
        </div>
        <div style={{display:"flex",gap:10,justifyContent:"flex-end"}}>
          <button style={FC.btnSec} onClick={()=>setView(telaInicial)}>Cancelar</button>
          <button data-tutorial-id="cliente-salvar" style={FC.btn} onClick={saveCliente}>{form.id ? "Salvar alterações" : (ehEmp ? "Cadastrar empreendimento" : "Cadastrar cliente")}</button>
        </div>
      </div>
    </div>
  );
}

// ── Painel "Projetos" — lista orçamentos/projetos do cliente ─────
// Um projeto com proposta enviada abre a PROPOSTA, não o formulário: quem
// entra aqui quer rever o que foi mandado ao cliente, e reabrir no editor
// dava a impressão de que a proposta tinha sumido. Editar continua a um
// clique, no botão ao lado — e dentro do visualizador.
function ProjetosPanel({ cliente, data, save, onAbrirOrcamento, onAbrirServico }) {
  const orcamentos = (data.orcamentosProjeto || []).filter(o => o.clienteId === cliente.id);
  const [vendo, setVendo] = useState(null);
  const [ganhando, setGanhando] = useState(null);
  const [ganhoVersao, setGanhoVersao] = useState(null);
  const [contratoDe, setContratoDe] = useState(null); // id do orçamento ganho com o contrato aberto
  const perm = typeof getPermissoes === "function" ? getPermissoes("projetos") : { podeEditar: true, podeExcluir: true };
  const statusOrc = {
    rascunho: { label: "Rascunho", cor: "#9ca3af" },
    aberto:   { label: "Aberto",   cor: "#2563eb" },
    ganho:    { label: "Ganho",    cor: "#10b981" },
    perdido:  { label: "Perdido",  cor: "#dc2626" },
  };
  const fmtBRL = (v) => "R$ " + (Number(v) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const acao = (cor) => ({ background: "none", border: "none", padding: 0, cursor: "pointer",
    fontFamily: "inherit", fontSize: 11.5, color: cor || "#6b7280" });
  const ultimaProposta = (o) => (o.propostas && o.propostas.length > 0 ? o.propostas[o.propostas.length - 1] : null);
  // Mesmo valor que a lista de Orçamentos mostra: o da proposta enviada
  // quando existe, senão o do cálculo.
  const valorDoProjeto = (o) => {
    // a mesma conta da lista de Orçamentos: a engenharia só soma quando foi
    // incluída (o cálculo guarda precoEng mesmo quando ficou de fora)
    if (typeof orcValorTotal === "function") return Number(orcValorTotal(o)) || 0;
    const ult = ultimaProposta(o);
    if (ult) {
      if (ult.valorTotalExibido != null) return Number(ult.valorTotalExibido) || 0;
      const arq = ult.arqEdit != null ? ult.arqEdit : (ult.calculo?.precoArq || 0);
      const eng = ult.engEdit != null ? ult.engEdit : (ult.calculo?.precoEng || 0);
      return (Number(arq) || 0) + (Number(eng) || 0);
    }
    return (o.resultado?.precoArq || 0) + (o.resultado?.precoEng || 0);
  };
  const dataCurta = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    return isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR");
  };

  // Ganho, perdido e excluir: as mesmas ações da lista de Orçamentos, aqui
  // na linha do projeto. Quem acompanha um cliente decide o desfecho olhando
  // para ele, e ter que ir até o outro módulo para isso é caminho a mais.
  const iVerSeguro = (lista, i) => (i >= 0 && i < lista.length ? i : lista.length - 1);
  const gravar = (novos, extra) => save({ ...data, orcamentosProjeto: novos, ...(extra || {}) }).catch(console.error);

  async function marcarPerdido(orc) {
    const todos = data.orcamentosProjeto || [];
    const agora = new Date().toISOString();
    if (orc.status === "perdido") {
      const ok = await dialogo.confirmar({ titulo: "Reabrir este projeto?", confirmar: "Reabrir" });
      if (!ok) return;
      return gravar(todos.map(o => o.id === orc.id ? { ...o, status: "rascunho", concluidoEm: null } : o));
    }
    // era ganho com recebimento lançado: o lançamento sai junto
    const volta = typeof lancamentosSemOrcamento === "function" ? lancamentosSemOrcamento(data, orc.id) : { removidos: [] };
    if (volta.trava) { dialogo.alertar({ titulo: /fechado/.test(volta.trava) ? "Mês fechado" : "Desfaça a permuta antes", mensagem: volta.trava, tipo: "aviso" }); return; }
    const avisoVolta = typeof avisoDoOrcamentoQueVolta === "function" ? avisoDoOrcamentoQueVolta(volta, data, orc.id) : "";
    const ok = await dialogo.confirmar({ titulo: `Marcar ${orc.id} como Perdido?`, ...(avisoVolta ? { mensagem: avisoVolta } : {}), confirmar: "Marcar como perdido" });
    if (!ok) return;
    gravar(todos.map(o => o.id === orc.id ? { ...o, status: "perdido", concluidoEm: o.concluidoEm || agora } : o),
      (volta.removidos.length || volta.devolvidos || volta.permutaMexeu) ? { lancamentos: volta.lancamentos, ...(volta.permutaMexeu ? { obras: volta.obras } : {}) } : undefined);
  }

  async function excluirProjeto(orc) {
    if (!perm.podeExcluir) {
      dialogo.alertar({ titulo: "Acesso restrito", mensagem: "Apenas administradores podem excluir orçamentos.", tipo: "aviso" });
      return;
    }
    const volta = typeof lancamentosSemOrcamento === "function" ? lancamentosSemOrcamento(data, orc.id) : { removidos: [] };
    if (volta.trava) { dialogo.alertar({ titulo: /fechado/.test(volta.trava) ? "Mês fechado" : "Desfaça a permuta antes", mensagem: volta.trava, tipo: "aviso" }); return; }
    const avisoVolta = typeof avisoDoOrcamentoQueVolta === "function" ? avisoDoOrcamentoQueVolta(volta, data, orc.id) : "";
    const ok = await dialogo.confirmar({
      titulo: `Excluir orçamento ${orc.id}?`,
      mensagem: "Esta ação não pode ser desfeita." + (avisoVolta ? " " + avisoVolta : ""),
      confirmar: "Excluir", destrutivo: true,
    });
    if (!ok) return;
    gravar((data.orcamentosProjeto || []).filter(o => o.id !== orc.id), (volta.removidos.length || volta.devolvidos || volta.permutaMexeu) ? { lancamentos: volta.lancamentos, ...(volta.permutaMexeu ? { obras: volta.obras } : {}) } : undefined);
  }

  // Ganhar abre o mesmo modal de fechamento da lista de Orçamentos — escopo,
  // valores e condição de pagamento — e, como lá, nasce um projeto na etapa
  // de briefing.
  function confirmarGanho(fechamento) {
    const orc = ganhando;
    if (!orc) return;
    const agora = new Date().toISOString();
    // Fica só a versão que o cliente aceitou; o PDF das outras sai do storage.
    const props = orc.propostas || [];
    const iVer = typeof ganhoVersao === "number" && props[iVerSeguro(props, ganhoVersao)] ? iVerSeguro(props, ganhoVersao) : props.length - 1;
    const fechada = props[iVer] || null;
    const projetos = data.projetos || [];
    // o projeto que já virou obra (finalizado) não volta para Em Andamento
    const novosProjetos = projetos.some(p => p.orcId === orc.id) || (data.obras || []).some(o => o && o.orcId === orc.id) ? projetos : [...projetos, {
      id: "PRJ-" + Date.now(), orcId: orc.id, clienteId: orc.clienteId,
      tipo: orc.tipo, subtipo: orc.subtipo, padrao: orc.padrao, tamanho: orc.tamanho,
      referencia: orc.referencia || "", areaTotal: orc.resultado?.areaTotal || 0,
      colunaEtapa: "briefing", criadoEm: agora,
    }];
    let novos = (data.orcamentosProjeto || []).map(o => o.id === orc.id ? {
      ...o, status: "ganho", concluidoEm: o.concluidoEm || agora, ganhoEm: o.ganhoEm || agora,
      ...(fechada ? { propostas: [fechada], ultimaPropostaEm: fechada.enviadaEm || o.ultimaPropostaEm } : {}),
      fechamento: { ...fechamento,
        versaoFechada: fechada ? (typeof rotuloDaVersao === "function" ? rotuloDaVersao(props, iVer) : fechada.versao) : "",
        fechadoEm: agora },
    } : o);
    // Parcela paga em permuta: a conta a pagar em permuta nasce na obra (ou
    // a compra que já estava lá passa a pagar o projeto).
    const perm = typeof aplicarPermutasDoGanho === "function" ? aplicarPermutasDoGanho(data, novos.find(o => o.id === orc.id)) : null;
    if (perm && perm.erro) {
      if (typeof dialogo !== "undefined" && dialogo.alertar) dialogo.alertar({ titulo: "Não deu para gravar a permuta", mensagem: perm.erro, tipo: "aviso" });
      return;
    }
    if (perm && perm.mudou) novos = novos.map(o => (o.id === orc.id ? perm.orcamento : o));
    const dataComPermuta = perm && perm.mudou ? { ...data, obras: perm.obras, lancamentos: perm.lancamentos } : data;
    // Parcela que o cliente já pagou: entra agora no financeiro do escritório.
    const recebido = typeof lancamentosComGanhoRecebido === "function"
      ? lancamentosComGanhoRecebido(dataComPermuta, novos.find(o => o.id === orc.id)) : { novos: [] };
    if (recebido.erro) {
      if (typeof dialogo !== "undefined" && dialogo.alertar) dialogo.alertar({ titulo: "Não deu para lançar o recebimento", mensagem: recebido.erro, tipo: "aviso" });
      return;
    }
    const comRecebido = recebido.novos && recebido.novos.length;
    // Só agora, com o Ganho validado, o PDF das outras versões sai do storage
    // (antes saía mesmo quando o Ganho parava no aviso acima).
    if (typeof esquecerArquivoDaProposta === "function") {
      props.forEach((p, i) => { if (i !== iVer) esquecerArquivoDaProposta(p); });
    }
    setGanhando(null);
    if (typeof toast !== "undefined" && toast.sucesso) toast.sucesso(comRecebido
      ? "Orçamento ganho · recebimento lançado no financeiro do escritório" : "Orçamento marcado como ganho");
    Promise.resolve(gravar(novos, { projetos: novosProjetos,
      ...(perm && perm.mudou ? { obras: perm.obras, lancamentos: perm.lancamentos } : {}),
      ...(comRecebido ? { lancamentos: recebido.lancamentos } : {}) }))
      .then(async () => {
        if (typeof dialogo === "undefined" || !dialogo.confirmar || typeof ModalContratoDoProjeto !== "function") return;
        const ok = await dialogo.confirmar({ titulo: "Gerar o contrato agora?",
          mensagem: "O contrato sai preenchido com os serviços e o fechamento deste orçamento, o cadastro do cliente e o do escritório. Também dá para gerar depois, no botão Contrato do projeto.",
          confirmar: "Gerar contrato", cancelar: "Agora não" });
        if (ok) setContratoDe(orc.id);
      });
  }

  return (
    <div style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "16px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color:"#111827" }}>Projetos</div>
          <div style={{ fontSize: 12, color:"#4b5563" }}>{orcamentos.length} projeto{orcamentos.length !== 1 ? "s" : ""}</div>
        </div>
        <button style={C.btn} onClick={() => onAbrirOrcamento(cliente, null, "novo")}>+ Novo projeto</button>
      </div>

      {orcamentos.length === 0 ? (
        <div style={{ padding: "20px", textAlign: "center", color:"#4b5563", fontSize: 12.5, border: "1px dashed rgba(38,36,33,0.18)", borderRadius: 9, background: "#fafafa" }}>
          Nenhum projeto cadastrado.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {orcamentos.map(orc => {
            const sts = statusOrc[orc.status] || statusOrc.rascunho;
            const prop = ultimaProposta(orc);
            const valor = valorDoProjeto(orc);
            const abrir = (indice) => {
              // ganho: entra no módulo do serviço (servico-projeto.jsx)
              if (orc.status === "ganho" && onAbrirServico && typeof ServicoDoProjeto === "function" && typeof indice !== "number") { onAbrirServico(orc); return; }
              if (prop) {
                const lista = orc.propostas || [];
                const i = typeof indice === "number" && lista[indice] ? indice : lista.length - 1;
                setVendo({ ...lista[i], clienteNome: cliente.nome || "Cliente", _orcOrigem: orc });
                return;
              }
              onAbrirOrcamento(cliente, orc, "editar");
            };
            const detalhes = [
              orc.referencia && orc.referencia !== "(sem referência)" ? orc.referencia : "",
              orc.padrao ? `Padrão: ${orc.padrao}` : "",
              prop ? `Proposta ${typeof rotuloDaVersao === "function" ? rotuloDaVersao(orc.propostas || [], (orc.propostas || []).length - 1) : (prop.versao || "v1")}${dataCurta(orc.ultimaPropostaEm || prop.enviadaEm) ? " de " + dataCurta(orc.ultimaPropostaEm || prop.enviadaEm) : ""}` : "Sem proposta enviada",
            ].filter(Boolean);
            return (
              <div
                key={orc.id}
                onClick={() => abrir()}
                data-vk-prj-linha={orc.id}
                title={orc.status === "ganho" ? "Abrir o serviço" : prop ? "Ver a proposta enviada" : "Abrir o orçamento"}
                style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 12, padding: "12px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, cursor: "pointer", transition: "border-color 0.15s, box-shadow 0.15s", backgroundColor: "#fff" }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = AZUL_VK; e.currentTarget.style.boxShadow = "0 0 0 3px rgba(4,116,244,0.12)"; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor="rgba(38,36,33,0.14)"; e.currentTarget.style.boxShadow="none"; }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color:"#111827", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <span>{orc.tipo || "Projeto"}{orc.subtipo ? ` — ${orc.subtipo}` : ""}</span>
                    {prop && (
                      <span style={{ fontSize: 11, color: AZUL_VK, fontWeight: 600 }}>
                        📄 {orc.propostas.length > 1 ? `${orc.propostas.length} versões` : "proposta"}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 11, color:"#4b5563", marginTop: 4, display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize:12, color: sts.cor, fontWeight:600 }}>{sts.label}</span>
                    {detalhes.map((t, k) => <span key={k}>{t}</span>)}
                  </div>
                </div>
                {/* O valor é o que a pessoa vem buscar: fica na linha, à
                    direita, do mesmo jeito que na lista de Orçamentos. */}
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", whiteSpace: "nowrap" }}>
                    {valor > 0 ? fmtBRL(valor) : "—"}
                  </div>
                  <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 5 }}>
                    {perm.podeEditar && orc.status !== "ganho" && (
                      <button onClick={(e) => { e.stopPropagation(); setGanhoVersao((orc.propostas || []).length - 1); setGanhando(orc); }} style={acao()}>Ganho</button>
                    )}
                    {orc.status === "ganho" && typeof ModalContratoDoProjeto === "function" && (
                      <button data-vk-prj-contrato="1" onClick={(e) => { e.stopPropagation(); setContratoDe(orc.id); }} style={acao("#0474f4")}>Contrato</button>
                    )}
                    {perm.podeEditar && (
                      <button onClick={(e) => { e.stopPropagation(); marcarPerdido(orc); }} style={acao()}>
                        {orc.status === "perdido" ? "Reabrir" : "Perdido"}
                      </button>
                    )}
                    {perm.podeEditar && (
                      <button onClick={(e) => { e.stopPropagation(); onAbrirOrcamento(cliente, orc, "editar"); }} style={acao()}>
                        Editar
                      </button>
                    )}
                    {perm.podeExcluir && (
                      <button onClick={(e) => { e.stopPropagation(); excluirProjeto(orc); }} style={acao("#dc2626")}>Excluir</button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* O mesmo visualizador da lista de Orçamentos: as páginas como foram
          enviadas, com o botão de baixar o PDF. */}
      {contratoDe && typeof ModalContratoDoProjeto === "function" && (() => {
        const o = (data.orcamentosProjeto || []).find(x => x.id === contratoDe);
        if (!o) return null;
        return (
          <ModalContratoDoProjeto orc={o} data={data} isMobile={typeof window !== "undefined" && window.innerWidth < 768}
            onClose={() => setContratoDe(null)}
            aoGuardar={perm.podeEditar ? (novo) => gravar((data.orcamentosProjeto || []).map(x => x.id === novo.id ? { ...x, contrato: novo.contrato } : x)) : null} />
        );
      })()}
      {ganhando && typeof ModalConfirmarGanho === "function" && (
        <ModalConfirmarGanho
          key={`ganho-${ganhando.id}-${ganhoVersao}`}
          orc={ganhando}
          indiceVersao={ganhoVersao}
          aoTrocarVersao={setGanhoVersao}
          onClose={() => setGanhando(null)}
          onConfirmar={confirmarGanho}
          fechamentos={typeof fechamentosDoEscritorio === "function" ? fechamentosDoEscritorio(data) : {}}
          dados={data} />
      )}

      {vendo && typeof PropostaVisualizer === "function" && (
        <PropostaVisualizer
          proposta={vendo}
          versoes={(vendo._orcOrigem || {}).propostas || []}
          aoTrocarVersao={(i) => setVendo((p) => {
            const lista = (p._orcOrigem || {}).propostas || [];
            return lista[i] ? { ...lista[i], clienteNome: p.clienteNome, _orcOrigem: p._orcOrigem } : p;
          })}
          aoExcluirVersao={perm.podeExcluir ? () => {
            const orc = vendo._orcOrigem || {};
            const lista = orc.propostas || [];
            const i = lista.findIndex(p => p.versao === vendo.versao && p.enviadaEm === vendo.enviadaEm);
            if (i < 0) return;
            if (typeof esquecerArquivoDaProposta === "function") esquecerArquivoDaProposta(lista[i]);
            const novo = orcSemVersao(orc, i);
            save({ ...data, orcamentosProjeto: (data.orcamentosProjeto || []).map(o => o.id === orc.id ? novo : o) })
              .catch(console.error);
            const resta = novo.propostas[novo.propostas.length - 1];
            setVendo(resta ? { ...resta, clienteNome: vendo.clienteNome, _orcOrigem: novo } : null);
          } : null}
          onFechar={() => setVendo(null)}
          onEditar={perm.podeEditar ? () => { const orc = vendo._orcOrigem; setVendo(null); if (orc) onAbrirOrcamento(cliente, orc, "editar"); } : undefined}
        />
      )}
    </div>
  );
}

// `obraInicial` + `onSairDaObra`: abre direto no detalhe de uma obra (menu
// lateral Obras) e o "Voltar" do detalhe devolve para quem chamou.
// ── Anel de progresso do custo ──────────────────────────────────
// É um MEDIDOR — uma razão contra um limite —, não uma pizza de duas fatias:
// a trilha é o custo estimado inteiro e o arco é o quanto dele já saiu. Por
// isso trilha e arco são o mesmo tom em intensidades diferentes.
//
// A cor sozinha não diz nada: o número no meio e as duas linhas ao lado
// carregam o dado. A cor só reforça a gravidade — azul enquanto sobra folga,
// âmbar chegando no limite, vermelho quando passou.
function AnelCusto({ progresso, tamanho }) {
  const p = progresso || { medivel: false, arco: 0, pct: 0, acima: false };
  const d = tamanho || 104;
  const grossura = Math.round(d * 0.13);
  const raio = (d - grossura) / 2;
  const volta = 2 * Math.PI * raio;
  // SPEC-VISUAL: a única cor fora do azul é o vermelho de ação destrutiva e
  // os fundos de alerta — sem fundo cobre, âmbar ou verde. Então são dois
  // estados, não três: azul enquanto está dentro do estimado, vermelho
  // quando passou. A faixa âmbar de "chegando no limite" saiu; quem avisa
  // que está apertado é o "Falta" ao lado, que é número, não cor.
  const tom = !p.medivel ? { arco: "rgba(38,36,33,0.16)", trilha: "rgba(38,36,33,0.10)" }
    : p.acima ? { arco: "#dc2626", trilha: "#fee2e2" }
    :           { arco: "#0474f4", trilha: "#eef5ff" };
  // arranca do topo e cresce no sentido do relógio
  const preenchido = volta * (p.arco / 100);
  return (
    <svg width={d} height={d} viewBox={`0 0 ${d} ${d}`} role="img"
      aria-label={p.medivel ? `${p.pct}% do custo estimado já foi gasto` : "sem estimativa para comparar"}>
      <circle cx={d / 2} cy={d / 2} r={raio} fill="none" stroke={tom.trilha} strokeWidth={grossura} />
      {p.medivel && p.arco > 0 && (
        <circle cx={d / 2} cy={d / 2} r={raio} fill="none" stroke={tom.arco} strokeWidth={grossura}
          strokeLinecap="round" strokeDasharray={`${preenchido} ${volta - preenchido}`}
          transform={`rotate(-90 ${d / 2} ${d / 2})`}
          style={{ transition: "stroke-dasharray .6s ease" }} />
      )}
      <text x={d / 2} y={d / 2} textAnchor="middle" dominantBaseline="central"
        style={{ fontSize: Math.round(d * 0.23), fontWeight: 700, fill: p.medivel ? "#111827" : "#6b7280", fontFamily: "inherit" }}>
        {p.medivel ? `${p.pct}%` : "—"}
      </text>
    </svg>
  );
}

// ── Folha de comprovantes ───────────────────────────────────────
// Um fornecedor, todos os comprovantes, uma folha só — para imprimir ou
// salvar em PDF de uma vez, em vez de abrir pagamento por pagamento.
//
// A técnica de impressão é a mesma do contrato: na hora de imprimir a folha
// sobe para o body, porque dentro dos painéis do app ela herdava larguras e
// recortes que cortavam o conteúdo nas laterais da página.
const CP_COMPROV_PRINT_CSS = `
@media print {
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; overflow: visible !important; }
  body[data-vk-imprimindo-comprov="1"] > *:not([data-vk-comprovantes="1"]) { display: none !important; }
  body[data-vk-imprimindo-comprov="1"] [data-vk-comprovantes="1"] {
    position: static !important; inset: auto !important; width: auto !important; max-width: none !important;
    max-height: none !important; margin: 0 !important; padding: 0 !important; overflow: visible !important; background: #fff !important;
  }
  [data-vk-comprovantes="1"] [data-vk-so-tela="1"] { display: none !important; }
  [data-vk-comprovantes="1"] [data-vk-pagamento="1"] { break-inside: avoid; page-break-inside: avoid; }
  [data-vk-comprovantes="1"] img { max-height: 200mm !important; }
  @page { size: A4; margin: 14mm 12mm; }
}
`;

function FolhaComprovantes({ folha, obraNome, escritorioNome, fmtBRL, aoFechar }) {
  const alvo = useRef(null);
  const [zip, setZip] = useState(null); // { fazendo, msg, erro }
  // Quais papéis vão na folha e no zip: comprovante e nota fiscal marcados,
  // boleto desmarcado — muda com um clique antes de imprimir ou baixar.
  const [tipos, setTipos] = useState(() => Object.fromEntries((typeof PAPEIS_DA_FOLHA !== "undefined" ? PAPEIS_DA_FOLHA : []).map(t => [t.id, t.padrao])));
  const arquivos = typeof arquivosDaFolha === "function" ? arquivosDaFolha(folha, tipos) : [];
  const contagem = { comprovante: folha.linhas.reduce((t, l) => t + (l.comprovantes || []).length, 0),
    nota: folha.notas || 0, boleto: folha.boletos || 0, entrega: folha.entregas || 0 };
  // Todos os papéis da folha num .zip — o que vai para a loja conferir. Cada
  // arquivo é baixado do armazenamento e entra com o nome que já tem (o
  // número do papel); o que não baixar fica listado, sem travar o resto.
  async function baixarZip() {
    if (!arquivos.length) return;
    setZip({ fazendo: true, msg: "Juntando " + arquivos.length + " arquivos…" });
    try {
      const JSZip = await carregarJSZip();
      const z = new JSZip();
      const falharam = [];
      for (const a of arquivos) {
        try {
          const r = await buscarPapel(a.url, a.nome);
          if (!r.ok) throw new Error("HTTP " + r.status);
          z.file(a.nome, await r.blob());
        } catch (e) { falharam.push(a.nome); }
      }
      if (falharam.length === arquivos.length) throw new Error("nenhum arquivo baixou");
      const blob = await z.generateAsync({ type: "blob" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = ("Comprovantes e notas - " + (folha.titulo || "fornecedor")).replace(/[\\/:*?"<>|]+/g, "-") + ".zip";
      document.body.appendChild(link); link.click();
      setTimeout(() => { try { URL.revokeObjectURL(link.href); link.remove(); } catch (e) {} }, 1500);
      setZip(falharam.length
        ? { erro: true, msg: `Zip baixado sem ${falharam.length === 1 ? "1 arquivo" : falharam.length + " arquivos"}: ${falharam.join(", ")}.` }
        : { msg: `Zip baixado com ${arquivos.length === 1 ? "1 arquivo" : arquivos.length + " arquivos"}.` });
    } catch (e) {
      setZip({ erro: true, msg: "Não consegui montar o zip (" + ((e && e.message) || "erro") + ")." });
    }
  }
  useEffect(() => {
    const tag = document.createElement("style");
    tag.setAttribute("data-vk-comprov-print", "1");
    tag.textContent = CP_COMPROV_PRINT_CSS;
    document.head.appendChild(tag);
    return () => { try { document.head.removeChild(tag); } catch (e) { /* já removido */ } };
  }, []);
  useEffect(() => {
    // O ref é quem entrega a folha; se algum dia ele se perder, o seletor
    // acha a mesma folha pelo atributo — sem ela, a impressão sai com o app
    // inteiro por baixo e só o primeiro comprovante cabe na página.
    const el = alvo.current || (typeof document !== "undefined" && document.querySelector('[data-vk-comprovantes="1"]'));
    if (!el || typeof window === "undefined" || !window.addEventListener) return;
    const pai = el.parentNode, proximo = el.nextSibling;
    let movido = false;
    const antes = () => { if (movido) return;
      try { document.body.appendChild(el); document.body.setAttribute("data-vk-imprimindo-comprov", "1"); movido = true; } catch (e) {} };
    const depois = () => { if (!movido) return;
      try { if (pai) pai.insertBefore(el, proximo); } catch (e) {}
      try { document.body.removeAttribute("data-vk-imprimindo-comprov"); } catch (e) {}
      movido = false; };
    window.addEventListener("beforeprint", antes);
    window.addEventListener("afterprint", depois);
    const esc = (e) => { if (e.key === "Escape") aoFechar(); };
    document.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("beforeprint", antes);
      window.removeEventListener("afterprint", depois);
      document.removeEventListener("keydown", esc);
      depois();
    };
  }, [aoFechar]);

  const dataBR = (iso) => (iso ? new Date(iso + "T12:00:00").toLocaleDateString("pt-BR") : "—");
  const rotulo = { fontSize: 10, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.4, fontWeight: 600 };

  return (
    <div data-vk-comprovantes="1" ref={alvo}
      style={{ position: "fixed", inset: 0, background: "#fff", zIndex: 9100, overflowY: "auto", padding: "20px 22px" }}>
      <div data-vk-so-tela="1" style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginBottom: 14, position: "sticky", top: 0, background: "#fff", paddingBottom: 8 }}>
        <button type="button" style={C.btnSec} onClick={aoFechar}>Fechar</button>
        {arquivos.length > 0 && (
          <button type="button" data-vk-baixar-zip="1" style={C.btnSec} disabled={!!(zip && zip.fazendo)} onClick={baixarZip}>
            {zip && zip.fazendo ? "Juntando…" : `Baixar todos (ZIP) · ${arquivos.length}`}
          </button>
        )}
        <button type="button" style={C.btn} onClick={() => { try { window.print(); } catch (e) {} }}>Imprimir / salvar PDF</button>
      </div>
      <div data-vk-so-tela="1" style={{ maxWidth: 880, margin: "0 auto 12px", display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center", fontSize: 12.5 }}>
        <span style={{ color: "#6b7280" }}>Levar na folha e no zip:</span>
        {(typeof PAPEIS_DA_FOLHA !== "undefined" ? PAPEIS_DA_FOLHA : []).map(t => (
          <label key={t.id} data-vk-tipo-folha={t.id} style={{ display: "inline-flex", gap: 6, alignItems: "center", cursor: "pointer",
            color: contagem[t.id] ? "#111827" : "#9ca3af" }}>
            <input type="checkbox" checked={!!tipos[t.id]} onChange={e => { setZip(null); setTipos(x => ({ ...x, [t.id]: e.target.checked })); }} />
            {t.nome} ({contagem[t.id] || 0})
          </label>
        ))}
      </div>
      {zip && zip.msg && (
        <div data-vk-so-tela="1" style={{ maxWidth: 880, margin: "0 auto 10px", fontSize: 12, color: zip.erro ? "#b45309" : "#15803d" }}>{zip.msg}</div>
      )}

      <div style={{ maxWidth: 880, margin: "0 auto" }}>
        <div style={{ borderBottom: "1.5px solid rgba(38,36,33,0.16)", paddingBottom: 10, marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: "#6b7280" }}>{escritorioNome || "Comprovantes de pagamento"}</div>
          <div style={{ fontSize: 17, fontWeight: 700, color: "#111827", marginTop: 2 }}>{folha.titulo}</div>
          <div style={{ fontSize: 12, color: "#4b5563", marginTop: 2 }}>{obraNome}</div>
          <div style={{ display: "flex", gap: 22, flexWrap: "wrap", marginTop: 10 }}>
            <div><div style={rotulo}>Pagamentos</div><div style={{ fontSize: 13, fontWeight: 600 }}>{folha.linhas.length}</div></div>
            <div><div style={rotulo}>Total pago</div><div style={{ fontSize: 13, fontWeight: 600 }}>{fmtBRL(folha.total)}</div></div>
            <div><div style={rotulo}>Período</div><div style={{ fontSize: 13, fontWeight: 600 }}>{dataBR(folha.periodo.de)} a {dataBR(folha.periodo.ate)}</div></div>
            <div><div style={rotulo}>Comprovantes</div><div style={{ fontSize: 13, fontWeight: 600 }}>
              {folha.comImagem} na folha{folha.emPdf ? ` · ${folha.emPdf} em PDF` : ""}{folha.semComprovante ? ` · ${folha.semComprovante} sem` : ""}
            </div></div>
            {folha.notas > 0 && tipos.nota && <div><div style={rotulo}>Notas fiscais</div><div style={{ fontSize: 13, fontWeight: 600 }}>{folha.notas}</div></div>}
            {folha.boletos > 0 && tipos.boleto && <div><div style={rotulo}>Boletos</div><div style={{ fontSize: 13, fontWeight: 600 }}>{folha.boletos}</div></div>}
          </div>
        </div>

        {folha.linhas.map((l, i) => (
          <div key={l.id} data-vk-pagamento="1" style={{ marginBottom: 18, paddingBottom: 14, borderBottom: "1px solid rgba(38,36,33,0.10)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: "#111827" }}>{i + 1}. {l.titulo}</div>
                {l.apoio && <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 1 }}>{l.apoio}</div>}
              </div>
              <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>{fmtBRL(l.valor)}</div>
                <div style={{ fontSize: 11.5, color: "#4b5563" }}>pago em {dataBR(l.pagoEm)}</div>
              </div>
            </div>
            {!l.comprovante && tipos.comprovante && (
              <div style={{ fontSize: 11.5, color: "#b45309", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 8, padding: "8px 10px", marginBottom: 8 }}>
                Sem comprovante anexado.
              </div>
            )}
            {(l.papeis || []).filter(a => typeof papelVaiNaFolha !== "function" || papelVaiNaFolha(a, tipos)).map((a, k) => a.ehPdf ? (
              <div key={(a.public_id || a.url) + k} style={{ fontSize: 11.5, color: "#4b5563", background: "#fafafa", border: "1px solid rgba(38,36,33,0.12)", borderRadius: 8, padding: "8px 10px", marginBottom: 8 }}>
                {a.rotulo} em PDF ({a.nome || "arquivo"}) — vai como anexo à parte (está no zip), o navegador não o imprime junto das fotos.
              </div>
            ) : (
              <div key={(a.public_id || a.url) + k} style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 10.5, color: "#6b7280", marginBottom: 3 }}>{a.rotulo}{a.nome ? " · " + a.nome : ""}</div>
                <ImagemDoPapel url={a.url} nome={a.nome} alt={`${a.rotulo} ${i + 1}`}
                  style={{ display: "block", maxWidth: "100%", border: "1px solid rgba(38,36,33,0.12)", borderRadius: 6 }} />
              </div>
            ))}
          </div>
        ))}
        <div style={{ fontSize: 10.5, color: "#6b7280", marginTop: 8 }}>
          Emitido em {new Date().toLocaleDateString("pt-BR")}. Os valores são os efetivamente pagos, na data de contabilização de cada baixa.
        </div>
      </div>
    </div>
  );
}

// ── Anéis por grupo, no lugar da barra ──────────────────────────
// Agrupando por fornecedor ou por contrato, a pergunta deixa de ser "quando
// vou pagar" e passa a ser "quanto do que devo a cada um já saiu". O mesmo
// anel do Planejamento, repetido — e por contrato ele diz mais ainda: o
// total é o valor contratado, então o preenchimento É o quanto do contrato
// já foi pago.
function AneisPorGrupo({ grupos, visao, isMobile, fmtBRL }) {
  const r = aneisDosGrupos(grupos);
  if (r.vazio) return null;
  const num = (v) => (Math.abs(v) < 0.005 ? "—" : fmtBRL(v));
  const porContrato = visao === "contrato";
  const geral = progressoCusto({ estimado: r.total.total, realizado: r.total.pago });

  return (
    <div style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 14, padding: "14px 16px", marginBottom: 16, background: "#fff" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: "#111827" }}>
          {porContrato ? "Pago por contrato" : "Pago por fornecedor"}
        </div>
        <div style={{ fontSize: 11.5, color: "#4b5563" }}>
          {r.linhas.length === 1 ? "1 " : `${r.linhas.length} `}
          {porContrato ? (r.linhas.length === 1 ? "contrato" : "contratos") : (r.linhas.length === 1 ? "fornecedor" : "fornecedores")}
          {" · "}pago <strong style={{ color: "#111827" }}>{num(r.total.pago)}</strong> de{" "}
          <strong style={{ color: "#111827" }}>{num(r.total.total)}</strong>
          {geral.medivel ? ` (${geral.pct}%)` : ""}
        </div>
      </div>
      <div style={{ display: "grid", gap: 12,
        gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fill, minmax(232px, 1fr))" }}>
        {r.linhas.map(l => (
          <div key={l.chave} style={{ border: "1px solid rgba(38,36,33,0.12)", borderRadius: 12,
            padding: "12px 14px", display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: "#111827", marginBottom: 6 }}>{l.titulo}</div>
              <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "2px 10px", alignItems: "baseline" }}>
                <span style={{ fontSize: 11, color: "#6b7280" }}>{porContrato && !l.avulso ? "Contratado" : "Total"}</span>
                <span style={{ fontSize: 12.5, color: "#111827", fontVariantNumeric: "tabular-nums" }}>{num(l.total)}</span>
                <span style={{ fontSize: 11, color: "#6b7280" }}>Pago</span>
                <span style={{ fontSize: 12.5, color: "#111827", fontVariantNumeric: "tabular-nums" }}>{num(l.pago)}</span>
                <span style={{ fontSize: 11, color: "#6b7280" }}>A pagar</span>
                <span style={{ fontSize: 12.5, color: "#111827", fontVariantNumeric: "tabular-nums" }}>{num(l.aberto)}</span>
                {l.vencido > 0.005 && (
                  <>
                    <span style={{ fontSize: 11, color: "#dc2626" }}>Vencido</span>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: "#dc2626", fontVariantNumeric: "tabular-nums" }}>{num(l.vencido)}</span>
                  </>
                )}
              </div>
            </div>
            <AnelCusto progresso={l.progresso} tamanho={74} />
          </div>
        ))}
      </div>
      <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 10 }}>
        Cada anel é o quanto já foi pago {porContrato ? "do contrato" : "do que se deve ao fornecedor"} —
        fecha em 100% quando não sobra nada. Os anéis somam a obra inteira; os quadros do topo e o mês
        escolhido filtram só a lista abaixo. Volte a agrupar por mês ou ano para ver o fluxo no tempo.
      </div>
    </div>
  );
}

// ── Prestadores: um anel por ofício ─────────────────────────────
// Pequenos múltiplos do MESMO medidor do cartão de custo: o olho compara
// preenchimento entre cartões sem precisar ler número nenhum, e quem
// estourou salta em vermelho no meio dos azuis. Cada anel mede o ofício
// contra o SEU estimado — não a fatia dele no total da obra, que é outra
// pergunta e não é a que se faz aqui.
function PrestadoresPLView({ itens, contasPagar, isMobile, fmtBRL }) {
  const r = prestadoresDoPL(itens, contasPagar, GRUPOS_PL, PLANO_CONTAS);
  const num = (v) => (Math.abs(v) < 0.005 ? "—" : fmtBRL(v));

  if (r.vazio) {
    return (
      <div style={{ padding: 24, textAlign: "center", color: "#4b5563", fontSize: 12.5,
        border: "1px dashed rgba(38,36,33,0.18)", borderRadius: 9, background: "#fafafa", marginBottom: 16 }}>
        Nenhum prestador com estimativa ou pagamento ainda. Preencha os ofícios na aba Preencher;
        o que for pago em contas a pagar aparece aqui do lado.
      </div>
    );
  }

  const totalProg = progressoCusto(r.total);
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
        <span style={{ fontSize: 12.5, color: "#4b5563" }}>
          {r.linhas.length === 1 ? "1 prestador" : `${r.linhas.length} prestadores`} · estimado{" "}
          <strong style={{ color: "#111827" }}>{num(r.total.estimado)}</strong> · gasto{" "}
          <strong style={{ color: "#111827" }}>{num(r.total.realizado)}</strong>
          {totalProg.medivel ? ` (${totalProg.pct}%)` : ""}
        </span>
      </div>
      <div style={{ display: "grid", gap: 12,
        gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fill, minmax(232px, 1fr))" }}>
        {r.linhas.map(l => (
          <div key={l.conta.id} style={{ border: "1px solid rgba(38,36,33,0.12)", borderRadius: 12,
            padding: "12px 14px", display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: "#111827", marginBottom: 6 }}>{l.conta.nome}</div>
              <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "2px 10px", alignItems: "baseline" }}>
                <span style={{ fontSize: 11, color: "#6b7280" }}>Estimado</span>
                <span style={{ fontSize: 12.5, color: "#111827", fontVariantNumeric: "tabular-nums" }}>{num(l.estimado)}</span>
                <span style={{ fontSize: 11, color: "#6b7280" }}>Gasto</span>
                <span style={{ fontSize: 12.5, color: "#111827", fontVariantNumeric: "tabular-nums" }}>{num(l.realizado)}</span>
                {l.progresso.medivel && (
                  <>
                    <span style={{ fontSize: 11, color: "#6b7280" }}>{l.progresso.acima ? "Passou em" : "Falta"}</span>
                    <span style={{ fontSize: 12.5, color: l.progresso.acima ? "#dc2626" : "#111827", fontVariantNumeric: "tabular-nums" }}>
                      {num(Math.abs(l.saldo))}
                    </span>
                  </>
                )}
              </div>
            </div>
            <AnelCusto progresso={l.progresso} tamanho={74} />
          </div>
        ))}
      </div>
      <div style={{ fontSize: 11, color: "#6b7280", marginTop: 10 }}>
        Cada anel é o ofício contra o próprio estimado. Entram a mão de obra inteira e o gerenciamento de obra —
        material, imposto e tarifa não são prestador. “Gasto” é o que já foi <strong style={{ color: "#4b5563" }}>pago</strong>;
        conta em aberto não entra; a compra no cartão do escritório entra inteira.
      </div>
    </div>
  );
}

// ── P&L da obra: a tela de abertura do Planejamento ─────────────
// A pergunta de todo dia é "quanto eu disse que ia custar e quanto já saiu".
// Por isso o Planejamento abre aqui, e não no formulário de preencher.
// ── Copiar a chave PIX ───────────────────────────────
// O caminho real de pagar é copiar a chave aqui e colar no aplicativo do
// banco. Um clique, e a confirmação some sozinha — se ficasse, o próximo
// pagamento começaria dizendo "copiado" sem ninguém ter copiado nada.
// Uma linha só, para a parcela em aberto: "PIX · CNPJ 00.000…  [Copiar]" ou
// "Boleto 40390.00007 …  [Copiar] [PDF]". Fica abaixo da parcela sem abrir o
// detalhe e sem ocupar o espaço de um cartão.
function LinhaParaPagar({ rotulo, valor, anexo, isMobile }) {
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState("");
  const copiar = (e) => {
    e.stopPropagation(); setErro("");
    if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(valor).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 2200); }, () => setErro("O navegador não deixou copiar."));
    } else setErro("O navegador não deixou copiar.");
  };
  const mini = { display: "inline-flex", alignItems: "center", gap: 4, background: "#fff", border: "1px solid rgba(38,36,33,0.16)", borderRadius: 7,
    padding: isMobile ? "5px 9px" : "3px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 11.5, color: "#111827", fontWeight: 600, whiteSpace: "nowrap" };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12, color: "#111827", minWidth: 0 }}>
      <span style={{ fontSize: 10.5, color: "#6b7280", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.4, whiteSpace: "nowrap" }}>{rotulo}</span>
      {valor ? <span data-vk-linha-valor="1" style={{ minWidth: 0, wordBreak: "break-all", fontVariantNumeric: "tabular-nums" }}>{valor}</span> : null}
      <span style={{ display: "inline-flex", gap: 6 }}>
        {valor ? <button type="button" onClick={copiar} style={{ ...mini, color: copiado ? "#15803d" : "#111827" }}>{copiado ? "Copiado" : "Copiar"}</button> : null}
        {anexo ? <BotaoBaixarBoleto anexo={anexo} compacto estilo={mini} /> : null}
      </span>
      {erro && <span style={{ fontSize: 11, color: "#dc2626" }}>{erro}</span>}
    </div>
  );
}
// PIX (chave) e boleto (linha digitável + PDF) da parcela: na linha das
// contas e no "Registrar pagamento"
function dadosParaPagar(c) {
  const pix = c && c.meio === "pix" && c.pixChave && typeof pixDoPagamento === "function" ? pixDoPagamento(c, null) : null;
  const linha = c && c.boletoDados && c.boletoDados.linhaDigitavel ? c.boletoDados.linhaDigitavel : "";
  const pdf = c ? anexosDaTransacao(c).filter((a) => a && a.tipo === "boleto" && a.url).pop() : null;
  return { pix: pix && pix.tem ? pix : null, linha, pdf: pdf || null };
}
function temComoPagar(c) { const d = dadosParaPagar(c); return !!(d.pix || d.linha || d.pdf); }
function ComoPagarParcela({ conta, isMobile }) {
  const d = dadosParaPagar(conta);
  if (!d.pix && !d.linha && !d.pdf) return null;
  return (
    <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
      {d.pix && <div data-vk-conta-pix="1"><LinhaParaPagar rotulo={d.pix.rotulo || "PIX"} valor={d.pix.valor} isMobile={isMobile} /></div>}
      {(d.linha || d.pdf) && <div data-vk-conta-boleto="1"><LinhaParaPagar rotulo="Boleto" valor={d.linha} anexo={d.pdf} isMobile={isMobile} /></div>}
    </div>
  );
}
// O PDF do boleto anexado à parcela, para quem não consegue pagar pela linha
// copiada: abre no visor do VICKE, que baixa com o nome certo.
function BotaoBaixarBoleto({ anexo, compacto, estilo }) {
  const [vendo, setVendo] = useState(false);
  if (!anexo || !anexo.url) return null;
  return (
    <>
      {vendo && typeof VisorProposta === "function" && <VisorProposta anexo={anexo} aoFechar={() => setVendo(false)} />}
      <button type="button" data-vk-conta-boleto-pdf="1"
        onClick={(e) => { e.stopPropagation(); if (typeof VisorProposta === "function") setVendo(true); else window.open(anexo.url, "_blank", "noopener"); }}
        title="Baixar PDF do boleto"
        style={compacto && estilo ? estilo : { display: "inline-flex", alignItems: "center", gap: 6, background: "#fff", border: "1.5px solid rgba(38,36,33,0.16)", borderRadius: 10,
          padding: "7px 12px", cursor: "pointer", fontFamily: "inherit", fontSize: 12.5, color: "#111827", fontWeight: 600, marginTop: 6 }}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        {compacto ? "PDF" : "Baixar PDF do boleto"}
      </button>
    </>
  );
}
function BotaoCopiarPix({ pix, compacto, semMargem }) {
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState("");
  if (!pix || !pix.tem) return null;
  const copiar = () => {
    setErro("");
    const fim = () => { setCopiado(true); setTimeout(() => setCopiado(false), 2200); };
    if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(pix.valor).then(fim, () => setErro("O navegador não deixou copiar."));
      return;
    }
    setErro("O navegador não deixou copiar.");
  };
  const icone = (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
  const titulo = [pix.rotulo, pix.beneficiario, pix.valor].filter(Boolean).join(" · ");

  if (compacto) {
    return (
      <button type="button" onClick={copiar} title={titulo}
        style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "none",
          border: "1px solid rgba(38,36,33,0.16)", borderRadius: 8, padding: "5px 9px",
          cursor: "pointer", fontFamily: "inherit", fontSize: 11.5,
          color: copiado ? "#15803d" : "#4b5563" }}>
        {icone}{copiado ? "copiado" : "PIX"}
      </button>
    );
  }
  return (
    <div style={{ marginTop: semMargem ? 0 : 12, padding: "9px 11px", border: "1px solid rgba(38,36,33,0.12)",
      borderRadius: 10, background: "#fafafa" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 10.5, color: "#6b7280", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.4 }}>
            {pix.rotulo}
          </div>
          <div style={{ fontSize: 12.5, color: "#111827", marginTop: 2, wordBreak: "break-all" }}>
            {pix.inteiro ? pix.valor : pixResumido(pix.valor, 44)}
          </div>
          {pix.beneficiario && (
            <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 1 }}>{pix.beneficiario}</div>
          )}
        </div>
        <button type="button" onClick={copiar}
          style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#fff",
            border: "1.5px solid rgba(38,36,33,0.16)", borderRadius: 10, padding: "7px 12px",
            cursor: "pointer", fontFamily: "inherit", fontSize: 12.5,
            color: copiado ? "#15803d" : "#111827", fontWeight: 600 }}>
          {icone}{copiado ? "Copiado" : "Copiar"}
        </button>
      </div>
      {erro && <div style={{ fontSize: 11.5, color: "#dc2626", marginTop: 6 }}>{erro}</div>}
    </div>
  );
}

// ── A corrente, e onde ela arrebenta ────────────────────────────
// O número que importa não é quanto a obra gastou — é quanto do que ela
// gastou dá para rastrear até o item que foi orçado. O resto some do
// confronto e volta como surpresa no fechamento.
function ConferenciaDaObraView({ obra, insumos, isMobile, fmtBRL, aoVerItens }) {
  const c = conferenciaDaLigacao(obra, insumos);
  const porInsumo = plPorInsumo(obra && obra.orcamento, (obra && obra.contasPagar) || [], insumos);
  const qtd = (n) => (!n ? "—" : String(Math.round(n * 1000) / 1000).replace(".", ","));
  const num = (v) => (Math.abs(v) < 0.005 ? "—" : fmtBRL(v));
  const cab = { fontSize: 10, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.4, fontWeight: 600 };
  const celula = { fontSize: 12.5, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
  const grade = {
    display: "grid",
    gridTemplateColumns: isMobile ? "minmax(0,1fr) 78px 78px" : "minmax(180px,1fr) 110px 110px 110px 110px 110px",
    gap: 8, alignItems: "center",
  };
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 14,
        padding: isMobile ? 14 : "16px 18px", marginBottom: 18 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>
          {c.pctLigado}% do que foi pago chega até o item orçado
        </div>
        <div style={{ fontSize: 12, color: "#4b5563", marginTop: 4 }}>
          {fmtBRL(c.ligado)} de {fmtBRL(c.totalPago)} têm item do catálogo e etapa — é o que dá para
          confrontar com o orçamento linha a linha. O resto soma no total e some do confronto.
        </div>
        <div style={{ height: 8, borderRadius: 999, background: "rgba(38,36,33,0.08)", marginTop: 12, overflow: "hidden" }}>
          <div style={{ width: Math.max(0, Math.min(100, c.pctLigado)) + "%", height: "100%", background: AZUL_VK }} />
        </div>
      </div>

      {c.ok ? (
        <div style={{ fontSize: 12.5, color: "#4b5563", padding: "4px 2px 18px" }}>
          Nada fora do lugar: todo pagamento tem item e etapa, todo item do orçamento casou com o
          catálogo, e toda transação tem número de referência.
        </div>
      ) : (
        <div style={{ marginBottom: 20 }}>
          {c.furos.map((f, i) => (
            <div key={i} style={{ border: "1px solid rgba(38,36,33,0.12)", borderRadius: 12,
              padding: "11px 14px", marginBottom: 8, display: "flex", gap: 12,
              flexDirection: isMobile ? "column" : "row", alignItems: isMobile ? "flex-start" : "center" }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: "#111827" }}>{f.titulo}</div>
                <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>{f.oQue}</div>
              </div>
              <div style={{ textAlign: isMobile ? "left" : "right", flexShrink: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: "#111827" }}>
                  {f.quantos} {f.quantos === 1 ? "linha" : "linhas"}
                </div>
                {f.valor > 0 && <div style={{ fontSize: 11.5, color: "#6b7280" }}>{fmtBRL(f.valor)}</div>}
              </div>
            </div>
          ))}
        </div>
      )}

      {porInsumo.length > 0 && (
        <div style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 14, padding: "12px 14px",
          display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Orçado × realizado, item a item</div>
            <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 3 }}>
              {porInsumo.length} itens com orçado ou compra — por macro-etapa, etapa e pavimento, em reais e em quantidade.
            </div>
          </div>
          {aoVerItens && (
            <button type="button" onClick={aoVerItens}
              style={{ fontFamily: "inherit", fontSize: 12.5, padding: "7px 14px", borderRadius: 10, cursor: "pointer",
                border: "1px solid " + AZUL_VK, background: "#eef5ff", color: AZUL_VK, fontWeight: 600 }}>
              Ver item a item
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Orçado × realizado, item a item ─────────────────────────────
// A mesma árvore do orçamento: macro-etapa → etapa (com o pavimento) →
// item. Cada linha confronta o que a fórmula orçou com o que foi pago, em
// reais e em quantidade. Mão de obra casa pela conta; conta paga sem item
// aparece como a própria conta, para o dinheiro não sumir.
function OrcadoXRealizadoView({ obra, insumos, isMobile, fmtBRL }) {
  const [porEtapa, setPorEtapa] = useState(true);
  const [filtro, setFiltro] = useState("todos");   // todos | diferenca | semOrcado | semPago
  const [busca, setBusca] = useState("");
  const [abertas, setAbertas] = useState({});
  const [todasAbertas, setTodasAbertas] = useState(false);
  const [exportando, setExportando] = useState(false);
  const r = useMemo(() => (typeof orcadoXRealizadoPorItem === "function"
    ? orcadoXRealizadoPorItem(obra, insumos, { porEtapa }) : { macros: [], itens: [], totais: {} }), [obra, insumos, porEtapa]);
  const norm = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const termo = norm(busca.trim());
  const passa = (it) => {
    if (termo && norm(it.nome).indexOf(termo) < 0 && norm(it.insumoCodigo).indexOf(termo) < 0) return false;
    if (filtro === "diferenca") return Math.abs(it.saldo) >= 0.01 && it.realizado > 0;
    if (filtro === "semOrcado") return !(it.orcado > 0) && (it.realizado > 0 || it.aPagar > 0);
    if (filtro === "semPago") return it.orcado > 0 && !(it.realizado > 0);
    return true;
  };
  const filtrando = !!termo || filtro !== "todos";
  const macros = r.macros.map((m) => ({ ...m, etapas: m.etapas.map((e) => ({ ...e, itens: e.itens.filter(passa) }))
    .filter((e) => e.itens.length) })).filter((m) => m.etapas.length);
  const qtd = (n) => (!n ? "—" : (Math.round(n * 1000) / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 3 }));
  const num = (v) => (Math.abs(v || 0) < 0.005 ? "—" : fmtBRL(v));
  const corSaldo = (v) => (v < -0.005 ? "#dc2626" : "#4b5563");
  const cab = { fontSize: 10, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.4, fontWeight: 600 };
  const celula = { fontSize: 12.5, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
  const grade = {
    display: "grid",
    gridTemplateColumns: isMobile ? "minmax(0,1fr) 84px 84px" : "minmax(200px,1fr) 104px 112px 104px 112px 112px",
    gap: 8, alignItems: "center",
  };
  const botao = (ativo) => ({ fontFamily: "inherit", fontSize: 12, padding: "5px 12px", borderRadius: 8, cursor: "pointer",
    border: `1px solid ${ativo ? AZUL_VK : "rgba(38,36,33,0.16)"}`, background: ativo ? "#eef5ff" : "#fff",
    color: ativo ? AZUL_VK : "#4b5563", fontWeight: ativo ? 600 : 500 });
  const chaveEtapa = (m, e) => m.macro + "|" + e.etapaId;
  const aberta = (m, e) => filtrando || todasAbertas || !!abertas[chaveEtapa(m, e)];

  async function exportar() {
    if (exportando) return;
    setExportando(true);
    const cols = [
      { t: "Macro-etapa", w: 24 }, { t: "Etapa", w: 30 }, { t: "Item", w: 44 }, { t: "Código", w: 11 }, { t: "Unidade", w: 10 },
      { t: "Qtd orçada", w: 11, f: "General" }, { t: "R$ orçado", w: 14, f: '"R$" #,##0.00' },
      { t: "Qtd realizada", w: 13, f: "General" }, { t: "R$ realizado", w: 14, f: '"R$" #,##0.00' },
      { t: "R$ a pagar", w: 13, f: '"R$" #,##0.00' }, { t: "Saldo R$", w: 14, f: '"R$" #,##0.00;[Red]-"R$" #,##0.00' },
      { t: "Saldo qtd", w: 11, f: "General" }, { t: "% gasto", w: 9, f: "0.0%" },
    ];
    const linhas = [];
    macros.forEach((m) => m.etapas.forEach((e) => e.itens.forEach((it) => linhas.push([
      m.macro, e.nome, it.nome, it.insumoCodigo || "", it.unidade || "",
      it.qtdOrcada || null, it.orcado || null, it.qtdRealizada || null, it.realizado || null, it.aPagar || null,
      null, null, null]))));
    const hoje = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const nome = "orcado-x-realizado-" + String((obra && obra.nome) || "obra").replace(/[^\w-]+/g, "-").toLowerCase() + "-" + hoje;
    const baixar = (blob, arquivo) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = arquivo; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    try {
      if (typeof carregarExcelJS !== "function") throw new Error("sem ExcelJS");
      const E = await carregarExcelJS();
      const wb = new E.Workbook(); wb.creator = "VICKE";
      const ws = wb.addWorksheet("Orçado x realizado", { views: [{ state: "frozen", xSplit: 3, ySplit: 1, activeCell: "D2" }] });
      ws.columns = cols.map((c) => ({ header: c.t, key: c.t, width: c.w }));
      linhas.forEach((l, k) => {
        const n = k + 2;
        const row = ws.addRow(l);
        // saldo e % são fórmula: mexeu no número, a conta acompanha
        row.getCell(11).value = { formula: `IFERROR(G${n},0)-IFERROR(I${n},0)` };
        row.getCell(12).value = { formula: `IF(AND(ISNUMBER(F${n}),ISNUMBER(H${n})),F${n}-H${n},"")` };
        row.getCell(13).value = { formula: `IF(N(G${n})>0,N(I${n})/G${n},"")` };
        row.eachCell({ includeEmpty: true }, (cel, j) => { cel.font = { name: "Arial", size: 10 }; if (cols[j - 1].f) cel.numFmt = cols[j - 1].f; });
      });
      const tot = ws.addRow(["Total", "", "", "", "", null, null, null, null, null, null, null, null]);
      const ult = linhas.length + 1, nt = linhas.length + 2;
      ["G", "I", "J", "K"].forEach((L) => { tot.getCell(L).value = { formula: `SUM(${L}2:${L}${ult})` }; });
      tot.getCell("M").value = { formula: `IF(G${nt}>0,I${nt}/G${nt},"")` };
      tot.eachCell({ includeEmpty: true }, (cel, j) => { cel.font = { name: "Arial", size: 10, bold: true }; if (cols[j - 1].f) cel.numFmt = cols[j - 1].f; });
      const cabRow = ws.getRow(1); cabRow.height = 22;
      cabRow.eachCell((cel) => {
        cel.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
        cel.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0474F4" } };
        cel.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      });
      ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, linhas.length + 1), column: cols.length } };
      const buf = await wb.xlsx.writeBuffer();
      baixar(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), nome + ".xlsx");
    } catch (e) {
      const esc = (v) => { const t = typeof v === "number" ? String(v).replace(".", ",") : String(v == null ? "" : v); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
      const csv = "﻿" + [cols.map((c) => c.t)].concat(linhas.map((l) => {
        const x = l.slice(); x[10] = Math.round(((x[6] || 0) - (x[8] || 0)) * 100) / 100; return x;
      })).map((l) => l.map(esc).join(";")).join("\r\n");
      baixar(new Blob([csv], { type: "text/csv;charset=utf-8" }), nome + ".csv");
    }
    setExportando(false);
  }

  if (!r.itens.length) {
    return (
      <div style={{ padding: 24, textAlign: "center", color: "#4b5563", fontSize: 12.5,
        border: "1px dashed rgba(38,36,33,0.18)", borderRadius: 9, background: "#fafafa", marginBottom: 16 }}>
        Nada orçado nem pago ainda. Gere o orçamento da obra; o que for pago em contas a pagar aparece aqui, item a item.
      </div>
    );
  }
  const t = r.totais;
  return (
    <div data-vk-orcado-realizado="1" style={{ marginBottom: 16 }}>
      <div style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 14, padding: isMobile ? 14 : "16px 18px", marginBottom: 14 }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827" }}>Orçado × realizado, item a item</div>
        <div style={{ fontSize: 12, color: "#4b5563", marginTop: 3 }}>
          O mesmo item, na mesma etapa e no mesmo pavimento, dos dois lados. Etapa, grupo e conta vêm do catálogo.
        </div>
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4, minmax(0,1fr))", gap: 12, marginTop: 12 }}>
          {[["Orçado", t.orcado, "#111827"], ["Realizado", t.realizado, "#111827"], ["A pagar", t.aPagar, "#4b5563"],
            [t.saldo < 0 ? "Passou em" : "Saldo", Math.abs(t.saldo || 0), t.saldo < -0.005 ? "#dc2626" : "#111827"]].map(([rot, v, cor]) => (
            <div key={rot}>
              <div style={{ fontSize: 11, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.4 }}>{rot}</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: cor, fontVariantNumeric: "tabular-nums" }}>{num(v)}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
        <button onClick={() => setPorEtapa(true)} style={botao(porEtapa)}>Por etapa</button>
        <button onClick={() => setPorEtapa(false)} style={botao(!porEtapa)} title="Junta o item de todas as etapas numa linha">Só por item</button>
        <span style={{ width: 8 }} />
        {[["todos", "Todos"], ["diferenca", "Com diferença"], ["semOrcado", "Realizado sem orçado"], ["semPago", "Orçado sem realizado"]].map(([v, rot]) => (
          <button key={v} onClick={() => setFiltro(v)} style={botao(filtro === v)}>{rot}</button>
        ))}
        <button onClick={exportar} disabled={exportando} data-vk-exportar-orcado-realizado="1"
          style={{ ...botao(false), marginLeft: isMobile ? 0 : "auto" }}>{exportando ? "Gerando…" : "Exportar Excel"}</button>
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12, flexWrap: "wrap" }}>
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar item ou código…"
          style={{ ...C.input, flex: 1, minWidth: 180 }} />
        {porEtapa && !filtrando && (
          <button onClick={() => { setTodasAbertas(!todasAbertas); setAbertas({}); }} style={botao(todasAbertas)}>
            {todasAbertas ? "Fechar etapas" : "Abrir todas"}
          </button>
        )}
      </div>

      {!macros.length && (
        <div style={{ fontSize: 12.5, color: "#4b5563", padding: "8px 2px 16px" }}>Nenhum item com esse filtro.</div>
      )}
      {macros.map((m) => (
        <div key={m.macro} style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 12, overflow: "hidden", marginBottom: 12 }}>
          <div style={{ ...grade, padding: "10px 12px", background: "#f8fafc", borderBottom: "1px solid rgba(38,36,33,0.10)" }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: "#111827", minWidth: 0 }}>{m.macro}</span>
            {!isMobile && <span />}
            <span style={{ ...celula, fontWeight: 700, color: "#111827" }}>{num(m.orcado)}</span>
            {!isMobile && <span />}
            <span style={{ ...celula, fontWeight: 700, color: "#111827" }}>{num(m.realizado)}</span>
            {!isMobile && <span style={{ ...celula, fontWeight: 700, color: corSaldo(m.saldo) }}>{num(m.saldo)}</span>}
          </div>
          {m.etapas.map((e) => {
            const ab = !porEtapa || aberta(m, e);
            const mostraEtapa = porEtapa;
            return (
              <div key={e.etapaId || "sem"}>
                {mostraEtapa && (
                  <button type="button" onClick={() => setAbertas((a) => ({ ...a, [chaveEtapa(m, e)]: !a[chaveEtapa(m, e)] }))}
                    style={{ ...grade, width: "100%", textAlign: "left", background: "#fff", border: "none",
                      borderTop: "1px solid rgba(38,36,33,0.08)", padding: "8px 12px", cursor: "pointer", fontFamily: "inherit" }}>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: "#111827", minWidth: 0 }}>
                      <span style={{ color: "#9ca3af", marginRight: 6 }}>{ab ? "▾" : "▸"}</span>{e.nome}
                      <span style={{ fontSize: 11, color: "#9ca3af", fontWeight: 500 }}> · {e.itens.length} {e.itens.length === 1 ? "item" : "itens"}</span>
                    </span>
                    {!isMobile && <span />}
                    <span style={{ ...celula, color: "#4b5563" }}>{num(e.orcado)}</span>
                    {!isMobile && <span />}
                    <span style={{ ...celula, color: "#4b5563" }}>{num(e.realizado)}</span>
                    {!isMobile && <span style={{ ...celula, color: corSaldo(e.saldo) }}>{num(e.saldo)}</span>}
                  </button>
                )}
                {(ab || !mostraEtapa) && (
                  <div>
                    {!isMobile && (
                      <div style={{ ...grade, padding: "6px 12px 4px 30px", borderTop: "1px solid rgba(38,36,33,0.06)" }}>
                        <span style={cab}>Item</span>
                        <span style={{ ...cab, textAlign: "right" }}>Qtd orçada</span>
                        <span style={{ ...cab, textAlign: "right" }}>R$ orçado</span>
                        <span style={{ ...cab, textAlign: "right" }}>Qtd realizada</span>
                        <span style={{ ...cab, textAlign: "right" }}>R$ realizado</span>
                        <span style={{ ...cab, textAlign: "right" }}>Saldo</span>
                      </div>
                    )}
                    {e.itens.map((it) => (
                      <div key={it.chave} style={{ ...grade, padding: isMobile ? "7px 12px" : "6px 12px 6px 30px", borderTop: "1px solid rgba(38,36,33,0.05)" }}>
                        <span style={{ fontSize: 12.5, color: "#111827", minWidth: 0 }}>
                          <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: isMobile ? "normal" : "nowrap" }}>
                            {it.nome || it.insumoCodigo}
                            {it.insumoCodigo && <span style={{ fontSize: 10.5, color: "#9ca3af" }}> · {it.insumoCodigo}</span>}
                          </span>
                          {isMobile && (
                            <span style={{ display: "block", fontSize: 11, color: "#6b7280", marginTop: 2 }}>
                              {it.qtdOrcada || it.qtdRealizada ? `${qtd(it.qtdOrcada)} → ${qtd(it.qtdRealizada)} ${it.unidade || ""}` : ""}
                              {Math.abs(it.saldo) >= 0.01 && <span style={{ color: corSaldo(it.saldo) }}>{(it.qtdOrcada || it.qtdRealizada) ? " · " : ""}saldo {num(it.saldo)}</span>}
                            </span>
                          )}
                          {it.aVencer > 0 && <span style={{ display: "block", fontSize: 10.5, color: "#b45309" }}>comprado a prazo, a pagar {fmtBRL(it.aVencer)} (já no realizado)</span>}
                          {it.aPagar > 0 && <span style={{ display: "block", fontSize: 10.5, color: "#b45309" }}>a pagar {fmtBRL(it.aPagar)}</span>}
                        </span>
                        {!isMobile && <span style={{ ...celula, color: "#6b7280" }}>{qtd(it.qtdOrcada)} {it.qtdOrcada ? it.unidade : ""}</span>}
                        <span style={{ ...celula, color: "#6b7280" }}>{num(it.orcado)}</span>
                        {!isMobile && <span style={{ ...celula, color: "#111827" }}>{qtd(it.qtdRealizada)} {it.qtdRealizada ? it.unidade : ""}</span>}
                        <span style={{ ...celula, color: "#111827" }}>{num(it.realizado)}</span>
                        {!isMobile && <span style={{ ...celula, color: corSaldo(it.saldo) }}>{num(it.saldo)}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function PLDaObraView({ itens, contasPagar, clientePaga, isMobile, fmtBRL, orcamento, insumos, etapasConcluidas, aoConcluirEtapa }) {
  // Acompanhar custo e apurar resultado são duas perguntas. Com a venda, o
  // terreno e os tributos na conta, o número do canteiro fica escondido; o
  // botão esconde os três e sobra o que custa construir.
  const [soCusto, setSoCusto] = useState(false);
  const pl = plDaObra(itens, contasPagar, gruposDoFisicoFinanceiro(), PLANO_CONTAS, { soCusto });
  // Conta aberta em etapas: clicar no nome mostra onde o dinheiro foi, e não
  // só que a conta estourou. Só abre quando há etapa marcada dos dois lados.
  const [contaAberta, setContaAberta] = useState(null);
  // Duas leituras da mesma base: por conta (o que comprei) e por etapa
  // (onde a obra está). Quem está tocando a obra pensa por etapa.
  const [visao, setVisao] = useState("conta");
  // Concluir a etapa: a data em que terminou; dali em diante não se espera
  // mais gasto nela, e o saldo dela é o final (economia ou estouro).
  const [concluindo, setConcluindo] = useState(null); // { etapaId, nome, inicio, data, ja, erro }
  // o início sugerido: o primeiro gasto da etapa
  const inicioDaEtapa = (etapaId) => (contasPagar || [])
    .filter((c) => c && (typeof etapaDoPlanejamento === "function" ? etapaDoPlanejamento(c.etapa || c.etapaId || "") : (c.etapa || c.etapaId)) === etapaId && contaNoRealizado(c))
    .map((c) => String(c.pagoEm || c.compraEm || c.vencimento || "").slice(0, 10))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()[0] || "";
  const concluidas = etapasConcluidas || {};
  const dataBR = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(String(iso || "")) ? String(iso).split("-").reverse().join("/") : "");
  const hojeEtapa = new Date().toISOString().slice(0, 10);
  // venda: o que falta receber, só como informação (fora do realizado)
  const aReceberVenda = typeof aReceberDaVendaNoPlanejamento === "function" ? aReceberDaVendaNoPlanejamento(contasPagar) : 0;
  const porEtapa = plPorEtapa(itens, contasPagar, { soCusto, orcamento, insumos });
  // A estimativa do P&L fala por conta do plano e não sabe de etapa; quem
  // fala por etapa é o orçamento da obra. Com orçamento gerado, a coluna
  // dele entra ao lado — duas contas do mesmo gasto, e é assim que se vê
  // qual etapa estourou. A grade do quadro por etapa muda só aí.
  const comOrcado = visao === "etapa" && porEtapa.temOrcamento;
  const gradeEtapa = comOrcado ? {
    display: "grid",
    gridTemplateColumns: isMobile ? "minmax(0,1fr) 88px 88px" : "minmax(180px, 1fr) 140px 140px 140px 140px",
    gap: 8, alignItems: "center",
  } : null;
  // o que falta fazer, etapa a etapa: concluída fecha com economia ou
  // estouro; aberta ainda vai gastar o que sobra do estimado dela
  const fe = typeof faltaPorEtapa === "function" && porEtapa.linhas.some((l) => l.estimado > 0) ? faltaPorEtapa(porEtapa, concluidas) : null;
  const prog = fe ? progressoCusto({ estimado: pl.custo.estimado, realizado: pl.custo.realizado, falta: fe.falta }) : progressoCusto(pl.custo);
  const projetado = fe ? Math.round((pl.custo.realizado + fe.falta) * 100) / 100 : 0;
  const num = (v) => (Math.abs(v) < 0.005 ? "—" : fmtBRL(v));
  const grade = {
    display: "grid",
    gridTemplateColumns: isMobile ? "minmax(0,1fr) 96px 96px" : "minmax(180px, 1fr) 150px 150px 150px",
    gap: 8, alignItems: "center",
  };
  const celula = { fontSize: 12.5, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
  const cab = { fontSize: 10, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.4, fontWeight: 600 };

  return (
    <div style={{ marginBottom: 16 }}>
      {/* ── o cartão do topo ── */}
      {prog.medivel && fe ? (() => {
        // dois comparativos lado a lado: contra a estimativa inicial (o que
        // foi preenchido) e contra a nova, refeita etapa a etapa
        const progIni = progressoCusto(pl.custo);
        const dif = Math.round((projetado - pl.custo.estimado) * 100) / 100;
        const rot = { fontSize: 12, color: "#4b5563" };
        const val = { fontSize: 14, fontWeight: 600, color: "#111827", fontVariantNumeric: "tabular-nums" };
        const titulo = { fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 8 };
        const bloco = { display: "flex", alignItems: "center", gap: 14, minWidth: 0 };
        const linhas = { display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 12px", alignItems: "baseline", flex: 1, minWidth: 0 };
        return (
          <div style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 14, padding: isMobile ? 14 : "16px 18px", marginBottom: 18 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827", marginBottom: 12 }}>Custo total realizado</div>
            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0,1fr)" : "minmax(0,1fr) minmax(0,1fr)", gap: isMobile ? 14 : 22 }}>
              <div data-vk-ff-inicial="1">
                <div style={titulo}>Estimativa inicial</div>
                <div style={bloco}>
                  <div style={linhas}>
                    <span style={rot}>Estimado</span><span style={val}>{num(pl.custo.estimado)}</span>
                    <span style={rot}>Gasto</span><span style={val}>{num(pl.custo.realizado)}</span>
                    <span style={rot}>{progIni.acima ? "Passou em" : "Falta"}</span>
                    <span style={{ ...val, color: progIni.acima ? "#dc2626" : "#111827" }}>{num(Math.abs(progIni.resta))}</span>
                  </div>
                  <AnelCusto progresso={progIni} tamanho={isMobile ? 76 : 88} />
                </div>
              </div>
              <div data-vk-ff-nova="1" style={isMobile ? { borderTop: "1px solid rgba(38,36,33,0.10)", paddingTop: 14 } : { borderLeft: "1px solid rgba(38,36,33,0.10)", paddingLeft: 22 }}>
                <div style={titulo}>Nova estimativa, por etapa</div>
                <div style={bloco}>
                  <div style={linhas}>
                    <span style={rot}>Projetado</span>
                    <span data-vk-ff-projetado="1" style={{ ...val, color: dif > 0.005 ? "#dc2626" : "#111827" }}>{num(projetado)}</span>
                    <span style={rot}>Gasto</span><span style={val}>{num(pl.custo.realizado)}</span>
                    <span style={rot}>Falta</span><span data-vk-ff-falta-etapa="1" style={val}>{num(fe.falta)}</span>
                  </div>
                  <AnelCusto progresso={prog} tamanho={isMobile ? 76 : 88} />
                </div>
                <div data-vk-ff-diferenca="1" style={{ fontSize: 11.5, marginTop: 6, color: dif > 0.005 ? "#dc2626" : "#4b5563" }}>
                  {Math.abs(dif) < 0.005 ? "Igual à estimativa inicial" : `${fmtBRL(Math.abs(dif))} ${dif > 0 ? "acima" : "abaixo"} da estimativa inicial`}
                </div>
              </div>
            </div>
            <div data-vk-ff-etapas-resumo="1" style={{ fontSize: 11.5, color: "#4b5563", marginTop: 12, lineHeight: 1.45 }}>
              Na nova estimativa, falta o que as etapas abertas ainda têm do estimado. Etapas concluídas:{" "}
              <b style={{ color: "#111827" }}>economia {fmtBRL(fe.economia)}</b> · <b style={{ color: fe.estouroConcluidas > 0 ? "#dc2626" : "#111827" }}>estouro {fmtBRL(fe.estouroConcluidas)}</b>
              {fe.estouroAbertas > 0 && <> · etapas abertas já acima do estimado: <b style={{ color: "#dc2626" }}>{fmtBRL(fe.estouroAbertas)}</b></>}.
            </div>
          </div>
        );
      })() : (
      <div style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 14, padding: isMobile ? 14 : "16px 18px",
        marginBottom: 18, display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 190 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827", marginBottom: 8 }}>Custo total realizado</div>
          <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 14px", alignItems: "baseline" }}>
            <span style={{ fontSize: 12, color: "#4b5563" }}>Estimado</span>
            <span style={{ fontSize: 14, fontWeight: 600, color: "#111827", fontVariantNumeric: "tabular-nums" }}>{num(pl.custo.estimado)}</span>
            <span style={{ fontSize: 12, color: "#4b5563" }}>Gasto</span>
            <span style={{ fontSize: 14, fontWeight: 600, color: "#111827", fontVariantNumeric: "tabular-nums" }}>{num(pl.custo.realizado)}</span>
            {prog.medivel && (
              <>
                <span style={{ fontSize: 12, color: "#4b5563" }}>{prog.acima ? "Passou em" : "Falta"}</span>
                <span style={{ fontSize: 14, fontWeight: 600, color: prog.acima ? "#dc2626" : "#111827", fontVariantNumeric: "tabular-nums" }}>
                  {num(Math.abs(prog.resta))}
                </span>
              </>
            )}
          </div>
          {!prog.medivel && (
            <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 8 }}>
              Sem estimativa não há contra o que comparar — preencha na aba Preencher.
            </div>
          )}
        </div>
        <AnelCusto progresso={prog} tamanho={isMobile ? 92 : 112} />
      </div>
      )}

      {/* ── o P&L conta a conta ── */}
      {pl.vazio ? (
        <div style={{ padding: 24, textAlign: "center", color: "#4b5563", fontSize: 12.5,
          border: "1px dashed rgba(38,36,33,0.18)", borderRadius: 9, background: "#fafafa" }}>
          Nada estimado nem pago ainda. Preencha a estimativa na aba Preencher; o que for pago em contas a pagar aparece aqui do lado.
        </div>
      ) : (
        <div style={{ border: "1px solid rgba(38,36,33,0.12)", borderRadius: 12, overflow: "hidden" }}>
          <div style={{ display: "flex", gap: 6, padding: "10px 12px 0", flexWrap: "wrap", alignItems: "center" }}>
            {[["conta", "Por conta"], ["etapa", "Por etapa"]].map(([v, r]) => (
              <button key={v} onClick={() => setVisao(v)}
                style={{ fontFamily: "inherit", fontSize: 12, padding: "5px 12px", borderRadius: 8, cursor: "pointer",
                  border: `1px solid ${visao === v ? "#0474f4" : "rgba(38,36,33,0.16)"}`,
                  background: visao === v ? "#eef5ff" : "#fff",
                  color: visao === v ? "#0474f4" : "#4b5563", fontWeight: visao === v ? 600 : 500 }}>{r}</button>
            ))}
            <button onClick={() => setSoCusto(!soCusto)}
              title="Esconde preço de venda, terreno e tributos — sobra o que custa construir"
              style={{ fontFamily: "inherit", fontSize: 12, padding: "5px 12px", borderRadius: 8, cursor: "pointer",
                marginLeft: "auto",
                border: `1px solid ${soCusto ? "#0474f4" : "rgba(38,36,33,0.16)"}`,
                background: soCusto ? "#eef5ff" : "#fff",
                color: soCusto ? "#0474f4" : "#4b5563", fontWeight: soCusto ? 600 : 500 }}>
              Só custo de obra
            </button>
          </div>
          <div style={{ ...(gradeEtapa || grade), padding: "8px 12px", borderBottom: "1px solid rgba(38,36,33,0.10)" }}>
            <span style={cab}>{visao === "etapa" ? "Etapa" : "Conta"}</span>
            {comOrcado && !isMobile && <span style={{ ...cab, textAlign: "right" }} title="Do orçamento da obra, item a item">Orçado</span>}
            {!(comOrcado && isMobile) && <span style={{ ...cab, textAlign: "right" }}>Estimado</span>}
            {comOrcado && isMobile && <span style={{ ...cab, textAlign: "right" }}>Orçado</span>}
            <span style={{ ...cab, textAlign: "right" }}>Realizado</span>
            {!isMobile && <span style={{ ...cab, textAlign: "right" }}>Saldo</span>}
          </div>
          {visao === "etapa" ? (
            <>
              {porEtapa.linhas.map(e => (
                <div key={e.etapaId || "sem"} style={{ ...(gradeEtapa || grade), padding: "6px 12px", borderTop: "1px solid rgba(38,36,33,0.06)" }}>
                  <span style={{ fontSize: 12.5, color: "#111827", minWidth: 0, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <span>{e.nome}
                    {e.notas ? <span style={{ fontSize: 10.5, color: "#9ca3af" }}> · {e.notas} {e.notas === 1 ? "nota" : "notas"}</span> : null}</span>
                    {e.etapaId && concluidas[e.etapaId] ? (
                      <button type="button" data-vk-etapa-concluida={e.etapaId}
                        disabled={!aoConcluirEtapa} title={aoConcluirEtapa ? "Mudar a data ou reabrir a etapa" : ""}
                        onClick={() => aoConcluirEtapa && setConcluindo({ etapaId: e.etapaId, nome: e.nome, inicio: concluidas[e.etapaId].inicio || inicioDaEtapa(e.etapaId), data: concluidas[e.etapaId].em || hojeEtapa, ja: true })}
                        style={{ fontFamily: "inherit", fontSize: 10.5, fontWeight: 600, padding: "1px 7px", borderRadius: 999, border: "1px solid #a7f3d0",
                          background: "#ecfdf5", color: "#047857", cursor: aoConcluirEtapa ? "pointer" : "default" }}>
                        ✓ {concluidas[e.etapaId].inicio ? `${dataBR(concluidas[e.etapaId].inicio)} a ${dataBR(concluidas[e.etapaId].em)}` : `Concluída ${dataBR(concluidas[e.etapaId].em)}`}</button>
                    ) : e.etapaId && aoConcluirEtapa ? (
                      <button type="button" data-vk-concluir-etapa={e.etapaId}
                        onClick={() => setConcluindo({ etapaId: e.etapaId, nome: e.nome, inicio: inicioDaEtapa(e.etapaId), data: hojeEtapa, ja: false })}
                        style={{ fontFamily: "inherit", fontSize: 10.5, padding: "1px 7px", borderRadius: 999, border: "1px solid rgba(38,36,33,0.18)",
                          background: "#fff", color: "#4b5563", cursor: "pointer" }}>Concluir</button>
                    ) : null}
                  </span>
                  {comOrcado && !isMobile && <span style={{ ...celula, color: "#6b7280" }}>{num(e.orcado)}</span>}
                  {!(comOrcado && isMobile) && <span style={{ ...celula, color: "#6b7280" }}>{num(e.estimado)}</span>}
                  {comOrcado && isMobile && <span style={{ ...celula, color: "#6b7280" }}>{num(e.orcado)}</span>}
                  <span style={{ ...celula, color: "#111827" }}>{num(e.realizado)}</span>
                  {!isMobile && <span style={{ ...celula, color: (comOrcado ? e.saldoOrcado : e.saldo) < -0.005 ? "#dc2626" : "#6b7280" }}>
                    {num(comOrcado ? e.saldoOrcado : e.saldo)}</span>}
                </div>
              ))}
              <div style={{ ...(gradeEtapa || grade), padding: "8px 12px", background: "#fafafa", borderTop: "1px solid rgba(38,36,33,0.10)" }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: "#111827" }}>TOTAL DA OBRA</span>
                {comOrcado && !isMobile && <span style={{ ...celula, fontWeight: 700 }}>{num(porEtapa.orcado)}</span>}
                {!(comOrcado && isMobile) && <span style={{ ...celula, fontWeight: 700 }}>{num(porEtapa.estimado)}</span>}
                {comOrcado && isMobile && <span style={{ ...celula, fontWeight: 700 }}>{num(porEtapa.orcado)}</span>}
                <span style={{ ...celula, fontWeight: 700 }}>{num(porEtapa.realizado)}</span>
                {!isMobile && <span style={{ ...celula, fontWeight: 700, color: (comOrcado ? porEtapa.saldoOrcado : porEtapa.saldo) < -0.005 ? "#dc2626" : "#4b5563" }}>
                  {num(comOrcado ? porEtapa.saldoOrcado : porEtapa.saldo)}</span>}
              </div>
              {comOrcado && (
                <div style={{ fontSize: 11, color: "#6b7280", padding: "8px 12px", lineHeight: 1.5 }}>
                  <b style={{ color: "#4b5563" }}>Orçado</b> vem do orçamento da obra, item a item, e é o que fala por etapa.
                  {" "}<b style={{ color: "#4b5563" }}>Estimado</b> vem do quadro do P&amp;L, que fala por conta contábil — o que
                  não tem etapa marcada cai em "Sem etapa". Os dois são contas do mesmo gasto, por caminhos diferentes:
                  não se somam.
                </div>
              )}
            </>
          ) : pl.blocos.map(b => (
            <div key={b.grupo.id}>
              <div style={{ ...grade, padding: "7px 12px", background: "#fafafa", borderTop: "1px solid rgba(38,36,33,0.10)" }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: "#111827" }}>{b.grupo.titulo}</span>
                <span style={{ ...celula, fontWeight: 700 }}>{num(b.estimado)}</span>
                <span style={{ ...celula, fontWeight: 700 }}>{num(b.realizado)}</span>
                {!isMobile && <span style={{ ...celula, fontWeight: 700, color: "#4b5563" }}>{num(b.estimado - b.realizado)}</span>}
              </div>
              {b.linhas.map(l => {
                const etapas = subcontasDaConta(itens, contasPagar, l.conta.id);
                const infoVenda = l.conta.id === "venda_imovel" && aReceberVenda > 0.005;
                const abrivel = etapas.length > 1 || infoVenda;
                const aberta = contaAberta === l.conta.id;
                return (
                <div key={l.conta.id}>
                <div style={{ ...grade, padding: "6px 12px", borderTop: "1px solid rgba(38,36,33,0.06)",
                    cursor: abrivel ? "pointer" : "default" }}
                  onClick={() => abrivel && setContaAberta(aberta ? null : l.conta.id)}>
                  <span style={{ fontSize: 12.5, color: "#4b5563", minWidth: 0 }}>
                    {abrivel && (
                      <span style={{ display: "inline-block", width: 12, color: "#9ca3af", fontSize: 9,
                        transform: aberta ? "rotate(90deg)" : "none", transition: "transform .15s" }}>▶</span>
                    )}
                    {l.conta.nome}
                    {abrivel && etapas.length > 1 && <span style={{ fontSize: 10.5, color: "#9ca3af" }}> · {etapas.length} grupos</span>}
                  </span>
                  <span style={{ ...celula, color: "#6b7280" }}>{num(l.estimado)}</span>
                  <span style={{ ...celula, color: "#111827" }}>{num(l.realizado)}</span>
                  {!isMobile && <span style={{ ...celula, color: l.saldo < -0.005 ? "#dc2626" : "#6b7280" }}>{num(l.saldo)}</span>}
                </div>
                {aberta && etapas.map(e => (
                  <div key={e.chave || "sem"} style={{ ...grade, padding: "5px 12px 5px 30px",
                    borderTop: "1px solid rgba(38,36,33,0.04)", background: "#fcfcfd" }}>
                    <span style={{ fontSize: 12, color: "#6b7280", minWidth: 0 }}>{e.nome}</span>
                    <span style={{ ...celula, fontSize: 12, color: "#9ca3af" }}>{num(e.estimado)}</span>
                    <span style={{ ...celula, fontSize: 12, color: "#4b5563" }}>{num(e.realizado)}</span>
                    {!isMobile && <span style={{ ...celula, fontSize: 12, color: e.saldo < -0.005 ? "#dc2626" : "#9ca3af" }}>{num(e.saldo)}</span>}
                  </div>
                ))}
                {aberta && infoVenda && (
                  <div data-vk-venda-a-receber="1" style={{ ...grade, padding: "5px 12px 5px 30px", borderTop: "1px solid rgba(38,36,33,0.04)", background: "#fcfcfd" }}>
                    <span style={{ fontSize: 12, color: "#9ca3af", fontStyle: "italic", minWidth: 0 }}>A receber da venda (informativo, fora do realizado)</span>
                    <span />
                    <span style={{ ...celula, fontSize: 12, color: "#9ca3af", fontStyle: "italic" }}>({num(aReceberVenda)})</span>
                    {!isMobile && <span />}
                  </div>
                )}
                </div>
                );
              })}
            </div>
          ))}
          <div style={{ ...grade, padding: "9px 12px", borderTop: "1.5px solid rgba(38,36,33,0.14)", background: "#fafafa" }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: "#111827" }}>
              {soCusto ? "CUSTO DE CONSTRUÇÃO" : "CUSTO TOTAL"}
            </span>
            <span style={{ ...celula, fontWeight: 700 }}>{num(pl.custo.estimado)}</span>
            <span style={{ ...celula, fontWeight: 700 }}>{num(pl.custo.realizado)}</span>
            {!isMobile && <span />}
          </div>
        </div>
      )}
      {concluindo && (
        <div data-vk-modal-concluir-etapa="1" style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,0.45)", zIndex: 1000,
          display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ background: "#fff", borderRadius: 14, width: "min(380px, 100%)", padding: 18, display: "grid", gap: 12, boxShadow: "0 20px 50px rgba(0,0,0,0.25)" }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{concluindo.ja ? "Etapa concluída" : "Concluir a etapa"}</div>
              <div style={{ fontSize: 12.5, color: "#6b7280", marginTop: 2 }}>{concluindo.nome} — a partir daí não se espera mais gasto nela.</div>
            </div>
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "1fr 1fr" }}>
              {[["inicio", "Começou em", "data-vk-data-inicio-etapa"], ["data", "Terminou em", "data-vk-data-conclusao"]].map(([k, rotulo, attr]) => (
                <label key={k} style={{ display: "grid", gap: 4, minWidth: 0 }}>
                  <span style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: .4, color: "#6b7280", fontWeight: 600 }}>{rotulo}</span>
                  <input {...{ [attr]: "1" }} type="date" value={concluindo[k] || ""} max={hojeEtapa}
                    onChange={(ev) => setConcluindo({ ...concluindo, [k]: ev.target.value, erro: "" })}
                    style={{ fontFamily: "inherit", fontSize: 14, padding: "8px 8px", borderRadius: 9, border: "1px solid rgba(38,36,33,0.2)", minWidth: 0, width: "100%", boxSizing: "border-box" }} />
                </label>
              ))}
            </div>
            {concluindo.erro && <div style={{ fontSize: 12, color: "#b91c1c" }}>{concluindo.erro}</div>}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
              {concluindo.ja && (
                <button type="button" data-vk-reabrir-etapa="1" onClick={() => { aoConcluirEtapa(concluindo.etapaId, null); setConcluindo(null); }}
                  style={{ fontFamily: "inherit", fontSize: 12.5, padding: "8px 14px", borderRadius: 9, border: "1px solid rgba(185,28,28,0.35)",
                    background: "#fff", color: "#b91c1c", cursor: "pointer", marginRight: "auto" }}>Reabrir</button>
              )}
              <button type="button" onClick={() => setConcluindo(null)}
                style={{ fontFamily: "inherit", fontSize: 12.5, padding: "8px 14px", borderRadius: 9, border: "1px solid rgba(38,36,33,0.18)", background: "#fff", cursor: "pointer" }}>Cancelar</button>
              <button type="button" data-vk-confirmar-conclusao="1" disabled={!/^\d{4}-\d{2}-\d{2}$/.test(String(concluindo.data || ""))}
                onClick={() => {
                  const ini = String(concluindo.inicio || "");
                  if (ini && !/^\d{4}-\d{2}-\d{2}$/.test(ini)) { setConcluindo({ ...concluindo, erro: "Data de início inválida." }); return; }
                  if (ini && ini > concluindo.data) { setConcluindo({ ...concluindo, erro: "O início não pode ser depois do fim." }); return; }
                  aoConcluirEtapa(concluindo.etapaId, { inicio: ini, em: concluindo.data }); setConcluindo(null);
                }}
                style={{ fontFamily: "inherit", fontSize: 12.5, padding: "8px 14px", borderRadius: 9, border: "1px solid #0474f4", background: "#0474f4", color: "#fff", cursor: "pointer", fontWeight: 600 }}>
                {concluindo.ja ? "Salvar" : "Concluir"}</button>
            </div>
          </div>
        </div>
      )}
      <div style={{ fontSize: 11, color: "#6b7280", marginTop: 8 }}>
        “Realizado” é o que já foi <strong style={{ color: "#4b5563" }}>pago</strong> em contas a pagar, acumulado até hoje —
        conta em aberto não entra; a compra no cartão do escritório entra inteira (parcelas pagas e a pagar). Aqui é só custo — as vendas
        ficam no Resultado (P&amp;L). “Estimado” vem da aba Preencher.
        {soCusto && " Preço de venda, terreno e tributos ficam fora deste quadro — só o que custa construir."}
        {clientePaga && " O cliente paga os fornecedores direto, então a obra fecha no custo."}
      </div>
    </div>
  );
}

// ── Quadro de preenchimento da estimativa ─────────────────────
// Uma linha por conta do plano, o valor digitado direto. É o caminho para
// dar o primeiro número em quarenta contas sem quarenta idas ao formulário;
// o detalhe item a item continua existindo em "Por conta".
// O Físico-Financeiro é só o custo de executar a obra: as vendas (entradas)
// ficam no Resultado (P&L), e o terreno e o IR sobre a receita também — são
// do negócio, não da execução.
const FF_CONTAS_FORA = ["ir_receita"];
function gruposDoFisicoFinanceiro() {
  return (typeof GRUPOS_PL !== "undefined" ? GRUPOS_PL : []).filter((g) => g.id !== "receitas" && g.id !== "terreno");
}
function contaForaDoFisicoFinanceiro(contaId) {
  const c = (typeof PLANO_CONTAS !== "undefined" ? PLANO_CONTAS : []).find((x) => x && x.id === contaId);
  if (FF_CONTAS_FORA.indexOf((c && c.pai) || contaId) >= 0) return true;
  return !!c && (c.grupo === "receitas" || c.grupo === "terreno");
}
function QuadroEstimativaPL({ itens, podeEditar, isMobile, aoDefinir, fmtBRL, clientePaga }) {
  const linhas = linhasEstimativaPL(itens, gruposDoFisicoFinanceiro(), PLANO_CONTAS).filter((l) => !contaForaDoFisicoFinanceiro(l.contaId));
  const totais = totaisEstimativaPL((itens || []).filter((i) => i && !contaForaDoFisicoFinanceiro(i.contaId)), gruposDoFisicoFinanceiro(), PLANO_CONTAS);
  const custoEstimado = gruposDoFisicoFinanceiro().filter((g) => g.sinal < 0 && g.entra_no_resultado !== false)
    .reduce((t, g) => t + (totais.porGrupo[g.id] || 0), 0);
  const fecho = { rotulo: "Custo estimado da obra", valor: Math.round(custoEstimado * 100) / 100, porGrupo: totais.porGrupo,
    nota: "Só o custo. As vendas ficam no Resultado (P&L). “Excluídas” aparece no quadro, mas fica de fora do custo." };
  const cel = { border: "1.5px solid rgba(38,36,33,0.16)", borderRadius: 9, padding: "6px 9px", fontSize: 12.5,
    color: "#111827", outline: "none", background: "#fff", fontFamily: "inherit", width: "100%",
    boxSizing: "border-box", textAlign: "right" };
  const grade = { display: "grid", gridTemplateColumns: isMobile ? "1fr 130px" : "minmax(190px, 1fr) 150px 150px", gap: 10, alignItems: "center" };
  const porGrupo = {};
  for (const l of linhas) (porGrupo[l.grupoId] || (porGrupo[l.grupoId] = [])).push(l);
  // Grupo sem nada estimado mostra travessão, não "R$ 0,00" — zero aqui é
  // ausência de estimativa, e a linha da conta já usa a mesma convenção.
  const dinheiroOuTraco = (v) => (Math.abs(v) < 0.005 ? "—" : fmtBRL(v));
  // O menos vai na frente do símbolo: "− R$ 1.030.000,00", não "R$ -1.030.000,00".
  const comSinal = (v) => (v < -0.005 ? "− " + fmtBRL(Math.abs(v)) : fmtBRL(v));

  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontSize: 12, color: "#4b5563", marginBottom: 14 }}>
        Um campo por conta do P&amp;L. Campo em branco é conta sem estimativa — não é conta estimada em zero.
        Contas que já têm itens detalhados em “Por conta” mostram a soma deles e não são editadas aqui.
      </div>
      {gruposDoFisicoFinanceiro().map(g => {
        const ls = porGrupo[g.id] || [];
        if (!ls.length) return null;
        return (
          <div key={g.id} style={{ marginBottom: 18 }}>
            <div style={{ ...grade, borderBottom: "1.5px solid rgba(38,36,33,0.14)", paddingBottom: 6, marginBottom: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#111827", textTransform: "uppercase", letterSpacing: 0.5 }}>{g.titulo}</div>
              {!isMobile && <div />}
              <div style={{ fontSize: 12.5, fontWeight: 700, color: "#111827", textAlign: "right" }}>{dinheiroOuTraco(totais.porGrupo[g.id] || 0)}</div>
            </div>
            {ls.map(l => (
              <div key={l.contaId} style={{ ...grade, marginBottom: 7 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, color: "#111827" }}>{l.nome}</div>
                  {!l.editavel && (
                    <div style={{ fontSize: 10.5, color: "#6b7280" }}>
                      {l.detalhados === 1 ? "1 item detalhado" : `${l.detalhados} itens detalhados`} — edite em “Por conta”
                    </div>
                  )}
                </div>
                {!isMobile && (
                  l.editavel && podeEditar ? (
                    <CampoNumeroBR estilo={cel} casas={2} valor={l.valorQuadro} placeholder="—"
                      aoMudar={(v) => aoDefinir(l.contaId, v)} />
                  ) : <div />
                )}
                <div style={{ fontSize: 12.5, fontWeight: l.total > 0 ? 600 : 400, color: l.total > 0 ? "#111827" : "#9ca3af", textAlign: "right", whiteSpace: "nowrap" }}>
                  {l.total > 0 ? fmtBRL(l.total) : "—"}
                </div>
                {isMobile && l.editavel && podeEditar && (
                  <div style={{ gridColumn: "1 / -1" }}>
                    <CampoNumeroBR estilo={cel} casas={2} valor={l.valorQuadro} placeholder="—"
                      aoMudar={(v) => aoDefinir(l.contaId, v)} />
                  </div>
                )}
              </div>
            ))}
          </div>
        );
      })}
      <div style={{ ...grade, borderTop: "1.5px solid rgba(38,36,33,0.14)", paddingTop: 10 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: "#111827" }}>{fecho.rotulo}</div>
        {!isMobile && <div />}
        <div style={{ fontSize: 13.5, fontWeight: 700, color: fecho.valor < 0 ? "#dc2626" : "#15803d", textAlign: "right", whiteSpace: "nowrap" }}>
          {comSinal(fecho.valor)}
        </div>
      </div>
      <div style={{ fontSize: 11, color: "#6b7280", marginTop: 6 }}>
        {fecho.nota}
        {!clientePaga && (totais.porGrupo.receitas || 0) < 0.005 && " Sem entrada estimada ainda, o resultado é o custo inteiro."}
      </div>
    </div>
  );
}


// ── O que a obra pagou e o escritório ainda não viu ─────────────
// Painel de leitura, de propósito. A travessia acontece na baixa; este
// quadro só mostra o que ficou para trás, para ser conciliado contra o
// banco. Ver <- isto é um relatório, não uma ação.
// A regra de quem vai para onde mora em escritorio-financeiro.jsx. Aqui é
// só a vitrine: mostrar o que vai acontecer ANTES de gravar, porque escrever
// no extrato sem a pessoa ver é mexer em saldo sem avisar. Nada sai daqui
// sem um clique e uma confirmação.
// O aviso de que a baixa atravessou. Vive fora das telas porque há dois
// lugares onde se paga — contas a pagar e o pedido que nasce pago, lá nas
// cotações — e o recado tem que aparecer onde a mão está.
function AvisoDoExtrato({ aviso, aoFechar, fmtBRL }) {
  if (!aviso) return null;
  const ap = aviso.lancamentos || [], bl = aviso.bloqueados || [], ct = aviso.noCartao || [];
  const porConta = [];
  const indice = {};
  for (const l of ap) {
    if (!indice[l.contaId]) { indice[l.contaId] = { contaId: l.contaId, valor: 0 }; porConta.push(indice[l.contaId]); }
    indice[l.contaId].valor = Math.round((indice[l.contaId].valor + (Number(l.valor) || 0)) * 100) / 100;
  }
  const nomeDaConta = (id) => {
    const c = typeof contaEscritorio === "function" ? contaEscritorio(id) : null;
    return c ? c.nome : id;
  };
  const ondeVer = aviso.modo === "empreendimento"
    ? "Escritório → Financeiro, no quadro Empreendimentos"
    : "Escritório → Financeiro, no bloco Gestão de obras";
  return (
    <div style={{ border: "1px solid rgba(4,116,244,0.30)", background: "rgba(4,116,244,0.05)",
      borderRadius: 14, padding: "12px 14px", marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: AZUL_VK }}>
          {ap.length === 0 && ct.length ? "Pago no cartão"
            : ap.length === 1 ? "Entrou no extrato do escritório" : `${ap.length} lançamentos entraram no extrato do escritório`}
        </div>
        <button type="button" onClick={aoFechar}
          style={{ border: "none", background: "transparent", color: AZUL_VK, cursor: "pointer",
            fontFamily: "inherit", fontSize: 12.5, padding: 0 }}>Fechar</button>
      </div>
      {porConta.length > 0 && (
        <div style={{ fontSize: 12.5, color: "#374151", marginTop: 6 }}>
          {porConta.map(c => `${nomeDaConta(c.contaId)} ${fmtBRL(c.valor)}`).join(" · ")}
          <span style={{ color: "#6b7280" }}> — veja em {ondeVer}.</span>
        </div>
      )}
      {aviso.modo === "empreendimento" && ap.length > 0 && (
        <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 4 }}>
          Não entra no resultado do mês: soma no valor do imóvel e vira lucro no dia da venda.
        </div>
      )}
      {ct.length > 0 && (
        <div style={{ fontSize: 12.5, color: "#374151", marginTop: ap.length ? 8 : 6,
          paddingTop: ap.length ? 8 : 0, borderTop: ap.length ? "1px solid rgba(38,36,33,0.08)" : "none" }}>
          {fmtBRL(ct.reduce((s, x) => s + x.valor, 0))} no cartão — o custo da obra já está lançado;
          o extrato do escritório recebe quando você fechar a fatura
          {(() => { const f = [...new Set(ct.flatMap(x => x.faturas))].sort();
            const m = f.map((typeof mesAnoPorExtenso === "function" ? mesAnoPorExtenso : (x) => x));
            return m.length ? " de " + m.join(", ") : ""; })()}
          , em Escritório → Cartões.
        </div>
      )}
      {bl.length > 0 && (
        <div style={{ fontSize: 12.5, color: "#b45309", marginTop: 8, paddingTop: 8,
          borderTop: "1px solid rgba(38,36,33,0.08)" }}>
          {bl.length === 1 ? "1 lançamento não entrou" : `${bl.length} lançamentos não entraram`}: {bl[0].motivo}
          {" "}O mês está fechado e não muda. Se o pagamento é de um mês aberto, desfaça a baixa e pague de novo
          com a data certa — ela atravessa na hora.
        </div>
      )}
    </div>
  );
}

function PonteEscritorioView({ obra, cliente, contasPagar, entradas, data, isMobile, fmtBRL }) {
  const fechamentos = typeof fechamentosDoEscritorio === "function" ? fechamentosDoEscritorio(data) : {};
  const jaNoEscritorio = typeof lancamentosDoEscritorio === "function" ? lancamentosDoEscritorio(data) : [];

  const r = useMemo(function () {
    if (typeof lancamentosDaObraParaEscritorio !== "function") return null;
    return lancamentosDaObraParaEscritorio(obra, cliente, {
      contasPagar: contasPagar, entradas: entradas,
      fechamentos: fechamentos, lancamentos: jaNoEscritorio,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [obra, cliente, contasPagar, entradas, data]);

  if (!r) return null;

  const explicacao = r.modo === "empreendimento"
    ? "O empreendimento é do escritório, então tudo passa pela conta dele: terreno, construção, taxas e a venda. Nada disso forma resultado no mês — soma no valor do imóvel e vira lucro no dia da venda."
    : r.modo === "clientePaga"
      ? "Esta obra está marcada como “o cliente realiza os pagamentos”: o dinheiro dos fornecedores não passa pela conta do escritório. Só o gerenciamento atravessa, porque honorário é do escritório de qualquer jeito."
      : "O dinheiro do cliente passa pela conta do escritório: entra como consignação e sai como pagamento. Nenhum dos dois é receita — é dinheiro em trânsito. O gerenciamento, sim, é receita.";

  // Agrupa por conta do escritório: o que interessa antes de gravar é
  // "quanto vai para cada conta", não a lista de cinquenta linhas.
  const porConta = [];
  const indice = {};
  for (const l of r.lancamentos) {
    if (!indice[l.contaId]) { indice[l.contaId] = { contaId: l.contaId, quantos: 0, valor: 0 }; porConta.push(indice[l.contaId]); }
    indice[l.contaId].quantos++;
    indice[l.contaId].valor = Math.round((indice[l.contaId].valor + (Number(l.valor) || 0)) * 100) / 100;
  }
  porConta.sort((a, b) => b.valor - a.valor);
  const nomeDaConta = (id) => {
    const c = typeof contaEscritorio === "function" ? contaEscritorio(id) : null;
    return c ? c.nome : id;
  };

  // Ignorados iguais viram uma linha só: "3 compras no cartão de crédito".
  const porMotivo = [];
  const iMotivo = {};
  for (const x of r.ignorados) {
    if (!iMotivo[x.motivo]) { iMotivo[x.motivo] = { motivo: x.motivo, quantos: 0, valor: 0 }; porMotivo.push(iMotivo[x.motivo]); }
    iMotivo[x.motivo].quantos++;
    iMotivo[x.motivo].valor = Math.round((iMotivo[x.motivo].valor + (Number(x.valor) || 0)) * 100) / 100;
  }
  porMotivo.sort((a, b) => b.valor - a.valor);

  // Em partes, e não no atalho "border": quem herda esta caixa troca só a cor,
  // e misturar atalho com propriedade solta faz o React reclamar — com razão,
  // porque a ordem entre os dois não é garantida.
  const caixa = { borderWidth: 1, borderStyle: "solid", borderColor: "rgba(38,36,33,0.14)",
    borderRadius: 12, padding: 14, marginBottom: 12, background: "#fff" };
  const titulo = { fontSize: 12.5, fontWeight: 700, color: "#111827", marginBottom: 8 };

  return (
    <div>
      <div style={{ fontSize: 12, color: "#4b5563", marginBottom: 12, lineHeight: 1.5 }}>{explicacao}</div>

      {r.lancamentos.length > 0 ? (
        <div style={{ ...caixa, borderColor: "rgba(4,116,244,0.35)", background: "#f7fbff" }}>
          <div style={titulo}>
            {r.lancamentos.length === 1 ? "1 lançamento a mandar" : `${r.lancamentos.length} lançamentos a mandar`}
            <span style={{ fontWeight: 400, color: "#4b5563" }}> · {fmtBRL(r.total)}</span>
          </div>
          {porConta.map((c) => (
            <div key={c.contaId} style={{ display: "flex", justifyContent: "space-between", gap: 10,
              fontSize: 12.5, padding: "4px 0", borderTop: "1px solid rgba(38,36,33,0.06)" }}>
              <span style={{ color: "#111827" }}>
                {nomeDaConta(c.contaId)}
                <span style={{ color: "#6b7280" }}> · {c.quantos === 1 ? "1 lançamento" : c.quantos + " lançamentos"}</span>
              </span>
              <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{fmtBRL(c.valor)}</span>
            </div>
          ))}
          {/* Sem botão de propósito. Mandar em lote era a segunda rota para o
              mesmo dinheiro, e duas rotas é como o mesmo gasto entra duas
              vezes — uma pela mão, outra pelo lote. O que atravessa agora
              atravessa na baixa, na hora em que o dinheiro sai. O que está
              nesta lista é o que foi pago ANTES disso existir: é trabalho de
              conciliação contra o extrato do banco, não de um clique. */}
          <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 10, lineHeight: 1.5 }}>
            Isto é o que foi pago nesta obra e nunca atravessou — pagamentos anteriores à travessia
            automática, ou trazidos por importação. Não há botão para mandar em lote: boa parte disto
            costuma já estar no escritório lançada à mão, e mandar de novo contaria o gasto duas vezes.
            Confira contra o extrato do banco, mês a mês. Daqui para frente, a baixa já atravessa sozinha.
          </div>
        </div>
      ) : (
        <div style={{ ...caixa, textAlign: "center", color: "#6b7280", fontSize: 12.5 }}>
          {r.existentes.length
            ? "Tudo que esta obra pagou já está no extrato do escritório."
            : "Nada a mandar por enquanto — só o que já foi pago atravessa."}
        </div>
      )}

      {r.existentes.length > 0 && (
        <div style={{ fontSize: 11.5, color: "#6b7280", marginBottom: 12 }}>
          {r.existentes.length === 1 ? "1 lançamento já foi mandado antes" : `${r.existentes.length} lançamentos já foram mandados antes`} — não entram de novo.
        </div>
      )}

      {r.bloqueados.length > 0 && (
        <div style={{ ...caixa, borderColor: "#f59e0b", background: "#fffbeb" }}>
          <div style={titulo}>
            {r.bloqueados.length === 1 ? "1 pagamento em mês fechado" : `${r.bloqueados.length} pagamentos em mês fechado`}
            <span style={{ fontWeight: 400, color: "#4b5563" }}> · {fmtBRL(r.totalBloqueado)}</span>
          </div>
          <div style={{ fontSize: 11.5, color: "#4b5563" }}>
            Mês fechado é passado conferido contra o banco: nada entra nele. Reabra o mês no Financeiro do
            escritório se precisar, ou deixe como está.
          </div>
        </div>
      )}

      {porMotivo.length > 0 && (
        <div style={caixa}>
          <div style={titulo}>O que não atravessa</div>
          {porMotivo.map((m) => (
            <div key={m.motivo} style={{ display: "flex", justifyContent: "space-between", gap: 10,
              fontSize: 12, padding: "4px 0", borderTop: "1px solid rgba(38,36,33,0.06)", color: "#4b5563" }}>
              <span>{m.quantos === 1 ? "1 lançamento" : m.quantos + " lançamentos"} — {m.motivo}</span>
              <span style={{ whiteSpace: "nowrap" }}>{fmtBRL(m.valor)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// A janela de edição do pedido (a das cotações), aberta de contas a pagar.
// Pergunta se a IA está disponível só quando abre — não a cada obra aberta.
function PainelPedidoDaObra(props) {
  const ia = typeof useIaDisponivel === "function" ? useIaDisponivel() : false;
  return <PainelPedidoLoja {...props} iaDisponivel={!!ia} />;
}

function GestaoObraPanel({ cliente, data, save, isMobile, obraInicial, onSairDaObra, entradaInicial, aoTerminarEntrada, vistaInicial }) {
  const perm = getPermissoes("obras");
  // Chegando com uma Entrada já lida (veio da lista de Obras), a tela abre
  // direto em Cotações: é lá que as três portas de saída moram.
  // Lançar (pago ou a pagar) e pagar parcela vindos da Entrada da lista de
  // Obras não passam por tela nenhuma: a obra grava e devolve o controle —
  // quem lança uma nota quer voltar para a Entrada, não cair nas cotações.
  const entradaDireta = !!(entradaInicial && aoTerminarEntrada
    && (entradaInicial.destino === "lancar" || entradaInicial.destino === "despesa"));
  // vistaInicial: aberta direto numa parte da obra (o portal de cotação abre o card dele)
  const [view, setView] = useState(vistaInicial && obraInicial ? vistaInicial : entradaDireta ? "detalheObra" : entradaInicial ? "cotacoesObra" : obraInicial ? "detalheObra" : "lista");
  // Pedido de abrir a caixa da Entrada vindo do card do painel da obra.
  const [abrirEntrada, setAbrirEntrada] = useState(false);
  // a cotação que a tela de compras abre já no lugar (vinda do contrato)
  const [cotacaoInicialId, setCotacaoInicialId] = useState("");
  const [formObra, setFormObra] = useState(null);
  const [formContrato, setFormContrato] = useState(null);
  // Gerador de contratos: `contratoGerando` é o rascunho em edição e
  // `contratoAberto` é o contrato salvo que está sendo lido/impresso.
  const [contratoGerando, setContratoGerando] = useState(null);
  const [contratoAberto, setContratoAberto] = useState(null);
  // o contrato de gestão de obra aberto no painel com condições e IA
  const [gestaoAberta, setGestaoAberta] = useState(null);
  // Cadastro rápido de prestador, aberto de dentro do gerador.
  const [novoPrestador, setNovoPrestador] = useState(null);
  // Cláusulas cujo campo livre "Especificar" está aberto no gerador.
  const [especificando, setEspecificando] = useState({});
  // Aviso de "salvo" no gerador e pedido de impressão vindo do botão Gerar PDF.
  const [contratoSalvoEm, setContratoSalvoEm] = useState(0);
  // Contas a pagar: formulário da conta avulsa em edição.
  const [formConta, setFormConta] = useState(null);
  const [loteDePapeis, setLoteDePapeis] = useState(false);
  const [boletosIA, setBoletosIA] = useState(false);
  const [buscaContas, setBuscaContas] = useState("");
  const [papelContas, setPapelContas] = useState("todos");
  const [contaFiltro, setContaFiltro] = useState("");
  const [etapaFiltro, setEtapaFiltro] = useState("");
  const [papelOcupado, setPapelOcupado] = useState("");
  // "＋ papel" pergunta o que o papel é (nota, comprovante, boleto) antes de
  // abrir o arquivo: guarda de qual conta é a pergunta aberta.
  const [tipoPapelDe, setTipoPapelDe] = useState("");
  const [erroPapel, setErroPapel] = useState("");
  const obraAtualRef = useRef(null);
  // Contas a pagar: como agrupar, o que mostrar e quais grupos estão fechados.
  const [visaoContas, setVisaoContas] = useState("mes");
  // Abre em "A pagar": é o que a tela é. O gráfico segue o mesmo filtro —
  // barra azul do que falta pagar — e os quadros do topo trocam os dois.
  const [filtroContas, setFiltroContas] = useState(FILTRO_CONTAS_PADRAO);
  const [gruposFechados, setGruposFechados] = useState({});
  // Mês escolhido no gráfico: filtra a lista até clicarem fora do gráfico.
  const [mesSelecionado, setMesSelecionado] = useState("");
  const refGrafico = useRef(null);
  useEffect(() => {
    if (!mesSelecionado || typeof document === "undefined") return;
    const fora = (ev) => {
      const alvo = ev.target;
      if (refGrafico.current && refGrafico.current.contains(alvo)) return;
      // botões da própria lista (pagar, editar) não desfazem a escolha
      if (alvo && alvo.closest && alvo.closest("[data-vk-mantem-mes]")) return;
      setMesSelecionado("");
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [mesSelecionado]);
  const [imprimirAoAbrir, setImprimirAoAbrir] = useState(false);
  const [obraSelecionada, setObraSelecionada] = useState(obraInicial || null);
  // Planejamento (P&L estimado) — protótipo iterativo, ver conversa.
  const [formItemPL, setFormItemPL] = useState(null);
  // Cadastro rápido de prestador/loja a partir da busca de um campo (item da
  // estimativa ou conta a pagar): { form, destino, erro }.
  const [prestRapido, setPrestRapido] = useState(null);
  const abrirPrestRapido = (destino, termo) => setPrestRapido({ destino, erro: "",
    form: { nome: termo || "", telefone: "", categoria: destino === "conta" ? "Loja / Comércio" : "Outro" } });
  const salvarPrestRapido = () => {
    const pr = prestRapido;
    const nome = String((pr.form || {}).nome || "").trim();
    if (!nome) { setPrestRapido({ ...pr, erro: "Diga o nome." }); return; }
    const registro = typeof criarPrestadorRapido === "function"
      ? { ...criarPrestadorRapido(pr.form, uid()), origem: "obra" }
      : { tipo: "PJ", ...pr.form, nome, id: uid(), ativo: true, criadoEm: new Date().toISOString(), origem: "obra" };
    save({ ...data, fornecedores: [...(data.fornecedores || []), registro] });
    if (pr.destino === "itemPL") setFormItemPL(f => f && ({ ...f, prestadorId: registro.id }));
    if (pr.destino === "conta") setFormConta(f => f && ({ ...f, prestadorId: registro.id, favorecido: registro.nome }));
    setPrestRapido(null);
  };
  // fechou o formulário de onde o cadastro veio: o cadastro fecha junto
  useEffect(() => {
    if (prestRapido && ((prestRapido.destino === "itemPL" && !formItemPL) || (prestRapido.destino === "conta" && !formConta))) setPrestRapido(null);
  }, [formItemPL, formConta, prestRapido]);
  const blocoPrestRapido = (destino) => prestRapido && prestRapido.destino === destino && typeof CadastroRapidoDePrestador === "function" ? (
    <CadastroRapidoDePrestador form={prestRapido.form} erro={prestRapido.erro} isMobile={isMobile} fornecedores={data.fornecedores || []}
      aoMudar={(form) => setPrestRapido(p => p && ({ ...p, form }))} aoSalvar={salvarPrestRapido} aoCancelar={() => setPrestRapido(null)} />
  ) : null;
  // O Planejamento abre no P&L: a pergunta de todo dia é quanto foi estimado
  // e quanto já saiu, não o formulário de preencher.
  const [visaoPL, setVisaoPL] = useState("pl"); // "pl" | "quadro" | "conta" | "prestador" | "extrato"
  // Cadastro do escritório editado de dentro do gerador de contratos: sem ele
  // o contrato do escritório sai sem CNPJ, endereço e responsável técnico.
  const [formEscritorio, setFormEscritorio] = useState(null);
  // Baixa de conta: telinha com a data de contabilização e o valor pago.
  const [formPagamento, setFormPagamento] = useState(null);
  // Trocar o vencimento de um pedido (ou de todos os da loja): só a data.
  const [editVenc, setEditVenc] = useState(null);
  // O pedido da conta da loja, aberto em contas a pagar na mesma janela de
  // edição da tela de cotações: itens, número, vencimento, papel.
  const [pedidoEditando, setPedidoEditando] = useState(null);   // { cotacao, pedido }
  const [folhaComprov, setFolhaComprov] = useState(null); // { titulo, contas } quando aberta
  // O que a baixa fez no preço do catálogo: { aplicados, pendencias, semCodigo }.
  // Dar baixa muda o preço de referência do insumo, e isso não pode acontecer
  // calado — principalmente o que PAROU, que é o que precisa da mão dele.
  const [avisoPreco, setAvisoPreco] = useState(null);
  // O que a baixa mandou sozinha para o extrato do escritório.
  const [avisoExtrato, setAvisoExtrato] = useState(null);
  // Extrato mensal (P&L realizado): mês escolhido e formulário de entrada.
  const [mesExtrato, setMesExtrato] = useState("");
  const [formEntrada, setFormEntrada] = useState(null);
  // Recalibragem das datas de um contrato já registrado.
  const [formRecalibrar, setFormRecalibrar] = useState(null);
  // Contas com os detalhes abertos na lista (a linha fechada tem 2 linhas).
  const [contasAbertas, setContasAbertas] = useState({});

  const obras = (data.obras || []).filter(o => o.clienteId === cliente.id);
  // empreendimento: as obras dele são os módulos
  const ehEmpDoPainel = !!cliente && typeof ehEmpreendimento === "function" && ehEmpreendimento(cliente);
  const prestadores = data.fornecedores || [];
  // Os contratos moram DENTRO da obra (obra.contratos). A coleção
  // data.contratos nunca foi gravada pelo backend — o contrato ficava só na
  // memória da aba e sumia no reload. A obra é gravada como documento JSON,
  // então é nela que o contrato fica, junto da estimativa.
  const contratosLegado = (data.contratos || []).filter(c => c.clienteId === cliente.id);
  const contratos = [
    ...contratosDasObras(obras, cliente.id),
    // contratos que ficaram em memória antes desta mudança
    ...contratosLegado.filter(c => !obras.some(o => (o.contratos || []).some(x => x.id === c.id))),
  ];
  // data.obras guarda as obras de TODOS os clientes; `obras` acima é só a
  // fatia deste. Gravar a fatia por cima da coleção apagava as obras dos
  // outros clientes — por isso toda escrita passa por aqui.
  // `extras` entra no MESMO save. Dois saves seguidos leem o mesmo retrato
  // antigo de `data`, e o segundo apaga o que o primeiro escreveu — foi assim
  // que uma conta de loja criada pela Entrada sumiu. Quando a baixa precisa
  // mexer no catálogo também, as duas coisas vão juntas ou nenhuma vai.
  // Toda gravada de obra deste cliente passa por aqui, e por isso é aqui que
  // se pergunta se as contas a pagar mudaram. Era o que faltava: cada botão
  // que pagava lembrava de avisar o preço e o extrato, mas o de APAGAR o
  // pedido não — e o lançamento ficava órfão no escritório. Agora não há o
  // que lembrar; quem grava a obra já está avisando.
  //
  // `extras` continua aceito para quem precisa gravar outra coisa no mesmo
  // save (o que vier daqui entra junto).
  const gravarObras = (fatiaCrua, extras) => {
    const fatia = comPapeisNumerados(fatiaCrua);
    const efeito = comProvisoesDasVendas(fatia, efeitosDaFatia(fatia));
    save({ ...data, obras: mesclarPorCliente(data.obras, cliente.id, fatia),
      ...(efeito || {}), ...(extras || {}) });
  };
  // A provisão de documentação das vendas do empreendimento vai para o
  // escritório (sai da venda, entra em Documentação Empreendimentos), com as
  // despesas e a devolução que saem dela. Só quando as vendas mudaram.
  const comProvisoesDasVendas = (fatia, efeito) => {
    if (perm.isCliente || typeof provisaoNoEscritorio !== "function") return efeito;
    const fech = typeof fechamentosDoEscritorio === "function" ? fechamentosDoEscritorio(data) : {};
    let todos = (efeito && efeito.lancamentos) || (data && data.lancamentos) || [];
    const antes = todos;
    for (const o of fatia || []) {
      if (!o || !o.id) continue;
      const velha = (obras || []).find(x => x && x.id === o.id);
      if (velha && velha.vendas === o.vendas) continue;
      todos = provisaoNoEscritorio(todos, o, cliente, { fechamentos: fech });
    }
    return todos === antes ? efeito : { ...(efeito || {}), lancamentos: todos };
  };
  // O número do papel nasce na baixa: a transação que acabou de ser paga
  // (ou de ganhar um papel) recebe o próximo número da série, e o arquivo
  // anexado passa a se chamar por ele. O que já estava gravado não mexe.
  // Mora na porta de TODA gravação de obra — o pedido que a Entrada lança
  // já pago (conta de loja, cotação) gravava por outro caminho e ficava sem
  // número, sem nada que ligasse a linha da base ao arquivo.
  const comPapeisNumerados = (fatia) => {
    if (typeof numerarPapeisDasPagas !== "function" || typeof proximoNumeroDePapel !== "function") return fatia;
    // o cliente vê só as obras dele e nenhum lançamento do escritório: a
    // série que ele calcularia repetiria números de outras obras. O número
    // nasce quando o escritório grava (ou no Completar a base).
    if (perm.isCliente) return fatia;
    const todas = data.obras || obras || [];
    let proximo = null;
    return (fatia || []).map((o) => {
      if (!o || !o.id) return o;
      const velha = (obras || []).find(x => x && x.id === o.id);
      if (velha && velha.contasPagar === o.contasPagar) return o;
      const antes = new Map(((velha && velha.contasPagar) || []).filter(Boolean).map(c => [c.id, c]));
      const qtdPapeis = (c) => (Array.isArray(c.anexos) ? c.anexos.filter(Boolean).length : 0) + (c.comprovante ? 1 : 0);
      const agora = (c) => { const a = antes.get(c.id); return !a || (c.pago && !a.pago) || qtdPapeis(c) !== qtdPapeis(a); };
      if (proximo == null) {
        const lancs = typeof lancamentosDoEscritorio === "function" ? lancamentosDoEscritorio(data) : [];
        proximo = proximoNumeroDePapel(todas, lancs);
      }
      const r = numerarPapeisDasPagas(o.contasPagar || [], proximo, agora);
      proximo = r.proximo;
      return { ...o, contasPagar: r.contas };
    });
  };
  // Escritório e cliente usam esta mesma tela e mexem nas mesmas contas.
  // Tudo que é gravado daqui leva o nome de quem gravou — é o que permite
  // abrir uma baixa meses depois e saber de quem foi a mão.
  const quemSou = () => nomeDeQuem(perm.usuario);
  const dataDoDia = (iso) => (iso ? new Date(String(iso).slice(0, 10) + "T12:00:00").toLocaleDateString("pt-BR") : "");
  // ── Cadastro do escritório (contratado dos contratos de gestão) ──
  const abrirFormEscritorio = () => {
    const e = data.escritorio || {};
    const r = (e.responsaveis && e.responsaveis[0]) || {};
    setFormEscritorio({
      nome: e.nome || "", cnpj: e.cnpj || e.cnpjCpf || e.documento || "",
      endereco: e.endereco || e.logradouro || "", cidade: e.cidade || "",
      estado: e.estado || "", cep: e.cep || "",
      respNome: r.nome || e.responsavel || "", respCpf: r.cpf || e.cpfResponsavel || "",
      respCau: r.cau || e.cau || "",
    });
  };
  const salvarFormEscritorio = () => {
    const f = formEscritorio; if (!f) return;
    const e = data.escritorio || {};
    const antigos = e.responsaveis || [];
    const primeiro = { ...(antigos[0] || { id: "r1" }), nome: f.respNome, cpf: f.respCpf, cau: f.respCau };
    save({ ...data, escritorio: {
      ...e, nome: f.nome, cnpj: f.cnpj, endereco: f.endereco,
      cidade: f.cidade, estado: f.estado, cep: f.cep,
      responsaveis: [primeiro, ...antigos.slice(1)],
    } });
    setFormEscritorio(null);
  };
  // ── Contas a pagar ──────────────────────────────────────────
  // Também moram dentro da obra (obra.contasPagar). As de contrato são
  // geradas ao salvar o contrato; as avulsas, à mão.
  const hojeIso = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  // `obraSelecionada` é uma CÓPIA guardada no estado quando a obra foi aberta:
  // ela envelhece assim que um contrato, uma conta ou um item do P&L é salvo.
  // Para ler qualquer coisa da obra (contas, cronograma, estimativa) use
  // `obraAtual`, o registro fresco da coleção; a cópia do estado é só reserva.
  const obraAtual = obraSelecionada ? (obras.find(o => o.id === obraSelecionada.id) || obraSelecionada) : null;
  // o plano de contas da obra aberta: o de empreendimento ou o de gestão
  if (typeof definirTipoDeObraAtual === "function") definirTipoDeObraAtual(obraAtual ? (typeof ehEmpreendimento === "function" && ehEmpreendimento(cliente) ? "empreendimento" : "gestao") : "");
  obraAtualRef.current = obraAtual;
  const entradaDiretaFeita = useRef(false);
  useEffect(() => {
    if (!entradaDireta || entradaDiretaFeita.current || !obraAtual) return;
    entradaDiretaFeita.current = true;
    const e = entradaInicial;
    const r = e.destino === "lancar"
      ? lancarEntradaDaObra({ ...(e.lancamento || {}), obraId: obraAtual.id }, e.anexo || null)
      : lancarDespesaDaEntrada({ ...(e.despesa || {}), obraId: obraAtual.id });
    aoTerminarEntrada({ ...(r || {}), destino: e.destino, obraNome: obraAtual.nome || "",
      situacao: (e.lancamento || {}).situacao || (e.destino === "despesa" ? "pago" : "") });
  }, [entradaDireta, obraAtual]);
  const contasDaObra = (obraAtual && obraAtual.contasPagar) || [];
  // Tudo que uma baixa provoca FORA das contas: o preço do catálogo aprende,
  // e o extrato do escritório recebe o lançamento. Mora numa função só
  // porque há DOIS caminhos que pagam nesta tela — dar baixa numa conta, e
  // lançar um pedido que já nasce pago — e o segundo não passava por aqui:
  // o papel ia para contas a pagar baixado, e nem o preço nem o extrato
  // ficavam sabendo. Quem paga por um caminho novo só precisa chamar isto.
  //
  // Devolve `extras` para entrar no MESMO save das contas: duas gravadas
  // seguidas partem do mesmo retrato antigo de `data`, e a segunda apaga a
  // primeira.
  //
  // O catálogo de insumos é do ESCRITÓRIO. O cliente final usa esta mesma
  // tela e pode dar baixa na obra dele; o preço de referência não se mexe
  // por isso.
  const efeitosDaBaixa = (contasAntes, contasDepois, obraDepois) => {
    const nada = { extras: null };
    if (!perm.podeGerenciarObra) return nada;

    // Primeiro o estorno. Conta que ERA paga e deixou de ser — desfeita,
    // apagada, ou com o id trocado por um relançamento — leva embora o
    // lançamento que mandou para o escritório. Sai do próprio diff: assim
    // vale para os três casos e para o botão que alguém criar amanhã.
    const lancsAgora = typeof lancamentosDoEscritorio === "function" ? lancamentosDoEscritorio(data) : [];
    const desfeitas = typeof contasQueDeixaramDeSerPagas === "function"
      ? contasQueDeixaramDeSerPagas(contasAntes, contasDepois) : [];
    const limpo0 = (typeof semLancamentosDasContas === "function" && obraDepois)
      ? semLancamentosDasContas(lancsAgora, obraDepois.id, desfeitas, contasDepois)
      : { lancamentos: lancsAgora, removidos: 0, reenviar: [] };
    // Conta que já estava paga e ganhou o número do papel agora (o papel
    // chegou depois): o lançamento ligado no extrato passa a levar o número.
    const antesPorId = new Map((contasAntes || []).filter(Boolean).map(c => [c.id, c]));
    const ganharamNumero = (contasDepois || []).filter(c => {
      const a = c && antesPorId.get(c.id);
      return a && a.pago && c.pago && c.doc && String(c.doc) !== String(a.doc || "");
    });
    let docsAtualizados = 0;
    let lancsComDoc = limpo0.lancamentos;
    if (ganharamNumero.length && obraDepois && typeof lancamentosLigadosAsContas === "function") {
      lancsComDoc = limpo0.lancamentos.map(l => {
        const c = ganharamNumero.find(x => lancamentosLigadosAsContas([l], obraDepois.id, [x]).length);
        if (!c || String(l.documento || "") === String(c.doc)) return l;
        docsAtualizados++;
        return { ...l, documento: String(c.doc) };
      });
    }
    // Conta PAGA editada no que o escritório vê (valor, conta contábil,
    // descrição, fornecedor, data, papel): o lançamento dela no escritório é
    // refeito pela ponte, com a mesma ligação ao banco (linha do extrato,
    // conferido, conta bancária). Mês fechado no escritório não se mexe.
    const fechEsc = typeof fechamentosDoEscritorio === "function" ? fechamentosDoEscritorio(data) : {};
    const editadas = (contasDepois || []).filter(c => {
      const a = c && antesPorId.get(c.id);
      return a && a.pago && c.pago && !(c.formaPagamento === "cartao" || c.cartaoId) && contaMudouNaPonte(a, c);
    });
    let lancsDaEdicao = lancsComDoc;
    const reenviarEditadas = [];
    const marcasDaEdicao = {};
    let editouNoEscritorio = 0;
    if (editadas.length && obraDepois && typeof lancamentosLigadosAsContas === "function" && typeof contasLigadasAoLancamento === "function") {
      const todosLigados = lancamentosLigadosAsContas(lancsComDoc, obraDepois.id, editadas);
      const fechado = (l) => typeof bloqueioPorMesFechado === "function" && !!bloqueioPorMesFechado(l.competencia, fechEsc);
      // mês fechado: só a classificação, no próprio lançamento (data e valor
      // ficam como estão — a tela já não deixa mudá-los)
      const modoDaObra = typeof modoDaPonte === "function" ? modoDaPonte(obraDepois, cliente) : "";
      const corrigidos = {};
      for (const l of todosLigados.filter(fechado)) {
        if ((l.origem || {}).tipo === "pedido") continue;
        const c = editadas.find(x => ligaContaAoLancamento(l, obraDepois.id, x));
        if (!c) continue;
        const destino = typeof destinoNoEscritorio === "function" ? destinoNoEscritorio(c.contaId, modoDaObra) : "";
        corrigidos[l.id] = { ...l, ...(destino ? { contaId: destino } : {}), descricao: c.descricao || l.descricao,
          fornecedor: c.favorecido || l.fornecedor || "", origem: { ...(l.origem || {}), contaObra: c.contaId || (l.origem || {}).contaObra } };
      }
      if (Object.keys(corrigidos).length) {
        lancsDaEdicao = lancsDaEdicao.map(l => (l && corrigidos[l.id]) || l);
        editouNoEscritorio += Object.keys(corrigidos).length;
      }
      const ligados = todosLigados.filter(l => !fechado(l));
      const datasMudaram = editadas.some(c => String((antesPorId.get(c.id) || {}).pagoEm || "") !== String(c.pagoEm || ""));
      // A nota (pedido) agrupada é achada pela chave antiga (conta contábil e
      // data de ANTES): o item que mudou de conta ou de data também era dela
      // e volta pela ponte — senão o valor dele sumia do escritório.
      const obraAntes = { ...obraDepois, contasPagar: (obraDepois.contasPagar || []).map(c => (c && antesPorId.get(c.id)) || c) };
      const depoisPorId = new Map((contasDepois || []).filter(Boolean).map(c => [c.id, c]));
      for (const l of ligados) {
        const { extratoId, historicoBanco, conferido, conferidoEm, conferidoPor, contaBancariaId, competencia, numeroDoc, criadoEm } = l;
        // a data do lançamento é o dia em que ele entrou: o refeito leva a do antigo
        const entrou = typeof cpCarimboDeEntrada === "function" ? cpCarimboDeEntrada(l) : criadoEm;
        marcasDaEdicao[l.id] = { extratoId, historicoBanco, conferido, conferidoEm, conferidoPor, contaBancariaId, numeroDoc, criadoEm: entrou,
          ...(datasMudaram ? {} : { competencia }) };
        const daNota = contasLigadasAoLancamento(obraDepois, l)
          .concat(contasLigadasAoLancamento(obraAntes, l).map(c => depoisPorId.get(c.id)).filter(Boolean));
        for (const c of daNota) if (c && c.pago && !reenviarEditadas.some(x => x.id === c.id)) reenviarEditadas.push(c);
      }
      if (ligados.length) {
        const fora = new Set(ligados.map(l => l.id));
        lancsDaEdicao = lancsDaEdicao.filter(l => !(l && fora.has(l.id)));
        editouNoEscritorio += ligados.length;
      }
    }
    const limpo = { ...limpo0, lancamentos: lancsDaEdicao, removidos: limpo0.removidos + docsAtualizados };

    const pagas = contasRecemPagas(contasAntes, contasDepois);
    // Saiu parte de uma nota: a linha dela no extrato saiu inteira, e o que
    // sobrou pago da nota volta pela ponte com o valor novo.
    const paraPonte = pagas.concat((limpo.reenviar || []).concat(reenviarEditadas).filter((c, i, arr) =>
      !pagas.some(p => p && p.id === c.id) && arr.findIndex(x => x && x.id === c.id) === i));
    // data.lancamentos guarda também o que não é do escritório: a lista que
    // volta tem que levar esses junto, senão o save apaga cada um no banco
    const outros = ((data && data.lancamentos) || []).filter(l => !(l && l.tipo === "escritorio"));
    if (!paraPonte.length) {
      return { extras: (limpo.removidos || editouNoEscritorio) ? { lancamentos: outros.concat(limpo.lancamentos) } : null };
    }

    const r = aplicarComprasNoCatalogo(data.materiais, pagas);
    const ponte = (typeof lancamentosDaBaixa === "function" && obraDepois)
      ? lancamentosDaBaixa(obraDepois, cliente, paraPonte, {
          fechamentos: typeof fechamentosDoEscritorio === "function" ? fechamentosDoEscritorio(data) : {},
          lancamentos: limpo.lancamentos,
        })
      : { lancamentos: [], bloqueados: [], modo: "" };

    // o lançamento refeito leva a ligação que o antigo tinha com o banco
    const idsMarcas = Object.keys(marcasDaEdicao);
    const semVazios = (o) => { const x = {}; for (const k in o) if (o[k] !== undefined && o[k] !== null && o[k] !== "") x[k] = o[k]; return x; };
    const daPonte = editouNoEscritorio ? ponte.lancamentos.map(l => {
      const m = marcasDaEdicao[l.id] || (idsMarcas.length === 1 ? marcasDaEdicao[idsMarcas[0]] : null);
      // permuta é fora da conta: não herda a linha do banco do lançamento antigo
      const m2 = m && l.contaBanco === "nao" ? { ...m, extratoId: "", historicoBanco: "", contaBancariaId: "" } : m;
      return m2 ? { ...l, ...semVazios(m2) } : l;
    }) : ponte.lancamentos;
    // o lançamento refeito com o mesmo id (a nota que perdeu um item e voltou
    // pela ponte) também guarda o dia em que entrou
    const carimboAntigo = new Map(lancsAgora.filter(Boolean).map(l => [l.id, typeof cpCarimboDeEntrada === "function" ? cpCarimboDeEntrada(l) : l.criadoEm]));
    const daPonteComData = daPonte.map(l => (l && !marcasDaEdicao[l.id] && carimboAntigo.get(l.id) ? { ...l, criadoEm: carimboAntigo.get(l.id) } : l));
    const extras = {};
    if (r.materiais !== data.materiais) extras.materiais = r.materiais;
    if (daPonte.length || limpo.removidos || editouNoEscritorio) {
      extras.lancamentos = outros.concat(limpo.lancamentos, daPonteComData);
    }

    setAvisoPreco(r.relato.aplicados.length || r.relato.pendencias.length ? r.relato : null);
    // Pago no cartão não atravessa agora — e quem pagou precisa ver isso,
    // senão procura no extrato uma linha que só vai existir na fatura.
    const noCartao = pagas.filter(c => c && (c.formaPagamento === "cartao" || c.cartaoId))
      .map(c => ({ valor: Number(c.valorPago) || Number(c.valor) || 0,
        faturas: [...new Set((c.parcelasCartao || []).map(p => p.competencia))] }));
    const soEdicao = editouNoEscritorio && !pagas.length;
    setAvisoExtrato(!soEdicao && (ponte.lancamentos.length || ponte.bloqueados.length || noCartao.length)
      ? { modo: ponte.modo, lancamentos: ponte.lancamentos, bloqueados: ponte.bloqueados, noCartao } : null);

    return { extras: Object.keys(extras).length ? extras : null };
  };

  // Qual obra da fatia teve as contas trocadas. Uma ação mexe numa obra só,
  // então para na primeira que rendeu efeito: `efeitosDaBaixa` lê o extrato
  // do `data` de agora, e somar duas rodadas perderia a primeira.
  const efeitosDaFatia = (fatia) => {
    for (const o of fatia || []) {
      if (!o || !o.id) continue;
      const velha = (obras || []).find(x => x && x.id === o.id);
      if (!velha || velha.contasPagar === o.contasPagar) continue;
      const ef = efeitosDaBaixa(velha.contasPagar || [], o.contasPagar || [], o);
      if (ef.extras) return ef.extras;
    }
    return null;
  };

  // Toda escrita de contas da obra passa aqui — baixa de pedido, baixa em
  // lote, baixa avulsa e o que vier depois caíram todos nesta porta.
  // `extra`: outros campos da mesma obra que vão na MESMA gravação (o cartão
  // do cliente cadastrado na baixa). Gravar em duas vezes faria a segunda
  // partir do retrato antigo e apagar a primeira.
  const gravarContas = (novasContas, obraId, extra) => {
    const alvo = obraId || (obraSelecionada && obraSelecionada.id);
    if (!alvo) return;
    // o número do papel das que acabaram de ser pagas sai em gravarObras
    gravarObras(obras.map(o => o.id === alvo ? { ...o, ...(extra || {}), contasPagar: novasContas } : o));
  };
  // O cartão de um pagamento: um dos cartões da obra (os do escritório, se a
  // obra é do escritório; os do cliente, se é de cliente) ou o cartão do
  // cliente digitado na própria baixa — que vai gravado junto.
  const cartaoDoPagamento = (forma, cartaoId, novo) => {
    if (forma !== "cartao") return { cartao: null, extra: null };
    const lista = cartoesDaObra(data, obraAtual);
    if (novo && obraAtual && !obraEhDoEscritorio(data, obraAtual)) {
      const erro = validarCartaoDoCliente(novo);
      if (erro) return { erro };
      const c = cartaoDoClienteNovo(novo, uid);
      return { cartao: c, extra: { cartoes: [...(obraAtual.cartoes || []), c] } };
    }
    const c = cartaoPorId(lista, cartaoId) || (lista.length === 1 ? lista[0] : null);
    return c ? { cartao: c, extra: null } : { erro: "Escolha o cartão." };
  };
  // Contas geradas por uma versão antiga das regras de vencimento (ex.: as
  // mensais que andavam de 30 em 30 dias, escorregando o dia do mês) se
  // corrigem sozinhas ao abrir a tela — sem precisar salvar o contrato de
  // novo. O que já foi pago é preservado; só se grava quando algo muda.
  //
  // Aqui também sai a faxina das órfãs: parcela de contrato que não existe
  // mais. A obra sem contrato nenhum também passa por isso — era o caso que
  // escapava, porque o efeito desistia antes quando a lista vinha vazia.
  //
  // A numeração dos pedidos antigos entra NO MESMO efeito de propósito: dois
  // efeitos gravando a obra no mesmo commit partem do mesmo retrato antigo, e
  // o segundo apagaria o que o primeiro escreveu.
  const pedidosSemNumero = ((obraAtual && obraAtual.cotacoes) || [])
    .filter(c => c && c.contaGeradaId && !c.numeroPedido).length;
  useEffect(() => {
    if (view !== "contasPagar" || !obraAtual) return;
    const contratosDaObra = obraAtual.contratos || [];
    const numerada = numerarPedidosAntigos(obraAtual, data.obras || [], data.lancamentos || []);
    const alvo = numerada || obraAtual;
    // `contratos` é a lista completa do cliente (obras + coleção antiga) —
    // com uma lista parcial a faxina apagaria parcela boa
    const semOrfas = removerOrfasDeContrato(alvo.contasPagar || [], contratos);
    const sincronizadas = contratosDaObra.length ? sincronizarContasDaObra(semOrfas, contratosDaObra) : semOrfas;
    // Toda transação tem que ter um número de referência — é por ele que a
    // nota e o comprovante se amarram a ela. A parcela de contrato nasce da
    // regra, não de um lançamento, então é aqui que ela entra na fila; uma
    // vez numerada, a ressincronização preserva o número.
    const faltavaNumero = sincronizadas.some(c => c && !c.numeroDoc);
    const novas = faltavaNumero
      ? numerarContas(sincronizadas, obras, lancamentosDoEscritorio(data))
      : sincronizadas;
    // a assinatura não olha o número do pedido nem o de documento, então a
    // numeração precisa dizer por si mesma que houve mudança
    if (!numerada && !faltavaNumero && assinaturaContas(novas) === assinaturaContas(contasDaObra)) return;
    gravarObras(obras.map(o => o.id === obraAtual.id ? { ...alvo, contasPagar: novas } : o));
  }, [view, obraAtual && obraAtual.id, assinaturaContas(contasDaObra), pedidosSemNumero,
      JSON.stringify((obraAtual && obraAtual.contratos) || []), contratos.map(c => c.id).join("|")]);

  // Abrir para editar e a hora de completar o que a conta nao herdou da
  // cotacao que a gerou — item, quantidade, unidade e etapa. Fica aqui, e
  // nao numa migracao, porque assim vale tambem para o que ja estava
  // lancado antes de a conta passar a nascer por item.
  const abrirEdicaoDaConta = (conta, soCalcular) => {
    const completa = typeof completarItemDaConta === "function"
      ? completarItemDaConta(conta, obraAtual, data.materiais || [], contasDaObra)
      : conta;
    // Conta antiga só com o nome do fornecedor (sem o cadastro ligado): o
    // campo abria vazio, como se não houvesse fornecedor. Liga pelo nome igual.
    let ligada = completa;
    if (completa && !completa.prestadorId && String(completa.favorecido || "").trim()) {
      const alvo = String(completa.favorecido).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
      const achado = prestadores.find((p) => p && String(p.nome || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim() === alvo);
      if (achado) ligada = { ...completa, prestadorId: achado.id };
    }
    if (soCalcular) return ligada;
    abrirFormDaConta(ligada);
  };
  const abrirFormDaConta = (completa) => {
    const conta = completa;
    if (conta && conta.parcelaCartao && conta.parcelaCartao.grupo) {
      dialogo.alertar({ titulo: "Parcela do cartão", tipo: "aviso",
        mensagem: "Esta conta é uma parcela de compra no cartão do escritório. A compra (valor, data, parcelas) se corrige inteira em Escritório → Cartões." });
      return;
    }
    setFormConta(completa);
  };
  const salvarContaAvulsa = () => {
    // Só a data mudou: é uma prorrogação, não uma conta nova. Grava a data e
    // pronto — sem cobrar o que a conta já não tinha (item do catálogo,
    // quantidade), que é para quando se mexe no que foi comprado.
    const guardada0 = formConta && contasDaObra.find(c => c && c.id === formConta.id);
    if (guardada0 && /^\d{4}-\d{2}-\d{2}$/.test(String(formConta.vencimento || "")) && formConta.vencimento !== guardada0.vencimento) {
      const semData = (x) => { const y = { ...(x || {}) }; delete y.vencimento; return JSON.stringify(y); };
      if (semData(abrirEdicaoDaConta(guardada0, true)) === semData(formConta)) {
        const nova = registrarAto({ ...guardada0, vencimento: formConta.vencimento }, "editada", quemSou(), undefined,
          `vencimento ${guardada0.vencimento || "\u2014"} \u2192 ${formConta.vencimento}`);
        gravarContas(contasDaObra.map(c => (c && c.id === nova.id ? nova : c)), guardada0.obraId);
        setFormConta(null);
        return;
      }
    }
    // a conta do plano já diz a etapa e o grupo (mão de obra → Prestadores)
    const f0 = typeof comPadraoDaConta === "function" ? comPadraoDaConta(formConta) : formConta;
    // conta paga por inteiro com o valor corrigido: o pago acompanha (senão o
    // realizado e o escritório ficavam com o valor velho)
    const g0 = guardada0 || (f0 && contasDaObra.find(c => c && c.id === f0.id));
    const f = g0 && g0.pago && Math.abs((Number(g0.valorPago) || 0) - (Number(g0.valor) || 0)) < 0.005
      && Math.abs((Number(f0.valor) || 0) - (Number(g0.valor) || 0)) > 0.005 ? { ...f0, valorPago: Number(f0.valor) || 0 } : f0;
    if (!f.descricao?.trim()) { dialogo.alertar({ titulo: "Informe a descrição da conta", tipo: "aviso" }); return; }
    if (!(Number(f.valor) > 0)) { dialogo.alertar({ titulo: "Informe um valor maior que zero", tipo: "aviso" }); return; }
    // A mesma régua de todas as portas: conta que entra torta aqui
    // arrebenta o custo por etapa e o orçado × consumido lá na frente.
    // Na edição, só cobra o que a edição tirou: a conta antiga que já não
    // tinha a forma de pagamento (veio da cotação, da planilha) não pode
    // travar quem só quer trocar a etapa.
    const guardada = contasDaObra.find(c => c.id === f.id) || null;
    const comObra = (x) => ({ ...x, obraId: x.obraId || (obraAtual && obraAtual.id) });
    const jaFaltava = guardada ? faltasDaTransacao(comObra(guardada)) : [];
    const faltas = faltasDaTransacao(comObra(f)).filter((x) => jaFaltava.indexOf(x) < 0);
    if (faltas.length) { dialogo.alertar({ titulo: frasesDasFaltas(faltas), tipo: "aviso" }); return; }
    // mês fechado no escritório: data e valor não mudam (reabra o mês antes);
    // a classificação (conta, etapa, grupo, descrição) muda à vontade
    if (guardada && guardada.pago && typeof contaMudouNoDinheiro === "function" && contaMudouNoDinheiro(guardada, f)
      && travouNoMesFechado([guardada], "mudar a data ou o valor")) return;
    // reclassificar entre contas: pode em mês fechado, se não mexer no saldo
    if (guardada && guardada.pago && typeof reclassificacaoMexeNoSaldo === "function"
      && reclassificacaoMexeNoSaldo(guardada, f, typeof modoDaPonte === "function" ? modoDaPonte(obraAtual, cliente) : "")
      && travouNoMesFechado([guardada], "fazer esta reclassificação — ela muda o saldo do mês")) return;
    // O antes e o que o formulario mostrou, nao o que estava gravado: o que
    // veio da cotacao ao abrir nao foi decisao de ninguem, e registrar
    // "quantidade 0 -> 7" esconderia que o ajuste foi de 11 para 7.
    const antiga = guardada ? abrirEdicaoDaConta(guardada, true) : null;
    const carimbada = antiga
      ? registrarAto(f, "editada", quemSou(), undefined, detalheDaEdicaoDaConta(antiga, f))
      : numerarContas([registrarAto(f, "criada", quemSou())], obras, lancamentosDoEscritorio(data))[0];
    const existe = !!antiga;
    gravarContas(existe ? contasDaObra.map(c => c.id === f.id ? carimbada : c) : [...contasDaObra, carimbada]);
    setFormConta(null);
  };
  // Pagar registra o realizado na própria conta — é ela que alimenta o
  // realizado por conta do plano de contas e por prestador.
  // Desfazer é imediato; pagar abre a telinha da data de contabilização.
  // Desfazer pede confirmação: a conta volta a ficar A PAGAR — e, com o
  // vencimento no passado, aparece vencida. Quem quer tirar um lançamento
  // errado procura o Excluir, e a pergunta diz isso.
  // Compra no cartão com parcela em fatura FECHADA não sai nem muda daqui:
  // a fatura já é uma linha no extrato, conferida com o banco. Mexer na
  // compra deixaria a fatura dizendo um total e as compras outro.
  const travouNaFatura = (lista, acao) => {
    const doEscritorio = (data && data.lancamentos) || [];
    const travadas = typeof fechadasDaCompra === "function"
      ? [...new Set((lista || []).flatMap(c => fechadasDaCompra(c, doEscritorio)))].sort() : [];
    if (!travadas.length) return false;
    dialogo.alertar({ titulo: "Está numa fatura fechada",
      mensagem: "Esta compra foi no cartão e tem parcela na fatura de "
        + travadas.map(x => typeof mesAnoPorExtenso === "function" ? mesAnoPorExtenso(x) : x).join(", ")
        + ", que já está fechada. Reabra a fatura em Escritório → Cartões (⋯ ao lado do mês) antes de " + acao + ".",
      tipo: "aviso" });
    return true;
  };
  // A conta e o lançamento do escritório são a mesma transação: se o mês
  // dela já foi conferido com o banco no escritório, ela não sai nem muda
  // daqui — sairia de lá também, e o saldo fechado mudaria.
  const travouNoMesFechado = (lista, acao) => {
    if (typeof lancamentosLigadosAsContas !== "function") return false;
    const porObra = {};
    for (const c of lista || []) { const id = (c && c.obraId) || (obraAtual && obraAtual.id); if (id) (porObra[id] = porObra[id] || []).push(c); }
    const fech = typeof fechamentosDoEscritorio === "function" ? fechamentosDoEscritorio(data) : {};
    const lancs = typeof lancamentosDoEscritorio === "function" ? lancamentosDoEscritorio(data) : [];
    const meses = [...new Set(Object.entries(porObra).flatMap(([obraId, cs]) => lancamentosLigadosAsContas(lancs, obraId, cs))
      .map(l => l.competencia).filter(m => m && bloqueioPorMesFechado(m, fech)))].sort();
    if (!meses.length) return false;
    dialogo.alertar({ titulo: "Mês fechado no escritório", tipo: "aviso",
      mensagem: "Esta transação está no extrato do escritório em "
        + meses.map(x => typeof mesAnoPorExtenso === "function" ? mesAnoPorExtenso(x) : x).join(", ")
        + ", mês já conferido com o banco. Reabra o mês no Fechamento do escritório antes de " + acao + "." });
    return true;
  };
  const vaiJuntoNoEscritorio = (lista) => {
    if (typeof lancamentosLigadosAsContas !== "function") return "";
    const lancs = typeof lancamentosDoEscritorio === "function" ? lancamentosDoEscritorio(data) : [];
    const obraId = ((lista || [])[0] || {}).obraId || (obraAtual && obraAtual.id);
    const ligados = lancamentosLigadosAsContas(lancs, obraId, lista);
    if (!ligados.length) return "";
    const total = ligados.reduce((t, l) => t + (Number(l.valor) || 0), 0);
    return ` O lançamento no extrato do escritório (${fmtMoedaCtr(total)}) sai junto.`;
  };
  const confirmarDesfazer = async (lista) => {
    if (travouNaFatura(lista, "desfazer o pagamento")) return false;
    if (travouNoMesFechado(lista, "desfazer o pagamento")) return false;
    return dialogo.confirmar({
      titulo: "Desfazer o pagamento?",
      mensagem: "A conta volta a ficar a pagar (em aberto), com o vencimento que ela tem — se já passou, aparece vencida. "
        + (lista.some(c => c && c.cartaoId)
          ? "Como foi no cartão, a compra sai das faturas abertas do cartão. "
          : "O lançamento que foi para o extrato do escritório sai junto. ")
        + "Se o lançamento estava errado e você quer tirá-lo, use ⋯ → Excluir.",
      confirmar: "Desfazer pagamento",
    });
  };
  // O login do cliente dá baixa só na obra em que ELE paga os fornecedores.
  // Onde quem paga é o escritório, a baixa vira lançamento no extrato do
  // escritório — e o cliente não enxerga nem grava esse extrato: a baixa
  // dele ficava sem a outra ponta (e desfazer deixava a do escritório solta).
  const clienteNaoDaBaixa = (conta) => {
    if (!perm.isCliente) return false;
    // a parcela da gestão é paga AO escritório: o cliente paga pelo PIX ou
    // pelo boleto da parcela, e quem dá a baixa é o escritório, ao receber
    // O cliente informa que pagou, com o comprovante; a baixa continua do escritório.
    if (conta && conta.origem === "contrato" && conta.prestadorId === "__escritorio__") {
      const inf = conta.pagamentoInformado || null;
      setFormPagamento({ conta, informar: true, dataContab: (inf && inf.data) || hojeIso,
        valorPago: (inf && inf.valor) || Number(conta.valor) || 0, comprovante: (inf && inf.comprovante) || null, erroAnexo: "" });
      return true;
    }
    if (obraAtual && obraAtual.clientePagaDireto) return false;
    dialogo.alertar({ titulo: "Pagamento feito pelo escritório", tipo: "aviso",
      mensagem: "Nesta obra quem paga os fornecedores é o escritório. A baixa (e o desfazer) é feita por ele — fale com o escritório." });
    return true;
  };
  // Mesmo onde o cliente paga direto, o honorário (e o que mais tiver
  // destino no escritório) atravessa — e o cliente não grava o extrato do
  // escritório: `efeitosDaBaixa` não roda para ele. Desfazer essa baixa, ou
  // apagar uma conta já paga, deixava o lançamento de lá solto. Isso fica
  // com o escritório.
  const clienteNaoMexeNoPago = (lista, acao) => {
    if (perm.podeGerenciarObra) return false;
    const modo = typeof modoDaPonte === "function" ? modoDaPonte(obraAtual, cliente) : "";
    const pagas = (lista || []).filter(c => c && c.pago);
    const comDestino = (c) => typeof destinoNoEscritorio !== "function" || !!destinoNoEscritorio(c.contaId, modo);
    // "pagar": o honorário pago pelo cliente também entra no extrato do
    // escritório, e quem registra esse recebimento é o escritório
    const trava = acao === "excluir" ? pagas.length > 0
      : acao === "pagar" ? (lista || []).some(c => c && !c.pago && comDestino(c))
      : pagas.some(comDestino);
    if (!trava) return false;
    dialogo.alertar({ titulo: "Fale com o escritório", tipo: "aviso",
      mensagem: acao === "excluir"
        ? "Esta conta já está paga. Para apagá-la, desfaça o pagamento antes — ou peça ao escritório."
        : acao === "pagar"
          ? "Este pagamento entra também no extrato do escritório (honorário). Quem dá a baixa é o escritório, quando receber."
          : "Este pagamento também está no extrato do escritório (honorário). Quem desfaz é o escritório." });
    return true;
  };
  // Baixa que atravessa para o escritório entra no extrato do mês da data:
  // mês já conferido com o banco não recebe linha nova — a conta ficava paga
  // e a ponte, recusada, nunca mais era mandada (reabrir o mês não trazia).
  // Olha as contas como a ponte olha: no cartão não atravessa agora (vai
  // pela fatura), e sem destino no escritório (o material da obra em que o
  // cliente paga direto) também não. Devolve a mensagem, ou "".
  const mesFechadoNaBaixa = (contas) => {
    if (typeof bloqueioPorMesFechado !== "function") return "";
    const fech = typeof fechamentosDoEscritorio === "function" ? fechamentosDoEscritorio(data) : {};
    const modo = typeof modoDaPonte === "function" ? modoDaPonte(obraAtual, cliente) : "";
    const atravessa = (c) => c && c.pago && !(c.formaPagamento === "cartao" || c.cartaoId)
      && !Array.isArray(c.movimentos)
      && (typeof destinoNoEscritorio === "function" ? !!destinoNoEscritorio(c.contaId, modo)
        : !(obraAtual && obraAtual.clientePagaDireto));
    for (const c of contas || []) {
      if (!atravessa(c)) continue;
      const trava = bloqueioPorMesFechado(String(c.pagoEm || c.vencimento || "").slice(0, 7), fech);
      if (trava) return trava + " Use uma data de pagamento num mês aberto, ou reabra o mês no Fechamento do escritório.";
    }
    return "";
  };
  // O pedido que nasce pago (lançar "já pago", regravar um pedido pago)
  // passa pela mesma trava antes de gravar.
  const lancarPedidoNoMesAberto = (dados) => {
    const p = (dados && dados.pedido) || {};
    if (p.jaPago && p.pagoEm) {
      const contaPadrao = (dados && dados.contaId) || "material";
      const itens = (p.itens || []).length ? p.itens : [{}];
      const trava = mesFechadoNaBaixa(itens.map(i => ({ pago: true, pagoEm: p.pagoEm, contaId: (i && i.contaId) || contaPadrao })));
      if (trava) return { erro: trava };
    }
    return lancarCotacaoEmContas(dados);
  };
  // A parcela de compra no cartão do escritório é paga pela fatura: fica
  // paga quando a fatura dela é fechada no Fechamento do escritório.
  const parcelaPagaPelaFatura = (contas) => {
    const c = (contas || []).find(x => x && x.parcelaCartao && x.parcelaCartao.grupo);
    if (!c) return false;
    dialogo.alertar({ titulo: "Parcela do cartão", tipo: "aviso",
      mensagem: `Esta é a parcela ${c.parcelaCartao.k}/${c.parcelaCartao.de} de uma compra no cartão. Ela fica paga sozinha quando a fatura `
        + "dela é fechada no Fechamento do escritório — sem baixa por aqui. Para mudar a compra, use Cartões no Escritório." });
    return true;
  };
  const alternarPagamento = async (conta) => {
    if (clienteNaoDaBaixa(conta)) return;
    if (parcelaPagaPelaFatura([conta])) return;
    if (conta.pago) {
      if (clienteNaoMexeNoPago([conta], "desfazer")) return;
      if (!(await confirmarDesfazer([conta]))) return;
      const atualizada = contaEmAberto(conta, quemSou());
      gravarContas(contasDaObra.map(c => c.id === conta.id ? atualizada : c), conta.obraId);
      return;
    }
    if (clienteNaoMexeNoPago([conta], "pagar")) return;
    // o cliente já informou o pagamento: data, valor e comprovante dele vêm preenchidos
    const inf = conta.pagamentoInformado || null;
    setFormPagamento({ conta, dataContab: (inf && inf.data) || (conta.vencimento && conta.vencimento <= hojeIso ? conta.vencimento : hojeIso),
      valorPago: (inf && inf.valor) || Number(conta.valor) || 0, comprovante: conta.comprovante || (inf && inf.comprovante) || null, erroAnexo: "",
      ...(conta.permutaProjeto ? { forma: "permuta" } : {}) });
  };
  // A loja cobra o pedido, não o saco de cimento: a baixa é de uma vez só,
  // todos os itens na mesma data, e o boleto vale como comprovante de todos.
  const alternarPagamentoPedido = async (linha) => {
    if (clienteNaoDaBaixa()) return;
    if (parcelaPagaPelaFatura(linha.contas)) return;
    if (linha.pago) {
      if (clienteNaoMexeNoPago(linha.contas, "desfazer")) return;
      if (!(await confirmarDesfazer(linha.contas))) return;
      const alvo = new Set(linha.contas.map(c => c.id));
      gravarContas(contasDaObra.map(c => (alvo.has(c.id) ? contaEmAberto(c, quemSou()) : c)), linha.obraId);
      return;
    }
    if (clienteNaoMexeNoPago(linha.contas, "pagar")) return;
    setFormPagamento({ pedido: linha, conta: null,
      dataContab: linha.vencimento && linha.vencimento <= hojeIso ? linha.vencimento : hojeIso,
      valorPago: linha.aberto, comprovante: null, erroAnexo: "" });
  };
  // Apagar um pedido a partir do contas a pagar. É a saída para o que nunca
  // devia ter entrado: lançamento de teste, papel em duplicidade, loja
  // errada. Some o pedido e somem as contas dele — inclusive as já baixadas,
  // e aí o realizado da obra cai junto. Por isso a confirmação diz em
  // números o que vai acontecer, em vez de perguntar "tem certeza?".
  //
  // Serve também para o pedido que ficou sem cotação dona: até aqui ele não
  // aparecia em tela nenhuma que soubesse apagá-lo.
  // Excluir pela base de dados da obra: as mesmas regras do contas a pagar.
  // Item de uma nota (pedido) leva a nota inteira — tirar um item só
  // desequilibraria o papel; parcela de contrato muda no contrato; o que foi
  // lançado no escritório sai de lá.
  const excluirDaBaseDaObra = (c) => {
    if (!c || !perm.podeGerenciarObra) return;
    const contas = contasDaObra;
    if (c.origem === "contrato") {
      dialogo.alertar({ titulo: "Parcela de contrato", mensagem: "Ela muda no contrato da obra, não na base.", tipo: "aviso" });
      return;
    }
    if (c.origem === "escritorio") {
      dialogo.alertar({ titulo: "Lançada no escritório", mensagem: "Exclua pelo lançamento na base do escritório — as duas pontas saem juntas.", tipo: "aviso" });
      return;
    }
    // Lançamento de cotação comum (medição, sinal, parcelas): quem desfaz é a
    // cotação — ela guarda o "lançada" e o plano, e ficaria marcada como
    // lançada sem contas. Só o pedido da conta de loja sai daqui.
    const cot = c.cotacaoId ? ((obraAtual && obraAtual.cotacoes) || []).find(x => x && x.id === c.cotacaoId) : null;
    if (cot && !cot.contaLoja) {
      dialogo.alertar({ titulo: "Veio da cotação", mensagem: `Desfaça o lançamento na cotação “${cot.titulo || "da obra"}” — ela volta a ficar aberta e as contas saem juntas.`, tipo: "aviso" });
      return;
    }
    if (c.pedidoId && typeof linhasDePedido === "function") {
      const linha = linhasDePedido(contas).find(l => l && l.tipo === "pedido" && l.pedidoId === c.pedidoId);
      if (linha) { apagarPedidoDeContas({ ...linha, obraId: c.obraId || (obraAtual && obraAtual.id) }); return; }
    }
    if (c.origem === "cotacao") {
      dialogo.alertar({ titulo: "Veio da cotação", mensagem: "Desfaça o lançamento na cotação da obra.", tipo: "aviso" });
      return;
    }
    if (travouNaFatura([c], "excluir")) return;
    if (travouNoMesFechado([c], "excluir")) return;
    dialogo.confirmar({ titulo: "Excluir conta?",
      mensagem: `${c.descricao || "Conta"} · ${fmtMoedaCtr(Number(c.valor) || 0)}${c.doc ? " · papel " + c.doc : ""}. Esta ação não pode ser desfeita.` + vaiJuntoNoEscritorio([c]),
      confirmar: "Excluir", destrutivo: true })
      .then(ok => { if (ok) gravarContas(contas.filter(x => x.id !== c.id)); });
  };
  const apagarPedidoDeContas = async (linha, tituloPronto) => {
    const obra = (obras || []).find(o => o && o.id === linha.obraId);
    if (!obra) return;
    const ids = linha.pedidoIds || [linha.pedidoId];
    if (clienteNaoMexeNoPago((obra.contasPagar || []).filter(c => c && ids.indexOf(c.pedidoId) >= 0), "excluir")) return;
    if (travouNaFatura((obra.contasPagar || []).filter(c => c && ids.indexOf(c.pedidoId) >= 0), "apagar o pedido")) return;
    if (travouNoMesFechado((obra.contasPagar || []).filter(c => c && ids.indexOf(c.pedidoId) >= 0), "apagar o pedido")) return;
    const sai = ids.reduce((a, id) => {
      const r = resumoDoQueSai(obra.contasPagar || [], id);
      return { quantas: a.quantas + r.quantas, valor: a.valor + r.valor,
        pagas: a.pagas + r.pagas, valorPago: a.valorPago + r.valorPago };
    }, { quantas: 0, valor: 0, pagas: 0, valorPago: 0 });
    if (!sai.quantas) return;
    const nome = linha.numeroLoja || linha.numeroPedido || "";
    const ok = await dialogo.confirmar({
      titulo: tituloPronto || `Apagar ${(typeof rotuloDoPedido === "function" ? rotuloDoPedido(linha) : "Pedido " + nome).trim().replace(/^Nota/, "a nota").replace(/^Pedido/, "o pedido").replace(/^Pagamento/, "o pagamento")}?`,
      mensagem: [
        sai.quantas === 1 ? "Sai 1 conta a pagar" : `Saem ${sai.quantas} contas a pagar`,
        `, no total de ${fmtMoedaCtr(sai.valor)}.`,
        sai.pagas ? ` ${sai.pagas === 1 ? "Uma delas j\u00e1 estava baixada" : `${sai.pagas} delas j\u00e1 estavam baixadas`}`
          + `, ent\u00e3o o realizado da obra cai ${fmtMoedaCtr(sai.valorPago)}.` : "",
        vaiJuntoNoEscritorio((obra.contasPagar || []).filter(c => c && c.pago && ids.indexOf(c.pedidoId) >= 0)),
        " Isto n\u00e3o tem volta.",
      ].join(""),
      confirmar: ids.length > 1 ? `Apagar os ${ids.length} ${typeof palavraDoPedido === "function" ? palavraDoPedido(linha, 2) : "pedidos"}`
        : `Apagar ${typeof palavraDoPedido === "function" ? palavraDoPedido(linha, 1) : "pedido"}`,
      destrutivo: true,
    });
    if (!ok) return;
    let contas = obra.contasPagar || [];
    for (const id of ids) contas = apagarPedidoInteiro(contas, id);
    // a cotação que tinha virado este pedido deixa de apontar para ele
    const cotacoes = (obra.cotacoes || []).map(c => {
      if (!c) return c;
      let x = { ...c, pedidos: (c.pedidos || []).filter(p => p && ids.indexOf(p.id) < 0) };
      if (x.pedidoNaLoja && ids.indexOf(x.pedidoNaLoja.pedidoId) >= 0) { x = { ...x }; delete x.pedidoNaLoja; }
      return x;
    });
    const atualizada = { ...obra, contasPagar: contas, cotacoes };
    gravarObras(obras.map(o => o.id === obra.id ? atualizada : o));
    if (obraAtual && obraAtual.id === obra.id) setObraSelecionada(atualizada);
  };

  // O vencimento combinado com a loja mudou: só os itens em aberto mudam.
  const abrirEditarVencimento = (linha, titulo) => {
    const abertas = (linha.contas || []).filter(c => c && !c.pago);
    if (!abertas.length) { dialogo.alertar({ titulo: "Já está pago", mensagem: "Não há item em aberto para mudar o vencimento.", tipo: "aviso" }); return; }
    setEditVenc({ obraId: linha.obraId || (obraAtual && obraAtual.id), titulo,
      pedidoIds: linha.pedidoIds || (linha.pedidoId ? [linha.pedidoId] : []),
      contaIds: abertas.map(c => c.id), itens: abertas.length, pagos: (linha.contas || []).length - abertas.length,
      vencimento: linha.vencimento || hojeIso });
  };
  // Editar o pedido: a janela completa, a mesma das cotações. Pedido que não
  // está numa conta de loja (sem a ficha dele guardada) só tem a data para
  // mudar — ou, com um item só, a conta dele.
  const abrirEditarPedido = (L) => {
    const cots = (obraAtual && obraAtual.cotacoes) || [];
    const cot = cots.find(c => c && c.id === L.cotacaoId && (c.pedidos || []).some(x => x && x.id === L.pedidoId))
      || cots.find(c => c && (c.pedidos || []).some(x => x && x.id === L.pedidoId));
    const ped = cot ? (cot.pedidos || []).find(x => x && x.id === L.pedidoId) : null;
    if (cot && ped) {
      const trava = podeMexerNoPedido(obraAtual.contasPagar || [], ped.id);
      if (!trava.pode) { dialogo.alertar({ titulo: "Não dá para editar agora", mensagem: trava.motivo, tipo: "aviso" }); return; }
      setPedidoEditando({ cotacao: cot, pedido: { ...ped } });
      return;
    }
    if ((L.contas || []).length === 1) { abrirEdicaoDaConta(L.contas[0]); return; }
    abrirEditarVencimento(L, `${rotuloDoPedido(L).trim()} · ${L.favorecido || "Loja"}`);
  };
  const salvarPedidoEditado = (pedido) => {
    const f = pedidoEditando; if (!f) return;
    const cot = f.cotacao;
    const loja = prestadores.find(x => x && x.id === cot.lojaId) || {};
    const comBaixa = pedido.jaPago ? { ...pedido, pagoEm: pedido.pagoEm || pedido.vencimento || pedido.data || "" } : pedido;
    const r = lancarPedidoNoMesAberto({
      cotacaoId: cot.id, obraId: cot.obraId || (obraAtual && obraAtual.id), modo: "contaLoja", pedido: comBaixa,
      contaNova: null, contaId: cot.contaId || "material",
      prestadorId: loja.id || "", favorecido: loja.nome || "", descricao: cot.titulo || "Compra",
      lancadoEm: new Date().toISOString(), lancadoPor: quemSou(),
    });
    if (r && r.erro) { dialogo.alertar({ titulo: r.erro, tipo: "aviso" }); return; }
    setPedidoEditando(null);
  };
  // Prorrogar uma parcela de contrato: só ela muda. A parcela é refeita pela
  // regra do contrato a cada abertura da tela, então a data nova fica
  // anotada NO CONTRATO como exceção (a mesma do Recalibrar "uma a uma") —
  // as outras parcelas seguem nas datas combinadas.
  const abrirProrrogarParcela = (c) => {
    setEditVenc({ obraId: c.obraId || (obraAtual && obraAtual.id), contratoId: c.contratoId,
      titulo: [tituloCurtoConta(c), c.favorecido || ((prestadores.find(x => x && x.id === c.prestadorId) || {}).nome || "")].filter(Boolean).join(" · "),
      contaIds: [c.id], pedidoIds: [], itens: 1, pagos: 0, vencimento: c.vencimento || hojeIso, antes: c.vencimento || "" });
  };
  const salvarVencimento = () => {
    const f = editVenc; if (!f) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(f.vencimento || ""))) { dialogo.alertar({ titulo: "Escolha a data de vencimento", tipo: "aviso" }); return; }
    if (f.contratoId) {
      const alvo = ((obraAtual && obraAtual.contratos) || []).find(x => x && x.id === f.contratoId);
      if (!alvo) { dialogo.alertar({ titulo: "Contrato não encontrado", mensagem: "Use o Recalibrar para mudar esta parcela.", tipo: "aviso" }); return; }
      const agora = new Date().toISOString();
      const ajustado = { ...ajustarVencimentos(alvo, [{ id: f.contaIds[0], vencimento: f.vencimento }]), recalibradoPor: quemSou(), recalibradoEm: agora };
      const contratosNovos = (obraAtual.contratos || []).map(x => (x && x.id === alvo.id ? ajustado : x));
      const antesPorId = {};
      for (const c of contasDaObra) if (c) antesPorId[c.id] = c.vencimento;
      const contasNovas = sincronizarContasDaObra(contasDaObra, contratosNovos).map(c => {
        if (!c || c.pago || !antesPorId[c.id] || antesPorId[c.id] === c.vencimento) return c;
        return registrarAto(c, "recalibrada", quemSou(), agora, `${dataDoDia(antesPorId[c.id])} → ${dataDoDia(c.vencimento)} (prorrogada)`);
      });
      gravarObras(obras.map(o => o.id === obraAtual.id ? { ...o, contratos: contratosNovos, contasPagar: contasNovas } : o));
      setEditVenc(null);
      return;
    }
    const obra = (obras || []).find(o => o && o.id === f.obraId);
    if (!obra) { setEditVenc(null); return; }
    const atualizada = { ...obra,
      contasPagar: comVencimentoNovo(obra.contasPagar || [], f.contaIds, f.vencimento, quemSou()),
      cotacoes: cotacoesComVencimento(obra.cotacoes || [], f.pedidoIds, f.vencimento) };
    gravarObras(obras.map(o => o.id === obra.id ? atualizada : o));
    if (obraAtual && obraAtual.id === obra.id) setObraSelecionada(atualizada);
    setEditVenc(null);
  };

  // Confirma a baixa: a despesa entra no mês da data de contabilização
  // escolhida (`pagoEm`); `contabilizadoEm` guarda o dia em que se registrou.
  const confirmarPagamento = () => {
    const f = formPagamento; if (!f) return;
    // o cliente informa (não baixa): a conta segue em aberto até o escritório conferir
    if (f.informar && f.conta) {
      if (!f.dataContab) { dialogo.alertar({ titulo: "Informe a data do pagamento", tipo: "aviso" }); return; }
      if (!f.comprovante) { dialogo.alertar({ titulo: "Anexe o comprovante", mensagem: "O escritório confere o recebimento por ele.", tipo: "aviso" }); return; }
      const valorInf = numeroDeCampo(f.valorPago) || Number(f.conta.valor) || 0;
      const atualizada = contaComPagamentoInformado(f.conta, { data: f.dataContab, valor: valorInf, comprovante: f.comprovante }, quemSou());
      gravarContas(contasDaObra.map(c => c.id === f.conta.id ? atualizada : c), f.conta.obraId);
      setFormPagamento(null);
      return;
    }
    if (!f.dataContab) { dialogo.alertar({ titulo: "Informe a data de contabilização", tipo: "aviso" }); return; }
    // O pedido baixa inteiro, item a item, pelo valor de cada um: é a soma
    // deles que tem que bater com a linha do extrato.
    // O cartão não muda a data nem o valor da baixa — muda só POR ONDE o
    // dinheiro sai. O plano de parcelas fica gravado na conta, e é por ele
    // que a fatura encontra esta compra depois.
    const rc = cartaoDoPagamento(f.forma, f.cartaoId, f.novoCartao);
    if (rc.erro) { dialogo.alertar({ titulo: rc.erro, tipo: "aviso" }); return; }
    // Permuta: os serviços do escritório dados em troca, fechando o valor
    const totalPermuta = f.pedido ? Number(f.pedido.aberto) || 0 : (numeroDeCampo(f.valorPago) || Number((f.conta || {}).valor) || 0);
    const servicosPermuta = f.forma === "permuta" && typeof permutaServicosNormalizados === "function"
      ? permutaServicosNormalizados((f.permutaServicos || []).map((x) => ({ ...x, valor: numeroDeCampo(x.valor) || 0 })), totalPermuta) : [];
    // a conta que paga um projeto em permuta já sabe o serviço: é o projeto
    const permutaDoProjeto = !!(f.conta && f.conta.permutaProjeto);
    if (permutaDoProjeto && f.forma !== "permuta") { dialogo.alertar({ titulo: "Esta conta é paga em permuta", mensagem: "Ela paga uma parcela do projeto: não sai dinheiro do banco.", tipo: "aviso" }); return; }
    if (f.forma === "permuta" && !permutaDoProjeto && typeof errosDaPermuta === "function") {
      const ep = errosDaPermuta(servicosPermuta, totalPermuta);
      if (ep.length) { setFormPagamento((x) => x && ({ ...x, tentouPermuta: true })); dialogo.alertar({ titulo: ep[0], tipo: "aviso" }); return; }
    }
    const cartao = rc.cartao;
    // Baixa à vista que vai para o extrato do escritório: mês já conferido
    // com o banco não recebe linha nova (`mesFechadoNaBaixa`). A obra em que
    // o cliente paga direto pulava a trava inteira — mas o honorário dela
    // atravessa; agora a regra é a da ponte, conta a conta.
    const travouMes = (contas) => {
      const trava = mesFechadoNaBaixa(contas);
      if (trava) dialogo.alertar({ titulo: "Mês fechado no escritório", tipo: "aviso", mensagem: trava });
      return !!trava;
    };
    const noCartao = (conta, valor) => {
      if (!cartao) return { ...conta, formaPagamento: f.forma === "permuta" ? "permuta" : "avista",
        ...(f.forma === "permuta" ? { permutaServicos: servicosPermuta } : {}) };
      const p = pagamentoNoCartao(conta, cartao, { pagoEm: f.dataContab, valorPago: valor, parcelas: f.parcelas });
      return p ? { ...conta, ...p } : conta;
    };
    if (f.pedido) {
      const idsDosPedidos = f.pedido.pedidoIds || [f.pedido.pedidoId];
      const r = baixarPedidos(contasDaObra, idsDosPedidos,
        { pagoEm: f.dataContab, comprovante: f.comprovante || null }, quemSou());
      // Só o que ESTA baixa pagou. A linha da loja leva todos os pedidos,
      // inclusive o que já tinha sido pago antes, sozinho: marcá-lo com o
      // conjunto (e o cartão) de agora contava o mesmo dinheiro de novo — no
      // extrato e na fatura.
      const eraPaga = new Set(contasDaObra.filter(c => c && c.pago).map(c => c.id));
      const alvo = new Set((f.pedido.contas || []).map(c => c && c.id).filter(id => id && !eraPaga.has(id)));
      const pagasAgora = r.contas.filter(c => c && c.pago && alvo.has(c.id));
      // vários pedidos pagos de uma vez são um débito só no banco: um
      // número de papel para todos (o comprovante é o mesmo)
      const conjunto = new Set(pagasAgora.map(c => c.pedidoId)).size > 1 ? (typeof uid === "function" ? uid() : String(Date.now())) : "";
      const lista = r.contas.map(c => (c && c.pago && alvo.has(c.id)
        ? noCartao(conjunto ? { ...c, pagamentoConjunto: conjunto } : c, Number(c.valorPago) || Number(c.valor) || 0) : c));
      // no cartão em várias vezes a loja parcela a nota, não o item: os
      // centavos do arredondamento ficam num item só
      const finais = cartao && typeof acertarParcelasDoCartaoNoPedido === "function"
        ? acertarParcelasDoCartaoNoPedido(lista, [...alvo]) : lista;
      if (travouMes(finais.filter(c => c && alvo.has(c.id)))) return;
      gravarContas(finais, f.pedido.obraId, rc.extra);
      setFormPagamento(null);
      return;
    }
    const valor = numeroDeCampo(f.valorPago) || Number(f.conta.valor) || 0;
    const atualizada = noCartao(
      contaPaga(f.conta, { pagoEm: f.dataContab, valorPago: valor, comprovante: f.comprovante || null }, quemSou()),
      valor);
    if (travouMes([atualizada])) return;
    gravarContas(contasDaObra.map(c => c.id === f.conta.id ? atualizada : c), f.conta.obraId, rc.extra);
    setFormPagamento(null);
  };
  // Recalibrar: muda a data do primeiro pagamento do contrato e reescreve as
  // parcelas em aberto; as pagas ficam como estão.
  const confirmarRecalibragem = () => {
    const f = formRecalibrar; if (!f) return;
    // Pedido: as contas andam, não há regra a regravar.
    const pedido = (obraAtual.cotacoes || []).find(c => c.id === f.contratoId && c.contaGeradaId);
    if (pedido) {
      if (f.modo !== "uma" && !f.novaData) { dialogo.alertar({ titulo: "Informe a nova data do primeiro pagamento", tipo: "aviso" }); return; }
      const agora = new Date().toISOString();
      const cotacoes = (obraAtual.cotacoes || []).map(c => c.id !== pedido.id ? c
        : ({ ...c, recalibradoPor: quemSou(), recalibradoEm: agora }));
      const contasNovas = f.modo === "uma"
        ? recalibrarContasDoPedido(contasDaObra, f.pagamentos || [], quemSou(), agora)
        : recalibrarPedido(contasDaObra, pedido.id, f.novaData, quemSou(), agora);
      gravarObras(obras.map(o => o.id !== obraAtual.id ? o : ({ ...o, cotacoes, contasPagar: contasNovas })));
      setFormRecalibrar(null);
      return;
    }
    const alvo = (obraAtual.contratos || []).find(c => c.id === f.contratoId);
    if (!alvo) { setFormRecalibrar(null); return; }
    const porItem = contratoPorItem(alvo);
    const umaSo = f.modo === "uma";
    if (!umaSo && !porItem && !f.novaData) { dialogo.alertar({ titulo: "Informe a nova data do primeiro pagamento", tipo: "aviso" }); return; }
    const agoraCt = new Date().toISOString();
    // A parcela em aberto do contrato é reescrita pela regra toda vez que a
    // tela abre, então nem a recalibragem nem o ajuste de uma parcela cabem
    // nela: os dois moram no contrato. Recalibrar tudo REESCREVE o calendário,
    // e por isso apaga as exceções anotadas antes — elas eram exceções àquele
    // calendário, não a este.
    const recalibrado = { ...(umaSo
      // Data e valor andam juntos: quem corrige a parcela quase sempre mexe
      // nos dois, e separar em dois botões seria pedir duas confirmações
      // para um ajuste só.
      ? ajustarValores(ajustarVencimentos(alvo, f.pagamentos || []), f.pagamentos || [])
      : (porItem
          ? { ...recalibrarItens(limparAjustes(alvo), f.itens || []), previsaoConclusao: f.previsaoConclusao || "" }
          : recalibrarContrato(limparAjustes(alvo), f.novaData))),
      recalibradoPor: quemSou(), recalibradoEm: agoraCt };
    const contratosNovos = (obraAtual.contratos || []).map(c => c.id === alvo.id ? recalibrado : c);
    // O que de fato andou também conta a própria história — a conta regerada
    // preserva os registros da anterior, então o carimbo sobrevive.
    const antesPorId = {};
    for (const c of contasDaObra) antesPorId[c.id] = c.vencimento;
    const contasNovas = sincronizarContasDaObra(contasDaObra, contratosNovos).map(c => {
      if (!c || c.pago || !antesPorId[c.id] || antesPorId[c.id] === c.vencimento) return c;
      return registrarAto(c, "recalibrada", quemSou(), agoraCt,
        `${dataDoDia(antesPorId[c.id])} → ${dataDoDia(c.vencimento)}`);
    });
    gravarObras(obras.map(o => o.id === obraAtual.id ? { ...o, contratos: contratosNovos, contasPagar: contasNovas } : o));
    setFormRecalibrar(null);
  };

  // ── O que dá para recalibrar: contratos e pedidos lançados ────
  // Os dois geram parcelas com data, então os dois podem escorregar quando a
  // obra ou a entrega atrasa. O rótulo traz o número do documento, que é o
  // mesmo da conta lá embaixo — é por ele que se reconhece o grupo.
  const alvosRecalibraveis = (() => {
    const lista = [];
    for (const ct of (obraAtual && obraAtual.contratos) || []) {
      lista.push({ id: ct.id, tipo: "contrato",
        rotulo: `${ct.numeroContrato ? `Contrato ${ct.numeroContrato} · ` : ""}${servicoDoContrato(ct)} · ${ct.nomeContratado || "Contratado"}` });
    }
    for (const cot of (obraAtual && obraAtual.cotacoes) || []) {
      if (!cot.contaGeradaId) continue;
      const contas = contasDeCotacao(contasDaObra, cot.id);
      if (!contas.length) continue;
      lista.push({ id: cot.id, tipo: "pedido",
        rotulo: `${cot.numeroPedido ? `Pedido ${cot.numeroPedido} · ` : ""}${cot.titulo || "Compra"} · ${(contas[0] || {}).favorecido || "Fornecedor"}` });
    }
    return lista;
  })();

  const abrirRecalibragem = (id) => {
    const pedido = (obraAtual.cotacoes || []).find(c => c.id === id && c.contaGeradaId);
    if (pedido) {
      const pagamentos = pagamentosEmAberto(contasDaObra, pedido.id, "pedido");
      setFormRecalibrar({ contratoId: id, novaData: (pagamentos[0] || {}).vencimento || hojeIso,
        itens: [], pagamentos, previsaoConclusao: "", modo: "junto" });
      return;
    }
    const ct = (obraAtual.contratos || []).find(x => x.id === id);
    setFormRecalibrar({ contratoId: id, novaData: (ct && primeiroVencimentoContrato(ct)) || hojeIso,
      itens: datasDosItens(ct), pagamentos: pagamentosEmAberto(contasDaObra, id, "contrato"),
      previsaoConclusao: (ct && ct.previsaoConclusao) || "", modo: "junto" });
  };

  // ── Entradas da obra (aportes) — o outro lado do extrato ──────
  const entradasDaObra = (obraAtual && obraAtual.entradas) || [];
  const gravarEntradas = (novas, obraId) => {
    const alvo = obraId || (obraAtual && obraAtual.id);
    if (!alvo) return;
    gravarObras(obras.map(o => o.id === alvo ? { ...o, entradas: novas } : o));
  };
  // ── Aceite do cliente ────────────────────────────────────────
  // O cliente marca "de acordo" no contrato; fica gravado quem deu e quando,
  // e o escritório vê o selo na lista de contratos.
  const registrarAceite = async (contrato) => {
    const u = perm.usuario || {};
    const ok = await dialogo.confirmar({
      titulo: "Dar aceite neste contrato?",
      mensagem: "Fica registrado o seu nome e a data.",
      confirmar: "Dar aceite",
    });
    if (!ok) return;
    const alvo = obras.find(o => (o.contratos || []).some(c => c.id === contrato.id)) || obraAtual;
    if (!alvo || (alvo.aceites || []).some(a => a.contratoId === contrato.id)) return;
    const aceite = { contratoId: contrato.id, por: textoUtf8Recuperado(u.nome || u.email || "") || "Cliente", em: new Date().toISOString() };
    gravarObras(obras.map(o => o.id === alvo.id ? { ...o, aceites: [...(o.aceites || []), aceite] } : o));
  };
  const aceiteDoContrato = (contratoId) => {
    for (const o of obras) {
      const a = (o.aceites || []).find(x => x.contratoId === contratoId);
      if (a) return a;
    }
    return null;
  };

  const salvarEntrada = () => {
    const f = formEntrada; if (!f) return;
    const valor = numeroDeCampo(f.valor);
    if (!(valor > 0)) { dialogo.alertar({ titulo: "Informe um valor maior que zero", tipo: "aviso" }); return; }
    if (!f.data) { dialogo.alertar({ titulo: "Informe a data da entrada", tipo: "aviso" }); return; }
    const nova = { ...f, valor };
    const existe = entradasDaObra.some(e => e.id === nova.id);
    gravarEntradas(existe ? entradasDaObra.map(e => e.id === nova.id ? nova : e) : [...entradasDaObra, nova]);
    setFormEntrada(null);
  };

  const gravarContratos = (fatia) => save({
    ...data,
    obras: mesclarPorCliente(data.obras, cliente.id,
      contratosNasObras(obras, fatia, cliente.id, obraSelecionada && obraSelecionada.id)),
    // o que estava solto neste cliente já foi para dentro das obras
    contratos: (data.contratos || []).filter(c => c.clienteId !== cliente.id),
  });
  // Gravada que parte do dado MAIS FRESCO, não do retrato com que a tela
  // renderizou. É o que as migrações de montagem precisam: elas disparam no
  // mesmo commit em que outra ação pode estar gravando, e partindo do
  // retrato antigo apagam o que a outra acabou de escrever — foi assim que
  // a primeira despesa lançada pela Entrada sumiu das contas a pagar.
  const gravarObrasFrescas = (mudar) => save((atual) => {
    const minhas = (atual.obras || []).filter(o => o && o.clienteId === cliente.id);
    const fatia = mudar(minhas);
    if (!fatia) return null;
    return { ...atual, obras: mesclarPorCliente(atual.obras, cliente.id, fatia) };
  });

  const statusObra = { planejamento: { label: "Planejamento", cor: "#f59e0b" }, execucao: { label: "Em execução", cor: "#3b82f6" }, concluida: { label: "Concluída", cor: "#10b981" } };
  const statusContrato = { ativo: { label: "Ativo", cor: "#10b981" }, pendente: { label: "Pendente", cor: "#f59e0b" }, encerrado: { label: "Encerrado", cor: "#9ca3af" } };

  // ── Planejamento (P&L estimado) ──────────────────────────────
  // Item: { id, contaId, prestadorId (opcional), valor (number), observacao }
  // Guardado em obra.estimativaPL — array simples, sem regime/mês (isso é
  // o P&L REALIZADO, spec separada). Aqui é só "quanto eu acho que vai custar".
  function novoItemPL() {
    setFormItemPL({ id: uid(), contaId: PLANO_CONTAS[0].id, prestadorId: "", valor: "", observacao: "" });
  }

  function editarItemPL(item) {
    setFormItemPL({ ...item, valor: String(item.valor) });
  }

  function salvarItemPL() {
    if (!formItemPL.contaId) { dialogo.alertar({ titulo: "Selecione a conta", tipo: "aviso" }); return; }
    const valorNum = parseFloat(String(formItemPL.valor).replace(",", "."));
    if (!valorNum || valorNum <= 0) { dialogo.alertar({ titulo: "Informe um valor maior que zero", tipo: "aviso" }); return; }
    const itemFinal = { ...formItemPL, valor: valorNum };
    const itensAtuais = obraAtual.estimativaPL || [];
    const ehNovo = !itensAtuais.find(i => i.id === itemFinal.id);
    const novosItens = ehNovo ? [...itensAtuais, itemFinal] : itensAtuais.map(i => i.id === itemFinal.id ? itemFinal : i);
    // parte do registro fresco da obra: obraSelecionada pode ter uma cópia
    // antiga de `contratos` e apagaria o que foi salvo desde então
    const obraAtualizada = { ...obraAtual, estimativaPL: novosItens };
    gravarObras(obras.map(o => o.id === obraAtualizada.id ? obraAtualizada : o));
    setObraSelecionada(obraAtualizada);
    setFormItemPL(null);
  }

  // O quadro grava direto, sem formulário: uma conta, um valor. Parte do
  // registro fresco da obra pelo mesmo motivo de salvarItemPL.
  function definirEstimativa(contaId, valor) {
    const novosItens = definirEstimativaDaConta(obraAtual.estimativaPL || [], contaId, valor, uid());
    const obraAtualizada = { ...obraAtual, estimativaPL: novosItens };
    gravarObras(obras.map(o => o.id === obraAtualizada.id ? obraAtualizada : o));
    setObraSelecionada(obraAtualizada);
  }

  async function removerItemPL(itemId) {
    const ok = await dialogo.confirmar({ titulo: "Remover item da estimativa?", mensagem: "Esta ação não pode ser desfeita.", confirmar: "Remover", destrutivo: true });
    if (!ok) return;
    const novosItens = (obraAtual.estimativaPL || []).filter(i => i.id !== itemId);
    const obraAtualizada = { ...obraAtual, estimativaPL: novosItens };
    gravarObras(obras.map(o => o.id === obraAtualizada.id ? obraAtualizada : o));
    setObraSelecionada(obraAtualizada);
  }

  // Carga única da estimativa da Reforma Loja Cobop — TEMPORÁRIO. Sai junto
  // com CARGA_ESTIMATIVA_UNICA quando o fluxo de dados que monta a
  // estimativa dentro da obra existir. As travas estão em
  // estimativaCargaUnica(): obra certa, uma vez só, e nunca por cima de
  // estimativa já digitada.
  const carregouEstimativa = useRef(false);
  useEffect(() => {
    if (carregouEstimativa.current) return;
    if (!obras.map(o => estimativaCargaUnica(o, CARGA_ESTIMATIVA_UNICA, () => uid())).find(Boolean)) return;
    carregouEstimativa.current = true;
    // Recalcula sobre o dado fresco: entre o teste acima e esta gravada pode
    // ter entrado uma conta a pagar, e regravar o retrato antigo a apagaria.
    gravarObrasFrescas((atuais) => {
      const alvo = atuais.map(o => estimativaCargaUnica(o, CARGA_ESTIMATIVA_UNICA, () => uid())).find(Boolean);
      return alvo ? atuais.map(o => (o.id === alvo.id ? alvo : o)) : null;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [obras.length]);

  // Migração: o que sobrou em data.contratos entra na obra correspondente na
  // primeira renderização em que der — depois disso a obra é a fonte única.
  const migrouContratos = useRef(false);
  useEffect(() => {
    if (migrouContratos.current) return;
    const soltos = contratosLegado.filter(c => c.obraId && obras.some(o => o.id === c.obraId)
      && !obras.some(o => (o.contratos || []).some(x => x.id === c.id)));
    if (!soltos.length) return;
    migrouContratos.current = true;
    // Mesma razão da carga da estimativa: parte do dado fresco, senão
    // apaga o que outra ação gravou no mesmo commit.
    save((atual) => {
      const minhas = (atual.obras || []).filter(o => o && o.clienteId === cliente.id);
      const todos = contratosDasObras(minhas, cliente.id)
        .concat((atual.contratos || []).filter(c => c.clienteId === cliente.id));
      return { ...atual,
        obras: mesclarPorCliente(atual.obras, cliente.id,
          contratosNasObras(minhas, todos, cliente.id, obraSelecionada && obraSelecionada.id)),
        contratos: (atual.contratos || []).filter(c => c.clienteId !== cliente.id) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contratosLegado.length, obras.length]);

  // "Gerar PDF" salva, abre o contrato e manda imprimir — só depois que a
  // tela do documento está montada, senão o navegador imprime a tela anterior.
  useEffect(() => {
    if (!imprimirAoAbrir || view !== "verContrato" || !contratoAberto) return;
    // O reset vai dentro do timeout: mexer no estado aqui fora dispararia a
    // limpeza do efeito e cancelaria a impressão antes de ela acontecer.
    const t = setTimeout(() => {
      setImprimirAoAbrir(false);
      try { window.print(); } catch (e) { /* sem impressora/ambiente */ }
    }, 350);
    return () => clearTimeout(t);
  }, [imprimirAoAbrir, view, contratoAberto]);

  function novaObra() {
    setFormObra({ id: uid(), clienteId: cliente.id, nome: "", status: "planejamento", dataInicio: "", dataFim: "", responsavel: "", descricao: "", ativo: true, clientePagaDireto: false,
      enderecoProprio: false, cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", estado: "" });
    setView("form");
  }

  // A cópia de quando o formulário abriu: ao salvar, só o que a pessoa
  // MUDOU no formulário vai por cima da obra como ela está gravada AGORA.
  // Salvar o formulário inteiro devolvia a obra ao retrato da abertura —
  // e com ele sumiam as contas pagas, cotações e contratos feitos depois.
  const formObraBaseRef = useRef(null);
  function editarObra(obra) {
    const atual = (obras || []).find(o => o && obra && o.id === obra.id) || obra;
    formObraBaseRef.current = { ...atual };
    setFormObra({ ...atual });
    setView("form");
  }

  async function buscarCepPrestador(cepBruto) {
    const clean = String(cepBruto || "").replace(/\D/g, "");
    if (clean.length !== 8) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
      const d = await r.json();
      if (!d.erro) setNovoPrestador(f => f && ({ ...f, logradouro: d.logradouro || f.logradouro, bairro: d.bairro || f.bairro, cidade: d.localidade || f.cidade, estado: d.uf || f.estado }));
    } catch {}
  }

  // ViaCEP, igual ao cadastro do cliente — preenche o endereço próprio da obra.
  async function buscarCepObra(cepBruto) {
    const clean = String(cepBruto || "").replace(/\D/g, "");
    if (clean.length !== 8) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
      const d = await r.json();
      if (!d.erro) setFormObra(f => ({ ...f, logradouro: d.logradouro || f.logradouro, bairro: d.bairro || f.bairro, cidade: d.localidade || f.cidade, estado: d.uf || f.estado }));
    } catch {}
  }

  function salvarObra() {
    // as áreas e os pavimentos digitados ("137,23") gravam como número
    const fo = { ...formObra };
    for (const k of ["areaConstruida", "areaTerreno", "pavimentos"]) if (typeof fo[k] === "string") { const n = Number(fo[k].replace(",", ".")); fo[k] = fo[k].trim() && Number.isFinite(n) ? n : ""; }
    if (!fo.nome?.trim()) { dialogo.alertar({ titulo: "Informe o nome da obra", tipo: "aviso" }); return; }
    const ehNova = !obras.find(o => o.id === fo.id);
    // ao editar a obra, preserva o que vive dentro dela e não está no formulário
    const base = formObraBaseRef.current || {};
    const mudou = (k) => JSON.stringify(fo[k]) !== JSON.stringify(base[k]);
    gravarObras(ehNova ? [...obras, fo]
      : obras.map(o => {
          if (o.id !== fo.id) return o;
          const editado = {};
          for (const k of Object.keys(fo)) if (mudou(k)) editado[k] = fo[k];
          return { ...o, ...editado };
        }));
    formObraBaseRef.current = null;
    setView("lista");
  }

  async function deletarObra(obraId) {
    // o que a obra mandou para o escritório sai junto (mês fechado trava)
    const volta = typeof lancamentosSemObra === "function" ? lancamentosSemObra(data, obraId) : { removidos: [] };
    if (volta.trava) { dialogo.alertar({ titulo: /fechado/.test(volta.trava) ? "Mês fechado" : "Desfaça a permuta antes", mensagem: volta.trava, tipo: "aviso" }); return; }
    const n = volta.removidos.length;
    const alvo = obras.find(o => o.id === obraId);
    const nCtr = ((alvo && alvo.contratos) || []).length;
    const ok = await dialogo.confirmar({ titulo: alvo && alvo.nome ? `Excluir a obra "${alvo.nome}"?` : "Remover obra?",
      mensagem: "Esta ação não pode ser desfeita." + (nCtr ? ` ${nCtr === 1 ? "O contrato" : `Os ${nCtr} contratos`} e as contas da obra saem junto.` : "") + (n ? ` ${n === 1 ? "1 lançamento" : `${n} lançamentos`} que a obra mandou para o financeiro do escritório saem junto.` : ""),
      confirmar: "Remover", destrutivo: true });
    if (!ok) return;
    gravarObras(obras.filter(o => o.id !== obraId), n ? { lancamentos: volta.lancamentos } : undefined);
  }

  if (view === "formContrato" && formContrato && obraSelecionada) {
    return (
      <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "16px", marginBottom: 20 }}>
        <button onClick={() => setView("contratosDaObra")} style={{ ...C.btnGhost, marginBottom: 16, fontSize: 12 }}>← Voltar</button>
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 12, marginBottom: 12 }}>
          <div><label style={C.label}>Contratado *</label><input style={C.input} value={formContrato.nomeContratado} onChange={e => setFormContrato({ ...formContrato, nomeContratado: e.target.value })} placeholder="Nome da empresa/pessoa" /></div>
          <div><label style={C.label}>Status</label><Selecao style={{ ...C.input, cursor: "pointer" }} value={formContrato.status} onChange={e => setFormContrato({ ...formContrato, status: e.target.value })}>{Object.entries(statusContrato).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Selecao></div>
          <div><label style={C.label}>Valor (R$)</label><CampoCtrNum tipo="moeda" valor={formContrato.valor} onChange={v => setFormContrato({ ...formContrato, valor: v })} style={C.input} placeholder="0,00" /></div>
          <div><label style={C.label}>Data de assinatura</label><input style={C.input} type="date" value={formContrato.dataAssinatura} onChange={e => setFormContrato({ ...formContrato, dataAssinatura: e.target.value })} /></div>
          <div><label style={C.label}>Data de vencimento</label><input style={C.input} type="date" value={formContrato.dataVencimento} onChange={e => setFormContrato({ ...formContrato, dataVencimento: e.target.value })} /></div>
          <div style={{ gridColumn: "1 / -1" }}><label style={C.label}>Descrição do serviço</label><textarea style={{ ...C.input, resize: "vertical" }} value={formContrato.descricaoServico} onChange={e => setFormContrato({ ...formContrato, descricaoServico: e.target.value })} rows={2} /></div>
        </div>
        <div style={{ marginBottom: 12 }}><label style={C.label}>Observações</label><textarea style={{ ...C.input, resize: "vertical" }} value={formContrato.observacoes} onChange={e => setFormContrato({ ...formContrato, observacoes: e.target.value })} rows={2} /></div>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button style={C.btnSec} onClick={() => setView("contratosDaObra")}>Cancelar</button>
          <button style={C.btn} onClick={() => {
            if (!formContrato.nomeContratado?.trim()) { dialogo.alertar({ titulo: "Informe o nome do contratado", tipo: "aviso" }); return; }
            const ehNovo = !contratos.find(c => c.id === formContrato.id);
            gravarContratos(ehNovo ? [...contratos, formContrato] : contratos.map(c => c.id === formContrato.id ? formContrato : c));
            setView("contratosDaObra");
          }}>Salvar contrato</button>
        </div>
      </div>
    );
  }

  if (view === "form" && formObra) {
    return (
      <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "16px", marginBottom: 20 }}>
        <button onClick={() => setView("lista")} style={{ ...C.btnGhost, marginBottom: 16, fontSize: 12 }}>← Voltar</button>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>{ehEmpDoPainel ? `Módulo do empreendimento ${cliente.nome || ""}` : "Gestão de Obra"}</span>
        </div>
        {/* arrastar, colar ou anexar o projeto, o alvará, o memorial: a IA lê e propõe os campos da obra */}
        {typeof LeitorDeCadastro === "function" && (
          <div style={{ marginBottom: 14 }} data-vk-obra-leitor="1">
            <LeitorDeCadastro modo="obra" form={formObra} setForm={setFormObra} cliente={cliente} isMobile={isMobile} />
          </div>
        )}
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 12, marginBottom: 12 }}>
          <div><label style={C.label}>{ehEmpDoPainel ? "Nome do módulo *" : "Nome da obra *"}</label><input style={C.input} value={formObra.nome} onChange={e => setFormObra({ ...formObra, nome: e.target.value })} /></div>
          <div><label style={C.label}>Status</label><Selecao style={{ ...C.input, cursor: "pointer" }} value={formObra.status} onChange={e => setFormObra({ ...formObra, status: e.target.value })}>{Object.entries(statusObra).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Selecao></div>
          <div><label style={C.label}>Data de início</label><input style={C.input} type="date" value={formObra.dataInicio} onChange={e => setFormObra({ ...formObra, dataInicio: e.target.value })} /></div>
          <div><label style={C.label}>Data de conclusão</label><input style={C.input} type="date" value={formObra.dataFim} onChange={e => setFormObra({ ...formObra, dataFim: e.target.value })} /></div>
          <div style={isMobile ? { gridColumn: "1 / -1" } : {}}><label style={C.label}>Responsável</label><input style={C.input} value={formObra.responsavel} onChange={e => setFormObra({ ...formObra, responsavel: e.target.value })} placeholder="Nome do responsável" /></div>
        </div>
        <div style={{ marginBottom: 12 }}><label style={C.label}>Descrição</label><textarea style={{ ...C.input, resize: "vertical" }} value={formObra.descricao} onChange={e => setFormObra({ ...formObra, descricao: e.target.value })} rows={3} /></div>

        {/* Dados do projeto: áreas, pavimentos e alvará — a base do planejamento da obra */}
        <div data-vk-obra-projeto="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "#111827", marginBottom: 8 }}>Dados do projeto</div>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "1fr 1fr 1fr 2fr", gap: 12 }}>
            {[["areaConstruida", "Área construída (m²)"], ["areaTerreno", "Área do terreno (m²)"], ["pavimentos", "Pavimentos"]].map(([k, rot]) => (
              <div key={k}><label style={C.label}>{rot}</label>
                <input style={C.input} inputMode="decimal" data-vk-obra-campo={k} value={formObra[k] == null || formObra[k] === "" ? "" : String(formObra[k]).replace(".", ",")} placeholder={k === "pavimentos" ? "Digite o número" : "Digite a área"}
                  onChange={e => { const t = e.target.value.replace(/[^\d,]/g, ""); const n = Number(t.replace(",", ".")); setFormObra({ ...formObra, [k]: t === "" ? "" : (/,$/.test(t) ? t : (Number.isFinite(n) ? n : t)) }); }} /></div>
            ))}
            <div style={isMobile ? { gridColumn: "1 / -1" } : {}}><label style={C.label}>Tipologia</label><input style={C.input} data-vk-obra-campo="tipologia" value={formObra.tipologia || ""} onChange={e => setFormObra({ ...formObra, tipologia: e.target.value })} placeholder="Digite o tipo da edificação" /></div>
            <div style={{ gridColumn: isMobile ? "1 / -1" : "span 2" }}><label style={C.label}>Alvará de construção</label><input style={C.input} data-vk-obra-campo="alvaraNumero" value={formObra.alvaraNumero || ""} onChange={e => setFormObra({ ...formObra, alvaraNumero: e.target.value })} placeholder="Digite o número do alvará" /></div>
            <div style={isMobile ? { gridColumn: "1 / -1" } : {}}><label style={C.label}>Data do alvará</label><input style={C.input} type="date" data-vk-obra-campo="alvaraData" value={formObra.alvaraData || ""} onChange={e => setFormObra({ ...formObra, alvaraData: e.target.value })} /></div>
          </div>
        </div>

        {/* Quem paga os fornecedores. Com o cliente pagando direto, o
            escritório não movimenta dinheiro da obra: não há entrada para
            lançar, e o P&L fecha no custo em vez de num saldo negativo. */}
        <div style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <label style={{ display: "flex", gap: 10, alignItems: "flex-start", cursor: "pointer" }}>
            <input type="checkbox" style={{ marginTop: 2, cursor: "pointer" }}
              checked={!!formObra.clientePagaDireto}
              onChange={e => setFormObra({ ...formObra, clientePagaDireto: e.target.checked })} />
            <span>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: "#111827" }}>O cliente realiza os pagamentos</span>
              <span style={{ display: "block", fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>
                Os fornecedores são pagos direto pelo cliente e o dinheiro não passa pelo escritório.
                No P&L a obra fecha no custo total, em vez de num saldo negativo que não teve receita para comparar.
              </span>
            </span>
          </label>
        </div>

        {/* Endereço da obra — é o que vai para os contratos. Por padrão a obra
            fica no endereço do cliente; "Endereço diferente" abre os campos. */}
        <div style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "#111827", marginBottom: 8 }}>Endereço da obra</div>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: formObra.enderecoProprio ? 12 : 0 }}>
            {[{ v: false, label: "Endereço do cliente" }, { v: true, label: "Endereço diferente" }].map(op => (
              <label key={String(op.v)} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#111827", cursor: "pointer" }}>
                <input type="radio" name="enderecoObra" checked={!!formObra.enderecoProprio === op.v} onChange={() => setFormObra({ ...formObra, enderecoProprio: op.v })} style={{ cursor: "pointer" }} />
                {op.label}
              </label>
            ))}
          </div>
          {!formObra.enderecoProprio ? (
            <div style={{ fontSize: 12, color: "#4b5563", marginTop: 8 }}>
              {[cliente.logradouro, cliente.numero && `nº ${cliente.numero}`, cliente.bairro, [cliente.cidade, cliente.estado].filter(Boolean).join("/"), cliente.cep && `CEP ${cliente.cep}`].filter(Boolean).join(", ")
                || "O cadastro do cliente ainda não tem endereço — preencha lá ou marque \"Endereço diferente\"."}
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 2fr 1fr", gap: 12 }}>
              <div><label style={C.label}>CEP</label><input style={C.input} value={formObra.cep || ""} onChange={e => { setFormObra({ ...formObra, cep: e.target.value }); buscarCepObra(e.target.value); }} placeholder="00000-000" /></div>
              <div><label style={C.label}>Logradouro</label><input style={C.input} value={formObra.logradouro || ""} onChange={e => setFormObra({ ...formObra, logradouro: e.target.value })} /></div>
              <div><label style={C.label}>Número</label><input style={C.input} value={formObra.numero || ""} onChange={e => setFormObra({ ...formObra, numero: e.target.value })} /></div>
              <div><label style={C.label}>Complemento</label><input style={C.input} value={formObra.complemento || ""} onChange={e => setFormObra({ ...formObra, complemento: e.target.value })} placeholder="quadra, lote, bloco" /></div>
              <div><label style={C.label}>Bairro</label><input style={C.input} value={formObra.bairro || ""} onChange={e => setFormObra({ ...formObra, bairro: e.target.value })} /></div>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12 }}>
                <div><label style={C.label}>Cidade</label><input style={C.input} value={formObra.cidade || ""} onChange={e => setFormObra({ ...formObra, cidade: e.target.value })} /></div>
                <div><label style={C.label}>UF</label><input style={C.input} value={formObra.estado || ""} onChange={e => setFormObra({ ...formObra, estado: e.target.value.toUpperCase().slice(0, 2) })} maxLength={2} /></div>
              </div>
            </div>
          )}
        </div>

        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button style={C.btnSec} onClick={() => setView("lista")}>Cancelar</button>
          <button style={C.btn} onClick={salvarObra}>Salvar obra</button>
        </div>
      </div>
    );
  }

  if (view === "planejamento" && obraSelecionada) {
    const itensPL = obraAtual.estimativaPL || [];
    // o que o Físico-Financeiro mostra: só o custo de executar
    const itensFF = itensPL.filter(i => i && !contaForaDoFisicoFinanceiro(i.contaId));
    const contasFF = contasDaObra.filter(c => c && !c.vendaId && !contaForaDoFisicoFinanceiro(c.contaId));
    // Somar TODOS os itens misturava entrada com custo: uma obra de 900 mil
    // de entrada e 700 mil de custo mostrava "estimado 1,6 milhão". O topo
    // agora separa os dois lados, como o P&L faz.
    const totaisPL = totaisEstimativaPL(itensFF, gruposDoFisicoFinanceiro(), PLANO_CONTAS);
    const entradasPL = 0; // só custo: as vendas ficam no Resultado (P&L)
    const totalPL = gruposDoFisicoFinanceiro()
      .filter(g => g.sinal < 0 && g.entra_no_resultado !== false)
      .reduce((soma, g) => soma + (totaisPL.porGrupo[g.id] || 0), 0);
    const fmtBRL = v => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    // ── Formulário de item (novo/editar) ──────────────────────
    if (formItemPL) {
      return (
        <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "16px", marginBottom: 20 }}>
          <button onClick={() => setFormItemPL(null)} style={{ ...C.btnGhost, marginBottom: 16, fontSize: 12 }}>← Voltar</button>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", marginBottom: 16 }}>{itensPL.find(i => i.id === formItemPL.id) ? "Editar item" : "Novo item da estimativa"}</div>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 12, marginBottom: 12 }}>
            <div>
              <label style={C.label}>Conta *</label>
              <Selecao style={{ ...C.input, cursor: "pointer" }} value={formItemPL.contaId} onChange={e => setFormItemPL({ ...formItemPL, contaId: e.target.value })}>
                {gruposDoFisicoFinanceiro().filter(g => g.id !== "excluidas").map(g => (
                  <optgroup key={g.id} label={g.titulo}>
                    {contasDoGrupo(g.id).filter(c => !contaForaDoFisicoFinanceiro(c.id)).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </optgroup>
                ))}
              </Selecao>
            </div>
            <div>
              <label style={C.label}>Prestador de serviço (opcional)</label>
              <Selecao style={{ ...C.input, cursor: "pointer" }} value={formItemPL.prestadorId || ""} onChange={e => setFormItemPL({ ...formItemPL, prestadorId: e.target.value })}
                disabled={!!(prestRapido && prestRapido.destino === "itemPL")} criarRotulo="prestador" aoCriar={(termo) => abrirPrestRapido("itemPL", termo)}>
                <option value="">— Nenhum —</option>
                {prestadores.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </Selecao>
              {blocoPrestRapido("itemPL")}
            </div>
            <div>
              <label style={C.label}>Valor estimado (R$) *</label>
              <CampoCtrNum tipo="moeda" style={C.input} valor={formItemPL.valor}
                onChange={v => setFormItemPL({ ...formItemPL, valor: v })} placeholder="0,00" />
            </div>
          </div>
          <div style={{ marginBottom: 16 }}>
            <label style={C.label}>Observações</label>
            <textarea style={{ ...C.input, resize: "vertical" }} value={formItemPL.observacao || ""} onChange={e => setFormItemPL({ ...formItemPL, observacao: e.target.value })} rows={2} />
          </div>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <button style={C.btnSec} onClick={() => setFormItemPL(null)}>Cancelar</button>
            <button style={C.btn} onClick={salvarItemPL}>Salvar item</button>
          </div>
        </div>
      );
    }

    // ── Agrupamento "por conta" ────────────────────────────────
    const gruposComItens = gruposDoFisicoFinanceiro().map(g => {
      const contasComItens = contasDoGrupo(g.id).filter(conta => !contaForaDoFisicoFinanceiro(conta.id)).map(conta => {
        const itensDaConta = itensFF.filter(i => i.contaId === conta.id);
        const totalConta = itensDaConta.reduce((s, i) => s + (Number(i.valor) || 0), 0);
        return { conta, itens: itensDaConta, total: totalConta };
      }).filter(c => c.itens.length > 0);
      const totalGrupo = contasComItens.reduce((s, c) => s + c.total, 0);
      return { grupo: g, contas: contasComItens, total: totalGrupo };
    }).filter(g => g.contas.length > 0);

    // A aba de prestadores agrupava por `prestadorId` do cadastro, e como o
    // quadro não pede prestador quase tudo caía em "Sem prestador definido".
    // Agora ela é a grade de anéis por ofício (PrestadoresPLView), que é onde
    // o dado realmente está — o agrupamento antigo saiu junto.

    // Realizado: o que já foi pago nas Contas a pagar, pela mesma conta do
    // plano de contas — é o outro lado da estimativa.
    const realConta = realizadoPorConta(contasFF);
    const totalRealizado = Object.values(realConta).reduce((a, v) => a + v, 0);
    const comparativo = (estimado, realizado) => {
      if (!realizado) return null;
      const dif = realizado - estimado;
      const cor = dif > 0.005 ? "#dc2626" : "#4b5563";
      const sinal = dif > 0 ? "+" : "−";
      return <span style={{ fontSize: 11, color: cor, marginLeft: 8 }}>realizado {fmtBRL(realizado)}{estimado > 0 ? ` (${sinal}${fmtBRL(Math.abs(dif))})` : ""}</span>;
    };

    return (
      <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "16px", marginBottom: 20 }}>
        <button onClick={() => setView("detalheObra")} style={{ ...C.btnGhost, marginBottom: 16, fontSize: 12 }}>← Voltar</button>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16, gap: 12, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Físico-Financeiro</div>
            <div style={{ fontSize: 12, color: "#4b5563" }}>{visaoPL === "pl" ? "Planejado × executado" : "Estimativa"} · {obraSelecionada.nome}</div>
          </div>
          {/* Na aba P&L o cartão do anel já traz estimado e gasto; repetir os
              mesmos números no topo é ruído. */}
          <div style={{ display: visaoPL === "pl" ? "none" : "flex", gap: 20, textAlign: "right" }}>
            {entradasPL > 0 && (
              <div>
                <div style={{ fontSize: 11, color: "#4b5563", textTransform: "uppercase", letterSpacing: 0.5 }}>Entradas estimadas</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "#111827" }}>{fmtBRL(entradasPL)}</div>
              </div>
            )}
            <div>
              <div style={{ fontSize: 11, color: "#4b5563", textTransform: "uppercase", letterSpacing: 0.5 }}>Custo estimado</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: "#111827" }}>{fmtBRL(totalPL)}</div>
            </div>
            {totalRealizado > 0 && (
              <div>
                <div style={{ fontSize: 11, color: "#4b5563", textTransform: "uppercase", letterSpacing: 0.5 }}>Já pago</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "#111827" }}>{fmtBRL(totalRealizado)}</div>
              </div>
            )}
          </div>
        </div>

        {/* Toggle de visão — quebra linha no celular: sem isto a última aba
            fica fora da tela, inalcançável, e ninguém descobre que existe */}
        <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
          {[["pl", "Execução"], ["quadro", "Preencher"], ["itens", "Item a item"], ["conta", "Por conta"], ["prestador", "Por prestador"], ["extrato", "Extrato mensal"], ["recebimento", "Recebimento"], ["ligacao", "Confer\u00eancia"], ["escritorio", "Para o escrit\u00f3rio"]].map(([v, l]) => (
            <button key={v} onClick={() => setVisaoPL(v)}
              style={{ border: visaoPL === v ? `1.5px solid ${AZUL_VK}` : "1px solid rgba(38,36,33,0.16)", background: "#fff", color: visaoPL === v ? "#111827" : "#4b5563", borderRadius: 20, padding: "6px 16px", fontSize: 12.5, fontWeight: visaoPL === v ? 700 : 500, cursor: "pointer", fontFamily: "inherit" }}>
              {l}
            </button>
          ))}
        </div>

        {visaoPL === "itens" ? (
          <OrcadoXRealizadoView obra={{ ...obraAtual, contasPagar: contasDaObra }}
            insumos={data.materiais || []} isMobile={isMobile} fmtBRL={fmtBRL} />
        ) : visaoPL === "ligacao" ? (
          <ConferenciaDaObraView obra={{ ...obraAtual, contasPagar: contasDaObra }}
            insumos={data.materiais || []} isMobile={isMobile} fmtBRL={fmtBRL} aoVerItens={() => setVisaoPL("itens")} />
        ) : visaoPL === "recebimento" && typeof RecebimentoDaObraView === "function" ? (
          <RecebimentoDaObraView key={obraAtual.id} obra={{ ...obraAtual, contasPagar: contasDaObra, entradas: entradasDaObra }}
            podeEditar={!!perm.podeGerenciarObra} isMobile={isMobile} fmtBRL={fmtBRL}
            aoSalvar={(lista) => gravarObrasFrescas((minhas) => minhas.map((o) => (o && o.id === obraAtual.id ? { ...o, cronogramaRecebimento: lista } : o)))} />
        ) : visaoPL === "escritorio" ? (
          <PonteEscritorioView obra={obraAtual} cliente={cliente} contasPagar={contasDaObra}
            entradas={entradasDaObra} data={data} isMobile={isMobile} fmtBRL={fmtBRL} />
        ) : visaoPL === "pl" ? (
          <PLDaObraView itens={itensFF} contasPagar={contasFF} clientePaga={!!obraAtual.clientePagaDireto}
            isMobile={isMobile} fmtBRL={fmtBRL} orcamento={obraAtual.orcamento} insumos={data.materiais || []}
            etapasConcluidas={obraAtual.etapasConcluidas || {}}
            aoConcluirEtapa={perm.podeGerenciarObra ? ((etapaId, dados) => {
              const atual = { ...(obraAtual.etapasConcluidas || {}) };
              if (dados) atual[etapaId] = { ...(dados.inicio ? { inicio: dados.inicio } : {}), em: dados.em, por: quemSou(), registradoEm: new Date().toISOString() };
              else delete atual[etapaId];
              gravarObras(obras.map(o => (o.id === obraAtual.id ? { ...o, etapasConcluidas: atual } : o)));
            }) : null} />
        ) : visaoPL === "quadro" ? (
          <QuadroEstimativaPL itens={itensPL} podeEditar={perm.podeGerenciarObra} isMobile={isMobile}
            fmtBRL={fmtBRL} aoDefinir={definirEstimativa} clientePaga={!!obraAtual.clientePagaDireto} />
        ) : visaoPL === "extrato" ? (() => {
          // no menu, o mês corrente também aparece (para registrar entrada nele);
          // nas colunas, só os meses que têm movimento
          // só custo: sem as contas da venda (sinal, parcelas, financiamento)
          const contasSemVenda = contasFF;
          const meses = mesesDoExtrato(contasSemVenda, entradasDaObra, hojeIso);
          const comMovimento = mesesDoExtrato(contasSemVenda, entradasDaObra, "");
          const rotulo = (chave) => {
            const [a, m] = String(chave).split("-");
            return `${["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][Number(m) - 1]}-${a.slice(2)}`;
          };
          const anos = [...new Set(meses.map(m => m.slice(0, 4)))].sort();
          // O menu decide quais MESES viram coluna. Entrando, só o total e a
          // estimativa; daí se abre o ano, ou um mês só.
          const escolha = mesExtrato || "total";
          const colunas = escolha === "total" ? []
            : escolha === "todos" ? comMovimento
            : /^\d{4}$/.test(escolha) ? comMovimento.filter(m => m.startsWith(escolha))
            : meses.includes(escolha) ? [escolha] : [];
          const estimativa = estimativaPorConta(itensFF);
          const ex = extratoMatriz(contasSemVenda, entradasDaObra, colunas, estimativa);
          const temEstimativa = Object.keys(estimativa).length > 0;
          const grade = `minmax(190px, 1fr) ${colunas.map(() => "110px").join(" ")} 120px${temEstimativa ? " 120px" : ""}`;
          // largura mínima do quadro: sem isso as colunas se espremem e a
          // última fica cortada em vez de rolar
          const larguraMin = 210 + colunas.length * 118 + 128 + (temEstimativa ? 128 : 0);
          const num = (v) => (Math.abs(v) < 0.005 ? "–" : fmtBRL(v));
          const celula = { fontSize: 12, color: "#111827", textAlign: "right" };
          return (
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
                <span style={{ fontSize: 11.5, color: "#6b7280" }}>Ver</span>
                <Selecao style={{ ...C.input, cursor: "pointer", width: 220 }} value={escolha} onChange={e => setMesExtrato(e.target.value)}>
                  <option value="total">Só o total da obra</option>
                  <option value="todos">Todos os meses</option>
                  {anos.map(a => <option key={a} value={a}>Meses de {a}</option>)}
                  {meses.map(m => <option key={m} value={m}>{rotuloMes(m)}</option>)}
                </Selecao>
                {perm.podeEditar && (
                  <button type="button" style={C.btnSec}
                    onClick={() => setFormEntrada({ ...entradaObraVazia(obraAtual.id), data: `${(colunas[colunas.length - 1] || meses[meses.length - 1] || hojeIso.slice(0, 7))}-01` })}>＋ Registrar entrada</button>
                )}
              </div>

              {formEntrada && (
                <div style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 12, padding: 12, marginBottom: 14, background: "#fafafa" }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#111827", marginBottom: 10 }}>{entradasDaObra.some(e => e.id === formEntrada.id) ? "Editar entrada" : "Nova entrada"}</div>
                  <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr 1fr 1fr", gap: 10 }}>
                    <div>
                      <label style={C.label}>Conta</label>
                      <Selecao style={{ ...C.input, cursor: "pointer" }} value={formEntrada.contaId} onChange={e => setFormEntrada({ ...formEntrada, contaId: e.target.value })}>
                        {contasDoGrupo("receitas").map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                      </Selecao>
                    </div>
                    <div><label style={C.label}>Descrição</label><input style={C.input} value={formEntrada.descricao} onChange={e => setFormEntrada({ ...formEntrada, descricao: e.target.value })} placeholder="opcional" /></div>
                    <div><label style={C.label}>Valor (R$)</label><CampoCtrNum tipo="moeda" valor={formEntrada.valor} onChange={v => setFormEntrada({ ...formEntrada, valor: v })} style={C.input} placeholder="0,00" /></div>
                    <div><label style={C.label}>Data</label><input style={C.input} type="date" value={formEntrada.data} onChange={e => setFormEntrada({ ...formEntrada, data: e.target.value })} /></div>
                  </div>
                  <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 12 }}>
                    <button type="button" style={C.btnSec} onClick={() => setFormEntrada(null)}>Cancelar</button>
                    <button type="button" style={C.btn} onClick={salvarEntrada}>Salvar entrada</button>
                  </div>
                </div>
              )}

              <div style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 12, overflowX: "auto" }}>
                <div style={{ minWidth: larguraMin }}>
                  <div style={{ background: "#111827", color: "#fff", padding: "9px 12px", fontSize: 12.5, fontWeight: 700, textAlign: "center", letterSpacing: 0.3 }}>
                    EXTRATO OBRA — {obraSelecionada.nome}
                  </div>
                  {/* cabeçalho das colunas */}
                  <div style={{ display: "grid", gridTemplateColumns: grade, gap: 8, padding: "7px 12px", background: "#f3f4f6", borderTop: "1px solid rgba(38,36,33,0.10)" }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#4b5563", textTransform: "uppercase", letterSpacing: 0.4 }}>Conta</span>
                    {colunas.map(m => <span key={m} style={{ ...celula, fontSize: 11.5, fontWeight: 700, color: "#4b5563" }}>{rotulo(m)}</span>)}
                    <span style={{ ...celula, fontSize: 11.5, fontWeight: 700, color: "#111827" }}>Contabilizado</span>
                    {temEstimativa && <span style={{ ...celula, fontSize: 11.5, fontWeight: 700, color: "#4b5563" }}>Estimado</span>}
                  </div>
                  {ex.grupos.length === 0 ? (
                    <div style={{ padding: "20px", textAlign: "center", color: "#4b5563", fontSize: 12.5 }}>
                      Nada contabilizado ainda. As contas pagas entram aqui pelo mês da data de contabilização.
                    </div>
                  ) : ex.grupos.map(g => (
                    <div key={g.grupo.id}>
                      <div style={{ display: "grid", gridTemplateColumns: grade, gap: 8, padding: "7px 12px", background: "#fafafa", borderTop: "1px solid rgba(38,36,33,0.10)" }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: "#111827" }}>{g.grupo.titulo}</span>
                        {g.valores.map((v, i) => <span key={i} style={{ ...celula, fontWeight: 700 }}>{num(v)}</span>)}
                        <span style={{ ...celula, fontWeight: 700 }}>{num(g.total)}</span>
                        {temEstimativa && <span style={{ ...celula, fontWeight: 700, color: "#4b5563" }}>{num(g.estimado)}</span>}
                      </div>
                      {g.linhas.map(l => (
                        <div key={l.conta.id} style={{ display: "grid", gridTemplateColumns: grade, gap: 8, padding: "6px 12px", borderTop: "1px solid rgba(38,36,33,0.06)" }}>
                          <span style={{ fontSize: 12.5, color: "#4b5563" }}>{l.conta.nome}</span>
                          {l.valores.map((v, i) => <span key={i} style={celula}>{num(v)}</span>)}
                          <span style={celula}>{num(l.total)}</span>
                          {temEstimativa && <span style={{ ...celula, color: "#6b7280" }}>{num(l.estimado)}</span>}
                        </div>
                      ))}
                    </div>
                  ))}
                  {(() => {
                    const fim = linhaFinalExtrato(ex, !!obraAtual.clientePagaDireto);
                    return (
                      <div style={{ display: "grid", gridTemplateColumns: grade, gap: 8, padding: "9px 12px", borderTop: "1.5px solid rgba(38,36,33,0.14)", background: "#fafafa" }}>
                        <span style={{ fontSize: 12.5, fontWeight: 700, color: "#111827" }}>{fim.rotulo}</span>
                        {fim.valores.map((v, i) => <span key={i} style={{ ...celula, fontWeight: 700 }}>{num(v)}</span>)}
                        <span style={{ ...celula, fontWeight: 700 }}>{num(fim.total)}</span>
                        {temEstimativa && <span style={{ ...celula, fontWeight: 700, color: "#4b5563" }}>{num(fim.estimado)}</span>}
                      </div>
                    );
                  })()}
                </div>
              </div>
              <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 6 }}>
                {obraAtual.clientePagaDireto
                  ? "O cliente paga os fornecedores direto, então a obra fecha no custo, não num saldo."
                  : "Entradas menos custos, pelo mês da data de contabilização."} "Contabilizado" é o acumulado da obra inteira{temEstimativa ? "; “Estimado” vem dos itens do Físico-Financeiro" : ""}.
              </div>

              {entradasDaObra.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 11.5, color: "#6b7280", marginBottom: 6 }}>Entradas registradas</div>
                  {[...entradasDaObra].sort((a, b) => String(a.data).localeCompare(String(b.data))).map(e => (
                    <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 10px", borderRadius: 8 }}>
                      <span style={{ fontSize: 12, color: "#4b5563" }}>
                        {e.data ? new Date(e.data + "T12:00:00").toLocaleDateString("pt-BR") : "sem data"} · {(contaPorId(e.contaId) || {}).nome || "Entrada"}{e.descricao ? ` · ${e.descricao}` : ""}
                      </span>
                      <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <span style={{ fontSize: 12, color: "#111827" }}>{fmtBRL(Number(e.valor) || 0)}</span>
                        {perm.podeEditar && <button onClick={() => setFormEntrada({ ...e, valor: Number(e.valor) || 0 })} style={{ ...C.btnGhost, fontSize: 11 }}>Editar</button>}
                        {perm.podeEditar && <button onClick={() => gravarEntradas(entradasDaObra.filter(x => x.id !== e.id))} style={{ ...C.btnGhost, color: "#dc2626", fontSize: 11 }}>Remover</button>}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })() : itensPL.length === 0 ? (
          <div style={{ padding: "24px", textAlign: "center", color: "#4b5563", fontSize: 12.5, border: "1px dashed rgba(38,36,33,0.18)", borderRadius: 9, background: "#fafafa", marginBottom: 16 }}>
            Nenhum item na estimativa ainda. {perm.podeGerenciarObra && <button onClick={novoItemPL} style={{ background: "transparent", border: "none", color: AZUL_VK, cursor: "pointer", padding: 0, fontSize: 12.5, fontFamily: "inherit", textDecoration: "underline" }}>Adicionar o primeiro</button>}
          </div>
        ) : visaoPL === "conta" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 16 }}>
            {gruposComItens.map(({ grupo, contas: contasG, total }) => (
              <div key={grupo.id}>
                <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1.5px solid rgba(38,36,33,0.14)", marginBottom: 6 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#111827", textTransform: "uppercase", letterSpacing: 0.5 }}>{grupo.titulo}</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#111827" }}>{fmtBRL(total)}</div>
                </div>
                {contasG.map(({ conta, itens: itensDaConta, total: totalConta }) => (
                  <div key={conta.id} style={{ marginBottom: 6 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0" }}>
                      <div style={{ fontSize: 13, color: "#111827" }}>{conta.nome}{comparativo(totalConta, realConta[conta.id] || 0)}</div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{fmtBRL(totalConta)}</div>
                    </div>
                    {itensDaConta.map(item => (
                      <div key={item.id} onClick={() => perm.podeGerenciarObra && editarItemPL(item)}
                        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 10px", marginLeft: 8, borderRadius: 8, cursor: perm.podeGerenciarObra ? "pointer" : "default", transition: "background 0.15s" }}
                        onMouseEnter={e => { if (perm.podeGerenciarObra) e.currentTarget.style.backgroundColor = "#fafafa"; }}
                        onMouseLeave={e => { e.currentTarget.style.backgroundColor = "transparent"; }}>
                        <div style={{ fontSize: 12, color: "#4b5563" }}>
                          {item.prestadorId ? (prestadores.find(p => p.id === item.prestadorId)?.nome || "Prestador removido") : "—"}
                          {item.observacao ? ` · ${item.observacao}` : ""}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                          <div style={{ fontSize: 12, color: "#4b5563" }}>{fmtBRL(Number(item.valor) || 0)}</div>
                          {perm.podeGerenciarObra && (
                            <button onClick={e => { e.stopPropagation(); removerItemPL(item.id); }} style={{ background: "none", border: "none", color: "#dc2626", cursor: "pointer", fontSize: 11, fontFamily: "inherit" }}>Remover</button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <PrestadoresPLView itens={itensPL} contasPagar={contasDaObra} isMobile={isMobile} fmtBRL={fmtBRL} />
        )}

        {perm.podeGerenciarObra && itensPL.length > 0 && visaoPL === "conta" && (
          <button style={{ ...C.btn, width: "100%" }} onClick={novoItemPL}>+ Adicionar item</button>
        )}
      </div>
    );
  }

  // ── Documento pronto: leitura e impressão ────────────────────
  if (view === "verContrato" && contratoAberto) {
    const prest = (contratoAberto.prestadorId === ID_PRESTADOR_ESCRITORIO
      ? prestadorDoEscritorio(data.escritorio, contratoAberto.assinanteId)
      : prestadores.find(p => p.id === contratoAberto.prestadorId)) || null;
    const obraDoContrato = obras.find(o => o.id === contratoAberto.obraId) || obraSelecionada;
    return (
      <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "16px", marginBottom: 20 }}>
        <div data-vk-noprint="1" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
          <button onClick={() => { setContratoAberto(null); setView("contratosDaObra"); }} style={{ ...C.btnGhost, fontSize: 12 }}>← Voltar</button>
          <div style={{ flex: 1 }} />
          {perm.podeGerenciarObra && (
            <button style={C.btnSec} onClick={() => { setContratoSalvoEm(0); setContratoGerando(contratoAberto); setContratoAberto(null); setView("gerarContrato"); }}>Editar dados</button>
          )}
          {(() => {
            const ac = aceiteDoContrato(contratoAberto.id);
            if (ac) return (
              <span style={{ fontSize: 12, color: "#111827", border: `1.5px solid ${AZUL_VK}`, borderRadius: 20, padding: "6px 12px" }}>
                Aceite de {textoUtf8Recuperado(ac.por)} em {new Date(ac.em).toLocaleDateString("pt-BR")}
              </span>
            );
            return perm.isCliente ? (
              <button style={C.btnSec} onClick={() => registrarAceite(contratoAberto)}>Dar aceite</button>
            ) : null;
          })()}
          <button style={C.btn} onClick={() => window.print()}>Gerar PDF</button>
        </div>
        <ContratoDocumento contrato={contratoAberto} cliente={cliente} obra={obraDoContrato} prestador={prest} />
      </div>
    );
  }

  // ── Gerador ──────────────────────────────────────────────────
  if (view === "gerarContrato" && contratoGerando && obraSelecionada) {
    const g = contratoGerando;
    const modelo = contratoModelo(g.modelo);
    const doEscritorio = prestadorDoEscritorio(data.escritorio);
    const prest = (g.prestadorId === ID_PRESTADOR_ESCRITORIO ? doEscritorio : prestadores.find(p => p.id === g.prestadorId)) || null;
    const tipoP = tipoProfissional(g.tipoProfissional);
    const prestadoresDisponiveis = prestadoresDoTipo(prestadores, g.tipoProfissional, data.escritorio);
    const faltaEscritorio = prest && prest.escritorio ? faltaNoEscritorio(data.escritorio) : [];
    const total = valorContrato(g);
    const modo = modalidadeContrato(g);
    const pz = prazoContrato(g);
    const escopo = escopoContrato(g);
    const gerenciamento = g.modelo === "gerenciamentoObra";
    // Máquina não tem "valor do item": tem preço por hora, por viagem ou por
    // metro, vezes a quantidade. O quadro abaixo troca de colunas por isso.
    const porUnidade = g.modelo === "servicoEquipamento";
    // saldo pago item a item: muda o bloco de valor (coluna de previsão) e as
    // datas estimadas que vão para contas a pagar
    const porItem = modalidadeContrato(g) === "entradaFinal" && (g.entradaEscopo || "contrato") === "item";
    // O objeto só é reescrito automaticamente enquanto estiver no texto padrão.
    const objetoEditado = String(g.objeto || "").trim() !== objetoPadrao(g.tipoProfissional, escopo);
    const setG = (campo, valor) => setContratoGerando({ ...g, [campo]: valor });
    const setLista = (campo, idx, chave, valor) => setContratoGerando({ ...g, [campo]: (g[campo] || []).map((x, i) => i === idx ? { ...x, [chave]: valor } : x) });
    const addLinha = (campo, vazio) => setContratoGerando({ ...g, [campo]: [...(g[campo] || []), vazio] });
    const delLinha = (campo, idx) => setContratoGerando({ ...g, [campo]: (g[campo] || []).filter((_, i) => i !== idx) });
    const setOpcao = (id, ligada) => setContratoGerando({ ...g, opcoes: { ...(g.opcoes || opcoesPadrao(g.modelo)), [id]: ligada } });
    const ligada = (id) => opcaoAtiva(g, id);
    // Salvar grava e continua na tela; o contrato fica registrado na obra e
    // pode ser reaberto depois. Devolve o contrato salvo, ou null se faltou dado.
    const salvar = () => {
      if (!g.tipoProfissional) { dialogo.alertar({ titulo: "Escolha o tipo de profissional", mensagem: "O contrato começa pelo tipo de profissional — é ele que define o regime e o objeto.", tipo: "aviso" }); return null; }
      if (!g.prestadorId && !g.nomeContratado?.trim()) { dialogo.alertar({ titulo: "Escolha o prestador", mensagem: "Selecione um prestador cadastrado, cadastre um novo ou digite o nome do contratado.", tipo: "aviso" }); return null; }
      const novo0 = { ...g, nomeContratado: prest ? prest.nome : g.nomeContratado, valor: total,
        // número sequencial atribuído na primeira gravação e mantido depois
        // a sequência é a mesma dos lançamentos do escritório: sem eles, o
        // número repetia um que já está no extrato
        numeroContrato: g.numeroContrato || proximoNumeroContrato(data.obras || [], data.lancamentos || []),
        geradoEm: g.geradoEm || new Date().toISOString(), atualizadoEm: new Date().toISOString() };
      const existe = contratos.some(c => c.id === novo0.id);
      // Contrato antigo não tem "criado por" — não dá para inventar quem
      // gerou antes disso existir. O que dá é registrar a partir daqui: na
      // primeira vez que ele for salvo de novo, ganha o carimbo de quem
      // salvou, e a criação continua em branco, que é a verdade.
      const agoraCtr = new Date().toISOString();
      const novo = { ...novo0, salvoPor: quemSou(), salvoEm: agoraCtr,
        ...(existe ? {} : { criadoPor: novo0.criadoPor || quemSou(), criadoEm: novo0.criadoEm || agoraCtr }) };
      const listaContratos = existe ? contratos.map(c => c.id === novo.id ? novo : c) : [...contratos, novo];
      // salvar o contrato alimenta as contas a pagar da obra na mesma gravação
      const contasAtualizadas = sincronizarContasDoContrato(contasDaObra, { ...novo, obraId: obraSelecionada.id });
      save({
        ...data,
        obras: mesclarPorCliente(data.obras, cliente.id,
          contratosNasObras(obras, listaContratos, cliente.id, obraSelecionada.id)
            .map(o => o.id === obraSelecionada.id ? { ...o, contasPagar: contasAtualizadas } : o)),
        contratos: (data.contratos || []).filter(c => c.clienteId !== cliente.id),
      });
      setContratoGerando(novo);
      setContratoSalvoEm(Date.now());
      setTimeout(() => setContratoSalvoEm(0), 4000);
      return novo;
    };
    const gerarPDF = () => {
      const novo = salvar();
      if (!novo) return;
      setContratoAberto(novo); setImprimirAoAbrir(true); setView("verContrato");
    };
    const jaSalvo = contratos.some(c => c.id === g.id);
    // Cadastro rápido de prestador, sem sair do gerador — os campos são os
    // que o preâmbulo do contrato usa.
    const salvarNovoPrestador = () => {
      const np = novoPrestador;
      if (!np.nome?.trim()) { dialogo.alertar({ titulo: "Informe o nome do prestador", tipo: "aviso" }); return; }
      const registro = { ...np, id: uid(), ativo: true, criadoEm: new Date().toISOString() };
      save({ ...data, fornecedores: [...prestadores, registro] });
      setContratoGerando({ ...g, prestadorId: registro.id, nomeContratado: registro.nome });
      setNovoPrestador(null);
    };
    const bloco = { border: "1px solid rgba(38,36,33,0.14)", borderRadius: 12, padding: 12, marginBottom: 12 };
    const tituloBloco = { fontSize: 12, fontWeight: 600, color: "#111827", marginBottom: 8 };
    const grade = (cols) => ({ display: "grid", gridTemplateColumns: isMobile ? "1fr" : cols, gap: 12 });

    return (
      <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "16px", marginBottom: 20 }}>
        <button onClick={() => { setContratoGerando(null); setNovoPrestador(null); setView("contratosDaObra"); }} style={{ ...C.btnGhost, marginBottom: 16, fontSize: 12 }}>← Voltar</button>
        <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", marginBottom: 2 }}>Gerar contrato</div>
        <div style={{ fontSize: 12, color: "#4b5563", marginBottom: 16 }}>{obraSelecionada.nome} · contratante: {cliente.nome}</div>

        {/* 1 — quem é o profissional. O formulário abaixo é o mesmo para todos. */}
        <div style={{ marginBottom: 12 }}>
          <label style={C.label}>1. Tipo de profissional</label>
          <Selecao style={{ ...C.input, cursor: "pointer" }} value={g.tipoProfissional || ""} onChange={e => {
            const t = tipoProfissional(e.target.value);
            if (!t) { setG("tipoProfissional", ""); return; }
            // Trocar o tipo reescreve o objeto padrão e o regime, mas preserva
            // o que já foi digitado à mão.
            // O escopo que era só o padrão do tipo anterior (não escolhido à
            // mão) acompanha o tipo novo — senão Empreiteiro → Terraplanagem
            // ficava em mão de obra, e Terraplanagem → Pintor em equipamento.
            const tipoAnterior = tipoProfissional(g.tipoProfissional);
            const novoEscopo = tipoAnterior && escopoContrato(g) !== escopoDoTipo(tipoAnterior.id) ? escopoContrato(g) : escopoDoTipo(t.id);
            const base = contratoVazio(null, cliente.id, obraSelecionada.id, t.id, novoEscopo);
            const compat = prestadoresDoTipo(prestadores, t.id, data.escritorio).some(p => p.id === g.prestadorId);
            setContratoGerando({ ...base, id: g.id, objeto: objetoEditado ? g.objeto : base.objeto,
              enderecoObra: g.enderecoObra, status: g.status,
              itens: g.itens, escopo: g.escopo, valor: g.valor, exclusoes: g.exclusoes,
              prazoQtd: g.prazoQtd, prazoUnidade: g.prazoUnidade, dataInicio: g.dataInicio, dataAssinatura: g.dataAssinatura,
              prestadorId: compat ? g.prestadorId : "", nomeContratado: compat ? g.nomeContratado : "" });
          }}>
            <option value="">— escolher o tipo de profissional —</option>
            {TIPOS_PROFISSIONAL.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </Selecao>
          <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 5 }}>São os mesmos prestadores de serviço do catálogo de insumos. O tipo já sugere o regime do contrato e o objeto.</div>
        </div>

        {/* A etapa do contrato vai para cada parcela — é o que põe o serviço
            no custo por etapa. Contrato de obra civil atravessa a obra
            inteira, e aí o certo é deixar em branco: inventar uma etapa
            seria pior que não ter. */}
        <div style={{ marginBottom: 12 }}>
          <label style={C.label}>Etapa da obra (opcional)</label>
          <SelectBusca style={C.input} value={g.etapa || ""}
            onChange={(v) => setG("etapa", v)}
            placeholder="Procurar etapa…"
            opcoes={typeof opcoesDeEtapaDoLancamento === "function"
              ? opcoesDeEtapaDoLancamento(null, "— várias etapas (obra civil, empreitada geral) —")
              : [{ valor: "", rotulo: "— várias etapas (obra civil, empreitada geral) —" }].concat(
              (typeof ETAPAS_OBRA !== "undefined" ? ETAPAS_OBRA : []).map(e => ({ valor: e.id, rotulo: e.nome })))} />
          <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 5 }}>
            Contrato de uma etapa só — o portão, a pintura, a impermeabilização — leva a etapa para as parcelas.
          </div>
        </div>

        <div style={{ ...grade("1fr 1fr"), marginBottom: 12 }}>
          <div>
            <label style={C.label}>2. Prestador (contratado)</label>
            <div style={{ display: "flex", gap: 8 }}>
              <Selecao style={{ ...C.input, cursor: "pointer", flex: 1 }} value={g.prestadorId} disabled={!tipoP} onChange={e => setG("prestadorId", e.target.value)}
                criarRotulo="prestador"
                aoCriar={(termo) => setNovoPrestador({ nome: termo || "", tipo: "PJ", categoria: (tipoP && tipoP.categorias[0]) || "Outro", cnpjCpf: "", cep: "", logradouro: "", numero: "", bairro: "", cidade: "", estado: "SP", representanteNome: "", representanteCpf: "", telefone: "", email: "" })}>
                <option value="">{!tipoP ? "— escolha o tipo primeiro —" : prestadoresDisponiveis.length ? "— escolher um prestador cadastrado —" : `— nenhum ${tipoP.nome.toLowerCase()} cadastrado —`}</option>
                {prestadoresDisponiveis.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </Selecao>
              <button type="button" disabled={!tipoP} style={{ ...C.btnSec, whiteSpace: "nowrap", opacity: tipoP ? 1 : 0.5 }}
                onClick={() => setNovoPrestador({ nome: "", tipo: "PJ", categoria: (tipoP && tipoP.categorias[0]) || "Outro", cnpjCpf: "", cep: "", logradouro: "", numero: "", bairro: "", cidade: "", estado: "SP", representanteNome: "", representanteCpf: "", telefone: "", email: "" })}>
                ＋ Novo
              </button>
            </div>
            {tipoP && tipoP.categorias.length > 0 && prestadoresDisponiveis.length === 0 && (
              <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 5 }}>Nenhum prestador cadastrado como {tipoP.categorias[0]}. Use ＋ Novo para cadastrar.</div>
            )}
          </div>
          <div style={{ display: gerenciamento ? "none" : undefined }}>
            <label style={C.label}>3. O que o contrato inclui</label>
            <Selecao style={{ ...C.input, cursor: "pointer" }} value={escopo} onChange={e => {
              const base = contratoVazio(null, cliente.id, obraSelecionada.id, g.tipoProfissional, e.target.value);
              setContratoGerando({ ...base, id: g.id, prestadorId: g.prestadorId, nomeContratado: g.nomeContratado,
                objeto: objetoEditado ? g.objeto : base.objeto,
                enderecoObra: g.enderecoObra, status: g.status, itens: g.itens, escopo: g.escopo,
                valor: g.valor, exclusoes: g.exclusoes, prazoQtd: g.prazoQtd, prazoUnidade: g.prazoUnidade,
                dataInicio: g.dataInicio, dataAssinatura: g.dataAssinatura });
            }}>
              {ESCOPOS_FORNECIMENTO.map(e2 => <option key={e2.id} value={e2.id}>{e2.nome}</option>)}
            </Selecao>
            <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 5 }}>{modelo.resumo}</div>
          </div>
        </div>

        {novoPrestador && (
          <div style={{ ...bloco, background: "#fafafa" }}>
            <div style={tituloBloco}>Novo prestador de serviço</div>
            <div style={{ ...grade("2fr 1fr 1.2fr"), marginBottom: 12 }}>
              <div><label style={C.label}>Nome / razão social *</label><input style={C.input} value={novoPrestador.nome} onChange={e => setNovoPrestador({ ...novoPrestador, nome: e.target.value })} /></div>
              <div>
                <label style={C.label}>Pessoa</label>
                <Selecao style={{ ...C.input, cursor: "pointer" }} value={novoPrestador.tipo} onChange={e => setNovoPrestador({ ...novoPrestador, tipo: e.target.value })}>
                  <option value="PJ">Jurídica</option><option value="PF">Física</option>
                </Selecao>
              </div>
              <div><label style={C.label}>{novoPrestador.tipo === "PF" ? "CPF" : "CNPJ"}</label><input style={C.input} value={novoPrestador.cnpjCpf} onChange={e => setNovoPrestador({ ...novoPrestador, cnpjCpf: e.target.value })} /></div>
              <div>
                <label style={C.label}>Categoria</label>
                <Selecao style={{ ...C.input, cursor: "pointer" }} value={novoPrestador.categoria} onChange={e => setNovoPrestador({ ...novoPrestador, categoria: e.target.value })}>
                  {CATEGORIAS_PRESTADOR.map(c2 => <option key={c2} value={c2}>{c2}</option>)}
                </Selecao>
              </div>
              <div><label style={C.label}>Telefone</label><input style={C.input} value={novoPrestador.telefone} onChange={e => setNovoPrestador({ ...novoPrestador, telefone: e.target.value })} /></div>
              <div><label style={C.label}>E-mail</label><input style={C.input} value={novoPrestador.email} onChange={e => setNovoPrestador({ ...novoPrestador, email: e.target.value })} /></div>
            </div>
            <div style={{ ...grade("1fr 2fr 0.8fr"), marginBottom: 12 }}>
              <div><label style={C.label}>CEP</label><input style={C.input} value={novoPrestador.cep} onChange={e => { setNovoPrestador({ ...novoPrestador, cep: e.target.value }); buscarCepPrestador(e.target.value); }} placeholder="00000-000" /></div>
              <div><label style={C.label}>Logradouro</label><input style={C.input} value={novoPrestador.logradouro} onChange={e => setNovoPrestador({ ...novoPrestador, logradouro: e.target.value })} /></div>
              <div><label style={C.label}>Número</label><input style={C.input} value={novoPrestador.numero} onChange={e => setNovoPrestador({ ...novoPrestador, numero: e.target.value })} /></div>
              <div><label style={C.label}>Bairro</label><input style={C.input} value={novoPrestador.bairro} onChange={e => setNovoPrestador({ ...novoPrestador, bairro: e.target.value })} /></div>
              <div><label style={C.label}>Cidade</label><input style={C.input} value={novoPrestador.cidade} onChange={e => setNovoPrestador({ ...novoPrestador, cidade: e.target.value })} /></div>
              <div><label style={C.label}>UF</label><input style={C.input} maxLength={2} value={novoPrestador.estado} onChange={e => setNovoPrestador({ ...novoPrestador, estado: e.target.value.toUpperCase().slice(0, 2) })} /></div>
            </div>
            {novoPrestador.tipo === "PJ" && (
              <div style={{ ...grade("2fr 1fr"), marginBottom: 12 }}>
                <div><label style={C.label}>Representante legal</label><input style={C.input} value={novoPrestador.representanteNome} onChange={e => setNovoPrestador({ ...novoPrestador, representanteNome: e.target.value })} placeholder="quem assina pela empresa" /></div>
                <div><label style={C.label}>CPF do representante</label><input style={C.input} value={novoPrestador.representanteCpf} onChange={e => setNovoPrestador({ ...novoPrestador, representanteCpf: e.target.value })} /></div>
              </div>
            )}
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button type="button" style={C.btnSec} onClick={() => setNovoPrestador(null)}>Cancelar</button>
              <button type="button" style={C.btn} onClick={salvarNovoPrestador}>Salvar prestador</button>
            </div>
          </div>
        )}

        {prest && prest.escritorio && (
          <div style={{ fontSize: 12.5, color: "#4b5563", background: "#fafafa", border: "1px solid rgba(38,36,33,0.14)", borderRadius: 10, padding: "10px 12px", marginBottom: 12 }}>
            {faltaEscritorio.length > 0 ? (
              <span>Os dados do contratado vêm do cadastro do escritório. Falta preencher: <strong style={{ color: "#111827" }}>{faltaEscritorio.join(" · ")}</strong>.</span>
            ) : (
              <span>Os dados do contratado vêm do cadastro do escritório.</span>
            )}
            {!formEscritorio && (
              <button type="button" onClick={abrirFormEscritorio}
                style={{ marginLeft: 8, background: "none", border: "none", padding: 0, color: AZUL_VK, fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}>
                {faltaEscritorio.length > 0 ? "Completar aqui" : "Editar aqui"}
              </button>
            )}
            {formEscritorio && (
              <div style={{ marginTop: 10 }}>
                <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "2fr 1fr", gap: 10 }}>
                  <div><label style={C.label}>Razão social</label>
                    <input style={C.input} value={formEscritorio.nome} onChange={e => setFormEscritorio({ ...formEscritorio, nome: e.target.value })} /></div>
                  <div><label style={C.label}>CNPJ</label>
                    <input style={C.input} value={formEscritorio.cnpj} onChange={e => setFormEscritorio({ ...formEscritorio, cnpj: e.target.value })} placeholder="00.000.000/0000-00" /></div>
                </div>
                <div style={{ marginTop: 8 }}><label style={C.label}>Endereço (com número)</label>
                  <input style={C.input} value={formEscritorio.endereco} onChange={e => setFormEscritorio({ ...formEscritorio, endereco: e.target.value })} placeholder="Rua, nº, bairro" /></div>
                <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "2fr 1fr 1fr", gap: 10, marginTop: 8 }}>
                  <div><label style={C.label}>Cidade</label>
                    <input style={C.input} value={formEscritorio.cidade} onChange={e => setFormEscritorio({ ...formEscritorio, cidade: e.target.value })} /></div>
                  <div><label style={C.label}>UF</label>
                    <input style={C.input} value={formEscritorio.estado} onChange={e => setFormEscritorio({ ...formEscritorio, estado: e.target.value.toUpperCase().slice(0, 2) })} /></div>
                  <div><label style={C.label}>CEP</label>
                    <input style={C.input} value={formEscritorio.cep} onChange={e => setFormEscritorio({ ...formEscritorio, cep: e.target.value })} /></div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "2fr 1fr 1fr", gap: 10, marginTop: 8 }}>
                  <div><label style={C.label}>Responsável técnico</label>
                    <input style={C.input} value={formEscritorio.respNome} onChange={e => setFormEscritorio({ ...formEscritorio, respNome: e.target.value })} /></div>
                  <div><label style={C.label}>CPF</label>
                    <input style={C.input} value={formEscritorio.respCpf} onChange={e => setFormEscritorio({ ...formEscritorio, respCpf: e.target.value })} /></div>
                  <div><label style={C.label}>CAU</label>
                    <input style={C.input} value={formEscritorio.respCau} onChange={e => setFormEscritorio({ ...formEscritorio, respCau: e.target.value })} /></div>
                </div>
                <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 10 }}>
                  <button type="button" style={C.btnSec} onClick={() => setFormEscritorio(null)}>Cancelar</button>
                  <button type="button" style={C.btn} onClick={salvarFormEscritorio}>Salvar no cadastro</button>
                </div>
              </div>
            )}
          </div>
        )}
        {tipoP && !prest && !novoPrestador && (
          <div style={{ fontSize: 12.5, color: "#4b5563", background: "#fafafa", border: "1px solid rgba(38,36,33,0.14)", borderRadius: 10, padding: "10px 12px", marginBottom: 12 }}>
            Sem prestador escolhido o contrato sai sem CNPJ, endereço e representante do contratado.
            <div style={{ marginTop: 6 }}>
              <label style={C.label}>Nome do contratado (provisório)</label>
              <input style={C.input} value={g.nomeContratado || ""} onChange={e => setG("nomeContratado", e.target.value)} placeholder="Nome da empresa ou pessoa" />
            </div>
          </div>
        )}

        {/* Objeto, local e prazo */}
        <div style={{ ...grade("1fr 1fr"), marginBottom: 12 }}>
          <div style={{ gridColumn: isMobile ? "auto" : "1 / -1" }}>
            <label style={C.label}>Objeto do contrato</label>
            <input style={C.input} value={g.objeto || ""} onChange={e => setG("objeto", e.target.value)} placeholder={objetoPadrao(g.tipoProfissional, escopo) || modelo.subtitulo} />
            <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 5 }}>
              {objetoEditado
                ? <>Texto editado à mão — não é mais reescrito quando você troca o tipo. <button type="button" onClick={() => setG("objeto", objetoPadrao(g.tipoProfissional, escopo))} style={{ background: "none", border: "none", padding: 0, color: AZUL_VK, cursor: "pointer", fontFamily: "inherit", fontSize: 11.5 }}>Voltar ao padrão</button></>
                : "Escrito a partir do tipo de profissional e do que o contrato inclui. Pode ser editado."}
            </div>
          </div>
          <div style={{ gridColumn: isMobile ? "auto" : "1 / -1" }}>
            <label style={C.label}>Endereço da obra</label>
            <input style={C.input} value={g.enderecoObra || ""} onChange={e => setG("enderecoObra", e.target.value)} placeholder={enderecoDaObra(obraSelecionada, cliente) || "em branco, usa o endereço do cadastro"} />
            <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 5 }}>Em branco, o contrato usa o endereço do cadastro da obra — ou o do cliente, quando a obra está marcada como "Endereço do cliente".</div>
          </div>
          <div>
            <label style={C.label}>Prazo de execução</label>
            <div style={{ display: "flex", gap: 8 }}>
              <CampoCtrNum tipo="inteiro" valor={pz.qtd} onChange={v => setContratoGerando({ ...g, prazoQtd: v, prazoDias: "", prazoMeses: "" })} style={{ ...C.input, flex: 1 }} placeholder="quantidade" />
              <Selecao style={{ ...C.input, cursor: "pointer", flex: 1 }} value={pz.unidade} onChange={e => setContratoGerando({ ...g, prazoUnidade: e.target.value, prazoDias: "", prazoMeses: "" })}>
                <option value="">— dias ou meses —</option>
                <option value="dias">Dias corridos</option>
                <option value="meses">Meses</option>
              </Selecao>
            </div>
          </div>
          <div><label style={C.label}>Início previsto</label><input style={C.input} type="date" value={g.dataInicio || ""} onChange={e => setG("dataInicio", e.target.value)} /></div>
          <div>
            <label style={C.label}>Data de assinatura</label>
            <input style={C.input} type="date" value={g.dataAssinatura || ""} onChange={e => setG("dataAssinatura", e.target.value)} />
            <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 5 }}>Vem com a data de hoje; é a data que fecha o contrato, acima das assinaturas.</div>
          </div>
          <div><label style={C.label}>Status</label><Selecao style={{ ...C.input, cursor: "pointer" }} value={g.status} onChange={e => setG("status", e.target.value)}>{Object.entries(statusContrato).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Selecao></div>
        </div>

        {gerenciamento && (
          <div style={bloco}>
            <div style={tituloBloco}>Gerenciamento de obra</div>
            <div style={{ fontSize: 11.5, color: "#6b7280", marginBottom: 10 }}>
              O texto do contrato é o modelo do escritório. Aqui você preenche só o que muda.
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={C.label}>Referência da obra</label>
              <textarea style={{ ...C.input, resize: "vertical" }} rows={2} value={g.referenciaObra || ""} onChange={e => setG("referenciaObra", e.target.value)}
                placeholder="ex.: Reforma comercial com aproximadamente 435,86 metros quadrados entre áreas de ampliação e existente" />
              <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 5 }}>Entra na cláusula 2, seguida do endereço da obra.</div>
            </div>
            <div style={{ ...grade("1fr 1fr"), marginBottom: 12 }}>
              <div>
                <label style={C.label}>Locadora de equipamentos preferida</label>
                <input style={C.input} value={g.locadoraEquipamentos || ""} onChange={e => setG("locadoraEquipamentos", e.target.value)} placeholder="em branco, a cláusula não cita nenhuma" />
              </div>
              <div><label style={C.label}>Interrupção que rescinde (dias)</label><CampoCtrNum tipo="inteiro" valor={g.diasInterrupcao} onChange={v => setG("diasInterrupcao", v)} style={C.input} placeholder="90" /></div>
            </div>
            <div style={grade("1fr 1fr 1fr")}>
              <div><label style={C.label}>Multa por inadimplência (%)</label><CampoCtrNum tipo="pct" valor={g.multaInadimplenciaPct} onChange={v => setG("multaInadimplenciaPct", v)} style={C.input} placeholder="0,00%" /></div>
              <div><label style={C.label}>Juros ao mês (%)</label><CampoCtrNum tipo="pct" valor={g.jurosMesPct} onChange={v => setG("jurosMesPct", v)} style={C.input} placeholder="0,00%" /></div>
              <div><label style={C.label}>Honorários advocatícios (%)</label><CampoCtrNum tipo="pct" valor={g.honorariosPct} onChange={v => setG("honorariosPct", v)} style={C.input} placeholder="0,00%" /></div>
            </div>
          </div>
        )}

        {/* Serviço com equipamento: o que o contrato precisa saber antes de
            escrever a medição — quem assina o boletim e como se conta a hora. */}
        {porUnidade && (
          <div style={bloco}>
            <div style={tituloBloco}>Serviço com equipamento e operador</div>
            <div style={{ fontSize: 11.5, color: "#4b5563", marginBottom: 10 }}>
              A medição é o que sustenta este contrato: sem alguém na obra para assinar o boletim do dia, não há como conferir hora, viagem nem metro.
            </div>
            <div style={{ ...grade("1fr 150px 150px"), marginBottom: 10 }}>
              <div>
                <label style={C.label}>Responsável pela obra (assina os boletins)</label>
                <input style={C.input} value={g.responsavelObra || ""} onChange={e => setG("responsavelObra", e.target.value)} placeholder="Nome de quem acompanha e confere as horas" />
              </div>
              <div>
                <label style={C.label}>Hora parada (%)</label>
                <CampoCtrNum tipo="pct" valor={g.horaParadaPct} onChange={v => setG("horaParadaPct", v)} style={C.input} placeholder="50%" />
              </div>
              <div>
                <label style={C.label}>Troca em caso de quebra (horas)</label>
                <CampoCtrNum tipo="inteiro" valor={g.substituicaoHoras} onChange={v => setG("substituicaoHoras", v)} style={C.input} placeholder="24" />
              </div>
            </div>
            <div style={{ ...grade("150px 150px 1fr"), marginBottom: 10 }}>
              <div>
                <label style={C.label}>Jornada — início</label>
                <input style={C.input} type="time" value={g.jornadaInicio || ""} onChange={e => setG("jornadaInicio", e.target.value)} />
              </div>
              <div>
                <label style={C.label}>Jornada — fim</label>
                <input style={C.input} type="time" value={g.jornadaFim || ""} onChange={e => setG("jornadaFim", e.target.value)} />
              </div>
              <div>
                <label style={C.label}>Mobilização (prancha)</label>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12.5, color: "#111827", whiteSpace: "nowrap" }}>
                    <input type="checkbox" checked={g.mobilizacaoInclusa !== false} onChange={e => setG("mobilizacaoInclusa", e.target.checked)} />
                    inclusa no preço
                  </label>
                  {g.mobilizacaoInclusa === false && (
                    <CampoCtrNum tipo="moeda" valor={g.mobilizacaoValor} onChange={v => setG("mobilizacaoValor", v)} style={C.input} placeholder="0,00 por viagem" />
                  )}
                </div>
              </div>
            </div>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5, color: "#111827" }}>
              <input type="checkbox" checked={!!g.chuvaPaga} onChange={e => setG("chuvaPaga", e.target.checked)} />
              Parada por chuva é paga como hora parada
            </label>
          </div>
        )}

        {/* Valor: itens discriminados ou valor único — vale o que for preenchido.
            No gerenciamento o valor é um só: os itens não aparecem. */}
        <div style={bloco}>
          <div style={tituloBloco}>{porUnidade ? "Equipamentos, unidades e preços" : "Valor do contrato"}</div>
          <div style={{ ...grade("240px 1fr"), marginBottom: 10 }}>
            {porUnidade ? (
              <div style={{ fontSize: 11.5, color: "#4b5563" }}>
                Preencha o preço unitário e a quantidade estimada de cada equipamento. O total é a soma das linhas e vai para o contrato
                como <strong style={{ color: "#111827" }}>valor estimado</strong> — o que se paga é o que for medido.
              </div>
            ) : (
              <div>
                <label style={C.label}>Valor total (R$)</label>
                <CampoCtrNum tipo="moeda" valor={g.valor} onChange={v => setG("valor", v)} style={C.input} placeholder="0,00" disabled={(g.itens || []).some(i => Number(i.valor) > 0)} />
                <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 5 }}>Discrimine itens abaixo se quiser; havendo itens, o total é a soma deles.</div>
              </div>
            )}
            <div style={{ display: "flex", alignItems: "center", justifyContent: isMobile ? "flex-start" : "flex-end", fontSize: 14, fontWeight: 700, color: "#111827" }}>
              {porUnidade ? "Total estimado: " : "Total: "}{fmtMoedaCtr(total)}
            </div>
          </div>
          {!porUnidade && !gerenciamento && porItem && (g.itens || []).some(i => Number(i.valor) > 0) && (
            <div style={{ fontSize: 11.5, color: "#4b5563", marginBottom: 6 }}>
              Por item, duas datas: o <strong style={{ color: "#111827" }}>início</strong> (quando o item é liberado para produção, quando vence a entrada dele) e a
              <strong style={{ color: "#111827" }}> previsão</strong> de conclusão (quando vence o saldo). Ambas entram em contas a pagar marcadas como estimadas.
            </div>
          )}
          {porUnidade && (g.itens || []).map((it, idx) => {
            const uni = unidadeEquip(it.unidade);
            return (
              <div key={idx} style={{ border: "1px solid rgba(38,36,33,0.12)", borderRadius: 10, padding: "10px 12px", marginBottom: 8 }}>
                <div style={{ ...grade("1fr 170px 150px auto"), marginBottom: 8 }}>
                  <div>
                    <label style={C.label}>Equipamento / serviço</label>
                    <input style={C.input} value={it.descricao || ""} onChange={e => setLista("itens", idx, "descricao", e.target.value)}
                      placeholder={uni.ehBroca ? "Perfuração de broca" : "Mini escavadeira, pá carregadeira, caminhão…"} />
                  </div>
                  <div>
                    <label style={C.label}>Unidade</label>
                    <Selecao style={C.input} value={it.unidade || "hora"} onChange={e => setLista("itens", idx, "unidade", e.target.value)}>
                      {UNIDADES_EQUIP.map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}
                    </Selecao>
                  </div>
                  <div>
                    <label style={C.label}>Valor por {uni.abrev} (R$)</label>
                    <CampoCtrNum tipo="moeda" valor={it.valorUnitario} onChange={v => setLista("itens", idx, "valorUnitario", v)} style={C.input} placeholder="0,00" />
                  </div>
                  <button type="button" onClick={() => delLinha("itens", idx)} style={{ ...C.btnGhost, color: "#dc2626", height: 36, alignSelf: "end" }}>×</button>
                </div>
                <div style={grade(uni.ehBroca ? "150px 150px 150px 1fr" : "170px 170px 1fr")}>
                  {uni.ehBroca && (
                    <div>
                      <label style={C.label}>Diâmetro</label>
                      <input style={C.input} value={it.diametro || ""} onChange={e => setLista("itens", idx, "diametro", e.target.value)} placeholder="25 cm" />
                    </div>
                  )}
                  <div>
                    <label style={C.label}>{uni.ehBroca ? "Metros (total)" : `Quantidade estimada (${uni.abrev})`}</label>
                    <CampoCtrNum tipo="inteiro" valor={it.quantidade} onChange={v => setLista("itens", idx, "quantidade", v)} style={C.input} placeholder="0" />
                  </div>
                  {uni.ehBroca && (
                    <div>
                      <label style={C.label}>Quantidade de furos</label>
                      <CampoCtrNum tipo="inteiro" valor={it.furos} onChange={v => setLista("itens", idx, "furos", v)} style={C.input} placeholder="0" />
                    </div>
                  )}
                  {uni.temMinimo && (
                    <div>
                      <label style={C.label}>Mínimo por acionamento (horas)</label>
                      <CampoCtrNum tipo="inteiro" valor={it.minimo} onChange={v => setLista("itens", idx, "minimo", v)} style={C.input} placeholder="6" />
                    </div>
                  )}
                  <div style={{ display: "flex", alignItems: "end", justifyContent: isMobile ? "flex-start" : "flex-end", fontSize: 13, fontWeight: 700, color: "#111827", paddingBottom: 8 }}>
                    {fmtMoedaCtr(valorItemEquip(it))}
                  </div>
                </div>
              </div>
            );
          })}
          {porUnidade && (
            <button type="button" style={C.btnSec} onClick={() => addLinha("itens", itemEquipVazio("hora"))}>＋ Adicionar equipamento</button>
          )}

          {!porUnidade && !gerenciamento && porItem && !isMobile && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 160px 140px 140px auto", gap: 8, marginBottom: 4 }}>
              <span style={C.label}>Item</span><span style={C.label}>Valor</span>
              <span style={C.label}>Início</span><span style={C.label}>Previsão de conclusão</span><span />
            </div>
          )}
          {!porUnidade && !gerenciamento && (g.itens || []).map((it, idx) => (
            <div key={idx} style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : (porItem ? "1fr 160px 140px 140px auto" : "1fr 160px auto"), gap: 8, alignItems: "start", marginBottom: 8 }}>
              <textarea style={{ ...C.input, resize: "vertical" }} rows={2} value={it.descricao} onChange={e => setLista("itens", idx, "descricao", e.target.value)} placeholder="Descrição do item (opcional)" />
              <CampoCtrNum tipo="moeda" valor={it.valor} onChange={v => setLista("itens", idx, "valor", v)} style={C.input} placeholder="0,00" />
              {porItem && (
                <input style={C.input} type="date" title="Início do item — vence a entrada dele" value={it.inicio || ""} onChange={e => setLista("itens", idx, "inicio", e.target.value)} />
              )}
              {porItem && (
                <input style={C.input} type="date" title="Previsão de conclusão do item — vence o saldo" value={it.previsao || ""} onChange={e => setLista("itens", idx, "previsao", e.target.value)} />
              )}
              <button type="button" onClick={() => delLinha("itens", idx)} style={{ ...C.btnGhost, color: "#dc2626", height: 36 }}>×</button>
            </div>
          ))}
          {!porUnidade && !gerenciamento && <button type="button" style={C.btnSec} onClick={() => addLinha("itens", { descricao: "", valor: "", inicio: "", previsao: "" })}>＋ Adicionar item</button>}
        </div>

        {/* Modalidade de pagamento — igual para todo contrato de prestação de
            serviço, gestão de obra inclusive */}
        <div style={bloco}>
          <div style={tituloBloco}>Modalidade de pagamento</div>
          {/* Equipamento é sempre pago por medição (o texto do contrato e as
              contas seguem isso): os outros modos não teriam efeito. */}
          {porUnidade && (
            <div style={{ fontSize: 12.5, color: "#4b5563", marginBottom: 10 }}>
              Contrato de equipamento é pago <b>por medição</b> — o período e o prazo de pagamento ficam na medição, abaixo.
            </div>
          )}
          {!porUnidade && (
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 8, marginBottom: 10 }}>
            {MODALIDADES_PAGAMENTO.map(mp => (
              <label key={mp.id} style={{ display: "flex", gap: 8, alignItems: "start", border: `1.5px solid ${modo === mp.id ? AZUL_VK : "rgba(38,36,33,0.14)"}`, borderRadius: 10, padding: "9px 11px", cursor: "pointer", background: "#fff" }}>
                <input type="radio" name="ctr-modalidade" checked={modo === mp.id} onChange={() => setG("modalidade", mp.id)} style={{ marginTop: 2, cursor: "pointer" }} />
                <span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{mp.nome}</span>
                  <span style={{ display: "block", fontSize: 11.5, color: "#4b5563", marginTop: 2 }}>{mp.resumo}</span>
                </span>
              </label>
            ))}
          </div>
          )}
          <div style={grade("1fr 1fr 1fr")}>
            {(modo === "entradaParcelas" || modo === "entradaFinal") && (
              <div><label style={C.label}>Entrada (%)</label><CampoCtrNum tipo="pct" valor={g.entradaPct} onChange={v => setG("entradaPct", v)} style={C.input} placeholder="0,00%" /></div>
            )}
            {modo === "entradaFinal" && (
              <div>
                <label style={C.label}>Saldo pago</label>
                <Selecao style={{ ...C.input, cursor: "pointer" }} value={g.entradaEscopo || "contrato"} onChange={e => setG("entradaEscopo", e.target.value)}>
                  <option value="contrato">Na conclusão do contrato todo</option>
                  <option value="item">Na conclusão de cada item</option>
                </Selecao>
              </div>
            )}
            {(modo === "parcelado" || modo === "entradaParcelas") && (
              <>
                <div><label style={C.label}>Nº de parcelas</label><CampoCtrNum tipo="inteiro" valor={g.parcelas} onChange={v => setG("parcelas", v)} style={C.input} placeholder="0" /></div>
                <div>
                  <label style={C.label}>Periodicidade</label>
                  <Selecao style={{ ...C.input, cursor: "pointer" }} value={g.periodicidade || "quinzenais"} onChange={e => setG("periodicidade", e.target.value)}>
                    {PERIODICIDADES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </Selecao>
                </div>
                {pagaEmDiaDaSemana(g.periodicidade || "quinzenais") && (
                  <div>
                    <label style={C.label}>Dia do pagamento</label>
                    <Selecao style={{ ...C.input, cursor: "pointer" }} value={diaSemanaPgto(g)} onChange={e => setG("diaSemana", Number(e.target.value))}>
                      {DIAS_SEMANA_PGTO.map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}
                    </Selecao>
                    <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 5 }}>
                      {(g.periodicidade || "quinzenais") === "quinzenais"
                        ? `${diaSemanaPlural(g).replace(/^./, c => c.toUpperCase())} alternadas — uma sim, outra não.`
                        : `Toda ${diaSemanaPlural(g).replace(/s-feiras$/, "-feira")}.`}
                    </div>
                  </div>
                )}
              </>
            )}
            <div>
              <label style={C.label}>Condição de pagamento</label>
              <Selecao style={{ ...C.input, cursor: "pointer" }} value={g.meioPagamento || "pixOuTransferencia"} onChange={e => setG("meioPagamento", e.target.value)}>
                {MEIOS_PAGAMENTO.map(mp => <option key={mp.id} value={mp.id}>{mp.nome}</option>)}
              </Selecao>
            </div>
            {modo === "medicao" && (
              <>
                <div>
                  <label style={C.label}>Medição</label>
                  <Selecao style={{ ...C.input, cursor: "pointer" }} value={g.medicaoPeriodicidade || "mensal"} onChange={e => setG("medicaoPeriodicidade", e.target.value)}>
                    <option value="semanal">Semanal</option><option value="quinzenal">Quinzenal</option><option value="mensal">Mensal</option>
                  </Selecao>
                </div>
                <div><label style={C.label}>Pagar em até (dias)</label><CampoCtrNum tipo="inteiro" valor={g.medicaoPrazoDias} onChange={v => setG("medicaoPrazoDias", v)} style={C.input} placeholder="0" /></div>
              </>
            )}
          </div>
          {(modo === "parcelado" || modo === "entradaParcelas") && pagaEmDiaDaSemana(g.periodicidade || "quinzenais") && (
            <label style={{ display: "flex", gap: 8, alignItems: "start", marginTop: 12, cursor: "pointer" }}>
              <input type="checkbox" checked={(g.ajusteFeriado || "anteciparDiaUtil") !== "nenhum"} style={{ marginTop: 3, cursor: "pointer" }}
                onChange={e => setG("ajusteFeriado", e.target.checked ? "anteciparDiaUtil" : "nenhum")} />
              <span>
                <span style={{ fontSize: 12.5, color: "#111827", fontWeight: 600 }}>Antecipar quando cair em feriado</span>
                <span style={{ display: "block", fontSize: 11.5, color: "#4b5563", marginTop: 2 }}>
                  Sexta-feira de feriado paga na quinta. Vale para os feriados nacionais; a cadência das demais parcelas não muda.
                </span>
              </span>
            </label>
          )}
          {(modo === "parcelado" || modo === "entradaParcelas") && (
            <div style={{ ...grade("1fr 1fr"), marginTop: 12 }}>
              <div>
                <label style={C.label}>Primeiro vencimento</label>
                <input style={C.input} type="date" value={g.primeiroVencimento || ""} onChange={e => setG("primeiroVencimento", e.target.value)} />
                <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 5 }}>
                  Em branco, a 1ª parcela conta do início/assinatura{g.periodicidade === "mensais" && Number(g.diaVencimento) > 0 ? `, no dia ${String(Math.floor(Number(g.diaVencimento))).padStart(2, "0")}` : ""}. Preencha para registrar contrato que já começou a ser pago — as parcelas anteriores entram em contas a pagar e você marca as pagas por lá.
                </div>
              </div>
              {gerenciamento && (
                <div>
                  <label style={C.label}>Vencimento todo dia</label>
                  <CampoCtrNum tipo="inteiro" valor={g.diaVencimento} onChange={v => setG("diaVencimento", v)} style={C.input} placeholder="05" />
                  <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 5 }}>Usado quando não há primeiro vencimento informado.</div>
                </div>
              )}
            </div>
          )}
          {modo === "entradaFinal" && (
            <div style={{ ...grade("1fr 1fr"), marginTop: 12 }}>
              <div>
                <label style={C.label}>{porItem ? "Previsão de conclusão (padrão dos itens)" : "Previsão de conclusão"}</label>
                <input style={C.input} type="date" value={g.previsaoConclusao || ""} onChange={e => setG("previsaoConclusao", e.target.value)} />
                <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 5 }}>
                  Data estimada do saldo{porItem ? ", usada nos itens sem previsão própria" : ""}. Em branco, vale o fim do prazo de execução. Em contas a pagar a parcela aparece marcada como <strong style={{ color: "#111827" }}>estimada</strong>.
                </div>
              </div>
            </div>
          )}
          {modo === "entradaFinal" && (g.entradaEscopo || "contrato") === "item" && !(g.itens || []).some(i => Number(i.valor) > 0) && (
            <div style={{ fontSize: 12, color: "#4b5563", marginTop: 8 }}>Pagamento item a item precisa de itens com valor — sem eles, o contrato sai como entrada + saldo no final.</div>
          )}
        </div>

        {/* Cláusulas opcionais */}
        {!gerenciamento && <div style={bloco}>
          <div style={tituloBloco}>Cláusulas do contrato</div>
          <div style={{ fontSize: 11.5, color: "#4b5563", marginBottom: 10 }}>Marque o que entra neste contrato. O texto e a numeração se ajustam sozinhos.</div>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 10 }}>
            {CONTRATO_OPCOES.map(op => (
              <div key={op.id} style={{ border: "1px solid rgba(38,36,33,0.10)", borderRadius: 10, padding: "9px 11px", background: ligada(op.id) ? "#fff" : "#fafafa" }}>
                <label style={{ display: "flex", gap: 8, alignItems: "start", cursor: "pointer" }}>
                  <input type="checkbox" checked={ligada(op.id)} onChange={e => setOpcao(op.id, e.target.checked)} style={{ marginTop: 3, cursor: "pointer" }} />
                  <span>
                    <span style={{ fontSize: 12.5, color: "#111827", fontWeight: 600 }}>{op.label}</span>
                    {op.ajuda && <span style={{ display: "block", fontSize: 11, color: "#4b5563", marginTop: 2 }}>{op.ajuda}</span>}
                  </span>
                </label>
                {ligada(op.id) && op.especifica && (
                  (especificando[op.id] || String(g[op.especifica.k] || "").trim())
                    ? (
                      <textarea
                        style={{ ...C.input, resize: "vertical", marginTop: 8, fontSize: 12.5 }}
                        rows={2}
                        value={g[op.especifica.k] || ""}
                        onChange={e => setG(op.especifica.k, e.target.value)}
                        placeholder={op.especifica.placeholder}
                        autoFocus={!!especificando[op.id]}
                      />
                    ) : (
                      <button type="button" onClick={() => setEspecificando({ ...especificando, [op.id]: true })}
                        style={{ background: "none", border: "none", padding: "6px 0 0 24px", margin: 0, color: AZUL_VK, cursor: "pointer", fontFamily: "inherit", fontSize: 11.5 }}>
                        Especificar
                      </button>
                    )
                )}
                {ligada(op.id) && op.campos && (
                  <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                    {op.campos.map(cp => (
                      <div key={cp.k} style={{ flex: "1 1 120px" }}>
                        <label style={C.label}>{cp.l}</label>
                        {cp.tipo === "select" ? (
                          <Selecao style={{ ...C.input, cursor: "pointer" }} value={g[cp.k] || cp.opcoes[0][0]} onChange={e => setG(cp.k, e.target.value)}>
                            {cp.opcoes.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                          </Selecao>
                        ) : (
                          <CampoCtrNum tipo={cp.tipo} valor={g[cp.k]} onChange={v => setG(cp.k, v)} style={C.input} placeholder={cp.tipo === "pct" ? "0,00%" : "0"} />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>}

        <div style={{ marginBottom: 12, display: gerenciamento ? "none" : undefined }}>
          <label style={C.label}>Exclusões do objeto (o que não entra)</label>
          <textarea style={{ ...C.input, resize: "vertical" }} rows={2} value={g.exclusoes || ""} onChange={e => setG("exclusoes", e.target.value)} placeholder="ex.: o lixamento do concreto e a montagem hidráulica da piscina" />
          <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 5 }}>Comece em minúscula para o contrato abrir com "Não integram o objeto deste contrato:". Começando em maiúscula, o seu texto entra como está.</div>
        </div>

        {!gerenciamento && <div style={bloco}>
          <div style={tituloBloco}>ANEXO I — descritivo dos serviços (opcional)</div>
          {(g.escopo || []).map((e2, idx) => (
            <div key={idx} style={{ border: "1px solid #eee", borderRadius: 8, padding: 10, marginBottom: 8, background: "#fafafa" }}>
              <div style={{ display: "flex", gap: 8, alignItems: "end", marginBottom: 6 }}>
                <div style={{ flex: 1 }}><label style={C.label}>Título do bloco</label><input style={C.input} value={e2.titulo} onChange={ev => setLista("escopo", idx, "titulo", ev.target.value)} placeholder="ex.: Preparação do contrapiso" /></div>
                <button type="button" onClick={() => delLinha("escopo", idx)} style={{ ...C.btnGhost, color: "#dc2626", height: 36 }}>×</button>
              </div>
              <textarea style={{ ...C.input, resize: "vertical" }} rows={4} value={e2.texto} onChange={ev => setLista("escopo", idx, "texto", ev.target.value)} placeholder="Descrição do que será executado. Cada linha vira um parágrafo." />
            </div>
          ))}
          <button type="button" style={C.btnSec} onClick={() => addLinha("escopo", { titulo: "", texto: "" })}>＋ Adicionar bloco do descritivo</button>
        </div>}

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 8 }}>
          <button style={C.btn} onClick={salvar}>Salvar</button>
          <button style={C.btnSec} onClick={gerarPDF}>Gerar PDF</button>
          {jaSalvo && <button style={C.btnSec} onClick={() => { const n = salvar(); if (n) { setContratoAberto(n); setView("verContrato"); } }}>Ver contrato</button>}
          <button style={C.btnGhost} onClick={() => { setContratoGerando(null); setNovoPrestador(null); setView("contratosDaObra"); }}>Voltar</button>
          {contratoSalvoEm > 0 && <span style={{ fontSize: 12.5, color: "#111827", fontWeight: 600 }}>✓ Salvo</span>}
        </div>

        <details style={{ marginTop: 18 }}>
          <summary style={{ cursor: "pointer", fontSize: 12, color: "#4b5563" }}>Prévia do contrato</summary>
          <div style={{ marginTop: 12, border: "1px solid #eee", borderRadius: 10, padding: 12, maxHeight: 420, overflowY: "auto" }}>
            <ContratoDocumento contrato={g} cliente={cliente} obra={obraSelecionada} prestador={prest} />
          </div>
        </details>
      </div>
    );
  }

  // ── Contas a pagar da obra ───────────────────────────────────
  // A janela de editar conta: a mesma nas Contas a pagar e na Base de dados
  // (editar pela base não troca de tela).
  const janelaDaConta = () => (
      <>
        {perm.podeEditar && formConta && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,0.35)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: isMobile ? 8 : 16 }}>
          <div data-vk-ui="1" data-vk-form-conta="1" onClick={e => e.stopPropagation()}
            style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: isMobile ? 14 : 18, background: "#fff", width: "100%", maxWidth: 820,
              maxHeight: "90vh", overflowY: "auto", boxShadow: "0 20px 60px -20px rgba(17,24,39,0.45)" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", marginBottom: 12 }}>{contasDaObra.some(c => c.id === formConta.id) ? "Editar conta" : "Nova conta"}</div>
            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "2fr 1fr 1fr", gap: 12, marginBottom: 12 }}>
              <div><label style={C.label}>Descrição *</label><input style={C.input} value={formConta.descricao} onChange={e => setFormConta({ ...formConta, descricao: e.target.value })} placeholder="ex.: caçamba de entulho" /></div>
              {/* O valor é o que o fornecedor cobrou; mexer nele refaz o
                  unitário, para os três números continuarem dizendo a
                  mesma coisa. */}
              <div><label style={C.label}>Valor (R$)</label><CampoCtrNum tipo="moeda" valor={formConta.valor}
                onChange={v => setFormConta(conciliarValorDaConta(formConta, "valor", v))} style={C.input} placeholder="0,00" /></div>
              <div><label style={C.label}>Vencimento</label><input style={C.input} type="date" value={formConta.vencimento || ""} onChange={e => setFormConta({ ...formConta, vencimento: e.target.value })} /></div>
              <div>
                <label style={C.label}>Conta</label>
                <Selecao style={{ ...C.input, cursor: "pointer" }} value={formConta.contaId} onChange={e => setFormConta(typeof trocarContaComPadrao === "function"
                  ? trocarContaComPadrao(formConta, e.target.value) : { ...formConta, contaId: e.target.value })}>
                  {GRUPOS_PL.filter(g => g.id !== "receitas").map(g => (
                    <optgroup key={g.id} label={g.titulo}>
                      {PLANO_CONTAS.filter(c => c.grupo === g.id && (typeof contaValeNoTipo === "function" ? contaValeNoTipo(c) : !c.inativa) && !(typeof contaSoTotaliza === "function" && contaSoTotaliza(c))).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                    </optgroup>
                  ))}
                </Selecao>
              </div>
              <div>
                <label style={C.label}>Fornecedor</label>
                <Selecao style={{ ...C.input, cursor: "pointer" }} value={formConta.prestadorId || ""} onChange={e => setFormConta({ ...formConta, prestadorId: e.target.value, favorecido: (prestadores.find(p => p.id === e.target.value) || {}).nome || "" })}
                  disabled={!!(prestRapido && prestRapido.destino === "conta")} criarRotulo="fornecedor" aoCriar={(termo) => abrirPrestRapido("conta", termo)}>
                  <option value="">{!formConta.prestadorId && String(formConta.favorecido || "").trim() ? `${formConta.favorecido} (fora do cadastro)` : "— sem fornecedor —"}</option>
                  {prestadores.filter(p => p.ativo !== false).map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </Selecao>
                {blocoPrestRapido("conta")}
              </div>
              <div><label style={C.label}>Observação</label><input style={C.input} value={formConta.observacao || ""} onChange={e => setFormConta({ ...formConta, observacao: e.target.value })} /></div>
            </div>

            {/* ── O que foi comprado ──
                Quantidade e preço são o que o custo por etapa e o preço do
                catálogo leem. Consumiu menos do que o cotado? Muda a
                quantidade aqui: o valor se refaz, e a conta a pagar passa a
                dizer o que você vai pagar de verdade. */}
            <div style={{ borderTop: "1px solid rgba(38,36,33,0.1)", paddingTop: 12, marginBottom: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#111827", marginBottom: 10 }}>O que foi comprado</div>
              <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "2fr 1fr 1fr 1fr 1.4fr", gap: 12, alignItems: "end" }}>
                <div style={{ minWidth: 0 }}>
                  <label style={C.label}>Item do catálogo</label>
                  {/* Não achou o item? O mesmo campo cadastra no catálogo, no padrão
                      dele, e já usa — sem sair da conta. */}
                  {typeof CampoItemDoCatalogo === "function" ? (
                    <CampoItemDoCatalogo codigo={formConta.insumoCodigo || ""} descricao={formConta.descricao || ""}
                      unidade={formConta.unidade || ""} insumos={data.materiais || []}
                      aoCadastrar={(campos) => typeof cadastrarInsumoNoCatalogo === "function"
                        ? cadastrarInsumoNoCatalogo(data, save, campos) : null}
                      aoLimpar={() => setFormConta(f => ({ ...f, insumoCodigo: "" }))}
                      aoEscolher={(ins) => setFormConta(f => lancamentoComInsumo(f, ins))} />
                  ) : (
                  <SelectBusca style={C.input} value={formConta.insumoCodigo || ""}
                    onChange={(v) => {
                      const ins = (data.materiais || []).find(x => x && (x.codigo === v || x.id === v)) || null;
                      setFormConta(f => (ins ? lancamentoComInsumo(f, ins) : { ...f, insumoCodigo: v }));
                    }}
                    placeholder="Procurar no catálogo…"
                    opcoes={[{ valor: "", rotulo: "— sem item do catálogo —" }].concat(
                      (data.materiais || []).filter(i => i && i.ativo !== false)
                        .map(i => ({ valor: i.codigo || i.id, rotulo: i.nome, grupo: i.grupo || "",
                          extra: (i.aliases || []).join(" ") })))} />
                  )}
                </div>
                <div style={{ minWidth: 0 }}>
                  <label style={C.label}>Quantidade</label>
                  <CampoNumeroBR estilo={C.input} valor={formConta.quantidade} casas={0} maxCasas={4} placeholder="0"
                    aoMudar={v => setFormConta(conciliarValorDaConta(formConta, "quantidade", v))} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <label style={C.label}>Unidade</label>
                  <CampoUnidadeDoItem valor={formConta.unidade || ""} estilo={C.input}
                    unidades={typeof unidadesDoCatalogo === "function" ? unidadesDoCatalogo(insumosDoCatalogo(data)) : []}
                    insumo={formConta.insumoCodigo ? insumosDoCatalogo(data).find(m => m && m.codigo === formConta.insumoCodigo) : null}
                    aoMudar={v => setFormConta({ ...formConta, unidade: v })} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <label style={C.label}>Preço unitário</label>
                  <CampoCtrNum tipo="moeda" style={C.input} valor={formConta.unitario}
                    onChange={v => setFormConta(conciliarValorDaConta(formConta, "unitario", v))} placeholder="0,00" />
                </div>
                {(() => {
                  // Insumo por pavimento (tijolo, laje): os pavimentos vêm no
                  // topo da lista e o campo avisa até alguém escolher.
                  const insEtapa = formConta.insumoCodigo ? (data.materiais || []).find(m => m && m.codigo === formConta.insumoCodigo) : null;
                  const pedePav = typeof faltaPavimento === "function" && faltaPavimento(insEtapa, formConta.etapa);
                  return (
                    <div style={{ minWidth: 0 }}>
                      <label style={{ ...C.label, color: pedePav ? "#b45309" : C.label.color }}>{pedePav ? "Etapa — escolha o pavimento" : "Etapa"}</label>
                      <SelectBusca style={pedePav ? { ...C.input, borderColor: "#f59e0b" } : C.input} value={formConta.etapa || ""}
                        onChange={(v) => setFormConta(f => ({ ...f, etapa: v }))}
                        placeholder={pedePav ? "Térreo, Pav 1 ou Pav 2…" : "Procurar etapa…"}
                        opcoes={typeof opcoesDeEtapaDoLancamento === "function"
                          ? opcoesDeEtapaDoLancamento(insEtapa, "— sem etapa —")
                          : [{ valor: "", rotulo: "— sem etapa —" }].concat(
                            (typeof ETAPAS_OBRA !== "undefined" ? ETAPAS_OBRA : []).map(e => ({ valor: e.id, rotulo: e.nome || e.id })))} />
                    </div>
                  );
                })()}
              </div>
              {numeroDeCampo(formConta.quantidade) > 0 && numeroDeCampo(formConta.unitario) > 0 && (
                <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 8 }}>
                  {qtdBR(numeroDeCampo(formConta.quantidade))} {formConta.unidade || "un"} × {fmtMoedaCtr(numeroDeCampo(formConta.unitario))}
                  {" = "}<b style={{ color: "#111827" }}>{fmtMoedaCtr(numeroDeCampo(formConta.valor))}</b>
                </div>
              )}
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button style={C.btnSec} onClick={() => setFormConta(null)}>Cancelar</button>
              <button style={C.btn} onClick={salvarContaAvulsa}>Salvar conta</button>
            </div>
          </div>
          </div>
        )}
      </>
  );
  if (view === "contasPagar" && obraSelecionada) {
    const nomePrestador = (id) => (prestadores.find(p => p.id === id) || {}).nome || "";
    const nomeConta = (id) => (PLANO_CONTAS.find(c => c.id === id) || {}).nome || "—";
    const nomeContrato = (id) => {
      const ct = contratos.find(c => c.id === id);
      if (!ct) return "Contrato removido";
      return `${ct.numeroContrato ? `Contrato ${ct.numeroContrato} · ` : ""}${servicoDoContrato(ct)} · ${ct.nomeContratado || "Contratado"}`;
    };
    // o que o empreendimento tem a RECEBER das vendas mora em Vendas, não aqui
    const contasDoPagar = contasDaObra.filter(c => c && !c.vendaId);
    const t = totaisContas(contasDoPagar, hojeIso);
    // o mês escolhido no gráfico entra antes dos demais filtros
    const doMes = mesSelecionado
      ? contasDoPagar.filter(c => String(c.vencimento || "").slice(0, 7) === mesSelecionado)
      : contasDoPagar;
    const nomeEtapa = (id) => (((typeof ETAPAS_OBRA !== "undefined" ? ETAPAS_OBRA : []).find(x => x.id === id) || {}).nome || "");
    const lista = buscarContas(filtrarContas(doMes, filtroContas, hojeIso),
      { texto: buscaContas, papel: papelContas, contaId: contaFiltro, etapa: etapaFiltro },
      { nomePrestador, nomeConta, nomeEtapa });
    const procurando = !!(buscaContas.trim() || papelContas !== "todos" || contaFiltro || etapaFiltro);
    const contasUsadas = [...new Set(contasDoPagar.map(c => c.contaId).filter(Boolean))]
      .map(id => ({ valor: id, rotulo: nomeConta(id) })).sort((a, b) => a.rotulo.localeCompare(b.rotulo));
    const etapasUsadas = [...new Set(contasDoPagar.map(c => c.etapa).filter(Boolean))]
      .map(id => ({ valor: id, rotulo: nomeEtapa(id) || id })).sort((a, b) => a.rotulo.localeCompare(b.rotulo));
    const grupos = agruparContas(lista, visaoContas, { hoje: hojeIso, nomePrestador, nomeContrato });
    // Os anéis somam a obra INTEIRA, não a lista filtrada: "pago de total"
    // precisa dos dois lados, e o filtro padrão esconde justamente as pagas —
    // todo anel sairia em 0%. Os quadros do topo e o mês do gráfico mandam na
    // lista de baixo; o anel é o retrato do contrato/fornecedor por inteiro.
    const gruposCheios = visaoUsaAnel(visaoContas)
      ? agruparContas(contasDoPagar, visaoContas, { hoje: hojeIso, nomePrestador, nomeContrato })
      : grupos;
    const mesAtual = hojeIso.slice(0, 7);
    const abertoPadrao = (g) => (visaoContas === "mes" ? g.chave >= mesAtual : true);
    // Procurando, os grupos abrem: achar e não mostrar seria achar à toa.
    const fechado = (g) => (procurando ? false : (gruposFechados[`${visaoContas}:${g.chave}`] ?? !abertoPadrao(g)));
    const alternarGrupo = (g) => setGruposFechados({ ...gruposFechados, [`${visaoContas}:${g.chave}`]: !fechado(g) });

    // Os quadros do topo são o filtro da lista: clicar em "A pagar" mostra só
    // o que está em aberto; clicar de novo volta para todas.
    const tile = (rot, valor, sub, filtro) => {
      const ativo = filtroContas === filtro;
      return (
        <button type="button" onClick={() => setFiltroContas(ativo && filtro !== "todas" ? "todas" : filtro)}
          style={{ border: `1.5px solid ${ativo ? AZUL_VK : "rgba(38,36,33,0.14)"}`, borderRadius: 14, padding: "12px 14px",
            background: "#fff", cursor: "pointer", fontFamily: "inherit", textAlign: "left", width: "100%" }}>
          <div style={{ fontSize: 11.5, color: ativo ? AZUL_VK : "#4b5563", marginBottom: 4, fontWeight: ativo ? 700 : 400 }}>{rot}</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: ativo ? AZUL_VK : "#111827" }}>{fmtMoedaCtr(valor)}</div>
          {sub ? <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 3 }}>{sub}</div> : null}
        </button>
      );
    };
    const chip = (ativo, texto, onClick) => (
      <button key={texto} type="button" onClick={onClick}
        style={{ border: `1.5px solid ${ativo ? AZUL_VK : "rgba(38,36,33,0.16)"}`, background: "#fff",
          color: ativo ? AZUL_VK : "#4b5563", borderRadius: 20, padding: "6px 14px", fontSize: 12.5,
          fontWeight: ativo ? 700 : 500, cursor: "pointer", fontFamily: "inherit" }}>
        {texto}
      </button>
    );
    // grade das colunas — a mesma no cabeçalho e nas linhas
    const COLS = isMobile ? "1fr" : "1fr 104px 96px 116px 150px";
    const umaLinha = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
    // A linha de um pedido de loja: o total na frente, os itens dentro. Serve
    // solta (visao por fornecedor, onde o cabeçalho já é a loja) e recuada,
    // debaixo do nome da loja.
    // Os papéis da nota são da compra, não de um item: aparecem uma vez, na
    // linha da nota — antes só apareciam abrindo o detalhe de um item
    // solto, e a nota agrupada parecia não ter papel nenhum.
    // O "＋ papel": primeiro diz o que é, depois escolhe o arquivo. Sem isto
    // a nota fiscal que chega depois do pagamento entrava como um segundo
    // "Comprovante", e a folha da loja não a reconhecia como nota.
    const novoPapel = (chave, aoArquivo) => {
      if (papelOcupado === chave) return <span style={{ marginLeft: 10, fontSize: 11, color: "#6b7280" }}>enviando…</span>;
      if (tipoPapelDe !== chave) return (
        <button type="button" data-vk-novo-papel="1" disabled={!!papelOcupado}
          onClick={e => { e.stopPropagation(); setTipoPapelDe(chave); }}
          style={{ marginLeft: 10, background: "none", border: "none", padding: 0, fontSize: 11, color: AZUL_VK,
            cursor: papelOcupado ? "default" : "pointer", fontFamily: "inherit" }}>＋ papel</button>
      );
      return (
        <span data-vk-mantem-mes="1" onClick={e => e.stopPropagation()}
          style={{ marginLeft: 10, display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap", fontSize: 11 }}>
          <span style={{ color: "#6b7280" }}>o papel é</span>
          {[["nota", "nota fiscal"], ["comprovante", "comprovante"], ["boleto", "boleto"], ["entrega", "entrega conferida"]].map(([t, r]) => (
            <label key={t} data-vk-tipo-papel={t}
              style={{ color: AZUL_VK, cursor: "pointer", border: "1px solid rgba(4,116,244,0.35)", borderRadius: 999,
                padding: isMobile ? "6px 10px" : "1px 8px", background: "#fff" }}>
              {r}
              <input type="file" accept="application/pdf,image/*" style={{ display: "none" }}
                onChange={e => { const f = e.target.files && e.target.files[0]; e.target.value = ""; setTipoPapelDe(""); if (f) aoArquivo(f, t); }} />
            </label>
          ))}
          <button type="button" title="Cancelar" onClick={() => setTipoPapelDe("")}
            style={{ background: "none", border: "none", padding: "0 4px", color: "#9ca3af", cursor: "pointer", fontSize: 14, fontFamily: "inherit" }}>×</button>
        </span>
      );
    };
    const papeisDoPedido = (L) => {
      const vistos = new Set(), lista = [];
      for (const c of (L && L.contas) || []) {
        for (const a of anexosDaTransacao(c)) {
          const k = (a && (a.public_id || a.url)) || "";
          if (!k || vistos.has(k)) continue;
          vistos.add(k); lista.push(a);
        }
      }
      return lista;
    };
    const linhaDoPedido = (L, recuado, semNomeDaLoja) => {

                            const abertaP = !!contasAbertas[L.chave];
                            const stP = rotuloSituacaoConta({ vencimento: L.vencimento, pago: L.pago }, hojeIso);
                            const nomeEtapa = (id) => {
                              const e = (typeof ETAPAS_OBRA !== "undefined" ? ETAPAS_OBRA : []).find(x => x.id === id);
                              return e ? e.nome : "";
                            };
                            return (
                              <div key={L.chave} style={{ borderTop: "1px solid rgba(38,36,33,0.06)", background: "#fff" }}>
                                <div style={{ display: "grid", gridTemplateColumns: COLS, gap: 10, alignItems: "center", padding: "9px 40px 9px 11px", position: "relative" }}>
                                  {perm.podeEditar && (
                                    <div data-vk-mantem-mes="1" data-vk-menu-canto="1" onClick={e => e.stopPropagation()} style={{ position: "absolute", top: 3, right: 4 }}>
                                      <MenuDeAcoes semBorda toque={isMobile} title="Mais ações do pedido" itens={[
                                        L.pagos ? { rotulo: "Editar — desfaça o pagamento antes", desativado: true }
                                          : { rotulo: "Editar", onClick: () => abrirEditarPedido(L) },
                                        { rotulo: "Excluir", destrutivo: true, onClick: () => apagarPedidoDeContas(L) },
                                      ]} />
                                    </div>
                                  )}
                                  <div data-vk-mantem-mes="1" style={{ minWidth: 0, cursor: "pointer", paddingLeft: recuado ? 18 : 0 }}
                                    title={abertaP ? "Fechar itens" : "Ver os itens"}
                                    onClick={() => setContasAbertas({ ...contasAbertas, [L.chave]: !abertaP })}>
                                    <div style={{ fontSize: 13, color: "#111827", fontWeight: 600, ...umaLinha }}>
                                      <span style={{ color: "#6b7280", fontWeight: 400, marginRight: 4 }}>{abertaP ? "▾" : "▸"}</span>
                                      {rotuloDoPedido(L).trim()}
                                    </div>
                                    <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 2, ...umaLinha }}>
                                      {[(recuado || semNomeDaLoja) ? "" : L.favorecido, L.contas.length === 1 ? "1 item" : `${L.contas.length} itens`,
                                        (() => {
                                          // A conta contábil vale para o pedido inteiro: dita uma vez aqui,
                                          // sai de todas as linhas de item lá embaixo.
                                          const cs = contasDoPedidoDeConta(L.contas);
                                          if (!cs.length) return "";
                                          if (cs.length === 1) return "conta " + nomeConta(cs[0]);
                                          return "contas " + cs.map(nomeConta).filter(Boolean).join(" e ");
                                        })(),
                                        L.numeroNota && !pedidoEhNotaPaga(L) ? "NF " + L.numeroNota : "",
                                        L.parcial ? "parcialmente pago" : ""].filter(Boolean).join(" · ")}
                                      {(() => {
                                        const n = papeisDoPedido(L).length;
                                        if (!n) return " · sem papel";
                                        return <>{" · "}<span style={{ color: "#047857" }}>{typeof IconePapel === "function" ? <IconePapel estilo={{ marginRight: 3 }} /> : null}{n === 1 ? "1 papel" : n + " papéis"}</span></>;
                                      })()}
                                      {entregaConferida(L.contas) && (
                                        <span data-vk-entregue="1" style={{ color: "#15803d", fontWeight: 600 }}> · ✓ entregue</span>
                                      )}
                                    </div>
                                  </div>
                                  <div style={{ fontSize: 12.5, color: "#111827" }}>
                                    {L.vencimento ? new Date(L.vencimento + "T12:00:00").toLocaleDateString("pt-BR") : "a definir"}
                                  </div>
                                  <div style={{ fontSize: 12, color: stP.forte ? "#111827" : "#4b5563", fontWeight: stP.forte ? 700 : 500 }}>{stP.label}</div>
                                  <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", textAlign: isMobile ? "left" : "right" }}>
                                    {fmtMoedaCtr(L.pago ? L.valorPago : L.valor)}
                                  </div>
                                  {perm.podeEditar ? (
                                    <div data-vk-mantem-mes="1" onClick={e => e.stopPropagation()} style={{ display: "flex", gap: 6, justifyContent: isMobile ? "flex-start" : "flex-end" }}>
                                      {(L.contas || []).some(x => x && x.parcelaCartao && x.parcelaCartao.grupo)
                                        ? <span title="Fica paga quando a fatura do cartão é fechada no Fechamento do escritório" style={{ fontSize: 11.5, color: "#6b7280", whiteSpace: "nowrap" }}>pela fatura</span>
                                        : <button onClick={() => alternarPagamentoPedido(L)} style={isMobile ? C.btnLinhaToque : C.btnLinha}>
                                        {L.pago ? "Desfazer" : "Pagar"}
                                      </button>}
                                    </div>
                                  ) : <div />}
                                </div>
                                {abertaP && (
                                  <div style={{ padding: recuado ? "0 11px 10px 50px" : "0 11px 10px 32px", background: "#fcfcfd" }}>
                                    {/* O que muda de item para item: quanto, de que unidade, a que
                                        preço e quanto deu. Sem cabeçalho, uma coluna de números soltos
                                        é adivinhação — então o cabeçalho vem junto. A etapa fica
                                        embaixo do nome, que é onde ela não disputa espaço com o
                                        número. */}
                                    {(() => {
                                      // A última coluna é a ação: é no item que se corrige
                                      // quantidade e preço quando a obra consumiu menos
                                      // do que o pedido dizia.
                                      const podeMexer = perm.podeEditar;
                                      const GRADE = isMobile
                                        ? "minmax(0,1fr) 96px"
                                        : (podeMexer ? "minmax(0,1fr) 58px 92px 88px 104px 64px" : "minmax(0,1fr) 58px 92px 88px 104px");
                                      // Item pago nao se edita: o dinheiro ja saiu, e reescreve-lo
                                      // seria reescrever o extrato.
                                      const botaoEditar = (ic, naLinha) => (!podeMexer || ic.pago) ? null : (
                                        <button type="button" onClick={() => abrirEdicaoDaConta(ic)}
                                          title="Corrigir quantidade, pre\u00e7o ou valor deste item"
                                          style={{ background: "none", border: "none", cursor: "pointer",
                                            color: AZUL_VK, fontFamily: "inherit",
                                            fontSize: naLinha ? 11.5 : 12.5, textAlign: naLinha ? "right" : "left",
                                            /* no celular o dedo precisa de alvo: o link ganha uma faixa de 44px */
                                            padding: naLinha ? 0 : "12px 10px 12px 0", minHeight: naLinha ? "auto" : 44 }}>
                                          editar
                                        </button>
                                      );
                                      const numero = { textAlign: "right", fontVariantNumeric: "tabular-nums" };
                                      const cabeca = { fontSize: 10.5, color: "#9ca3af", fontWeight: 600,
                                        textTransform: "uppercase", letterSpacing: 0.3 };
                                      return (
                                        <>
                                          {!isMobile && (
                                            <div style={{ display: "grid", gridTemplateColumns: GRADE, gap: 10, padding: "4px 0 2px" }}>
                                              <span style={cabeca}>Item</span>
                                              <span style={{ ...cabeca, ...numero }}>Qtd</span>
                                              <span style={cabeca}>Unidade</span>
                                              <span style={{ ...cabeca, ...numero }}>Unitário</span>
                                              <span style={{ ...cabeca, ...numero }}>Total</span>
                                              {podeMexer && <span style={cabeca} />}
                                            </div>
                                          )}
                                          {L.contas.map(ic => {
                                            const total = ic.pago ? (Number(ic.valorPago) || ic.valor) : ic.valor;
                                            const un = unitarioDaConta(ic);
                                            const qtd = Number(ic.quantidade) || 0;
                                            return (
                                              <div key={ic.id} style={{ display: "grid", gridTemplateColumns: GRADE,
                                                gap: 10, padding: "6px 0", borderTop: "1px solid rgba(38,36,33,0.05)", alignItems: "baseline" }}>
                                                <div style={{ minWidth: 0 }}>
                                                  <div style={{ fontSize: 12, color: "#111827", ...umaLinha }}>{ic.descricao}</div>
                                                  {(nomeEtapa(ic.etapa) || (isMobile && qtd > 0)) && (
                                                    <div style={{ fontSize: 10.5, color: "#9ca3af", marginTop: 1, ...umaLinha }}>
                                                      {[nomeEtapa(ic.etapa),
                                                        isMobile && qtd > 0
                                                          ? `${qtdBR(qtd)} ${ic.unidade || ""}`.trim() + (un != null ? ` × ${valorBR(un)}` : "")
                                                          : ""].filter(Boolean).join(" · ")}
                                                    </div>
                                                  )}
                                                  {isMobile && botaoEditar(ic, false)}
                                                </div>
                                                {!isMobile && <span style={{ fontSize: 12, color: "#4b5563", ...numero }}>
                                                  {qtd > 0 ? qtdBR(qtd) : "—"}</span>}
                                                {!isMobile && <span style={{ fontSize: 12, color: "#4b5563", ...umaLinha }}>
                                                  {ic.unidade || ""}</span>}
                                                {!isMobile && <span style={{ fontSize: 12, color: "#4b5563", ...numero }}>
                                                  {un != null ? valorBR(un) : "—"}</span>}
                                                <span style={{ fontSize: 12, color: "#111827", fontWeight: 600, ...numero }}>
                                                  {fmtMoedaCtr(total)}
                                                </span>
                                                {!isMobile && podeMexer && (botaoEditar(ic, true) || <span />)}
                                              </div>
                                            );
                                          })}
                                        </>
                                      );
                                    })()}
                                    {/* Os itens já vêm com o desconto distribuído: sem esta linha,
                                        a soma de tabela do papel e o total a pagar não batem e
                                        quem paga fica sem saber por quê. */}
                                    {(() => {
                                      const d = descontoDasContas(L.contas, obraAtual.cotacoes || []);
                                      if (!d) return null;
                                      return (
                                        <div data-vk-desconto-pedido="1" style={{ fontSize: 10.5, color: "#6b7280", padding: "6px 0 0",
                                          borderTop: "1px solid rgba(38,36,33,0.05)" }}>
                                          Valor de tabela {fmtMoedaCtr(d.bruto)} · desconto negociado de {fmtMoedaCtr(d.desconto)} ({String(d.pct).replace(".", ",")}%)
                                          {" "}· a pagar {fmtMoedaCtr(d.total)}. O desconto já está distribuído nos itens.
                                        </div>
                                      );
                                    })()}
                                    {(papeisDoPedido(L).length > 0 || perm.podeGerenciarObra || cotacaoDeOrigemDasContas(obraAtual, L.contas)) && (
                                      <div data-vk-mantem-mes="1" style={{ fontSize: 11.5, color: "#4b5563", padding: "8px 0 2px", borderTop: "1px solid rgba(38,36,33,0.05)" }}>
                                        <span style={{ color: "#6b7280" }}>Papéis: </span>
                                        {papeisDoPedido(L).length === 0 && <span style={{ color: "#9ca3af" }}>nenhum ainda </span>}
                                        <LinksDeAnexo transacao={{ anexos: papeisDoPedido(L) }} ocupado={papelOcupado === L.contas[0].id}
                                          aoTrocar={perm.podeGerenciarObra ? (a, f) => mexerNoPapel(L.contas[0], "trocar", a, f) : undefined}
                                          aoTirar={perm.podeGerenciarObra ? (a) => mexerNoPapel(L.contas[0], "tirar", a, null) : undefined} />
                                        {perm.podeGerenciarObra && novoPapel(L.contas[0].id,
                                          (f, tipo) => mexerNoPapel(L.contas[0], "anexar", null, f, L.contas.map(c => c.id), tipo))}
                                        {erroPapel && erroPapel.indexOf(L.contas[0].id + ":") === 0 && (
                                          <div style={{ color: "#b91c1c", fontSize: 11 }}>{erroPapel.slice(L.contas[0].id.length + 1)}</div>
                                        )}
                                        <LinksDaCotacao obra={obraAtual} contas={L.contas} prestadores={prestadores} isMobile={isMobile} />
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
    };


    // ── Gráfico do fluxo mensal (desenho em contas-pagar.jsx) ──
    const fluxo = fluxoMensal(contasDoPagar, hojeIso);
    // O gráfico desenha as faixas do filtro escolhido nos quadros do topo.
    const seriesGrafico = seriesDoFiltro(filtroContas);
    // Clicar na barra filtra a lista por aquele mês; clicar de novo desfaz.
    const irParaMes = (chave) => {
      setMesSelecionado(mesSelecionado === chave ? "" : chave);
      setGruposFechados({ ...gruposFechados, [`mes:${chave}`]: false });
    };

    return (
      <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "16px", marginBottom: 20 }}>
        <button onClick={() => { setFormConta(null); setView("detalheObra"); }} style={{ ...C.btnGhost, marginBottom: 16, fontSize: 12 }}>← Voltar</button>

        <AvisoDoExtrato aviso={avisoExtrato} aoFechar={() => setAvisoExtrato(null)} fmtBRL={fmtMoedaCtr} />

        {avisoPreco && (() => {
          const ap = avisoPreco.aplicados || [], pd = avisoPreco.pendencias || [];
          const alerta = pd.length > 0;
          const cor = alerta ? "#b45309" : AZUL_VK;
          const fundo = alerta ? "rgba(180,83,9,0.06)" : "rgba(4,116,244,0.05)";
          return (
            <div style={{ border: `1px solid ${cor}`, background: fundo, borderRadius: 14,
              padding: "12px 14px", marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: cor }}>
                  {alerta ? "Confira a unidade antes de aceitar o preço" : "Preço do catálogo atualizado"}
                </div>
                <button type="button" onClick={() => setAvisoPreco(null)}
                  style={{ border: "none", background: "transparent", color: cor, cursor: "pointer",
                    fontFamily: "inherit", fontSize: 12.5, padding: 0 }}>Fechar</button>
              </div>
              {ap.length > 0 && (
                <div style={{ fontSize: 12.5, color: "#374151", marginTop: 6 }}>
                  {ap.length === 1 ? "1 insumo passou" : `${ap.length} insumos passaram`} a valer o preço desta compra:
                  {" "}{ap.slice(0, 4).map(a => `${a.nome} ${fmtMoedaCtr(a.precoDepois)}${a.unidade ? "/" + a.unidade : ""}`).join(" · ")}
                  {ap.length > 4 ? ` · e outros ${ap.length - 4}` : ""}.
                </div>
              )}
              {pd.map((x, k) => (
                <div key={k} style={{ fontSize: 12.5, color: "#374151", marginTop: 8, paddingTop: 8,
                  borderTop: k === 0 && ap.length === 0 ? "none" : "1px solid rgba(38,36,33,0.08)" }}>
                  <b>{x.nome}</b>{" "}
                  {x.motivo === "unidade" ? (
                    <>— a loja cobrou <b>{fmtMoedaCtr(x.precoDaCompra)}</b> por <b>{x.unidadeCompra || "?"}</b>,
                      {" "}mas o catálogo guarda o preço por <b>{x.unidadePreco || "?"}</b>.
                      {" "}Unidade diferente não é comparável — o preço <b>não foi alterado</b>.</>
                  ) : (
                    <>— a compra deu <b>{fmtMoedaCtr(x.precoDaCompra)}</b> contra{" "}
                      <b>{x.precoAntes != null ? fmtMoedaCtr(x.precoAntes) : "—"}</b> do catálogo,
                      {" "}mais de três vezes de diferença. O preço <b>não foi alterado</b>.</>
                  )}
                </div>
              ))}
              {pd.length > 0 && (
                <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 8 }}>
                  Em Insumos, a ficha do item mostra a compra e deixa você aceitar ou descartar o preço.
                </div>
              )}
            </div>
          );
        })()}

        {/* Baixa da conta: a data de contabilização é o que define em que mês
            a despesa entra no extrato da obra. */}
        {folhaComprov && (
          <FolhaComprovantes
            folha={folhaDeComprovantes(folhaComprov.contas, folhaComprov.titulo)}
            obraNome={obraSelecionada.nome}
            escritorioNome={(data.escritorio || {}).nome || ""}
            fmtBRL={fmtMoedaCtr}
            aoFechar={() => setFolhaComprov(null)} />
        )}

        {pedidoEditando && typeof PainelPedidoLoja === "function" && (
          <PainelPedidoDaObra cotacao={pedidoEditando.cotacao} pedido={pedidoEditando.pedido}
            insumos={insumosDoCatalogo(data)} isMobile={isMobile} dinheiro={fmtMoedaCtr} editando
            aoMudar={(p) => setPedidoEditando({ ...pedidoEditando, pedido: p })}
            aoAprender={typeof aprenderApelidosNoCatalogo === "function" ? (pares) => aprenderApelidosNoCatalogo(data, save, pares) : undefined}
            aoFechar={() => setPedidoEditando(null)} aoLancar={salvarPedidoEditado} />
        )}

        {editVenc && (
          <div onClick={() => setEditVenc(null)} style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,0.35)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: 16 }}>
            <div data-vk-ui="1" data-vk-editar-vencimento="1" onClick={e => e.stopPropagation()}
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); salvarVencimento(); } if (e.key === "Escape") setEditVenc(null); }}
              style={{ background: "#fff", border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: 18, width: "100%", maxWidth: 380, boxShadow: "0 20px 60px -20px rgba(17,24,39,0.45)" }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Vencimento</div>
              <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 4, marginBottom: 14 }}>{editVenc.titulo}</div>
              <label style={C.label}>Vence em</label>
              <input style={C.input} type="date" autoFocus value={editVenc.vencimento}
                onChange={e => setEditVenc({ ...editVenc, vencimento: e.target.value })} />
              <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 8, lineHeight: 1.5 }}>
                {editVenc.contratoId
                  ? "Só esta parcela muda — as outras do contrato continuam nas datas combinadas. A data nova fica anotada no contrato."
                  : <>{editVenc.itens === 1 ? "O item em aberto passa" : `Os ${editVenc.itens} itens em aberto passam`} a vencer nesta data
                    {editVenc.pagos ? ` — ${editVenc.pagos === 1 ? "o já pago fica" : `os ${editVenc.pagos} já pagos ficam`} como está.` : "."}</>}
              </div>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
                <button onClick={() => setEditVenc(null)} style={C.btnSec}>Cancelar</button>
                <button onClick={salvarVencimento} style={C.btn}>Salvar</button>
              </div>
            </div>
          </div>
        )}

        {formPagamento && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,0.35)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: 16 }}>
            <div data-vk-ui="1" onClick={e => e.stopPropagation()}
              style={{ background: "#fff", border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: 18, width: "100%", maxWidth: 460, maxHeight: "88vh", overflowY: "auto", boxShadow: "0 20px 60px -20px rgba(17,24,39,0.45)" }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>{formPagamento.informar ? "Informar pagamento" : "Registrar pagamento"}</div>
              <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 4, marginBottom: 14 }}>
                {formPagamento.pedido
                  ? `${rotuloDoPedido(formPagamento.pedido).trim()} · ${formPagamento.pedido.favorecido || "Fornecedor"} · ${formPagamento.pedido.contas.length} itens`
                  : tituloConta(formPagamento.conta)}
              </div>
              {formPagamento.conta && temComoPagar(formPagamento.conta) && (
                <div data-vk-pagamento-como="1" style={{ marginTop: -4, marginBottom: 14, padding: "8px 10px", background: "#fafafa", border: "1px solid rgba(38,36,33,0.10)", borderRadius: 10 }}>
                  <ComoPagarParcela conta={formPagamento.conta} isMobile={isMobile} />
                </div>
              )}
              <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 12 }}>
                <div>
                  <label style={C.label}>{formPagamento.informar ? "Data do pagamento" : "Data de contabilização"}</label>
                  <input style={C.input} type="date" data-vk-pagamento-data="1" value={formPagamento.dataContab}
                    onChange={e => setFormPagamento({ ...formPagamento, dataContab: e.target.value })} />
                </div>
                <div>
                  <label style={C.label}>Valor pago (R$)</label>
                  {formPagamento.pedido ? (
                    <div style={{ ...C.input, background: "#fafafa", color: "#111827", fontWeight: 600 }}>
                      {fmtMoedaCtr(formPagamento.pedido.aberto)}
                    </div>
                  ) : (
                    <CampoCtrNum tipo="moeda" valor={formPagamento.valorPago} onChange={v => setFormPagamento({ ...formPagamento, valorPago: v })} style={C.input} placeholder="0,00" />
                  )}
                </div>
              </div>
              {formPagamento.pedido && (
                <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 8 }}>
                  Os {formPagamento.pedido.contas.length} itens do pedido recebem a baixa juntos, cada um pelo seu valor —
                  a soma é o que sai do caixa. Para pagar um valor diferente, corrija o pedido na cotação.
                </div>
              )}
              {/* ── Como esse dinheiro saiu ──
                  No cartão, o banco não debita esta compra: debita a fatura,
                  lá na frente. Por isso a compra não atravessa sozinha para o
                  escritório — quem atravessa é a fatura, fechada por você. O
                  custo da obra, esse sim, é integral na data de hoje: o
                  material entrou na obra agora, parcelar é decisão de caixa. */}
              {/* Obra do escritório paga com cartão do escritório; obra de
                  cliente, com o cartão do cliente — cadastrado aqui mesmo,
                  na primeira vez. Cartão do escritório nunca aparece em
                  obra de cliente. */}
              {formPagamento.informar && (
                <div data-vk-informar-nota="1" style={{ fontSize: 12, color: "#4b5563", marginTop: 10, lineHeight: 1.5 }}>
                  Anexe o comprovante do PIX ou do boleto. O escritório confere o recebimento e dá a baixa na parcela.
                </div>
              )}
              {!formPagamento.informar && (() => {
                const cartoesAqui = cartoesDaObra(data, obraAtual);
                const doCliente = !!obraAtual && !obraEhDoEscritorio(data, obraAtual);
                const total = formPagamento.pedido
                  ? Number(formPagamento.pedido.aberto) || 0
                  : (numeroDeCampo(formPagamento.valorPago) || Number((formPagamento.conta || {}).valor) || 0);
                return (
                  <div style={{ marginTop: 14, borderTop: "1px solid rgba(38,36,33,0.1)", paddingTop: 12 }}>
                    <label style={C.label}>Como foi pago</label>
                    {formPagamento.conta && formPagamento.conta.permutaProjeto ? (
                      <div data-vk-permuta-do-projeto="1" style={{ padding: "8px 12px", borderRadius: 10, background: "#f7fbff",
                        border: "1px solid rgba(4,116,244,0.25)", fontSize: 12.5, color: "#1e3a5f", lineHeight: 1.5 }}>
                        <b>Permuta</b> — esta entrega paga a {formPagamento.conta.permutaProjeto.rotulo || "parcela"} do projeto
                        {" "}{formPagamento.conta.permutaProjeto.referencia || ""}{formPagamento.conta.permutaProjeto.cliente ? ` (${formPagamento.conta.permutaProjeto.cliente})` : ""}.
                        {" "}Nada sai do banco: o custo entra na obra e, no escritório, fora da conta, a receita do projeto — com a engenharia reservada para pagar o engenheiro.
                      </div>
                    ) : (<>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
                      {[["avista", "À vista / transferência"], ["cartao", doCliente ? "Cartão do cliente" : "Cartão de crédito"], ["permuta", "Permuta (sem dinheiro)"]]
                        .filter(([k]) => k !== "cartao" || doCliente || cartoesAqui.length > 0).map(([k, r]) => (
                        <button key={k} type="button" data-vk-forma-pagamento={k}
                          onClick={() => setFormPagamento({ ...formPagamento, forma: k,
                            cartaoId: k === "cartao" ? (formPagamento.cartaoId || (cartoesAqui[0] || {}).id || "") : "",
                            parcelas: formPagamento.parcelas || 1 })}
                          style={{ ...C.btnSec, fontSize: 12.5,
                            borderColor: (formPagamento.forma || "avista") === k ? AZUL_VK : "rgba(38,36,33,0.16)",
                            color: (formPagamento.forma || "avista") === k ? "#111827" : "#4b5563",
                            fontWeight: (formPagamento.forma || "avista") === k ? 700 : 500 }}>
                          {r}
                        </button>
                      ))}
                    </div>
                    {formPagamento.forma === "permuta" && (
                      <div data-vk-nota-permuta="1" style={{ marginTop: 8, padding: "8px 12px", borderRadius: 10, background: "#f7fbff",
                        border: "1px solid rgba(4,116,244,0.18)", fontSize: 12, color: "#374151", lineHeight: 1.5 }}>
                        Permuta: o custo entra na obra, mas nada sai do banco. No escritório entram, fora da conta e no mesmo valor, a receita dos serviços dados em troca e o custo da obra — o fechamento não procura essas linhas no extrato.
                      </div>
                    )}
                    {formPagamento.forma === "permuta" && typeof CamposDaPermuta === "function" && (
                      <div style={{ marginTop: 8, display: "grid" }}>
                        <CamposDaPermuta servicos={formPagamento.permutaServicos || []} total={total} mostrarErros={!!formPagamento.tentouPermuta}
                          estiloInput={C.input} aoMudar={(lista) => setFormPagamento(f => f && ({ ...f, permutaServicos: lista }))} />
                      </div>
                    )}
                    </>)}
                    {formPagamento.forma === "cartao" && (
                      <CampoCartaoDoPagamento cartoes={cartoesAqui} doCliente={doCliente} isMobile={isMobile}
                        valor={{ cartaoId: formPagamento.cartaoId, parcelas: formPagamento.parcelas, novoCartao: formPagamento.novoCartao || null }}
                        aoMudar={(m) => setFormPagamento(f => f && ({ ...f, ...m }))}
                        total={total} dataCompra={formPagamento.dataContab} estilo={{ input: C.input, label: C.label }}
                        dinheiro={fmtMoedaCtr} />
                    )}
                  </div>
                );
              })()}

              {!(formPagamento.conta && temComoPagar(formPagamento.conta)) && <BotaoCopiarPix pix={pixDoPagamento(
                formPagamento.pedido || formPagamento.conta,
                prestadores.find(x => x.id === ((formPagamento.pedido || formPagamento.conta) || {}).prestadorId))} />}
              {!formPagamento.informar && <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 8 }}>
                A despesa entra no extrato da obra no mês desta data. O dia de hoje ({new Date(hojeIso + "T12:00:00").toLocaleDateString("pt-BR")}) fica registrado como a data em que foi contabilizada.
              </div>}
              {/* O comprovante fica junto da baixa, e não numa pasta à parte:
                  é aqui que ele existe, e é daqui que sai a folha por
                  fornecedor. */}
              <div style={{ marginTop: 14 }}>
                <label style={C.label}>{formPagamento.informar ? "Comprovante" : "Comprovante (opcional)"}</label>
                <CampoAnexoProposta
                  anexo={formPagamento.comprovante}
                  categoria="comprovante_pagamento"
                  chamada="Arraste o comprovante aqui"
                  apoio="cole o print com Ctrl+V, arraste o arquivo ou clique para escolher"
                  chamadaToque="Toque para anexar o comprovante"
                  apoioToque="tire a foto do comprovante, escolha da galeria ou pegue o PDF do banco"
                  onTrocar={a => setFormPagamento(f => f && ({ ...f, comprovante: a }))}
                  onErro={m => setFormPagamento(f => f && ({ ...f, erroAnexo: m }))} />
                {formPagamento.erroAnexo && (
                  <div style={{ fontSize: 11.5, color: "#dc2626", marginTop: 6 }}>{formPagamento.erroAnexo}</div>
                )}
              </div>
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
                {formPagamento.informar && formPagamento.conta && formPagamento.conta.pagamentoInformado && (
                  <button type="button" data-vk-informe-retirar="1" style={{ ...C.btnGhost, color: "#b91c1c", marginRight: "auto" }} onClick={() => {
                    const c0 = formPagamento.conta;
                    gravarContas(contasDaObra.map(c => c.id === c0.id ? contaSemPagamentoInformado(c, quemSou()) : c), c0.obraId);
                    setFormPagamento(null);
                  }}>Retirar aviso</button>
                )}
                <button type="button" style={C.btnSec} onClick={() => setFormPagamento(null)}>Cancelar</button>
                <button type="button" data-vk-pagamento-confirmar="1" style={C.btn} onClick={confirmarPagamento}>{formPagamento.informar ? "Informar pagamento" : "Registrar pagamento"}</button>
              </div>
            </div>
          </div>
        )}

        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Contas a pagar</div>
          <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 2 }}>{obraSelecionada.nome}</div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4, 1fr)", gap: 12, marginBottom: 16 }}>
          {tile("A pagar", t.aberto, `${t.qtdAberto} ${t.qtdAberto === 1 ? "conta" : "contas"}`, "aPagar")}
          {tile("Vencido", t.vencido, `${t.qtdVencido} em atraso`, "vencidas")}
          {tile("Pago", t.pago, "realizado da obra", "pagas")}
          {tile("Total", t.total, "contratado + avulsas", "todas")}
        </div>

        {/* Fluxo mensal — ou os anéis, quando o agrupamento é por entidade */}
        {visaoUsaAnel(visaoContas) ? (
          <AneisPorGrupo grupos={gruposCheios} visao={visaoContas} isMobile={isMobile} fmtBRL={fmtMoedaCtr} />
        ) : fluxo.meses.length > 0 && (
          <div ref={refGrafico} style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 14, padding: "14px 16px", marginBottom: 16, background: "#fff" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: "#111827" }}>Fluxo por mês</div>
              <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                {[...CP_FAIXAS].filter(([k]) => seriesGrafico.indexOf(k) >= 0).reverse().map(([k, cor, rot]) => (
                  <span key={k} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11.5, color: "#4b5563" }}>
                    <span style={{ width: 9, height: 9, borderRadius: 2, background: cor, display: "inline-block" }} />{rot}
                  </span>
                ))}
              </div>
            </div>
            <GraficoFluxoMensal fluxo={fluxo} hojeIso={hojeIso} uid={obraSelecionada.id} onEscolherMes={irParaMes} mesSelecionado={mesSelecionado} series={seriesGrafico} />
            <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 6 }}>
              Mostrando {(FILTROS_CONTAS.find(f => f.id === filtroContas) || {}).nome.toLowerCase()} — os quadros acima trocam o que o gráfico desenha. Valores em milhares quando passam de mil. Clique num mês para ver só as contas dele; clique fora do gráfico para voltar a todas.
              {fluxo.semData > 0 ? ` ${fluxo.semData} ${fluxo.semData === 1 ? "conta" : "contas"} sem vencimento (${fmtMoedaCtr(fluxo.semDataValor)}) fora do gráfico.` : ""}
            </div>
          </div>
        )}

        {/* Visões e filtros */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
          <span style={{ fontSize: 11.5, color: "#6b7280", marginRight: 2 }}>Agrupar por</span>
          {VISOES_CONTAS.map(v => chip(visaoContas === v.id, v.nome, () => setVisaoContas(v.id)))}
        </div>

        {/* Procurar e filtrar: uma caixa para ref, fornecedor, descrição,
            valor, nº da nota ou nome do papel; e os filtros de lado. */}
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "minmax(0,2fr) auto minmax(0,1fr) minmax(0,1fr)", gap: 8, alignItems: "center", marginBottom: 8 }}>
          <input style={{ ...C.input, margin: 0 }} value={buscaContas} onChange={e => setBuscaContas(e.target.value)}
            placeholder="Procurar: ref, fornecedor, descrição, valor, nº da nota, papel…" aria-label="Procurar nas contas" />
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {FILTROS_PAPEL.map(f => chip(papelContas === f.id, f.nome, () => setPapelContas(f.id)))}
          </div>
          <SelectBusca style={C.input} value={contaFiltro} onChange={v => setContaFiltro(v || "")} vazio="Todas as contas contábeis"
            placeholder="Procurar conta…" opcoes={[{ valor: "", rotulo: "Todas as contas contábeis" }, ...contasUsadas]} />
          <SelectBusca style={C.input} value={etapaFiltro} onChange={v => setEtapaFiltro(v || "")} vazio="Todas as etapas"
            placeholder="Procurar etapa…" opcoes={[{ valor: "", rotulo: "Todas as etapas" }, ...etapasUsadas]} />
        </div>
        {procurando && (
          <div style={{ fontSize: 11.5, color: "#4b5563", marginBottom: 12 }}>
            {lista.length} conta(s) encontrada(s){" · "}
            <button type="button" onClick={() => { setBuscaContas(""); setPapelContas("todos"); setContaFiltro(""); setEtapaFiltro(""); }}
              style={{ background: "none", border: "none", padding: 0, color: AZUL_VK, cursor: "pointer", fontFamily: "inherit", fontSize: 11.5 }}>limpar a busca</button>
          </div>
        )}

        {(filtroContas !== FILTRO_CONTAS_PADRAO || mesSelecionado) && (
          <div data-vk-mantem-mes="1" style={{ fontSize: 11.5, color: "#4b5563", marginBottom: 16 }}>
            {`Mostrando ${mesSelecionado ? rotuloMes(mesSelecionado).toLowerCase() : ""}${mesSelecionado && filtroContas !== "todas" ? " · " : ""}${filtroContas === "todas" ? (mesSelecionado ? "" : "todas as contas") : `só ${(FILTROS_CONTAS.find(f => f.id === filtroContas) || {}).nome.toLowerCase()}`} · `}
            <button type="button" onClick={() => { setFiltroContas(FILTRO_CONTAS_PADRAO); setMesSelecionado(""); }} style={{ background: "none", border: "none", padding: 0, color: AZUL_VK, cursor: "pointer", fontFamily: "inherit", fontSize: 11.5 }}>voltar ao padrão</button>
          </div>
        )}

        {/* Nova conta e editar conta: numa janela por cima da lista. Antes o
            formulário abria no alto da página — quem clicava em Editar numa
            conta de novembro, lá embaixo, não via nada acontecer. */}
        {janelaDaConta()}
        {perm.podeEditar && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
            <button style={C.btnSec} onClick={() => setFormConta(contaAvulsaVazia(obraSelecionada.id))}>＋ Nova conta</button>
            {perm.podeGerenciarObra && (
              <button style={C.btnSec} onClick={() => setLoteDePapeis(true)}>Papéis em lote</button>
            )}
            {perm.podeGerenciarObra && typeof BoletosComIA === "function" && (
              <button data-vk-boletos-abrir="1" style={{ ...C.btnSec, color: AZUL_VK, borderColor: AZUL_VK }} onClick={() => setBoletosIA(true)}>Boletos com IA</button>
            )}
            {alvosRecalibraveis.length > 0 && (
              <button style={C.btnSec} onClick={() => abrirRecalibragem(alvosRecalibraveis[0].id)}>Recalibrar</button>
            )}
          </div>
        )}

        {loteDePapeis && obraAtual && (
          <PapeisEmLote obra={obraAtual} prestadores={prestadores} isMobile={isMobile}
            aoAnexar={anexarPapeisEmLote} aoFechar={() => setLoteDePapeis(false)} />
        )}
        {boletosIA && obraAtual && (
          <BoletosComIA contas={(obraAtual.contasPagar || []).filter(c => c && c.origem === "contrato" && c.meio !== "pix")} isMobile={isMobile}
            aoAplicar={aplicarBoletos} aoFechar={() => setBoletosIA(false)} />
        )}

        {/* Recalibragem: a obra não começou na data registrada no contrato —
            muda-se a data do primeiro pagamento e as parcelas em aberto andam
            junto. As pagas ficam onde estão. */}
        {formRecalibrar && (() => {
          const escolhido = alvosRecalibraveis.find(a => a.id === formRecalibrar.contratoId) || alvosRecalibraveis[0];
          const ehPedido = !!escolhido && escolhido.tipo === "pedido";
          const alvo = ehPedido ? null : (obraAtual.contratos || []).find(c => c.id === formRecalibrar.contratoId) || (obraAtual.contratos || [])[0];
          const porItem = alvo ? contratoPorItem(alvo) : false;
          const alvoNovo = !alvo ? null : porItem
            ? { ...recalibrarItens(alvo, formRecalibrar.itens || []), previsaoConclusao: formRecalibrar.previsaoConclusao || "" }
            : recalibrarContrato(alvo, formRecalibrar.novaData);
          const umaAUma = formRecalibrar.modo === "uma";
          const previa = ehPedido
            ? (umaAUma
                ? previaDatasDoPedido(contasDaObra, escolhido.id, formRecalibrar.pagamentos || [], 8)
                : previaDoPedido(contasDaObra, escolhido.id, formRecalibrar.novaData, 6))
            : (!alvo ? { linhas: [], pagas: 0, total: 0 }
                : umaAUma
                  ? previaAjusteContrato(alvo, contasDaObra, formRecalibrar.pagamentos || [], 8)
                  : previaEntreContratos(alvo, alvoNovo, contasDaObra, porItem ? 6 : 4));
          const itensDoAlvo = ((alvo || {}).itens || []);
          const dia = (iso) => iso ? new Date(iso + "T12:00:00").toLocaleDateString("pt-BR") : "—";
          return (
            <div style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,0.35)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: 16 }}>
              <div data-vk-ui="1" onClick={e => e.stopPropagation()}
                style={{ background: "#fff", border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: 18, width: "100%", maxWidth: 520, maxHeight: "86vh", overflowY: "auto", boxShadow: "0 20px 60px -20px rgba(17,24,39,0.45)" }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>
                  {ehPedido ? "Recalibrar o pedido" : "Recalibrar o contrato"}
                </div>
                <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 4, marginBottom: 14 }}>
                  {umaAUma
                    ? "Um pagamento saiu da data e os outros não? Ajuste abaixo o vencimento de cada um — só os que você mexer mudam."
                    : ehPedido
                    ? "A entrega toda atrasou? Informe quando vence o primeiro pagamento em aberto; os demais andam o mesmo tanto de dias, mantendo o intervalo combinado com o fornecedor."
                    : porItem
                    ? "A obra não começou na data registrada? Ajuste abaixo o começo e a conclusão de cada item — as parcelas em aberto acompanham."
                    : "A obra não começou na data registrada? Informe quando vence o primeiro pagamento; as parcelas em aberto andam junto, na mesma periodicidade."}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 170px", gap: 12 }}>
                  {/* minWidth 0: célula de grade não encolhe abaixo do conteúdo
                      sem isto, e "Pedido 0007 · Aço Vergalhões · OURIFER"
                      empurrava o campo para fora do painel no celular. */}
                  <div style={{ minWidth: 0 }}>
                    <label style={C.label}>Contrato ou pedido</label>
                    <Selecao style={{ ...C.input, cursor: "pointer" }} value={formRecalibrar.contratoId}
                      onChange={e => abrirRecalibragem(e.target.value)}>
                      {alvosRecalibraveis.map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
                    </Selecao>
                    {(
                      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                        {[["junto", "Todos os pagamentos"], ["uma", "Um pagamento só"]].map(([id, nome]) => (
                          <button key={id} type="button"
                            onClick={() => setFormRecalibrar({ ...formRecalibrar, modo: id,
                              pagamentos: pagamentosEmAberto(contasDaObra, escolhido.id, escolhido.tipo)
                                .map(x => ({ ...x, valorOriginal: x.valor })) })}
                            style={{ border: `1.5px solid ${formRecalibrar.modo === id ? AZUL_VK : "rgba(38,36,33,0.16)"}`,
                              background: "#fff", color: formRecalibrar.modo === id ? AZUL_VK : "#4b5563",
                              borderRadius: 20, padding: "6px 14px", fontSize: 12,
                              fontWeight: formRecalibrar.modo === id ? 700 : 500, cursor: "pointer", fontFamily: "inherit" }}>
                            {nome}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {!umaAUma && (ehPedido || !porItem) && (
                    <div>
                      <label style={C.label}>1º pagamento vence em</label>
                      <input style={C.input} type="date" value={formRecalibrar.novaData}
                        onChange={e => setFormRecalibrar({ ...formRecalibrar, novaData: e.target.value })} />
                    </div>
                  )}
                  {!umaAUma && !ehPedido && porItem && (
                    <div>
                      <label style={C.label}>Previsão de conclusão (padrão)</label>
                      <input style={C.input} type="date" value={formRecalibrar.previsaoConclusao || ""}
                        onChange={e => setFormRecalibrar({ ...formRecalibrar, previsaoConclusao: e.target.value })} />
                    </div>
                  )}
                </div>

                {/* O total, sempre. Recalibrar sem ver a soma é mudar parcela
                    por parcela sem saber onde o total foi parar. */}
                {(() => {
                  const tot = totalDaRecalibragem(formRecalibrar.pagamentos || []);
                  if (!(tot.antes > 0 || tot.depois > 0)) return null;
                  return (
                    <div style={{ marginTop: 14, padding: "10px 12px", borderRadius: 10,
                      border: `1px solid ${tot.mudou ? "rgba(4,116,244,0.35)" : "rgba(38,36,33,0.12)"}`,
                      background: tot.mudou ? "#eef5ff" : "#fafafa", fontSize: 12.5, color: "#111827" }}>
                      Em aberto hoje <b>{fmtMoedaCtr(tot.antes)}</b>
                      {tot.mudou ? (
                        <>
                          {" → depois do ajuste "}<b>{fmtMoedaCtr(tot.depois)}</b>
                          <span style={{ color: AZUL_VK }}>
                            {" ("}{tot.diferenca < 0 ? "−" : "+"}{fmtMoedaCtr(Math.abs(tot.diferenca))}{")"}
                          </span>
                        </>
                      ) : <span style={{ color: "#6b7280" }}>{" — o total não muda, só as datas."}</span>}
                    </div>
                  );
                })()}

                {umaAUma && (
                  <div style={{ marginTop: 14 }}>
                    <div style={{ fontSize: 11.5, color: "#4b5563", marginBottom: 8 }}>
                      Pagamentos em aberto {ehPedido ? "deste pedido" : "deste contrato"}. O que já foi pago não aparece — a data dele é fato consumado.
                    </div>
                    {(formRecalibrar.pagamentos || []).length === 0 ? (
                      <div style={{ fontSize: 12, color: "#4b5563" }}>Nenhum pagamento em aberto {ehPedido ? "neste pedido" : "neste contrato"}.</div>
                    ) : (formRecalibrar.pagamentos || []).map((it, i) => {
                      const mexer = (muda) => setFormRecalibrar({ ...formRecalibrar,
                        pagamentos: (formRecalibrar.pagamentos || []).map((x, j) => j === i ? { ...x, ...muda } : x) });
                      const mudouValor = Math.abs(numeroDeCampo(it.valor) - (Number(it.valorOriginal) || 0)) >= 0.005;
                      return (
                        <div key={it.id} style={{ display: "grid", gap: 8, marginBottom: 10,
                          gridTemplateColumns: isMobile ? "1fr" : "1fr 150px 150px", alignItems: "end" }}>
                          <span style={{ fontSize: 12.5, color: "#111827", alignSelf: "center" }}>{it.descricao || `Pagamento ${i + 1}`}</span>
                          <div>
                            {isMobile && <label style={C.label}>Vence em</label>}
                            <input style={C.input} type="date" value={it.vencimento || ""}
                              onChange={e => mexer({ vencimento: e.target.value })} />
                          </div>
                          {/* O valor ao lado da data: a realidade corrige a previsão —
                              mediu menos, entregou menos, o fornecedor deu desconto. */}
                          <div>
                            {isMobile && <label style={C.label}>Valor</label>}
                            <CampoCtrNum tipo="moeda" style={{ ...C.input, borderColor: mudouValor ? AZUL_VK : undefined }}
                              valor={it.valor} onChange={(v) => mexer({ valor: v })} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Pagamento item a item: cada item tem o seu próprio começo e
                    a sua própria conclusão — é item a item que se recalibra. */}
                {!umaAUma && !ehPedido && porItem && (
                  <div style={{ marginTop: 14 }}>
                    <div style={{ fontSize: 11.5, color: "#4b5563", marginBottom: 8 }}>
                      Este contrato paga entrada na liberação de cada item e o saldo na conclusão dele, então a recalibragem é item a item.
                    </div>
                    {!isMobile && (
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 150px 150px", gap: 8, marginBottom: 4 }}>
                        <span style={C.label}>Item</span><span style={C.label}>Início</span><span style={C.label}>Conclusão</span>
                      </div>
                    )}
                    {itensDoAlvo.map((it, i) => (
                      <div key={i} style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 150px 150px", gap: 8, marginBottom: 8, alignItems: "center" }}>
                        <span style={{ fontSize: 12.5, color: "#111827" }}>
                          {it.descricao || `Item ${i + 1}`}
                          <span style={{ color: "#6b7280" }}>{Number(it.valor) ? ` · ${fmtMoedaCtr(Number(it.valor))}` : ""}</span>
                        </span>
                        <input style={C.input} type="date" value={(formRecalibrar.itens && formRecalibrar.itens[i] && formRecalibrar.itens[i].inicio) || ""}
                          onChange={e => {
                            const novos = (formRecalibrar.itens || []).map((x, j) => j === i ? { ...x, inicio: e.target.value } : x);
                            setFormRecalibrar({ ...formRecalibrar, itens: novos });
                          }} />
                        <input style={C.input} type="date" value={(formRecalibrar.itens && formRecalibrar.itens[i] && formRecalibrar.itens[i].previsao) || ""}
                          onChange={e => {
                            const novos = (formRecalibrar.itens || []).map((x, j) => j === i ? { ...x, previsao: e.target.value } : x);
                            setFormRecalibrar({ ...formRecalibrar, itens: novos });
                          }} />
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ marginTop: 14, border: "1px solid rgba(38,36,33,0.12)", borderRadius: 10, overflow: "hidden" }}>
                  <div style={{ background: "#fafafa", padding: "7px 11px", fontSize: 11.5, fontWeight: 700, color: "#111827" }}>Como ficam as parcelas em aberto</div>
                  {previa.linhas.length === 0 ? (
                    <div style={{ padding: "10px 11px", fontSize: 12, color: "#4b5563" }}>Nenhuma parcela em aberto neste {ehPedido ? "pedido" : "contrato"}.</div>
                  ) : previa.linhas.map(l => (
                    <div key={l.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "7px 11px", borderTop: "1px solid rgba(38,36,33,0.06)" }}>
                      <span style={{ fontSize: 12, color: "#4b5563" }}>{l.descricao}</span>
                      <span style={{ fontSize: 12, color: "#111827" }}>{dia(l.de)} → <strong>{dia(l.para)}</strong></span>
                    </div>
                  ))}
                  {previa.linhas.length > 0 && previa.total - previa.pagas > previa.linhas.length && (
                    <div style={{ padding: "7px 11px", fontSize: 11.5, color: "#6b7280", borderTop: "1px solid rgba(38,36,33,0.06)" }}>
                      e mais {previa.total - previa.pagas - previa.linhas.length} parcela{previa.total - previa.pagas - previa.linhas.length === 1 ? "" : "s"}, na mesma medida.
                    </div>
                  )}
                </div>
                {(() => {
                  const doc = ehPedido
                    ? (obraAtual.cotacoes || []).find(c => c.id === (escolhido || {}).id)
                    : alvo;
                  return doc && doc.recalibradoPor ? (
                    <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 8 }}>
                      Recalibrado por último por {nomeGravado(doc.recalibradoPor)}{dataCurta(doc.recalibradoEm) ? ` em ${dataCurta(doc.recalibradoEm)}` : ""}.
                    </div>
                  ) : null;
                })()}
                <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 8 }}>
                  {previa.pagas > 0 ? `${previa.pagas} parcela${previa.pagas === 1 ? "" : "s"} já paga${previa.pagas === 1 ? "" : "s"} fica${previa.pagas === 1 ? "" : "m"} como está${previa.pagas === 1 ? "" : "ão"}. ` : ""}
                  {umaAUma
                    ? (ehPedido
                        ? "Só os pagamentos cuja data você mudou se movem; os demais ficam onde estão."
                        : "Só os pagamentos cuja data você mudou se movem. Eles passam a ser exceções à regra do contrato — recalibrar todos, depois, refaz o calendário e desfaz as exceções.")
                    : ehPedido
                    ? "As contas em aberto deste pedido andam junto; o que já foi pago fica onde está."
                    : porItem
                    ? "Cada item passa a ter o seu próprio começo e a sua própria conclusão; item sem conclusão própria usa a previsão padrão acima."
                    : "O contrato passa a dizer que a primeira parcela vence nesta data."}
                </div>
                <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 16 }}>
                  <button type="button" style={C.btnSec} onClick={() => setFormRecalibrar(null)}>Cancelar</button>
                  <button type="button" style={C.btn} onClick={confirmarRecalibragem}>Recalibrar</button>
                </div>
              </div>
            </div>
          );
        })()}

        {contasDaObra.length === 0 ? (
          <div style={{ padding: "20px", textAlign: "center", color: "#6b7280", fontSize: 12.5, border: "1px dashed rgba(38,36,33,0.18)", borderRadius: 9, background: "#fafafa" }}>
            Nenhuma conta nesta obra. Salvando um contrato, as parcelas dele entram aqui automaticamente.
          </div>
        ) : grupos.length === 0 ? (
          <div style={{ padding: "20px", textAlign: "center", color: "#6b7280", fontSize: 12.5, border: "1px dashed rgba(38,36,33,0.18)", borderRadius: 9, background: "#fafafa" }}>
            Nenhuma conta nesta visão.
          </div>
        ) : (
          <>
            {/* Cabeçalho das colunas */}
            {!isMobile && (
              <div style={{ display: "grid", gridTemplateColumns: COLS, gap: 10, padding: "0 40px 6px 11px", borderBottom: "1.5px solid rgba(38,36,33,0.14)", fontSize: 11.5, color: "#4b5563", fontWeight: 600 }}>
                <div>Documento</div>
                <div>Vencimento</div>
                <div>Status</div>
                <div style={{ textAlign: "right" }}>Valor</div>
                <div />
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
              {grupos.map(g => {
                const oculto = fechado(g);
                return (
                  <div key={g.chave} style={{ border: "1px solid rgba(38,36,33,0.12)", borderRadius: 12, overflow: "hidden" }}>
                    <button type="button" onClick={() => alternarGrupo(g)}
                      style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap",
                        background: "#fafafa", border: "none", borderBottom: oculto ? "none" : "1px solid rgba(38,36,33,0.10)",
                        padding: "10px 12px", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>
                        <span style={{ display: "inline-block", width: 12, color: "#6b7280", fontSize: 10 }}>{oculto ? "▶" : "▼"}</span>
                        {g.titulo}
                      </span>
                      <span style={{ fontSize: 12, color: "#4b5563", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                        <span>
                          {g.itens.length} {g.itens.length === 1 ? "conta" : "contas"}
                          {g.totais.aberto > 0 ? ` · ${fmtMoedaCtr(g.totais.aberto)} em aberto` : " · tudo pago"}
                          {g.totais.vencido > 0 ? ` · ${fmtMoedaCtr(g.totais.vencido)} vencido` : ""}
                        </span>
                        {/* Só onde a folha faz sentido: por fornecedor ou por
                            contrato. Agrupado por mês, "os comprovantes de
                            março" não é um documento que se entregue a
                            alguém. */}
                        {visaoUsaAnel(visaoContas) && g.itens.some(c => c.pago) && (
                          <span role="button" tabIndex={0}
                            onClick={e => { e.stopPropagation(); setFolhaComprov({ titulo: g.titulo, contas: g.itens }); }}
                            onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.stopPropagation(); setFolhaComprov({ titulo: g.titulo, contas: g.itens }); } }}
                            style={{ border: "1px solid rgba(38,36,33,0.16)", borderRadius: 20, padding: "3px 10px",
                              fontSize: 11.5, color: "#111827", background: "#fff", cursor: "pointer" }}>
                            Comprovantes (PDF)
                          </span>
                        )}
                      </span>
                    </button>
                    {!oculto && (
                      <div>
                        {linhasDeLoja(g.itens, { semNivelDeLoja: visaoContas === "fornecedor" }).map(L => {
                          if (L.tipo === "pedido") return linhaDoPedido(L, false, visaoContas === "fornecedor");
                          // A loja: o nome, o total do que se deve a ela e os
                          // pedidos por dentro — abertos por padrão, porque é
                          // a lista deles que se confere com a cobrança.
                          if (L.tipo === "loja") {
                            // A mesma loja aparece em mais de um mês (outubro e
                            // novembro): abrir uma não pode abrir a outra, então a
                            // chave do aberto/fechado leva o grupo junto.
                            const chaveL = String(g.chave || "") + "|" + L.chave;
                            const abertaL = contasAbertas[chaveL] === undefined ? true : !!contasAbertas[chaveL];
                            const stL = rotuloSituacaoConta({ vencimento: L.vencimento, pago: L.pago }, hojeIso);
                            // prestador de serviço: "3 pagamentos", não "3 pedidos"
                            const umL = palavraDoPedido(L, 1), variosL = palavraDoPedido(L, 2);
                            const servL = pedidoEhServico(L);
                            return (
                              <div key={L.chave} style={{ borderTop: "1px solid rgba(38,36,33,0.06)", background: "#fff" }}>
                                <div style={{ display: "grid", gridTemplateColumns: COLS, gap: 10, alignItems: "center",
                                  padding: "9px 40px 9px 11px", background: "#f6f8fc", position: "relative" }}>
                                  {perm.podeEditar && (
                                    <div data-vk-mantem-mes="1" data-vk-menu-canto="1" onClick={e => e.stopPropagation()} style={{ position: "absolute", top: 3, right: 4 }}>
                                      <MenuDeAcoes semBorda toque={isMobile} title={servL ? "Mais ações do prestador" : "Mais ações da loja"} itens={[
                                        { rotulo: L.pedidosEmAberto ? `Editar vencimento${L.pedidos.length > 1 ? " dos " + L.pedidos.length + " " + variosL : ""}` : "Editar vencimento — já pago",
                                          desativado: !L.pedidosEmAberto,
                                          onClick: () => abrirEditarVencimento(L, `${L.pedidos.length === 1 ? "1 " + umL : L.pedidos.length + " " + variosL} · ${L.favorecido || (servL ? "Prestador" : "Loja")}`) },
                                        { rotulo: L.pedidos.length > 1 ? `Excluir os ${L.pedidos.length} ${variosL}` : "Excluir", destrutivo: true,
                                          onClick: () => apagarPedidoDeContas(L, L.pedidos.length > 1 ? `Apagar os ${L.pedidos.length} ${variosL} ${servL ? "de " + (L.favorecido || "prestador") : "da " + (L.favorecido || "loja")}?` : undefined) },
                                      ]} />
                                    </div>
                                  )}
                                  <div data-vk-mantem-mes="1" style={{ minWidth: 0, cursor: "pointer" }}
                                    title={abertaL ? "Fechar os " + variosL : "Ver os " + variosL}
                                    onClick={() => setContasAbertas({ ...contasAbertas, [chaveL]: !abertaL })}>
                                    <div style={{ fontSize: 13, color: "#111827", fontWeight: 700, ...umaLinha }}>
                                      <span style={{ color: "#6b7280", fontWeight: 400, marginRight: 4 }}>{abertaL ? "\u25be" : "\u25b8"}</span>
                                      {L.favorecido || "Loja"}
                                    </div>
                                    <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 2, ...umaLinha }}>
                                      {[L.pedidos.length === 1 ? "1 " + umL : `${L.pedidos.length} ${variosL}`,
                                        L.contas.length === 1 ? "1 item" : `${L.contas.length} itens`,
                                        L.parcial ? "parcialmente pago" : ""].filter(Boolean).join(" \u00b7 ")}
                                    </div>
                                  </div>
                                  <div style={{ fontSize: 12.5, color: "#111827" }}>
                                    {L.vencimento ? new Date(L.vencimento + "T12:00:00").toLocaleDateString("pt-BR") : "a definir"}
                                  </div>
                                  <div style={{ fontSize: 12, color: stL.forte ? "#111827" : "#4b5563", fontWeight: stL.forte ? 700 : 500 }}>{stL.label}</div>
                                  <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827", textAlign: isMobile ? "left" : "right" }}>
                                    {fmtMoedaCtr(L.pago ? L.valorPago : L.valor)}
                                  </div>
                                  {perm.podeEditar && L.pedidosEmAberto > 1 ? (
                                    <div data-vk-mantem-mes="1" onClick={e => e.stopPropagation()} style={{ display: "flex", gap: 6, justifyContent: isMobile ? "flex-start" : "flex-end" }}>
                                      <button onClick={() => alternarPagamentoPedido(L)} style={{ ...C.btn, fontSize: 12, padding: "6px 12px" }}>
                                        {servL ? `Pagar os ${L.pedidosEmAberto}` : `Pagar os ${L.pedidosEmAberto} pedidos`}
                                      </button>
                                    </div>
                                  ) : <div />}
                                </div>
                                {abertaL && <div>{L.pedidos.map(pd => linhaDoPedido(pd, true))}</div>}
                              </div>
                            );
                          }
                          const c = L.conta;
                          const parcCartao = c.parcelaCartao && c.parcelaCartao.grupo ? c.parcelaCartao : null;
                          const mesFatura = (cp) => { const comp = (((cp || {}).parcelasCartao || [])[0] || {}).competencia || ""; return comp ? `${["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"][Number(comp.slice(5, 7)) - 1]}/${comp.slice(2, 4)}` : ""; };
                          const st0 = rotuloSituacaoConta(c, hojeIso);
                          // parcela do cartão: paga pela fatura dela, não aqui
                          const st = parcCartao ? { ...st0, label: c.pago ? "Paga na fatura" : `Fatura de ${mesFatura(c)}`, forte: false } : st0;
                          const detalhe = detalheConta(c);
                          const aberta = !!contasAbertas[c.id];
                          const apoio = [apoioCurtoConta(c), nomeConta(c.contaId)].filter(Boolean).join(" · ");
                          const dataBR = (iso) => iso ? new Date(iso + "T12:00:00").toLocaleDateString("pt-BR") : "";
                          return (
                            <div key={c.id} style={{ display: "grid", gridTemplateColumns: COLS, gap: 10, alignItems: "center",
                              padding: "9px 40px 9px 11px", borderTop: "1px solid rgba(38,36,33,0.06)", background: "#fff", position: "relative" }}>
                              {/* Parcela de contrato é regerada pela regra a cada
                                  abertura da tela — editá-la aqui não duraria um
                                  render; ela muda no contrato (ou pelo Recalibrar).
                                  Paga não se edita: desfaz-se a baixa antes. As
                                  duas opções aparecem sempre, e dizem por que não. */}
                              {perm.podeEditar && (
                                <div data-vk-mantem-mes="1" data-vk-menu-canto="1" onClick={e => e.stopPropagation()} style={{ position: "absolute", top: 3, right: 4 }}>
                                  <MenuDeAcoes semBorda toque={isMobile} title="Mais ações da conta" itens={[
                                    c.pago ? { rotulo: "Editar — desfaça o pagamento antes", desativado: true }
                                      : c.origem === "contrato" ? { rotulo: "Editar vencimento", onClick: () => abrirProrrogarParcela(c) }
                                      : { rotulo: "Editar", onClick: () => abrirEdicaoDaConta(c) },
                                    c.origem === "contrato" ? { rotulo: "Excluir — muda no contrato", desativado: true }
                                      : c.origem === "cotacao" ? { rotulo: "Excluir — veio da cotação", desativado: true }
                                      : c.origem === "escritorio" ? { rotulo: "Excluir — lançada no escritório", desativado: true }
                                      : { rotulo: "Excluir", destrutivo: true, onClick: () => {
                                          if (clienteNaoMexeNoPago([c], "excluir")) return;
                                          if (travouNaFatura([c], "excluir")) return;
                                          if (travouNoMesFechado([c], "excluir")) return;
                                          dialogo.confirmar({ titulo: "Excluir conta?", mensagem: "Esta ação não pode ser desfeita." + vaiJuntoNoEscritorio([c]), confirmar: "Excluir", destrutivo: true })
                                            .then(ok => { if (ok) gravarContas(contasDaObra.filter(x => x.id !== c.id)); }); } },
                                  ]} />
                                </div>
                              )}
                              <div data-vk-mantem-mes="1" style={{ minWidth: 0, cursor: "pointer" }}
                                title={aberta ? "Fechar detalhes" : "Ver detalhes"}
                                onClick={() => setContasAbertas({ ...contasAbertas, [c.id]: !aberta })}>
                                <div style={{ fontSize: 13, color: "#111827", fontWeight: 600, ...umaLinha }}>
                                  <span style={{ color: "#6b7280", fontWeight: 400, marginRight: 4 }}>{aberta ? "▾" : "▸"}</span>
                                  {tituloCurtoConta(c)}
                                  {parcCartao ? <span style={{ fontWeight: 400, color: "#9d174d" }}> · 💳 parcela {parcCartao.k}/{parcCartao.de}</span> : null}
                                  {c.estimada ? <span style={{ fontWeight: 400, color: "#6b7280" }}> · estimada</span> : null}
                                </div>
                                <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 2, ...umaLinha }}>
                                  {apoio || detalhe || "—"}
                                </div>
                                {/* Parcela da gestão acertada pelo saldo do mês: a frase
                                    curta diz de onde veio a diferença. */}
                                {c.notaSaldo ? (
                                  <div data-vk-nota-saldo="1" title={c.notaSaldo}
                                    style={{ fontSize: 11.5, color: "#0474f4", marginTop: 2, ...umaLinha }}>{c.notaSaldo}</div>
                                ) : null}
                                {aberta && (
                                  <div style={{ marginTop: 8, marginBottom: 2, paddingLeft: 12, borderLeft: "2px solid rgba(38,36,33,0.10)", display: "flex", flexDirection: "column", gap: 4 }}>
                                    {detalhe && <div style={{ fontSize: 12, color: "#4b5563", whiteSpace: "pre-wrap" }}>{detalhe}</div>}
                                    {[["Ref.", c.numeroDoc],
                                      ["Conta", nomeConta(c.contaId)],
                                      ["Favorecido", c.favorecido || (c.prestadorId ? nomePrestador(c.prestadorId) : "")],
                                      ["Serviço", c.servico],
                                      ["Item", c.insumoCodigo
                                        ? (((data.materiais || []).find(m => m && m.codigo === c.insumoCodigo) || {}).nome || c.insumoCodigo)
                                          + (Number(c.quantidade) > 0 ? ` · ${qtdBR(Number(c.quantidade))} ${c.unidade || ""}`.trimEnd() : "")
                                        : ""],
                                      ["Etapa", c.etapa ? (((typeof ETAPAS_OBRA !== "undefined" ? ETAPAS_OBRA : [])
                                        .find(x => x.id === c.etapa) || {}).nome || c.etapa) : ""],
                                      ["Nota fiscal", c.numeroNota ? "nº " + c.numeroNota : ""],
                                      ["Origem", c.origem === "contrato" ? "Parcela de contrato" : "Conta avulsa"],
                                      ["Vencimento", c.vencimento ? `${dataBR(c.vencimento)}${c.estimada ? " (prevista)" : ""}` : "a definir"],
                                      ["Contabilizado em", c.pago ? dataBR(c.pagoEm) : ""],
                                      ["Registrado em", c.pago ? dataBR(c.contabilizadoEm) : ""],
                                      ["Valor pago", c.pago ? (Number(c.valorPago) < 0 ? "devolvido " + fmtMoedaCtr(Math.abs(Number(c.valorPago)))
                                        : fmtMoedaCtr(Number(c.valorPago) || Number(c.valor) || 0)) : ""],
                                      ["Cartão", c.parcelaCartao ? `parcela ${c.parcelaCartao.k}/${c.parcelaCartao.de} de ${fmtMoedaCtr(c.parcelaCartao.total)}, `
                                        + `comprada em ${dataBR(c.parcelaCartao.compraEm)} — fatura de ${(typeof mesAnoPorExtenso === "function" ? mesAnoPorExtenso : (x) => x)(((c.parcelasCartao || [])[0] || {}).competencia || "")}`
                                        + (c.pago ? `, paga em ${dataBR(c.pagoEm)}` : ", a pagar quando a fatura fechar") : ""],
                                      ["Pago", c.pago && !c.parcelaCartao ? (c.formaPagamento === "cartao"
                                        ? "no cartão" + (c.parcelasCartao && c.parcelasCartao.length > 1 ? `, em ${c.parcelasCartao.length}x` : "")
                                          + " — faturas " + [...new Set((c.parcelasCartao || []).map(p => p.competencia))].map((typeof mesAnoPorExtenso === "function" ? mesAnoPorExtenso : (x) => x)).join(", ")
                                        : (c.formaPagamento === "avista" ? "à vista / transferência" : "")) : ""],
                                      ["Baixa dada por", c.pago ? nomeGravado((ultimoAto(c, "paga") || {}).por) : ""],
                                      ["Saldo do mês", c.notaSaldo],
                                      ["Observação", c.observacao]].filter(([, v]) => v).map(([rot, v]) => (
                                        <div key={rot} style={{ fontSize: 11.5, color: "#4b5563" }}>
                                          <span style={{ color: "#6b7280" }}>{rot}: </span><span style={{ color: "#111827" }}>{v}</span>
                                        </div>
                                      ))}
                                    {!c.pago && c.meio === "boleto" && c.prestadorId === "__escritorio__" && !(c.boletoDados && c.boletoDados.linhaDigitavel) && !anexosDaTransacao(c).some(a => a && a.tipo === "boleto") && (
                                      <div data-vk-conta-boleto-pendente="1" style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>
                                        Boleto: {perm.isCliente ? "o escritório anexa aqui antes do vencimento." : "anexe em ＋ papel → boleto; o cliente baixa por aqui."}
                                      </div>
                                    )}
                                    {/* O papel anexado na contabilização mora aqui, na conta:
                                        abre direto, sem ir procurar em pasta. */}
                                    {(anexosDaTransacao(c).length > 0 || perm.podeGerenciarObra || cotacaoDeOrigemDasContas(obraAtual, [c])) && (
                                      <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 2 }}>
                                        <span style={{ color: "#6b7280" }}>Papéis: </span>
                                        <LinksDeAnexo transacao={c} ocupado={papelOcupado === c.id}
                                          aoTrocar={perm.podeGerenciarObra ? (a, f) => mexerNoPapel(c, "trocar", a, f) : undefined}
                                          aoTirar={perm.podeGerenciarObra ? (a) => mexerNoPapel(c, "tirar", a, null) : undefined} />
                                        {perm.podeGerenciarObra && novoPapel(c.id, (f, tipo) => mexerNoPapel(c, "anexar", null, f, undefined, tipo))}
                                        {erroPapel && papelOcupado === "" && erroPapel.indexOf(c.id + ":") === 0 && (
                                          <div style={{ color: "#b91c1c", fontSize: 11 }}>{erroPapel.slice(c.id.length + 1)}</div>
                                        )}
                                        <LinksDaCotacao obra={obraAtual} contas={[c]} prestadores={prestadores} isMobile={isMobile} />
                                      </div>
                                    )}
                                    {/* O histórico é a resposta para "quem mexeu nisso?" — a
                                        mesma conta é do escritório e do cliente. Conta de antes
                                        deste registro não tem histórico, e é isso que ela diz. */}
                                    {registrosDaConta(c).length > 0 && (
                                      <div style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid rgba(38,36,33,0.08)" }}>
                                        <div style={{ fontSize: 11, color: "#6b7280", marginBottom: 3 }}>Histórico</div>
                                        {registrosDaConta(c).slice().reverse().map((r, i) => (
                                          <div key={i} style={{ fontSize: 11.5, color: "#4b5563" }}>{textoDoAto(r)}</div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                              <div style={{ fontSize: 12.5, color: "#111827" }}>
                                {c.vencimento ? new Date(c.vencimento + "T12:00:00").toLocaleDateString("pt-BR") : "a definir"}
                                {c.estimada && c.vencimento ? <div style={{ fontSize: 11, color: "#6b7280", marginTop: 1 }}>prevista</div> : null}
                              </div>
                              <div style={{ fontSize: 12, color: st.forte ? "#111827" : "#4b5563", fontWeight: st.forte ? 700 : 500 }}>{st.label}</div>
                              <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", textAlign: isMobile ? "left" : "right" }}>
                                {/* mês de gestão em que o devolvido passou do recebido */}
                                {c.pago && Number(c.valorPago) < 0
                                  ? <>devolvido {fmtMoedaCtr(Math.abs(Number(c.valorPago)))}</>
                                  : fmtMoedaCtr(c.pago ? (Number(c.valorPago) || c.valor) : c.valor)}
                              </div>
                              {perm.podeEditar ? (
                                <div data-vk-mantem-mes="1" onClick={e => e.stopPropagation()} style={{ display: "flex", gap: 6, justifyContent: isMobile ? "flex-start" : "flex-end" }}>
                                  {parcCartao
                                    ? <span title="Fica paga quando a fatura do cartão é fechada no Fechamento do escritório" style={{ fontSize: 11.5, color: "#6b7280", whiteSpace: "nowrap" }}>pela fatura</span>
                                    : <button data-vk-conta-pagar="1" onClick={() => alternarPagamento(c)} style={isMobile ? C.btnLinhaToque : C.btnLinha}>{c.pago ? "Desfazer"
                                      : perm.isCliente && c.origem === "contrato" && c.prestadorId === "__escritorio__" ? (c.pagamentoInformado ? "Informado" : "Pagar") : "Pagar"}</button>}
                                </div>
                              ) : <div />}
                              {/* como pagar a parcela, à vista na linha (gestão: 1ª no PIX,
                                  demais por boleto) — o cliente copia sem abrir o detalhe */}
                              {/* o cliente informou que pagou: aviso discreto, só para o
                                  escritório, até ele conferir e baixar (o cliente vê "Informado" no botão) */}
                              {!c.pago && c.pagamentoInformado && !perm.isCliente && (
                                <div data-vk-mantem-mes="1" data-vk-pagamento-informado="1" onClick={e => e.stopPropagation()}
                                  style={{ gridColumn: "1 / -1", minWidth: 0, marginTop: -4, fontSize: 11.5, color: "#047857", display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                                  <span>Cliente informou o pagamento{c.pagamentoInformado.data ? ` de ${dataBR(c.pagamentoInformado.data)}` : ""}{Number(c.pagamentoInformado.valor) ? ` · ${fmtMoedaCtr(c.pagamentoInformado.valor)}` : ""} — confira e dê a baixa</span>
                                  {c.pagamentoInformado.comprovante && c.pagamentoInformado.comprovante.url && <LinksDeAnexo transacao={{ anexos: [{ ...c.pagamentoInformado.comprovante, tipo: c.pagamentoInformado.comprovante.tipo || "comprovante" }] }} compacto />}
                                </div>
                              )}
                              {!c.pago && temComoPagar(c) && (
                                <div data-vk-mantem-mes="1" onClick={e => e.stopPropagation()} style={{ gridColumn: "1 / -1", minWidth: 0, marginTop: -4, marginRight: isMobile ? -29 : 0 }}>
                                  <ComoPagarParcela conta={c} isMobile={isMobile} />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
        <div style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 12, padding: "12px 14px", marginTop: 16, background: "#fafafa", fontSize: 12.5, color: "#4b5563", lineHeight: 1.55 }}>
          As parcelas vêm dos contratos salvos e se atualizam quando o contrato muda — o que já foi pago fica como está. O que é pago entra no realizado da obra, ao lado da estimativa do Físico-Financeiro.
        </div>
      </div>
    );
  }

  // A cotação escolhida abre o gerador de contrato já preenchido: ofício
  // vindo da conta do P&L, contratado e valor da proposta vencedora, e o que
  // foi cotado no escopo. Prazo, parcelas e cláusulas seguem sendo do
  // formulário do contrato. Mora aqui porque dois lugares chamam: o cartão
  // da cotação e a lista de cotações aprovadas dentro de Contratos.
  function abrirContratoDaCotacao(dados) {
    if (!dados || !obraAtual) return;
    const novo = {
      ...contratoVazio("empreitadaMaoDeObra", cliente.id, obraAtual.id, dados.tipoId),
      cotacaoId: dados.cotacaoId,
      prestadorId: dados.prestadorId,
      nomeContratado: dados.nomeContratado,
      valor: dados.valor,
    };
    if (dados.escopo || dados.titulo) {
      novo.escopo = [{ titulo: dados.titulo || "Escopo cotado", texto: dados.escopo || "" }];
    }
    // cotada item a item: o contrato já nasce com os itens da proposta
    // escolhida, no texto dela e com o valor de cada um
    if (Array.isArray(dados.itens) && dados.itens.length) {
      novo.itens = dados.itens.map(i => ({ descricao: i.descricao || "", valor: i.valor, inicio: "", previsao: "" }));
    }
    setContratoSalvoEm(0);
    setContratoGerando(novo);
    setView("gerarContrato");
  }

  // Gerar e editar contrato passou a valer também para o cliente; REMOVER
  // continua só do escritório, porque apagar contrato leva as parcelas junto.
  const podeContratar = !!perm.podeGerenciarObra || !!perm.isCliente;

  // Cotação de fornecedor que não assina contrato: as parcelas nascem aqui,
  // direto em contas a pagar, e ficam marcadas com a cotação de origem para o
  // lançamento poder ser desfeito inteiro.
  // As contas E o carimbo na cotação saem na MESMA gravação. Em duas, a
  // segunda parte de uma cópia da obra sem as contas da primeira e as apaga.
  function lancarCotacaoEmContas(dados) {
    if (!obraAtual) return { erro: "Obra não encontrada." };
    // gerar conta a pagar é do escritório; o cliente cota, propõe e escolhe
    if (!perm.podeGerenciarObra) return { erro: "Sem permissão para lançar contas nesta obra." };
    // O pedido entra na mesma fila de números do contrato — quem relança um
    // pedido desfeito reaproveita o número que já era dele.
    // A conta de loja que a Entrada acabou de abrir vem junto com o pedido e
    // entra aqui, na mesma gravação. Gravar as duas em separado não funciona:
    // a segunda parte de `obraAtual`, que ainda é o estado de antes da
    // primeira — ela não enxerga a conta recém-criada, não acha a cotação
    // para pendurar o pedido, e grava a obra por cima SEM a conta. O gasto
    // ficava em contas a pagar e o pedido não existia em lugar nenhum: nem
    // para conferir, nem para apagar.
    const baseCotacoes = (dados.contaNova && !(obraAtual.cotacoes || []).some(c => c && c.id === dados.contaNova.id))
      ? [...(obraAtual.cotacoes || []), dados.contaNova]
      : (obraAtual.cotacoes || []);
    const anterior = baseCotacoes.find(c => c.id === dados.cotacaoId) || {};
    // Conta de loja é outra história: cada pedido ganha o SEU número e se soma
    // aos anteriores; a cotação comum tem um pedido só e reaproveita o dele.
    const ehLoja = dados.modo === "contaLoja";
    // mesma sequência dos lançamentos do escritório (proximoNumeroDoc)
    const numeroPedido = ehLoja
      ? proximoNumeroPedido(data.obras || [], data.lancamentos || [])
      : (anterior.numeroPedido || proximoNumeroPedido(data.obras || [], data.lancamentos || []));
    if (ehLoja) {
      // Editar um pedido é relançá-lo: ele guarda o próprio id e o próprio
      // número, as contas antigas saem e as novas entram no lugar.
      const jaExiste = (anterior.pedidos || []).find(x => x && x.id === (dados.pedido || {}).id);
      if (jaExiste) {
        const trava = podeMexerNoPedido(obraAtual.contasPagar || [], jaExiste.id);
        if (!trava.pode) return { erro: trava.motivo };
      }
      const pedido = { ...(dados.pedido || {}), numero: (jaExiste && jaExiste.numero) || numeroPedido,
        lancadoEm: dados.lancadoEm || new Date().toISOString(), lancadoPor: dados.lancadoPor || "" };
      const contas = numerarContas(contasDaCotacao({ ...dados, numeroPedido: pedido.numero, pedido }, uid),
        obras, lancamentosDoEscritorio(data));
      if (!contas.length) return { erro: "O pedido está sem itens com valor." };
      // regra da base: nenhum item sem etapa
      if (contas.some(c => c && !c.etapa)) return { erro: "Falta a etapa da obra em algum item. Escolha a etapa antes de lançar." };
      const lista = baseCotacoes.map(c => c.id !== dados.cotacaoId ? c : ({
        ...c,
        pedidos: jaExiste
          ? (c.pedidos || []).map(x => (x && x.id === pedido.id ? pedido : x))
          : [...(c.pedidos || []), pedido],
        contaGeradaId: c.contaGeradaId || contas[0].id,
        lancadoEm: pedido.lancadoEm, lancadoPor: pedido.lancadoPor,
        pagamento: { ...(c.pagamento || {}), modo: "contaLoja" },
      }));
      const restantes = jaExiste
        ? removerContasDoPedido(obraAtual.contasPagar || [], pedido.id)
        : (obraAtual.contasPagar || []);
      // A cotação que virou este pedido fecha apontando para ele — na mesma
      // gravação, senão a segunda parte partiria de uma cópia sem a primeira.
      const origemId = pedido.cotacaoOrigemId || "";
      const comOrigem = !origemId ? lista : lista.map(x => x.id !== origemId ? x : ({
        ...x,
        pedidoNaLoja: { contaLojaId: dados.cotacaoId, pedidoId: pedido.id, numero: pedido.numero,
          numeroLoja: pedido.numeroLoja || "", em: pedido.lancadoEm, por: pedido.lancadoPor },
      }));
      // Papel que já foi pago nasce baixado: numa gravação só, senão ficaria
      // um instante em "a pagar" e o P&L do mês piscaria com um custo em aberto
      // que nunca existiu.
      const todas = [...restantes, ...contas];
      const finais = pedido.jaPago && pedido.pagoEm
        ? baixarPedidos(todas, [pedido.id], { pagoEm: pedido.pagoEm }, quemSou()).contas
        : todas;
      const comLoja = { ...obraAtual, contasPagar: finais, cotacoes: comOrigem };
      // Papel que nasce pago é uma baixa como outra qualquer: o preço do
      // catálogo aprende e o extrato do escritório recebe — na mesma gravada
      // da obra, senão uma sobrescreve a outra.
      gravarObras(obras.map(o => o.id === obraAtual.id ? comLoja : o));
      setObraSelecionada(comLoja);
      return { primeiraContaId: contas[0].id, quantas: contas.length, gravado: true };
    }
    const novas = numerarContas(contasDaCotacao({ ...dados, numeroPedido }, uid),
      obras, lancamentosDoEscritorio(data));
    if (!novas.length) return { erro: "A proposta escolhida está sem valor." };
    // regra da base: nenhum item sem etapa — a etapa vem da cotação
    if (novas.some(c => c && !c.etapa)) return { erro: "Escolha a etapa da obra nesta cotação antes de lançar." };
    const cotacoes = (obraAtual.cotacoes || []).map(c => c.id !== dados.cotacaoId ? c : ({
      ...c,
      numeroPedido,
      contaGeradaId: novas[0].id,
      lancadoEm: dados.lancadoEm || new Date().toISOString(),
      lancadoPor: dados.lancadoPor || "",
      // o acerto fica na cotação; as contas são a execução dele
      pagamento: planoDoLancamento({ ...dados, numeroPedido }),
    }));
    const atualizada = { ...obraAtual, contasPagar: [...(obraAtual.contasPagar || []), ...novas], cotacoes };
    // Quase sempre nascem em aberto; quando alguma já vem paga, atravessa.
    gravarObras(obras.map(o => o.id === obraAtual.id ? atualizada : o));
    setObraSelecionada(atualizada);
    return { primeiraContaId: novas[0].id, quantas: novas.length, gravado: true };
  }

  // Apagar um pedido da conta de loja: some o pedido e somem as contas dele.
  // Item já pago trava a operação inteira — o gasto não pode sumir da obra.
  function excluirPedidoDaLoja(cotacaoId, pedidoId) {
    if (!obraAtual) return { erro: "Obra não encontrada." };
    if (!perm.podeGerenciarObra) return { erro: "Sem permissão para apagar pedidos nesta obra." };
    const trava = podeMexerNoPedido(obraAtual.contasPagar || [], pedidoId);
    if (!trava.pode) return { erro: trava.motivo };
    const semPedido = (obraAtual.cotacoes || []).map(c => c.id !== cotacaoId ? c : ({
      ...c, pedidos: (c.pedidos || []).filter(x => x && x.id !== pedidoId),
    }));
    // a cotação que tinha virado este pedido deixa de apontar para ele (como
    // no apagar da lista de pedidos), senão fica travada em "Virou pedido na loja"
    const cotacoes = typeof soltarPedidoNaLoja === "function"
      ? soltarPedidoNaLoja(semPedido, { pedidoIds: [pedidoId] }) : semPedido;
    const atualizada = { ...obraAtual,
      contasPagar: removerContasDoPedido(obraAtual.contasPagar || [], pedidoId), cotacoes };
    gravarObras(obras.map(o => o.id === obraAtual.id ? atualizada : o));
    setObraSelecionada(atualizada);
    return { gravado: true };
  }

  // Despesa paga lida pela Entrada: empreiteiro, mão de obra, taxa, aluguel.
  // Dois desfechos, uma gravada só. Se a pessoa apontou a parcela de
  // contrato, é ela que recebe a baixa — o contrato anda e o gasto não se
  // conta duas vezes. Se não, abre-se uma conta avulsa que já nasce baixada,
  // porque o dinheiro saiu antes de a conta existir.
  //
  // Nos dois casos a escrita passa por `gravarContas`, e por isso o preço do
  // catálogo e o extrato do escritório ficam sabendo sem ninguém avisar.
  // A tela única da Entrada: itens com catálogo, etapa e conta, a pagar
  // (um boleto ou várias parcelas) ou pago (à vista ou no cartão). Vira
  // contas na obra numa gravação só, pelo `gravarContas` — e por isso a
  // ponte para o escritório, o preço do catálogo e o aviso da baixa vêm
  // junto, sem ninguém chamar.
  function lancarEntradaDaObra(l, anexo) {
    if (!obraAtual) return { erro: "Obra não encontrada." };
    if (!perm.podeGerenciarObra) return { erro: "Sem permissão para lançar nesta obra." };
    const contas = obraAtual.contasPagar || [];
    const nota = String((l || {}).numeroNota || "").trim();
    if (nota && (l || {}).prestadorId && contas.some(c => c && c.numeroNota === nota && c.prestadorId === l.prestadorId)) {
      return { erro: `A nota nº ${nota} desse fornecedor já está lançada nesta obra.` };
    }
    const ja = typeof papelJaLancado === "function" ? papelJaLancado(data.obras || [], l) : null;
    if (ja) {
      const ondeJa = ja.obraId === obraAtual.id ? "nesta obra" : `em ${ja.obraNome || "outra obra"}`;
      return { erro: `${ja.por === "chave" ? "Essa nota (mesma chave)" : "Esse Pix (mesmo ID)"} já está lançado ${ondeJa}${ja.ref ? ` — ref ${ja.ref}` : ""}.` };
    }
    // A prazo numa loja que tem conta aberta nesta obra: é mais um pedido da
    // conta dela — soma na fatura e aparece na lista de pedidos da loja.
    const contaLoja = l.situacao === "apagar" && l.contaLojaId
      ? (obraAtual.cotacoes || []).find(c => c && c.id === l.contaLojaId && c.contaLoja && c.status !== "encerrada") : null;
    if (contaLoja && typeof pedidoDaEntrada === "function") {
      const pedido = pedidoDaEntrada(l, contaLoja.prazoLoja);
      const nLoja = String(pedido.numeroLoja || "").replace(/\s/g, "");
      if (nLoja && ((contaLoja.pedidos || []).some(x => x && String(x.numeroLoja || "").replace(/\s/g, "") === nLoja)
        || contas.some(c => c && c.prestadorId === l.prestadorId && String(c.numeroLoja || "").replace(/\s/g, "") === nLoja))) {
        return { erro: `O pedido nº ${pedido.numeroLoja} dessa loja já está lançado nesta obra.` };
      }
      if (anexo && anexo.url) pedido.anexo = { ...anexo, tipo: "pedido" };
      const r = lancarCotacaoEmContas({ cotacaoId: contaLoja.id, obraId: obraAtual.id, modo: "contaLoja", pedido,
        contaId: contaLoja.contaId || "material", prestadorId: l.prestadorId || contaLoja.lojaId || "",
        favorecido: l.favorecido || contaLoja.titulo || "", descricao: contaLoja.titulo || "Compra",
        lancadoEm: new Date().toISOString(), lancadoPor: quemSou() });
      if (r && r.erro) return r;
      return { gravado: true, quantas: r.quantas, contaLoja: contaLoja.titulo || l.favorecido || "loja",
        numeroLoja: pedido.numeroLoja || "", vencimento: pedido.vencimento,
        valor: Math.round(itensRateados(pedido).reduce((t, i) => t + (Number(i.valor) || 0), 0) * 100) / 100 };
    }
    const pg = (l || {}).pagamento || {};
    const rcE = l.situacao === "pago" ? cartaoDoPagamento(pg.forma, pg.cartaoId, pg.novoCartao) : { cartao: null, extra: null };
    if (rcE.erro) return { erro: rcE.erro };
    const cartao = rcE.cartao;
    const numeroDoc = typeof proximaReferencia === "function" ? proximaReferencia(obras, lancamentosDoEscritorio(data)) : "";
    const novas = contasDaEntrada(l, { obraId: obraAtual.id, numeroDoc, quem: quemSou(), novoId: uid,
      anexo, cartao, planoDoCartao: pagamentoNoCartao });
    if (!novas.length) return { erro: "Nenhum item com valor." };
    // pago à vista num mês já fechado no escritório: a conta gravava paga e
    // o lançamento nunca chegava (a ponte recusava, e não tenta de novo)
    const travaE = mesFechadoNaBaixa(novas);
    if (travaE) return { erro: travaE };
    gravarContas([...contas, ...novas], obraAtual.id, rcE.extra);
    return { gravado: true, quantas: novas.length, ref: numeroDoc,
      valor: Math.round(novas.reduce((t, c) => t + (Number(c.valor) || 0), 0) * 100) / 100 };
  }

  // Trocar, tirar ou pôr um papel numa conta já lançada. O papel é da
  // compra, não do item: vale para todas as contas que já o têm (trocar,
  // tirar) ou para todas da mesma referência (pôr).
  async function mexerNoPapel(conta, acao, antigo, arquivo, idsAlvo, tipo) {
    if (!perm.podeGerenciarObra || !conta) return;
    setErroPapel(""); setPapelOcupado(conta.id);
    try {
      let novo = null;
      if (arquivo) {
        const up = await enviarAnexo(arquivo, "comprovante_pagamento");
        novo = { ...up, tipo: tipo || (antigo && antigo.tipo) || "comprovante" };
      }
      const obra = obraAtualRef.current;
      if (!obra) return;
      const mesmo = (a) => !!antigo && !!a && (antigo.public_id ? a.public_id === antigo.public_id : a.url === antigo.url);
      const alvo = (c) => (acao === "anexar"
        ? (idsAlvo ? idsAlvo.indexOf(c.id) >= 0 : (conta.numeroDoc ? c.numeroDoc === conta.numeroDoc : c.id === conta.id))
        : anexosDaTransacao(c).some(mesmo));
      const quem = quemSou();
      const novas = (obra.contasPagar || []).map((c) => {
        if (!c || !alvo(c)) return c;
        let lista = anexosDaTransacao(c);
        if (acao === "tirar") lista = lista.filter((a) => !mesmo(a));
        else if (acao === "trocar") lista = lista.map((a) => (mesmo(a) ? novo : a));
        else lista = lista.concat([novo]);
        const ato = acao === "tirar" ? "comprovanteRemovido" : (novo && (novo.tipo === "nota" || novo.tipo === "entrega" || novo.tipo === "boleto") ? novo.tipo : "comprovante");
        return registrarAto(comAnexos(c, lista), ato, quem, undefined, ((acao === "tirar" ? antigo : novo) || {}).nome || "");
      });
      gravarContas(novas, obra.id);
    } catch (e) {
      setErroPapel(conta.id + ":O papel não subiu: " + ((e && e.message) || "erro"));
    } finally {
      setPapelOcupado("");
    }
  }

  // Papéis em lote: cada papel já subiu; aqui ele entra na lista de anexos
  // das contas da referência escolhida. A chave da nota e o ID do Pix vão
  // junto — é o que impede o mesmo papel de entrar duas vezes depois.
  function anexarPapeisEmLote(pacote) {
    if (!obraAtual) return { erro: "Obra não encontrada." };
    if (!perm.podeGerenciarObra) return { erro: "Sem permissão para anexar nesta obra." };
    const quem = quemSou();
    const porConta = new Map();
    for (const p of pacote || []) for (const id of p.contaIds || []) {
      if (!porConta.has(id)) porConta.set(id, []);
      porConta.get(id).push(p);
    }
    if (!porConta.size) return { erro: "Nenhuma conta escolhida." };
    const contas = obraAtual.contasPagar || [];
    const novas = contas.map((c) => {
      const ps = c && porConta.get(c.id);
      if (!ps) return c;
      let lista = anexosDaTransacao(c);
      let n = c;
      for (const p of ps) {
        if (!p.anexo || lista.some((a) => a && a.public_id && a.public_id === p.anexo.public_id)) continue;
        lista = lista.concat([p.anexo]);
        n = registrarAto(n, p.anexo.tipo === "nota" ? "nota" : "comprovante", quem, undefined, p.anexo.nome || "");
        if (p.chaveNota && !n.chaveNota) n = { ...n, chaveNota: p.chaveNota };
        if (p.idTransacao && !n.idTransacao) n = { ...n, idTransacao: p.idTransacao };
      }
      return comAnexos(n, lista);
    });
    gravarContas(novas, obraAtual.id);
    return { gravado: true };
  }

  // Boletos com IA: cada boleto já subiu (só a página dele); aqui ele entra
  // na parcela com a linha digitável, que é o que o cliente copia para pagar
  function aplicarBoletos(prontos) {
    if (!obraAtual) return { erro: "Obra não encontrada." };
    if (!perm.podeGerenciarObra) return { erro: "Sem permissão para anexar nesta obra." };
    const quem = quemSou();
    const porConta = new Map((prontos || []).map((p) => [p.contaId, p]));
    const novas = (obraAtual.contasPagar || []).map((c) => {
      const p = c && porConta.get(c.id);
      if (!p) return c;
      // o mesmo boleto de novo não duplica; um boleto novo troca o anterior
      if (c.boletoDados && c.boletoDados.linhaDigitavel && c.boletoDados.linhaDigitavel === p.boletoDados.linhaDigitavel) return c;
      const lista = anexosDaTransacao(c).filter((a) => !(a && a.tipo === "boleto" && c.boletoDados)).concat([p.anexo]);
      return { ...comAnexos(registrarAto(c, "boleto", quem, undefined, p.anexo.nome || ""), lista), boletoDados: p.boletoDados };
    });
    gravarContas(novas, obraAtual.id);
    return { gravado: true };
  }

  function lancarDespesaDaEntrada(d) {
    if (!obraAtual) return { erro: "Obra não encontrada." };
    if (!perm.podeGerenciarObra) return { erro: "Sem permissão para lançar nesta obra." };
    const valor = numeroDeCampo(d.valor) || 0;
    if (!(valor > 0)) return { erro: "Informe o valor pago." };
    if (!d.pagoEm) return { erro: "Informe a data do pagamento." };
    const quem = quemSou();
    const baixa = { pagoEm: d.pagoEm, valorPago: valor, comprovante: d.comprovante || null };
    const contas = obraAtual.contasPagar || [];

    if (d.parcelaId) {
      const alvo = contas.find(c => c && c.id === d.parcelaId);
      if (!alvo) return { erro: "Não achei essa parcela — ela pode ter sido baixada por outro caminho." };
      if (alvo.pago) return { erro: "Essa parcela já está baixada." };
      const rcP = cartaoDoPagamento(d.forma, d.cartaoId, d.novoCartao);
      if (rcP.erro) return { erro: rcP.erro };
      const cartaoP = rcP.cartao;
      let pagaP = { ...contaPaga(alvo, baixa, quem), formaPagamento: cartaoP ? "cartao" : (d.forma === "permuta" ? "permuta" : "avista"),
        ...(!cartaoP && d.forma === "permuta" ? { permutaServicos: d.permutaServicos || [] } : {}) };
      if (cartaoP) {
        const plano = pagamentoNoCartao(pagaP, cartaoP, { pagoEm: d.pagoEm, valorPago: valor, parcelas: d.parcelas });
        if (plano) pagaP = { ...pagaP, ...plano };
      }
      const travaP = mesFechadoNaBaixa([pagaP]);
      if (travaP) return { erro: travaP };
      gravarContas(contas.map(c => c.id === alvo.id ? pagaP : c), obraAtual.id, rcP.extra);
      return { gravado: true, parcela: true, favorecido: alvo.favorecido || d.favorecido || "" };
    }

    const q = numeroDeCampo(d.quantidade) || 0;
    const ligarConta = typeof comPadraoDaConta === "function" ? comPadraoDaConta : (x) => x;
    const nova = numerarContas([registrarAto(ligarConta({ ...contaAvulsaVazia(obraAtual.id),
      contaId: d.contaId || "material",
      prestadorId: d.prestadorId || d.favorecidoId || "",
      favorecido: d.favorecido || "",
      descricao: String(d.descricao || "").trim() || "Pagamento a " + (d.favorecido || "prestador"),
      // a corrente: o que foi comprado, quanto, em que etapa — é o que liga
      // esta despesa ao orçado e ao custo por etapa
      insumoCodigo: d.insumoCodigo || "",
      quantidade: q || "",
      unidade: d.unidade || "",
      unitario: q > 0 ? Math.round((valor / q) * 100) / 100 : "",
      etapa: d.etapa || "",
      grupoMaterial: d.grupoMaterial || "",
      numeroNota: d.documento || "",
      valor, vencimento: d.pagoEm }), "criada", quem)],
      obras, lancamentosDoEscritorio(data))[0];
    // Como o dinheiro saiu. No cartão o custo da obra fica nesta data, mas o
    // plano de parcelas vai junto — é por ele que a fatura acha a compra, e
    // é ele que impede a ponte de mandar a compra para o escritório agora.
    const rcD = cartaoDoPagamento(d.forma, d.cartaoId, d.novoCartao);
    if (rcD.erro) return { erro: rcD.erro };
    const cartao = rcD.cartao;
    let paga = { ...contaPaga(nova, baixa, quem), formaPagamento: cartao ? "cartao" : (d.forma === "permuta" ? "permuta" : "avista"),
      ...(!cartao && d.forma === "permuta" ? { permutaServicos: d.permutaServicos || [] } : {}) };
    if (cartao) {
      const plano = pagamentoNoCartao(paga, cartao, { pagoEm: d.pagoEm, valorPago: valor, parcelas: d.parcelas });
      if (plano) paga = { ...paga, ...plano };
    }
    const travaD = mesFechadoNaBaixa([paga]);
    if (travaD) return { erro: travaD };
    gravarContas(contas.concat([paga]), obraAtual.id, rcD.extra);
    return { gravado: true, contaId: nova.id, favorecido: d.favorecido || "", cartao: !!cartao };
  }

  // Recalibrar as entregas de um pedido sem sair da cotação: é lá que se
  // olha o combinado com o fornecedor, e é lá que se descobre que a entrega
  // mudou de data. As contas a pagar são as mesmas — só quem as move muda.
  function recalibrarPedidoDaCotacao(cotacaoId, datas) {
    if (!obraAtual) return { erro: "Obra não encontrada." };
    const agora = new Date().toISOString();
    const contasNovas = recalibrarContasDoPedido(obraAtual.contasPagar || [], datas, quemSou(), agora);
    if (assinaturaContas(contasNovas) === assinaturaContas(obraAtual.contasPagar || [])) {
      return { erro: "Nenhuma data mudou." };
    }
    const cotacoes = (obraAtual.cotacoes || []).map(c => c.id !== cotacaoId ? c
      : ({ ...c, recalibradoPor: quemSou(), recalibradoEm: agora }));
    const atualizada = { ...obraAtual, contasPagar: contasNovas, cotacoes };
    gravarObras(obras.map(o => o.id === obraAtual.id ? atualizada : o));
    setObraSelecionada(atualizada);
    return { gravado: true };
  }

  function desfazerLancamentoDaCotacao(cotacaoId) {
    if (!obraAtual) return { erro: "Obra não encontrada." };
    // mexer em contas a pagar é do escritório
    if (!perm.podeGerenciarObra) return { erro: "Sem permissão para desfazer lançamentos nesta obra." };
    // Com parcela paga, desfazer limpava o `contaGeradaId` e relançar gerava
    // o total de novo por cima do que já saiu. Desfaz-se o pagamento antes.
    const trava = podeDesfazerLancamento({ id: cotacaoId }, obraAtual.contasPagar || []);
    if (!trava.pode) return { erro: trava.motivo };
    const restantes = removerContasDaCotacao(obraAtual.contasPagar || [], cotacaoId);
    const cotacoes = (obraAtual.cotacoes || []).map(c => c.id !== cotacaoId ? c
      : ({ ...c, contaGeradaId: "", lancadoEm: "", lancadoPor: "" }));
    const atualizada = { ...obraAtual, contasPagar: restantes, cotacoes };
    gravarObras(obras.map(o => o.id === obraAtual.id ? atualizada : o));
    setObraSelecionada(atualizada);
    return { gravado: true };
  }

  if (view === "contratosDaObra" && obraSelecionada) {
    const contratosDaObra = contratos.filter(c => c.obraId === obraSelecionada.id);
    // Gestão de obra: um botão — partes do cliente e do escritório, endereço da
    // obra, texto do modelo de gerenciamento; condições e alterações com a IA
    const ehGestao = (c) => c && c.modelo === "gerenciamentoObra" && c.prestadorId === ID_PRESTADOR_ESCRITORIO;
    const abrirGestao = () => {
      const existente = contratosDaObra.find(ehGestao);
      setGestaoAberta(existente || { ...contratoVazio("gerenciamentoObra", cliente.id, obraSelecionada.id, "gestaoObra"),
        prestadorId: ID_PRESTADOR_ESCRITORIO, nomeContratado: (data.escritorio && data.escritorio.nome) || "", referenciaObra: obraSelecionada.nome || "", status: "ativo",
        // a praxe do escritório: 1ª parcela no PIX na assinatura, as demais por boleto
        meioPrimeiraParcela: "pix", primeiraNaAssinatura: true });
    };
    const gravarContratoDeGestao = (g) => {
      const prest = prestadorDoEscritorio(data.escritorio, g.assinanteId);
      const agora = new Date().toISOString();
      const existe = contratos.some(c => c.id === g.id);
      const esc = data.escritorio || {};
      const novo = { ...g, nomeContratado: prest ? prest.nome : g.nomeContratado,
        // a chave PIX do escritório vai para a parcela paga no PIX (botão de copiar nas contas)
        pixRecebedor: { chave: esc.pixChave || "", tipo: esc.pixTipo || "", beneficiario: esc.nome || "" },
        numeroContrato: g.numeroContrato || proximoNumeroContrato(data.obras || [], data.lancamentos || []),
        atualizadoEm: agora, salvoPor: quemSou(), salvoEm: agora,
        ...(existe ? {} : { criadoPor: g.criadoPor || quemSou(), criadoEm: g.criadoEm || agora }) };
      const lista = existe ? contratos.map(c => c.id === novo.id ? novo : c) : [...contratos, novo];
      // como no gerador: o contrato alimenta as contas da obra na mesma gravação
      const contas = sincronizarContasDoContrato(contasDaObra, { ...novo, obraId: obraSelecionada.id });
      save({
        ...data,
        obras: mesclarPorCliente(data.obras, cliente.id,
          contratosNasObras(obras, lista, cliente.id, obraSelecionada.id)
            .map(o => o.id === obraSelecionada.id ? { ...o, contasPagar: contas } : o)),
        contratos: (data.contratos || []).filter(c => c.clienteId !== cliente.id),
      });
      return novo;
    };
    // O contrato nasce da cotação aprovada, e é aqui que se geram contratos —
    // então a fila de aprovadas fica à vista, sem ter que voltar em Cotações.
    const prontas = podeContratar
      ? cotacoesProntasParaContrato(obraAtual.cotacoes || [], obraAtual.aprovacoesCotacao || [], contratos)
      : [];
    return (
      <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "16px", marginBottom: 20 }}>
        <button onClick={() => setView("detalheObra")} style={{ ...C.btnGhost, marginBottom: 16, fontSize: 12 }}>← Voltar</button>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Contratos</div>
            <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 2 }}>{obraSelecionada.nome}</div>
          </div>
        </div>

        {prontas.length > 0 && (
          <div style={{ border: "1px solid rgba(4,116,244,0.22)", background: "#eef5ff", borderRadius: 12, padding: "12px 14px", marginBottom: 16 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: "#111827", marginBottom: 2 }}>
              {prontas.length === 1 ? "1 cotação aprovada, pronta para virar contrato" : `${prontas.length} cotações aprovadas, prontas para virar contrato`}
            </div>
            <div style={{ fontSize: 11.5, color: "#4b5563", marginBottom: 10 }}>
              O contrato já abre preenchido com o fornecedor e o valor da proposta escolhida.
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {prontas.map(cot => {
                const dados = dadosDoContratoDaCotacao(cot);
                if (!dados) return null;
                return (
                  <div key={cot.id} style={{ background: "#fff", border: "1px solid rgba(38,36,33,0.12)", borderRadius: 10, padding: "10px 12px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: "#111827" }}>{cot.titulo || "Cotação sem nome"}</div>
                      <div style={{ fontSize: 11.5, color: "#4b5563", marginTop: 1 }}>
                        {dados.nomeContratado || "Sem fornecedor"} · {fmtMoedaCtr(dados.valor)}
                      </div>
                    </div>
                    <button onClick={() => abrirContratoDaCotacao(dados)} style={{ ...C.btn, fontSize: 12, padding: "7px 14px" }}>Gerar contrato</button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {contratosDaObra.length === 0 ? (
          <div style={{ padding: "20px", textAlign: "center", color: "#4b5563", fontSize: 12.5, border: "1px dashed rgba(38,36,33,0.18)", borderRadius: 9, background: "#fafafa" }}>
            Nenhum contrato nesta obra. {podeContratar && <button onClick={() => { setContratoGerando(contratoVazio("empreitadaMaoDeObra", cliente.id, obraSelecionada.id)); setView("gerarContrato"); }} style={{ background: "transparent", border: "none", color: AZUL_VK, cursor: "pointer", padding: 0, fontSize: 12.5, fontFamily: "inherit", textDecoration: "underline" }}>Gerar o primeiro contrato</button>}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
            {contratosDaObra.map(contrato => {
              const sts = statusContrato[contrato.status] || statusContrato.ativo;
              return (
                <div key={contrato.id} style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 12, padding: "12px", display: "flex", justifyContent: "space-between", alignItems: "start", gap: 10, flexWrap: isMobile ? "wrap" : "nowrap" }}>
                  <div style={{ flex: 1, minWidth: isMobile ? "100%" : 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>
                      {contrato.numeroContrato ? <span style={{ color: "#4b5563", fontWeight: 500 }}>{`Contrato ${contrato.numeroContrato} · `}</span> : null}
                      {contrato.nomeContratado}
                    </div>
                    <div style={{ fontSize: 11, color: "#4b5563", marginTop: 6, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                      {/* o tipo do contrato em destaque — a gestão de obra, do escritório, em azul */}
                      {ehGestao(contrato)
                        ? <span data-vk-contrato-tipo="gestao" style={{ fontSize: 11.5, fontWeight: 700, color: AZUL_VK, background: "#eef5ff", border: "1px solid rgba(4,116,244,0.30)", borderRadius: 999, padding: "2px 10px", letterSpacing: 0.2 }}>Gestão de Obra</span>
                        : tipoProfissional(contrato.tipoProfissional) && <span data-vk-contrato-tipo="1" style={{ fontSize: 11.5, fontWeight: 600, color: "#374151", background: "#f3f4f6", border: "1px solid rgba(38,36,33,0.12)", borderRadius: 999, padding: "2px 10px" }}>{tipoProfissional(contrato.tipoProfissional).nome}</span>}
                      <span style={{ fontSize: 12, color: "#111827", fontWeight: 600 }}>{sts.label}</span>
                      {contrato.valor && <span>R$ {parseFloat(contrato.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>}
                      {contrato.dataVencimento && <span>Vence: {new Date(contrato.dataVencimento).toLocaleDateString("pt-BR")}</span>}
                    </div>
                    {contrato.descricaoServico && <div style={{ fontSize: 11, color: "#4b5563", marginTop: 6 }}>{contrato.descricaoServico}</div>}
                    {aceiteDoContrato(contrato.id) && (
                      <div style={{ fontSize: 11.5, color: AZUL_VK, marginTop: 6, fontWeight: 600 }}>
                        Aceite de {textoUtf8Recuperado(aceiteDoContrato(contrato.id).por)} em {new Date(aceiteDoContrato(contrato.id).em).toLocaleDateString("pt-BR")}
                      </div>
                    )}
                    {/* Quem gerou, quem salvou por último, quem escorregou as
                        datas. Contrato gerado antes disto existir aparece sem
                        a linha — carimbo retroativo seria invenção. */}
                    {(textoAutoria(contrato) || contrato.recalibradoPor) && (
                      <div style={{ fontSize: 11, color: "#6b7280", marginTop: 6 }}>
                        {textoAutoria(contrato)}
                        {contrato.recalibradoPor ? `${textoAutoria(contrato) ? " · " : ""}datas recalibradas por ${nomeGravado(contrato.recalibradoPor)}${dataCurta(contrato.recalibradoEm) ? ` em ${dataCurta(contrato.recalibradoEm)}` : ""}` : ""}
                      </div>
                    )}
                  </div>
                  {(podeContratar || contrato.gerado) && (
                    <div style={{ display: "flex", gap: 6, flexShrink: 0, flexWrap: "wrap" }}>
                      {contrato.gerado && <button onClick={() => { if (ehGestao(contrato)) { setGestaoAberta(contrato); return; } setContratoAberto(contrato); setView("verContrato"); }} style={{ ...C.btnSec, fontSize: 12, padding: "6px 12px" }}>Abrir</button>}
                      {/* A cotação do contrato: a que ele gerou, a aberta a
                          partir dele, ou uma nova com o contratado como
                          primeira proposta — para pôr os concorrentes ao lado. */}
                      {perm.podeGerenciarObra && typeof cotacaoDoContrato === "function"
                        && contrato.tipoProfissional !== "gestaoObra" && contrato.prestadorId !== "__escritorio__" && (() => {
                        const existente = cotacaoDoContratoExistente((obraAtual && obraAtual.cotacoes) || [], contrato);
                        return (
                          <button data-vk-cotacao-do-contrato="1" style={{ ...C.btnSec, fontSize: 12, padding: "6px 12px" }}
                            title={existente ? "Abrir a cotação deste contrato" : "Abrir uma cotação com este contrato como primeira proposta, para comparar com outros"}
                            onClick={() => {
                              let id = existente && existente.id;
                              if (!id) {
                                const nova = cotacaoDoContrato(contrato, obraAtual.id);
                                id = nova.id;
                                gravarObras(obras.map(o => (o.id === obraAtual.id ? { ...o, cotacoes: [...(o.cotacoes || []), nova] } : o)));
                              }
                              setCotacaoInicialId(id);
                              setView("cotacoesObra");
                            }}>{existente ? "Ver cotação" : "Abrir cotação"}</button>
                        );
                      })()}
                      {podeContratar && !(ehGestao(contrato) && !perm.podeGerenciarObra) && <button onClick={() => { if (contrato.gerado) { setContratoSalvoEm(0); setContratoGerando(contrato); setView("gerarContrato"); } else setFormContrato(contrato); }} style={{ ...C.btnSec, fontSize: 12, padding: "6px 12px" }}>Editar</button>}
                      {perm.podeGerenciarObra && <button onClick={() => { dialogo.confirmar({ titulo: "Remover contrato?", mensagem: "Esta ação não pode ser desfeita.", confirmar: "Remover", destrutivo: true }).then(ok => { if (ok) {
                        const restantes = contratos.filter(c => c.id !== contrato.id);
                        save({ ...data,
                          obras: mesclarPorCliente(data.obras, cliente.id,
                            contratosNasObras(obras, restantes, cliente.id, obraSelecionada.id)
                              .map(o => o.id === obraSelecionada.id ? { ...o, contasPagar: removerContasDoContrato(contasDaObra, contrato.id) } : o)),
                          contratos: (data.contratos || []).filter(c => c.clienteId !== cliente.id) });
                      } }); }} style={{ ...C.btnGhost, color: "#dc2626", fontSize: 12 }}>Remover</button>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {gestaoAberta && typeof ModalContratoDeGestao === "function" && (
          <ModalContratoDeGestao contrato={gestaoAberta} obra={obraAtual || obraSelecionada} data={data} isMobile={isMobile}
            aoGravarContrato={gravarContratoDeGestao} onClose={() => setGestaoAberta(null)} somenteLeitura={!perm.podeGerenciarObra} />
        )}
        {podeContratar && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
            {/* o contrato de gestão é do escritório: o cliente só abre e imprime (em "Abrir") */}
            {perm.podeGerenciarObra && <button data-vk-gestao-obra="1" style={{ ...C.btn, flex: 1, minWidth: 200, background: AZUL_VK }} onClick={abrirGestao}>
              {contratosDaObra.some(ehGestao) ? "Gestão de Obra · abrir o contrato" : "Gestão de Obra"}</button>}
            <button style={{ ...C.btn, flex: 1, minWidth: 200 }} onClick={() => { setContratoSalvoEm(0); setContratoGerando(contratoVazio("empreitadaMaoDeObra", cliente.id, obraSelecionada.id, "")); setView("gerarContrato"); }}>📄 Gerar contrato</button>
            <button style={{ ...C.btnSec, flex: 1, minWidth: 160 }} onClick={() => { setFormContrato({ id: uid(), clienteId: cliente.id, obraId: obraSelecionada.id, nomeContratado: "", descricaoServico: "", valor: "", dataAssinatura: "", dataVencimento: "", status: "ativo", observacoes: "" }); setView("formContrato"); }}>+ Só registrar contrato</button>
          </div>
        )}
      </div>
    );
  }

  if (view === "orcamentoObra" && obraSelecionada) {
    return (
      <OrcamentoObraView
        // a obra como está gravada agora (a cópia da abertura não sabe das
        // contas pagas e dos contratos feitos depois — salvar a partir dela
        // os apagava)
        obra={obraAtual}
        obras={obras}
        data={data}
        save={save}
        onObraAtualizada={setObraSelecionada}
        isMobile={isMobile}
        onVoltar={() => setView("detalheObra")}
      />
    );
  }

  if (view === "cotacoesObra" && obraSelecionada) {
    return (
      <>
      <AvisoDoExtrato aviso={avisoExtrato} aoFechar={() => setAvisoExtrato(null)} fmtBRL={fmtMoedaCtr} />
      <CotacoesObraView
        obra={obraAtual}
        obras={obras}
        data={data}
        save={save}
        onObraAtualizada={setObraSelecionada}
        isMobile={isMobile}
        usuario={perm.usuario}
        onVoltar={() => { setAbrirEntrada(false); setCotacaoInicialId(""); setView("detalheObra"); }}
        abrirEntrada={abrirEntrada} entradaInicial={entradaInicial} cotacaoInicialId={cotacaoInicialId}
        onGerarContrato={abrirContratoDaCotacao}
        onLancarContas={lancarPedidoNoMesAberto}
        onLancarDespesa={lancarDespesaDaEntrada}
        onLancarEntrada={lancarEntradaDaObra}
        onDesfazerLancamento={desfazerLancamentoDaCotacao}
        onRecalibrarPedido={recalibrarPedidoDaCotacao} onExcluirPedido={excluirPedidoDaLoja}
        onAbrirPortal={typeof PortalEmpreiteiroDaObra === "function" && perm.podeGerenciarObra && !perm.isCliente ? () => setView("empreiteirosObra") : null}
      />
      </>
    );
  }

  if (view === "cronogramaObra" && obraSelecionada) {
    return (
      <CronogramaObraView
        // a obra como está gravada agora (a cópia da abertura não sabe das
        // contas pagas e dos contratos feitos depois — salvar a partir dela
        // os apagava)
        obra={obraAtual}
        obras={obras}
        data={data}
        save={save}
        onObraAtualizada={setObraSelecionada}
        isMobile={isMobile}
        onVoltar={() => setView("detalheObra")}
        onIrParaOrcamento={() => setView("orcamentoObra")}
      />
    );
  }

  // ── Base de dados da obra: uma linha por item, como a planilha ──
  if (view === "baseObra" && obraSelecionada) {
    return (
      <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "16px", marginBottom: 20 }}>
        <button onClick={() => setView("detalheObra")} style={{ ...C.btnGhost, marginBottom: 12, fontSize: 12 }}>← Voltar</button>
        <div style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>Base de dados</div>
        <div style={{ fontSize: 12, color: "#4b5563", marginTop: 2, marginBottom: 14 }}>{obraAtual.nome} · cada item de cada nota, com etapa, conta e datas</div>
        <BaseDeDados obras={[obraAtual]} clientes={data.clientes || []} prestadores={prestadores}
          modulos={ehEmpDoPainel ? obras : null} nomeEmpreendimento={(cliente && cliente.nome) || ""}
          procura={ehEmpDoPainel && cliente ? cliente.procura || null : null}
          marcosRecebimento={cliente ? cliente.marcosRecebimento || null : null}
          aoGuardarPrestacao={perm.podeGerenciarObra && ehEmpDoPainel && cliente ? (chave, resumo) => save((atual) => ({ ...atual, clientes: (atual.clientes || []).map((c) => (c && c.id === cliente.id
            ? { ...c, resumosPrestacao: { ...(c.resumosPrestacao || {}), [chave]: { ...resumo, chave, origem: "prestacao", geradaEm: new Date().toISOString(), por: quemSou() } } } : c)) })) : null}
          aoGuardarMarcos={perm.podeGerenciarObra && cliente ? (chave, lista) => save((atual) => ({ ...atual, clientes: (atual.clientes || []).map((c) => (c && c.id === cliente.id
            ? { ...c, marcosRecebimento: { ...(c.marcosRecebimento || {}), [chave]: lista } } : c)) })) : null}
          aoGuardarDatas={perm.podeGerenciarObra ? (porObra, inicioEmp) => gravarObrasFrescas((minhas) => {
            // só grava se alguma data mudou (início e término de cada obra; o
            // início do empreendimento fica em todos os módulos)
            let mudou = false;
            const novas = minhas.map((o) => {
              if (!o) return o;
              const d = porObra[o.id];
              let n = o;
              if (d && (String(o.dataInicio || "") !== d.dataInicio || String(o.dataFim || "") !== d.dataFim)) n = { ...n, dataInicio: d.dataInicio, dataFim: d.dataFim };
              if (inicioEmp != null && ehEmpDoPainel && String(o.inicioEmpreendimento || "") !== inicioEmp) n = { ...n, inicioEmpreendimento: inicioEmp };
              if (n !== o) mudou = true;
              return n;
            });
            return mudou ? novas : null;
          }) : null}
          insumos={insumosDoCatalogo(data)} lancamentos={typeof lancamentosDoEscritorio === "function" ? lancamentosDoEscritorio(data) : []}
          isMobile={isMobile} obraFixa nomeDoArquivo={"base " + (obraAtual.nome || "obra")}
          acoes={perm.podeGerenciarObra ? { daObra: true, excluir: excluirDaBaseDaObra,
            editar: (c) => {
              const conta = (contasDaObra || []).find((x) => x && x.id === (c && c.id));
              if (!conta) return;
              if (conta.vendaId) { dialogo.alertar({ titulo: "Recebimento da venda", tipo: "aviso", mensagem: "Este lançamento é da venda: ajuste em Vendas." }); return; }
              abrirEdicaoDaConta(conta);
            },
            // o papel entra em todas as contas da mesma referência e, se a
            // transação já tem número, ganha o nome dele (4219.pdf)
            anexar: (c, arquivo) => mexerNoPapel(c, "anexar", null, arquivo, undefined, "comprovante"),
            // troca o papel da linha por outro (o antigo sai de todas as contas
            // da transação); pede confirmação antes
            trocar: async (c, antigo, arquivo) => {
              const ok = await dialogo.confirmar({ titulo: "Trocar o papel?", mensagem: `Sai ${(antigo && antigo.nome) || "o papel atual"} e entra ${arquivo.name}, em todas as linhas desta transação.`, confirmar: "Trocar" });
              if (ok) mexerNoPapel(c, "trocar", antigo, arquivo);
            } } : null}
          completar={perm.podeGerenciarObra ? { data, save, quem: typeof nomeDeQuem === "function" ? nomeDeQuem(perm.usuario) : "", obraId: obraAtual.id } : null} />
        {janelaDaConta()}
      </div>
    );
  }

  // Vendas do empreendimento: unidades, venda (sinal, parcelas,
  // financiamento) e o que falta receber (contas-receber.jsx).
  // Resultado (P&L) do empreendimento: vendas pelo contrato × custo previsto
  if (view === "resultadoObra" && obraSelecionada && typeof ResultadoDoEmpreendimento === "function") {
    return (
      <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "16px", marginBottom: 20 }}>
        <ResultadoDoEmpreendimento obra={obraAtual} isMobile={isMobile} aoVoltar={() => setView("detalheObra")}
          plano={typeof PLANO_CONTAS !== "undefined" ? PLANO_CONTAS : []}
          estimativaPorConta={typeof estimativaPorConta === "function" ? estimativaPorConta(obraAtual.estimativaPL || []) : {}} />
      </div>
    );
  }

  // a procura do empreendimento (os cadastros do site): fica no cadastro do
  // empreendimento, a mesma para todos os módulos
  if (view === "procuraObra" && obraSelecionada && typeof ProcuraDoEmpreendimento === "function") {
    return (
      <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "16px", marginBottom: 20 }}>
        <ProcuraDoEmpreendimento procura={cliente && cliente.procura} podeEditar={!!perm.podeGerenciarObra} isMobile={isMobile}
          nome={(cliente && cliente.nome) || ""} aoVoltar={() => setView("detalheObra")}
          aoGravar={(nova) => save((atual) => ({ ...atual, clientes: (atual.clientes || []).map((c) => (c && c.id === cliente.id ? { ...c, procura: nova } : c)) }))} />
      </div>
    );
  }

  // O crédito do mútuo confirmado pelo escritório: numa gravação só, o
  // investidor passa a contar do dia do crédito, a obra ganha a entrada
  // "Mútuo de investidor" (com o comprovante dele) e o escritório o
  // lançamento em "Mútuo de investidores", na conta bancária escolhida.
  function confirmarCreditoDoMutuo(inv, { data: dia, contaBancariaId }) {
    const obraAlvo = (data.obras || []).find(o => o && o.id === (inv.obraId || (obraAtual && obraAtual.id)));
    if (!obraAlvo) return { erro: "Não achei o módulo deste investidor." };
    const valor = Math.round((Number(inv.deposito && inv.deposito.valor) || Number(inv.valor) || 0) * 100) / 100;
    if (!(valor > 0)) return { erro: "O investimento está sem valor." };
    const comp = (inv.documentos || []).filter(a => a && a.tipo === "deposito").pop() || null;
    const entrada = { id: "mutuo_" + inv.id, contaId: "mutuo_investidor", valor, data: dia,
      descricao: `Mútuo — ${inv.nome || "investidor"}`, investidorId: inv.id,
      ...(contaBancariaId && contaBancariaId !== "principal" ? { contaBancariaId } : {}),
      ...(comp ? { comprovante: { ...comp, tipo: "comprovante" } } : {}) };
    const entradas = [...(obraAlvo.entradas || []).filter(e => e && e.id !== entrada.id), entrada];
    const fech = typeof fechamentosDoEscritorio === "function" ? fechamentosDoEscritorio(data) : {};
    const lancs = typeof lancamentosDoEscritorio === "function" ? lancamentosDoEscritorio(data) : [];
    const r = typeof lancamentosDaObraParaEscritorio === "function"
      ? lancamentosDaObraParaEscritorio({ ...obraAlvo, entradas }, cliente, { contasPagar: [], entradas: [entrada], fechamentos: fech, lancamentos: lancs })
      : { lancamentos: [], bloqueados: [], ignorados: [], existentes: [] };
    if (r.bloqueados.length) return { erro: r.bloqueados[0].motivo || "O mês do crédito está fechado no escritório." };
    if (!r.lancamentos.length && !r.existentes.length) return { erro: (r.ignorados[0] && r.ignorados[0].motivo) || "O crédito não entrou no financeiro do escritório." };
    const agora = new Date().toISOString();
    const quem = quemSou();
    save((atual) => ({ ...atual,
      obras: (atual.obras || []).map(o => (o && o.id === obraAlvo.id ? { ...o, entradas: [...(o.entradas || []).filter(e => e && e.id !== entrada.id), entrada] } : o)),
      lancamentos: [...(atual.lancamentos || []), ...r.lancamentos],
      clientes: (atual.clientes || []).map(c => (c && c.id === cliente.id ? { ...c, investidores: (c.investidores || []).map(x => (x && x.id === inv.id
        ? { ...x, dataCredito: dia, creditoConfirmadoEm: agora, creditoConfirmadoPor: quem, creditoLancadoEm: agora, atualizadoEm: agora, atualizadoPor: quem } : x)) } : c)) }));
    return { ok: true };
  }
  // O resgate do mútuo (o escritório paga o investidor): a devolução do valor
  // emprestado vai para "Devolução de mútuo" (empreendimento, fora do
  // resultado) e a remuneração para "Juros de mútuo", despesa do escritório —
  // fora do custo do empreendimento. Os dois saem do banco, na mesma gravação
  // da quitação.
  const idsDoResgate = (inv) => [`mutuo:${inv.id}:devolucao`, `mutuo:${inv.id}:juros`];
  function registrarResgateDoMutuo(inv, { data: dia, valor, contaBancariaId }) {
    // com depósitos (aporte parcelado), o principal é o que entrou e volta
    // pela Devolução de mútuo; os juros saem da reserva onde foram guardados
    const aportes = (inv.aportes || []).filter(a => a && Number(a.valor) > 0);
    if (aportes.length) return resgateDaReserva(inv, { data: dia, valor, contaBancariaId }, aportes);
    const principal = Math.round((Number(inv.valor) || 0) * 100) / 100;
    const pago = Math.round((Number(valor) || 0) * 100) / 100;
    if (!(pago > 0)) return { erro: "Informe o valor pago." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dia || ""))) return { erro: "Informe o dia do pagamento." };
    const competencia = dia.slice(0, 7);
    const fech = typeof fechamentosDoEscritorio === "function" ? fechamentosDoEscritorio(data) : {};
    const trava = typeof bloqueioPorMesFechado === "function" ? bloqueioPorMesFechado(competencia, fech) : "";
    if (trava) return { erro: trava };
    const devolucao = Math.min(pago, principal);
    const juros = Math.round(Math.max(0, pago - principal) * 100) / 100;
    const obraDoInv = (data.obras || []).find(o => o && o.id === inv.obraId) || obraAtual || null;
    const agora = new Date().toISOString();
    const base = { tipo: "escritorio", competencia, lancadoEm: dia, criadoEm: agora, anexos: [], documento: "", numeroDoc: "",
      fornecedor: inv.nome || "", fornecedorId: "", contaBanco: "sim",
      ...(contaBancariaId && contaBancariaId !== "principal" ? { contaBancariaId } : {}) };
    const [idDev, idJuros] = idsDoResgate(inv);
    const novos = [];
    if (devolucao > 0) novos.push({ ...base, id: idDev, contaId: "emp_mutuo_devolucao", valor: devolucao,
      descricao: `Devolução do mútuo — ${inv.nome || "investidor"}`, unidadeId: "empreendimento",
      clienteId: cliente.id, cliente: cliente.nome || "", projeto: (obraDoInv && obraDoInv.nome) || "", empreendimentoId: cliente.id,
      origem: { tipo: "mutuo", parte: "devolucao", investidorId: inv.id, clienteId: cliente.id, ...(obraDoInv ? { modulo: obraDoInv.id } : {}) } });
    if (juros > 0) novos.push({ ...base, id: idJuros, contaId: "juros_mutuo", valor: juros,
      descricao: `Juros do mútuo — ${inv.nome || "investidor"} (${cliente.nome || "empreendimento"})`, unidadeId: "escritorio",
      clienteId: "", cliente: "", projeto: "", empreendimentoId: "",
      origem: { tipo: "mutuo", parte: "juros", investidorId: inv.id, clienteId: cliente.id } });
    const quem = quemSou();
    save((atual) => ({ ...atual,
      lancamentos: [...(atual.lancamentos || []).filter(l => !(l && idsDoResgate(inv).includes(l.id))), ...novos],
      clientes: (atual.clientes || []).map(c => (c && c.id === cliente.id ? { ...c, investidores: (c.investidores || []).map(x => (x && x.id === inv.id
        ? { ...x, quitadoEm: dia, valorQuitado: pago, resgateLancadoEm: agora, resgateDevolucao: devolucao, resgateJuros: juros, atualizadoEm: agora, atualizadoPor: quem } : x)) } : c)) }));
    return { ok: true };
  }
  function resgateDaReserva(inv, { data: dia, valor, contaBancariaId }, aportes) {
    const c2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
    const principal = c2(aportes.reduce((t, a) => t + Number(a.valor), 0));
    const pago = c2(valor);
    if (!(pago > 0)) return { erro: "Informe o valor pago." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dia || ""))) return { erro: "Informe o dia do pagamento." };
    const competencia = dia.slice(0, 7);
    const fech = typeof fechamentosDoEscritorio === "function" ? fechamentosDoEscritorio(data) : {};
    const trava = typeof bloqueioPorMesFechado === "function" ? bloqueioPorMesFechado(competencia, fech) : "";
    if (trava) return { erro: trava };
    const lancsEsc = typeof lancamentosDoEscritorio === "function" ? lancamentosDoEscritorio(data) : [];
    const reservado = typeof jurosReservadosDoInvestidor === "function" ? jurosReservadosDoInvestidor(lancsEsc, inv.id, "") : 0;
    const jurosPagos = c2(Math.max(0, pago - principal));
    const dif = c2(jurosPagos - reservado);   // > 0: pagou mais juros do que estava reservado
    const agora = new Date().toISOString();
    const comum = { tipo: "escritorio", competencia, lancadoEm: dia, criadoEm: agora, anexos: [], documento: "", numeroDoc: "",
      fornecedor: "", fornecedorId: "", unidadeId: "empreendimento", clienteId: cliente.id, cliente: cliente.nome || "", empreendimentoId: cliente.id };
    const id0 = `mutuo:${inv.id}:resgate`;
    const banco = { contaBanco: "sim", ...(contaBancariaId && contaBancariaId !== "principal" ? { contaBancariaId } : {}) };
    // o aporte volta pelo empreendimento (Devolução de mútuo) e os juros saem da reserva deles
    const novos = [{ ...comum, ...banco, id: id0, contaId: "emp_mutuo_devolucao", valor: c2(Math.min(pago, principal)),
      descricao: `Devolução do mútuo — ${inv.nome || "investidor"}`,
      origem: { tipo: "mutuo", parte: "devolucao", investidorId: inv.id, clienteId: cliente.id } }];
    if (jurosPagos > 0) novos.push({ ...comum, ...banco, id: id0 + ":juros", contaId: "res_investidores", valor: -jurosPagos,
      descricao: `Juros do mútuo pagos — ${inv.nome || "investidor"} (saem da reserva)`,
      origem: { tipo: "mutuo", parte: "juros-pagos", investidorId: inv.id, clienteId: cliente.id } });
    // o acerto dos juros (o reservado não bate com o pago), fora do banco
    if (Math.abs(dif) >= 0.01) {
      const base = { ...comum, contaBanco: "nao", conferido: true, conferidoPor: "provisao" };
      novos.push({ ...base, id: id0 + ":acerto-juros", contaId: "juros_mutuo", valor: dif, unidadeId: "escritorio", clienteId: "", cliente: "", empreendimentoId: "",
        descricao: `Acerto dos juros do mútuo — ${inv.nome || "investidor"}`, origem: { tipo: "provisao", parte: "mutuo-juros", investidorId: inv.id, clienteId: cliente.id, mes: competencia } });
      novos.push({ ...base, id: id0 + ":acerto-reserva", contaId: "res_investidores", valor: dif,
        descricao: `Acerto da reserva do mútuo — ${inv.nome || "investidor"}`, origem: { tipo: "provisao", parte: "mutuo-reserva", investidorId: inv.id, clienteId: cliente.id, mes: competencia } });
    }
    const quem = quemSou();
    save((atual) => ({ ...atual,
      lancamentos: [...(atual.lancamentos || []).filter(l => !(l && String(l.id || "").indexOf(id0) === 0)), ...novos],
      clientes: (atual.clientes || []).map(c => (c && c.id === cliente.id ? { ...c, investidores: (c.investidores || []).map(x => (x && x.id === inv.id
        ? { ...x, quitadoEm: dia, valorQuitado: pago, resgateLancadoEm: agora, resgateDevolucao: Math.min(pago, principal), resgateJuros: jurosPagos, atualizadoEm: agora, atualizadoPor: quem } : x)) } : c)) }));
    return { ok: true };
  }
  // Desfazer o crédito: sai a entrada do módulo e o lançamento do escritório
  // (mês fechado no escritório não se mexe); o investidor volta a aguardar.
  function desfazerCreditoDoMutuo(inv) {
    if (inv.quitadoEm || inv.resgateLancadoEm) return { erro: "Desfaça a quitação antes." };
    const refId = "mutuo_" + inv.id;
    const meus = (data.lancamentos || []).filter(l => l && l.origem && l.origem.tipo === "entrada" && l.origem.refId === refId);
    const fech = typeof fechamentosDoEscritorio === "function" ? fechamentosDoEscritorio(data) : {};
    for (const l of meus) {
      const trava = typeof bloqueioPorMesFechado === "function" ? bloqueioPorMesFechado(l.competencia, fech) : "";
      if (trava) return { erro: `O crédito está num mês fechado no escritório: ${trava}` };
    }
    const agora = new Date().toISOString();
    const quem = quemSou();
    save((atual) => ({ ...atual,
      obras: (atual.obras || []).map(o => (o && (o.entradas || []).some(e => e && e.id === refId) ? { ...o, entradas: (o.entradas || []).filter(e => !(e && e.id === refId)) } : o)),
      lancamentos: (atual.lancamentos || []).filter(l => !(l && l.origem && l.origem.tipo === "entrada" && l.origem.refId === refId)),
      clientes: (atual.clientes || []).map(c => (c && c.id === cliente.id ? { ...c, investidores: (c.investidores || []).map(x => {
        if (!(x && x.id === inv.id)) return x;
        const { creditoLancadoEm, creditoConfirmadoEm, creditoConfirmadoPor, ...r } = x;
        return { ...r, dataCredito: "", atualizadoEm: agora, atualizadoPor: quem };
      }) } : c)) }));
    return { ok: true };
  }
  // Excluir o investidor desfazendo tudo numa gravação só: o resgate e o
  // crédito saem do extrato do escritório, a entrada sai do módulo e o
  // cadastro sai do empreendimento (com papéis, aprovação e depósito).
  // `soConferir`: só diz se algum mês fechado impede, sem gravar.
  function excluirInvestidorComTudo(inv, opcoes) {
    const idsRes = idsDoResgate(inv);
    const refId = "mutuo_" + inv.id;
    const doInv = (l) => !!l && (idsRes.includes(l.id) || !!(l.origem && l.origem.tipo === "entrada" && l.origem.refId === refId));
    const fech = typeof fechamentosDoEscritorio === "function" ? fechamentosDoEscritorio(data) : {};
    for (const l of (data.lancamentos || []).filter(doInv)) {
      const trava = typeof bloqueioPorMesFechado === "function" ? bloqueioPorMesFechado(l.competencia, fech) : "";
      if (trava) return { erro: `Há lançamento deste investidor num mês fechado no escritório (${l.competencia}): ${trava}` };
    }
    if (opcoes && opcoes.soConferir) return { ok: true };
    save((atual) => ({ ...atual,
      lancamentos: (atual.lancamentos || []).filter(l => !doInv(l)),
      obras: (atual.obras || []).map(o => (o && (o.entradas || []).some(e => e && e.id === refId) ? { ...o, entradas: (o.entradas || []).filter(e => !(e && e.id === refId)) } : o)),
      clientes: (atual.clientes || []).map(c => (c && c.id === cliente.id ? { ...c, investidores: (c.investidores || []).filter(x => !(x && x.id === inv.id)) } : c)) }));
    return { ok: true };
  }
  function desfazerResgateDoMutuo(inv) {
    const ids = idsDoResgate(inv);
    const meus = (data.lancamentos || []).filter(l => l && ids.includes(l.id));
    const fech = typeof fechamentosDoEscritorio === "function" ? fechamentosDoEscritorio(data) : {};
    for (const l of meus) {
      const trava = typeof bloqueioPorMesFechado === "function" ? bloqueioPorMesFechado(l.competencia, fech) : "";
      if (trava) return { erro: `O resgate está num mês fechado no escritório: ${trava}` };
    }
    const agora = new Date().toISOString();
    const quem = quemSou();
    save((atual) => ({ ...atual,
      lancamentos: (atual.lancamentos || []).filter(l => !(l && ids.includes(l.id))),
      clientes: (atual.clientes || []).map(c => (c && c.id === cliente.id ? { ...c, investidores: (c.investidores || []).map(x => {
        if (!(x && x.id === inv.id)) return x;
        const { resgateLancadoEm, resgateDevolucao, resgateJuros, ...r } = x;
        return { ...r, quitadoEm: "", valorQuitado: "", atualizadoEm: agora, atualizadoPor: quem };
      }) } : c)) }));
    return { ok: true };
  }
  if (view === "investidoresObra" && obraSelecionada && cliente && typeof InvestidoresDoEmpreendimento === "function" && perm.podeVer("investidores")) {
    return (
      <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "16px", marginBottom: 20 }}>
        <InvestidoresDoEmpreendimento cliente={cliente} obra={obraAtual} podeEditar={!!getPermissoes("investidores").podeEditar} podeAdministrar={!!(perm.isAdmin || perm.isMaster)}
          isMobile={isMobile} quem={quemSou()} aoVoltar={() => setView("detalheObra")}
          contasBancarias={typeof contasBancariasDoEscritorio === "function" ? contasBancariasDoEscritorio(data) : []}
          aoConfirmarCredito={confirmarCreditoDoMutuo}
          escritorio={data.escritorio || {}}
          aoRegistrarResgate={registrarResgateDoMutuo}
          aoDesfazerResgate={desfazerResgateDoMutuo}
          aoDesfazerCredito={desfazerCreditoDoMutuo}
          aoExcluirInvestidor={excluirInvestidorComTudo}
          aoGravarCliente={(novo) => save((atual) => ({ ...atual, clientes: (atual.clientes || []).map((c) => (c && c.id === cliente.id
            ? { ...c, investidores: novo.investidores || [], mutuoConfig: novo.mutuoConfig || c.mutuoConfig || null,
                relatoriosInvestidores: novo.relatoriosInvestidores || [], prestacoesInvestidores: novo.prestacoesInvestidores || [],
                documentosInvestidores: novo.documentosInvestidores || c.documentosInvestidores || [],
                resumosPrestacao: novo.resumosPrestacao || c.resumosPrestacao || {} } : c)) }))} />
      </div>
    );
  }

  if (view === "projetoObra" && obraSelecionada && typeof ProjetoDaObra === "function" && perm.podeGerenciarObra && !perm.isCliente) {
    return (
      <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: isMobile ? "12px" : "16px", marginBottom: 20 }}>
        <ProjetoDaObra obra={obraAtual} obras={obras} cliente={cliente} data={data} save={save} onObraAtualizada={setObraSelecionada}
          isMobile={isMobile} quem={quemSou()} onVoltar={() => setView("detalheObra")} />
      </div>
    );
  }

  if (view === "empreiteirosObra" && obraSelecionada && typeof PortalEmpreiteiroDaObra === "function" && perm.podeGerenciarObra && !perm.isCliente) {
    return (
      <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: isMobile ? "12px" : "16px", marginBottom: 20 }}>
        <PortalEmpreiteiroDaObra obra={obraAtual} obras={obras} data={data} save={save} onObraAtualizada={setObraSelecionada}
          isMobile={isMobile} quem={quemSou()} onVoltar={() => setView(vistaInicial === "empreiteirosObra" ? "detalheObra" : "cotacoesObra")} />
      </div>
    );
  }

  if (view === "vendasObra" && obraSelecionada && typeof VendasDoEmpreendimento === "function") {
    return (
      <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "16px", marginBottom: 20 }}>
        <VendasDoEmpreendimento obra={obraAtual} podeEditar={!!perm.podeGerenciarObra} isMobile={isMobile} quem={quemSou()}
          aoVoltar={() => setView("detalheObra")} travaDoMes={(cs) => mesFechadoNaBaixa(cs)}
          contasBancarias={typeof contasBancariasDoEscritorio === "function" ? contasBancariasDoEscritorio(data) : []}
          reservadoNoEscritorio={typeof provisaoReservadaNoEscritorio === "function" && !perm.isCliente
            ? (vendaId) => provisaoReservadaNoEscritorio(lancamentosDoEscritorio(data), obraAtual.id, vendaId) : null}
          aoGravarObra={(nova) => gravarObras(obras.map(o => (o.id === nova.id ? nova : o)))} />
      </div>
    );
  }

  if (view === "detalheObra" && obraSelecionada) {
    return (
      <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "16px", marginBottom: 20 }}>
        <button onClick={() => { if (onSairDaObra) { onSairDaObra(); return; } setView("lista"); setObraSelecionada(null); }} style={{ ...C.btnGhost, marginBottom: 16, fontSize: 12 }}>← Voltar</button>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>{obraSelecionada.nome}</div>
            <div style={{ fontSize: 12, color: "#4b5563", marginTop: 2 }}>{obraSelecionada.responsavel || "Sem responsável"}</div>
          </div>
          {perm.podeGerenciarObra && (
            <button onClick={() => editarObra(obraSelecionada)} style={{ ...C.btnSec, fontSize: 12, padding: "6px 12px" }}>Editar</button>
          )}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: 16, marginBottom: 20 }}>
          {perm.podeGerenciarObra && (
            <button onClick={() => { setAbrirEntrada(true); setView("cotacoesObra"); }}
              style={{ border: "1.5px solid #0474f4", borderRadius: 16, padding: "20px", background: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, transition: "all 0.2s ease", fontFamily: "inherit" }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#0474f4", textAlign: "center" }}>Entrada</div>
              <div style={{ fontSize: 11, color: "#4b5563", textAlign: "center" }}>Nota, pedido ou lista — entra tudo por aqui</div>
            </button>
          )}
          <button onClick={() => setView("orcamentoObra")}
            style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "20px", background: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, transition: "all 0.2s ease", fontFamily: "inherit" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", textAlign: "center" }}>Orçamento</div>
            <div style={{ fontSize: 11, color: "#4b5563", textAlign: "center" }}>Quantitativos da obra</div>
          </button>
          <button onClick={() => setView("planejamento")}
            style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "20px", background: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, transition: "all 0.2s ease", fontFamily: "inherit" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", textAlign: "center" }}>Físico-Financeiro</div>
            <div style={{ fontSize: 11, color: "#4b5563", textAlign: "center" }}>Planejado × executado</div>
          </button>
          {typeof ehEmpreendimento === "function" && ehEmpreendimento(cliente) && typeof ResultadoDoEmpreendimento === "function" && (
            <button data-vk-abrir-resultado="1" onClick={() => setView("resultadoObra")}
              style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "20px", background: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, transition: "all 0.2s ease", fontFamily: "inherit" }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", textAlign: "center" }}>Resultado (P&amp;L)</div>
              <div style={{ fontSize: 11, color: "#4b5563", textAlign: "center" }}>O empreendimento dá lucro?</div>
            </button>
          )}
          {typeof ProjetoDaObra === "function" && perm.podeGerenciarObra && !perm.isCliente && (
            <button data-vk-abrir-projeto="1" onClick={() => setView("projetoObra")}
              style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "20px", background: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, transition: "all 0.2s ease", fontFamily: "inherit" }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", textAlign: "center" }}>Projeto</div>
              <div style={{ fontSize: 11, color: "#4b5563", textAlign: "center" }}>
                {(() => { const a = obraAtual.projetoArquivos || {}; const nf = Object.keys(a.fases || {}).length;
                  const ref = obraAtual.projeto && obraAtual.projeto.tipoObra === "reforma";
                  if (ref) return nf ? `Reforma · ${nf} de 3 fases em IFC` : "Reforma · IFC por fase";
                  return a.ifc ? "Desenho e IFC do projeto" : "Desenho do Projetar e IFC"; })()}
              </div>
            </button>
          )}
          {/* o portal de cotação abre por dentro de Cotações (tudo o que é cotação fica num lugar só) */}
          <button onClick={() => setView("contratosDaObra")}
            style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "20px", background: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, transition: "all 0.2s ease", fontFamily: "inherit" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", textAlign: "center" }}>Contratos</div>
            <div style={{ fontSize: 11, color: "#4b5563", textAlign: "center" }}>Gerenciar contratos</div>
          </button>
          <button onClick={() => setView("cronogramaObra")}
            style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "20px", background: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, transition: "all 0.2s ease", fontFamily: "inherit" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", textAlign: "center" }}>Cronograma</div>
            <div style={{ fontSize: 11, color: "#4b5563", textAlign: "center" }}>{obraAtual.cronograma?.prazoMeses ? `${obraAtual.cronograma.prazoMeses} meses` : "Prazo, etapas e equipe"}</div>
          </button>
          {typeof ehEmpreendimento === "function" && ehEmpreendimento(cliente) && typeof VendasDoEmpreendimento === "function" && (
            <button data-vk-abrir-vendas="1" onClick={() => setView("vendasObra")}
              style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "20px", background: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, transition: "all 0.2s ease", fontFamily: "inherit" }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", textAlign: "center" }}>Vendas</div>
              <div style={{ fontSize: 11, color: "#4b5563", textAlign: "center" }}>
                {(() => { const r = typeof resumoDasVendas === "function" ? resumoDasVendas(obraAtual) : null;
                  if (!r || !r.unidades) return "Unidades e contas a receber";
                  return `${r.vendidas} de ${r.unidades} vendidas` + (r.aReceber > 0 ? ` · ${fmtMoedaCtr(r.aReceber)} a receber` : ""); })()}
              </div>
            </button>
          )}
          {typeof ehEmpreendimento === "function" && ehEmpreendimento(cliente) && typeof InvestidoresDoEmpreendimento === "function" && !perm.isCliente && perm.podeVer("investidores") && (
            <button data-vk-abrir-investidores="1" onClick={() => setView("investidoresObra")}
              style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "20px", background: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, transition: "all 0.2s ease", fontFamily: "inherit" }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", textAlign: "center" }}>Investidores</div>
              <div style={{ fontSize: 11, color: "#4b5563", textAlign: "center" }}>
                {(() => { const l = (typeof investidoresDoCliente === "function" ? investidoresDoCliente(cliente) : []).filter(x => !x.obraId || x.obraId === obraAtual.id);
                  if (!l.length) return "Mútuo, contratos e portal";
                  const t = mutuoTotais(l); return `${l.length} investidor${l.length > 1 ? "es" : ""} · ${fmtMoedaCtr(t.captado)} captado`; })()}
              </div>
            </button>
          )}
          {typeof ehEmpreendimento === "function" && ehEmpreendimento(cliente) && typeof ProcuraDoEmpreendimento === "function" && (
            <button data-vk-abrir-procura="1" onClick={() => setView("procuraObra")}
              style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "20px", background: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, transition: "all 0.2s ease", fontFamily: "inherit" }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", textAlign: "center" }}>Procura</div>
              <div style={{ fontSize: 11, color: "#4b5563", textAlign: "center" }}>
                {(() => { const r = typeof procuraResumo === "function" ? procuraResumo(cliente && cliente.procura) : null;
                  return r ? `${r.total} cadastros no site · ${r.ultimos7} nos últimos 7 dias` : "Cadastros do site · subir CSV"; })()}
              </div>
            </button>
          )}
          <button onClick={() => setView("contasPagar")}
            style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "20px", background: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, transition: "all 0.2s ease", fontFamily: "inherit" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", textAlign: "center" }}>Contas a pagar</div>
            <div style={{ fontSize: 11, color: "#4b5563", textAlign: "center" }}>
              {(() => { const t = totaisContas((obraAtual.contasPagar || []).filter(c => c && !c.vendaId), hojeIso);
                return t.aberto > 0 ? `${fmtMoedaCtr(t.aberto)} em aberto` : "Parcelas dos contratos"; })()}
            </div>
          </button>
          <button onClick={() => setView("cotacoesObra")}
            style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "20px", background: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, transition: "all 0.2s ease", fontFamily: "inherit" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", textAlign: "center" }}>Cotações</div>
            <div style={{ fontSize: 11, color: "#4b5563", textAlign: "center" }}>
              {(() => {
                const r = resumoCotacoes(obraAtual.cotacoes || [], obraAtual.aprovacoesCotacao || []);
                if (!r.total) return "Cotações, pedidos e contas nas lojas";
                // a frase é sempre a próxima ação de quem está olhando
                // compra de loja vira pedido (sem esperar o cliente); serviço
                // vira contrato — cada uma conta para o seu
                const doContrato = typeof destinoDaCotacao === "function"
                  ? (obraAtual.cotacoes || []).filter(c => destinoDaCotacao(c) === "contrato") : (obraAtual.cotacoes || []);
                const aEnviar = resumoCotacoes(doContrato, obraAtual.aprovacoesCotacao || []).aEnviar;
                if (perm.podeGerenciarObra && typeof cotacoesProntasParaPedido === "function") {
                  const pp = cotacoesProntasParaPedido(obraAtual.cotacoes || [], contratos).length;
                  if (pp) return pp === 1 ? "1 compra para gerar o pedido" : `${pp} compras para gerar o pedido`;
                }
                if (perm.podeGerenciarObra && aEnviar) return aEnviar === 1 ? "1 escolha para enviar ao cliente" : `${aEnviar} escolhas para enviar ao cliente`;
                if (perm.podeGerenciarObra && typeof cotacoesProntasParaPedido === "function") {
                  const pc = cotacoesProntasParaContrato(obraAtual.cotacoes || [], obraAtual.aprovacoesCotacao || [], contratos).length;
                  if (pc) return pc === 1 ? "1 pronta para virar contrato" : `${pc} prontas para virar contrato`;
                }
                if (r.aguardandoCliente) return `${r.aguardandoCliente} aguardando ${perm.podeGerenciarObra ? "o cliente" : "você"}`;
                if (r.abertas) return r.abertas === 1 ? "1 em andamento" : `${r.abertas} em andamento`;
                return r.total === 1 ? "1 cotação" : `${r.total} cotações`;
              })()}
            </div>
          </button>
          <button onClick={() => setView("baseObra")}
            style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "20px", background: "#fff", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, transition: "all 0.2s ease", fontFamily: "inherit" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", textAlign: "center" }}>Base de dados</div>
            <div style={{ fontSize: 11, color: "#4b5563", textAlign: "center" }}>Item a item das notas · baixar em Excel</div>
          </button>
          <button onClick={() => { dialogo.alertar({ titulo: "Em breve", mensagem: "Documentos será implementado em breve.", tipo: "aviso" }); }}
            style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "20px", background: "#fafafa", cursor: "not-allowed", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, fontFamily: "inherit" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#4b5563", textAlign: "center" }}>Documentos</div>
            <div style={{ fontSize: 11, color: "#4b5563", textAlign: "center" }}>Em breve</div>
          </button>
        </div>

        {/* Info da obra */}
        {(obraSelecionada.status || obraSelecionada.dataInicio || obraSelecionada.descricao) && (
          <div style={{ background: "#fafafa", border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "14px 16px", marginBottom: 16 }}>
            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "1fr 1fr 1fr", gap: 14 }}>
              {obraSelecionada.status && (
                <div>
                  <div style={{ fontSize: 11, color: "#4b5563", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>Status</div>
                  <span style={{ fontSize: 13, color: "#111827", fontWeight: 600 }}>{statusObra[obraSelecionada.status]?.label || obraSelecionada.status}</span>
                </div>
              )}
              {obraSelecionada.dataInicio && (
                <div>
                  <div style={{ fontSize: 11, color: "#4b5563", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>Data de início</div>
                  <div style={{ fontSize: 13, color: "#111827" }}>{new Date(obraSelecionada.dataInicio).toLocaleDateString("pt-BR")}</div>
                </div>
              )}
              {obraSelecionada.dataFim && (
                <div>
                  <div style={{ fontSize: 11, color: "#4b5563", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>Data de conclusão</div>
                  <div style={{ fontSize: 13, color: "#111827" }}>{new Date(obraSelecionada.dataFim).toLocaleDateString("pt-BR")}</div>
                </div>
              )}
            </div>
            {obraSelecionada.descricao && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1.5px solid rgba(38,36,33,0.16)" }}>
                <div style={{ fontSize: 11, color: "#4b5563", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 }}>Descrição</div>
                <div style={{ fontSize: 13, color: "#111827", lineHeight: 1.5 }}>{obraSelecionada.descricao}</div>
              </div>
            )}
          </div>
        )}

        {perm.podeGerenciarObra && (
          <button style={{ ...C.btnGhost, color: "#dc2626", fontSize: 12, width: "100%" }} onClick={() => deletarObra(obraSelecionada.id)}>Remover esta obra</button>
        )}
      </div>
    );
  }

  // Lista de obras — view padrão. Mesmo formato da lista de clientes:
  // cartão branco com iniciais, nome, uma linha de apoio e as ações à
  // direita; cabeçalho e botão como os do painel de Projetos.
  const iniciaisObra = (nome) => String(nome || "?").split(" ").filter(Boolean).map(n => n[0]).slice(0, 2).join("").toUpperCase();
  const apoioObra = (obra) => {
    const o = obras.find(x => x.id === obra.id) || obra;
    const cidade = o.enderecoProprio ? [o.cidade, o.estado].filter(Boolean).join("/") : "";
    const qtdCtr = (o.contratos || []).length;
    return [cidade, o.responsavel, qtdCtr ? `${qtdCtr} contrato${qtdCtr !== 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ") || "Sem contratos";
  };
  return (
    <div data-vk-ui="1" style={{ border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "16px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, gap: 10, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>{ehEmpDoPainel ? "Módulos do empreendimento" : "Obras"}</div>
          <div style={{ fontSize: 12, color: "#4b5563" }}>{ehEmpDoPainel
            ? `${obras.length} módulo${obras.length !== 1 ? "s" : ""} · cada módulo é uma obra, com custo, estimativa e vendas próprios`
            : `${obras.length} obra${obras.length !== 1 ? "s" : ""}`}</div>
        </div>
        {perm.podeGerenciarObra && <button style={C.btn} onClick={novaObra}>{ehEmpDoPainel ? "+ Novo módulo" : "+ Nova obra"}</button>}
      </div>

      {obras.length === 0 ? (
        <div style={{ padding: "20px", textAlign: "center", color: "#4b5563", fontSize: 12.5, border: "1px dashed rgba(38,36,33,0.18)", borderRadius: 9, background: "#fafafa" }}>
          {ehEmpDoPainel ? "Nenhum módulo cadastrado." : "Nenhuma obra cadastrada."}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {obras.map(obra => {
            const sts = statusObra[obra.status] || statusObra.planejamento;
            return (
              <div key={obra.id}
                onClick={() => { setObraSelecionada(obra); setView("detalheObra"); }}
                style={{ background: "#fff", border: "1px solid rgba(38,36,33,0.14)", borderRadius: 16, padding: "14px 16px", display: "flex", alignItems: "center", gap: isMobile ? 10 : 14, flexWrap: isMobile ? "wrap" : "nowrap", cursor: "pointer", transition: "border-color 0.15s, box-shadow 0.15s" }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = AZUL_VK; e.currentTarget.style.boxShadow = "0 0 0 3px rgba(4,116,244,0.12)"; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = "rgba(38,36,33,0.14)"; e.currentTarget.style.boxShadow = "none"; }}>
                <div style={{ width: 40, height: 40, borderRadius: 14, background: "#f3f4f6", color: "#111827", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{iniciaisObra(obra.nome)}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>{obra.nome}</div>
                  <div style={{ fontSize: 12, color: "#4b5563" }}>{apoioObra(obra)}</div>
                </div>
                {/* no celular, as ações descem para uma linha própria */}
                <div style={{ display: "flex", gap: 6, alignItems: "center", ...(isMobile ? { width: "100%", paddingLeft: 50 } : {}) }} onClick={e => e.stopPropagation()}>
                  <span style={{ fontSize: 12, color: "#111827", fontWeight: 600 }}>{sts.label}</span>
                  {perm.podeGerenciarObra && (
                    <button onClick={() => editarObra(obra)}
                      style={{ fontSize: 12, color: "#4b5563", background: "none", border: "1.5px solid rgba(38,36,33,0.16)", borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontFamily: "inherit" }}>Editar</button>
                  )}
                  {perm.podeGerenciarObra && (
                    <button data-vk-obra-excluir={obra.id} onClick={() => deletarObra(obra.id)}
                      style={{ fontSize: 12, color: "#dc2626", background: "none", border: "1.5px solid rgba(220,38,38,0.25)", borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontFamily: "inherit" }}>Excluir</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Área do cliente ──────────────────────────────────────────────
// O que o cliente final vê ao entrar: as obras dele, com o mesmo painel de
// gestão que o escritório usa — contas a pagar, extrato, contratos e
// cronograma. As ações de escritório ficam escondidas (perm.podeGerenciarObra
// é falso para ele), e o backend recusa qualquer coisa fora da obra dele.
function AreaCliente({ data, save, usuario, onLogout, isMobile }) {
  const perm = getPermissoes();
  const cliente = (data.clientes || []).find(c => c.id === perm.clienteId) || (data.clientes || [])[0] || null;
  const obras = (data.obras || []).filter(o => cliente && o.clienteId === cliente.id);
  const escritorio = data.escritorio || {};

  if (!cliente) {
    return (
      <div style={{ minHeight: "100vh", background: "#fafafb", fontFamily: "'Inter', system-ui, sans-serif", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
        <div style={{ textAlign: "center", maxWidth: 420 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: "#111827", marginBottom: 6 }}>Acesso sem obra vinculada</div>
          <div style={{ fontSize: 13, color: "#4b5563" }}>Fale com {escritorio.nome || "o escritório"} para liberar o acompanhamento da sua obra.</div>
          <button onClick={onLogout} style={{ ...C.btnSec, marginTop: 16 }}>Sair</button>
        </div>
      </div>
    );
  }

  // Enquanto a visita dura, a tarja fica no topo o tempo todo: sem ela é fácil
  // esquecer que se está vendo com os olhos do cliente e estranhar o que falta.
  const visitando = !!(usuario && usuario.visita);

  return (
    <div data-vk-ui="1" style={{ minHeight: "100vh", background: "#fafafb", fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}>
      {visitando && (
        <div style={{ background: "#eef5ff", borderBottom: `1.5px solid ${AZUL_VK}`, padding: isMobile ? "10px 16px" : "10px 28px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div style={{ fontSize: 12.5, color: "#111827" }}>
            Você está vendo como <strong>{cliente.nome}</strong>
            {usuario.visita_por_nome ? ` — visita de ${usuario.visita_por_nome}` : ""}. O que você fizer aqui é gravado como se fosse o cliente.
          </div>
          {temVoltaDaVisita()
            ? <button onClick={voltarDaVisita} style={{ ...C.btn, fontSize: 12, padding: "6px 14px" }}>Voltar ao escritório</button>
            : <button onClick={onLogout} style={{ ...C.btnSec, fontSize: 12, padding: "6px 14px" }}>Encerrar visita</button>}
        </div>
      )}
      <div style={{ background: "#fff", borderBottom: "1px solid rgba(38,36,33,0.10)", padding: isMobile ? "12px 16px" : "14px 28px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>{cliente.nome}</div>
          <div style={{ fontSize: 12, color: "#4b5563" }}>
            {obras.length ? `Acompanhamento da obra${obras.length === 1 ? "" : "s"}` : "Acompanhamento"}{escritorio.nome ? ` · ${escritorio.nome}` : ""}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 12, color: "#4b5563" }}>{usuario?.nome || usuario?.email || ""}</span>
          <button onClick={onLogout} style={{ ...C.btnSec, fontSize: 12, padding: "6px 14px" }}>Sair</button>
        </div>
      </div>
      <div style={{ padding: isMobile ? "16px" : "24px 28px", maxWidth: 1100, margin: "0 auto" }}>
        {/* os serviços fechados (orçamentos ganhos) e a documentação de cada um */}
        {typeof ServicosDoClienteFinal === "function" && <ServicosDoClienteFinal cliente={cliente} data={data} isMobile={isMobile} />}
        {(obras.length > 0 || !(typeof spServicosDoCliente === "function" && spServicosDoCliente(data, cliente.id).length)) && (
          <GestaoObraPanel cliente={cliente} data={data} save={save} isMobile={isMobile} />
        )}
      </div>
      <div style={{ padding: isMobile ? "0 16px 24px" : "0 28px 32px", maxWidth: 1100, margin: "0 auto", fontSize: 11.5, color: "#6b7280" }}>
        Dúvida sobre um lançamento? Fale com {escritorio.nome || "o escritório"}.
      </div>
    </div>
  );
}
