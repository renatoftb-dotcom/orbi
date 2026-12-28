import { useState, useEffect, useRef, useCallback, useMemo, Fragment } from "react";

// ═══════════════════════════════════════════════════════════════
// API URL — lê de VITE_API_URL com fallback pra produção
// ═══════════════════════════════════════════════════════════════
// Em dev local, criar .env.local com: VITE_API_URL=http://localhost:3000
// Em produção (Vercel), a variável já está setada como a URL do Railway.
// Fallback garante que mesmo sem env o app aponta pro Railway ativo.
const API_URL = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_API_URL)
  || "https://orbi-production-5f5c.up.railway.app";

// ═══════════════════════════════════════════════════════════════
// AUTH — decodificação de JWT e permissões (ANTES duplicado 3x)
// ═══════════════════════════════════════════════════════════════
// JWT usa base64url (não base64 padrão). A conversão abaixo normaliza.
// Retorna o payload decodado ou null se inválido/corrompido.
//
// atob() devolve UM BYTE POR CARACTERE (latin-1), e o payload do JWT é
// UTF-8: sem reinterpretar os bytes, "COMÉRCIO" chega como "COMÃ‰RCIO" e vai
// gravado assim em todo lugar que carimba o nome de quem fez — aceite de
// contrato, autoria da cotação, aprovação. Por isso o decode passa pelos
// bytes antes de virar texto.
function textoDeBase64(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  if (typeof TextDecoder !== "undefined") return new TextDecoder("utf-8").decode(bytes);
  return decodeURIComponent(bin.split("").map(c => "%" + ("0" + c.charCodeAt(0).toString(16)).slice(-2)).join(""));
}

function decodeJWT(token) {
  if (!token || typeof token !== "string") return null;
  try {
    const partes = token.split(".");
    if (partes.length !== 3) return null;
    const b64 = partes[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - b64.length % 4) % 4);
    return JSON.parse(textoDeBase64(padded));
  } catch { return null; }
}

// Conserta, na hora de mostrar, o nome que já foi gravado torto pelo decode
// antigo. Só age quando o texto tem a assinatura do estrago (o "Ã"/"Â" de um
// byte UTF-8 lido como latin-1) e cabe inteiro em um byte por caractere —
// nome legítimo com acento não passa pelos dois filtros ao mesmo tempo.
function textoUtf8Recuperado(txt) {
  const t = String(txt == null ? "" : txt);
  if (!t || !/[\u00c3\u00c2][\u0080-\u00bf]/.test(t)) return t;
  for (let i = 0; i < t.length; i++) if (t.charCodeAt(i) > 255) return t;
  try {
    const bytes = new Uint8Array(t.length);
    for (let i = 0; i < t.length; i++) bytes[i] = t.charCodeAt(i);
    if (typeof TextDecoder === "undefined") return t;
    const limpo = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return limpo.indexOf("\ufffd") >= 0 ? t : limpo;
  } catch (e) { return t; }
}

// Checa se o token está expirado. Retorna true se exp < agora.
// Se não tiver campo exp, considera não-expirado (compat tokens antigos).
function isTokenExpirado(payload) {
  if (!payload || !payload.exp) return false;
  return payload.exp * 1000 < Date.now();
}

// Usuário atualmente logado. Fonte: localStorage('vicke-token').
// Retorna o payload do JWT ou null se não logado/inválido/expirado.
function getUsuarioAtual() {
  if (typeof localStorage === "undefined") return null;
  const token = localStorage.getItem("vicke-token");
  const payload = decodeJWT(token);
  if (!payload || isTokenExpirado(payload)) return null;
  return payload;
}

// Nível efetivo do usuário.
// - Master: sempre admin (tem tudo)
// - Usuário sem token: visualizador (mas app já redireciona pra login antes)
// - Token sem campo `nivel`: admin (retrocompat com tokens antigos)
function getNivelUsuario() {
  const u = getUsuarioAtual();
  if (!u) return "visualizador";
  if (u.perfil === "master") return "admin";
  return u.nivel || "admin";
}

// Flags de permissão de ação — base para esconder/desabilitar botões.
// Backend valida novamente (defesa em profundidade), mas o frontend já
// reflete as mesmas regras pra UX consistente.
// ── Permissões por módulo ─────────────────────────────────────────
// Para quem não é admin, cada módulo tem "nenhum" (sem acesso), "ler"
// (apenas leitura) ou "editar" (leitura e modificação). O servidor tem a
// mesma regra (server.js, normalizarPermissoes) e é ele quem decide; aqui
// é para o menu e os botões mostrarem o que a pessoa pode.
const PERM_MODULOS = [
  { k: "clientes",     rotulo: "Clientes" },
  { k: "projetos",     rotulo: "Projetos",     dica: "Orçamentos e projetos em andamento" },
  { k: "obras",        rotulo: "Obras",        dica: "Contas a pagar, cotações, contratos, cronograma e vendas" },
  { k: "investidores", rotulo: "Investidores", dica: "Contratos de mútuo, documentos e prestação de contas" },
  { k: "fornecedores", rotulo: "Fornecedores" },
  { k: "insumos",      rotulo: "Insumos" },
  { k: "financeiro",   rotulo: "Financeiro do escritório", dica: "Financeiro, a pagar, a receber, extrato, cartões e fechamento" },
];
const PERM_VALORES = [
  { k: "nenhum", rotulo: "Sem acesso" },
  { k: "ler",    rotulo: "Apenas leitura" },
  { k: "editar", rotulo: "Leitura e modificação" },
];
const PERM_ORDEM = { nenhum: 0, ler: 1, editar: 2 };
function permissoesPadrao(nivel) {
  const p = {};
  for (const m of PERM_MODULOS) p[m.k] = (nivel === "admin" || nivel === "editor") ? "editar" : "ler";
  if (nivel !== "admin") p.financeiro = "nenhum";
  return p;
}
// Obras, projetos e investidores moram dentro do cliente; investidores e o
// financeiro leem as obras: quem vê esses módulos vê, no mínimo, de onde
// eles vêm.
function normalizarPermissoes(p, nivel) {
  const base = permissoesPadrao(nivel);
  const r = {};
  for (const m of PERM_MODULOS) {
    const v = p && typeof p === "object" ? p[m.k] : undefined;
    r[m.k] = PERM_ORDEM[v] !== undefined ? v : base[m.k];
  }
  const peloMenos = (m, v) => { if (PERM_ORDEM[r[m]] < PERM_ORDEM[v]) r[m] = v; };
  if (r.investidores !== "nenhum" || r.financeiro !== "nenhum") peloMenos("obras", "ler");
  if (r.obras !== "nenhum" || r.projetos !== "nenhum") peloMenos("clientes", "ler");
  return r;
}
// O que obrigou a subir um módulo (para a tela de usuários explicar)
function motivoDoMinimo(p, modulo) {
  const r = p || {};
  if (modulo === "obras") {
    const q = [r.investidores !== "nenhum" && "Investidores", r.financeiro !== "nenhum" && "Financeiro do escritório"].filter(Boolean);
    return q.length ? `${q.join(" e ")} ${q.length > 1 ? "usam" : "usa"} as obras` : "";
  }
  if (modulo === "clientes") {
    const q = [r.obras !== "nenhum" && "Obras", r.projetos !== "nenhum" && "Projetos"].filter(Boolean);
    return q.length ? `${q.join(" e ")} ${q.length > 1 ? "ficam" : "fica"} dentro do cliente` : "";
  }
  return "";
}
// As permissões que o servidor mandou por último (/auth/me), do usuário logado
function permissoesGuardadas(u) {
  try {
    const g = JSON.parse(localStorage.getItem("vicke-permissoes") || "null");
    if (g && u && g.id === u.id && g.permissoes && typeof g.permissoes === "object") return g;
  } catch (e) { /* sem armazenamento: usa o nível */ }
  return null;
}
function guardarPermissoes(usuario) {
  try {
    if (!usuario || !usuario.id) return;
    localStorage.setItem("vicke-permissoes", JSON.stringify({ id: usuario.id, nivel: usuario.nivel || null, permissoes: usuario.permissoes || null }));
  } catch (e) { /* ignora */ }
}

// `modulo` (opcional): podeEditar passa a ser o daquele módulo.
function getPermissoes(modulo) {
  const u = getUsuarioAtual();
  const guardado = permissoesGuardadas(u);
  const nivel = (u?.perfil === "master") ? "admin" : ((guardado && guardado.nivel) || getNivelUsuario());
  const isMaster = u?.perfil === "master";
  // Acesso do CLIENTE final: entra no mesmo app, mas só na obra dele. Pode
  // dar baixa, lançar despesa, registrar aporte e dar aceite; não mexe no
  // cadastro da obra, nos contratos nem na estimativa — isso é do escritório
  // (e o backend também recusa, não só a tela).
  const isCliente = u?.perfil === "cliente";
  const isAdmin  = !isCliente && nivel === "admin";
  const isEditor = !isCliente && nivel === "editor";
  const base = {
    usuario: u,
    nivel,
    isMaster,
    isAdmin,
    isEditor,
    isCliente,
    clienteId: isCliente ? (u?.cliente_id || null) : null,
    isVisualizador: !isCliente && nivel === "visualizador",
    podeEditar: isCliente || isAdmin || isEditor,
    podeExcluir: !isCliente && isAdmin,
    // o que é do escritório: cadastro de obra, contratos, estimativa do P&L
    podeGerenciarObra: !isCliente && (isAdmin || isEditor),
    podeGerenciarUsuarios: isAdmin,
    podeAlterarConfig: isAdmin,
    podeGerenciar: isAdmin, // alias legado
  };
  // por módulo (só gente do escritório; cliente final segue as regras dele)
  if (!isCliente && u?.perfil !== "investidor") {
    const modulos = isAdmin ? permissoesPadrao("admin")
      : normalizarPermissoes(guardado ? guardado.permissoes : null, nivel);
    base.modulos = modulos;
    base.podeVer = (m) => PERM_ORDEM[modulos[m] || "nenhum"] >= 1;
    base.podeMexer = (m) => modulos[m] === "editar";
    if (modulo && modulos[modulo] !== undefined) {
      const ed = modulos[modulo] === "editar";
      base.modulo = modulo;
      base.podeEditar = ed;
      base.podeGerenciarObra = ed;
      base.isVisualizador = !ed;
    }
  } else {
    base.modulos = null;
    base.podeVer = () => true;
    base.podeMexer = () => !!base.podeEditar;
  }
  return base;
}

// ═══════════════════════════════════════════════════════════════
// FEATURE FLAGS por empresa
// ═══════════════════════════════════════════════════════════════
// Empresas em modo dev (escritorio.dev_mode === true) ganham botões de
// reset e veem features experimentais. Padovan e qualquer empresa real
// continuam vendo só o app estável. Padrão SaaS comum (LaunchDarkly etc).
//
// dev_mode: ativa o "ambiente de desenvolvimento dentro do app" — botões
//   de reset, features beta, banner indicando o modo. Ativado manualmente
//   via SQL: UPDATE escritorio SET dados=jsonb_set(dados,'{dev_mode}','true')
//   WHERE empresa_id='<id>';
//
// features.<nome>: flags por feature (ex: onboarding_orcamento_v2).
//   Ativa só o pedaço, sem precisar do dev_mode global.
function temDevMode(escritorio) {
  return escritorio?.dev_mode === true;
}

function temFeature(escritorio, nome) {
  return escritorio?.features?.[nome] === true || temDevMode(escritorio);
}

// Helper: converte string em slug ascii-safe (lowercase, sem acentos,
// hífens em vez de espaços/símbolos). Usado nos data-tutorial-id dos
// botões dinâmicos pra o tutorial conseguir target via querySelector
// sem se preocupar com encoding de acentos/aspas.
function tutorialSlug(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// ═══════════════════════════════════════════════════════════════
// BANNER MODO DEV — botões de reset visíveis só em empresas dev
// ═══════════════════════════════════════════════════════════════
// Card discreto no topo do app pra empresas com escritorio.dev_mode=true.
// Padovan e demais não veem nem o banner nem os botões. Backend re-checa.
// Cada botão tem confirmação inline (window.confirm) pra evitar reset
// acidental. Após reset, recarrega a página pra ler estado fresco.
function BannerModoDev({ escritorio }) {
  if (!temDevMode(escritorio)) return null;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function rodarReset(label, fn, perguntaConfirm) {
    if (!window.confirm(perguntaConfirm)) return;
    setBusy(true); setMsg("Resetando " + label + "…");
    try {
      await fn();
      setMsg("✓ " + label + " resetado. Recarregando…");
      setTimeout(() => window.location.reload(), 600);
    } catch (e) {
      setBusy(false);
      setMsg("✗ Erro: " + (e?.message || "falha no reset"));
    }
  }

  const btn = {
    fontSize: 11.5, padding: "5px 10px", borderRadius: 6,
    border: "1px solid #d97706", background: "#fff", color: "#92400e",
    cursor: busy ? "wait" : "pointer", fontFamily: "inherit",
    opacity: busy ? 0.5 : 1, whiteSpace: "nowrap",
  };
  const sep = { width: 1, alignSelf: "stretch", background: "#f59e0b33" };

  return (
    <div style={{
      background: "#fffbeb", borderBottom: "1px solid #fde68a",
      padding: "8px 16px", display: "flex", alignItems: "center",
      gap: 12, flexWrap: "wrap", fontSize: 12, color: "#78350f",
    }}>
      <span style={{ fontWeight: 600 }}>🧪 Modo Dev</span>
      <span style={{ color: "#a16207" }}>·</span>
      <span style={{ flex: "1 1 auto", minWidth: 100 }}>
        Empresa em desenvolvimento. Resets só afetam esta empresa.
      </span>
      <button style={btn} disabled={busy}
        onClick={() => rodarReset("orçamentos", api.dev.resetOrcamentos,
          "Apagar TODOS os orçamentos e propostas desta empresa? Clientes/projetos serão mantidos.")}>
        Resetar orçamentos
      </button>
      <span style={sep} />
      <button style={btn} disabled={busy}
        onClick={() => rodarReset("onboarding empresa", api.dev.resetOnboardingEmpresa,
          "Apagar dados do escritório (nome, logo, responsáveis, PIX) e marcar onboarding inicial como pendente?")}>
        Resetar onboarding empresa
      </button>
      <span style={sep} />
      <button style={btn} disabled={busy}
        onClick={() => rodarReset("onboarding orçamento", api.dev.resetOnboardingOrcamento,
          "Apagar a flag de onboarding de orçamento concluído (pra refazer o tutorial)?")}>
        Resetar onboarding orçamento
      </button>
      <span style={sep} />
      <button
        style={{ ...btn, borderColor: "#dc2626", color: "#991b1b" }}
        disabled={busy}
        onClick={() => rodarReset("tudo", api.dev.resetTudo,
          "ATENÇÃO: apagar TUDO (clientes, fornecedores, materiais, obras, lançamentos, orçamentos, receitas) desta empresa? Empresa, usuários e escritório (com dev_mode) ficam intactos.")}>
        Resetar tudo
      </button>
      {msg && (
        <span style={{ marginLeft: 8, fontSize: 11.5, color: "#78350f" }}>{msg}</span>
      )}
    </div>
  );
}

// CalloutsRenderer — auxiliar do TutorialOverlay tipo "callouts".
// Mede múltiplos elementos via data-tutorial-id, renderiza círculo pulsante
// em cada e mostra texto único ACIMA do conjunto. Pode ter acaoAoIniciar
// (ex: desligar/ligar toggles em sincronia com a aparição da orientação).
function CalloutsRenderer({ ids, titulo, descricao, acaoAoIniciar, posicao = "left" }) {
  const [rects, setRects] = useState([]);
  const textRef = useRef(null);
  const [textBox, setTextBox] = useState({ w: 280, h: 60 });
  useEffect(() => {
    if (textRef.current) {
      const r = textRef.current.getBoundingClientRect();
      if (r.width > 0) setTextBox({ w: r.width, h: r.height });
    }
  }, [titulo, descricao, rects.length]);
  useEffect(() => {
    let cancelado = false;
    let tentativas = 0;
    function medir() {
      if (cancelado) return;
      const novos = ids.map(id => {
        const el = document.querySelector(`[data-tutorial-id="${id}"]`);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { top: r.top, left: r.left, width: r.width, height: r.height };
      }).filter(Boolean);
      if (novos.length === ids.length) setRects(novos);
      else if (tentativas < 8) { tentativas++; setTimeout(medir, 200); }
    }
    medir();
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return () => {
      cancelado = true;
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
    };
  }, [ids.join("|")]);

  // Executa ação ao montar (ex: desliga/liga toggles)
  useEffect(() => {
    if (typeof acaoAoIniciar !== "function") return;
    let cancelado = false;
    Promise.resolve(acaoAoIniciar(() => cancelado)).catch(e =>
      console.warn("[tutorial-callouts] acaoAoIniciar falhou:", e)
    );
    return () => { cancelado = true; };
  }, []);

  // Layout: UM ÚNICO spotlight envolvendo TODO o conjunto de elementos
  // (com padding generoso pra textos longos não vazarem) + backdrop
  // escurecido + balão único. Brilho intenso (mesma animação do
  // comSpotlight do cursorOnly). Posicionamento depende de `posicao`.
  const TEXT_MAX_W = 280;
  const GAP = 28;
  const PAD_X = 14, PAD_Y = 10; // padding em volta do conjunto
  let balaoLeft = 16, balaoTop = 16, balaoRight = 0, balaoCY = 0, balaoCX = 0;
  let conjuntoCenterX = 0, conjuntoMinTop = 0;
  // Bounds do spotlight único
  let spotL = 0, spotT = 0, spotW = 0, spotH = 0;
  if (rects.length > 0) {
    const minLeft = Math.min(...rects.map(r => r.left));
    const minTop = Math.min(...rects.map(r => r.top));
    const maxRight = Math.max(...rects.map(r => r.left + r.width));
    const maxBottom = Math.max(...rects.map(r => r.top + r.height));
    conjuntoCenterX = (minLeft + maxRight) / 2;
    conjuntoMinTop = minTop - PAD_Y;
    spotL = minLeft - PAD_X;
    spotT = minTop - PAD_Y;
    spotW = (maxRight - minLeft) + PAD_X * 2;
    spotH = (maxBottom - minTop) + PAD_Y * 2;
    if (posicao === "top") {
      balaoLeft = Math.max(16, conjuntoCenterX - textBox.w / 2);
      balaoTop = Math.max(16, conjuntoMinTop - textBox.h - 18);
    } else {
      const conjuntoCY = (minTop + maxBottom) / 2;
      balaoLeft = Math.max(16, spotL - textBox.w - GAP);
      balaoTop = Math.max(16, conjuntoCY - textBox.h / 2);
    }
    balaoRight = balaoLeft + textBox.w;
    balaoCY = balaoTop + textBox.h / 2;
    balaoCX = balaoLeft + textBox.w / 2;
  }

  return (
    <>
      {/* Backdrop escurecido — destaca o spotlight (mesmo padrão cursorOnly) */}
      {rects.length > 0 && (
        <div style={{
          position: "fixed", inset: 0,
          background: "rgba(15, 23, 42, 0.55)",
          zIndex: 1000, pointerEvents: "none",
        }} />
      )}

      {/* Spotlight: 1 único quando "top" (elementos lado a lado, ex: toggles)
          ou N individuais quando "left" (elementos separados, ex: cards
          com "OU" no meio). Cada um pulsa com brilho forte. */}
      {rects.length > 0 && posicao === "top" && (
        <div className="vk-tut-spot-co" style={{
          position: "fixed",
          top: spotT, left: spotL,
          width: spotW, height: spotH,
          border: "3px solid #f59e0b", borderRadius: 16,
          zIndex: 1001, pointerEvents: "none",
        }} />
      )}
      {rects.length > 0 && posicao !== "top" && rects.map((r, i) => (
        <div key={i} className="vk-tut-spot-co" style={{
          position: "fixed",
          top: r.top - PAD_Y, left: r.left - PAD_X,
          width: r.width + PAD_X * 2, height: r.height + PAD_Y * 2,
          border: "3px solid #f59e0b", borderRadius: 16,
          zIndex: 1001, pointerEvents: "none",
        }} />
      ))}

      {/* Seta CSS triangular única apontando pra baixo (modo "top") */}
      {(titulo || descricao) && rects.length > 0 && posicao === "top" && (
        <div className="vk-tut-arrow" style={{
          position: "fixed", zIndex: 1002, pointerEvents: "none",
          top: conjuntoMinTop - 20, left: conjuntoCenterX - 14,
          borderLeft: "14px solid transparent",
          borderRight: "14px solid transparent",
          borderTop: "16px solid #f59e0b",
          width: 0, height: 0,
        }} />
      )}

      {/* Setas SVG (uma por elemento) — modo "left" */}
      {(titulo || descricao) && rects.length > 0 && posicao === "left" && (
        <svg style={{
          position: "fixed", inset: 0, width: "100%", height: "100%",
          zIndex: 1002, pointerEvents: "none",
        }}>
          <defs>
            <marker id="vk-arrow-head" viewBox="0 0 10 10"
              refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#f59e0b" />
            </marker>
          </defs>
          {rects.map((r, i) => {
            const x1 = balaoRight + 2;
            const y1 = balaoCY;
            const x2 = r.left - 10;
            const y2 = r.top + r.height / 2;
            return (
              <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
                stroke="#f59e0b" strokeWidth="1.8"
                markerEnd="url(#vk-arrow-head)" />
            );
          })}
        </svg>
      )}

      {/* Balão tooltip — caixa branca com sombra */}
      {(titulo || descricao) && rects.length > 0 && (
        <div ref={textRef} className="vk-tut-tooltip" style={{
          position: "fixed",
          top: balaoTop, left: balaoLeft,
          maxWidth: TEXT_MAX_W, minWidth: 220,
          zIndex: 1003, pointerEvents: "none",
          fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
          textAlign: "left",
          background: "#fff", padding: "14px 18px",
          borderRadius: 14,
          boxShadow: "0 12px 32px rgba(0,0,0,0.2)",
        }}>
          {titulo && (
            <div style={{
              fontSize: 11, fontWeight: 700, color: "#92400e",
              textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 4,
            }}>{titulo}</div>
          )}
          {descricao && (
            <div style={{
              fontSize: 13.5, color: "#111827", lineHeight: 1.5,
            }}>{descricao}</div>
          )}
        </div>
      )}
    </>
  );
}

// ═══════════════════════════════════════════════════════════════
// TUTORIAL OVERLAY — guia passo-a-passo destacando elementos da UI
// ═══════════════════════════════════════════════════════════════
// Spotlight + seta + balão descritivo apontando pra elementos com
// `data-tutorial-id="..."`. Usado pelo onboarding do orçamento (Beta)
// pra conduzir o user pela primeira vez.
//
// Props:
//   passos        — [{ targetId, titulo, descricao, posicao?, autoMs?, acao? }]
//                   targetId: valor de data-tutorial-id no DOM
//                   posicao: "top"|"bottom"|"left"|"right" (default "right")
//                   autoMs: ms até auto-avançar (default 3500ms)
//                   acao: opcional, executada DEPOIS do delay autoMs e ANTES de
//                         avançar pro próximo passo. Tipos:
//                           "click" — faz el.click() no targetId atual
//                           { tipo: "fill", valor: "X" } — preenche input
//                           function(el) — handler custom recebe o elemento
//   welcome       — { titulo, descricao } opcional. Tela inicial antes dos passos.
//   onConcluir    — callback após o último passo
//   onCancelar    — callback se o user clicar "Pular tutorial"
function TutorialOverlay({ passos, welcome, onConcluir, onCancelar }) {
  const [estagio, setEstagio] = useState(welcome ? "welcome" : "passo");
  const [idx, setIdx] = useState(0);
  const [rect, setRect] = useState(null);
  // targetIdOverride: permite que ações em curso (ex: animação de cômodos)
  // movam o cursor pra outros elementos sem trocar de passo. Setado via
  // window.__vkTutorial.setTargetId(id). Limpado quando passo muda.
  const [targetIdOverride, setTargetIdOverride] = useState(null);
  // Esconde a UI do tutorial (spotlight/balão/cursor) ANTES de executar a
  // ação final do passo, pra evitar que a sinalização "vaze" pra próxima
  // tela enquanto o React processa a transição.
  const [ocultarUI, setOcultarUI] = useState(false);
  // Pausa: quando true, o autoMs preserva o tempo restante e ações async
  // (digitação, loop de cômodos) entram em loop de espera até despausar.
  const [pausado, setPausado] = useState(false);
  const pausadoRef = useRef(false);
  useEffect(() => { pausadoRef.current = pausado; }, [pausado]);
  const passo = passos[idx] || null;
  const targetIdAtual = targetIdOverride || passo?.targetId;

  // Expõe setter pra ações chamarem de fora durante a execução do passo.
  // proximo() avança imediatamente pro próximo passo (ou conclui se for o
  // último). esperarSeNecessario() é usado por animações async pra parar
  // quando o user pausa o tutorial.
  useEffect(() => {
    window.__vkTutorial = {
      setTargetId: (id) => setTargetIdOverride(id),
      clearTargetId: () => setTargetIdOverride(null),
      proximo: () => setIdx(i => {
        if (i < passos.length - 1) return i + 1;
        setTimeout(() => onConcluir && onConcluir(), 0);
        return i;
      }),
      // Aguarda enquanto pausado (polling 100ms). Async funcs do tutorial
      // chamam isso entre steps pra "congelar" sem state machine complexo.
      esperarSeNecessario: async () => {
        while (pausadoRef.current) {
          await new Promise(r => setTimeout(r, 100));
        }
      },
      // Sleep que respeita pausa: divide o tempo em pedaços de 100ms,
      // checa pausado entre cada pedaço. Substitui setTimeout cru.
      sleep: async (ms) => {
        const passo = 80;
        let restante = ms;
        while (restante > 0) {
          while (pausadoRef.current) await new Promise(r => setTimeout(r, 100));
          const dt = Math.min(passo, restante);
          await new Promise(r => setTimeout(r, dt));
          restante -= dt;
        }
      },
    };
    return () => { delete window.__vkTutorial; };
  }, [passos.length]);

  // Reseta override e visibilidade ao mudar de passo
  useEffect(() => { setTargetIdOverride(null); setOcultarUI(false); }, [idx]);

  // Bloqueio GLOBAL de eventos de interação — ignora eventos sintéticos
  // disparados pelo próprio tutorial (el.click() programático tem isTrusted
  // = false). Cobre clicks reais do user em qualquer lugar da app, mesmo
  // em elementos com z-index acima do bloqueador visual.
  // Eventos disparados de dentro da barra de controle são deixados passar.
  useEffect(() => {
    const dentroDoChrome = (el) => {
      while (el) {
        if (el.dataset && el.dataset.vkTutorialChrome) return true;
        el = el.parentElement;
      }
      return false;
    };
    const handler = (e) => {
      if (!e.isTrusted) return; // ações programáticas do tutorial passam
      if (dentroDoChrome(e.target)) return; // botões da barra funcionam
      e.stopPropagation();
      e.preventDefault();
      e.stopImmediatePropagation && e.stopImmediatePropagation();
    };
    const opts = { capture: true };
    const eventos = ["click", "mousedown", "mouseup", "pointerdown", "pointerup", "touchstart", "touchend", "contextmenu", "keydown", "keyup"];
    eventos.forEach(ev => document.addEventListener(ev, handler, opts));
    return () => eventos.forEach(ev => document.removeEventListener(ev, handler, opts));
  }, []);

  // Mede o elemento alvo. Re-mede em scroll/resize. Tenta a cada 200ms
  // por até 1.5s pra suportar elementos que ainda estão renderizando.
  // Aceita também querySelector cru (data-comodo-btn etc) via prefixo "css:".
  useEffect(() => {
    if (estagio !== "passo" || !passo) return;
    if (!targetIdAtual) { setRect(null); return; }
    let cancelado = false;
    let tentativas = 0;
    const sel = targetIdAtual.startsWith("css:")
      ? targetIdAtual.slice(4)
      : `[data-tutorial-id="${targetIdAtual}"]`;
    function medir() {
      if (cancelado) return;
      const el = document.querySelector(sel);
      if (el) {
        const r = el.getBoundingClientRect();
        setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
        if (r.top < 0 || r.bottom > window.innerHeight) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      } else if (tentativas < 8) {
        tentativas++;
        setTimeout(medir, 200);
      } else {
        setRect(null);
      }
    }
    medir();
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return () => {
      cancelado = true;
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
    };
  }, [estagio, targetIdAtual]);

  // Ação custom executada AO INICIAR o passo (em paralelo ao autoMs). Útil
  // pra animações longas que devem rodar enquanto o balão fica visível
  // (ex: sequência de cliques que preenche cômodos um por um).
  useEffect(() => {
    if (estagio !== "passo" || !passo) return;
    if (typeof passo.acaoAoIniciar !== "function") return;
    let cancelado = false;
    Promise.resolve(passo.acaoAoIniciar(() => cancelado)).catch(e =>
      console.warn("[tutorial] acaoAoIniciar falhou:", e)
    );
    return () => { cancelado = true; };
  }, [estagio, idx]);

  // Digitação animada (acao.tipo === "type"): roda em paralelo ao autoMs,
  // não no fim. Usa setter nativo + dispatch "input" pra o React reagir.
  // Cancela se o passo mudar antes de terminar.
  useEffect(() => {
    if (estagio !== "passo" || !passo) return;
    if (passo.acao?.tipo !== "type") return;
    let cancelado = false;
    let tentativas = 0;
    function digitar() {
      if (cancelado) return;
      const el = document.querySelector(`[data-tutorial-id="${passo.targetId}"]`);
      if (!el) {
        if (tentativas++ < 8) setTimeout(digitar, 200);
        return;
      }
      const valor = String(passo.acao.valor || "");
      const delay = Number(passo.acao.delayChar) || 60;
      const proto = el.tagName === "TEXTAREA"
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
      el.focus && el.focus();
      let i = 0;
      async function passoChar() {
        while (i < valor.length) {
          if (cancelado) return;
          // Pausa o tutorial → digitação congela aqui
          while (pausadoRef.current) {
            if (cancelado) return;
            await new Promise(r => setTimeout(r, 100));
          }
          i++;
          try {
            setter.call(el, valor.slice(0, i));
            el.dispatchEvent(new Event("input", { bubbles: true }));
          } catch (e) { console.warn("[tutorial] type falhou:", e); }
          if (i < valor.length) await new Promise(r => setTimeout(r, delay));
        }
        // Dispara change ao final pra forms que escutam blur/change
        try { el.dispatchEvent(new Event("change", { bubbles: true })); } catch {}
        // Confirmação opcional via Enter (ex: form de referência)
        if (passo.acao.confirmEnter) {
          await new Promise(r => setTimeout(r, 200));
          if (cancelado) return;
          try {
            const ev = new KeyboardEvent("keydown", {
              key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true,
            });
            el.dispatchEvent(ev);
          } catch (e) { console.warn("[tutorial] confirmEnter falhou:", e); }
        }
      }
      passoChar();
    }
    digitar();
    return () => { cancelado = true; };
  }, [estagio, idx]);

  // Auto-avança após autoMs do passo atual. Sequência:
  //   1. Esconde UI do tutorial (spotlight/balão/cursor)
  //   2. Executa a ação (click, fill) — agora sem sinalização visível
  //   3. Avança pro próximo passo (ou conclui)
  // Esconder ANTES da ação evita que o spotlight da página atual "vaze"
  // pra próxima tela enquanto o React processa a mudança.
  // "type" é tratado em useEffect separado e NÃO re-executa aqui.
  // tempoRestanteRef: armazena ms restantes do passo atual. Resetado quando
  // o passo muda. Decrementa quando NÃO pausado, fica congelado quando pausado.
  const tempoRestanteRef = useRef(0);
  useEffect(() => {
    if (estagio !== "passo" || !passo) return;
    tempoRestanteRef.current = passo.autoMs || 3500;
  }, [estagio, idx]);

  useEffect(() => {
    if (estagio !== "passo" || !passo) return;
    if (pausado) return;
    // Usa o tempo restante (não o autoMs original) — preserva pausas
    const ms = tempoRestanteRef.current > 0 ? tempoRestanteRef.current : (passo.autoMs || 3500);
    const inicio = Date.now();
    const t = setTimeout(() => {
      const temAcaoFinal = passo.acao &&
        !(passo.acao && passo.acao.tipo === "type");
      // Esconde UI imediatamente se vai executar uma ação (click/fill/fn)
      if (temAcaoFinal) setOcultarUI(true);

      // Executa a ação no próximo tick pro React renderizar com UI escondida
      const exec = () => {
        if (passo.acao && passo.acao.tipo === "type") {
          // Já foi disparado no useEffect de digitação. Só avança.
        } else if (passo.acao) {
          const el = document.querySelector(`[data-tutorial-id="${passo.targetId}"]`);
          if (el) {
            try {
              if (passo.acao === "click") {
                el.click();
              } else if (typeof passo.acao === "function") {
                passo.acao(el);
              } else if (passo.acao && passo.acao.tipo === "fill") {
                const proto = el.tagName === "TEXTAREA"
                  ? window.HTMLTextAreaElement.prototype
                  : window.HTMLInputElement.prototype;
                const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
                setter.call(el, String(passo.acao.valor || ""));
                el.dispatchEvent(new Event("input", { bubbles: true }));
                el.dispatchEvent(new Event("change", { bubbles: true }));
              }
            } catch (e) {
              console.warn("[tutorial] acao falhou:", e);
            }
          }
        }
        if (idx < passos.length - 1) setIdx(idx + 1);
        else {
          // Último passo — chama onConcluir após pequeno buffer pra garantir
          // que a transição da app processou.
          setTimeout(() => onConcluir && onConcluir(), 200);
        }
      };
      // Se escondeu UI, dá 1 tick pro DOM atualizar antes de executar
      if (temAcaoFinal) setTimeout(exec, 30);
      else exec();
    }, ms);
    return () => {
      clearTimeout(t);
      // Atualiza tempo restante baseado no que passou desde o último start
      const decorrido = Date.now() - inicio;
      tempoRestanteRef.current = Math.max(0, tempoRestanteRef.current - decorrido);
    };
  }, [estagio, idx, pausado]);

  // Chrome do tutorial: overlay bloqueante de cliques + barra de controle
  // (Parar/Continuar/Pular). Renderizado em todos os estágios — usuário
  // não consegue clicar em nada da app enquanto o tutorial roda.
  // - Bloqueador (z-index 998): captura clicks da app. Tutorial usa
  //   el.click() programático que NÃO passa pelo overlay.
  // - Barra (z-index 1010): bottom-right. "Parar" vira "Continuar"
  //   quando pausado. "Pular" cancela.
  const _btnBase = {
    padding: "8px 14px", fontSize: 13, fontWeight: 500,
    borderRadius: 7, cursor: "pointer", fontFamily: "inherit",
    border: "1.5px solid rgba(38,36,33,0.16)", background: "#fff", color: "#111827",
  };
  const _btnPrimary = {
    ..._btnBase,
    border: "1px solid #262421", background: "#262421", color: "#fff",
  };
  const chrome = (
    <>
      {/* Bloqueador: captura mouseDown + click + keydown da app inteira.
          Tutorial usa el.click() programático que NÃO passa pelo overlay. */}
      <div
        onMouseDownCapture={e => { e.stopPropagation(); e.preventDefault(); }}
        onClickCapture={e => { e.stopPropagation(); e.preventDefault(); }}
        onContextMenuCapture={e => { e.stopPropagation(); e.preventDefault(); }}
        style={{
          position: "fixed", inset: 0, background: "transparent",
          zIndex: 998, cursor: "default",
        }} />
      <div data-vk-tutorial-chrome="true" style={{
        position: "fixed", bottom: 16, right: 16,
        display: "flex", gap: 8, zIndex: 1010,
        background: "rgba(255,255,255,0.95)",
        padding: "8px 10px", borderRadius: 14,
        border: "1.5px solid rgba(38,36,33,0.16)",
        boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      }}>
        {pausado ? (
          <button style={_btnPrimary} onClick={() => setPausado(false)}>▶ Continuar</button>
        ) : (
          <button style={_btnBase} onClick={() => setPausado(true)}>⏸ Parar</button>
        )}
        <button style={_btnBase} onClick={() => onCancelar && onCancelar()}>✕ Pular</button>
      </div>
    </>
  );

  // Welcome: modal central de boas-vindas
  if (estagio === "welcome" && welcome) {
    return (
      <>
        {/* Backdrop SEM onClick — usuário só fecha via botões do modal */}
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", zIndex: 1000,
        }} />
        <div data-vk-tutorial-chrome="true" style={{
          position: "fixed", top: "50%", left: "50%",
          transform: "translate(-50%, -50%)",
          background: "#fff", borderRadius: 14,
          padding: "32px 36px", maxWidth: 440, width: "calc(100% - 48px)",
          zIndex: 1001, boxShadow: "0 24px 48px rgba(0,0,0,0.2)",
          fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>🧪</div>
          <h2 style={{ fontSize: 20, fontWeight: 600, color: "#111827", margin: "0 0 10px", letterSpacing: -0.3 }}>
            {welcome.titulo}
          </h2>
          <p style={{ fontSize: 14, color: "#4b5563", lineHeight: 1.6, margin: "0 0 24px" }}>
            {welcome.descricao}
          </p>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button onClick={onCancelar} style={{
              background: "transparent", color: "#4b5563",
              border: "1.5px solid rgba(38,36,33,0.16)", borderRadius: 12,
              padding: "9px 16px", fontSize: 13, fontWeight: 500,
              cursor: "pointer", fontFamily: "inherit",
            }}>Cancelar</button>
            <button onClick={() => setEstagio("passo")} style={{
              background: "#262421", color: "#fff",
              border: "1px solid #262421", borderRadius: 12,
              padding: "9px 18px", fontSize: 13, fontWeight: 500,
              cursor: "pointer", fontFamily: "inherit",
            }}>Começar →</button>
          </div>
        </div>
      </>
    );
  }

  // Sempre renderiza o chrome (bloqueador + barra) mesmo se passo for null
  // ou estiver oculto durante uma transição.
  if (!passo) return chrome;
  // Tutorial pediu pra esconder a UI antes de avançar — não renderiza nada
  // do passo, mas mantém o chrome (bloqueador + barra) visível.
  if (ocultarUI) return chrome;

  // Modo fullscreen — texto no TOPO da tela com fundo BRANCO sólido cobrindo
  // tudo abaixo. Evita que as opções da próxima etapa apareçam por trás
  // sobrepondo a orientação. Ao avançar pro próximo passo, o overlay some
  // e revela as opções de uma vez. Mesmo estilo tipográfico do
  // "Dê uma referência a esse projeto" (26px, font-weight 500).
  if (passo.tipo === "fullscreen") {
    return (
      <>
        {chrome}
        <style>{`
          @keyframes vk-tut-fs-fade { from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: translateY(0); } }
          .vk-tut-fs-card { animation: vk-tut-fs-fade 0.35s cubic-bezier(0.32, 0.72, 0, 1) both; }
          .vk-tut-fs-line2 { animation: vk-tut-fs-fade 0.35s cubic-bezier(0.32, 0.72, 0, 1) both; animation-delay: 0.4s; opacity: 0; }
        `}</style>
        <div style={{
          position: "fixed", inset: 0,
          background: "#fff",
          zIndex: 1000, display: "flex", justifyContent: "center", alignItems: "flex-start",
          paddingTop: "20vh", paddingLeft: 24, paddingRight: 24,
          fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        }}>
          <div className="vk-tut-fs-card" style={{ maxWidth: 720, textAlign: "center" }}>
            <h2 style={{
              fontSize: 26, fontWeight: 500, letterSpacing: "-0.022em",
              lineHeight: 1.2, margin: 0, color: "#111827",
            }}>
              {passo.titulo}
            </h2>
            {passo.descricao && (
              <p className="vk-tut-fs-line2" style={{
                fontSize: 16, fontWeight: 400, color: "#4b5563",
                lineHeight: 1.55, marginTop: 14, marginBottom: 0,
              }}>
                {passo.descricao}
              </p>
            )}
          </div>
        </div>
      </>
    );
  }

  // Modo "callouts" — círculo azul escuro ao redor de múltiplos elementos
  // com texto único acima e linhas conectoras (callout) ligando cada
  // círculo ao texto. Texto também em azul escuro.
  if (passo.tipo === "callouts") {
    const ids = passo.targetIds || [];
    return (
      <>
        {chrome}
        <style>{`
          @keyframes vk-tut-spot-co {
            0%, 100% { box-shadow: 0 0 0 5px rgba(245, 158, 11, 0.45), 0 0 36px rgba(245, 158, 11, 0.80); border-color: #f59e0b; }
            50%      { box-shadow: 0 0 0 11px rgba(245, 158, 11, 0.65), 0 0 52px rgba(245, 158, 11, 1.0); border-color: #d97706; }
          }
          .vk-tut-spot-co { animation: vk-tut-spot-co 1.2s ease-in-out infinite; }
          .vk-tut-callout-text { animation: vk-tut-fs-fade 0.4s cubic-bezier(0.32, 0.72, 0, 1) both; }
        `}</style>
        <CalloutsRenderer ids={ids} titulo={passo.titulo} descricao={passo.descricao} acaoAoIniciar={passo.acaoAoIniciar} posicao={passo.posicao} />
      </>
    );
  }

  // Modo cursor-only — esconde spotlight + tooltip, mostra apenas o cursor
  // de mouse SVG se movendo até o elemento. Útil pras opções (Médio, Térreo,
  // etc.) que já mudam de cor ao serem selecionadas, dispensando o spotlight.
  if (passo.cursorOnly) {
    return (
      <>
        {chrome}
        <style>{`
          @keyframes vk-tut-cursor-fade { from { opacity: 0; } to { opacity: 1; } }
          .vk-tut-cursor { animation: vk-tut-cursor-fade 0.25s ease-out; }
          @keyframes vk-tut-spot-co {
            0%, 100% { box-shadow: 0 0 0 5px rgba(245, 158, 11, 0.45), 0 0 36px rgba(245, 158, 11, 0.80); border-color: #f59e0b; }
            50%      { box-shadow: 0 0 0 11px rgba(245, 158, 11, 0.65), 0 0 52px rgba(245, 158, 11, 1.0); border-color: #d97706; }
          }
          .vk-tut-spot-co { animation: vk-tut-spot-co 1.2s ease-in-out infinite; }
        `}</style>
        {/* Backdrop escurecido (modo comSpotlight) — destaca o spotlight */}
        {passo.comSpotlight && (
          <div style={{
            position: "fixed", inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            zIndex: 1000, pointerEvents: "none",
            transition: "opacity 0.2s",
          }} />
        )}
        {/* Spotlight pulsante em volta do alvo (modo comSpotlight) */}
        {passo.comSpotlight && rect && (
          <div className="vk-tut-spot-co" style={{
            position: "fixed",
            top: rect.top - 6, left: rect.left - 6,
            width: rect.width + 12, height: rect.height + 12,
            border: "3px solid #f59e0b", borderRadius: 14,
            zIndex: 1001, pointerEvents: "none",
            transition: "top 0.4s cubic-bezier(0.32, 0.72, 0, 1), left 0.4s cubic-bezier(0.32, 0.72, 0, 1), width 0.4s, height 0.4s",
          }} />
        )}
        {rect && (
          <div className="vk-tut-cursor" style={{
            position: "fixed", zIndex: 1003, pointerEvents: "none",
            // Posiciona a "ponta" do cursor sobre o centro do elemento
            top:  rect.top + rect.height / 2 - 4,
            left: rect.left + rect.width / 2 - 4,
            transition: "top 0.5s cubic-bezier(0.32, 0.72, 0, 1), left 0.5s cubic-bezier(0.32, 0.72, 0, 1)",
            filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.3))",
          }}>
            {/* SVG cursor padrão */}
            <svg width="22" height="28" viewBox="0 0 22 28" fill="none">
              <path d="M2 2 L2 22 L7 17 L11 25 L14 23.5 L10 16 L17 16 Z"
                fill="#262421" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
          </div>
        )}
      </>
    );
  }

  // Calcula posição do balão tooltip e da seta baseado no rect e em "posicao"
  const tooltipMargem = 18;
  const posPref = passo.posicao || "right";
  let tooltipStyle = {};
  let setaStyle = {};
  if (rect) {
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    if (posPref === "right") {
      tooltipStyle = { top: cy - 50, left: rect.left + rect.width + tooltipMargem + 12 };
      setaStyle = {
        top: cy - 14, left: rect.left + rect.width + 4,
        borderTop: "14px solid transparent", borderBottom: "14px solid transparent",
        borderRight: "16px solid #f59e0b", width: 0, height: 0,
      };
    } else if (posPref === "left") {
      tooltipStyle = { top: cy - 50, right: window.innerWidth - rect.left + tooltipMargem + 12 };
      setaStyle = {
        top: cy - 14, left: rect.left - 20,
        borderTop: "14px solid transparent", borderBottom: "14px solid transparent",
        borderLeft: "16px solid #f59e0b", width: 0, height: 0,
      };
    } else if (posPref === "bottom") {
      tooltipStyle = { top: rect.top + rect.height + tooltipMargem + 12, left: cx - 160 };
      setaStyle = {
        top: rect.top + rect.height + 4, left: cx - 14,
        borderLeft: "14px solid transparent", borderRight: "14px solid transparent",
        borderBottom: "16px solid #f59e0b", width: 0, height: 0,
      };
    } else { // top
      tooltipStyle = { bottom: window.innerHeight - rect.top + tooltipMargem + 12, left: cx - 160 };
      setaStyle = {
        top: rect.top - 20, left: cx - 14,
        borderLeft: "14px solid transparent", borderRight: "14px solid transparent",
        borderTop: "16px solid #f59e0b", width: 0, height: 0,
      };
    }
  }

  return (
    <>
      {chrome}
      <style>{`
        @keyframes vk-tut-pulse-border {
          0%, 100% { box-shadow: 0 0 0 4px rgba(245, 158, 11, 0.2), 0 0 24px rgba(245, 158, 11, 0.5); border-color: #f59e0b; }
          50%      { box-shadow: 0 0 0 8px rgba(245, 158, 11, 0.4), 0 0 32px rgba(245, 158, 11, 0.7); border-color: #d97706; }
        }
        @keyframes vk-tut-pulse-arrow {
          0%, 100% { opacity: 0.7; transform: scale(1); }
          50%      { opacity: 1;   transform: scale(1.15); }
        }
        @keyframes vk-tut-fade-in {
          from { opacity: 0; transform: translateY(4px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .vk-tut-spotlight { animation: vk-tut-pulse-border 1.6s ease-in-out infinite; }
        .vk-tut-arrow     { animation: vk-tut-pulse-arrow 1s ease-in-out infinite; }
        .vk-tut-tooltip   { animation: vk-tut-fade-in 0.25s ease-out; }
      `}</style>

      {/* Backdrop semi-transparente — leve pra user ainda ver as outras telas */}
      <div style={{
        position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.35)",
        zIndex: 1000, transition: "opacity 0.2s",
      }} />

      {/* Spotlight em volta do elemento alvo (border + shadow pulsante) */}
      {rect && (
        <div className="vk-tut-spotlight" style={{
          position: "fixed",
          top: rect.top - 6, left: rect.left - 6,
          width: rect.width + 12, height: rect.height + 12,
          border: "2.5px solid #f59e0b",
          borderRadius: 14,
          zIndex: 1001, pointerEvents: "none",
        }} />
      )}

      {/* Seta apontando do tooltip pro elemento */}
      {rect && (
        <div className="vk-tut-arrow" style={{
          position: "fixed", zIndex: 1002, pointerEvents: "none",
          ...setaStyle,
        }} />
      )}

      {/* Tooltip com título + descrição */}
      {rect && (
        <div className="vk-tut-tooltip" style={{
          position: "fixed", zIndex: 1003,
          background: "#fff", borderRadius: 14,
          padding: "14px 18px", maxWidth: 320, minWidth: 240,
          boxShadow: "0 12px 32px rgba(0,0,0,0.2)",
          fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
          ...tooltipStyle,
        }}>
          {passo.titulo && (
            <div style={{ fontSize: 11, fontWeight: 700, color: "#92400e",
              textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 4 }}>
              {passo.titulo}
            </div>
          )}
          <div style={{ fontSize: 13.5, color: "#111827", lineHeight: 1.5 }}>
            {passo.descricao}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between",
            alignItems: "center", marginTop: 12, gap: 8 }}>
            <div style={{ fontSize: 11, color: "#6b7280" }}>
              {idx + 1} de {passos.length}
            </div>
            <button onClick={onCancelar} style={{
              background: "transparent", color: "#6b7280",
              border: "none", fontSize: 11, cursor: "pointer",
              fontFamily: "inherit", padding: 0,
            }}>Pular tutorial</button>
          </div>
        </div>
      )}
    </>
  );
}

// ═══════════════════════════════════════════════════════════════
// PAGE CONTAINER (padrão de largura das páginas)
// ═══════════════════════════════════════════════════════════════
// Envelopa módulos que são listas/formulários, limitando largura pra
// legibilidade em telas ultrawide. Kanbans não devem usar (precisam
// de largura máxima).
// ═══════════════════════════════════════════════════════════════
// Largura das páginas do sistema: encostadas no menu, à esquerda, até 1600 px
// (em tela muito larga, a linha não fica comprida demais para ler)
const VK_PAGINA_MAX = 1600;
function PageContainer({ children, maxWidth = VK_PAGINA_MAX, padding = "24px 28px", style = {} }) {
  return (
    <div style={{ padding, ...style }}>
      <div style={{ maxWidth, margin: 0 }}>
        {children}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// CARREGAMENTO DE BIBLIOTECAS EXTERNAS (jsPDF, html2canvas, pdf.js)
// ═══════════════════════════════════════════════════════════════
if (typeof window !== "undefined" && !document.getElementById("jspdf-script")) {
  const s = document.createElement("script");
  s.id  = "jspdf-script";
  s.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
  document.head.appendChild(s);
}
if (typeof window !== "undefined" && !document.getElementById("h2c-script")) {
  const s2 = document.createElement("script");
  s2.id  = "h2c-script";
  s2.src = "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js";
  document.head.appendChild(s2);
}
// pdf.js — rasterizar PDF em imagens (snapshot de proposta enviada)
if (typeof window !== "undefined" && !document.getElementById("pdfjs-script")) {
  const s3 = document.createElement("script");
  s3.id  = "pdfjs-script";
  s3.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
  s3.onload = () => {
    if (window.pdfjsLib) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    }
  };
  document.head.appendChild(s3);
}

// Utilitário: renderiza PDF (blob) como array de imagens JPEG base64.
// Usado pra gerar snapshot visual de propostas enviadas.
async function rasterizarPdfParaImagens(pdfBlob, { maxWidth = 1200, quality = 0.7 } = {}) {
  if (!window.pdfjsLib) throw new Error("pdf.js ainda não carregou — tente novamente em 1s");
  const arrayBuffer = await pdfBlob.arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const imagens = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport0 = page.getViewport({ scale: 1 });
    const scale = maxWidth / viewport0.width;
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvasContext: ctx, viewport }).promise;
    imagens.push(canvas.toDataURL("image/jpeg", quality));
  }
  return imagens;
}

// ═══════════════════════════════════════════════════════════════
// UTILITÁRIOS GERAIS
// ═══════════════════════════════════════════════════════════════
// NOTA: o objeto `DB` global (window.storage + localStorage) foi removido.
// Não era mais usado desde a migração para Postgres. Persistência agora é
// 100% via api.js → backend. Estado local efêmero (preferências de UI)
// continua podendo usar localStorage diretamente onde necessário.

var uid = () => Math.random().toString(36).slice(2, 9);

// Snapshot dos defaults — usado para restaurar configurações
var COMODOS_ORIGINAL = JSON.parse(JSON.stringify({})); // preenchido abaixo após COMODOS
var INDICE_PADRAO_ORIGINAL = {};

// ── Cálculo de Engenharia com desconto composto por faixas ──────
// 0-200m²: preço cheio (R$50/m²)
// A cada 100m² acima de 200m² até 600m²: aplica 8% de desconto composto
// A cada 100m² acima de 600m²: aplica 2% de desconto composto
function calcularEngenharia(areaTotal, precoM2 = 50) {
  const faixas = [];
  let fatorAtual = 1.0;
  let limiteAnterior = 0;
  let areaRestante = areaTotal;
  let totalEng = 0;

  const LIMITE_INICIAL = 200;
  const DESCONTO_ATE_600 = 0.08;
  const DESCONTO_APOS_600 = 0.02;

  // Faixa 1: 0-200m² sem desconto
  const area1 = Math.min(areaRestante, LIMITE_INICIAL);
  if (area1 > 0) {
    const preco = area1 * precoM2 * fatorAtual;
    faixas.push({ de: 0, ate: area1, area: area1, fator: fatorAtual, desconto: 0, preco });
    totalEng += preco;
    areaRestante -= area1;
    limiteAnterior = LIMITE_INICIAL;
  }

  // Faixas seguintes de 100m² com desconto composto (máximo 50%)
  let faixaNum = 1;
  while (areaRestante > 0) {
    const limiteAtual = limiteAnterior + 100;
    const desconto = limiteAnterior < 600 ? DESCONTO_ATE_600 : DESCONTO_APOS_600;
    fatorAtual = Math.max(0.5, fatorAtual * (1 - desconto));
    const areaFaixa = Math.min(areaRestante, 100);
    const preco = areaFaixa * precoM2 * fatorAtual;
    faixas.push({
      de: limiteAnterior, ate: limiteAnterior + areaFaixa,
      area: areaFaixa, fator: fatorAtual,
      desconto: Math.round((1 - fatorAtual) * 1000) / 10,
      preco
    });
    totalEng += preco;
    areaRestante -= areaFaixa;
    limiteAnterior = limiteAtual;
    faixaNum++;
    if (faixaNum > 5000) break; // safety
  }

  return { totalEng, faixas, precoM2Efetivo: areaTotal > 0 ? totalEng / areaTotal : 0 };
}

// ═══════════════════════════════════════════════════════════════
// DADOS ORÇAMENTO PROJETO
// ═══════════════════════════════════════════════════════════════
var COMODOS = {
  "Garagem":        { indice:0.03, medidas:{ Grande:[6,3.5],   Médio:[5.2,3],   Pequeno:[5,2.5],    Compacta:[4.5,2.5] }},
  "Hall de entrada":{ indice:0.03, medidas:{ Grande:[2,2],     Médio:[1.5,1.5], Pequeno:[1,1],      Compacta:[0.5,0.5] }},
  "Sala TV":        { indice:0.05, medidas:{ Grande:[6,4.5],   Médio:[4,4],     Pequeno:[3,3],      Compacta:[2.2,3]   }},
  "Living":         { indice:0.05, medidas:{ Grande:[14,7],    Médio:[8,4],     Pequeno:[3.5,2.5],  Compacta:[0,0]     }},
  "Cozinha":        { indice:0.08, medidas:{ Grande:[6,4],     Médio:[4,3],     Pequeno:[3,2.5],    Compacta:[3,1.8]   }},
  "Lavanderia":     { indice:0.05, medidas:{ Grande:[4,2.5],   Médio:[3,2],     Pequeno:[2,1.6],    Compacta:[1.5,1.5] }},
  "Depósito":       { indice:0.03, medidas:{ Grande:[4,2],     Médio:[3,0.7],   Pequeno:[1.5,0.7],  Compacta:[0,0]     }},
  "Lavabo":         { indice:0.05, medidas:{ Grande:[2.3,1.6], Médio:[2,1.4],   Pequeno:[1.6,1.35], Compacta:[1.4,1.2] }},
  "Escritório":     { indice:0.05, medidas:{ Grande:[3.5,3.5], Médio:[3,3],     Pequeno:[2,3],      Compacta:[2,2.5]   }},
  "Sala de jantar": { indice:0.05, medidas:{ Grande:[5,3.5],   Médio:[4,3],     Pequeno:[3,2],      Compacta:[2,1.8]   }},
  "Área de lazer":  { indice:0.08, medidas:{ Grande:[8,6],     Médio:[5,5],     Pequeno:[3,2],      Compacta:[2,1.5]   }},
  "Piscina":        { indice:0.08, medidas:{ Grande:[3.5,6],   Médio:[3,5],     Pequeno:[2.5,4.5],  Compacta:[2,3]     }},
  "Lavabo Lazer":   { indice:0.05, medidas:{ Grande:[3.5,2],   Médio:[3,2],     Pequeno:[2.1,1.35], Compacta:[1.4,1.2] }},
  "Sauna":          { indice:0.03, medidas:{ Grande:[2.3,1.7], Médio:[2,1.5],   Pequeno:[1.8,1.5],  Compacta:[0,0]     }},
  "Academia":       { indice:0.03, medidas:{ Grande:[6,5],     Médio:[5,4],     Pequeno:[3.5,3.5],  Compacta:[0,0]     }},
  "Brinquedoteca":  { indice:0.03, medidas:{ Grande:[4,4],     Médio:[3,3],     Pequeno:[2,2],      Compacta:[0,0]     }},
  "Louceiro":       { indice:0.03, medidas:{ Grande:[4,3],     Médio:[3,2.5],   Pequeno:[2,2],      Compacta:[1.5,2]   }},
  "Dormitório":     { indice:0.05, medidas:{ Grande:[3.5,4.5], Médio:[3,4],     Pequeno:[3,3],      Compacta:[2.5,3]   }},
  "Closet":         { indice:0.05, medidas:{ Grande:[4,4],     Médio:[3,2.5],   Pequeno:[1.6,2],    Compacta:[1.6,1.6] }},
  "WC":             { indice:0.05, medidas:{ Grande:[3.5,2],   Médio:[3,1.4],   Pequeno:[2.6,1.35], Compacta:[2.2,1.3] }},
  "Suíte":          { indice:0.05, medidas:{ Grande:[5.2,6],   Médio:[4.6,5.5], Pequeno:[4.1,4.5],  Compacta:[3.5,4.5] }},
  "Closet Suíte":   { indice:0.05, medidas:{ Grande:[4,4],     Médio:[3,2.5],   Pequeno:[1.6,2],    Compacta:[1.6,1.6] }},
  "Suíte Master":   { indice:0.05, medidas:{ Grande:[5.6,7.6], Médio:[5,6.5],   Pequeno:[4.5,6],    Compacta:[4,5]     }},
  "Escada":         { indice:0.08, medidas:{ Grande:[2.5,4.5], Médio:[2.2,4],   Pequeno:[2,3.8],    Compacta:[1,3.7]   }},
};
var GRUPOS_COMODOS = {
  "Áreas Sociais": ["Garagem","Hall de entrada","Sala TV","Living","Sala de jantar","Escritório","Lavabo"],
  "Serviço":       ["Cozinha","Lavanderia","Depósito"],
  "Lazer":         ["Área de lazer","Piscina","Lavabo Lazer","Sauna","Academia","Brinquedoteca","Louceiro"],
  "Dormitórios":   ["Dormitório","Closet","WC","Suíte","Closet Suíte","Suíte Master"],
  "Outros":        ["Escada"],
};
var COMODOS_CLINICA = {
  "Estacionamento":        { indice:0.025526, medidas:{ Grande:[6,3.5],   Médio:[5.2,3],   Pequeno:[5,2.5],   Compacta:[4.5,2.5] }},
  "Recepção":              { indice:0.076579, medidas:{ Grande:[6.5,3],   Médio:[4.5,2],   Pequeno:[3.5,1.8], Compacta:[2,1.8]   }},
  "Sala de espera":        { indice:0.051053, medidas:{ Grande:[8,7],     Médio:[6.5,5.5], Pequeno:[4.5,3.5], Compacta:[3.5,2.8] }},
  "Sala de café":          { indice:0.051053, medidas:{ Grande:[2,2],     Médio:[1.8,1.8], Pequeno:[1.5,1.5], Compacta:[1,1]     }},
  "PNE Masculino":         { indice:0.051053, medidas:{ Grande:[2.5,2],   Médio:[2,1.5],   Pequeno:[1.8,1.5], Compacta:[1.5,1.2] }},
  "PNE Feminino":          { indice:0.051053, medidas:{ Grande:[2.5,2],   Médio:[2,1.5],   Pequeno:[1.8,1.5], Compacta:[1.5,1.2] }},
  "Salas de Reunião":      { indice:0.051053, medidas:{ Grande:[7,4],     Médio:[6,3],     Pequeno:[4,4],     Compacta:[3,3]     }},
  "Consultórios":          { indice:0.076579, medidas:{ Grande:[7,4],     Médio:[6,3],     Pequeno:[4,4],     Compacta:[3,3]     }},
  "Salas de Procedimento": { indice:0.076579, medidas:{ Grande:[5,3],     Médio:[4,2.8],   Pequeno:[3.8,2.5], Compacta:[3,2]     }},
  "Espaço para maca":      { indice:0.025526, medidas:{ Grande:[3.8,1.7], Médio:[3.8,1.7], Pequeno:[3.8,1.7], Compacta:[3.8,1.7] }},
  "Salas Conforto":        { indice:0.051053, medidas:{ Grande:[5,4],     Médio:[4,3],     Pequeno:[3.5,2.5], Compacta:[2,2]     }},
  "Wcs":                   { indice:0.051053, medidas:{ Grande:[2.6,2],   Médio:[2,1.8],   Pequeno:[2,1.5],   Compacta:[1.8,1.3] }},
  "Vestiários":            { indice:0.051053, medidas:{ Grande:[6.5,2],   Médio:[4,2],     Pequeno:[3,1.55],  Compacta:[2.8,1.3] }},
  "Depósitos":             { indice:0.025526, medidas:{ Grande:[4,2],     Médio:[3,1.8],   Pequeno:[2.5,1.5], Compacta:[2,1.3]   }},
  "Copas":                 { indice:0.076579, medidas:{ Grande:[4,2],     Médio:[3,1.5],   Pequeno:[2,1.5],   Compacta:[1.5,1.5] }},
  "Esterilização":         { indice:0.051053, medidas:{ Grande:[3,2],     Médio:[2,1.8],   Pequeno:[2,1.5],   Compacta:[1.5,1.5] }},
  "Expurgo":               { indice:0.051053, medidas:{ Grande:[3,2],     Médio:[2,1.8],   Pequeno:[2,1.5],   Compacta:[1.5,1.5] }},
  "DML":                   { indice:0.051053, medidas:{ Grande:[4,3],     Médio:[3,2.5],   Pequeno:[1.5,2],   Compacta:[1.5,1.5] }},
  "Escada":                { indice:0.0776,       medidas:{ Grande:[2.5,4.5], Médio:[2.2,4],   Pequeno:[2,3.8],   Compacta:[1,3.7]   }},
};
var GRUPOS_COMODOS_CLINICA = {
  "Acesso e Circulação": ["Estacionamento","Recepção","Sala de espera","Sala de café"],
  "Sanitários":          ["PNE Masculino","PNE Feminino","Wcs","Vestiários"],
  "Atendimento":         ["Consultórios","Salas de Procedimento","Espaço para maca","Salas de Reunião","Salas Conforto"],
  "Apoio":               ["Copas","Esterilização","Expurgo","Depósitos","DML","Escada"],
};
var CUSTOM_CONFIG_KEY_CLINICA = "obramanager-config-clinica-v1";

// ═══════════════════════════════════════════════════════════════
// COMERCIAL — cômodos por bloco
// ═══════════════════════════════════════════════════════════════
var COMODOS_GALERIA_LOJA = {
  "Área de vendas (térrea)":  { indice:0.045, medidas:{ Grande:[10,8],  Médio:[8,6],    Pequeno:[6,5],    Compacta:[5,4]    }},
  "Mezanino":                 { indice:0.060, medidas:{ Grande:[10,4],  Médio:[8,3],    Pequeno:[6,2.5],  Compacta:[5,2]    }},
  "Banheiro":                 { indice:0.025, medidas:{ Grande:[2.6,2], Médio:[2,1.8],  Pequeno:[2,1.5],  Compacta:[1.8,1.3]}},
  "Copa":                     { indice:0.025, medidas:{ Grande:[2,2],   Médio:[1.8,1.8],Pequeno:[1.5,1.5],Compacta:[1,1]    }},
  "Depósito":                 { indice:0.015, medidas:{ Grande:[4,2],   Médio:[3,1.8],  Pequeno:[2.5,1.5],Compacta:[2,1.3]  }},
  "Vestiário":                { indice:0.020, medidas:{ Grande:[3,2],   Médio:[2.5,2],  Pequeno:[2,1.5],  Compacta:[1.5,1.5]}},
  "Recepção/Atendimento":     { indice:0.030, medidas:{ Grande:[4,3],   Médio:[3,2.5],  Pequeno:[2.5,2],  Compacta:[2,1.8]  }},
};
var COMODOS_GALERIA_ANCORA = {
  "Área principal":           { indice:0.040, medidas:{ Grande:[30,15], Médio:[25,12],  Pequeno:[20,10],  Compacta:[15,8]   }},
  "Recepção":                 { indice:0.030, medidas:{ Grande:[4,3],   Médio:[3,2.5],  Pequeno:[2.5,2],  Compacta:[2,1.8]  }},
  "Copa âncora":              { indice:0.025, medidas:{ Grande:[3,2],   Médio:[2.5,1.8],Pequeno:[2,1.5],  Compacta:[1.5,1.5]}},
  "Depósito âncora":          { indice:0.015, medidas:{ Grande:[6,4],   Médio:[4,3],    Pequeno:[3,2.5],  Compacta:[2.5,2]  }},
  "Vestiário âncora":         { indice:0.020, medidas:{ Grande:[4,2],   Médio:[3,2],    Pequeno:[2.5,1.5],Compacta:[2,1.3]  }},
  "Banheiro âncora":          { indice:0.025, medidas:{ Grande:[2.6,2], Médio:[2,1.8],  Pequeno:[2,1.5],  Compacta:[1.8,1.3]}},
  "PNE âncora":               { indice:0.025, medidas:{ Grande:[2.5,2], Médio:[2,1.5],  Pequeno:[1.8,1.5],Compacta:[1.5,1.2]}},
  "Escritório":               { indice:0.030, medidas:{ Grande:[4,3.5], Médio:[3.5,3],  Pequeno:[3,2.5],  Compacta:[2.5,2]  }},
};
var COMODOS_GALERIA_COMUM = {
  "Circulação interna":       { indice:0.020, medidas:{ Grande:[20,3],  Médio:[15,2.5], Pequeno:[10,2.5], Compacta:[8,2]    }},
  "Banheiro PNE":             { indice:0.025, medidas:{ Grande:[2.5,2], Médio:[2,1.5],  Pequeno:[1.8,1.5],Compacta:[1.5,1.2]}},
  "Vaga descoberta":          { indice:0.010, medidas:{ Grande:[5,2.5], Médio:[5,2.5],  Pequeno:[5,2.5],  Compacta:[4.5,2.5]}},
};
// Galpao — cômodos com áreas conforme tabela fornecida
var COMODOS_GALPAO = {
  "Area Principal":    { indice:0.060, medidas:{ Grande:[250,30],  Médio:[62.5,20], Pequeno:[40,15], Compacta:[20,10] }},
  "Mezanino (galp.)":  { indice:0.030, medidas:{ Grande:[30,25],   Médio:[12,10],   Pequeno:[10,6],  Compacta:[5,4]   }},
  "Banheiro (galp.)":  { indice:0.025, medidas:{ Grande:[2.6,2],   Médio:[2,1.8],   Pequeno:[2,1.5], Compacta:[1.8,1.3]}},
  "Copa (galp.)":      { indice:0.025, medidas:{ Grande:[3,2],     Médio:[2.5,1.8], Pequeno:[2,1.5], Compacta:[1.5,1.5]}},
  "Escritorio (galp.)":{ indice:0.030, medidas:{ Grande:[4,3.5],   Médio:[3.5,3],   Pequeno:[3,2.5], Compacta:[2.5,2]  }},
  "Deposito (galp.)":  { indice:0.015, medidas:{ Grande:[6,4],     Médio:[4,3],     Pequeno:[3,2.5], Compacta:[2.5,2]  }},
};
var GRUPOS_COMODOS_GALPAO = { "Galpao": Object.keys(COMODOS_GALPAO) };
var CUSTOM_CONFIG_KEY_GALPAO = "obramanager-config-galpao-v1";

var COMODOS_GALERIA_APTO = {
  "Hall de entrada":   { indice:0.020, medidas:{ Grande:[3,2.5],   Médio:[2.5,2],   Pequeno:[2,1.8],  Compacta:[1.8,1.5] }},
  "Sala de TV":        { indice:0.040, medidas:{ Grande:[5,4],     Médio:[4.5,3.5], Pequeno:[4,3],    Compacta:[3.5,3]   }},
  "Sala de Jantar":    { indice:0.035, medidas:{ Grande:[4.5,3.5], Médio:[4,3],     Pequeno:[3.5,3],  Compacta:[3,2.5]   }},
  "Cozinha":           { indice:0.040, medidas:{ Grande:[4,3],     Médio:[3.5,2.8], Pequeno:[3,2.5],  Compacta:[2.5,2]   }},
  "Lavanderia":        { indice:0.025, medidas:{ Grande:[3,2],     Médio:[2.5,1.8], Pequeno:[2,1.5],  Compacta:[1.8,1.3] }},
  "Escritório (apto)": { indice:0.030, medidas:{ Grande:[4,3.5],   Médio:[3.5,3],   Pequeno:[3,2.5],  Compacta:[2.5,2]   }},
  "Lavabo":            { indice:0.020, medidas:{ Grande:[1.8,1.2], Médio:[1.6,1.2], Pequeno:[1.5,1.2],Compacta:[1.4,1.1] }},
  "Dormitório":        { indice:0.050, medidas:{ Grande:[4.5,4],   Médio:[4,3.5],   Pequeno:[3.5,3],  Compacta:[3,2.8]   }},
  "WC":                { indice:0.025, medidas:{ Grande:[2.6,2],   Médio:[2.2,1.8], Pequeno:[2,1.6],  Compacta:[1.8,1.5] }},
  "Closet":            { indice:0.030, medidas:{ Grande:[3,2.5],   Médio:[2.5,2],   Pequeno:[2,1.8],  Compacta:[1.8,1.5] }},
};
var GRUPOS_COMODOS_GALERIA_LOJA   = { "Por Loja":        Object.keys(COMODOS_GALERIA_LOJA)   };
var GRUPOS_COMODOS_GALERIA_ANCORA = { "Espaço Âncora":   Object.keys(COMODOS_GALERIA_ANCORA) };
var GRUPOS_COMODOS_GALERIA_COMUM  = { "Áreas Comuns":    Object.keys(COMODOS_GALERIA_COMUM)  };
var GRUPOS_COMODOS_GALERIA_APTO   = { "Por Apartamento": Object.keys(COMODOS_GALERIA_APTO)   };
var INDICE_FACHADA_GALERIA = 0.15;
var CUSTOM_CONFIG_KEY_GALERIA = "obramanager-config-galeria-v1";

// ── Espaços comuns do condomínio ───────────────────────
// No empreendimento estes ambientes não pertencem à unidade: o prédio tem UMA
// academia, não uma por apartamento. Contam uma vez, e a repetição de
// unidades não os multiplica.
var GRUPO_COMUNS_EMPREENDIMENTO = "Espaços comuns";
var COMODOS_COMUNS_EMPREENDIMENTO = ["Área de lazer","Piscina","Quadra poliesportiva","Lavabo Lazer","Sauna","Academia","Brinquedoteca","Louceiro"];

// As medidas do catálogo são de casa: academia de 6 × 5, área de lazer de
// 8 × 6. Num prédio esses ambientes atendem dezenas de famílias, e dobrar
// cada lado é o ajuste de escala. Dobrar os DOIS lados quadruplica a área —
// é o que se espera de um salão de condomínio contra o de uma casa.
var COMUNS_FATOR_DIMENSAO = 2;

// A quadra já nasce no tamanho real, então fica de fora do dobro.
// Referência: a área de jogo oficial do basquete é 28 × 15 m, e com as faixas
// de escape em volta a área construída vai a 32 × 19 m. Abaixo disso entram
// os tamanhos que condomínio costuma executar — futsal reduzido e recreativa.
var COMODOS_QUADRA = {
  "Quadra poliesportiva": { indice:0.03, medidas:{
    Grande:[32,19], Médio:[28,15], Pequeno:[25,12.5], Compacta:[20,10] }},
};

// Quadra é piso, alambrado e pintura de demarcação. Não tem hidráulica de
// recirculação, nem impermeabilização, nem casa de máquinas — desenhar um
// metro dela custa metade do que custa um metro de piscina.
var QUADRA_FATOR_PRECO = 0.50;

function ehQuadraDoEmpreendimento(nome) {
  return nome === "Quadra poliesportiva";
}

// Dobra os dois lados de um cômodo, preservando o resto da ficha.
function comodoEmDobro(cfg) {
  if (!cfg || !cfg.medidas) return cfg;
  const medidas = {};
  for (const t of Object.keys(cfg.medidas)) {
    const m = cfg.medidas[t] || [0, 0];
    medidas[t] = [m[0] * COMUNS_FATOR_DIMENSAO, m[1] * COMUNS_FATOR_DIMENSAO];
  }
  return Object.assign({}, cfg, { medidas });
}
function ehComumDoEmpreendimento(nome) {
  return COMODOS_COMUNS_EMPREENDIMENTO.indexOf(nome) >= 0;
}

// Retorna COMODOS e GRUPOS conforme tipo de obra
function getComodosConfig(tipo) {
  if (tipo === "Clínica") return { comodos: COMODOS_CLINICA, grupos: GRUPOS_COMODOS_CLINICA, storageKey: CUSTOM_CONFIG_KEY_CLINICA };
  if (tipo === "Comercial" || tipo === "Galeria") return {
    comodos: { ...COMODOS_GALERIA_LOJA, ...COMODOS_GALERIA_ANCORA, ...COMODOS_GALERIA_COMUM, ...COMODOS_GALERIA_APTO, ...COMODOS_GALPAO },
    grupos:  { ...GRUPOS_COMODOS_GALERIA_LOJA, ...GRUPOS_COMODOS_GALERIA_ANCORA, ...GRUPOS_COMODOS_GALERIA_COMUM, ...GRUPOS_COMODOS_GALERIA_APTO, ...GRUPOS_COMODOS_GALPAO },
    storageKey: CUSTOM_CONFIG_KEY_GALERIA
  };
  if (tipo === "Galpao" || tipo === "Galpão") return {
    comodos: COMODOS_GALPAO,
    grupos:  GRUPOS_COMODOS_GALPAO,
    storageKey: CUSTOM_CONFIG_KEY_GALPAO
  };
  if (tipo === "Empreendimento") {
    // Os mesmos cômodos residenciais, com duas diferenças. A Garagem saiu:
    // virou área própria, calculada por vagas, e deixar as duas contaria a
    // mesma garagem duas vezes. E o Lazer deixou de ser da unidade: sauna,
    // academia e brinquedoteca são do condomínio, existem uma vez, não uma
    // por apartamento — por isso viram um quadrante próprio.
    const comodos = {};
    for (const k of Object.keys(COMODOS)) {
      if (k === "Garagem") continue;
      // Ambiente comum do condomínio entra em dobro; o da unidade, como está.
      comodos[k] = ehComumDoEmpreendimento(k) ? comodoEmDobro(COMODOS[k]) : COMODOS[k];
    }
    for (const k of Object.keys(COMODOS_QUADRA)) comodos[k] = COMODOS_QUADRA[k];
    const grupos = {};
    for (const g of Object.keys(GRUPOS_COMODOS)) {
      if (g === "Lazer") continue;
      grupos[g] = GRUPOS_COMODOS[g].filter((n) => n !== "Garagem");
    }
    grupos[GRUPO_COMUNS_EMPREENDIMENTO] = COMODOS_COMUNS_EMPREENDIMENTO.slice();
    return { comodos, grupos, storageKey: CUSTOM_CONFIG_KEY };
  }
  return { comodos: COMODOS, grupos: GRUPOS_COMODOS, storageKey: CUSTOM_CONFIG_KEY };
}

// INDICE_PADRAO — Sprint 3: valores reduzidos pra deixar o CUB do estado/padrão
// como principal driver de preço (CUB já tem Baixo/Normal/Alto diferenciados).
// Antes era ±0.5/±0.2 (variação grande); agora ±0.1 (apenas um traço sutil pra
// alto vs baixo padrão). Total de variação ≤ 20% no projeto típico.
var INDICE_PADRAO = { Alto:0.1, Médio:0, Baixo:-0.1 };
// Storage key para customizações globais
var CUSTOM_CONFIG_KEY = "obramanager-config-v1";
// Carrega customizações salvas (medidas/índices editados pelo usuário)
function loadCustomConfig() {
  try {
    const raw = localStorage ? null : null; // não usamos localStorage
    return null;
  } catch { return null; }
}
var PRECO_BASE = 45.00;
var PRECO_BASE_CLINICA = 32.00; // preço base clínica
var ACRESCIMO_AREA = 0.25;

// ── Garagem do empreendimento ─────────────────────────
// A vaga do carro é 5 × 2,5 — e é só o carro. O corredor de manobra, a rampa
// e o giro na cabeceira entram pelo mesmo +25% que o resto do prédio leva.
var VAGA_LARGURA_M = 2.5;
var VAGA_COMPRIMENTO_M = 5;
var VAGA_AREA_M2 = VAGA_LARGURA_M * VAGA_COMPRIMENTO_M;

// Desenhar garagem não dá o mesmo trabalho que desenhar apartamento: o
// pavimento se repete, não tem acabamento, não tem detalhamento de ambiente.
// Daí a garagem valer 80% da taxa que sobrou depois das faixas — os 20% de
// abatimento são esses mesmos, não um segundo desconto por cima.
var GARAGEM_FATOR = 0.80;

// Os espaços comuns são um projeto à parte — passam pelas faixas com a área
// deles, não com a do conjunto. Mas fazem parte do mesmo empreendimento, e é
// o mesmo escritório desenhando junto com o resto: daí a metade do preço.
var COMUNS_DESCONTO = 0.50;

// NBR 12721: PP-4 é prédio popular de até 4 pavimentos; acima disso o CUB de
// referência passa a ser o R-8 (residencial multifamiliar). O coletor já traz
// os dois — e o R-16 também, se um dia houver uma terceira faixa.
var PAVIMENTOS_PP4_MAX = 4;
function cubDePavimentos(pavimentos) {
  const n = Math.max(0, Number(pavimentos) || 0);
  return (n > PAVIMENTOS_PP4_MAX) ? "R8" : "PP4";
}

// A área de garagem do empreendimento inteiro: vagas por unidade × unidades.
// Volta também a área de uma vaga, porque é o número que a tela mostra.
function areaDeGaragem(vagasPorUnidade, nUnidades) {
  const v = Math.max(0, Number(vagasPorUnidade) || 0);
  const n = Math.max(1, Number(nUnidades) || 1);
  const porVaga = Math.round(VAGA_AREA_M2 * (1 + ACRESCIMO_AREA) * 1000) / 1000;
  const vagas = v * n;
  return { vagas, porVaga, area: Math.round(vagas * porVaga * 100) / 100 };
}

// A área de garagem entra na metragem que gera as faixas de desconto — ela
// empurra o projeto inteiro para faixas maiores, e isso é desejado: quem
// desenha 6.000 m² ganha desconto de 6.000 m², mesmo que parte seja garagem.
//
// O abatimento vem depois, e sai da taxa MÉDIA do projeto: preço total ÷
// metragem total. Sobre essa taxa a garagem paga 80%. Calcular assim, e não
// por dentro das faixas, evita a circularidade — o preço total não pode
// depender de um desconto que depende do preço total.
function abatimentoDaGaragem(areaGaragem, precoTotal, areaTotal) {
  const ag = Math.max(0, Number(areaGaragem) || 0);
  const pt = Math.max(0, Number(precoTotal) || 0);
  const at = Math.max(0, Number(areaTotal) || 0);
  if (!(ag > 0) || !(pt > 0) || !(at > 0)) {
    return { taxaMedia: 0, taxaGaragem: 0, valorCheio: 0, abatimento: 0, valor: 0 };
  }
  const taxaMedia = Math.round(pt / at * 100) / 100;
  const taxaGaragem = Math.round(taxaMedia * GARAGEM_FATOR * 100) / 100;
  const valorCheio = Math.round(ag * taxaMedia * 100) / 100;
  const valor = Math.round(ag * taxaGaragem * 100) / 100;
  return { taxaMedia, taxaGaragem, valorCheio,
    abatimento: Math.round((valorCheio - valor) * 100) / 100, valor };
}

// Configuracao centralizada por tipo — todos os parametros condicionais em um lugar
var TIPO_CONFIG = {
  Residencial: {
    precoBase:      45.00,
    acrescimoCirk:  0.25,   // +25% circulacao/estrutura
    faixasDesconto: [        // desconto progressivo arquitetura
      { ate: 200,      desconto: 0.00 },
      { ate: 300,      desconto: 0.30 },
      { ate: 400,      desconto: 0.35 },
      { ate: 500,      desconto: 0.40 },
      { ate: 600,      desconto: 0.45 },
      { ate: Infinity, desconto: 0.50 },
    ],
    repeticaoPcts: (acum) => acum < 1000 ? 0.25 : acum < 2000 ? 0.20 : 0.15,
    labelCirk: "25",
  },
  Clinica: {
    precoBase:      32.00,
    acrescimoCirk:  0.25,
    faixasDesconto: [
      { ate: 200,      desconto: 0.00 },
      { ate: 300,      desconto: 0.30 },
      { ate: 400,      desconto: 0.35 },
      { ate: 500,      desconto: 0.40 },
      { ate: 600,      desconto: 0.45 },
      { ate: Infinity, desconto: 0.50 },
    ],
    repeticaoPcts: (acum) => acum < 1000 ? 0.25 : acum < 2000 ? 0.20 : 0.15,
    labelCirk: "25",
  },
  Comercial: {
    precoBase:      45.00,
    acrescimoCirk:  0.25,
    faixasDesconto: [
      { ate: 200,      desconto: 0.00 },
      { ate: 300,      desconto: 0.30 },
      { ate: 400,      desconto: 0.35 },
      { ate: 500,      desconto: 0.40 },
      { ate: 600,      desconto: 0.45 },
      { ate: Infinity, desconto: 0.50 },
    ],
    repeticaoPcts: (acum) => acum < 1000 ? 0.25 : acum < 2000 ? 0.20 : 0.15,
    labelCirk: "25",
  },
  // Empreendimento — prédio ou conjunto de unidades iguais para venda.
  // Mesmo desenho do bloco "Por Apartamento" do conjunto comercial: CUB PP-4
  // (não R-1, que é casa unifamiliar), as mesmas faixas de desconto por área,
  // e — esta é a diferença que importa — repetição ESCALONADA: a segunda
  // unidade custa 25% da primeira, mas a partir de 1.000 m² acumulados cai
  // para 20% e depois 15%. Projetar a décima unidade igual dá menos trabalho
  // que projetar a segunda, e o preço tem que dizer isso.
  Empreendimento: {
    precoBase:      45.00,
    acrescimoCirk:  0.25,
    faixasDesconto: [
      { ate: 200,      desconto: 0.00 },
      { ate: 300,      desconto: 0.30 },
      { ate: 400,      desconto: 0.35 },
      { ate: 500,      desconto: 0.40 },
      { ate: 600,      desconto: 0.45 },
      { ate: Infinity, desconto: 0.50 },
    ],
    repeticaoPcts: (acum) => acum < 1000 ? 0.25 : acum < 2000 ? 0.20 : 0.15,
    // Liga o escalonamento. Os outros tipos declaram repeticaoPcts mas usam
    // 25% fixo há tempo; mudar isso mexeria em orçamento já enviado, então
    // o escalonamento entra por adesão, tipo a tipo.
    repeticaoEscalonada: true,
    labelCirk: "25",
  },
  Galpao: {
    precoBase:      45.00,
    acrescimoCirk:  0.10,   // +10% circulacao para galpoes
    faixasDesconto: [
      { ate: 200,      desconto: 0.00 },
      { ate: 300,      desconto: 0.30 },
      { ate: 400,      desconto: 0.35 },
      { ate: 500,      desconto: 0.40 },
      { ate: 600,      desconto: 0.45 },
      { ate: Infinity, desconto: 0.50 },
    ],
    repeticaoPcts: (acum) => acum < 1000 ? 0.25 : acum < 2000 ? 0.20 : 0.15,
    labelCirk: "10",
  },
};
// Helper — retorna config do tipo, com fallback para Residencial
function getTipoConfig(tipo) {
  const key = tipo === "Clínica" ? "Clinica"
            : tipo === "Galpão"  ? "Galpao"
            : (tipo || "Residencial");
  return TIPO_CONFIG[key] || TIPO_CONFIG.Residencial;
}

// ═══════════════════════════════════════════════════════════════
// PREÇO BASE DINÂMICO (Sprint 3 — modelo CUB)
// ═══════════════════════════════════════════════════════════════
// Calcula o preço base por m² de arquitetura usando:
//   precoBase = pct_efetivo × CUB[estado][R-1][padrão_normalizado]
//
// pct_efetivo: pct_calibrado se preenchido (calibragem pessoal do usuário),
//              senão pct_matriz_calculado (calculado pelo onboarding).
//
// Padrão do PROJETO ("Alto", "Médio", "Baixo") → padrão do CUB ("Alto", "Normal", "Baixo")
// Mapeamento: Médio → Normal (oficial NBR 12721, mas UI mostra "Médio").
//
// Empresas SEM onboarding completo (sem usuario.pct_*  ou sem data.cub):
//   → fallback pro precoBase fixo do TIPO_CONFIG (R$ 45 / R$ 32).
//
// Parâmetros:
//   tipoProjeto: "Residencial", "Clínica", "Conj. Comercial", "Galpão"
//   padrao:      "Alto" | "Médio" | "Baixo" (padrão do projeto, NÃO do CUB)
//   usuario:     objeto do JWT (com pct_calibrado, pct_matriz_calculado, estado)
//   cub:         data.cub do loadAllData (objeto { estado, Baixo, Normal, Alto })
//
// Retorna: { precoBase, modo } — modo "dinamico" ou "fixo"
// ═══════════════════════════════════════════════════════════════
// O CUB muda todo mês. Um orçamento feito em março com o CUB de janeiro não
// está errado — mas quem olha a proposta seis meses depois precisa saber de
// quando é o número, ou não tem como refazer a conta.
function mesDoCub(d) {
  if (!d) return "";
  const t = String(d).slice(0, 7).split("-");
  if (t.length < 2) return "";
  const meses = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
  const m = meses[parseInt(t[1], 10) - 1];
  return m ? `${m}/${t[0]}` : "";
}

function getPrecoBaseDinamico(tipoProjeto, padrao, usuario, cub, pavimentos) {
  const tcfg = getTipoConfig(tipoProjeto === "Clínica" ? "Clinica"
                          : tipoProjeto === "Galpão" ? "Galpao"
                          : (tipoProjeto || "Residencial"));
  const fallback = { precoBase: tcfg.precoBase, modo: "fixo" };

  // DEBUG: mostra o objeto usuario completo
  console.log("[getPrecoBaseDinamico] usuario completo:", usuario);
  console.log("[getPrecoBaseDinamico] cub existe?", !!cub, "cub:", cub);
  if (!usuario || !cub) {
    console.log("[getPrecoBaseDinamico] FALHOU: usuario=", !!usuario, "cub=", !!cub);
    return fallback;
  }
  const pct = (usuario.pct_calibrado != null && usuario.pct_calibrado > 0)
    ? usuario.pct_calibrado
    : usuario.pct_matriz_calculado;
  if (!pct || pct <= 0) return fallback;

  // Seleciona categoria de CUB por tipo de projeto
  // Mapeia padrão projeto (Baixo/Médio/Alto) → padrão CUB
  let categoriaCub = null;
  let padraoCub = padrao === "Médio" ? "Normal" : padrao;  // Médio → Normal (NBR 12721)

  if (tipoProjeto === "Conj. Comercial") {
    categoriaCub = cub.CSL8;  // CSL-8 para salas comerciais
    // CSL-8 só tem Normal e Alto; Baixo fallback para Normal
    if (padraoCub === "Baixo") padraoCub = "Normal";
  } else if (tipoProjeto === "Galpão") {
    categoriaCub = cub.GI;    // GI para galpão
    padraoCub = "Unico";      // GI tem apenas padrão único
  } else if (tipoProjeto === "Empreendimento") {
    // Até 4 pavimentos o CUB é o PP-4 (Prédio Popular); acima, o R-8. São
    // prédios diferentes: elevador, estrutura e instalações mudam de porte, e
    // o CUB acompanha. O PP-4 só tem Baixo e Normal — Alto cai em Normal;
    // o R-8 tem os três.
    const chave = cubDePavimentos(pavimentos);
    categoriaCub = chave === "R8" ? cub.R8 : cub.PP4;
    if (chave === "PP4" && padraoCub === "Alto") padraoCub = "Normal";
  } else {
    categoriaCub = cub.R1;    // R-1 para Residencial, Clínica
  }

  const cubObj = categoriaCub ? categoriaCub[padraoCub] : null;
  if (!cubObj || !cubObj.valor_m2 || cubObj.valor_m2 <= 0) return fallback;

  const precoBase = Math.round(pct * cubObj.valor_m2 * 100) / 100;
  const categoria = categoriaCub === cub.R1 ? "R-1"
                  : categoriaCub === cub.CSL8 ? "CSL-8"
                  : categoriaCub === cub.PP4 ? "PP-4"
                  : categoriaCub === cub.R8 ? "R-8" : "GI";
  console.log(`[PREÇO BASE] ${tipoProjeto} ${padrao} → ${categoria} ${padraoCub} | pct=${pct.toFixed(4)} × CUB=${cubObj.valor_m2.toFixed(2)} = R$ ${precoBase.toFixed(2)}/m²`);
  return { precoBase, modo: "dinamico", pct, cubM2: cubObj.valor_m2, padraoCub, categoria,
    mesCub: mesDoCub(cubObj.mes_referencia), fonteCub: cubObj.fonte || "",
    estadoCub: cub.estado || cubObj.estado || "" };
}
var fmt = (v) => (v||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
var fmtM2 = (v) => `${(v||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2})} m²`;
var fmtA  = (v, dec=2) => (v||0).toLocaleString("pt-BR",{minimumFractionDigits:dec,maximumFractionDigits:dec});

// ═══════════════════════════════════════════════════════════════
// SEED DATA
// Fallback vazio usado apenas quando o backend está offline.
// Dados reais vêm exclusivamente do banco via loadAllData().
// ═══════════════════════════════════════════════════════════════
var SEED = {
  clientes:           [],
  fornecedores:       [],
  materiais:          [],
  lancamentos:        [],
  obras:              [],
  orcamentosProjeto:  [],
  escritorio:         {},
  receitasFinanceiro: [],
};

var ESTADOS_BR = ["AC","AL","AM","AP","BA","CE","DF","ES","GO","MA","MG","MS","MT","PA","PB","PE","PI","PR","RJ","RN","RO","RR","RS","SC","SE","SP","TO"];
var CATS_FORNECEDOR = ["Cimento","Concreto","Agregados","Alvenaria","Estrutura","Cobertura","Elétrico","Hidráulico","Revestimento","Acabamento","Ferramentas","Tintas","Vidros","Geral","Outros"];

// ═══════════════════════════════════════════════════════════════
// SISTEMA DE DIÁLOGOS E TOASTS (substitui alert/confirm nativos)
// ═══════════════════════════════════════════════════════════════
// Rationale:
// - Diálogos nativos (alert/confirm) têm UX feia, mostram URL do site,
//   quebram o fluxo visual e não combinam com o design do VICKE.
// - Este sistema oferece 3 helpers globais chamáveis de qualquer função
//   (não só dentro de componentes React) pra facilitar migração:
//     toast.sucesso(msg)   → balão verde que some em 3s (avisos positivos)
//     toast.erro(msg)      → balão vermelho que some em 4s
//     dialogo.confirmar({titulo, mensagem, confirmar, destrutivo}) → Promise<boolean>
//     dialogo.alertar({titulo, mensagem, tipo}) → Promise<void>
//
// Arquitetura:
// - Estado vive num objeto _dialogState fora do React.
// - Listeners são callbacks registrados por DialogosHost.
// - DialogosHost é um componente renderizado uma vez no app.jsx que
//   desenha os modais/toasts ativos.
// ═══════════════════════════════════════════════════════════════

var _dialogState = {
  modais: [],      // { id, tipo: "confirm"|"alert", titulo, mensagem, confirmar, cancelar, destrutivo, tipoAlert, resolver }
  toasts: [],      // { id, tipo: "sucesso"|"erro", mensagem }
  listeners: new Set(),
  _nextId: 1,
};

function _dialogNotify() {
  _dialogState.listeners.forEach(fn => { try { fn(); } catch {} });
}

// API pública
var toast = {
  sucesso: (mensagem, duracao = 3000) => {
    const id = _dialogState._nextId++;
    _dialogState.toasts.push({ id, tipo: "sucesso", mensagem });
    _dialogNotify();
    setTimeout(() => {
      _dialogState.toasts = _dialogState.toasts.filter(t => t.id !== id);
      _dialogNotify();
    }, duracao);
  },
  erro: (mensagem, duracao = 4000) => {
    const id = _dialogState._nextId++;
    _dialogState.toasts.push({ id, tipo: "erro", mensagem });
    _dialogNotify();
    setTimeout(() => {
      _dialogState.toasts = _dialogState.toasts.filter(t => t.id !== id);
      _dialogNotify();
    }, duracao);
  },
};

var dialogo = {
  // Retorna Promise<boolean> — true se confirmou, false se cancelou.
  // Use async/await: const ok = await dialogo.confirmar({...});
  confirmar: (opts) => {
    return new Promise(resolver => {
      const id = _dialogState._nextId++;
      _dialogState.modais.push({
        id,
        tipo: "confirm",
        titulo: opts.titulo || "Confirmar?",
        mensagem: opts.mensagem || "",
        confirmar: opts.confirmar || "Confirmar",
        cancelar: opts.cancelar || "Cancelar",
        destrutivo: !!opts.destrutivo,
        resolver,
      });
      _dialogNotify();
    });
  },
  // Retorna Promise<void> — resolve quando usuário clica OK.
  alertar: (opts) => {
    return new Promise(resolver => {
      const id = _dialogState._nextId++;
      _dialogState.modais.push({
        id,
        tipo: "alert",
        titulo: opts.titulo || "",
        mensagem: opts.mensagem || "",
        confirmar: opts.confirmar || "OK",
        tipoAlert: opts.tipo || "info", // info | erro | sucesso | aviso
        resolver,
      });
      _dialogNotify();
    });
  },
};

// Host React: renderiza modais e toasts. Deve ser montado UMA VEZ
// no topo da app (app.jsx, dentro do root mas independente das telas).
function DialogosHost() {
  const [, forceRender] = useState(0);

  useEffect(() => {
    const fn = () => forceRender(n => n + 1);
    _dialogState.listeners.add(fn);
    return () => { _dialogState.listeners.delete(fn); };
  }, []);

  function fecharModal(id, valor) {
    const m = _dialogState.modais.find(x => x.id === id);
    if (!m) return;
    _dialogState.modais = _dialogState.modais.filter(x => x.id !== id);
    _dialogNotify();
    if (m.resolver) m.resolver(valor);
  }

  // Suporte a ESC pra fechar modal ativo (cancela em confirm, fecha em alert)
  useEffect(() => {
    const handler = (e) => {
      if (e.key !== "Escape") return;
      const m = _dialogState.modais[_dialogState.modais.length - 1];
      if (!m) return;
      fecharModal(m.id, m.tipo === "confirm" ? false : undefined);
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  const modais = _dialogState.modais;
  const toasts = _dialogState.toasts;
  const modalTopo = modais[modais.length - 1] || null;

  const coresAlert = {
    info:    { borda: "rgba(38,36,33,0.14)", texto: "#262421" },
    sucesso: { borda: "#bbf7d0", texto: "#15803d" },
    erro:    { borda: "#fecaca", texto: "#b91c1c" },
    aviso:   { borda: "#fde68a", texto: "#b45309" },
  };

  return (
    <>
      {/* Modal ativo — só renderiza o último da fila (topo) */}
      {modalTopo && (
        <div
          style={{
            position: "fixed", inset: 0,
            background: "rgba(0,0,0,0.4)",
            zIndex: 100000,
            display: "flex", alignItems: "center", justifyContent: "center",
            padding: 20,
            fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
            animation: "vickeDialogFade 0.15s ease",
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: "#fff",
              border: `1px solid ${modalTopo.tipo === "alert" ? (coresAlert[modalTopo.tipoAlert]?.borda || "rgba(38,36,33,0.14)") : "rgba(38,36,33,0.14)"}`,
              borderRadius: 16,
              padding: "24px 28px",
              maxWidth: 440,
              width: "100%",
              boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
              animation: "vickeDialogPop 0.18s cubic-bezier(0.2, 0.7, 0.3, 1.1)",
            }}
          >
            {modalTopo.titulo && (
              <div style={{
                fontSize: 15,
                fontWeight: 700,
                color: modalTopo.tipo === "alert" ? (coresAlert[modalTopo.tipoAlert]?.texto || "#262421") : "#262421",
                marginBottom: modalTopo.mensagem ? 10 : 18,
              }}>
                {modalTopo.titulo}
              </div>
            )}
            {modalTopo.mensagem && (
              <div style={{
                fontSize: 13.5,
                color: "#4b5563",
                lineHeight: 1.55,
                marginBottom: 20,
                whiteSpace: "pre-wrap",
              }}>
                {modalTopo.mensagem}
              </div>
            )}
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              {modalTopo.tipo === "confirm" && (
                <button
                  onClick={() => fecharModal(modalTopo.id, false)}
                  style={{
                    background: "#fff",
                    color: "#4b5563",
                    border: "1.5px solid rgba(38,36,33,0.16)",
                    borderRadius: 12,
                    padding: "8px 18px",
                    fontSize: 13,
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  {modalTopo.cancelar}
                </button>
              )}
              <button
                autoFocus
                onClick={() => fecharModal(modalTopo.id, modalTopo.tipo === "confirm" ? true : undefined)}
                style={{
                  background: modalTopo.destrutivo ? "#dc2626" : "#262421",
                  color: "#fff",
                  border: "none",
                  borderRadius: 12,
                  padding: "8px 20px",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                {modalTopo.confirmar}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toasts — pilha no canto superior direito. Recente embaixo. */}
      {toasts.length > 0 && (
        <div style={{
          position: "fixed",
          top: 20,
          right: 20,
          zIndex: 100001,
          display: "flex",
          flexDirection: "column",
          gap: 8,
          fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
          pointerEvents: "none",
        }}>
          {toasts.map(t => (
            <div
              key={t.id}
              style={{
                background: "#fff",
                border: `1px solid ${t.tipo === "sucesso" ? "#bbf7d0" : "#fecaca"}`,
                borderLeft: `4px solid ${t.tipo === "sucesso" ? "#16a34a" : "#dc2626"}`,
                borderRadius: 12,
                padding: "10px 14px 10px 12px",
                fontSize: 13,
                color: t.tipo === "sucesso" ? "#15803d" : "#b91c1c",
                boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                minWidth: 240,
                maxWidth: 360,
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontWeight: 500,
                animation: "vickeToastSlide 0.24s cubic-bezier(0.2, 0.7, 0.3, 1.1)",
                pointerEvents: "auto",
              }}
            >
              <span style={{ fontSize: 14, flexShrink: 0 }}>
                {t.tipo === "sucesso" ? "✓" : "⚠"}
              </span>
              <span>{t.mensagem}</span>
            </div>
          ))}
        </div>
      )}

      <style>{`
        @keyframes vickeDialogFade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes vickeDialogPop {
          from { opacity: 0; transform: translateY(-8px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes vickeToastSlide {
          from { opacity: 0; transform: translateX(40px); }
          to { opacity: 1; transform: translateX(0); }
        }
      `}</style>
    </>
  );
}

// ═══════════════════════════════════════════════════════════════
// VERSION WATCHER — detecta novos deploys e avisa o usuário
// ═══════════════════════════════════════════════════════════════
// Problema resolvido: mesmo com vercel.json definindo no-cache pro HTML,
// uma sessão aberta há horas continua rodando o JS antigo. Quando o master
// faz npm run cpush, quem está com a app aberta não vê as mudanças até dar
// F5 — e pode cair em bugs como "escritório não aparece no PDF" porque
// o JS em memória não sabe da nova coluna que o backend já espera.
//
// Como funciona:
// 1. No boot, captura o hash do bundle principal (ex: "index-Bkt6z0GT.js")
//    lendo a própria <script type="module" src="/assets/index-XXXX.js"> do HTML.
// 2. A cada 5 min, faz fetch("/?v=timestamp") pra forçar bypass de cache
//    intermediário, lê o HTML retornado, extrai o hash atual do bundle.
// 3. Se o hash mudou → mostra banner persistente com botão "Atualizar".
//    O usuário clica → location.reload() com bypass de cache.
//
// Não reload automático: pode perder trabalho não salvo do usuário.
// Notificação + ação manual é o equilíbrio entre segurança e agilidade.
//
// IGNORA erros de rede silenciosamente: se o usuário está offline,
// o próximo check acaba funcionando. Não queremos poluir com avisos.
// ═══════════════════════════════════════════════════════════════

function _extrairHashBundle(htmlOuDoc) {
  // Aceita documento atual (document) ou string HTML crua do fetch.
  // Padrão: <script type="module" crossorigin src="/assets/index-HASH.js">
  // ou <script type="module" src="/assets/index-HASH.js">
  try {
    let src = "";
    if (typeof htmlOuDoc === "string") {
      const m = htmlOuDoc.match(/<script[^>]*src=["']([^"']*\/assets\/index-[^"']+\.js)["']/);
      src = m ? m[1] : "";
    } else {
      // document atual: procura a tag script que referenciou o bundle
      const scripts = htmlOuDoc.querySelectorAll('script[src*="/assets/index-"]');
      src = scripts.length > 0 ? scripts[0].getAttribute("src") : "";
    }
    if (!src) return null;
    // Extrai só o hash: "/assets/index-Bkt6z0GT.js" → "Bkt6z0GT"
    const h = src.match(/index-([^.]+)\.js/);
    return h ? h[1] : null;
  } catch {
    return null;
  }
}

function VersionWatcher() {
  const [novaVersao, setNovaVersao] = useState(false);
  const hashAtualRef = useRef(null);

  // Limpa o param `_v` da URL se ele existir.
  // Esse param é adicionado pelo botão "Atualizar" deste mesmo componente
  // como cache-buster do reload — depois do reload, ele fica grudado na
  // URL/histórico, o que é feio e desnecessário. Remove silenciosamente
  // sem disparar nova navegação (history.replaceState).
  useEffect(() => {
    try {
      const u = new URL(window.location.href);
      if (u.searchParams.has("_v")) {
        u.searchParams.delete("_v");
        const novaUrl = u.pathname + (u.searchParams.toString() ? "?" + u.searchParams.toString() : "") + u.hash;
        window.history.replaceState({}, "", novaUrl);
      }
    } catch {
      // URL inválida ou ambiente sem history API — ignora silenciosamente
    }
  }, []);

  useEffect(() => {
    // Captura hash inicial do bundle que está rodando agora
    hashAtualRef.current = _extrairHashBundle(document);

    // Se não conseguiu capturar (ex: dev mode sem bundling), desiste silenciosamente
    if (!hashAtualRef.current) return;

    let cancelado = false;

    async function verificar() {
      if (cancelado) return;
      try {
        // Query string quebra cache intermediário — garante que pegamos
        // o HTML mais novo do Vercel, não de proxy/CDN
        const res = await fetch("/?_vck=" + Date.now(), { cache: "no-store" });
        if (!res.ok) return;
        const html = await res.text();
        const hashRemoto = _extrairHashBundle(html);
        if (hashRemoto && hashRemoto !== hashAtualRef.current) {
          setNovaVersao(true);
        }
      } catch {
        // Rede caiu, etc. Ignora — próximo tick tenta de novo.
      }
    }

    // Primeira checagem 30s depois do boot (evita correr na hora do load)
    const t0 = setTimeout(verificar, 30_000);
    // Depois, a cada 5 minutos
    const interval = setInterval(verificar, 5 * 60 * 1000);

    // Re-checa quando a aba volta a ficar visível (usuário voltou depois de
    // horas, muito comum em SaaS) — a 5-min interval pode ter pulado checagem
    function onVisibility() { if (document.visibilityState === "visible") verificar(); }
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelado = true;
      clearTimeout(t0);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  if (!novaVersao) return null;

  return (
    <div
      role="alert"
      style={{
        position: "fixed",
        bottom: 20,
        right: 20,
        zIndex: 100002, // acima de toasts (100001) e modais (100000)
        background: "#262421",
        color: "#fff",
        padding: "14px 18px",
        borderRadius: 14,
        boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
        display: "flex",
        alignItems: "center",
        gap: 14,
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        fontSize: 13,
        animation: "vickeToastSlide 0.28s cubic-bezier(0.2, 0.7, 0.3, 1.1)",
        maxWidth: 360,
      }}
    >
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 600, marginBottom: 2 }}>Nova versão disponível</div>
        <div style={{ fontSize: 12, color: "#d1d5db" }}>Atualize para ver as últimas melhorias.</div>
      </div>
      <button
        onClick={() => {
          // reload(true) é deprecated — cache-busting via query string funciona
          const u = new URL(window.location.href);
          u.searchParams.set("_v", Date.now());
          window.location.href = u.toString();
        }}
        style={{
          background: "#fff",
          color: "#111827",
          border: "none",
          borderRadius: 7,
          padding: "7px 14px",
          fontSize: 12.5,
          fontWeight: 600,
          cursor: "pointer",
          fontFamily: "inherit",
          whiteSpace: "nowrap",
        }}
      >
        Atualizar
      </button>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// SESSION COORDINATOR — múltiplas abas, mesma origem
// ═══════════════════════════════════════════════════════════════
// Problema: localStorage é compartilhado entre TODAS as abas do mesmo
// domínio. Quando o usuário faz login na Aba B, o token salvo na Aba A
// é sobrescrito. Aba A continua com state em memória apontando pra
// usuário antigo, mas qualquer F5 ou bootstrap puxa o novo token →
// inconsistência (UI diz X, backend trata como Y).
//
// Solução: BroadcastChannel (API moderna, suportada em todos browsers
// relevantes) pra coordenar abas em tempo real. Quando uma aba muda
// estado de auth, todas as outras são notificadas e reagem:
//
// - Login com USUÁRIO IGUAL: aba antiga atualiza token silenciosamente.
//   Caso comum quando alguém abre uma 2ª aba pra "trabalhar em paralelo".
//   Sem fricção, sem reload — mesma sessão, token novo válido.
//
// - Login com USUÁRIO DIFERENTE: aba antiga mostra modal "Sessão alterada"
//   e força reload. Inevitável: a sessão atual não é mais válida pra
//   usuário X, e continuar usando geraria erros 403 imprevisíveis.
//
// - Logout: outras abas mostram "Você foi desconectado" e recarregam
//   (caem na tela de login).
//
// - Storage event como fallback: caso BroadcastChannel falhe (rara),
//   o evento `storage` do localStorage também dispara entre abas.
//
// O "líder" (aba atual) NÃO recebe mensagens que ela própria envia —
// API garante isso, então não há eco/loop.
// ═══════════════════════════════════════════════════════════════

const _SESSION_CHANNEL_NAME = "vicke-session";
let _sessionChannel = null;

function _getSessionChannel() {
  if (typeof BroadcastChannel === "undefined") return null;
  if (_sessionChannel) return _sessionChannel;
  try {
    _sessionChannel = new BroadcastChannel(_SESSION_CHANNEL_NAME);
  } catch {
    _sessionChannel = null;
  }
  return _sessionChannel;
}

// Anuncia evento de sessão pras outras abas. Chamar APÓS já ter
// atualizado localStorage (as outras abas vão ler de lá pra atualizar).
function anunciarSessao(tipo, payload) {
  const ch = _getSessionChannel();
  if (!ch) return;
  try {
    ch.postMessage({ tipo, payload, ts: Date.now() });
  } catch { /* canal pode estar fechado, ignora */ }
}

// Hook que aba consumidora usa pra reagir a mudanças vindas de outras abas.
// onOutroUsuario: outra aba logou com user diferente → exibir modal + reload
// onMesmoUsuario: outra aba logou com user igual → atualizar token em memória
// onLogout: outra aba fez logout → exibir modal "desconectado" + reload
function useSessionCoordinator({ usuarioAtual, onOutroUsuario, onMesmoUsuario, onLogout }) {
  useEffect(() => {
    const ch = _getSessionChannel();
    if (!ch) return; // browser sem BroadcastChannel — fallback storage event abaixo

    function handleMessage(ev) {
      const msg = ev.data || {};
      if (!msg.tipo) return;

      if (msg.tipo === "login") {
        const novoUserId = msg.payload?.userId;
        const usuarioIdAtual = usuarioAtual?.id;
        // Sem usuário em memória ainda? Não é nosso problema — ainda na tela de login
        if (!usuarioIdAtual) return;
        if (novoUserId === usuarioIdAtual) {
          onMesmoUsuario && onMesmoUsuario(msg.payload);
        } else {
          onOutroUsuario && onOutroUsuario(msg.payload);
        }
      } else if (msg.tipo === "logout") {
        // Só reagir se a aba atual estava logada
        if (usuarioAtual?.id) {
          onLogout && onLogout();
        }
      }
    }

    ch.addEventListener("message", handleMessage);

    // Fallback: evento `storage` do localStorage. Dispara em outras abas
    // quando o valor de uma chave muda. Útil se BroadcastChannel falhar
    // ou se o navegador for muito antigo.
    function handleStorage(ev) {
      if (ev.key !== "vicke-token" && ev.key !== "vicke-user") return;
      // Token foi removido em outra aba (logout)
      if (ev.key === "vicke-token" && !ev.newValue && usuarioAtual?.id) {
        onLogout && onLogout();
        return;
      }
      // User mudou em outra aba → comparar IDs
      if (ev.key === "vicke-user" && ev.newValue && usuarioAtual?.id) {
        try {
          const novoUser = JSON.parse(ev.newValue);
          if (novoUser?.id && novoUser.id !== usuarioAtual.id) {
            onOutroUsuario && onOutroUsuario({ userId: novoUser.id });
          } else if (novoUser?.id === usuarioAtual.id) {
            onMesmoUsuario && onMesmoUsuario({ userId: novoUser.id });
          }
        } catch { /* JSON ruim, ignora */ }
      }
    }
    window.addEventListener("storage", handleStorage);

    return () => {
      ch.removeEventListener("message", handleMessage);
      window.removeEventListener("storage", handleStorage);
    };
  }, [usuarioAtual?.id, onOutroUsuario, onMesmoUsuario, onLogout]);
}


// ═════════════════════════════════════════════════════════════
// SelectBusca — lista de seleção que abre com o campo de busca em cima
// ═════════════════════════════════════════════════════════════
// Etapa da obra são 53 opções; conta do P&L, 43. Num <select> nativo, achar
// "Reboco interno" é rolar a lista — e num pedido de vinte itens isso se
// repete vinte vezes. Aqui a lista abre com o cursor já dentro do campo de
// busca: digitou "reb", a opção certa já está marcada, Enter escolhe. Setas
// andam, Esc fecha, clique fora fecha, e uma letra digitada com o campo
// fechado abre a lista já filtrando.
//
// Aceita as formas que os módulos já têm em mão, para não obrigar ninguém a
// remontar a lista só para trocar o select:
//   ["m2", "un"]                              → valor = rótulo
//   [{ id, nome }] [{ valor, rotulo }] [{ value, label }]
//   [{ grupo: "Fundação", opcoes: [...] }]      → cabeçalho de grupo (optgroup)
//   [{ valor, rotulo, grupo }]                 → idem, já achatado
// O nome do grupo entra na busca: "fund sap" acha a sapata da fundação.

// ── SelectBusca: parte pura ────────────────────────────

// Ninguém digita "tábua" nem "cerâmica" com acento no meio de um pedido.
function buscaNormal(t) {
  return String(t == null ? "" : t)
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\s+/g, " ").trim();
}

// Achata qualquer das formas aceitas em { valor, rotulo, grupo, busca }.
function opcoesNormalizadas(opcoes) {
  const saida = [];
  (Array.isArray(opcoes) ? opcoes : []).forEach(function (o) {
    if (o == null) return;
    if (typeof o === "string" || typeof o === "number") {
      saida.push({ valor: String(o), rotulo: String(o), grupo: "", extra: "" });
      return;
    }
    if (Array.isArray(o.opcoes)) {
      const nomeGrupo = String(o.grupo || o.titulo || o.label || o.nome || "");
      opcoesNormalizadas(o.opcoes).forEach(function (f) {
        saida.push({ valor: f.valor, rotulo: f.rotulo, grupo: f.grupo || nomeGrupo, extra: f.extra });
      });
      return;
    }
    const valor = o.valor != null ? o.valor : (o.value != null ? o.value : (o.id != null ? o.id : ""));
    const rotulo = o.rotulo != null ? o.rotulo
      : (o.label != null ? o.label : (o.nome != null ? o.nome : String(valor)));
    saida.push({
      valor: String(valor),
      rotulo: String(rotulo),
      grupo: String(o.grupo != null ? o.grupo : (o.macro != null ? o.macro : "")),
      extra: String(o.extra != null ? o.extra : ""),
    });
  });
  return saida.map(function (o) {
    return {
      valor: o.valor, rotulo: o.rotulo, grupo: o.grupo, extra: o.extra,
      busca: buscaNormal([o.rotulo, o.grupo, o.extra].join(" ")),
      // O valor costuma ser um id ("1afw1za") ou um código ("CON-001"). Ele
      // não entra na busca por pedaço — senão o "1" de "módulo 1" achava o
      // Módulo 3 pelo id dele. Só vale quando o que se digitou É o começo
      // do código.
      buscaValor: buscaNormal(o.valor),
      buscaRotulo: buscaNormal(o.rotulo),
    };
  });
}

// Filtra por pedacos soltos ("reb int" acha "Reboco interno") e põe na frente
// quem COMEÇA com o que foi digitado — é essa a opção que a pessoa espera ver
// já marcada depois das primeiras letras.
// Número digitado casa com número inteiro, não com o meio de outro: "1"
// acha "Módulo 1" e "10 mm", mas não o "1" de "L21". Texto casa em qualquer
// lugar, como sempre ("eiro" acha serralheiro).
function casaPedaco(texto, p) {
  if (!/^\d/.test(p)) return texto.indexOf(p) >= 0;
  let i = texto.indexOf(p);
  while (i >= 0) {
    if (i === 0 || !/\d/.test(texto.charAt(i - 1))) return true;
    i = texto.indexOf(p, i + 1);
  }
  return false;
}

function filtrarOpcoes(lista, termo) {
  const alvo = buscaNormal(termo);
  if (!alvo) return lista;
  const partes = alvo.split(" ").filter(Boolean);
  // Na frente quem começa com o que foi digitado; depois quem tem tudo no
  // PRÓPRIO nome; por último quem só casou pelo grupo ou pelo apelido.
  const comeca = [], noNome = [], contem = [];
  lista.forEach(function (o) {
    const rot = o.buscaRotulo != null ? o.buscaRotulo : buscaNormal(o.rotulo);
    const pelaBusca = partes.every(function (p) { return casaPedaco(o.busca, p); });
    const peloCodigo = !!o.buscaValor && o.buscaValor.indexOf(alvo) === 0;
    if (!pelaBusca && !peloCodigo) return;
    if (rot.indexOf(alvo) === 0 || peloCodigo) comeca.push(o);
    else if (partes.every(function (p) { return casaPedaco(rot, p); })) noNome.push(o);
    else contem.push(o);
  });
  return comeca.concat(noNome, contem);
}

// O que não está na lista precisa poder entrar sem sair da lista. Quem já
// escreveu o nome na busca não deve escrevê-lo de novo num formulário: o
// que ele digitou é o nome, e o botão diz isso em vez de "cadastrar novo".
function rotuloDeCriar(termo, oQue) {
  const t = String(termo == null ? "" : termo).trim();
  const coisa = String(oQue || "").trim();
  if (t) return "＋ Cadastrar “" + t + "”";
  return coisa ? "＋ Cadastrar " + coisa : "＋ Cadastrar";
}

// ── SelectBusca: fim da parte pura ────────────────────

const SB_CAMPO = {
  border: "1px solid rgba(38,36,33,0.16)", borderRadius: 12, padding: "9px 12px",
  fontSize: 13, background: "#fff", fontFamily: "inherit", width: "100%",
  boxSizing: "border-box", outline: "none",
};

function SelectBusca(props) {
  const lista = useMemo(function () { return opcoesNormalizadas(props.opcoes); }, [props.opcoes]);
  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState("");
  const [marcado, setMarcado] = useState(0);
  const [caixa, setCaixa] = useState(null);
  const refBotao = useRef(null);
  const refBusca = useRef(null);
  const refPainel = useRef(null);
  // Lista curta não ganha campo de busca, mas continua respondendo às letras
  // como o select nativo: "fu" pula para a primeira opção que começa assim.
  const refDigitado = useRef({ texto: "", quando: 0 });
  // O ouvinte de clique fora é registrado uma vez; o ref mantém o fechar atual.
  const fecharRef = useRef(function () {});
  // O campo de busca só existe depois que o painel foi medido; por isso quem
  // põe o cursor nele é o próprio nascimento do campo, e não um temporizador
  // que pode disparar antes — ou depois de o clique devolver o foco ao corpo.
  const jaFocou = useRef(false);

  const valorAtual = props.value == null ? "" : String(props.value);
  const escolhida = lista.filter(function (o) { return o.valor === valorAtual; })[0];
  const filtradas = useMemo(function () { return filtrarOpcoes(lista, termo); }, [lista, termo]);
  // O catálogo de insumos passa de mil linhas: desenhar todas só para a
  // pessoa digitar três letras é trabalho jogado fora. Mostra as primeiras e
  // avisa que refinar a busca traz o resto.
  const teto = props.teto == null ? 200 : props.teto;
  const visiveis = useMemo(function () { return filtradas.slice(0, teto); }, [filtradas, teto]);
  // Um select de duas opções (Material/Prestador) só piora com campo de busca.
  const minimo = props.minimoParaBusca == null ? 6 : props.minimoParaBusca;
  const comBusca = props.semBusca ? false : lista.length >= minimo;

  // Painel em position:fixed, medido a partir do botão: assim ele não é
  // cortado por tabela com overflow nem por card com borda arredondada.
  const medir = useCallback(function () {
    const el = refBotao.current;
    if (!el || typeof window === "undefined") return;
    const r = el.getBoundingClientRect();
    const tetoAltura = 320;
    const abaixo = window.innerHeight - r.bottom - 10;
    const acima = r.top - 10;
    const paraBaixo = abaixo >= 200 || abaixo >= acima;
    const largura = Math.max(r.width, 250);
    setCaixa({
      esquerda: Math.max(8, Math.min(r.left, window.innerWidth - largura - 8)),
      largura: largura,
      topo: paraBaixo ? r.bottom + 4 : null,
      base: paraBaixo ? null : Math.max(8, window.innerHeight - r.top + 4),
      altura: Math.max(150, Math.min(tetoAltura, (paraBaixo ? abaixo : acima))),
    });
  }, []);

  fecharRef.current = fechar;

  useEffect(function () {
    if (props.abrirAoMontar) abrir("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(function () {
    if (!aberto) return;
    medir();
    function fora(ev) {
      if (refPainel.current && refPainel.current.contains(ev.target)) return;
      if (refBotao.current && refBotao.current.contains(ev.target)) return;
      fecharRef.current();
    }
    document.addEventListener("mousedown", fora, true);
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return function () {
      document.removeEventListener("mousedown", fora, true);
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
    };
  }, [aberto, medir]);

  // O foco vai para o campo de busca (ou para o painel, quando a lista é
  // curta e não tem busca) — é o que faz as setas e o Enter funcionarem.
  useEffect(function () {
    if (!aberto) return;
    const t = setTimeout(function () {
      if (comBusca && refBusca.current) refBusca.current.focus();
      else if (refPainel.current) refPainel.current.focus();
    }, 0);
    return function () { clearTimeout(t); };
  }, [aberto, comBusca]);

  useEffect(function () {
    if (!aberto || !refPainel.current) return;
    const el = refPainel.current.querySelector('[data-sb-idx="' + marcado + '"]');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
  }, [aberto, marcado, termo]);

  function abrir(comLetra) {
    jaFocou.current = false;
    setTermo(comLetra || "");
    setMarcado(0);
    setAberto(true);
  }

  // Fechar sem escolher é diferente de escolher: o <select> nativo dispara
  // blur, e há tela que conta com isso para desmontar o campo.
  function fechar() {
    setAberto(false);
    setTermo("");
    if (props.aoFechar) props.aoFechar();
  }

  function escolher(o) {
    setAberto(false);
    setTermo("");
    if (props.onChange) props.onChange(o.valor, o);
  }

  function criar() {
    const q = String(termo || "").trim();
    fechar();
    if (props.aoCriar) props.aoCriar(q);
  }

  function aoTeclar(e) {
    if (e.key === "Escape") {
      e.preventDefault(); fechar();
      if (refBotao.current) refBotao.current.focus();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setMarcado(function (m) { return Math.min(visiveis.length - 1, m + 1); });
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setMarcado(function (m) { return Math.max(0, m - 1); });
      return;
    }
    if (e.key === "Home") { e.preventDefault(); setMarcado(0); return; }
    if (e.key === "End") { e.preventDefault(); setMarcado(Math.max(0, visiveis.length - 1)); return; }
    if (e.key === "Enter") {
      e.preventDefault();
      const o = visiveis[marcado];
      if (o) escolher(o);
      else if (props.aoCriar && visiveis.length === 0) criar();
      return;
    }
    if (e.key === "Tab") { fechar(); return; }
    if (!comBusca && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const agora = Date.now();
      const d = refDigitado.current;
      d.texto = (agora - d.quando < 900 ? d.texto : "") + e.key;
      d.quando = agora;
      const alvo = buscaNormal(d.texto);
      for (let i = 0; i < visiveis.length; i++) {
        if (buscaNormal(visiveis[i].rotulo).indexOf(alvo) === 0) { setMarcado(i); break; }
      }
    }
  }

  const estiloBotao = Object.assign({}, props.style || SB_CAMPO, {
    // Dentro de grade (1fr), o botão crescia até caber o rótulo inteiro — um
    // texto comprido de orçamento empurrava a linha para fora da tela. Com
    // mínimo 0 ele obedece a coluna e corta com reticências.
    minWidth: props.style && props.style.minWidth != null ? props.style.minWidth : 0,
    maxWidth: props.style && props.style.maxWidth != null ? props.style.maxWidth : "100%",
    cursor: props.disabled ? "default" : "pointer",
    textAlign: "left",
    display: "flex",
    alignItems: "center",
    gap: 6,
    opacity: props.disabled ? 0.6 : 1,
    color: escolhida ? "#111827" : "#9ca3af",
  });

  return (
    <>
      <button type="button" ref={refBotao} disabled={!!props.disabled} id={props.id}
        className={props.className}
        /* Diz que isto é um CAMPO, e não um botão de ação: é o que permite à
           regra de toque do celular engordar os campos sem engordar junto o
           "Editar" e o "Excluir" das listas. */
        data-vk-campo="1"
        title={props.title || (escolhida ? escolhida.rotulo : "")}
        style={estiloBotao}
        onClick={function () { if (props.disabled) return; if (aberto) fechar(); else abrir(""); }}
        onKeyDown={function (e) {
          if (props.disabled) return;
          if (aberto) return;
          if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") { e.preventDefault(); abrir(""); return; }
          if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); abrir(e.key); }
        }}>
        <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {escolhida ? escolhida.rotulo : (props.vazio || "— escolher —")}
        </span>
        <span style={{ color: "#9ca3af", fontSize: 9, flexShrink: 0 }}>▾</span>
      </button>

      {aberto && caixa && (
        <div ref={refPainel} tabIndex={-1} onKeyDown={comBusca ? undefined : aoTeclar}
          /* A lista mora dentro do <label> de quem a usa (o "Mês" do
             fechamento, por exemplo). Sem isto, o clique numa opção também
             "clicava" o rótulo, que reabria a lista na mesma hora — ela
             parecia não fechar depois da escolha. */
          onClick={function (ev) { ev.preventDefault(); }}
          style={{
            position: "fixed", zIndex: 4200, left: caixa.esquerda, width: caixa.largura,
            top: caixa.topo != null ? caixa.topo : undefined,
            bottom: caixa.topo != null ? undefined : caixa.base,
            maxHeight: caixa.altura, display: "flex", flexDirection: "column",
            background: "#fff", border: "1px solid rgba(38,36,33,0.16)", borderRadius: 12,
            boxShadow: "0 14px 36px rgba(0,0,0,0.18)", overflow: "hidden", outline: "none",
          }}>
          {comBusca && (
            <div style={{ padding: 8, borderBottom: "1px solid rgba(38,36,33,0.08)", flexShrink: 0 }}>
              <input value={termo} onKeyDown={aoTeclar}
                ref={function (el) {
                  refBusca.current = el;
                  if (el && !jaFocou.current) { jaFocou.current = true; el.focus(); }
                }}
                placeholder={props.placeholder || "Procurar…"}
                onChange={function (e) { setTermo(e.target.value); setMarcado(0); }}
                style={{
                  border: "1px solid #0474f4", borderRadius: 9, padding: "7px 10px", fontSize: 13,
                  width: "100%", boxSizing: "border-box", outline: "none", fontFamily: "inherit",
                }} />
            </div>
          )}
          {/* Cadastrar fica no topo, logo abaixo da busca: quem não achou não
              precisa rolar a lista inteira até o fim para criar. Quando a busca
              não acha nada, ela fica destacada e o Enter cadastra. */}
          {props.aoCriar && (
            <div data-sb-criar="1" role="button"
              onMouseDown={function (ev) { ev.preventDefault(); }}
              onClick={criar}
              style={{
                padding: "9px 12px", fontSize: 12.5, cursor: "pointer", flexShrink: 0,
                borderBottom: "1px solid rgba(38,36,33,0.10)",
                background: visiveis.length === 0 ? "#eef5ff" : "#fff",
                color: "#0474f4", fontWeight: 600,
              }}>
              {rotuloDeCriar(termo, props.criarRotulo)}
            </div>
          )}
          <div style={{ overflowY: "auto", flex: 1 }}>
            {visiveis.length === 0 && (
              <div style={{ padding: "12px 12px", fontSize: 12.5, color: "#9ca3af" }}>
                {props.aoCriar && String(termo || "").trim()
                  ? "nada com esse nome — use o cadastrar aí em cima"
                  : "nada com esse nome"}
              </div>
            )}
            {visiveis.map(function (o, i) {
              const cabecalho = o.grupo && (i === 0 || visiveis[i - 1].grupo !== o.grupo);
              const atual = o.valor === valorAtual;
              return (
                <Fragment key={o.valor + "\u0000" + i}>
                  {cabecalho && (
                    <div style={{
                      padding: "7px 12px 3px", fontSize: 10, fontWeight: 700, letterSpacing: 0.5,
                      textTransform: "uppercase", color: "#9ca3af",
                    }}>{o.grupo}</div>
                  )}
                  <div data-sb-idx={i}
                    onMouseEnter={function () { setMarcado(i); }}
                    onMouseDown={function (ev) { ev.preventDefault(); }}
                    onClick={function () { escolher(o); }}
                    style={{
                      padding: "8px 12px", fontSize: 13, cursor: "pointer", lineHeight: 1.3,
                      background: i === marcado ? "#eef5ff" : "transparent",
                      color: i === marcado ? "#0474f4" : "#111827",
                      fontWeight: atual ? 600 : 400,
                    }}>
                    {o.rotulo}
                  </div>
                </Fragment>
              );
            })}
            {filtradas.length > visiveis.length && (
              <div style={{ padding: "8px 12px", fontSize: 11, color: "#9ca3af", borderTop: "1px solid rgba(38,36,33,0.06)" }}>
                mostrando {visiveis.length} de {filtradas.length} — escreva mais para achar o resto
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}


// ── Selecao ────────────────────────────────────────────
// Troca direta do <select> nativo: mesmos <option> e <optgroup> dentro, mesmo
// onChange com e.target.value. Serve para varrer o app inteiro sem reescrever
// sessenta handlers — quem precisa montar a lista de fora usa o SelectBusca.

// ── Selecao: parte pura ──────────────────────────────

function textoDeFilhos(n) {
  if (n == null || n === false || n === true) return "";
  if (typeof n === "string") return n;
  if (typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(textoDeFilhos).join("");
  if (typeof n === "object" && n.props) return textoDeFilhos(n.props.children);
  return "";
}

function opcoesDosFilhos(filhos) {
  const saida = [];
  function anda(n, grupo) {
    if (n == null || n === false || n === true || n === "") return;
    if (Array.isArray(n)) { n.forEach(function (x) { anda(x, grupo); }); return; }
    if (typeof n !== "object" || !n.props) return;
    if (n.type === "optgroup") { anda(n.props.children, String(n.props.label || "")); return; }
    if (n.type === "option") {
      const rotulo = textoDeFilhos(n.props.children);
      // <option key={e}>{e}</option> sem value vale pelo próprio texto, como no nativo.
      const valor = n.props.value != null ? String(n.props.value) : rotulo;
      saida.push({ valor: valor, rotulo: rotulo || valor, grupo: grupo || "" });
      return;
    }
    if (n.props.children != null) anda(n.props.children, grupo);
  }
  anda(filhos, "");
  return saida;
}

// ── Selecao: fim da parte pura ──────────────────────

function Selecao(props) {
  const opcoes = useMemo(function () { return opcoesDosFilhos(props.children); }, [props.children]);
  const controlado = props.value !== undefined;
  const [interno, setInterno] = useState(props.defaultValue == null ? "" : String(props.defaultValue));
  const escolheu = useRef(false);
  const valor = controlado ? props.value : interno;

  function aoEscolher(v) {
    escolheu.current = true;
    if (!controlado) setInterno(v);
    if (props.onChange) {
      props.onChange({
        target: { value: v }, currentTarget: { value: v },
        stopPropagation: function () {}, preventDefault: function () {},
      });
    }
  }

  return (
    <SelectBusca
      style={props.style} className={props.className} id={props.id} title={props.title}
      value={valor == null ? "" : String(valor)} opcoes={opcoes}
      disabled={props.disabled} vazio={props.vazio} placeholder={props.placeholder}
      minimoParaBusca={props.minimoParaBusca} semBusca={props.semBusca}
      abrirAoMontar={props.autoFocus}
      aoCriar={props.aoCriar} criarRotulo={props.criarRotulo}
      aoFechar={function () { if (!escolheu.current && props.onBlur) props.onBlur({ target: { value: valor } }); }}
      onChange={aoEscolher} />
  );
}

// ── Menu de ações de uma linha ("⋯") ────────────────────────────
// Numa lista de vinte linhas, três botões em cada uma competem com o que a
// linha tem a dizer — e o botão vermelho de apagar é o que mais puxa o olho,
// sendo o que menos se usa. Fica à vista só o que se faz toda hora; o resto
// se recolhe aqui.
//
// O painel é position:fixed, medido a partir do botão, pela mesma razão do
// SelectBusca: dentro de uma tabela com overflow, um painel absoluto seria
// cortado pela borda do card.
// ── Arrastar a tabela com o mouse ───────────────────────────────
// Clicar e arrastar rola a caixa para os lados e para cima/baixo, como a
// "mãozinha" de um PDF. Cuidados para não atrapalhar o resto:
//   · só mouse — no celular o dedo já rola sozinho;
//   · só começa depois de 6px de movimento: clique parado continua clique
//     (abrir linha, ordenar coluna);
//   · não começa em botão, link, campo, caixa de marcar ou menu;
//   · o clique que encerra um arraste é engolido (não abre nada sem querer);
//   · para SELECIONAR texto (copiar um valor), segure Alt enquanto arrasta —
//     ou dê dois cliques na palavra.
function useArrastarParaRolar(ref) {
  // liga uma vez por elemento: re-render no meio do arraste não perde o gesto
  const estado = useRef({ el: null, soltar: null });
  useEffect(() => () => { if (estado.current.soltar) estado.current.soltar(); }, []);
  useEffect(() => {
    const el = (ref && ref.current) || null;
    if (estado.current.el === el) return;
    if (estado.current.soltar) estado.current.soltar();
    estado.current = { el, soltar: null };
    if (!el || typeof window === "undefined") return;
    let ini = null, arrastando = false, fim = 0;
    const interativo = (t) => !!(t && t.closest && t.closest("button, a, input, select, textarea, label, [role=button], [contenteditable=true], [data-vk-sem-arraste]"));
    const down = (e) => {
      if (e.button !== 0 || e.pointerType === "touch" || e.pointerType === "pen" || e.altKey || interativo(e.target)) return;
      ini = { x: e.clientX, y: e.clientY, l: el.scrollLeft, t: el.scrollTop }; arrastando = false;
    };
    const move = (e) => {
      if (!ini) return;
      const dx = e.clientX - ini.x, dy = e.clientY - ini.y;
      if (!arrastando) {
        if (Math.abs(dx) + Math.abs(dy) < 6) return;
        arrastando = true;
        el.style.cursor = "grabbing"; el.style.userSelect = "none";
        try { window.getSelection().removeAllRanges(); } catch (_) { /* nada */ }
      }
      el.scrollLeft = ini.l - dx; el.scrollTop = ini.t - dy;
      e.preventDefault();
    };
    const up = () => {
      if (!ini) return;
      ini = null;
      if (arrastando) { fim = Date.now(); arrastando = false; }
      el.style.cursor = "grab"; el.style.userSelect = "";
    };
    const clique = (e) => { if (Date.now() - fim < 250) { e.stopPropagation(); e.preventDefault(); } };
    el.style.cursor = "grab";
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    el.addEventListener("click", clique, true);
    estado.current.soltar = () => {
      el.style.cursor = "";
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      el.removeEventListener("click", clique, true);
    };
  });
}

function MenuDeAcoes(props) {
  const itens = (props.itens || []).filter(Boolean);
  // No celular o dedo precisa de alvo: o botao e cada linha do menu passam
  // de 30 para 44px. No desktop o botao continua pequeno, que e o pedido.
  const toque = props.toque != null ? !!props.toque
    : (typeof window !== "undefined" && window.innerWidth < 768);
  const [caixa, setCaixa] = useState(null);
  const refBotao = useRef(null);
  const refPainel = useRef(null);
  const aberto = !!caixa;

  const fechar = useCallback(function () { setCaixa(null); }, []);

  const abrir = useCallback(function () {
    const el = refBotao.current;
    if (!el || typeof window === "undefined") { setCaixa({ top: 0, left: 0 }); return; }
    const r = el.getBoundingClientRect();
    const largura = 164;
    const alturaEstimada = 14 + itens.length * (toque ? 46 : 36);
    const cabeAbaixo = window.innerHeight - r.bottom - 8 >= alturaEstimada;
    // Encosta à direita do botão — é de onde o menu "sai". Quando o botão
    // está perto da margem esquerda (no celular a coluna de ações fica à
    // esquerda), isso jogaria o painel para fora da tela: aí ele encosta à
    // esquerda do botão. Nos dois casos, sem passar das bordas.
    const naDireita = r.right - largura;
    const bruto = naDireita >= 8 ? naDireita : r.left;
    setCaixa({
      left: Math.max(8, Math.min(bruto, window.innerWidth - largura - 8)),
      top: cabeAbaixo ? r.bottom + 6 : Math.max(8, r.top - alturaEstimada - 6),
      largura: largura,
    });
  }, [itens.length, toque]);

  useEffect(function () {
    if (!aberto || typeof document === "undefined") return;
    const foraDaqui = function (e) {
      const p = refPainel.current, b = refBotao.current;
      if (p && p.contains(e.target)) return;
      if (b && b.contains(e.target)) return;
      fechar();
    };
    const naTecla = function (e) { if (e.key === "Escape") fechar(); };
    // Rolar com o menu aberto deixaria o painel parado longe do botão que o
    // abriu — fechar é mais honesto que persegui-lo.
    document.addEventListener("mousedown", foraDaqui, true);
    document.addEventListener("keydown", naTecla, true);
    window.addEventListener("scroll", fechar, true);
    window.addEventListener("resize", fechar);
    return function () {
      document.removeEventListener("mousedown", foraDaqui, true);
      document.removeEventListener("keydown", naTecla, true);
      window.removeEventListener("scroll", fechar, true);
      window.removeEventListener("resize", fechar);
    };
  }, [aberto, fechar]);

  if (!itens.length) return null;

  return (
    <>
      <button ref={refBotao} type="button" aria-haspopup="menu" aria-expanded={aberto ? "true" : "false"}
        title={props.title || "Mais ações"}
        onClick={function (e) { e.stopPropagation(); if (aberto) fechar(); else abrir(); }}
        /* sem borda: o clique do mouse não deixa o contorno de foco no lugar
           da borda que se tirou (pelo teclado, o foco continua aparecendo) */
        onMouseDown={props.semBorda ? function (e) { e.preventDefault(); } : undefined}
        style={{
          // semBorda: os três pontinhos discretos, no canto da linha — sem
          // caixa em volta disputando com o botão da ação principal.
          background: aberto ? "rgba(38,36,33,0.06)" : (props.semBorda ? "transparent" : "#fff"),
          color: props.semBorda ? "#6b7280" : "#4b5563",
          border: props.semBorda ? "none" : "1.5px solid rgba(38,36,33,0.16)", borderRadius: props.semBorda ? 8 : 10,
          width: toque ? 44 : (props.semBorda ? 28 : props.compacto ? 32 : 36),
          height: toque ? (props.semBorda ? 36 : 44) : (props.semBorda ? 22 : props.compacto ? 30 : 34),
          display: "inline-flex", alignItems: "center", justifyContent: "center",
          fontSize: 15, lineHeight: 1, cursor: "pointer", fontFamily: "inherit", padding: 0,
          flexShrink: 0,
        }}>
        <span aria-hidden="true" style={{ marginTop: -3, letterSpacing: 1 }}>···</span>
      </button>
      {aberto && (
        <div ref={refPainel} data-vk-menu-acoes="1" role="menu"
          onClick={function (e) { e.stopPropagation(); }}
          style={{
            position: "fixed", top: caixa.top, left: caixa.left, width: caixa.largura,
            background: "#fff", border: "1px solid rgba(38,36,33,0.14)", borderRadius: 12,
            boxShadow: "0 16px 40px -16px rgba(17,24,39,0.45)", padding: 6, zIndex: 80,
          }}>
          {itens.map(function (it, i) {
            return (
              <button key={i} type="button" role="menuitem" disabled={it.desativado}
                onClick={function () { fechar(); if (it.onClick) it.onClick(); }}
                style={{
                  display: "block", width: "100%", textAlign: "left",
                  background: "none", border: "none", borderRadius: 8,
                  padding: toque ? "13px 10px" : "9px 10px", minHeight: toque ? 44 : "auto",
                  fontSize: toque ? 14 : 13, fontFamily: "inherit",
                  color: it.destrutivo ? "#dc2626" : "#111827",
                  cursor: it.desativado ? "default" : "pointer",
                  opacity: it.desativado ? 0.45 : 1,
                }}
                onMouseEnter={function (e) { if (!it.desativado) e.currentTarget.style.background = "rgba(38,36,33,0.05)"; }}
                onMouseLeave={function (e) { e.currentTarget.style.background = "none"; }}>
                {it.rotulo}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

// ═══════════════════════════════════════════════════════════════
// LISTA DE SELEÇÃO — obras, clientes: escolher um e abrir
// ═══════════════════════════════════════════════════════════════
// A ordem é alfabética e não muda: nem por status, nem por data, nem por
// uso. Quem procura "Cobop" encontra sempre no mesmo lugar. A busca filtra
// enquanto se digita, sem acento e sem caixa, palavra por palavra.

// ── ListaDeSelecao: parte pura ─────────────────────────
function cmpListaDeSelecao(a, b) {
  return String(a == null ? "" : a).localeCompare(String(b == null ? "" : b), "pt-BR", { sensitivity: "base", numeric: true });
}

function ordemDaListaDeSelecao(itens) {
  return (Array.isArray(itens) ? itens : []).filter(Boolean).slice().sort(function (a, b) {
    return cmpListaDeSelecao(a.titulo, b.titulo) || cmpListaDeSelecao(a.subtitulo, b.subtitulo)
      || cmpListaDeSelecao(String(a.id), String(b.id));
  });
}

function filtrarListaDeSelecao(itens, termo) {
  const t = buscaNormal(termo);
  if (!t) return itens || [];
  const palavras = t.split(" ");
  return (itens || []).filter(function (it) {
    const alvo = buscaNormal([it.titulo, it.subtitulo, it.etiqueta, it.busca].filter(Boolean).join(" "));
    return palavras.every(function (w) { return alvo.indexOf(w) >= 0; });
  });
}

function letraDaListaDeSelecao(titulo) {
  const l = buscaNormal(titulo).charAt(0).toUpperCase();
  return /[A-Z]/.test(l) ? l : "#";
}

function iniciaisDaListaDeSelecao(titulo) {
  const p = String(titulo || "").trim().split(/\s+/).filter(function (w) { return /[A-Za-zÀ-ÿ0-9]/.test(w.charAt(0)); });
  return p.slice(0, 2).map(function (w) { return w.charAt(0); }).join("").toUpperCase() || "·";
}
// ── ListaDeSelecao: fim da parte pura ─────────────────

// A barra de procurar: a mesma nas listas (obras, clientes) e nas telas que
// têm os próprios cartões (Portal de cotação). Quem usa filtra a lista.
function BarraProcurar({ valor, aoMudar, placeholder, isMobile, aoTeclar }) {
  const [focada, setFocada] = useState(false);
  const refBusca = useRef(null);
  useEffect(function () {
    if (!isMobile && refBusca.current) { try { refBusca.current.focus({ preventScroll: true }); } catch (e) { /* sem foco */ } }
  }, []);
  function teclas(e) {
    if (aoTeclar) aoTeclar(e);
    else if (e.key === "Escape") aoMudar("");
  }
  return (
    <div data-vk-barra-procurar style={{ minWidth: 0 }}>
      {/* A moldura é a da pílula: o campo de dentro não ganha a borda, o
          halo nem a altura mínima que a regra geral dos campos dá. */}
      <style>{`
        [data-vk-barra-procurar] input[data-vk-lista-busca],
        [data-vk-barra-procurar] input[data-vk-lista-busca]:hover,
        [data-vk-barra-procurar] input[data-vk-lista-busca]:focus {
          border: none !important; box-shadow: none !important; outline: none !important; min-height: 0 !important;
        }`}</style>
      <div onClick={function () { if (refBusca.current) refBusca.current.focus(); }}
        style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12, cursor: "text",
        border: "1.5px solid " + (focada ? "rgba(4,116,244,0.55)" : "rgba(38,36,33,0.14)"),
        borderRadius: 999, background: "#fff", padding: isMobile ? "12px 16px" : "11px 18px",
        transition: "border-color .15s, box-shadow .15s",
        boxShadow: focada ? "0 0 0 4px rgba(4,116,244,0.10)" : "0 1px 2px rgba(38,36,33,0.04)" }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
          style={{ color: focada ? "#0474f4" : "#9ca3af", flexShrink: 0 }}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
        <input ref={refBusca} data-vk-lista-busca value={valor} onChange={function (e) { aoMudar(e.target.value); }}
          onFocus={function () { setFocada(true); }} onBlur={function () { setFocada(false); }} onKeyDown={teclas}
          placeholder={placeholder || "Procurar…"} aria-label={placeholder || "Procurar"}
          style={{ flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent",
            fontFamily: "inherit", fontSize: isMobile ? 16 : 14.5, color: "#111827" }} />
        {valor ? (
          <button type="button" onClick={function () { aoMudar(""); if (refBusca.current) refBusca.current.focus(); }} title="Limpar"
            style={{ border: "none", background: "rgba(38,36,33,0.06)", color: "#4b5563", cursor: "pointer", fontFamily: "inherit",
              fontSize: 14, lineHeight: 1, width: 24, height: 24, borderRadius: 999, flexShrink: 0 }}>×</button>
        ) : null}
      </div>
    </div>
  );
}

// itens: [{ id, titulo, subtitulo?, etiqueta?, busca?, apagado?, acoes? }]
function ListaDeSelecao({ itens, aoEscolher, placeholder, vazio, isMobile, topo, nomeDoItem }) {
  const [busca, setBusca] = useState("");
  const [ativo, setAtivo] = useState(-1);
  const ordenados = useMemo(function () { return ordemDaListaDeSelecao(itens); }, [itens]);
  const vistos = filtrarListaDeSelecao(ordenados, busca);
  const procurando = !!buscaNormal(busca);
  useEffect(function () { setAtivo(procurando && vistos.length ? 0 : -1); }, [busca]);
  function escolher(it) { if (it && !it.apagado && aoEscolher) aoEscolher(it); }
  function teclas(e) {
    if (e.key === "ArrowDown") { e.preventDefault(); setAtivo(function (i) { return Math.min(vistos.length - 1, i + 1); }); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAtivo(function (i) { return Math.max(0, i - 1); }); }
    else if (e.key === "Enter") { if (ativo >= 0 && vistos[ativo]) { e.preventDefault(); escolher(vistos[ativo]); } }
    else if (e.key === "Escape") { setBusca(""); }
  }
  useEffect(function () {
    if (ativo < 0) return;
    const el = document.querySelector('[data-vk-lista-idx="' + ativo + '"]');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
  }, [ativo]);
  const nome = nomeDoItem || ["item", "itens"];
  let letraAnterior = "";
  return (
    <div data-vk-lista-selecao style={{ maxWidth: VK_PAGINA_MAX, minWidth: 0 }}>
      <BarraProcurar valor={busca} aoMudar={setBusca} placeholder={placeholder} isMobile={isMobile} aoTeclar={teclas} />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>{topo || null}</div>
        <div data-vk-lista-contagem style={{ fontSize: 12, color: "#6b7280" }}>
          {procurando ? vistos.length + " de " + ordenados.length : ordenados.length} {ordenados.length === 1 ? nome[0] : nome[1]}
        </div>
      </div>
      {vistos.length === 0 ? (
        <div style={{ padding: "40px 20px", textAlign: "center", border: "1px dashed rgba(38,36,33,0.18)", borderRadius: 14,
          background: "#fafafa", color: "#4b5563", fontSize: 13 }}>
          {procurando ? <>Nada encontrado para “{busca.trim()}”.</> : (vazio || "Nada por aqui ainda.")}
        </div>
      ) : (
        <div style={{ background: "#fff", border: "1px solid rgba(38,36,33,0.12)", borderRadius: 14, overflow: "hidden" }}>
          {vistos.map(function (it, i) {
            const letra = letraDaListaDeSelecao(it.titulo);
            const cabeca = !procurando && letra !== letraAnterior;
            letraAnterior = letra;
            const marcado = i === ativo;
            return (
              <Fragment key={it.id}>
                {cabeca && (
                  <div data-vk-lista-letra style={{ padding: "7px 16px 5px", fontSize: 11, fontWeight: 700, letterSpacing: 0.6,
                    color: "#0474f4", background: "#f7f9fc", borderTop: i > 0 ? "1px solid rgba(38,36,33,0.08)" : "none" }}>{letra}</div>
                )}
                <div data-vk-lista-item data-vk-lista-idx={i} role="button" tabIndex={-1}
                  onClick={function () { escolher(it); }} onMouseEnter={function () { setAtivo(i); }}
                  style={{ display: "flex", alignItems: "center", gap: 12, padding: isMobile ? "12px 14px" : "11px 16px",
                    minHeight: 52, boxSizing: "border-box", cursor: it.apagado ? "default" : "pointer",
                    borderTop: !cabeca && i > 0 ? "1px solid rgba(38,36,33,0.06)" : "none",
                    background: marcado && !it.apagado ? "rgba(4,116,244,0.06)" : "#fff", opacity: it.apagado ? 0.55 : 1 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 999, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 12, fontWeight: 700, background: marcado ? "rgba(4,116,244,0.14)" : "#eef5ff", color: "#0474f4" }}>
                    {iniciaisDaListaDeSelecao(it.titulo)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: "#111827", overflowWrap: "anywhere", lineHeight: 1.3 }}>{it.titulo}</div>
                    {it.subtitulo ? (
                      <div style={{ fontSize: 12.5, color: "#6b7280", marginTop: 1, overflowWrap: "anywhere", lineHeight: 1.3 }}>{it.subtitulo}</div>
                    ) : null}
                  </div>
                  {it.etiqueta ? (
                    <span style={{ fontSize: 11, fontWeight: 600, color: it.corEtiqueta || "#4b5563", background: it.fundoEtiqueta || "#f3f4f6",
                      borderRadius: 999, padding: "3px 9px", flexShrink: 0, whiteSpace: "nowrap" }}>{it.etiqueta}</span>
                  ) : null}
                  {it.acoes ? <div style={{ display: "flex", gap: 6, flexShrink: 0 }} onClick={function (e) { e.stopPropagation(); }}>{it.acoes}</div> : null}
                  {!it.apagado && <span aria-hidden style={{ color: marcado ? "#0474f4" : "#c4c9d2", fontSize: 18, lineHeight: 1, flexShrink: 0 }}>›</span>}
                </div>
              </Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}
