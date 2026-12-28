// ═══════════════════════════════════════════════════════════════
// TESTE PROJETO — protótipo de traço de parede (planta + 3D + quantitativo)
// ═══════════════════════════════════════════════════════════════
// Módulo isolado de teste: não lê nem grava nada no backend. O usuário
// clica na planta para marcar pontos; cada trecho vira uma parede com
// espessura e altura. O 3D é desenhado com Three.js, carregado sob demanda
// do cdnjs (só quando a tela abre — não entra no bundle). Quantitativo
// simples: comprimento, área, blocos 14x19x39 (12,5/m² + 5%) e reboco 2 faces.
// arraste sem atraso: a planta é redesenhada no mesmo quadro do movimento
import { useLayoutEffect as tpUseLayoutEffect } from "react";
import { flushSync as tpFlushSync } from "react-dom";

const TP_AZUL = "#0474f4";
const TP_MUNDO = 12;   // largura da planta em metros
const TP_GRADE = 0.5;  // snap
const tpFmt = (v, d = 2) => Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const tpLen = (w) => Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);

let _tpThreePromise = null;
function tpCarregarThree() {
  if (typeof window !== "undefined" && window.THREE) return Promise.resolve(window.THREE);
  if (_tpThreePromise) return _tpThreePromise;
  _tpThreePromise = new Promise((ok, erro) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";
    s.onload = () => ok(window.THREE);
    s.onerror = () => { _tpThreePromise = null; erro(new Error("Não foi possível carregar o 3D.")); };
    document.head.appendChild(s);
  });
  return _tpThreePromise;
}

// Campo numérico que só confirma ao sair do campo ou apertar Enter — assim
// cada edição vira um passo só no Desfazer. valor null = vários valores.
function TpCampo({ id, rotulo, valor, casas = 2, onConfirmar, min = 0, somenteLeitura, vazio }) {
  const fmt = (v) => (v == null || !isFinite(v) ? "" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }));
  const [txt, setTxt] = useState(fmt(valor));
  const foco = useRef(false);
  useEffect(() => { if (!foco.current) setTxt(fmt(valor)); }, [valor, casas]);
  const confirmar = () => {
    const t = String(txt).trim();
    const n = parseFloat(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
    if (isFinite(n) && n > min && (valor == null || Math.abs(n - valor) > 1e-9)) { const r = onConfirmar(n); setTxt(fmt(r === false ? valor : n)); }
    else setTxt(fmt(valor));
  };
  return (
    <div style={{ minWidth: 0 }}>
      <label htmlFor={id} style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>{rotulo}</label>
      <input id={id} inputMode="decimal" value={txt} placeholder={valor == null ? (vazio || "vários") : ""} readOnly={somenteLeitura}
        onChange={(e) => setTxt(e.target.value)}
        onFocus={() => { foco.current = true; }}
        onBlur={() => { foco.current = false; if (!somenteLeitura) confirmar(); }}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setTxt(fmt(valor)); e.currentTarget.blur(); } }}
        style={{ width: "100%", boxSizing: "border-box", padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontVariantNumeric: "tabular-nums", fontFamily: "inherit", background: somenteLeitura ? "#f3f4f6" : "#fff", color: somenteLeitura ? "#4b5563" : "#111827" }} />
    </div>
  );
}

// Geometria de polígonos (contrapiso e laje)
const tpAreaPoli = (pts) => { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; };
const tpPerimPoli = (pts) => { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += Math.hypot(b.x - a.x, b.y - a.y); } return s; };
const tpCentro = (pts) => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });
// Ponto do rótulo de um cômodo: o meio dele, mesmo num cômodo em L (onde a
// média dos vértices pode cair fora ou colada numa parede) — o ponto interno
// mais afastado das bordas, preferindo o centro quando ele serve.
function tpPontoRotulo(pts) {
  if (!pts || pts.length < 3) return pts && pts[0] ? pts[0] : { x: 0, y: 0 };
  const dBorda = (q) => { let m = Infinity; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], vx = b.x - a.x, vy = b.y - a.y, L2 = vx * vx + vy * vy || 1e-12; const t = Math.max(0, Math.min(1, ((q.x - a.x) * vx + (q.y - a.y) * vy) / L2)); m = Math.min(m, Math.hypot(q.x - a.x - t * vx, q.y - a.y - t * vy)); } return m; };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of pts) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  let melhor = null, dm = -1; const N = 24;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const q = { x: x0 + (x1 - x0) * i / N, y: y0 + (y1 - y0) * j / N };
    if (!tpDentroPoli(q, pts)) continue; const d = dBorda(q); if (d > dm) { dm = d; melhor = q; }
  }
  // centro da ÁREA (não a média dos cantos: um lado com muitos cantos —
  // porta, encontro de parede, separação — puxava o nome para lá)
  let A = 0, cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], k = p.x * q.y - q.x * p.y; A += k; cx += (p.x + q.x) * k; cy += (p.y + q.y) * k; }
  const c = Math.abs(A) > 1e-9 ? { x: cx / (3 * A), y: cy / (3 * A) } : tpCentro(pts);
  if (tpDentroPoli(c, pts) && (!melhor || dBorda(c) >= 0.7 * dm)) return c;
  return melhor || c;
}
// Onde o nome do ambiente aparece: onde o usuário arrastou (se ainda estiver
// dentro do cômodo) ou no meio dele
const tpRotuloAmb = (a) => (a.rotulo && a.pts && a.pts.length >= 3 && tpDentroPoli(a.rotulo, a.pts) ? a.rotulo : tpPontoRotulo(a.pts));
function tpDentroPoli(p, pts) {
  let dentro = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if (((a.y > p.y) !== (b.y > p.y)) && (p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x)) dentro = !dentro;
  }
  return dentro;
}
const TP_AREA_TIPOS = {
  contrapiso: { nome: "Contrapiso", esp: 0.05, cor3d: 0xcfc6b4 },
  laje: { nome: "Laje", esp: 0.10, cor3d: 0xbfc5cc },
  telhado: { nome: "Telhado", esp: 0, cor3d: 0xb5562f },
  terreno: { nome: "Terreno", esp: 0, cor3d: 0xcfe8c4 },
  ambiente: { nome: "Ambiente", esp: 0, cor3d: 0xffffff },
  separador: { nome: "Separador de ambiente", esp: 0, cor3d: 0xffffff },
  cota: { nome: "Cota", esp: 0, cor3d: 0xffffff },
  escada: { nome: "Escada", esp: 0, cor3d: 0xd6d3cd },
  peca: { nome: "Peça", esp: 0, cor3d: 0xffffff },
  luz: { nome: "Ponto de luz", esp: 0, cor3d: 0xffffff },
  interruptor: { nome: "Interruptor", esp: 0, cor3d: 0xffffff },
};
const tpEhPoli = (f) => f === "contrapiso" || f === "laje" || f === "telhado" || f === "terreno";
// Área exata da união de polígonos (contorno simples): fatias verticais entre
// todos os x de vértices e cruzamentos de arestas; dentro de cada fatia o
// comprimento coberto varia linearmente, então largura × comprimento no meio.
function tpCruzaSeg(a, b, c, d) {
  const r = { x: b.x - a.x, y: b.y - a.y }, s = { x: d.x - c.x, y: d.y - c.y }, den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den, u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
  return t > 0 && t < 1 && u > 0 && u < 1 ? { x: a.x + r.x * t, y: a.y + r.y * t } : null;
}
function tpUniaoArea(polys) {
  polys = (polys || []).filter((p) => p && p.length >= 3);
  if (!polys.length) return 0;
  const arestas = [];
  polys.forEach((P) => P.forEach((a, i) => arestas.push([a, P[(i + 1) % P.length]])));
  const xs = new Set();
  polys.forEach((P) => P.forEach((p) => xs.add(p.x)));
  for (let i = 0; i < arestas.length; i++) for (let j = i + 1; j < arestas.length; j++) { const q = tpCruzaSeg(arestas[i][0], arestas[i][1], arestas[j][0], arestas[j][1]); if (q) xs.add(q.x); }
  const X = [...xs].sort((a, b) => a - b);
  let area = 0;
  for (let k = 0; k + 1 < X.length; k++) {
    const x0 = X[k], x1 = X[k + 1]; if (x1 - x0 < 1e-9) continue;
    const xm = (x0 + x1) / 2, ints = [];
    for (const P of polys) {
      const ys = [];
      for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a.x <= xm && b.x > xm) || (b.x <= xm && a.x > xm)) ys.push(a.y + (xm - a.x) * (b.y - a.y) / (b.x - a.x)); }
      ys.sort((m, n) => m - n);
      for (let i = 0; i + 1 < ys.length; i += 2) ints.push([ys[i], ys[i + 1]]);
    }
    ints.sort((m, n) => m[0] - n[0]);
    let len = 0, cs = null, ce = null;
    for (const [s0, e0] of ints) { if (cs === null) { cs = s0; ce = e0; } else if (s0 <= ce) ce = Math.max(ce, e0); else { len += ce - cs; cs = s0; ce = e0; } }
    if (cs !== null) len += ce - cs;
    area += len * (x1 - x0);
  }
  return area;
}
// área de A dentro da união U: A + U − (A ∪ U)
const tpAreaDentro = (A, U) => (U.length ? Math.max(0, tpUniaoArea([A]) + tpUniaoArea(U) - tpUniaoArea([A, ...U])) : 0);

// Ambiente (como o "Ambiente" do Revit): clica dentro de um cômodo e o
// sistema acha o espaço fechado pelas paredes. Faz isso numa grade de 2 cm:
// marca as paredes como bloqueio, inunda a partir do clique e, se a mancha
// não escapar para fora, contorna as células e acerta os cantos nas faces
// das paredes. Devolve null (clicou em parede) ou { aberto: true }.
// Paredes unidas: as mesmas pontas que a planta e o 3D unem (tpParedesDesenho:
// ponta que chegou na face de outra parede vai até o cruzamento dos eixos).
// O ambiente e a pegada usam as paredes unidas, então distância zero entre elas.
const _tpUnidasCache = new WeakMap();
function tpParedesUnidas(paredes) {
  const ps = paredes || [];
  let r = _tpUnidasCache.get(ps);
  if (!r) { r = tpParedesDesenho(ps); _tpUnidasCache.set(ps, r); }
  return r;
}
function tpDetectarAmbiente(paredes, p, separadores) {
  const ws = [...tpParedesUnidas(paredes || []), ...(separadores || []).map((sp) => ({ ...sp, separador: true }))].filter((w) => tpLen(w) > 0);
  if (!ws.length) return { aberto: true };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const w of ws) for (const q of [w.a, w.b]) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  const m = 0.6; x0 -= m; y0 -= m; x1 += m; y1 += m;
  if (p.x <= x0 || p.x >= x1 || p.y <= y0 || p.y >= y1) return { aberto: true };
  let passo = 0.02;
  while (((x1 - x0) / passo) * ((y1 - y0) / passo) > 3e6) passo *= 1.5;
  const Wg = Math.ceil((x1 - x0) / passo), Hg = Math.ceil((y1 - y0) / passo);
  // faces das paredes alinhadas aos eixos (para acertar os cantos) e a caixa
  // de cada parede na grade
  const xs = [], ys = [];
  const geo = ws.map((w) => {
    // separador (linha sem parede, ex.: cozinha integrada) = barreira de 1,5 célula
    // As pontas do separador avançam 15 cm além do desenhado: a linha costuma
    // terminar na face de uma parede (ímã), e se ali houver outra linha no eixo
    // (vão fechado por separador) sobrava uma fresta de alguns cm e o cômodo
    // vazava para o vizinho só em certas posições.
    const L = tpLen(w), ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, nx = -uy, ny = ux, h = w.separador ? passo * 0.75 : (w.t || 0) / 2, hl = L / 2 + (w.separador ? 0.15 : h);
    const cx = (w.a.x + w.b.x) / 2, cy = (w.a.y + w.b.y) / 2;
    const cantos = [[hl, h], [hl, -h], [-hl, h], [-hl, -h]].map(([a, b]) => ({ x: cx + ux * a + nx * b, y: cy + uy * a + ny * b }));
    if (w.separador) { if (Math.abs(uy) < 1e-6) ys.push(cy); else if (Math.abs(ux) < 1e-6) xs.push(cx); }
    else if (Math.abs(uy) < 1e-6) { ys.push(cy + h, cy - h); xs.push(cx + hl, cx - hl); }
    else if (Math.abs(ux) < 1e-6) { xs.push(cx + h, cx - h); ys.push(cy + hl, cy - hl); }
    return { ux, uy, nx, ny, h, hl, cx, cy,
      i0: Math.max(0, Math.floor((Math.min(...cantos.map((q) => q.x)) - x0) / passo)), i1: Math.min(Wg - 1, Math.ceil((Math.max(...cantos.map((q) => q.x)) - x0) / passo)),
      j0: Math.max(0, Math.floor((Math.min(...cantos.map((q) => q.y)) - y0) / passo)), j1: Math.min(Hg - 1, Math.ceil((Math.max(...cantos.map((q) => q.y)) - y0) / passo)) };
  });
  // A mancha é preenchida numa janela em volta do ponto (alinhada à grade
  // geral, então o resultado é o mesmo da grade inteira). Se vaza pela borda
  // da janela, ela dobra; só é "aberto" quando vaza pela borda da grade geral.
  // Num projeto grande isso deixa a detecção dezenas de vezes mais rápida.
  const si0 = Math.floor((p.x - x0) / passo), sj0 = Math.floor((p.y - y0) / passo);
  let raio = Math.ceil(3.5 / passo), cel = null, W = 0, H = 0, oi = 0, oj = 0;
  for (;;) {
    oi = Math.max(0, si0 - raio); oj = Math.max(0, sj0 - raio);
    const fi = Math.min(Wg, si0 + raio + 1), fj = Math.min(Hg, sj0 + raio + 1);
    W = fi - oi; H = fj - oj;
    const total = oi === 0 && oj === 0 && fi === Wg && fj === Hg;
    cel = new Uint8Array(W * H); // 1 = parede, 2 = ambiente
    for (const g of geo) {
      const a0 = Math.max(g.i0, oi), a1 = Math.min(g.i1, fi - 1), b0 = Math.max(g.j0, oj), b1 = Math.min(g.j1, fj - 1);
      for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) {
        const qx = x0 + (i + 0.5) * passo - g.cx, qy = y0 + (j + 0.5) * passo - g.cy;
        if (Math.abs(qx * g.ux + qy * g.uy) <= g.hl && Math.abs(qx * g.nx + qy * g.ny) <= g.h) cel[(j - oj) * W + (i - oi)] = 1;
      }
    }
    const s0 = (sj0 - oj) * W + (si0 - oi);
    if (cel[s0] === 1) return null;
    const pilha = [s0]; cel[s0] = 2; let vazou = 0; // 1 = borda da janela, 2 = borda geral
    while (pilha.length && !vazou) {
      const k = pilha.pop(), i = k % W, j = (k - i) / W;
      if (i === 0 || j === 0 || i === W - 1 || j === H - 1) {
        const gi = i + oi, gj = j + oj;
        vazou = (gi === 0 || gj === 0 || gi === Wg - 1 || gj === Hg - 1) ? 2 : 1; break;
      }
      for (const n of [k - 1, k + 1, k - W, k + W]) if (cel[n] === 0) { cel[n] = 2; pilha.push(n); }
    }
    if (vazou === 2 || (vazou && total)) return { aberto: true };
    if (!vazou) break;
    raio *= 2;
  }
  // arestas da borda da mancha (sentido fixo), encadeadas em laços
  const prox = new Map(), chave = (i, j) => j * (W + 1) + i;
  const add = (a, b) => { const l = prox.get(a); if (l) l.push(b); else prox.set(a, [b]); };
  const dentro = (i, j) => i >= 0 && j >= 0 && i < W && j < H && cel[j * W + i] === 2;
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    if (cel[j * W + i] !== 2) continue;
    if (!dentro(i, j - 1)) add(chave(i, j), chave(i + 1, j));
    if (!dentro(i + 1, j)) add(chave(i + 1, j), chave(i + 1, j + 1));
    if (!dentro(i, j + 1)) add(chave(i + 1, j + 1), chave(i, j + 1));
    if (!dentro(i - 1, j)) add(chave(i, j + 1), chave(i, j));
  }
  let melhor = null, maior = -1;
  while (prox.size) {
    const ini = prox.keys().next().value, laco = [];
    let at = ini, guarda = 0;
    do {
      laco.push(at);
      const l = prox.get(at); if (!l) break;
      const nx = l.pop(); if (!l.length) prox.delete(at);
      at = nx;
    } while (at !== ini && ++guarda < 1e6);
    const pts = laco.map((k) => ({ x: x0 + (k % (W + 1) + oi) * passo, y: y0 + (Math.floor(k / (W + 1)) + oj) * passo }));
    const ar = tpAreaPoli(pts);
    if (ar > maior) { maior = ar; melhor = pts; }
  }
  if (!melhor || melhor.length < 3) return { aberto: true };
  // tira os pontos alinhados (fica só a quina) e acerta nas faces das paredes
  const limpa = [];
  for (let k = 0; k < melhor.length; k++) {
    const a = melhor[(k - 1 + melhor.length) % melhor.length], b = melhor[k], c = melhor[(k + 1) % melhor.length];
    if (Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) > 1e-12) limpa.push(b);
  }
  const perto = (v, lista) => { let best = v, d = passo * 1.6; for (const c of lista) { const dd = Math.abs(c - v); if (dd < d) { d = dd; best = c; } } return best; };
  const r3 = (x) => Math.round(x * 1000) / 1000;
  // Parede inclinada: a borda da mancha vira uma "escadinha" de células.
  // Simplifica (Douglas-Peucker) e, se sobrar lado inclinado, encaixa cada
  // lado na face da parede (ou na linha de separação) em que ele encosta;
  // a quina é o cruzamento das faces. Cômodo só com paredes retas não muda.
  const diag = tpContornoInclinado(melhor, ws, passo);
  if (diag) {
    let pd = diag.map((q) => ({ x: r3(perto(q.x, xs)), y: r3(perto(q.y, ys)) }));
    for (let volta = 0; volta < 3; volta++) {
      const f = [];
      for (let k = 0; k < pd.length; k++) {
        const a = pd[(k - 1 + pd.length) % pd.length], b = pd[k], c = pd[(k + 1) % pd.length];
        if (Math.hypot(b.x - a.x, b.y - a.y) < 1e-4) continue;
        if (Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) > 1e-6) f.push(b);
      }
      if (f.length === pd.length || f.length < 3) { if (f.length >= 3) pd = f; break; }
      pd = f;
    }
    return { pts: pd, area: tpAreaPoli(pd) };
  }
  const pts = limpa.map((q) => ({ x: r3(perto(q.x, xs)), y: r3(perto(q.y, ys)) }));
  return { pts, area: tpAreaPoli(pts) };
}
function tpDouglasPeucker(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const d2 = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1e-12; return Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / l; };
  const manter = new Uint8Array(pts.length); manter[0] = manter[pts.length - 1] = 1;
  const pilha = [[0, pts.length - 1]];
  while (pilha.length) {
    const [i, j] = pilha.pop(); let dm = -1, km = -1;
    for (let k = i + 1; k < j; k++) { const d = d2(pts[k], pts[i], pts[j]); if (d > dm) { dm = d; km = k; } }
    if (dm > tol) { manter[km] = 1; pilha.push([i, km], [km, j]); }
  }
  return pts.filter((_, k) => manter[k]);
}
function tpContornoInclinado(laco, ws, passo) {
  if (!ws.some((w) => { const L = tpLen(w) || 1; return Math.abs(w.b.x - w.a.x) / L > 1e-6 && Math.abs(w.b.y - w.a.y) / L > 1e-6; })) return null;
  const n = laco.length; if (n < 4) return null;
  // laço fechado: corta no ponto mais longe do primeiro e simplifica as duas metades
  let km = 0, dm = -1; for (let k = 1; k < n; k++) { const d = Math.hypot(laco[k].x - laco[0].x, laco[k].y - laco[0].y); if (d > dm) { dm = d; km = k; } }
  const tol = passo * 1.6;
  const s1 = tpDouglasPeucker(laco.slice(0, km + 1), tol), s2 = tpDouglasPeucker([...laco.slice(km), laco[0]], tol);
  let simp = [...s1.slice(0, -1), ...s2.slice(0, -1)];
  if (simp.length < 3) return null;
  const inclinado = simp.some((p, k) => { const q = simp[(k + 1) % simp.length]; return Math.abs(q.x - p.x) > passo * 2.5 && Math.abs(q.y - p.y) > passo * 2.5; });
  if (!inclinado) return null;
  // linhas candidatas: as duas faces de cada parede e a própria linha do separador
  const linhas = [];
  for (const w of ws) {
    const L = tpLen(w) || 1, ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, nx = -uy, ny = ux;
    const offs = w.separador ? [0] : [(w.t || 0) / 2, -(w.t || 0) / 2];
    for (const o of offs) linhas.push({ px: w.a.x + nx * o, py: w.a.y + ny * o, ux, uy, nx, ny });
  }
  const dist = (p, l) => Math.abs((p.x - l.px) * l.nx + (p.y - l.py) * l.ny);
  const lados = simp.map((p, k) => {
    const q = simp[(k + 1) % simp.length], L = Math.hypot(q.x - p.x, q.y - p.y) || 1, ex = (q.x - p.x) / L, ey = (q.y - p.y) / L;
    let melhor = null, md = Infinity;
    for (const l of linhas) {
      if (Math.abs(ex * l.uy - ey * l.ux) > 0.08) continue; // não paralela
      const d = dist(p, l) + dist(q, l); if (dist(p, l) > passo * 2.5 || dist(q, l) > passo * 2.5) continue;
      if (d < md) { md = d; melhor = l; }
    }
    return melhor;
  });
  const out = simp.map((p, k) => {
    const l1 = lados[(k - 1 + simp.length) % simp.length], l2 = lados[k];
    if (!l1 || !l2) return p;
    const den = l1.ux * l2.uy - l1.uy * l2.ux; if (Math.abs(den) < 1e-6) return p;
    const t = ((l2.px - l1.px) * l2.uy - (l2.py - l1.py) * l2.ux) / den;
    const q = { x: l1.px + l1.ux * t, y: l1.py + l1.uy * t };
    return Math.hypot(q.x - p.x, q.y - p.y) < passo * 6 ? q : p;
  });
  // tira pontos repetidos ou alinhados que sobraram
  const fim = [];
  for (let k = 0; k < out.length; k++) {
    const a = out[(k - 1 + out.length) % out.length], b = out[k], c = out[(k + 1) % out.length];
    if (Math.hypot(b.x - a.x, b.y - a.y) < 1e-4) continue;
    if (Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) > 1e-7) fim.push(b);
  }
  return fim.length >= 3 ? fim : null;
}
// Numeração automática: dois ou mais ambientes com o mesmo nome viram
// "Suíte 01", "Suíte 02"... na ordem em que foram criados; sobrando um só,
// volta ao nome simples. Vale para qualquer nome (Quarto, WC, Varanda...).
function tpBaseNomeAmbiente(nome) { return String(nome || "Ambiente").replace(/\s+\d{1,3}$/, "").trim() || "Ambiente"; }
function tpNumerarAmbientes(areas) {
  const grupos = new Map();
  areas.forEach((a, i) => { if (a.tipo !== "ambiente") return; const b = tpBaseNomeAmbiente(a.nome), k = b.toLocaleLowerCase("pt-BR"); if (!grupos.has(k)) grupos.set(k, { base: b, idx: [] }); grupos.get(k).idx.push(i); });
  let mudou = false;
  const out = areas.slice();
  for (const { base, idx } of grupos.values()) idx.forEach((i, n) => {
    const nome = idx.length > 1 ? `${base} ${String(n + 1).padStart(2, "0")}` : base;
    if (out[i].nome !== nome) { out[i] = { ...out[i], nome }; mudou = true; }
  });
  return mudou ? out : areas;
}
const TP_NOMES_AMBIENTE = ["Sala", "Cozinha", "Suíte", "Quarto", "Dormitório", "WC", "Lavabo", "Lavabo Lazer", "Banheiro", "Lavanderia", "Varanda", "Garagem", "Circulação", "Closet", "Escritório", "Área gourmet", "Despensa", "Academia", "Louceiro"];

// Pegada construída: o espaço ocupado pela casa (paredes + tudo o que elas
// fecham), visto de fora. Grade de 2 cm: as paredes bloqueiam, inunda a partir
// da borda; o que a água não alcança é a casa. Devolve os contornos externos
// (acertados nas faces de fora das paredes). Só entra contorno que fecha
// cômodo de verdade (paredes soltas não viram "casa").
function tpPegadaConstruida(paredes) {
  const ws = tpParedesUnidas(paredes || []).filter((w) => tpLen(w) > 0);
  if (ws.length < 3) return [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const w of ws) for (const q of [w.a, w.b]) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  const m = 0.6; x0 -= m; y0 -= m; x1 += m; y1 += m;
  let passo = 0.03; // os cantos são acertados nas faces depois, então a grade pode ser mais grossa
  while (((x1 - x0) / passo) * ((y1 - y0) / passo) > 1.5e6) passo *= 1.5;
  const W = Math.ceil((x1 - x0) / passo), H = Math.ceil((y1 - y0) / passo);
  const cel = new Uint8Array(W * H); // 1 = parede, 2 = fora
  const xs = [], ys = [];
  for (const w of ws) {
    const L = tpLen(w), ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, nx = -uy, ny = ux, h = (w.t || 0) / 2, hl = L / 2 + h;
    const cx = (w.a.x + w.b.x) / 2, cy = (w.a.y + w.b.y) / 2;
    const cantos = [[hl, h], [hl, -h], [-hl, h], [-hl, -h]].map(([a, b]) => ({ x: cx + ux * a + nx * b, y: cy + uy * a + ny * b }));
    const i0 = Math.max(0, Math.floor((Math.min(...cantos.map((q) => q.x)) - x0) / passo)), i1 = Math.min(W - 1, Math.ceil((Math.max(...cantos.map((q) => q.x)) - x0) / passo));
    const j0 = Math.max(0, Math.floor((Math.min(...cantos.map((q) => q.y)) - y0) / passo)), j1 = Math.min(H - 1, Math.ceil((Math.max(...cantos.map((q) => q.y)) - y0) / passo));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const qx = x0 + (i + 0.5) * passo - cx, qy = y0 + (j + 0.5) * passo - cy;
      if (Math.abs(qx * ux + qy * uy) <= hl && Math.abs(qx * nx + qy * ny) <= h + passo * 0.5) cel[j * W + i] = 1;
    }
    if (Math.abs(uy) < 1e-6) { ys.push(cy + h, cy - h); xs.push(cx + hl, cx - hl); }
    else if (Math.abs(ux) < 1e-6) { xs.push(cx + h, cx - h); ys.push(cy + hl, cy - hl); }
  }
  const pilha = [];
  for (let i = 0; i < W; i++) for (const j of [0, H - 1]) if (!cel[j * W + i]) { cel[j * W + i] = 2; pilha.push(j * W + i); }
  for (let j = 0; j < H; j++) for (const i of [0, W - 1]) if (!cel[j * W + i]) { cel[j * W + i] = 2; pilha.push(j * W + i); }
  while (pilha.length) {
    const k = pilha.pop(), i = k % W;
    for (const n of [i > 0 ? k - 1 : -1, i < W - 1 ? k + 1 : -1, k - W, k + W]) if (n >= 0 && n < W * H && cel[n] === 0) { cel[n] = 2; pilha.push(n); }
  }
  const casa = (i, j) => i >= 0 && j >= 0 && i < W && j < H && cel[j * W + i] !== 2;
  const prox = new Map(), chave = (i, j) => j * (W + 1) + i;
  const add = (a, b) => { const l = prox.get(a); if (l) l.push(b); else prox.set(a, [b]); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!casa(i, j)) continue;
    if (!casa(i, j - 1)) add(chave(i, j), chave(i + 1, j));
    if (!casa(i + 1, j)) add(chave(i + 1, j), chave(i + 1, j + 1));
    if (!casa(i, j + 1)) add(chave(i + 1, j + 1), chave(i, j + 1));
    if (!casa(i - 1, j)) add(chave(i, j + 1), chave(i, j));
  }
  const perto = (v, lista) => { let best = v, d = passo * 1.6; for (const c of lista) { const dd = Math.abs(c - v); if (dd < d) { d = dd; best = c; } } return best; };
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const laços = [];
  while (prox.size) {
    const ini = prox.keys().next().value, laco = [];
    let at = ini, guarda = 0;
    do { laco.push(at); const l = prox.get(at); if (!l) break; const nx = l.pop(); if (!l.length) prox.delete(at); at = nx; } while (at !== ini && ++guarda < 2e6);
    const pts = laco.map((k) => ({ x: x0 + (k % (W + 1)) * passo, y: y0 + Math.floor(k / (W + 1)) * passo }));
    const limpa = [];
    for (let k = 0; k < pts.length; k++) {
      const a = pts[(k - 1 + pts.length) % pts.length], b = pts[k], c = pts[(k + 1) % pts.length];
      if (Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) > 1e-12) limpa.push(b);
    }
    if (limpa.length < 3) continue;
    // acerta nas faces e tira os pontos que ficaram repetidos ou alinhados
    let pol = limpa.map((q) => ({ x: r3(perto(q.x, xs)), y: r3(perto(q.y, ys)) }));
    for (let mudou = true; mudou && pol.length >= 3;) {
      mudou = false;
      for (let k = 0; k < pol.length && pol.length >= 3; k++) {
        const a = pol[(k - 1 + pol.length) % pol.length], b = pol[k], c = pol[(k + 1) % pol.length];
        const igual = Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9;
        if (igual || Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) < 1e-9) { pol.splice(k, 1); mudou = true; k--; }
      }
    }
    if (pol.length < 3) continue;
    const A = tpAreaPoli(pol);
    // só conta se fecha cômodo: área bem maior que a das paredes dentro dele
    const tiras = ws.filter((w) => tpDentroPoli({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, pol)).reduce((s, w) => s + tpLen(w) * (w.t || 0), 0);
    if (A >= 2 && A > tiras * 1.5) laços.push(pol);
  }
  return laços;
}
// Contrapiso: interno (dentro da casa), externo, ou externo "furado" — o que
// envolve a casa (calçada em volta, quintal): vira uma peça só, com a casa
// recortada pela face de fora das paredes. Sem casa fechada, decide pela
// cobertura (laje/telhado); sem nada, é interno.
function tpTipoContrapiso(pts, pegada, cob) {
  const A = tpAreaPoli(pts);
  if (pegada && pegada.length) {
    const d = tpAreaDentro(pts, pegada), fora = A - d;
    if (fora < 0.5 || fora < A * 0.1) return "interno"; // dentro da casa (pode passar um pouco da face)
    return d > 0.3 ? "furado" : "externo";
  }
  if (cob && cob.length) return tpAreaDentro(pts, cob) >= A / 2 ? "interno" : "externo";
  return "interno";
}
// Interno × externo: área coberta = laje + telhado (contorno desenhado, sem o
// beiral). É a área construída. Contrapiso dentro da casa é piso interno;
// fora, piso externo (calçada, área de serviço descoberta). O contrapiso que
// envolve a casa conta só a parte de fora dela.
function tpAnaliseAreas(areas, paredes) {
  const ok = (a) => a.pts && a.pts.length >= 3;
  const cob = areas.filter((a) => ok(a) && (a.tipo === "laje" || a.tipo === "telhado")).map((a) => a.pts);
  const cpsAll = areas.filter((a) => ok(a) && a.tipo === "contrapiso").map((a) => a.pts);
  const ter = areas.filter((a) => ok(a) && a.tipo === "terreno").map((a) => a.pts);
  // contorno da casa (pontas pela face levadas ao eixo), sem os muros de fora da cobertura: o muro de divisa não fecha "a casa"
  const pegada = paredes && (cpsAll.length || ter.length) ? tpPegadaConstruida(tpParedesDesenho(cob.length ? paredes.filter((w) => !tpEhMuro(w, cob)) : paredes)) : [];
  const coberta = tpUniaoArea(cob);
  const tipos = cpsAll.map((p) => tpTipoContrapiso(p, pegada, cob));
  const internos = cpsAll.filter((_, k) => tipos[k] === "interno"), externos = cpsAll.filter((_, k) => tipos[k] === "externo");
  const furados = cpsAll.filter((_, k) => tipos[k] === "furado");
  const pisoInterno = tpUniaoArea(internos);
  const pisoExterno = tpUniaoArea(externos) + furados.reduce((s, p) => s + Math.max(0, tpAreaPoli(p) - tpAreaDentro(p, pegada)), 0);
  const terreno = tpUniaoArea(ter);
  const ocupada = tpUniaoArea([...cob, ...cpsAll, ...pegada]);
  return { coberta, pisoInterno, pisoExterno, terreno, pegada,
    taxaOcupacao: terreno ? coberta / terreno : 0, permeavel: terreno ? Math.max(0, terreno - ocupada) : 0, temCobertura: cob.length > 0 };
}

// ───────────── Telhado (como no Revit: contorno + inclinação por lado) ─────────────
// Cada lado do contorno define ou não inclinação (%). Lado inclinado = água;
// lado sem inclinação = oitão (empena). A superfície é o mínimo dos planos
// das águas: z(p) = nível + inclinação × distância até a linha do lado
// (positiva para dentro). Isso dá certo para contornos convexos — retângulo
// de 1, 2, 3 ou 4 águas, em L divide-se em dois telhados, como no Revit.
// O nível vale na linha do contorno desenhado; o beiral estende para fora
// e desce pela própria inclinação.
const TP_TELHAS = [
  { id: "Telha Barro Portuguesa", rotulo: "Cerâmica portuguesa", pct: 30, cor: 0xb5562f },
  { id: "Telha Barro Americana", rotulo: "Cerâmica americana", pct: 30, cor: 0xb5562f },
  { id: "Telha Americana Concreto", rotulo: "Concreto americana", pct: 30, cor: 0x8a8f96 },
  { id: "Telha Plana Concreto", rotulo: "Concreto plana", pct: 30, cor: 0x8a8f96 },
  { id: "Telha Fibrocimento 6mm", rotulo: "Fibrocimento 6 mm", pct: 15, cor: 0xb9bcb8 },
  { id: "Telha Fibrocimento 8mm", rotulo: "Fibrocimento 8 mm", pct: 15, cor: 0xb9bcb8 },
  { id: "Telha Metálica Termoacústica", rotulo: "Metálica termoacústica", pct: 10, cor: 0x9aa3ad },
  { id: "Telha Metálica Simples", rotulo: "Metálica simples", pct: 10, cor: 0x9aa3ad },
  { id: "Cobertura de Vidro", rotulo: "Vidro (cobertura de vidro)", pct: 5, cor: 0xa9d6ee, vidro: true },
];
const tpTelha = (id) => TP_TELHAS.find((t) => t.id === id) || TP_TELHAS[0];
function tpConvexo(pts) {
  let sinal = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], c = pts[(i + 2) % pts.length];
    const cr = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cr) < 1e-9) continue;
    const s = cr > 0 ? 1 : -1;
    if (!sinal) sinal = s; else if (s !== sinal) return false;
  }
  return true;
}
// recorta um polígono convexo pelo semiplano f(p) <= 0 (f linear)
function tpRecortar(pts, f) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], fa = f(a), fb = f(b);
    if (fa <= 1e-9) out.push(a);
    if ((fa < -1e-9 && fb > 1e-9) || (fa > 1e-9 && fb < -1e-9)) { const t = fa / (fa - fb); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
  }
  return out;
}
function tpTelhadoGeo(t) {
  const pts = t.pts || [], n = pts.length, cota = t.cota || 0, beiral = Math.max(0, t.beiral || 0);
  const cen = tpCentro(pts);
  const lados = pts.map((a, k) => {
    const b = pts[(k + 1) % n], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    let nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l;
    if ((cen.x - a.x) * nx + (cen.y - a.y) * ny < 0) { nx = -nx; ny = -ny; } // normal para dentro
    const cfg = (t.lados || [])[k] || {};
    const inclina = cfg.inclina !== false;
    // beiral do lado: o do lado (vindo do IFC: lado que termina na parede/platibanda não tem) ou o do telhado
    const bei = cfg.beiral != null ? Math.max(0, Number(cfg.beiral) || 0) : beiral;
    return { a, b, l, nx, ny, inclina, bei, s: inclina ? Math.max(0, Number(cfg.pct != null ? cfg.pct : tpTelha(t.telha).pct)) / 100 : 0 };
  });
  const convexo = n >= 3 && tpConvexo(pts);
  // contorno com beiral: cada lado sai o seu beiral para fora; vértices = cruzamento dos lados vizinhos
  let contorno = pts;
  if (convexo && lados.some((L) => L.bei > 0)) {
    contorno = lados.map((L, k) => {
      const P = lados[(k - 1 + n) % n];
      const p1 = { x: P.a.x - P.nx * P.bei, y: P.a.y - P.ny * P.bei }, d1 = { x: P.b.x - P.a.x, y: P.b.y - P.a.y };
      const p2 = { x: L.a.x - L.nx * L.bei, y: L.a.y - L.ny * L.bei }, d2 = { x: L.b.x - L.a.x, y: L.b.y - L.a.y };
      const den = d1.x * d2.y - d1.y * d2.x;
      if (Math.abs(den) < 1e-12) return p2;
      const u = ((p2.x - p1.x) * d2.y - (p2.y - p1.y) * d2.x) / den;
      return { x: p1.x + d1.x * u, y: p1.y + d1.y * u };
    });
  }
  const aguas = lados.map((L, k) => ({ ...L, k })).filter((L) => L.inclina && L.s > 0);
  const zDo = (L, p) => cota + L.s * ((p.x - L.a.x) * L.nx + (p.y - L.a.y) * L.ny);
  const z = (p) => (convexo && aguas.length ? Math.min(...aguas.map((L) => zDo(L, p))) : cota);
  let facetas = [];
  if (!convexo || !aguas.length) facetas = [{ pts: contorno, s: 0, k: -1 }];
  else for (const L of aguas) {
    let pol = contorno;
    for (const M of aguas) { if (M === L || pol.length < 3) continue; pol = tpRecortar(pol, (p) => zDo(L, p) - zDo(M, p)); }
    if (pol.length >= 3 && tpAreaPoli(pol) > 1e-6) facetas.push({ pts: pol, s: L.s, k: L.k });
  }
  const areaProjecao = tpAreaPoli(contorno);
  const areaReal = facetas.reduce((s, f) => s + tpAreaPoli(f.pts) * Math.sqrt(1 + f.s * f.s), 0);
  const cumeeira = Math.max(cota, ...facetas.flatMap((f) => f.pts.map(z)));
  return { lados, contorno, facetas, z, convexo, areaProjecao, areaReal, cumeeira, cota };
}

// ───────────── Desenho → dados do orçamento de obra ─────────────
// Traduz o que foi desenhado nos campos que o motor (orcamento-obra.jsx,
// normalizarProjeto) já lê. Só obra térrea por enquanto.
//  - parede externa: a que tem um dos lados fora da casa (fora de qualquer
//    contrapiso/laje; sem eles, fora do contorno convexo das paredes)
//  - m² de parede = comprimento do eixo × altura menos portas e janelas (líquido)
//  - espessura: até 16,5 cm conta como 15; até 22,5 como 20; acima, 25
//  - perímetro de paredes = soma dos comprimentos (térreo)
//  - área construída = contrapiso (ou laje, se não houver contrapiso)
//  - telhado: comprimento × largura do retângulo que envolve o contorno com
//    beiral, nº de águas = lados inclinados, inclinação média em fração
function tpEnvoltoria(pts) {
  const P = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (P.length < 3) return P;
  const cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo = [], hi = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of [...P].reverse()) { while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}
// Nome do ambiente desenhado → tipo de cômodo do orçamento de obra
// (AMBIENTES_TIPOS em composicoes-seed.jsx). Sem acento, minúsculo, sem o número.
const TP_AMBIENTE_PARA_COMODO = [
  [/^suite master|^suite principal/, "suiteMaster"], [/^suite/, "suite"],
  [/^(wc|banheiro) (da )?suite master/, "wcSuiteMaster"], [/^(wc|banheiro) (da )?suite/, "wcSuite"],
  [/^(wc|banheiro|bwc)/, "wc"], [/^lavabo (do )?lazer/, "lavaboLazer"], [/^lavabo/, "lavabo"],
  [/^(quarto|dormitorio)/, "dormitorio"], [/^cozinha/, "cozinha"],
  [/^(lavanderia|area de servico|servico)/, "lavanderia"],
  [/^(sala de jantar|jantar)/, "salaJantar"], [/^(sala tv|sala de tv|tv|sala intima)/, "salaTV"], [/^(sala|living|estar)/, "living"],
  [/^(varanda|area gourmet|espaco gourmet|gourmet|area de lazer|lazer|churrasqueira)/, "areaLazer"],
  [/^garagem/, "garagem"], [/^(circulacao|corredor|hall)/, "hallEntrada"],
  [/^closet (da )?suite/, "closetSuite"], [/^closet/, "closet"], [/^(escritorio|home office)/, "escritorio"],
  [/^(despensa|deposito|dispensa)/, "deposito"], [/^jardim/, "jardim"], [/^academia/, "academia"],
  [/^brinquedoteca/, "brinquedoteca"], [/^sauna/, "sauna"], [/^escada/, "escada"], [/^louceiro/, "louceiro"],
];
function tpComodoDoNome(nome) {
  const n = tpBaseNomeAmbiente(nome).toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  for (const [re, id] of TP_AMBIENTE_PARA_COMODO) if (re.test(n)) return id;
  return null;
}
// Ambientes desenhados → cômodos da obra: quantidade por tipo e as medidas
// (retângulo de mesma área e perímetro, média dos do mesmo tipo)
function tpComodosDoDesenho(paredes, areas) {
  const amb = areas.filter((a) => a.tipo === "ambiente" && a.pts && a.pts.length >= 3);
  const grupos = new Map(), soltos = [];
  for (const a of amb) {
    const id = tpComodoDoNome(a.nome);
    if (!id) { soltos.push(a.nome || "Ambiente"); continue; }
    const g = grupos.get(id) || { n: 0, A: 0, P: 0, nomes: [] };
    g.n++; g.A += tpAreaPoli(a.pts); g.P += tpPerimPoli(a.pts); g.nomes.push(a.nome);
    grupos.set(id, g);
  }
  const alts = paredes.map((w) => w.h || 0).filter((h) => h > 0);
  const peDireito = alts.length ? Math.round(alts.reduce((s, h) => s + h, 0) / alts.length * 100) / 100 : 2.8;
  const ambientes = {}, comodosCfg = {}, r2 = (x) => Math.round(x * 100) / 100;
  for (const [id, g] of grupos) {
    const A = g.A / g.n, s = g.P / g.n / 2, disc = Math.max(0, s * s - 4 * A);
    let L = (s + Math.sqrt(disc)) / 2, W = (s - Math.sqrt(disc)) / 2;
    if (!(W > 0.3)) { L = Math.sqrt(A); W = L; } // forma estranha: quadrado de mesma área
    ambientes[id] = g.n;
    comodosCfg[id] = { L: r2(L), W: r2(W), peDireito };
  }
  // escadas desenhadas entram como o cômodo "Escada" do orçamento (comprimento × largura da projeção)
  const escadas = areas.filter((a) => a.tipo === "escada");
  if (escadas.length) {
    const gs = escadas.map((e) => tpEscadaGeo(e)), n = escadas.length;
    ambientes.escada = (ambientes.escada || 0) + n;
    comodosCfg.escada = { L: r2(gs.reduce((t, g) => t + g.comp, 0) / n), W: r2(gs.reduce((t, g) => t + g.larg, 0) / n), peDireito };
    grupos.set("escada", { n, A: gs.reduce((t, g) => t + tpAreaPoli(g.contorno), 0), P: 0, nomes: escadas.map(() => "Escada") });
  }
  return { ambientes, comodosCfg, grupos, soltos, temAmbientes: amb.length > 0 || escadas.length > 0 };
}
// Gabarito da obra: o cavalete de tábuas que cerca a casa na marcação e
// guarda os eixos até a fundação sair do chão. Acompanha o contorno das
// paredes externas, TP_GABARITO_AFASTAMENTO afastado da face de fora, com os
// cantos em esquadro: casa só com ângulos retos dá perímetro externo + 8 m.
// Com a casa ainda aberta (sem pegada), um retângulo em volta das paredes.
const TP_GABARITO_AFASTAMENTO = 1.0;
// Gabarito pelo contorno: a pegada da casa (face de fora das paredes) crescida
// TP_GABARITO_AFASTAMENTO para todos os lados, com os cantos em esquadro.
// Recorte mais estreito que 2 × afastamento fecha sozinho (o gabarito passa
// reto pela boca). Volta o comprimento total em metros.
function tpGabaritoDoContorno(polys, d) {
  polys = (polys || []).filter((p) => p && p.length >= 3);
  if (!polys.length || !(d > 0)) return 0;
  // gira para o lado mais comprido ficar no eixo x: o quadrado da grade vira o esquadro da casa
  let ang = 0, maior = 0;
  for (const P of polys) P.forEach((a, i) => { const b = P[(i + 1) % P.length], l = Math.hypot(b.x - a.x, b.y - a.y); if (l > maior) { maior = l; ang = Math.atan2(b.y - a.y, b.x - a.x); } });
  const co = Math.cos(-ang), si = Math.sin(-ang);
  const R = polys.map((P) => P.map((q) => ({ x: q.x * co - q.y * si, y: q.x * si + q.y * co })));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const P of R) for (const q of P) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  let passo = 0.03;
  const folga = () => d + passo * 3;
  while (((x1 - x0 + 2 * folga()) / passo) * ((y1 - y0 + 2 * folga()) / passo) > 1.5e6) passo *= 1.5;
  const gx = x0 - folga(), gy = y0 - folga();
  const W = Math.ceil((x1 - gx + folga()) / passo), H = Math.ceil((y1 - gy + folga()) / passo);
  // 1) casa na grade: linha a linha, cruzamentos de cada contorno (união)
  let cel = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) {
    const y = gy + (j + 0.5) * passo;
    for (const P of R) {
      const xs = [];
      for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length]; if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) xs.push(a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y)); }
      xs.sort((m, n) => m - n);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((xs[k] - gx) / passo - 0.5)), i1 = Math.min(W - 1, Math.floor((xs[k + 1] - gx) / passo - 0.5));
        for (let i = i0; i <= i1; i++) cel[j * W + i] = 1;
      }
    }
  }
  // 2) cresce o afastamento: quadrado de lado 2r (máximo deslizante em x, depois em y)
  const r = Math.max(1, Math.round(d / passo));
  const passa = (src, n, m, idx) => {
    const out = new Uint8Array(src.length);
    for (let a = 0; a < m; a++) {
      let cont = 0;
      for (let b = 0; b <= Math.min(n - 1, r); b++) cont += src[idx(a, b)];
      for (let b = 0; b < n; b++) {
        if (cont) out[idx(a, b)] = 1;
        const sai = b - r, entra = b + r + 1;
        if (sai >= 0) cont -= src[idx(a, sai)];
        if (entra < n) cont += src[idx(a, entra)];
      }
    }
    return out;
  };
  cel = passa(cel, W, H, (j, i) => j * W + i);
  cel = passa(cel, H, W, (i, j) => j * W + i);
  // 3) fora = o que a água alcança a partir da borda (pátio fechado conta como casa)
  const fora = new Uint8Array(W * H), pilha = [];
  const solta = (k) => { if (!cel[k] && !fora[k]) { fora[k] = 1; pilha.push(k); } };
  for (let i = 0; i < W; i++) { solta(i); solta((H - 1) * W + i); }
  for (let j = 0; j < H; j++) { solta(j * W); solta(j * W + W - 1); }
  while (pilha.length) { const k = pilha.pop(), i = k % W; if (i > 0) solta(k - 1); if (i < W - 1) solta(k + 1); if (k >= W) solta(k - W); if (k < W * (H - 1)) solta(k + W); }
  const dentro = (i, j) => i >= 0 && j >= 0 && i < W && j < H && !fora[j * W + i];
  // 4) contorno: arestas entre dentro e fora, encadeadas
  const prox = new Map(), chave = (i, j) => j * (W + 1) + i;
  const add = (a, b) => { const l = prox.get(a); if (l) l.push(b); else prox.set(a, [b]); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!dentro(i, j)) continue;
    if (!dentro(i, j - 1)) add(chave(i, j), chave(i + 1, j));
    if (!dentro(i + 1, j)) add(chave(i + 1, j), chave(i + 1, j + 1));
    if (!dentro(i, j + 1)) add(chave(i + 1, j + 1), chave(i, j + 1));
    if (!dentro(i - 1, j)) add(chave(i, j + 1), chave(i, j));
  }
  // linhas onde o gabarito deve cair (lado da casa ± afastamento): os cantos se acertam nelas
  const alvoX = [], alvoY = [];
  for (const P of R) P.forEach((a, k) => { const b = P[(k + 1) % P.length]; if (Math.abs(a.y - b.y) < 1e-6) alvoY.push(a.y - d, a.y + d); if (Math.abs(a.x - b.x) < 1e-6) alvoX.push(a.x - d, a.x + d); });
  const perto = (v, lista) => { let best = v, dd = passo * 1.6; for (const c of lista) { const e = Math.abs(c - v); if (e < dd) { dd = e; best = c; } } return best; };
  // tira a escada da grade nos lados inclinados (Douglas-Peucker no laço fechado)
  const simplifica = (pts, tol) => {
    if (pts.length < 4) return pts;
    const Q = pts.concat([pts[0]]);
    const dist = (p, a, b) => { const L = Math.hypot(b.x - a.x, b.y - a.y); return L < 1e-12 ? Math.hypot(p.x - a.x, p.y - a.y) : Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / L; };
    const dp = (a, b) => { let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const e = dist(Q[i], Q[a], Q[b]); if (e > m) { m = e; k = i; } } return m > tol ? [...dp(a, k).slice(0, -1), ...dp(k, b)] : [a, b]; };
    let far = 0, fm = -1; pts.forEach((p, i) => { const e = Math.hypot(p.x - pts[0].x, p.y - pts[0].y); if (e > fm) { fm = e; far = i; } });
    const idx = [...dp(0, far), ...dp(far, Q.length - 1).slice(1, -1)];
    return idx.map((i) => Q[i]);
  };
  let total = 0;
  while (prox.size) {
    const ini = prox.keys().next().value, laco = [];
    let at = ini, guarda = 0;
    do { laco.push(at); const l = prox.get(at); if (!l) break; const nx = l.pop(); if (!l.length) prox.delete(at); at = nx; } while (at !== ini && ++guarda < 4e6);
    let pts = laco.map((k) => ({ x: gx + (k % (W + 1)) * passo, y: gy + Math.floor(k / (W + 1)) * passo }));
    pts = pts.filter((b, k) => { const a = pts[(k - 1 + pts.length) % pts.length], c = pts[(k + 1) % pts.length]; return Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) > 1e-12; });
    if (pts.length < 3) continue;
    pts = simplifica(pts, passo * 1.5).map((q) => ({ x: perto(q.x, alvoX), y: perto(q.y, alvoY) }));
    for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length]; total += Math.hypot(b.x - a.x, b.y - a.y); }
  }
  return Math.round(total * 100) / 100;
}
function tpGabaritoDaObra(paredes, pegada) {
  if (pegada && pegada.length) return tpGabaritoDoContorno(pegada, TP_GABARITO_AFASTAMENTO);
  const ok = (paredes || []).filter((w) => tpLen(w));
  if (!ok.length) return 0;
  const h = tpEnvoltoria(ok.flatMap((w) => [w.a, w.b]));
  if (h.length < 3) return 0;
  const d = ok.reduce((m, w) => Math.max(m, w.t || 0), 0) / 2 + TP_GABARITO_AFASTAMENTO;
  let ux = 1, uy = 0, maior = 0;
  for (let i = 0; i < h.length; i++) {
    const p = h[i], q = h[(i + 1) % h.length], l = Math.hypot(q.x - p.x, q.y - p.y);
    if (l > maior) { maior = l; ux = (q.x - p.x) / l; uy = (q.y - p.y) / l; }
  }
  const pu = h.map((q) => q.x * ux + q.y * uy), pn = h.map((q) => -q.x * uy + q.y * ux);
  const comp = Math.max(...pu) - Math.min(...pu) + 2 * d, larg = Math.max(...pn) - Math.min(...pn) + 2 * d;
  return Math.round(2 * (comp + larg) * 100) / 100;
}
// Muro: parede fora da cobertura (laje ou telhado). Sem cobertura no desenho,
// não dá para separar — tudo é parede da casa.
function tpEhMuro(w, cobPolys) {
  if (!cobPolys || !cobPolys.length) return false;
  // o meio e um ponto de cada lado (fora da espessura): a laje desenhada no eixo
  // ou na face da parede de fora conta como coberta do lado de dentro
  const L = tpLen(w) || 1, nx = -(w.b.y - w.a.y) / L, ny = (w.b.x - w.a.x) / L, d = (w.t || 0) / 2 + 0.05;
  const m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 };
  return ![m, { x: m.x + nx * d, y: m.y + ny * d }, { x: m.x - nx * d, y: m.y - ny * d }].some((q) => cobPolys.some((P) => tpDentroPoli(q, P)));
}
// coberturaRef: a cobertura que separa casa e muro (na reforma, a do estado
// final, já que no novo sozinho a parede nova pode estar sob telhado existente)
function tpDesenhoParaObra(paredes, areas0, coberturaRef) {
  const r2 = (x) => Math.round(x * 100) / 100;
  const areas = tpAmbientesValidos(areas0); // ambiente repetido (o mesmo cômodo duas vezes) não entra
  // casa = área coberta (laje/telhado); sem cobertura, contrapiso; sem nada, envoltória das paredes
  const cobertos = areas.filter((a) => (a.tipo === "laje" || a.tipo === "telhado") && a.pts && a.pts.length >= 3);
  const cobPolys = coberturaRef && coberturaRef.length ? coberturaRef : cobertos.map((a) => a.pts);
  const pisos = cobertos.length ? cobertos : areas.filter((a) => a.tipo === "contrapiso" && a.pts && a.pts.length >= 3);
  const casco = tpEnvoltoria(paredes.flatMap((w) => [w.a, w.b]));
  // com a casa fechada, a pegada (face de fora das paredes) decide o que é fora
  const pegadaCasa = tpPegadaConstruida(tpParedesDesenho(cobPolys.length ? paredes.filter((w) => !tpEhMuro(w, cobPolys)) : paredes));
  // dentro/fora: pela cobertura quando há (os muros de divisa não fecham "a casa"); senão, pela pegada
  const fora = (p) => (cobPolys.length ? !cobPolys.some((P) => tpDentroPoli(p, P)) : pegadaCasa.length ? !pegadaCasa.some((P) => tpDentroPoli(p, P))
    : pisos.length ? !pisos.some((a) => tpDentroPoli(p, a.pts)) : !(casco.length >= 3 && tpDentroPoli(p, casco)));
  let m2Int = 0, m2Ext = 0, m15 = 0, m20 = 0, m25 = 0, perim = 0, nExt = 0;
  const muro = { n: 0, L: 0, A: 0 };
  // portas de madeira desenhadas: internas (kit de porta) e de banheiro (a
  // que dá para WC/lavabo); as de parede externa ficam de fora do kit
  const portas = { interna: 0, banheiro: 0, externa: 0, metros: 0, metrosBanheiro: 0 };
  const BANHO = new Set(["wc", "wcSuite", "wcSuiteMaster", "lavabo", "lavaboLazer"]);
  const ambs = areas.filter((a) => a.tipo === "ambiente" && a.pts && a.pts.length >= 3);
  for (const w of paredes) {
    const L = tpLen(w); if (!L) continue;
    // m² LÍQUIDO: comprimento no eixo × altura menos os vãos de portas/janelas
    const vaos = tpAbsVisiveis(w).reduce((t, o) => t + o.larg * Math.max(0, Math.min(o.alt, (w.h || 0) - (o.peit || 0))), 0);
    const m2 = Math.max(0, L * (w.h || 0) - vaos), nx = -(w.b.y - w.a.y) / L, ny = (w.b.x - w.a.x) / L, d = (w.t || 0) / 2 + 0.15;
    const mx = (w.a.x + w.b.x) / 2, my = (w.a.y + w.b.y) / 2;
    if (tpSoPortao(w)) continue; // só o portão: entra em Portões, não em paredes/muro
    // muro (fora da cobertura) vai para o bloco Muro de divisa, não para as paredes da casa
    if (tpEhMuro(w, cobPolys)) { muro.n++; muro.L += L; muro.A += L * (w.h || 0); continue; }
    const externa = fora({ x: mx + nx * d, y: my + ny * d }) || fora({ x: mx - nx * d, y: my - ny * d });
    if (externa) { m2Ext += m2; nExt++; } else m2Int += m2;
    for (const o of tpAbsVisiveis(w)) {
      const te = tpEsq(o.tipo);
      if (!tpGiro(te.id) || (o.mat || te.mat) !== "madeira") continue;
      if (externa) { portas.externa++; continue; }
      const c = { x: w.a.x + (w.b.x - w.a.x) / L * o.x, y: w.a.y + (w.b.y - w.a.y) / L * o.x }, dd = (w.t || 0) / 2 + 0.3;
      const banho = [1, -1].some((sg) => { const q = { x: c.x + nx * dd * sg, y: c.y + ny * dd * sg }; const a = ambs.find((am) => tpDentroPoli(q, am.pts)); return a && BANHO.has(tpComodoDoNome(a.nome)); });
      if (banho) { portas.banheiro++; portas.metrosBanheiro += o.larg || 0; } else portas.interna++;
      portas.metros += o.larg || 0;
    }
    const cm = (w.t || 0) * 100;
    if (cm <= 16.5) m15 += m2; else if (cm <= 22.5) m20 += m2; else m25 += m2;
    perim += L;
  }
  // Piso e rodapé por ambiente: área e perímetro internos do próprio desenho;
  // toda abertura sem peitoril (porta, vão de passagem) interrompe o rodapé
  // dos dois ambientes que ela liga.
  const portasAmb = new Map(), abAmb = new Map();
  for (const w of paredes) {
    const L = tpLen(w); if (!L) continue;
    const nx = -(w.b.y - w.a.y) / L, ny = (w.b.x - w.a.x) / L, dd = (w.t || 0) / 2 + 0.3;
    for (const o of tpAbsVisiveis(w)) {
      const c = { x: w.a.x + (w.b.x - w.a.x) / L * o.x, y: w.a.y + (w.b.y - w.a.y) / L * o.x };
      const peit = o.peit || 0, alt = Math.max(0, Math.min(o.alt || 0, (w.h || 0) - peit));
      for (const sg of [1, -1]) {
        const q = { x: c.x + nx * dd * sg, y: c.y + ny * dd * sg };
        const a = ambs.find((am) => tpDentroPoli(q, am.pts));
        if (!a) continue;
        if (peit <= 0.05) portasAmb.set(a, (portasAmb.get(a) || 0) + (o.larg || 0));
        // área da abertura na parede deste ambiente: inteira e só a parte até 1,50 m (meia parede)
        const ab = abAmb.get(a) || { m2: 0, meia: 0 };
        ab.m2 += (o.larg || 0) * alt;
        ab.meia += (o.larg || 0) * Math.max(0, Math.min(peit + alt, 1.5) - peit);
        abAmb.set(a, ab);
      }
    }
  }
  // Rodapé corre na face das paredes: de cada lado do ambiente conta só o
  // trecho que encosta numa face de parede (as duas faces de cada parede,
  // esticadas meia espessura nas pontas para pegar os cantos). O que sobra do
  // perímetro — separador de ambiente (cozinha integrada à sala), lado aberto,
  // ambiente desenhado à mão fora da parede — não leva rodapé.
  const faces = [];
  for (const w of paredes) {
    const L = tpLen(w); if (!L) continue;
    const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, h = (w.t || 0) / 2;
    for (const off of [h, -h]) faces.push([{ x: w.a.x - ux * h - uy * off, y: w.a.y - uy * h + ux * off }, { x: w.b.x + ux * h - uy * off, y: w.b.y + uy * h + ux * off }, w]);
  }
  // trecho de cada lado do ambiente encostado em face de parede; guarda o
  // maior lado com parede e a altura das paredes que o cercam
  const medirNaParede = (pts) => { let tot = 0, maior = 0, hSoma = 0; const visto = new Set();
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; const m = naParedeLado(p, q); tot += m.len; maior = Math.max(maior, m.len); for (const w of m.paredes) visto.add(w); });
    for (const w of visto) hSoma += w.h || 0;
    return { len: tot, maior, peDireito: visto.size ? hSoma / visto.size : 0 }; };
  const naParedeLado = (p, q) => {
    const L = Math.hypot(q.x - p.x, q.y - p.y); if (!L) return { len: 0, paredes: [] };
    const ux = (q.x - p.x) / L, uy = (q.y - p.y) / L, dist = (r) => Math.abs((r.x - p.x) * uy - (r.y - p.y) * ux);
    const iv = [], ws = [];
    for (const [a, b, w] of faces) {
      if (dist(a) > 0.03 || dist(b) > 0.03) continue;
      const ta = (a.x - p.x) * ux + (a.y - p.y) * uy, tb = (b.x - p.x) * ux + (b.y - p.y) * uy;
      const i0 = Math.max(0, Math.min(ta, tb)), i1 = Math.min(L, Math.max(ta, tb));
      if (i1 > i0) { iv.push([i0, i1]); ws.push(w); }
    }
    iv.sort((m, n) => m[0] - n[0]);
    let soma = 0, cs = null, ce = null;
    for (const [a0, a1] of iv) { if (cs === null) { cs = a0; ce = a1; } else if (a0 <= ce) ce = Math.max(ce, a1); else { soma += ce - cs; cs = a0; ce = a1; } }
    if (cs !== null) soma += ce - cs;
    return { len: soma, paredes: ws };
  };
  const ambientesDesenho = ambs.map((a) => {
    const m = medirNaParede(a.pts), ab = abAmb.get(a) || { m2: 0, meia: 0 };
    return { nome: a.nome || "Ambiente", comodo: tpComodoDoNome(a.nome) || "",
      area: r2(tpAreaPoli(a.pts)), perimetro: r2(tpPerimPoli(a.pts)), portas: r2(portasAmb.get(a) || 0),
      // trecho do perímetro sem parede (separador, lado aberto): sai do rodapé como as portas
      semParede: r2(Math.max(0, tpPerimPoli(a.pts) - m.len)),
      // para o revestimento de parede: só o que é parede, na altura das paredes do ambiente, menos as aberturas
      paredeM: r2(m.len), maiorParede: r2(m.maior), peDireito: r2(m.peDireito), aberturasM2: r2(ab.m2), aberturasMeiaM2: r2(ab.meia) };
  });
  const soma = (tipo, f) => areas.filter((a) => a.tipo === tipo && a.pts && a.pts.length >= 3).reduce((s, a) => s + f(a), 0);
  // laje: desconta a abertura sobre as escadas deste pavimento
  const furoEsc = areas.filter((a) => a.tipo === "escada").map((e) => tpEscadaGeo(e).contorno)
    .filter((c) => areas.some((l) => l.tipo === "laje" && l.pts && l.pts.length >= 3 && tpDentroPoli(tpCentro(c), l.pts))).reduce((t, c) => t + tpAreaPoli(c), 0);
  const areaCp = soma("contrapiso", (a) => tpAreaPoli(a.pts)), areaLj = Math.max(0, soma("laje", (a) => tpAreaPoli(a.pts)) - furoEsc), perLj = soma("laje", (a) => tpPerimPoli(a.pts));
  const an = tpAnaliseAreas(areas, paredes);
  // área construída é a área coberta (laje e telhado), sempre: muro de divisa
  // e piso descoberto não entram. Sem cobertura desenhada, é zero (e avisa).
  const areaConstruida = an.coberta;
  // contrapiso interno = a área dos ambientes que estão sob a cobertura (onde vai o piso);
  // sem cobertura desenhada, todos os ambientes
  // (o contrapiso de cada ambiente, mais o contrapiso interno desenhado à mão ou do IFC)
  const sobCob = (pts) => !cobPolys.length || cobPolys.some((P) => tpDentroPoli(tpCentro(pts), P));
  const areaCpAmb = tpContrapisosAmbientes(areas).filter((c) => sobCob(c.pts)).reduce((s, c) => s + c.area, 0)
    + areas.filter((a) => a.tipo === "contrapiso" && a.pts && a.pts.length >= 3 && sobCob(a.pts) && tpTipoContrapiso(a.pts, an.pegada || [], cobPolys) === "interno").reduce((s, a) => s + tpAreaPoli(a.pts), 0);
  const cobertura = areas.filter((a) => a.tipo === "telhado" && a.pts && a.pts.length >= 3).map((a) => {
    const g = tpTelhadoGeo(a), aguas = g.lados.filter((L) => L.inclina && L.s > 0);
    const maior = g.lados.reduce((m, L) => (L.l > m.l ? L : m), g.lados[0]);
    const ux = (maior.b.x - maior.a.x) / maior.l, uy = (maior.b.y - maior.a.y) / maior.l;
    const pu = g.contorno.map((q) => q.x * ux + q.y * uy), pn = g.contorno.map((q) => -q.x * uy + q.y * ux);
    return {
      tipo: tpTelha(a.telha).id,
      comprimento: r2(Math.max(...pu) - Math.min(...pu)),
      largura: r2(Math.max(...pn) - Math.min(...pn)),
      aguas: Math.min(4, aguas.length),
      inclinacao: aguas.length ? Math.round(aguas.reduce((s, L) => s + L.s, 0) / aguas.length * 100) / 100 : 0,
    };
  });
  // Esquadrias: de alumínio vão para a lista do orçamento (agrupadas pelo
  // quadro: família, folhas, medidas, quantidade). Porta de madeira é contada
  // pelos Cômodos da obra (kit de porta) e não entra aqui; vão livre também não.
  const quadro = tpQuadroEsquadrias(paredes);
  const temAberturas = paredes.some((w) => (w.ab || []).length);
  const esquadrias = quadro.grupos.filter((g) => g.familia && g.mat !== "madeira")
    .map((g) => ({ familia: g.familia, linha: "GOLD", folhas: g.folhas, qtd: g.qtd, largura: r2(g.larg), altura: r2(g.alt) }));
  // portões (código PT): bloco Portões do orçamento — m² do vão pelo modelo + motor
  const portoes = quadro.grupos.filter((g) => g.portao)
    .map((g) => ({ codigo: g.codigo, tipo: g.portao, modelo: g.modelo || "barras", material: g.mat || "aco", folhas: g.folhas || 1, qtd: g.qtd, largura: r2(g.larg), altura: r2(g.alt), motor: !!g.motor && g.portao !== "GRADE",
      ...(g.modelo !== "fechado" ? { perfil: g.perfil, vaoBarras: g.vaoBarras } : {}) }));
  const areaAb = tpAreaAberturas(paredes);
  const com = tpComodosDoDesenho(paredes, areas);
  const escadasQ = areas.filter((a) => a.tipo === "escada").map((e) => { const q = tpQuantEscada(e); return { forma: q.forma, degraus: q.degraus, concreto: q.concreto, formaM2: q.formaM2, fundoM2: q.fundo || 0, acoKg: q.aco, revestimento: q.revestimento, corrimao: q.corrimao }; });
  const gabarito = tpGabaritoDaObra(paredes, pegadaCasa);
  const projeto = {
    tipologia: "Térrea",
    ...(temAberturas ? { esquadrias, portoes } : {}),
    ...(com.temAmbientes ? { ambientes: com.ambientes, comodosCfg: com.comodosCfg } : {}),
    ...(ambientesDesenho.length ? { ambientesDesenho } : {}),
    ...(temAberturas ? { portasDesenho: { interna: portas.interna, banheiro: portas.banheiro, metros: r2(portas.metros), metrosBanheiro: r2(portas.metrosBanheiro) } } : {}),
    arquitetura: { areaConstruida: r2(areaConstruida), m2ParedesInternas: r2(m2Int), m2ParedesExternas: r2(m2Ext), m2ParedesTotal: r2(m2Int + m2Ext),
      ...(gabarito > 0 ? { gabarito } : {}) },
    ...(an.pisoExterno > 0 || muro.L > 0 ? { externa: { ...(an.pisoExterno > 0 ? { pavimentacao: r2(an.pisoExterno) } : {}), ...(muro.L > 0 ? { muroDivisa: { comprimento: r2(muro.L), altura: r2(muro.A / muro.L) } } : {}) } } : {}),
    terreo: { area: r2(areaConstruida), ...(areaCpAmb > 0 ? { areaContrapiso: r2(areaCpAmb) } : {}), m2Parede15: r2(m15), m2Parede20: r2(m20), m2Parede25: r2(m25), perimetroParedes: r2(perim),
      ...(areaLj ? { areaLoje: r2(areaLj), perimetroLoje: r2(perLj), tipoLoje: "Treliça" } : {}) },
    ...(cobertura.length ? { cobertura } : {}),
    ...(escadasQ.length ? { escadas: escadasQ } : {}),
  };
  const linhas = [
    ["Tipologia", "Térrea"],
    ...(areaCpAmb > 0 ? [["Contrapiso interno", `${tpFmt(areaCpAmb)} m² (a área dos ambientes${cobPolys.length ? " cobertos" : ""}, a mesma do piso)`]] : []),
    ["Área construída", an.temCobertura ? tpFmt(areaConstruida) + " m² (área coberta: laje e telhado)" : "0 m² — sem laje nem telhado no desenho: a área construída é a área coberta; desenhe a cobertura"],
    ...(an.pisoExterno > 0 ? [["Pavimentação externa", tpFmt(an.pisoExterno) + " m² (contrapiso fora da casa)"]] : []),
    ...(muro.L > 0 ? [["Muro", `${muro.n} trecho${muro.n > 1 ? "s" : ""}, ${tpFmt(muro.L)} m × altura média ${tpFmt(muro.A / muro.L)} m = ${tpFmt(muro.A)} m² (paredes fora da cobertura)`]] : []),
    ["Parede interna", tpFmt(m2Int) + " m²"],
    ["Parede externa", `${tpFmt(m2Ext)} m² (${nExt} parede${nExt === 1 ? "" : "s"})`],
    ["Por espessura", `15 cm: ${tpFmt(m15)} · 20 cm: ${tpFmt(m20)} · 25 cm: ${tpFmt(m25)} m²`],
    ["Perímetro de paredes", tpFmt(perim) + " m"],
    ...(gabarito > 0 ? [["Gabarito", `${tpFmt(gabarito)} m (${pegadaCasa.length ? "contornando as paredes externas" : "retângulo em volta das paredes — feche a casa para contornar"}, ${tpFmt(TP_GABARITO_AFASTAMENTO)} m afastado da face de fora)`]] : []),
    ...(areaLj ? [["Laje (treliçada)", `${tpFmt(areaLj)} m² · perímetro ${tpFmt(perLj)} m`]] : []),
    ...cobertura.map((c, k) => [`Telhado ${cobertura.length > 1 ? k + 1 : ""}`.trim(), `${tpTelha(c.tipo).rotulo}, ${tpFmt(c.comprimento)} × ${tpFmt(c.largura)} m, ${c.aguas} água${c.aguas === 1 ? "" : "s"}, ${tpFmt(c.inclinacao * 100, 0)}%`]),
    ...escadasQ.map((q, k) => [`Escada${escadasQ.length > 1 ? " " + (k + 1) : ""}`, q.forma === "caracol" ? `caracol, ${q.degraus} degraus — estrutura pronta (não entra concreto); revestimento ${tpFmt(q.revestimento)} m²` : `${q.degraus} degraus · concreto ${tpFmt(q.concreto, 3)} m³ · fôrma ${tpFmt(q.formaM2)} m² · aço ~${q.acoKg} kg · revestimento ${tpFmt(q.revestimento)} m²${q.corrimao ? ` · corrimão ${tpFmt(q.corrimao)} m` : ""}`]),
    ...(com.temAmbientes ? [
      ["Cômodos", [...com.grupos.entries()].map(([id, g]) => `${g.n}× ${(typeof NOME_AMBIENTE === "function" ? NOME_AMBIENTE(id) : id)} (${tpFmt(com.comodosCfg[id].L)} × ${tpFmt(com.comodosCfg[id].W)} m)`).join(" · ") || "nenhum reconhecido"],
      ...(com.soltos.length ? [["Sem tipo de cômodo", `${com.soltos.join(", ")} (não entram; renomeie para um tipo conhecido)`]] : []),
    ] : []),
    ...(temAberturas ? [
      ["Esquadrias de alumínio", esquadrias.length ? quadro.grupos.filter((g) => g.familia && g.mat !== "madeira").map((g) => `${g.codigo}: ${g.qtd}× ${g.rot} ${tpFmt(g.larg)} × ${tpFmt(g.alt)}`).join(" · ") : "nenhuma"],
      ...(portoes.length ? [["Portões e grades", portoes.map((p) => `${p.codigo}: ${p.qtd}× ${tpEsq({ BASCULANTE: "portao_basculante", CORRER: "portao_correr", GIRO: "portao_giro", GRADE: "grade_fixa" }[p.tipo]).rotulo} ${tpFmt(p.largura)} × ${tpFmt(p.altura)}${p.motor ? " com motor" : ""}`).join(" · ")]] : []),
      ["Portas internas (madeira)", `${portas.interna + portas.banheiro} — ${portas.interna} interna${portas.interna === 1 ? "" : "s"} + ${portas.banheiro} de banheiro (kit de porta por porta desenhada)`],
      ...(portas.externa ? [["Porta de madeira em parede externa", `${portas.externa} (não entra no kit de porta interna; lance na obra)`]] : []),
      ["Aberturas nas paredes", `${tpFmt(areaAb)} m² (já descontadas do m² de parede)`],
    ] : []),
  ];
  // portas: a contagem bruta, para o sobrado somar pavimento a pavimento
  return { projeto, linhas, portas: temAberturas ? portas : null };
}

// Vários pavimentos: o térreo vai para "terreo", o primeiro de cima para
// "pav1" (tipologia Sobrado, como o orçamento de obra já trata); esquadrias,
// portas e cômodos somam todos os pavimentos; telhado de todos.
function tpDesenhoParaObraPavs(lista) {
  if (!lista || lista.length <= 1) { const d = (lista && lista[0]) || { paredes: [], areas: [] }; return tpDesenhoParaObra(d.paredes || [], d.areas || [], d.cobertura); }
  const r2 = (x) => Math.round(x * 100) / 100;
  const cs = lista.map((d) => tpDesenhoParaObra(d.paredes || [], d.areas || [], d.cobertura));
  const todos = tpDesenhoParaObra(lista.flatMap((d) => d.paredes || []), lista.flatMap((d) => d.areas || []));
  const c0 = cs[0].projeto, c1 = cs[1].projeto, soma = (f) => r2(cs.reduce((t, c) => t + (+f(c.projeto) || 0), 0));
  const portasPavs = cs.some((c) => c.portas) ? cs.reduce((t, c) => {
    const p = c.portas || {};
    return { interna: t.interna + (p.interna || 0), banheiro: t.banheiro + (p.banheiro || 0), externa: t.externa + (p.externa || 0),
      metros: t.metros + (p.metros || 0), metrosBanheiro: t.metrosBanheiro + (p.metrosBanheiro || 0) };
  }, { interna: 0, banheiro: 0, externa: 0, metros: 0, metrosBanheiro: 0 }) : null;
  const projeto = {
    ...c0,
    tipologia: "Sobrado",
    ...(todos.projeto.esquadrias ? { esquadrias: todos.projeto.esquadrias, portoes: todos.projeto.portoes || [] } : {}),
    ...(todos.projeto.ambientes ? { ambientes: todos.projeto.ambientes, comodosCfg: todos.projeto.comodosCfg } : {}),
    // portas: cada pavimento com as suas paredes e ambientes, depois soma.
    // Achatar os pavimentos fazia a porta do térreo "cair" no banheiro do
    // andar de cima (e a pegada da casa misturava os andares).
    ...(portasPavs ? { portasDesenho: { interna: portasPavs.interna, banheiro: portasPavs.banheiro, metros: r2(portasPavs.metros), metrosBanheiro: r2(portasPavs.metrosBanheiro) } } : {}),
    // piso e rodapé: cada pavimento com os seus ambientes (as portas são de cada um)
    ...(cs.some((c) => c.projeto.ambientesDesenho) ? { ambientesDesenho: cs.flatMap((c, k) => (c.projeto.ambientesDesenho || []).map((a) => ({ ...a, pavimento: lista[k].nome || (k ? "Pavimento " + k : "Térreo") }))) } : {}),
    // o gabarito marca o térreo: é o do primeiro pavimento
    arquitetura: { areaConstruida: soma((p) => p.arquitetura.areaConstruida), m2ParedesInternas: soma((p) => p.arquitetura.m2ParedesInternas), m2ParedesExternas: soma((p) => p.arquitetura.m2ParedesExternas), m2ParedesTotal: soma((p) => p.arquitetura.m2ParedesTotal),
      ...(c0.arquitetura.gabarito > 0 ? { gabarito: c0.arquitetura.gabarito } : {}) },
    pav1: cs.length > 2 ? (() => {
      // 3 ou mais pavimentos: o orçamento tem um "pavimento superior"; soma os de cima
      const sup = cs.slice(1).map((c) => c.projeto.terreo), sm = (k) => r2(sup.reduce((t, x) => t + (+x[k] || 0), 0));
      return { ...c1.terreo, area: sm("area"), m2Parede15: sm("m2Parede15"), m2Parede20: sm("m2Parede20"), m2Parede25: sm("m2Parede25"), perimetroParedes: sm("perimetroParedes"), ...(sup.some((x) => x.areaLoje) ? { areaLoje: sm("areaLoje"), perimetroLoje: sm("perimetroLoje") } : {}) };
    })() : { ...c1.terreo },
    ...(todos.projeto.cobertura ? { cobertura: todos.projeto.cobertura } : {}),
    ...(todos.projeto.escadas ? { escadas: todos.projeto.escadas } : {}),
  };
  const linhas = [
    ["Tipologia", `Sobrado (${lista.length} pavimentos)`],
    ...lista.map((d, k) => [`${d.nome || (k ? "Pavimento " + k : "Térreo")}`, `${tpFmt(cs[k].projeto.terreo.area)} m² · paredes ${tpFmt(cs[k].projeto.arquitetura.m2ParedesTotal)} m²`]),
    ["Área construída (total)", tpFmt(projeto.arquitetura.areaConstruida) + " m²"],
    ["Paredes (total)", `${tpFmt(projeto.arquitetura.m2ParedesTotal)} m² — internas ${tpFmt(projeto.arquitetura.m2ParedesInternas)} · externas ${tpFmt(projeto.arquitetura.m2ParedesExternas)}`],
    ...cs[0].linhas.filter(([k]) => k === "Pavimentação externa" || k === "Gabarito" || String(k).startsWith("Laje")),
    ...todos.linhas.filter(([k]) => !["Tipologia", "Área construída", "Pavimentação externa", "Parede interna", "Parede externa", "Por espessura", "Perímetro de paredes", "Gabarito", "Porta de madeira em parede externa"].includes(k) && !String(k).startsWith("Laje"))
      // as linhas de porta repetem a soma por pavimento (a do desenho achatado erra)
      .flatMap(([k, v]) => k !== "Portas internas (madeira)" || !portasPavs ? [[k, v]] : [
        [k, `${portasPavs.interna + portasPavs.banheiro} — ${portasPavs.interna} interna${portasPavs.interna === 1 ? "" : "s"} + ${portasPavs.banheiro} de banheiro (kit de porta por porta desenhada)`],
        ...(portasPavs.externa ? [["Porta de madeira em parede externa", `${portasPavs.externa} (não entra no kit de porta interna; lance na obra)`]] : []),
      ]),
  ];
  return { projeto, linhas };
}
// Junta no projeto da obra só os campos que vêm do desenho. Padrão, cômodos,
// esquadrias, fundação, prestadores etc. ficam como estavam.
function tpManterLinhaEsquadrias(novas, antigas) {
  const chave = (e) => [e.familia, Number(e.folhas) || 0, Math.round((Number(e.largura) || 0) * 100), Math.round((Number(e.altura) || 0) * 100)].join("|");
  const linhas = new Map();
  for (const e of (Array.isArray(antigas) ? antigas : [])) if (e && e.linha) linhas.set(chave(e), e.linha);
  return novas.map((e) => (linhas.has(chave(e)) ? { ...e, linha: linhas.get(chave(e)) } : e));
}
function tpMesclarProjetoObra(ant, conv, projetoId, vars) {
  ant = ant || {};
  // O desenho manda: o que ele mede substitui o que estava na obra, e o que
  // ele não tem mais (pavimento de cima, laje, telhado, gabarito, piso externo)
  // sai — nada de número antigo ficando para trás.
  const cp = conv.projeto, temDes = ((cp.arquitetura || {}).m2ParedesTotal || 0) > 0 || ((cp.arquitetura || {}).areaConstruida || 0) > 0;
  const semLaje = { areaLoje: 0, perimetroLoje: 0, areaContrapiso: 0 };
  // a tipologia definida antes de projetar vale enquanto não há desenho
  const r = { ...ant, tipologia: temDes ? cp.tipologia : ((vars && vars.tipologia) || cp.tipologia),
    arquitetura: { ...(ant.arquitetura || {}), gabarito: 0, ...cp.arquitetura },
    terreo: { ...(ant.terreo || {}), ...semLaje, ...cp.terreo },
    ...(cp.pav1 ? { pav1: { ...(ant.pav1 || {}), ...semLaje, ...cp.pav1 } } : {}),
    cobertura: cp.cobertura || [],
    externa: { ...(ant.externa || {}), pavimentacao: 0, ...((ant.origemDesenho || {}).muro && !(cp.externa || {}).muroDivisa ? { muroDivisa: { ...((ant.externa || {}).muroDivisa || {}), comprimento: 0, altura: 0 } } : {}), ...(cp.externa || {}) },
    // reforma: as linhas da Construção existente que o desenho mede; na
    // primeira vez, sai o que o "Levar para o Orçamento" tinha posto e que
    // agora vem pelos blocos normais (piso e banheiros novos)
    ...(cp.memorialReforma ? { memorialReforma: cp.memorialReforma } : {}),
    ...(cp.existente ? { existente: (() => {
      const ex = { ...(ant.existente || {}) };
      if (!(ant.origemDesenho || {}).reforma) for (const id of ["piso", "banheiro"]) if (ex[id] && ex[id].executar) ex[id] = { ...ex[id], executar: 0 };
      for (const [id, v] of Object.entries(cp.existente)) ex[id] = { ...(ex[id] || {}), ...v };
      return ex;
    })() } : {}),
    // escadas: o desenho manda (apagou todas, limpa só o que ele tinha escrito)
    ...(conv.projeto.escadas ? { escadas: conv.projeto.escadas } : ((ant.origemDesenho || {}).escadas ? { escadas: [] } : {})),
    ...(conv.projeto.externa ? { externa: { ...(ant.externa || {}), ...conv.projeto.externa } } : {}),
    // esquadrias: o desenho passa a mandar na lista quando tem portas/janelas;
    // se depois apagar todas, limpa só o que ele mesmo tinha escrito
    // a linha (Gold/Suprema) escolhida no orçamento fica: a esquadria do desenho
    // com o mesmo tipo, folhas e medidas herda a linha que estava lá
    ...(conv.projeto.esquadrias ? { esquadrias: tpManterLinhaEsquadrias(conv.projeto.esquadrias, ant.esquadrias) } : ((ant.origemDesenho || {}).esquadrias ? { esquadrias: [] } : {})),
    // portões: o desenho manda (com as aberturas desenhadas); sem aberturas, limpa só o que ele escreveu
    ...(conv.projeto.portoes ? { portoes: conv.projeto.portoes } : ((ant.origemDesenho || {}).esquadrias ? { portoes: [] } : {})),
    // cômodos: com ambientes desenhados, o desenho manda na quantidade e nas
    // medidas (comprimento, largura, pé-direito); o resto do que foi editado
    // no cômodo (revestimento, bancada) fica
    ...(conv.projeto.ambientes ? {
      ambientes: conv.projeto.ambientes,
      comodosCfg: Object.entries(conv.projeto.comodosCfg).reduce((acc, [id, c]) => ({ ...acc, [id]: { ...((ant.comodosCfg || {})[id] || {}), ...c } }), { ...(ant.comodosCfg || {}) }),
    } : ((ant.origemDesenho || {}).ambientes ? { ambientes: {} } : {})),
    ...(conv.projeto.portasDesenho ? { portasDesenho: conv.projeto.portasDesenho } : ((ant.origemDesenho || {}).portas ? { portasDesenho: null } : {})),
    // piso e rodapé por ambiente desenhado; apagou todos, limpa só o que o desenho tinha escrito
    ...(conv.projeto.ambientesDesenho ? { ambientesDesenho: conv.projeto.ambientesDesenho } : ((ant.origemDesenho || {}).pisos ? { ambientesDesenho: [] } : {})),
    ...(conv.projeto.engenharia ? (() => {
      const e0 = ant.engenharia || {}, f0 = e0.fundacao || {}, ce = conv.projeto.engenharia;
      return { engenharia: { ...e0, colunasTerreo: ce.colunasTerreo, ...(ce.colunasPav1 ? { colunasPav1: ce.colunasPav1 } : {}),
        fundacao: { ...f0, qtdEstacas: ce.fundacao.qtdEstacas, profEstacas: ce.fundacao.profEstacas, ferro: { ...(f0.ferro || {}), ...ce.fundacao.ferro }, concreto: { ...(f0.concreto || {}), ...ce.fundacao.concreto } } } };
    })() : ((ant.origemDesenho || {}).estrutura ? (() => {
      // retirou a estrutura: limpa só o que o cálculo tinha escrito
      const e0 = ant.engenharia || {}, f0 = e0.fundacao || {};
      return { engenharia: { ...e0, colunasTerreo: {}, colunasPav1: {}, fundacao: { ...f0, qtdEstacas: 0, profEstacas: 0, ferro: { ...(f0.ferro || {}), baldrames: {}, estacas: {}, sapatas: {}, arranques: {} }, concreto: { ...(f0.concreto || {}), baldrames: 0, estacas: 0, sapatas: 0, arranques: 0 } } },
        terreo: { ...(ant.terreo || {}), ...conv.projeto.terreo, vigaRespaldo: {}, concretoVigaRespaldo: 0 }, ...(conv.projeto.pav1 ? { pav1: { ...(ant.pav1 || {}), ...conv.projeto.pav1, vigaRespaldo: {}, concretoVigaRespaldo: 0 } } : {}) };
    })() : {})),
    ...(conv.projeto.madeiramentoDesenho ? { madeiramentoDesenho: conv.projeto.madeiramentoDesenho } : ((ant.origemDesenho || {}).madeiramento ? { madeiramentoDesenho: null } : {})),
    origemDesenho: { projetoId, estrutura: !!conv.projeto.engenharia, madeiramento: !!conv.projeto.madeiramentoDesenho, pisos: !!conv.projeto.ambientesDesenho, gabarito: !!(conv.projeto.arquitetura && conv.projeto.arquitetura.gabarito), esquadrias: !!conv.projeto.esquadrias, ambientes: !!conv.projeto.ambientes, portas: !!conv.projeto.portasDesenho, escadas: !!conv.projeto.escadas, muro: !!(cp.externa && cp.externa.muroDivisa), ...(cp.existente ? { reforma: true } : {}) } };
  if (!cp.pav1) delete r.pav1; // térrea: o pavimento de cima de antes sai
  return r;
}
// fundação de um pilar em uma linha (painel e card do pilar)
function tpTextoFundacao(f) {
  if (f.semBloco) return `no bloco conjunto com ${(f.conjunto || []).filter((x) => x !== f.id).join(", ")}`;
  const conj = f.conjunto ? ` (bloco conjunto com ${f.conjunto.filter((x) => x !== f.id).join(", ")})` : "";
  return tpTextoFundacao0(f) + conj + (f.girado ? " (bloco girado 90°)" : "");
}
function tpTextoFundacao0(f) {
  if (f.soBroca) return `${f.n} broca Ø${Math.round(f.D * 100)} × ${tpFmt(f.L, 1)} m sob o baldrame da mureta (sem bloco)`;
  if (f.sapata) return `sapata ${tpFmt(f.sapata.L)} × ${tpFmt(f.sapata.B)} × ${tpFmt(f.sapata.h)} m${f.malha ? ` · Ø${String(f.malha[0].d).replace(".", ",")} c/${Math.round(f.malha[0].s * 100)}` : ""}`;
  if (!f.bloco) return "—";
  return `${f.n} estaca${f.n > 1 ? "s" : ""} Ø${Math.round(f.D * 100)} × ${tpFmt(f.L, 1)} m · bloco ${tpFmt(f.bloco.L)} × ${tpFmt(f.bloco.B)} × ${tpFmt(f.bloco.h)} m${f.tirante ? ` · ${f.tirante.n} Ø${String(f.tirante.d).replace(".", ",")}` : ""}`;
}
// escadas do pavimento para o cálculo estrutural (estrutural.jsx): contorno
// (furo da laje), lado onde chega em cima, espelho, piso e vão em planta
function tpEscadasEstrutura(areas) {
  return areas.filter((a) => a.tipo === "escada").map((e) => {
    const g = tpEscadaGeo(e), ds = g.degraus || [];
    let chegada = null;
    if (g.forma !== "caracol" && ds.length >= 2) {
      const ult = ds[ds.length - 1].pts, ant = ds[ds.length - 2].pts, c = { x: ant.reduce((t, q) => t + q.x, 0) / ant.length, y: ant.reduce((t, q) => t + q.y, 0) / ant.length };
      let dm = -1; for (let i = 0; i < ult.length; i++) { const A = ult[i], B = ult[(i + 1) % ult.length], m = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 }, d = Math.hypot(m.x - c.x, m.y - c.y); if (d > dm) { dm = d; chegada = [A, B]; } }
    }
    return { contorno: g.contorno, chegada, esp: g.esp, piso: g.piso, comp: g.comp, forma: g.forma, degraus: [...(g.degraus || []), ...(g.patamares || [])].map((d) => ({ pts: d.pts, z: d.z })) };
  });
}
// Estrutura calculada no Projetar (estrutural.jsx, esParaOrcamento) nos campos
// que o orçamento de obra já lê: engenharia.colunasTerreo/colunasPav1 (nº por
// largura, concreto, metros de barra por bitola), terreo/pav1.vigaRespaldo e
// concretoVigaRespaldo (vigas do pavimento) e engenharia.fundacao baldrames.
// Sapatas/estacas (fundação, etapa 6) e as lajes continuam como estavam.
function tpComEstrutura(conv, eo, mad) {
  if (!eo) return conv;
  const m = (f) => Object.values(f || {}).reduce((t, v) => t + v, 0), pr = conv.projeto;
  const projeto = { ...pr,
    engenharia: { colunasTerreo: eo.colunasTerreo, ...(eo.colunasPav1 ? { colunasPav1: eo.colunasPav1 } : {}), fundacao: {
      qtdEstacas: eo.fundacao.qtdEstacas, profEstacas: eo.fundacao.profEstacas,
      ferro: { baldrames: eo.baldrames.ferro, estacas: eo.fundacao.ferro.estacas, sapatas: eo.fundacao.ferro.sapatas, arranques: eo.fundacao.ferro.arranques },
      concreto: { baldrames: eo.baldrames.concreto, estacas: eo.fundacao.concreto.estacas, sapatas: eo.fundacao.concreto.sapatas, arranques: 0 } } },
    terreo: { ...(pr.terreo || {}), concretoVigaRespaldo: eo.vigaRespaldoTerreo.concreto, vigaRespaldo: eo.vigaRespaldoTerreo.ferro },
    ...(pr.pav1 && eo.vigaRespaldoPav1 ? { pav1: { ...pr.pav1, concretoVigaRespaldo: eo.vigaRespaldoPav1.concreto, vigaRespaldo: eo.vigaRespaldoPav1.ferro } } : {}),
  };
  const col = (c) => [15, 20, 30].filter((k) => c[k]).map((k) => `${c[k]} de ${k}`).join(", ");
  const linhas = [...conv.linhas,
    ["Estrutura — pilares do térreo", `${col(eo.colunasTerreo)} · ${tpFmt(eo.colunasTerreo.concreto)} m³ · ${tpFmt(m(eo.colunasTerreo.ferro), 0)} m de barra`],
    ...(eo.colunasPav1 ? [["Estrutura — pilares de cima", `${col(eo.colunasPav1)} · ${tpFmt(eo.colunasPav1.concreto)} m³ · ${tpFmt(m(eo.colunasPav1.ferro), 0)} m de barra`]] : []),
    ["Estrutura — vigas do térreo", `${tpFmt(eo.vigaRespaldoTerreo.concreto)} m³ · ${tpFmt(m(eo.vigaRespaldoTerreo.ferro), 0)} m de barra`],
    ...(eo.vigaRespaldoPav1 && pr.pav1 ? [["Estrutura — vigas de cima", `${tpFmt(eo.vigaRespaldoPav1.concreto)} m³ · ${tpFmt(m(eo.vigaRespaldoPav1.ferro), 0)} m de barra`]] : []),
    ["Estrutura — baldrames", `${tpFmt(eo.baldrames.concreto)} m³ · ${tpFmt(m(eo.baldrames.ferro), 0)} m de barra`],
    ...(eo.fundacao.tipo ? [["Estrutura — fundação", `${eo.fundacao.tipo === "sapata" ? "sapatas" : `${eo.fundacao.qtdEstacas} estacas Ø${Math.round(eo.fundacao.diametro * 100)} × ${tpFmt(eo.fundacao.profEstacas, 1)} m e blocos`} · ${tpFmt(eo.fundacao.concreto.estacas + eo.fundacao.concreto.sapatas)} m³ · ${tpFmt(m(eo.fundacao.ferro.estacas) + m(eo.fundacao.ferro.sapatas) + m(eo.fundacao.ferro.arranques), 0)} m de barra${eo.fundacao.estimado ? " (estimativa sem sondagem)" : ""}`]] : []),
    ...(eo.foraCatalogo.length ? [["Barras fora da lista do orçamento", eo.foraCatalogo.map((d) => `Ø${String(d).replace(".", ",")}`).join(", ") + " (lance na obra)"]] : []),
    ...(mad ? [["Estrutura do telhado", Object.entries(mad.itens).map(([k, v]) => `${k.replace(/^Telhado - (Estrutura( metálica)? - (Eucalipto (S\/ Tratar|Tratado) - |Perfil )?|Ancoragem - )/, "")} ${tpFmt(v, 0)} ${((mad.unidades || {})[k] || "m").replace("m2", "m²")}`).join(" · ")]] : []),
  ];
  if (mad) projeto.madeiramentoDesenho = mad;
  return { ...conv, projeto, linhas };
}
// "assinatura" dos campos do desenho, para só gravar quando algo mudou
function tpAssinaturaDesenho(pr) {
  pr = pr || {};
  const a = pr.arquitetura || {}, t = pr.terreo || {};
  const p1 = pr.pav1 || {};
  return JSON.stringify([pr.tipologia, p1.area, p1.m2Parede15, p1.m2Parede20, p1.m2Parede25, p1.perimetroParedes, p1.areaLoje, a.areaConstruida, a.gabarito || 0, a.m2ParedesInternas, a.m2ParedesExternas, a.m2ParedesTotal,
    t.area, t.m2Parede15, t.m2Parede20, t.m2Parede25, t.perimetroParedes, t.areaLoje, t.perimetroLoje, t.tipoLoje, pr.cobertura || null, (pr.externa || {}).pavimentacao || 0, (pr.externa || {}).muroDivisa || null, pr.esquadrias || null, pr.portoes || null, pr.ambientes || null, pr.portasDesenho || null,
    pr.ambientes ? Object.keys(pr.ambientes).sort().map((id) => { const c = (pr.comodosCfg || {})[id] || {}; return [id, c.L, c.W, c.peDireito]; }) : null, pr.escadas || null, pr.ambientesDesenho || null,
    (pr.engenharia || {}).colunasTerreo || null, (pr.engenharia || {}).colunasPav1 || null, (((pr.engenharia || {}).fundacao || {}).ferro || {}) || null, (((pr.engenharia || {}).fundacao || {}).concreto || {}) || null, ((pr.engenharia || {}).fundacao || {}).qtdEstacas || 0, ((pr.engenharia || {}).fundacao || {}).profEstacas || 0,
    t.vigaRespaldo || null, t.concretoVigaRespaldo || 0, p1.vigaRespaldo || null, p1.concretoVigaRespaldo || 0,
    ["alvenaria", "esquadria", "contrapiso", "piso", "banheiro"].map((id) => ((pr.existente || {})[id] || null)), !!pr.pav1, pr.memorialReforma || null, pr.madeiramentoDesenho || null]);
}

// Arco por 3 pontos (início, fim e um ponto da curva), devolvido como
// trechos retos curtos (~40 cm) — é assim que parede curva e contorno curvo
// entram no quantitativo. Pontos alinhados = reta.
// Pontas em canto (exatamente duas paredes terminando no mesmo ponto): o
// canto é desenhado em meia-esquadria, para que triângulos, ângulos e curvas
// pareçam uma parede só (antes cada trecho terminava em quadrado e o canto
// fazia "dente" ou ponta). Devolve, por parede, o vizinho de cada ponta.
function tpCantosMitra(paredes) {
  const mapa = new Map(), chave = (q) => Math.round(q.x * 200) + "|" + Math.round(q.y * 200);
  paredes.forEach((w, i) => { if (!tpLen(w)) return; for (const f of ["a", "b"]) { const k = chave(w[f]); if (!mapa.has(k)) mapa.set(k, []); mapa.get(k).push({ i, f }); } });
  const out = paredes.map(() => ({ a: null, b: null }));
  for (const lista of mapa.values()) {
    if (lista.length !== 2 || lista[0].i === lista[1].i) continue;
    const [p, q] = lista;
    // outra parede passando pelo meio desse ponto (T) desfaz a meia-esquadria
    const pt = paredes[p.i][p.f];
    if (paredes.some((w, j) => j !== p.i && j !== q.i && tpLen(w) && tpDistSeg(pt, w.a, w.b) < (w.t || 0) / 2)) continue;
    out[p.i][p.f] = { j: q.i, f: q.f }; out[q.i][q.f] = { j: p.i, f: p.f };
  }
  return out;
}
// Na ponta fim da parede w (vizinha o, ponta fo), onde as faces n = −h e n = +h
// de w cortam as faces correspondentes de o: devolve [s(−h), s(+h)] ao longo de w.
// Para DESENHAR (planta e 3D): ponta de parede encostada em outra pela face,
// ou perto do eixo dela, é levada até o cruzamento dos eixos. Assim o canto
// vira canto de verdade (meia-esquadria) e o T fecha sem a linha preta da
// face atravessando. Não muda o projeto; só o desenho.
function tpParedesDesenho(paredes) {
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const p1 = paredes.map((w, i) => {
    const L = tpLen(w); if (!L) return w;
    const u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L };
    let nw = w;
    for (const fim of ["a", "b"]) {
      const P = w[fim]; let melhor = null;
      // já ligada certinho na ponta ou no eixo de outra parede (canto ou T exato): fica como está
      if (paredes.some((o, j) => j !== i && tpLen(o) && (Math.hypot(o.a.x - P.x, o.a.y - P.y) < 1e-3 || Math.hypot(o.b.x - P.x, o.b.y - P.y) < 1e-3 || tpDistSeg(P, o.a, o.b) < 1e-3))) continue;
      // perto da ponta de outra parede (canto já formado por elas): vai para essa ponta
      paredes.forEach((o, j) => {
        if (j === i || !tpLen(o)) return;
        const tol = (o.t || 0) / 2 + (w.t || 0) / 2 + 0.02;
        for (const q of [o.a, o.b]) {
          const d = Math.hypot(q.x - P.x, q.y - P.y); if (d <= 1e-4 || d > tol || (melhor && d >= melhor.d)) continue;
          // só um ponto onde já se encontram 2+ paredes (um nó firme); senão vale o cruzamento dos eixos
          const nNo = paredes.filter((x, k) => k !== i && (Math.hypot(x.a.x - q.x, x.a.y - q.y) < 1e-3 || Math.hypot(x.b.x - q.x, x.b.y - q.y) < 1e-3)).length;
          if (nNo >= 2) melhor = { d, X: q, ponta: true };
        }
      });
      if (melhor && melhor.ponta) { nw = tpComPonta(nw, fim, { x: melhor.X.x, y: melhor.X.y }); continue; }
      paredes.forEach((o, j) => {
        if (j === i) return; const Lo = tpLen(o); if (!Lo) return;
        const uo = { x: (o.b.x - o.a.x) / Lo, y: (o.b.y - o.a.y) / Lo }, cr = u.x * uo.y - u.y * uo.x;
        if (Math.abs(cr) < 0.2) return;
        // cruzamento dos eixos
        const s = ((o.a.x - w.a.x) * uo.y - (o.a.y - w.a.y) * uo.x) / cr, r = ((o.a.x - w.a.x) * u.y - (o.a.y - w.a.y) * u.x) / cr;
        const X = { x: w.a.x + u.x * s, y: w.a.y + u.y * s }, d = Math.hypot(X.x - P.x, X.y - P.y);
        const tol = (o.t || 0) / 2 + (w.t || 0) / 2 + 0.02;
        if (d < 1e-4 || d > tol) return;                       // já no eixo, ou longe
        if (r < -tol || r > Lo + tol) return;                  // a outra não chega lá
        // a ponta não pode atravessar a parede: só ajusta se o cruzamento fica além do miolo desta
        const sEnd = fim === "a" ? 0 : L; if (Math.abs(s - sEnd) > tol) return;
        // prefere a parede em que a ponta realmente encosta (dentro da espessura dela)
        // e, entre elas, a que passa direto pelo ponto (T) — as outras pontas convergem para ela
        const toca = tpDistSeg(P, o.a, o.b) <= (o.t || 0) / 2 + 0.01;
        const passa = toca && r > tol && r < Lo - tol;
        const nota = (passa ? 2 : 0) + (toca ? 1 : 0);
        if (!melhor || nota > melhor.nota || (nota === melhor.nota && d < melhor.d)) melhor = { d, X, nota };
      });
      if (melhor) nw = tpComPonta(nw, fim, { x: r3(melhor.X.x), y: r3(melhor.X.y) });
    }
    return nw;
  });
  // 2ª passada: pontas que ficaram perto umas das outras num encontro (ex.:
  // diagonal chegando quase no T de outras duas) vão todas para um ponto só —
  // o primeiro do grupo (ordem fixa: nada troca de lugar entre si)
  const pontas = [];
  p1.forEach((w, i) => { if (tpLen(w)) for (const f of ["a", "b"]) pontas.push({ i, f, P: w[f], t: w.t || 0 }); });
  const alvo = new Map();
  for (const pt of pontas) {
    if (alvo.has(pt.i + pt.f)) continue;
    const grupo = pontas.filter((q) => !alvo.has(q.i + q.f) && Math.hypot(q.P.x - pt.P.x, q.P.y - pt.P.y) <= Math.min(pt.t, q.t) / 2 + 0.03);
    if (grupo.length < 2) continue;
    for (const q of grupo) alvo.set(q.i + q.f, pt.P);
  }
  return p1.map((w, i) => {
    if (!tpLen(w)) return w;
    let nw = w;
    for (const f of ["a", "b"]) { const q = alvo.get(i + f); if (q && (q.x !== w[f].x || q.y !== w[f].y)) nw = tpComPonta(nw, f, { x: q.x, y: q.y }); }
    return nw;
  });
}
// Encontros que não são canto de duas: nó de 3 ou mais paredes num ponto, e
// T (ponta encostada no meio de outra). tipo "no" → viz = as outras pontas;
// tipo "t" → j = a parede que passa.
function tpJuncoes(ps) {
  const mapa = new Map(), chave = (q) => Math.round(q.x * 200) + "|" + Math.round(q.y * 200);
  ps.forEach((w, i) => { if (!tpLen(w)) return; for (const f of ["a", "b"]) { const k = chave(w[f]); if (!mapa.has(k)) mapa.set(k, []); mapa.get(k).push({ i, f }); } });
  return ps.map((w, i) => {
    const r = { a: null, b: null }; if (!tpLen(w)) return r;
    for (const f of ["a", "b"]) {
      const lista = mapa.get(chave(w[f])) || [], P = w[f];
      // braços em volta do ponto: as outras pontas que chegam ali e, se uma
      // parede passa direto pelo ponto, os dois lados dela
      const dirDe = (q) => { const L = Math.hypot(q.x - P.x, q.y - P.y) || 1; return { x: (q.x - P.x) / L, y: (q.y - P.y) / L }; };
      const bracos = lista.filter((x) => x.i !== i).map((x) => ({ i: x.i, e: dirDe(x.f === "a" ? ps[x.i].b : ps[x.i].a) }));
      // emenda de dois trechos quase em linha (curva): não é nó, mesmo colada numa parede
      if (lista.length === 2) { const eu = dirDe(f === "a" ? w.b : w.a), ev = bracos[0].e; if (eu.x * ev.x + eu.y * ev.y < -0.8) continue; }
      ps.forEach((o, k) => {
        if (k === i || lista.some((x) => x.i === k) || !tpLen(o)) return;
        if (tpDistSeg(P, o.a, o.b) >= (o.t || 0) / 2 + 0.01) return;
        if (Math.hypot(P.x - o.a.x, P.y - o.a.y) <= (o.t || 0) / 2 || Math.hypot(P.x - o.b.x, P.y - o.b.y) <= (o.t || 0) / 2) return;
        const Lo = tpLen(o), uo = { x: (o.b.x - o.a.x) / Lo, y: (o.b.y - o.a.y) / Lo };
        // parede que passa: corta no EIXO dela (o cinza se junta, sem a linha preta da face)
        bracos.push({ i: k, e: uo, passa: true }, { i: k, e: { x: -uo.x, y: -uo.y }, passa: true });
      });
      if (bracos.length >= 2) { r[f] = { tipo: "no", viz: bracos }; continue; }
      if (lista.length === 2) continue; // canto de duas: meia-esquadria
      const j = ps.findIndex((o, k) => k !== i && tpLen(o) && tpDistSeg(P, o.a, o.b) < (o.t || 0) / 2 + 0.01
        && Math.hypot(P.x - o.a.x, P.y - o.a.y) > (o.t || 0) / 2 && Math.hypot(P.x - o.b.x, P.y - o.b.y) > (o.t || 0) / 2);
      if (j >= 0) r[f] = { tipo: "t", j };
    }
    return r;
  });
}
// Nó de várias paredes: cada face desta parede corta a face da vizinha mais
// próxima naquele lado (em volta do ponto). Devolve [s(−h), s(+h)].
function tpCorteNo(ps, i, fim, viz, hDe) {
  const w = ps[i], L = tpLen(w), u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, P = w[fim];
  const d = fim === "a" ? u : { x: -u.x, y: -u.y };
  const todos = [{ j: i, e: d, eu: true }, ...viz.map(({ i: j, e, passa }) => ({ j, e, passa }))];
  todos.forEach((x) => { x.ang = Math.atan2(x.e.y, x.e.x); });
  todos.sort((p, q) => p.ang - q.ang);
  const k = todos.findIndex((x) => x.eu), ccw = todos[(k + 1) % todos.length], cw = todos[(k - 1 + todos.length) % todos.length];
  const hi = hDe(i), hv = (x) => (x.passa ? 0 : hDe(x.j)), lim = 4 * Math.max(hi, hDe(ccw.j), hDe(cw.j));
  const corta = (n1, e, n2) => { // P+n1+d·t = P+n2+e·r
    const cr = d.x * e.y - d.y * e.x; if (Math.abs(cr) < 0.05) return 0;
    const D = { x: n2.x - n1.x, y: n2.y - n1.y }; return Math.max(-lim, Math.min(lim, (D.x * e.y - D.y * e.x) / cr));
  };
  const nL = { x: -d.y, y: d.x };
  const tL = corta({ x: nL.x * hi, y: nL.y * hi }, ccw.e, { x: ccw.e.y * hv(ccw), y: -ccw.e.x * hv(ccw) });
  const tR = corta({ x: -nL.x * hi, y: -nL.y * hi }, cw.e, { x: -cw.e.y * hv(cw), y: cw.e.x * hv(cw) });
  const res = fim === "a" ? [tR, tL] : [L - tL, L - tR];
  // vão até a vizinha do lado direito (sentido horário): > 180° = quina de fora ali
  let gap = todos[k].ang - cw.ang; while (gap <= 0) gap += 2 * Math.PI;
  res.cw = { e: cw.e, gap, j: cw.j, passa: !!cw.passa };
  let gapCcw = ccw.ang - todos[k].ang; while (gapCcw <= 0) gapCcw += 2 * Math.PI;
  res.ccw = { e: ccw.e, gap: gapCcw, j: ccw.j, passa: !!ccw.passa };
  return res;
}
// T: as faces desta parede cortadas no eixo da parede que passa (sem a ponta
// atravessar para o outro lado). Devolve [s(−h), s(+h)] ou null.
function tpCorteT(w, o, h) {
  const L = tpLen(w), Lo = tpLen(o); if (!L || !Lo) return null;
  const u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, nv = { x: -u.y, y: u.x }, uo = { x: (o.b.x - o.a.x) / Lo, y: (o.b.y - o.a.y) / Lo };
  const cr = u.x * uo.y - u.y * uo.x; if (Math.abs(cr) < 0.2) return null;
  return [-h, h].map((n) => { const D = { x: o.a.x - w.a.x - nv.x * n, y: o.a.y - w.a.y - nv.y * n }; return (D.x * uo.y - D.y * uo.x) / cr; });
}
const TP_NUCLEO = "#6e6e6e"; // miolo cinza da parede cortada na planta
function tpPontaMitra(w, fim, o, fo, h, ho) {
  const L = tpLen(w), u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, nv = { x: -u.y, y: u.x };
  const P = w[fim], sP = fim === "a" ? 0 : L, d = fim === "a" ? u : { x: -u.x, y: -u.y };
  const Lo = tpLen(o), q = fo === "a" ? o.b : o.a, e = { x: (q.x - P.x) / Lo, y: (q.y - P.y) / Lo }, m = { x: -e.y, y: e.x };
  const cr = u.x * e.y - u.y * e.x;
  const ladoIn = Math.sign(e.x * nv.x + e.y * nv.y) || 1, kIn = Math.sign(d.x * m.x + d.y * m.y) || 1;
  const res = [-h, h].map((n0) => {
    if (Math.abs(cr) < 0.03) return sP; // praticamente em linha: corte reto no ponto
    const k = (Math.sign(n0) === ladoIn ? kIn : -kIn) * ho;
    const D = { x: P.x + m.x * k - w.a.x - nv.x * n0, y: P.y + m.y * k - w.a.y - nv.y * n0 };
    let sx = (D.x * e.y - D.y * e.x) / cr;
    const lim = 4 * Math.max(h, ho); // ângulo muito fechado: não deixa a ponta disparar
    if (sx < sP - lim) sx = sP - lim; if (sx > sP + lim) sx = sP + lim;
    return sx;
  });
  return res;
}
// Trechos curtos encadeados quase em linha (curva feita pelo Arco, ou
// paredes com w.curva igual): uma "curva" só, com uma medida só.
// Pontas que se encontram de duas em duas (sem olhar se outra parede passa
// por perto): é o que encadeia os trechos de uma curva, mesmo quando a curva
// corre colada numa parede reta.
function tpParesPonta(paredes) {
  const mapa = new Map(), chave = (q) => Math.round(q.x * 200) + "|" + Math.round(q.y * 200);
  paredes.forEach((w, i) => { if (!tpLen(w)) return; for (const f of ["a", "b"]) { const k = chave(w[f]); if (!mapa.has(k)) mapa.set(k, []); mapa.get(k).push({ i, f }); } });
  const out = paredes.map(() => ({ a: null, b: null }));
  for (const l of mapa.values()) if (l.length === 2 && l[0].i !== l[1].i) { out[l[0].i][l[0].f] = { j: l[1].i, f: l[1].f }; out[l[1].i][l[1].f] = { j: l[0].i, f: l[0].f }; }
  return out;
}
function tpGruposCurva(paredes) {
  const cm = tpParesPonta(paredes), grupo = paredes.map(() => -1);
  const parece = (i, j) => {
    const a = paredes[i], b = paredes[j];
    if (a.curva != null && a.curva === b.curva) return true;
    const La = tpLen(a), Lb = tpLen(b); if (!La || !Lb || La > 1.2 || Lb > 1.2 || Math.abs(La - Lb) > 0.02) return false;
    const c = Math.abs(((a.b.x - a.a.x) * (b.b.y - b.a.y) - (a.b.y - a.a.y) * (b.b.x - b.a.x)) / La / Lb);
    return c > 0.01 && c < 0.6; // dobra pequena (até ~37°), mas não reta
  };
  let g = 0;
  paredes.forEach((_, i) => {
    if (grupo[i] >= 0) return;
    const fila = [i], membros = [i]; grupo[i] = g;
    while (fila.length) { const k = fila.pop(); for (const f of ["a", "b"]) { const v = cm[k][f]; if (v && grupo[v.j] < 0 && parece(k, v.j)) { grupo[v.j] = g; fila.push(v.j); membros.push(v.j); } } }
    if (membros.length < 3 && !membros.some((m) => paredes[m].curva != null)) membros.forEach((m) => { grupo[m] = -1; });
    else g++;
  });
  return grupo;
}
// Curvas desenhadas lisas (como no Revit): os trechos de uma curva viram
// uma faixa só, seguindo o círculo que passa pelos pontos. Cada curva traz a
// função banda(hIn, recuoPonta) → polígono (pontos do desenho) da parede com
// meia espessura hIn; nas pontas, meia-esquadria com a parede vizinha.
function tpCurvasLisas(paredes, cantos = tpCantosMitra(paredes), grupos = tpGruposCurva(paredes), juncoes = tpJuncoes(paredes), orig = paredes) {
  const por = new Map();
  grupos.forEach((g, i) => { if (g < 0) return; if (!por.has(g)) por.set(g, []); por.get(g).push(i); });
  const out = [], pares = tpParesPonta(paredes);
  for (const ms of por.values()) {
    if (ms.some((i) => (paredes[i].ab || []).length)) continue; // com porta/janela: fica em trechos
    const set = new Set(ms);
    const solta = (i) => ["a", "b"].find((f) => !pares[i][f] || !set.has(pares[i][f].j));
    const i0 = ms.find((i) => solta(i)); if (i0 == null) continue; // círculo fechado: fica em trechos
    // corrente ordenada: [{ i, ini }] — o trecho i vai de w[ini] até a outra ponta
    const ord = []; let cur = i0, ini = solta(i0); const vis = new Set();
    while (cur != null && !vis.has(cur)) {
      vis.add(cur); ord.push({ i: cur, ini });
      const fimOp = ini === "a" ? "b" : "a", c = pares[cur][fimOp];
      if (c && set.has(c.j) && !vis.has(c.j)) { cur = c.j; ini = c.f; } else cur = null;
    }
    if (ord.length !== ms.length) continue;
    // círculo pelos pontos do desenho original (as pontas ajustadas no encontro não entortam o arco)
    const pts = [orig[ord[0].i][ord[0].ini], ...ord.map((o) => orig[o.i][o.ini === "a" ? "b" : "a"])];
    const P0 = pts[0], Pn = pts[pts.length - 1], Pm = pts[Math.floor(pts.length / 2)];
    const ax = P0.x, ay = P0.y, bx = Pm.x, by = Pm.y, cx = Pn.x, cy = Pn.y;
    const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)); if (Math.abs(d) < 1e-9) continue;
    const ox = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
    const oy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
    const r = Math.hypot(ax - ox, ay - oy);
    if (pts.some((q) => Math.abs(Math.hypot(q.x - ox, q.y - oy) - r) > Math.max(0.02, r * 0.03))) continue; // não é um arco
    const ang = (q) => Math.atan2(q.y - oy, q.x - ox);
    const difA = (a, b) => { let da = a - b; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; return da; };
    let sw = 0; for (let k = 1; k < pts.length; k++) sw += difA(ang(pts[k]), ang(pts[k - 1]));
    // as pontas do desenho podem ter sido levadas ao encontro: o arco vai até a projeção delas
    const Q0 = paredes[ord[0].i][ord[0].ini], last0 = ord[ord.length - 1], Qn = paredes[last0.i][last0.ini === "a" ? "b" : "a"];
    const a0 = ang(Q0); sw = sw - difA(ang(Q0), ang(P0)) + difA(ang(Qn), ang(Pn));
    const t = paredes[ord[0].i].t || 0;
    // pontas: a meia-esquadria do trecho da ponta com a parede vizinha (fora da curva)
    const ponta = (o, fim, hIn, recuo) => {
      const w = paredes[o.i], L = tpLen(w), u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, nv = { x: -u.y, y: u.x };
      const c = cantos[o.i][fim], P = w[fim], jx = juncoes[o.i] && juncoes[o.i][fim];
      let sm, sp, no = null, eM = nv, eP = nv; // eM/eP: direção da linha em que cada ponta está (face da vizinha)
      if (c && !set.has(c.j)) {
        const viz = paredes[c.j]; [sm, sp] = tpPontaMitra(w, fim, viz, c.f, hIn, (viz.t || 0) / 2 - recuo);
        const q = c.f === "a" ? viz.b : viz.a, Lv = Math.hypot(q.x - P.x, q.y - P.y) || 1; eM = eP = { x: (q.x - P.x) / Lv, y: (q.y - P.y) / Lv };
      } else if (jx && jx.tipo === "no") {
        const cs = tpCorteNo(paredes, o.i, fim, jx.viz, (k) => (k === o.i ? hIn : (paredes[k].t || 0) / 2 - recuo)); [sm, sp] = cs; no = P;
        if (fim === "a") { eM = cs.cw.e; eP = cs.ccw.e; } else { eM = cs.ccw.e; eP = cs.cw.e; }
      } else { const s0 = fim === "a" ? recuo : L - recuo; sm = s0; sp = s0; }
      let pM = { x: w.a.x + u.x * sm - nv.x * hIn, y: w.a.y + u.y * sm - nv.y * hIn }, pP = { x: w.a.x + u.x * sp + nv.x * hIn, y: w.a.y + u.y * sp + nv.y * hIn };
      // leva a ponta para cima do arco (o corte foi feito no trecho reto): sem degrauzinho no encontro
      const noArco = (Q, e) => {
        const R = Math.abs(Math.hypot(Q.x - ox, Q.y - oy) - (r + hIn)) < Math.abs(Math.hypot(Q.x - ox, Q.y - oy) - (r - hIn)) ? r + hIn : r - hIn;
        const fx = Q.x - ox, fy = Q.y - oy, b = fx * e.x + fy * e.y, cc = fx * fx + fy * fy - R * R, disc = b * b - cc;
        if (disc < 0) return Q;
        const t1 = -b + Math.sqrt(disc), t2 = -b - Math.sqrt(disc), t = Math.abs(t1) < Math.abs(t2) ? t1 : t2;
        // só ajusta pouquinho (a diferença entre arco e trecho reto); se a linha da
        // vizinha quase tangencia o arco, o encontro ficaria longe — mantém o corte reto
        return Math.abs(t) > 0.5 * hIn ? Q : { x: Q.x + e.x * t, y: Q.y + e.y * t };
      };
      // guarda também o ponto do corte reto: é ele que encosta na parede vizinha
      // (sem ele abria uma fissura entre a faixa e a vizinha)
      const aM = noArco(pM, eM), aP = noArco(pP, eP);
      const dm = Math.hypot(aM.x - ox, aM.y - oy), dp = Math.hypot(aP.x - ox, aP.y - oy);
      return dm > dp ? { fora: aM, dentro: aP, foraC: pM, dentroC: pP, no } : { fora: aP, dentro: aM, foraC: pP, dentroC: pM, no };
    };
    const banda = (hIn, recuo = 0) => {
      const ini = ponta(ord[0], ord[0].ini, hIn, recuo), last = ord[ord.length - 1], fim = ponta(last, last.ini === "a" ? "b" : "a", hIn, recuo);
      const n = Math.max(12, Math.ceil(Math.abs(sw) / (Math.PI / 90)));
      const arco = (rr) => { const q = []; for (let k = 1; k < n; k++) { const a = a0 + sw * k / n; q.push({ x: ox + rr * Math.cos(a), y: oy + rr * Math.sin(a) }); } return q; };
      // num nó de várias paredes a ponta da faixa passa pelo ponto do nó
      return [ini.foraC, ini.fora, ...arco(r + hIn), fim.fora, fim.foraC, ...(fim.no ? [fim.no] : []), fim.dentroC, fim.dentro, ...arco(r - hIn).reverse(), ini.dentro, ini.dentroC, ...(ini.no ? [ini.no] : [])];
    };
    out.push({ membros: ms, set, t, r, banda, ord });
  }
  return out;
}
function tpArco3(p0, p2, pm) {
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const ax = p0.x, ay = p0.y, bx = pm.x, by = pm.y, cx = p2.x, cy = p2.y;
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(d) < 1e-9) return { pts: [{ x: p2.x, y: p2.y }], r: 0, L: Math.hypot(cx - ax, cy - ay) };
  const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
  const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
  const r = Math.hypot(ax - ux, ay - uy), ang = (q) => Math.atan2(q.y - uy, q.x - ux);
  const norm = (a) => { while (a < 0) a += 2 * Math.PI; while (a >= 2 * Math.PI) a -= 2 * Math.PI; return a; };
  const a0 = ang(p0), s1 = norm(ang(p2) - a0), sm = norm(ang(pm) - a0);
  const sweep = sm < s1 ? s1 : s1 - 2 * Math.PI;
  const L = Math.abs(sweep) * r, n = Math.max(8, Math.ceil(L / 0.25));
  const pts = [];
  for (let k = 1; k <= n; k++) { const a = a0 + sweep * k / n; pts.push({ x: r3(ux + r * Math.cos(a)), y: r3(uy + r * Math.sin(a)) }); }
  pts[pts.length - 1] = { x: p2.x, y: p2.y };
  return { pts, r, L };
}
// ───────────── Portas, janelas e vãos (elementos hospedados na parede) ─────────────
// Como no Revit/ArchiCAD: a esquadria mora dentro da parede (w.ab), guardada
// pela posição do centro ao longo do eixo (x, metros a partir da ponta "a").
// Mover a parede leva a esquadria junto; excluir a parede exclui as dela.
// lado = para que lado da parede a porta abre (+1/−1 na normal); mao = em
// que ombreira fica a dobradiça. Família/folhas casam com o catálogo de
// esquadrias do orçamento de obra (orcamento-obra.jsx).
const TP_ESQ = [
  { id: "porta_giro", rotulo: "Porta de giro", curto: "Porta", cat: "P", familia: "PORTA_GIRO", folhas: 1, larg: 0.80, alt: 2.10, peit: 0, mat: "madeira" },
  { id: "porta_giro2", rotulo: "Porta de giro 2 folhas", curto: "Porta 2 folhas", cat: "P", familia: "PORTA_GIRO", folhas: 2, larg: 1.40, alt: 2.10, peit: 0, mat: "madeira" },
  { id: "porta_correr", rotulo: "Porta de correr", curto: "Porta de correr", cat: "P", familia: "PORTA_CORRER", folhas: 2, larg: 2.00, alt: 2.10, peit: 0, mat: "aluminio" },
  { id: "janela_correr", rotulo: "Janela de correr", curto: "Janela", cat: "J", familia: "JANELA_CORRER", folhas: 2, larg: 1.20, alt: 1.20, peit: 1.00, mat: "aluminio" },
  { id: "maxim_ar", rotulo: "Janela maxim-ar", curto: "Maxim-ar", cat: "J", familia: "MAXIM_AR", folhas: 1, larg: 0.60, alt: 0.60, peit: 1.50, mat: "aluminio" },
  { id: "fixo", rotulo: "Vidro fixo", curto: "Fixo", cat: "J", familia: "QUADRO_FIXO", folhas: 1, larg: 1.00, alt: 1.00, peit: 1.00, mat: "aluminio" },
  // portões (cat "G", código PT no quadro): serralheria em aço — vão para Portões do orçamento (m² + motor)
  { id: "portao_basculante", rotulo: "Portão basculante", curto: "Basculante", cat: "G", familia: null, portao: "BASCULANTE", folhas: 1, larg: 3.00, alt: 2.50, peit: 0, mat: "aco" },
  { id: "portao_correr", rotulo: "Portão de correr", curto: "Portão correr", cat: "G", familia: null, portao: "CORRER", folhas: 1, larg: 3.00, alt: 2.20, peit: 0, mat: "aco" },
  { id: "portao_giro", rotulo: "Portão de giro", curto: "Portão giro", cat: "G", familia: null, portao: "GIRO", folhas: 2, larg: 3.00, alt: 2.20, peit: 0, mat: "aco" },
  { id: "grade_fixa", rotulo: "Grade fixa", curto: "Grade", cat: "G", familia: null, portao: "GRADE", folhas: 1, larg: 2.00, alt: 1.80, peit: 0, mat: "aco" },
  { id: "vao", rotulo: "Vão livre", curto: "Vão", cat: "V", familia: null, folhas: 0, larg: 0.90, alt: 2.10, peit: 0, mat: null },
];
const TP_PORTAO_MODELOS = [{ id: "barras", rotulo: "Barras verticais (grade)" }, { id: "fechado", rotulo: "Fechado (chapa/lambril)" }];
const TP_PORTAO_MATERIAIS = [{ id: "aco", rotulo: "Aço (metalon)", cor: 0x3a3d42 }, { id: "aluminio", rotulo: "Alumínio", cor: 0xb3bac2 }, { id: "madeira", rotulo: "Madeira", cor: 0x8b5a2b }];
// barras do portão: perfil (lado da barra, mm) e vão livre entre elas (cm)
const TP_PORTAO_PERFIL = 20, TP_PORTAO_VAO = 9;
const tpPortaoParams = (o) => ({ modelo: o.modelo || "barras", perfil: +o.perfil > 0 ? +o.perfil : TP_PORTAO_PERFIL, vaoBarras: +o.vaoBarras > 0 ? +o.vaoBarras : TP_PORTAO_VAO });
const tpEhPortao = (tipo) => tpEsq(tipo).cat === "G";
const tpMatRotulo = (m) => ({ madeira: "madeira", aco: "aço", aluminio: "alumínio" }[m] || m || "");
const tpEsq = (id) => TP_ESQ.find((t) => t.id === id) || TP_ESQ[0];
// Folhas: escolhidas nas propriedades (paramétrico, como família do Revit).
// Porta de giro: 1 ou 2 folhas troca o tipo (porta_giro / porta_giro2).
const TP_FOLHAS_OPC = { porta_giro: [1, 2], porta_giro2: [1, 2], porta_correr: [2, 3, 4, 6], janela_correr: [2, 3, 4], maxim_ar: [1, 2, 3], fixo: [1, 2, 3], portao_giro: [1, 2], portao_correr: [1, 2] };
// Cota de ambiente (padrão de prancha): medida interna de face a face, numa
// linha paralela à parede de referência, a "desl" metros dela (desl >= 0: a
// partir da parede de cima/esquerda; < 0: a partir da de baixo/direita).
// eixo "h" mede a largura, "v" a profundidade; ambiente girado segue o lado
// mais comprido. Em ambiente em L, mede o trecho cheio naquela linha.
function tpCotaAmbiente(pts, eixo, desl) {
  if (!pts || pts.length < 3) return null;
  let maior = 0, ang = 0;
  for (let k = 0; k < pts.length; k++) { const p = pts[k], q = pts[(k + 1) % pts.length], l = Math.hypot(q.x - p.x, q.y - p.y); if (l > maior) { maior = l; ang = Math.atan2(q.y - p.y, q.x - p.x); } }
  const qd = Math.PI / 2; ang = ((ang % qd) + qd) % qd; if (ang > qd / 2) ang -= qd;
  const u = { x: Math.cos(ang), y: Math.sin(ang) }, w = { x: -u.y, y: u.x };
  const dir = eixo === "v" ? w : u, nor = eixo === "v" ? u : w;
  const S = pts.map((p) => ({ s: p.x * dir.x + p.y * dir.y, t: p.x * nor.x + p.y * nor.y }));
  const t0 = Math.min(...S.map((q) => q.t)), t1 = Math.max(...S.map((q) => q.t));
  if (t1 - t0 < 0.1) return null;
  const d = desl == null ? -0.025 : desl, tl = Math.max(t0 + 0.01, Math.min(t1 - 0.01, d >= 0 ? t0 + d : t1 + d));
  const xs = [];
  for (let k = 0; k < S.length; k++) { const a = S[k], b = S[(k + 1) % S.length]; if ((a.t <= tl) !== (b.t <= tl)) xs.push(a.s + (tl - a.t) / (b.t - a.t) * (b.s - a.s)); }
  xs.sort((p, q) => p - q);
  let m = null; for (let k = 0; k + 1 < xs.length; k += 2) if (!m || xs[k + 1] - xs[k] > m[1] - m[0]) m = [xs[k], xs[k + 1]];
  if (!m || m[1] - m[0] < 0.05) return null;
  const R = (x) => Math.round(x * 1000) / 1000, P = (sv) => ({ x: R(sv * dir.x + tl * nor.x), y: R(sv * dir.y + tl * nor.y) });
  // lado de dentro do ambiente (onde vai o número)
  const dentro = d >= 0 ? nor : { x: -nor.x, y: -nor.y };
  const s0 = Math.min(...S.map((q) => q.s)), s1 = Math.max(...S.map((q) => q.s));
  return { pts: [P(m[0]), P(m[1])], nor, tl, t0, t1, dentro, vao: m[1] - m[0], cheio: s1 - s0 };
}
// Lado da cota: de baixo / da direita, a não ser que ali seja linha de
// separação (não parede) — então vai para o lado oposto
const tpSegsSep = (ars) => ars.filter((a) => a.tipo === "separador" && a.pts && a.pts.length === 2).map((a) => a.pts);
// Também foge de lado com vão (porta/abertura do cômodo) ou recorte que deixa
// o trecho medido curto: escolhe o lado em que a medida pega o cômodo inteiro.
// Ponto ruim para a cota: em cima de linha de separação ou de uma porta/
// janela (vão e área de giro da folha) — a cota prioriza parede cheia
function tpRuimCota(q, seps, paredes) {
  if (seps.some(([a, b]) => tpDistSeg(q, a, b) < 0.12)) return true;
  for (const w of paredes || []) {
    const ab = w.ab; if (!ab || !ab.length) continue;
    const L = tpLen(w); if (!L) continue;
    const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, sv = (q.x - w.a.x) * ux + (q.y - w.a.y) * uy, nv = -(q.x - w.a.x) * uy + (q.y - w.a.y) * ux, h = (w.t || 0) / 2;
    for (const o of ab) {
      if (sv < o.x - o.larg / 2 - 0.05 || sv > o.x + o.larg / 2 + 0.05) continue;
      if (Math.abs(nv) < h + 0.15) return true;
      if (tpGiro(o.tipo) && nv * (o.lado || 1) > 0 && Math.abs(nv) < h + (o.tipo === "porta_giro2" ? o.larg / 2 : o.larg)) return true;
    }
  }
  return false;
}
// fração do trecho (ou só de um pedaço dele, de f0 a f1) que é ruim
function tpRuimFracao(p, q, seps, paredes, f0 = 0, f1 = 1) {
  let r = 0; const N = 16;
  for (let k = 0; k <= N; k++) { const t = f0 + (f1 - f0) * k / N; if (tpRuimCota({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }, seps, paredes)) r++; }
  return r / (N + 1);
}
// Lado da cota: o que fica junto de parede cheia (sem linha de separação nem
// vão); empate: de baixo / da direita. Também foge de recorte que deixa a medida curta.
function tpLadoCota(pts, eixo, seps, paredes) {
  const cands = [-0.025, 0.025].map((desl) => {
    const g = tpCotaAmbiente(pts, eixo, desl); if (!g) return { desl, ok: false };
    const ruim = tpRuimFracao(g.pts[0], g.pts[1], seps, paredes);
    return { desl, ok: true, nota: ruim + (g.vao >= 0.9 * g.cheio - 1e-6 ? 0 : 1), vao: g.vao };
  }).filter((x) => x.ok);
  if (!cands.length) return -0.025;
  cands.sort((a, b) => a.nota - b.nota || (a.desl < 0 ? -1 : 1));
  return cands[0].desl;
}
const TP_DESL_PADRAO = [-0.3, -0.05, -0.025, 0.025];
// As duas cotas que entram junto com um ambiente novo
const tpCotasNovas = (amb, ars, paredes) => ["h", "v"].map((eixo) => { const desl = tpLadoCota(amb.pts, eixo, tpSegsSep(ars || []), paredes), g = tpCotaAmbiente(amb.pts, eixo, desl); return g ? { tipo: "cota", amb: amb.id, eixo, desl, pts: g.pts } : null; }).filter(Boolean);
// Cotas de ambiente acompanham o contorno dele; ambiente apagado leva as cotas
function tpAtualizarCotas(ars, paredes) {
  if (!ars.some((a) => a.tipo === "cota" && a.amb)) return ars;
  let mudou = false; const out = [];
  for (let a of ars) {
    if (a.tipo !== "cota" || !a.amb) { out.push(a); continue; }
    const amb = ars.find((x) => x.tipo === "ambiente" && x.id === a.amb);
    // cota no lugar padrão (não arrastada): encosta a 2,5 cm da parede e foge
    // da linha de separação (inclusive as feitas antes com 30 cm / 5 cm)
    if (amb && a.pos == null && TP_DESL_PADRAO.includes(a.desl)) {
      const d = tpLadoCota(amb.pts, a.eixo, tpSegsSep(ars), paredes);
      if (d !== a.desl) { a = { ...a, desl: d }; mudou = true; }
    }
    if (!amb) { mudou = true; continue; }
    const g = tpCotaAmbiente(amb.pts, a.eixo, a.desl);
    if (!g || (a.pts && a.pts.length === 2 && g.pts.every((q, k) => Math.abs(q.x - a.pts[k].x) < 1e-6 && Math.abs(q.y - a.pts[k].y) < 1e-6))) { out.push(a); continue; }
    mudou = true; out.push({ ...a, pts: g.pts });
  }
  return mudou ? out : ars;
}
// Cotas livres presas aos elementos (como no Revit): cada ponta medida guarda
// onde está — numa parede (ponta, distância e face), na beirada de uma porta ou
// janela, ou num canto/lado de uma área. Mexeu no elemento, a ponta vai junto e
// a medida se refaz. A cota mede sempre numa direção fixa (ang): fica reta.
const TP_COTA_TOL = 0.015;
const tpNovoIdEl = (pre) => pre + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const tpLocalParede = (w, q) => { const L = tpLen(w); if (!L) return null; const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L;
  return { L, ux, uy, s: (q.x - w.a.x) * ux + (q.y - w.a.y) * uy, n: -(q.x - w.a.x) * uy + (q.y - w.a.y) * ux, h: (w.t || 0) / 2 }; };
const tpFaceDe = (n, h) => (h > 0 && Math.abs(Math.abs(n) - h) <= TP_COTA_TOL ? (n < 0 ? -1 : 1) : 0);
// onde a ponta está presa (sem id ainda: i = índice da parede / área)
function tpAncoraPonto(q, paredes, areas) {
  let melhor = null;
  (paredes || []).forEach((w, i) => {
    const g = tpLocalParede(w, q); if (!g) return;
    if (g.s < -g.h - TP_COTA_TOL || g.s > g.L + g.h + TP_COTA_TOL || Math.abs(g.n) > g.h + TP_COTA_TOL) return;
    const face = tpFaceDe(g.n, g.h);
    // beirada de porta/janela/vão: gruda nela (anda com a esquadria)
    for (const o of tpAbsVisiveis(w)) for (const e of [-1, 1]) {
      const s0 = o.x + e * o.larg / 2;
      if (Math.abs(g.s - s0) <= TP_COTA_TOL && o.id) { const nota = 3 - Math.abs(g.s - s0); if (!melhor || nota > melhor.nota) melhor = { nota, r: { o: o.id, e, face, n: face ? 0 : g.n }, i }; }
    }
    const fim = g.s <= g.L / 2 ? "a" : "b", d = fim === "a" ? g.s : g.L - g.s;
    // na face (ou no eixo) da parede; entre duas (canto), a de que a ponta está mais perto da ponta
    const nota = (face || Math.abs(g.n) < TP_COTA_TOL ? 2 : 1) - Math.min(1, Math.abs(d) / 100);
    if (!melhor || nota > melhor.nota) melhor = { nota, r: { w: true, fim, d, face, n: face ? 0 : g.n }, i };
  });
  if (melhor) return melhor;
  (areas || []).forEach((a, i) => {
    if (!a.pts || a.pts.length < 3 || !["laje", "contrapiso", "telhado", "terreno"].includes(a.tipo)) return;
    a.pts.forEach((p0, k) => {
      const p1 = a.pts[(k + 1) % a.pts.length], dx = p1.x - p0.x, dy = p1.y - p0.y, l2 = dx * dx + dy * dy; if (!l2) return;
      const tt = Math.max(0, Math.min(1, ((q.x - p0.x) * dx + (q.y - p0.y) * dy) / l2));
      const dd = Math.hypot(p0.x + dx * tt - q.x, p0.y + dy * tt - q.y);
      if (dd <= TP_COTA_TOL && (!melhor || dd < melhor.dd)) melhor = { dd, nota: 0, r: { ar: true, k, t: tt < 1e-6 ? 0 : tt }, i };
    });
  });
  return melhor;
}
// ponto onde a âncora está agora (null: o elemento não está nesta vista/pavimento)
function tpPontoDaAncora(r, paredes, areas, perto) {
  if (!r) return null;
  const melhorDe = (lista) => (lista.length <= 1 ? lista[0] : lista.reduce((m, x) => (Math.hypot(x.x - perto.x, x.y - perto.y) < Math.hypot(m.x - perto.x, m.y - perto.y) ? x : m)));
  if (r.w) {
    const c = (paredes || []).filter((w) => w.id === r.w && tpLen(w) > 0).map((w) => {
      const L = tpLen(w), ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, s = r.fim === "a" ? r.d : L - r.d, n = r.face ? r.face * (w.t || 0) / 2 : (r.n || 0);
      return { x: w.a.x + ux * s - uy * n, y: w.a.y + uy * s + ux * n };
    });
    return c.length ? melhorDe(c) : null;
  }
  if (r.o) {
    for (const w of paredes || []) {
      const o = (w.ab || []).find((x) => x.id === r.o); if (!o) continue;
      const L = tpLen(w); if (!L) return null;
      const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, s = o.x + r.e * o.larg / 2, n = r.face ? r.face * (w.t || 0) / 2 : (r.n || 0);
      return { x: w.a.x + ux * s - uy * n, y: w.a.y + uy * s + ux * n };
    }
    return null;
  }
  if (r.ar) {
    const a = (areas || []).find((x) => x.id === r.ar && x.pts && x.pts.length >= 3); if (!a || r.k >= a.pts.length) return null;
    const p0 = a.pts[r.k], p1 = a.pts[(r.k + 1) % a.pts.length];
    return { x: p0.x + (p1.x - p0.x) * r.t, y: p0.y + (p1.y - p0.y) * r.t };
  }
  return null;
}
// direção da cota: reta (horizontal/vertical, ou a da parede oblíqua em que
// está presa). Pontos fora de esquadro: decide pelo lado em que a linha é posta.
function tpAnguloCota(p, q, cur, paredes) {
  const dx = q.x - p.x, dy = q.y - p.y; if (Math.hypot(dx, dy) < 1e-9) return 0;
  const a0 = Math.atan2(dy, dx), cands = [0, Math.PI / 2];
  for (const pt of [p, q]) { const m = tpAncoraPonto(pt, paredes, []); if (m && m.r.w) { const w = paredes[m.i], aw = Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x); cands.push(aw, aw + Math.PI / 2); } }
  const dif = (a, b) => { const d = (((a - b) % Math.PI) + Math.PI) % Math.PI; return Math.min(d, Math.PI - d); };
  for (const c of cands) if (dif(a0, c) < 2 * Math.PI / 180) return Math.round((((c % Math.PI) + Math.PI) % Math.PI) * 1e6) / 1e6;
  if (cur) {
    const fx = cur.x < Math.min(p.x, q.x) || cur.x > Math.max(p.x, q.x), fy = cur.y < Math.min(p.y, q.y) || cur.y > Math.max(p.y, q.y);
    if (fy && !fx) return 0;
    if (fx && !fy) return Math.round(Math.PI / 2 * 1e6) / 1e6;
  }
  return Math.abs(dx) >= Math.abs(dy) ? 0 : Math.round(Math.PI / 2 * 1e6) / 1e6;
}
const tpAngDaCota = (c) => (c.ang != null ? c.ang : Math.atan2(c.pts[1].y - c.pts[0].y, c.pts[1].x - c.pts[0].x));
// medida da cota livre: a distância na direção dela
const tpMedidaCota = (c) => { if (!c.pts || c.pts.length !== 2) return 0; const a = tpAngDaCota(c); return Math.abs((c.pts[1].x - c.pts[0].x) * Math.cos(a) + (c.pts[1].y - c.pts[0].y) * Math.sin(a)); };
// Prende as cotas novas (sem ref) e leva as presas para onde os elementos estão.
// Dá id às paredes/áreas que passam a ter cota presa. Devolve { ars, ps } (os
// mesmos objetos quando nada muda).
function tpAtualizarCotasLivres(ars, ps) {
  const livre = (a) => a.tipo === "cota" && !a.amb && a.pts && a.pts.length === 2;
  if (!(ars || []).some(livre)) return { ars, ps };
  let ps2 = ps, ars2 = ars, mudouA = false;
  const idParede = (i) => { if (ps2[i].id) return ps2[i].id; if (ps2 === ps) ps2 = ps.slice(); const id = tpNovoIdEl("w"); ps2[i] = { ...ps2[i], id }; return id; };
  const idArea = (i) => { if (ars2[i].id) return ars2[i].id; if (ars2 === ars) ars2 = ars.slice(); const id = tpNovoIdEl("ar"); ars2[i] = { ...ars2[i], id }; mudouA = true; return id; };
  const out = ars.map((a) => a);
  ars.forEach((c, ci) => {
    if (!livre(c)) return;
    // sem âncora, ou a própria cota foi mexida (movida, colada, girada, ponta
    // puxada): prende de novo onde ela está agora
    const igual = (P, Q) => P && Q && P.length === 2 && Q.length === 2 && P.every((q, k) => Math.abs(q.x - Q[k].x) < 1e-6 && Math.abs(q.y - Q[k].y) < 1e-6);
    if (!c.ref || !igual(c.pts, c.refPts)) {
      const ref = c.pts.map((q) => {
        const m = tpAncoraPonto(q, ps2, ars); if (!m) return null;
        if (m.r.w) return { ...m.r, w: idParede(m.i) };
        if (m.r.ar) return { ...m.r, ar: idArea(m.i) };
        return m.r;
      });
      out[ci] = { ...c, ref, refPts: c.pts, ...(c.ang == null ? { ang: Math.round(tpAngDaCota(c) * 1e6) / 1e6 } : {}) }; mudouA = true; return;
    }
    const pts = c.pts.map((q, k) => tpPontoDaAncora(c.ref[k], ps2, ars, q) || q);
    if (pts.every((q, k) => Math.abs(q.x - c.pts[k].x) < 1e-6 && Math.abs(q.y - c.pts[k].y) < 1e-6)) return;
    out[ci] = { ...c, pts, refPts: pts }; mudouA = true;
  });
  if (!mudouA) return { ars, ps: ps2 };
  // junta: ids dados às áreas (ars2) com as cotas atualizadas (out)
  const fim = out.map((a, i) => (a !== ars[i] ? a : ars2[i]));
  return { ars: fim, ps: ps2 };
}
// Quantitativo da obra no 3D: cada elemento na cor da etapa do orçamento em
// que entra; o que não entra fica fantasma, com o motivo. Mesmas regras de
// tpDesenhoParaObra (reforma: só o novo; o que se demole vai para a demolição).
const TP_QTD_ETAPAS = [
  { id: "alvenaria", nome: "Alvenaria (paredes)", cor: 0xf2c46d, un: "m²" },
  { id: "muro", nome: "Muro de divisa", cor: 0xb08968, un: "m²" },
  { id: "laje", nome: "Lajes", cor: 0x6fa8dc, un: "m²" },
  { id: "telhado", nome: "Telhados (projeção)", cor: 0xe07a5f, un: "m²" },
  { id: "vidro", nome: "Cobertura de vidro", cor: 0x8fd3e8, un: "m²" },
  { id: "cpInt", nome: "Contrapiso interno", cor: 0x9c89b8, un: "m²" },
  { id: "piso", nome: "Piso dos ambientes", cor: 0xf4a6c0, un: "m²" },
  { id: "cpExt", nome: "Calçada e piso externo", cor: 0x8fbf88, un: "m²" },
  { id: "esq", nome: "Esquadrias de alumínio", cor: 0x2f80ed, un: "un" },
  { id: "portas", nome: "Portas de madeira (kit)", cor: 0xa47148, un: "un" },
  { id: "portao", nome: "Portões e grades", cor: 0x343a40, un: "un" },
  { id: "escada", nome: "Escadas", cor: 0xffb703, un: "un" },
  { id: "demolir", nome: "Demolição (reforma)", cor: 0xef4444, un: "itens" },
  { id: "estrutura", nome: "Estrutura", cor: 0x9aa0a6, un: "peças" },
];
// chave do 3D ("p3", "o<id>", "a5", "a5|piso" / "a5|contrapiso" no ambiente) → { etapa, txt, val, conta, motivo }
function tpClassificarQtd(paredes, areas0, opts = {}) {
  const ps = paredes || [], ars = areas0 || [], reforma = !!opts.reforma, cls = new Map(), f2 = (x) => tpFmt(x);
  const FORA_EX = "existente que fica: a reforma orça só o novo";
  const rep = tpAmbientesRepetidos(ars);
  const cob = ars.filter((a) => (a.tipo === "laje" || a.tipo === "telhado") && a.pts && a.pts.length >= 3).map((a) => a.pts);
  const peg = (tpAnaliseAreas(ars, ps).pegada) || [];
  const faseDe = (el) => (!reforma ? "conta" : el.demolir ? "demolir" : tpFaseEl(el) === "nova" ? "conta" : "existente");
  const pus = (k, etapa, txt, val, conta, motivo) => cls.set(k, { etapa, txt, val: conta ? val : 0, conta, ...(motivo ? { motivo } : {}) });
  ps.forEach((w, i) => {
    const L = tpLen(w); if (!L) return;
    const fw = faseDe(w), bruto = L * (w.h || 0);
    const vaos = tpAbsVisiveis(w).reduce((s, o) => s + o.larg * Math.max(0, Math.min(o.alt, (w.h || 0) - (o.peit || 0))), 0), m2 = Math.max(0, bruto - vaos);
    if (fw === "demolir") pus("p" + i, "demolir", `Demolir parede — ${f2(bruto)} m²`, 1, true);
    else if (fw === "existente") pus("p" + i, null, "Parede existente", 0, false, FORA_EX);
    else if (tpSoPortao(w)) pus("p" + i, null, "Linha só do portão", 0, false, "não é alvenaria nem muro: o portão entra em Portões");
    else if (tpEhMuro(w, cob)) pus("p" + i, "muro", `Muro de divisa — ${f2(L)} × ${f2(w.h || 0)} m = ${f2(bruto)} m²`, bruto, true);
    else { const cm = (w.t || 0) * 100, fx = cm <= 16.5 ? 15 : cm <= 22.5 ? 20 : 25; pus("p" + i, "alvenaria", `Alvenaria ${fx} cm — ${f2(m2)} m² (sem os vãos)`, m2, true); }
    for (const o of tpAbsVisiveis(w)) {
      const te = tpEsq(o.tipo), k = "o" + o.id;
      const fo = !reforma ? "conta" : o.demolir || (fw === "demolir" && tpFaseEl(o) !== "nova") ? "demolir" : tpFaseEl(o) === "nova" ? "conta" : "existente";
      if (te.cat === "V") { pus(k, null, "Vão livre", 0, false, "vão livre: só desconta a parede"); continue; }
      if (fo === "demolir") { pus(k, "demolir", `Retirar ${te.rotulo.toLowerCase()}`, 1, true); continue; }
      if (fo === "existente") { pus(k, null, `${te.rotulo} existente`, 0, false, FORA_EX); continue; }
      const dim = `${f2(o.larg)} × ${f2(o.alt)} m`;
      if (te.cat === "G") pus(k, "portao", `${te.rotulo} ${dim} (${tpMatRotulo(o.mat || "aco")})${o.motor && te.id !== "grade_fixa" ? " com motor" : ""}`, 1, true);
      else if ((o.mat || te.mat) === "madeira") pus(k, "portas", `Porta de madeira ${dim} (kit de porta)`, 1, true);
      else pus(k, "esq", `${te.rotulo} ${dim} (alumínio)`, 1, true);
    }
  });
  const cpAmb = new Map(tpContrapisosAmbientes(ars).map((c) => [c.i, c]));
  const sobCob = (pts) => !cob.length || cob.some((P) => tpDentroPoli(tpCentro(pts), P));
  ars.forEach((a, i) => {
    const k = "a" + i, fa = faseDe(a);
    if (a.tipo === "escada") {
      if (fa === "existente") { pus(k, null, "Escada existente", 0, false, FORA_EX); return; }
      let q = null; try { q = tpQuantEscada(a); } catch (e) { q = null; }
      pus(k, "escada", `Escada — ${q ? q.degraus : "?"} degraus${q ? `, ${f2(q.concreto)} m³ de concreto` : ""}`, 1, true); return;
    }
    if (!a.pts || a.pts.length < 3) return;
    const A = tpAreaPoli(a.pts);
    if (a.tipo === "ambiente") {
      const nome = a.nome || "Ambiente";
      if (a.aberto) { for (const c of ["piso", "contrapiso"]) pus(`${k}|${c}`, null, nome, 0, false, "ambiente não fechado"); return; }
      if (rep.has(i)) { for (const c of ["piso", "contrapiso"]) pus(`${k}|${c}`, null, `${nome} (repetido)`, 0, false, "repete outro ambiente no mesmo lugar: não conta"); return; }
      if (fa === "existente") { for (const c of ["piso", "contrapiso"]) pus(`${k}|${c}`, null, `${nome} (existente)`, 0, false, FORA_EX); return; }
      pus(`${k}|piso`, "piso", `Piso — ${nome}: ${f2(A)} m²`, A, true);
      const c = cpAmb.get(i);
      if (c) { if (sobCob(c.pts)) pus(`${k}|contrapiso`, "cpInt", `Contrapiso — ${nome}: ${f2(c.area)} m², ${Math.round(c.esp * 100)} cm`, c.area, true);
        else pus(`${k}|contrapiso`, null, `Contrapiso — ${nome}`, 0, false, "fora da cobertura: não entra no contrapiso interno"); }
      return;
    }
    if (a.tipo === "terreno") { pus(k, null, "Terreno", 0, false, "terreno: não é orçado"); return; }
    if (!["laje", "telhado", "contrapiso"].includes(a.tipo)) return;
    if (fa === "demolir") { pus(k, "demolir", `Demolir ${a.tipo} — ${f2(A)} m²`, 1, true); return; }
    if (fa === "existente") { pus(k, null, `${a.tipo === "laje" ? "Laje" : a.tipo === "telhado" ? "Telhado" : "Contrapiso"} existente`, 0, false, FORA_EX); return; }
    if (a.tipo === "laje") pus(k, "laje", `Laje ${Math.round((a.esp || 0.1) * 100)} cm — ${f2(A)} m²`, A, true);
    else if (a.tipo === "telhado") { let g = null; try { g = tpTelhadoGeo(a); } catch (e) { g = null; } const P = g ? g.areaProjecao : A, vid = !!tpTelha(a.telha).vidro;
      pus(k, vid ? "vidro" : "telhado", `${tpTelha(a.telha).rotulo} — ${f2(P)} m² em projeção${g ? ` (${f2(g.areaReal)} m² inclinado)` : ""}`, P, true); }
    else { const tipo = tpTipoContrapiso(a.pts, peg, cob), A2 = tipo === "furado" ? Math.max(0, A - tpAreaDentro(a.pts, peg)) : A;
      if (tipo === "interno") pus(k, "cpInt", `Contrapiso interno${a.acabamento ? ` (${a.acabamento})` : ""} — ${f2(A2)} m²`, A2, true);
      else pus(k, "cpExt", `Piso externo / calçada${a.acabamento ? ` (${a.acabamento})` : ""} — ${f2(A2)} m²`, A2, true); }
  });
  const totais = {}; for (const v of cls.values()) if (v.conta && v.etapa) totais[v.etapa] = (totais[v.etapa] || 0) + v.val;
  return { cls, totais };
}
// Paredes de periferia (um lado dentro da casa, o outro fora) — o pavimento
// novo nasce com elas (sem portas/janelas), como base para desenhar o miolo
function tpParedesExternas(ps) {
  if (!ps || !ps.length) return [];
  let peg = []; try { peg = tpPegadaConstruida(tpParedesDesenho(ps)) || []; } catch (e) { peg = []; }
  if (!peg.length) return [];
  const dentro = (q) => peg.some((P) => P && P.length >= 3 && tpDentroPoli(q, P));
  return ps.filter((w) => {
    const L = tpLen(w); if (!L) return false;
    const nx = -(w.b.y - w.a.y) / L, ny = (w.b.x - w.a.x) / L, d = (w.t || 0.14) / 2 + 0.3;
    let fora = 0, den = 0;
    for (const f of [0.25, 0.5, 0.75]) {
      const m = { x: w.a.x + (w.b.x - w.a.x) * f, y: w.a.y + (w.b.y - w.a.y) * f };
      const A = dentro({ x: m.x + nx * d, y: m.y + ny * d }), B = dentro({ x: m.x - nx * d, y: m.y - ny * d });
      if (A !== B) fora++; else den++;
    }
    return fora > den;
  });
}
// ---- Ar-condicionado: carga térmica de cada ambiente (NBR 16655-3:2019) ----
// Método simplificado da norma (CLTD/SHGF/CLF às 16 h): paredes externas pelo
// rumo de cada fachada, vidros (condução + sol), paredes para ambientes sem ar
// (ar externo + 3 °C), teto (cobertura ou laje para ambiente sem ar),
// infiltração de 1 L/s por m² e pessoas e aparelhos. Clima: valores de
// referência da norma (35 °C / 25 °C) e interno a 24 °C; sol da latitude de
// São Paulo (~23° S). Portas não entram (nota da Tabela A.1); luzes apagadas
// às 16 h, como no exemplo do Anexo A. Aparelho: o comercial mais próximo da
// carga, sem folga (Seção 5).
const TP_AR = {
  cltd: { N: 10, NE: 15, L: 19, SE: 20, S: 18, SO: 18, O: 15, NO: 11, H: 24, vidro: 8 }, // Tabela 7, referência
  shgf: { N: 142, NE: 555, L: 672, SE: 407, S: 145, SO: 407, O: 672, NO: 555 },         // Tabela 8, São Paulo (jan)
  clf: { N: 0.75, NE: 0.20, L: 0.17, SE: 0.22, S: 0.35, SO: 0.81, O: 0.82, NO: 0.73 },  // Tabela 9, 16 h
  sc: 0.87,                                                                               // Tabela 10, vidro simples sem cortina
  R: { parede: 0.426, interna: 0.394, laje: 0.321, cobertura: 0.590, vidro: 0.173 },      // Tabelas 5 e 6
  dtInterno: 14,                                                                          // 4.4: 35 + 3 − 24
  infil: { sens: 12.99, lat: 18.32 }, // W/m²: 1 L/s·m² (4.5), ar de referência 1 (Tabela 1) → interno 24 °C (Tabela 3, condição 1)
  pessoa: { sens: 75, lat: 75 },      // Tabela 11, sentada em trabalho leve
  peDireitoMax: 3.0,
  aparelhos: [7000, 9000, 12000, 18000, 22000, 24000, 30000, 36000, 48000, 60000],
  comAr: ["salaTV", "living", "areaLazer", "dormitorio", "suite", "suiteMaster", "escritorio"],
};
const TP_RUMOS = ["N", "NE", "L", "SE", "S", "SO", "O", "NO"];
const TP_RUMO_NOME = { N: "norte", NE: "nordeste", L: "leste", SE: "sudeste", S: "sul", SO: "sudoeste", O: "oeste", NO: "noroeste" };
function tpAmbienteComAr(a) {
  if (!a || a.tipo !== "ambiente") return false;
  if (a.ar === true || a.ar === false) return a.ar;
  return TP_AR.comAr.includes(tpComodoDoNome(a.nome));
}
// rumo (N, NE...) de uma normal no plano; norte em graus, horário, a partir do topo da planta (y cresce para baixo)
function tpRumo(nx, ny, norteGraus) {
  const a = (+norteGraus || 0) * Math.PI / 180, N = { x: Math.sin(a), y: -Math.cos(a) }, E = { x: Math.cos(a), y: Math.sin(a) };
  let t = Math.atan2(nx * E.x + ny * E.y, nx * N.x + ny * N.y) * 180 / Math.PI; if (t < 0) t += 360;
  return TP_RUMOS[Math.round(t / 45) % 8];
}
function tpPessoasAr(id, A) {
  if (["dormitorio", "suite", "suiteMaster", "escritorio"].includes(id)) return 2;
  if (id === "salaTV") return 3;
  if (id === "living" || id === "areaLazer") return Math.max(4, Math.ceil(A / 5 - 1e-9));
  return Math.max(2, Math.ceil(A / 6 - 1e-9));
}
const tpEquipAr = (id) => (["salaTV", "living", "areaLazer"].includes(id) ? 200 : id === "escritorio" ? 108 : 0); // Tabela 13: TV 250 × 0,8; computador 135 × 0,8
const tpVidroEsq = (o) => { const e = tpEsq(o.tipo); return e.cat === "J" || (e.cat === "P" && e.familia === "PORTA_CORRER" && (o.mat || e.mat) !== "madeira"); };
// op: { norte, acima: "cobertura" | "interno" | "ar", pegada }
function tpCargaAr(amb, areas, paredes, op) {
  const o = op || {}, pts = amb.pts, A = tpAreaPoli(pts), id = tpComodoDoNome(amb.nome), R = TP_AR.R;
  let peg = o.pegada; if (!peg) { try { peg = tpPegadaConstruida(tpParedesDesenho(paredes)) || []; } catch (e) { peg = []; } }
  const naCasa = (q) => peg.some((P) => P && P.length >= 3 && tpDentroPoli(q, P));
  const outros = (areas || []).filter((b) => b !== amb && b.tipo === "ambiente" && b.pts && b.pts.length >= 3 && !b.aberto && tpAmbienteComAr(b));
  const comAr = (q) => outros.some((b) => tpDentroPoli(q, b.pts));
  const itens = [];
  const add = (tipo, rumo, area, W, lat) => { if (area > 0.005 && (W > 0 || lat > 0)) itens.push({ tipo, rumo, area, W, lat: lat || 0 }); };
  for (const w of paredes || []) {
    const L = tpLen(w); if (!(L > 0.05)) continue;
    const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, nx = -uy, ny = ux, d = (w.t || 0.14) / 2 + 0.12;
    const h = Math.min(w.h || 2.8, TP_AR.peDireitoMax), n = Math.max(4, Math.round(L / 0.1));
    const marca = [];
    for (let k = 0; k < n; k++) {
      const s = (k + 0.5) * L / n, m = { x: w.a.x + ux * s, y: w.a.y + uy * s };
      const p1 = { x: m.x + nx * d, y: m.y + ny * d }, p2 = { x: m.x - nx * d, y: m.y - ny * d };
      let fora = null, sg = 0;
      if (tpDentroPoli(p1, pts)) { fora = p2; sg = -1; } else if (tpDentroPoli(p2, pts)) { fora = p1; sg = 1; }
      marca.push(!fora ? null : !naCasa(fora) ? { c: "ext", sg } : comAr(fora) ? null : { c: "int", sg });
    }
    const conta = (c) => marca.filter((x) => x && x.c === c).length * L / n;
    const Lext = conta("ext"), Lint = conta("int");
    if (!(Lext > 0) && !(Lint > 0)) continue;
    const sgExt = marca.filter((x) => x && x.c === "ext").reduce((t, x) => t + x.sg, 0) >= 0 ? 1 : -1;
    const rumo = tpRumo(nx * sgExt, ny * sgExt, o.norte);
    let vaoExt = 0, vaoInt = 0, vidro = 0;
    for (const ab of w.ab || []) {
      const k = Math.min(n - 1, Math.max(0, Math.floor((ab.x / L) * n))), mk = marca[k]; if (!mk) continue;
      const Aab = (ab.larg || 0) * Math.min(ab.alt || 0, h);
      if (mk.c === "ext") { vaoExt += Aab; if (tpVidroEsq(ab)) vidro += Aab; } else vaoInt += Aab;
    }
    if (Lext > 0) {
      const opaca = Math.max(0, Lext * h - vaoExt);
      add("parede", rumo, opaca, opaca * TP_AR.cltd[rumo] / R.parede);
      if (vidro > 0) add("vidro", rumo, vidro, vidro * TP_AR.cltd.vidro / R.vidro + vidro * TP_AR.sc * TP_AR.shgf[rumo] * TP_AR.clf[rumo]);
    }
    if (Lint > 0) { const ai = Math.max(0, Lint * h - vaoInt); add("interna", null, ai, ai * TP_AR.dtInterno / R.interna); }
  }
  const acima = o.acima || "cobertura";
  if (acima === "cobertura") add("teto", null, A, A * TP_AR.cltd.H / R.cobertura);
  else if (acima === "interno") add("teto", null, A, A * TP_AR.dtInterno / R.laje);
  add("infiltracao", null, A, A * TP_AR.infil.sens, A * TP_AR.infil.lat);
  const pessoas = tpPessoasAr(id, A), equip = tpEquipAr(id);
  add("pessoas", null, pessoas, pessoas * TP_AR.pessoa.sens, pessoas * TP_AR.pessoa.lat);
  if (equip) add("equipamentos", null, 1, equip);
  const sens = itens.reduce((t, x) => t + x.W, 0), lat = itens.reduce((t, x) => t + x.lat, 0), W = sens + lat, btu = W * 3.412;
  const lista = TP_AR.aparelhos, maior = lista[lista.length - 1];
  const aparelho = btu > maior * 1.1 ? null : lista.reduce((m, c) => (Math.abs(c - btu) < Math.abs(m - btu) - 1e-9 || (Math.abs(Math.abs(c - btu) - Math.abs(m - btu)) < 1e-9 && c > m) ? c : m), lista[0]);
  return { id, A, itens, sens, lat, W, btu, aparelho, pessoas, equip, acima };
}

// ---- Ventilação e vidros dos APP (NBR 15575-4:2025, 11.2.5 a 11.2.7) ----
// APP: salas, dormitórios e escritório. Ventilação efetiva: só o que abre,
// sem perfis e vidros (janela de correr ~45% do vão, maxim-ar ~50%, fixo 0,
// porta de correr de vidro ~45%, vão livre 100%); portas internas não contam.
// Vidro pelo vão inteiro (a favor da segurança). Mínimo de ventilação pela zona
// bioclimática (Tabela 15); vidro ≤ 20% do piso até 20 m², ≤ 4 m² acima
// (Tabela 16); fachada sul em latitude abaixo de −15°, se for a única: 30% / 6 m².
const TP_APP = ["salaTV", "living", "salaJantar", "dormitorio", "suite", "suiteMaster", "escritorio"];
const TP_ZONAS_BIO = [{ id: "1-4", rotulo: "Zonas 1 a 4", pv: 7 }, { id: "5A6A", rotulo: "Zonas 5A e 6A", pv: 12 }, { id: "5B6B", rotulo: "Zonas 5B e 6B", pv: 8 }];
const TP_VENT_FATOR = { janela_correr: 0.45, maxim_ar: 0.5, fixo: 0, porta_correr: 0.45, vao: 1 };
// aberturas nas paredes externas do ambiente: [{ ab, area, rumo }]
function tpAberturasExternas(amb, paredes, norte, pegada) {
  const pts = amb.pts; let peg = pegada; if (!peg) { try { peg = tpPegadaConstruida(tpParedesDesenho(paredes)) || []; } catch (e) { peg = []; } }
  const naCasa = (q) => peg.some((P) => P && P.length >= 3 && tpDentroPoli(q, P)), out = [];
  for (const w of paredes || []) {
    const L = tpLen(w); if (!(L > 0.05) || !(w.ab || []).length) continue;
    const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, nx = -uy, ny = ux, d = (w.t || 0.14) / 2 + 0.12;
    for (const ab of w.ab) {
      const m = { x: w.a.x + ux * ab.x, y: w.a.y + uy * ab.x }, p1 = { x: m.x + nx * d, y: m.y + ny * d }, p2 = { x: m.x - nx * d, y: m.y - ny * d };
      let fora = null, sg = 0;
      if (tpDentroPoli(p1, pts)) { fora = p2; sg = -1; } else if (tpDentroPoli(p2, pts)) { fora = p1; sg = 1; }
      if (!fora || naCasa(fora)) continue;
      out.push({ ab, area: (ab.larg || 0) * (ab.alt || 0), rumo: norte == null ? null : tpRumo(nx * sg, ny * sg, norte) });
    }
  }
  return out;
}
function tpDesempenhoAPP(amb, paredes, op) {
  const o = op || {}, id = tpComodoDoNome(amb.nome);
  if (!TP_APP.includes(id) || !amb.pts || amb.pts.length < 3 || amb.aberto) return null;
  const Ap = tpAreaPoli(amb.pts), abs = tpAberturasExternas(amb, paredes, o.norte, o.pegada);
  const Av = abs.reduce((t, x) => t + x.area * (TP_VENT_FATOR[x.ab.tipo] != null ? (x.ab.tipo === "porta_correr" && tpVidroEsq(x.ab) === false ? 0 : TP_VENT_FATOR[x.ab.tipo]) : 0), 0);
  const vid = abs.filter((x) => tpVidroEsq(x.ab)), At = vid.reduce((t, x) => t + x.area, 0);
  const Pv = Ap > 0 ? 100 * Av / Ap : 0, Pt = Ap > 0 ? 100 * At / Ap : 0;
  const sulUnica = vid.length === 1 && vid[0].rumo === "S";
  const ptMax = sulUnica ? 30 : 20, atMax = sulUnica ? 6 : 4;
  const vidroOk = Ap <= 20 ? Pt <= ptMax + 1e-9 : At <= atMax + 1e-9;
  const z = TP_ZONAS_BIO.find((x) => x.id === o.zona), pvMin = z ? z.pv : null;
  return { id, Ap, Av, Pv, At, Pt, ptMax, atMax, sulUnica, vidroOk, pvMin, ventOk: pvMin == null ? null : Pv >= pvMin - 1e-9 };
}

// ---- Pé-direito mínimo (NBR 15575-1:2025, 16.1) ----
// 2,50 m; 2,30 m em hall, corredor, banheiro e despensa. Medido da laje que
// cobre o ambiente (cota de baixo) até o piso, descontado o contrapiso.
const TP_PD_MIN = 2.5, TP_PD_MIN_REDUZIDO = 2.3;
const TP_PD_REDUZIDO = ["hallEntrada", "wc", "wcSuite", "wcSuiteMaster", "lavabo", "lavaboLazer", "deposito"];
function tpPeDireito(amb, areas) {
  if (!amb || amb.tipo !== "ambiente" || !amb.pts || amb.pts.length < 3 || amb.aberto) return null;
  const c = amb.ponto || { x: amb.pts.reduce((t, q) => t + q.x, 0) / amb.pts.length, y: amb.pts.reduce((t, q) => t + q.y, 0) / amb.pts.length };
  const lajes = (areas || []).filter((a) => a.tipo === "laje" && a.pts && a.pts.length >= 3 && Number.isFinite(+a.cota) && +a.cota > 0 && tpDentroPoli(c, a.pts));
  if (!lajes.length) return null; // sem laje em cima (telhado direto): fica para o forro
  const teto = Math.min(...lajes.map((a) => +a.cota)), cp = amb.semContrapiso ? 0 : amb.cpEsp > 0 ? amb.cpEsp : TP_CP_AMB_ESP;
  const id = tpComodoDoNome(amb.nome), min = TP_PD_REDUZIDO.includes(id) ? TP_PD_MIN_REDUZIDO : TP_PD_MIN;
  const pd = Math.round((teto - cp) * 1000) / 1000;
  return { pd, min, ok: pd >= min - 0.005 };
}

// ---- Escada ----
// Paramétrica: pé do 1º degrau no ponto (x, y), subindo na direção ang;
// largura, desnível (altura) e forma (reta, L, U, caracol). Degraus pela
// fórmula de Blondel: espelho ~17,5 cm (altura / nº inteiro), piso = 63 − 2e
// (entre 25 e 32 cm). L e U têm patamar no meio; giro 1 = vira à direita.
const TP_ESCADA_FORMAS = [{ id: "reta", rotulo: "Reta" }, { id: "L", rotulo: "Em L" }, { id: "Lleque", rotulo: "L em leque" }, { id: "U", rotulo: "Em U" }, { id: "caracol", rotulo: "Caracol" }];
// NBR 9050:2020, 6.8.2: espelho 16–18 cm, piso 28–32 cm e 63 ≤ p + 2e ≤ 65 cm
// (na casa, fora de rota acessível, é a referência de conforto). Escada curva
// (6.8.6): piso e espelho medidos a 0,55 m da borda interna.
// NBR 9077:2025, 9.5.9.1 (escada de área privativa, menos de 20 pessoas):
// largura mínima 0,80 m; leque ou espiral só até 3,70 m de altura; corrimão
// em pelo menos um lado (nos dois a partir de 1,20 m de largura).
const TP_ESC = { espMin: 0.16, espMax: 0.18, pisoMin: 0.28, pisoMax: 0.32, blondelMin: 0.63, blondelMax: 0.65, linhaCurva: 0.55,
  largMin: 0.80, largDoisCorrimaos: 1.20, alturaLequeMax: 3.70 };
function tpAvisosEscada(g, e) {
  const av = [], tol = 0.0005, bl = g.piso + 2 * g.esp;
  if (g.esp > TP_ESC.espMax + tol) av.push(`Espelho de ${tpFmt(g.esp * 100, 1)} cm: alto (máx. 18 cm).`);
  if (g.esp < TP_ESC.espMin - tol) av.push(`Espelho de ${tpFmt(g.esp * 100, 1)} cm: baixo (mín. 16 cm).`);
  if (g.piso < TP_ESC.pisoMin - tol) av.push(`Piso de ${tpFmt(g.piso * 100, 1)} cm: curto (mín. 28 cm).`);
  if (bl < TP_ESC.blondelMin - tol || bl > TP_ESC.blondelMax + tol) av.push(`Piso + 2 espelhos = ${tpFmt(bl * 100, 1)} cm: fora de 63 a 65 cm (NBR 9050).`);
  const L = +e.largura || 0.9, H = +e.altura || 2.9, corr = e.corrimao || "ambos";
  if (L < TP_ESC.largMin - tol) av.push("Largura abaixo de 0,80 m (NBR 9077).");
  if ((g.forma === "caracol" || g.forma === "Lleque") && H > TP_ESC.alturaLequeMax + tol) av.push(`Escada ${g.forma === "caracol" ? "caracol" : "em leque"} vencendo ${tpFmt(H)} m: a NBR 9077 só aceita até 3,70 m — use lances retos com patamar.`);
  if (corr === "nenhum") av.push("Sem corrimão: a NBR 9077 pede corrimão em pelo menos um lado.");
  else if (corr !== "ambos" && L >= TP_ESC.largDoisCorrimaos - tol) av.push("Com 1,20 m ou mais de largura, a NBR 9077 pede corrimão dos dois lados.");
  return av;
}
function tpEscadaGeo(e) {
  const H = Math.max(0.3, +e.altura || 2.9), L = Math.max(0.6, +e.largura || 0.9), n0 = Math.max(2, Math.round(H / 0.175));
  // nº de espelhos mais perto de 17,5 cm que caiba em 16–18 cm (NBR 9050, 6.8.2)
  const n = H / n0 > TP_ESC.espMax ? Math.ceil(H / TP_ESC.espMax - 1e-9) : H / n0 < TP_ESC.espMin && n0 > 2 ? Math.max(2, Math.floor(H / TP_ESC.espMin + 1e-9)) : n0, esp = H / n;
  const piso = Math.max(TP_ESC.pisoMin, Math.min(TP_ESC.pisoMax, 0.63 - 2 * esp)), T = n - 1; // pisos (o último espelho chega no pavimento de cima)
  const ang = +e.ang || 0, u = { x: Math.cos(ang), y: Math.sin(ang) }, g = (e.giro || 1) >= 0 ? 1 : -1, v = { x: -u.y * g, y: u.x * g };
  const P = (s, t) => ({ x: e.x + u.x * s + v.x * t, y: e.y + u.y * s + v.y * t });
  const degraus = [], patamares = [], caminho = [];
  const ret = (s0, s1, t0, t1) => [P(s0, t0), P(s1, t0), P(s1, t1), P(s0, t1)];
  const forma = e.forma || "reta";
  if (forma === "caracol") {
    // centro em (x, y); raio = largura + 10 cm de pilar; piso medido a 0,55 m da
    // borda interna (NBR 9050, 6.8.6)
    const R = L + 0.1, rc = 0.1, rL = Math.min(rc + TP_ESC.linhaCurva, R - 0.05), dth = piso / rL, th0 = ang;
    for (let k = 0; k < T; k++) {
      const a0 = th0 + g * dth * k, a1 = th0 + g * dth * (k + 1), pts = [];
      const N = 6; for (let j = 0; j <= N; j++) { const a = a0 + (a1 - a0) * j / N; pts.push({ x: e.x + Math.cos(a) * R, y: e.y + Math.sin(a) * R }); }
      for (let j = N; j >= 0; j--) { const a = a0 + (a1 - a0) * j / N; pts.push({ x: e.x + Math.cos(a) * rc, y: e.y + Math.sin(a) * rc }); }
      degraus.push({ pts, z: (k + 1) * esp });
      const am = (a0 + a1) / 2; caminho.push({ x: e.x + Math.cos(am) * R * 0.6, y: e.y + Math.sin(am) * R * 0.6 });
    }
    const voltas = Math.abs(dth * T) / (2 * Math.PI);
    return { n, esp, piso, T, forma, degraus, patamares, caminho, centro: { x: e.x, y: e.y }, R, voltas, comp: R * 2, larg: R * 2,
      contorno: Array.from({ length: 24 }, (_, j) => ({ x: e.x + Math.cos(j / 24 * 2 * Math.PI) * R, y: e.y + Math.sin(j / 24 * 2 * Math.PI) * R })) };
  }
  if (forma === "reta") {
    for (let k = 0; k < T; k++) { degraus.push({ pts: ret(k * piso, (k + 1) * piso, -L / 2, L / 2), z: (k + 1) * esp }); caminho.push(P((k + 0.5) * piso, 0)); }
    const oR = 0.05;
    return { n, esp, piso, T, forma, degraus, patamares, caminho, comp: T * piso, larg: L, contorno: ret(0, T * piso, -L / 2, L / 2),
      bordas: { pos: [P(0, L / 2 - oR), P(T * piso, L / 2 - oR)], neg: [P(0, -L / 2 + oR), P(T * piso, -L / 2 + oR)] } };
  }
  // L e U: 1º lance, patamar (um nível), 2º lance
  const a = Math.ceil((T - 1) / 2), b = Math.max(0, T - 1 - a), sA = a * piso;
  for (let k = 0; k < a; k++) { degraus.push({ pts: ret(k * piso, (k + 1) * piso, -L / 2, L / 2), z: (k + 1) * esp }); caminho.push(P((k + 0.5) * piso, 0)); }
  const zP = (a + 1) * esp;
  if (forma === "Lleque") {
    // patamar trocado por 3 degraus em leque girando no canto de dentro
    const a2 = Math.max(1, Math.ceil((T - 3) / 2)), b2 = Math.max(0, T - 3 - a2), sB = a2 * piso;
    degraus.length = 0; caminho.length = 0;
    for (let k = 0; k < a2; k++) { degraus.push({ pts: ret(k * piso, (k + 1) * piso, -L / 2, L / 2), z: (k + 1) * esp }); caminho.push(P((k + 0.5) * piso, 0)); }
    const C = P(sB, L / 2), A = P(sB, -L / 2), B = P(sB + L, -L / 2), D = P(sB + L, L / 2), M1 = P(sB + L * 0.62, -L / 2), M2 = P(sB + L, -L / 2 + L * 0.38);
    const z0 = a2 * esp;
    degraus.push({ pts: [C, A, M1], z: z0 + esp }, { pts: [C, M1, B, M2], z: z0 + 2 * esp }, { pts: [C, M2, D], z: z0 + 3 * esp });
    caminho.push(P(sB + L * 0.3, -L * 0.15), P(sB + L * 0.62, -L * 0.1), P(sB + L * 0.68, L * 0.3));
    for (let k = 0; k < b2; k++) { degraus.push({ pts: ret(sB, sB + L, L / 2 + k * piso, L / 2 + (k + 1) * piso), z: z0 + 3 * esp + (k + 1) * esp }); caminho.push(P(sB + L / 2, L / 2 + (k + 0.5) * piso)); }
    const oQ = 0.05, fim2 = L / 2 + b2 * piso;
    return { n, esp, piso, T, forma, degraus, patamares, caminho, comp: sB + L, larg: L + b2 * piso,
      contorno: [P(0, -L / 2), P(sB + L, -L / 2), P(sB + L, L / 2 + b2 * piso), P(sB, L / 2 + b2 * piso), P(sB, L / 2), P(0, L / 2)],
      bordas: { neg: [P(0, -L / 2 + oQ), P(sB + L - oQ, -L / 2 + oQ), P(sB + L - oQ, fim2)], pos: [P(0, L / 2 - oQ), P(sB + oQ, L / 2 - oQ), P(sB + oQ, fim2)] } };
  }
  if (forma === "L") {
    patamares.push({ pts: ret(sA, sA + L, -L / 2, L / 2), z: zP }); caminho.push(P(sA + L / 2, 0));
    for (let k = 0; k < b; k++) { degraus.push({ pts: ret(sA, sA + L, L / 2 + k * piso, L / 2 + (k + 1) * piso), z: zP + (k + 1) * esp }); caminho.push(P(sA + L / 2, L / 2 + (k + 0.5) * piso)); }
    const oQ = 0.05, fim2 = L / 2 + b * piso;
    return { n, esp, piso, T, forma, degraus, patamares, caminho, comp: sA + L, larg: L + b * piso,
      contorno: [P(0, -L / 2), P(sA + L, -L / 2), P(sA + L, L / 2 + b * piso), P(sA, L / 2 + b * piso), P(sA, L / 2), P(0, L / 2)],
      bordas: { neg: [P(0, -L / 2 + oQ), P(sA + L - oQ, -L / 2 + oQ), P(sA + L - oQ, fim2)], pos: [P(0, L / 2 - oQ), P(sA + oQ, L / 2 - oQ), P(sA + oQ, fim2)] } };
  }
  // U: patamar atravessa os dois lances (vão de 10 cm entre eles); 2º lance volta
  const gap = 0.1, t2 = L + gap; // eixo do 2º lance
  patamares.push({ pts: ret(sA, sA + L, -L / 2, L / 2 + t2), z: zP }); caminho.push(P(sA + L / 2, 0), P(sA + L / 2, t2));
  for (let k = 0; k < b; k++) { degraus.push({ pts: ret(sA - (k + 1) * piso, sA - k * piso, t2 - L / 2, t2 + L / 2), z: zP + (k + 1) * esp }); caminho.push(P(sA - (k + 0.5) * piso, t2)); }
  const s2 = sA - b * piso;
  const oU = 0.05;
  return { n, esp, piso, T, forma, degraus, patamares, caminho, comp: Math.max(sA, sA - s2) + L, larg: 2 * L + gap,
    contorno: [P(Math.min(0, s2), -L / 2), P(sA + L, -L / 2), P(sA + L, t2 + L / 2), P(Math.min(0, s2), t2 + L / 2)],
    bordas: { neg: [P(0, -L / 2 + oU), P(sA + L - oU, -L / 2 + oU), P(sA + L - oU, t2 + L / 2 - oU), P(s2, t2 + L / 2 - oU)],
      pos: [P(0, L / 2 - oU), P(sA, L / 2 - oU), P(sA, t2 - L / 2 + oU), P(s2, t2 - L / 2 + oU)] } };
}
// Corrimão: linhas ao longo do percurso, a "lado" (±1 = direita/esquerda de
// quem sobe) e recuadas 5 cm da borda; altura sobe junto com os degraus
function tpCorrimaosEscada(e, g) {
  const L = Math.max(0.6, +e.largura || 0.9), H = Math.max(0.3, +e.altura || 2.9), gs = (e.giro || 1) >= 0 ? 1 : -1;
  let linhas = [];
  if (g.forma === "caracol") {
    // por fora, acompanhando os degraus
    if ((e.corrimao || "ambos") === "nenhum") return [];
    const Ro = g.R - 0.05; linhas = [g.caminho.map((q) => { const dx = q.x - g.centro.x, dy = q.y - g.centro.y, d = Math.hypot(dx, dy) || 1; return { x: g.centro.x + dx / d * Ro, y: g.centro.y + dy / d * Ro }; })];
  } else {
    // lado direito de quem sobe = lado +v quando vira à direita (giro 1)
    const dir = gs > 0 ? g.bordas.pos : g.bordas.neg, esq = gs > 0 ? g.bordas.neg : g.bordas.pos;
    linhas = { ambos: [dir, esq], dir: [dir], esq: [esq], nenhum: [] }[e.corrimao || "ambos"] || [dir, esq];
  }
  // altura: sobe junto com os degraus, do primeiro espelho até o pavimento de cima
  return linhas.map((r) => {
    const comp = [0]; for (let k = 1; k < r.length; k++) comp.push(comp[k - 1] + Math.hypot(r[k].x - r[k - 1].x, r[k].y - r[k - 1].y));
    const tot = comp[comp.length - 1] || 1;
    return r.map((q, k) => ({ x: q.x, y: q.y, z: g.esp + (H - g.esp) * comp[k] / tot }));
  });
}
// Quantitativo da escada de concreto armado (moldada no lugar): laje inclinada
// de 12 cm por baixo dos degraus, degraus maciços (meio espelho × piso),
// patamares com 12 cm; fôrma = fundo inclinado + espelhos + laterais; aço por
// taxa de 80 kg/m³. Revestimento = pisos + espelhos. Caracol: estrutura
// metálica/pré-moldada — não entra concreto, só revestimento e corrimão.
const TP_ESCADA_LAJE = 0.12, TP_ESCADA_ACO_KGM3 = 80;
function tpQuantEscada(e) {
  const g = tpEscadaGeo(e), r2 = (x) => Math.round(x * 100) / 100, r3 = (x) => Math.round(x * 1000) / 1000;
  const L = Math.max(0.6, +e.largura || 0.9);
  const areaPisos = g.degraus.reduce((t, d) => t + tpAreaPoli(d.pts), 0), areaPat = g.patamares.reduce((t, d) => t + tpAreaPoli(d.pts), 0);
  const fatInc = Math.hypot(g.piso, g.esp) / (g.piso || 1);
  const espelhos = g.n * L * g.esp;
  const corr = tpCorrimaosEscada(e, g).reduce((t, r) => { let c = 0; for (let k = 1; k < r.length; k++) c += Math.hypot(r[k].x - r[k - 1].x, r[k].y - r[k - 1].y, r[k].z - r[k - 1].z); return t + c; }, 0);
  if (g.forma === "caracol") return { forma: g.forma, degraus: g.n, concreto: 0, formaM2: 0, aco: 0, revestimento: r2(areaPisos + areaPat + espelhos), corrimao: r2(corr) };
  const concreto = areaPisos * fatInc * TP_ESCADA_LAJE + areaPisos * g.esp / 2 + areaPat * TP_ESCADA_LAJE;
  const compInc = (g.comp || 0) * fatInc;
  const forma = areaPisos * fatInc + areaPat + espelhos + 2 * compInc * (TP_ESCADA_LAJE + g.esp / 2);
  return { forma: g.forma, degraus: g.n, concreto: r3(concreto), formaM2: r2(forma), aco: Math.round(concreto * TP_ESCADA_ACO_KGM3), revestimento: r2(areaPisos + areaPat + espelhos), corrimao: r2(corr), fundo: r2(areaPisos * fatInc + areaPat) };
}
// Trechos (s0, s1) em que a linha (ponto a, direção u, normal n) atravessa o
// polígono — usado no corte para laje, piso, degraus e ambientes
function tpIntervalosLinha(pts, a, u, n) {
  if (!pts || pts.length < 3) return [];
  const xs = [];
  for (let k = 0; k < pts.length; k++) {
    const p = pts[k], q = pts[(k + 1) % pts.length];
    const dp = (p.x - a.x) * n.x + (p.y - a.y) * n.y, dq = (q.x - a.x) * n.x + (q.y - a.y) * n.y;
    if ((dp <= 0) !== (dq <= 0)) { const t = dp / (dp - dq); xs.push((p.x + (q.x - p.x) * t - a.x) * u.x + (p.y + (q.y - p.y) * t - a.y) * u.y); }
  }
  xs.sort((x, y) => x - y);
  const out = []; for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k + 1] - xs[k] > 1e-4) out.push([xs[k], xs[k + 1]]);
  return out;
}
// Apoio do telhado num pavimento qualquer (mesma regra do 3D): topo da laje
// ou das paredes que ficam embaixo dele, ou o nível digitado
// telhados que se tocam (L com rincão, telhado de 4 águas que o IFC trouxe em
// pedaços): mesma telha, mesma estrutura e mesmo apoio → uma geometria só
function tpEncostam(A, B) {
  for (let i = 0; i < A.length; i++) { const a = A[i], b = A[(i + 1) % A.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.3) continue;
    for (let j = 0; j < B.length; j++) { const c = B[j], d = B[(j + 1) % B.length], ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
      if (Math.abs((c.x - a.x) * -uy + (c.y - a.y) * ux) > 0.05 || Math.abs((d.x - a.x) * -uy + (d.y - a.y) * ux) > 0.05) continue;
      const s0 = (c.x - a.x) * ux + (c.y - a.y) * uy, s1 = (d.x - a.x) * ux + (d.y - a.y) * uy;
      if (Math.min(L, Math.max(s0, s1)) - Math.max(0, Math.min(s0, s1)) > 0.3) return true; } }
  // pedaços que se sobrepõem em planta (águas do IFC que entram uma na outra) também contam
  const dentro = (P, Q) => P.some((p, i) => { const q = P[(i + 1) % P.length], m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; return tpDentroPoli(m, Q) && !Q.some((r, k) => { const s = Q[(k + 1) % Q.length], ex = s.x - r.x, ey = s.y - r.y, l = Math.hypot(ex, ey) || 1; return Math.abs((m.x - r.x) * -ey / l + (m.y - r.y) * ex / l) < 0.05; }); });
  return dentro(A, B) || dentro(B, A);
}
function tpJuntarGeosTelhado(gs) {
  if (gs.length === 1) return gs[0];
  const lados = [], facetas = [];
  for (const g of gs) { const off = lados.length; lados.push(...g.lados); facetas.push(...g.facetas.map((f) => ({ ...f, k: f.k >= 0 ? f.k + off : f.k }))); }
  const z = (p) => { const g = gs.find((x) => tpDentroPoli(p, x.contorno)) || gs.reduce((m, x) => { const c = tpCentro(x.contorno), d = Math.hypot(c.x - p.x, c.y - p.y); return !m || d < m.d ? { g: x, d } : m; }, null).g; return g.z(p); };
  return { lados, facetas, partes: gs, contornos: gs.map((g) => g.contorno), z, convexo: true, cota: gs[0].cota, cumeeira: Math.max(...gs.map((g) => g.cumeeira)), areaProjecao: gs.reduce((s, g) => s + g.areaProjecao, 0) };
}
function tpApoioTelhado(a, paredes, areas, padrao) {
  if (a.cotaManual) return a.cota || 0;
  const pts = a.pts || []; let topo = 0, achou = false;
  for (const l of areas || []) { if (l.tipo !== "laje" || !l.pts || l.pts.length < 3) continue; if (tpDentroPoli(tpCentro(l.pts), pts)) { topo = Math.max(topo, (l.cota || 0) + (l.esp || 0)); achou = true; } }
  for (const w of paredes || []) if (tpDentroPoli({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, pts)) { topo = Math.max(topo, w.h || 0); achou = true; }
  return achou ? Math.round(topo * 1000) / 1000 : (a.cota != null ? a.cota : padrao);
}
// Corte: "A" vira "AA" no título (convenção de prancha); nome longo fica como está
const tpNomeCorte = (c) => { const n = String(c.nome || "A").trim() || "A"; return n.length === 1 ? n + n : n; };
const tpProximaLetraCorte = (cs) => { for (const l of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") if (!cs.some((c) => c.nome === l)) return l; return String(cs.length + 1); };
const tpNovoIdAmb = () => "amb" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const tpFolhas = (o) => (o.folhas != null && !tpGiro(o.tipo) ? o.folhas : tpEsq(o.tipo).folhas);
const tpGiro = (tipo) => tipo === "porta_giro" || tipo === "porta_giro2";
function tpDistSeg(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
// Onde termina o "vão útil" da parede em cada ponta: se outra parede chega
// ali (canto ou T), a face dela; ponta solta, o próprio eixo.
function tpFacesPonta(paredes, i) {
  const w = paredes[i]; let fa = 0, fb = 0;
  paredes.forEach((v, j) => {
    if (j === i || !tpLen(v)) return;
    if (tpDistSeg(w.a, v.a, v.b) < 1e-3) fa = Math.max(fa, (v.t || 0) / 2);
    if (tpDistSeg(w.b, v.a, v.b) < 1e-3) fb = Math.max(fb, (v.t || 0) / 2);
  });
  return { fa, fb };
}
// Faixas da parede ocupadas por outras paredes que encostam nela ou a cruzam
// (cantos, "T" e cruzamentos), em metros ao longo do eixo a partir da ponta
// "a". A faixa é a espessura da outra parede medida no sentido desta.
function tpFaixasParede(paredes, i) {
  const w = paredes[i], L = tpLen(w); if (!L) return [];
  const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, hw = (w.t || 0) / 2, out = [];
  paredes.forEach((v, j) => {
    const Lv = tpLen(v); if (j === i || !Lv) return;
    const vx = (v.b.x - v.a.x) / Lv, vy = (v.b.y - v.a.y) / Lv, den = ux * vy - uy * vx, sen = Math.abs(den);
    if (sen < 0.2) return; // paralela: não corta esta parede
    const t = ((v.a.x - w.a.x) * vy - (v.a.y - w.a.y) * vx) / den;  // onde o eixo dela cruza o desta
    const tv = ((v.a.x - w.a.x) * uy - (v.a.y - w.a.y) * ux) / den; // e em que ponto dela
    const folgaV = hw / sen + 0.02, meia = (v.t || 0) / 2 / sen;
    if (tv < -folgaV || tv > Lv + folgaV || t < -meia - 0.02 || t > L + meia + 0.02) return;
    out.push([t - meia, t + meia]);
  });
  return out.sort((p, q) => p[0] - q[0]);
}
// Paredes mais próximas de um trecho [s0, s1] da parede: a face da parede
// vizinha antes e depois (sem vizinha, a ponta da própria parede)
function tpVizinhos(paredes, i, s0, s1) {
  const L = tpLen(paredes[i]); let antes = 0, depois = L;
  for (const [f0, f1] of tpFaixasParede(paredes, i)) {
    if (f1 <= s0 + 1e-6 && f1 > antes) antes = f1;
    if (f0 >= s1 - 1e-6 && f0 < depois) depois = f0;
  }
  return { antes, depois };
}
// Esquadrias que cabem na parede (se a parede encolheu, a que sobrou fica de fora do desenho)
// (5 mm de folga: o IFC arredonda posição e largura ao milímetro e o vão podia passar 0,5 mm da ponta e sumir)
const tpAbsVisiveis = (w) => { const L = tpLen(w); return (w.ab || []).filter((o) => o.x - o.larg / 2 >= -0.005 && o.x + o.larg / 2 <= L + 0.005); };
// "parede" que é só o portão (portão entre pilares, do IFC ou desenhado): não é
// alvenaria nem muro — fica fora das paredes, do reboco e do muro de divisa
const tpSoPortao = (w) => !!(w && (w.soPortao || ((w.ab || []).some((o) => tpEsq(o.tipo).cat === "G") && tpAbsVisiveis(w).reduce((s, o) => s + (o.larg || 0), 0) >= 0.95 * tpLen(w))));
// Trechos cheios da parede ao longo do eixo (de −t/2 a L+t/2, como o canto quadrado), sem os vãos
function tpTrechosParede(w) {
  const L = tpLen(w), h = (w.t || 0) / 2;
  const vs = tpAbsVisiveis(w).map((o) => [o.x - o.larg / 2, o.x + o.larg / 2]).sort((p, q) => p[0] - q[0]);
  const out = []; let s = -h;
  for (const [e0, e1] of vs) { if (e0 > s + 1e-6) out.push([s, e0]); s = Math.max(s, e1); }
  if (L + h > s + 1e-6) out.push([s, L + h]);
  return out;
}
// Motivo de não caber (ou null): passa da ponta, encosta em outra, mais alta que a parede
function tpValidarAbertura(paredes, i, ab, ignorarId) {
  const w = paredes[i]; if (!w) return "Parede não encontrada";
  const L = tpLen(w), { fa, fb } = tpFacesPonta(paredes, i);
  if (ab.larg > L - fa - fb + 1e-6) return "A parede é curta para essa largura";
  if (ab.x - ab.larg / 2 < fa - 1e-6 || ab.x + ab.larg / 2 > L - fb + 1e-6) return "Passa da ponta da parede";
  for (const [f0, f1] of tpFaixasParede(paredes, i)) if (f1 > ab.x - ab.larg / 2 + 1e-6 && f0 < ab.x + ab.larg / 2 - 1e-6) return "Fica em cima de outra parede";
  for (const o of (w.ab || [])) if (o.id !== ignorarId && Math.abs(o.x - ab.x) < (o.larg + ab.larg) / 2 - 1e-6) return "Encosta em outra abertura";
  if ((ab.peit || 0) + ab.alt > (w.h || 0) + 1e-6) return "Mais alta que a parede";
  return null;
}
function tpAcharAbertura(paredes, id) {
  for (let i = 0; i < paredes.length; i++) { const ab = paredes[i].ab || []; for (let k = 0; k < ab.length; k++) if (ab[k].id === id) return { i, k, o: ab[k], w: paredes[i] }; }
  return null;
}
// Muda a ponta de uma parede mantendo portas/janelas no mesmo lugar da
// planta (a posição delas é medida a partir da ponta "a")
function tpComPonta(w, fim, p) {
  const nw = { ...w, [fim]: { x: p.x, y: p.y } };
  if (fim !== "a" || !(w.ab || []).length) return nw;
  const L0 = tpLen(w) || 1, L1 = tpLen(nw) || 1, u0 = { x: (w.b.x - w.a.x) / L0, y: (w.b.y - w.a.y) / L0 }, u1 = { x: (nw.b.x - nw.a.x) / L1, y: (nw.b.y - nw.a.y) / L1 };
  return { ...nw, ab: w.ab.map((o) => { const c = { x: w.a.x + u0.x * o.x, y: w.a.y + u0.y * o.x }; return { ...o, x: Math.round(((c.x - nw.a.x) * u1.x + (c.y - nw.a.y) * u1.y) * 1000) / 1000 }; }) };
}
// Paredes ligadas (como no Revit): quando paredes se movem, a ponta de outra
// parede que encostava nelas (canto ou T) vai junto, e essa outra parede
// estica ou encurta sozinha. origPs = antes; movidas = índices que andaram
// (dx, dy). Devolve o novo vetor de paredes e os índices que seguiram.
function tpSeguirLigadas(origPs, novasPs, movidas, dx, dy) {
  if (!movidas.size || (!dx && !dy)) return { ps: novasPs, seguiram: [] };
  const r3 = (x) => Math.round(x * 1000) / 1000, seguiram = [];
  const ps = novasPs.map((w, j) => {
    if (movidas.has(j)) return w;
    let nw = w;
    for (const fim of ["a", "b"]) {
      const q = origPs[j][fim];
      // encostada no eixo ou dentro da espessura da parede que andou (canto pela face)
      for (const i of movidas) { const m = origPs[i]; if (tpLen(m) && tpDistSeg(q, m.a, m.b) < Math.max(2e-3, (m.t || 0) / 2 + 0.01)) { nw = tpComPonta(nw, fim, { x: r3(q.x + dx), y: r3(q.y + dy) }); break; } }
    }
    if (nw !== w) seguiram.push(j);
    return nw;
  });
  return { ps, seguiram };
}
// Cotas temporárias de uma parede selecionada (como no Revit). Tudo no
// sistema da parede: s ao longo do eixo (0 = ponta a, L = ponta b) e n na
// normal (esquerda do sentido a→b).
//  - comp: comprimento da parede;
//  - vao: de uma ponta solta até a face da próxima parede que cruza o eixo;
//  - perp: vão livre (face a face) até a parede paralela mais próxima de cada lado.
// presa.a / presa.b = a ponta encosta (canto ou T) em outra parede.
function tpCotasParede(paredes, i) {
  const w = paredes[i]; if (!w) return null;
  const L = tpLen(w); if (L < 1e-6) return null;
  const u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, nr = { x: -u.y, y: u.x }, t = w.t || 0;
  const S = (q) => (q.x - w.a.x) * u.x + (q.y - w.a.y) * u.y, N = (q) => (q.x - w.a.x) * nr.x + (q.y - w.a.y) * nr.y;
  const presa = { a: false, b: false }, vaos = { a: null, b: null }, perp = { "1": null, "-1": null };
  paredes.forEach((o, j) => {
    if (j === i) return;
    const Lj = tpLen(o); if (Lj < 1e-6) return;
    const uj = { x: (o.b.x - o.a.x) / Lj, y: (o.b.y - o.a.y) / Lj }, tj = o.t || 0;
    const cr = u.x * uj.y - u.y * uj.x;
    if (Math.abs(cr) < 0.02) {
      // paralela: vão livre se as duas se enxergam (trechos sobrepostos no eixo)
      const sa = S(o.a), sb = S(o.b), lo = Math.max(0, Math.min(sa, sb)), hi = Math.min(L, Math.max(sa, sb));
      const dn = (N(o.a) + N(o.b)) / 2;
      if (Math.abs(dn) < (t + tj) / 2 - 0.001) {
        // na mesma linha (parede que continua depois de um vão): vão até a ponta dela
        for (const [fim, e] of [["b", Math.min(sa, sb) - L], ["a", -Math.max(sa, sb)]]) {
          if (Math.abs(e) <= 0.005) presa[fim] = true;
          else if (e > 0 && (!vaos[fim] || e < vaos[fim].d)) vaos[fim] = { tipo: "vao", fim, j, d: e, eixo: e };
        }
        return;
      }
      if (hi - lo < 0.05) return;
      const gap = Math.abs(dn) - t / 2 - tj / 2;
      if (gap < 0.005) return;
      const lado = dn > 0 ? "1" : "-1";
      if (!perp[lado] || gap < perp[lado].d) perp[lado] = { tipo: "perp", lado: +lado, j, d: gap, s: (lo + hi) / 2, n0: +lado * t / 2, n1: dn - +lado * tj / 2 };
      return;
    }
    // cruza o eixo: onde o eixo desta parede encontra o eixo da outra
    const sEnc = ((o.a.x - w.a.x) * uj.y - (o.a.y - w.a.y) * uj.x) / cr;
    const r = ((o.a.x - w.a.x) * u.y - (o.a.y - w.a.y) * u.x) / cr;
    const folga = tj / 2 + t / 2 / Math.abs(cr) + 0.01; // a outra precisa chegar até a faixa desta parede
    if (r < -folga || r > Lj + folga) return;
    const meia = tj / 2 / Math.abs(cr);
    for (const [fim, e] of [["b", sEnc - L], ["a", -sEnc]]) {
      if (Math.abs(e) <= meia + 0.005) { presa[fim] = true; continue; }
      if (e > 0 && (!vaos[fim] || e - meia < vaos[fim].d)) vaos[fim] = { tipo: "vao", fim, j, d: e - meia, eixo: e };
    }
  });
  const out = [{ tipo: "comp", d: L }];
  for (const fim of ["a", "b"]) if (!presa[fim] && vaos[fim]) out.push(vaos[fim]);
  for (const k of ["1", "-1"]) if (perp[k]) out.push(perp[k]);
  return { L, u, nr, t, presa, cotas: out };
}
// Quadro de esquadrias: mesmo tipo + material + medidas = mesmo código (P1,
// J1, V1...), na ordem em que aparecem. É o que vai para a etiqueta da planta.
function tpQuadroEsquadrias(paredes) {
  const r2 = (x) => Math.round((x || 0) * 100) / 100;
  const grupos = [], mapa = new Map(), codigoDe = new Map(), cont = { P: 0, J: 0, V: 0, G: 0 };
  paredes.forEach((w) => [...tpAbsVisiveis(w)].sort((a, b) => a.x - b.x).forEach((o) => {
    const t = tpEsq(o.tipo), mat = t.mat ? (o.mat || t.mat) : null, pt = t.cat === "G";
    const k = [t.id, mat, r2(o.larg), r2(o.alt), r2(o.peit), tpFolhas(o), pt ? o.modelo || "barras" : "", pt && o.motor ? 1 : 0, pt && (o.modelo || "barras") === "barras" ? `${tpPortaoParams(o).perfil}/${tpPortaoParams(o).vaoBarras}` : ""].join("|");
    let g = mapa.get(k);
    const pre = pt ? (t.portao === "GRADE" ? "GR" : "PT") : t.cat;
    if (!g) { cont[pre] = (cont[pre] || 0) + 1; g = { codigo: pre + cont[pre], tipo: t.id, rot: t.rotulo, mat, larg: o.larg, alt: o.alt, peit: o.peit || 0, qtd: 0, ids: [], familia: t.familia, folhas: tpFolhas(o),
      ...(pt ? { portao: t.portao, modelo: o.modelo || "barras", motor: !!o.motor, perfil: tpPortaoParams(o).perfil, vaoBarras: tpPortaoParams(o).vaoBarras } : {}) }; mapa.set(k, g); grupos.push(g); }
    g.qtd++; g.ids.push(o.id); codigoDe.set(o.id, g.codigo);
  }));
  return { grupos, codigoDe };
}
const tpAreaAberturas = (paredes) => paredes.reduce((s, w) => s + tpAbsVisiveis(w).reduce((t, o) => t + o.larg * Math.max(0, Math.min(o.alt, (w.h || 0) - (o.peit || 0))), 0), 0);

const TP_MODOS_TRACO = [
  { id: "linha", rotulo: "Linha", dica: "Linha: ponto a ponto" },
  { id: "retangulo", rotulo: "Retângulo", dica: "Retângulo: dois cantos opostos" },
  { id: "arco", rotulo: "Arco", dica: "Arco: início, fim e um ponto da curva" },
];

// ---------- fases (reforma e etapas do projeto) ----------
// Reforma: cada parede, porta/janela e área tem a sua fase — "existente" (o que
// já está lá) ou "nova" (o que se constrói) — e o existente pode ser marcado
// "demolir". A vista escolhida no menu Fases mostra só o que é daquela fase:
//   Existente e Demolição: o existente (na Demolição o que sai fica vermelho);
//   Construção e Final: o que fica de pé (na Construção o existente fica claro).
// O editor trabalha só no que aparece; o que a vista esconde fica guardado à
// parte (tpSepararFase) e volta ao trocar de fase e ao gravar (tpJuntarFase).
const TP_FASES_REFORMA = [
  { id: "existente", rotulo: "Existente", dica: "O que já está construído hoje" },
  { id: "demolicao", rotulo: "Demolição", dica: "Só o que sai (marque \"A demolir\" na fase Existente)" },
  { id: "construcao", rotulo: "Construção", dica: "Só o que se faz novo" },
  { id: "final", rotulo: "Final", dica: "Como fica depois da obra" },
];
const TP_ETAPAS_PROJETO = [
  { id: "estudo", rotulo: "Estudo preliminar" },
  { id: "legal", rotulo: "Projeto legal" },
  { id: "executivo", rotulo: "Executivo" },
];
const TP_SEM_OCULTOS = { paredes: [], areas: [], aberturas: [] };
function tpFaseEl(x) { return x && x.fase === "nova" ? "nova" : "existente"; }
// cada fase mostra só os elementos dela: Existente = o que existe hoje;
// Demolição = só o que sai; Construção = só o novo; Final = o que fica + o novo
function tpVisivelNaFase(x, vista) {
  if (!vista) return true;
  if (vista === "existente") return tpFaseEl(x) === "existente";
  if (vista === "demolicao") return tpFaseEl(x) === "existente" && !!x.demolir;
  if (vista === "construcao") return tpFaseEl(x) === "nova";
  return !(tpFaseEl(x) === "existente" && x.demolir);
}
// só a construção nova (paredes, portas/janelas, lajes, telhados e escadas novos):
// é o que entra no lançamento da estrutura de uma reforma
function tpSoConstrucaoNova(d) {
  const ps = (d && d.paredes) || [], ars = (d && d.areas) || [];
  return { paredes: ps.filter((w) => tpFaseEl(w) === "nova").map((w) => (w.ab && w.ab.some((o) => tpFaseEl(o) !== "nova") ? { ...w, ab: w.ab.filter((o) => tpFaseEl(o) === "nova") } : w)),
    areas: ars.filter((a) => a.tipo !== "cota" && tpFaseEl(a) === "nova") };
}
// parede que não é da fase mas leva uma porta/janela da fase (porta nova aberta
// numa parede que fica, janela que sai de uma parede que fica): aparece clara,
// só para a esquadria ter onde estar
function tpSoSuporteNaFase(w, vista) { return (vista === "demolicao" || vista === "construcao") && !!w && !tpVisivelNaFase(w, vista); }
// fase de quem nasce desenhado nesta vista
function tpFaseDaVista(vista) { return vista === "construcao" || vista === "final" ? "nova" : "existente"; }
function tpTemOcultos(oc) { return !!oc && (oc.paredes.length + oc.areas.length + oc.aberturas.length) > 0; }
function tpSepararFase(d, vista) {
  const ps = (d && d.paredes) || [], ars = (d && d.areas) || [];
  if (!vista) return { paredes: ps, areas: ars, ocultos: TP_SEM_OCULTOS };
  const oc = { paredes: [], areas: [], aberturas: [] }, paredes = [];
  for (const w of ps) {
    const ab = w.ab || [];
    // parede que sai leva junto as portas e janelas dela
    const fica = ab.filter((o) => tpVisivelNaFase(o, vista) || (vista === "demolicao" && w.demolir && tpFaseEl(o) === "existente"));
    if (!tpVisivelNaFase(w, vista) && !(tpSoSuporteNaFase(w, vista) && fica.length)) { oc.paredes.push(w); continue; }
    if (fica.length === ab.length) { paredes.push(w); continue; }
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
    // a porta/janela escondida guarda o ponto dela (volta para a parede que estiver ali)
    for (const o of ab) if (!tpVisivelNaFase(o, vista)) oc.aberturas.push({ o, P: { x: w.a.x + (w.b.x - w.a.x) / L * o.x, y: w.a.y + (w.b.y - w.a.y) / L * o.x } });
    paredes.push({ ...w, ab: fica });
  }
  // cota de ambiente acompanha o ambiente (sem ele, a cota seria apagada)
  const ambOc = new Set(ars.filter((a) => a.tipo === "ambiente" && a.id && !tpVisivelNaFase(a, vista)).map((a) => a.id));
  const areas = [];
  for (const a of ars) (a.tipo === "cota" && a.amb ? ambOc.has(a.amb) : !tpVisivelNaFase(a, vista)) ? oc.areas.push(a) : areas.push(a);
  if (!tpTemOcultos(oc)) return { paredes: ps, areas: ars, ocultos: TP_SEM_OCULTOS };
  return { paredes, areas, ocultos: oc };
}
function tpJuntarFase(d, oc) {
  const ps = (d && d.paredes) || [], ars = (d && d.areas) || [];
  if (!tpTemOcultos(oc)) return { paredes: ps, areas: ars };
  const paredes = [...ps, ...oc.paredes];
  for (const { o, P } of oc.aberturas) {
    let k = -1, dm = Infinity, sK = 0;
    paredes.forEach((w, i) => {
      const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y); if (L < 1e-6) return;
      const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, s = (P.x - w.a.x) * ux + (P.y - w.a.y) * uy;
      if (s < -1e-3 || s > L + 1e-3) return;
      const dd = Math.abs((P.x - w.a.x) * -uy + (P.y - w.a.y) * ux);
      if (dd < dm) { dm = dd; k = i; sK = s; }
    });
    if (k < 0 || dm > (paredes[k].t || 0.2) / 2 + 0.3) continue; // a parede dela saiu do desenho
    const w = paredes[k], L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), meia = Math.min(L / 2, (o.larg || 0) / 2);
    paredes[k] = { ...w, ab: [...(w.ab || []), { ...o, x: Math.round(Math.max(meia, Math.min(L - meia, sK)) * 1000) / 1000 }] };
  }
  return { paredes, areas: [...ars, ...oc.areas] };
}
// dá a fase a quem ainda não tem (mantém a mesma lista quando nada muda)
function tpMarcarFase(d, fase) {
  const ps = (d && d.paredes) || [], ars = (d && d.areas) || [];
  let mp = false, ma = false;
  const paredes = ps.map((w) => {
    let x = w.fase ? w : { ...w, fase };
    if (x.ab && x.ab.some((o) => !o.fase)) x = { ...x, ab: x.ab.map((o) => (o.fase ? o : { ...o, fase })) };
    if (x !== w) mp = true; return x;
  });
  const areas = ars.map((a) => (a.fase || a.tipo === "cota" ? a : (ma = true, { ...a, fase })));
  return { paredes: mp ? paredes : ps, areas: ma ? areas : ars };
}
// quanto se demole e quanto se constrói no desenho (todas as fases de um pavimento)
function tpQuantidadesDasFases(pavs) {
  const z = () => ({ paredes: 0, paredesM: 0, paredesM2: 0, portas: 0, janelas: 0, pisosM2: 0 });
  const r = { demolir: z(), construir: z() };
  const area = (pts) => { let A = 0; for (let i = 0; i < pts.length; i++) { const q = pts[i], s = pts[(i + 1) % pts.length]; A += q.x * s.y - s.x * q.y; } return Math.abs(A) / 2; };
  for (const d of pavs || []) {
    for (const w of d.paredes || []) {
      const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), vaos = (w.ab || []).reduce((s, o) => s + (o.larg || 0) * Math.max(0, Math.min(o.alt || 0, (w.h || 0) - (o.peit || 0))), 0);
      const alvo = tpFaseEl(w) === "nova" ? r.construir : w.demolir ? r.demolir : null;
      if (alvo) { alvo.paredes++; alvo.paredesM += L; alvo.paredesM2 += Math.max(0, L * (w.h || 0) - vaos); }
      for (const o of w.ab || []) {
        const ao = tpFaseEl(o) === "nova" ? r.construir : (o.demolir || w.demolir) ? r.demolir : null; if (!ao) continue;
        if (/^porta/.test(o.tipo || "")) ao.portas++; else if (o.tipo && o.tipo !== "vao") ao.janelas++;
      }
    }
    for (const a of d.areas || []) {
      if (a.tipo !== "contrapiso" || !a.pts || a.pts.length < 3) continue;
      const alvo = tpFaseEl(a) === "nova" ? r.construir : a.demolir ? r.demolir : null; if (alvo) alvo.pisosM2 += area(a.pts);
    }
  }
  const r2 = (x) => Math.round(x * 100) / 100;
  for (const k of ["demolir", "construir"]) for (const c of ["paredesM", "paredesM2", "pisosM2"]) r[k][c] = r2(r[k][c]);
  return r;
}

// Reforma no orçamento da obra: o que é novo vai para os blocos de sempre
// (como obra nova — é o que o orçamento descreve para reforma) e a Construção
// existente recebe do desenho o que se faz no que já existe: demolir paredes,
// retirar esquadrias e contrapiso, e esquadria nova instalada em parede existente.
function tpSoNova(d) {
  const paredes = ((d && d.paredes) || []).filter((w) => tpFaseEl(w) === "nova")
    .map((w) => (w.ab && w.ab.some((o) => tpFaseEl(o) !== "nova") ? { ...w, ab: w.ab.filter((o) => tpFaseEl(o) === "nova") } : w));
  const areas = ((d && d.areas) || []).filter((a) => a.fase && tpFaseEl(a) === "nova");
  return { ...d, paredes, areas };
}
function tpMatrizReforma(pavs) {
  const q = tpQuantidadesDasFases(pavs);
  let instalar = 0;
  for (const d of pavs || []) for (const w of d.paredes || []) if (tpFaseEl(w) === "existente" && !w.demolir) for (const o of w.ab || []) if (tpFaseEl(o) === "nova" && o.tipo && o.tipo !== "vao") instalar++;
  return {
    alvenaria: { remover: q.demolir.paredesM2, executar: 0 },
    esquadria: { remover: q.demolir.portas + q.demolir.janelas, executar: instalar },
    contrapiso: { remover: q.demolir.pisosM2, executar: 0 },
  };
}

// Memorial da reforma para o portal do prestador: o que se demole e o que se
// constrói, serviço por serviço, com o memorial de execução e a quantidade —
// tudo pelas fases do desenho (paredes, esquadrias, pisos, lajes, telhados).
// Linha: { servico, memorial, qtd, un }.
function tpMemorialReforma(pavs) {
  const r2 = (x) => Math.round(x * 100) / 100, cm = (m) => Math.round((m || 0) * 100), f = (x) => tpFmt(x);
  const area = (P) => { let A = 0; for (let i = 0; i < P.length; i++) { const q = P[i], s = P[(i + 1) % P.length]; A += q.x * s.y - s.x * q.y; } return Math.abs(A) / 2; };
  const dem = new Map(), con = new Map();
  const somar = (mapa, chave, base, qtd, extra) => { const x = mapa.get(chave) || { ...base, qtd: 0, n: 0, L: 0, hS: 0 }; x.qtd += qtd; x.n++; if (extra) { x.L += extra.L || 0; x.hS += (extra.h || 0) * (extra.L || 0); } mapa.set(chave, x); };
  const esqRot = (o) => { const t = tpEsq(o.tipo); return `${t.rotulo}${(o.mat || t.mat) ? ` de ${tpMatRotulo(o.mat || t.mat)}` : ""}${t.cat === "G" && o.motor ? " automatizado" : ""} ${f(o.larg)} × ${f(o.alt)} m`; };
  let entulho = 0, aExist = 0, aNova = 0, aDem = 0;
  for (const d of pavs || []) {
    for (const w of d.paredes || []) {
      const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y); if (L < 0.01) continue;
      const vaos = (w.ab || []).reduce((s, o) => s + (o.larg || 0) * Math.max(0, Math.min(o.alt || 0, (w.h || 0) - (o.peit || 0))), 0);
      const liq = Math.max(0, L * (w.h || 0) - vaos), t = cm(w.t), nova = tpFaseEl(w) === "nova";
      if (w.demolir) {
        somar(dem, "par" + t, { ordem: 1, servico: `Demolição de parede de alvenaria (${t} cm)`, memorial: "Demolir a parede inteira, com cuidado nas que ficam; retirar o entulho", un: "m²" }, liq, { L, h: w.h });
        entulho += liq * (w.t || 0.15);
      } else if (nova) {
        somar(con, "par" + t, { ordem: 1, servico: `Alvenaria de vedação (${t} cm)`, memorial: "Bloco cerâmico assentado com argamassa, prumo e nível; vergas e contravergas nos vãos; amarração nas paredes existentes", un: "m²" }, liq, { L, h: w.h });
        somar(con, "reb", { ordem: 2, servico: "Chapisco e reboco das paredes novas", memorial: "Chapisco e reboco nas duas faces, sarrafeado e desempenado, pronto para pintura ou revestimento", un: "m²" }, 2 * liq);
      }
      for (const o of w.ab || []) {
        const esq = o.tipo && o.tipo !== "vao", nv = tpFaseEl(o) === "nova";
        if (w.demolir || o.demolir) {
          if (esq) { somar(dem, "esq|" + esqRot(o), { ordem: 2, servico: `Retirada de ${esqRot(o).charAt(0).toLowerCase() + esqRot(o).slice(1)}`, memorial: w.demolir ? "Retirar antes de demolir a parede; guardar se for reaproveitar" : "Retirar com o batente/contramarco, sem danificar a parede que fica", un: "un" }, 1); entulho += 0.05; }
          // vão de porta/janela retirada numa parede que fica: fechar
          if (!w.demolir && !nv) somar(con, "fech", { ordem: 4, servico: "Fechamento de vão em parede existente", memorial: "Fechar com alvenaria do mesmo bloco, amarrar nas laterais, chapiscar e rebocar nas duas faces", un: "m²" }, (o.larg || 0) * Math.min(o.alt || 0, (w.h || 0) - (o.peit || 0)));
        } else if (nv) {
          if (!nova) somar(con, "abr", { ordem: 3, servico: "Abertura de vão em parede existente", memorial: "Cortar a parede na medida do vão, executar verga (e contraverga em janela), acertar o reboco em volta", un: "un" }, 1);
          if (esq) somar(con, "esq|" + esqRot(o), { ordem: 5, servico: `Fornecimento e instalação de ${esqRot(o).charAt(0).toLowerCase() + esqRot(o).slice(1)}`, memorial: "Instalar no prumo e nível, com vedação; ferragens e acabamento", un: "un" }, 1);
        }
      }
    }
    for (const a of d.areas || []) {
      if (!a.pts || a.pts.length < 3) continue;
      const A = area(a.pts), nova = tpFaseEl(a) === "nova";
      if (a.tipo === "contrapiso") {
        const acab = a.acabamento ? ` e piso ${a.acabamento.toLowerCase()}` : "";
        if (a.demolir) { somar(dem, "cp|" + acab, { ordem: 3, servico: `Demolição de contrapiso${acab}`, memorial: "Quebrar e retirar até a base; deixar o terreno ou a laje limpos e nivelados", un: "m²" }, A); entulho += A * Math.max(0.05, a.esp || 0.07); }
        else if (nova) somar(con, "cp|" + cm(a.esp) + acab, { ordem: 6, servico: `Contrapiso de ${cm(a.esp || 0.05)} cm${acab}`, memorial: "Contrapiso nivelado e curado; piso assentado com argamassa colante, juntas e rejunte", un: "m²" }, A);
      } else if (a.tipo === "laje") {
        if (a.demolir) { somar(dem, "lj" + cm(a.esp), { ordem: 4, servico: `Demolição de laje (${cm(a.esp || 0.1)} cm)`, memorial: "Escorar, demolir por partes e retirar o entulho; proteger o que fica embaixo", un: "m²" }, A); entulho += A * (a.esp || 0.1); }
        else if (nova) somar(con, "lj" + cm(a.esp), { ordem: 7, servico: `Laje (${cm(a.esp || 0.1)} cm)`, memorial: "Laje com escoramento, armação e concretagem conforme o projeto estrutural; cura", un: "m²" }, A);
      } else if (a.tipo === "telhado") {
        let g = null; try { g = tpTelhadoGeo(a); } catch (e) { g = null; }
        const real = g && g.areaReal > 0 ? g.areaReal : A, tel = tpTelha(a.telha).rotulo.toLowerCase();
        const pct = Math.max(0, ...(a.lados || []).filter((l) => l && l.inclina !== false).map((l) => +l.pct || 0));
        if (a.demolir) { somar(dem, "tel|" + tel, { ordem: 5, servico: `Desmontagem de telhado (telha ${tel})`, memorial: "Retirar telhas, calhas e estrutura; separar o que for reaproveitado", un: "m²" }, real); entulho += real * 0.03; }
        else if (nova) somar(con, "tel|" + tel + pct, { ordem: 8, servico: `Telhado em telha ${tel}${pct ? `, inclinação ${tpFmt(pct, 0)}%` : ""}`, memorial: "Estrutura, telhas, cumeeiras e arremates; rufos e calhas onde encontra parede", un: "m²" }, real);
      }
      // área coberta (laje e telhado): existente que fica, nova e demolida
      if (a.tipo === "laje" || a.tipo === "telhado") { if (a.demolir) aDem += A; else if (nova) aNova += A; else aExist += A; }
    }
  }
  const lista = (m) => [...m.values()].sort((x, y) => x.ordem - y.ordem || y.qtd - x.qtd).map((x) => ({ servico: x.servico,
    memorial: x.L > 0 ? `${x.memorial}. ${x.n} trecho${x.n > 1 ? "s" : ""}, ${f(x.L)} m, altura média ${f(x.hS / x.L)} m` : x.memorial, qtd: r2(x.qtd), un: x.un })).filter((x) => x.qtd > 0);
  const demolicao = lista(dem);
  if (entulho > 0) { const m3 = entulho * 1.4; demolicao.push({ servico: "Retirada de entulho em caçamba", memorial: `Volume solto (já com o empolamento); ${Math.max(1, Math.ceil(m3 / 5))} caçamba${Math.ceil(m3 / 5) > 1 ? "s" : ""} de 5 m³`, qtd: r2(m3), un: "m³" }); }
  return { demolicao, construcao: lista(con), resumo: { areaExistente: r2(aExist), areaNova: r2(aNova), areaDemolida: r2(aDem) } };
}

// Ambiente repetido: o contorno dele cai (80% ou mais) dentro de um ambiente
// que veio antes — é o mesmo cômodo duas vezes (no Revit, um ambiente sem as
// paredes dele fechadas ocupa o cômodo vizinho). Não conta na área nem no
// orçamento; a tabela avisa. Devolve o índice do ambiente que ele repete, por i.
function tpAmbientesRepetidos(areas) {
  const rep = new Map(), feitos = [];
  (areas || []).forEach((a, i) => {
    if (a.tipo !== "ambiente" || a.aberto || !a.pts || a.pts.length < 3) return;
    const A = tpAreaPoli(a.pts); if (A < 0.01) return;
    const de = feitos.find((f) => tpAreaDentro(a.pts, [f.pts]) >= 0.8 * A);
    if (de) rep.set(i, de.i); else feitos.push({ i, pts: a.pts });
  });
  return rep;
}
function tpAmbientesValidos(areas) { const rep = tpAmbientesRepetidos(areas); return (areas || []).filter((a, i) => !rep.has(i)); }
// Contrapiso dos ambientes: todo ambiente fechado leva contrapiso sob o piso, com o
// contorno do ambiente (acompanha o ambiente quando as paredes mudam). Onde já há
// contrapiso desenhado (à mão ou do IFC) cobrindo o ambiente, vale o desenhado.
const TP_CP_AMB_ESP = 0.05;
function tpContrapisosAmbientes(areas) {
  const ars = areas || [], rep = tpAmbientesRepetidos(ars);
  const cps = ars.filter((a) => a.tipo === "contrapiso" && a.pts && a.pts.length >= 3).map((a) => a.pts);
  const out = [];
  ars.forEach((a, i) => {
    if (a.tipo !== "ambiente" || a.aberto || a.semContrapiso || !a.pts || a.pts.length < 3 || rep.has(i)) return;
    const area = tpAreaPoli(a.pts); if (area < 0.01) return;
    if (cps.length && tpAreaDentro(a.pts, cps) >= 0.8 * area) return;
    const esp = a.cpEsp > 0 ? a.cpEsp : TP_CP_AMB_ESP;
    out.push({ i, nome: a.nome || "Ambiente", pts: a.pts, area, esp, vol: area * esp });
  });
  return out;
}
// Área bruta: os ambientes mais as paredes que os limitam, pela face de fora,
// com os vãos de porta e janela. Muro afastado dos cômodos não entra.
function tpAreaBruta(paredes, areas) {
  const ambs = tpAmbientesValidos(areas).filter((a) => a.tipo === "ambiente" && !a.aberto && a.pts && a.pts.length >= 3);
  if (!ambs.length) return 0;
  const lados = ambs.flatMap((a) => a.pts.map((p, k) => [p, a.pts[(k + 1) % a.pts.length]]));
  const quads = [];
  for (const w of tpParedesDesenho(paredes || [])) {
    const L = tpLen(w); if (!L) continue;
    const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, nx = -uy, ny = ux, h = (w.t || 0) / 2, tol = h + 0.05;
    const meio = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 };
    // encosta num cômodo: um lado do ambiente corre junto da parede
    const toca = lados.some(([p, q]) => tpDistSeg({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, w.a, w.b) <= tol || tpDistSeg(meio, p, q) <= tol);
    if (!toca) continue;
    const P = (s, n) => ({ x: w.a.x + ux * s + nx * n, y: w.a.y + uy * s + ny * n });
    quads.push([P(-h, -h), P(L + h, -h), P(L + h, h), P(-h, h)]);
  }
  return tpUniaoArea([...ambs.map((a) => a.pts), ...quads]);
}

// Tabelas do desenho (painel Tabelas): cada elemento com a sua quantidade, do
// jeito que vai para o orçamento da obra. i/idx: posição na lista de áreas /
// paredes do pavimento (para selecionar no desenho).
function tpTabelasDesenho(paredes, areas, coberturaRef) {
  const ok = (a) => a.pts && a.pts.length >= 3;
  const cobertos = areas.filter((a) => ok(a) && (a.tipo === "laje" || a.tipo === "telhado"));
  const cobPolys = coberturaRef && coberturaRef.length ? coberturaRef : cobertos.map((a) => a.pts);
  const an = tpAnaliseAreas(areas, paredes);
  const porT = new Map(), muros = { idx: [], L: 0, A: 0 };
  paredes.forEach((w, i) => {
    const L = tpLen(w); if (!L || tpSoPortao(w)) return;
    const vaos = tpAbsVisiveis(w).reduce((t, o) => t + o.larg * Math.max(0, Math.min(o.alt, (w.h || 0) - (o.peit || 0))), 0), A = Math.max(0, L * (w.h || 0) - vaos);
    if (tpEhMuro(w, cobPolys)) { muros.idx.push(i); muros.L += L; muros.A += L * (w.h || 0); return; }
    const t = Math.round((w.t || 0) * 100), g = porT.get(t) || { t, idx: [], L: 0, A: 0 };
    g.idx.push(i); g.L += L; g.A += A; porT.set(t, g);
  });
  const idxAreas = (tipo) => areas.map((a, i) => ({ a, i })).filter(({ a }) => a.tipo === tipo && ok(a));
  const lajes = idxAreas("laje").map(({ a, i }) => { const A = tpAreaPoli(a.pts); return { i, area: A, esp: a.esp || 0.1, vol: A * (a.esp || 0.1) }; });
  const cob = cobertos.map((a) => a.pts), pegada = an.pegada || [];
  const cps = idxAreas("contrapiso").map(({ a, i }) => ({ i, area: tpAreaPoli(a.pts), esp: a.esp || 0.05, tipo: tpTipoContrapiso(a.pts, pegada, cob),
    acab: a.acabamento || ({ pedra: "Pedra", deck: "Deck de madeira", porcelanato: "Porcelanato" }[a.acab] || "") }));
  const telhados = idxAreas("telhado").map(({ a, i }) => { let g = null; try { g = tpTelhadoGeo(a); } catch (e) { g = null; }
    const pct = Math.max(0, ...(a.lados || []).filter((l) => l && l.inclina !== false).map((l) => +l.pct || 0));
    return { i, telha: tpTelha(a.telha).rotulo, proj: g ? g.areaProjecao : tpAreaPoli(a.pts), real: g ? g.areaReal : tpAreaPoli(a.pts), pct }; });
  const escadas = idxAreas("escada").map(({ a, i }) => { let q = null; try { q = tpQuantEscada(a); } catch (e) { q = null; } return { i, degraus: q ? q.degraus : 0, concreto: q ? q.concreto : 0, forma: q ? q.forma : "" }; });
  const areaLajes = tpUniaoArea(lajes.map((l) => areas[l.i].pts));
  return {
    paredes: [...porT.values()].sort((x, y) => x.t - y.t), muros: { ...muros, altura: muros.L ? muros.A / muros.L : 0 },
    lajes, cpAmbientes: tpContrapisosAmbientes(areas), cpInterno: cps.filter((c) => c.tipo === "interno"), cpExterno: cps.filter((c) => c.tipo !== "interno"), telhados, escadas,
    coberta: an.coberta, terreno: an.terreno, forro: { laje: areaLajes, semLaje: Math.max(0, an.coberta - areaLajes) },
  };
}

// ---- Peças fixas (louças, bancadas, chuveiro, eletrodomésticos) ----
// Ficam em areas com tipo "peca": { tipo: "peca", id, peca, x, y, ang, larg?, prof? }.
// (x, y) é o meio da face de trás (encostada na parede) e ang é a direção
// para onde a peça olha (da parede para o ambiente). Medidas usuais de
// catálogo; as de largura variável (bancadas, box) mudam no painel.
// Desenho em coordenadas locais: a = lateral (−L/2…L/2), b = da parede para frente (0…P).
// "pede" = os pontos que a peça precisa (base para os próximos passos:
// tomadas, água e esgoto).
const TP_PECA_GRUPOS = [["banheiro", "Banheiro"], ["cozinha", "Cozinha"], ["lavanderia", "Lavanderia"], ["quarto", "Quarto (mobília)"], ["sala", "Sala e jantar (mobília)"], ["garagem", "Garagem"], ["outros", "Outros"]];
const TP_PECAS = [
  { id: "vaso", nome: "Vaso sanitário", grupo: "banheiro", L: 0.38, P: 0.68,
    d2: [["ret", -0.19, 0, 0.19, 0.18], ["elipse", 0, 0.43, 0.17, 0.23]],
    d3: [[-0.19, 0, 0.19, 0.18, 0.38, 0.78], [-0.17, 0.18, 0.17, 0.66, 0, 0.4]],
    pede: { af: 1, esg: 100 } },
  { id: "lavatorio", nome: "Lavatório com bancada", grupo: "banheiro", L: 0.8, P: 0.5, variavel: ["L", "P"], min: 0.45, minP: 0.4,
    d2: [["elipse", 0, 0.27, 0.2, 0.14], ["circ", 0, 0.07, 0.025]],
    d3: [["L", 0, "P", 0.82, 0.85, 0xd1d5db]],
    pede: { af: 1, esg: 40, tug: 1 } },
  { id: "chuveiro", nome: "Chuveiro (box)", grupo: "banheiro", L: 0.9, P: 0.9, variavel: ["L", "P"], enc: 1.4, min: 0.7,
    d2: [["x"], ["circ", 0, "meio", 0.04]],
    d3: [["L", 0, "P", 0, 0.02, 0xcbd5e1], ["L", "P-", "P", 0, 1.9, 0xbfdbfe, 0.35]],
    pede: { af: 1, aq: 1, esg: 40, tue: 5500 } },
  { id: "pia", nome: "Pia com bancada", grupo: "cozinha", L: 1.5, P: 0.6, variavel: ["L", "P"], min: 0.9, minP: 0.55,
    d2: [["ret", -0.25, 0.08, 0.25, 0.46], ["circ", 0, 0.05, 0.025]],
    d3: [["L", 0, "P-5", 0.1, 0.87, 0xe5e7eb], ["L", 0, "P", 0.87, 0.9, 0x9ca3af]],
    pede: { af: 1, aq: 1, esg: 50, gordura: 1, tug: 2 } },
  { id: "fogao", nome: "Fogão", grupo: "cozinha", L: 0.6, P: 0.65,
    d2: [["circ", -0.14, 0.2, 0.08], ["circ", 0.14, 0.2, 0.08], ["circ", -0.14, 0.45, 0.08], ["circ", 0.14, 0.45, 0.08]],
    d3: [["L", 0, "P", 0, 0.85, 0xf3f4f6]],
    pede: { gas: 1, tug: 1 } },
  { id: "geladeira", nome: "Geladeira", grupo: "cozinha", L: 0.7, P: 0.72,
    d2: [["diag"]],
    d3: [["L", 0, "P", 0, 1.8, 0xf3f4f6]],
    pede: { tug: 1 } },
  { id: "tanque", nome: "Tanque", grupo: "lavanderia", L: 0.55, P: 0.55,
    d2: [["ret", -0.21, 0.06, 0.21, 0.46]],
    d3: [["L", 0, "P", 0, 0.85, 0xf9fafb]],
    pede: { af: 1, esg: 40 } },
  { id: "maquina", nome: "Máquina de lavar", grupo: "lavanderia", L: 0.6, P: 0.65,
    d2: [["circ", 0, 0.36, 0.2]],
    d3: [["L", 0, "P", 0, 0.9, 0xf3f4f6]],
    pede: { af: 1, esg: 50, tug: 1 } },
  { id: "bancada", nome: "Bancada", grupo: "outros", L: 1.2, P: 0.6, variavel: ["L", "P"], min: 0.4,
    d2: [],
    d3: [["L", 0, "P", 0.87, 0.9, 0x9ca3af]],
    pede: {} },
  // Mobília (layout): não entra no orçamento; serve para posicionar luz e
  // tomadas. "solta" = no meio do cômodo (clique = centro); "aereo" = acima
  // da bancada (tracejado na planta, não ocupa o piso).
  { id: "armario_aereo", nome: "Armário aéreo", grupo: "cozinha", L: 1.2, P: 0.35, variavel: ["L"], min: 0.4, aereo: true, mob: true,
    d2: [["diag"]], d3: [["L", 0, "P", 1.5, 2.2, 0xd6d3d1]], pede: {} },
  { id: "ilha", nome: "Ilha / península", grupo: "cozinha", L: 1.8, P: 0.9, variavel: ["L", "P"], min: 0.8, solta: true, mob: true,
    d2: [], d3: [["L", 0, "P", 0, 0.9, 0xe7e5e4]], pede: {} },
  { id: "cama_casal", nome: "Cama de casal", grupo: "quarto", L: 1.58, P: 1.98, variavel: ["L", "P"], min: 1.2, mob: true,
    d2: [["ret", -0.79, 0, 0.79, 0.06], ["ret", -0.68, 0.12, -0.06, 0.42], ["ret", 0.06, 0.12, 0.68, 0.42], ["ret", -0.79, 0.55, 0.79, 0.6]],
    d3: [["L", 0, "P", 0, 0.5, 0xf5f5f4], ["L", 0, 0.06, 0, 1.0, 0xa8a29e]], pede: {} },
  { id: "cama_solteiro", nome: "Cama de solteiro", grupo: "quarto", L: 0.88, P: 1.88, variavel: ["L", "P"], min: 0.78, mob: true,
    d2: [["ret", -0.44, 0, 0.44, 0.06], ["ret", -0.34, 0.12, 0.34, 0.42], ["ret", -0.44, 0.55, 0.44, 0.6]],
    d3: [["L", 0, "P", 0, 0.5, 0xf5f5f4], ["L", 0, 0.06, 0, 0.9, 0xa8a29e]], pede: {} },
  { id: "criado", nome: "Criado-mudo", grupo: "quarto", L: 0.45, P: 0.4, mob: true,
    d2: [["circ", 0, "meio", 0.08]], d3: [["L", 0, "P", 0, 0.55, 0xd6d3d1]], pede: {} },
  { id: "guarda_roupa", nome: "Guarda-roupa", grupo: "quarto", L: 2.0, P: 0.6, variavel: ["L", "P"], min: 1.0, frente: 0.6, mob: true,
    d2: [["diag"]], d3: [["L", 0, "P", 0, 2.4, 0xd6d3d1]], pede: {} },
  { id: "sofa", nome: "Sofá", grupo: "sala", L: 2.2, P: 0.9, variavel: ["L", "P"], min: 1.4, mob: true,
    d2: [["ret", "-L", 0, "L", 0.2], ["ret", "-L", 0.2, "-L+", "P"], ["ret", "L-", 0.2, "L", "P"]],
    d3: [["L", 0, "P", 0, 0.45, 0xa8a29e], ["L", 0, 0.2, 0, 0.85, 0x78716c]], pede: {} },
  { id: "mesa_canto", nome: "Mesa de canto", grupo: "sala", L: 0.5, P: 0.5, mob: true,
    d2: [["circ", 0, "meio", 0.06]], d3: [["L", 0, "P", 0, 0.55, 0xd6d3d1]], pede: {} },
  { id: "rack", nome: "Rack com TV", grupo: "sala", L: 1.8, P: 0.45, variavel: ["L", "P"], min: 0.9, mob: true,
    d2: [["ret", "-tv", 0.02, "tv", 0.07]], d3: [["L", 0, "P", 0, 0.5, 0xd6d3d1], ["tv", 0.02, 0.07, 0.9, 1.6, 0x1f2937]], pede: {} },
  { id: "mesa_jantar", nome: "Mesa de jantar", grupo: "sala", L: 1.6, P: 0.9, variavel: ["L", "P"], min: 0.8, solta: true, mob: true,
    d2: [["cadeiras"]], d3: [["L", 0, "P", 0, 0.75, 0xa8a29e]], pede: {} },
  { id: "carro", nome: "Carro", grupo: "garagem", L: 1.8, P: 4.5, solta: true, mob: true,
    d2: [["ret", -0.75, 1.1, 0.75, 1.7], ["ret", -0.75, 3.3, 0.75, 3.8]], d3: [["L", 0, "P", 0, 1.45, 0x94a3b8]], pede: {} },
];
const tpPecaDef = (id) => TP_PECAS.find((p) => p.id === id) || TP_PECAS[0];
// medidas da peça (as variáveis vêm da própria peça)
function tpPecaDims(a) {
  const d = tpPecaDef(a.peca), v = d.variavel || [];
  return { L: v.includes("L") && +a.larg > 0 ? +a.larg : d.L, P: v.includes("P") && +a.prof > 0 ? +a.prof : d.P };
}
// ponto local (a lateral, b para frente) → planta
function tpPecaPonto(a, la, lb) {
  const ang = +a.ang || 0, ux = Math.cos(ang), uy = Math.sin(ang);
  return { x: a.x - uy * la + ux * lb, y: a.y + ux * la + uy * lb };
}
function tpPecaContorno(a) {
  const { L, P } = tpPecaDims(a);
  return [tpPecaPonto(a, -L / 2, 0), tpPecaPonto(a, L / 2, 0), tpPecaPonto(a, L / 2, P), tpPecaPonto(a, -L / 2, P)];
}
// texto do que a peça pede (painel)
function tpPecaPedeTexto(a) {
  const p = tpPecaDef(a.peca).pede || {}, out = [];
  if (p.af) out.push(p.aq ? "água fria e quente" : "água fria");
  if (p.esg) out.push(`esgoto de ${p.esg} mm${p.gordura ? " (com caixa de gordura)" : ""}`);
  if (p.gas) out.push("gás");
  if (p.tue) out.push(`circuito próprio (${tpFmt(p.tue / 1000, 1)} kW, se elétrico)`);
  if (p.tug) out.push(p.tug > 1 ? `${p.tug} tomadas` : "tomada");
  return out;
}
// Encaixe na parede mais próxima (até 0,8 m do cursor): a peça encosta na
// face da parede do lado do cursor, de frente para o ambiente, sem passar das
// pontas. Sem parede perto, fica solta no cursor.
function tpEncaixarPeca(paredes, p, peca, dims) {
  const r3 = (x) => Math.round(x * 1000) / 1000, d = tpPecaDef(peca), L = (dims && dims.L) || d.L, P = (dims && dims.P) || d.P;
  if (d.solta) return { x: r3(p.x), y: r3(p.y - P / 2), ang: Math.PI / 2, parede: -1, solta: true };   // o clique é o centro
  let best = null;
  (paredes || []).forEach((w, i) => {
    const Lw = tpLen(w); if (!Lw) return;
    const ux = (w.b.x - w.a.x) / Lw, uy = (w.b.y - w.a.y) / Lw, s = (p.x - w.a.x) * ux + (p.y - w.a.y) * uy;
    const sc = Math.max(0, Math.min(Lw, s)), qx = w.a.x + ux * sc, qy = w.a.y + uy * sc, dist = Math.hypot(p.x - qx, p.y - qy);
    if (dist > 0.8 || (best && dist >= best.dist)) return;
    best = { dist, w, i, Lw, ux, uy, s };
  });
  if (!best) return { x: r3(p.x), y: r3(p.y), ang: 0, parede: -1 };
  const { w, i, Lw, ux, uy } = best, nx = -uy, ny = ux, t = (w.t || 0.14) / 2;
  const lado = (p.x - w.a.x) * nx + (p.y - w.a.y) * ny >= 0 ? 1 : -1;
  // centro ao longo da parede: o cursor fica no meio da peça, sem sair da
  // parede e sem ficar na frente de porta, janela ou vão (vai para o trecho
  // livre mais perto onde ela cabe)
  const sMin = Math.min(L / 2, Lw / 2); let s = Math.max(sMin, Math.min(Lw - sMin, best.s)), cobre = false;
  const enc = tpPecaEncosto(peca), abs = (w.ab || []).filter((o) => tpAberturaBloqueia(o, enc)).map((o) => [o.x - (o.larg || 0) / 2, o.x + (o.larg || 0) / 2]).sort((x, y) => x[0] - y[0]);
  if (abs.length) {
    const livres = []; let ini = 0;
    for (const [x0, x1] of abs) { if (x0 > ini) livres.push([ini, x0]); ini = Math.max(ini, x1); }
    if (ini < Lw) livres.push([ini, Lw]);
    let melhor = null;
    for (const [x0, x1] of livres) {
      if (x1 - x0 < L - 1e-6) continue;
      const sc = Math.max(x0 + L / 2, Math.min(x1 - L / 2, best.s)), dd = Math.abs(sc - best.s);
      if (!melhor || dd < melhor.dd) melhor = { sc, dd };
    }
    if (melhor) s = melhor.sc;
    else cobre = abs.some(([x0, x1]) => x0 < s + L / 2 - 1e-6 && x1 > s - L / 2 + 1e-6);
  }
  const fx = nx * lado, fy = ny * lado;
  return { x: r3(w.a.x + ux * s + fx * t), y: r3(w.a.y + uy * s + fy * t), ang: Math.round(Math.atan2(fy, fx) * 1e6) / 1e6, parede: i, ...(cobre ? { cobre: true } : {}) };
}
// Peça "de parede a parede" (vao: true): a largura segue o espaço entre as
// duas paredes dos lados e o fundo continua encostado na parede de trás —
// mexeu nas paredes, o box ou a bancada acompanha.
function tpRaioParede(paredes, p, d, max = 6) {
  let best = Infinity;
  for (const w of paredes || []) {
    const L = tpLen(w); if (!L) continue;
    const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, h = (w.t || 0.14) / 2, nx = -uy * h, ny = ux * h;
    for (const sg of [1, -1]) {
      const ax = w.a.x + nx * sg, ay = w.a.y + ny * sg, ex = ux * L, ey = uy * L, den = d.x * ey - d.y * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((ax - p.x) * ey - (ay - p.y) * ex) / den, s2 = ((ax - p.x) * d.y - (ay - p.y) * d.x) / den;
      if (t > 1e-6 && t < best && s2 >= -1e-6 && s2 <= 1 + 1e-6) best = t;
    }
  }
  return best <= max ? best : null;
}
function tpPecaVao(paredes, a) {
  const d = tpPecaDef(a.peca), ang = +a.ang || 0, u = { x: Math.cos(ang), y: Math.sin(ang) }, v = { x: -u.y, y: u.x };
  let base = { x: a.x, y: a.y };
  // o fundo encosta de novo na parede de trás (se ela andou até 0,6 m)
  const q0 = { x: base.x + u.x * 0.05, y: base.y + u.y * 0.05 }, tras = tpRaioParede(paredes, q0, { x: -u.x, y: -u.y }, 0.65);
  if (tras != null) base = { x: q0.x - u.x * tras, y: q0.y - u.y * tras };
  const q = { x: base.x + u.x * 0.05, y: base.y + u.y * 0.05 };
  const dp = tpRaioParede(paredes, q, v), dn = tpRaioParede(paredes, q, { x: -v.x, y: -v.y });
  if (dp == null || dn == null) return null;
  const L = dp + dn; if (L < (d.min || 0.3) - 1e-6) return null;
  const k = (dp - dn) / 2, r3 = (x) => Math.round(x * 1000) / 1000;
  return { x: r3(base.x + v.x * k), y: r3(base.y + v.y * k), larg: r3(L) };
}
// Esticar a peça pelos quadradinhos: o lado oposto fica parado; o lado
// puxado gruda na face da parede quando passa perto (8 cm). Puxar o lado
// desliga o "de parede a parede".
function tpEsticarPeca(a, tipo, pt, paredes, passo = 0.01) {
  const d = tpPecaDef(a.peca), { L, P } = tpPecaDims(a), ang = +a.ang || 0, u = { x: Math.cos(ang), y: Math.sin(ang) }, v = { x: -u.y, y: u.x };
  const la = (pt.x - a.x) * v.x + (pt.y - a.y) * v.y, lb = (pt.x - a.x) * u.x + (pt.y - a.y) * u.y, r3 = (x) => Math.round(x * 1000) / 1000, arr = (x) => Math.round(x / passo) * passo;
  if (tipo === "pcFrente") return { prof: r3(Math.max(d.minP || 0.3, arr(lb))) };
  const sg = tipo === "pcLadoD" ? 1 : -1, fixo = -sg * L / 2, q = { x: a.x + u.x * Math.min(0.05, P / 2), y: a.y + u.y * Math.min(0.05, P / 2) };
  const dw = tpRaioParede(paredes, q, { x: v.x * sg, y: v.y * sg });
  let ponta = arr(la);
  if (dw != null && Math.abs(Math.abs(la) * Math.sign(la * sg || 1) - dw) < 0.08 && la * sg > 0) ponta = sg * dw;
  const Ln = Math.max(d.min || 0.3, Math.abs(ponta - fixo)), meio = fixo + sg * Ln / 2;
  return { larg: r3(Ln), x: r3(a.x + v.x * meio), y: r3(a.y + v.y * meio), vao: false };
}
// acerta as peças de parede a parede depois que as paredes mudam (devolve o mesmo array se nada mudou)
function tpAjustarPecasVao(areas, paredes) {
  let mudou = false;
  const out = (areas || []).map((a) => {
    if (a.tipo !== "peca" || !a.vao) return a;
    const r = tpPecaVao(paredes, a); if (!r) return a;
    if (Math.abs(r.x - a.x) < 0.003 && Math.abs(r.y - a.y) < 0.003 && Math.abs(r.larg - (+a.larg || 0)) < 0.003) return a;
    mudou = true; return { ...a, ...r };
  });
  return mudou ? out : areas;
}
// blocos do 3D em medidas reais: [a0, b0, a1, b1, z0, z1, cor, opacidade]
function tpPecaBlocos(a) {
  const { L, P } = tpPecaDims(a), bb = (v) => (v === "P" ? P : v === "P-" ? P - 0.01 : v === "P-5" ? P - 0.05 : v);
  const tv = Math.min(L - 0.1, 1.25) / 2;
  return (tpPecaDef(a.peca).d3 || []).map((q) => (q[0] === "L" || q[0] === "tv"
    ? [q[0] === "tv" ? -tv : -L / 2, bb(q[1]), q[0] === "tv" ? tv : L / 2, bb(q[2]), q[3], q[4], q[5] != null ? q[5] : 0xffffff, q[6] != null ? q[6] : 1]
    : [q[0], q[1], q[2], q[3], q[4], q[5], q[6] != null ? q[6] : 0xffffff, q[7] != null ? q[7] : 1]));
}

// abertura bloqueia a peça encostada? porta, portão e vão sempre; janela só
// se o peitoril for mais baixo que a peça na parede (pia sob janela pode)
const tpAberturaBloqueia = (o, enc) => { const t = tpEsq(o.tipo); return t.cat !== "J" || (o.peit != null ? +o.peit : t.peit) < enc - 1e-6; };
const tpPecaEncosto = (id) => { const d = tpPecaDef(id); return d.enc != null ? d.enc : Math.max(0, ...(d.d3 || []).map((q) => q[0] === "L" ? q[4] : q[5])); };
// dois retângulos (ou polígonos convexos) se sobrepõem, com folga mínima entre eles?
function tpConvexosSobrepoem(A, B, folga = 0) {
  for (const P of [A, B]) for (let k = 0; k < P.length; k++) {
    const p = P[k], q = P[(k + 1) % P.length], L = Math.hypot(q.x - p.x, q.y - p.y); if (!L) continue;
    const nx = -(q.y - p.y) / L, ny = (q.x - p.x) / L, pr = (Z) => Z.map((z) => z.x * nx + z.y * ny);
    const a = pr(A), b = pr(B);
    if (Math.max(...a) + folga <= Math.min(...b) + 1e-4 || Math.max(...b) + folga <= Math.min(...a) + 1e-4) return false;
  }
  return true;
}
// Peças sugeridas por tipo de cômodo, na ordem de colocação. "onde": longe da
// porta, embaixo da janela ou ao lado de uma peça já posta (como se arruma
// um banheiro: box no fundo, vaso ao lado, lavatório perto da porta).
const TP_KIT_QUARTO_CASAL = [{ peca: "cama_casal", onde: "cabeceira", peso: 3 }, { peca: "criado", onde: "lado:cama_casal:1" }, { peca: "criado", onde: "lado:cama_casal:-1" }, { peca: "guarda_roupa", onde: "parede:cama_casal" }];
const TP_KIT_SALA = [{ peca: "sofa", onde: "parede", peso: 3 }, { peca: "rack", onde: "oposto:sofa", peso: 2 }, { peca: "mesa_canto", onde: "lado:sofa:1" }, { peca: "mesa_canto", onde: "lado:sofa:-1" }];
const TP_KIT_BANHEIRO = [{ peca: "chuveiro", onde: "longePorta", peso: 3 }, { peca: "vaso", onde: "chuveiro", peso: 3 }, { peca: "lavatorio", onde: "vaso" }];
const TP_PECAS_POR_COMODO = {
  wc: TP_KIT_BANHEIRO, wcSuite: TP_KIT_BANHEIRO, wcSuiteMaster: TP_KIT_BANHEIRO,
  lavabo: [{ peca: "vaso", onde: "longePorta", peso: 3 }, { peca: "lavatorio", onde: "vaso" }], lavaboLazer: [{ peca: "vaso", onde: "longePorta", peso: 3 }, { peca: "lavatorio", onde: "vaso" }],
  cozinha: [{ peca: "pia", onde: "janela", peso: 3 }, { peca: "fogao", onde: "pia" }, { peca: "geladeira", onde: "pia" }, { peca: "armario_aereo", onde: "sobre:pia", opcional: true }],
  // mobília: cama com a cabeceira na parede sem porta nem janela, criados dos
  // lados; guarda-roupa noutra parede, com 60 cm livres na frente; sofá numa
  // parede e o rack de frente para ele; mesa de jantar no meio
  suite: TP_KIT_QUARTO_CASAL, suiteMaster: TP_KIT_QUARTO_CASAL,
  dormitorio: [{ peca: "cama_casal", alt: "cama_solteiro", onde: "cabeceira", peso: 3 }, { peca: "criado", onde: "lado:cama_casal:1" }, { peca: "criado", onde: "lado:cama_casal:-1" }, { peca: "guarda_roupa", onde: "parede:cama_casal" }],
  living: TP_KIT_SALA, salaTV: TP_KIT_SALA,
  salaJantar: [{ peca: "mesa_jantar", onde: "centro", peso: 2 }],
  garagem: [{ peca: "carro", onde: "centro", peso: 2 }, { peca: "carro", onde: "centro" }],
  lavanderia: [{ peca: "tanque", onde: "janela" }, { peca: "maquina", onde: "tanque" }],
};
// folga entre duas peças: 10 cm do vaso para lavatório e bancadas (para sentar e
// limpar); 5 cm no resto (o vidro do box pode ficar perto do vaso)
const tpFolgaPecas = (a, b) => ((a === "vaso" && b !== "chuveiro") || (b === "vaso" && a !== "chuveiro") ? 0.1 : 0.05);
// Sugere as peças de um ambiente (banheiro, lavabo, cozinha, lavanderia):
// encostadas nas faces internas, fora de porta e vão, sem invadir o giro das
// portas, sem se sobrepor e sem repetir o que já está lá.
// → { comodo, pecas: [peça nova…], falta: [ids que não couberam] }
function tpSugerirPecas(amb, paredes, areas) {
  const comodo = tpComodoDoNome(amb.nome || ""), kit = TP_PECAS_POR_COMODO[comodo];
  const pts = amb.pts || [], n = pts.length;
  if (!kit || n < 3) return { comodo, pecas: [], falta: [] };
  const r3 = (x) => Math.round(x * 1000) / 1000, cen = tpCentro(pts);
  const dentro = (q) => tpDentroPoli({ x: q.x + (cen.x - q.x) * 0.01, y: q.y + (cen.y - q.y) * 0.01 }, pts);
  const portas = [], janelas = [], zonas = [];
  const lados = [];
  for (let k = 0; k < n; k++) {
    const P0 = pts[k], P1 = pts[(k + 1) % n], L = Math.hypot(P1.x - P0.x, P1.y - P0.y); if (L < 0.3) continue;
    const u = { x: (P1.x - P0.x) / L, y: (P1.y - P0.y) / L }, m = { x: (P0.x + P1.x) / 2, y: (P0.y + P1.y) / 2 };
    let nr = { x: -u.y, y: u.x }; if (!tpDentroPoli({ x: m.x + nr.x * 0.05, y: m.y + nr.y * 0.05 }, pts)) nr = { x: u.y, y: -u.x };
    const bloq = [];   // [s0, s1, enc mínimo que a abertura deixa]
    for (const w of paredes || []) {
      const Lw = tpLen(w); if (!Lw || !(w.ab || []).length) continue;
      const uw = { x: (w.b.x - w.a.x) / Lw, y: (w.b.y - w.a.y) / Lw };
      if (Math.abs(uw.x * u.y - uw.y * u.x) > 0.02) continue;
      const dl = Math.abs((P0.x - w.a.x) * uw.y - (P0.y - w.a.y) * uw.x); if (Math.abs(dl - (w.t || 0.14) / 2) > 0.05) continue;
      for (const o of w.ab) {
        const c = { x: w.a.x + uw.x * o.x, y: w.a.y + uw.y * o.x }, s = (c.x - P0.x) * u.x + (c.y - P0.y) * u.y, h = (o.larg || 0) / 2;
        if (s + h <= 0 || s - h >= L) continue;
        const t = tpEsq(o.tipo), q = { x: P0.x + u.x * s, y: P0.y + u.y * s };
        bloq.push({ s0: s - h, s1: s + h, o });
        if (t.cat === "J") janelas.push(q);
        else {
          portas.push(q);
          // passagem: 0,40 m livres na frente do vão; porta de giro que abre para
          // dentro do cômodo: o quarto de círculo da folha (do lado da dobradiça)
          zonas.push([{ x: q.x - u.x * h, y: q.y - u.y * h }, { x: q.x + u.x * h, y: q.y + u.y * h }, { x: q.x + u.x * h + nr.x * 0.4, y: q.y + u.y * h + nr.y * 0.4 }, { x: q.x - u.x * h + nr.x * 0.4, y: q.y - u.y * h + nr.y * 0.4 }]);
          const nW = { x: -uw.y, y: uw.x }, ld = o.lado || 1, md = o.mao || 1, hw = (w.t || 0.14) / 2;
          if (tpGiro(o.tipo) && (nW.x * nr.x + nW.y * nr.y) * ld > 0) {
            const e0 = o.x - h, e1 = o.x + h, folhas = o.tipo === "porta_giro2" ? [[e0, 1, h], [e1, -1, h]] : [[md > 0 ? e0 : e1, md > 0 ? 1 : -1, 2 * h]];
            for (const [sh, dir, r] of folhas) {
              const H = { x: w.a.x + uw.x * sh + nW.x * ld * hw, y: w.a.y + uw.y * sh + nW.y * ld * hw }, setor = [H];
              for (let k = 0; k <= 8; k++) { const an = (k / 8) * Math.PI / 2; setor.push({ x: H.x + uw.x * dir * r * Math.sin(an) + nW.x * ld * r * Math.cos(an), y: H.y + uw.y * dir * r * Math.sin(an) + nW.y * ld * r * Math.cos(an) }); }
              zonas.push(setor);
            }
          }
        }
      }
    }
    lados.push({ P0, u, nr, L, bloq });
  }
  const postas = (areas || []).filter((a) => a.tipo === "peca" && tpDentroPoli({ x: a.x + Math.cos(+a.ang || 0) * 0.1, y: a.y + Math.sin(+a.ang || 0) * 0.1 }, pts));
  const ocupado = postas.map((a) => { const fr = tpPecaDef(a.peca).frente; return { peca: a.peca, pc: a, c: tpPecaContorno(a), centro: tpCentro(tpPecaContorno(a)), cf: fr ? tpPecaContorno({ ...a, prof: tpPecaDims(a).P + fr }) : null }; });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // posições possíveis de uma peça, da melhor para a pior
  // posições possíveis de uma peça, da melhor para a pior; as notas saem
  // primeiro (conta barata) e só as melhores passam pela conferência de
  // espaço, até achar "quantas" que cabem
  const candidatos = (it, ocup, quantas) => {
    const todos = [], alvo = ocup.find((o) => o.peca === (it.onde || "").split(":")[1] || o.peca === it.onde);
    const [modo, ref, ladoRef] = (it.onde || "").includes(":") ? it.onde.split(":") : [it.onde];
    const refO = ref ? ocup.find((o) => o.peca === ref) : null;
    const nota0 = (pc, ce, ld, s, x0, Lp, def) => {
      if (modo === "longePorta") return (portas.length ? Math.min(...portas.map((q) => dist(q, ce))) : 0) - 0.01 * Math.abs(s - (x0 + Lp / 2));
      if (modo === "janela") return -(janelas.length ? Math.min(...janelas.map((q) => dist(q, pc))) : 0) + 0.03 * ld.L;
      if (modo === "cabeceira") return (ld.bloq.length ? 0 : 0.8) + 0.05 * ld.L - 0.5 * Math.abs(s - ld.L / 2) - (portas.length ? Math.max(0, 1.2 - Math.min(...portas.map((q) => dist(q, ce)))) : 0);
      if (modo === "parede") return 0.05 * ld.L - (refO && Math.abs(Math.cos(pc.ang - refO.pc.ang) - 1) < 1e-3 && dist(refO.centro, ce) < ld.L ? 2 : 0) - (portas.length ? Math.max(0, 1 - Math.min(...portas.map((q) => dist(q, ce)))) : 0);
      if (modo === "lado" && refO) {   // ao lado da peça de referência, encostado na mesma parede
        const r = refO.pc, rd = tpPecaDims(r), vx = -Math.sin(r.ang), vy = Math.cos(r.ang), k = (+ladoRef || 1) * (rd.L / 2 + def.L / 2 + 0.02);
        return -dist({ x: r.x + vx * k, y: r.y + vy * k }, pc) * 3;
      }
      if (modo === "oposto" && refO) {   // de frente para a peça de referência, centrado no eixo dela
        const r = refO.pc, ux = Math.cos(r.ang), uy = Math.sin(r.ang), lat = Math.abs(-(ce.x - refO.centro.x) * uy + (ce.y - refO.centro.y) * ux);
        return -3 * (1 + Math.cos(pc.ang - r.ang)) - lat;
      }
      if (modo === "centro") return -dist(ce, cen);
      return alvo ? -dist(alvo.centro, ce) : 0;
    };
    for (const pid of [it.peca, ...(it.alt ? [it.alt] : [])]) {
      const def = tpPecaDef(pid), enc = tpPecaEncosto(pid), alt = pid !== it.peca ? -0.8 : 0;
      const profs = [def.P]; if (def.minP) for (let Px = Math.round((def.P - 0.05) * 20) / 20; Px >= def.minP - 1e-9; Px -= 0.05) profs.push(Math.round(Px * 100) / 100);
      // armário aéreo: em cima da peça de referência (a pia), na mesma largura
      if (modo === "sobre") {
        // não vai na frente de janela (armário de 1,50 a 2,20 m)
        const tapaJanela = refO && lados.some((ld) => {
          const s0 = (refO.pc.x - ld.P0.x) * ld.u.x + (refO.pc.y - ld.P0.y) * ld.u.y, per = Math.abs((refO.pc.x - ld.P0.x) * ld.u.y - (refO.pc.y - ld.P0.y) * ld.u.x), hL = tpPecaDims(refO.pc).L / 2;
          if (per > 0.02 || Math.cos(refO.pc.ang - Math.atan2(ld.nr.y, ld.nr.x)) < 0.99) return false;
          return ld.bloq.some((b) => { const t = tpEsq(b.o.tipo), pe = b.o.peit != null ? +b.o.peit : t.peit, al = b.o.alt || t.alt; return b.s0 < s0 + hL && b.s1 > s0 - hL && pe < 2.2 && pe + al > 1.5; });
        });
        if (refO && !tapaJanela) todos.push({ nota: 1, pc: { tipo: "peca", peca: pid, x: refO.pc.x, y: refO.pc.y, ang: refO.pc.ang, ...(def.variavel || []).includes("L") ? { larg: tpPecaDims(refO.pc).L } : {} }, ce: refO.centro });
        continue;
      }
      // peça solta (mesa, ilha, carro): numa malha de 10 cm, alinhada com o lado comprido do cômodo
      if (def.solta) {
        const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y), bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);
        const angs = bx1 - bx0 >= by1 - by0 ? [Math.PI / 2, 0] : [0, Math.PI / 2];
        for (const ang of angs) for (let x = bx0 + 0.05; x < bx1; x += 0.1) for (let y = by0 + 0.05; y < by1; y += 0.1) {
          const ux = Math.cos(ang), uy = Math.sin(ang), pc = { tipo: "peca", peca: pid, x: x - ux * def.P / 2, y: y - uy * def.P / 2, ang };
          todos.push({ nota: alt + nota0(pc, { x, y }, null, 0, 0, def.L, def) - (ang === angs[0] ? 0 : 0.3), pc, ce: { x, y } });
        }
        continue;
      }
      for (const ld of lados) {
        const livres = []; let ini = 0;
        const bl = ld.bloq.filter((b) => tpAberturaBloqueia(b.o, enc)).map((b) => [b.s0, b.s1]).sort((a, b) => a[0] - b[0]);
        for (const [x0, x1] of bl) { if (x0 > ini) livres.push([ini, x0]); ini = Math.max(ini, x1); }
        if (ini < ld.L) livres.push([ini, ld.L]);
        const ang = Math.atan2(ld.nr.y, ld.nr.x);
        for (const [x0, x1] of livres) {
          // box de parede a parede na parede do fundo (até 1,60 m); bancadas
          // diminuem (largura e fundo) até a medida mínima para caber
          const vaoBox = pid === "chuveiro" && x0 < 0.01 && x1 > ld.L - 0.01 && ld.L >= (def.min || 0.7) && ld.L <= 1.6;
          const larguras = [def.L];
          if (def.min) for (let Lx = Math.round((def.L - 0.05) * 20) / 20; Lx >= def.min - 1e-9; Lx -= 0.05) larguras.push(Math.round(Lx * 100) / 100);
          if (vaoBox) larguras.unshift(ld.L);
          for (const Lp of larguras) for (const Pp of profs) for (let s = x0 + Lp / 2; s <= x1 - Lp / 2 + 1e-9; s += Lp === ld.L && vaoBox ? 1 : 0.025) {
            const ehVao = vaoBox && Math.abs(Lp - ld.L) < 1e-9;
            const pc = { tipo: "peca", peca: pid, x: ld.P0.x + ld.u.x * s, y: ld.P0.y + ld.u.y * s, ang, ...(Lp !== def.L ? { larg: Math.round(Lp * 1000) / 1000 } : {}), ...(Pp !== def.P ? { prof: Pp } : {}), ...(ehVao ? { vao: true } : {}) };
            const ce = { x: pc.x + ld.nr.x * Pp / 2, y: pc.y + ld.nr.y * Pp / 2 };
            const menor = def.L - Math.min(def.L, Lp) + (def.P - Pp), extra = (pc.vao ? 0.3 : 0) - 3 * menor;   // box na largura toda é melhor; bancada menor é pior
            todos.push({ nota: alt + extra + nota0(pc, ce, ld, s, x0, Lp, def), pc, ce });
          }
        }
      }
    }
    todos.sort((a, b) => b.nota - a.nota);
    const out = [];
    for (const t of todos) {
      const c = tpPecaContorno(t.pc), dA = tpPecaDef(t.pc.peca);
      if (!c.every(dentro)) continue;
      if (!dA.aereo && zonas.some((z) => tpConvexosSobrepoem(c, z))) continue;
      // guarda-roupa: 60 cm livres na frente para abrir as portas
      const cf = dA.frente ? tpPecaContorno({ ...t.pc, prof: tpPecaDims(t.pc).P + dA.frente }) : c;
      if (ocup.some((o) => !dA.aereo && !tpPecaDef(o.peca).aereo && (tpConvexosSobrepoem(c, o.c, tpFolgaPecas(t.pc.peca, o.peca)) || (dA.frente && tpConvexosSobrepoem(cf, o.c)) || (o.cf && tpConvexosSobrepoem(c, o.cf))))) continue;
      out.push({ ...t, c, cf: dA.frente ? cf : null }); if (out.length >= quantas) break;
    }
    return out;
  };
  // busca com volta: experimenta as melhores posições de cada peça e fica com
  // o arranjo que põe mais peças — box e vaso valem mais que o lavatório —
  // e, no empate, o de melhor posição
  // o que já está no cômodo conta (dois criados no kit e um já posto → falta um)
  const ja = {}; ocupado.forEach((o) => { ja[o.peca] = (ja[o.peca] || 0) + 1; });
  const itens = kit.filter((it) => { const k = ja[it.peca] ? it.peca : it.alt && ja[it.alt] ? it.alt : null; if (k) { ja[k]--; return false; } return true; });
  const busca = (k, ocup) => {
    if (k >= itens.length) return { pos: [], n: 0, nota: 0 };
    // a última peça só precisa da melhor posição que sobrou; as outras experimentam várias
    // (as peças principais — peso 2 ou mais — experimentam várias; as que vêm ao lado delas, só a melhor)
    const cs = candidatos(itens[k], ocup, k === itens.length - 1 || (itens[k].peso || 1) < 2 ? 1 : k === 0 ? 12 : 40);
    let melhor = busca(k + 1, ocup);   // esta peça não cabe (ou fica de fora)
    melhor = { pos: [null, ...melhor.pos], n: melhor.n, nota: melhor.nota };
    const peso = itens[k].peso || 1, todos = itens.slice(k).reduce((t, it) => t + (it.peso || 1), 0);
    for (const c of cs) {
      const r = busca(k + 1, [...ocup, { peca: c.pc.peca, pc: c.pc, c: c.c, centro: c.ce, cf: c.cf }]);
      if (r.n + peso > melhor.n || (r.n + peso === melhor.n && r.nota + c.nota > melhor.nota + 1e-9)) melhor = { pos: [c, ...r.pos], n: r.n + peso, nota: r.nota + c.nota };
      if (melhor.n === todos && k > 0) break;   // já pôs tudo daqui para frente
    }
    return melhor;
  };
  const res = busca(0, ocupado), pecas = [], falta = [];
  itens.forEach((it, k) => {
    const c = res.pos[k];
    if (!c) { if (!it.opcional) falta.push(it.peca); return; }
    pecas.push({ tipo: "peca", id: "pc" + Date.now().toString(36) + pecas.length, peca: c.pc.peca, x: r3(c.pc.x), y: r3(c.pc.y), ang: Math.round(c.pc.ang * 1e6) / 1e6, ...(c.pc.larg ? { larg: c.pc.larg } : {}), ...(c.pc.prof ? { prof: c.pc.prof } : {}), ...(c.pc.vao ? { vao: true } : {}) });
  });
  return { comodo, pecas, falta };
}

// ---- Luminotécnico (fase Executivo → Luminotécnico) ----
// Pontos de luz no teto e interruptores ficam em areas: { tipo: "luz", x, y,
// va, cmd, amb } e { tipo: "interruptor", x, y, ang, cmd, paralelo, amb }.
// cmd é a letra do comando (o interruptor "a" acende as luzes "a").
// Só aparecem e só se editam na subfase Luminotécnico do Executivo.
const TP_SUBFASES_EXEC = [{ id: "arquitetura", rotulo: "Arquitetura" }, { id: "luminotecnico", rotulo: "Luminotécnico", dica: "Pontos de luz e interruptores (NBR 5410)" }];
const tpEhLum = (a) => !!a && (a.tipo === "luz" || a.tipo === "interruptor");
// NBR 5410, 9.5.2.1.2: até 6 m², 100 VA; acima, 100 VA + 60 VA a cada 4 m² inteiros
const tpVaIluminacao = (A) => (A <= 6 + 1e-9 ? 100 : 100 + 60 * Math.floor((A - 6) / 4 + 1e-9));
const TP_LETRAS_CMD = "abcdefghijklmnopqrstuvwxyz";
// portas (e vãos) de um ambiente: em cada lado do contorno, as aberturas das
// paredes que coincidem com ele; com a face interna, o sentido do lado e a
// normal para dentro do cômodo
function tpPortasDoAmbiente(amb, paredes) {
  const pts = amb.pts || [], n = pts.length, out = [];
  for (let k = 0; k < n; k++) {
    const P0 = pts[k], P1 = pts[(k + 1) % n], L = Math.hypot(P1.x - P0.x, P1.y - P0.y); if (L < 0.2) continue;
    const u = { x: (P1.x - P0.x) / L, y: (P1.y - P0.y) / L }, m = { x: (P0.x + P1.x) / 2, y: (P0.y + P1.y) / 2 };
    let nr = { x: -u.y, y: u.x }; if (!tpDentroPoli({ x: m.x + nr.x * 0.05, y: m.y + nr.y * 0.05 }, pts)) nr = { x: u.y, y: -u.x };
    for (const w of paredes || []) {
      const Lw = tpLen(w); if (!Lw || !(w.ab || []).length) continue;
      const uw = { x: (w.b.x - w.a.x) / Lw, y: (w.b.y - w.a.y) / Lw };
      if (Math.abs(uw.x * u.y - uw.y * u.x) > 0.02) continue;
      const dl = Math.abs((P0.x - w.a.x) * uw.y - (P0.y - w.a.y) * uw.x); if (Math.abs(dl - (w.t || 0.14) / 2) > 0.05) continue;
      for (const o of w.ab) {
        if (tpEsq(o.tipo).cat === "J") continue;
        const c = { x: w.a.x + uw.x * o.x, y: w.a.y + uw.y * o.x }, s = (c.x - P0.x) * u.x + (c.y - P0.y) * u.y, h = (o.larg || 0) / 2;
        if (s + h <= 0 || s - h >= L) continue;
        out.push({ o, w, uw, P0, u, nr, L, s, h });
      }
    }
  }
  return out;
}
// Tipos de ponto (legenda da prancha de referência): spot embutido no teto,
// spot duplo (uma luminária, dois focos), ponto no teto (plafon/pendente),
// spot de solo, arandela na parede (h = 2,00 m) e fita de LED (linha: x,y → x2,y2).
// va = carga do ponto para o quadro (a NBR 5410 ainda exige o mínimo do cômodo).
const TP_TIPOS_LUZ = {
  spot: { nome: "Spot embutido no teto", va: 10 }, duplo: { nome: "Spot duplo", va: 20 }, plafon: { nome: "Ponto de luz no teto", va: 60 },
  solo: { nome: "Spot de solo", va: 10 }, arandela: { nome: "Arandela (h = 2,00 m)", va: 20 }, fita: { nome: "Fita de LED", va: 10, porMetro: true },
};
const TP_ESP_MAX_LUZ = 2.0;   // espaçamento máximo entre pontos (regra do escritório)
// Cálculo base: n peças iguais num trecho D, pontas com metade do espaçamento
function tpCalculoBase(D, max = TP_ESP_MAX_LUZ, nMin = 1) {
  const n = Math.max(nMin, Math.ceil(D / max - 1e-9)), s = D / n;
  return Array.from({ length: n }, (_, k) => s / 2 + k * s);
}
// Maior retângulo livre (alinhado aos eixos) dentro do cômodo, fora dos
// obstáculos: a "área de circulação" onde os pontos se distribuem
function tpRetLivre(pts, obst, passo = 0.05) {
  const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y), x0 = Math.min(...xs), y0 = Math.min(...ys);
  const nx = Math.max(1, Math.round((Math.max(...xs) - x0) / passo)), ny = Math.max(1, Math.round((Math.max(...ys) - y0) / passo));
  const livre = (i, j) => { const q = { x: x0 + (i + 0.5) * passo, y: y0 + (j + 0.5) * passo }; return tpDentroPoli(q, pts) && !obst.some((o) => tpDentroPoli(q, o)); };
  const h = new Array(nx).fill(0); let best = null;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) h[i] = livre(i, j) ? h[i] + 1 : 0;
    const st = [];
    for (let i = 0; i <= nx; i++) {
      const hi = i < nx ? h[i] : 0; let ini = i;
      while (st.length && st[st.length - 1][1] >= hi) { const [k, hk] = st.pop(); const a = hk * (i - k); if (!best || a > best.a) best = { a, i0: k, i1: i, j1: j + 1, j0: j + 1 - hk }; ini = k; }
      st.push([ini, hi]);
    }
  }
  if (!best || !best.a) return null;
  return { x0: x0 + best.i0 * passo, x1: x0 + best.i1 * passo, y0: y0 + best.j0 * passo, y1: y0 + best.j1 * passo };
}
// malha pelo cálculo base num retângulo (linha única quando o lado curto tem até 1,50 m)
function tpMalhaBase(r) {
  const Lx = r.x1 - r.x0, Ly = r.y1 - r.y0;
  const xs = Lx <= 1.5 && Ly > Lx ? [Lx / 2] : tpCalculoBase(Lx), ys = Ly <= 1.5 && Lx >= Ly ? [Ly / 2] : tpCalculoBase(Ly);
  return xs.flatMap((x) => ys.map((y) => ({ x: r.x0 + x, y: r.y0 + y })));
}
// Cortineiros de um cômodo: em cada parede com janela (ou porta de correr), a
// linha da fita, de ponta a ponta, a 0,10 m da face (meio do cortineiro de 0,20 m)
const TP_PROF_CORTINEIRO = 0.2;
function tpCortineiros(pts, paredes) {
  const n = pts.length, out = [], ehJ = (o) => tpEsq(o.tipo).cat === "J" || o.tipo === "porta_correr", k0 = TP_PROF_CORTINEIRO / 2;
  for (let k = 0; k < n; k++) {
    const P0 = pts[k], P1 = pts[(k + 1) % n], L = Math.hypot(P1.x - P0.x, P1.y - P0.y); if (L < 0.5) continue;
    const u = { x: (P1.x - P0.x) / L, y: (P1.y - P0.y) / L }, m = { x: (P0.x + P1.x) / 2, y: (P0.y + P1.y) / 2 };
    let nr = { x: -u.y, y: u.x }; if (!tpDentroPoli({ x: m.x + nr.x * 0.05, y: m.y + nr.y * 0.05 }, pts)) nr = { x: u.y, y: -u.x };
    const tem = (paredes || []).some((w) => { const Lw = tpLen(w); if (!Lw || !(w.ab || []).some(ehJ)) return false;
      const uw = { x: (w.b.x - w.a.x) / Lw, y: (w.b.y - w.a.y) / Lw }; if (Math.abs(uw.x * u.y - uw.y * u.x) > 0.02) return false;
      const dl = Math.abs((P0.x - w.a.x) * uw.y - (P0.y - w.a.y) * uw.x); if (Math.abs(dl - (w.t || 0.14) / 2) > 0.05) return false;
      return w.ab.some((o) => { if (!ehJ(o)) return false; const c = { x: w.a.x + uw.x * o.x, y: w.a.y + uw.y * o.x }, s = (c.x - P0.x) * u.x + (c.y - P0.y) * u.y; return s > 0 && s < L; }); });
    if (tem) out.push([{ x: P0.x + nr.x * k0 + u.x * 0.05, y: P0.y + nr.y * k0 + u.y * 0.05 }, { x: P1.x + nr.x * k0 - u.x * 0.05, y: P1.y + nr.y * k0 - u.y * 0.05 }]);
  }
  return out;
}
// fita embaixo do armário aéreo, na borda da frente, iluminando a bancada
function tpFitaArmario(a) { const d = tpPecaDims(a); return [tpPecaPonto(a, -d.L / 2 + 0.05, d.P - 0.05), tpPecaPonto(a, d.L / 2 - 0.05, d.P - 0.05)]; }
// Cômodo que já tem luz: só as fitas que faltam (cortineiro e armário aéreo),
// sem mexer no resto. A letra nova entra nos interruptores das portas.
// → { novas: [luz…], cmds: { idDoInterruptor: "a,b,…" } }
function tpCompletarFitas(amb, paredes, areas, letra) {
  const pts = amb.pts || [], r3 = (x) => Math.round(x * 1000) / 1000, novas = [], cmds = {}; if (pts.length < 3) return { novas, cmds };
  const doAmb = (areas || []).filter((a) => tpEhLum(a) && (a.amb ? a.amb === amb.id : tpDentroPoli(a, pts))), fitas = doAmb.filter((a) => a.tipoLuz === "fita" && a.x2 != null);
  const falta = ([p, q]) => { const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; return !fitas.some((f) => !f.nicho && tpDistSeg(m, { x: f.x, y: f.y }, { x: f.x2, y: f.y2 }) < 0.15); };
  const aereos = (areas || []).filter((a) => a.tipo === "peca" && a.peca === "armario_aereo" && tpDentroPoli(tpCentro(tpPecaContorno(a)), pts)).map(tpFitaArmario);
  for (const [marca, segs] of [["armario", aereos], ["cortineiro", tpCortineiros(pts, paredes)]]) {
    const fs = segs.filter(falta); if (!fs.length) continue;
    const ja = fitas.find((f) => f[marca]), l = ja ? ja.cmd : letra();
    fs.forEach(([p, q]) => novas.push({ tipo: "luz", id: "lz" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), tipoLuz: "fita", x: r3(p.x), y: r3(p.y), x2: r3(q.x), y2: r3(q.y), va: Math.max(10, Math.round(Math.hypot(q.x - p.x, q.y - p.y) * 10)), cmd: l, amb: amb.id || null, [marca]: true }));
    if (!ja) for (const it of doAmb) if (it.tipo === "interruptor" && !it.cabeceira) cmds[it.id] = [cmds[it.id] || it.cmd, l].filter(Boolean).join(",");
  }
  return { novas, cmds };
}
// Lança o luminotécnico de um ambiente pelas regras do escritório (documento
// "Regras do luminotécnico"): usa a mobília e as louças desenhadas. letra()
// dá a próxima letra de comando livre. → { luzes, interruptores, semPorta, va, area }
function tpLancarLuminotecnico(amb, paredes, areas, letra) {
  const pts = amb.pts || []; if (pts.length < 3) return { luzes: [], interruptores: [], semPorta: false };
  if (typeof letra === "string") { const l0 = letra; let k = 0; letra = () => (k++ ? l0 + k : l0); }
  const r3 = (x) => Math.round(x * 1000) / 1000, A = tpAreaPoli(pts), comodo = tpComodoDoNome(amb.nome || "");
  const id0 = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const noCom = (areas || []).filter((a) => a.tipo === "peca" && tpDentroPoli(tpCentro(tpPecaContorno(a)), pts));
  const de = (id) => noCom.filter((a) => a.peca === id), um = (id) => de(id)[0];
  const piso = noCom.filter((a) => !tpPecaDef(a.peca).aereo);
  const obst = piso.map((a) => { const c = tpCentro(tpPecaContorno(a)), o = tpPecaContorno(a); return o.map((q) => { const dx = q.x - c.x, dy = q.y - c.y, d = Math.hypot(dx, dy) || 1; return { x: q.x + dx / d * 0.07, y: q.y + dy / d * 0.07 }; }); });
  const luzes = [], cmds = [];
  const nova = (tipo, q, cmd, extra = {}) => { luzes.push({ tipo: "luz", id: "lz" + id0 + luzes.length, tipoLuz: tipo, x: r3(q.x), y: r3(q.y), va: TP_TIPOS_LUZ[tipo].va, cmd, amb: amb.id || null, ...extra }); };
  const fita = (p1, p2, cmd, extra = {}) => { const L = Math.hypot(p2.x - p1.x, p2.y - p1.y); luzes.push({ tipo: "luz", id: "lz" + id0 + luzes.length, tipoLuz: "fita", x: r3(p1.x), y: r3(p1.y), x2: r3(p2.x), y2: r3(p2.y), va: Math.max(10, Math.round(L * 10)), cmd, amb: amb.id || null, ...extra }); };
  const cmd = (nome) => { const l = letra(); cmds.push({ l, nome }); return l; };
  const em = (a, la, lb) => tpPecaPonto(a, la, lb), dims = (a) => tpPecaDims(a);
  const sobreMovel = (q, ids) => noCom.some((a) => ids.includes(a.peca) && tpDentroPoli(q, tpPecaContorno(a)));
  const malhaCirc = (cmdL, grupo, evitar = []) => {
    const r = tpRetLivre(pts, obst); if (!r) return;
    for (const q of tpMalhaBase(r)) if (tpDentroPoli(q, pts) && !sobreMovel(q, evitar)) nova("spot", q, cmdL, { grupo });
  };
  const ehQuarto = ["dormitorio", "suite", "suiteMaster"].includes(comodo), ehBanho = ["wc", "wcSuite", "wcSuiteMaster", "lavabo", "lavaboLazer"].includes(comodo);
  const ehSala = ["living", "salaTV", "areaLazer"].includes(comodo) || !!um("sofa"), ehJantar = comodo === "salaJantar" || !!um("mesa_jantar");
  if (ehQuarto) {
    const cama = um("cama_casal") || um("cama_solteiro");
    if (cama) {
      // ponto no teto: no eixo da cama, no meio entre a parede da cabeceira e a da frente
      const ux = Math.cos(cama.ang), uy = Math.sin(cama.ang), q0 = { x: cama.x + ux * 0.05, y: cama.y + uy * 0.05 };
      const frente = tpRaioParede(paredes, q0, { x: ux, y: uy }, 12);
      nova("plafon", frente ? { x: q0.x + ux * (frente / 2 - 0.025), y: q0.y + uy * (frente / 2 - 0.025) } : em(cama, 0, dims(cama).P), cmd("ponto central"));
    } else nova("plafon", tpCentro(pts), cmd("ponto central"));
    const gr = de("guarda_roupa");
    if (gr.length) { const l = cmd("guarda-roupa"); gr.forEach((g, gi) => { const d = dims(g); for (const a of tpCalculoBase(d.L)) nova("spot", em(g, -d.L / 2 + a, d.P + 0.2), l, { grupo: "gr" + gi }); }); }
    const cr = de("criado");
    if (cr.length) { const l = cmd("criados-mudos"); cr.forEach((c) => nova("spot", em(c, 0, dims(c).P / 2), l)); }
  } else if (ehBanho) {
    const lav = um("lavatorio"), vaso = um("vaso"), box = um("chuveiro");
    const l = cmd("banheiro");
    if (lav) { const d = dims(lav); for (const a of tpCalculoBase(d.L, TP_ESP_MAX_LUZ, 2)) nova("spot", em(lav, -d.L / 2 + a, d.P / 2), l, { grupo: "lav" }); }
    let qv = null;
    if (vaso) {
      // na reta do vaso, no meio entre o vaso e a parede da frente
      const ux = Math.cos(vaso.ang), uy = Math.sin(vaso.ang), P = dims(vaso).P, q0 = { x: vaso.x + ux * P, y: vaso.y + uy * P };
      const fr = tpRaioParede(paredes, q0, { x: ux, y: uy }, 6);
      qv = fr != null ? { x: q0.x + ux * fr / 2, y: q0.y + uy * fr / 2 } : em(vaso, 0, P / 2);
      nova("spot", qv, l, { grupo: "vb" });
    }
    if (box) {
      // centralizado na largura do box (o lado menor); no lado comprido,
      // alinhado com o ponto do vaso quando a reta dele passa dentro do box
      const { L: Lb, P: Pb } = dims(box), ub = { x: Math.cos(box.ang), y: Math.sin(box.ang) };
      let la = 0, lb = Pb / 2;
      if (qv) {
        const dx = qv.x - box.x, dy = qv.y - box.y, va = -dx * ub.y + dy * ub.x, vb = dx * ub.x + dy * ub.y;
        if (Lb >= Pb - 1e-6) { if (Math.abs(va) < Lb / 2 - 0.15) la = va; } else if (vb > 0.15 && vb < Pb - 0.15) lb = vb;
      }
      const q = em(box, la, lb);
      nova("spot", q, l, { grupo: "vb" });
      // fita de LED no nicho de shampoo (parede do chuveiro, no meio do box)
      const d = dims(box), w = Math.min(0.6, d.L - 0.2);
      fita(em(box, -w / 2, 0.06), em(box, w / 2, 0.06), cmd("nicho do box"), { nicho: true });
    }
    if (!lav && !vaso && !box) malhaCirc(l, "geral");
  } else {
    if (ehSala) {
      const sofa = um("sofa"), rack = um("rack");
      if (sofa && rack) {
        // spot duplo no centro do retângulo que envolve sofá e TV
        const c = [...tpPecaContorno(sofa), ...tpPecaContorno(rack)], xs = c.map((p) => p.x), ys = c.map((p) => p.y);
        let q = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
        // nunca em cima do sofá nem da TV: vai para o meio da área livre
        if (sobreMovel(q, ["sofa", "rack"])) { const r = tpRetLivre(pts, obst); if (r) q = { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 }; }
        nova("duplo", q, cmd("sala de TV"));
      }
      const mc = de("mesa_canto");
      if (mc.length) { const l = cmd("mesas de canto"); mc.forEach((m) => nova("spot", em(m, 0, dims(m).P / 2), l)); }
      if (!sofa && !ehJantar) malhaCirc(cmd("geral"), "geral");
    }
    if (ehJantar) {
      const mesa = um("mesa_jantar");
      if (mesa) nova("plafon", tpCentro(tpPecaContorno(mesa)), cmd("mesa de jantar"));
      else malhaCirc(cmd("geral"), "geral");
    }
    const pia = um("pia"), ilha = um("ilha");
    if (comodo === "cozinha" || pia || ilha) {
      malhaCirc(cmd("cozinha"), "coz");
      if (ilha) { const d = dims(ilha), l = cmd("ilha"); for (const a of tpCalculoBase(d.L, 0.8)) nova("plafon", em(ilha, -d.L / 2 + a, d.P / 2), l, { grupo: "ilha" }); }
      const aa = de("armario_aereo");
      if (aa.length) { const l = cmd("fita sob o armário"); aa.forEach((a) => { const [p1, p2] = tpFitaArmario(a); fita(p1, p2, l, { armario: true }); }); }
    }
    if (comodo === "garagem") {
      const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
      for (const q of tpMalhaBase({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) })) if (tpDentroPoli(q, pts)) nova("spot", q, luzes.length ? luzes[luzes.length - 1].cmd : cmd("garagem"), { grupo: "gar" });
    } else if (comodo === "jardim") nova("solo", tpCentro(pts), cmd("jardim"));
    else if (!luzes.length) malhaCirc(cmd("geral"), "geral");
  }
  // cortineiro: em todo cômodo com janela, de ponta a ponta da parede, com fita de LED indireta
  const cort = tpCortineiros(pts, paredes);
  if (cort.length) { const lc = cmd("cortineiro"); cort.forEach(([p1, p2]) => fita(p1, p2, lc, { cortineiro: true })); }
  // interruptores: do lado da fechadura, a 15 cm do batente, na face interna;
  // a caixa da porta comanda tudo do cômodo (menos a cabeceira, que tem a dela)
  const letrasPorta = cmds.filter((c) => c.nome !== "criados-mudos").map((c) => c.l).join(",") || (cmds[0] && cmds[0].l) || letra();
  // com duas portas ou mais, o interruptor fica só nas que vêm de passagem
  // (sala, cozinha, hall, rua): a porta de um quarto, banheiro ou closet que
  // dá para cá não leva o interruptor deste cômodo (eles têm o deles lá dentro)
  const TERMINAIS = ["dormitorio", "suite", "suiteMaster", "wc", "wcSuite", "wcSuiteMaster", "lavabo", "lavaboLazer", "closet", "closetSuite", "deposito"];
  const ambs = (areas || []).filter((a) => a.tipo === "ambiente" && a.pts && a.pts.length >= 3 && a !== amb && a.id !== amb.id);
  const todasPortas = tpPortasDoAmbiente(amb, paredes);
  const doOutroLado = (pt) => { const c = { x: pt.w.a.x + pt.uw.x * pt.o.x, y: pt.w.a.y + pt.uw.y * pt.o.x }, d = (pt.w.t || 0.14) / 2 + 0.15, q = { x: c.x - pt.nr.x * d, y: c.y - pt.nr.y * d }; return ambs.find((a) => tpDentroPoli(q, a.pts)) || null; };
  const deEntrada = todasPortas.filter((pt) => { const o2 = doOutroLado(pt); return !o2 || !TERMINAIS.includes(tpComodoDoNome(o2.nome || "")); });
  const portas = todasPortas.length > 1 ? (deEntrada.length ? deEntrada : todasPortas.slice(0, 1)) : todasPortas, interruptores = [];
  portas.forEach((pt, k) => {
    const { o, w, uw, u, nr, L } = pt, md = o.mao || 1, giro = tpGiro(o.tipo);
    const nW = { x: -uw.y, y: uw.x }, sNr = nW.x * nr.x + nW.y * nr.y >= 0 ? 1 : -1, hw = (w.t || 0.14) / 2;
    const lados = [giro && md < 0 ? -1 : 1, giro && md < 0 ? 1 : -1];
    let q = null, ang = Math.atan2(nr.y, nr.x);
    for (const lado of lados) {
      const sw = o.x + lado * ((o.larg || 0) / 2 + 0.15), c = { x: w.a.x + uw.x * sw + nW.x * sNr * hw, y: w.a.y + uw.y * sw + nW.y * sNr * hw };
      const se = (c.x - pt.P0.x) * u.x + (c.y - pt.P0.y) * u.y;
      const outra = (w.ab || []).some((x) => x !== o && Math.abs(x.x - sw) < (x.larg || 0) / 2 + 0.05);
      const atras = piso.some((a) => tpDentroPoli({ x: c.x + nr.x * 0.1, y: c.y + nr.y * 0.1 }, tpPecaContorno(a)));
      if (se > 0.05 && se < L - 0.05 && sw > 0.05 && sw < tpLen(w) - 0.05 && !outra && !atras) { q = c; break; }
    }
    if (!q) {
      for (const lado of lados) {
        const sgU = (uw.x * u.x + uw.y * u.y) >= 0 ? lado : -lado, se = sgU > 0 ? L : 0, canto = { x: pt.P0.x + u.x * se, y: pt.P0.y + u.y * se };
        const c = { x: canto.x + nr.x * 0.15, y: canto.y + nr.y * 0.15 }, teste = { x: c.x - u.x * sgU * 0.03, y: c.y - u.y * sgU * 0.03 };
        if (tpDentroPoli(teste, pts)) { q = c; ang = Math.atan2(-u.y * sgU, -u.x * sgU); break; }
      }
    }
    if (!q) return;
    interruptores.push({ tipo: "interruptor", id: "it" + id0 + k, x: r3(q.x), y: r3(q.y), ang: Math.round(ang * 1e6) / 1e6, cmd: letrasPorta, paralelo: false, amb: amb.id || null });
  });
  // quarto de casal: paralelo na cabeceira, ao lado de cada criado-mudo (ponto central + criados)
  const casal = um("cama_casal");
  if (ehQuarto && casal) {
    const lc = cmds.find((c) => c.nome === "ponto central"), lcr = cmds.find((c) => c.nome === "criados-mudos");
    const dC = dims(casal), lados = de("criado").length ? de("criado") : [];
    for (const sg of [-1, 1]) {
      const cr = lados.find((c) => ((c.x - casal.x) * -Math.sin(casal.ang) + (c.y - casal.y) * Math.cos(casal.ang)) * sg > 0);
      const la = cr ? sg * (dC.L / 2 + dims(cr).L + 0.1) : sg * (dC.L / 2 + 0.15), q = em(casal, la, 0);
      interruptores.push({ tipo: "interruptor", id: "it" + id0 + "c" + sg, x: r3(q.x), y: r3(q.y), ang: Math.round(casal.ang * 1e6) / 1e6, cmd: [lc && lc.l, lcr && lcr.l].filter(Boolean).join(","), paralelo: true, amb: amb.id || null, cabeceira: true });
    }
  }
  // paralelo: letra comandada por mais de uma caixa
  const usos = {}; interruptores.forEach((it) => it.cmd.split(",").forEach((l) => { usos[l] = (usos[l] || 0) + 1; }));
  interruptores.forEach((it) => { it.paralelo = it.cmd.split(",").some((l) => usos[l] > 1); });
  const va = tpVaIluminacao(A);
  return { luzes, interruptores, semPorta: !todasPortas.length, va, area: A, comandos: cmds };
}
// Distribuir à mão: os dois cliques são as pontas do trecho (linha) ou os
// cantos opostos (area). Cálculo base; qtd fixa a quantidade na linha.
// → { pts, s } (s = maior espaçamento entre pontos, em m)
function tpDistribuirLuz(a, b, modo = "linha", qtd = 0) {
  const r3 = (x) => Math.round(x * 1000) / 1000;
  if (modo === "area") {
    const Lx = Math.abs(b.x - a.x), Ly = Math.abs(b.y - a.y); if (Lx < 0.1 || Ly < 0.1) return { pts: [], s: 0 };
    const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), xs = tpCalculoBase(Lx), ys = tpCalculoBase(Ly);
    return { pts: ys.flatMap((y) => xs.map((x) => ({ x: r3(x0 + x), y: r3(y0 + y) }))), s: Math.max(Lx / xs.length, Ly / ys.length) };
  }
  const D = Math.hypot(b.x - a.x, b.y - a.y); if (D < 0.1) return { pts: [], s: 0 };
  const n = Math.round(+qtd) || 0, ds = n > 0 ? Array.from({ length: n }, (_, k) => (k + 0.5) * D / n) : tpCalculoBase(D);
  return { pts: ds.map((d) => ({ x: r3(a.x + (b.x - a.x) * d / D), y: r3(a.y + (b.y - a.y) * d / D) })), s: D / ds.length };
}
// Cotas dos pontos de luz: do centro do ponto até a parede ou o elemento fixo
// ao lado (bancada, lavatório, ilha, guarda-roupa) e entre os pontos do mesmo
// grupo. Não repete: numa malha sai uma linha de cotas em cada direção; ponto
// sozinho na direção mede só até o lado mais perto. Saem do desenho a cada
// vez (mexeu no ponto, a cota muda). → [{ a, b, d, lado }]
const TP_FIXOS_COTA_LUZ = ["lavatorio", "pia", "bancada", "ilha", "guarda_roupa"];
function tpCotasLuz(areas, paredes) {
  const lz = (areas || []).filter((a) => a.tipo === "luz" && a.tipoLuz !== "fita"), out = [];
  const bordas = (areas || []).filter((a) => a.tipo === "peca" && TP_FIXOS_COTA_LUZ.includes(a.peca)).flatMap((a) => { const c = tpPecaContorno(a); return c.map((p, k) => [p, c[(k + 1) % c.length]]); });
  const raio = (p, d) => {
    let best = tpRaioParede(paredes, p, d, 15);
    for (const [q, w] of bordas) {
      const ex = w.x - q.x, ey = w.y - q.y, den = d.x * ey - d.y * ex; if (Math.abs(den) < 1e-9) continue;
      const t = ((q.x - p.x) * ey - (q.y - p.y) * ex) / den, k = ((q.x - p.x) * d.y - (q.y - p.y) * d.x) / den;
      if (t > 0.02 && k >= -1e-6 && k <= 1 + 1e-6 && t <= 15 && (best == null || t < best)) best = t;
    }
    return best;
  };
  const grupos = new Map(); lz.forEach((a, i) => { const k = a.grupo ? (a.amb || "") + "|" + a.grupo : "#" + i; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(a); });
  for (const g of grupos.values()) {
    // direções: as do cômodo (o lado mais comprido dele), para casa girada
    const amb = areas.find((x) => x.tipo === "ambiente" && x.pts && x.pts.length >= 3 && (g[0].amb ? x.id === g[0].amb : tpDentroPoli(g[0], x.pts)));
    let an = 0;
    if (amb) { let L0 = 0; amb.pts.forEach((p, k) => { const q = amb.pts[(k + 1) % amb.pts.length], L = Math.hypot(q.x - p.x, q.y - p.y); if (L > L0) { L0 = L; an = Math.atan2(q.y - p.y, q.x - p.x); } }); }
    an -= Math.round(an / (Math.PI / 2)) * (Math.PI / 2); if (Math.abs(an) < 0.002) an = 0;
    const eixos = [{ x: Math.cos(an), y: Math.sin(an) }, { x: -Math.sin(an), y: Math.cos(an) }];
    for (const e of [0, 1]) {
      const u = eixos[e], v = eixos[1 - e], lado = e ? { x: eixos[0].x, y: eixos[0].y } : { x: eixos[1].x, y: eixos[1].y };
      const ps = g.map((a) => ({ a, s: a.x * u.x + a.y * u.y, t: a.x * v.x + a.y * v.y })).sort((p, q) => p.t - q.t);
      const filas = []; for (const p of ps) { const f = filas[filas.length - 1]; if (f && p.t - f[f.length - 1].t < 0.03) f.push(p); else filas.push([p]); }
      filas.sort((p, q) => q.length - p.length);
      const feitas = [];
      for (const f of filas) {
        if (f.every((p) => feitas.some((s) => Math.abs(s - p.s) < 0.03))) continue;
        f.sort((p, q) => p.s - q.s); feitas.push(...f.map((p) => p.s));
        const P = f[0].a, Q = f[f.length - 1].a, ang = P.tipoLuz === "arandela" ? P.ang : null;
        if (ang != null && Math.abs(Math.cos(ang) * u.x + Math.sin(ang) * u.y) > 0.7) continue;   // arandela: só ao longo da parede
        const d0 = raio(P, { x: -u.x, y: -u.y }), d1 = raio(Q, u), seg = (p, q, d) => { if (d > 0.03) out.push({ a: { x: p.x, y: p.y }, b: { x: q.x, y: q.y }, d, lado: ang != null ? { x: Math.cos(ang), y: Math.sin(ang) } : lado }); };
        const ini = () => seg({ x: P.x - u.x * d0, y: P.y - u.y * d0 }, P, d0), fim = () => seg(Q, { x: Q.x + u.x * d1, y: Q.y + u.y * d1 }, d1);
        if (f.length === 1) { if (d0 != null && (d1 == null || d0 <= d1 + 1e-6)) ini(); else if (d1 != null) fim(); continue; }
        const n0 = out.length;
        if (d0 != null) ini();
        for (let k = 1; k < f.length; k++) seg(f[k - 1].a, f[k].a, f[k].s - f[k - 1].s);
        if (d1 != null) fim();
        // trechos curtos seguidos: o número alterna de lado para não encavalar
        for (let k = n0 + 1; k < out.length; k++) if ((out[k].d < 0.5 || out[k - 1].d < 0.5) && !out[k - 1].outroLado) out[k].outroLado = true;
      }
    }
  }
  return out;
}
// Quantitativo do luminotécnico (tabela da prancha): pontos por tipo, fita em
// metros, caixas de interruptor por número de teclas e o resumo por cômodo.
// listas = as áreas de cada pavimento.
function tpQuantLuz(listas) {
  const tipos = {}, caixas = new Map(), ambientes = [];
  const compr = (a) => Math.hypot((a.x2 ?? a.x) - a.x, (a.y2 ?? a.y) - a.y);
  const soma = (o, a) => { const t = TP_TIPOS_LUZ[a.tipoLuz] ? a.tipoLuz : "plafon", x = o[t] || (o[t] = { qtd: 0, metros: 0, va: 0 }); x.qtd++; x.va += +a.va || 0; if (t === "fita") x.metros += compr(a); };
  for (const ars of listas || []) {
    const lz = (ars || []).filter((a) => a.tipo === "luz"), ams = (ars || []).filter((a) => a.tipo === "ambiente" && a.pts && a.pts.length >= 3), por = new Map();
    for (const a of lz) {
      soma(tipos, a);
      const am = (a.amb && ams.find((x) => x.id === a.amb)) || ams.find((x) => tpDentroPoli(a, x.pts)) || null;
      if (!por.has(am)) por.set(am, {}); soma(por.get(am), a);
    }
    for (const am of ams) if (por.has(am)) ambientes.push({ nome: am.nome || "Ambiente", tipos: por.get(am) });
    if (por.has(null)) ambientes.push({ nome: "Fora de cômodo", tipos: por.get(null) });
    for (const a of ars || []) if (a.tipo === "interruptor") {
      const n = Math.max(1, String(a.cmd || "").split(",").filter(Boolean).length), k = n + (a.paralelo ? "p" : "");
      const c = caixas.get(k) || { teclas: n, paralelo: !!a.paralelo, qtd: 0 }; c.qtd++; caixas.set(k, c);
    }
  }
  const linhas = Object.keys(TP_TIPOS_LUZ).filter((t) => tipos[t]).map((t) => ({ tipo: t, nome: TP_TIPOS_LUZ[t].nome, ...tipos[t], metros: Math.round(tipos[t].metros * 100) / 100 }));
  return { linhas, pontos: linhas.filter((l) => l.tipo !== "fita").reduce((n, l) => n + l.qtd, 0), va: linhas.reduce((n, l) => n + l.va, 0),
    interruptores: [...caixas.values()].sort((a, b) => a.paralelo - b.paralelo || a.teclas - b.teclas), ambientes };
}
// interruptor posto à mão: gruda na face da parede mais próxima (até 0,6 m)
function tpEncaixarNaFace(paredes, p) {
  let best = null;
  for (const w of paredes || []) {
    const L = tpLen(w); if (!L) continue;
    const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, s = Math.max(0, Math.min(L, (p.x - w.a.x) * ux + (p.y - w.a.y) * uy));
    const qx = w.a.x + ux * s, qy = w.a.y + uy * s, d = Math.hypot(p.x - qx, p.y - qy);
    if (d > 0.6 || (best && d >= best.d)) continue;
    const nx = -uy, ny = ux, lado = (p.x - qx) * nx + (p.y - qy) * ny >= 0 ? 1 : -1, h = (w.t || 0.14) / 2;
    best = { d, x: qx + nx * lado * h, y: qy + ny * lado * h, ang: Math.atan2(ny * lado, nx * lado) };
  }
  const r3 = (x) => Math.round(x * 1000) / 1000;
  return best ? { x: r3(best.x), y: r3(best.y), ang: Math.round(best.ang * 1e6) / 1e6, naParede: true } : { x: r3(p.x), y: r3(p.y), ang: 0, naParede: false };
}

// Editor em tela cheia. Elementos: paredes (segmentos) e áreas (contrapiso e
// laje, polígonos). Seleção compartilhada entre planta e 3D: chaves "p3"
// (parede 3) e "a1" (área 1). Ferramentas: Selecionar, Parede, Contrapiso,
// Laje, Mover. Propriedades do que estiver selecionado no menu lateral.
function TpEditor({ projeto, nomeCliente, onAlterar, onVoltar, data, save }) {
  const planRef = useRef(null), v3dRef = useRef(null);
  const planBox = useRef(null), v3dBox = useRef(null), barraRef = useRef(null);
  const [barraAberta, setBarraAberta] = useState(false); // celular: barra de ferramentas aberta
  const asideRef = useRef(null);
  const [painelOculto, setPainelOculto] = useState(false); // desktop: painel suspenso recolhido
  // painel lateral: lista de ferramentas aberta pelo "+" e as fixadas (lembradas neste navegador)
  const [ferrAbertoM, setFerrAbertoM] = useState(false), [ferrAbertoC, setFerrAbertoC] = useState(false); // lista aberta: no menu e na cópia da prancheta
  const [editPav, setEditPav] = useState(false);
  const [obraAberta, setObraAberta] = useState(false); // painel: botão Obra aberto
  // "+" solto na prancheta: posição (fração da área do desenho), lembrada neste navegador
  const [ferrSolta, setFerrSolta] = useState(() => { try { const v = JSON.parse(localStorage.getItem("vicke-projetar-ferr-solta") || "null"); return v && v.x >= 0 && v.y >= 0 ? v : null; } catch (err) { return null; } });
  const [arrasteMais, setArrasteMais] = useState(null);
  const [pavAbertoM, setPavAbertoM] = useState(false), [pavAbertoC, setPavAbertoC] = useState(false);
  const [exibirAberto, setExibirAberto] = useState(false);
  const [tabelasAberto, setTabelasAberto] = useState(false); // botão Tabelas: esquadrias, ambientes e quantitativo // botão Exibir: escala da planta e grade
  const [maisAberto, setMaisAberto] = useState(false); // trilho: ⋯ (projeto, atalhos, suporte, limpar)
  // estrutura (estrutural.jsx, etapa 1): refeita da arquitetura; aqui só os parâmetros
  const [estrutura, setEstrutura] = useState(() => (projeto.estrutura && typeof projeto.estrutura === "object" ? { params: {}, mostrar: true, so3d: false, ...projeto.estrutura } : { ativa: false, params: {}, mostrar: true, so3d: false }));
  const [estAberta, setEstAberta] = useState(false);
  const [estMover, setEstMover] = useState(null); // pilar sendo movido (ferramenta "estMover")
  const [focoEst, setFocoEst] = useState(null);
  const [mostrarGrade, setMostrarGrade] = useState(() => { try { return localStorage.getItem("vicke-projetar-grade") !== "0"; } catch (err) { return true; } });
  const [pavSolta, setPavSolta] = useState(() => { try { const v = JSON.parse(localStorage.getItem("vicke-projetar-pav-solta") || "null"); return v && v.x >= 0 && v.y >= 0 ? v : null; } catch (err) { return null; } });
  const arrastouMais = useRef(false);
  // tela dividida: a segunda vista (3D ou corte) fica à direita, embaixo ou solta
  // numa janela que se arrasta e redimensiona; "trocado" inverte qual é a grande
  const lerTela = () => { try { return JSON.parse(localStorage.getItem("vicke-projetar-tela") || "null") || {}; } catch (err) { return {}; } };
  const [doca, setDoca] = useState(() => { const v = lerTela().doca; return v === "direita" || v === "baixo" || v === "livre" ? v : null; });
  const [fracao, setFracao] = useState(() => { const v = +lerTela().fracao; return v >= 0.2 && v <= 0.8 ? v : 0.5; });
  const [janela, setJanela] = useState(() => { const j = lerTela().janela; return j && j.w > 0.1 && j.h > 0.1 ? j : { x: 0.56, y: 0.5, w: 0.4, h: 0.44 }; });
  const [trocado, setTrocado] = useState(false);
  const telaArea = useRef(null); // painel: detalhes do pavimento (nome, nível, excluir)
  const [dobrasAbertas, setDobrasAbertas] = useState(() => { try { const v = JSON.parse(localStorage.getItem("vicke-projetar-dobras") || "null"); return Array.isArray(v) ? v : []; } catch (err) { return []; } });
  // Pavimentos: lista (id, nome, nível) e o desenho de cada um. O pavimento
  // ativo fica em paredes/areas (o editor inteiro trabalha nele); os outros
  // ficam guardados em dadosPav. O térreo continua também em projeto.paredes/areas.
  const pavIni = useRef(null);
  if (!pavIni.current) {
    const L = Array.isArray(projeto.pavimentos) && projeto.pavimentos.length
      ? [...projeto.pavimentos].sort((a, b) => (a.nivel || 0) - (b.nivel || 0))
      : [{ id: "t", nome: "Térreo", nivel: 0, paredes: projeto.paredes, areas: projeto.areas }];
    pavIni.current = L.map((p) => ({ ...p, paredes: Array.isArray(p.paredes) ? p.paredes : [], areas: Array.isArray(p.areas) ? p.areas : [] }));
  }
  const [pavimentos, setPavimentos] = useState(() => pavIni.current.map(({ paredes, areas, ...m }) => ({ ...m, nivel: +m.nivel || 0 })));
  const [dadosPav, setDadosPav] = useState(() => Object.fromEntries(pavIni.current.map((p) => [p.id, { paredes: p.paredes, areas: p.areas }])));
  const [pavAtivo, setPavAtivo] = useState(() => pavIni.current[0].id);
  const [paredes, setParedes] = useState(() => pavIni.current[0].paredes);
  const [areas, setAreas] = useState(() => pavIni.current[0].areas);
  const [escala, setEscala] = useState(() => (+projeto.escala > 0 ? +projeto.escala : 50)); // escala da planta (1:50): tamanho das anotações
  const [inicio, setInicio] = useState(null);
  const [poli, setPoli] = useState([]);      // pontos do contrapiso/laje em desenho
  const [hover, setHover] = useState(null);
  // pré-seleção (cursor parado em cima): o que o clique vai pegar; Tab troca entre os que estão ali
  const [preSel, setPreSel] = useState(null); // { lista: [chaves], idx }
  const preSelRef = useRef(null); preSelRef.current = preSel;
  const dicaPreRef = useRef(null), preXY = useRef({ x: 0, y: 0 });
  const [esp, setEsp] = useState("14");
  const [alt, setAlt] = useState("2,80");
  const [modo, setModo] = useState("planta"); // planta | ambos | 3d | corte — abre só na planta (térreo)
  const [isMobile, setIsMobile] = useState(typeof window !== "undefined" && window.innerWidth < 768);
  const [menuAberto, setMenuAberto] = useState(false);
  const [confirmarLimpar, setConfirmarLimpar] = useState(false);
  const [ferramenta, setFerramenta] = useState(() => ((projeto.paredes || []).length || (projeto.areas || []).length ? "selecionar" : "parede"));
  const [sel, setSel] = useState([]);
  const [selOutros, setSelOutros] = useState({}); // seleção "no projeto": chaves dos outros pavimentos
  const manterOutros = useRef(false);
  useEffect(() => { if (manterOutros.current) { manterOutros.current = false; return; } setSelOutros((o) => (Object.keys(o).length ? {} : o)); }, [sel, pavAtivo]);
  const [caixa, setCaixa] = useState(null);
  const [erro3d, setErro3d] = useState("");
  const [menuCtx, setMenuCtx] = useState(null); // menu do botão direito { x, y }
  const [digitado, setDigitado] = useState("");  // comprimento digitado durante o traço
  const [verAtalhos, setVerAtalhos] = useState(false);
  const [varsOrc, setVarsOrc] = useState(() => projeto.orcamento || null); // variáveis do orçamento da obra
  const [varsAberto, setVarsAberto] = useState(false);
  // fases: a vista da reforma (menu Fases), a etapa do projeto e o que a vista
  // esconde do pavimento em uso (volta ao trocar de fase e ao gravar)
  const [faseVista, setFaseVista] = useState(() => (TP_FASES_REFORMA.some((x) => x.id === projeto.faseVista) ? projeto.faseVista : "final"));
  // norte da planta (graus, sentido horário a partir do topo) — rumo das fachadas no cálculo do ar-condicionado
  const [norte, setNorte] = useState(() => (projeto.norte != null && projeto.norte !== "" && Number.isFinite(+projeto.norte) ? ((+projeto.norte % 360) + 360) % 360 : null));
  // zona bioclimática (NBR 15220-3) — mínimo de ventilação dos APP (NBR 15575-4)
  const [zonaBio, setZonaBio] = useState(() => (TP_ZONAS_BIO.some((z) => z.id === projeto.zonaBio) ? projeto.zonaBio : null));
  const [etapa, setEtapa] = useState(() => (TP_ETAPAS_PROJETO.some((x) => x.id === projeto.etapa) ? projeto.etapa : null));
  // subfase do Executivo: Arquitetura (o desenho) ou Luminotécnico (só luz e interruptores se editam)
  const [subfase, setSubfase] = useState(() => (projeto.subfase === "luminotecnico" ? "luminotecnico" : "arquitetura"));
  const emLum = etapa === "executivo" && subfase === "luminotecnico";
  const [ocultos, setOcultos] = useState(TP_SEM_OCULTOS);
  const [fasesAberto, setFasesAberto] = useState(false); // trilho: menu Fases aberto
  const [fasesAbertoC, setFasesAbertoC] = useState(false); // prancheta: o selo da fase aberto
  const [ifcAberto, setIfcAberto] = useState(false);   // janela "Arquivos IFC" (os da obra ligada, por fase)
  const [ifcSolto, setIfcSolto] = useState(null);      // sem obra ligada: o IFC lido, para usar no desenho
  const [aviso, setAviso] = useState("");
  const [novoAmbiente, setNovoAmbiente] = useState(null); // { pts, ponto, nome }
  const [dividir, setDividir] = useState(null);           // { ai } enquanto divide um ambiente já criado
  const [modoTraco, setModoTraco] = useState("linha"); // linha | retangulo | arco
  const [ancora, setAncora] = useState(null);          // { ret: p } ou { arcoIni: p, arcoFim: p }
  const [obraId, setObraId] = useState(projeto.obraId || null);
  const sincronizar = true; // o desenho manda: o que ele mede vai sempre para o orçamento da obra
  const [servicoId, setServicoId] = useState(projeto.servicoId || null);
  const [ultimaSinc, setUltimaSinc] = useState(null);
  const [painelObra, setPainelObra] = useState(null); // null, confirmar ou feito
  // 3D mandado ao portal do empreiteiro: "", "enviando", ou o aviso do resultado
  const [portal3d, setPortal3d] = useState("");
  // pranchas em PDF para o portal: { estado: ""|"gerando"|"pronto"|"erro", aviso, url }
  const [pranchas, setPranchas] = useState({ estado: "", aviso: "", url: "" });
  const exportando = useRef(false);
  const [confirmarPav, setConfirmarPav] = useState(null);
  const [vis3d, setVis3d] = useState("todos");
  // 3D: modo "Quantitativo da obra" (cor da etapa do orçamento; o que não entra fica fantasma)
  const [modoQtd, setModoQtd] = useState(false);
  const [qtdOcultas, setQtdOcultas] = useState([]);
  const [qtdLegAberta, setQtdLegAberta] = useState(() => typeof window === "undefined" || window.innerWidth >= 768);
  const [cortes, setCortes] = useState(() => (Array.isArray(projeto.cortes) ? projeto.cortes : [])); // cortes AA, BB… (linha na planta)
  const [verCorte, setVerCorte] = useState(() => (Array.isArray(projeto.cortes) && projeto.cortes[0] ? projeto.cortes[0].id : null));
  const corteRef = useRef(null), corteBox = useRef(null), corteAlvos = useRef([]);
  // cotas no corte: ferramenta (pontos já clicados e o cursor), cota selecionada e o mapa tela → corte
  const [cotaC, setCotaC] = useState(null); // { pts: [{x,y,z}...], hover: {x,y,z} } enquanto desenha
  const [cotaCSel, setCotaCSel] = useState(null); // índice da cota selecionada no corte aberto
  const corteMapa = useRef(null);
  // zoom (roda do mouse / pinça) e arraste do desenho do corte; dx, dy em px CSS
  const corteVista = useRef({ ct: null, z: 1, dx: 0, dy: 0 }), [vistaCorteN, setVistaCorteN] = useState(0), arrasteCorte = useRef(null);  // 3D: todos os pavimentos, até o ativo, ou só o ativo
  const [novaEscada, setNovaEscada] = useState({ forma: "reta", largura: 0.9, giro: 1 }); // opções da próxima escada // id do pavimento a excluir (confirmação)
  const [tipoEsq, setTipoEsq] = useState("porta_giro");  // tipo da próxima porta/janela
  const [novaPeca, setNovaPeca] = useState("vaso");      // próxima peça (louça, bancada…)
  const [previaPeca, setPreviaPeca] = useState(null);    // peça fantasma sob o cursor
  const [previaLum, setPreviaLum] = useState(null);      // ponto de luz / interruptor fantasma sob o cursor
  const [novaLuz, setNovaLuz] = useState("spot");        // tipo do próximo ponto de luz posto à mão
  const [distLuz, setDistLuz] = useState({ modo: "linha", qtd: 0 }); // Distribuir: linha ou área; qtd 0 = automática (máximo 2,00 m)
  const [cotasLuz, setCotasLuz] = useState(true);        // luminotécnico: cotas dos pontos na planta
  const [quantLuz, setQuantLuz] = useState(false);       // janela do quantitativo de pontos
  const [dimsEsq, setDimsEsq] = useState(() => Object.fromEntries(TP_ESQ.map((t) => [t.id, { larg: t.larg, alt: t.alt, peit: t.peit, mat: t.mat }])));
  const [maoEsq, setMaoEsq] = useState(1);               // Espaço troca a ombreira da dobradiça
  const [previaEsq, setPreviaEsq] = useState(null);      // esquadria fantasma sob o cursor
  const historico = useRef([]);
  const futuro = useRef([]);                     // para Refazer
  const ultimaFerramenta = useRef("parede");     // Enter sem nada ativo repete
  const meioClique = useRef(0);                  // duplo clique da rodinha = ajustar
  const three = useRef(null);
  const vista = useRef(null);
  const iconeEq = useRef(null);
  const cotasDes = useRef([]);                     // cotas desenhadas neste quadro (mundo), para o clique
  const alcasEsq = useRef([]);                     // quadradinhos das pontas da esquadria selecionada (px do canvas)
  const ambientesFeitos = useRef(null);
  const sepAnterior = useRef(null);               // linhas de separação da última vez (nome volta ao centro se mudarem)          // último par (paredes → ambientes) já calculado no arraste
  const escGrips = useRef([]);                    // puxadores da escada selecionada (px do canvas)
  const pegCache = useRef(null);                  // contorno da casa da última planta desenhada
  const rotulosEsq = useRef([]);                  // rótulos das esquadrias (código + medidas), px do canvas
  const rotulosParede = useRef([]);              // comprimentos das paredes na planta (px do canvas): selecionar, arrastar, apagar
  const rotulosClic = useRef([]);                // nomes dos ambientes na planta (px do canvas): clicar e arrastar move, clicar de novo edita
  const [editNome, setEditNome] = useState(null);  // { ai, x, y, txt, t } nome de ambiente sendo digitado na planta
  const cotasClic = useRef([]);                  // cotas clicáveis da esquadria selecionada (px do canvas)
  const [editCota, setEditCota] = useState(null); // { x, y, lado, id, txt } cota sendo digitada                  // ícone "EQ" (centralizar) da esquadria selecionada, em px do canvas
  const primeiraVez = useRef(true);

  const espM = Math.max(0.05, (parseFloat(String(esp).replace(",", ".")) || 14) / 100);
  const altM = Math.max(1, parseFloat(String(alt).replace(",", ".")) || 2.8);
  const r3 = (x) => Math.round(x * 1000) / 1000;

  // Gravar o projeto custa (lê e regrava a lista inteira no navegador); num
  // arraste isso acontecia a cada movimento do mouse e travava o desenho.
  // Agora grava 400 ms depois da última mudança, e na saída do editor.
  const gravarPendente = useRef(null);
  useEffect(() => {
    if (primeiraVez.current) { primeiraVez.current = false; return; }
    const ativoInteiro = tpJuntarFase({ paredes, areas }, ocultos);
    const lista = [...pavimentos].sort((a, b) => a.nivel - b.nivel).map((p) => ({ ...p, ...(p.id === pavAtivo ? ativoInteiro : (dadosPav[p.id] || { paredes: [], areas: [] })) }));
    const terreo = lista[0] || ativoInteiro;
    const dados = { ...projeto, obraId, servicoId, sincronizar, paredes: terreo.paredes, areas: terreo.areas, escala, atualizadoEm: new Date().toISOString(), ...(varsOrc ? { orcamento: varsOrc } : {}), faseVista };
    if (etapa) dados.etapa = etapa; else delete dados.etapa;
    if (etapa === "executivo" && subfase === "luminotecnico") dados.subfase = subfase; else delete dados.subfase;
    if (lista.length > 1) dados.pavimentos = lista; else delete dados.pavimentos;
    if (cortes.length) dados.cortes = cortes; else delete dados.cortes;
    if (estrutura.ativa) dados.estrutura = estrutura; else delete dados.estrutura;
    if (norte != null) dados.norte = norte; else delete dados.norte;
    if (zonaBio) dados.zonaBio = zonaBio; else delete dados.zonaBio;
    gravarPendente.current = () => { gravarPendente.current = null; onAlterar(dados); };
    const t = setTimeout(() => gravarPendente.current && gravarPendente.current(), 400);
    return () => clearTimeout(t);
  }, [paredes, areas, obraId, servicoId, sincronizar, escala, pavimentos, dadosPav, pavAtivo, cortes, estrutura, varsOrc, ocultos, faseVista, etapa, subfase, norte, zonaBio]);
  useEffect(() => {
    const sair = () => gravarPendente.current && gravarPendente.current();
    window.addEventListener("beforeunload", sair);
    return () => { window.removeEventListener("beforeunload", sair); sair(); };
  }, []);

  useEffect(() => {
    const antes = document.body.style.overflow; document.body.style.overflow = "hidden";
    const r = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", r);
    return () => { document.body.style.overflow = antes; window.removeEventListener("resize", r); };
  }, []);

  // ---------- alterações (com histórico) ----------
  // Histórico guarda a foto do projeto inteiro (pavimento ativo, todos os
  // pavimentos e os cortes): o Ctrl+Z atravessa a troca de pavimento e desfaz
  // também criar/excluir pavimento, levar parede para cima e os cortes.
  const fotoAtual = () => ({ estrutura, pavAtivo, paredes, areas, pavimentos, dadosPav, cortes, ocultos, faseVista, norte, zonaBio });
  const registrar = (extra) => {
    historico.current.push({ ...fotoAtual(), ...(extra || {}) });
    if (historico.current.length > 200) historico.current.shift();
    futuro.current = [];
  };
  const restaurar = (f) => {
    const outroPav = f.pavAtivo && f.pavAtivo !== pavAtivo;
    if (f.pavimentos) setPavimentos(f.pavimentos);
    if (f.dadosPav) setDadosPav(f.dadosPav);
    if (f.pavAtivo) setPavAtivo(f.pavAtivo);
    if (f.estrutura) setEstrutura(f.estrutura);
    if (f.cortes) { setCortes(f.cortes); if (!f.cortes.some((c) => c.id === verCorte)) setVerCorte(f.cortes[0] ? f.cortes[0].id : null); }
    if (f.faseVista) setFaseVista(f.faseVista);
    if ("norte" in f) setNorte(f.norte);
    if ("zonaBio" in f) setZonaBio(f.zonaBio);
    if (f.ocultos) { setParedes(f.paredes); setAreas(f.areas); setOcultos(f.ocultos); }
    else { const s = tpSepararFase({ paredes: f.paredes, areas: f.areas }, f.faseVista && vistaEf ? f.faseVista : vistaEf); setParedes(s.paredes); setAreas(s.areas); setOcultos(s.ocultos); }
    setSel([]);
    if (outroPav) { setPoli([]); setAncora(null); setDividir(null); sepAnterior.current = null; ambientesFeitos.current = null; const pv = (f.pavimentos || pavimentos).find((p) => p.id === f.pavAtivo); if (pv) avisar(`Voltou para o ${pv.nome}.`); }
  };
  const mudar = (novasParedes, novasAreas, manterSel) => {
    registrar();
    if (novasParedes) setParedes(novasParedes);
    if (novasAreas) setAreas(tpNumerarAmbientes(novasAreas));
    if (!manterSel) setSel([]);
  };
  const selP = sel.filter((k) => k[0] === "p").map((k) => +k.slice(1)).filter((i) => paredes[i]);
  const selA = sel.filter((k) => k[0] === "a").map((k) => +k.slice(1)).filter((i) => areas[i]);
  const selO = sel.filter((k) => k[0] === "o").map((k) => tpAcharAbertura(paredes, k.slice(1))).filter(Boolean);
  // seleção por tipo (como o "Selecionar todas as instâncias" do Revit):
  // na vista = o que aparece na planta agora; tudo = o pavimento inteiro
  const CATS_SEL = [["parede", "Paredes"], ["porta", "Portas"], ["janela", "Janelas"], ["vao", "Vãos"], ["contrapiso", "Contrapisos"], ["laje", "Lajes"], ["telhado", "Telhados"], ["terreno", "Terrenos"], ["ambiente", "Ambientes"], ["escada", "Escadas"], ["peca", "Peças"], ["luz", "Pontos de luz"], ["interruptor", "Interruptores"], ["cota", "Cotas"], ["separador", "Separadores"]];
  const todasChavesEm = (ps, ars) => [...ps.map((_, i) => "p" + i), ...ars.map((_, i) => "a" + i), ...ps.flatMap((w) => (w.ab || []).map((o) => "o" + o.id))];
  const aberturaEm = (k, ps) => { for (const w of ps) { const o = (w.ab || []).find((x) => "o" + x.id === k); if (o) return { w, o }; } return null; };
  const catDaChaveEm = (k, ps, ars) => {
    if (k[0] === "p") return "parede";
    if (k[0] === "a") { const a = ars[+k.slice(1)]; return a ? a.tipo : null; }
    if (k[0] === "o") { const r = aberturaEm(k, ps); if (r) { const c = tpEsq(r.o.tipo).cat; return c === "P" ? "porta" : c === "J" ? "janela" : "vao"; } }
    return null;
  };
  const catDaChave = (k) => catDaChaveEm(k, paredes, areas);
  const retanguloVista = () => {
    const c = planRef.current, v = vista.current;
    if (!c || !v || !c.width || !c.getBoundingClientRect().width) return null;
    return { x0: -v.ox / v.s, y0: -v.oy / v.s, x1: (c.width - v.ox) / v.s, y1: (c.height - v.oy) / v.s };
  };
  const ptsDaChave = (k) => {
    if (k[0] === "p") { const w = paredes[+k.slice(1)]; return w ? [w.a, w.b] : []; }
    if (k[0] === "a") { const a = areas[+k.slice(1)]; if (!a) return []; const r = [...(a.pts || [])]; if (a.ponto) r.push(a.ponto); if (a.x != null && a.y != null) r.push({ x: a.x, y: a.y }); return r; }
    if (k[0] === "o") { const r = aberturaEm(k, paredes); if (r) { const { w, o } = r, L = tpLen(w) || 1; return [{ x: w.a.x + (w.b.x - w.a.x) / L * o.x, y: w.a.y + (w.b.y - w.a.y) / L * o.x }]; } }
    return [];
  };
  const chavesDaCat = (cat, soVista) => {
    const todas = todasChaves().filter((k) => catDaChave(k) === cat);
    const r = soVista ? retanguloVista() : null; if (!r) return todas;
    return todas.filter((k) => { const ps = ptsDaChave(k); if (!ps.length) return false;
      const bx0 = Math.min(...ps.map((q) => q.x)), bx1 = Math.max(...ps.map((q) => q.x)), by0 = Math.min(...ps.map((q) => q.y)), by1 = Math.max(...ps.map((q) => q.y));
      return bx1 >= r.x0 && bx0 <= r.x1 && by1 >= r.y0 && by0 <= r.y1; });
  };
  // "Projeto": o tipo em todos os pavimentos. Os dos outros pavimentos ficam em
  // selOutros (aparecem marcados no 3D, entram na soma e no Excluir).
  const quantosDaCatProjeto = (cat) => pavsOrd.reduce((t, p) => { const d = dadosDe(p.id), ps = d.paredes || [], ars = d.areas || []; return t + todasChavesEm(ps, ars).filter((k) => catDaChaveEm(k, ps, ars) === cat).length; }, 0);
  const selecionarCat = (cat, soVista) => {
    const ks = chavesDaCat(cat, soVista), outros = {};
    if (!soVista) for (const p of pavsOrd) {
      if (p.id === pavAtivo) continue;
      const d = dadosDe(p.id), ps = d.paredes || [], ars = d.areas || [];
      const o = todasChavesEm(ps, ars).filter((k) => catDaChaveEm(k, ps, ars) === cat); if (o.length) outros[p.id] = o;
    }
    trocarFerramenta("selecionar"); manterOutros.current = true; setSel(ks); setSelOutros(outros);
    const nPav = (ks.length ? 1 : 0) + Object.keys(outros).length, n = ks.length + Object.values(outros).reduce((t, o) => t + o.length, 0);
    avisar(`Seleção: ${n} ${(CATS_SEL.find((c) => c[0] === cat) || [, "elementos"])[1].toLowerCase()}${soVista ? " na vista" : nPav > 1 ? ` em ${nPav} pavimentos` : ""}`);
  };
  // soma do que está selecionado: m² (parede = área líquida de uma face;
  // piso, laje, terreno, ambiente = área; telhado = área real; porta/janela = vão)
  const areaDaChaveEm = (k, ps, ars, geoT) => {
    if (k[0] === "p") { const w = ps[+k.slice(1)]; return w ? tpLen(w) * (w.h || 0) - tpAreaAberturas([w]) : 0; }
    if (k[0] === "a") { const a = ars[+k.slice(1)]; if (!a || !a.pts || a.pts.length < 3) return 0;
      if (a.tipo === "telhado") return geoT(a).areaReal || 0;
      if (a.tipo === "ambiente") return a.aberto ? 0 : tpAreaPoli(a.pts);
      return ["contrapiso", "laje", "terreno"].includes(a.tipo) ? tpAreaPoli(a.pts) : 0; }
    if (k[0] === "o") { const r = aberturaEm(k, ps); return r ? r.o.larg * Math.max(0, Math.min(r.o.alt, (r.w.h || 0) - (r.o.peit || 0))) : 0; }
    return 0;
  };
  const todasChaves = () => todasChavesEm(paredes, areas);
  const excluirOutros = () => {
    const ids = Object.keys(selOutros).filter((id) => dadosPav[id]); if (!ids.length) return null;
    const novos = { ...dadosPav };
    for (const id of ids) {
      const d = dadosPav[id], ks = new Set(selOutros[id]), ps0 = d.paredes || [], ars0 = d.areas || [];
      const ps = ps0.filter((_, i) => !ks.has("p" + i)).map((w) => ((w.ab || []).some((o) => ks.has("o" + o.id)) ? { ...w, ab: w.ab.filter((o) => !ks.has("o" + o.id)) } : w));
      novos[id] = { ...d, paredes: ps, areas: tpNumerarAmbientes(tpAtualizarCotas(ars0.filter((_, i) => !ks.has("a" + i)), ps0)) };
    }
    return novos;
  };
  // ---------- alterações à mão na estrutura (estrutural.jsx: esAplicarEdicoes*) ----------
  // ficam em estrutura.edicoes[pavimento], por posição; o lançamento automático
  // roda sempre e reaplica as alterações (as que perdem o alvo viram aviso)
  const mudarEdicoes = (fn, pid = pavAtivo) => { registrar(); setEstrutura((e) => ({ ...e, edicoes: { ...(e.edicoes || {}), [pid]: fn([...(((e.edicoes || {})[pid]) || [])]) } })); };
  const estMeio = (v) => ({ x: r3((v.a.x + v.b.x) / 2), y: r3((v.a.y + v.b.y) / 2) }), estAng = (v) => r3(Math.atan2(v.b.y - v.a.y, v.b.x - v.a.x));
  // cada alteração devolve { rem: [índices a tirar], add: [novas] } — juntadas num passo só (um desfazer)
  const estOpApagar = (id) => {
    const ea = estPorPav[pavAtivo] || { pilares: [], vigas: [] }, pl = ea.pilares.find((x) => x.id === id), v = ea.vigas.find((x) => x.id === id);
    if (pl) return pl.manual === "novo" ? { rem: [pl.edicao, pl.edicaoSec], add: [] } : { rem: [], add: [{ tipo: "pilar-", x: pl.no.x, y: pl.no.y }] };
    if (v) return v.manual === "novo" ? { rem: [v.edicao], add: [] } : { rem: [], add: [{ tipo: "viga-", m: estMeio(v), ang: estAng(v), ...(v.baldrame ? { baldrame: true } : {}) }] };
    return { rem: [], add: [] };
  };
  const estAplicarOps = (ops) => mudarEdicoes((l) => { const rem = new Set(ops.flatMap((o) => o.rem).filter((i) => i != null)); return [...l.filter((_, i) => !rem.has(i)), ...ops.flatMap((o) => o.add)]; });
  const estPilarSecao = (pl, mud) => mudarEdicoes((l) => {
    if (pl.manual === "novo" && l[pl.edicao]) { l[pl.edicao] = { ...l[pl.edicao], ...mud }; return l; }
    if (pl.edicaoSec != null && l[pl.edicaoSec]) { l[pl.edicaoSec] = { ...l[pl.edicaoSec], ...mud }; return l; }
    return [...l, { tipo: "pilarSec", x: pl.no.x, y: pl.no.y, b: pl.b, h: pl.h, ang: r3(pl.ang || 0), ...mud }];
  });
  const estPilarMover = (pl, q) => mudarEdicoes((l) => {
    if (pl.manual === "novo" && l[pl.edicao]) { l[pl.edicao] = { ...l[pl.edicao], x: q.x, y: q.y, ang: null }; return l; }
    if (pl.manual === "movido" && l[pl.edicao] && l[pl.edicao].tipo === "pilar~") {
      l[pl.edicao] = { ...l[pl.edicao], nx: q.x, ny: q.y };
      if (pl.edicaoSec != null && pl.edicaoSec > pl.edicao && l[pl.edicaoSec]) l[pl.edicaoSec] = { ...l[pl.edicaoSec], x: q.x, y: q.y };
      return l;
    }
    return [...l, { tipo: "pilar~", x: pl.no.x, y: pl.no.y, nx: q.x, ny: q.y }];
  });
  const estVigaSecao = (v, mud) => mudarEdicoes((l) => {
    if (v.manual === "novo" && l[v.edicao]) { l[v.edicao] = { ...l[v.edicao], ...mud }; return l; }
    if (v.edicaoSec != null && l[v.edicaoSec]) { l[v.edicaoSec] = { ...l[v.edicaoSec], ...mud }; return l; }
    return [...l, { tipo: "vigaSec", m: estMeio(v), ang: estAng(v), b_: v.b_, h: v.h, ...(v.baldrame ? { baldrame: true } : {}), ...mud }];
  });
  const estRestaurar = (x) => estAplicarOps([{ rem: x.manual === "movido" ? [x.edicao, x.edicaoSec] : [x.edicaoSec], add: [] }]);
  // ímã da ferramenta: centro de pilar, ponta de viga, eixo da parede
  const estIma = (p) => {
    const ea = estPorPav[pavAtivo];
    if (ea) {
      for (const pl of ea.pilares) if (Math.hypot(p.x - pl.x, p.y - pl.y) < 0.35) return { x: pl.no.x, y: pl.no.y, pilar: pl.id };
      for (const v of ea.vigas) if (!v.baldrame) for (const q of [v.a, v.b]) if (Math.hypot(p.x - q.x, p.y - q.y) < 0.3) return { x: q.x, y: q.y };
    }
    let melhor = null;
    for (const w of paredes) { const L = tpLen(w); if (!L) continue; const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, sv = (p.x - w.a.x) * ux + (p.y - w.a.y) * uy, d = Math.abs(-(p.x - w.a.x) * uy + (p.y - w.a.y) * ux);
      if (sv < -0.05 || sv > L + 0.05 || d > (w.t || 0.14) / 2 + 0.12 || (melhor && melhor.d <= d)) continue;
      melhor = { d, x: r3(w.a.x + ux * Math.min(L, Math.max(0, sv))), y: r3(w.a.y + uy * Math.min(L, Math.max(0, sv))) }; }
    return melhor ? { x: melhor.x, y: melhor.y } : { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 };
  };
  const excluirSelecao = () => {
    if (!sel.length && Object.keys(selOutros).length) { const n = excluirOutros(); if (n) { registrar(); setDadosPav(n); } setSelOutros({}); return; }
    if (!sel.length) return;
    if (sel.every((k) => k[0] === "e") && sel.some((k) => k.startsWith("eM:"))) {
      const pcs = sel.map(pecaTelhadoDaChave).filter((x) => x && x.pc && (x.pc.tipo === "pontalete" || x.pc.tipo === "tesoura"));
      if (!pcs.length) { avisar("Terças, cumeeira e espigões saem do telhado: apague um apoio (pontalete ou tesoura) ou mude o telhado."); return; }
      editarTelhado((eds) => [...eds, ...pcs.map(({ pc }) => (pc.tipo === "pontalete" ? { tipo: "apagar", x: pc.a.x, y: pc.a.y } : { tipo: "apagar", x: (pc.a.x + pc.b.x) / 2, y: (pc.a.y + pc.b.y) / 2 }))]);
      setSel([]); avisar(`${pcs.length > 1 ? `${pcs.length} apoios apagados` : `${ROT_PECA_TELHADO[pcs[0].pc.tipo]} apagado`} (alteração à mão; as terças são verificadas de novo — "Voltar ao automático" desfaz).`); return;
    }
    if (sel.every((k) => k[0] === "e")) {
      const ids = sel.map((k) => k.slice(1)).filter((id) => !id.startsWith("BL:") && !id.startsWith("ES:"));
      if (!ids.length) { avisar("A fundação sai do pilar: apague ou mude o pilar."); return; }
      estAplicarOps(ids.map(estOpApagar)); setSel([]); avisar(`${ids.join(", ")} ${ids.length > 1 ? "apagados" : "apagado"} (alteração à mão; "Voltar ao automático" no painel da estrutura desfaz).`); return;
    }
    if (sel.every((k) => k[0] === "x")) { const fx = new Set(sel.map((k) => +k.slice(1))); const resto = cortes.filter((_, i) => !fx.has(i)); registrar(); setCortes(resto); if (!resto.some((c) => c.id === verCorte)) setVerCorte(resto[0] ? resto[0].id : null); setSel([]); return; }
    const fl = new Set(sel.filter((k) => k[0] === "l").map((k) => +k.slice(1)));
    if (fl.size && sel.every((k) => k[0] === "l")) { mudar(paredes.map((w, i) => (fl.has(i) ? { ...w, semCota: true } : w))); setSel([]); return; }
    const fp = new Set(selP), fa = new Set(selA), fo = new Set(selO.map((x) => x.o.id));
    const nOutros = excluirOutros();
    mudar(paredes.filter((_, i) => !fp.has(i)).map((w) => ((w.ab || []).some((o) => fo.has(o.id)) ? { ...w, ab: w.ab.filter((o) => !fo.has(o.id)) } : w)), tpAtualizarCotas(areas.filter((_, i) => !fa.has(i)), paredes));
    if (nOutros) { setDadosPav(nOutros); setSelOutros({}); }
  };
  // Edita esquadrias por id; se alguma não couber mais, não muda nada e avisa
  const editarAberturas = (ids, fn) => {
    const s = new Set(ids); let erro = null;
    const novas = paredes.map((w, i) => {
      if (!(w.ab || []).some((o) => s.has(o.id))) return w;
      const ab = w.ab.map((o) => (s.has(o.id) ? fn(o, w) : o));
      const tmp = paredes.slice(); tmp[i] = { ...w, ab };
      // a abertura que já vinha assim (do IFC: até a ponta da parede, sob a face da outra)
      // pode mudar tipo, modelo, material etc. — só não pode crescer ou andar para fora de onde estava
      for (const o of ab) if (s.has(o.id)) {
        const m = tpValidarAbertura(tmp, i, o, o.id); if (!m) continue;
        const o0 = w.ab.find((x) => x.id === o.id), m0 = o0 && tpValidarAbertura(paredes, i, o0, o0.id);
        const dentro = o0 && o.x - o.larg / 2 >= o0.x - o0.larg / 2 - 1e-6 && o.x + o.larg / 2 <= o0.x + o0.larg / 2 + 1e-6 && (o.peit || 0) + o.alt <= Math.max((o0.peit || 0) + o0.alt, w.h || 0) + 1e-6;
        if (!(m0 && dentro)) erro = m;
      }
      return { ...w, ab };
    });
    if (erro) { avisar(erro + ". Nada foi alterado."); return false; }
    mudar(novas, null, true); return true;
  };
  // cota clicada + medida digitada: põe a esquadria a essa distância da parede daquele lado
  // edição do nome do ambiente direto na planta (só o nome; a área é calculada)
  const abrirEditNome = (ai, e) => {
    const q = rotulosClic.current.find((r) => r.ai === ai), c = planRef.current; if (!q || !c || !areas[ai]) return;
    const rc = c.getBoundingClientRect(), k = c.width / rc.width;
    if (e && e.preventDefault) e.preventDefault();
    setEditNome({ ai, x: Math.max(70, Math.min(rc.width - 70, (q.x0 + q.x1) / 2 / k)), y: Math.max(18, Math.min(rc.height - 18, q.yNome / k)), txt: areas[ai].nome || "", t: Date.now() });
  };
  const aplicarNome = (en) => {
    if (en.feito) return; en.feito = true; // Enter e o blur que vem depois
    const v = String(en.txt || "").trim();
    setEditNome(null);
    if (v && areas[en.ai] && v !== areas[en.ai].nome) editarAreas([en.ai], (x) => ({ ...x, nome: v }));
  };
  const aplicarCota = (ec) => {
    setEditCota(null);
    const v = numDigitado(ec.txt) ?? (String(ec.txt).trim().match(/^0+([.,]0*)?$/) ? 0 : null);
    if (v == null) return;
    if (ec.parede) { aplicarCotaParede(ec.parede, v); return; }
    if (ec.larg) {
      // largura digitada: cresce/encolhe para os dois lados a partir do centro
      if (v < 0.2) { avisar("Largura mínima de 0,20 m."); return; }
      editarAberturas([ec.id], (o) => ({ ...o, larg: Math.round(v * 1000) / 1000 }));
      return;
    }
    const loc = tpAcharAbertura(paredes, ec.id); if (!loc) return;
    const viz = tpVizinhos(paredes, loc.i, loc.o.x - loc.o.larg / 2, loc.o.x + loc.o.larg / 2);
    editarAberturas([ec.id], (o) => ({ ...o, x: r3(ec.lado === "antes" ? viz.antes + v + o.larg / 2 : viz.depois - v - o.larg / 2) }));
  };
  // cota de parede digitada: só a parede selecionada anda ou estica (as
  // paredes ligadas nela acompanham, como no arraste)
  const aplicarCotaParede = (info, v) => {
    const i = info.i, w = paredes[i], cp = tpCotasParede(paredes, i); if (!w || !cp) return;
    const { u, nr } = cp;
    const esticar = (fim, novo) => {
      const p0 = w[fim], q = { x: r3(novo.x), y: r3(novo.y) };
      const outro = fim === "a" ? w.b : w.a; if (Math.hypot(q.x - outro.x, q.y - outro.y) < 0.05) { avisar("A parede ficaria curta demais."); return; }
      const ps = paredes.map((x, j) => {
        if (j === i) return tpComPonta(x, fim, q);
        let nx = x; for (const f of ["a", "b"]) if (Math.hypot(x[f].x - p0.x, x[f].y - p0.y) < 2e-3) nx = tpComPonta(nx, f, q);
        return nx;
      });
      mudar(ps, null, true);
    };
    if (info.tipo === "comp") {
      const fim = !cp.presa.b ? "b" : !cp.presa.a ? "a" : "b";
      esticar(fim, fim === "b" ? { x: w.a.x + u.x * v, y: w.a.y + u.y * v } : { x: w.b.x - u.x * v, y: w.b.y - u.y * v });
      return;
    }
    if (info.tipo === "vao") {
      const c = cp.cotas.find((x) => x.tipo === "vao" && x.fim === info.fim); if (!c) return;
      const ext = v < 0.005 ? c.eixo : c.d - v; // 0 = encosta e liga na outra parede
      esticar(info.fim, info.fim === "b" ? { x: w.b.x + u.x * ext, y: w.b.y + u.y * ext } : { x: w.a.x - u.x * ext, y: w.a.y - u.y * ext });
      return;
    }
    if (info.tipo === "lig") {
      // comprimento de uma parede ligada: a selecionada anda na direção dela
      const o = paredes[info.j]; if (!o) return;
      const Lj = tpLen(o), f = info.fim, outro = f === "a" ? "b" : "a"; if (!Lj) return;
      const delta = v - Lj, dxl = r3((o[f].x - o[outro].x) / Lj * delta), dyl = r3((o[f].y - o[outro].y) / Lj * delta);
      if (!dxl && !dyl) return;
      const mv = paredes.map((x, j) => (j === i ? { ...x, a: { x: r3(x.a.x + dxl), y: r3(x.a.y + dyl) }, b: { x: r3(x.b.x + dxl), y: r3(x.b.y + dyl) } } : x));
      const ps = tpSeguirLigadas(paredes, mv, new Set([i]), dxl, dyl).ps;
      // a ponta dela pode estar na face (não exatamente no eixo): garante que acompanha
      if (ps[info.j][f].x === o[f].x && ps[info.j][f].y === o[f].y) ps[info.j] = tpComPonta(ps[info.j], f, { x: r3(o[f].x + dxl), y: r3(o[f].y + dyl) });
      mudar(ps, null, true);
      return;
    }
    const c = cp.cotas.find((x) => x.tipo === "perp" && x.lado === info.lado); if (!c) return;
    const m = info.lado * (c.d - v), dx = r3(nr.x * m), dy = r3(nr.y * m);
    if (!dx && !dy) return;
    const movida = paredes.map((x, j) => (j === i ? { ...x, a: { x: r3(x.a.x + dx), y: r3(x.a.y + dy) }, b: { x: r3(x.b.x + dx), y: r3(x.b.y + dy) } } : x));
    mudar(tpSeguirLigadas(paredes, movida, new Set([i]), dx, dy).ps, null, true);
  };
  const inverterAberturas = (campo) => { if (selO.length) editarAberturas(selO.map((x) => x.o.id), (o) => ({ ...o, [campo]: -(o[campo] || 1) })); };
  const editarParedes = (idx, fn) => { const s = new Set(idx); mudar(paredes.map((w, i) => (s.has(i) ? fn(w) : w)), null, true); };
  // box e bancadas "de parede a parede" acompanham as paredes (sem entrar no desfazer:
  // o desfazer já guarda paredes e peças juntas)
  useEffect(() => { const nv = tpAjustarPecasVao(areas, paredes); if (nv !== areas) setAreas(nv); }, [paredes, areas]);
  // luminotécnico: o cômodo de um ponto e a letra que ele usa (ou a próxima livre)
  const letraLivre = (extra = []) => { const usadas = new Set([...areas.filter(tpEhLum).flatMap((a) => String(a.cmd || "").split(",")), ...extra]); return [...TP_LETRAS_CMD].find((l) => !usadas.has(l)) || "z"; };
  const ambienteEm = (q) => {
    const ams = areas.filter((a) => a.tipo === "ambiente" && a.pts && a.pts.length >= 3 && tpDentroPoli(q, a.pts)).sort((x, y) => tpAreaPoli(x.pts) - tpAreaPoli(y.pts));
    const a = ams[0]; if (!a) return null;
    const ja = areas.find((x) => tpEhLum(x) && ((a.id && x.amb === a.id) || (!x.amb && tpDentroPoli(x, a.pts))));
    return { a, cmdSug: ja ? ja.cmd : letraLivre() };
  };
  // Distribuir pontos no trecho a→b (linha ou área) pelo cálculo base; a fita
  // de LED vai inteira de ponta a ponta e a arandela gruda na parede
  const pontosDistribuir = (a, b) => {
    if (novaLuz === "fita") return Math.hypot(b.x - a.x, b.y - a.y) < 0.1 ? { luzes: [], s: 0 } : { luzes: [{ tipo: "luz", tipoLuz: "fita", x: a.x, y: a.y, x2: b.x, y2: b.y, va: Math.max(10, Math.round(Math.hypot(b.x - a.x, b.y - a.y) * 10)) }], s: 0 };
    const d = tpDistribuirLuz(a, b, distLuz.modo, distLuz.qtd);
    return { s: d.s, luzes: d.pts.map((q) => { const f = novaLuz === "arandela" ? tpEncaixarNaFace(paredes, q) : null; return { tipo: "luz", tipoLuz: novaLuz, x: q.x, y: q.y, ...(f && f.naParede ? { x: f.x, y: f.y, ang: f.ang } : {}), va: TP_TIPOS_LUZ[novaLuz].va }; }) };
  };
  // cômodo de um ponto que pode estar em cima da face da parede (fita, arandela)
  const ambientePerto = (q) => { for (const [dx, dy] of [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05]]) { const r = ambienteEm({ x: q.x + dx, y: q.y + dy }); if (r) return r; } return null; };
  const colocarDistribuidos = (a, b) => {
    const { luzes, s } = pontosDistribuir(a, b); if (!luzes.length) return false;
    const id = "lz" + Date.now().toString(36), porAmb = new Map();
    const novas = luzes.map((l, k) => {
      const am = ambientePerto(l.x2 != null ? { x: (l.x + l.x2) / 2, y: (l.y + l.y2) / 2 } : l.ang != null ? { x: l.x + Math.cos(l.ang) * 0.1, y: l.y + Math.sin(l.ang) * 0.1 } : l), ch = am ? am.a : null;
      if (!porAmb.has(ch)) porAmb.set(ch, String((am && am.cmdSug) || letraLivre([...porAmb.values()])).split(",")[0]);
      return { ...l, id: id + k, cmd: porAmb.get(ch), amb: ch ? ch.id || null : null, ...(l.tipoLuz !== "fita" && luzes.length > 1 ? { grupo: id } : {}) };
    });
    mudar(null, [...areas, ...novas]);
    avisar(novaLuz === "fita" ? `Fita de LED de ${tpFmt(Math.hypot(b.x - a.x, b.y - a.y))} m, comando "${novas[0].cmd}".`
      : `${novas.length} ponto${novas.length > 1 ? "s" : ""}, ${novas.length > 1 ? `espaçamento de ${tpFmt(s)} m e ${tpFmt(s / 2)} m nas pontas` : `a ${tpFmt(s / 2)} m das pontas`}.${s > TP_ESP_MAX_LUZ + 1e-6 ? " Passou do máximo de 2,00 m." : ""}${isMobile ? "" : " Ctrl+Z desfaz."}`);
    return true;
  };
  // lança o luminotécnico pelas regras nos cômodos que ainda não têm luz
  // (refazer = apaga o luminotécnico do pavimento e lança tudo de novo)
  const lancarLuminotecnico = (refazer) => {
    const novos = [], semPorta = [];
    let base = refazer ? areas.filter((a) => !tpEhLum(a)) : areas;
    // ambientes sem id ganham um (para o ponto saber de que cômodo é)
    if (base.some((a) => a.tipo === "ambiente" && !a.id)) base = base.map((a) => (a.tipo === "ambiente" && !a.id ? { ...a, id: tpNovoIdAmb() } : a));
    const usadas = new Set(base.filter(tpEhLum).flatMap((x) => String(x.cmd || "").split(",")));
    const letra = () => { let l = [...TP_LETRAS_CMD].find((c) => !usadas.has(c)); if (!l) { let k = 1; while (usadas.has("z" + k)) k++; l = "z" + k; } usadas.add(l); return l; };
    let feitos = 0, fitasN = 0; const cmdsIt = {};
    for (const a of base) {
      if (a.tipo !== "ambiente" || !a.pts || a.pts.length < 3 || a.aberto) continue;
      if (base.some((x) => tpEhLum(x) && x.amb === a.id)) {   // já tem luz: só as fitas que faltam
        const c = tpCompletarFitas(a, paredes, base, letra); novos.push(...c.novas); Object.assign(cmdsIt, c.cmds); fitasN += c.novas.length; continue;
      }
      const r = tpLancarLuminotecnico(a, paredes, [...base, ...novos], letra);
      novos.push(...r.luzes, ...r.interruptores); feitos++;
      if (r.semPorta) semPorta.push(a.nome || "ambiente");
    }
    if (fitasN) base = base.map((x) => (x.tipo === "interruptor" && cmdsIt[x.id] ? { ...x, cmd: cmdsIt[x.id] } : x));
    if (novos.length || refazer) mudar(null, [...base, ...novos]);
    // pia sem armário aéreo em cima: não há onde pôr a fita da bancada
    const semAereo = base.filter((a) => a.tipo === "ambiente" && a.pts && a.pts.length >= 3 && ["pia", "armario_aereo"].map((id) => base.some((x) => x.tipo === "peca" && x.peca === id && tpDentroPoli(tpCentro(tpPecaContorno(x)), a.pts))).join() === "true,false").map((a) => a.nome || "ambiente");
    const txtFitas = `${fitasN ? `${feitos ? " Também completei" : "Completei"} ${fitasN} fita${fitasN > 1 ? "s" : ""} de LED (cortineiro e armário aéreo) onde já havia luz.` : ""}${semAereo.length ? ` Pia sem armário aéreo (sem fita na bancada): ${semAereo.join(", ")}.` : ""}`;
    const semMob = base.filter((a) => a.tipo === "ambiente" && a.pts && TP_PECAS_POR_COMODO[tpComodoDoNome(a.nome || "")] && !base.some((x) => x.tipo === "peca" && tpDentroPoli(tpCentro(tpPecaContorno(x)), a.pts))).map((a) => a.nome || "ambiente");
    avisar(feitos ? `Lancei ${novos.filter((x) => x.tipo === "luz").length - fitasN} pontos de luz e ${novos.filter((x) => x.tipo === "interruptor").length} interruptores em ${feitos} cômodo${feitos > 1 ? "s" : ""}, pelas regras do escritório.${semMob.length ? ` Sem mobília (pontos na área livre, confira): ${semMob.join(", ")}.` : ""}${semPorta.length ? ` Sem porta desenhada, ponha o interruptor à mão: ${semPorta.join(", ")}.` : ""}${txtFitas} Ctrl+Z desfaz.` : fitasN ? `${txtFitas} Ctrl+Z desfaz.` : `Todos os cômodos com nome já têm luz.${txtFitas} Use Refazer para lançar de novo.`);
  };
  const trocarSubfase = (id) => { setSubfase(id); setSel([]); trocarFerramenta("selecionar"); if (id === "luminotecnico" && etapa !== "executivo") setEtapa("executivo"); };
  // sugere as peças dos cômodos (banheiro, lavabo, cozinha, lavanderia); idxs = ambientes
  const ambientesComKit = () => areas.map((a, i) => ({ a, i })).filter(({ a }) => a.tipo === "ambiente" && a.pts && a.pts.length >= 3 && TP_PECAS_POR_COMODO[tpComodoDoNome(a.nome || "")]).map(({ i }) => i);
  const sugerirPecas = (idxs) => {
    const novas = [], falta = [];
    for (const i of idxs) {
      const r = tpSugerirPecas(areas[i], paredes, [...areas, ...novas]);
      novas.push(...r.pecas);
      if (r.falta.length) falta.push(`${areas[i].nome || "ambiente"} (${r.falta.map((f) => tpPecaDef(f).nome.toLowerCase()).join(", ")})`);
    }
    if (novas.length) mudar(null, [...areas, ...novas]);
    const nf = falta.length ? ` Não couberam: ${falta.join("; ")}.` : "";
    avisar(novas.length ? `Coloquei ${novas.length} peça${novas.length > 1 ? "s" : ""}. Arraste para ajustar; Ctrl+Z desfaz.${nf}` : idxs.length ? (nf ? nf.trim() : "Esses cômodos já têm as peças.") : "Nenhum cômodo com nome conhecido (banheiro, cozinha, quarto, sala…) no desenho.");
  };
  const editarAreas = (idx, fn) => { const s = new Set(idx); mudar(null, areas.map((a, i) => (s.has(i) ? fn(a) : a)), true); };
  const endireitarParede = (i) => {
    const w = paredes[i]; if (!w) return;
    const horiz = Math.abs(w.b.x - w.a.x) >= Math.abs(w.b.y - w.a.y);
    const perto = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) < 2e-3;
    // qual ponta mexer: a que tem as paredes ligadas na direção do movimento
    // (assim elas só esticam/encolhem, sem entortar); empate = a ponta "b"
    const nota = (fim) => {
      const p = w[fim]; let ok = 0, ruim = 0;
      paredes.forEach((o, k) => { if (k === i) return; for (const f of ["a", "b"]) if (perto(o[f], p)) { const L = tpLen(o) || 1, ox = Math.abs(o.b.x - o.a.x) / L, oy = Math.abs(o.b.y - o.a.y) / L; ((horiz ? oy : ox) > 0.99 ? ok++ : ruim++); } });
      return ok - ruim * 2;
    };
    const fim = nota("b") >= nota("a") ? "b" : "a", fixo = fim === "a" ? w.b : w.a, velho = w[fim];
    const novo = horiz ? { x: velho.x, y: fixo.y } : { x: fixo.x, y: velho.y };
    mudar(paredes.map((o, k) => {
      if (k === i) return tpComPonta(o, fim, novo);
      let n = o; for (const f of ["a", "b"]) if (perto(o[f], velho)) n = tpComPonta(n, f, novo);
      return n;
    }), null, true);
  };
  const mudarComprimento = (i, L) => editarParedes([i], (w) => {
    const l0 = tpLen(w) || 1, ux = (w.b.x - w.a.x) / l0, uy = (w.b.y - w.a.y) / l0;
    return { ...w, b: { x: r3(w.a.x + ux * L), y: r3(w.a.y + uy * L) } };
  });
  function desfazer() {
    const anterior = historico.current.pop();
    if (!anterior) return;
    futuro.current.push(fotoAtual());
    const mesmo = !anterior.pavAtivo || anterior.pavAtivo === pavAtivo;
    const removida = mesmo && paredes.length === anterior.paredes.length + 1 ? paredes[paredes.length - 1] : null;
    if (inicio && removida && removida.b.x === inicio.x && removida.b.y === inicio.y) setInicio(removida.a);
    else setInicio(null);
    restaurar(anterior);
  }
  function refazer() {
    const prox = futuro.current.pop();
    if (!prox) return;
    historico.current.push(fotoAtual());
    restaurar(prox); setInicio(null);
  }
  // seleção: Ctrl soma, Shift tira, sem tecla substitui (convenção Revit)
  const aplicarSelecao = (chaves0, g) => {
    // um trecho de curva seleciona a curva inteira
    const gc = chaves0.some((k) => k[0] === "p") ? tpGruposCurva(paredes) : null;
    const chaves = gc ? Array.from(new Set(chaves0.flatMap((k) => { if (k[0] !== "p") return [k]; const gi = gc[+k.slice(1)]; return gi >= 0 ? gc.map((x, j) => (x === gi ? "p" + j : null)).filter(Boolean) : [k]; }))) : chaves0;
    if (g.ctrl) setSel(Array.from(new Set([...sel, ...chaves])));
    else if (g.shift) { const fora = new Set(chaves); setSel(sel.filter((k) => !fora.has(k))); }
    else setSel(chaves);
  };
  // setas movem a seleção (0,10 m; com Shift, 1,00 m)
  const deslocar = (base, chaves, dx, dy) => {
    const fp = new Set(chaves.filter((k) => k[0] === "p").map((k) => +k.slice(1))), fa = new Set(chaves.filter((k) => k[0] === "a").map((k) => +k.slice(1)));
    const mv = (q) => ({ x: r3(q.x + dx), y: r3(q.y + dy) });
    return {
      paredes: base.paredes.map((w, i) => (fp.has(i) ? { ...w, a: mv(w.a), b: mv(w.b) } : w)),
      areas: base.areas.map((a, i) => (fa.has(i) ? (a.tipo === "escada" || a.tipo === "peca" || tpEhLum(a) ? { ...a, ...mv({ x: a.x, y: a.y }), ...(a.x2 != null ? (({ x, y }) => ({ x2: x, y2: y }))(mv({ x: a.x2, y: a.y2 })) : {}) } : { ...a, pts: (a.pts || []).map(mv), ...(a.ponto ? { ponto: mv(a.ponto) } : {}), ...(a.rotulo ? { rotulo: mv(a.rotulo) } : {}) }) : a)),
    };
  };
  const moverSelecao = (dx, dy) => {
    if (!sel.length) return;
    const r0 = deslocar({ paredes, areas }, sel, dx, dy);
    const lig = tpSeguirLigadas(paredes, r0.paredes, new Set(selP), dx, dy);
    const r = { ...r0, paredes: lig.ps };
    // porta/janela selecionada anda ao longo da própria parede (a seta
    // perpendicular à parede não faz nada); se a parede também está
    // selecionada, ela já foi junto
    const ids = new Set(selO.map((x) => x.o.id)), fp = new Set(selP);
    let ps = r.paredes;
    if (ids.size) ps = ps.map((w, i) => {
      if (fp.has(i) || !(w.ab || []).some((o) => ids.has(o.id))) return w;
      const L = tpLen(w) || 1, d = dx * (w.b.x - w.a.x) / L + dy * (w.b.y - w.a.y) / L;
      if (Math.abs(d) < 1e-9) return w;
      const ab = w.ab.map((o) => (ids.has(o.id) ? { ...o, x: r3(o.x + d) } : o));
      const tmp = ps.slice(); tmp[i] = { ...w, ab };
      return ab.some((o) => ids.has(o.id) && tpValidarAbertura(tmp, i, o, o.id)) ? w : { ...w, ab };
    });
    mudar(ps, r.areas, true);
  };
  useEffect(() => { setHover(null); }, [ferramenta]);
  const trocarFerramenta = (f) => { setDividir(null); setFerramenta(f); setPreviaEsq(null); setPreviaPeca(null); setPreviaLum(null); setInicio(null); setPoli([]); setDigitado(""); setAncora(null); if (f !== "selecionar" && f !== "mover") { setSel([]); ultimaFerramenta.current = f; } };
  // Obra ligada a este projeto (criada pelo botão "Orçamento de obra")
  // a obra só segue este desenho se apontar para ele (ou para nenhum): se outro
  // desenho foi ligado a ela depois, este deixa de mexer nela
  const obraLigada = (() => { const o = obraId && data && Array.isArray(data.obras) ? data.obras.find((x) => x.id === obraId) : null; return o && (!o.projetoDesenhoId || o.projetoDesenhoId === projeto.id) ? o : null; })();
  // variáveis do orçamento: mudam no projeto e, com a obra ligada, já no orçamento dela
  const varsAtuais = varsOrc || (obraLigada ? tpVarsDaObra(obraLigada) : { ...TP_ORC_PADRAO });
  // ---- fases da reforma ----
  const ehReforma = varsAtuais.tipoObra === "reforma";
  const vistaEf = ehReforma ? faseVista : null;
  // ---- pavimentos ----
  const pavsOrd = [...pavimentos].sort((a, b) => a.nivel - b.nivel);
  const pavAt = pavimentos.find((p) => p.id === pavAtivo) || pavsOrd[0];
  const dadosDe = (id) => (id === pavAtivo ? { paredes, areas } : (dadosPav[id] || { paredes: [], areas: [] }));
  // estrutura: na reforma só a construção nova entra (o existente já tem a dele),
  // seja qual for a fase que está na tela
  // linha só do portão não é parede: não leva pilar nem viga
  const dadosEst = (id) => {
    const d = !ehReforma ? dadosDe(id) : tpSoConstrucaoNova(id === pavAtivo ? tpJuntarFase({ paredes, areas }, ocultos) : dadosDe(id));
    const ps = d.paredes || [];
    return ps.some(tpSoPortao) ? { ...d, paredes: ps.filter((w) => !tpSoPortao(w)) } : d;
  };
  // a estrutura nova só aparece nas fases Construção e Final
  const estNaFase = !vistaEf || vistaEf === "construcao" || vistaEf === "final";
  // estrutura de cada pavimento, refeita sempre que a arquitetura muda (compatibilização)
  // todos os pavimentos juntos: pilares contínuos de baixo para cima (estrutural.jsx)
  // madeiramento de cada telhado de madeira (estrutural.jsx: esMadeiramento),
  // por pavimento: "idPav:índice da área" → peças, verificação e apoios
  const estMadeira = useMemo(() => {
    if (!estrutura.ativa) return {};
    const r = {}, Pm = (estrutura.params || {}).madeira || {}, classe = esClasseMadeira(Pm.classe || "D30"), Vp = { ...ES_PADRAO.vento, ...((estrutura.params || {}).vento || {}) };
    for (const p of pavsOrd) {
      const d = dadosEst(p.id), lajes = (d.areas || []).filter((a) => a.tipo === "laje" && a.pts && a.pts.length >= 3).map((a) => a.pts);
      const ws = (d.paredes || []).filter((w) => !esEhMureta(w)), dTodo = p.id === pavAtivo ? tpJuntarFase({ paredes, areas }, ocultos) : dadosDe(p.id); // o desenho inteiro (o apoio do telhado é o mesmo da arquitetura)
      // cobertura de vidro tem estrutura própria do fornecedor (já no preço dela): não lança
      const tels = [];
      (d.areas || []).forEach((a, i) => {
        if (a.tipo !== "telhado" || !a.pts || a.pts.length < 3 || tpTelha(a.telha).vidro) return;
        let geo; try { geo = tpTelhadoGeo({ ...a, cota: tpApoioTelhado(a, dTodo.paredes || [], dTodo.areas || [], altM) }); } catch (err) { return; }
        if (geo && geo.convexo) tels.push({ a, i, geo });
      });
      // juntar os que se tocam
      const grupo = tels.map((_, k) => k), raiz = (k) => (grupo[k] === k ? k : (grupo[k] = raiz(grupo[k])));
      for (let x = 0; x < tels.length; x++) for (let y = x + 1; y < tels.length; y++) {
        const A = tels[x], B = tels[y];
        if (A.a.telha !== B.a.telha || (A.a.estrutura || "madeira") !== (B.a.estrutura || "madeira") || Math.abs(A.geo.cota - B.geo.cota) > 0.05 || !tpEncostam(A.a.pts, B.a.pts)) continue;
        grupo[raiz(y)] = raiz(x);
      }
      const grupos = {}; tels.forEach((tl, k) => { (grupos[raiz(k)] = grupos[raiz(k)] || []).push(tl); });
      for (const gs of Object.values(grupos)) {
        const a = gs[0].a, geo = tpJuntarGeosTelhado(gs.map((x) => x.geo));
        const ls = gs.flatMap((x) => (x.a.lados || []).filter((l) => l && l.inclina !== false && l.pct != null)), pct = ls.length ? ls.reduce((s, l) => s + (+l.pct || 0), 0) / ls.length : tpTelha(a.telha).pct;
        const ct = esCargaTelhado(a, pct), TT = ES_CARGAS.telhas, gTelha = ct.telhaG != null ? ct.telhaG : (TT.estimadas[a.telha] != null ? TT.estimadas[a.telha] : TT.estimadas.outra);
        try {
          const m = esMadeiramento(geo, { telha: a.telha, gTelha, q: ct.q, classe, tratada: Pm.tratada !== false, material: a.estrutura === "aco" ? "aco" : "madeira", lajes, paredes: ws,
            vento: { ...Vp, h: geo.cota, nivel: p.nivel || 0, cpi: Pm.cpi != null ? +Pm.cpi : 0 }, edicoes: ((estrutura.edicoesTelhado || {})[p.id] || []) });
          if (m.pecas.length) r[p.id + ":" + gs[0].i] = { pav: p.id, area: gs[0].i, juntos: gs.map((x) => x.i), ...m };
        } catch (err) { /* geometria que o lançamento não entende: fica a carga por área */ }
      }
    }
    return r;
  }, [estrutura.ativa, estrutura.params, estrutura.edicoesTelhado, paredes, areas, dadosPav, pavimentos, pavAtivo, ehReforma, ocultos, altM]); // eslint-disable-line react-hooks/exhaustive-deps
  const estLista = useMemo(() => {
    if (!estrutura.ativa) return null;
    return pavsOrd.map((p, k) => { const d = dadosEst(p.id), acima = pavsOrd[k + 1]; return { paredes: d.paredes || [], areas: (d.areas || []).map((a, i) => { const m = estMadeira[p.id + ":" + i]; if (m) return { ...a, _apoiosTelhado: m.apoios }; const dono = Object.values(estMadeira).find((x) => x.pav === p.id && (x.juntos || []).includes(i)); return dono ? { ...a, _cobertoPor: dono.area } : a; }), nivel: p.nivel || 0, nome: p.nome, usoPadrao: acima && (dadosEst(acima.id).paredes || []).length ? "residencial" : "forro", escadas: tpEscadasEstrutura(d.areas || []), edicoes: (estrutura.edicoes || {})[p.id] || [] }; });
  }, [estrutura.ativa, estrutura.edicoes, paredes, areas, dadosPav, pavimentos, pavAtivo, ehReforma, ocultos, estMadeira]); // eslint-disable-line react-hooks/exhaustive-deps
  // lançamento na hora (planta); cargas e dimensionamento logo depois de parar de
  // mexer (são mais pesados) — enquanto isso a planta mostra o lançamento
  const estLancRapido = useMemo(() => (estLista ? esLancarPavimentos(estLista, estrutura.params) : null), [estLista, estrutura.params]);
  const [estCalc, setEstCalc] = useState(null);
  useEffect(() => {
    if (!estLista) { setEstCalc(null); return undefined; }
    const t = setTimeout(() => { try { setEstCalc({ lista: estLista, params: estrutura.params, ...esCalcularEstrutura(estLista, estrutura.params) }); } catch (err) { setEstCalc(null); } }, 300);
    return () => clearTimeout(t);
  }, [estLista, estrutura.params]);
  const estPorPav = useMemo(() => {
    if (!estLista) return {};
    const ok = estCalc && estCalc.lista === estLista && estCalc.params === estrutura.params, lanc = ok ? estCalc.lanc : estLancRapido, r = {};
    lanc.forEach((e, k) => { r[pavsOrd[k].id] = e; });
    // descida de cargas e dimensionamento, guardados à parte para não virarem pilar/viga
    Object.defineProperty(r, "_descida", { value: ok ? estCalc.desc : null, enumerable: false });
    Object.defineProperty(r, "_dim", { value: ok ? estCalc.dim : null, enumerable: false });
    Object.defineProperty(r, "_calc", { value: ok ? estCalc : null, enumerable: false });
    Object.defineProperty(r, "_ids", { value: pavsOrd.map((p) => p.id), enumerable: false });
    return r;
  }, [estLista, estLancRapido, estCalc]); // eslint-disable-line react-hooks/exhaustive-deps
  const estAvisos = useMemo(() => {
    if (!estrutura.ativa) return [];
    const r = [];
    pavsOrd.forEach((p, k) => {
      const est = estPorPav[p.id]; if (!est) return;
      const abaixo = k > 0 && estPorPav[pavsOrd[k - 1].id] ? estPorPav[pavsOrd[k - 1].id].pilares : null;
      for (const a of esVerificar(est, dadosEst(p.id).paredes || [], estrutura.params, { pilaresAbaixo: abaixo })) {
        if (a.ref === "geral" && k > 0) continue;
        r.push({ ...a, pav: p.id, pavNome: p.nome });
      }
      // altura livre sobre a escada (viga em cima dos degraus)
      for (const x of esAlturaLivreEscada(est, tpEscadasEstrutura(dadosEst(p.id).areas || []))) {
        r.push({ tipo: "compat", ref: x.viga, texto: `${x.viga} passa a ${tpFmt(x.livre)} m do degrau da escada — a altura livre mínima usual é ${tpFmt(ES_ALTURA_LIVRE_ESCADA)} m. Mude a viga de lugar ou aumente o furo da laje.`, ponto: x.ponto, norma: "código de obras / NBR 9077 (a conferir)", pav: p.id, pavNome: p.nome });
      }
    });
    // vento e estabilidade global (a estrutura toda)
    const vt = estPorPav._dim && estPorPav._dim.vento;
    if (vt && pavsOrd[0]) for (const a of vt.avisos || []) r.push({ ...a, ref: "vento", pav: pavsOrd[0].id, pavNome: pavsOrd[0].nome, norma: "NBR 6123 / NBR 6118" });
    return r;
  }, [estPorPav]); // eslint-disable-line react-hooks/exhaustive-deps
  // cargas por pavimento (NBR 6120): paredes sobre as vigas, lajes, telhado
  const estCargas = useMemo(() => {
    if (!estrutura.ativa) return [];
    const hV = ({ ...ES_PADRAO, ...(estrutura.params || {}) }).viga.h;
    return pavsOrd.map((p, k) => {
      const d = dadosEst(p.id), acima = pavsOrd[k + 1], usoP = acima && (dadosEst(acima.id).paredes || []).length ? "residencial" : "forro";
      let par = 0, lg = 0, lq = 0, tel = 0, telQ = 0; const falta = [];
      for (const w of d.paredes || []) { const c = esCargaParede(w, hV); par += c.linha * c.L; }
      for (const a of d.areas || []) {
        if (!a.pts || a.pts.length < 3) continue;
        if (a.tipo === "laje") { const c = esCargaLaje(a, usoP), A = tpAreaPoli(a.pts); lg += c.g * A; lq += c.q * A; }
        if (a.tipo === "telhado") {
          const ls = (a.lados || []).filter((l) => l && l.inclina !== false && l.pct != null), pct = ls.length ? ls.reduce((t, l) => t + (+l.pct || 0), 0) / ls.length : tpTelha(a.telha).pct;
          const c = esCargaTelhado(a, pct); let Ap = 0; try { Ap = tpTelhadoGeo(a).areaProjecao || 0; } catch (err) { Ap = tpAreaPoli(a.pts); }
          tel += c.g * Ap; telQ += (c.q || 0) * Ap; if (c.falta) { if (c.estimado.telha) falta.push("peso da telha"); if (c.estimado.estrutura) falta.push("peso da estrutura do telhado"); }
        }
      }
      return { id: p.id, nome: p.nome, paredes: par, lajeG: lg, lajeQ: lq, telhado: tel, telhadoQ: telQ, total: par + lg + lq + tel + telQ, falta };
    });
  }, [estrutura, paredes, areas, dadosPav, pavimentos, pavAtivo, ehReforma, ocultos]); // eslint-disable-line react-hooks/exhaustive-deps
  const estQtd = useMemo(() => {
    const t = { pilares: { n: 0, concreto: 0, forma: 0 }, vigas: { n: 0, comprimento: 0, concreto: 0, forma: 0 }, baldrames: { n: 0, comprimento: 0, concreto: 0, forma: 0 }, lajes: { n: 0, area: 0, concreto: 0, forma: 0 }, concreto: 0, forma: 0 };
    for (const p of pavsOrd) {
      const est = estPorPav[p.id]; if (!est) continue;
      const ps = dadosEst(p.id).paredes || [], H = ps.length ? Math.max(...ps.map((w) => w.h || 0)) : altM;
      const q = esQuantitativos(est, H || altM);
      for (const g of ["pilares", "vigas", "baldrames", "lajes"]) for (const k of Object.keys(q[g])) t[g][k] += q[g][k];
      t.concreto += q.concreto; t.forma += q.forma;
    }
    return t;
  }, [estPorPav]); // eslint-disable-line react-hooks/exhaustive-deps
  // cargas de cada pilar e viga, por pavimento (descida de cargas)
  const estDescida = useMemo(() => {
    const d = estPorPav._descida; if (!d) return null;
    const porPav = {}, dimPav = {}, dm = estPorPav._dim; (estPorPav._ids || []).forEach((id, k) => { porPav[id] = d.pavimentos[k]; if (dm) dimPav[id] = dm.pavimentos[k]; });
    const fund = [...d.fundacao].sort((a, b) => a.id.localeCompare(b.id, "pt-BR", { numeric: true }));
    // peças que não passam no dimensionamento (uma linha por tramo)
    const falhas = [], lajes = [];
    if (dm) (estPorPav._ids || []).forEach((id, k) => {
      const nome = (pavimentos.find((p) => p.id === id) || {}).nome, vistos = new Set();
      for (const [vid, r] of Object.entries(dm.pavimentos[k].vigas)) { if (r.ok || vistos.has(r.tramo)) continue; vistos.add(r.tramo); falhas.push({ pav: id, pavNome: nome, id: vid, nome: r.tramo.replace(/\+/g, " + "), texto: r.motivos.join("; "), sugestao: r.hMin ? `passa com ${Math.round(r.b * 100)} × ${Math.round(r.hMin * 100)}` : "nem com 80 cm de altura: pede pilar no meio do vão" }); }
      // lajes: um item por painel (região entre vigas)
      (dm.pavimentos[k].lajes || []).forEach((r, i) => {
        const pn = d.pavimentos[k].paineis[i]; if (!r || !pn) return;
        lajes.push({ pav: id, pavNome: nome, r, pn });
        if (!r.ok) falhas.push({ pav: id, pavNome: nome, ponto: pn.centro, nome: `Laje ${ES_TIPOS_LAJE[r.tipo] ? r.tipo === "macica" ? "maciça" : r.tipo === "trelicada" ? "treliçada" : "protendida" : ""}${r.l ? ` (vão ${tpFmt(r.l)} m)` : ""}`, texto: r.motivos.join("; "), sugestao: r.heSugerido ? `passa com enchimento de ${Math.round(r.heSugerido * 100)} cm (altura ${Math.round((r.heSugerido + pn.pre.capa) * 100)} cm)` : r.tipo === "macica" && !pn.balanco ? "aumente a espessura" : "" });
      });
      for (const [pid, r] of Object.entries(dm.pavimentos[k].pilares)) if (!r.ok) falhas.push({ pav: id, pavNome: nome, id: pid, nome: pid, texto: r.motivos.join("; "), sugestao: r.hSugerida ? `passa com ${Math.round(r.b * 100)} × ${Math.round(r.hSugerida * 100)}` : "pede seção mais larga (parede mais grossa)" });
    });
    if (dm) {
      const id0 = (estPorPav._ids || [])[0], nome0 = (pavimentos.find((p) => p.id === id0) || {}).nome;
      for (const f of dm.fundacao || []) if (!f.ok) falhas.push({ pav: id0, pavNome: nome0, id: f.id, nome: `Fundação ${f.id}`, texto: f.motivos.join("; "), sugestao: "" });
      (estPorPav._ids || []).forEach((id, k) => (dm.pavimentos[k].escadas || []).forEach((e) => { if (!e.ok) falhas.push({ pav: id, pavNome: (pavimentos.find((p) => p.id === id) || {}).nome, nome: "Escada", texto: e.motivos.join("; "), sugestao: "" }); }));
    }
    const nV = dm ? dm.pavimentos.reduce((t, p) => t + new Set(Object.values(p.vigas).map((r) => r.tramo)).size, 0) : 0, nP = dm ? dm.pavimentos.reduce((t, p) => t + Object.keys(p.pilares).length, 0) : 0;
    return { porPav, dimPav, fundacao: fund, total: fund.reduce((t, f) => t + f.Nk, 0), avisos: d.pavimentos.flatMap((p) => p.avisos || []), falhas, lajes, fundacao: dm ? dm.fundacao || [] : [], negativas: dm ? (estPorPav._ids || []).flatMap((id, k) => (dm.pavimentos[k].negativas || []).map((n) => ({ ...n, pav: id }))) : [], escadas: dm ? (estPorPav._ids || []).flatMap((id, k) => (dm.pavimentos[k].escadas || []).map((e) => ({ ...e, pav: id }))) : [], ajustes: ((estPorPav._calc || {}).ajustes || []).map((a) => ({ ...a, pav: (estPorPav._ids || [])[a.k], pavNome: (pavimentos.find((p) => p.id === (estPorPav._ids || [])[a.k]) || {}).nome })), nV, nP, aco: dm ? dm.aco : {}, ca50: dm ? dm.ca50 : 0, ca60: dm ? dm.ca60 : 0, vento: dm ? dm.vento : null };
  }, [estPorPav]);
  // estrutura calculada → campos do orçamento de obra (colunas, vigas de respaldo, baldrames)
  const estOrc = useMemo(() => { const c = estPorPav._calc; if (!c) return null; try { return esParaOrcamento(c.lista, c); } catch (err) { return null; } }, [estPorPav]);
  // madeiramento lançado → orçamento (metros de cada peça do cadastro; o orçamento soma a perda)
  const madOrc = useMemo(() => {
    const it = {}, un = {}; for (const m of Object.values(estMadeira)) for (const [k, v] of Object.entries(m.resumo)) { it[k] = (it[k] || 0) + v; un[k] = (m.unidades || {})[k] || "m"; }
    const itens = Object.fromEntries(Object.entries(it).filter(([, v]) => v > 0.05).map(([k, v]) => [k, Math.round(v * 100) / 100]));
    return Object.keys(itens).length ? { itens, unidades: Object.fromEntries(Object.keys(itens).map((k) => [k, un[k]])), pontaletes: Object.values(estMadeira).reduce((s, m) => s + m.pecas.filter((p) => p.tipo === "pontalete").length, 0) } : null;
  }, [estMadeira]);
  // resumo de aço (barras de 12 m por bitola) e concreto por elemento — Tabelas
  const estResumo = useMemo(() => { const c = estPorPav._calc; if (!c) return null; try { return esResumoMateriais(c.lista, c); } catch (err) { return null; } }, [estPorPav]);
  const [copiouResumo, setCopiouResumo] = useState(false);
  const [resumoAberto, setResumoAberto] = useState(false); // tabela de aço e concreto em tela grande
  const copiarResumo = () => {
    if (!estResumo) return;
    const f = (x, k = 2) => tpFmt(x, k), L = [["Aço", "Bitola", "Metros", "Barras 12 m", "kg"].join("\t"), ...estResumo.aco.map((a) => [a.aco, `Ø${String(a.d).replace(".", ",")} mm`, f(a.m, 0), a.barras, f(a.kg, 0)].join("\t")),
      ["", "Total", "", estResumo.aco.reduce((t, a) => t + a.barras, 0), f(estResumo.aco.reduce((t, a) => t + a.kg, 0), 0)].join("\t"), "",
      ["Elemento", "Concreto (m³)", ...estResumo.bitolas.map((d) => `Ø${String(d).replace(".", ",")} (barras)`)].join("\t"),
      ...estResumo.grupos.map((g) => [g.nome, f(g.concreto), ...estResumo.bitolas.map((d) => g.barras[d] || "")].join("\t")),
      ["Total", f(estResumo.concreto), ...estResumo.bitolas.map(() => "")].join("\t")];
    try { navigator.clipboard.writeText(L.join("\n")).then(() => { setCopiouResumo(true); setTimeout(() => setCopiouResumo(false), 2000); }); } catch (err) { /* sem área de transferência */ }
  };
  const dadosFinal = (id) => { const d = id === pavAtivo ? tpJuntarFase({ paredes, areas }, ocultos) : dadosDe(id); return vistaEf ? tpSepararFase(d, "final") : d; };
  const convObra = () => {
    if (!ehReforma) return tpComEstrutura(tpDesenhoParaObraPavs(pavsOrd.map((p) => ({ ...dadosFinal(p.id), nome: p.nome }))), estOrc, madOrc);
    const cheios = pavsOrd.map((p) => ({ ...(p.id === pavAtivo ? tpJuntarFase({ paredes, areas }, ocultos) : dadosDe(p.id)), nome: p.nome }));
    const novos = cheios.map((d) => ({ ...tpSoNova(d), cobertura: (tpSepararFase(d, "final").areas || []).filter((a) => (a.tipo === "laje" || a.tipo === "telhado") && a.pts && a.pts.length >= 3).map((a) => a.pts) }))
      .filter((d, k) => k === 0 || d.paredes.length || d.areas.length);
    const conv = tpComEstrutura(tpDesenhoParaObraPavs(novos), estOrc, madOrc), mx = tpMatrizReforma(cheios);
    return { ...conv, projeto: { ...conv.projeto, existente: mx, memorialReforma: tpMemorialReforma(cheios) }, linhas: [
      ["Reforma", "nos blocos do orçamento entra só o que é novo no desenho; o existente que fica não é orçado de novo"],
      ...conv.linhas,
      ["Demolir (Construção existente)", `${tpFmt(mx.alvenaria.remover)} m² de parede · ${mx.esquadria.remover} esquadria${mx.esquadria.remover === 1 ? "" : "s"} · ${tpFmt(mx.contrapiso.remover)} m² de contrapiso`],
      ["Esquadria nova em parede existente", `${mx.esquadria.executar} (instalação, Construção existente)`]] };
  };
  // pavimento logo abaixo do ativo (referência em cinza na planta)
  const pavAbaixo = (() => { const k = pavsOrd.findIndex((p) => p.id === pavAtivo); return k > 0 ? pavsOrd[k - 1] : null; })();
  const irParaPav = (id) => {
    if (id === pavAtivo || !pavimentos.some((p) => p.id === id)) return;
    const novos = { ...dadosPav, [pavAtivo]: tpJuntarFase({ paredes, areas }, ocultos) };
    const d = tpSepararFase(novos[id] || { paredes: [], areas: [] }, vistaEf);
    setDadosPav(novos); setPavAtivo(id); setParedes(d.paredes); setAreas(d.areas); setOcultos(d.ocultos);
    setSel([]); setInicio(null); setPoli([]); setAncora(null); setDividir(null);
    sepAnterior.current = null; ambientesFeitos.current = null;
  };
  const novoPavimento = () => {
    registrar();
    const topo = pavsOrd[pavsOrd.length - 1], dT = dadosDe(topo.id);
    const hMax = Math.max(0, ...dT.paredes.map((w) => w.h || 0)) || altM;
    const esLaje = Math.max(0.1, ...dT.areas.filter((a) => a.tipo === "laje").map((a) => a.esp || 0.1));
    const nivel = r3(topo.nivel + hMax + esLaje);
    const id = "pav" + Date.now().toString(36);
    const nome = `Pav ${pavsOrd.length}`;
    // nasce com as paredes de periferia do pavimento de baixo (sem portas/janelas)
    const ext = tpParedesExternas(dT.paredes).map(({ ab, cotaDesl, semCota, ...w }) => ({ ...w }));
    // laje entre os pavimentos: se o de baixo ainda não tem, nasce pelo contorno
    // externo das paredes, no topo delas (10 cm)
    let areasT = dT.areas, lajeNova = false;
    if (!areasT.some((a) => a.tipo === "laje")) {
      let peg = []; try { peg = tpPegadaConstruida(tpParedesDesenho(dT.paredes)) || []; } catch (err) { peg = []; }
      const lajes = peg.filter((P) => P && P.length >= 3).map((P) => ({ tipo: "laje", pts: P.map((q) => ({ x: r3(q.x), y: r3(q.y) })), esp: 0.1, cota: r3(hMax) }));
      if (lajes.length) { areasT = [...areasT, ...lajes]; lajeNova = true; }
    }
    const baseT = topo.id === pavAtivo ? tpJuntarFase({ paredes, areas: areasT }, ocultos) : { ...dT, areas: areasT };
    setPavimentos([...pavimentos, { id, nome, nivel }]);
    setDadosPav({ ...dadosPav, [pavAtivo]: tpJuntarFase({ paredes, areas }, ocultos), [topo.id]: baseT, [id]: { paredes: ext, areas: [] } });
    setPavAtivo(id); setParedes(ext); setAreas([]); setOcultos(TP_SEM_OCULTOS);
    setSel([]); setInicio(null); setPoli([]); setAncora(null); setDividir(null);
    sepAnterior.current = null; ambientesFeitos.current = null;
    avisar(`${nome} criado no nível ${tpFmt(nivel)} m${ext.length ? `, com ${ext.length} parede${ext.length > 1 ? "s" : ""} de periferia copiada${ext.length > 1 ? "s" : ""}` : ""}${lajeNova ? "; laje criada sobre o " + topo.nome : ""}.`);
  };
  // leva (copia) as paredes selecionadas para o pavimento de cima — paredes que sobem
  const levarParaCima = (idx) => {
    const k = pavsOrd.findIndex((p) => p.id === pavAtivo), acima = pavsOrd[k + 1];
    if (!acima) { avisar("Não há pavimento acima. Crie um em Pavimentos."); return; }
    const novas = idx.map((i) => paredes[i]).filter(Boolean).map(({ ab, cotaDesl, semCota, ...w }) => ({ ...w }));
    const d = dadosPav[acima.id] || { paredes: [], areas: [] };
    const ja = (w) => d.paredes.some((x) => Math.hypot(x.a.x - w.a.x, x.a.y - w.a.y) < 1e-3 && Math.hypot(x.b.x - w.b.x, x.b.y - w.b.y) < 1e-3);
    const add = novas.filter((w) => !ja(w));
    if (add.length) registrar();
    setDadosPav({ ...dadosPav, [acima.id]: { ...d, paredes: [...d.paredes, ...add] } });
    avisar(add.length ? `${add.length} parede${add.length > 1 ? "s" : ""} levada${add.length > 1 ? "s" : ""} para o ${acima.nome}.` : `Essas paredes já existem no ${acima.nome}.`);
  };
  const alturaEscada = () => { const k = pavsOrd.findIndex((p) => p.id === pavAtivo), acima = pavsOrd[k + 1]; return acima ? r3(acima.nivel - pavAt.nivel) : r3(altM + 0.1); };
  const editarPav = (id, mud) => { registrar(); setPavimentos(pavimentos.map((p) => (p.id === id ? { ...p, ...mud } : p))); };
  const excluirPav = (id) => {
    if (pavsOrd[0].id === id) return; // o térreo não sai
    registrar();
    const resto = pavimentos.filter((p) => p.id !== id), { [id]: _fora, ...dRest } = dadosPav;
    if (id === pavAtivo) {
      const alvo = [...resto].sort((a, b) => a.nivel - b.nivel)[0], d = dRest[alvo.id] || { paredes: [], areas: [] };
      setPavAtivo(alvo.id); setParedes(d.paredes); setAreas(d.areas); setSel([]);
    }
    setPavimentos(resto); setDadosPav(dRest);
  };
  // Nível do apoio do telhado: automático = topo do que está embaixo dele
  // (laje: nível + espessura; parede: altura). Só vale o digitado depois que o
  // usuário muda o campo (cotaManual), como o "deslocamento da base" do Revit.
  const apoioTelhado = (a) => {
    if (a.cotaManual) return a.cota || 0;
    const pts = a.pts || []; let topo = 0, achou = false;
    for (const l of areas) {
      if (l.tipo !== "laje" || !l.pts || l.pts.length < 3) continue;
      if (tpDentroPoli(tpCentro(l.pts), pts)) { topo = Math.max(topo, (l.cota || 0) + (l.esp || 0)); achou = true; }
    }
    for (const w of paredes) {
      if (tpDentroPoli({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, pts)) { topo = Math.max(topo, w.h || 0); achou = true; }
    }
    return achou ? r3(topo) : (a.cota != null ? a.cota : altM);
  };
  const geoTelhado = (a) => tpTelhadoGeo({ ...a, cota: apoioTelhado(a) });
  const visDe = (d) => (vistaEf && d ? tpSepararFase(d, vistaEf) : d); // outro pavimento, como a fase mostra
  // virou reforma: o que já estava desenhado é o existente; daí em diante quem
  // nasce ganha a fase da vista. Deixou de ser reforma: tudo volta a aparecer.
  const migrouFases = useRef(false);
  useEffect(() => {
    if (!ehReforma) {
      migrouFases.current = false;
      if (tpTemOcultos(ocultos)) { const j = tpJuntarFase({ paredes, areas }, ocultos); setParedes(j.paredes); setAreas(j.areas); setOcultos(TP_SEM_OCULTOS); }
      return;
    }
    if (!migrouFases.current) {
      migrouFases.current = true;
      const s = tpSepararFase(tpMarcarFase(tpJuntarFase({ paredes, areas }, ocultos), "existente"), faseVista);
      setParedes(s.paredes); setAreas(s.areas); setOcultos(s.ocultos);
      setDadosPav((dp) => { let m = false; const n = {}; for (const [k, d] of Object.entries(dp)) { const x = tpMarcarFase(d, "existente"); m = m || x.paredes !== d.paredes || x.areas !== d.areas; n[k] = { ...d, ...x }; } return m ? n : dp; });
      return;
    }
    const x = tpMarcarFase({ paredes, areas }, tpFaseDaVista(faseVista));
    if (x.paredes !== paredes) setParedes(x.paredes);
    if (x.areas !== areas) setAreas(x.areas);
  }, [ehReforma, paredes, areas]); // eslint-disable-line react-hooks/exhaustive-deps
  const trocarFase = (v) => {
    if (v === faseVista) return;
    const s = tpSepararFase(tpJuntarFase({ paredes, areas }, ocultos), ehReforma ? v : null);
    setFaseVista(v); setParedes(s.paredes); setAreas(s.areas); setOcultos(s.ocultos);
    setSel([]); setInicio(null); setPoli([]); setAncora(null); setDividir(null); sepAnterior.current = null; ambientesFeitos.current = null;
    const fx = TP_FASES_REFORMA.find((x) => x.id === v); if (fx) avisar(`Fase ${fx.rotulo}: ${fx.dica.charAt(0).toLowerCase() + fx.dica.slice(1)}.`);
  };
  // fase e demolição do que está selecionado (paredes, esquadrias e áreas)
  const chavesFase = () => sel.filter((k) => k[0] === "p" || k[0] === "a" || k[0] === "o");
  const elDaChave = (k) => (k[0] === "p" ? paredes[+k.slice(1)] : k[0] === "a" ? areas[+k.slice(1)] : k[0] === "o" ? (aberturaEm(k, paredes) || {}).o : null);
  const mudarFaseSel = (patch) => {
    const ks = new Set(chavesFase()); if (!ks.size) return;
    const ps = paredes.map((w, i) => {
      let x = ks.has("p" + i) ? { ...w, ...patch } : w;
      if ((x.ab || []).some((o) => ks.has("o" + o.id))) x = { ...x, ab: x.ab.map((o) => (ks.has("o" + o.id) ? { ...o, ...patch } : o)) };
      if (x.fase === "nova" && x.demolir) { const { demolir: _d, ...y } = x; x = y; }
      return x;
    });
    const ars = areas.map((a, i) => (ks.has("a" + i) ? (() => { const y = { ...a, ...patch }; if (y.fase === "nova") delete y.demolir; return y; })() : a));
    mudar(ps, ars, true);
    // saiu da vista (ex.: ficou "nova" na vista do existente): esconde já
    const s = tpSepararFase(tpJuntarFase({ paredes: ps, areas: ars }, ocultos), vistaEf);
    if (s.paredes.length !== ps.length || s.areas.length !== ars.length || s.ocultos.aberturas.length !== ocultos.aberturas.length) { setParedes(s.paredes); setAreas(tpNumerarAmbientes(s.areas)); setOcultos(s.ocultos); setSel([]); }
  };
  const mudarVars = (v) => {
    setVarsOrc(v);
    if (obraLigada && data && save) { save(tpVarsEmData(data, obraLigada.id, v)); avisar("Variáveis gravadas no orçamento da obra. Recalcule o orçamento para ver o efeito."); }
  };
  const ligarObra = (novaId) => {
    if (!data || !save) return;
    save(tpLigarObraEmData(data, projeto.id, novaId, obraId));
    setObraId(novaId || null);
    avisar(novaId ? `Ligado à obra "${((data.obras || []).find((o) => o.id === novaId) || {}).nome || ""}".` : "Desligado da obra.");
  };
  const podeOrcar = !!(data && save && projeto.clienteId && typeof gerarOrcamentoObra === "function");
  // Sincronização: com a obra ligada, os campos do orçamento de obra que o
  // desenho gera (paredes, área, laje, telhado) são gravados sozinhos, 1,5 s
  // depois da última alteração e ao sair do editor. O orçamento em si só é
  // recalculado no botão (fica marcado como desatualizado na obra).
  const sincronizarAgora = useRef(null);
  sincronizarAgora.current = () => {
    if (!sincronizar || !obraLigada || !data || !save) return;
    const conv = convObra();
    const mesclado = tpMesclarProjetoObra(obraLigada.projeto, conv, projeto.id, varsOrc);
    if (tpAssinaturaDesenho(mesclado) === tpAssinaturaDesenho(obraLigada.projeto)) return;
    const atualizada = { ...obraLigada, projeto: mesclado };
    save({ ...data, obras: (data.obras || []).map((o) => (o.id === atualizada.id ? atualizada : o)) });
    setUltimaSinc(new Date());
  };
  const sincPendente = useRef(false);
  useEffect(() => {
    if (!sincronizar || !obraLigada) return;
    sincPendente.current = true;
    const t = setTimeout(() => { sincPendente.current = false; sincronizarAgora.current(); }, 1500);
    return () => clearTimeout(t);
  }, [paredes, areas, obraId, sincronizar, !!obraLigada, dadosPav, pavimentos, estOrc, madOrc]);
  useEffect(() => () => { if (sincPendente.current) sincronizarAgora.current(); }, []);
  const gerarObra = () => {
    const conv = convObra();
    const base = obraLigada || {
      id: "obra_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), clienteId: projeto.clienteId, nome: projeto.nome,
      status: "planejamento", dataInicio: "", dataFim: "", responsavel: "", descricao: "Criada a partir do Projetar.", ativo: true, clientePagaDireto: false,
      enderecoProprio: false, cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", estado: "",
    };
    const projetoObra = tpMesclarProjetoObra(base.projeto || (varsOrc ? tpAplicarVarsNaObra(null, varsOrc) : undefined), conv, projeto.id, varsOrc);
    const r = gerarOrcamentoObra(projetoObra, data);
    const orcamento = { geradoEm: new Date().toISOString(), versao: ((base.orcamento && base.orcamento.versao) || 0) + 1,
      itens: r.itens.map(({ memoria, ...i }) => i), totais: r.totais, qualidade: r.qualidade, avisos: r.avisos };
    const obraNova = { ...base, projeto: projetoObra, orcamento, projetoDesenhoId: projeto.id };
    const obras = Array.isArray(data.obras) ? data.obras : [];
    save({ ...data, obras: obraLigada ? obras.map((o) => (o.id === obraNova.id ? obraNova : o)) : [...obras, obraNova] });
    setObraId(obraNova.id);
    setPainelObra("feito");
  };
  const criarArea = (pts) => {
    if (pts.length >= 3 && ferramenta === "telhado") {
      const tel = TP_TELHAS[0];
      mudar(null, [...areas, { tipo: "telhado", pts, cota: null, cotaManual: false, beiral: 0.6, telha: tel.id, lados: pts.map(() => ({ inclina: true, pct: tel.pct })) }]);
    } else if (pts.length >= 3 && tpEhPoli(ferramenta)) {
      const t = TP_AREA_TIPOS[ferramenta];
      mudar(null, [...areas, { tipo: ferramenta, pts, esp: t.esp, cota: ferramenta === "laje" ? altM : 0 }]);
    }
  };
  const finalizarPoli = () => { criarArea(poli); setPoli([]); setAncora(null); };
  const finalizar = () => { if (poli.length) finalizarPoli(); setInicio(null); setAncora(null); };
  // Botão direito (ou toque longo no celular): seleciona o que está embaixo,
  // se ainda não estiver selecionado, e abre o menu de ações no cursor.
  const abrirMenuCtx = (clientX, clientY, chave, mundo) => {
    if (chave && !sel.includes(chave)) { setSel([chave]); if (ferramenta !== "selecionar" && ferramenta !== "mover") trocarFerramenta("selecionar"); }
    const W = window.innerWidth, H = window.innerHeight;
    setMenuCtx({ x: Math.max(8, Math.min(clientX, W - 298)), y: clientY, cy: clientY, t: Date.now(), mundo: mundo || null });
  };
  const menuRef = useRef(null);
  useEffect(() => { // menu fica invisível até ser medido, então não pisca
    const el = menuRef.current; if (!menuCtx || !el || menuCtx.medido) return;
    const H = window.innerHeight, h = el.offsetHeight, folga = 8, cy = menuCtx.cy;
    let y = cy;
    if (cy + h > H - folga) y = cy - h >= folga ? cy - h : Math.max(folga, H - folga - h);
    setMenuCtx({ ...menuCtx, y, maxH: H - 2 * folga, medido: true });
  }, [menuCtx]);
  const separadoresAtuais = () => areas.filter((a) => a.tipo === "separador" && a.pts && a.pts.length === 2).map((a) => ({ a: a.pts[0], b: a.pts[1] }));
  const avisar = (txt) => { setAviso(txt); clearTimeout(avisar.t); avisar.t = setTimeout(() => setAviso(""), 3500); };
  // troca o desenho (todos os pavimentos) pelo do IFC; Ctrl+Z desfaz
  const usarIfcNoDesenho = async (res, rotulo) => {
    // fase só com muros, portas ou pisos (demolir): serve para medir, não para desenhar
    if (!res || !Array.isArray(res.pavimentos) || !res.pavimentos.length) {
      const msg = "Este arquivo não tem um pavimento com paredes inteiras: ele entra nas medidas (Levar para o Orçamento), mas não dá para desenhar com ele.";
      if (typeof dialogo !== "undefined" && dialogo.alertar) await dialogo.alertar({ titulo: "Não dá para desenhar", mensagem: msg }); else window.alert(msg);
      return;
    }
    const n = (res && res.resumo && res.resumo.paredes) || 0;
    const msg = `As paredes e os ambientes deste desenho saem e entram os do IFC${rotulo ? ` (${rotulo})` : ""}: ${n} paredes. Cortes e estrutura ficam. Dá para desfazer com Ctrl+Z.`;
    const ok = typeof dialogo !== "undefined" && dialogo.confirmar
      ? await dialogo.confirmar({ titulo: "Usar o IFC no desenho?", mensagem: msg, confirmar: "Usar no desenho" })
      : window.confirm(msg);
    if (!ok) return;
    const novo = tpProjetoDoIfc(res);
    let L = Array.isArray(novo.pavimentos) && novo.pavimentos.length
      ? [...novo.pavimentos].sort((a, b) => (a.nivel || 0) - (b.nivel || 0))
      : [{ id: "t", nome: "Térreo", nivel: 0, paredes: novo.paredes || [], areas: novo.areas || [] }];
    // reforma: o que veio sem fase do arquivo é existente (as fases do Revit já vêm marcadas)
    if (ehReforma) L = L.map((p) => ({ ...p, ...tpMarcarFase(p, "existente") }));
    const cont = { ex: 0, nova: 0, dem: 0 }; for (const p of L) for (const w of p.paredes || []) { if (w.fase === "nova") cont.nova++; else if (w.demolir) cont.dem++; else cont.ex++; }
    registrar();
    restaurar({ pavimentos: L.map(({ paredes: _p, areas: _a, ...m }) => ({ ...m, nivel: +m.nivel || 0 })),
      dadosPav: Object.fromEntries(L.map((p) => [p.id, { paredes: p.paredes || [], areas: p.areas || [] }])),
      pavAtivo: L[0].id, paredes: L[0].paredes || [], areas: L[0].areas || [] });
    setIfcAberto(false); setIfcSolto(null);
    // enquadra o desenho novo (depois que a tela redesenhar com ele)
    setTimeout(() => { try { if (atual.current && atual.current.ajustar) atual.current.ajustar(); } catch (err) { /* sem vista */ } }, 120);
    avisar(ehReforma && (cont.nova || cont.dem)
      ? `IFC${rotulo ? ` (${rotulo})` : ""} no desenho, com as fases do Revit: ${cont.ex} paredes existentes, ${cont.dem} a demolir${res.juntadas ? ` (do ${res.juntadasDe || "outro arquivo"})` : ""} e ${cont.nova} novas${res.mesmas ? `; ${res.mesmas} paredes estavam nos dois arquivos, como existente e como nova no mesmo lugar, e ficaram como existentes` : ""}. Troque a vista no menu Fases.`
      : `IFC${rotulo ? ` (${rotulo})` : ""} no desenho: ${n} paredes em ${L.length} ${L.length === 1 ? "pavimento" : "pavimentos"}. Ctrl+Z desfaz.`);
  };
  // Clique dentro de um cômodo: acha o espaço fechado pelas paredes e pede o nome
  const inserirAmbienteEm = (pt) => {
    const ja = areas.findIndex((a) => a.tipo === "ambiente" && a.pts && tpDentroPoli(pt, a.pts));
    if (ja >= 0) {
      // Já tem ambiente aqui: o clique vira "dividir". Desenha-se a linha de
      // separação de uma parede até a outra; ao fechar, a outra parte pede nome.
      setFerramenta("separador"); setInicio(null); setPoli([]); setAncora(null); setSel(["a" + ja]);
      setDividir({ ai: ja });
      avisar(`Dividir "${areas[ja].nome || "ambiente"}": desenhe a linha de uma parede até a outra. A parte nova pede nome.`);
      return;
    }
    const det = tpDetectarAmbiente(paredes, pt, separadoresAtuais());
    if (!det) { avisar("Clique dentro do cômodo, não em cima da parede."); return; }
    if (det.aberto) { avisar("Esse espaço não está fechado por paredes. Feche o cômodo (ou desenhe a parede que falta) e clique de novo."); return; }
    setNovoAmbiente({ pts: det.pts, ponto: { x: r3(pt.x), y: r3(pt.y) }, nome: "" });
  };
  const confirmarAmbiente = (nome) => {
    const n = String(nome || "").trim() || "Ambiente";
    const idx = areas.length;
    const amb = { tipo: "ambiente", id: tpNovoIdAmb(), nome: n, ponto: novoAmbiente.ponto, pts: novoAmbiente.pts };
    mudar(null, [...areas, amb, ...tpCotasNovas(amb, areas, paredes)]);
    setNovoAmbiente(null);
    setTimeout(() => setSel(["a" + idx]), 0);
  };
  const editarPropriedades = () => {
    if (isMobile) { setMenuAberto(true); return; }
    setTimeout(() => { const el = document.getElementById("tp-o-larg") || document.getElementById("tp-p-comp") || document.getElementById("tp-p-alt") || document.getElementById("tp-a-esp"); if (el) { el.focus(); el.select && el.select(); } }, 50);
  };

  // ---------- vista da planta ----------
  const limites = () => {
    const pts = [...paredes.flatMap((w) => [w.a, w.b]), ...areas.flatMap((a) => a.pts || (a.tipo === "escada" ? tpEscadaGeo(a).contorno : a.tipo === "peca" ? tpPecaContorno(a) : []))];
    if (!pts.length) return { x0: 0, y0: 0, x1: 12, y1: 9 };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    return { x0, y0, x1: Math.max(x1, x0 + 1), y1: Math.max(y1, y0 + 1) };
  };
  // faixa de cima da planta coberta pela barra de ferramentas (px do canvas):
  // o "ajustar à tela" centraliza o desenho na parte que fica visível
  const topoUtil = () => {
    const c = planRef.current, bb = barraRef.current; if (!c || !bb || !c.width) return 0;
    const rc = c.getBoundingClientRect(), rb = bb.getBoundingClientRect(); if (!rc.width || !rb.height || rb.height > rc.height * 0.5) return 0; // barra que ocuparia meia tela: medida sem sentido, ignora
    return Math.max(0, Math.min(c.height * 0.4, (rb.bottom - rc.top + 4) * (c.width / rc.width)));
  };
  // faixa da esquerda coberta pelo painel suspenso (desktop)
  const esquerdaUtil = () => {
    const c = planRef.current, a = asideRef.current; if (!c || !a || !c.width || isMobile || painelOculto) return 0;
    const rc = c.getBoundingClientRect(), ra = a.getBoundingClientRect(); if (!rc.width || !ra.width || ra.width > rc.width * 0.6) return 0;
    return Math.max(0, Math.min(c.width * 0.5, (ra.right - rc.left + 8) * (c.width / rc.width)));
  };
  const ajustar = () => {
    const c = planRef.current; if (!c || !c.width) return;
    const b = limites(), m = 1.5, tp = topoUtil(), hu = c.height - tp, es = esquerdaUtil(), wu = c.width - es;
    const s = Math.min(wu / (b.x1 - b.x0 + 2 * m), hu / (b.y1 - b.y0 + 2 * m));
    vista.current = { s, ox: es + wu / 2 - ((b.x0 + b.x1) / 2) * s, oy: tp + hu / 2 - ((b.y0 + b.y1) / 2) * s };
    desenharPlanta();
  };
  const zoom = (fator, cx, cy) => {
    const c = planRef.current, v = vista.current; if (!c || !v) return;
    const px = cx == null ? c.width / 2 : cx, py = cy == null ? c.height / 2 : cy;
    // zoom máximo: ~30 px por centímetro (dá para ver o detalhe da borda e da esquadria)
    const s2 = Math.min(3000 * (window.devicePixelRatio || 1), Math.max(4, v.s * fator));
    const wx = (px - v.ox) / v.s, wy = (py - v.oy) / v.s;
    vista.current = { s: s2, ox: px - wx * s2, oy: py - wy * s2 };
    desenharPlanta();
  };
  const devPx = (e) => { const c = planRef.current, r = c.getBoundingClientRect(), k = c.width / r.width; return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }; };
  // grade de encaixe acompanha o zoom (mais perto = passo menor), no máximo 0,50 m
  const snap = (v) => { const p = vista.current ? Math.min(TP_GRADE, passoZoom()) : TP_GRADE; return Math.round(Math.round(v / p) * p * 1000) / 1000; };
  const paraMundo = (e) => { const v = vista.current, d = devPx(e); return { x: snap((d.x - v.ox) / v.s), y: snap((d.y - v.oy) / v.s) }; };
  const paraMundoLivre = (d) => { const v = vista.current; return { x: (d.x - v.ox) / v.s, y: (d.y - v.oy) / v.s }; };
  // Ponto do traço: ímã nas pontas de paredes e áreas (vence a grade, para
  // fechar cantos com medidas digitadas) e, com Shift, trava na horizontal
  // ou vertical a partir do ponto anterior (ortogonal).
  const baseTraco = () => (ancora && ancora.ret ? ancora.ret : ancora && ancora.arcoFim ? null : (ferramenta === "parede" || ferramenta === "separador" || ferramenta === "cota" || ferramenta === "escada" || ferramenta === "corte" || ferramenta === "distribuir") ? inicio : (poli.length ? poli[poli.length - 1] : null));
  // Pontos de ímã. Além do eixo (pontas), cada parede oferece os cantos das
  // suas faces: nas pontas soltas, os 4 cantos do retângulo; onde duas paredes
  // se encontram, o cruzamento das faces — que dá a quina de fora e a de
  // dentro. É isso que deixa a laje ir até a face externa da parede.
  const pontosIma = (ign = {}) => {
    const out = [];
    const fora = (i) => i === ign.parede || (ign.paredes && ign.paredes.includes(i)); // paredes que estão se mexendo não servem de ímã
    const faces = paredes.map((w, i) => {
      const l = tpLen(w); if (!l) return null;
      const ux = (w.b.x - w.a.x) / l, uy = (w.b.y - w.a.y) / l, nx = -uy, ny = ux, h = (w.t || 0) / 2;
      return { i, w, ux, uy, nx, ny, h };
    }).filter(Boolean);
    const mesmo = (p, q) => Math.abs(p.x - q.x) < 1e-6 && Math.abs(p.y - q.y) < 1e-6;
    for (const f of faces) {
      if (fora(f.i)) continue;
      const { w, ux, uy, nx, ny, h } = f;
      out.push({ x: w.a.x, y: w.a.y, eixo: true }, { x: w.b.x, y: w.b.y, eixo: true });
      for (const [pt, sgn] of [[w.a, -1], [w.b, 1]]) {
        const solta = !faces.some((g) => g.i !== f.i && !fora(g.i) && (mesmo(g.w.a, pt) || mesmo(g.w.b, pt)));
        if (solta) for (const lado of [1, -1]) out.push({ x: pt.x + sgn * ux * h + lado * nx * h, y: pt.y + sgn * uy * h + lado * ny * h, face: true });
      }
    }
    const cruzar = (p1, d1, p2, d2) => { const den = d1.x * d2.y - d1.y * d2.x; if (Math.abs(den) < 1e-9) return null; const t = ((p2.x - p1.x) * d2.y - (p2.y - p1.y) * d2.x) / den; return { x: p1.x + d1.x * t, y: p1.y + d1.y * t }; };
    for (let a = 0; a < faces.length; a++) for (let b = a + 1; b < faces.length; b++) {
      const f = faces[a], g = faces[b];
      if (fora(f.i) || fora(g.i)) continue;
      if (![f.w.a, f.w.b].some((p) => mesmo(p, g.w.a) || mesmo(p, g.w.b))) continue;
      for (const lf of [1, -1]) for (const lg of [1, -1]) {
        const q = cruzar({ x: f.w.a.x + lf * f.nx * f.h, y: f.w.a.y + lf * f.ny * f.h }, { x: f.ux, y: f.uy }, { x: g.w.a.x + lg * g.nx * g.h, y: g.w.a.y + lg * g.ny * g.h }, { x: g.ux, y: g.uy });
        if (q) out.push({ ...q, face: true });
      }
    }
    // pontas das paredes do pavimento de baixo também atraem (alinhar com ele)
    if (pavAbaixo) for (const w of ((visDe(dadosPav[pavAbaixo.id]) || {}).paredes || [])) out.push(w.a, w.b);
    // ambiente não serve de ímã: o contorno dele é calculado das paredes e
    // anda junto com elas num arraste (puxava a ponta para a posição anterior)
    areas.forEach((a, ai) => { if (a.tipo !== "ambiente" && a.tipo !== "cota" && !(ign.areas && ign.areas.includes(ai))) (a.pts || []).forEach((q, k) => { if (!(ign.area === ai && (ign.vertices || []).includes(k))) out.push(q); }); });
    out.push(...poli);
    return out;
  };
  const pontoDoCursor = (e, opts = {}) => {
    const v = vista.current, d = devPx(e), livre = paraMundoLivre(d), tol = 11 * (window.devicePixelRatio || 1) / v.s;
    // Quinas: as das faces (lado de fora e de dentro da parede) têm preferência
    // sobre o eixo — laje, contrapiso, cota etc. medem pela face. Desenhando
    // parede, o eixo vale igual (a parede liga pelo eixo).
    // Parede sempre se une a outra parede: desenhando (ou esticando a ponta de)
    // uma parede, só valem as pontas no eixo e a linha do eixo — nunca as
    // quinas/linhas das faces, que deixariam a parede solta. Os outros
    // elementos (laje, contrapiso, cota…) usam as faces.
    const modoParede = ferramenta === "parede" || !!opts.parede;
    const prefereFace = !modoParede;
    let ima = null, menor = Infinity;
    for (const q of pontosIma(opts.ignorar)) {
      if (modoParede && q.face) continue;
      const dd = Math.hypot(q.x - livre.x, q.y - livre.y) * (q.eixo && prefereFace ? 1.8 : 1); if (dd < tol && dd < menor) { menor = dd; ima = q; }
    }
    // sem quina por perto: gruda na linha da face (interna ou externa) da parede
    let naFace = null;
    if (!ima) {
      let dmin = 7 * (window.devicePixelRatio || 1) / v.s;
      paredes.forEach((w, i) => {
        if (opts.ignorar && (i === opts.ignorar.parede || (opts.ignorar.paredes && opts.ignorar.paredes.includes(i)))) return;
        const L = tpLen(w); if (!L) return;
        const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, h = (w.t || 0) / 2;
        for (const lado of (modoParede ? [0] : [1, -1])) {
          const ox = w.a.x - uy * h * lado, oy = w.a.y + ux * h * lado, t = (livre.x - ox) * ux + (livre.y - oy) * uy;
          if (t < -h || t > L + h) continue;
          const px = ox + ux * t, py = oy + uy * t, dd = Math.hypot(livre.x - px, livre.y - py);
          if (dd < dmin) { dmin = dd; naFace = { x: px, y: py, ux, uy, ox, oy, ref: { a: { x: ox - ux * h, y: oy - uy * h }, b: { x: ox + ux * (L + h), y: oy + uy * (L + h) }, eixo: lado === 0 } }; }
        }
      });
    }
    let p = ima ? { x: r3(ima.x), y: r3(ima.y), ima: true }
      : naFace ? (() => { // na face: anda pela grade ao longo dela
          const t = (livre.x - naFace.ox) * naFace.ux + (livre.y - naFace.oy) * naFace.uy, ts = Math.abs(naFace.ux) > 0.999 || Math.abs(naFace.uy) > 0.999 ? null : t;
          const q = ts == null ? (Math.abs(naFace.ux) > 0.999 ? { x: snap(naFace.x), y: naFace.y } : { x: naFace.x, y: snap(naFace.y) }) : { x: naFace.x, y: naFace.y };
          return { x: r3(q.x), y: r3(q.y), ima: true, face: true, ref: naFace.ref };
        })()
      : { x: snap(livre.x), y: snap(livre.y) };
    const base = opts.base !== undefined ? opts.base : baseTraco();
    if (base && e.shiftKey) p = Math.abs(p.x - base.x) >= Math.abs(p.y - base.y) ? { x: p.x, y: base.y } : { x: base.x, y: p.y };
    else if (!ima && !naFace) {
      // linhas de alinhamento (como no Revit): se o cursor passa na mesma
      // vertical ou horizontal de um ponto já desenhado, gruda nela e mostra
      // um tracejado até esse ponto
      const tolA = 8 * (window.devicePixelRatio || 1) / v.s;
      // emendas internas de curva não servem de alinhamento (só poluíam a tela)
      const gcR = tpGruposCurva(paredes), cmR = tpParesPonta(paredes), emendas = new Set();
      paredes.forEach((w, i) => { if (gcR[i] >= 0) for (const f of ["a", "b"]) if (cmR[i][f] && gcR[cmR[i][f].j] === gcR[i]) emendas.add(r3(w[f].x) + "|" + r3(w[f].y)); });
      const refs = [...pontosIma(opts.ignorar).filter((q) => !emendas.has(r3(q.x) + "|" + r3(q.y))), ...(inicio ? [inicio] : []), ...(ancora && ancora.ret ? [ancora.ret] : []), ...(ancora && ancora.arcoIni ? [ancora.arcoIni, ancora.arcoFim] : [])];
      let gx = null, gy = null, dx = tolA, dy = tolA;
      for (const q of refs) {
        const ex = Math.abs(q.x - livre.x), ey = Math.abs(q.y - livre.y);
        if (ex < dx && Math.abs(q.y - livre.y) > 1e-6) { dx = ex; gx = q; }
        if (ey < dy && Math.abs(q.x - livre.x) > 1e-6) { dy = ey; gy = q; }
      }
      if (gx || gy) {
        p = { x: gx ? r3(gx.x) : p.x, y: gy ? r3(gy.y) : p.y, guias: [...(gx ? [gx] : []), ...(gy ? [gy] : [])] };
      }
    }
    return p;
  };
  const limpo = (p) => ({ x: p.x, y: p.y });
  // ---------- portas e janelas ----------
  // Parede embaixo do cursor e posição do centro da esquadria ao longo dela:
  // grade de 5 cm, ímã no meio da parede e a 10 cm da face da parede vizinha
  // (a "boneca" de sempre), e nunca passa das faces. A porta abre para o lado
  // em que o cursor está, como no Revit.
  const hospedar = (pt, larg, ps = paredes) => {
    const v = vista.current; if (!v) return null;
    const px = (window.devicePixelRatio || 1) / v.s, tol = 12 * px;
    let best = -1, dmin = Infinity;
    ps.forEach((w, i) => { if (!tpLen(w)) return; const d = tpDistSeg(pt, w.a, w.b); if (d <= Math.max((w.t || 0) / 2 + 0.05, tol) && d < dmin) { dmin = d; best = i; } });
    if (best < 0) return null;
    const w = ps[best], L = tpLen(w), ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L;
    const proj = (pt.x - w.a.x) * ux + (pt.y - w.a.y) * uy, lado = ((pt.x - w.a.x) * -uy + (pt.y - w.a.y) * ux) >= 0 ? 1 : -1;
    const { fa, fb } = tpFacesPonta(ps, best);
    let x = Math.round(proj / 0.05) * 0.05;
    const viz = tpVizinhos(ps, best, proj, proj);
    const imas = [L / 2, (viz.antes + viz.depois) / 2, viz.antes + larg / 2 + 0.10, viz.depois - larg / 2 - 0.10];
    for (const m of imas) if (Math.abs(proj - m) < 10 * px) { x = m; break; }
    x = Math.max(fa + larg / 2, Math.min(L - fb - larg / 2, x));
    return { i: best, x: r3(x), lado, proj, L, fa, fb };
  };
  const previaEsqEm = (pt, mao = maoEsq) => {
    const dm = dimsEsq[tipoEsq] || tpEsq(tipoEsq);
    const h = hospedar(pt, dm.larg); if (!h) return null;
    const ab = { x: h.x, larg: dm.larg, alt: dm.alt, peit: dm.peit || 0 };
    const pp = tpEhPortao(tipoEsq) ? Object.fromEntries(Object.entries({ modelo: dm.modelo, motor: dm.motor || undefined, folhas: dm.folhas, perfil: dm.perfil, vaoBarras: dm.vaoBarras }).filter(([, v]) => v != null && v !== "")) : null;
    return { ...h, tipo: tipoEsq, ...ab, mao, mat: dm.mat, ...(pp ? { portaoP: pp } : {}), motivo: tpValidarAbertura(paredes, h.i, ab, null) };
  };
  const colocarEsquadria = (p) => {
    if (!p) { avisar("Clique em cima de uma parede."); return; }
    if (p.motivo) { avisar(p.motivo + "."); return; }
    const t = tpEsq(p.tipo), id = "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const o = { id, tipo: t.id, x: p.x, larg: p.larg, alt: p.alt, peit: p.peit, lado: p.lado, mao: p.mao, ...(t.mat ? { mat: p.mat || t.mat } : {}), ...(p.portaoP || {}) };
    mudar(paredes.map((w, i) => (i === p.i ? { ...w, ab: [...(w.ab || []), o] } : w)), null, true);
    setSel(["o" + id]); setPreviaEsq(null);
  };
  // número digitado + Enter: distância da esquadria até a face da parede do
  // lado em que o cursor está
  const aplicarDigitadoEsq = () => {
    const d = numDigitado(digitado); setDigitado("");
    const p = previaEsq; if (d == null || !p) return;
    const viz = tpVizinhos(paredes, p.i, p.proj, p.proj);
    const x = p.proj - viz.antes < viz.depois - p.proj ? viz.antes + d + p.larg / 2 : viz.depois - d - p.larg / 2;
    const ab = { x: r3(x), larg: p.larg, alt: p.alt, peit: p.peit };
    colocarEsquadria({ ...p, x: ab.x, motivo: tpValidarAbertura(paredes, p.i, ab, null) });
  };
  // comprimento digitado + Enter: cria o trecho na direção do cursor
  // Retângulo com medidas digitadas: a 1ª medida vai no sentido em que o
  // cursor está indo (de lado = largura, para cima/baixo = comprimento), a 2ª
  // no outro eixo, para o lado onde o cursor estiver. Ex.: 10 Enter 20 Enter.
  const numDigitado = (t) => { t = String(t || "").trim(); const n = parseFloat(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t); return n > 0 ? n : null; };
  const cantoRet = (txt) => {
    const a = ancora.ret, h = hover || a, dx = h.x - a.x, dy = h.y - a.y;
    const sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1, val = numDigitado(txt);
    let cx = h.x, cy = h.y;
    const eixo1 = ancora.d1 ? ancora.d1.eixo : (Math.abs(dx) >= Math.abs(dy) ? "x" : "y");
    if (ancora.d1) {
      if (eixo1 === "x") { cx = a.x + ancora.d1.v; if (val) cy = a.y + sy * val; } else { cy = a.y + ancora.d1.v; if (val) cx = a.x + sx * val; }
    } else if (val) { if (eixo1 === "x") cx = a.x + sx * val; else cy = a.y + sy * val; }
    return { x: r3(cx), y: r3(cy), eixo1 };
  };
  const concluirRet = (p) => {
    const a = ancora.ret;
    if (Math.abs(p.x - a.x) < 1e-6 || Math.abs(p.y - a.y) < 1e-6) return false;
    const cantos = [a, { x: p.x, y: a.y }, { x: p.x, y: p.y }, { x: a.x, y: p.y }];
    if (ferramenta === "parede") mudar([...paredes, ...cantos.map((q, k) => ({ a: q, b: cantos[(k + 1) % 4], t: espM, h: altM }))]);
    else criarArea(cantos);
    setAncora(null); setInicio(null); setPoli([]); setDigitado("");
    return true;
  };
  const aplicarDigitadoRet = () => {
    const val = numDigitado(digitado); setDigitado("");
    if (!val || !ancora || !ancora.ret) return;
    if (!ancora.d1) {
      const a = ancora.ret, h = hover || a, dx = h.x - a.x, dy = h.y - a.y, eixo = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
      setAncora({ ...ancora, d1: { eixo, v: (eixo === "x" ? (dx < 0 ? -1 : 1) : (dy < 0 ? -1 : 1)) * val } });
      return;
    }
    concluirRet(cantoRet(String(val)));
  };
  const aplicarDigitado = () => {
    const t = digitado.trim(); setDigitado("");
    const Ld = parseFloat(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
    const base = baseTraco();
    if (!(Ld > 0) || !base) return;
    let ux = 1, uy = 0;
    if (hover && (hover.x !== base.x || hover.y !== base.y)) { const l = Math.hypot(hover.x - base.x, hover.y - base.y); ux = (hover.x - base.x) / l; uy = (hover.y - base.y) / l; }
    const p = { x: r3(base.x + ux * Ld), y: r3(base.y + uy * Ld) };
    if (ferramenta === "parede") { mudar([...paredes, { a: base, b: p, t: espM, h: altM }]); setInicio(p); }
    else setPoli([...poli, p]);
    setHover({ x: r3(p.x + ux * 0.5), y: r3(p.y + uy * 0.5) }); // mantém a direção para o próximo
  };

  // imagem de uma peça de porcelanato com o granilite, por zoom (cache)
  const granCache = useRef(null);
  const padraoGranilite = (ctx, P0, s, dpr) => {
    const c0 = granCache.current, chave = P0 + "|" + s.toFixed(2) + "|" + dpr;
    if (c0 && c0.chave === chave) return c0.r;
    let r = null;
    try {
      // de muito perto a peça passaria de 2048 px: o padrão repete numa fração
      // da peça (sem aumentar/borrar o grão)
      const m = Math.max(1, Math.ceil(P0 * s / 2048)), Pp = P0 / m, lado = Pp * s, n = Math.ceil(lado);
      if (n >= 8 && typeof document !== "undefined") {
        const cv = document.createElement("canvas"); cv.width = n; cv.height = n;
        const g = cv.getContext("2d");
        if (g) {
          const esc = n / Pp; // px da imagem por metro
          g.strokeStyle = "rgba(255,255,255,0.75)"; g.lineWidth = Math.max(0.7 * dpr, Math.min(0.006 * esc, 2.5 * dpr)); g.lineCap = "round"; g.beginPath();
          const qtd = Math.round(110 * Pp * Pp);
          for (let k = 0; k < qtd; k++) {
            const hsh = (m) => { const t = Math.sin(k * 74.7 + m * 19.3 + 3.1) * 43758.5453; return t - Math.floor(t); };
            const cx = hsh(1) * n, cy = hsh(2) * n, an = hsh(3) * Math.PI, l = (hsh(4) < 0.45 ? 0.002 : 0.01 + 0.014 * hsh(5)) * esc;
            g.moveTo(cx, cy); g.lineTo(cx + Math.cos(an) * l, cy + Math.sin(an) * l);
          }
          g.stroke();
          const pat = ctx.createPattern(cv, "repeat");
          if (pat && pat.setTransform) r = { pat, k: lado / n };
        }
      }
    } catch (err) { r = null; }
    granCache.current = { chave, r };
    return r;
  };
  const desenharPlanta = () => {
    const c = planRef.current, v = vista.current; if (!c || !v || !c.width) return;
    const ctx = c.getContext("2d"), W = c.width, H = c.height, dpr = window.devicePixelRatio || 1;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
    iconeEq.current = null; cotasClic.current = []; rotulosClic.current = []; rotulosParede.current = []; rotulosEsq.current = []; escGrips.current = []; alcasEsq.current = []; cotasDes.current = [];
    const passo = v.s * TP_GRADE < 8 * dpr ? 1 : TP_GRADE;
    const xA = Math.floor(-v.ox / v.s), xB = Math.ceil((W - v.ox) / v.s), yA = Math.floor(-v.oy / v.s), yB = Math.ceil((H - v.oy) / v.s);
    ctx.lineWidth = 1;
    const corGrade = (k) => (Math.abs(k % 5) < 1e-6 ? "#cfd5dc" : (Math.abs(k % 1) < 1e-6 ? "#e3e7ec" : "#f1f3f6"));
    if (mostrarGrade && !exportando.current) {
      for (let x = xA; x <= xB; x += passo) { const sx = Math.round(x * v.s + v.ox) + 0.5; ctx.strokeStyle = corGrade(x); ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, H); ctx.stroke(); }
      for (let y = yA; y <= yB; y += passo) { const sy = Math.round(y * v.s + v.oy) + 0.5; ctx.strokeStyle = corGrade(y); ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(W, sy); ctx.stroke(); }
    }
    const T = (p) => [p.x * v.s + v.ox, p.y * v.s + v.oy];
    const marcadas = new Set(sel);
    // ---- anotações em escala de prancha (como no Revit) ----
    // tamanho = mm de papel na escala da planta (1:50 → 3 mm = 15 cm no
    // desenho); na tela fica travado entre um mínimo e um máximo legível.
    // Nível de detalhe: afastando, somem primeiro as cotas e comprimentos,
    // depois as medidas das esquadrias (fica o código), por último a área.
    const anotPx = (mm) => mm / 1000 * escala * v.s;
    const fonteAnot = (mm, mn, mx) => Math.max(mn * dpr, Math.min(mx * dpr, anotPx(mm)));
    const nivelAnot = anotPx(2.5) / dpr;
    const lodCotas = nivelAnot >= 5.6, lodEsqMed = nivelAnot >= 5.6, lodEsqCod = nivelAnot >= 3.8, lodArea = nivelAnot >= 3.2, lodNomes = nivelAnot >= 2.4;
    // anotações não se sobrepõem: a de menor prioridade sai (nome do ambiente >
    // esquadria > cota do ambiente > comprimento da parede)
    const ocupadas = [];
    const caixaRot = (cx, cy, ang, hw, hh) => { const c = Math.abs(Math.cos(ang)), sn = Math.abs(Math.sin(ang)), ex = c * hw + sn * hh, ey = sn * hw + c * hh; return { x0: cx - ex, x1: cx + ex, y0: cy - ey, y1: cy + ey }; };
    const bate = (b) => ocupadas.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
    const ocupar = (b) => { ocupadas.push(b); };
    const adiados = [];
    const caminho = (pts) => { ctx.beginPath(); pts.forEach((p, k) => { const [x, y] = T(p); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); };
    // etiqueta de medida (fundo branco, texto azul) no meio de um segmento
    const etiqueta = (a, b, texto, cor) => {
      const [ax, ay] = T(a), [bx, by] = T(b);
      if (Math.hypot(bx - ax, by - ay) < 18 * dpr) return;
      let ang = Math.atan2(by - ay, bx - ax); if (ang > Math.PI / 2 || ang < -Math.PI / 2) ang += Math.PI;
      ctx.save(); ctx.translate((ax + bx) / 2, (ay + by) / 2); ctx.rotate(ang);
      ctx.font = `600 ${12 * dpr}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const w = ctx.measureText(texto).width + 10 * dpr;
      ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.fillRect(-w / 2, -22 * dpr, w, 16 * dpr);
      ctx.fillStyle = cor || TP_AZUL; ctx.fillText(texto, 0, -14 * dpr); ctx.restore(); ctx.textBaseline = "alphabetic";
    };
    const angulo = (a, b) => { const g = Math.round(((Math.atan2(-(b.y - a.y), b.x - a.x) * 180 / Math.PI) + 360) % 360); return g % 90 === 0 ? "" : ` · ${g}°`; };

    // ---- texturas (padrão da prancha), todas presas ao desenho ----
    const hsh = (i, j, k, n) => { const t = Math.sin(i * 127.1 + j * 311.7 + k * 74.7 + n * 19.3) * 43758.5453; return t - Math.floor(t); };
    const caixaDe = (pts) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of pts) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); } return { x0, y0, x1, y1 }; };
    // pontinhos brancos miúdos (grama, terra)
    const granulado = (pts, cel, n, cor) => {
      const b = caixaDe(pts), i0 = Math.floor(b.x0 / cel), i1 = Math.ceil(b.x1 / cel), j0 = Math.floor(b.y0 / cel), j1 = Math.ceil(b.y1 / cel);
      if (v.s * 0.03 < 1.5 * dpr || (i1 - i0) * (j1 - j0) > 6000) return;
      ctx.strokeStyle = cor; ctx.lineWidth = Math.max(0.8 * dpr, Math.min(0.006 * v.s, 2.5 * dpr)); ctx.beginPath(); // traço fino mesmo de muito perto
      for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) for (let k = 0; k < n; k++) {
        const cx = (i + hsh(i, j, k, 1)) * cel, cy = (j + hsh(i, j, k, 2)) * cel, an = hsh(i, j, k, 3) * Math.PI, l = 0.012 + 0.012 * hsh(i, j, k, 4);
        const [ax, ay] = T({ x: cx, y: cy }), [bx, by] = T({ x: cx + Math.cos(an) * l, y: cy + Math.sin(an) * l });
        ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
      }
      ctx.stroke();
    };
    // pedra irregular (cacos): células de Voronoi com sementes sorteadas,
    // cantos arredondados e contorno cinza claro sobre fundo branco
    const pedras = (pts, marc) => {
      ctx.save(); caminho(pts); ctx.clip();
      ctx.fillStyle = marc ? "rgba(4,116,244,0.10)" : "#ffffff"; ctx.fill();
      const C = 0.28, b = caixaDe(pts), i0 = Math.floor(b.x0 / C) - 1, i1 = Math.ceil(b.x1 / C) + 1, j0 = Math.floor(b.y0 / C) - 1, j1 = Math.ceil(b.y1 / C) + 1;
      if (C * v.s >= 7 * dpr && (i1 - i0) * (j1 - j0) < 6000) {
        const semente = (i, j) => ({ x: (i + 0.15 + 0.7 * hsh(i, j, 0, 5)) * C, y: (j + 0.15 + 0.7 * hsh(i, j, 0, 6)) * C });
        ctx.strokeStyle = marc ? "rgba(4,116,244,0.35)" : "#d6d6d6"; ctx.lineWidth = Math.max(1 * dpr, 0.02 * v.s); ctx.lineJoin = "round";
        for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
          const p = semente(i, j); let pol = [{ x: p.x - 1.6 * C, y: p.y - 1.6 * C }, { x: p.x + 1.6 * C, y: p.y - 1.6 * C }, { x: p.x + 1.6 * C, y: p.y + 1.6 * C }, { x: p.x - 1.6 * C, y: p.y + 1.6 * C }];
          for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
            if (!di && !dj) continue;
            const q = semente(i + di, j + dj), m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
            pol = tpRecortar(pol, (z) => (z.x - m.x) * (q.x - p.x) + (z.y - m.y) * (q.y - p.y));
          }
          if (pol.length < 3) continue;
          pol = pol.map((z) => ({ x: p.x + (z.x - p.x) * 0.9, y: p.y + (z.y - p.y) * 0.9 }));
          const mid = (a, c) => T({ x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 });
          ctx.beginPath(); const m0 = mid(pol[0], pol[1]); ctx.moveTo(m0[0], m0[1]);
          for (let k = 1; k <= pol.length; k++) { const vtx = T(pol[k % pol.length]), mm = mid(pol[k % pol.length], pol[(k + 1) % pol.length]); ctx.quadraticCurveTo(vtx[0], vtx[1], mm[0], mm[1]); }
          ctx.closePath(); ctx.stroke();
        }
        ctx.lineJoin = "miter";
      }
      ctx.restore();
    };
    // deck de madeira: ripas de 10 cm no sentido escolhido
    const deck = (pts, ang, marc) => {
      ctx.save(); caminho(pts); ctx.clip();
      ctx.fillStyle = marc ? "rgba(4,116,244,0.15)" : "#c98b4f"; ctx.fill();
      const b = caixaDe(pts), c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, R = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 + 0.2;
      const dx = Math.cos(ang || 0), dy = Math.sin(ang || 0), nx = -dy, ny = dx;
      if (0.1 * v.s >= 3 * dpr) {
        ctx.strokeStyle = marc ? "rgba(4,116,244,0.5)" : "#8f5a2a"; ctx.lineWidth = Math.max(0.8 * dpr, 0.006 * v.s); ctx.beginPath();
        for (let t = -Math.ceil(R / 0.1) * 0.1; t <= R; t += 0.1) {
          const ox = c.x + nx * t, oy = c.y + ny * t, [ax, ay] = T({ x: ox - dx * R, y: oy - dy * R }), [bx, by] = T({ x: ox + dx * R, y: oy + dy * R });
          ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
        }
        ctx.stroke();
      }
      ctx.restore();
    };
    // contorno da casa (pegada) com as quinas levemente arredondadas, igual às
    // paredes: o que fica por fora (grama, piso externo) chega até a curvinha
    const tMed = (() => { const ts = paredes.map((w) => w.t || 0).filter((x) => x > 0).sort((a, b) => a - b); return ts.length ? ts[Math.floor(ts.length / 2)] : 0.14; })();
    const rPeg = 0.9 * Math.max(1.6 * dpr, 0.2 * tMed * v.s);
    const pegadaArred = (lista) => {
      for (const Pg of lista) {
        const q = Pg.map(T), n = q.length; if (n < 3) continue;
        let ar = 0; for (let k = 0; k < n; k++) { const A = q[k], B = q[(k + 1) % n]; ar += A[0] * B[1] - B[0] * A[1]; }
        const m0 = [(q[n - 1][0] + q[0][0]) / 2, (q[n - 1][1] + q[0][1]) / 2]; ctx.moveTo(m0[0], m0[1]);
        for (let k = 0; k < n; k++) {
          const A = q[(k + n - 1) % n], B = q[k], C = q[(k + 1) % n];
          // só a quina de fora (convexa) arredonda; a de dentro fica viva
          const cr = (B[0] - A[0]) * (C[1] - B[1]) - (B[1] - A[1]) * (C[0] - B[0]), convexa = cr * ar > 0;
          const r = !convexa ? 0 : Math.min(rPeg, Math.hypot(B[0] - A[0], B[1] - A[1]) / 2, Math.hypot(C[0] - B[0], C[1] - B[1]) / 2);
          ctx.arcTo(B[0], B[1], C[0], C[1], Math.max(0, r));
        }
        ctx.closePath();
      }
    };
    // terreno: grama (verde-sálvia com pontinhos brancos)
    areas.forEach((a, i) => {
      if (a.tipo !== "terreno" || !a.pts || a.pts.length < 3) return;
      const marc = marcadas.has("a" + i);
      ctx.save(); caminho(a.pts); ctx.clip();
      // a grama não entra na casa (pegada: face de fora das paredes)
      const peg = analise.pegada || [];
      if (peg.length) { ctx.beginPath(); ctx.rect(0, 0, W, H); pegadaArred(peg); ctx.clip("evenodd"); }
      caminho(a.pts); ctx.fillStyle = marc ? "#bcd3e8" : "#c7d3c0"; ctx.fill();
      granulado(a.pts, 0.5, 22, "rgba(255,255,255,0.9)");
      ctx.restore();
      // sem linha de borda nem símbolo nos cantos; o contorno só aparece selecionado (para editar)
      if (marc) { caminho(a.pts); ctx.strokeStyle = TP_AZUL; ctx.lineWidth = 2.5 * dpr; ctx.stroke(); }
      const b0 = a.pts.reduce((m, q) => (q.y < m.y ? q : m), a.pts[0]); const [tx, ty] = T(b0);
      { const fT = fonteAnot(3, 7, 13), kT = fT / (11 * dpr);
        ctx.font = `600 ${fT}px system-ui, sans-serif`; ctx.textAlign = "left"; ctx.fillStyle = marc ? TP_AZUL : "#b65b3d";
        if ((lodArea && lodNomes) || marc) ctx.fillText(`Terreno ${tpFmt(tpAreaPoli(a.pts))} m²`, tx + 12 * dpr * kT, ty + 18 * dpr * kT); ctx.textAlign = "start"; }
    });
    const cobPts = areas.filter((a) => (a.tipo === "laje" || a.tipo === "telhado") && a.pts && a.pts.length >= 3).map((a) => a.pts);
    // Piso interno (padrão da prancha): porcelanato cinza bem claro, peça
    // grande (1,20 m) com rejunte branco fino e bastante pontinho branco de
    // granilite — tudo sutil. Ancorado no desenho (não "escorrega" ao mover a
    // vista). Vai nos ambientes fechados e no contrapiso debaixo da cobertura.
    const pisoInterno = (pts, marc, base = "#ebe8e5", P0 = 1.2) => {
      ctx.save(); caminho(pts); ctx.clip();
      ctx.fillStyle = marc ? "rgba(4,116,244,0.10)" : base; ctx.fill();
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const q of pts) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
      const i0 = Math.floor(x0 / P0), i1 = Math.ceil(x1 / P0), j0 = Math.floor(y0 / P0), j1 = Math.ceil(y1 / P0);
      // granilite: uma peça desenhada uma vez numa imagem (refeita só quando o
      // zoom muda) e repetida como padrão preso ao desenho — barato no arraste
      const gp = v.s >= 40 * dpr ? padraoGranilite(ctx, P0, v.s, dpr) : null;
      if (gp) {
        try { gp.pat.setTransform(new DOMMatrix([gp.k, 0, 0, gp.k, v.ox, v.oy])); ctx.fillStyle = gp.pat; const [px0, py0] = T({ x: x0, y: y0 }), [px1, py1] = T({ x: x1, y: y1 }); ctx.fillRect(px0, py0, px1 - px0, py1 - py0); } catch (err) { /* sem padrão neste navegador */ }
      }
      ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = Math.max(0.6 * dpr, 0.004 * v.s); ctx.beginPath();
      for (let i = i0; i <= i1; i++) { const [ax, ay] = T({ x: i * P0, y: y0 }), [bx, by] = T({ x: i * P0, y: y1 }); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); }
      for (let j = j0; j <= j1; j++) { const [ax, ay] = T({ x: x0, y: j * P0 }), [bx, by] = T({ x: x1, y: j * P0 }); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); }
      ctx.stroke(); ctx.restore();
    };
    const pegada = analise.pegada || [];
    const tipoCp = (a) => tpTipoContrapiso(a.pts, pegada, cobPts);
    const cpInterno = (a) => tipoCp(a) === "interno";
    // recorte da casa (face de fora das paredes) sobre o piso externo que a envolve
    const semCasa = (fn) => {
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H);
      pegadaArred(pegada);
      ctx.clip("evenodd"); fn(); ctx.restore();
    };
    // ponto mais livre de um polígono, fora dos furos (para o rótulo)
    const pontoLivre = (pts, furos) => {
      const b = caixaDe(pts), passo = Math.max(0.2, Math.sqrt(tpAreaPoli(pts)) / 40); let melhor = null, folga = -1;
      for (let x = b.x0 + passo / 2; x < b.x1; x += passo) for (let y = b.y0 + passo / 2; y < b.y1; y += passo) {
        const q = { x, y }; if (!tpDentroPoli(q, pts) || furos.some((f) => tpDentroPoli(q, f))) continue;
        let d = Infinity; for (const P of [pts, ...furos]) for (let k = 0; k < P.length; k++) d = Math.min(d, tpDistSeg(q, P[k], P[(k + 1) % P.length]));
        if (d > folga) { folga = d; melhor = q; }
      }
      return melhor;
    };
    areas.forEach((a, i) => { if (a.pts && a.pts.length >= 3 && ((a.tipo === "contrapiso" && cpInterno(a)) || (a.tipo === "ambiente" && !a.aberto))) pisoInterno(a.pts, marcadas.has("a" + i)); });
    // contorno de área sem os lados que correm junto da face de uma parede
    // (essas linhas apareciam nas quinas arredondadas)
    const contornoLivre = (pts) => {
      ctx.beginPath();
      for (let k = 0; k < pts.length; k++) {
        const a = pts[k], b = pts[(k + 1) % pts.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (!L) continue;
        const naParede = [0.25, 0.5, 0.75].every((f) => { const q = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }; return paredes.some((w) => tpLen(w) && tpDistSeg(q, w.a, w.b) <= (w.t || 0) / 2 + 0.03); });
        if (naParede) continue;
        const [ax, ay] = T(a), [bx, by] = T(b); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
      }
    };
    // áreas: contrapiso externo (hachura) por baixo, laje (tracejado) por cima
    const ordem = areas.map((a, i) => i).sort((i, j) => (areas[i].tipo === "laje") - (areas[j].tipo === "laje"));
    for (const i of ordem) {
      const a = areas[i], marc = marcadas.has("a" + i);
      if (!a.pts || a.pts.length < 3 || a.tipo === "telhado" || a.tipo === "terreno" || a.tipo === "ambiente") continue;
      caminho(a.pts);
      if (a.tipo === "laje") {
        // sem véu azul por cima do piso (deixava o porcelanato acinzentado); só selecionada
        if (marc) { ctx.fillStyle = "rgba(4,116,244,0.14)"; ctx.fill(); }
        if (!marc) contornoLivre(a.pts);
        ctx.setLineDash([8 * dpr, 5 * dpr]); ctx.strokeStyle = marc ? TP_AZUL : "#6b8fc7"; ctx.lineWidth = (marc ? 2.5 : 1.5) * dpr; ctx.stroke(); ctx.setLineDash([]);
      } else if (cpInterno(a)) {
        if (marc) caminho(a.pts); else contornoLivre(a.pts); ctx.strokeStyle = marc ? TP_AZUL : "#b8a98a"; ctx.lineWidth = (marc ? 2.5 : 1) * dpr; ctx.stroke();
      } else {
        // piso externo: acabamento escolhido (pedra irregular é o padrão); o
        // que envolve a casa fica recortado na face de fora das paredes
        const textura = () => { if (a.acab === "deck") deck(a.pts, a.angRipa || 0, marc); else if (a.acab === "porcelanato") pisoInterno(a.pts, marc, "#dcd8d2", 0.6); else pedras(a.pts, marc); };
        if (tipoCp(a) === "furado") semCasa(textura); else textura();
        if (marc) caminho(a.pts); else contornoLivre(a.pts); ctx.strokeStyle = marc ? TP_AZUL : "#8a8a8a"; ctx.lineWidth = (marc ? 2.5 : 1) * dpr; ctx.stroke();
      }
      const furadoCp = a.tipo === "contrapiso" && tipoCp(a) === "furado";
      const [cx, cy] = T(furadoCp ? (pontoLivre(a.pts, pegada) || tpCentro(a.pts)) : tpCentro(a.pts));
      ctx.font = `600 ${fonteAnot(3, 7, 13)}px system-ui, sans-serif`; ctx.textAlign = "center";
      ctx.fillStyle = marc ? TP_AZUL : (a.tipo === "laje" ? "#4b6aa0" : "#b65b3d");
      let nomeA = TP_AREA_TIPOS[a.tipo].nome;
      if (a.tipo === "contrapiso") nomeA = cpInterno(a) ? "Piso interno" : "Piso externo";
      const areaRot = furadoCp ? Math.max(0, tpAreaPoli(a.pts) - tpAreaDentro(a.pts, pegada)) : tpAreaPoli(a.pts);
      // sem anotação de laje e piso interno (como na prancha); só aparece selecionado.
      // O piso externo continua com o nome e a área (no que envolve a casa, sem a casa).
      if (marc || (nomeA === "Piso externo" && lodNomes)) ctx.fillText(`${nomeA} ${tpFmt(areaRot)} m²`, cx, cy + (a.tipo === "laje" ? 14 * dpr : 0));
    }

    // "ÁREA EXTERNA x m²" (terreno sem piso nem cobertura) no ponto mais livre
    // do gramado: amostra uma grade e fica com o ponto mais longe das bordas
    const terrenos = areas.filter((a) => a.tipo === "terreno" && a.pts && a.pts.length >= 3);
    if (terrenos.length) {
      const an = analise;
      if (an.permeavel > 0.5) {
        const ocup = areas.filter((a) => ["laje", "telhado", "contrapiso"].includes(a.tipo) && a.pts && a.pts.length >= 3).map((a) => a.pts);
        const bordas = [...terrenos.map((t) => t.pts), ...ocup];
        let melhor = null, folga = -1;
        for (const t of terrenos) {
          const b = caixaDe(t.pts), passo = Math.max(0.25, Math.sqrt(tpAreaPoli(t.pts)) / 45);
          for (let x = b.x0 + passo / 2; x < b.x1; x += passo) for (let y = b.y0 + passo / 2; y < b.y1; y += passo) {
            const q = { x, y };
            if (!tpDentroPoli(q, t.pts) || ocup.some((o) => tpDentroPoli(q, o))) continue;
            let d = Infinity;
            for (const P of bordas) for (let k = 0; k < P.length; k++) d = Math.min(d, tpDistSeg(q, P[k], P[(k + 1) % P.length]));
            for (const w of paredes) d = Math.min(d, tpDistSeg(q, w.a, w.b));
            if (d > folga) { folga = d; melhor = q; }
          }
        }
        if (melhor && folga * v.s > 30 * dpr && lodNomes) {
          const [lx, ly] = T(melhor);
          ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#b65b3d";
          const f1 = fonteAnot(3.2, 7, 14), f2 = fonteAnot(3, 7, 13), dyE = (f1 + f2) * 0.32;
          ctx.font = `500 ${f1}px system-ui, sans-serif`; ctx.fillText("ÁREA EXTERNA", lx, ly - dyE);
          if (lodArea) { ctx.font = `400 ${f2}px system-ui, sans-serif`; ctx.fillText(`${tpFmt(an.permeavel)} m²`, lx, ly + dyE); }
          ctx.textBaseline = "alphabetic";
        }
      }
    }
    // telhados: contorno com beiral (tracejado), linhas de cumeeira e espigão,
    // seta de caimento com a porcentagem em cada água
    areas.forEach((a, i) => {
      // planta baixa: o telhado fica escondido (contorno, águas, setas e
      // anotação); aparece só quando selecionado ou sendo editado
      if (a.tipo !== "telhado" || !a.pts || a.pts.length < 3 || !marcadas.has("a" + i)) return;
      const marc = marcadas.has("a" + i), g = geoTelhado(a), cor = marc ? TP_AZUL : "#9a4a26";
      caminho(g.contorno); ctx.fillStyle = marc ? "rgba(4,116,244,0.08)" : "rgba(181,86,47,0.06)"; ctx.fill();
      ctx.setLineDash([10 * dpr, 4 * dpr, 2 * dpr, 4 * dpr]); ctx.strokeStyle = cor; ctx.lineWidth = (marc ? 2.5 : 1.5) * dpr; ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = cor; ctx.lineWidth = 1 * dpr;
      for (const f of g.facetas) { caminho(f.pts); ctx.stroke(); }
      if (g.contorno !== a.pts) { caminho(a.pts); ctx.strokeStyle = marc ? "rgba(4,116,244,0.5)" : "rgba(154,74,38,0.35)"; ctx.setLineDash([3 * dpr, 3 * dpr]); ctx.stroke(); ctx.setLineDash([]); }
      ctx.font = `600 ${11 * dpr}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      g.lados.forEach((L, k) => {
        const m = { x: (L.a.x + L.b.x) / 2, y: (L.a.y + L.b.y) / 2 };
        if (marc) { const [nx, ny] = T({ x: m.x - L.nx * 0.35, y: m.y - L.ny * 0.35 }); ctx.fillStyle = TP_AZUL; ctx.beginPath(); ctx.arc(nx, ny, 8 * dpr, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillText(String(k + 1), nx, ny); }
        if (!L.inclina || !L.s) return;
        // seta apontando para baixo (para o lado), do meio da água até perto da borda
        const p0 = { x: m.x + L.nx * 1.1, y: m.y + L.ny * 1.1 }, p1 = { x: m.x + L.nx * 0.35, y: m.y + L.ny * 0.35 };
        const [x0, y0] = T(p0), [x1, y1] = T(p1), ang = Math.atan2(y1 - y0, x1 - x0);
        ctx.strokeStyle = cor; ctx.fillStyle = cor; ctx.lineWidth = 1.5 * dpr;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - 7 * dpr * Math.cos(ang - 0.45), y1 - 7 * dpr * Math.sin(ang - 0.45)); ctx.lineTo(x1 - 7 * dpr * Math.cos(ang + 0.45), y1 - 7 * dpr * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill();
        const [tx, ty] = T({ x: m.x + L.nx * 1.45, y: m.y + L.ny * 1.45 });
        ctx.fillText(`${tpFmt(L.s * 100, 0)}%`, tx, ty);
      });
      ctx.textBaseline = "alphabetic";
      const [cx, cy] = T(tpCentro(a.pts));
      ctx.fillStyle = cor; ctx.fillText(`Telhado ${tpFmt(g.areaProjecao)} m²`, cx, cy + 22 * dpr);
      if (!g.convexo) { ctx.fillStyle = "#b45309"; ctx.fillText("contorno com canto para dentro: divida em dois telhados", cx, cy + 38 * dpr); }
    });

    // separadores de ambiente: linha fina tracejada (não é parede)
    areas.forEach((a, i) => {
      if (a.tipo !== "separador" || !a.pts || a.pts.length !== 2) return;
      const marc = marcadas.has("a" + i), [ax, ay] = T(a.pts[0]), [bx, by] = T(a.pts[1]);
      if (marc) { ctx.strokeStyle = "rgba(4,116,244,0.25)"; ctx.lineWidth = 9 * dpr; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); }
      ctx.strokeStyle = marc ? TP_AZUL : "#4b5563"; ctx.lineWidth = 1.5 * dpr; ctx.setLineDash([8 * dpr, 4 * dpr, 2 * dpr, 4 * dpr]);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
    });
    if (ferramenta === "separador" && inicio && hover && (hover.x !== inicio.x || hover.y !== inicio.y)) {
      const [ax, ay] = T(inicio), [bx, by] = T(hover);
      ctx.strokeStyle = TP_AZUL; ctx.lineWidth = 1.5 * dpr; ctx.setLineDash([8 * dpr, 4 * dpr, 2 * dpr, 4 * dpr]); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
      etiqueta(inicio, hover, `${tpFmt(Math.hypot(hover.x - inicio.x, hover.y - inicio.y))} m${angulo(inicio, hover)}`);
    }
    // ambientes: contorno pontilhado discreto, nome e área no ponto clicado
    areas.forEach((a, i) => {
      if (a.tipo !== "ambiente" || !a.pts || a.pts.length < 3) return;
      const marc = marcadas.has("a" + i);
      caminho(a.pts);
      // sem seleção o piso já mostra o cômodo; o contorno só aparece selecionado (ou se não fechou)
      if (marc || a.aberto) { ctx.strokeStyle = marc ? TP_AZUL : "rgba(17,24,39,0.25)"; ctx.lineWidth = (marc ? 2 : 1) * dpr; ctx.setLineDash([2 * dpr, 3 * dpr]); ctx.stroke(); ctx.setLineDash([]); }
      // bem de longe o nome some (não dá para ler e sairia do desenho)
      if (!lodNomes && !marc) return;
      let [lx, ly] = T(tpRotuloAmb(a));
      const txtNome = a.nome || "Ambiente", txtArea = a.aberto ? "não fechado" : `${tpFmt(tpAreaPoli(a.pts))} m²`;
      // tamanho em escala de prancha (nome 3,5 mm, área 3 mm), travado na tela
      const fN = fonteAnot(3.5, 8, 16), fA = fonteAnot(3, 7, 14), comArea = lodArea || marc || a.aberto;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = `600 ${fN}px system-ui, sans-serif`; const wN = ctx.measureText(txtNome).width;
      ctx.font = `500 ${fA}px system-ui, sans-serif`; const wA = comArea ? ctx.measureText(txtArea).width : 0;
      const meia = Math.max(wN, wA) / 2 + 6 * dpr, dy = comArea ? (fN + fA) * 0.33 : 0;
      const y0r = -dy - fN * 0.7 - 3 * dpr, y1r = (comArea ? dy + fA * 0.7 : fN * 0.7) + 3 * dpr, alt = y1r - y0r;
      // nome mais largo que o cômodo na tela: não cabe, sai (selecionado aparece)
      { const bx = caixaDe(a.pts); if (!marc && Math.max(wN, wA) > (bx.x1 - bx.x0) * v.s * 1.05) return; }
      // dois ambientes no mesmo espaço (ex.: apagou a parede entre eles): um nome
      // não cobre o outro — desce, mas só enquanto continuar dentro do cômodo
      const dentroTela = (xx, yy) => tpDentroPoli({ x: (xx - v.ox) / v.s, y: (yy - v.oy) / v.s }, a.pts);
      const bateNome = (xx, yy) => rotulosClic.current.some((q) => xx - meia < q.x1 && xx + meia > q.x0 && yy + y0r < q.y1 && yy + y1r > q.y0);
      if (bateNome(lx, ly)) {
        const pa = alt + 2 * dpr, pl = 2 * meia + 4 * dpr, cands = [];
        for (let k = 1; k <= 4; k++) cands.push([lx, ly + k * pa], [lx, ly - k * pa], [lx + k * pl / 2, ly], [lx - k * pl / 2, ly]);
        const ok = cands.find(([xx, yy]) => dentroTela(xx, yy + y0r) && dentroTela(xx, yy + y1r) && dentroTela(xx - meia, yy) && dentroTela(xx + meia, yy) && !bateNome(xx, yy));
        if (ok) [lx, ly] = ok; else if (!marc) return;
      }
      rotulosClic.current.push({ ai: i, x0: lx - meia, x1: lx + meia, y0: ly + y0r, y1: ly + y1r, yNome: ly - dy });
      ocupar({ x0: lx - meia + 4 * dpr, x1: lx + meia - 4 * dpr, y0: ly + y0r, y1: ly + y1r });
      // selecionado: moldura discreta mostrando que o nome pode ser arrastado e editado
      if (marc && !(editNome && editNome.ai === i)) { ctx.strokeStyle = "rgba(4,116,244,0.55)"; ctx.lineWidth = 1 * dpr; ctx.setLineDash([3 * dpr, 2 * dpr]); ctx.strokeRect(lx - meia, ly + y0r, 2 * meia, alt); ctx.setLineDash([]); }
      ctx.font = `600 ${fN}px system-ui, sans-serif`; ctx.fillStyle = marc ? TP_AZUL : "#b65b3d";
      if (!(editNome && editNome.ai === i)) ctx.fillText(txtNome, lx, ly - dy);
      if (comArea) { ctx.font = `500 ${fA}px system-ui, sans-serif`; ctx.fillStyle = a.aberto ? "#b45309" : (marc ? TP_AZUL : "#b65b3d"); ctx.fillText(txtArea, lx, ly + dy); }
      ctx.textBaseline = "alphabetic";
    });

    // polígono em desenho
    if (poli.length) {
      const pts = hover && modoTraco === "linha" ? [...poli, hover] : poli;
      ctx.beginPath(); pts.forEach((p, k) => { const [x, y] = T(p); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.strokeStyle = TP_AZUL; ctx.lineWidth = 2 * dpr; ctx.setLineDash([6 * dpr, 4 * dpr]); ctx.stroke(); ctx.setLineDash([]);
      if (pts.length >= 3) { caminho(pts); ctx.fillStyle = "rgba(4,116,244,0.08)"; ctx.fill(); }
      const [fx, fy] = T(poli[0]); ctx.strokeStyle = TP_AZUL; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.arc(fx, fy, 7 * dpr, 0, 7); ctx.stroke();
    }

    // escadas: degraus, linha de corte a 1,20 m (acima dela tracejado), linha
    // de percurso com bolinha no início e seta no fim, "SOBE"; no pavimento de
    // cima a mesma escada aparece inteira com "DESCE"
    const desenharEscada = (e, marc, desce, fantasma) => {
      const g = tpEscadaGeo(e), CORTE = 1.2, cor = fantasma || marc ? TP_AZUL : "#374151";
      const tudo = [...g.degraus, ...g.patamares];
      // fundo claro (tapa a grade do piso)
      caminho(g.contorno); ctx.fillStyle = marc ? "rgba(4,116,244,0.08)" : (fantasma ? "rgba(4,116,244,0.06)" : "rgba(255,255,255,0.9)"); ctx.fill();
      ctx.strokeStyle = cor; ctx.lineWidth = 1 * dpr;
      for (const d of tudo) {
        const acima = !desce && d.z > CORTE + 1e-6;
        ctx.setLineDash(acima ? [4 * dpr, 3 * dpr] : []); caminho(d.pts); ctx.stroke();
      }
      ctx.setLineDash([]); ctx.lineWidth = 1.4 * dpr; caminho(g.contorno); ctx.stroke();
      // corrimão: linha fina junto da borda
      ctx.lineWidth = 0.9 * dpr; ctx.strokeStyle = cor;
      for (const r of tpCorrimaosEscada(e, g)) { ctx.beginPath(); r.forEach((q, k) => { const [x, y] = T(q); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); }
      // linha de corte (traço quebrado na diagonal) no primeiro degrau acima de 1,20 m
      if (!desce) {
        const k = g.degraus.findIndex((d) => d.z > CORTE + 1e-6);
        if (k > 0 && g.forma !== "caracol") {
          const q = g.degraus[k].pts, [x0, y0] = T(q[0]), [x1, y1] = T(q[2]);
          ctx.strokeStyle = cor; ctx.lineWidth = 1.2 * dpr; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        }
      }
      // linha de percurso
      if (g.caminho.length >= 2) {
        const pts = desce ? [...g.caminho].reverse() : g.caminho;
        ctx.strokeStyle = cor; ctx.lineWidth = 1 * dpr; ctx.beginPath(); pts.forEach((q, k) => { const [x, y] = T(q); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
        const [sx, sy] = T(pts[0]); ctx.beginPath(); ctx.arc(sx, sy, 3 * dpr, 0, 7); ctx.fillStyle = cor; ctx.fill();
        const [ax2, ay2] = T(pts[pts.length - 2]), [bx2, by2] = T(pts[pts.length - 1]), an = Math.atan2(by2 - ay2, bx2 - ax2), aL = 8 * dpr;
        ctx.beginPath(); ctx.moveTo(bx2, by2); ctx.lineTo(bx2 - aL * Math.cos(an - 0.45), by2 - aL * Math.sin(an - 0.45)); ctx.moveTo(bx2, by2); ctx.lineTo(bx2 - aL * Math.cos(an + 0.45), by2 - aL * Math.sin(an + 0.45)); ctx.stroke();
        const fS = fonteAnot(2.5, 7, 12);
        if (lodEsqCod || marc) {
          ctx.font = `600 ${fS}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = cor;
          const q0 = pts[0], q1 = pts[1], dx = q1.x - q0.x, dy = q1.y - q0.y, dl = Math.hypot(dx, dy) || 1;
          // texto antes da bolinha, sem encostar nela (meia largura do texto + folga)
          const txtS = desce ? "DESCE" : "SOBE", wS = ctx.measureText(txtS).width, cS = Math.abs(dx / dl), sS = Math.abs(dy / dl);
          const recuo = (cS * wS / 2 + sS * fS * 0.6 + 6 * dpr) / v.s;
          const [tx, ty] = T({ x: q0.x - dx / dl * recuo, y: q0.y - dy / dl * recuo });
          ctx.fillText(txtS, tx, ty); ctx.textBaseline = "alphabetic"; ctx.textAlign = "start";
        }
      }
    };
    if (pavAbaixo) for (const e of ((visDe(dadosPav[pavAbaixo.id]) || {}).areas || [])) if (e.tipo === "escada") desenharEscada(e, false, true);
    areas.forEach((e, i) => { if (e.tipo === "escada") desenharEscada(e, marcadas.has("a" + i), false); });
    // peças fixas (louças, bancadas, chuveiro…): contorno e símbolo em planta
    const desenharPeca = (a, marc, fantasma) => {
      const cor = fantasma || marc ? TP_AZUL : "#374151", P0 = (la, lb) => tpPecaPonto(a, la, lb), { L, P } = tpPecaDims(a);
      const reta = (q1, q2) => { const [x1, y1] = T(q1), [x2, y2] = T(q2); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
      const def = tpPecaDef(a.peca), tv = Math.min(L - 0.1, 1.25) / 2;
      const nv = (x) => (typeof x !== "string" ? x : { "-L": -L / 2, L: L / 2, "-L+": -L / 2 + 0.2, "L-": L / 2 - 0.2, P, "-tv": -tv, tv }[x] ?? 0);
      if (def.aereo) ctx.setLineDash([5 * dpr, 4 * dpr]);
      caminho(tpPecaContorno(a)); ctx.fillStyle = marc ? "rgba(4,116,244,0.08)" : fantasma ? "rgba(4,116,244,0.06)" : def.aereo ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.95)"; ctx.fill();
      ctx.strokeStyle = cor; ctx.lineWidth = 1.2 * dpr; ctx.stroke(); ctx.lineWidth = 0.9 * dpr;
      for (const q of def.d2 || []) {
        if (q[0] === "ret") { caminho([P0(nv(q[1]), nv(q[2])), P0(nv(q[3]), nv(q[2])), P0(nv(q[3]), nv(q[4])), P0(nv(q[1]), nv(q[4]))]); ctx.stroke(); }
        else if (q[0] === "cadeiras") {
          // cadeiras em volta da mesa: uma a cada 60 cm nos lados compridos e uma em cada cabeceira
          const n = Math.max(1, Math.floor(L / 0.6)), c = 0.21, cad = (ca, cb) => { caminho([P0(ca - c, cb - c), P0(ca + c, cb - c), P0(ca + c, cb + c), P0(ca - c, cb + c)]); ctx.stroke(); };
          for (let k = 0; k < n; k++) { const ca = -L / 2 + L * (k + 0.5) / n; cad(ca, -0.08 - c); cad(ca, P + 0.08 + c); }
          if (P >= 0.8) { cad(-L / 2 - 0.08 - c, P / 2); cad(L / 2 + 0.08 + c, P / 2); }
        }
        else if (q[0] === "elipse" || q[0] === "circ") {
          const ra = q[3], rb = q[0] === "circ" ? q[3] : q[4], cb = q[2] === "meio" ? P / 2 : q[2], pts = [];
          for (let k = 0; k < 24; k++) { const t = k / 24 * 2 * Math.PI; pts.push(P0(q[1] + Math.cos(t) * ra, cb + Math.sin(t) * rb)); }
          caminho(pts); ctx.stroke();
        } else if (q[0] === "x") { reta(P0(-L / 2, 0), P0(L / 2, P)); reta(P0(L / 2, 0), P0(-L / 2, P)); }
        else if (q[0] === "diag") reta(P0(-L / 2, P), P0(L / 2, 0));
      }
      ctx.setLineDash([]);
    };
    areas.forEach((a, i) => { if (a.tipo === "peca") desenharPeca(a, marcadas.has("a" + i), false); });
    // peça selecionada sozinha: quadradinhos nos lados (largura) e na frente (fundo) das que mudam de medida
    if (sel.length === 1 && selA.length === 1 && areas[selA[0]] && areas[selA[0]].tipo === "peca" && ferramenta === "selecionar") {
      const ai = selA[0], a = areas[ai], v2 = tpPecaDef(a.peca).variavel || [], { L, P } = tpPecaDims(a);
      const gr = [];
      if (v2.includes("L")) gr.push([tpPecaPonto(a, -L / 2, P / 2), "pcLadoE"], [tpPecaPonto(a, L / 2, P / 2), "pcLadoD"]);
      if (v2.includes("P")) gr.push([tpPecaPonto(a, 0, P), "pcFrente"]);
      ctx.strokeStyle = TP_AZUL; ctx.fillStyle = "#fff"; ctx.lineWidth = 2 * dpr;
      for (const [q, tipo] of gr) { const [gx, gy] = T(q); ctx.beginPath(); ctx.rect(gx - 5 * dpr, gy - 5 * dpr, 10 * dpr, 10 * dpr); ctx.fill(); ctx.stroke(); escGrips.current.push({ x: gx, y: gy, tipo, ai }); }
    }
    if (ferramenta === "peca" && previaPeca) desenharPeca(previaPeca, false, true);
    // escada selecionada sozinha: quadradinho no lado (largura) e bolinha atrás do pé (girar)
    if (sel.length === 1 && selA.length === 1 && areas[selA[0]] && areas[selA[0]].tipo === "escada" && ferramenta === "selecionar") {
      const ai = selA[0], e = areas[ai], g = tpEscadaGeo(e), u = { x: Math.cos(e.ang || 0), y: Math.sin(e.ang || 0) }, L = +e.largura || 0.9, gs = (e.giro || 1) >= 0 ? 1 : -1;
      const pL = g.forma === "caracol" ? { x: e.x + u.x * g.R, y: e.y + u.y * g.R } : { x: e.x + u.x * g.piso * 1.5 - (-u.y * gs) * L / 2, y: e.y + u.y * g.piso * 1.5 - (u.x * gs) * L / 2 };
      // bolinha de girar: na frente da escada (não briga com o "SOBE", que fica atrás do pé)
      const off = g.forma === "caracol" ? g.R + 0.45 : (g.forma === "reta" ? g.comp : g.comp) + 0.45, pG = { x: e.x + u.x * off, y: e.y + u.y * off };
      const [lx, ly] = T(pL), [gx, gy] = T(pG), [ox, oy] = T(g.forma === "caracol" ? { x: e.x + u.x * g.R, y: e.y + u.y * g.R } : { x: e.x, y: e.y });
      ctx.strokeStyle = TP_AZUL; ctx.lineWidth = 1 * dpr; ctx.setLineDash([3 * dpr, 3 * dpr]); ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(gx, gy); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "#fff"; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.rect(lx - 5 * dpr, ly - 5 * dpr, 10 * dpr, 10 * dpr); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(gx, gy, 6 * dpr, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(gx, gy, 2.2 * dpr, 0, 7); ctx.fillStyle = TP_AZUL; ctx.fill();
      escGrips.current.push({ x: lx, y: ly, tipo: "escLarg", ai }, { x: gx, y: gy, tipo: "escGiro", ai });
    }
    if (ferramenta === "escada" && inicio && hover && Math.hypot(hover.x - inicio.x, hover.y - inicio.y) > 0.05) {
      desenharEscada({ ...novaEscada, x: inicio.x, y: inicio.y, ang: Math.atan2(hover.y - inicio.y, hover.x - inicio.x), altura: alturaEscada() }, false, false, true);
    }
    // pavimento de baixo como referência (cinza claro, como o "underlay" do Revit)
    if (pavAbaixo) {
      const pb = (visDe(dadosPav[pavAbaixo.id]) || { paredes: [] }).paredes || [];
      ctx.fillStyle = "rgba(100,116,139,0.16)"; ctx.strokeStyle = "rgba(100,116,139,0.45)"; ctx.lineWidth = 1 * dpr;
      for (const w of tpParedesDesenho(pb)) {
        const L = tpLen(w); if (!L) continue;
        const nx = -(w.b.y - w.a.y) / L * (w.t || 0.14) / 2, ny = (w.b.x - w.a.x) / L * (w.t || 0.14) / 2;
        caminho([{ x: w.a.x + nx, y: w.a.y + ny }, { x: w.b.x + nx, y: w.b.y + ny }, { x: w.b.x - nx, y: w.b.y - ny }, { x: w.a.x - nx, y: w.a.y - ny }]); ctx.fill(); ctx.stroke();
      }
    }
    // paredes
    const todas = modoTraco === "linha" && inicio && hover && (hover.x !== inicio.x || hover.y !== inicio.y)
      ? [...paredes, { a: inicio, b: hover, t: espM, fantasma: true }] : paredes;
    // Paredes no padrão de corte (como a prancha do escritório, Revit):
    // preenchimento cinza #555 e contorno preto grosso nas faces, fechando as
    // pontas também nos vãos de porta e janela. A "união" nos cantos e T sai de
    // duas passadas: primeiro todos os trechos em preto (espessura cheia),
    // depois o cinza de cada trecho recuado da espessura da pena — o cinza de
    // uma parede cobre o preto da outra no encontro, e só sobra o contorno de fora.
    // borda preta: ~20% da espessura em cada face (proporcional ao zoom, como na prancha), nunca menos que 1,6 px
    // (de longe, no máximo 30% de cada lado, para o miolo cinza continuar aparecendo)
    const penaDe = (w) => { const ts = (w.t || 0) * v.s; return Math.min(Math.max(1.1 * dpr, 0.2 * ts), Math.max(0.3 * ts, 0.9 * dpr)); };
    const pena = 2 * dpr;
    // fases da reforma: na Demolição o que sai fica vermelho; na Construção o existente fica claro
    const nucleoFase = (i) => { const w = paredes[i]; if (!vistaEf || !w) return TP_NUCLEO; if (vistaEf === "demolicao" && w.demolir) return "#f87171"; if (tpSoSuporteNaFase(w, vistaEf)) return "#d4d7dc"; return TP_NUCLEO; };
    // geometria só do desenho: pontas encostadas pela face vão até o eixo da
    // outra parede (canto e T fecham certinho, com meia-esquadria e arredondado)
    const pD = tpParedesDesenho(paredes);
    // contorno da casa (face de fora das paredes): esquadria em parede de
    // periferia leva o rótulo pelo lado de fora
    // no arraste o contorno da casa se refaz no máximo a cada ~0,6 s (é caro em
    // projeto grande); ao soltar, refaz na hora
    const arrastando = gesto.current && gesto.current.moveu, agoraPg = performance.now();
    if (!pegCache.current || (pegCache.current.ps !== paredes && !(arrastando && agoraPg - pegCache.current.t < 600))) { let pg = []; try { pg = tpPegadaConstruida(pD) || []; } catch (err) { pg = []; } pegCache.current = { ps: paredes, pg, t: agoraPg }; }
    const pegCasa = pegCache.current.pg, naCasa = (q) => pegCasa.some((P) => P && P.length >= 3 && tpDentroPoli(q, P));
    const cantos = tpCantosMitra(pD), juncoes = tpJuncoes(pD);
    const quadros = (w, recuo = 0, wi = pD.indexOf(w)) => {
      const L = tpLen(w); if (!L) return [];
      const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, nx = -uy, ny = ux, h = (w.t || 0) / 2 - recuo;
      if (h <= 0) return [];
      const hw = (w.t || 0) / 2;
      // ponta em canto: meia-esquadria (sem recuo ao longo do eixo, para o
      // cinza das duas pD se encontrar sem linha preta no meio)
      const mitra = (fim) => {
        const c = wi >= 0 && cantos[wi] ? cantos[wi][fim] : null; if (!c) return null;
        const o = pD[c.j], ro = recuo ? recuo + (penaDe(o) - penaDe(w)) / v.s : 0;
        return tpPontaMitra(w, fim, o, c.f, h, (o.t || 0) / 2 - ro);
      };
      // nó de 3+ paredes e T: corte pelas vizinhas (sem a ponta passar para fora)
      const jn = (fim) => (wi >= 0 && juncoes[wi] ? juncoes[wi][fim] : null);
      const hDe = (k) => (pD[k].t || 0) / 2 - (recuo ? recuo + (penaDe(pD[k]) - penaDe(w)) / v.s : 0);
      const outro = (fim) => {
        const x = jn(fim); if (!x) return null;
        if (x.tipo === "no") return { s: tpCorteNo(pD, wi, fim, x.viz, hDe), P: w[fim] };
        const c = tpCorteT(w, pD[x.j], h); return c ? { s: c } : null;
      };
      let mA = mitra("a"), mB = mitra("b"), pA = null, pB = null;
      if (!mA) { const o = outro("a"); if (o) { mA = o.s; pA = o.P || null; } }
      if (!mB) { const o = outro("b"); if (o) { mB = o.s; pB = o.P || null; } }
      // passa um pouquinho do corte para dentro da vizinha (sem costura no encontro)
      { const ex = 0.8 * dpr / v.s; if (mA) mA = mA.map((x) => x - ex); if (mB) mB = mB.map((x) => x + ex); }
      const Wp = (sa, sn) => ({ x: w.a.x + ux * sa + nx * sn, y: w.a.y + uy * sa + ny * sn });
      return tpTrechosParede(w).map(([s0, s1]) => {
        const iniA = Math.abs(s0 + hw) < 1e-6, fimB = Math.abs(s1 - L - hw) < 1e-6;
        const a0 = iniA && mA ? mA : [s0 + recuo, s0 + recuo], b0 = fimB && mB ? mB : [s1 - recuo, s1 - recuo];
        if (b0[0] <= a0[0] && b0[1] <= a0[1]) return null;
        const pts = [Wp(a0[0], -h), Wp(b0[0], -h), ...(fimB && pB ? [pB] : []), Wp(b0[1], h), Wp(a0[1], h), ...(iniA && pA ? [pA] : [])];
        return pts.map(T);
      }).filter(Boolean);
    };
    const quadro = (q) => { ctx.beginPath(); q.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };
    // seleção: halo azul por baixo
    ctx.lineJoin = "round";
    // curvas lisas: desenhadas como uma faixa só (os trechos delas saem do laço)
    // grupos de curva pelo desenho original (o ajuste das pontas no encontro não quebra a curva)
    const lisas = tpCurvasLisas(pD, cantos, tpGruposCurva(paredes)), naCurva = new Set(lisas.flatMap((c) => c.membros));
    const bandaPx = (c, recuo) => c.banda(c.t / 2 - recuo, recuo).map(T);
    const curvaMarc = (c) => c.membros.some((i) => marcadas.has("p" + i));
    pD.forEach((w, i) => { if (!marcadas.has("p" + i) || naCurva.has(i)) return; ctx.strokeStyle = "rgba(4,116,244,0.28)"; ctx.lineWidth = 12 * dpr; quadros(w).forEach((q) => { quadro(q); ctx.stroke(); }); });
    lisas.forEach((c) => { if (!curvaMarc(c)) return; ctx.strokeStyle = "rgba(4,116,244,0.28)"; ctx.lineWidth = 12 * dpr; quadro(bandaPx(c, 0)); ctx.stroke(); });
    ctx.lineJoin = "miter";
    // quininas levemente arredondadas, raio ≈ a borda: sempre no lado de FORA
    // da virada (quina convexa), seja parede externa ou interna; o lado de
    // dentro da virada fica em canto vivo. Curvas suaves ficam de fora.
    const temP2 = typeof Path2D !== "undefined"; // (sem Path2D — ambiente de teste — fica sem arredondar)
    const cortesQ = temP2 ? new Path2D() : null; let temCanto = false;
    const miolos = []; // { path, cor }: cantinho de dentro do miolo (a borda preta de dentro arredonda do lado do miolo)
    const quina = (alvo, O, d1, d2, rpx) => {
      if (!alvo) return;
      // quina de fora de verdade: logo além dela não pode haver parede (senão o
      // recorte abriria um buraco branco dentro de outra parede)
      if (alvo === cortesQ) {
        const bx = d1.x + d2.x, by = d1.y + d2.y, bl = Math.hypot(bx, by) || 1, k = (0.6 * rpx + 1.5 * dpr) / v.s;
        const Q = { x: O.x - bx / bl * k, y: O.y - by / bl * k };
        if (pD.some((w) => tpLen(w) && tpDistSeg(Q, w.a, w.b) < (w.t || 0) / 2 - 1e-4)) return;
        if (lisas.some((c) => c.membros.some((m) => tpDistSeg(Q, pD[m].a, pD[m].b) < (pD[m].t || 0) / 2 + 0.01))) return;
      }
      const c = d1.x * d2.x + d1.y * d2.y, th = Math.acos(Math.max(-1, Math.min(1, c)));
      if (th > 2.9 || th < 0.2 || rpx < 0.8) return;
      const [ox, oy] = T(O), tt = rpx / Math.tan(th / 2);
      // a figura passa 2 px para fora das faces: sem fio de borda (antialias) nas retas
      const fx = 2 * dpr;
      alvo.moveTo(ox + d1.x * tt - d2.x * fx, oy + d1.y * tt - d2.y * fx); alvo.lineTo(ox + d1.x * tt, oy + d1.y * tt);
      alvo.arcTo(ox, oy, ox + d2.x * tt, oy + d2.y * tt, rpx);
      alvo.lineTo(ox + d2.x * tt - d1.x * fx, oy + d2.y * tt - d1.y * fx); alvo.lineTo(ox - (d1.x + d2.x) * fx, oy - (d1.y + d2.y) * fx); alvo.closePath(); temCanto = true;
    };
    const paresQ = tpParesPonta(pD);
    pD.forEach((w, i) => {
      const L = tpLen(w); if (!L) return;
      if (naCurva.has(i)) return; // curva lisa: a faixa dela é desenhada pelo arco
      const u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, nv = { x: -u.y, y: u.x }, h = (w.t || 0) / 2;
      const rpx = Math.min(penaDe(w) * 0.9, h * v.s * 0.8);
      const ptS = (sx, n) => ({ x: w.a.x + u.x * sx + nv.x * n, y: w.a.y + u.y * sx + nv.y * n });
      for (const fim of ["a", "b"]) {
        // emenda interna de curva lisa: nada a arredondar
        if (naCurva.has(i) && paresQ[i][fim] && naCurva.has(paresQ[i][fim].j)) continue;
        const dIn = fim === "a" ? u : { x: -u.x, y: -u.y }, P = w[fim], c = cantos[i] && cantos[i][fim];
        if (c) {
          if (c.j < i) continue; // cada canto uma vez
          const o = pD[c.j], Lo = tpLen(o), q = c.f === "a" ? o.b : o.a, e = { x: (q.x - P.x) / Lo, y: (q.y - P.y) / Lo };
          const [sm, sp] = tpPontaMitra(w, fim, o, c.f, h, (o.t || 0) / 2), pm = ptS(sm, -h), pp = ptS(sp, h);
          // a vizinha fica do lado de dentro do canto: a face do outro lado é a de fora
          const ladoViz = e.x * nv.x + e.y * nv.y, fora = ladoViz > 0 ? pm : pp;
          quina(cortesQ, fora, dIn, e, rpx);
          // borda preta do lado de dentro: arredonda o lado dela que encosta no
          // miolo (o cinza ganha a curvinha); o lado do piso fica vivo
          const rw = penaDe(w) / v.s, ro = penaDe(o) / v.s, hi = h - rw, hoi = (o.t || 0) / 2 - ro;
          if (hi * v.s > 2 * dpr && hoi * v.s > 2 * dpr) { // miolo visível (de longe a parede é só preto)
            const [sm2, sp2] = tpPontaMitra(w, fim, o, c.f, hi, hoi), di = ladoViz > 0 ? ptS(sp2, hi) : ptS(sm2, -hi);
            const pth = temP2 ? new Path2D() : null, antes = temCanto; quina(pth, di, dIn, e, rpx); temCanto = antes || temCanto;
            if (pth) miolos.push({ pth, cor: (marcadas.has("p" + i) || marcadas.has("p" + c.j)) ? "#5b8fd6" : TP_NUCLEO });
          }
          continue;
        }
        // ponta encostada no meio de outra parede (T): os cantos ali são do lado
        // de dentro da virada — ficam vivos
        const jx = juncoes[i] && juncoes[i][fim];
        if (jx && jx.tipo === "no") {
          // nó de várias paredes: arredonda só a quina de fora (vão maior que 180°)
          const cs = tpCorteNo(pD, i, fim, jx.viz, (k) => (pD[k].t || 0) / 2);
          if (cs.cw.gap > Math.PI + 0.05) quina(cortesQ, fim === "a" ? ptS(cs[0], -h) : ptS(cs[1], h), dIn, cs.cw.e, rpx);
          // canto do lado anti-horário (cada canto contado uma vez): se fecha
          // (< 180°), a borda preta vira do lado do miolo → o cinza ganha a curvinha
          // (o lado horário só quando a vizinha é uma parede que passa direto: ela não conta o canto)
          for (const [cc, lado] of [[cs.ccw, 1], ...(cs.cw.passa ? [[cs.cw, -1]] : [])]) {
          // com curva lisa no encontro a faixa dela é desenhada pelo arco (não pelo trecho reto): sem curvinha
          if (naCurva.has(i) || naCurva.has(cc.j)) continue;
          if (temP2 && cc.gap < Math.PI - 0.05 && cc.gap > 0.2) {
            const o = pD[cc.j], hi = h - penaDe(w) / v.s, ho = (o.t || 0) / 2 - penaDe(o) / v.s;
            if (hi * v.s > 2 * dpr && ho * v.s > 2 * dpr) {
              const nL = { x: -dIn.y * lado, y: dIn.x * lado }, e = cc.e, nRe = { x: e.y * lado, y: -e.x * lado };
              const n1 = { x: nL.x * hi, y: nL.y * hi }, n2 = { x: nRe.x * ho, y: nRe.y * ho };
              const crx = dIn.x * e.y - dIn.y * e.x;
              if (Math.abs(crx) > 0.05) {
                const D = { x: n2.x - n1.x, y: n2.y - n1.y }, tt = (D.x * e.y - D.y * e.x) / crx;
                const G = { x: P.x + n1.x + dIn.x * tt, y: P.y + n1.y + dIn.y * tt };
                const pth = new Path2D(), antes = temCanto; quina(pth, G, dIn, e, rpx); temCanto = antes || temCanto;
                miolos.push({ pth, cor: (marcadas.has("p" + i) || marcadas.has("p" + cc.j)) ? "#5b8fd6" : TP_NUCLEO });
              }
            }
          }
          }
          continue;
        }
        const tq = pD.findIndex((x, j) => j !== i && tpLen(x) && tpDistSeg(P, x.a, x.b) < (x.t || 0) / 2 + 0.01);
        if (tq >= 0) {
          // no T a borda preta vira da face da parede que passa para a face desta:
          // o lado de fora dessa virada é o miolo → o cinza ganha a curvinha
          const x = pD[tq], Lx = tpLen(x), ux = { x: (x.b.x - x.a.x) / Lx, y: (x.b.y - x.a.y) / Lx }, nx = { x: -ux.y, y: ux.x };
          const cr = u.x * ux.y - u.y * ux.x, rw = penaDe(w) / v.s, rx = penaDe(x) / v.s, hi = h - rw, hx = (x.t || 0) / 2 - rx;
          if (temP2 && Math.abs(cr) > 0.2 && hi * v.s > 2 * dpr && hx * v.s > 2 * dpr) {
            const outra = w[fim === "a" ? "b" : "a"], lado = Math.sign((outra.x - x.a.x) * nx.x + (outra.y - x.a.y) * nx.y) || 1;
            const F = { x: x.a.x + nx.x * lado * hx, y: x.a.y + nx.y * lado * hx };
            for (const n0 of [-hi, hi]) {
              const D = { x: F.x - w.a.x - nv.x * n0, y: F.y - w.a.y - nv.y * n0 }, sx = (D.x * ux.y - D.y * ux.x) / cr;
              const G = ptS(sx, n0), sg = Math.sign(ux.x * nv.x + ux.y * nv.y) * (n0 > 0 ? 1 : -1) || 1;
              const pth = new Path2D(), antes = temCanto; quina(pth, G, dIn, { x: ux.x * sg, y: ux.y * sg }, rpx); temCanto = antes || temCanto;
              miolos.push({ pth, cor: (marcadas.has("p" + i) || marcadas.has("p" + tq)) ? "#5b8fd6" : nucleoFase(i) });
            }
          }
          continue;
        }
        // ponta solta: as duas quinas do topo
        const s0 = fim === "a" ? -h : L + h;
        for (const sg of [-1, 1]) quina(cortesQ, ptS(s0, sg * h), dIn, { x: -nv.x * sg, y: -nv.y * sg }, rpx);
      }
      // ombreiras de portas e janelas (pontas dos trechos no meio da parede)
      if (naCurva.has(i)) return;
      for (const [s0, s1] of tpTrechosParede(w)) {
        if (s0 > -h + 1e-6) for (const sg of [-1, 1]) quina(cortesQ, ptS(s0, sg * h), u, { x: -nv.x * sg, y: -nv.y * sg }, rpx);
        if (s1 < L + h - 1e-6) for (const sg of [-1, 1]) quina(cortesQ, ptS(s1, sg * h), { x: -u.x, y: -u.y }, { x: -nv.x * sg, y: -nv.y * sg }, rpx);
      }
    });
    ctx.save();
    if (temCanto) { const m = new Path2D(); m.rect(0, 0, W, H); m.addPath(cortesQ); ctx.clip(m, "evenodd"); }
    ctx.fillStyle = "#000";
    pD.forEach((w, i) => { if (!naCurva.has(i)) quadros(w).forEach((q) => { quadro(q); ctx.fill(); }); });
    lisas.forEach((c) => { quadro(bandaPx(c, 0)); ctx.fill(); });
    // miolo: preenche e passa um traço fino da mesma cor (1 px) para não
    // aparecer a costura clara entre os trechos na meia-esquadria
    ctx.lineJoin = "round";
    pD.forEach((w, i) => { if (naCurva.has(i)) return; ctx.fillStyle = ctx.strokeStyle = marcadas.has("p" + i) ? "#5b8fd6" : nucleoFase(i); ctx.lineWidth = 1 * dpr; quadros(w, penaDe(w) / v.s + 0.5 * dpr / v.s).forEach((q) => { quadro(q); ctx.fill(); ctx.stroke(); }); });
    ctx.lineJoin = "miter";
    // miolo da curva: preenche e passa um traço fino da mesma cor (fecha qualquer fresta no encontro)
    lisas.forEach((c) => { const w0 = pD[c.membros[0]]; ctx.fillStyle = ctx.strokeStyle = curvaMarc(c) ? "#5b8fd6" : nucleoFase(c.membros[0]); ctx.lineWidth = 1 * dpr; ctx.lineJoin = "round"; quadro(bandaPx(c, penaDe(w0) / v.s + 0.5 * dpr / v.s)); ctx.fill(); ctx.stroke(); ctx.lineJoin = "miter"; });
    for (const m of miolos) { ctx.fillStyle = m.cor; ctx.fill(m.pth); }
    ctx.restore();
    // parede em desenho (fantasma): azul translúcido, sem união
    todas.forEach((w) => { if (!w.fantasma) return; ctx.globalAlpha = 0.55; ctx.fillStyle = TP_AZUL; quadros(w).forEach((q) => { quadro(q); ctx.fill(); }); ctx.globalAlpha = 1; });
    // curvas: uma medida só (comprimento total), no trecho do meio
    const gruposCurva = tpGruposCurva(paredes), rotuloCurva = new Map();
    { const por = new Map(); gruposCurva.forEach((g, i) => { if (g < 0) return; if (!por.has(g)) por.set(g, []); por.get(g).push(i); });
      for (const ms of por.values()) {
        // ordena pela corrente (de uma ponta solta até a outra)
        const pr = tpParesPonta(paredes), set = new Set(ms); let ini = ms.find((i) => ["a", "b"].some((f) => !pr[i][f] || !set.has(pr[i][f].j))) ?? ms[0];
        const ord = [], vis = new Set(); let cur = ini;
        while (cur != null && !vis.has(cur)) { vis.add(cur); ord.push(cur); const nx = ["a", "b"].map((f) => pr[cur][f]).find((c) => c && set.has(c.j) && !vis.has(c.j)); cur = nx ? nx.j : null; }
        rotuloCurva.set(ord[Math.floor(ord.length / 2)] ?? ms[0], ms.reduce((t, i) => t + tpLen(paredes[i]), 0));
      } }
    // paredes com uma ponta encostada na parede selecionada (sozinha)
    const ligadasSel = new Map();
    if (sel.length === 1 && sel[0][0] === "p" && (ferramenta === "selecionar" || ferramenta === "mover")) {
      const si = +sel[0].slice(1), ws = paredes[si];
      if (ws && tpLen(ws)) paredes.forEach((x, j) => {
        if (j === si || !tpLen(x)) return;
        const cr = Math.abs(((ws.b.x - ws.a.x) * (x.b.y - x.a.y) - (ws.b.y - ws.a.y) * (x.b.x - x.a.x)) / tpLen(ws) / tpLen(x));
        if (cr < 0.02) return; // paralela (na mesma linha) não serve
        // ponta encostada: no eixo da selecionada ou dentro da espessura dela
        // (canto desenhado pela face, com uma pequena diferença do eixo)
        const tol = Math.max(2e-3, (ws.t || 0) / 2 + 0.01);
        let melhor = null;
        for (const f of ["a", "b"]) { const d = tpDistSeg(x[f], ws.a, ws.b); if (d <= tol && (!melhor || d < melhor.d)) melhor = { f, d }; }
        if (melhor) ligadasSel.set(j, { i: si, fim: melhor.f });
      });
    }
    // comprimento da parede que cai dentro de um ambiente já definido sai: o
    // ambiente tem as cotas internas dele (o de fora da casa continua)
    const ambsFechados = areas.filter((a) => a.tipo === "ambiente" && !a.aberto && a.pts && a.pts.length >= 3).map((a) => a.pts);
    // (testa o texto inteiro, não só o meio: o meio pode cair em cima de uma
    // parede que chega ali, e o resto do número dentro do cômodo)
    const tapadoPorCota = (w, ang, meia, desl) => {
      if (!ambsFechados.length) return false;
      const d0 = w.t / 2 + 12 * dpr / v.s + (desl ? desl.dn : 0), cx0 = (w.a.x + w.b.x) / 2 + Math.cos(ang) * (desl ? desl.ds : 0), cy0 = (w.a.y + w.b.y) / 2 + Math.sin(ang) * (desl ? desl.ds : 0);
      for (const k of [-1, -0.5, 0, 0.5, 1]) {
        const q = { x: cx0 + Math.sin(ang) * d0 + Math.cos(ang) * meia * k, y: cy0 - Math.cos(ang) * d0 + Math.sin(ang) * meia * k };
        if (ambsFechados.some((pts) => tpDentroPoli(q, pts))) return true;
      }
      return false;
    };
    todas.forEach((w, i) => {
      const [ax, ay] = T(w.a), [bx, by] = T(w.b), marc = marcadas.has("p" + i);
      let ang = Math.atan2(by - ay, bx - ax); if (ang > Math.PI / 2 || ang < -Math.PI / 2) ang += Math.PI;
      const fL = fonteAnot(3, 7, 14), kL = fL / (12 * dpr);
      ctx.save(); ctx.translate((ax + bx) / 2, (ay + by) / 2); ctx.rotate(ang);
      ctx.font = `600 ${fL}px system-ui, sans-serif`; ctx.textAlign = "center";
      ctx.fillStyle = w.fantasma || marc ? TP_AZUL : "#6b7280";
      // a selecionada sozinha mostra o comprimento na cota temporária (clicável)
      const soCota = (marc && sel.length === 1 && (ferramenta === "selecionar" || ferramenta === "mover")) || (gruposCurva[i] >= 0 && !rotuloCurva.has(i));
      // parede ligada na selecionada: a medida dela fica azul e clicável —
      // digitar o novo comprimento desloca a parede selecionada
      const lig = !w.fantasma && ligadasSel.get(i);
      if (lig) ctx.fillStyle = "#0284c7";
      // comprimento como elemento: dá para selecionar, arrastar (cotaDesl) e apagar (semCota)
      const txtL = rotuloCurva.has(i) ? `curva ${tpFmt(rotuloCurva.get(i))} m` : tpFmt(tpLen(w)) + " m", twL = ctx.measureText(txtL).width;
      const dsl = w.cotaDesl || null, selL = marcadas.has("l" + i);
      if (selL) ctx.fillStyle = TP_AZUL;
      const yL = -(w.t * v.s / 2 + pena + 6 * dpr * kL) - (dsl ? dsl.dn * v.s : 0), xL = dsl ? dsl.ds * v.s : 0;
      const forte = lig || marc || selL;
      ctx.restore();
      if (!w.fantasma && !soCota && !w.semCota && (forte || ((lodCotas || dsl) && (dsl || !tapadoPorCota(w, ang, twL / 2 / v.s, null))))) {
        const cor0 = selL ? TP_AZUL : lig ? "#0284c7" : (w.fantasma || marc ? TP_AZUL : "#6b7280");
        const cxw = (ax + bx) / 2, cyw = (ay + by) / 2, ca = Math.cos(ang), sa = Math.sin(ang), yc = yL - 4 * dpr * kL;
        const pcx = cxw + ca * xL - sa * yc, pcy = cyw + sa * xL + ca * yc;
        // desenha depois das esquadrias e das cotas: se encavalar com elas, sai
        adiados.push(() => {
          // lugar padrão; encavalou: outro lado da parede (se lá não for dentro de
          // ambiente) e pontos deslocados ao longo dela; se nada servir, sai
          const yOut = w.t * v.s / 2 + pena + 6 * dpr * kL + fL * 0.8;
          const opcoes = [[xL, yL]];
          if (!dsl) {
            for (const k of [0.7, -0.7, 1.4, -1.4]) opcoes.push([xL + k * twL, yL]);
            if (!tapadoPorCota(w, ang + Math.PI, twL / 2 / v.s, null)) { opcoes.push([xL, yOut]); for (const k of [0.7, -0.7]) opcoes.push([xL + k * twL, yOut]); }
          }
          const ca2 = Math.cos(ang), sa2 = Math.sin(ang);
          const centro = ([x, y]) => { const yc2 = y - 4 * dpr * kL; return [cxw + ca2 * x - sa2 * yc2, cyw + sa2 * x + ca2 * yc2]; };
          let esc = null;
          for (const op of opcoes) { const [qx, qy] = centro(op), bx2 = caixaRot(qx, qy, ang, twL / 2 + 2 * dpr, fL * 0.55); if (forte || !bate(bx2)) { esc = { op, qx, qy, bx2 }; break; } }
          if (!esc) return;
          ocupar(esc.bx2);
          const [xx, yy] = esc.op;
          ctx.save(); ctx.translate(cxw, cyw); ctx.rotate(ang); ctx.font = `600 ${fL}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.fillStyle = cor0;
          if (selL) { ctx.save(); ctx.fillStyle = "rgba(4,116,244,0.12)"; ctx.fillRect(xx - twL / 2 - 3 * dpr, yy - fL, twL + 6 * dpr, fL * 1.33); ctx.restore(); }
          ctx.fillText(txtL, xx, yy); ctx.restore(); ctx.textAlign = "start";
          rotulosParede.current.push({ i, x: esc.qx, y: esc.qy, ang, meia: twL / 2 + 3 * dpr });
        });
      }
      if (lig) { const yy = w.t * v.s / 2 + pena + 10 * dpr; cotasClic.current.push({ x: (ax + bx) / 2 + yy * Math.sin(ang), y: (ay + by) / 2 - yy * Math.cos(ang), r: 26 * dpr, parede: { tipo: "lig", i: lig.i, j: i, fim: lig.fim }, d: tpLen(w) }); }
      if (w.fantasma) etiqueta(w.a, w.b, `${tpFmt(tpLen(w))} m${angulo(w.a, w.b)}`);
    });
    // portas, janelas e vãos: símbolo de planta (NBR 6492 / convenção usual)
    // porta de giro: folha a 90° + arco; correr: folhas sobrepostas; janela:
    // linhas das faces + vidro; maxim-ar: projeção da folha tracejada; vão:
    // verga tracejada. Código do quadro (P1, J1...) do outro lado da abertura.
    const desenharEsq = (w, o, cor, opts = {}) => {
      const L = tpLen(w); if (!L) return;
      const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, nx = -uy, ny = ux, h = (w.t || 0) / 2, ld = o.lado || 1, md = o.mao || 1;
      const P = (s, n) => ({ x: w.a.x + ux * s + nx * n, y: w.a.y + uy * s + ny * n });
      const e0 = o.x - o.larg / 2, e1 = o.x + o.larg / 2;
      const seg = (p, q, lw, dash) => { const [x0, y0] = T(p), [x1, y1] = T(q); ctx.lineWidth = lw * dpr; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]); };
      const vaoPoli = [P(e0, -h), P(e1, -h), P(e1, h), P(e0, h)];
      if (opts.limpar) { const pp = dpr / v.s; ctx.fillStyle = "#fff"; caminho([P(e0, -h - pp), P(e1, -h - pp), P(e1, h + pp), P(e0, h + pp)]); ctx.fill(); }
      if (opts.marc) { ctx.fillStyle = "rgba(4,116,244,0.18)"; caminho(vaoPoli); ctx.fill(); }
      ctx.strokeStyle = cor; ctx.lineCap = "butt";
      // padrão da prancha: folha de porta fechada (retângulo cinza claro) com
      // giro tracejado; janela com vidro cinza claro dentro da parede e
      // peitoril do lado de fora (lado oposto ao que a esquadria "abre")
      const normal = cor === "#111827", traco = normal ? "#000" : cor, claro = normal ? "#d9d9d9" : "rgba(4,116,244,0.18)", fraco = normal ? "#9a9a9a" : cor;
      const ret = (sa, sb, na, nb, fill, lw) => { caminho([P(sa, na), P(sb, na), P(sb, nb), P(sa, nb)]); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (lw) { ctx.strokeStyle = traco; ctx.lineWidth = lw * dpr; ctx.stroke(); } };
      const fora = -ld, ef = Math.min(0.025, h * 0.4);
      ctx.strokeStyle = traco;
      if (tpGiro(o.tipo)) {
        // padrão de detalhamento: piso passa pelo vão, batente com rebaixo
        // (perfil em degrau, branco com contorno preto) nas duas ombreiras,
        // folha aberta a 90° como retângulo branco de contorno preto e giro
        // tracejado preto da ponta da folha até o batente do outro lado
        if (normal) ret(e0, e1, -h, h, "#ebe8e5", 0);
        const bt = Math.min(0.05, o.larg * 0.07), dois = o.tipo === "porta_giro2", H2 = h + 0.01;
        const batente = (s0, dir) => { // s0 = face da ombreira; dir = para dentro do vão
          const deg = -ld * H2 * 0.15; // o rebaixo fica do lado em que a porta abre
          const pts = [[0, -ld * H2], [bt, -ld * H2], [bt, deg], [bt * 0.45, deg], [bt * 0.45, ld * H2], [0, ld * H2]]
            .map(([a, n]) => P(s0 + dir * a, n));
          caminho(pts); ctx.fillStyle = normal ? "#fff" : claro; ctx.fill(); ctx.strokeStyle = traco; ctx.lineWidth = 1 * dpr; ctx.stroke();
        };
        batente(e0, 1); batente(e1, -1);
        const luz = o.larg - 2 * bt * 0.45, r = dois ? luz / 2 : luz, fl = Math.min(0.035, r * 0.05);
        const folhas = dois ? [[e0 + bt * 0.45, 1], [e1 - bt * 0.45, -1]] : [[md > 0 ? e0 + bt * 0.45 : e1 - bt * 0.45, md > 0 ? 1 : -1]];
        for (const [sh, dir] of folhas) {
          caminho([P(sh, ld * h * 0.15), P(sh + dir * fl, ld * h * 0.15), P(sh + dir * fl, ld * (h * 0.15 + r)), P(sh, ld * (h * 0.15 + r))]);
          ctx.fillStyle = normal ? "#fff" : claro; ctx.fill(); ctx.strokeStyle = traco; ctx.lineWidth = 1 * dpr; ctx.stroke();
          ctx.strokeStyle = normal ? "#1f1f1f" : cor; ctx.lineWidth = 1 * dpr; ctx.setLineDash([5 * dpr, 4 * dpr]); ctx.beginPath();
          for (let k = 0; k <= 32; k++) { const an = (k / 32) * Math.PI / 2; const [x, y] = T(P(sh + dir * r * Math.sin(an), ld * (h * 0.15 + r * Math.cos(an)))); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
          ctx.stroke(); ctx.setLineDash([]);
        }
      } else if (o.tipo === "porta_correr") {
        // caixilho branco com as linhas finas das faces, duas folhas escuras
        // sobrepostas no meio e as peças pretas (puxador/roldana) nas pontas
        ret(e0, e1, -h * 0.7, h * 0.7, normal ? "#fff" : claro, 0);
        ctx.strokeStyle = normal ? "#8a8a8a" : cor;
        seg(P(e0, -h * 0.7), P(e1, -h * 0.7), 0.8); seg(P(e0, h * 0.7), P(e1, h * 0.7), 0.8);
        seg(P(e0, -h * 0.45), P(e1, -h * 0.45), 0.6); seg(P(e0, h * 0.45), P(e1, h * 0.45), 0.6);
        const nF0 = Math.max(2, tpFolhas(o)), sb = 0.06, fol = Math.min(0.035, h * (nF0 > 2 ? 0.75 / nF0 : 0.35)), q = Math.min(0.05, h * (nF0 > 2 ? 0.9 / nF0 : 0.5));
        const escuro = normal ? "#2f2f2f" : cor, pecaCor = normal ? "#000" : cor;
        // N folhas, cada uma num trilho, em sequência (uma atrás da outra,
        // escalonadas de um lado ao outro), sobrepostas um pouco nas pontas
        const nF = nF0, luz = o.larg - 0.06, wp = (luz + (nF - 1) * sb) / nF, pecas = [], A = (nF > 2 ? 0.36 : 0.12) * h * (md > 0 ? 1 : -1);
        for (let k = 0; k < nF; k++) { const sa = e0 + 0.03 + k * (wp - sb); pecas.push([[sa, sa + wp], A * (1 - 2 * k / (nF - 1))]); }
        for (const [[sa, sbb], nn] of pecas) {
          caminho([P(sa, nn - fol / 2), P(sbb, nn - fol / 2), P(sbb, nn + fol / 2), P(sa, nn + fol / 2)]); ctx.fillStyle = escuro; ctx.fill();
          for (const pp of [sa, sbb]) { caminho([P(pp - q / 2, nn - q / 2), P(pp + q / 2, nn - q / 2), P(pp + q / 2, nn + q / 2), P(pp - q / 2, nn + q / 2)]); ctx.fillStyle = pecaCor; ctx.fill(); }
        }
      } else if (o.tipo === "janela_correr" || o.tipo === "maxim_ar" || o.tipo === "fixo") {
        ret(e0, e1, -h * 0.45, h * 0.45, claro, 0);                 // vidro / caixilho
        seg(P(e0, -h), P(e1, -h), 0.8); seg(P(e0, h), P(e1, h), 0.8); // faces
        const nF = Math.max(1, tpFolhas(o));
        if (o.tipo === "janela_correr") {
          // N folhas de correr, cada uma num trilho, em sequência (escalonadas)
          const n2 = Math.max(2, nF), sb = 0.05, wp = (o.larg + (n2 - 1) * sb) / n2, A = (n2 > 2 ? 0.3 : 0.15) * h;
          for (let k = 0; k < n2; k++) { const sa = e0 + k * (wp - sb); const nn = A * (1 - 2 * k / (n2 - 1)); seg(P(sa, nn), P(Math.min(e1, sa + wp), nn), 1.4); }
        } else {
          seg(P(e0, 0), P(e1, 0), 1.4);
          // montantes entre as folhas (maxim-ar / fixo com mais de uma)
          for (let k = 1; k < nF; k++) { const sk = e0 + o.larg * k / nF; seg(P(sk, -h * 0.45), P(sk, h * 0.45), 1.4); }
        }
        ret(e0 - 0.03, e1 + 0.03, fora * h, fora * (h + 0.035), normal ? "#7a7a76" : claro, 0.8); // peitoril
        if (o.tipo === "maxim_ar") {
          ctx.strokeStyle = fraco;
          for (let k = 0; k < nF; k++) { const sa = e0 + o.larg * k / nF, sbb = e0 + o.larg * (k + 1) / nF, sm = (sa + sbb) / 2, q = Math.min(0.3, (sbb - sa) * 0.4);
            seg(P(sa, -fora * h), P(sm, -fora * (h + q)), 1, [4 * dpr, 3 * dpr]); seg(P(sm, -fora * (h + q)), P(sbb, -fora * h), 1, [4 * dpr, 3 * dpr]); }
        }
      } else if (tpEhPortao(o.tipo)) {
        // portão: folha escura na parede. Basculante: projeção tracejada de
        // quando sobe; correr: o trecho onde a folha estaciona (tracejado) e a
        // seta para onde corre; abrir: folhas a 90° com o giro tracejado
        const escuro = normal ? "#2f2f2f" : cor, tr = [5 * dpr, 4 * dpr];
        if (o.tipo === "portao_giro") {
          const nF = Math.max(1, tpFolhas(o)), r = o.larg / nF, n0 = ld * h * 0.2;
          const fol = nF >= 2 ? [[e0, 1], [e1, -1]] : [[md > 0 ? e0 : e1, md > 0 ? 1 : -1]];
          for (const [sh, dir] of fol) {
            ctx.strokeStyle = escuro; seg(P(sh, n0), P(sh, n0 + ld * r), 2);
            ctx.strokeStyle = fraco; ctx.lineWidth = 1 * dpr; ctx.setLineDash(tr); ctx.beginPath();
            for (let k = 0; k <= 32; k++) { const an = (k / 32) * Math.PI / 2; const [x, y] = T(P(sh + dir * r * Math.sin(an), n0 + ld * r * Math.cos(an))); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
            ctx.stroke(); ctx.setLineDash([]);
          }
        } else {
          const nn = o.tipo === "portao_correr" ? ld * h * 0.35 : 0;
          ctx.strokeStyle = escuro; seg(P(e0, nn), P(e1, nn), 2.4);
          // barras verticais: tracinhos ao longo da folha
          if ((o.modelo || "barras") === "barras") { const pp = tpPortaoParams(o), passoPl = Math.max(0.15, 2 * (pp.perfil / 1000 + pp.vaoBarras / 100)), nb = Math.max(2, Math.round(o.larg / passoPl)); for (let k = 1; k < nb; k++) { const sk = e0 + o.larg * k / nb; seg(P(sk, nn - h * 0.25), P(sk, nn + h * 0.25), 0.8); } }
          ctx.strokeStyle = fraco;
          if (o.tipo === "grade_fixa") { /* fixa: só a grade na parede */ }
          else if (o.tipo === "portao_basculante") {
            const d = Math.min(1.0, (o.alt || 2.5) * 0.4), nb0 = ld * h, nb1 = ld * (h + d);
            seg(P(e0, nb0), P(e0, nb1), 1, tr); seg(P(e1, nb0), P(e1, nb1), 1, tr); seg(P(e0, nb1), P(e1, nb1), 1, tr);
          } else {
            // 1 folha: estaciona para o lado da mão; 2 folhas: cada metade para um lado
            const dois = tpFolhas(o) >= 2, metade = o.larg / 2;
            const folhasC = dois ? [[(e0 + e1) / 2 - metade / 2, -1, metade], [(e0 + e1) / 2 + metade / 2, 1, metade]] : [[(e0 + e1) / 2, md > 0 ? 1 : -1, o.larg]];
            if (dois) { ctx.strokeStyle = escuro; seg(P((e0 + e1) / 2, nn - h * 0.4), P((e0 + e1) / 2, nn + h * 0.4), 1.4); ctx.strokeStyle = fraco; }
            for (const [sm, dir, lf] of folhasC) {
              const s0 = dir > 0 ? (dois ? e1 : e1) : e0;
              ctx.strokeStyle = fraco; seg(P(s0, nn), P(s0 + dir * lf, nn), 1.2, tr);
              const aL = Math.min(0.5, lf * 0.25), ah = Math.min(0.12, aL * 0.35), ny0 = nn + ld * (h * 0.6 + 0.08);
              ctx.strokeStyle = escuro; seg(P(sm - dir * aL / 2, ny0), P(sm + dir * aL / 2, ny0), 1.2);
              seg(P(sm + dir * aL / 2, ny0), P(sm + dir * (aL / 2 - ah), ny0 + ah * 0.6), 1.2); seg(P(sm + dir * aL / 2, ny0), P(sm + dir * (aL / 2 - ah), ny0 - ah * 0.6), 1.2);
            }
          }
        }
      } else { ctx.strokeStyle = fraco; seg(P(e0, -h), P(e1, -h), 1, [5 * dpr, 4 * dpr]); seg(P(e0, h), P(e1, h), 1, [5 * dpr, 4 * dpr]); }
      if (opts.codigo) {
        // lado da etiqueta: porta do lado oposto ao giro; janela/vão do lado
        // oposto à medida da parede. Se cair do lado da medida perto do meio da
        // parede, vai mais para fora para não encavalar com ela.
        const [sax, say] = T(w.a), [sbx, sby] = T(w.b);
        let ang = Math.atan2(sby - say, sbx - sax); if (ang > Math.PI / 2 || ang < -Math.PI / 2) ang += Math.PI;
        const ladoMedida = nx * Math.sin(ang) - ny * Math.cos(ang) > 0 ? 1 : -1;
        // porta de giro: do lado em que abre (dentro do arco); correr, vão e janela: do lado oposto à medida
        let sg = tpGiro(o.tipo) ? ld : -ladoMedida, periferia = false;
        if (pegCasa.length) {
          const tq = h + 0.3, qA = P(o.x, tq), qB = P(o.x, -tq), dA = naCasa(qA), dB = naCasa(qB);
          if (dA !== dB) { sg = dA ? -1 : 1; periferia = true; } // parede de periferia: lado de fora
        }
        const longe = sg === ladoMedida && Math.abs(o.x - L / 2) < o.larg / 2 + 0.8;
        // padrão de prancha: código e, ao lado, a fração largura x altura
        // sobre o peitoril (porta e vão: só largura x altura). Deitado na
        // parede; dá para arrastar (rotOff, em metros ao longo/para fora).
        // janela: código à esquerda e a fração (larg x alt sobre o peitoril);
        // porta e vão: código em cima e larg x alt embaixo (peitoril só se tiver)
        const porta = String(o.tipo).startsWith("porta") || o.tipo === "vao", peit = o.peit || 0, cod = String(opts.codigo).toUpperCase();
        // tamanho em escala de prancha (3 mm) travado na tela; U = "1 px" do rótulo
        let fE = fonteAnot(3, 7, 14), U = fE / 11.5;
        let fC = `600 ${fE}px system-ui, sans-serif`, fN = `500 ${fE}px system-ui, sans-serif`;
        const porTam = (f) => { fE = f; U = fE / 11.5; fC = `600 ${fE}px system-ui, sans-serif`; fN = `500 ${fE}px system-ui, sans-serif`; };
        const ro = o.rotOff || { ds: 0, dn: 0 };
        // texto de parede vertical lê de baixo para cima
        let angT = Math.atan2(sby - say, sbx - sax); if (angT >= Math.PI / 2 - 1e-3) angT -= Math.PI; else if (angT < -Math.PI / 2 - 1e-3) angT += Math.PI;
        const ca = Math.cos(angT), sa = Math.sin(angT), [cx0, cy0] = T(P(o.x, 0));
        // monta o rótulo (completo ou só o código), colado na esquadria
        const montar = (soCod, var_ = {}) => {
          const l1 = soCod ? null : `${tpFmt(o.larg)}x${tpFmt(o.alt)}`, l2 = soCod ? null : (!porta || peit > 0.005 ? tpFmt(peit) : null);
          ctx.font = fC; const cw = ctx.measureText(cod).width;
          ctx.font = fN; const fw = l1 ? Math.max(ctx.measureText(l1).width, l2 ? ctx.measureText(l2).width : 0) : 0;
          const gap = l1 ? 5 * U : 0, Wt = porta ? Math.max(cw, fw) : cw + gap + fw;
          const Ht = (porta ? (l1 ? (l2 ? 39 : 27) : 13) : (l2 ? 27 : 13)) * U;
          const offPx = h * v.s + 5 * U + Ht / 2 + ro.dn * v.s, sgV = var_.sg || sg, dsV = ro.ds * v.s + (var_.ds || 0);
          const tx = cx0 + nx * sgV * offPx + ca * dsV, ty = cy0 + ny * sgV * offPx + sa * dsV;
          return { l1, l2, cw, fw, gap, Wt, Ht, tx, ty, caixa: caixaRot(tx, ty, angT, Wt / 2 + 3 * U, Ht / 2 + 2 * U) };
        };
        let R = (!lodEsqCod && !opts.marc) ? null : montar(!lodEsqMed && !opts.marc);
        // porta interna: o rótulo cabe na largura da porta (letra um pouco menor);
        // se nem no mínimo couber, fica só o código
        if (R && porta && !periferia) {
          const vaoPx = o.larg * v.s - 4 * dpr, ocupa = (r) => r.Wt + 6 * U;
          porTam(Math.min(fE, fonteAnot(2.5, 6, 12)));
          R = montar(!R.l1);
          if (ocupa(R) > vaoPx) { porTam(Math.max(6 * dpr, fE * vaoPx / ocupa(R))); R = montar(!R.l1); }
          if (R.l1 && ocupa(R) > vaoPx + 1) R = montar(true);
        }
        // encavalou com outra anotação: desliza ao longo da parede (e, em parede
        // interna, tenta o outro lado); depois só o código; se ainda bater, sai
        if (R && !opts.marc && bate(R.caixa)) {
          const soC = !R.l1, livre = !o.rotOff, vars = [];
          if (livre) for (const k of [0.6, -0.6, 1.2, -1.2]) vars.push({ ds: k * R.Wt });
          if (livre && !periferia) { vars.push({ sg: -sg }); for (const k of [0.6, -0.6]) vars.push({ sg: -sg, ds: k * R.Wt }); }
          let achou = null;
          for (const cod of soC ? [true] : [false, true]) {
            for (const vv of [{}, ...vars]) { const r = montar(cod, vv); if (!bate(r.caixa)) { achou = r; break; } }
            if (achou) break;
          }
          R = achou;
        }
        if (R) {
          ocupar(R.caixa);
          const { l1, l2, cw, fw, gap, Wt, Ht, tx, ty } = R;
          ctx.save(); ctx.translate(tx, ty); ctx.rotate(angT); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
          const escreve = (t, x, y, f) => { ctx.font = f; ctx.fillStyle = cor; ctx.fillText(t, x, y); };
          const fracao = (xF, y0) => {
            if (!l1) return;
            if (!l2) { escreve(l1, xF, y0, fN); return; }
            escreve(l1, xF, y0 - 7 * U, fN); escreve(l2, xF, y0 + 7.5 * U, fN);
            ctx.strokeStyle = cor; ctx.lineWidth = Math.max(0.8 * dpr, 1 * U); ctx.beginPath(); ctx.moveTo(xF - fw / 2, y0 + 0.5 * U); ctx.lineTo(xF + fw / 2, y0 + 0.5 * U); ctx.stroke();
          };
          // fundo branco da anotação (com a seleção, um azul bem claro)
          { const pd = 3 * U, x0 = -Wt / 2 - pd, y0 = -Ht / 2 - pd + 1 * U, ww = Wt + 2 * pd, hh = Ht + 2 * pd - 2 * U, rr = Math.min(7 * U, hh / 2);
            ctx.fillStyle = opts.marc ? "#e8f1fe" : "#ffffff"; ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(x0, y0, ww, hh, rr); else ctx.rect(x0, y0, ww, hh); ctx.fill(); }
          if (porta) { escreve(cod, 0, -Ht / 2 + 6.5 * U, fC); fracao(0, -Ht / 2 + (l2 ? 26 : 19.5) * U); }
          else { escreve(cod, l1 ? -Wt / 2 + cw / 2 : 0, 0.5 * U, fC); fracao(-Wt / 2 + cw + gap + fw / 2, 0); }
          ctx.restore(); ctx.textBaseline = "alphabetic"; ctx.textAlign = "start";
          if (opts.i != null) rotulosEsq.current.push({ id: o.id, x: tx, y: ty, ang: angT, meiaW: Wt / 2 + 3 * U, meiaH: Ht / 2 + 3 * U, n: { x: nx * sg, y: ny * sg } });
        }
      }
      // cotas temporárias até as faces das paredes vizinhas (como no Revit)
      if (opts.cotas) {
        const viz = opts.i != null ? tpVizinhos(paredes, opts.i, e0, e1) : { antes: 0, depois: L };
        const off = -ld * (h + 0.5), dA = e0 - viz.antes, dB = viz.depois - e1;
        ctx.strokeStyle = "#0ea5e9";
        for (const [s0, s1, d] of [[viz.antes, e0, dA], [e1, viz.depois, dB]]) {
          if (d < 0.005) continue;
          seg(P(s0, off), P(s1, off), 1); seg(P(s0, off - 0.08), P(s0, off + 0.08), 1); seg(P(s1, off - 0.08), P(s1, off + 0.08), 1);
          etiqueta(P(s0, off), P(s1, off), tpFmt(d) + " m", "#0284c7");
          if (opts.eq && Math.hypot(T(P(s1, off))[0] - T(P(s0, off))[0], T(P(s1, off))[1] - T(P(s0, off))[1]) >= 18 * dpr) { // posição do rótulo (o mesmo cálculo da etiqueta) para clicar e digitar
            const [ax, ay] = T(P(s0, off)), [bx, by] = T(P(s1, off));
            let an = Math.atan2(by - ay, bx - ax); if (an > Math.PI / 2 || an < -Math.PI / 2) an += Math.PI;
            cotasClic.current.push({ x: (ax + bx) / 2 + 14 * dpr * Math.sin(an), y: (ay + by) / 2 - 14 * dpr * Math.cos(an), r: 22 * dpr, lado: s0 === viz.antes ? "antes" : "depois", id: o.id, d });
          }
        }
        // largura da esquadria: cota na mesma linha, entre as duas (clicável) e
        // quadradinhos nas duas pontas para esticar como uma parede
        if (opts.eq) {
          seg(P(e0, off), P(e1, off), 1); seg(P(e0, off - 0.08), P(e0, off + 0.08), 1); seg(P(e1, off - 0.08), P(e1, off + 0.08), 1);
          etiqueta(P(e0, off), P(e1, off), tpFmt(o.larg) + " m", "#0284c7");
          const [ax, ay] = T(P(e0, off)), [bx, by] = T(P(e1, off));
          let an = Math.atan2(by - ay, bx - ax); if (an > Math.PI / 2 || an < -Math.PI / 2) an += Math.PI;
          if (Math.hypot(bx - ax, by - ay) >= 18 * dpr) cotasClic.current.push({ x: (ax + bx) / 2 + 14 * dpr * Math.sin(an), y: (ay + by) / 2 - 14 * dpr * Math.cos(an), r: 22 * dpr, larg: true, id: o.id, d: o.larg });
          for (const [sx, lado] of [[e0, "e0"], [e1, "e1"]]) {
            const [gx, gy] = T(P(sx, 0)); ctx.fillStyle = "#fff"; ctx.strokeStyle = TP_AZUL; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.rect(gx - 4 * dpr, gy - 4 * dpr, 8 * dpr, 8 * dpr); ctx.fill(); ctx.stroke();
            alcasEsq.current.push({ x: gx, y: gy, id: o.id, lado });
          }
          ctx.strokeStyle = "#0ea5e9";
        }
        // ícone "EQ" (como no Revit): uma linha acima da cota, no meio da
        // esquadria; clicar centraliza entre as duas paredes mais próximas
        if (opts.eq) {
          const [ix, iy] = T(P(o.x, off - ld * 44 * dpr / v.s)), r = 11 * dpr, centrada = Math.abs(dA - dB) < 0.005;
          ctx.fillStyle = centrada ? "#e0f2fe" : "#fff"; ctx.strokeStyle = "#0284c7"; ctx.lineWidth = 1.5 * dpr;
          ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(ix - r, iy - r * 0.8, 2 * r, 1.6 * r, 4 * dpr); else ctx.rect(ix - r, iy - r * 0.8, 2 * r, 1.6 * r);
          ctx.fill(); ctx.stroke();
          ctx.font = `700 ${10 * dpr}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#0284c7";
          ctx.fillText("EQ", ix, iy + 0.5 * dpr); ctx.textBaseline = "alphabetic";
          iconeEq.current = { x: ix, y: iy, r: r + 3 * dpr, id: o.id, x0: r3((viz.antes + viz.depois) / 2), centrada };
        }
        ctx.strokeStyle = cor;
      }
    };
    const quadroPl = tpQuadroEsquadrias(paredes);
    paredes.forEach((w, i) => {
      const vis = tpAbsVisiveis(w); if (!vis.length) return;
      vis.forEach((o) => {
        const marc = marcadas.has("o" + o.id) || marcadas.has("p" + i);
        desenharEsq(w, o, marc ? TP_AZUL : "#111827", { marc: marcadas.has("o" + o.id), codigo: quadroPl.codigoDe.get(o.id), cotas: marcadas.has("o" + o.id) && sel.length === 1, eq: marcadas.has("o" + o.id) && sel.length === 1, i });
      });
    });
    // estrutura (estrutural.jsx): vigas tracejadas nas duas faces (estão acima
    // do plano de corte), pilares cheios, nomes pequenos; foco do aviso clicado
    const estAt = estrutura.ativa && estrutura.mostrar !== false && estNaFase ? estPorPav[pavAtivo] : null;
    if (estAt) {
      ctx.save();
      const fonteEst = Math.max(9, Math.min(12, vista.current.s * 0.09)) * dpr;
      ctx.font = `600 ${fonteEst}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      for (const v of estAt.vigas) {
        if (v.baldrame) continue;
        const L = Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y); if (!L) continue;
        const nx = -(v.b.y - v.a.y) / L * v.b_ / 2, ny = (v.b.x - v.a.x) / L * v.b_ / 2, mkV = marcadas.has("e" + v.id);
        ctx.strokeStyle = mkV ? TP_AZUL : "#6b7280"; ctx.lineWidth = (mkV ? 2 : 1) * dpr; ctx.setLineDash([5 * dpr, 3 * dpr]);
        for (const sg of [1, -1]) { const [x0, y0] = T({ x: v.a.x + nx * sg, y: v.a.y + ny * sg }), [x1, y1] = T({ x: v.b.x + nx * sg, y: v.b.y + ny * sg }); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
        ctx.setLineDash([]);
        if (L * vista.current.s > 70 * dpr) {
          const [mx, my] = T({ x: (v.a.x + v.b.x) / 2 + nx * 2.6, y: (v.a.y + v.b.y) / 2 + ny * 2.6 });
          const txt = `${v.cinta ? "cinta " : ""}${v.id} ${Math.round(v.b_ * 100)}×${Math.round(v.h * 100)}${v.invertida ? " inv." : ""}${v.balanco ? " bal." : ""}${v.manual || v.secManual ? " *" : ""}`, w = ctx.measureText(txt).width + 6 * dpr;
          ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fillRect(mx - w / 2, my - fonteEst * 0.65, w, fonteEst * 1.3);
          ctx.fillStyle = "#4b5563"; ctx.fillText(txt, mx, my);
        }
      }
      // madeiramento do telhado: terças (marrom), caibros (claros) e pontaletes
      for (const m of Object.values(estMadeira)) {
        if (m.pav !== pavAtivo) continue;
        for (const pc of m.pecas) {
          if (pc.tipo === "ripa" || pc.tipo === "maoFrancesa" || pc.tipo === "contraventamento" || pc.tipo === "berco" || pc.tipo === "corrente" || (pc.tipo === "tesoura" && pc.parte !== "banzoInf")) continue;
          if (pc.tipo === "pontalete") { const [x, y] = T(pc.a), r = Math.max(2.5 * dpr, 0.05 * vista.current.s); ctx.fillStyle = pc.sec && pc.sec.aco ? "#475569" : "#92400e"; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); continue; }
          const [x0, y0] = T(pc.a), [x1, y1] = T(pc.b);
          const corP = pc.sec && pc.sec.aco ? "#475569" : "#92400e";
          ctx.strokeStyle = pc.tipo === "caibro" ? "rgba(180,83,9,0.35)" : pc.semApoio ? "#b91c1c" : corP; ctx.lineWidth = (pc.tipo === "caibro" ? 1 : pc.tipo === "tesoura" || pc.tipo === "espigao" ? 2.5 : 2) * dpr; ctx.setLineDash(pc.tipo === "caibro" || pc.tipo === "espigao" ? [] : pc.tipo === "tesoura" ? [12 * dpr, 3 * dpr, 2 * dpr, 3 * dpr] : [8 * dpr, 3 * dpr]);
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]);
        }
      }
      for (const pl of estAt.pilares) {
        if (pl.broca) continue; // broca sob o baldrame da mureta: aparece na fundação
        const mkP = marcadas.has("e" + pl.id);
        caminho(esCantosPilar(pl)); ctx.fillStyle = mkP ? TP_AZUL : "#111827"; ctx.fill();
        const [x, y] = T(pl), r = Math.max(pl.b, pl.h) * vista.current.s / 2 + 8 * dpr;
        ctx.fillStyle = mkP ? TP_AZUL : "#111827"; ctx.fillText(pl.id + (pl.manual || pl.secManual ? "*" : ""), x + r * 0.8, y - r * 0.8);
      }
      // fundação (no pavimento mais baixo): bloco/sapata tracejado e estacas
      if (estDescida && (estPorPav._ids || [])[0] === pavAtivo) for (const f of estDescida.fundacao || []) {
        const pl = estAt.pilares.find((x) => x.id === f.id), bl = f.bloco || f.sapata; if (!pl || !bl) continue;
        const fa = f.ang != null ? f.ang : (pl.ang || 0), fc = f.centro || pl, c = Math.cos(fa), sn = Math.sin(fa), loc = (u, v) => ({ x: fc.x + u * c - v * sn, y: fc.y + u * sn + v * c });
        const mkB = marcadas.has("eBL:" + f.id), corF = f.ok ? "#8b98a9" : "#b91c1c";
        ctx.strokeStyle = mkB ? TP_AZUL : corF; ctx.lineWidth = (mkB ? 2 : 1) * dpr; ctx.setLineDash([4 * dpr, 3 * dpr]);
        caminho([loc(-bl.L / 2, -bl.B / 2), loc(bl.L / 2, -bl.B / 2), loc(bl.L / 2, bl.B / 2), loc(-bl.L / 2, bl.B / 2)]);
        if (mkB) { ctx.fillStyle = "rgba(4,116,244,0.10)"; ctx.fill(); } ctx.stroke(); ctx.setLineDash([]);
        (f.estacas || []).forEach((e, ie) => { const mkE = marcadas.has("eES:" + f.id + ":" + ie), [ex, ey] = T(loc(e.x, e.y)); ctx.strokeStyle = mkE ? TP_AZUL : corF; ctx.lineWidth = (mkE ? 2 : 1) * dpr; ctx.beginPath(); ctx.arc(ex, ey, Math.max(2 * dpr, f.D / 2 * vista.current.s), 0, Math.PI * 2); if (mkE) { ctx.fillStyle = "rgba(4,116,244,0.18)"; ctx.fill(); } ctx.stroke(); });
      }
      // sentido das lajes: seta dupla na direção das vigotas (vão que elas
      // vencem); maciça em duas direções leva duas setas
      const pns = estDescida && estDescida.porPav[pavAtivo] ? estDescida.porPav[pavAtivo].paineis || [] : [];
      const seta = (c, d, Lm) => {
        const [x0, y0] = T({ x: c.x - d.x * Lm / 2, y: c.y - d.y * Lm / 2 }), [x1, y1] = T({ x: c.x + d.x * Lm / 2, y: c.y + d.y * Lm / 2 });
        const ang = Math.atan2(y1 - y0, x1 - x0), k = 7 * dpr;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        for (const [x, y, a0] of [[x1, y1, ang], [x0, y0, ang + Math.PI]]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - k * Math.cos(a0 - 0.45), y - k * Math.sin(a0 - 0.45)); ctx.moveTo(x, y); ctx.lineTo(x - k * Math.cos(a0 + 0.45), y - k * Math.sin(a0 + 0.45)); ctx.stroke(); }
      };
      ctx.strokeStyle = "#5b8def"; ctx.lineWidth = 1.3 * dpr;
      const dimL = estDescida && estDescida.dimPav[pavAtivo] ? estDescida.dimPav[pavAtivo].lajes || [] : [];
      for (let ip = 0; ip < pns.length; ip++) {
        const pn = pns[ip], falhou = dimL[ip] && !dimL[ip].ok;
        if (pn.area < 1) continue;
        const Lm = Math.min(1.4, Math.max(0.6, (pn.vao || 1.2) * 0.45)); if (Lm * vista.current.s < 28 * dpr) continue;
        if (!pn.balanco) { seta(pn.centro, pn.dir, Lm); if (pn.duas) seta(pn.centro, { x: -pn.dir.y, y: pn.dir.x }, Lm); }
        const txt = pn.balanco ? "laje em balanço" : pn.duas ? "2 direções" : `vão ${tpFmt(pn.vao)}`;
        const [tx, ty] = T(pn.centro), w = ctx.measureText(txt).width + 6 * dpr, dy = pn.balanco ? 0 : fonteEst * 1.3;
        ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fillRect(tx - w / 2, ty + dy - fonteEst * 0.65, w, fonteEst * 1.3);
        ctx.fillStyle = falhou ? "#b91c1c" : "#3b6fd8"; ctx.fillText(txt, tx, ty + dy);
      }
      ctx.restore();
    }
    if (focoEst && Date.now() - focoEst.t < 4000) {
      const [x, y] = T(focoEst); ctx.strokeStyle = TP_AZUL; ctx.lineWidth = 2.5 * dpr; ctx.beginPath(); ctx.arc(x, y, Math.max(16 * dpr, 0.45 * vista.current.s), 0, Math.PI * 2); ctx.stroke();
    }
    // cotas do desenho (padrão de prancha): linha fina passando um pouco das
    // pontas, traço oblíquo a 45° em cada ponta e o número deitado no sentido
    // da medida, do lado de dentro (cota de ambiente) ou do lado da linha
    // so = cota interna de ambiente: só o número, sem linha, perto de um canto
    // (canto "ini"/"fim" do trecho medido, ou fração pos escolhida no arraste)
    const cotaDes = (A, B, lado, marc, ext, so) => {
      const [ax, ay] = T(A), [bx, by] = T(B), L = Math.hypot(bx - ax, by - ay); if (L < 4 * dpr) return null;
      const cor = marc ? TP_AZUL : "#2b2b2b", ux = (bx - ax) / L, uy = (by - ay) / L, pas = 3 * dpr;
      if (so) {
        if (!lodCotas && !marc) return null; // de longe a cota interna some (nível de detalhe)
        const txt = tpFmt(Math.hypot(B.x - A.x, B.y - A.y)), fT = fonteAnot(3, 7, 14), kT = fT / (11.5 * dpr);
        ctx.font = `500 ${fT}px system-ui, sans-serif`; const tw = ctx.measureText(txt).width;
        let ang = Math.atan2(uy, ux); if (ang >= Math.PI / 2 - 1e-3 || ang < -Math.PI / 2 - 1e-3) ang -= Math.PI; if (ang < -Math.PI) ang += 2 * Math.PI;
        // o pé do número fica na linha (a 2,5 cm da face): "deitado" na parede
        const dist = 4.6 * dpr * kT + Math.max(0, 2 * dpr - 0.025 * v.s);
        // pontos candidatos de uma parede (A→B): ponta preferida, outra ponta,
        // meio e entre eles; "mais" afasta o número da parede (passa por baixo
        // do rótulo de uma porta, por exemplo)
        const candidatos = (pA, pB, ld, f0, mais) => {
          const [qax, qay] = T(pA), [qbx, qby] = T(pB), Lq = Math.hypot(qbx - qax, qby - qay) || 1, fg = Math.min(0.5, (tw / 2 + 10 * dpr) / Lq);
          return [f0, 1 - f0, 0.5, (f0 + 0.5) / 2, (1.5 - f0) / 2].map((f) => Math.max(fg, Math.min(1 - fg, f))).map((f) => {
            const d = dist + mais, x = qax + (qbx - qax) * f + ld.x * d, y = qay + (qby - qay) * f + ld.y * d;
            return { fr: f, cx: x, cy: y, cxT: caixaRot(x, y, ang, tw / 2 + 1 * dpr, fT * 0.45) };
          });
        };
        const folga = Math.min(0.5, (tw / 2 + 10 * dpr) / L);
        const fr0 = so.pos != null ? Math.max(folga, Math.min(1 - folga, so.pos)) : (so.canto === "ini" ? folga : 1 - folga);
        let LG = candidatos(A, B, lado, fr0, 0)[0];
        // encavalou com nome/esquadria: procura outro ponto desta parede, depois
        // a parede oposta do cômodo, depois um pouco mais afastado da parede
        if (!marc && bate(LG.cxT)) {
          const op = so.alt, fO = so.canto === "ini" ? 0.9 : 0.1, passo = fT * 1.4;
          const lista = [...candidatos(A, B, lado, fr0, 0), ...(op ? candidatos(op.A, op.B, op.lado, fO, 0) : []),
            ...[1, 2, 3].flatMap((k) => [...candidatos(A, B, lado, fr0, k * passo), ...(op ? candidatos(op.A, op.B, op.lado, fO, k * passo) : [])])];
          LG = lista.find((q) => !bate(q.cxT)) || null;
          if (!LG) return null;
        }
        const { fr, cx, cy, cxT } = LG;
        ocupar(cxT);
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang); ctx.textAlign = "center"; ctx.textBaseline = "middle";
        if (marc) { ctx.fillStyle = "rgba(4,116,244,0.12)"; ctx.fillRect(-tw / 2 - 3 * dpr, -fT * 0.7, tw + 6 * dpr, fT * 1.4); }
        ctx.fillStyle = cor; ctx.fillText(txt, 0, 0.5 * dpr); ctx.restore(); ctx.textBaseline = "alphabetic"; ctx.textAlign = "start";
        const tc = { x: (cx - v.ox) / v.s, y: (cy - v.oy) / v.s };
        return { A: tc, B: tc, tc, r: (tw / 2 + 2 * dpr) / v.s, fr };
      }
      ctx.strokeStyle = cor; ctx.lineWidth = 1 * dpr; ctx.beginPath();
      if (ext) for (const [p, q] of ext) { const [px, py] = T(p), [qx, qy] = T(q); ctx.moveTo(px, py); ctx.lineTo(qx, qy); }
      ctx.moveTo(ax - ux * pas, ay - uy * pas); ctx.lineTo(bx + ux * pas, by + uy * pas); ctx.stroke();
      const tk = 4.5 * dpr, rx = (ux - uy) * Math.SQRT1_2 * tk, ry = (ux + uy) * Math.SQRT1_2 * tk;
      ctx.lineWidth = 1.7 * dpr; ctx.beginPath(); for (const [x, y] of [[ax, ay], [bx, by]]) { ctx.moveTo(x - rx, y - ry); ctx.lineTo(x + rx, y + ry); } ctx.stroke();
      const txt = tpFmt(Math.hypot(B.x - A.x, B.y - A.y));
      ctx.font = `500 ${fonteAnot(3, 7, 14)}px system-ui, sans-serif`; const tw = ctx.measureText(txt).width;
      if (L < 16 * dpr) return { A, B, tc: { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 }, r: 0 };
      let ang = Math.atan2(uy, ux); if (ang > Math.PI / 2 + 1e-3 || ang < -Math.PI / 2 + 1e-3) ang += Math.PI;
      const dist = 9 * dpr, cx = (ax + bx) / 2 + lado.x * dist, cy = (ay + by) / 2 + lado.y * dist;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang); ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(255,255,255,0.92)"; ctx.lineWidth = 3.5 * dpr; ctx.strokeText(txt, 0, 0.5 * dpr);
      ctx.fillStyle = cor; ctx.fillText(txt, 0, 0.5 * dpr); ctx.restore(); ctx.textBaseline = "alphabetic"; ctx.textAlign = "start";
      return { A, B, tc: { x: (cx - v.ox) / v.s, y: (cy - v.oy) / v.s }, r: (tw / 2 + 2 * dpr) / v.s };
    };
    const geoCota = (a, ars, offTmp) => {
      const [p, q] = a.pts, l = Math.hypot(q.x - p.x, q.y - p.y); if (l < 1e-6) return null;
      const nx = -(q.y - p.y) / l, ny = (q.x - p.x) / l;
      if (a.amb) {
        const amb = ars.find((x) => x.tipo === "ambiente" && x.id === a.amb), g = amb && tpCotaAmbiente(amb.pts, a.eixo, a.desl);
        // canto: as duas ficam em cantos diferentes — a da largura na ponta
        // do lado da parede da outra cota; a da profundidade na ponta longe
        // da parede da largura (padrão: embaixo à direita e em cima à direita)
        const irma = ars.find((x) => x !== a && x.tipo === "cota" && x.amb === a.amb && x.eixo !== a.eixo);
        const dI = irma ? irma.desl : -0.025; let canto = a.eixo === "v" ? (dI < 0 ? "ini" : "fim") : (dI < 0 ? "fim" : "ini");
        // ponta com porta/janela ou linha de separação: o número vai para a outra ponta
        { const sp = tpSegsSep(ars), rI = tpRuimFracao(p, q, sp, paredes, 0.06, 0.3), rF = tpRuimFracao(p, q, sp, paredes, 0.7, 0.94);
          if (canto === "ini" && rI > 0 && rF < rI) canto = "fim"; else if (canto === "fim" && rF > 0 && rI < rF) canto = "ini"; }
        // lado oposto do cômodo, para o número ir para lá se aqui não couber
        const g2 = amb && tpCotaAmbiente(amb.pts, a.eixo, (a.desl || 0) >= 0 ? -0.025 : 0.025);
        return { A: p, B: q, lado: g ? g.dentro : { x: nx, y: ny }, ext: null, so: { canto, pos: a.pos, alt: g2 ? { A: g2.pts[0], B: g2.pts[1], lado: g2.dentro } : null } };
      }
      // cota livre: mede na direção fixa dela (reta); a linha fica a "off" da ponta 0
      const an = tpAngDaCota(a), mx = -Math.sin(an), my = Math.cos(an);
      const off = offTmp != null ? offTmp : (a.off || 0), offB = (p.x - q.x) * mx + (p.y - q.y) * my + off;
      const A = { x: p.x + mx * off, y: p.y + my * off }, B = { x: q.x + mx * offB, y: q.y + my * offB };
      if (Math.hypot(B.x - A.x, B.y - A.y) < 1e-6) return null;
      const sg = (Math.abs(off) >= Math.abs(offB) ? off : offB) < 0 ? -1 : 1, lado = { x: mx * sg, y: my * sg };
      const gp = 3 * dpr / v.s, ps = 4 * dpr / v.s, E = (o, d, s) => ({ x: o.x + mx * s * d, y: o.y + my * s * d });
      const ext = [[p, A, off], [q, B, offB]].filter(([, , o]) => Math.abs(o) * v.s > 6 * dpr).map(([P, Q, o]) => { const s = o < 0 ? -1 : 1; return [E(P, gp, s), E(Q, ps, s)]; });
      return { A, B, lado, ext: ext.length ? ext : null };
    };
    areas.forEach((a, i) => {
      if (a.tipo !== "cota" || !a.pts || a.pts.length !== 2) return;
      const gc = geoCota(a, areas); if (!gc) return;
      const r = cotaDes(gc.A, gc.B, gc.lado, marcadas.has("a" + i), gc.ext, gc.so);
      if (r) cotasDes.current.push({ ...r, ai: i });
    });
    for (const f of adiados) f();
    // pré-seleção: contorno tracejado no que o clique vai pegar
    if (preSel && ferramenta === "selecionar" && !gesto.current) {
      const k = preSel.lista[preSel.idx], polis = poligonosDaChave(k);
      ctx.save(); ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 2.2 * dpr; ctx.setLineDash([6 * dpr, 4 * dpr]); ctx.fillStyle = "rgba(245,158,11,0.14)";
      for (const pl of polis) { caminho(pl); if (pl.length > 2) ctx.fill(); ctx.stroke(); }
      ctx.restore();
    }
    // linhas de corte (valem para todos os pavimentos): traço-ponto, setas
    // apontando para onde se olha e a letra em cada ponta
    const linhaCorte = (ct, marc, previa) => {
      const [ax, ay] = T(ct.a), [bx, by] = T(ct.b), L = Math.hypot(bx - ax, by - ay); if (L < 2) return;
      const ux = (bx - ax) / L, uy = (by - ay) / L, nx = -uy * (ct.lado || 1), ny = ux * (ct.lado || 1);
      const cor = marc ? TP_AZUL : "#111827";
      ctx.save(); ctx.strokeStyle = cor; ctx.lineWidth = (marc ? 2 : 1.4) * dpr; ctx.setLineDash([14 * dpr, 4 * dpr, 2 * dpr, 4 * dpr]);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
      if (!previa) {
        ctx.lineWidth = 2.6 * dpr; ctx.beginPath(); ctx.moveTo(ax - ux * 4 * dpr, ay - uy * 4 * dpr); ctx.lineTo(ax + ux * 22 * dpr, ay + uy * 22 * dpr); ctx.moveTo(bx + ux * 4 * dpr, by + uy * 4 * dpr); ctx.lineTo(bx - ux * 22 * dpr, by - uy * 22 * dpr); ctx.stroke();
        const r = Math.max(8, Math.min(11, nivelAnot * 1.6)) * dpr;
        for (const [px, py, sg] of [[ax, ay, -1], [bx, by, 1]]) {
          // seta: da ponta para o lado de onde se olha
          const sx = px + nx * 16 * dpr, sy = py + ny * 16 * dpr;
          ctx.lineWidth = 1.4 * dpr; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(sx, sy); ctx.stroke();
          ctx.fillStyle = cor; ctx.beginPath(); ctx.moveTo(sx + nx * 7 * dpr, sy + ny * 7 * dpr); ctx.lineTo(sx - ny * 5 * dpr, sy + nx * 5 * dpr); ctx.lineTo(sx + ny * 5 * dpr, sy - nx * 5 * dpr); ctx.closePath(); ctx.fill();
          const cx2 = px + ux * sg * (r + 8 * dpr) - nx * (r + 2 * dpr), cy2 = py + uy * sg * (r + 8 * dpr) - ny * (r + 2 * dpr);
          ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(cx2, cy2, r, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 1.2 * dpr; ctx.stroke();
          ctx.fillStyle = cor; ctx.font = `700 ${r * 1.1}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(ct.nome || "A"), cx2, cy2 + 0.5 * dpr);
        }
        ctx.textAlign = "start"; ctx.textBaseline = "alphabetic";
        if (marc) for (const [px, py] of [[ax, ay], [bx, by]]) { ctx.fillStyle = "#ffffff"; ctx.strokeStyle = TP_AZUL; ctx.lineWidth = 1.5 * dpr; ctx.fillRect(px - 5 * dpr, py - 5 * dpr, 10 * dpr, 10 * dpr); ctx.strokeRect(px - 5 * dpr, py - 5 * dpr, 10 * dpr, 10 * dpr); }
      }
      ctx.restore();
    };
    cortes.forEach((ct, i) => linhaCorte(ct, marcadas.has("x" + i), false));
    if (ferramenta === "corte" && inicio && hover) linhaCorte({ a: inicio, b: hover, lado: 1 }, true, true);
    if ((ferramenta === "estPilar" || ferramenta === "estMover" || ferramenta === "estViga") && hover) {
      ctx.save(); ctx.strokeStyle = TP_AZUL; ctx.lineWidth = 2 * dpr; ctx.setLineDash([4 * dpr, 3 * dpr]);
      if (ferramenta === "estViga" && inicio) { const [x0, y0] = T(inicio), [x1, y1] = T(hover); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
      const Pp = { ...ES_PADRAO, ...(estrutura.params || {}) }.pilar, ea = estPorPav[pavAtivo], plm = ferramenta === "estMover" && ea ? ea.pilares.find((x) => x.id === estMover) : null;
      if (ferramenta !== "estViga") { const bb = (plm ? plm.b : Pp.b || 0.19), hh = (plm ? plm.h : Pp.h || 0.19); caminho(esCantosPilar({ x: hover.x, y: hover.y, b: bb, h: hh, ang: plm ? plm.ang || 0 : 0 })); ctx.stroke(); }
      else { const [hx, hy] = T(hover); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(hx, hy, 4 * dpr, 0, Math.PI * 2); ctx.fillStyle = TP_AZUL; ctx.fill(); }
      ctx.restore();
    }
    if (ferramenta === "cota" && hover) {
      if (ancora && ancora.cotaB) {
        const p = ancora.cotaA, q = ancora.cotaB, an = tpAnguloCota(p, q, hover, paredes), off = -(hover.x - p.x) * Math.sin(an) + (hover.y - p.y) * Math.cos(an);
        const gc = geoCota({ pts: [p, q], ang: an }, areas, off); if (gc) cotaDes(gc.A, gc.B, gc.lado, true, gc.ext);
      } else if (inicio && (hover.x !== inicio.x || hover.y !== inicio.y)) {
        const gc = geoCota({ pts: [inicio, hover], ang: tpAnguloCota(inicio, hover, null, paredes) }, areas, 0); if (gc) cotaDes(gc.A, gc.B, gc.lado, true, gc.ext);
      }
    }
    // parede selecionada sozinha: cotas temporárias (comprimento, vão até a
    // próxima parede na ponta solta e vão livre até as paralelas). Clicar no
    // número e digitar move ou estica a parede selecionada.
    if (sel.length === 1 && sel[0][0] === "p" && paredes[+sel[0].slice(1)] && (ferramenta === "selecionar" || ferramenta === "mover")) {
      const pi = +sel[0].slice(1), w = paredes[pi], cp = tpCotasParede(paredes, pi);
      if (cp) {
        const { u, nr, t } = cp, km = dpr / v.s; // metros por px de tela
        const P = (sx, sn) => ({ x: w.a.x + u.x * sx + nr.x * sn, y: w.a.y + u.y * sx + nr.y * sn });
        const pp = cp.cotas.filter((c) => c.tipo === "perp"), tem = (l) => pp.find((c) => c.lado === l);
        const lc = !tem(1) ? 1 : !tem(-1) ? -1 : (tem(1).d >= tem(-1).d ? 1 : -1);
        const nOff = lc * (t / 2 + 26 * km);
        const azul = "#0284c7";
        const linha = (p, q, larg = 1) => { const [ax, ay] = T(p), [bx, by] = T(q); ctx.lineWidth = larg * dpr; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); };
        const traco = (p, dir) => { const [x, y] = T(p), k = 4 * dpr; const dx = (dir.x - dir.y) * k / Math.SQRT2, dy = (dir.y + dir.x) * k / Math.SQRT2; ctx.lineWidth = 1.4 * dpr; ctx.beginPath(); ctx.moveTo(x - dx, y - dy); ctx.lineTo(x + dx, y + dy); ctx.stroke(); };
        const cota = (p, q, d, info) => {
          ctx.strokeStyle = "#0ea5e9"; linha(p, q); const L2 = Math.hypot(q.x - p.x, q.y - p.y) || 1, dir = { x: (q.x - p.x) / L2, y: (q.y - p.y) / L2 };
          ctx.strokeStyle = azul; traco(p, dir); traco(q, dir);
          etiqueta(p, q, tpFmt(d) + " m", azul);
          const [ax, ay] = T(p), [bx, by] = T(q);
          if (Math.hypot(bx - ax, by - ay) < 18 * dpr) return;
          let an = Math.atan2(by - ay, bx - ax); if (an > Math.PI / 2 || an < -Math.PI / 2) an += Math.PI;
          cotasClic.current.push({ x: (ax + bx) / 2 + 14 * dpr * Math.sin(an), y: (ay + by) / 2 - 14 * dpr * Math.cos(an), r: 22 * dpr, parede: { i: pi, ...info }, d });
        };
        const chamada = (sx, n0, n1) => { ctx.strokeStyle = "rgba(14,165,233,0.7)"; linha(P(sx, n0), P(sx, n1), 0.8); };
        for (const c of cp.cotas) {
          if (c.tipo === "comp") {
            chamada(0, lc * (t / 2 + 4 * km), nOff + lc * 6 * km); chamada(cp.L, lc * (t / 2 + 4 * km), nOff + lc * 6 * km);
            cota(P(0, nOff), P(cp.L, nOff), cp.L, { tipo: "comp" });
          } else if (c.tipo === "vao") {
            const s0 = c.fim === "b" ? cp.L : -c.d, s1 = c.fim === "b" ? cp.L + c.d : 0;
            chamada(c.fim === "b" ? s1 : s0, nOff * 0.4, nOff + lc * 6 * km);
            cota(P(s0, nOff), P(s1, nOff), c.d, { tipo: "vao", fim: c.fim });
          } else {
            cota(P(c.s, c.n0), P(c.s, c.n1), c.d, { tipo: "perp", lado: c.lado });
          }
        }
      }
    }
    if (ferramenta === "esquadria" && previaEsq && paredes[previaEsq.i]) {
      ctx.globalAlpha = 0.9;
      desenharEsq(paredes[previaEsq.i], previaEsq, previaEsq.motivo ? "#dc2626" : TP_AZUL, { limpar: true, cotas: true, i: previaEsq.i });
      ctx.globalAlpha = 1;
    }
    const ponto = (p, r) => { const [x, y] = T(p); ctx.fillStyle = TP_AZUL; ctx.beginPath(); ctx.arc(x, y, r * dpr, 0, 7); ctx.fill(); };
    // linhas de alinhamento: só enquanto desenha ou arrasta (antes a última
    // ficava na tela depois de trocar de ferramenta ou sair da planta)
    const guiasAtivas = ferramenta === "parede" || ferramenta === "separador" || tpEhPoli(ferramenta) || !!(gesto.current && gesto.current.grip);
    if (hover && hover.guias && guiasAtivas) {
      ctx.save(); ctx.strokeStyle = "#0ea5e9"; ctx.lineWidth = 1 * dpr; ctx.setLineDash([5 * dpr, 4 * dpr]);
      const [hx, hy] = T(hover);
      for (const q of hover.guias) { const [qx, qy] = T(q); ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(hx, hy); ctx.stroke(); ctx.setLineDash([]); ctx.strokeRect(qx - 3 * dpr, qy - 3 * dpr, 6 * dpr, 6 * dpr); ctx.setLineDash([5 * dpr, 4 * dpr]); }
      ctx.restore();
      ctx.strokeStyle = "#0ea5e9"; ctx.lineWidth = 1.5 * dpr; ctx.beginPath(); ctx.moveTo(hx - 5 * dpr, hy - 5 * dpr); ctx.lineTo(hx + 5 * dpr, hy + 5 * dpr); ctx.moveTo(hx + 5 * dpr, hy - 5 * dpr); ctx.lineTo(hx - 5 * dpr, hy + 5 * dpr); ctx.stroke();
    }
    // prévia do retângulo, com as duas medidas
    if (ancora && ancora.ret && hover) {
      const a = ancora.ret, h = cantoRet(digitado), c = [a, { x: h.x, y: a.y }, h, { x: a.x, y: h.y }];
      caminho(c); ctx.fillStyle = "rgba(4,116,244,0.06)"; ctx.fill(); ctx.strokeStyle = TP_AZUL; ctx.lineWidth = Math.max(1.5 * dpr, ferramenta === "parede" ? espM * v.s : 0); ctx.globalAlpha = ferramenta === "parede" ? 0.5 : 1; ctx.setLineDash(ferramenta === "parede" ? [] : [6 * dpr, 4 * dpr]); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      const fixoX = ancora.d1 && ancora.d1.eixo === "x", fixoY = ancora.d1 && ancora.d1.eixo === "y";
      etiqueta(c[0], c[1], tpFmt(Math.abs(h.x - a.x)) + " m" + (fixoX ? " ✓" : ""), fixoX ? "#16a34a" : undefined);
      etiqueta(c[1], c[2], tpFmt(Math.abs(h.y - a.y)) + " m" + (fixoY ? " ✓" : ""), fixoY ? "#16a34a" : undefined);
      const [ax, ay] = T(a); ctx.fillStyle = TP_AZUL; ctx.beginPath(); ctx.arc(ax, ay, 5 * dpr, 0, 7); ctx.fill();
    }
    // prévia do arco: corda até o 2º clique, depois a curva passando pelo cursor
    if (modoTraco === "arco" && hover && (ferramenta === "parede" || tpEhPoli(ferramenta))) {
      if (ancora && ancora.arcoFim) {
        const arc = tpArco3(ancora.arcoIni, ancora.arcoFim, hover), pts = [ancora.arcoIni, ...arc.pts];
        ctx.beginPath(); pts.forEach((q, k) => { const [x, y] = T(q); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.strokeStyle = TP_AZUL; ctx.globalAlpha = 0.6; ctx.lineWidth = Math.max(2 * dpr, ferramenta === "parede" ? espM * v.s : 0); ctx.stroke(); ctx.globalAlpha = 1;
        etiqueta(ancora.arcoIni, ancora.arcoFim, arc.r ? `R ${tpFmt(arc.r)} m · arco ${tpFmt(arc.L)} m` : `${tpFmt(arc.L)} m`);
      } else {
        const ini = ferramenta === "parede" ? inicio : poli[poli.length - 1];
        if (ini) etiqueta(ini, hover, `${tpFmt(Math.hypot(hover.x - ini.x, hover.y - ini.y))} m${angulo(ini, hover)} — clique o fim`);
      }
    }
    // medida dinâmica do trecho em desenho (polígonos no modo linha)
    if (modoTraco === "linha" && poli.length && hover) {
      const u = poli[poli.length - 1];
      etiqueta(u, hover, `${tpFmt(Math.hypot(hover.x - u.x, hover.y - u.y))} m${angulo(u, hover)}`);
      if (poli.length >= 2) etiqueta(hover, poli[0], tpFmt(Math.hypot(poli[0].x - hover.x, poli[0].y - hover.y)) + " m", "#6b7280");
    }
    // arrastando alça de uma área: medida de todos os lados
    if (gesto.current && gesto.current.grip && gesto.current.moveu && gesto.current.grip.ai != null) {
      const ar = areas[gesto.current.grip.ai];
      if (ar && ar.pts && ar.tipo !== "cota") ar.pts.forEach((q, k) => { const r = ar.pts[(k + 1) % ar.pts.length]; etiqueta(q, r, tpFmt(Math.hypot(r.x - q.x, r.y - q.y)) + " m"); });
    }
    if (hover && (ferramenta !== "selecionar" || (gesto.current && gesto.current.grip)) && ferramenta !== "mover") {
      // como no Revit: a face (ou o eixo) em que o ponto grudou acende em azul
      if (hover.ref) {
        const [ax, ay] = T(hover.ref.a), [bx, by] = T(hover.ref.b);
        ctx.save(); ctx.strokeStyle = "rgba(4,116,244,0.85)"; ctx.lineWidth = 3 * dpr; ctx.lineCap = "round";
        if (hover.ref.eixo) ctx.setLineDash([8 * dpr, 4 * dpr]);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.restore();
      }
      if (hover.ima) { const [x, y] = T(hover), r = (hover.face ? 4 : 5.5) * dpr; ctx.fillStyle = "#ffffff"; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); ctx.strokeStyle = TP_AZUL; ctx.lineWidth = 1.6 * dpr; ctx.strokeRect(x - r, y - r, 2 * r, 2 * r); }
      else ponto(hover, 3);
    }
    if (inicio) ponto(inicio, 5);
    const quadradinho = (p) => { const [x, y] = T(p); ctx.fillStyle = "#fff"; ctx.strokeStyle = TP_AZUL; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.rect(x - 4 * dpr, y - 4 * dpr, 8 * dpr, 8 * dpr); ctx.fill(); ctx.stroke(); };
    { // emendas internas de uma curva não ganham quadradinho (só as pontas dela)
      const gcS = tpGruposCurva(paredes), cmS = tpParesPonta(paredes);
      for (const i of selP) for (const f of ["a", "b"]) { if (gcS[i] >= 0 && cmS[i][f] && gcS[cmS[i][f].j] === gcS[i]) continue; quadradinho(paredes[i][f]); }
    }
    for (const i of selA) if (areas[i].pts && areas[i].tipo !== "ambiente" && areas[i].tipo !== "cota") areas[i].pts.forEach(quadradinho);
    // cota livre selecionada: quadradinho nas pontas da linha (puxa a ponta até outro elemento)
    for (const i of selA) if (areas[i].tipo === "cota" && !areas[i].amb) { const cd = cotasDes.current.find((c) => c.ai === i && c.A !== c.B); if (cd) { quadradinho(cd.A); quadradinho(cd.B); } }
    // editar contorno: com uma área só selecionada, bolinhas no meio de cada lado
    if (selA.length === 1 && !selP.length && areas[selA[0]].tipo !== "ambiente" && areas[selA[0]].tipo !== "cota" && areas[selA[0]].tipo !== "escada" && areas[selA[0]].tipo !== "peca" && !tpEhLum(areas[selA[0]])) {
      const pts = areas[selA[0]].pts;
      pts.forEach((q, k) => { const r = pts[(k + 1) % pts.length]; const [x, y] = T({ x: (q.x + r.x) / 2, y: (q.y + r.y) / 2 }); ctx.fillStyle = TP_AZUL; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.arc(x, y, 6 * dpr, 0, 7); ctx.fill(); ctx.stroke(); });
    }

    // Demolição: contorno tracejado vermelho no que sai (paredes, esquadrias e pisos)
    if (vistaEf === "demolicao") {
      ctx.save(); ctx.strokeStyle = "#dc2626"; ctx.lineWidth = 1.6 * dpr; ctx.setLineDash([6 * dpr, 4 * dpr]);
      const faixa = (w, s0, s1, folga) => { const L = tpLen(w); if (!L) return; const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, h = (w.t || 0) / 2 + folga;
        const q = [[s0, -h], [s1, -h], [s1, h], [s0, h]].map(([s, n]) => T({ x: w.a.x + ux * s + -uy * n, y: w.a.y + uy * s + ux * n }));
        ctx.beginPath(); q.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); return true; };
      paredes.forEach((w) => {
        if (w.demolir && faixa(w, -(w.t || 0) / 2, tpLen(w) + (w.t || 0) / 2, 0.03)) ctx.stroke();
        for (const o of w.ab || []) if (o.demolir && !w.demolir && faixa(w, o.x - o.larg / 2, o.x + o.larg / 2, 0.06)) { ctx.fillStyle = "rgba(220,38,38,0.18)"; ctx.fill(); ctx.stroke(); }
      });
      areas.forEach((a) => { if (!a.demolir || !a.pts || a.pts.length < 3) return; ctx.beginPath(); a.pts.forEach((q, k) => { const [x, y] = T(q); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); ctx.fillStyle = "rgba(220,38,38,0.12)"; ctx.fill(); ctx.stroke(); });
      ctx.restore();
    }
    // Luminotécnico: a arquitetura fica clara por baixo; por cima, pontos de
    // luz (círculo com a letra do comando e a carga) e interruptores (bolinha
    // na parede; anel = paralelo), com um tracejado ligando cada um às luzes dele
    if (emLum) {
      ctx.fillStyle = "rgba(255,255,255,0.62)"; ctx.fillRect(0, 0, W, H);
      const COR_L = "#be185d", COR_F = "#db2777", px = (m) => Math.max(3 * dpr, m * v.s);
      const lums = areas.map((a, i) => ({ a, i })).filter(({ a }) => tpEhLum(a));
      const prev = previaLum && (ferramenta === "luz" || ferramenta === "interruptor") ? [{ a: previaLum, i: -1, fantasma: true }] : [];
      const distPrev = ferramenta === "distribuir" && inicio && hover ? pontosDistribuir(inicio, hover) : null;
      if (distPrev) {
        prev.push(...distPrev.luzes.map((a) => ({ a, i: -1, fantasma: true })));
        const [x0, y0] = T(inicio), [x1, y1] = T(hover); ctx.strokeStyle = TP_AZUL; ctx.lineWidth = 1.2 * dpr; ctx.setLineDash([5 * dpr, 4 * dpr]);
        ctx.beginPath(); if (distLuz.modo === "area" && novaLuz !== "fita") ctx.rect(x0, y0, x1 - x0, y1 - y0); else { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); } ctx.stroke(); ctx.setLineDash([]);
      } else if (ferramenta === "distribuir" && hover) { const [hx, hy] = T(hover); ctx.beginPath(); ctx.arc(hx, hy, 4 * dpr, 0, Math.PI * 2); ctx.fillStyle = TP_AZUL; ctx.fill(); }
      const letras = (a) => String(a.cmd || "").split(",").filter(Boolean);
      // cortineiros: o rebaixo no forro, por baixo dos pontos e das cotas
      ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.strokeStyle = "#4b5563"; ctx.lineWidth = 1 * dpr; ctx.setLineDash([]);
      for (const { a } of lums) if (a.cortineiro && a.x2 != null) {
        const [x, y] = T(a), [x2, y2] = T({ x: a.x2, y: a.y2 }), Lf = Math.hypot(x2 - x, y2 - y) || 1, ex = (x2 - x) / Lf, ey = (y2 - y) / Lf, me = 0.05 * v.s, hp = TP_PROF_CORTINEIRO / 2 * v.s;
        ctx.beginPath(); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([p, q], n) => { const bx = (p < 0 ? x - ex * me : x2 + ex * me) - ey * hp * q, by = (p < 0 ? y - ey * me : y2 + ey * me) + ex * hp * q; if (n) ctx.lineTo(bx, by); else ctx.moveTo(bx, by); });
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      // cotas dos pontos: linha um pouco afastada dos pontos, para não cobrir o alinhamento verde
      if (cotasLuz) for (const c of tpCotasLuz(areas, paredes)) { const k = Math.max(11 * dpr / v.s, 0.14), P = (q) => ({ x: q.x + c.lado.x * k, y: q.y + c.lado.y * k }); if (c.d * v.s >= 16 * dpr) cotaDes(P(c.a), P(c.b), c.outroLado ? { x: -c.lado.x, y: -c.lado.y } : c.lado, false); }
      // alinhamento dos pontos (verde tracejado): pontos do mesmo grupo na mesma linha ou coluna, vizinhos
      ctx.lineWidth = 1.6 * dpr; ctx.setLineDash([5 * dpr, 4 * dpr]); ctx.strokeStyle = "#16a34a";
      const grupos = new Map(); for (const { a } of lums) if (a.tipo === "luz" && a.grupo && a.tipoLuz !== "fita") { const k = (a.amb || "") + "|" + a.grupo; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(a); }
      for (const g of grupos.values()) for (const eixo of ["x", "y"]) {
        const outro = eixo === "x" ? "y" : "x", linhas = new Map();
        for (const a of g) { const k = Math.round(a[eixo] * 50); if (!linhas.has(k)) linhas.set(k, []); linhas.get(k).push(a); }
        for (const l of linhas.values()) { if (l.length < 2) continue; l.sort((p, q) => p[outro] - q[outro]); for (let k = 1; k < l.length; k++) { const [x1, y1] = T(l[k - 1]), [x2, y2] = T(l[k]); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); } }
      }
      // comando: tracejado fino do interruptor até as luzes das letras dele
      ctx.lineWidth = 0.8 * dpr; ctx.setLineDash([3 * dpr, 3 * dpr]); ctx.strokeStyle = "rgba(190,24,93,0.35)";
      for (const { a } of lums) if (a.tipo === "interruptor") for (const { a: l } of lums) if (l.tipo === "luz" && letras(a).includes(l.cmd) && (!a.amb || !l.amb || a.amb === l.amb)) {
        const [x1, y1] = T(a), [x2, y2] = T(l); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
      ctx.setLineDash([]);
      const fT = fonteAnot(2.2, 8, 12);
      for (const { a, i, fantasma } of [...lums, ...prev]) {
        const marc = i >= 0 && marcadas.has("a" + i), cor = fantasma || marc ? TP_AZUL : COR_L, [x, y] = T(a);
        ctx.font = `600 ${fT}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.strokeStyle = cor; ctx.fillStyle = cor;
        if (a.tipo === "luz") {
          const t = a.tipoLuz || "plafon", r = px(t === "plafon" ? 0.14 : 0.08);
          if (t === "fita") {
            const [x2, y2] = T({ x: a.x2 ?? a.x, y: a.y2 ?? a.y });
            ctx.lineWidth = 2.2 * dpr; ctx.setLineDash([6 * dpr, 3 * dpr]); ctx.strokeStyle = fantasma || marc ? TP_AZUL : COR_F;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]);
            ctx.fillText(a.cmd || "", (x + x2) / 2, (y + y2) / 2 - fT * 0.8);
            continue;
          }
          const circ = (cx, cy, rr) => { ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 7); ctx.fillStyle = marc ? "#eef5ff" : "#fff"; ctx.fill(); ctx.lineWidth = 1.5 * dpr; ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy, rr * 0.4, 0, 7); ctx.fillStyle = cor; ctx.fill(); };
          if (t === "spot") circ(x, y, r);
          else if (t === "duplo") { circ(x - r * 1.05, y, r); circ(x + r * 1.05, y, r); }
          else if (t === "solo") { ctx.lineWidth = 1.5 * dpr; ctx.fillStyle = "#fff"; ctx.fillRect(x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4); ctx.strokeRect(x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4); circ(x, y, r * 0.7); }
          else if (t === "arandela") { const g = a.ang != null ? +a.ang : -Math.PI / 2; ctx.beginPath(); ctx.arc(x, y, r * 1.2, g - Math.PI / 2, g + Math.PI / 2); ctx.closePath(); ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = 1.5 * dpr; ctx.stroke(); }
          else { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = marc ? "#eef5ff" : "#fff"; ctx.fill(); ctx.lineWidth = 1.6 * dpr; ctx.stroke();
            ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r * 0.2); ctx.lineWidth = 1 * dpr; ctx.stroke(); }
          ctx.fillStyle = cor; ctx.fillText(a.cmd || "", x, y - r - fT * 0.65);
        } else {
          const r = px(0.055), ang = +a.ang || 0;
          ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = cor; ctx.fill();
          if (a.paralelo) { ctx.beginPath(); ctx.arc(x, y, r * 1.8, 0, 7); ctx.lineWidth = 1.2 * dpr; ctx.stroke(); }
          const d = r * 1.8 + fT * (0.5 + 0.25 * String(a.cmd || "").length); ctx.fillStyle = cor; ctx.fillText(a.cmd || "", x + Math.cos(ang) * d, y + Math.sin(ang) * d);
        }
        ctx.textAlign = "start"; ctx.textBaseline = "alphabetic";
      }
    }
    // retângulo de seleção (esq→dir: inteiro dentro; dir→esq: o que tocar)
    if (caixa) {
      const cruzando = caixa.x1 < caixa.x0;
      const x = Math.min(caixa.x0, caixa.x1), y = Math.min(caixa.y0, caixa.y1), w = Math.abs(caixa.x1 - caixa.x0), h = Math.abs(caixa.y1 - caixa.y0);
      ctx.fillStyle = cruzando ? "rgba(22,163,74,0.08)" : "rgba(4,116,244,0.08)"; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = cruzando ? "#16a34a" : TP_AZUL; ctx.lineWidth = 1.5 * dpr; ctx.setLineDash(cruzando ? [6 * dpr, 4 * dpr] : []);
      ctx.strokeRect(x, y, w, h); ctx.setLineDash([]);
    }
  };

  // ---------- 3D ----------
  // pinta o pavimento já montado pela etapa do orçamento de cada peça
  const pintarQtd = (THREE, G, cls, ocultas) => {
    const cache = new Map(), fant = new THREE.MeshLambertMaterial({ color: 0xcbd2da, transparent: true, opacity: 0.16, depthWrite: false });
    const matDe = (cor) => { if (!cache.has(cor)) cache.set(cor, new THREE.MeshLambertMaterial({ color: cor })); return cache.get(cor); };
    const infoDe = (k, cam) => (!k ? null : k[0] === "e" ? { etapa: "estrutura", conta: true } : cls.get(cam ? `${k}|${cam}` : k) || null);
    for (const o of G.children) {
      const ud = o.userData || {};
      if (o.isLineSegments && ud.de) { const inf = infoDe(ud.de, ud.deCamada); if (inf && inf.conta && ocultas.includes(inf.etapa)) o.visible = false; else if (inf && !inf.conta) o.material = new THREE.LineBasicMaterial({ color: 0xb6bec8, transparent: true, opacity: 0.45 }); continue; }
      if (!o.isMesh || !ud.chave) continue;
      const inf = infoDe(ud.chave, ud.camada); if (!inf) continue;
      const sel0 = o.material && o.material.color && o.material.color.getHex() === 0x8dbbff;
      if (!inf.conta) { if (!sel0) o.material = fant; continue; }
      if (ocultas.includes(inf.etapa)) { o.visible = false; continue; }
      const et = TP_QTD_ETAPAS.find((e) => e.id === inf.etapa); if (et && !sel0) o.material = matDe(et.cor);
    }
  };
  const desenhar3d = () => {
    // 3D escondido (só planta ou planta + corte): não refaz a cena; refaz ao aparecer
    // exportando: a cena inteira, sem seleção, para o portal do empreiteiro
    const exp = exportando.current;
    if (!exp && (modo === "planta" || modo === "corte")) return;
    const T = three.current, c = v3dRef.current; if (!T || !window.THREE || (!exp && (!c || !c.width))) return;
    const THREE = window.THREE;
    // limpa tudo (agora há um grupo por pavimento)
    const limpar = (o) => { for (const ch of [...o.children]) { limpar(ch); o.remove(ch); if (ch.geometry) ch.geometry.dispose(); if (ch.material) ch.material.dispose(); } };
    limpar(T.group);
    const b = limites(), cx = (b.x0 + b.x1) / 2, cz = (b.y0 + b.y1) / 2;
    T.centro = { cx, cz };
    const tam = Math.max(12, Math.ceil(Math.max(b.x1 - b.x0, b.y1 - b.y0) + 6));
    const grade = new THREE.GridHelper(tam, tam, 0xd1d5db, 0xeef0f3); grade.position.y = -0.001; T.group.add(grade);
    const marcadas0 = new Set(exp ? [] : sel);
    // cada pavimento num grupo no seu nível; só o ativo fica selecionável
    // filtro: "semTel" tira os telhados (pavimento escolhido); "soTel" deixa só eles (Cobertura)
    const camada = (paredes, areas, G, marcadas, analise, filtro, estP) => {
    const apoioT = (a) => {
      if (a.cotaManual) return a.cota || 0;
      const pts = a.pts || []; let topo = 0, achou = false;
      for (const l of areas) { if (l.tipo !== "laje" || !l.pts || l.pts.length < 3) continue; if (tpDentroPoli(tpCentro(l.pts), pts)) { topo = Math.max(topo, (l.cota || 0) + (l.esp || 0)); achou = true; } }
      for (const w of paredes) if (tpDentroPoli({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, pts)) { topo = Math.max(topo, w.h || 0); achou = true; }
      return achou ? r3(topo) : (a.cota != null ? a.cota : altM);
    };
    const geoTelhado = (a) => tpTelhadoGeo({ ...a, cota: apoioT(a) });
    const contorno = (g, mesh, cor) => { const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: cor })); e.position.copy(mesh.position); e.rotation.copy(mesh.rotation); e.scale.copy(mesh.scale); e.userData.de = mesh.userData.chave; e.userData.deCamada = mesh.userData.camada; G.add(e); };
    // escadas: cada degrau/patamar é um bloco maciço até a sua altura
    areas.forEach((a, i) => {
      if (a.tipo !== "escada") return;
      const ge = tpEscadaGeo(a), marc = marcadas.has("a" + i);
      for (const d of [...ge.degraus, ...ge.patamares]) {
        const sh = new THREE.Shape(d.pts.map((p) => new THREE.Vector2(p.x - cx, -(p.y - cz))));
        const gg = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.01, d.z), bevelEnabled: false });
        const m = new THREE.Mesh(gg, new THREE.MeshLambertMaterial({ color: marc ? 0x8dbbff : 0xd6d3cd }));
        m.rotation.x = -Math.PI / 2; m.userData.chave = "a" + i; G.add(m); contorno(gg, m, marc ? 0x0474f4 : 0x9ca3af);
      }
      // corrimão: tubo a 90 cm dos degraus, com montantes a cada ~1 m
      const tubo = (p1, p2, r, cor) => {
        const v1 = new THREE.Vector3(p1.x - cx, p1.z, p1.y - cz), v2 = new THREE.Vector3(p2.x - cx, p2.z, p2.y - cz), d = new THREE.Vector3().subVectors(v2, v1), len = d.length(); if (len < 1e-3) return;
        const cy = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), new THREE.MeshLambertMaterial({ color: cor }));
        cy.position.copy(v1).add(d.clone().multiplyScalar(0.5)); cy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); cy.userData.chave = "a" + i; G.add(cy);
      };
      for (const r of tpCorrimaosEscada(a, ge)) {
        const cor = marc ? 0x0474f4 : 0x4b5563;
        for (let k = 1; k < r.length; k++) tubo({ ...r[k - 1], z: r[k - 1].z + 0.9 }, { ...r[k], z: r[k].z + 0.9 }, 0.022, cor);
        let acum = 1e9;
        r.forEach((q, k) => { if (k) acum += Math.hypot(q.x - r[k - 1].x, q.y - r[k - 1].y); if (acum >= 1 || k === r.length - 1) { acum = 0; tubo(q, { ...q, z: q.z + 0.9 }, 0.015, cor); } });
      }
    });
    // peças fixas: blocos simples (louças, bancadas, box com vidro)
    areas.forEach((a, i) => {
      if (a.tipo !== "peca") return;
      const marc = marcadas.has("a" + i);
      for (const [a0, b0, a1, b1, z0, z1, cor, op] of tpPecaBlocos(a)) {
        const pts = [tpPecaPonto(a, a0, b0), tpPecaPonto(a, a1, b0), tpPecaPonto(a, a1, b1), tpPecaPonto(a, a0, b1)];
        const gg = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x - cx, -(p.y - cz)))), { depth: Math.max(0.01, z1 - z0), bevelEnabled: false });
        const m = new THREE.Mesh(gg, new THREE.MeshLambertMaterial({ color: marc ? 0x8dbbff : cor, transparent: op < 1, opacity: op }));
        m.rotation.x = -Math.PI / 2; m.position.y = z0; m.userData.chave = "a" + i; G.add(m);
        if (op >= 1) contorno(gg, m, marc ? 0x0474f4 : 0x9ca3af);
      }
    });
    areas.forEach((a, i) => {
      if (!a.pts || a.pts.length < 3 || a.tipo === "telhado" || a.tipo === "ambiente") return;
      const shape = new THREE.Shape(a.pts.map((p) => new THREE.Vector2(p.x - cx, -(p.y - cz))));
      // piso externo que envolve a casa: furo na pegada (face de fora das paredes)
      if (a.tipo === "contrapiso") {
        const peg = analise.pegada || [], cob = areas.filter((x) => (x.tipo === "laje" || x.tipo === "telhado") && x.pts && x.pts.length >= 3).map((x) => x.pts);
        if (tpTipoContrapiso(a.pts, peg, cob) === "furado") for (const P of peg) if (P.every((q) => tpDentroPoli(q, a.pts))) shape.holes.push(new THREE.Path(P.map((q) => new THREE.Vector2(q.x - cx, -(q.y - cz)))));
      }
      // laje: abertura sobre as escadas deste pavimento (o vão por onde se sobe)
      if (a.tipo === "laje") for (const es of areas) if (es.tipo === "escada") {
        const ce = tpEscadaGeo(es).contorno; if (!tpDentroPoli(tpCentro(ce), a.pts)) continue;
        shape.holes.push(new THREE.Path(ce.map((q) => new THREE.Vector2(q.x - cx, -(q.y - cz)))));
      }
      const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.01, a.esp || 0.05), bevelEnabled: false });
      const marc = marcadas.has("a" + i);
      const mat = new THREE.MeshLambertMaterial({ color: marc ? 0x8dbbff : TP_AREA_TIPOS[a.tipo].cor3d, transparent: a.tipo === "laje" && !marc, opacity: a.tipo === "laje" && !marc ? 0.85 : 1 });
      const mesh = new THREE.Mesh(g, mat);
      mesh.rotation.x = -Math.PI / 2; mesh.position.y = a.tipo === "terreno" ? -0.03 : (a.cota || 0);
      if (a.tipo === "terreno") { mesh.scale.z = 0.02 / Math.max(0.01, a.esp || 0.05); mesh.material.color.set(marc ? 0x8dbbff : 0xc7d3c0); }
      if (a.tipo === "contrapiso" && a.acab && !marc) mesh.material.color.set({ pedra: 0xf0f0ee, deck: 0x9c6b43, porcelanato: 0xdcd8d2 }[a.acab] || TP_AREA_TIPOS.contrapiso.cor3d);
      mesh.userData.chave = "a" + i; G.add(mesh);
      contorno(g, mesh, marc ? 0x0474f4 : 0x6b7280);
    });
    // ambientes: contrapiso (com a espessura do ambiente) e, por cima, o piso (1 cm);
    // clicar seleciona o ambiente. Fases: demolição em vermelho, o novo em laranja claro.
    for (const c of tpContrapisosAmbientes(areas)) {
      const a = areas[c.i], marc = marcadas.has("a" + c.i);
      const corFase = vistaEf === "demolicao" && a.demolir ? 0xf87171 : vistaEf === "construcao" && tpFaseEl(a) === "nova" ? 0xf6c77f : null;
      const shape = new THREE.Shape(c.pts.map((p) => new THREE.Vector2(p.x - cx, -(p.y - cz))));
      [[0, c.esp, TP_AREA_TIPOS.contrapiso.cor3d, 0x8b8578], [c.esp, 0.01, 0xc9bda8, 0x9a9183]].forEach(([z0, esp, cor, corL], k) => {
        const g = new THREE.ExtrudeGeometry(shape, { depth: esp, bevelEnabled: false });
        const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: marc ? 0x8dbbff : (corFase != null ? corFase : cor) }));
        mesh.rotation.x = -Math.PI / 2; mesh.position.y = z0; mesh.userData.chave = "a" + c.i; mesh.userData.camada = k ? "piso" : "contrapiso"; G.add(mesh);
        contorno(g, mesh, marc ? 0x0474f4 : corL);
      });
    }
    const nTel0 = G.children.length;
    // telhados: cada água é um polígono plano levantado por z(p); oitões
    // (lados sem inclinação) fecham a empena na linha do contorno
    areas.forEach((a, i) => {
      if (a.tipo !== "telhado" || !a.pts || a.pts.length < 3) return;
      const g = geoTelhado(a), marc = marcadas.has("a" + i);
      const pos = [];
      const V = (p, zz) => [p.x - cx, zz, p.y - cz];
      for (const f of g.facetas) for (let k = 1; k + 1 < f.pts.length; k++) pos.push(...V(f.pts[0], g.z(f.pts[0])), ...V(f.pts[k], g.z(f.pts[k])), ...V(f.pts[k + 1], g.z(f.pts[k + 1])));
      if (pos.length) {
        const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: marc ? 0x8dbbff : tpTelha(a.telha).cor, side: THREE.DoubleSide, ...(tpTelha(a.telha).vidro && !marc ? { transparent: true, opacity: 0.45 } : {}) }));
        mesh.userData.chave = "a" + i; G.add(mesh);
        const lin = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 1), new THREE.LineBasicMaterial({ color: marc ? 0x0474f4 : 0x5b2a14 })); G.add(lin);
      }
      const emp = [];
      for (const L of g.lados) {
        if (L.inclina && L.s > 0) continue;
        const N = 24, cotaBase = g.cota;
        for (let k = 0; k < N; k++) {
          const p0 = { x: L.a.x + (L.b.x - L.a.x) * k / N, y: L.a.y + (L.b.y - L.a.y) * k / N }, p1 = { x: L.a.x + (L.b.x - L.a.x) * (k + 1) / N, y: L.a.y + (L.b.y - L.a.y) * (k + 1) / N };
          const z0 = g.z(p0), z1 = g.z(p1);
          if (z0 <= cotaBase + 1e-4 && z1 <= cotaBase + 1e-4) continue;
          emp.push(...V(p0, cotaBase), ...V(p1, cotaBase), ...V(p1, z1), ...V(p0, cotaBase), ...V(p1, z1), ...V(p0, z0));
        }
      }
      if (emp.length) {
        const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(emp, 3)); geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: marc ? 0x8dbbff : 0xe5e1d8, side: THREE.DoubleSide }));
        mesh.userData.chave = "a" + i; G.add(mesh);
      }
    });
    const nTel1 = G.children.length;
    // Parede = vista de frente (contorno com os recortes das portas, furos das
    // janelas) extrudada na espessura. Porta e vão recortam a base; janela é furo.
    const pD3 = tpParedesDesenho(paredes); // pontas pela face levadas ao eixo (igual à planta)
    // fases da reforma: demolição em vermelho, o novo da construção em laranja claro
    const cor3dFase = (w) => (!vistaEf || !w ? 0xe5e1d8 : vistaEf === "demolicao" && w.demolir ? 0xf87171 : vistaEf === "construcao" && tpFaseEl(w) === "nova" ? 0xf6c77f : 0xe5e1d8);
    const cantos3 = tpCantosMitra(pD3), juncoes3 = tpJuncoes(pD3);
    // curva lisa: uma peça só, a faixa da planta levantada na altura da parede
    const lisas3 = tpCurvasLisas(pD3, cantos3, tpGruposCurva(paredes)), naCurva3 = new Set(lisas3.flatMap((c) => c.membros));
    lisas3.forEach((c) => {
      const w0 = pD3[c.membros[0]], marc = c.membros.some((i) => marcadas.has("p" + i));
      const pts = c.banda(c.t / 2, 0).map((q) => new THREE.Vector2(q.x - cx, -(q.y - cz)));
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: w0.h || 2.8, bevelEnabled: false, curveSegments: 1 });
      const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: marc ? 0x8dbbff : cor3dFase(paredes[c.membros[0]]), ...(!marc && tpSoSuporteNaFase(paredes[c.membros[0]], vistaEf) ? { transparent: true, opacity: 0.35, depthWrite: false } : {}) }));
      mesh.rotation.x = -Math.PI / 2; mesh.userData.chave = "p" + c.membros[0]; G.add(mesh);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), new THREE.LineBasicMaterial({ color: marc ? 0x0474f4 : 0x4b5563 }));
      e.rotation.copy(mesh.rotation); G.add(e);
    });
    pD3.forEach((w, i) => {
      const L = tpLen(w); if (!L || naCurva3.has(i)) return;
      const marc = marcadas.has("p" + i), h = w.t / 2, H = w.h, rot = -Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x);
      const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L;
      const vis = [...tpAbsVisiveis(w)].sort((p, q) => p.x - q.x);
      const topoDe = (o) => Math.min(H - 0.02, (o.peit || 0) + o.alt);
      const contornoV = [new THREE.Vector2(-h, 0)];
      const furos = [];
      for (const o of vis) {
        const e0 = o.x - o.larg / 2, e1 = o.x + o.larg / 2, z0 = o.peit || 0, z1 = topoDe(o);
        if (z1 <= z0 + 1e-3) continue;
        if (z0 < 0.005) contornoV.push(new THREE.Vector2(e0, 0), new THREE.Vector2(e0, z1), new THREE.Vector2(e1, z1), new THREE.Vector2(e1, 0));
        else furos.push(new THREE.Path([new THREE.Vector2(e0, z0), new THREE.Vector2(e1, z0), new THREE.Vector2(e1, z1), new THREE.Vector2(e0, z1)]));
      }
      contornoV.push(new THREE.Vector2(L + h, 0), new THREE.Vector2(L + h, H), new THREE.Vector2(-h, H));
      const shape = new THREE.Shape(contornoV); shape.holes.push(...furos);
      const g = new THREE.ExtrudeGeometry(shape, { depth: w.t, bevelEnabled: false }); g.translate(0, 0, -h);
      // canto com outra parede: corta a ponta em meia-esquadria (igual à planta);
      // em curva / quase em linha, some a aresta da emenda (parece uma peça só)
      const pontas = [];
      for (const [fim, x0] of [["a", -h], ["b", L + h]]) {
        const c = cantos3[i] && cantos3[i][fim];
        if (!c) {
          // T e nó de várias paredes: corte pelas vizinhas (a ponta não atravessa a outra)
          const jx = juncoes3[i] && juncoes3[i][fim]; if (!jx) continue;
          const cs = jx.tipo === "no" ? tpCorteNo(pD3, i, fim, jx.viz, (k) => (pD3[k].t || 0) / 2) : tpCorteT(w, pD3[jx.j], h);
          if (!cs) continue;
          const [sm, sp] = cs; pontas.push({ x0, sx: (z) => sm + (z + h) / (2 * h || 1) * (sp - sm), suave: false });
          continue;
        }
        const o = pD3[c.j], [sm, sp] = tpPontaMitra(w, fim, o, c.f, h, (o.t || 0) / 2);
        const Lo = tpLen(o), uo = { x: (o.b.x - o.a.x) / Lo, y: (o.b.y - o.a.y) / Lo };
        const suave = Math.abs(ux * uo.y - uy * uo.x) < 0.5; // dobra pequena
        pontas.push({ x0, sx: (z) => sm + (z + h) / (2 * h || 1) * (sp - sm), suave });
      }
      if (pontas.length) {
        const pos = g.attributes.position;
        for (let k = 0; k < pos.count; k++) { const x = pos.getX(k), z = pos.getZ(k); for (const pn of pontas) if (Math.abs(x - pn.x0) < 1e-5) pos.setX(k, pn.sx(z)); }
        pos.needsUpdate = true; g.computeVertexNormals();
      }
      const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: marc ? 0x8dbbff : cor3dFase(paredes[i]), ...(!marc && tpSoSuporteNaFase(paredes[i], vistaEf) ? { transparent: true, opacity: 0.35, depthWrite: false } : {}) }));
      mesh.position.set(w.a.x - cx, 0, w.a.y - cz); mesh.rotation.y = rot;
      mesh.userData.chave = "p" + i; G.add(mesh);
      const suaves = pontas.filter((pn) => pn.suave);
      if (!suaves.length) contorno(g, mesh, marc ? 0x0474f4 : 0x4b5563);
      else {
        // contorno sem as arestas da emenda (as que ficam inteiras na face cortada)
        const eg = new THREE.EdgesGeometry(g), ep = eg.attributes.position, nas = (x, z) => suaves.some((pn) => Math.abs(x - pn.sx(z)) < 1e-4);
        const fica = [];
        for (let k = 0; k < ep.count; k += 2) { if (nas(ep.getX(k), ep.getZ(k)) && nas(ep.getX(k + 1), ep.getZ(k + 1))) continue; fica.push(ep.getX(k), ep.getY(k), ep.getZ(k), ep.getX(k + 1), ep.getY(k + 1), ep.getZ(k + 1)); }
        const fg = new THREE.BufferGeometry(); fg.setAttribute("position", new THREE.Float32BufferAttribute(fica, 3));
        const e = new THREE.LineSegments(fg, new THREE.LineBasicMaterial({ color: marc ? 0x0474f4 : 0x4b5563 })); e.position.copy(mesh.position); e.rotation.copy(mesh.rotation); G.add(e);
      }
      // folha / vidro dentro do vão (fechado), clicável
      for (const o of vis) {
        const t = tpEsq(o.tipo); if (t.cat === "V") continue;
        const z0 = o.peit || 0, z1 = topoDe(o); if (z1 <= z0 + 1e-3) continue;
        if (t.cat === "G") {
          // portão: quadro + barras verticais (perfil e vão do portão), ou folha fechada; cor pelo material
          const mo = marcadas.has("o" + o.id), corM = (TP_PORTAO_MATERIAIS.find((m) => m.id === (o.mat || "aco")) || TP_PORTAO_MATERIAIS[0]).cor;
          const matP = new THREE.MeshLambertMaterial({ color: mo ? 0x8dbbff : corM }), pp = tpPortaoParams(o);
          const peca = (dx, zc, gx, gy, gz, borda) => {
            const g = new THREE.BoxGeometry(gx, gy, gz), m = new THREE.Mesh(g, matP);
            m.position.set(w.a.x + ux * (o.x + dx) - cx, zc, w.a.y + uy * (o.x + dx) - cz); m.rotation.y = rot; m.userData.chave = "o" + o.id; G.add(m);
            if (borda) contorno(g, m, mo ? 0x0474f4 : 0x111827);
          };
          const H = z1 - z0, Lg = Math.max(0.1, o.larg - 0.01), q = 0.05, zm = (z0 + z1) / 2, nF = o.tipo !== "portao_basculante" ? Math.max(1, tpFolhas(o)) : 1;
          if ((o.modelo || "barras") === "fechado") {
            for (let f2 = 0; f2 < nF; f2++) peca(-Lg / 2 + (f2 + 0.5) * Lg / nF, zm, Lg / nF - (nF > 1 ? 0.01 : 0), H, 0.04, true);
          } else {
            peca(0, z0 + q / 2, Lg, q, q, true); peca(0, z1 - q / 2, Lg, q, q, true);
            for (let f2 = 0; f2 <= nF; f2++) peca(-Lg / 2 + q / 2 + (Lg - q) * f2 / nF, zm, q, H, q, true);
            const pb = pp.perfil / 1000, passo = pb + pp.vaoBarras / 100, nb = Math.max(2, Math.round((Lg - 2 * q) / passo));
            for (let k = 1; k < nb; k++) peca(-Lg / 2 + q + (Lg - 2 * q) * k / nb, zm, pb, H - 2 * q, pb, false);
          }
          continue;
        }
        const mo = marcadas.has("o" + o.id), madeira = (o.mat || t.mat) === "madeira";
        const gg = new THREE.BoxGeometry(o.larg, z1 - z0, madeira ? 0.04 : 0.02);
        const mt = new THREE.MeshLambertMaterial({ color: mo ? 0x8dbbff : (madeira ? 0xa47148 : 0x9cc9f0), transparent: !madeira && !mo, opacity: !madeira && !mo ? 0.5 : 1 });
        const m2 = new THREE.Mesh(gg, mt);
        m2.position.set(w.a.x + ux * o.x - cx, (z0 + z1) / 2, w.a.y + uy * o.x - cz); m2.rotation.y = rot;
        m2.userData.chave = "o" + o.id; G.add(m2);
        contorno(gg, m2, mo ? 0x0474f4 : (madeira ? 0x5b3a1e : 0x4b5563));
      }
    });
    if (filtro === "semTel" || filtro === "soTel") {
      const tel = new Set(G.children.slice(nTel0, nTel1));
      for (const o of [...G.children]) if (tel.has(o) === (filtro === "semTel")) G.remove(o);
    }
    // só a estrutura: das peças da arquitetura ficam as lajes (e o contorno delas)
    if (filtro === "soEst") {
      let manter = false;
      for (const o of [...G.children]) { const k = o.userData && o.userData.chave; if (k) manter = k[0] === "a" && !!areas[+k.slice(1)] && areas[+k.slice(1)].tipo === "laje"; if (!manter) G.remove(o); }
    }
    // estrutura (estrutural.jsx): pilares do piso ao topo das paredes, vigas
    // com o topo no topo da parede, baldrames com o topo no piso
    if (estP) {
      const Hp = paredes.length ? Math.max(...paredes.map((w) => w.h || 0)) : altM;
      // cada peça é selecionável: chave "e" + nome (eP1, eV3, eVB2)
      const matE = new THREE.MeshLambertMaterial({ color: 0xc4c9d0 }), matEs = new THREE.MeshLambertMaterial({ color: 0x8dbbff });
      // madeiramento do telhado (peças em 3D, na posição delas)
      { const pavDe = (estPorPav._ids || []).find((id) => estPorPav[id] === estP), matM = new THREE.MeshLambertMaterial({ color: 0xb7895a }), matA = new THREE.MeshLambertMaterial({ color: 0x8f9aa6 }), up = new THREE.Vector3(0, 1, 0);
        for (const m of Object.values(estMadeira)) {
          if (m.pav !== pavDe) continue;
          for (const pc of m.pecas) {
            const A = new THREE.Vector3(pc.a.x - cx, pc.a.z, pc.a.y - cz), B = new THREE.Vector3(pc.b.x - cx, pc.b.z, pc.b.y - cz), L = A.distanceTo(B); if (L < 0.02) continue;
            const ex = B.clone().sub(A).normalize(), ref = Math.abs(ex.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : up, ez = new THREE.Vector3().crossVectors(ex, ref).normalize(), ey = new THREE.Vector3().crossVectors(ez, ex).normalize();
            const g = new THREE.BoxGeometry(L, pc.tipo === "pontalete" ? pc.sec.b : pc.sec.h, pc.tipo === "pontalete" ? pc.sec.h : pc.sec.b), mm = new THREE.Mesh(g, pc.sec.aco ? matA : matM);
            mm.matrixAutoUpdate = false; mm.matrix.makeBasis(ex, ey, ez); mm.matrix.setPosition(A.clone().add(B).multiplyScalar(0.5)); G.add(mm);
          }
        }
      }
      for (const pl of estP.pilares) {
        if (pl.broca) continue;
        // contínuo: do fundo do baldrame (1º pavimento) até o piso de cima
        const z0 = pl.base != null ? pl.base : 0, z1 = pl.topo != null ? pl.topo : Hp;
        const mk = marcadas.has("e" + pl.id), g = new THREE.BoxGeometry(pl.h, z1 - z0, pl.b), m = new THREE.Mesh(g, mk ? matEs : matE);
        m.position.set(pl.x - cx, (z0 + z1) / 2, pl.y - cz); m.rotation.y = -(pl.ang || 0); m.userData.est = pl.id; m.userData.chave = "e" + pl.id; G.add(m); contorno(g, m, mk ? 0x0474f4 : 0x4b5563);
      }
      for (const v of estP.vigas) {
        const L = Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y); if (L < 0.05) continue;
        const mk = marcadas.has("e" + v.id), g = new THREE.BoxGeometry(L, v.h, v.b_), m = new THREE.Mesh(g, mk ? matEs : matE);
        m.position.set((v.a.x + v.b.x) / 2 - cx, v.baldrame ? -v.h / 2 : (v.topo || Hp) - v.h / 2, (v.a.y + v.b.y) / 2 - cz);
        m.rotation.y = -Math.atan2(v.b.y - v.a.y, v.b.x - v.a.x); m.userData.est = v.id; m.userData.chave = "e" + v.id; G.add(m); contorno(g, m, mk ? 0x0474f4 : 0x4b5563);
      }
      // fundação (pavimento mais baixo): bloco ou sapata com o topo no fundo do
      // baldrame e as estacas (brocas) descendo dele; clicar seleciona o pilar
      if (estDescida && estP === estPorPav[(estPorPav._ids || [])[0]]) {
        const matF = new THREE.MeshLambertMaterial({ color: 0xa8a29e }), matFs = new THREE.MeshLambertMaterial({ color: 0x8dbbff });
        for (const f of estDescida.fundacao || []) {
          const pl = estP.pilares.find((x) => x.id === f.id), bl = f.bloco || f.sapata; if (!pl || !bl) continue;
          const mk = marcadas.has("eBL:" + f.id), z0 = pl.base != null ? pl.base : 0, ang = f.ang != null ? f.ang : (pl.ang || 0), c = Math.cos(ang), sn = Math.sin(ang), fc = f.centro || pl;
          if (bl.h > 0) { const gb = new THREE.BoxGeometry(bl.L, bl.h, bl.B), mb = new THREE.Mesh(gb, mk ? matFs : matF);
          mb.position.set(fc.x - cx, z0 - bl.h / 2, fc.y - cz); mb.rotation.y = -ang; mb.userData.est = pl.id; mb.userData.chave = "eBL:" + f.id; G.add(mb); contorno(gb, mb, mk ? 0x0474f4 : 0x57534e); }
          (f.estacas || []).forEach((e, ie) => {
            const mkE = marcadas.has("eES:" + f.id + ":" + ie), ge = new THREE.CylinderGeometry(f.D / 2, f.D / 2, f.L, 16), me = new THREE.Mesh(ge, mkE ? matFs : matF);
            me.position.set(fc.x + e.x * c - e.y * sn - cx, z0 - bl.h - f.L / 2 + 0.05, fc.y + e.x * sn + e.y * c - cz); me.userData.est = pl.id; me.userData.chave = "eES:" + f.id + ":" + ie; G.add(me);
          });
        }
      }
    }
    };
    const vis = exp ? "todos" : vis3d;
    for (const p of pavsOrd) {
      if (vis === "so" && p.id !== pavAtivo) continue;
      if (vis === "ate" && p.nivel > pavAt.nivel + 1e-6) continue;
      if (vis === "cob" && !(dadosDe(p.id).areas || []).some((a) => a.tipo === "telhado")) continue;
      const G = new THREE.Group(); G.position.y = p.nivel || 0; G.userData.pav = p.id; T.group.add(G);
      const ativo = p.id === pavAtivo, d = ativo ? dadosDe(p.id) : visDe(dadosDe(p.id));
      if (ativo) T.grupoAtivo = G;
      const estP = estrutura.ativa && estrutura.mostrar !== false && estNaFase ? estPorPav[p.id] : null;
      camada(d.paredes || [], d.areas || [], G, ativo || exp ? marcadas0 : new Set(selOutros[p.id] || []), ativo ? analise : tpAnaliseAreas(d.areas || [], d.paredes || []),
        estP && estrutura.so3d && !exp ? "soEst" : vis === "so" ? "semTel" : vis === "cob" ? "soTel" : null, estP);
      if (modoQtd && !exp) pintarQtd(THREE, G, tpClassificarQtd(d.paredes || [], d.areas || [], { reforma: ehReforma }).cls, qtdOcultas);
    }
    if (exp) return;
    T.camera.aspect = c.width / c.height; T.camera.updateProjectionMatrix();
    const alvo = T.alvo || { x: 0, y: 1, z: 0 };
    T.camera.position.set(alvo.x + T.dist * Math.sin(T.phi) * Math.cos(T.theta), alvo.y + T.dist * Math.cos(T.phi), alvo.z + T.dist * Math.sin(T.phi) * Math.sin(T.theta));
    T.camera.lookAt(alvo.x, alvo.y, alvo.z);
    T.renderer.render(T.scene, T.camera);
  };
  // ---- Corte (AA, BB…): desenho em elevação ao longo da linha de corte ----
  // Paredes cortadas em preto (com portas/janelas abertas), paredes vistas
  // atrás em contorno, lajes e pisos cortados, degraus, nomes dos ambientes,
  // níveis de cada pavimento e pé-direito. Ajusta sozinho à janela.
  const desenharCorte = () => {
    const c = corteRef.current; if (!c) return;
    const r0 = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const W = Math.round(r0.width * dpr), Hc = Math.round(r0.height * dpr); if (!W || !Hc) return;
    if (c.width !== W || c.height !== Hc) { c.width = W; c.height = Hc; }
    const ctx = c.getContext("2d"); ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, Hc);
    const ct = cortes.find((x) => x.id === verCorte) || cortes[0];
    if (!ct) { ctx.fillStyle = "#6b7280"; ctx.font = `${13 * dpr}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.fillText("Use a ferramenta Corte na planta (clique o início e o fim da linha).", W / 2, Hc / 2); ctx.textAlign = "start"; return; }
    // n = para onde se olha; o eixo horizontal do desenho é a direita de quem
    // olha (senão o corte sai espelhado em relação à planta)
    const Lc = Math.hypot(ct.b.x - ct.a.x, ct.b.y - ct.a.y) || 1, ul = { x: (ct.b.x - ct.a.x) / Lc, y: (ct.b.y - ct.a.y) / Lc };
    const n = { x: -ul.y * (ct.lado || 1), y: ul.x * (ct.lado || 1) }, u = { x: -n.y, y: n.x }, prof = ct.prof || 15;
    const a0 = (ct.b.x - ct.a.x) * u.x + (ct.b.y - ct.a.y) * u.y >= 0 ? ct.a : ct.b;
    const S = (p) => (p.x - a0.x) * u.x + (p.y - a0.y) * u.y, D = (p) => (p.x - a0.x) * n.x + (p.y - a0.y) * n.y;
    const pavs = pavsOrd.map((p) => ({ ...p, ...dadosDe(p.id) }));
    // limites do desenho
    // telhados cortados pela linha: em cada água o corte é um segmento reto
    const cortesTel = [];
    for (const p of pavs) for (const [ia, a] of (p.areas || []).entries()) {
      if (a.tipo !== "telhado" || !a.pts || a.pts.length < 3) continue;
      let g; try { g = tpTelhadoGeo({ ...a, cota: tpApoioTelhado(a, p.paredes, p.areas, altM) }); } catch (err) { continue; }
      for (const f of g.facetas || []) for (const [x0, x1] of tpIntervalosLinha(f.pts, a0, u, n)) {
        const P = (sv) => ({ x: a0.x + u.x * sv, y: a0.y + u.y * sv });
        cortesTel.push({ sa: x0, sb: x1, za: p.nivel + g.z(P(x0)), zb: p.nivel + g.z(P(x1)), al: { pav: p.id, key: "a" + ia } });
      }
    }
    let zMax = 3; for (const p of pavs) { zMax = Math.max(zMax, p.nivel + Math.max(0, ...(p.paredes || []).map((w) => w.h || 0)) + 0.3); }
    for (const t of cortesTel) zMax = Math.max(zMax, t.za + 0.3, t.zb + 0.3);
    // estrutura no corte (opção do painel Estrutura): pilares, vigas, baldrames,
    // blocos/sapatas e o começo das estacas (com quebra)
    const estC = estrutura.ativa && estrutura.noCorte && estNaFase && estPorPav._calc ? estPorPav : null;
    const fundC = estC && estDescida ? estDescida.fundacao || [] : [];
    const zFund = fundC.length ? -Math.max(...fundC.map((f) => (f.bloco || f.sapata || { h: 0 }).h)) - 0.30 - (fundC.some((f) => f.estacas) ? 1.2 : 0.2) : 0;
    // zFund: até onde as estacas são desenhadas (com quebra); embaixo, espaço para o título
    const s0 = -2.4, s1 = Lc + 2.2, z0 = fundC.length ? Math.min(-1.1, zFund - 1.0) : -1.1, z1 = zMax + 0.6, mg = 36 * dpr;
    // encaixe na janela × zoom/arraste do usuário (corteVista: tela = encaixe·z + d)
    const k0 = Math.min((W - 2 * mg) / (s1 - s0), (Hc - 2 * mg) / (z1 - z0));
    const vz = corteVista.current.ct === ct.id ? corteVista.current : { z: 1, dx: 0, dy: 0 };
    const k = k0 * vz.z, ox = ((W - (s1 - s0) * k0) / 2 - s0 * k0) * vz.z + vz.dx * dpr, oy = (Hc - (Hc - (z1 - z0) * k0) / 2 + z0 * k0) * vz.z + vz.dy * dpr;
    const X = (sv) => ox + sv * k, Y = (zv) => oy - zv * k;
    // alvos de clique: cada peça desenhada guarda o retângulo (px do canvas),
    // o pavimento e a chave de seleção ("p3", "a5", "o<id>"); selecionada sai em azul
    const alvos = []; corteAlvos.current = alvos;
    const marcC = (al) => !!al && (al.pav === pavAtivo ? sel.includes(al.key) : (selOutros[al.pav] || []).includes(al.key));
    const ret = (sa, sb, za, zb, fill, stroke, lw, al) => { const x = X(Math.min(sa, sb)), y = Y(Math.max(za, zb)), w = Math.abs(sb - sa) * k, h = Math.abs(zb - za) * k;
      if (al) { alvos.push({ ...al, x0: x, y0: y, x1: x + w, y1: y + h }); if (marcC(al)) { fill = fill ? "#8dbbff" : fill; stroke = TP_AZUL; lw = Math.max(lw || 1, 1.6); } }
      if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = (lw || 1) * dpr; ctx.strokeRect(x, y, w, h); } };
    // terreno
    ctx.fillStyle = "#eef2ea"; ctx.fillRect(X(s0), Y(0), (s1 - s0) * k, 0.45 * k);
    ctx.strokeStyle = "#111827"; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.moveTo(X(s0), Y(0)); ctx.lineTo(X(s1), Y(0)); ctx.stroke();
    const dentroS = (sv) => sv >= -0.05 && sv <= Lc + 0.05;
    // 1) o que está atrás (vista): paredes e esquadrias em contorno, do mais longe ao mais perto
    const vistas = [];
    for (const p of pavs) for (const w of (p.paredes || [])) {
      const da = D(w.a), db = D(w.b); if (da <= 0.02 && db <= 0.02) continue; if (Math.min(da, db) > prof) continue;
      if ((da > 0.02) !== (db > 0.02)) continue; // cortada: vai depois
      const sa = S(w.a), sb = S(w.b); if (Math.max(sa, sb) < s0 || Math.min(sa, sb) > s1) continue;
      vistas.push({ p, w, iw: p.paredes.indexOf(w), d: (da + db) / 2, sa, sb });
    }
    // degraus vistos além da linha (não cortados): a face de cada degrau
    for (const p of pavs) for (const [ie, e] of (p.areas || []).entries()) {
      if (e.tipo !== "escada") continue;
      const g = tpEscadaGeo(e);
      for (const dg of [...g.degraus, ...g.patamares]) {
        const ds = dg.pts.map(D); if (Math.min(...ds) <= 0.01 || Math.min(...ds) > prof) continue;
        const ss = dg.pts.map(S); vistas.push({ p, deg: dg, ie, esp: g.esp, d: Math.min(...ds), sa: Math.min(...ss), sb: Math.max(...ss) });
      }
    }
    vistas.sort((x, y) => y.d - x.d);
    for (const { p, w, iw, deg, ie, esp, sa, sb } of vistas) {
      if (deg) { ret(Math.max(s0, sa), Math.min(s1, sb), p.nivel, p.nivel + deg.z, "#f3f1ed", "#9ca3af", 1, { pav: p.id, key: "a" + ie }); continue; }
      const h2 = (w.t || 0.14) / 2, Lw = tpLen(w) || 1, ux = (w.b.x - w.a.x) / Lw, uy = (w.b.y - w.a.y) / Lw;
      const cs = [[h2, 0], [-h2, 0]].flatMap(([o]) => [w.a, w.b].map((q, kk) => S({ x: q.x - uy * o + (kk ? ux : -ux) * h2, y: q.y + ux * o + (kk ? uy : -uy) * h2 })));
      const smin = Math.max(s0, Math.min(...cs)), smax = Math.min(s1, Math.max(...cs));
      ret(smin, smax, p.nivel, p.nivel + (w.h || 0), "#ffffff", "#9ca3af", 1, { pav: p.id, key: "p" + iw });
      for (const o of tpAbsVisiveis(w)) {
        const e0 = S({ x: w.a.x + ux * (o.x - o.larg / 2), y: w.a.y + uy * (o.x - o.larg / 2) }), e1 = S({ x: w.a.x + ux * (o.x + o.larg / 2), y: w.a.y + uy * (o.x + o.larg / 2) });
        if (Math.abs(e1 - e0) < 0.05) continue;
        const porta = String(o.tipo).startsWith("porta") || o.tipo === "vao";
        ret(e0, e1, p.nivel + (o.peit || 0), p.nivel + (o.peit || 0) + o.alt, porta ? "#ffffff" : "#e6f0fb", "#9ca3af", 1, { pav: p.id, key: "o" + o.id });
      }
    }
    // estrutura: peças além da linha (vistas, em contorno) e peças cortadas (hachura de concreto)
    const pecasEst = [], telVista = [];
    if (estC) {
      const id0 = (estC._ids || [])[0];
      for (const p of pavs) {
        const e = estC[p.id]; if (!e) continue;
        for (const pl of (e.pilares || []).filter((x) => !x.broca)) pecasEst.push({ pts: esCantosPilar(pl), za: p.nivel + (pl.base || 0), zb: p.nivel + (pl.topo != null ? pl.topo : 2.8), al: { pav: p.id, key: "e" + pl.id } });
        for (const v of e.vigas || []) {
          const L = Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y); if (L < 0.05) continue;
          const nx = -(v.b.y - v.a.y) / L * v.b_ / 2, ny = (v.b.x - v.a.x) / L * v.b_ / 2, topo = v.baldrame ? 0 : (v.topo || 2.8);
          pecasEst.push({ pts: [{ x: v.a.x + nx, y: v.a.y + ny }, { x: v.b.x + nx, y: v.b.y + ny }, { x: v.b.x - nx, y: v.b.y - ny }, { x: v.a.x - nx, y: v.a.y - ny }], za: p.nivel + topo - v.h, zb: p.nivel + topo, al: { pav: p.id, key: "e" + v.id }, viga: true });
        }
        // estrutura do telhado: peça inclinada vai em pedaços de 30 cm (o corte pega só o trecho cortado)
        for (const [mk, m] of Object.entries(estMadeira)) {
          if (m.pav !== p.id) continue;
          m.pecas.forEach((pc, i) => {
            if (pc.tipo === "corrente") return;
            const dx = pc.b.x - pc.a.x, dy = pc.b.y - pc.a.y, Lp = Math.hypot(dx, dy), al = { pav: p.id, key: "eM:" + mk + "|" + i };
            if (Lp < 0.02) { const r = Math.max(pc.sec.b, pc.sec.h) / 2, q = pc.a; pecasEst.push({ pts: [{ x: q.x - r, y: q.y - r }, { x: q.x + r, y: q.y - r }, { x: q.x + r, y: q.y + r }, { x: q.x - r, y: q.y + r }], za: p.nivel + Math.min(pc.a.z, pc.b.z), zb: p.nivel + Math.max(pc.a.z, pc.b.z), al, tel: pc.sec.aco ? "aco" : "madeira" }); return; }
            telVista.push({ a: { x: pc.a.x, y: pc.a.y, z: p.nivel + pc.a.z }, b: { x: pc.b.x, y: pc.b.y, z: p.nivel + pc.b.z }, h: pc.sec.h, al, n0: pecasEst.length });
            const nx = -dy / Lp * pc.sec.b / 2, ny = dx / Lp * pc.sec.b / 2, inclinada = Math.abs(pc.b.z - pc.a.z) > 0.02, nP = inclinada ? Math.max(1, Math.ceil(Lp / 0.3)) : 1;
            for (let k = 0; k < nP; k++) {
              const f0 = k / nP, f1 = (k + 1) / nP, A = { x: pc.a.x + dx * f0, y: pc.a.y + dy * f0 }, B = { x: pc.a.x + dx * f1, y: pc.a.y + dy * f1 }, z0 = pc.a.z + (pc.b.z - pc.a.z) * f0, z1 = pc.a.z + (pc.b.z - pc.a.z) * f1;
              pecasEst.push({ pts: [{ x: A.x + nx, y: A.y + ny }, { x: B.x + nx, y: B.y + ny }, { x: B.x - nx, y: B.y - ny }, { x: A.x - nx, y: A.y - ny }], za: p.nivel + Math.min(z0, z1) - pc.sec.h / 2, zb: p.nivel + Math.max(z0, z1) + pc.sec.h / 2, al, tel: pc.sec.aco ? "aco" : "madeira" });
            }
            telVista[telVista.length - 1].n1 = pecasEst.length;
          });
        }
        if (p.id === id0) for (const f of fundC) {
          const pl = (e.pilares || []).find((x) => x.id === f.id), bl = f.bloco || f.sapata; if (!pl || !bl) continue;
          const fa = f.ang != null ? f.ang : (pl.ang || 0), fc = f.centro || pl, c0 = Math.cos(fa), s0_ = Math.sin(fa), loc = (uu, vv) => ({ x: fc.x + uu * c0 - vv * s0_, y: fc.y + uu * s0_ + vv * c0 });
          const zt = p.nivel + (pl.base || 0);
          if (bl.h > 0) pecasEst.push({ pts: [loc(-bl.L / 2, -bl.B / 2), loc(bl.L / 2, -bl.B / 2), loc(bl.L / 2, bl.B / 2), loc(-bl.L / 2, bl.B / 2)], za: zt - bl.h, zb: zt, al: { pav: p.id, key: "eBL:" + f.id } });
          for (const [iec, ec] of (f.estacas || []).entries()) {
            const q = loc(ec.x, ec.y), r = f.D / 2;
            pecasEst.push({ pts: [{ x: q.x - r, y: q.y - r }, { x: q.x + r, y: q.y - r }, { x: q.x + r, y: q.y + r }, { x: q.x - r, y: q.y + r }], za: Math.max(zFund, zt - bl.h - f.L), zb: zt - bl.h, al: { pav: p.id, key: "eES:" + f.id + ":" + iec }, estaca: f, quebra: zt - bl.h - f.L < zFund });
          }
        }
      }
      // vistas: atrás da linha, até a profundidade do corte, do mais longe ao mais perto
      // estrutura do telhado vista (atrás do corte): a peça inteira, inclinada como é
      for (const tv of telVista) {
        const pedacos = pecasEst.slice(tv.n0, tv.n1); if (pedacos.some((pc) => tpIntervalosLinha(pc.pts, a0, u, n).length)) continue;
        const d = Math.min(D(tv.a), D(tv.b)); if (!(d > 0 && d <= prof)) continue;
        const sa = S(tv.a), sb = S(tv.b), h2 = tv.h / 2;
        if (Math.max(sa, sb) < s0 || Math.min(sa, sb) > s1) continue;
        ctx.strokeStyle = "#a16207"; ctx.lineWidth = 0.8 * dpr; ctx.beginPath();
        if (Math.abs(sb - sa) < 0.03) { const s = (sa + sb) / 2, w = Math.max(0.03, h2); ctx.rect(X(s - w), Y(Math.max(tv.a.z, tv.b.z)), X(s + w) - X(s - w), Y(Math.min(tv.a.z, tv.b.z)) - Y(Math.max(tv.a.z, tv.b.z))); }
        else { ctx.moveTo(X(sa), Y(tv.a.z + h2)); ctx.lineTo(X(sb), Y(tv.b.z + h2)); ctx.lineTo(X(sb), Y(tv.b.z - h2)); ctx.lineTo(X(sa), Y(tv.a.z - h2)); ctx.closePath(); }
        ctx.stroke();
      }
      const vistasE = pecasEst.filter((pc) => !pc.tel && !tpIntervalosLinha(pc.pts, a0, u, n).length).map((pc) => ({ pc, d: Math.min(...pc.pts.map(D)) })).filter((x) => x.d > 0 && x.d <= prof).sort((x, y) => y.d - x.d);
      for (const { pc } of vistasE) {
        const ss = pc.pts.map(S), sa = Math.max(s0, Math.min(...ss)), sb = Math.min(s1, Math.max(...ss)); if (sb <= sa) continue;
        ctx.setLineDash(pc.za < 0 ? [4 * dpr, 3 * dpr] : []); ret(sa, sb, pc.za, pc.zb, null, "#64748b", 1, pc.al); ctx.setLineDash([]);
      }
    }
    // 2) lajes e pisos cortados
    for (const p of pavs) for (const [ia, a] of (p.areas || []).entries()) {
      if (!a.pts || a.pts.length < 3) continue;
      if (a.tipo === "laje" || a.tipo === "contrapiso") {
        // laje com a abertura da escada descontada
        const furos = a.tipo === "laje" ? (p.areas || []).filter((e) => e.tipo === "escada").map((e) => tpEscadaGeo(e).contorno).filter((ce) => tpDentroPoli(tpCentro(ce), a.pts)) : [];
        for (const [ia, ib] of tpIntervalosLinha(a.pts, a0, u, n)) {
          let partes = [[ia, ib]];
          for (const f of furos) for (const [fa, fb] of tpIntervalosLinha(f, a0, u, n)) partes = partes.flatMap(([x0, x1]) => (fb <= x0 || fa >= x1 ? [[x0, x1]] : [[x0, Math.max(x0, fa)], [Math.min(x1, fb), x1]].filter(([m0, m1]) => m1 - m0 > 1e-3)));
          const zb = p.nivel + (a.cota || 0), ze = zb + Math.max(0.03, a.esp || TP_AREA_TIPOS[a.tipo].esp || 0.05);
          for (const [x0, x1] of partes) ret(x0, x1, zb, ze, a.tipo === "laje" ? "#3f3f3f" : "#bdbdbd", "#111827", 1, { pav: p.id, key: "a" + ia });
        }
      }
    }
    // 3) escadas cortadas: cada degrau atravessado vira um bloco até a altura dele
    for (const p of pavs) for (const [ie, e] of (p.areas || []).entries()) {
      if (e.tipo !== "escada") continue;
      const g = tpEscadaGeo(e);
      for (const d of [...g.degraus, ...g.patamares]) for (const [x0, x1] of tpIntervalosLinha(d.pts, a0, u, n)) ret(x0, x1, p.nivel, p.nivel + d.z, "#cfcac2", "#4b5563", 1, { pav: p.id, key: "a" + ie });
    }
    // 4) paredes cortadas (preto), com portas/janelas abertas
    const cotasEsq = [];
    for (const p of pavs) for (const [iw, w] of (p.paredes || []).entries()) {
      const da = D(w.a), db = D(w.b); if ((da > 0) === (db > 0)) continue;
      const alP = { pav: p.id, key: "p" + iw };
      const t = da / (da - db), q = { x: w.a.x + (w.b.x - w.a.x) * t, y: w.a.y + (w.b.y - w.a.y) * t }, sv = S(q); if (!dentroS(sv)) continue;
      const Lw = tpLen(w) || 1, ux = (w.b.x - w.a.x) / Lw, uy = (w.b.y - w.a.y) / Lw, sn = Math.abs(ux * u.y - uy * u.x) || 0.05;
      const larg = Math.min(1.2, (w.t || 0.14) / sn), xa = sv - larg / 2, xb = sv + larg / 2, zb = p.nivel, zt = zb + (w.h || 0);
      const pos = t * Lw, o = tpAbsVisiveis(w).find((oo) => Math.abs(pos - oo.x) <= oo.larg / 2);
      if (!o) { ret(xa, xb, zb, zt, "#3f3f3f", "#111827", 1.4, alP); continue; }
      const zp = zb + (o.peit || 0), zv = Math.min(zt, zp + o.alt);
      if (zp > zb + 1e-3) ret(xa, xb, zb, zp, "#3f3f3f", "#111827", 1.4, alP);
      if (zt > zv + 1e-3) ret(xa, xb, zv, zt, "#3f3f3f", "#111827", 1.4, alP);
      { const alO = { pav: p.id, key: "o" + o.id }; if (marcC(alO)) ret(xa, xb, zp, zv, "rgba(4,116,244,0.15)", TP_AZUL, 1.4, alO); else alvos.push({ ...alO, x0: X(xa), y0: Y(zv), x1: X(xb), y1: Y(zp) }); }
      const porta = String(o.tipo).startsWith("porta") || o.tipo === "vao";
      const sCota = sv > Lc / 2 ? xb + 0.3 : xa - 0.3; // pelo lado de fora da casa
      cotasEsq.push({ s: sCota, zb, zp: porta ? zb : zp, zv, dir: sv > Lc / 2 });
      ctx.strokeStyle = "#111827"; ctx.lineWidth = 1 * dpr;
      if (!porta) { ctx.beginPath(); for (const f of [0.4, 0.6]) { ctx.moveTo(X(xa + larg * f), Y(zp)); ctx.lineTo(X(xa + larg * f), Y(zv)); } ctx.stroke(); }
    }
    // 4a) estrutura cortada: concreto com hachura; estaca com quebra e legenda
    if (estC) {
      const hach = (sa, sb, za, zb) => {
        const x0 = X(sa), x1 = X(sb), y0 = Y(zb), y1 = Y(za); ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
        ctx.strokeStyle = "rgba(55,65,81,0.55)"; ctx.lineWidth = 0.8 * dpr; ctx.beginPath(); const p6 = 6 * dpr;
        for (let t = x0 - (y1 - y0); t < x1; t += p6) { ctx.moveTo(t, y1); ctx.lineTo(t + (y1 - y0), y0); } ctx.stroke(); ctx.restore();
      };
      const legendas = [];
      for (const pc of pecasEst) for (const [sa, sb] of tpIntervalosLinha(pc.pts, a0, u, n)) {
        if (sb < s0 || sa > s1) continue;
        if (pc.tel) { ret(sa, sb, pc.za, pc.zb, pc.tel === "aco" ? "#9ca3af" : "#d9b382", pc.tel === "aco" ? "#374151" : "#7c4a1e", 1, pc.al); continue; } // madeira/aço do telhado: sem hachura de concreto
        ret(sa, sb, pc.za, pc.zb, "#d6dae0", "#374151", 1.2, pc.al); hach(sa, sb, pc.za, pc.zb);
        if (pc.quebra) { // zigue-zague de quebra no pé da estaca
          const xm = X((sa + sb) / 2), w2 = Math.max(6 * dpr, (sb - sa) * k * 0.7), y = Y(pc.za);
          ctx.fillStyle = "#ffffff"; ctx.fillRect(xm - w2, y - 1 * dpr, 2 * w2, 4 * dpr); ctx.strokeStyle = "#374151"; ctx.lineWidth = 1 * dpr;
          ctx.beginPath(); ctx.moveTo(xm - w2, y); ctx.lineTo(xm - w2 / 3, y - 4 * dpr); ctx.lineTo(xm + w2 / 3, y + 4 * dpr); ctx.lineTo(xm + w2, y); ctx.stroke();
        }
        if (pc.estaca && !legendas.some((l) => Math.abs(l.s - sb) < 0.6)) legendas.push({ s: sb, z: pc.za, t: `Ø${Math.round(pc.estaca.D * 100)} × ${tpFmt(pc.estaca.L, 1)} m` });
      }
      ctx.font = `500 ${10 * dpr}px system-ui, sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      for (const l of legendas) { const x = X(l.s) + 4 * dpr, y = Y(l.z) - 8 * dpr; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(255,255,255,0.95)"; ctx.lineWidth = 3 * dpr; ctx.strokeText(l.t, x, y); ctx.fillStyle = "#374151"; ctx.fillText(l.t, x, y); }
      ctx.textBaseline = "alphabetic";
    }
    // 4b) telhado cortado (telha + estrutura numa faixa só)
    for (const t of cortesTel) {
      const e = 0.07, mt = marcC(t.al);
      alvos.push({ ...t.al, x0: X(Math.min(t.sa, t.sb)), x1: X(Math.max(t.sa, t.sb)), y0: Y(Math.max(t.za, t.zb)) - 4 * dpr, y1: Y(Math.min(t.za, t.zb) - e) + 4 * dpr, tel: t, X, Y });
      ctx.fillStyle = mt ? "#5b8fd6" : "#7c3f22"; ctx.strokeStyle = mt ? TP_AZUL : "#3b1d0e"; ctx.lineWidth = 1 * dpr;
      ctx.beginPath(); ctx.moveTo(X(t.sa), Y(t.za)); ctx.lineTo(X(t.sb), Y(t.zb)); ctx.lineTo(X(t.sb), Y(t.zb - e)); ctx.lineTo(X(t.sa), Y(t.za - e)); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // cotas verticais: linha com traço a 45° nas pontas e o número deitado
    const cotaV = (sv, za, zb, txt, cor, dir) => {
      if ((zb - za) * k < 12 * dpr) return;
      const x = X(sv), ya = Y(za), yb = Y(zb), tk = 4 * dpr;
      ctx.strokeStyle = cor || "#374151"; ctx.lineWidth = 1 * dpr; ctx.beginPath(); ctx.moveTo(x, ya + 3 * dpr); ctx.lineTo(x, yb - 3 * dpr);
      for (const y of [ya, yb]) { ctx.moveTo(x - tk, y + tk); ctx.lineTo(x + tk, y - tk); ctx.moveTo(x - 6 * dpr, y); ctx.lineTo(x + 6 * dpr, y); }
      ctx.stroke();
      ctx.save(); ctx.translate(x + (dir ? 5 : -5) * dpr, (ya + yb) / 2); ctx.rotate(-Math.PI / 2);
      ctx.font = `600 ${10 * dpr}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = dir ? "top" : "bottom";
      ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(255,255,255,0.95)"; ctx.lineWidth = 3 * dpr; ctx.strokeText(txt, 0, 0); ctx.fillStyle = cor || "#374151"; ctx.fillText(txt, 0, 0);
      ctx.restore();
    };
    // peitoril e altura das janelas cortadas (e a altura das portas)
    // (desenho pequeno, como no celular: só ficam as cotas gerais da direita)
    if (k / dpr >= 28) for (const c of cotasEsq) { if (c.zp > c.zb + 0.01) cotaV(c.s, c.zb, c.zp, tpFmt(c.zp - c.zb), null, c.dir); cotaV(c.s, c.zp, c.zv, tpFmt(c.zv - c.zp), "#0369a1", c.dir); }
    // à direita: pé-direito e laje de cada pavimento, e a altura total
    { const sC = Lc + 0.7; let topo = 0;
      for (const p of pavs) {
        const pd = Math.max(0, ...(p.paredes || []).map((w) => w.h || 0)); if (pd <= 0) continue;
        cotaV(sC, p.nivel, p.nivel + pd, tpFmt(pd)); topo = Math.max(topo, p.nivel + pd);
        const lj = (p.areas || []).filter((a) => a.tipo === "laje" && a.pts && tpIntervalosLinha(a.pts, a0, u, n).length);
        if (lj.length) { const zl = p.nivel + Math.max(...lj.map((a) => a.cota || 0)), el = Math.max(...lj.map((a) => a.esp || 0.1)); if (Math.abs(zl - (p.nivel + pd)) > 0.02) cotaV(sC, p.nivel + pd, zl, tpFmt(zl - p.nivel - pd)); topo = Math.max(topo, zl + el); }
      }
      for (const t of cortesTel) topo = Math.max(topo, t.za, t.zb);
      if (topo > 0) cotaV(Lc + 1.6, 0, topo, tpFmt(topo), "#111827");
      // cumeeira (ponto mais alto do telhado no corte) como nível
      if (cortesTel.length) {
        const zt = Math.max(...cortesTel.flatMap((t) => [t.za, t.zb])), y = Y(zt), x = X(s0) + 6 * dpr;
        ctx.fillStyle = "#111827"; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 7 * dpr, y - 8 * dpr); ctx.lineTo(x - 7 * dpr, y - 8 * dpr); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#9ca3af"; ctx.lineWidth = 1 * dpr; ctx.setLineDash([4 * dpr, 3 * dpr]); ctx.beginPath(); ctx.moveTo(x + 10 * dpr, y); ctx.lineTo(X(s1), y); ctx.stroke(); ctx.setLineDash([]);
        ctx.font = `600 ${11 * dpr}px system-ui, sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillText(`+${tpFmt(zt)}  Cumeeira`, x + 10 * dpr, y - 9 * dpr);
      }
    }
    // 5) nomes dos ambientes e pé-direito
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const p of pavs) {
      const pd = Math.max(0, ...(p.paredes || []).map((w) => w.h || 0));
      for (const [ia, a] of (p.areas || []).entries()) {
        if (a.tipo !== "ambiente" || !a.pts || a.pts.length < 3) continue;
        for (const [x0, x1] of tpIntervalosLinha(a.pts, a0, u, n)) {
          if ((x1 - x0) * k < 40 * dpr) continue;
          const halo = (t, x, y) => { ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(255,255,255,0.92)"; ctx.lineWidth = 4 * dpr; ctx.strokeText(t, x, y); ctx.fillText(t, x, y); };
          ctx.font = `600 ${11 * dpr}px system-ui, sans-serif`; const alA = { pav: p.id, key: "a" + ia }; ctx.fillStyle = marcC(alA) ? TP_AZUL : "#b65b3d";
          const xn = X((x0 + x1) / 2), yn = Y(p.nivel + Math.max(0.6, pd / 2)), tn = a.nome || "Ambiente", wn = ctx.measureText(tn).width;
          halo(tn, xn, yn); alvos.push({ ...alA, x0: xn - wn / 2 - 4 * dpr, x1: xn + wn / 2 + 4 * dpr, y0: yn - 9 * dpr, y1: yn + 9 * dpr, nome: true });

        }
      }
    }
    // 6) níveis (à esquerda): triângulo + cota de cada pavimento
    ctx.textAlign = "left";
    for (const p of pavs) {
      const y = Y(p.nivel), x = X(s0) + 6 * dpr;
      ctx.fillStyle = "#111827"; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 7 * dpr, y - 8 * dpr); ctx.lineTo(x - 7 * dpr, y - 8 * dpr); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#111827"; ctx.lineWidth = 1 * dpr; ctx.setLineDash([4 * dpr, 3 * dpr]); ctx.beginPath(); ctx.moveTo(x + 10 * dpr, y); ctx.lineTo(X(s1), y); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = `600 ${11 * dpr}px system-ui, sans-serif`; ctx.fillText(`${p.nivel >= 0 ? "+" : ""}${tpFmt(p.nivel)}  ${p.nome}`, x + 10 * dpr, y - 9 * dpr);
    }
    ctx.textBaseline = "alphabetic";
    // cotas do usuário neste corte: pontos guardados no mundo (x, y na linha do
    // corte, z) — continuam certos se a linha for invertida
    {
      const P2 = (q) => ({ px: X(S(q)), py: Y(q.z) });
      // pontos de encaixe (px): bordas das peças desenhadas, níveis e chão
      const ex = [], ey = [Y(0), ...pavs.map((p) => Y(p.nivel))];
      for (const a of alvos) { ex.push(a.x0, a.x1); ey.push(a.y0, a.y1); }
      corteMapa.current = { dpr, k, ex, ey, paraMundo: (px, py) => { const sv = (px - ox) / k, zv = (oy - py) / k; return { x: a0.x + u.x * sv, y: a0.y + u.y * sv, z: zv }; }, paraTela: P2, ctId: ct.id };
      const cotaDes = (A, B, Pl, marc, previa) => {
        const a = P2(A), b = P2(B), pl = P2(Pl), hor = Math.abs(b.px - a.px) >= Math.abs(b.py - a.py);
        const val = hor ? Math.abs(S(B) - S(A)) : Math.abs(B.z - A.z); if (val < 0.005) return null;
        const cor = marc ? TP_AZUL : previa ? "#0369a1" : "#111827", tk = 4 * dpr;
        ctx.strokeStyle = cor; ctx.lineWidth = (marc ? 1.6 : 1) * dpr; ctx.beginPath();
        let L1, L2;
        if (hor) { L1 = { x: a.px, y: pl.py }; L2 = { x: b.px, y: pl.py }; ctx.moveTo(a.px, a.py); ctx.lineTo(a.px, pl.py + Math.sign(pl.py - a.py) * 4 * dpr); ctx.moveTo(b.px, b.py); ctx.lineTo(b.px, pl.py + Math.sign(pl.py - b.py) * 4 * dpr); }
        else { L1 = { x: pl.px, y: a.py }; L2 = { x: pl.px, y: b.py }; ctx.moveTo(a.px, a.py); ctx.lineTo(pl.px + Math.sign(pl.px - a.px) * 4 * dpr, a.py); ctx.moveTo(b.px, b.py); ctx.lineTo(pl.px + Math.sign(pl.px - b.px) * 4 * dpr, b.py); }
        ctx.moveTo(L1.x, L1.y); ctx.lineTo(L2.x, L2.y);
        for (const q of [L1, L2]) { ctx.moveTo(q.x - tk, q.y + tk); ctx.lineTo(q.x + tk, q.y - tk); }
        ctx.stroke();
        const txt = tpFmt(val), mx = (L1.x + L2.x) / 2, my = (L1.y + L2.y) / 2;
        ctx.save(); ctx.translate(mx, my); if (!hor) ctx.rotate(-Math.PI / 2);
        ctx.font = `600 ${10.5 * dpr}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
        ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(255,255,255,0.95)"; ctx.lineWidth = 3 * dpr; ctx.strokeText(txt, 0, -3 * dpr); ctx.fillStyle = cor; ctx.fillText(txt, 0, -3 * dpr);
        ctx.restore();
        return { x0: Math.min(L1.x, L2.x) - 5 * dpr, x1: Math.max(L1.x, L2.x) + 5 * dpr, y0: Math.min(L1.y, L2.y) - 14 * dpr, y1: Math.max(L1.y, L2.y) + 5 * dpr };
      };
      const hits = [];
      (ct.cotas || []).forEach((cq, i) => { const r = cotaDes(cq.a, cq.b, cq.p, cotaCSel === i, false); if (r) hits.push({ ...r, i }); });
      corteMapa.current.hits = hits;
      // ferramenta Cota: pontos já clicados e a prévia até o cursor
      if (cotaC && cotaC.ctId === ct.id) {
        const pts = cotaC.pts, h = cotaC.hover;
        ctx.fillStyle = "#0369a1"; for (const q of [...pts, ...(h ? [h] : [])]) { const t = P2(q); ctx.beginPath(); ctx.arc(t.px, t.py, 3.5 * dpr, 0, Math.PI * 2); ctx.fill(); }
        if (pts.length === 1 && h) { const a = P2(pts[0]), b = P2(h); ctx.strokeStyle = "#0369a1"; ctx.setLineDash([4 * dpr, 3 * dpr]); ctx.lineWidth = 1 * dpr; ctx.beginPath(); ctx.moveTo(a.px, a.py); ctx.lineTo(b.px, b.py); ctx.stroke(); ctx.setLineDash([]); }
        if (pts.length === 2) cotaDes(pts[0], pts[1], h || pts[1], false, true);
      }
    }
    // título
    ctx.font = `700 ${13 * dpr}px system-ui, sans-serif`; ctx.fillStyle = "#111827"; ctx.textAlign = "center";
    const yt = Math.min(Hc - 12 * dpr, Y(fundC.length ? zFund : -0.45) + 26 * dpr), tt = `CORTE ${tpNomeCorte(ct)}`, xt = X((0 + Lc) / 2);
    ctx.fillText(tt, xt, yt); const wt = ctx.measureText(tt).width; ctx.fillRect(xt - wt / 2, yt + 4 * dpr, wt, 1.5 * dpr);
    ctx.font = `500 ${10 * dpr}px system-ui, sans-serif`; ctx.fillStyle = "#6b7280"; ctx.fillText("sem escala", xt, yt + 18 * dpr); ctx.textAlign = "start";
  };
  const pegar3d = (e) => {
    const T = three.current, c = v3dRef.current; if (!T || !c) return null;
    const r = c.getBoundingClientRect();
    const ndc = new window.THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new window.THREE.Raycaster(); ray.setFromCamera(ndc, T.camera);
    // todos os pavimentos visíveis: o mais perto da câmera vence; o pavimento
    // de onde ele veio também volta (clicar em outro andar troca para ele)
    const hits = ray.intersectObjects(T.group.children, true).filter((h) => h.object.userData && h.object.userData.chave && h.object.visible);
    if (!hits.length) return null;
    let o = hits[0].object, pav = null; while (o && !pav) { pav = o.userData && o.userData.pav; o = o.parent; }
    pegouPav.current = pav || pavAtivo;
    return hits[0].object.userData.chave;
  };
  const pegouPav = useRef(null);
  // menu do botão direito só age no pavimento ativo
  const pegar3dAtivo = (e) => { const k = pegar3d(e); return k && pegouPav.current === pavAtivo ? k : null; };

  // canvases acompanham o tamanho do quadro
  const atual = useRef({});
  // ---- pranchas: a planta do pavimento ativo e o corte como imagem ----
  // Planta na escala da planta (1:50) a 150 dpi quando cabe na folha A3;
  // senão reduzida para caber. Sem grade e sem seleção.
  const plantaParaImagem = (W, H) => {
    const c = planRef.current; if (!c) return null;
    const antes = { w: c.width, h: c.height, v: vista.current };
    const b = limites(), mg = 1.2, pxM = 5905.5 / (escala || 50);
    const cabe = (b.x1 - b.x0 + 2 * mg) * pxM <= W && (b.y1 - b.y0 + 2 * mg) * pxM <= H;
    const s = cabe ? pxM : Math.min(W / (b.x1 - b.x0 + 2 * mg), H / (b.y1 - b.y0 + 2 * mg));
    exportando.current = true;
    try {
      c.width = W; c.height = H;
      vista.current = { s, ox: W / 2 - ((b.x0 + b.x1) / 2) * s, oy: H / 2 - ((b.y0 + b.y1) / 2) * s };
      desenharPlanta();
      return { url: c.toDataURL("image/png"), escala: cabe ? (escala || 50) : null };
    } finally {
      exportando.current = false;
      c.width = antes.w; c.height = antes.h; vista.current = antes.v;
      if (antes.w) desenharPlanta();
    }
  };
  const corteParaImagem = (Wc, Hc) => {
    const c = corteRef.current; if (!c) return null;
    const css = c.style.cssText, vv = corteVista.current;
    corteVista.current = { ct: null, z: 1, dx: 0, dy: 0 };
    try {
      c.style.cssText = `position:fixed;left:-20000px;top:0;width:${Wc}px;height:${Hc}px`;
      desenharCorte();
      return c.toDataURL("image/png");
    } finally { c.style.cssText = css; corteVista.current = vv; desenharCorte(); }
  };
  atual.current = { ajustar, desenharPlanta, desenhar3d, desenharCorte, limites, topoUtil, esquerdaUtil, irParaPav, plantaParaImagem, corteParaImagem };
  useEffect(() => {
    const ajustarCanvas = (canvas) => {
      if (!canvas) return false;
      const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
      if (!w || !h || (canvas.width === w && canvas.height === h)) return false;
      canvas.width = w; canvas.height = h; return true;
    };
    const ro = new ResizeObserver(() => {
      const c = planRef.current, antes = c ? { w: c.width, h: c.height } : null;
      // o desenho cabia inteiro antes (ex.: trocou Planta por Planta + Corte e o
      // quadro encolheu)? Se deixar de caber, reajusta; senão só recentraliza
      const cabe = (w, h) => { const v = vista.current; if (!v) return false; let b; try { b = atual.current.limites(); } catch (err) { return false; } return b.x0 * v.s + v.ox >= atual.current.esquerdaUtil() - 1 && b.x1 * v.s + v.ox <= w + 1 && b.y0 * v.s + v.oy >= atual.current.topoUtil() - 1 && b.y1 * v.s + v.oy <= h + 1; };
      const cabia = antes && antes.w ? cabe(antes.w, antes.h) : false;
      if (ajustarCanvas(planRef.current)) {
        if (!vista.current || !antes || !antes.w) atual.current.ajustar();
        else {
          const v = vista.current; vista.current = { ...v, ox: v.ox + (c.width - antes.w) / 2, oy: v.oy + (c.height - antes.h) / 2 };
          if (cabia && !cabe(c.width, c.height)) atual.current.ajustar(); else atual.current.desenharPlanta();
        }
      }
      if (ajustarCanvas(v3dRef.current) && three.current) { three.current.renderer.setSize(v3dRef.current.width, v3dRef.current.height, false); atual.current.desenhar3d(); }
    });
    if (planBox.current) ro.observe(planBox.current);
    if (v3dBox.current) ro.observe(v3dBox.current);
    if (corteBox.current) { const ro2 = new ResizeObserver(() => atual.current.desenharCorte()); ro2.observe(corteBox.current); return () => { ro.disconnect(); ro2.disconnect(); }; }
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let vivo = true;
    tpCarregarThree().then((THREE) => {
      if (!vivo || !v3dRef.current) return;
      const renderer = new THREE.WebGLRenderer({ canvas: v3dRef.current, antialias: true });
      if (v3dRef.current.width) renderer.setSize(v3dRef.current.width, v3dRef.current.height, false);
      const scene = new THREE.Scene(); scene.background = new THREE.Color(0xffffff);
      const camera = new THREE.PerspectiveCamera(40, 4 / 3, 0.1, 400);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x888877, 0.9));
      const sol = new THREE.DirectionalLight(0xffffff, 0.6); sol.position.set(6, 12, 4); scene.add(sol);
      const group = new THREE.Group(); scene.add(group);
      const b = limites();
      three.current = { renderer, scene, camera, group, theta: -0.7, phi: 0.9, dist: Math.max(14, Math.max(b.x1 - b.x0, b.y1 - b.y0) * 1.6) };
      atual.current.desenhar3d();
    }).catch((e) => vivo && setErro3d(e.message));
    return () => { vivo = false; if (three.current) { three.current.renderer.dispose(); three.current = null; } };
  }, []);

  // desenha antes da tela pintar (no mesmo quadro da mudança), não depois
  tpUseLayoutEffect(() => { desenharPlanta(); }, [previaPeca, previaLum, emLum, cotasLuz, distLuz, novaLuz, mostrarGrade, paredes, areas, inicio, poli, hover, espM, sel, caixa, ferramenta, ancora, modoTraco, previaEsq, editNome, escala, pavAtivo, dadosPav, cortes, estPorPav, estrutura, focoEst, preSel, vistaEf, estMadeira]);
  // o círculo do aviso some sozinho
  useEffect(() => { if (!focoEst) return; const t = setTimeout(() => setFocoEst(null), 4000); return () => clearTimeout(t); }, [focoEst]);
  useEffect(() => { const t = setTimeout(() => atual.current.desenharPlanta(), 230); return () => clearTimeout(t); }, [painelOculto]); // escala gráfica acompanha o painel
  useEffect(() => { if (modo !== "corte") return; const id = requestAnimationFrame(() => desenharCorte()); return () => cancelAnimationFrame(id); }, [modo, cortes, verCorte, paredes, areas, dadosPav, pavimentos, pavAtivo, sel, selOutros, estPorPav, estrutura.noCorte, cotaC, cotaCSel, vistaCorteN, estMadeira]);
  // clique no corte: seleciona a peça (Ctrl soma, Shift tira); em outro pavimento, vai para ele
  // ponto do clique no corte, encaixado nas bordas das peças e nos níveis (8 px)
  const pontoCorte = (e) => {
    const c = corteRef.current, M = corteMapa.current; if (!c || !M) return null;
    const r = c.getBoundingClientRect(), kx = c.width / r.width; let x = (e.clientX - r.left) * kx, y = (e.clientY - r.top) * kx;
    const tol = 8 * M.dpr; let bx = null, by = null;
    for (const v of M.ex) if (Math.abs(v - x) <= tol && (bx == null || Math.abs(v - x) < Math.abs(bx - x))) bx = v;
    for (const v of M.ey) if (Math.abs(v - y) <= tol && (by == null || Math.abs(v - y) < Math.abs(by - y))) by = v;
    if (bx != null) x = bx; if (by != null) y = by;
    const q = M.paraMundo(x, y), r3 = (v) => Math.round(v * 1000) / 1000;
    return { x: r3(q.x), y: r3(q.y), z: Math.round(q.z * 100) / 100 };
  };
  useEffect(() => { setCotaCSel(null); setCotaC((cc) => (cc ? { ctId: verCorte, pts: [], hover: null } : cc)); }, [verCorte]);
  useEffect(() => { if (modo !== "corte") { setCotaC(null); setCotaCSel(null); } }, [modo]);
  useEffect(() => {
    if (!cotaC && cotaCSel == null) return undefined;
    const tecla = (e) => {
      const alvo = e.target && e.target.tagName; if (alvo === "INPUT" || alvo === "TEXTAREA" || alvo === "SELECT") return;
      if (e.key === "Escape") { setCotaC(null); setCotaCSel(null); e.stopPropagation(); }
      if ((e.key === "Delete" || e.key === "Backspace") && cotaCSel != null) {
        const ci = cortes.findIndex((cc) => cc.id === (verCorte || (cortes[0] && cortes[0].id))); if (ci < 0) return;
        e.preventDefault(); e.stopPropagation(); registrar(); setCortes((cs) => cs.map((cc, i) => (i === ci ? { ...cc, cotas: (cc.cotas || []).filter((_, j) => j !== cotaCSel) } : cc))); setCotaCSel(null);
      }
    };
    window.addEventListener("keydown", tecla, true); return () => window.removeEventListener("keydown", tecla, true);
  }, [cotaC, cotaCSel, cortes, verCorte]); // eslint-disable-line react-hooks/exhaustive-deps
  const ctAtualId = () => verCorte || (cortes[0] && cortes[0].id);
  const zoomCorte = (fator, cx, cy) => { // cx, cy: px CSS dentro do canvas
    const v0 = corteVista.current.ct === ctAtualId() ? corteVista.current : { z: 1, dx: 0, dy: 0 };
    const z2 = Math.max(0.5, Math.min(12, v0.z * fator)), f = z2 / v0.z;
    corteVista.current = { ct: ctAtualId(), z: z2, dx: cx - (cx - v0.dx) * f, dy: cy - (cy - v0.dy) * f }; setVistaCorteN((n) => n + 1);
  };
  const ajustarCorte = () => { corteVista.current = { ct: null, z: 1, dx: 0, dy: 0 }; setVistaCorteN((n) => n + 1); };
  useEffect(() => { // roda do mouse: zoom no ponto do cursor (listener não passivo para segurar a rolagem da página)
    const c = corteRef.current; if (!c) return undefined;
    const roda = (e) => { e.preventDefault(); const r = c.getBoundingClientRect(); zoomCorte(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); };
    c.addEventListener("wheel", roda, { passive: false }); return () => c.removeEventListener("wheel", roda);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  // arraste com um dedo/botão: move o desenho; dois dedos: pinça
  const descerCorte = (e) => {
    const A = arrasteCorte.current || { pts: new Map(), moveu: false };
    A.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (A.pts.size === 1) { A.moveu = false; A.ini = { x: e.clientX, y: e.clientY }; } arrasteCorte.current = A;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* sem captura */ }
  };
  const soltarCorte = (e) => { const A = arrasteCorte.current; if (!A) return; A.pts.delete(e.pointerId); if (!A.pts.size) setTimeout(() => { if (arrasteCorte.current && !arrasteCorte.current.pts.size) arrasteCorte.current.moveu = false; }, 0); };
  const moverCorte = (e) => {
    const A = arrasteCorte.current;
    if (A && A.pts.has(e.pointerId)) {
      const ant = A.pts.get(e.pointerId), r = corteRef.current.getBoundingClientRect();
      if (A.pts.size === 2) {
        const [o] = [...A.pts.entries()].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
        const d0 = Math.hypot(ant.x - o.x, ant.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y);
        if (d0 > 5) zoomCorte(d1 / d0, (e.clientX + o.x) / 2 - r.left, (e.clientY + o.y) / 2 - r.top); A.moveu = true;
      } else if (A.moveu || Math.hypot(e.clientX - A.ini.x, e.clientY - A.ini.y) > 4) {
        const v0 = corteVista.current.ct === ctAtualId() ? corteVista.current : { z: 1, dx: 0, dy: 0 };
        corteVista.current = { ct: ctAtualId(), z: v0.z, dx: v0.dx + (e.clientX - ant.x), dy: v0.dy + (e.clientY - ant.y) }; A.moveu = true; setVistaCorteN((n) => n + 1);
      } else return; // ainda não arrastou: o clique decide
      A.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); return;
    }
    if (!cotaC) return; const q = pontoCorte(e); if (q) setCotaC((cc) => (cc ? { ...cc, hover: q } : cc));
  };
  const cliqueCorte = (e) => {
    const c = corteRef.current; if (!c) return;
    if (arrasteCorte.current && arrasteCorte.current.moveu) { arrasteCorte.current.moveu = false; return; } // foi arraste, não clique
    const r = c.getBoundingClientRect(), kx = c.width / r.width, x = (e.clientX - r.left) * kx, y = (e.clientY - r.top) * kx;
    const ci = cortes.findIndex((cc) => cc.id === (verCorte || (cortes[0] && cortes[0].id)));
    if (cotaC && ci >= 0) {
      const q = pontoCorte(e); if (!q) return;
      const pts = [...cotaC.pts, q];
      if (pts.length < 3) { setCotaC({ ...cotaC, pts, hover: q }); return; }
      registrar(); setCortes((cs) => cs.map((cc, i) => (i === ci ? { ...cc, cotas: [...(cc.cotas || []), { a: pts[0], b: pts[1], p: pts[2] }] } : cc)));
      setCotaC({ ctId: cotaC.ctId, pts: [], hover: null }); return;
    }
    const hc = ((corteMapa.current || {}).hits || []).find((h) => x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1);
    if (hc) { setCotaCSel(hc.i); return; }
    if (cotaCSel != null) setCotaCSel(null);
    const ok = (a) => x >= Math.min(a.x0, a.x1) - 2 && x <= Math.max(a.x0, a.x1) + 2 && y >= Math.min(a.y0, a.y1) - 2 && y <= Math.max(a.y0, a.y1) + 2;
    // o que foi desenhado por último fica por cima; nome de ambiente ganha de tudo
    const lista = corteAlvos.current, achou = lista.find((a) => a.nome && ok(a)) || [...lista].reverse().find((a) => !a.nome && ok(a));
    if (ferramenta !== "selecionar") trocarFerramenta("selecionar");
    if (!achou) { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) setSel([]); return; }
    const aplicar = (base) => (e.shiftKey ? base.filter((k) => k !== achou.key) : (e.ctrlKey || e.metaKey) ? [...new Set([...base, achou.key])] : [achou.key]);
    if (achou.pav !== pavAtivo) { irParaPav(achou.pav); setTimeout(() => setSel([achou.key]), 0); return; }
    setSel((base) => aplicar(base));
  };
  // ambiente acompanha as paredes: mexeu numa parede, o contorno e a área se refazem
  useEffect(() => {
    if (!areas.some((a) => a.tipo === "ambiente" && a.ponto)) return;
    // o arraste já refez os ambientes para estas mesmas paredes neste quadro
    if (ambientesFeitos.current && ambientesFeitos.current.ps === paredes && ambientesFeitos.current.out === areas) return;
    const seps = separadoresAtuais();
    // linha de separação nova (ou mexida) que mudou o ambiente: o nome volta ao centro
    const chaveSep = JSON.stringify(seps), sepMudou = sepAnterior.current != null && sepAnterior.current !== chaveSep;
    sepAnterior.current = chaveSep;
    let mudou = false;
    const novas = areas.map((a) => {
      if (a.tipo !== "ambiente" || !a.ponto) return a;
      const det = tpDetectarAmbiente(paredes, a.ponto, seps);
      const pts = det && !det.aberto ? det.pts : a.pts;
      const aberto = !det || !!det.aberto;
      if (JSON.stringify(pts) === JSON.stringify(a.pts) && !!a.aberto === aberto) return a;
      mudou = true;
      if (sepMudou && a.rotulo) { const { rotulo, ...resto } = a; return { ...resto, pts, aberto }; }
      return { ...a, pts, aberto };
    });
    const comCotas = tpAtualizarCotas(novas, paredes);
    if (mudou || comCotas !== novas) setAreas(comCotas);
    // Depende também do contorno atual dos ambientes: durante um arraste cada
    // quadro reaplica o estado de origem (com o contorno antigo); se o último
    // quadro repetir a posição, só as linhas não mudariam e o contorno velho
    // ficaria. Com esta chave, qualquer contorno desatualizado é refeito.
  }, [paredes, JSON.stringify(areas.filter((a) => a.tipo === "separador").map((a) => a.pts)), JSON.stringify(areas.filter((a) => a.tipo === "ambiente").map((a) => [a.ponto, a.pts]))]);
  // cotas presas aos elementos: mexeu na parede/esquadria/área, a cota vai junto
  useEffect(() => {
    const r = tpAtualizarCotasLivres(areas, paredes);
    if (r.ps !== paredes) setParedes((cur) => (cur === paredes ? r.ps : cur));
    if (r.ars !== areas) setAreas((cur) => (cur === areas ? r.ars : tpAtualizarCotasLivres(cur, r.ps).ars));
  }, [paredes, areas]); // eslint-disable-line react-hooks/exhaustive-deps
  // 3D: refazer a cena inteira é o passo mais caro; durante um arraste ele
  // acompanha a ~7 quadros/s (e sempre fecha na posição final), a planta segue em tempo real
  const tempo3d = useRef(null);
  useEffect(() => {
    if (gesto.current && gesto.current.moveu) {
      if (!tempo3d.current) tempo3d.current = setTimeout(() => { tempo3d.current = null; atual.current.desenhar3d(); }, 250);
      return;
    }
    clearTimeout(tempo3d.current); tempo3d.current = null; desenhar3d();
  }, [paredes, areas, sel, selOutros, pavAtivo, dadosPav, pavimentos, vis3d, modo, estPorPav, estrutura, modoQtd, qtdOcultas, vistaEf, estMadeira]);

  useEffect(() => {
    const k = (e) => {
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const ctrl = e.ctrlKey || e.metaKey, tecla = e.key;
      // Tab: passa a pré-seleção para o próximo elemento embaixo do cursor (Shift+Tab volta)
      if (tecla === "Tab" && ferramenta === "selecionar" && preSelRef.current && preSelRef.current.lista.length > 1) {
        e.preventDefault(); const n = preSelRef.current.lista.length;
        setPreSel((ps) => (ps ? { ...ps, idx: (ps.idx + (e.shiftKey ? n - 1 : 1)) % n } : ps)); return;
      }
      const desenhando = (modoTraco === "linha" && ((ferramenta === "parede" && inicio) || (tpEhPoli(ferramenta) && poli.length)))
        || (modoTraco === "retangulo" && ancora && ancora.ret && (ferramenta === "parede" || tpEhPoli(ferramenta)))
        || (ferramenta === "esquadria" && !!previaEsq);
      // números durante o traço = comprimento do próximo trecho
      if (desenhando && !ctrl && /^[0-9.,]$/.test(tecla)) { e.preventDefault(); setDigitado((d) => (d + tecla).slice(0, 10)); return; }
      if (digitado && tecla === "Backspace") { e.preventDefault(); setDigitado((d) => d.slice(0, -1)); return; }
      if (tecla === "Escape") {
        // Esc em camadas, como no Revit: menu → número digitado → traço → seleção
        if (verAtalhos) { setVerAtalhos(false); return; }
        if (menuCtx) { setMenuCtx(null); return; }
        if (digitado) { setDigitado(""); return; }
        if (dividir && !inicio) { setDividir(null); setFerramenta("selecionar"); return; }
        if (ancora) { setAncora(null); return; }
        if (inicio || poli.length) { setInicio(null); setPoli([]); return; }
        setSel([]); setCaixa(null);
        if (ferramenta !== "selecionar") trocarFerramenta("selecionar");
        return;
      }
      if (tecla === "Enter") {
        if (digitado && ferramenta === "esquadria") aplicarDigitadoEsq();
        else if (desenhando && ferramenta === "esquadria") colocarEsquadria(previaEsq);
        else if (digitado && modoTraco === "retangulo" && ancora && ancora.ret) aplicarDigitadoRet();
        else if (digitado) aplicarDigitado();
        else if (desenhando) finalizar();
        else if (ferramenta === "selecionar" || ferramenta === "mover") trocarFerramenta(ultimaFerramenta.current); // repete o último comando
        return;
      }
      if (ctrl && (tecla === "z" || tecla === "Z")) { e.preventDefault(); if (e.shiftKey) refazer(); else desfazer(); return; }
      if (ctrl && (tecla === "y" || tecla === "Y")) { e.preventDefault(); refazer(); return; }
      if (ctrl && (tecla === "a" || tecla === "A")) { e.preventDefault(); trocarFerramenta("selecionar"); setSel(todasChaves()); return; }
      // Espaço: inverte a mão da porta (na colocação ou as selecionadas); Shift+Espaço, o lado
      if (tecla === " " && !ctrl) {
        if (ferramenta === "esquadria") { e.preventDefault(); const m = -maoEsq; setMaoEsq(m); setPreviaEsq((p) => (p ? { ...p, mao: m } : p)); return; }
        if (selO.length) { e.preventDefault(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); inverterAberturas(e.shiftKey ? "lado" : "mao"); return; }
      }
      if (tecla === "Delete" || tecla === "Backspace") { if (sel.length || Object.keys(selOutros).length) { e.preventDefault(); excluirSelecao(); } return; }
      if (sel.length && tecla.startsWith("Arrow")) {
        e.preventDefault();
        const passo = e.shiftKey ? 1 : 0.1;
        moverSelecao(tecla === "ArrowLeft" ? -passo : tecla === "ArrowRight" ? passo : 0, tecla === "ArrowUp" ? -passo : tecla === "ArrowDown" ? passo : 0);
        return;
      }
      if (tecla === "?") { setVerAtalhos(true); return; }
      // Page Up / Page Down: sobe/desce de pavimento
      if (tecla === "PageUp" || tecla === "PageDown") {
        const k = pavsOrd.findIndex((p) => p.id === pavAtivo), alvo = pavsOrd[k + (tecla === "PageUp" ? 1 : -1)];
        if (alvo) { e.preventDefault(); irParaPav(alvo.id); }
        return;
      }
      if (!ctrl && !e.altKey) {
        const t = tecla.toLowerCase();
        if (t === "z" || t === "f") { ajustar(); return; } // ZF no Revit / F no SketchUp
        if (!emLum && (t === "d" || t === "j")) { trocarFerramenta("esquadria"); setTipoEsq(t === "d" ? "porta_giro" : "janela_correr"); return; } // DR / WN no Revit
        const f = (emLum ? { v: "selecionar", u: "luz", d: "distribuir", i: "interruptor", k: "cota", h: "mover" } : { v: "selecionar", p: "parede", c: "contrapiso", l: "laje", t: "telhado", r: "terreno", a: "ambiente", s: "separador", k: "cota", e: "escada", m: "peca", x: "corte", h: "mover" })[t];
        if (f) trocarFerramenta(f);
      }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  });

  useEffect(() => {
    const p = planRef.current, t = v3dRef.current;
    const wp = (e) => { e.preventDefault(); const d = devPx(e); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, d.x, d.y); };
    const wt = (e) => { const T = three.current; if (!T) return; e.preventDefault(); T.dist = Math.min(150, Math.max(4, T.dist * (e.deltaY < 0 ? 0.9 : 1.1))); desenhar3d(); };
    p && p.addEventListener("wheel", wp, { passive: false }); t && t.addEventListener("wheel", wt, { passive: false });
    return () => { p && p.removeEventListener("wheel", wp); t && t.removeEventListener("wheel", wt); };
  });

  // ---------- gestos da planta ----------
  // Selecionar: clique escolhe (Shift soma), arrastar faz a área de seleção.
  // Parede / Contrapiso / Laje: clique marca ponto, arrastar move a vista.
  // Mover, botão do meio ou direito: arrastar move a vista.
  const gesto = useRef(null);
  const distSeg = (p, a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  };
  // comprimento de parede embaixo do cursor
  const rotParedeNoPonto = (d) => {
    const dpr = window.devicePixelRatio || 1;
    for (const r of rotulosParede.current) {
      const dx = d.x - r.x, dy = d.y - r.y, u = dx * Math.cos(r.ang) + dy * Math.sin(r.ang), n = -dx * Math.sin(r.ang) + dy * Math.cos(r.ang);
      if (Math.abs(u) <= r.meia && Math.abs(n) <= 10 * dpr) return r;
    }
    return null;
  };
  // cota do desenho embaixo do cursor (linha ou número)
  // ponta da linha de uma cota livre (clicar nela pega a ponta para puxar)
  const pontaCotaNoPonto = (d) => {
    const v = vista.current; if (!v) return null;
    const tol = 9 * (window.devicePixelRatio || 1);
    let melhor = null, menor = Infinity;
    for (const c of cotasDes.current) {
      const a = areas[c.ai]; if (!a || a.tipo !== "cota" || a.amb || c.A === c.B) continue;
      [c.A, c.B].forEach((q, k) => { const dd = Math.hypot(q.x * v.s + v.ox - d.x, q.y * v.s + v.oy - d.y); if (dd <= tol && dd < menor) { menor = dd; melhor = { tipo: "pontaCota", ai: c.ai, k, chave: "a" + c.ai }; } });
    }
    return melhor;
  };
  const cotaNoPonto = (d) => {
    const v = vista.current; if (!v) return null;
    const p = paraMundoLivre(d), tol = 7 * (window.devicePixelRatio || 1) / v.s;
    let melhor = null, menor = Infinity;
    for (const c of cotasDes.current) { if (!areas[c.ai] || areas[c.ai].tipo !== "cota") continue; const dd = Math.min(distSeg(p, c.A, c.B), Math.max(0, Math.hypot(p.x - c.tc.x, p.y - c.tc.y) - c.r)); if (dd <= tol && dd < menor) { menor = dd; melhor = "a" + c.ai; } }
    return melhor;
  };
  // linha de corte embaixo do cursor: ponta (para esticar) ou a linha (mover)
  const cortePerto = (d) => {
    const v = vista.current; if (!v) return null;
    const dpr = window.devicePixelRatio || 1, p = paraMundoLivre(d), tol = 8 * dpr / v.s;
    for (let i = cortes.length - 1; i >= 0; i--) {
      const ct = cortes[i];
      if (sel.includes("x" + i)) for (const k of ["a", "b"]) if (Math.hypot(p.x - ct[k].x, p.y - ct[k].y) <= tol * 1.4) return { i, ponta: k };
      if (distSeg(p, ct.a, ct.b) <= tol) return { i, ponta: null };
    }
    return null;
  };
  // contorno (mundo) do elemento de uma chave, para o destaque da pré-seleção
  const poligonosDaChave = (k) => {
    if (!k) return [];
    const ret = (a, b, h) => { const L = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / L * h, ny = (b.x - a.x) / L * h; return [{ x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }, { x: b.x - nx, y: b.y - ny }, { x: a.x - nx, y: a.y - ny }]; };
    if (k[0] === "p") { const w = paredes[+k.slice(1)]; return w ? [ret(w.a, w.b, Math.max(0.03, (w.t || 0) / 2))] : []; }
    if (k[0] === "o") { const r = tpAcharAbertura(paredes, k.slice(1)); if (!r) return []; const w = r.w, L = tpLen(w) || 1, ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, P = (s) => ({ x: w.a.x + ux * s, y: w.a.y + uy * s });
      return [ret(P(r.o.x - r.o.larg / 2), P(r.o.x + r.o.larg / 2), Math.max(0.04, (w.t || 0) / 2 + 0.03))]; }
    if (k[0] === "a") { const a = areas[+k.slice(1)]; if (!a) return [];
      if (a.tipo === "escada") return [tpEscadaGeo(a).contorno];
      if (a.tipo === "peca") return [tpPecaContorno(a)];
      if (tpEhLum(a) && a.x2 != null) return [ret(a, { x: a.x2, y: a.y2 }, 0.05)];
      if (tpEhLum(a)) { const r = a.tipo === "luz" ? 0.14 : 0.08; return [[{ x: a.x - r, y: a.y - r }, { x: a.x + r, y: a.y - r }, { x: a.x + r, y: a.y + r }, { x: a.x - r, y: a.y + r }]]; }
      if (a.pts && a.pts.length === 2) return [ret(a.pts[0], a.pts[1], 0.04)];
      return a.pts && a.pts.length >= 3 ? [a.pts] : []; }
    if (k[0] === "e") { const ea = estPorPav[pavAtivo], pl = ea && ea.pilares.find((x) => "e" + x.id === k); if (pl) { const c = Math.cos(pl.ang || 0), s = Math.sin(pl.ang || 0), hx = pl.h / 2, hy = pl.b / 2;
        return [[[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([u, v]) => ({ x: pl.x + u * c - v * s, y: pl.y + u * s + v * c }))]; }
      const vg = ea && ea.vigas.find((x) => "e" + x.id === k); if (vg) return [ret(vg.a, vg.b, (vg.b_ || 0.15) / 2)]; }
    return [];
  };
  // o que é o elemento, para a dica da pré-seleção
  const descricaoDaChave = (k) => {
    if (!k) return "";
    const fz = (el) => (ehReforma ? ` · ${el.demolir ? "a demolir" : tpFaseEl(el) === "nova" ? "nova" : "existente"}` : "");
    if (k[0] === "p") { const w = paredes[+k.slice(1)]; return w ? `Parede${tpSoPortao(w) ? " (linha do portão)" : ""} ${Math.round((w.t || 0) * 100)} cm · ${tpFmt(tpLen(w))} m${fz(w)}` : ""; }
    if (k[0] === "o") { const r = tpAcharAbertura(paredes, k.slice(1)); if (!r) return ""; const te = tpEsq(r.o.tipo), cod = quadro.codigoDe.get(r.o.id); return `${te.rotulo}${cod ? " " + cod : ""} · ${tpFmt(r.o.larg)} × ${tpFmt(r.o.alt)} m${fz(r.o)}`; }
    if (k[0] === "a") { const a = areas[+k.slice(1)]; if (!a) return "";
      const nome = { ambiente: a.nome || "Ambiente", laje: "Laje", contrapiso: "Contrapiso", telhado: "Telhado", terreno: "Terreno", separador: "Linha de separação", cota: "Cota", escada: "Escada", peca: tpPecaDef(a.peca).nome, luz: `Ponto de luz ${a.cmd || ""}`, interruptor: `Interruptor ${a.cmd || ""}` }[a.tipo] || a.tipo;
      const area = a.pts && a.pts.length >= 3 && a.tipo !== "escada" ? ` · ${tpFmt(tpAreaPoli(a.pts))} m²` : "";
      return `${nome}${a.tipo === "ambiente" ? "" : ""}${area}${a.tipo === "cota" || a.tipo === "separador" ? "" : fz(a)}`; }
    if (k.startsWith("eM:")) { const r = pecaTelhadoDaChave(k); return r && r.pc ? `${ROT_PECA_TELHADO[r.pc.tipo] || "Peça do telhado"} ${r.pc.sec.aco ? r.pc.sec.nome : String(r.pc.sec.nome || "").replace(/^\S+\s/, "") + " cm"} · ${tpFmt(r.pc.comp)} m` : "Estrutura do telhado"; }
    if (k[0] === "e") return `Estrutura ${k.replace(/^e(BL:|ES:)?/, "").split(":")[0]}`;
    return "";
  };
  // Tudo o que está embaixo do cursor, na ordem de prioridade (estrutura, porta/
  // janela, parede — a mais perto primeiro —, cota, separador, escada, área — a
  // menor primeiro). O primeiro é o que o clique pega; Tab passa para o próximo
  // (como no Revit), e o pré-selecionado aparece destacado.
  // peças da estrutura do telhado: chave "eM:<telhado>|<índice>"
  const pecaTelhadoDaChave = (k) => { const s = String(k).slice(3), i = s.lastIndexOf("|"), m = estMadeira[s.slice(0, i)]; return m ? { m, pc: m.pecas[+s.slice(i + 1)], mk: s.slice(0, i), i: +s.slice(i + 1) } : null; };
  const ROT_PECA_TELHADO = { pontalete: "Pontalete", tesoura: "Tesoura", terca: "Terça", cumeeira: "Cumeeira", frechal: "Frechal", espigao: "Espigão", caibro: "Caibro", maoFrancesa: "Mão-francesa", contraventamento: "Contraventamento", berco: "Berço", corrente: "Corrente" };
  const editarTelhado = (fn) => { registrar(); setEstrutura((e) => { const ed = { ...(e.edicoesTelhado || {}) }; ed[pavAtivo] = fn(ed[pavAtivo] || []); return { ...e, edicoesTelhado: ed }; }); };
  const elementosNoPonto = (d) => {
    const v = vista.current; if (!v) return [];
    const p = paraMundoLivre(d), tol = 7 * (window.devicePixelRatio || 1) / v.s, out = [];
    const ea = estrutura.ativa && estrutura.mostrar !== false && estNaFase ? estPorPav[pavAtivo] : null;
    if (ea) {
      // pilar da estrutura (desenhado por cima de tudo) vem primeiro
      for (const pl of ea.pilares) { if (pl.broca) continue; const c = Math.cos(pl.ang || 0), sn = Math.sin(pl.ang || 0), dx = p.x - pl.x, dy = p.y - pl.y;
        if (Math.abs(dx * c + dy * sn) <= pl.h / 2 + tol && Math.abs(-dx * sn + dy * c) <= pl.b / 2 + tol) out.push("e" + pl.id); }
      // com o painel da estrutura aberto: pontaletes, tesouras e terças do telhado
      if (estAberta) for (const [mk, m] of Object.entries(estMadeira)) {
        if (m.pav !== pavAtivo) continue;
        m.pecas.forEach((pc, i) => {
          if (pc.tipo === "pontalete") { if (Math.hypot(p.x - pc.a.x, p.y - pc.a.y) <= Math.max(0.08, tol)) out.push("eM:" + mk + "|" + i); return; }
          if ((pc.tipo === "tesoura" && pc.parte === "banzoInf") || pc.tipo === "terca" || pc.tipo === "cumeeira" || pc.tipo === "espigao") { if (distSeg(p, pc.a, pc.b) <= (pc.sec.b || 0.05) / 2 + tol) out.push("eM:" + mk + "|" + i); }
        });
      }
      // com o painel da estrutura aberto, a viga vem antes da parede
      if (estAberta) { const vs = []; for (const vg of ea.vigas) { if (vg.baldrame) continue; const dd = distSeg(p, vg.a, vg.b); if (dd <= vg.b_ / 2 + tol) vs.push([dd, "e" + vg.id]); } vs.sort((a, b) => a[0] - b[0]).forEach(([, k]) => out.push(k)); }
      if (estDescida && (estPorPav._ids || [])[0] === pavAtivo) {
        const blocos = [];
        for (const f of estDescida.fundacao || []) {
          const pl = ea.pilares.find((x) => x.id === f.id), bl = f.bloco || f.sapata; if (!pl || !bl) continue;
          const fa = f.ang != null ? f.ang : (pl.ang || 0), fc = f.centro || pl, c = Math.cos(fa), sn = Math.sin(fa), dx = p.x - fc.x, dy = p.y - fc.y, u = dx * c + dy * sn, w = -dx * sn + dy * c;
          for (let ie = 0; ie < (f.estacas || []).length; ie++) { const e = f.estacas[ie]; if (Math.hypot(u - e.x, w - e.y) <= f.D / 2 + tol) out.push("eES:" + f.id + ":" + ie); }
          if (Math.abs(u) <= bl.L / 2 + tol && Math.abs(w) <= bl.B / 2 + tol) blocos.push("eBL:" + f.id);
        }
        out.push(...blocos);
      }
    }
    // porta/janela (está dentro da parede); a porta de giro pega também o quarto de círculo da folha
    for (const w of paredes) {
      const L = tpLen(w); if (!L || !(w.ab || []).length) continue;
      const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, pr = (p.x - w.a.x) * ux + (p.y - w.a.y) * uy, pn = -(p.x - w.a.x) * uy + (p.y - w.a.y) * ux;
      for (const o of tpAbsVisiveis(w)) {
        if (Math.abs(pr - o.x) > o.larg / 2) continue;
        const prof = tpGiro(o.tipo) ? (o.tipo === "porta_giro2" ? o.larg / 2 : o.larg) : 0, s = pn * (o.lado || 1);
        if (Math.abs(pn) <= Math.max(w.t / 2, tol) || (prof && s >= 0 && s <= w.t / 2 + prof)) out.push("o" + o.id);
      }
    }
    const ws = []; paredes.forEach((w, i) => { const dd = distSeg(p, w.a, w.b); if (dd <= Math.max(w.t / 2, tol)) ws.push([dd, "p" + i]); });
    ws.sort((a, b) => a[0] - b[0]).forEach(([, k]) => out.push(k));
    const kc = cotaNoPonto(d); if (kc) out.push(kc);
    // luminotécnico (só na subfase dele): ponto de luz e interruptor por cima de tudo
    if (emLum) { const lz = []; areas.forEach((a, i) => { if (tpEhLum(a)) { const dd = a.x2 != null ? distSeg(p, a, { x: a.x2, y: a.y2 }) : Math.hypot(p.x - a.x, p.y - a.y); if (dd <= (a.tipo === "luz" ? 0.16 : 0.1) + tol) lz.push([dd, "a" + i]); } }); lz.sort((a, b) => a[0] - b[0]).forEach(([, k]) => out.unshift(k)); }
    // peças (louças, bancadas) ficam por cima das linhas de separação e do piso
    areas.forEach((a, i) => { if (a.tipo === "peca" && tpDentroPoli(p, tpPecaContorno(a))) out.push("a" + i); });
    const sp = []; areas.forEach((a, i) => { if (a.tipo === "separador" && a.pts && a.pts.length === 2) { const dd = distSeg(p, a.pts[0], a.pts[1]); if (dd <= tol) sp.push([dd, "a" + i]); } });
    sp.sort((a, b) => a[0] - b[0]).forEach(([, k]) => out.push(k));
    // escada (está por cima do piso e do ambiente)
    areas.forEach((a, i) => { if (a.tipo === "escada" && tpDentroPoli(p, tpEscadaGeo(a).contorno)) out.push("a" + i); });
    // áreas que contêm o ponto: a menor primeiro (laje e contrapiso iguais: a laje, que está por cima)
    const ar = []; areas.forEach((a, i) => { if (a.tipo !== "escada" && a.pts && a.pts.length >= 3 && tpDentroPoli(p, a.pts)) ar.push([tpAreaPoli(a.pts) - (a.tipo === "laje" ? 1e-6 : 0), "a" + i]); });
    ar.sort((a, b) => a[0] - b[0]).forEach(([, k]) => out.push(k));
    // na subfase Luminotécnico só luz e interruptor se pegam; fora dela, nunca
    return [...new Set(out)].filter((k) => (k[0] === "a" && tpEhLum(areas[+k.slice(1)])) === emLum);
  };
  const elementoNoPonto = (d) => {
    const l = elementosNoPonto(d); if (!l.length) return null;
    const ps = preSelRef.current;
    return ps && ps.lista.join("|") === l.join("|") ? l[ps.idx] || l[0] : l[0];
  };
  const segCruzaRet = (a, b, r) => {
    const dentro = (p) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;
    if (dentro(a) || dentro(b)) return true;
    const cr = (p1, p2, p3, p4) => {
      const d = (p, q, s2) => (q.x - p.x) * (s2.y - p.y) - (q.y - p.y) * (s2.x - p.x);
      return ((d(p3, p4, p1) > 0) !== (d(p3, p4, p2) > 0)) && ((d(p1, p2, p3) > 0) !== (d(p1, p2, p4) > 0));
    };
    const c = [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }, { x: r.x0, y: r.y1 }];
    for (let k = 0; k < 4; k++) if (cr(a, b, c[k], c[(k + 1) % 4])) return true;
    return false;
  };
  // Alças: cantos (quadrados) e lados (bolinhas) da área selecionada; pontas da
  // parede selecionada. Arrastar edita o contorno.
  const alcaNoPonto = (d) => {
    const v = vista.current; if (!v) return null;
    const tol = 10 * (window.devicePixelRatio || 1);
    const perto = (q) => Math.hypot(q.x * v.s + v.ox - d.x, q.y * v.s + v.oy - d.y) <= tol;
    if (selA.length === 1 && !selP.length && areas[selA[0]].tipo !== "ambiente" && areas[selA[0]].tipo !== "escada" && areas[selA[0]].tipo !== "peca" && !tpEhLum(areas[selA[0]]) && !(areas[selA[0]].tipo === "cota" && areas[selA[0]].amb)) {
      const ai = selA[0], pts = areas[ai].pts;
      if (areas[ai].tipo === "cota") return pontaCotaNoPonto(d);
      for (let k = 0; k < pts.length; k++) if (perto(pts[k])) return { tipo: "vertice", ai, k };
      for (let k = 0; k < pts.length; k++) { const r = pts[(k + 1) % pts.length]; if (perto({ x: (pts[k].x + r.x) / 2, y: (pts[k].y + r.y) / 2 })) return { tipo: "lado", ai, k }; }
    }
    if (selP.length === 1 && !selA.length) {
      const pi = selP[0], w = paredes[pi];
      // quadradinho branco da parede selecionada: mexe SÓ esta parede (desliga
      // do canto); apertar na ponta sem selecionar leva as paredes ligadas junto
      if (perto(w.a)) return { tipo: "ponta", pi, fim: "a", solta: true };
      if (perto(w.b)) return { tipo: "ponta", pi, fim: "b", solta: true };
    }
    return null;
  };
  // diferença, em coordenadas de tela, entre um ponto do desenho e o cursor
  const desvioCliente = (pt, e) => {
    const c = planRef.current, v = vista.current; if (!c || !v) return { x: 0, y: 0 };
    const r = c.getBoundingClientRect(), k = c.width / r.width;
    return { x: (pt.x * v.s + v.ox) / k + r.left - e.clientX, y: (pt.y * v.s + v.oy) / k + r.top - e.clientY };
  };
  // Recalcula os ambientes para um par (paredes, áreas) — usado no próprio
  // quadro do arraste, para nunca aparecer o contorno antigo nem por um instante.
  // perto = trechos que mudaram: só os ambientes encostados neles são
  // refeitos (detectar um cômodo é caro; num arraste isso roda a cada quadro)
  const comAmbientes = (ps, ars, perto) => {
    if (!ars.some((a) => a.tipo === "ambiente" && a.ponto)) return ars;
    // No arraste, achar o contorno dos cômodos é o passo mais caro: refaz no
    // máximo a cada ~120 ms (e sempre ao soltar). Entre um e outro, os
    // ambientes ficam com o último contorno calculado.
    const g = gesto.current, agora = performance.now();
    if (g && g.moveu && !g.forcarAmb && g.ambUlt && agora - g.tAmb < 120) {
      const out = tpAtualizarCotas(ars.map((a, i) => { const u = g.ambUlt[i]; return a.tipo === "ambiente" && u && u.tipo === "ambiente" ? { ...a, pts: u.pts, aberto: u.aberto } : a; }), ps);
      ambientesFeitos.current = { ps, out };
      return out;
    }
    const out0 = comAmbientesJa(ps, ars, perto);
    if (g && g.moveu) { g.ambUlt = out0; g.tAmb = agora; }
    return out0;
  };
  const comAmbientesJa = (ps, ars, perto) => {
    const seps = ars.filter((a) => a.tipo === "separador" && a.pts && a.pts.length === 2).map((a) => ({ a: a.pts[0], b: a.pts[1] }));
    let caixa = null;
    if (perto && perto.length) {
      caixa = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      for (const w of perto) for (const q of [w.a, w.b]) { caixa.x0 = Math.min(caixa.x0, q.x - (w.t || 0) - 0.3); caixa.y0 = Math.min(caixa.y0, q.y - (w.t || 0) - 0.3); caixa.x1 = Math.max(caixa.x1, q.x + (w.t || 0) + 0.3); caixa.y1 = Math.max(caixa.y1, q.y + (w.t || 0) + 0.3); }
    }
    const longe = (a) => {
      if (!caixa || a.aberto || !a.pts || a.pts.length < 3) return false;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const q of a.pts) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
      return x1 < caixa.x0 || x0 > caixa.x1 || y1 < caixa.y0 || y0 > caixa.y1;
    };
    const out1 = ars.map((a) => {
      if (a.tipo !== "ambiente" || !a.ponto || longe(a)) return a;
      const det = tpDetectarAmbiente(ps, a.ponto, seps);
      return det && !det.aberto ? { ...a, pts: det.pts, aberto: false } : { ...a, aberto: true };
    }), out = tpAtualizarCotas(out1, ps);
    ambientesFeitos.current = { ps, out };
    return out;
  };
  // Ponta de parede embaixo do cursor (até 10 px), mesmo sem a parede estar
  // selecionada: apertar ali e arrastar estica a parede (antes movia a parede
  // inteira, que ia "de um lado para o outro" com a grade). Num canto, fica a
  // parede em cujo corpo o cursor está.
  const pontaPerto = (d) => {
    const v = vista.current; if (!v) return null;
    const tol = 10 * (window.devicePixelRatio || 1), p = paraMundoLivre(d);
    let melhor = null, menor = Infinity;
    // emenda entre dois trechos da mesma curva não é ponta (puxar ali quebraria a curva)
    const gc = tpGruposCurva(paredes), cm = tpParesPonta(paredes);
    paredes.forEach((w, i) => {
      for (const fim of ["a", "b"]) {
        if (gc[i] >= 0 && cm[i][fim] && gc[cm[i][fim].j] === gc[i]) continue;
        const q = w[fim]; if (Math.hypot(q.x * v.s + v.ox - d.x, q.y * v.s + v.oy - d.y) > tol) continue;
        const dd = distSeg(p, w.a, w.b) + (sel.includes("p" + i) ? -1 : 0);
        if (dd < menor) { menor = dd; melhor = { tipo: "ponta", pi: i, fim, chave: "p" + i }; }
      }
    });
    return melhor;
  };
  // Valor ao longo de um eixo com ímã ESTÁVEL: gruda num ponto/alinhamento
  // e só solta quando o cursor se afasta mais de 12 px dele (antes o ímã
  // ligava e desligava a cada pixel e a ponta pulava para lá e para cá).
  // Passo da grade de arraste conforme o zoom: o menor valor "redondo" que
  // ainda fica com uns 6 px na tela (afastado anda de 25/50 cm; bem perto, de 1 cm)
  const passoZoom = () => {
    const px = vista.current.s / (window.devicePixelRatio || 1);
    for (const p of [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1]) if (p * px >= 6) return p;
    return 1;
  };
  // Ímãs vindos do cursor (ponta grudada ou pontos de alinhamento), medidos
  // ao longo da direção d a partir de ref. Do alinhamento vale só o ponto-guia
  // (a outra coordenada do cursor é da grade, não é ímã).
  const imasDoCursor = (pc, ref, d) => [
    ...(pc.ima ? [(pc.x - ref.x) * d.x + (pc.y - ref.y) * d.y] : []),
    // só a guia que está alinhada com o cursor NESTA direção
    ...((pc.guias || []).filter((q) => Math.abs((q.x - pc.x) * d.x + (q.y - pc.y) * d.y) < 1e-6).map((q) => (q.x - ref.x) * d.x + (q.y - ref.y) * d.y)),
  ];
  // tIma: um valor ou uma lista de valores-ímã (faces e eixos de paredes, pontas...)
  // base: posição absoluta do zero do eixo (para a grade cair em valores
  // redondos da planta, ex.: y = 6,00, e não "1 m a partir de onde estava")
  const eixoEstavel = (g, chave, tCursor, tIma, base = 0) => {
    const px = vista.current.s / (window.devicePixelRatio || 1);
    const atual = g[chave];
    if (atual != null && Math.abs(tCursor - atual) * px < 12) return atual;
    const lista = Array.isArray(tIma) ? tIma : tIma != null ? [tIma] : [];
    let melhor = null, dmin = 8 / px;
    for (const t of lista) { const d = Math.abs(tCursor - t); if (d < dmin) { dmin = d; melhor = t; } }
    if (melhor != null) { g[chave] = melhor; return melhor; }
    g[chave] = null;
    const p = passoZoom();
    return Math.round(((Math.round((tCursor + base) / p) * p) - base) * 1000) / 1000;
  };
  // Linhas de paredes PARALELAS a uma direção (eixo e as duas faces), como
  // distâncias ao longo da normal n a partir de "ref": é onde uma linha que
  // anda de lado deve poder parar (alinhada com a face ou o eixo da parede)
  const linhasParalelas = (n, ref, ps, ignorar = []) => {
    const out = [];
    ps.forEach((w, i) => {
      const L = tpLen(w); if (!L || ignorar.includes(i)) return;
      const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L;
      if (Math.abs(ux * n.x + uy * n.y) > 0.02) return; // não é paralela
      const d = (w.a.x - ref.x) * n.x + (w.a.y - ref.y) * n.y, h = (w.t || 0) / 2;
      out.push(d, d - h, d + h);
    });
    return out;
  };
  // Onde as paredes que CRUZAM uma linha (origem + u·t) a cortam — eixo e as
  // duas faces —, para a ponta que estica parar na face/eixo de outra parede
  const cortesNoEixo = (o, u, ps, ignorar = []) => {
    const out = [];
    ps.forEach((w, i) => {
      const L = tpLen(w); if (!L || ignorar.includes(i)) return;
      const vx = (w.b.x - w.a.x) / L, vy = (w.b.y - w.a.y) / L, den = u.x * vy - u.y * vx;
      if (Math.abs(den) < 0.2) return;
      const nx = -vy, ny = vx, h = (w.t || 0) / 2;
      for (const off of [0, -h, h]) {
        const ax = w.a.x + nx * off, ay = w.a.y + ny * off;
        const t = ((ax - o.x) * vy - (ay - o.y) * vx) / den, tv = ((ax - o.x) * u.y - (ay - o.y) * u.x) / den;
        if (tv > -0.3 && tv < L + 0.3) out.push(t);
      }
    });
    return out;
  };
  const arrastarAlca = (e, g) => {
    const al = g.grip, orig = g.orig;
    if (al.tipo === "corte") {
      const q = paraMundoLivre(devPx(e)), c0 = al.c0;
      if (al.ponta) { const p2 = limpo(pontoDoCursor(e)); setCortes((cs) => cs.map((c, i) => (i === al.i ? { ...c, [al.ponta]: p2 } : c))); return; }
      const dx = r3(Math.round((q.x - al.p0.x) * 20) / 20), dy = r3(Math.round((q.y - al.p0.y) * 20) / 20);
      setCortes((cs) => cs.map((c, i) => (i === al.i ? { ...c, a: { x: r3(c0.a.x + dx), y: r3(c0.a.y + dy) }, b: { x: r3(c0.b.x + dx), y: r3(c0.b.y + dy) } } : c)));
      return;
    }
    if (al.tipo === "rotulo") {
      // move só o nome, sem ímã nem grade; não sai de dentro do cômodo
      const a = orig.areas[al.ai]; if (!a || !a.pts || a.pts.length < 3) return;
      const q = paraMundoLivre(devPx({ clientX: e.clientX + al.off.x, clientY: e.clientY + al.off.y }));
      if (!tpDentroPoli(q, a.pts)) return;
      setAreas(orig.areas.map((x, i) => (i === al.ai ? { ...x, rotulo: { x: r3(q.x), y: r3(q.y) } } : x)));
      return;
    }
    if (al.tipo === "pcLadoE" || al.tipo === "pcLadoD" || al.tipo === "pcFrente") {
      const a0 = orig.areas[al.ai]; if (!a0) return;
      setAreas(orig.areas.map((x, i) => (i === al.ai ? { ...x, ...tpEsticarPeca(a0, al.tipo, paraMundoLivre(devPx(e)), orig.paredes, Math.max(0.01, passoZoom())) } : x)));
      return;
    }
    if (al.tipo === "escLarg" || al.tipo === "escGiro") {
      const e0 = orig.areas[al.ai]; if (!e0) return;
      const pt = paraMundoLivre(devPx(e)), car = e0.forma === "caracol";
      let mud;
      if (al.tipo === "escLarg") {
        const p5 = Math.max(0.01, passoZoom()), u = { x: Math.cos(e0.ang || 0), y: Math.sin(e0.ang || 0) };
        const dd = car ? Math.hypot(pt.x - e0.x, pt.y - e0.y) - 0.1 : 2 * Math.abs(-(pt.x - e0.x) * u.y + (pt.y - e0.y) * u.x);
        mud = { largura: Math.max(0.6, Math.min(2.5, Math.round(dd / p5) * p5)) };
      } else {
        let an = Math.atan2(pt.y - e0.y, pt.x - e0.x);
        if (!e.shiftKey) an = Math.round(an / (Math.PI / 12)) * (Math.PI / 12); // de 15 em 15° (Shift: livre)
        mud = { ang: Math.round(an * 1000) / 1000 };
      }
      setAreas(orig.areas.map((x, i) => (i === al.ai ? { ...x, ...mud } : x)));
      return;
    }
    if (al.tipo === "rotEsq") {
      if (!sel.includes(al.chave)) setSel([al.chave]);
      const loc = tpAcharAbertura(orig.paredes, al.id); if (!loc) return;
      const pt = paraMundoLivre(devPx(e)), ddx = pt.x - al.p0.x, ddy = pt.y - al.p0.y, r0 = loc.o.rotOff || { ds: 0, dn: 0 }, R = (x) => Math.round(x * 100) / 100;
      const rotOff = { ds: R(r0.ds + ddx * Math.cos(al.ang) + ddy * Math.sin(al.ang)), dn: R(r0.dn + ddx * al.n.x + ddy * al.n.y) };
      setParedes(orig.paredes.map((w, i) => (i === loc.i ? { ...w, ab: w.ab.map((q) => (q.id === al.id ? { ...q, rotOff } : q)) } : w)));
      return;
    }
    if (al.tipo === "rotParede") {
      if (!sel.includes(al.chave)) setSel([al.chave]);
      const w0 = orig.paredes[al.i]; if (!w0) return;
      const pt = paraMundoLivre(devPx(e)), ddx = pt.x - al.p0.x, ddy = pt.y - al.p0.y;
      const d0 = w0.cotaDesl || { ds: 0, dn: 0 }, R = (x) => Math.round(x * 100) / 100;
      const ds = R(d0.ds + ddx * Math.cos(al.ang) + ddy * Math.sin(al.ang)), dn = R(d0.dn + ddx * Math.sin(al.ang) - ddy * Math.cos(al.ang));
      setParedes(orig.paredes.map((w, i) => (i === al.i ? { ...w, cotaDesl: { ds, dn } } : w)));
      return;
    }
    if (al.tipo === "cota") {
      if (!sel.includes(al.chave)) setSel([al.chave]);
      const c0 = orig.areas[al.ai]; if (!c0 || !c0.pts) return;
      const pt = paraMundoLivre(devPx(e)), ddx = pt.x - al.p0.x, ddy = pt.y - al.p0.y, p5 = Math.max(0.01, passoZoom());
      let nc;
      if (c0.amb) {
        const amb = orig.areas.find((x) => x.tipo === "ambiente" && x.id === c0.amb), g0 = amb && tpCotaAmbiente(amb.pts, c0.eixo, c0.desl); if (!g0) return;
        // fica referida à parede mais perto (de cima/esq. ou de baixo/dir.)
        const tl = g0.tl + ddx * g0.nor.x + ddy * g0.nor.y, r0 = tl - g0.t0, r1 = tl - g0.t1;
        let desl = Math.abs(r0) <= Math.abs(r1) ? Math.max(0.025, Math.round(r0 / p5) * p5) : Math.min(-0.025, Math.round(r1 / p5) * p5);
        desl = Math.round(desl * 1000) / 1000;
        const g1 = tpCotaAmbiente(amb.pts, c0.eixo, desl); if (!g1) return;
        // e corre ao longo da parede (fica onde soltar)
        const [qa, qb] = g1.pts, lq = Math.hypot(qb.x - qa.x, qb.y - qa.y) || 1;
        const pos = al.fr0 != null ? Math.round(Math.max(0, Math.min(1, al.fr0 + (ddx * (qb.x - qa.x) + ddy * (qb.y - qa.y)) / (lq * lq))) * 1000) / 1000 : c0.pos;
        nc = { ...c0, desl, pts: g1.pts, ...(pos != null ? { pos } : {}) };
      } else {
        const an = tpAngDaCota(c0), nx = -Math.sin(an), ny = Math.cos(an);
        nc = { ...c0, off: Math.round(Math.round(((c0.off || 0) + ddx * nx + ddy * ny) / p5) * p5 * 1000) / 1000 };
      }
      setAreas(orig.areas.map((x, i) => (i === al.ai ? nc : x)));
      return;
    }
    if (al.tipo === "largEsq") {
      // estica a esquadria por uma ponta (a outra fica parada), na grade do
      // zoom, gruda na face das paredes vizinhas e não passa delas
      const loc = tpAcharAbertura(orig.paredes, al.id); if (!loc) return;
      const w = loc.w, L = tpLen(w), ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L;
      const pt = paraMundoLivre(devPx(e)), sc = (pt.x - w.a.x) * ux + (pt.y - w.a.y) * uy;
      const o = loc.o, e0 = o.x - o.larg / 2, e1 = o.x + o.larg / 2;
      const viz = tpVizinhos(orig.paredes, loc.i, e0, e1), px = (window.devicePixelRatio || 1) / vista.current.s, p5 = Math.max(0.01, passoZoom());
      { const { fa, fb } = tpFacesPonta(orig.paredes, loc.i); viz.antes = Math.max(viz.antes, fa); viz.depois = Math.min(viz.depois, L - fb);
        for (const q of (w.ab || [])) if (q.id !== al.id) { const q0 = q.x - q.larg / 2, q1 = q.x + q.larg / 2; if (q1 <= e0 + 1e-6) viz.antes = Math.max(viz.antes, q1); if (q0 >= e1 - 1e-6) viz.depois = Math.min(viz.depois, q0); } }
      let sN = Math.round(sc / p5) * p5;
      const ima = al.lado === "e0" ? viz.antes : viz.depois; if (Math.abs(sc - ima) < 10 * px) sN = ima;
      let n0 = e0, n1 = e1;
      if (al.lado === "e0") n0 = Math.max(viz.antes, Math.min(sN, e1 - 0.2)); else n1 = Math.min(viz.depois, Math.max(sN, e0 + 0.2));
      const R3 = (x) => Math.round(x * 1000) / 1000, novo = { ...o, x: R3((n0 + n1) / 2), larg: R3(n1 - n0) };
      const ps = orig.paredes.map((x, i) => (i === loc.i ? { ...x, ab: x.ab.map((q) => (q.id === al.id ? novo : q)) } : x));
      if (tpValidarAbertura(ps, loc.i, novo, al.id)) return;
      setParedes(ps); setHover({ x: w.a.x + ux * (al.lado === "e0" ? n0 : n1), y: w.a.y + uy * (al.lado === "e0" ? n0 : n1) });
      return;
    }
    if (al.tipo === "abertura") {
      // arrasta ao longo da parede; passando para outra parede, muda de parede
      // (como no Revit). Posição que não cabe: fica onde estava no quadro anterior.
      if (!sel.includes(al.chave)) setSel([al.chave]);
      const off = al.off || { x: 0, y: 0 };
      const pt = paraMundoLivre(devPx({ clientX: e.clientX + off.x, clientY: e.clientY + off.y }));
      const loc = tpAcharAbertura(orig.paredes, al.id); if (!loc) return;
      const h = hospedar(pt, loc.o.larg, orig.paredes); if (!h) return;
      let ps = orig.paredes.map((w, i) => (i === loc.i ? { ...w, ab: w.ab.filter((q) => q.id !== al.id) } : w));
      const novo = { ...loc.o, x: h.x, lado: h.i === loc.i ? loc.o.lado : h.lado };
      if (tpValidarAbertura(ps, h.i, novo, al.id)) return;
      ps = ps.map((w, i) => (i === h.i ? { ...w, ab: [...(w.ab || []), novo] } : w));
      setParedes(ps);
      return;
    }
    if (al.tipo === "mover") {
      if (!sel.includes(al.chave)) setSel(al.chaves);
      const off = al.off || { x: 0, y: 0 };
      if (!g.ligMover) {
        const mv = al.chaves.filter((k) => k[0] === "p").map((k) => +k.slice(1));
        g.ligMover = [...mv, ...orig.paredes.map((w, j) => (!mv.includes(j) && ["a", "b"].some((f) => mv.some((i) => tpDistSeg(w[f], orig.paredes[i].a, orig.paredes[i].b) < 2e-3)) ? j : -1)).filter((j) => j >= 0)];
      }
      const pc = pontoDoCursor({ clientX: e.clientX + off.x, clientY: e.clientY + off.y, shiftKey: e.shiftKey }, { base: al.ancora, ignorar: { paredes: g.ligMover, areas: al.chaves.filter((k) => k[0] === "a").map((k) => +k.slice(1)) } }); setHover(pc);
      let dx = pc.x - al.ancora.x, dy = pc.y - al.ancora.y;
      // Linha de separação sozinha anda só na perpendicular a ela mesma: as
      // pontas continuam encostadas nas mesmas paredes (o ímã/alinhamento podia
      // empurrá-la uns centímetros de lado e abrir uma fresta, e aí o cômodo
      // "vazava" para o vizinho em certas posições).
      const so = al.chaves.length === 1 && al.chaves[0][0] === "a" ? orig.areas[+al.chaves[0].slice(1)] : null;
      // Parede sozinha: anda só de lado (perpendicular a ela), sem pular pela
      // grade; gruda de forma estável em alinhamentos. Shift = livre em 90°.
      const pw = al.chaves.length === 1 && al.chaves[0][0] === "p" ? orig.paredes[+al.chaves[0].slice(1)] : null;
      if (pw && !e.shiftKey && tpLen(pw)) {
        const l = tpLen(pw), nx = -(pw.b.y - pw.a.y) / l, ny = (pw.b.x - pw.a.x) / l;
        const livre = paraMundoLivre(devPx({ clientX: e.clientX + off.x, clientY: e.clientY + off.y }));
        const nCur = (livre.x - al.ancora.x) * nx + (livre.y - al.ancora.y) * ny;
        const nIma = [...imasDoCursor(pc, al.ancora, { x: nx, y: ny }), ...linhasParalelas({ x: nx, y: ny }, al.ancora, orig.paredes, g.ligMover)];
        const dn = eixoEstavel(g, "snapN", nCur, nIma, al.ancora.x * nx + al.ancora.y * ny);
        dx = nx * dn; dy = ny * dn;
        setHover({ x: r3(al.ancora.x + dx), y: r3(al.ancora.y + dy) });
      }
      let areasBase = orig.areas;
      if (so && so.tipo === "separador" && so.pts && so.pts.length === 2) {
        const [a0, b0] = so.pts, l = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1, nx = -(b0.y - a0.y) / l, ny = (b0.x - a0.x) / l;
        // anda pela grade do zoom (perto = passos pequenos) e gruda nas faces e
        // eixos das paredes paralelas e nas outras linhas de separação
        const livreS = paraMundoLivre(devPx({ clientX: e.clientX + off.x, clientY: e.clientY + off.y }));
        const nCurS = (livreS.x - al.ancora.x) * nx + (livreS.y - al.ancora.y) * ny;
        const outrasSep = orig.areas.filter((x) => x !== so && x.tipo === "separador" && x.pts && x.pts.length === 2).map((x) => ({ a: x.pts[0], b: x.pts[1], t: 0 }));
        const imas = [...imasDoCursor(pc, al.ancora, { x: nx, y: ny }), ...linhasParalelas({ x: nx, y: ny }, al.ancora, [...orig.paredes, ...outrasSep])];
        const dn = e.shiftKey ? dx * nx + dy * ny : eixoEstavel(g, "snapS", nCurS, imas, al.ancora.x * nx + al.ancora.y * ny);
        dx = nx * dn; dy = ny * dn;
        setHover({ x: r3(al.ancora.x + dx), y: r3(al.ancora.y + dy), ...(g.snapS != null ? { ima: true } : {}) });
        // ambiente cujo ponto de referência ficaria do outro lado (ou em cima) da
        // linha leva o ponto junto, para continuar do lado em que estava
        const lado = (q, desl) => (q.x - (a0.x + desl * nx)) * nx + (q.y - (a0.y + desl * ny)) * ny;
        areasBase = orig.areas.map((a) => {
          if (a.tipo !== "ambiente" || !a.ponto) return a;
          const antes = lado(a.ponto, 0); if (Math.abs(antes) < 1e-9) return a;
          const depois = lado(a.ponto, dn), sinal = antes > 0 ? 1 : -1;
          if (depois * sinal >= 0.2) return a;
          const empurra = sinal * 0.2 - depois;
          return { ...a, ponto: { x: r3(a.ponto.x + nx * empurra), y: r3(a.ponto.y + ny * empurra) } };
        });
      }
      const r = deslocar({ paredes: orig.paredes, areas: areasBase }, al.chaves, dx, dy);
      // paredes ligadas nas pontas seguem (Alt solta a ligação durante o arraste)
      const movidas = new Set(al.chaves.filter((k) => k[0] === "p").map((k) => +k.slice(1)));
      const lig = e.altKey ? { ps: r.paredes, seguiram: [] } : tpSeguirLigadas(orig.paredes, r.paredes, movidas, dx, dy);
      const perto = [...movidas, ...lig.seguiram].flatMap((i) => [orig.paredes[i], lig.ps[i]]);
      setParedes(lig.ps); setAreas(comAmbientes(lig.ps, r.areas, movidas.size ? perto : null));
      return;
    }
    if (al.tipo === "pontaCota") {
      // a ponta medida vai para o elemento onde soltar (gruda pelo ímã); a linha
      // de cota fica onde está e a cota segue reta (mesma direção)
      const c0 = orig.areas[al.ai]; if (!c0 || !c0.pts) return;
      const pc = pontoDoCursor(e, { ignorar: { area: al.ai, vertices: [al.k] }, base: c0.pts[1 - al.k] });
      setHover(pc);
      const np = limpo(pc), an = tpAngDaCota(c0), nx = -Math.sin(an), ny = Math.cos(an);
      const off = al.k === 0 ? Math.round(((c0.off || 0) + (c0.pts[0].x - np.x) * nx + (c0.pts[0].y - np.y) * ny) * 1000) / 1000 : (c0.off || 0);
      const { ref: _r, ...semRef } = c0; // prende de novo nos elementos das pontas
      setAreas(orig.areas.map((a, i) => (i === al.ai ? { ...semRef, ang: an, off, pts: c0.pts.map((q, k) => (k === al.k ? np : q)) } : a)));
      return;
    }
    if (al.tipo === "vertice") {
      const pts0 = orig.areas[al.ai].pts;
      const pc = pontoDoCursor(e, { ignorar: { area: al.ai, vertices: [al.k] }, base: pts0[(al.k - 1 + pts0.length) % pts0.length] });
      setHover(pc);
      setAreas(comAmbientes(orig.paredes, orig.areas.map((a, i) => (i === al.ai ? { ...a, pts: a.pts.map((q, k) => (k === al.k ? limpo(pc) : q)) } : a))));
    } else if (al.tipo === "lado") {
      const pts0 = orig.areas[al.ai].pts, k2 = (al.k + 1) % pts0.length, a = pts0[al.k], b = pts0[k2];
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l;
      const pc = pontoDoCursor(e, { ignorar: { area: al.ai, vertices: [al.k, k2] }, base: null });
      setHover(pc);
      const off = (pc.x - a.x) * nx + (pc.y - a.y) * ny; // o lado anda só na perpendicular a ele mesmo
      const novo = (q) => ({ x: r3(q.x + nx * off), y: r3(q.y + ny * off) });
      setAreas(comAmbientes(orig.paredes, orig.areas.map((ar, i) => (i === al.ai ? { ...ar, pts: ar.pts.map((q, k) => (k === al.k || k === k2 ? novo(pts0[k]) : q)) } : ar))));
    } else if (al.tipo === "ponta") {
      const w0 = orig.paredes[al.pi], outra = al.fim === "a" ? w0.b : w0.a;
      if (!g.ligPonta) g.ligPonta = al.solta ? [] : orig.paredes.map((w, i) => (i !== al.pi && ["a", "b"].some((f) => Math.hypot(w[f].x - w0[al.fim].x, w[f].y - w0[al.fim].y) < 2e-3) ? i : -1)).filter((i) => i >= 0);
      let pc = pontoDoCursor(e, { ignorar: { parede: al.pi, paredes: g.ligPonta }, base: outra, parede: true });
      // Esticar/encolher: a ponta anda na direção da própria parede (sem a
      // grade de 0,50 m puxar para o lado — era isso que fazia a parede
      // "tremer" com o mouse balançando). Afastando o cursor mais de ~25 px
      // da linha da parede, solta para girar livremente; Shift trava em 90°.
      let L0 = tpLen(w0) || 1, ux = (w0[al.fim].x - outra.x) / L0, uy = (w0[al.fim].y - outra.y) / L0;
      // parede quase no esquadro (até ~4°): esticar já endireita (anda no eixo
      // horizontal/vertical a partir da outra ponta)
      if (Math.min(Math.abs(ux), Math.abs(uy)) < Math.sin(4 * Math.PI / 180) && Math.min(Math.abs(ux), Math.abs(uy)) > 1e-6) { if (Math.abs(ux) > Math.abs(uy)) { ux = Math.sign(ux); uy = 0; } else { uy = Math.sign(uy); ux = 0; } }
      const livre = paraMundoLivre(devPx(e)), perpPx = Math.abs((livre.x - outra.x) * -uy + (livre.y - outra.y) * ux) * vista.current.s / (window.devicePixelRatio || 1);
      if (g.giroLivre ? perpPx < 8 : false) g.giroLivre = false;
      else if (!g.giroLivre && perpPx > 25) g.giroLivre = true;
      if (!g.giroLivre && !e.shiftKey) {
        const tCur = (livre.x - outra.x) * ux + (livre.y - outra.y) * uy;
        const tIma = [...imasDoCursor(pc, outra, { x: ux, y: uy }), ...cortesNoEixo(outra, { x: ux, y: uy }, orig.paredes, [al.pi, ...(g.ligPonta || [])])];
        const t = Math.max(0.05, eixoEstavel(g, "snapT", tCur, tIma, outra.x * ux + outra.y * uy));
        pc = { x: r3(outra.x + ux * t), y: r3(outra.y + uy * t), ...(pc.ima ? { ima: true } : {}) };
      } else if (g.giroLivre && !e.shiftKey) {
        // girando: até ~4° de horizontal/vertical, trava no esquadro (o ímã de
        // uma quina vizinha 2 ou 3 cm fora do prumo deixava a parede torta)
        const dx = pc.x - outra.x, dy = pc.y - outra.y, ang = Math.abs(Math.atan2(Math.min(Math.abs(dx), Math.abs(dy)), Math.max(Math.abs(dx), Math.abs(dy))));
        if (ang < 4 * Math.PI / 180 && Math.hypot(dx, dy) > 0.05) pc = Math.abs(dx) >= Math.abs(dy) ? { x: pc.x, y: outra.y } : { x: outra.x, y: pc.y };
      }
      setHover(pc);
      // portas/janelas ficam no mesmo lugar da planta quando se mexe a ponta "a"
      // (a posição delas é medida a partir dessa ponta)
      // a ponta leva junto as outras paredes ligadas nela (Alt solta)
      const p0 = w0[al.fim], ligadas = [];
      const novasP = orig.paredes.map((w, i) => {
        if (i === al.pi) return tpComPonta(w, al.fim, limpo(pc));
        if (e.altKey || al.solta) return w;
        let nw = w;
        for (const fim of ["a", "b"]) if (Math.hypot(w[fim].x - p0.x, w[fim].y - p0.y) < 2e-3) nw = tpComPonta(nw, fim, limpo(pc));
        if (nw !== w) ligadas.push(i);
        return nw;
      });
      setParedes(novasP); setAreas(comAmbientes(novasP, orig.areas, [w0, novasP[al.pi], ...ligadas.flatMap((i) => [orig.paredes[i], novasP[i]])]));
    }
  };
  // Dois dedos na planta: pinça aproxima/afasta e arrasta a vista (no celular
  // não há mais botões de zoom). Toque duplo (ou clique duplo) num lugar vazio,
  // com Selecionar, ajusta o desenho à tela.
  const toques = useRef(new Map()), pinca = useRef(null), posPinca = useRef(false), ultimoToque = useRef(null);
  const planDownT = (e) => {
    if (e.pointerType === "touch") {
      toques.current.set(e.pointerId, devPx(e));
      if (toques.current.size >= 2) {
        const g = gesto.current;
        if (g) { if (g.raf) cancelAnimationFrame(g.raf); clearTimeout(g.timer); if (g.grip && g.moveu && g.orig) { setParedes(g.orig.paredes); setAreas(g.orig.areas); } }
        gesto.current = null; setCaixa(null);
        const [a, b] = [...toques.current.values()];
        pinca.current = { d: Math.hypot(b.x - a.x, b.y - a.y) || 1, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, v: { ...vista.current } };
        posPinca.current = true; return;
      }
      if (posPinca.current) return;
      const agora = Date.now(), d = devPx(e), u = ultimoToque.current;
      ultimoToque.current = { t: agora, x: d.x, y: d.y };
      if (u && agora - u.t < 320 && Math.hypot(d.x - u.x, d.y - u.y) < 30 * (window.devicePixelRatio || 1) && ferramenta === "selecionar" && !elementoNoPonto(d)) { ultimoToque.current = null; ajustar(); return; }
    }
    planDown(e);
  };
  const planMoveT = (e) => {
    if (e.pointerType === "touch" && toques.current.has(e.pointerId)) {
      toques.current.set(e.pointerId, devPx(e));
      const pc = pinca.current;
      if (pc && toques.current.size >= 2) {
        const [a, b] = [...toques.current.values()], dd = Math.hypot(b.x - a.x, b.y - a.y) || 1, m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const s2 = Math.min(3000 * (window.devicePixelRatio || 1), Math.max(4, pc.v.s * dd / pc.d));
        const wx = (pc.m.x - pc.v.ox) / pc.v.s, wy = (pc.m.y - pc.v.oy) / pc.v.s;
        vista.current = { s: s2, ox: m.x - wx * s2, oy: m.y - wy * s2 }; desenharPlanta(); return true;
      }
      if (posPinca.current) return true;
    }
    return false;
  };
  const planUpT = (e) => {
    if (e.pointerType === "touch") {
      toques.current.delete(e.pointerId);
      if (toques.current.size < 2) pinca.current = null;
      if (posPinca.current) { if (!toques.current.size) posPinca.current = false; return; }
    }
    planUp(e);
  };
  const planDown = (e) => {
    const d = devPx(e);
    if (e.button === 0 && ferramenta === "selecionar") {
      // ponta da esquadria selecionada: arrastar muda a largura (como esticar parede)
      const rg = (e.pointerType === "touch" ? 16 : 9) * (window.devicePixelRatio || 1), ge = alcasEsq.current.find((q) => Math.abs(d.x - q.x) <= rg && Math.abs(d.y - q.y) <= rg);
      if (ge) {
        gesto.current = { x: d.x, y: d.y, x0: d.x, y0: d.y, moveu: false, grip: { tipo: "largEsq", id: ge.id, lado: ge.lado, chave: "o" + ge.id }, orig: { paredes, areas } };
        e.currentTarget.setPointerCapture(e.pointerId); return;
      }
      const eq = iconeEq.current;
      if (eq && Math.abs(d.x - eq.x) <= eq.r && Math.abs(d.y - eq.y) <= eq.r) {
        if (eq.centrada) avisar("Já está centralizada entre as paredes.");
        else if (editarAberturas([eq.id], (o) => ({ ...o, x: eq.x0 }))) avisar("Centralizada entre as paredes mais próximas.");
        return;
      }
      const cq = cotasClic.current.find((q) => Math.abs(d.x - q.x) <= q.r && Math.abs(d.y - q.y) <= q.r * 0.6);
      if (cq) {
        const rc = planRef.current.getBoundingClientRect(), k = planRef.current.width / rc.width;
        // sem o preventDefault, o mousedown que vem depois tira o foco do campo e ele fecha;
        // o campo fica sempre dentro da planta (senão o quadro rola para mostrá-lo)
        e.preventDefault();
        setEditCota({ x: Math.max(44, Math.min(rc.width - 44, cq.x / k)), y: Math.max(18, Math.min(rc.height - 18, cq.y / k)), lado: cq.lado, id: cq.id, parede: cq.parede, larg: cq.larg, txt: tpFmt(cq.d), t: Date.now() });
        return;
      }
      { const cp = !e.ctrlKey && !e.metaKey && !e.shiftKey && cortePerto(d);
        if (cp) { if (!sel.includes("x" + cp.i)) setSel(["x" + cp.i]); setVerCorte(cortes[cp.i].id); gesto.current = { x: d.x, y: d.y, x0: d.x, y0: d.y, moveu: false, grip: { tipo: "corte", chave: "x" + cp.i, i: cp.i, ponta: cp.ponta, p0: paraMundoLivre(d), c0: cortes[cp.i], cs0: cortes }, orig: { paredes, areas } }; e.currentTarget.setPointerCapture(e.pointerId); return; } }
      // cota: arrastar afasta/aproxima a linha (na perpendicular), como no Revit.
      // Vem antes do nome do ambiente: a linha é fina e o nome é um alvo grande.
      { const rg = (e.pointerType === "touch" ? 16 : 10) * (window.devicePixelRatio || 1), gq = escGrips.current.find((q) => Math.hypot(d.x - q.x, d.y - q.y) <= rg);
        if (gq) { gesto.current = { x: d.x, y: d.y, x0: d.x, y0: d.y, moveu: false, grip: { tipo: gq.tipo, ai: gq.ai, chave: "a" + gq.ai }, orig: { paredes, areas } }; e.currentTarget.setPointerCapture(e.pointerId); return; } }
      const re = !e.ctrlKey && !e.metaKey && !e.shiftKey && rotulosEsq.current.find((r) => { const dx = d.x - r.x, dy = d.y - r.y, u = dx * Math.cos(r.ang) + dy * Math.sin(r.ang), nn = -dx * Math.sin(r.ang) + dy * Math.cos(r.ang); return Math.abs(u) <= r.meiaW && Math.abs(nn) <= r.meiaH; });
      if (re) {
        gesto.current = { x: d.x, y: d.y, x0: d.x, y0: d.y, moveu: false, grip: { tipo: "rotEsq", chave: "o" + re.id, id: re.id, ang: re.ang, n: re.n, p0: paraMundoLivre(d) }, orig: { paredes, areas } };
        e.currentTarget.setPointerCapture(e.pointerId); return;
      }
      const rp = !e.ctrlKey && !e.metaKey && !e.shiftKey && rotParedeNoPonto(d);
      if (rp && paredes[rp.i]) {
        gesto.current = { x: d.x, y: d.y, x0: d.x, y0: d.y, moveu: false, grip: { tipo: "rotParede", chave: "l" + rp.i, i: rp.i, ang: rp.ang, p0: paraMundoLivre(d) }, orig: { paredes, areas } };
        e.currentTarget.setPointerCapture(e.pointerId); return;
      }
      const pk = !e.ctrlKey && !e.metaKey && !e.shiftKey && pontaCotaNoPonto(d);
      if (pk) {
        if (!sel.includes(pk.chave)) setSel([pk.chave]);
        gesto.current = { x: d.x, y: d.y, x0: d.x, y0: d.y, moveu: false, grip: pk, orig: { paredes, areas } };
        e.currentTarget.setPointerCapture(e.pointerId); return;
      }
      const kc = !e.ctrlKey && !e.metaKey && !e.shiftKey && cotaNoPonto(d);
      if (kc) {
        gesto.current = { x: d.x, y: d.y, x0: d.x, y0: d.y, moveu: false, grip: { tipo: "cota", chave: kc, ai: +kc.slice(1), p0: paraMundoLivre(d), fr0: ((cotasDes.current.find((c) => c.ai === +kc.slice(1)) || {}).fr) }, orig: { paredes, areas } };
        e.currentTarget.setPointerCapture(e.pointerId); return;
      }
      // nome do ambiente: apertar e arrastar move o nome; clicar de novo nele
      // (já selecionado) abre a edição do nome. A área não se edita: é calculada.
      const rq = !e.ctrlKey && !e.metaKey && !e.shiftKey && [...rotulosClic.current].reverse().find((q) => d.x >= q.x0 && d.x <= q.x1 && d.y >= q.y0 && d.y <= q.y1);
      if (rq && areas[rq.ai]) {
        const ja = sel.length === 1 && sel[0] === "a" + rq.ai;
        if (!ja) setSel(["a" + rq.ai]);
        gesto.current = { x: d.x, y: d.y, x0: d.x, y0: d.y, moveu: false, grip: { tipo: "rotulo", chave: "a" + rq.ai, ai: rq.ai, ja, off: desvioCliente(tpRotuloAmb(areas[rq.ai]), e) }, orig: { paredes, areas } };
        e.currentTarget.setPointerCapture(e.pointerId); return;
      }
      // painel da estrutura aberto: pilar e viga vêm antes da ponta da parede (o pilar de canto fica em cima dela)
      const kEst = estAberta ? elementoNoPonto(d) : null, ehEst = !!kEst && kEst[0] === "e";
      const al = ehEst ? null : alcaNoPonto(d) || (!e.ctrlKey && !e.metaKey && !e.shiftKey ? pontaPerto(d) : null);
      if (al) {
        if (al.chave && !sel.includes(al.chave)) setSel([al.chave]);
        gesto.current = { x: d.x, y: d.y, x0: d.x, y0: d.y, moveu: false, grip: al, orig: { paredes, areas } }; e.currentTarget.setPointerCapture(e.pointerId); return;
      }
      // Arrastar uma parede ou linha de separação (ou uma área já selecionada)
      // move o elemento — e o que estiver selecionado junto. Os ambientes em
      // volta refazem a área sozinhos. Ctrl/Shift continuam sendo seleção.
      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !ehEst) {
        const k = elementoNoPonto(d);
        if (k && k[0] === "o") {
          const loc = tpAcharAbertura(paredes, k.slice(1));
          if (loc) {
            const L = tpLen(loc.w) || 1, c = { x: loc.w.a.x + (loc.w.b.x - loc.w.a.x) / L * loc.o.x, y: loc.w.a.y + (loc.w.b.y - loc.w.a.y) / L * loc.o.x };
            gesto.current = { x: d.x, y: d.y, x0: d.x, y0: d.y, moveu: false, grip: { tipo: "abertura", chave: k, id: loc.o.id, off: desvioCliente(c, e) }, orig: { paredes, areas } };
            e.currentTarget.setPointerCapture(e.pointerId); return;
          }
        }
        const linha = k && (k[0] === "p" || (areas[+k.slice(1)] && areas[+k.slice(1)].tipo === "separador"));
        if (k && (linha || sel.includes(k))) {
          const chaves = sel.includes(k) ? sel : [k];
          const pm = paraMundoLivre(d), idx = +k.slice(1);
          const cands = k[0] === "p" ? [paredes[idx].a, paredes[idx].b] : (areas[idx].tipo === "escada" || areas[idx].tipo === "peca" || tpEhLum(areas[idx]) ? [{ x: areas[idx].x, y: areas[idx].y }] : (areas[idx].pts || []));
          const ancoraPt = cands.reduce((m, q) => (Math.hypot(q.x - pm.x, q.y - pm.y) < Math.hypot(m.x - pm.x, m.y - pm.y) ? q : m), cands[0]);
          gesto.current = { x: d.x, y: d.y, x0: d.x, y0: d.y, moveu: false, grip: { tipo: "mover", chave: k, chaves, ancora: ancoraPt, off: desvioCliente(ancoraPt, e) }, orig: { paredes, areas } };
          e.currentTarget.setPointerCapture(e.pointerId); return;
        }
      }
    }
    if (e.button === 1) { const agora = Date.now(); if (agora - meioClique.current < 350) { ajustar(); meioClique.current = 0; return; } meioClique.current = agora; }
    const g = { x: d.x, y: d.y, x0: d.x, y0: d.y, moveu: false, panear: e.button === 1 || e.button === 2 || ferramenta === "mover", direito: e.button === 2, shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, menu: false };
    // Com uma ferramenta de desenho ativa e nenhum traço em andamento, apertar
    // em cima de uma parede ou linha de separação e ARRASTAR move o elemento
    // (sem precisar trocar para Selecionar). Só clicar continua desenhando.
    if (e.button === 0 && ferramenta !== "selecionar" && ferramenta !== "mover" && ferramenta !== "ambiente" && ferramenta !== "esquadria" && ferramenta !== "cota" && ferramenta !== "escada" && ferramenta !== "peca" && ferramenta !== "luz" && ferramenta !== "distribuir" && ferramenta !== "interruptor" && ferramenta !== "corte" && !poli.length && !ancora) {
      const k = elementoNoPonto(d);
      const idx = k ? +k.slice(1) : -1;
      if (k && (k[0] === "p" || (areas[idx] && areas[idx].tipo === "separador"))) {
        const pm = paraMundoLivre(d), cands = k[0] === "p" ? [paredes[idx].a, paredes[idx].b] : areas[idx].pts;
        const anc = cands.reduce((m, q) => (Math.hypot(q.x - pm.x, q.y - pm.y) < Math.hypot(m.x - pm.x, m.y - pm.y) ? q : m), cands[0]);
        g.candMover = { tipo: "mover", chave: k, chaves: [k], ancora: anc, off: desvioCliente(anc, e) };
      }
      const pp = pontaPerto(d); // apertar na ponta e arrastar estica (só clicar continua desenhando dali)
      if (pp) g.candMover = pp;
    }
    // toque longo (celular) = botão direito
    if (e.pointerType === "touch") {
      const cx = e.clientX, cy = e.clientY;
      g.timer = setTimeout(() => { if (gesto.current === g && !g.moveu) { g.menu = true; abrirMenuCtx(cx, cy, elementoNoPonto(d), paraMundoLivre(d)); } }, 550);
    }
    gesto.current = g;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const planMove = (e) => {
    const g = gesto.current, d = devPx(e);
    if (g) {
      const lim = (g.grip ? 3 : 6) * (window.devicePixelRatio || 1);
      if (!g.moveu && Math.hypot(d.x - g.x0, d.y - g.y0) > lim) { g.moveu = true; clearTimeout(g.timer); }
      if (!g.grip && g.candMover && g.moveu && !g.panear) { g.grip = g.candMover; g.orig = { paredes, areas }; setSel([g.candMover.chave]); setInicio(null); }
      if (g.grip) {
        // junta os movimentos num quadro de tela só (o mouse manda mais
        // eventos do que a tela consegue desenhar)
        if (g.moveu) {
          g.ultimo = { clientX: e.clientX, clientY: e.clientY, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey };
          // processa no quadro seguinte e renderiza na hora (flushSync): o
          // elemento é desenhado no mesmo quadro em que a tela vai pintar,
          // sem esperar o React agendar (antes ficava 1–2 quadros atrás do cursor)
          if (!g.raf) g.raf = requestAnimationFrame(() => { g.raf = 0; if (gesto.current === g && g.ultimo) { const ev = g.ultimo; try { tpFlushSync(() => arrastarAlca(ev, g)); } catch (err) { arrastarAlca(ev, g); } } });
        }
        return;
      }
      if (g.menu) return;
      if (g.moveu) {
        if (g.panear || ferramenta !== "selecionar") {
          const v = vista.current; vista.current = { ...v, ox: v.ox + d.x - g.x, oy: v.oy + d.y - g.y }; g.x = d.x; g.y = d.y; desenharPlanta(); return;
        }
        setCaixa({ x0: g.x0, y0: g.y0, x1: d.x, y1: d.y }); return;
      }
    }
    if (ferramenta === "parede" || ferramenta === "separador" || ferramenta === "cota" || ferramenta === "escada" || ferramenta === "corte" || ferramenta === "distribuir" || tpEhPoli(ferramenta)) setHover(pontoDoCursor(e));
    if (ferramenta === "estPilar" || ferramenta === "estViga" || ferramenta === "estMover") setHover(estIma(paraMundoLivre(devPx(e))));
    if (ferramenta === "esquadria") setPreviaEsq(previaEsqEm(paraMundoLivre(d)));
    if (ferramenta === "peca") setPreviaPeca({ tipo: "peca", peca: novaPeca, ...tpEncaixarPeca(paredes, paraMundoLivre(d), novaPeca) });
    if (ferramenta === "luz") { const q = paraMundoLivre(d), f = novaLuz === "arandela" ? tpEncaixarNaFace(paredes, q) : null; setPreviaLum({ tipo: "luz", tipoLuz: novaLuz === "fita" ? "spot" : novaLuz, x: q.x, y: q.y, ...(f && f.naParede ? { x: f.x, y: f.y, ang: f.ang } : {}), cmd: (ambienteEm(q) || {}).cmdSug || "" }); }
    if (ferramenta === "interruptor") { const q = paraMundoLivre(d), f = tpEncaixarNaFace(paredes, q); setPreviaLum({ tipo: "interruptor", ...f, cmd: (ambienteEm(f.naParede ? { x: f.x + Math.cos(f.ang) * 0.1, y: f.y + Math.sin(f.ang) * 0.1 } : q) || {}).cmdSug || "" }); }
  };
  const planUp = (e) => {
    const g = gesto.current; gesto.current = null;
    if (!g) return;
    clearTimeout(g.timer);
    if (g.grip && g.grip.tipo === "corte") { if (g.raf) { cancelAnimationFrame(g.raf); g.raf = 0; } if (g.moveu && g.ultimo) { arrastarAlca(g.ultimo, g); registrar({ cortes: g.grip.cs0 }); } setHover(null); return; }
    if (g.grip) {
      // movimento que ainda esperava o próximo quadro: aplica já, para a
      // posição final ser exatamente onde o botão foi solto
      if (g.raf) { cancelAnimationFrame(g.raf); g.raf = 0; }
      // posição final com tudo recalculado (ambientes e análise)
      if (g.moveu && g.ultimo) { g.forcarAmb = true; arrastarAlca(g.ultimo, g); }
      if (g.moveu) registrar(g.orig);
      else if (g.grip.tipo === "mover" || g.grip.tipo === "abertura" || g.grip.tipo === "cota" || g.grip.tipo === "pontaCota" || g.grip.tipo === "rotParede" || g.grip.tipo === "rotEsq") aplicarSelecao([g.grip.chave], g); // só clicou: seleciona
      else if (g.grip.tipo === "rotulo" && g.grip.ja) abrirEditNome(g.grip.ai, e); // clicou no nome já selecionado: edita
      setHover(null); return;
    }
    if (g.menu) return;
    if (g.direito && !g.moveu) { abrirMenuCtx(e.clientX, e.clientY, elementoNoPonto(devPx(e)), paraMundoLivre(devPx(e))); return; }
    if (g.moveu) {
      if (!g.panear && ferramenta === "selecionar" && caixa) {
        const a = paraMundoLivre({ x: caixa.x0, y: caixa.y0 }), b = paraMundoLivre({ x: caixa.x1, y: caixa.y1 });
        const r = { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) };
        const cruzando = caixa.x1 < caixa.x0;
        const dentro = (p) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;
        const achadas = [];
        if (!emLum) paredes.forEach((w, i) => { if (cruzando ? segCruzaRet(w.a, w.b, r) : (dentro(w.a) && dentro(w.b))) achadas.push("p" + i); });
        if (!emLum) paredes.forEach((w) => { const L = tpLen(w); if (L) for (const o of tpAbsVisiveis(w)) if (dentro({ x: w.a.x + (w.b.x - w.a.x) / L * o.x, y: w.a.y + (w.b.y - w.a.y) / L * o.x })) achadas.push("o" + o.id); });
        areas.forEach((ar, i) => {
          const pts = ar.pts || [];
          if ((ar.tipo === "separador" || ar.tipo === "cota") && pts.length === 2) { if (cruzando ? segCruzaRet(pts[0], pts[1], r) : (dentro(pts[0]) && dentro(pts[1]))) achadas.push("a" + i); return; }
          if (ar.tipo === "escada") { if (tpEscadaGeo(ar).contorno.some(dentro)) achadas.push("a" + i); return; }
          if (ar.tipo === "peca") { if (!emLum && tpPecaContorno(ar).some(dentro)) achadas.push("a" + i); return; }
          if (tpEhLum(ar)) { if (emLum && dentro(ar)) achadas.push("a" + i); return; }
          if (emLum) return;
          if (pts.length < 3) return;
          const ok = cruzando
            ? pts.some((p, k) => segCruzaRet(p, pts[(k + 1) % pts.length], r)) || tpDentroPoli({ x: r.x0, y: r.y0 }, pts)
            : pts.every(dentro);
          if (ok) achadas.push("a" + i);
        });
        aplicarSelecao(achadas, g);
      }
      setCaixa(null); return;
    }
    if (g.panear) return;
    if (ferramenta === "selecionar") {
      const k = elementoNoPonto(devPx(e));
      if (!k) { if (!g.shift && !g.ctrl) setSel([]); return; }
      aplicarSelecao([k], g);
      return;
    }
    if (ferramenta === "ambiente") { inserirAmbienteEm(paraMundoLivre(devPx(e))); return; }
    if (ferramenta === "estPilar") {
      const q = estIma(paraMundoLivre(devPx(e))); if (q.pilar) { avisar(`Já tem o ${q.pilar} aí.`); return; }
      const Pp = { ...ES_PADRAO, ...(estrutura.params || {}) }.pilar;
      mudarEdicoes((l) => [...l, { tipo: "pilar+", x: q.x, y: q.y, b: Pp.b || 0.19, h: Pp.h || 0.19 }]); avisar(isMobile ? "Pilar inserido. Toque para inserir outro; Selecionar termina." : "Pilar inserido. Clique para inserir outro; Esc termina."); return;
    }
    if (ferramenta === "estViga") {
      const q = estIma(paraMundoLivre(devPx(e))); setHover(q);
      if (!inicio) { setInicio({ x: q.x, y: q.y }); return; }
      if (Math.hypot(q.x - inicio.x, q.y - inicio.y) < 0.3) return;
      mudarEdicoes((l) => [...l, { tipo: "viga+", a: inicio, b: { x: q.x, y: q.y } }]); setInicio(null); avisar(isMobile ? "Viga inserida. Toque o início de outra; Selecionar termina." : "Viga inserida. Clique o início de outra; Esc termina."); return;
    }
    if (ferramenta === "estMover") {
      const ea = estPorPav[pavAtivo], pl = ea && estMover && ea.pilares.find((x) => x.id === estMover);
      const q = estIma(paraMundoLivre(devPx(e)));
      if (pl && !(q.pilar && q.pilar !== pl.id)) { estPilarMover(pl, q); avisar(`${pl.id} movido.`); }
      else if (q.pilar) avisar(`Já tem o ${q.pilar} aí.`);
      setEstMover(null); setFerramenta("selecionar"); return;
    }
    if (ferramenta === "distribuir") {
      // 1º clique: começo do trecho (ou canto da área); 2º: o fim, e os pontos entram
      const pc = pontoDoCursor(e), p2 = limpo(pc); setHover(pc);
      if (!inicio) { setInicio(p2); return; }
      if (colocarDistribuidos(inicio, p2)) setInicio(null);
      return;
    }
    if (ferramenta === "luz" || ferramenta === "interruptor") {
      // cada clique põe um ponto; a letra do comando vem do cômodo (a que ele já usa, ou a próxima livre)
      const q = paraMundoLivre(devPx(e)), f = ferramenta === "interruptor" || novaLuz === "arandela" ? tpEncaixarNaFace(paredes, q) : { x: Math.round(q.x * 1000) / 1000, y: Math.round(q.y * 1000) / 1000 };
      const am = ambienteEm(f.naParede ? { x: f.x + Math.cos(f.ang) * 0.1, y: f.y + Math.sin(f.ang) * 0.1 } : f);
      const cmd = (am && am.cmdSug) || letraLivre(), id = (ferramenta === "luz" ? "lz" : "it") + Date.now().toString(36);
      const tl = novaLuz === "fita" ? "spot" : novaLuz;
      const novo = ferramenta === "luz" ? { tipo: "luz", id, tipoLuz: tl, x: f.x, y: f.y, ...(f.naParede ? { ang: f.ang } : {}), va: TP_TIPOS_LUZ[tl].va, cmd: String(cmd).split(",")[0], amb: am ? am.a.id || null : null }
        : { tipo: "interruptor", id, x: f.x, y: f.y, ang: f.ang, cmd, paralelo: false, amb: am ? am.a.id || null : null };
      mudar(null, [...areas, novo]); setPreviaLum(null);
      avisar(`${ferramenta === "luz" ? "Ponto de luz" : "Interruptor"} "${cmd}"${am ? ` em ${am.a.nome || "ambiente"}` : ""}${ferramenta === "interruptor" && !f.naParede ? " (sem parede perto)" : ""}. Clique para pôr outro; Esc volta a selecionar.`);
      return;
    }
    if (ferramenta === "peca") {
      // cada clique põe uma peça, encostada na parede mais próxima (a ferramenta continua ativa)
      const enc = tpEncaixarPeca(paredes, paraMundoLivre(devPx(e)), novaPeca);
      let nova = { tipo: "peca", id: "pc" + Date.now().toString(36), peca: novaPeca, x: enc.x, y: enc.y, ang: enc.ang };
      if (novaPeca === "chuveiro" && enc.parede >= 0) { const r = tpPecaVao(paredes, nova); if (r && r.larg <= 1.6) nova = { ...nova, ...r, vao: true }; }
      mudar(null, [...areas, nova]); setPreviaPeca(null);
      avisar(`${tpPecaDef(novaPeca).nome}: ${enc.parede < 0 ? "sem parede perto, ficou onde clicou" : enc.cobre ? "encostou na parede, mas fica na frente de porta ou janela (não há trecho livre onde caiba)" : "encostou na parede"}. Clique para pôr outra; Esc volta a selecionar.`);
      return;
    }
    if (ferramenta === "escada") {
      // 1º clique: pé do primeiro degrau (no caracol, o centro); 2º: direção em que sobe
      const pc = pontoDoCursor(e), p2 = limpo(pc); setHover(pc);
      if (!inicio) { setInicio(p2); return; }
      if (Math.hypot(p2.x - inicio.x, p2.y - inicio.y) < 0.05) return;
      const nova = { tipo: "escada", id: "esc" + Date.now().toString(36), ...novaEscada, x: inicio.x, y: inicio.y, ang: r3(Math.atan2(p2.y - inicio.y, p2.x - inicio.x)), altura: alturaEscada() };
      const idx = areas.length;
      mudar(null, [...areas, nova]); setInicio(null); setFerramenta("selecionar"); setTimeout(() => setSel(["a" + idx]), 0);
      const g = tpEscadaGeo(nova);
      avisar(`Escada ${TP_ESCADA_FORMAS.find((f) => f.id === nova.forma).rotulo.toLowerCase()}: ${g.n} degraus de ${tpFmt(g.esp * 100, 1)} cm, piso ${tpFmt(g.piso * 100, 1)} cm.`);
      return;
    }
    if (ferramenta === "corte") {
      const p2 = limpo(pontoDoCursor(e)); setHover(pontoDoCursor(e));
      if (!inicio) { setInicio(p2); return; }
      if (Math.hypot(p2.x - inicio.x, p2.y - inicio.y) < 0.3) return;
      const nv = { id: "ct" + Date.now().toString(36), nome: tpProximaLetraCorte(cortes), a: inicio, b: p2, lado: 1, prof: 15 };
      registrar(); setCortes([...cortes, nv]); setVerCorte(nv.id); setInicio(null); setFerramenta("selecionar");
      setTimeout(() => setSel(["x" + cortes.length]), 0);
      if (modo !== "corte") setModo("corte");
      avisar(`Corte ${tpNomeCorte(nv)} criado. As setas mostram para onde se olha; “Inverter direção” no painel troca o lado.`);
      return;
    }
    if (ferramenta === "cota") {
      // 1º e 2º cliques: os pontos medidos; 3º: onde fica a linha de cota
      const pc = pontoDoCursor(e), p2 = limpo(pc); setHover(pc);
      if (ancora && ancora.cotaB) {
        // reta: horizontal/vertical (ou na direção da parede oblíqua), nunca na diagonal entre os pontos
        const a = ancora.cotaA, b = ancora.cotaB, ang = tpAnguloCota(a, b, p2, paredes);
        const off = Math.round((-(p2.x - a.x) * Math.sin(ang) + (p2.y - a.y) * Math.cos(ang)) * 1000) / 1000;
        mudar(null, [...areas, { tipo: "cota", pts: [a, b], off, ang }]); setAncora(null); return;
      }
      if (!inicio) { setInicio(p2); return; }
      if (p2.x === inicio.x && p2.y === inicio.y) return;
      setAncora({ cotaA: inicio, cotaB: p2 }); setInicio(null); return;
    }
    if (ferramenta === "esquadria") { setDigitado(""); colocarEsquadria(previaEsqEm(paraMundoLivre(devPx(e)))); return; }
    if (ferramenta === "separador") {
      const p2 = limpo(pontoDoCursor(e)); setHover(pontoDoCursor(e));
      if (!inicio) { setInicio(p2); return; }
      if (p2.x === inicio.x && p2.y === inicio.y) return;
      const novaLinha = { tipo: "separador", pts: [inicio, p2] };
      mudar(null, [...areas, novaLinha]);
      // Linha de separação é um trecho só, de parede a parede. Não continua
      // encadeada: antes o traço seguia "vivo" a partir da ponta, e o próximo
      // clique (por exemplo, ao tentar arrastar a linha) criava outra linha.
      setInicio(null);
      if (dividir && areas[dividir.ai] && areas[dividir.ai].tipo === "ambiente") {
        const amb = areas[dividir.ai], seps = [...separadoresAtuais(), { a: inicio, b: p2 }];
        const detA = tpDetectarAmbiente(paredes, amb.ponto, seps);
        if (detA && !detA.aberto && tpAreaPoli(detA.pts) < tpAreaPoli(amb.pts) - 0.05) {
          // acha um ponto da parte que sobrou e detecta o novo ambiente
          let achou = null, tentativas = 0;
          const xs = amb.pts.map((q) => q.x), ys = amb.pts.map((q) => q.y);
          for (let y = Math.min(...ys) + 0.15; y < Math.max(...ys) && !achou && tentativas < 25; y += 0.25)
            for (let x = Math.min(...xs) + 0.15; x < Math.max(...xs) && !achou && tentativas < 25; x += 0.25) {
              const q = { x, y };
              if (!tpDentroPoli(q, amb.pts) || tpDentroPoli(q, detA.pts)) continue;
              tentativas++;
              const detB = tpDetectarAmbiente(paredes, q, seps);
              if (detB && !detB.aberto) achou = { det: detB, q };
            }
          setDividir(null); setInicio(null); setFerramenta("selecionar");
          if (achou) setNovoAmbiente({ pts: achou.det.pts, ponto: { x: r3(achou.q.x), y: r3(achou.q.y) }, nome: "" });
        }
      }
      return;
    }
    const pc = pontoDoCursor(e); setHover(pc); setDigitado("");
    const p = limpo(pc);
    const ehAreaTool = tpEhPoli(ferramenta);
    if ((ferramenta === "parede" || ehAreaTool) && modoTraco === "retangulo") {
      if (!ancora || !ancora.ret) { setAncora({ ret: p }); return; }
      concluirRet(ancora.d1 ? cantoRet("") : p);
      return;
    }
    if ((ferramenta === "parede" || ehAreaTool) && modoTraco === "arco") {
      const ini = ferramenta === "parede" ? inicio : poli[poli.length - 1];
      if (!ini) { if (ferramenta === "parede") setInicio(p); else setPoli([p]); return; }
      if (!ancora || !ancora.arcoFim) { if (p.x === ini.x && p.y === ini.y) return; setAncora({ arcoIni: ini, arcoFim: p }); return; }
      const arc = tpArco3(ancora.arcoIni, ancora.arcoFim, p);
      if (ferramenta === "parede") {
        let ant = ancora.arcoIni; const novas = [];
        const idCurva = Date.now().toString(36);
        for (const q of arc.pts) { novas.push({ a: ant, b: q, t: espM, h: altM, ...(arc.pts.length > 1 ? { curva: idCurva } : {}) }); ant = q; }
        mudar([...paredes, ...novas]); setInicio(ancora.arcoFim);
      } else setPoli([...poli, ...arc.pts]);
      setAncora(null);
      return;
    }
    if (ferramenta === "parede") {
      if (!inicio) { setInicio(p); return; }
      if (p.x === inicio.x && p.y === inicio.y) return;
      mudar([...paredes, { a: inicio, b: p, t: espM, h: altM }]);
      setInicio(p);
      return;
    }
    if (tpEhPoli(ferramenta)) {
      if (poli.length >= 3 && p.x === poli[0].x && p.y === poli[0].y) { finalizarPoli(); return; }
      const ult = poli[poli.length - 1];
      if (ult && ult.x === p.x && ult.y === p.y) return;
      setPoli([...poli, p]);
    }
  };

  // ---------- gestos do 3D: arrastar gira, clique seleciona ----------
  const drag = useRef(null);
 // Vistas prontas do 3D (como no SketchUp/Revit): topo, frente, fundo,
  // esquerda, direita e a perspectiva. Gira suave até a vista e enquadra a casa.
  // Frente = olhando do lado de baixo da planta para cima.
  const animVista = useRef(0);
  // legenda do modo Quantitativo: totais de cada etapa nos pavimentos do 3D, e o que a peça selecionada é
  const qtdDados = useMemo(() => {
    if (!modoQtd) return null;
    const tot = {}, porPav = {};
    for (const p of pavsOrd) {
      if (vis3d === "so" && p.id !== pavAtivo) continue;
      if (vis3d === "ate" && p.nivel > pavAt.nivel + 1e-6) continue;
      const d = p.id === pavAtivo ? { paredes, areas } : visDe(dadosDe(p.id));
      const r = tpClassificarQtd(d.paredes || [], d.areas || [], { reforma: ehReforma }); porPav[p.id] = r.cls;
      for (const [k, v] of Object.entries(r.totais)) tot[k] = (tot[k] || 0) + v;
    }
    return { tot, porPav };
  }, [modoQtd, paredes, areas, dadosPav, pavimentos, pavAtivo, vis3d, ehReforma]); // eslint-disable-line react-hooks/exhaustive-deps
  const legendaQtd = (() => {
    if (!modoQtd || !qtdDados) return null;
    const hex = (c) => "#" + c.toString(16).padStart(6, "0");
    const cls = qtdDados.porPav[pavAtivo] || new Map();
    let info = null;
    if (sel.length === 1) { const k = sel[0]; info = k[0] === "e" ? { etapa: "estrutura", txt: "Peça da estrutura (pilar, viga, fundação)", conta: true } : cls.get(`${k}|piso`) ? [cls.get(`${k}|piso`), cls.get(`${k}|contrapiso`)].filter(Boolean) : cls.get(k) || null; }
    const lista = Array.isArray(info) ? info : info ? [info] : [];
    const etapas = TP_QTD_ETAPAS.filter((e) => qtdDados.tot[e.id] > 0 || (e.id === "estrutura" && estrutura.ativa && estrutura.mostrar !== false));
    const fmtV = (e) => (e.id === "estrutura" ? "" : e.un === "m²" ? `${tpFmt(qtdDados.tot[e.id] || 0)} m²` : `${Math.round(qtdDados.tot[e.id] || 0)} ${e.un}`);
    return (
      <div data-tp-qtd-legenda="1" style={{ position: "absolute", right: 8, top: isMobile ? 56 : 52, zIndex: 2, display: "flex", background: "rgba(255,255,255,0.94)", border: "1px solid #e5e7eb", borderRadius: 10, boxShadow: "0 1px 3px rgba(17,24,39,0.06)", flexDirection: "column", alignItems: "stretch", gap: 2, padding: "8px 10px", width: isMobile ? (qtdLegAberta ? 220 : 190) : 250, maxHeight: "calc(100% - 120px)", overflowY: "auto" }}>
        <button data-tp-qtd-recolher="1" onClick={() => setQtdLegAberta((x) => !x)} aria-expanded={qtdLegAberta}
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", border: "none", background: "none", padding: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 12.5, fontWeight: 700, color: "#111827", minHeight: 24 }}>
          <span>Quantitativo da obra</span><span style={{ fontSize: 11, color: "#6b7280", transform: qtdLegAberta ? "rotate(90deg)" : "none" }}>›</span>
        </button>
        {qtdLegAberta && <>
        <div style={{ fontSize: 11, color: "#6b7280", lineHeight: 1.35, marginBottom: 4 }}>{ehReforma ? "Reforma: só o novo entra; o existente que fica aparece apagado." : "Cada peça na cor da etapa em que entra no orçamento; o que não entra fica apagado."} Clique numa etapa para apagar ou acender.</div>
        {etapas.map((e) => { const off = qtdOcultas.includes(e.id); return (
          <button key={e.id} data-tp-qtd-etapa={e.id} onClick={() => setQtdOcultas((xs) => (xs.includes(e.id) ? xs.filter((x) => x !== e.id) : [...xs, e.id]))} aria-pressed={!off}
            style={{ display: "flex", alignItems: "center", gap: 8, border: "none", background: "none", padding: "4px 2px", cursor: "pointer", fontFamily: "inherit", textAlign: "left", opacity: off ? 0.4 : 1, minHeight: 28 }}>
            <span style={{ width: 12, height: 12, borderRadius: 3, background: hex(e.cor), flex: "none", border: "1px solid rgba(0,0,0,0.15)" }} />
            <span style={{ flex: 1, minWidth: 0, fontSize: 12, color: "#111827", textDecoration: off ? "line-through" : "none" }}>{e.nome}</span>
            <span style={{ fontSize: 12, color: "#374151", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{fmtV(e)}</span>
          </button>); })}
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 2px", fontSize: 12, color: "#6b7280" }}>
          <span style={{ width: 12, height: 12, borderRadius: 3, background: "rgba(203,210,218,0.35)", flex: "none", border: "1px dashed #9ca3af" }} />Fora do orçamento
        </div>
        </>}
        {lista.length > 0 && (
          <div data-tp-qtd-info="1" style={{ marginTop: 6, borderTop: "1px solid #e5e7eb", paddingTop: 6, fontSize: 12, lineHeight: 1.4, color: "#111827" }}>
            {lista.map((x, j) => (
              <div key={j}>{x.conta ? <><b>Entra em {(TP_QTD_ETAPAS.find((e) => e.id === x.etapa) || {}).nome || "orçamento"}:</b> {x.txt}</> : <><b style={{ color: "#b45309" }}>Fora do orçamento:</b> {x.txt} — {x.motivo}</>}</div>
            ))}
          </div>
        )}
        {sel.length === 0 && qtdLegAberta && <div style={{ marginTop: 4, fontSize: 11, color: "#9ca3af" }}>Clique numa peça para ver em que etapa ela entra.</div>}
      </div>
    );
  })();
  const VISTAS_3D = [
    { id: "topo", rot: "Topo", theta: Math.PI / 2, phi: 0.05 },
    { id: "frente", rot: "Frente", theta: Math.PI / 2, phi: Math.PI / 2 - 0.02 },
    { id: "fundo", rot: "Fundo", theta: -Math.PI / 2, phi: Math.PI / 2 - 0.02 },
    { id: "esq", rot: "Esq.", theta: Math.PI, phi: Math.PI / 2 - 0.02 },
    { id: "dir", rot: "Dir.", theta: 0, phi: Math.PI / 2 - 0.02 },
    { id: "persp", rot: "3D", theta: -0.7, phi: 0.9 },
  ];
  const irVista3d = (v) => {
    const T = three.current; if (!T) return;
    const b = limites(), tam = Math.max(b.x1 - b.x0, b.y1 - b.y0, 4);
    let alt = 3; for (const p of pavsOrd) alt = Math.max(alt, (p.nivel || 0) + Math.max(0, ...((dadosDe(p.id).paredes || []).map((w) => w.h || 0))));
    const ini = { theta: T.theta, phi: T.phi, dist: T.dist, alvo: T.alvo || { x: 0, y: 1, z: 0 } };
    let dth = v.theta - ini.theta; while (dth > Math.PI) dth -= 2 * Math.PI; while (dth < -Math.PI) dth += 2 * Math.PI;
    const fim = { theta: ini.theta + dth, phi: v.phi, dist: Math.max(10, v.id === "persp" ? tam * 1.6 : (Math.max(tam, alt * 1.6) / 2 + 2) / Math.tan(20 * Math.PI / 180)), alvo: { x: 0, y: v.id === "topo" ? 0 : alt / 2, z: 0 } };
    const t0 = performance.now(), dur = 380, id = ++animVista.current;
    const passo = (agora) => {
      if (id !== animVista.current || !three.current) return;
      const t = Math.min(1, (agora - t0) / dur), k = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const L = (a, b2) => a + (b2 - a) * k;
      T.theta = L(ini.theta, fim.theta); T.phi = L(ini.phi, fim.phi); T.dist = L(ini.dist, fim.dist);
      T.alvo = { x: L(ini.alvo.x, fim.alvo.x), y: L(ini.alvo.y, fim.alvo.y), z: L(ini.alvo.z, fim.alvo.z) };
      desenhar3d();
      if (t < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  };
  const v3dDown = (e) => { animVista.current++;
    if (e.button === 1) { const agora = Date.now(); if (agora - meioClique.current < 350 && three.current) { const b = limites(); three.current.alvo = { x: 0, y: 1, z: 0 }; three.current.dist = Math.max(14, Math.max(b.x1 - b.x0, b.y1 - b.y0) * 1.6); desenhar3d(); meioClique.current = 0; return; } meioClique.current = agora; }
    const g = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moveu: false, shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, direito: e.button === 2, panear: e.button === 1 || e.button === 2, menu: false };
    if (e.pointerType === "touch") { const cx = e.clientX, cy = e.clientY, ev = { clientX: cx, clientY: cy }; g.timer = setTimeout(() => { if (drag.current === g && !g.moveu) { g.menu = true; abrirMenuCtx(cx, cy, pegar3dAtivo(ev)); } }, 550); }
    drag.current = g; e.currentTarget.setPointerCapture(e.pointerId);
  };
  const v3dMove = (e) => {
    const T = three.current, g = drag.current; if (!g || !T) return;
    if (!g.moveu && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > 5) { g.moveu = true; clearTimeout(g.timer); }
    if (!g.moveu || g.menu) return;
    if (g.panear) {
      // rodinha ou botão direito arrastando: move a câmera de lado (pan)
      const THREE = window.THREE, dir = new THREE.Vector3(); T.camera.getWorldDirection(dir);
      const dirX = new THREE.Vector3().crossVectors(dir, T.camera.up).normalize(), dirY = new THREE.Vector3().crossVectors(dirX, dir).normalize();
      const k = T.dist * 0.0016, a = T.alvo || { x: 0, y: 1, z: 0 };
      const mx = -(e.clientX - g.x) * k, my = (e.clientY - g.y) * k;
      T.alvo = { x: a.x + dirX.x * mx + dirY.x * my, y: a.y + dirX.y * mx + dirY.y * my, z: a.z + dirX.z * mx + dirY.z * my };
      g.x = e.clientX; g.y = e.clientY; desenhar3d(); return;
    }
    T.theta -= (e.clientX - g.x) * 0.01;
    T.phi = Math.min(Math.PI - 0.05, Math.max(0.05, T.phi - (e.clientY - g.y) * 0.01)); // deixa passar do horizonte: dá para olhar de baixo
    g.x = e.clientX; g.y = e.clientY; desenhar3d();
  };
  const v3dUp = (e) => {
    const g = drag.current; drag.current = null;
    if (!g) return;
    clearTimeout(g.timer);
    if (g.moveu || g.menu) return;
    if (g.direito) { abrirMenuCtx(e.clientX, e.clientY, pegar3dAtivo(e)); return; }
    const k = pegar3d(e);
    if (ferramenta !== "selecionar" && ferramenta !== "mover") trocarFerramenta("selecionar");
    if (!k) { if (!g.shift && !g.ctrl) setSel([]); return; }
    if (pegouPav.current && pegouPav.current !== pavAtivo) {
      // elemento de outro pavimento: vai para ele e seleciona
      const alvo = pavimentos.find((p) => p.id === pegouPav.current);
      irParaPav(pegouPav.current); setTimeout(() => setSel([k]), 0);
      if (alvo) avisar(`${alvo.nome}: selecionado no 3D.`);
      return;
    }
    aplicarSelecao([k], g);
  };

  // ---------- números ----------
  const L = paredes.reduce((s, w) => s + tpLen(w), 0);
  const A = paredes.reduce((s, w) => s + tpLen(w) * w.h, 0);
  const quadro = useMemo(() => tpQuadroEsquadrias(paredes), [paredes]);
  const areaAberturas = useMemo(() => tpAreaAberturas(paredes), [paredes]);
  const somaArea = (tipo, f) => areas.filter((a) => a.tipo === tipo).reduce((s, a) => s + f(a), 0);
  // análise das áreas (pegada da casa etc.): no arraste refeita no máximo a
  // cada ~150 ms; parado, sempre na hora
  const analiseCache = useRef(null);
  const analise = (() => {
    const c0 = analiseCache.current, agora = performance.now();
    if (c0 && c0.ar === areas && c0.ps === paredes) return c0.r;
    if (c0 && gesto.current && gesto.current.moveu && agora - c0.t < 150) return c0.r;
    const r = tpAnaliseAreas(areas, paredes); analiseCache.current = { ar: areas, ps: paredes, r, t: agora }; return r;
  })();
  // área real da peça: no contrapiso que envolve a casa, sem a casa (pegada)
  const cobPtsC = areas.filter((a) => (a.tipo === "laje" || a.tipo === "telhado") && a.pts && a.pts.length >= 3).map((a) => a.pts);
  const furadoArea = (a) => a.tipo === "contrapiso" && a.pts && a.pts.length >= 3 && tpTipoContrapiso(a.pts, analise.pegada, cobPtsC) === "furado";
  const areaLiquida = (a) => (furadoArea(a) ? Math.max(0, tpAreaPoli(a.pts) - tpAreaDentro(a.pts, analise.pegada)) : tpAreaPoli(a.pts || []));
  const areaCp = somaArea("contrapiso", areaLiquida), volCp = somaArea("contrapiso", (a) => areaLiquida(a) * (a.esp || 0));
  const areaLj = somaArea("laje", (a) => tpAreaPoli(a.pts)), volLj = somaArea("laje", (a) => tpAreaPoli(a.pts) * (a.esp || 0));
  const telProj = somaArea("telhado", (a) => geoTelhado(a).areaProjecao), telReal = somaArea("telhado", (a) => geoTelhado(a).areaReal);
  // quantitativo: do pavimento ativo ou o total de todos os pavimentos
  const [qtdTotal, setQtdTotal] = useState(() => { try { return localStorage.getItem("vicke-projetar-qtd-total") === "1"; } catch (err) { return false; } });
  const escolherQtdTotal = (v) => { setQtdTotal(v); try { localStorage.setItem("vicke-projetar-qtd-total", v ? "1" : "0"); } catch (err) {} };
  const qtdDe = (ps, ars, an, geoT) => {
    const soma = (tipo, f) => ars.filter((a) => a.tipo === tipo).reduce((t, a) => t + f(a), 0);
    const cob = ars.filter((a) => (a.tipo === "laje" || a.tipo === "telhado") && a.pts && a.pts.length >= 3).map((a) => a.pts);
    const liq = (a) => (a.tipo === "contrapiso" && a.pts && a.pts.length >= 3 && tpTipoContrapiso(a.pts, an.pegada, cob) === "furado" ? Math.max(0, tpAreaPoli(a.pts) - tpAreaDentro(a.pts, an.pegada)) : tpAreaPoli(a.pts || []));
    const cpAmb = tpContrapisosAmbientes(ars), cpA = cpAmb.reduce((s, c) => s + c.area, 0), volA = cpAmb.reduce((s, c) => s + c.vol, 0);
    return {
      n: ps.length, L: ps.reduce((t, w) => t + tpLen(w), 0), A: ps.reduce((t, w) => t + tpLen(w) * w.h, 0), ab: tpAreaAberturas(ps),
      coberta: an.coberta || 0, cp: soma("contrapiso", liq) + cpA, volCp: soma("contrapiso", (a) => liq(a) * (a.esp || 0)) + volA, cpAmb: cpA,
      cpInt: (an.pisoInterno || 0) + cpA, cpExt: an.pisoExterno || 0, mostraIntExt: !!(an.temCobertura || (an.pegada || []).length),
      lj: soma("laje", (a) => tpAreaPoli(a.pts)), volLj: soma("laje", (a) => tpAreaPoli(a.pts) * (a.esp || 0)),
      telP: soma("telhado", (a) => geoT(a).areaProjecao), telR: soma("telhado", (a) => geoT(a).areaReal),
      terreno: an.terreno || 0, ocupada: (an.taxaOcupacao || 0) * (an.terreno || 0), livre: an.permeavel || 0,
    };
  };
  const qtdAtivo = qtdDe(paredes, areas, analise, geoTelhado);
  const qtd = (() => {
    if (!qtdTotal || pavimentos.length < 2) return qtdAtivo;
    const t = { ...qtdAtivo };
    for (const p of pavsOrd) {
      if (p.id === pavAtivo) continue;
      const d = dadosDe(p.id), ps = d.paredes || [], ars = d.areas || [];
      const q = qtdDe(ps, ars, tpAnaliseAreas(ars, ps), (a) => tpTelhadoGeo(a));
      for (const k of Object.keys(t)) if (typeof t[k] === "number") t[k] += q[k]; else if (k === "mostraIntExt") t[k] = t[k] || q[k];
    }
    return t;
  })();
  // cargas (estrutural.jsx, NBR 6120): campos de seleção e leitura
  const selCarga = { width: "100%", padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13.5, fontFamily: "inherit", background: "#fff" };
  const lblCarga = { display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 };
  const igualEm = (lista, f) => { if (!lista.length) return null; const v = f(lista[0]); return lista.every((x) => f(x) === v) ? v : null; };
  const notaNorma = (fonte) => <div style={{ gridColumn: "1 / -1", fontSize: 11, color: "#9ca3af", lineHeight: 1.35 }}>{fonte} — valor a conferir no texto oficial.</div>;
  const hVigaEst = estrutura.ativa ? ({ ...ES_PADRAO, ...(estrutura.params || {}) }).viga.h : 0;
  const usoPadraoLaje = (() => { const k = pavsOrd.findIndex((p) => p.id === pavAtivo), acima = pavsOrd[k + 1]; return acima && (dadosDe(acima.id).paredes || []).length ? "residencial" : "forro"; })();
  const pctMedioTelhado = (a) => { const ls = (a.lados || []).filter((l) => l && l.inclina !== false && l.pct != null); return ls.length ? ls.reduce((t, l) => t + (+l.pct || 0), 0) / ls.length : tpTelha(a.telha).pct; };
  const comum = (lista, f) => { if (!lista.length) return null; const v0 = f(lista[0]); return lista.every((x) => Math.abs(f(x) - v0) < 1e-9) ? v0 : null; };

  // ---------- estilos ----------
  const btn = { padding: "8px 12px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#111827", fontSize: 13.5, fontWeight: 500, cursor: "pointer", minHeight: 36, fontFamily: "inherit" };
  const btnPerigo = { ...btn, background: "#b91c1c", borderColor: "#b91c1c", color: "#fff" };
  const secao = { fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "#9ca3af", margin: "14px 0 6px" };
  const lbl = { fontSize: 12, color: "#4b5563", marginBottom: 4 };
  const inp = { width: "100%", boxSizing: "border-box", padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontVariantNumeric: "tabular-nums", fontFamily: "inherit" };
  const linhaQ = { display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, padding: "6px 0", borderBottom: "1px solid #f0f2f5", fontSize: 13 };
  const numQ = { fontWeight: 400, color: "#111827", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
  // quantitativo em tabela: rótulo | número (alinhado à direita) | unidade (coluna própria)
  // grupos do quantitativo recolhíveis (Paredes, Áreas, Terreno); fechado mostra um resumo
  const [gruposQFechados, setGruposQFechados] = useState(() => { try { return JSON.parse(localStorage.getItem("vicke-projetar-qtd-fechados") || "[]"); } catch (err) { return []; } });
  const qFechado = (id) => gruposQFechados.includes(id);
  const alternarGrupoQ = (id) => setGruposQFechados((xs) => { const n = xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]; try { localStorage.setItem("vicke-projetar-qtd-fechados", JSON.stringify(n)); } catch (err) {} return n; });
  const grupoQ = (id, t, resumo) => { const f = qFechado(id); return (
    <button onClick={() => alternarGrupoQ(id)} aria-expanded={!f} title={f ? "Mostrar" : "Recolher"}
      style={{ width: "100%", display: "flex", alignItems: "center", gap: 6, border: "none", background: "none", cursor: "pointer", fontFamily: "inherit", padding: "10px 0 3px", textAlign: "left", borderBottom: f ? "1px solid #f0f2f5" : "none", paddingBottom: f ? 6 : 3 }}>
      <span style={{ flex: 1, fontSize: 10.5, fontWeight: 600, letterSpacing: 0.6, textTransform: "uppercase", color: "#9ca3af" }}>{t}</span>
      {f && resumo && <span style={{ fontSize: 11.5, color: "#6b7280", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{resumo}</span>}
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" style={{ flexShrink: 0, transform: f ? "rotate(-90deg)" : "none", transition: "transform .15s" }}><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="#9ca3af" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  ); };
  const linhaTab = (rot, val, un, sub) => (
    <div style={{ display: "grid", gridTemplateColumns: "1fr auto 22px", columnGap: 6, alignItems: "baseline", padding: "5px 0", borderBottom: "1px solid #f0f2f5", fontSize: 12.5 }}>
      <span style={{ color: sub ? "#6b7280" : "#374151", paddingLeft: sub ? 10 : 0, minWidth: 0 }}>{rot}</span>
      <span style={{ color: sub ? "#4b5563" : "#111827", fontVariantNumeric: "tabular-nums", textAlign: "right", whiteSpace: "nowrap" }}>{val}</span>
      <span style={{ color: "#9ca3af", fontSize: 11 }}>{un}</span>
    </div>
  );
  const pane = { position: "relative", background: "#fff", minWidth: 0, minHeight: 0, overflow: "hidden" };
  const tag = { position: "absolute", top: 10, left: 12, fontSize: 11, letterSpacing: "0.06em", textTransform: "uppercase", color: "#9ca3af", pointerEvents: "none", zIndex: 1 };
  const ctrl = { width: 34, height: 34, borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: 16, fontWeight: 600, color: "#374151", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "inherit" };

  const FERRAMENTAS = [
    { id: "selecionar", rotulo: "Selecionar", dica: "Selecionar (V): clique ou arraste; Ctrl soma, Shift tira" },
    { id: "parede", rotulo: "Parede", dica: "Parede (P): clique ponto a ponto" },
    { id: "contrapiso", rotulo: "Contrapiso", dica: "Contrapiso (C): clique os cantos e feche no primeiro ponto" },
    { id: "laje", rotulo: "Laje", dica: "Laje (L): clique os cantos e feche no primeiro ponto" },
    { id: "telhado", rotulo: "Telhado", dica: "Telhado (T): contorno; inclinação definida em cada lado" },
    { id: "terreno", rotulo: "Terreno", dica: "Terreno (R): clique os vértices do lote e feche no primeiro ponto" },
    { id: "ambiente", rotulo: "Ambiente", dica: "Ambiente (A): clique dentro de um cômodo fechado por paredes" },
    { id: "separador", rotulo: "Separador", dica: "Separador de ambiente (S): linha que divide ambientes sem parede, como cozinha integrada" },
    { id: "esquadria", rotulo: "Porta/Janela", dica: "Porta (D), janela (J) e vão: passe o cursor na parede e clique. Espaço inverte a mão" },
    { id: "cota", rotulo: "Cota", dica: "Cota (K): clique os dois pontos a medir e depois onde fica a linha" },
    { id: "escada", rotulo: "Escada", dica: "Escada (E): clique o pé do primeiro degrau e depois a direção em que sobe" },
    { id: "peca", rotulo: "Louças e peças", dica: "Peças (M): louças, bancadas, chuveiro e eletrodomésticos; grudam na parede mais próxima" },
    { id: "luz", rotulo: "Ponto de luz", dica: "Ponto de luz (U): clique no teto do cômodo", lum: true },
    { id: "distribuir", rotulo: "Distribuir pontos", dica: "Distribuir pontos (D): clique o começo e o fim do trecho; os pontos entram pelo cálculo base", lum: true },
    { id: "interruptor", rotulo: "Interruptor", dica: "Interruptor (I): clique perto da parede", lum: true },
    { id: "corte", rotulo: "Corte", dica: "Corte (X): clique o início e o fim da linha de corte; as setas mostram para onde se olha" },
    { id: "mover", rotulo: "Mover", dica: "Mover a vista (H)" },
  ];
  // no Luminotécnico só as ferramentas dele (e selecionar, mover, cota); fora dele, as dele somem
  const ferrNaSubfase = (f) => (emLum ? f.lum || ["selecionar", "mover", "cota"].includes(f.id) : !f.lum);
  const MODOS = [{ id: "planta", rotulo: "Planta" }, { id: "ambos", rotulo: "Planta + 3D" }, { id: "3d", rotulo: "3D" }, { id: "corte", rotulo: "Planta + Corte" }];
  const mostraPlanta = modo !== "3d", mostra3d = modo === "ambos" || modo === "3d", mostraCorte = modo === "corte";
  // qual vista é a grande e qual é a segunda (tela dividida)
  const dividido = modo === "ambos" || modo === "corte";
  const vistaSec = modo === "ambos" ? "3d" : modo === "corte" ? "corte" : null;
  const vistaPrinc = !dividido ? (modo === "3d" ? "3d" : "planta") : (trocado ? vistaSec : "planta");
  const vistaSegunda = dividido ? (trocado ? "planta" : vistaSec) : null;
  const docaEf = doca || (isMobile ? "baixo" : "direita");
  const salvarTela = (mud) => { try { localStorage.setItem("vicke-projetar-tela", JSON.stringify({ doca, fracao, janela, ...mud })); } catch (err) { /* sem armazenamento */ } };
  const estiloVista = (id) => {
    const base = { ...pane, position: "absolute" };
    if (id === vistaPrinc) {
      if (!dividido || docaEf === "livre") return { ...base, inset: 0 };
      if (docaEf === "direita") return { ...base, left: 0, top: 0, bottom: 0, width: `calc(${(1 - fracao) * 100}% - 3px)` };
      return { ...base, left: 0, top: 0, right: 0, height: `calc(${(1 - fracao) * 100}% - 3px)` };
    }
    if (id === vistaSegunda) {
      if (docaEf === "livre") return { ...base, left: `${janela.x * 100}%`, top: `${janela.y * 100}%`, width: `${janela.w * 100}%`, height: `${janela.h * 100}%`, zIndex: 4, borderRadius: 10, border: "1px solid #d1d5db", boxShadow: "0 10px 30px rgba(0,0,0,0.18)" };
      if (docaEf === "direita") return { ...base, top: 0, bottom: 0, right: 0, width: `calc(${fracao * 100}% - 3px)` };
      return { ...base, left: 0, right: 0, bottom: 0, height: `calc(${fracao * 100}% - 3px)` };
    }
    return { ...base, inset: 0, display: "none" };
  };
  // arrastar a divisória / mover e redimensionar a janela solta
  const arrastoTela = (tipo) => (e) => {
    const area = telaArea.current; if (!area) return;
    e.preventDefault(); e.stopPropagation();
    const r = area.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, j0 = { ...janela };
    const mover = (ev) => {
      const fx = (ev.clientX - x0) / r.width, fy = (ev.clientY - y0) / r.height;
      if (tipo === "divisoria") {
        const f = docaEf === "direita" ? 1 - (ev.clientX - r.left) / r.width : 1 - (ev.clientY - r.top) / r.height;
        setFracao(Math.max(0.2, Math.min(0.8, f)));
      } else if (tipo === "mover") {
        setJanela({ ...j0, x: Math.max(0, Math.min(1 - j0.w, j0.x + fx)), y: Math.max(0, Math.min(1 - j0.h, j0.y + fy)) });
      } else {
        // redimensionar por qualquer borda ou canto: tipo = "redim-" + lados (l, r, t, b)
        const ld = tipo.slice(6), mn = 0.15; let { x, y, w, h } = j0;
        if (ld.includes("r")) w = Math.max(mn, Math.min(1 - j0.x, j0.w + fx));
        if (ld.includes("b")) h = Math.max(mn, Math.min(1 - j0.y, j0.h + fy));
        if (ld.includes("l")) { const nx = Math.max(0, Math.min(j0.x + j0.w - mn, j0.x + fx)); w = j0.w + (j0.x - nx); x = nx; }
        if (ld.includes("t")) { const ny = Math.max(0, Math.min(j0.y + j0.h - mn, j0.y + fy)); h = j0.h + (j0.y - ny); y = ny; }
        setJanela({ x, y, w, h });
      }
    };
    const soltar = () => { window.removeEventListener("pointermove", mover); window.removeEventListener("pointerup", soltar); setTimeout(() => { setFracao((f) => { setJanela((jj) => { salvarTela({ fracao: f, janela: jj }); return jj; }); return f; }); }, 0); };
    window.addEventListener("pointermove", mover); window.addEventListener("pointerup", soltar);
  };
  const escolherDoca = (d) => { setDoca(d); salvarTela({ doca: d }); };
  // ícones de linha (traço 1,5, sem preenchimento), todos 16 px em botões de 28 px:
  // mesmo desenho nas duas barrinhas
  const icoTela = (ativo) => ({ width: 28, height: 28, borderRadius: 7, border: "none", background: ativo ? "#eef5ff" : "transparent", color: ativo ? TP_AZUL : "#4b5563", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, fontFamily: "inherit" });
  const barraVidro = { display: "flex", alignItems: "center", gap: 2, padding: 3, background: "rgba(255,255,255,0.92)", border: "1px solid #e5e7eb", borderRadius: 10, boxShadow: "0 1px 3px rgba(17,24,39,0.06)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" };
  const Ico = ({ children }) => <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;
  const ICO = {
    lado: <Ico><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" /><path d="M9.5 2.75v10.5" /></Ico>,
    baixo: <Ico><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" /><path d="M1.75 9h12.5" /></Ico>,
    solta: <Ico><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" /><rect x="7.5" y="7.25" width="4.75" height="4" rx="1" /></Ico>,
    trocar: <Ico><path d="M2.5 5.5h10l-2.5-2.5" /><path d="M13.5 10.5h-10l2.5 2.5" /></Ico>,
    fechar: <Ico><path d="M4 4l8 8M12 4l-8 8" /></Ico>,
    alca: <Ico><circle cx="6" cy="4" r=".6" /><circle cx="10" cy="4" r=".6" /><circle cx="6" cy="8" r=".6" /><circle cx="10" cy="8" r=".6" /><circle cx="6" cy="12" r=".6" /><circle cx="10" cy="12" r=".6" /></Ico>,
    planta: <Ico><rect x="2" y="2" width="12" height="12" rx="1.5" /><path d="M2 8h6.5V2M8.5 8v6" /></Ico>,
    tresd: <Ico><path d="M8 1.75 13.75 5v6L8 14.25 2.25 11V5z" /><path d="M2.25 5 8 8.25 13.75 5M8 8.25v6" /></Ico>,
    dividir: <Ico><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" /><path d="M8 2.75v10.5" /></Ico>,
    corte: <Ico><path d="M2.5 11.5h11" strokeDasharray="2.4 1.6" /><path d="M2.5 11.5V4M13.5 11.5V4" /><path d="M1 5.5 2.5 4 4 5.5M12 5.5 13.5 4 15 5.5" /></Ico>,
  };
  // alças da janela solta: as 4 bordas e os 4 cantos mudam largura e altura
  const alcasJanela = docaEf === "livre" && (
    <>
      {[["t", { top: -4, left: 12, right: 12, height: 8, cursor: "ns-resize" }], ["b", { bottom: -4, left: 12, right: 12, height: 8, cursor: "ns-resize" }],
        ["l", { left: -4, top: 12, bottom: 12, width: 8, cursor: "ew-resize" }], ["r", { right: -4, top: 12, bottom: 12, width: 8, cursor: "ew-resize" }],
        ["tl", { top: -4, left: -4, width: 16, height: 16, cursor: "nwse-resize" }], ["tr", { top: -4, right: -4, width: 16, height: 16, cursor: "nesw-resize" }],
        ["bl", { bottom: -4, left: -4, width: 16, height: 16, cursor: "nesw-resize" }], ["br", { bottom: -4, right: -4, width: 16, height: 16, cursor: "nwse-resize" }]].map(([ld, st]) => (
        <div key={ld} onPointerDown={arrastoTela("redim-" + ld)} style={{ position: "absolute", zIndex: 4, touchAction: "none", ...st }} />
      ))}
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" style={{ position: "absolute", right: 3, bottom: 3, zIndex: 3, pointerEvents: "none" }}><path d="M11 4 4 11M11 8 8 11" stroke="#9ca3af" strokeWidth="1.3" strokeLinecap="round" /></svg>
    </>
  );
  // barrinha da segunda vista: onde ela fica (lado, embaixo, solta) e trocar com a grande;
  // solta, a própria barrinha arrasta a janela
  const barraSegunda = (
    <div onPointerDown={docaEf === "livre" ? arrastoTela("mover") : undefined}
      style={{ ...barraVidro, position: "absolute", top: 6, left: docaEf === "baixo" && !isMobile && !painelOculto ? 272 : 6, zIndex: 3, cursor: docaEf === "livre" ? "move" : "default", touchAction: "none" }}>
      {docaEf === "livre" && <span style={{ ...icoTela(false), width: 18, color: "#9ca3af", cursor: "move" }}>{ICO.alca}</span>}
      {[["direita", "Ao lado", ICO.lado], ["baixo", "Embaixo", ICO.baixo], ["livre", "Janela solta (arraste e redimensione)", ICO.solta]].map(([d, rot, ic]) => (
        <button key={d} onPointerDown={(e) => e.stopPropagation()} onClick={() => escolherDoca(d)} title={rot} aria-label={d === "direita" ? "Segunda vista ao lado" : d === "baixo" ? "Segunda vista embaixo" : "Segunda vista em janela solta"} aria-pressed={docaEf === d} style={icoTela(docaEf === d)}>{ic}</button>
      ))}
      <span aria-hidden="true" style={{ width: 1, height: 16, background: "#e5e7eb", margin: "0 2px" }} />
      <button onPointerDown={(e) => e.stopPropagation()} onClick={() => setTrocado((t) => !t)} title="Trocar: esta vira a vista grande" aria-label="Trocar as vistas" style={icoTela(false)}>{ICO.trocar}</button>
      <button onPointerDown={(e) => e.stopPropagation()} onClick={() => { setModo("planta"); setTrocado(false); }} title="Fechar a segunda vista" aria-label="Fechar a segunda vista" style={icoTela(false)}>{ICO.fechar}</button>
    </div>
  );
  // ícones de vista, no alto da tela: planta, 3D, dividir (planta + 3D) e corte
  const grupoVistas = (
    <div style={barraVidro}>
      {[
        { id: "planta", ic: ICO.planta, dica: "Planta (2D)" },
        { id: "3d", ic: ICO.tresd, dica: "3D" },
        { id: "ambos", ic: ICO.dividir, dica: "Dividir a tela: planta + 3D" },
        { id: "corte", ic: ICO.corte, dica: "Planta + corte" },
      ].map((v) => (
        <button key={v.id} onClick={() => { setModo(v.id); setTrocado(false); }} title={v.dica} aria-label={v.dica} aria-pressed={modo === v.id} style={icoTela(modo === v.id)}>{v.ic}</button>
      ))}
    </div>
  );

  // opções do Distribuir (painel do computador e barra do celular)
  const opcoesDistribuir = (
    <div data-tp-dist-opcoes="1" style={{ display: "flex", flexWrap: isMobile ? "nowrap" : "wrap", gap: 6, alignItems: "center" }}>
      {[["linha", "Linha"], ["area", "Área"]].map(([id, rot]) => (
        <button key={id} data-tp-dist-modo={id} aria-pressed={distLuz.modo === id} onClick={() => { setDistLuz((d) => ({ ...d, modo: id })); setInicio(null); }}
          style={{ ...btn, flex: 1, minHeight: 32, padding: "4px 8px", fontSize: 12.5, borderColor: distLuz.modo === id ? TP_AZUL : "#e5e7eb", background: distLuz.modo === id ? "#eef5ff" : "#fff", color: distLuz.modo === id ? TP_AZUL : "#111827" }}>{rot}</button>
      ))}
      {distLuz.modo === "linha" && (
        <select aria-label="Quantidade de pontos" data-tp-dist-qtd="1" value={distLuz.qtd} onChange={(ev) => setDistLuz((d) => ({ ...d, qtd: +ev.target.value }))}
          style={{ flex: "1 1 110px", minWidth: 0, minHeight: 32, padding: "4px 6px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 12.5, fontFamily: "inherit", background: "#fff" }}>
          <option value={0}>Automático</option>
          {Array.from({ length: 12 }, (_, k) => <option key={k} value={k + 1}>{k + 1} ponto{k ? "s" : ""}</option>)}
        </select>
      )}
    </div>
  );
  const desenhoAtivo = ferramenta === "parede" || tpEhPoli(ferramenta);
  const status = (ferramenta === "separador" && dividir) ? `Dividindo "${(areas[dividir.ai] || {}).nome || "ambiente"}": clique de uma parede até a outra (pode quebrar a linha). Esc cancela.`
    : ferramenta === "separador" ? (inicio ? "Clique o fim da linha. Esc cancela." : "Separador: linha que divide ambientes sem parede. Clique de uma parede até a outra.")
    : ferramenta === "estPilar" ? "Inserir pilar: clique onde ele fica (gruda no eixo da parede). Esc termina."
    : ferramenta === "estViga" ? (inicio ? "Clique o fim da viga (gruda em pilar, ponta de viga e parede). Esc cancela." : "Inserir viga: clique o início (gruda em pilar, ponta de viga e parede).")
    : ferramenta === "estMover" ? `Mover ${estMover || "pilar"}: clique a nova posição (gruda no eixo da parede). Esc cancela.`
    : ferramenta === "corte" ? (inicio ? "Clique o fim da linha de corte. Esc cancela." : "Corte: clique o início da linha que atravessa a casa (passe pela escada e pelas janelas que quer mostrar).")
    : ferramenta === "luz" ? "Ponto de luz: clique no lugar dele no teto. A letra do comando é a do cômodo."
    : ferramenta === "distribuir" ? (inicio ? (() => { const d = hover ? pontosDistribuir(inicio, hover) : null, n = d ? d.luzes.length : 0; return novaLuz === "fita" ? "Clique o fim da fita. Shift trava em 90°. Esc cancela." : n ? `${n} ponto${n > 1 ? "s" : ""} a ${tpFmt(d.s)} m, pontas com ${tpFmt(d.s / 2)} m. Clique para colocar; Shift trava em 90°. Esc cancela.` : "Clique o fim do trecho. Esc cancela."; })()
      : novaLuz === "fita" ? "Fita de LED: clique o começo e o fim dela." : distLuz.modo === "area" ? "Distribuir: clique dois cantos opostos da área (gruda nas faces das paredes)." : "Distribuir: clique o começo e o fim do trecho (gruda nas faces das paredes).")
    : ferramenta === "interruptor" ? "Interruptor: clique perto da parede (gruda na face do lado do clique). A letra é a do cômodo; troque no painel."
    : ferramenta === "peca" ? `${tpPecaDef(novaPeca).nome}: clique perto da parede onde ela encosta (gruda na face do lado do clique). Escolha a peça no painel.`
    : ferramenta === "escada" ? (inicio ? "Aponte para onde a escada sobe e clique. Esc cancela." : "Escada: clique o pé do primeiro degrau (no caracol, o centro). Forma e largura no painel ao lado.")
    : ferramenta === "cota" ? (ancora && ancora.cotaB ? "Clique onde fica a linha de cota. Esc cancela." : inicio ? "Clique o segundo ponto a medir. Esc cancela." : "Cota: clique o primeiro ponto a medir (gruda nas quinas e faces das paredes).")
    : ferramenta === "ambiente" ? "Clique dentro de um cômodo fechado por paredes para criar o ambiente (nome e área)."
    : ferramenta === "esquadria" ? (() => {
        const t = tpEsq(tipoEsq), dm = dimsEsq[tipoEsq] || t, nome = `${t.rotulo} ${tpFmt(dm.larg)} × ${tpFmt(dm.alt)}`;
        if (digitado) return `Distância até a face da parede: ${digitado} m — Enter coloca, Esc apaga.`;
        if (!previaEsq) return `${nome}: passe o cursor sobre uma parede.`;
        if (previaEsq.motivo) return `${previaEsq.motivo}. Mova para outro ponto da parede.`;
        return `${nome}: clique para colocar${tpGiro(tipoEsq) ? " (abre para o lado do cursor; Espaço troca a mão)" : ""}. Ou digite a distância até a parede e Enter.`;
      })()
    : digitado ? `Comprimento: ${digitado} m — Enter confirma, Esc apaga.`
    : (desenhoAtivo && modoTraco === "retangulo") ? (ancora && ancora.ret
        ? (ancora.d1 ? `1ª medida ${tpFmt(Math.abs(ancora.d1.v))} m fixada. Digite a 2ª e Enter, ou clique para escolher o lado.` : "Aponte o cursor para o lado e digite a 1ª medida + Enter (ou clique o canto oposto). Esc cancela.")
        : "Retângulo: clique o primeiro canto.")
    : (desenhoAtivo && modoTraco === "arco") ? (ancora && ancora.arcoFim ? "Mova para curvar e clique um ponto da curva. Esc cancela." : ((ferramenta === "parede" ? inicio : poli.length) ? "Arco: clique o ponto final." : "Arco: clique o ponto inicial."))
    : (selA.length === 1 && !selP.length && ferramenta === "selecionar" && areas[selA[0]].tipo === "ambiente") ? "Ambiente: arraste o nome para mudar de lugar; clique no nome para editar. A área é calculada pelas paredes."
    : (selA.length === 1 && !selP.length && ferramenta === "selecionar" && tpEhLum(areas[selA[0]])) ? "Arraste para mudar de lugar; comando (letra) e carga no painel. Delete apaga."
    : (selA.length === 1 && !selP.length && ferramenta === "selecionar" && areas[selA[0]].tipo === "peca") ? "Peça: arraste para mudar de lugar; medidas, girar e encostar na parede no painel. Delete apaga."
    : (selA.length === 1 && !selP.length && ferramenta === "selecionar" && areas[selA[0]].tipo === "escada") ? "Escada: arraste para mudar de lugar; forma, largura e desnível no painel. Delete apaga."
    : (selA.length === 1 && !selP.length && ferramenta === "selecionar" && areas[selA[0]].tipo === "cota") ? (areas[selA[0]].amb ? "Cota do ambiente: arraste o número para outro ponto ou outra parede; acompanha o ambiente. Delete apaga." : "Cota: arraste a linha para afastar; arraste os quadradinhos para mudar os pontos medidos. Delete apaga.")
    : (selA.length === 1 && !selP.length && ferramenta === "selecionar") ? "Editar contorno: arraste os quadrados (cantos) ou as bolinhas (lados). O cursor gruda nas quinas das paredes (quadrado verde)."
    : (selO.length === 1 && sel.length === 1 && ferramenta === "selecionar") ? "Arraste para mover (até para outra parede); arraste os quadradinhos das pontas para mudar a largura. Clique na cota para digitar a medida; EQ centraliza. Espaço inverte a mão."
    : (selP.length === 1 && !selA.length && ferramenta === "selecionar") ? "Quadradinho branco: estica só esta parede (solta do canto). Sem selecionar, arrastar a ponta leva as paredes ligadas. Delete exclui."
    : ferramenta === "selecionar"
    ? (sel.length ? `${sel.length} selecionado${sel.length === 1 ? "" : "s"}. Ctrl soma, Shift tira, setas movem, Delete exclui, Esc limpa.` : "Clique ou arraste uma área (esq.→dir.: inteiro dentro; dir.→esq.: o que tocar). Ctrl soma, Shift tira. Tecla ? mostra os atalhos.")
    : ferramenta === "mover" ? "Arraste para mover a vista."
    : ferramenta === "parede" ? (inicio ? "Clique para fechar o trecho ou digite o comprimento e Enter. Shift trava em 90°. Enter encerra." : "Clique para iniciar uma parede. Arraste para mover a vista.")
    : (poli.length ? `${poli.length} ponto${poli.length === 1 ? "" : "s"}. Clique no primeiro ponto (ou Enter) para fechar; Esc cancela.` : (ferramenta === "terreno" ? "Clique nos vértices do lote (divisas) e feche no primeiro ponto." : ferramenta === "telhado" ? "Clique nos cantos do telhado (contorno na linha das paredes; o beiral é somado depois) e feche no primeiro ponto." : `Clique nos cantos ${ferramenta === "laje" ? "da laje" : "do contrapiso"} e feche no primeiro ponto.`));

  // ---------- propriedades ----------
  const propriedades = sel.length > 0 && (
    <>
      <div style={secao}>Propriedades</div>
      <div style={{ background: "#f8fafc", border: "1px solid #e5e7eb", borderRadius: 10, padding: 10 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: "#111827", marginBottom: 8 }}>
          {selO.length && sel.length === selO.length ? (selO.length === 1 ? `${tpEsq(selO[0].o.tipo).rotulo} · ${quadro.codigoDe.get(selO[0].o.id) || ""}` : `${selO.length} esquadrias`)
            : selP.length && !selA.length && sel.length === selP.length ? (selP.length === 1 ? "Parede" : `${selP.length} paredes`)
            : selA.length && !selP.length ? (selA.length === 1 ? (areas[selA[0]].tipo === "peca" ? tpPecaDef(areas[selA[0]].peca).nome : areas[selA[0]].tipo === "luz" ? (TP_TIPOS_LUZ[areas[selA[0]].tipoLuz || "plafon"] || TP_TIPOS_LUZ.plafon).nome : TP_AREA_TIPOS[areas[selA[0]].tipo].nome) : `${selA.length} áreas`)
            : sel.every((k) => k[0] === "x") ? (sel.length === 1 && cortes[+sel[0].slice(1)] ? `Corte ${tpNomeCorte(cortes[+sel[0].slice(1)])}` : `${sel.length} cortes`)
            : sel.every((k) => k[0] === "l") ? (sel.length === 1 ? "Comprimento da parede" : `${sel.length} comprimentos`)
            : sel.every((k) => k[0] === "e") ? (sel.length === 1 ? (() => { const id = sel[0].slice(1); if (id.startsWith("M:")) { const x = pecaTelhadoDaChave(sel[0]); return x && x.pc ? (x.pc.tipo === "espigao" && x.pc.rincao ? "Rincão" : ROT_PECA_TELHADO[x.pc.tipo] || "Peça do telhado") : "Peça do telhado"; } if (id.startsWith("BL:")) { const f = ((estDescida || {}).fundacao || []).find((x) => x.id === id.slice(3)); return f && f.soBroca ? `Broca ${id.slice(3)} (mureta)` : `${f && f.sapata ? "Sapata" : "Bloco"} do ${id.slice(3)}`; }
              if (id.startsWith("ES:")) { const [, pid, ie] = id.split(":"); return `Estaca ${+ie + 1} do ${pid}`; }
              return id.startsWith("BR") ? `Broca ${id} (mureta)` : id.startsWith("P") ? `Pilar ${id}` : id.startsWith("VB") ? `Baldrame ${id}` : id.startsWith("VP") ? `Viga de piso ${id}` : id.startsWith("VE") ? `Viga da escada ${id}` : `Viga ${id}`; })() : `${sel.length} peças da estrutura`)
            : `${sel.length} elementos`}
        </div>
        {ehReforma && chavesFase().length > 0 && (() => {
          const els = chavesFase().map(elDaChave).filter(Boolean); if (!els.length) return null;
          const fs = new Set(els.map(tpFaseEl)), soEx = fs.size === 1 && fs.has("existente"), dem = els.every((x) => x.demolir);
          return (
            <div data-tp-fase-sel="1" style={{ marginBottom: 10, paddingBottom: 10, borderBottom: "1px solid #e5e7eb", display: "grid", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 12, color: "#4b5563" }}>
                Fase
                <div style={{ display: "flex", border: "1px solid #e5e7eb", borderRadius: 7, overflow: "hidden", flexShrink: 0 }}>
                  {[["existente", "Existente"], ["nova", "Nova"]].map(([v, rot], k) => {
                    const on = fs.size === 1 && fs.has(v);
                    return <button key={v} data-tp-fase-el={v} aria-pressed={on} onClick={() => mudarFaseSel({ fase: v })}
                      style={{ border: "none", borderLeft: k ? "1px solid #e5e7eb" : "none", padding: "4px 10px", fontSize: 11.5, fontFamily: "inherit", cursor: "pointer", background: on ? "#eef5ff" : "#fff", color: on ? TP_AZUL : "#374151", fontWeight: on ? 600 : 500 }}>{rot}</button>;
                  })}
                </div>
              </div>
              {soEx && (
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: dem ? "#b91c1c" : "#374151", fontWeight: dem ? 600 : 500, cursor: "pointer" }}>
                  <input type="checkbox" data-tp-demolir="1" checked={dem} onChange={(e) => mudarFaseSel({ demolir: e.target.checked ? true : undefined })} style={{ accentColor: "#dc2626", width: 15, height: 15, margin: 0 }} />
                  A demolir
                </label>
              )}
            </div>
          );
        })()}
        {sel.length > 0 && sel.every((k) => k[0] === "e") && (() => {
          // peça da estrutura: nome, seção e o que ela liga (estrutural.jsx)
          const est = estPorPav[pavAtivo] || { pilares: [], vigas: [] };
          const linhas = sel.map((k) => {
            const id = k.slice(1), pl = est.pilares.find((x) => x.id === id), v = est.vigas.find((x) => x.id === id);
            if (pl) {
              const H = pl.topo != null ? pl.topo - (pl.base || 0) : (Math.max(0, ...(paredes.map((w) => w.h || 0))) || altM);
              const vigasNele = est.vigas.filter((x) => x.apoioA === id || x.apoioB === id).map((x) => x.id);
              return { id, tipo: "Pilar", dados: [["Seção", `${Math.round(pl.b * 100)} × ${Math.round(pl.h * 100)} cm`], ["Área", `${Math.round(pl.b * 100) * Math.round(pl.h * 100)} cm²`], ["Altura", `${tpFmt(H)} m${pl.base ? ` (de ${tpFmt(pl.base)} a ${tpFmt(pl.topo)})` : ""}`], ["Concreto", `${tpFmt(pl.b * pl.h * H, 3)} m³`], ["Vigas apoiadas", vigasNele.join(", ") || "nenhuma"], ...(() => {
                const n = estDescida && estDescida.porPav[pavAtivo] && estDescida.porPav[pavAtivo].pilares[id]; if (!n) return [];
                const bcm = Math.round(Math.min(pl.b, pl.h) * 100), gn = bcm < 19 ? ES_NBR.gamaN(bcm) : 1, Nd = 1.4 * (n.Ng + n.Nq) * gn;
                const dp = estDescida.dimPav[pavAtivo] && estDescida.dimPav[pavAtivo].pilares[id];
                return [["Carga (Nk)", `${tpFmt(n.Ng + n.Nq, 1)} kN (perm. ${tpFmt(n.Ng, 1)} + uso ${tpFmt(n.Nq, 1)})`], ["Cálculo (Nd)", `${tpFmt(Nd, 1)} kN (1,4${gn > 1 ? ` × γn ${tpFmt(gn)}` : ""})`],
                  ...(dp ? [["Esbeltez", `λ ${dp.direcoes.map((x) => Math.round(x.lam)).join(" / ")}`], ["Momento (Md)", `${dp.direcoes.map((x) => tpFmt(x.Md, 1)).join(" / ")} kN·m`], ...(dp.vento && dp.vento.Mu + dp.vento.Mv > 0.01 ? [["Vento (Mk)", `${tpFmt(dp.vento.Mu, 1)} / ${tpFmt(dp.vento.Mv, 1)} kN·m${dp.direcoes.some((x) => /vento \+/.test(x.combo || "")) ? " · vale a combinação com vento" : ""}`]] : []),
                    ["Armadura", dp.barras ? `${dp.barras.n} Ø${esFmtBit(dp.barras.d)}${dp.estribo ? ` · estribo Ø${esFmtBit(dp.estribo.d)} c/${Math.round(dp.estribo.s * 100)}` : ""}` : "—"],
                    ["Situação", dp.ok ? "atende (NBR 6118)" : `não atende: ${dp.motivos.join("; ")}${dp.hSugerida ? ` — passa com ${Math.round(dp.b * 100)} × ${Math.round(dp.hSugerida * 100)}` : ""}`]] : []),
                  ...(() => { const fd = (estDescida.fundacao || []).find((f) => f.id === id); return fd && (estPorPav._ids || [])[0] === pavAtivo ? [["Fundação", tpTextoFundacao(fd)]] : []; })()];
              })(), ...(pl.deslocado ? [["Ajuste", `deslocado ${tpFmt(pl.deslocado * 100, 0)} cm para sair de porta/janela`]] : [])] };
            }
            if (v) {
              const Lv = Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y);
              return { id, tipo: v.baldrame ? "Baldrame" : v.vigaPiso ? "Viga de piso" : v.vigaEscada ? "Viga da escada" : v.cinta ? "Cinta" : "Viga", dados: [...(v.vigaPiso ? [["Função", `apoia a parede ${v.sobPavimento ? `do ${v.sobPavimento} ` : "de cima "}que não tem parede embaixo`]] : []), ...(v.vigaEscada ? [["Função", "borda do furo da escada na laje (apoia a laje e a escada)"]] : []), ...(v.cinta ? [["Função", "cinta de amarração: não tem laje nem parede em cima (critério 12)"]] : []), ...(v.balanco ? [["Balanço", "ponta livre, sem pilar: segura o canto onde um pilar ficaria fora das paredes"]] : []), ...(v.naPontaDe ? [["Apoio", `uma ponta apoia na ponta do balanço da ${v.naPontaDe}`]] : []), ...(v.equilibrio ? [["Função", `tramo 2 da ${v.equilibrio}: a mesma viga contínua passa por cima do apoio e equilibra o balanço (a armadura de cima é contínua)`]] : []), ["Seção", `${Math.round(v.b_ * 100)} × ${Math.round(v.h * 100)} cm`], ["Vão", `${tpFmt(Lv)} m`], ["Apoios", `${v.balanco === "a" ? "livre (balanço)" : v.apoioA || v.noA || v.naPontaLado === "a" && v.naPontaDe || "viga"} — ${v.balanco === "b" ? "livre (balanço)" : v.apoioB || v.noB || v.naPontaLado === "b" && v.naPontaDe || "viga"}`], ["Topo", `${tpFmt(v.baldrame ? 0 : v.topo)} m`], ["Concreto", `${tpFmt(v.b_ * v.h * Lv, 3)} m³`], ...(() => {
                const c = estDescida && estDescida.porPav[pavAtivo] && estDescida.porPav[pavAtivo].vigas[id]; if (!c) return [];
                return [["Carga", `${tpFmt(c.g + c.q, 1)} kN/m (perm. ${tpFmt(c.g, 1)} + uso ${tpFmt(c.q, 1)})`], ...(c.tramo.includes("+") ? [["Tramo", `${c.tramo.replace(/\+/g, " + ")} (${tpFmt(c.L)} m)`]] : []), ["Reações", `${tpFmt(c.RA.g + c.RA.q, 1)} kN (${c.apoioA || "viga"}) · ${tpFmt(c.RB.g + c.RB.q, 1)} kN (${c.apoioB || "viga"})`],
                  ...(() => { const dv = estDescida.dimPav[pavAtivo] && estDescida.dimPav[pavAtivo].vigas[id]; if (!dv) return [];
                    return [["Momento (Md)", `+${tpFmt(dv.Md, 1)}${dv.Mneg > 0.5 ? ` / −${tpFmt(dv.Mneg, 1)}` : ""} kN·m`], ["Embaixo", dv.barras ? `${dv.barras.n} Ø${esFmtBit(dv.barras.d)}${dv.barras.camadas > 1 ? " (2 camadas)" : ""}` : "—"],
                      ["Em cima", dv.barrasNeg ? `${dv.barrasNeg.n} Ø${esFmtBit(dv.barrasNeg.d)} nos apoios` : "2 Ø6,3 (porta-estribo)"], ["Estribo", dv.estribo ? `Ø${esFmtBit(dv.estribo.d)} c/${Math.round(dv.estribo.s * 100)}` : "—"],
                      ["Flecha", `${tpFmt(dv.flecha.total * 100, 1)} cm (limite ${tpFmt(dv.flecha.lim * 100, 1)})`],
                      ...(dv.fissura && dv.fissura.wk > 0 ? [["Fissura (wk)", `${tpFmt(dv.fissura.wk, 2)} mm (limite ${tpFmt(dv.fissura.lim, 1)})`]] : []),
                      ...(dv.Mw ? [["Vento (Mk)", `${tpFmt(dv.Mw.A, 1)} / ${tpFmt(dv.Mw.B, 1)} kN·m nas pontas`]] : []),
                      ["Situação", dv.ok ? `atende (NBR 6118)${dv.hMin && dv.hMin < dv.h - 1e-9 ? ` — bastaria ${Math.round(dv.b * 100)} × ${Math.round(dv.hMin * 100)}` : ""}` : `não atende: ${dv.motivos.join("; ")}${dv.hMin ? ` — passa com ${Math.round(dv.b * 100)} × ${Math.round(dv.hMin * 100)}` : ""}`]]; })()];
              })()] };
            }
            if (id.startsWith("M:")) {
              const x = pecaTelhadoDaChave(k); if (!x || !x.pc) return { id, tipo: "Peça", dados: [["", "não encontrada (o telhado mudou)"]] };
              const pc = x.pc, secTxt = pc.sec.aco ? pc.sec.nome : `${pc.sec.n === 2 ? "2 × " : ""}${pc.sec.nome}`;
              return { id, tipo: ROT_PECA_TELHADO[pc.tipo] || "Peça", dados: [["Peça", `${pc.tipo === "espigao" && pc.rincao ? "Rincão" : ROT_PECA_TELHADO[pc.tipo]}${pc.parte ? ` (${{ banzoSup: "banzo superior", banzoInf: "banzo inferior", montante: "montante", diagonal: "diagonal" }[pc.parte]})` : ""}`], ["Seção", secTxt], ["Comprimento", `${tpFmt(pc.comp, 2)} m`], ...(pc.sobre ? [["Apoio", pc.sobre === "laje" ? "sobre a laje (com berço)" : "sobre a parede"]] : []), ...(pc.manual ? [["Alteração", "posto à mão"]] : []), ["Madeira", x.m.material === "aco" ? "aço (perfil formado a frio)" : `${x.m.classe}${x.m.tratada ? ", tratada em autoclave" : ""}`]] };
            }
            // fundação: bloco/sapata ou uma estaca (chaves BL:P3 e ES:P3:0)
            if (id.startsWith("BL:") || id.startsWith("ES:")) {
              const pid = id.split(":")[1], f = ((estDescida || {}).fundacao || []).find((x) => x.id === pid);
              if (f && id.startsWith("ES:")) {
                const A = f.estacaArm || ES_FUND.estaca, ie = +id.split(":")[2];
                return { id, tipo: "Estaca", dados: [["Pilar", pid], ["Tipo", "escavada (broca)"], ["Diâmetro", `Ø${Math.round(f.D * 100)} cm`], ["Profundidade", `${tpFmt(f.L, 1)} m`],
                  ["Carga admissível", `${tpFmt(f.padm, 0)} kN${f.estimado ? " (estimada, sem sondagem)" : ""}`], ["Carga nesta estaca", `${tpFmt(1.05 * f.Nk / Math.max(1, f.n), 1)} kN (${f.n} no bloco)`],
                  ["Concreto", `${tpFmt(Math.PI * f.D * f.D / 4 * f.L, 3)} m³`], ["Armadura", `${A.n} Ø${esFmtBit(A.d)} × ${tpFmt(A.comp, 1)} m · estribo Ø${esFmtBit(A.estribo)} c/${Math.round(A.s * 100)}`], ["Estaca", `${ie + 1} de ${f.n}`]] };
              }
              if (f) {
                const bl = f.bloco || f.sapata;
                if (!bl) return { id, tipo: "Bloco", dados: [["Bloco", tpTextoFundacao(f)]] };
                return { id, tipo: f.sapata ? "Sapata" : "Bloco", dados: [["Pilar", (f.conjunto || [pid]).join(" + ")], ["Medidas", `${tpFmt(bl.L)} × ${tpFmt(bl.B)} × ${tpFmt(bl.h)} m`], ["Carga (Nk)", `${tpFmt(f.Nk, 1)} kN`],
                  ...(f.sapata ? [["Tensão no solo", `${tpFmt(f.sigma, 0)} kPa${f.estimado ? " (estimada)" : ""}`], ["Armadura", (f.malha || []).map((m) => `Ø${esFmtBit(m.d)} c/${Math.round(m.s * 100)}`).join(" e ")]]
                    : [["Estacas", `${f.n} × Ø${Math.round(f.D * 100)} cm, ${tpFmt(f.L, 1)} m`], ["Tirante", f.tirante ? `${f.tirante.n} Ø${esFmtBit(f.tirante.d)}${f.n > 1 ? " em cada lado" : " (fretagem, nas 2 direções)"}` : "—"]]),
                  ["Concreto", `${tpFmt((f.concreto.blocos || 0) + (f.concreto.sapatas || 0), 3)} m³`], ...(f.girado ? [["Ajuste", "girado 90° para não encostar no vizinho"]] : []),
                  ["Situação", f.ok ? "atende" : f.motivos.join("; ")]] };
              }
            }
            return { id, tipo: "Peça", dados: [["", "não encontrada (a estrutura mudou)"]] };
          });
          const avs = estAvisos.filter((a) => a.pav === pavAtivo && sel.some((k) => String(a.ref || "").split(",").includes(k.slice(1))));
          return (
            <div>
              {linhas.map((l) => (
                <div key={l.id} style={{ marginBottom: 8 }}>
                  {linhas.length > 1 && <div style={{ fontSize: 12.5, fontWeight: 600, color: "#111827", margin: "4px 0 2px" }}>{l.tipo} {l.id}</div>}
                  {l.dados.map(([r, val]) => (
                    <div key={r} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "4px 0", borderBottom: "1px solid #f0f2f5", fontSize: 12.5 }}>
                      <span style={{ color: "#6b7280" }}>{r}</span><span style={{ color: "#111827", textAlign: "right" }}>{val}</span>
                    </div>
                  ))}
                </div>
              ))}
              {avs.map((a, k) => <div key={k} style={{ fontSize: 12, color: a.tipo === "nbr" ? "#b91c1c" : a.tipo === "compat" ? "#b45309" : "#4b5563", lineHeight: 1.4, marginTop: 4 }}>{a.texto}</div>)}
              {sel.length === 1 && sel[0].startsWith("eM:") && (() => {
                const x = pecaTelhadoDaChave(sel[0]); if (!x || !x.pc) return null;
                const bt = { ...btn, minHeight: 30, fontSize: 12.5, padding: "4px 10px" }, pc = x.pc, eds = (estrutura.edicoesTelhado || {})[pavAtivo] || [];
                const apoio = pc.tipo === "pontalete" || pc.tipo === "tesoura", linha = pc.tipo === "terca" || pc.tipo === "cumeeira" || pc.tipo === "espigao";
                // pontalete novo: no meio do maior trecho sem apoio da peça
                const meioMaiorVao = () => { const L = Math.hypot(pc.b.x - pc.a.x, pc.b.y - pc.a.y) || 1, ux = (pc.b.x - pc.a.x) / L, uy = (pc.b.y - pc.a.y) / L;
                  const ts = x.m.pecas.filter((q) => q.tipo === "pontalete" || q.tipo === "tesoura").flatMap((q) => (q.tipo === "pontalete" ? [q.a] : [q.a, q.b])).filter((q) => distSeg(q, pc.a, pc.b) < 0.3).map((q) => (q.x - pc.a.x) * ux + (q.y - pc.a.y) * uy);
                  const marcos = [0, ...ts.filter((s) => s > 0.05 && s < L - 0.05).sort((a, b) => a - b), L]; let m0 = 0, mL = 0; for (let k = 0; k < marcos.length - 1; k++) if (marcos[k + 1] - marcos[k] > mL) { mL = marcos[k + 1] - marcos[k]; m0 = marcos[k]; }
                  const s = m0 + mL / 2; return { x: pc.a.x + ux * s, y: pc.a.y + uy * s }; };
                return (
                  <div data-tp-telhado-edicao="1" style={{ marginTop: 8, display: "grid", gap: 6 }}>
                    {apoio && <button style={bt} onClick={() => { excluirSelecao(); }}>Apagar este apoio</button>}
                    {linha && <button style={bt} onClick={() => { const q = meioMaiorVao(); editarTelhado((e) => [...e, { tipo: "apoio", x: q.x, y: q.y }]); avisar("Pontalete posto no meio do maior vão (alteração à mão)."); }}>Pôr pontalete no maior vão</button>}
                    {eds.length > 0 && <button style={bt} onClick={() => { editarTelhado(() => []); setSel([]); avisar("Telhado de volta ao lançamento automático."); }}>Voltar ao automático ({eds.length} alteraç{eds.length > 1 ? "ões" : "ão"})</button>}
                  </div>
                );
              })()}
              {sel.length === 1 && (() => {
                const id = sel[0].slice(1), pl = est.pilares.find((x) => x.id === id), v = est.vigas.find((x) => x.id === id);
                if (!pl && !v) return null;
                const bt = { ...btn, minHeight: 30, fontSize: 12.5, padding: "4px 10px" };
                const alterado = pl ? pl.manual === "movido" || pl.secManual : v.secManual;
                return (
                  <div style={{ marginTop: 8 }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                      {pl ? (<>
                        <TpCampo id="tp-estpl-b" rotulo="b (cm)" casas={0} valor={Math.round(pl.b * 100)} onConfirmar={(x) => x >= 12 && x <= 100 && estPilarSecao(pl, { b: x / 100 })} />
                        <TpCampo id="tp-estpl-h" rotulo="h (cm)" casas={0} valor={Math.round(pl.h * 100)} onConfirmar={(x) => x >= 12 && x <= 200 && estPilarSecao(pl, { h: x / 100 })} />
                      </>) : (<>
                        <TpCampo id="tp-estvg-b" rotulo="b (cm)" casas={0} valor={Math.round(v.b_ * 100)} onConfirmar={(x) => x >= 10 && x <= 60 && estVigaSecao(v, { b_: x / 100 })} />
                        <TpCampo id="tp-estvg-h" rotulo="h (cm, fixa)" casas={0} valor={Math.round(v.h * 100)} onConfirmar={(x) => x >= 15 && x <= 150 && estVigaSecao(v, { h: x / 100 })} />
                      </>)}
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                      {pl && <button style={bt} onClick={() => estPilarSecao(pl, { ang: r3(((pl.ang || 0) + Math.PI / 2) % Math.PI) })}>Girar 90°</button>}
                      {pl && <button style={bt} onClick={() => { setEstMover(pl.id); setSel([]); setFerramenta("estMover"); if (isMobile) setMenuAberto(false); }}>Mover</button>}
                      <button style={{ ...bt, color: "#b91c1c" }} onClick={() => { estAplicarOps([estOpApagar(id)]); setSel([]); }}>Apagar</button>
                      {alterado && <button style={bt} onClick={() => estRestaurar(pl || v)}>Voltar ao automático</button>}
                    </div>
                    <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 6, lineHeight: 1.4 }}>
                      {pl && pl.manual === "novo" ? "Pilar lançado à mão. " : v && v.manual === "novo" ? "Viga lançada à mão. " : alterado ? "Alterado à mão (marcado com * na planta). " : "Do lançamento automático. "}
                      {v ? "A altura digitada fica fixa: o cálculo avisa se não passar, em vez de aumentar." : "Se a arquitetura mudar, a alteração continua valendo no mesmo lugar."}
                    </div>
                  </div>
                );
              })()}
            </div>
          );
        })()}
        {selO.length > 0 && sel.length === selO.length && (() => {
          const ids = selO.map((x) => x.o.id), um = selO.length === 1 ? selO[0] : null;
          const tipoComum = comum(selO, (x) => TP_ESQ.indexOf(tpEsq(x.o.tipo)));
          const t = tipoComum != null ? TP_ESQ[tipoComum] : null;
          const viz = um ? tpVizinhos(paredes, um.i, um.o.x - um.o.larg / 2, um.o.x + um.o.larg / 2) : null;
          const dA = um ? um.o.x - um.o.larg / 2 - viz.antes : 0, dB = um ? viz.depois - (um.o.x + um.o.larg / 2) : 0;
          const madeiraSel = comum(selO, (x) => ((x.o.mat || tpEsq(x.o.tipo).mat) === "madeira" ? 1 : 0)) === 1;
          const selStyle = { width: "100%", padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13.5, fontFamily: "inherit", background: "#fff" };
          return (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div style={{ gridColumn: "1 / -1" }}>
                <label htmlFor="tp-o-tipo" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>Tipo</label>
                <select id="tp-o-tipo" value={t ? t.id : ""} style={selStyle}
                  onChange={(e) => { const n = tpEsq(e.target.value); editarAberturas(ids, (o) => ({ ...o, tipo: n.id, ...((tpEsq(o.tipo).cat === "J") === (n.cat === "J") ? {} : { alt: n.alt, peit: n.peit }), ...(n.cat === "G" && tpEhPortao(o.tipo) ? {} : n.mat ? { mat: n.mat } : { mat: undefined }), ...(n.cat === "G" && !(TP_FOLHAS_OPC[n.id] || []).includes(o.folhas) ? { folhas: undefined } : {}) })); }}>
                  {!t && <option value="">vários</option>}
                  {TP_ESQ.map((x) => <option key={x.id} value={x.id}>{x.rotulo}</option>)}
                </select>
              </div>
              {t && TP_FOLHAS_OPC[t.id] && (() => {
                const fc = comum(selO, (x) => tpFolhas(x.o));
                return (
                  <div style={{ gridColumn: "1 / -1" }}>
                    <label htmlFor="tp-o-folhas" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>Folhas</label>
                    <select id="tp-o-folhas" value={fc == null ? "" : String(fc)} style={selStyle}
                      onChange={(e) => { const n = +e.target.value; editarAberturas(ids, (o) => (tpGiro(o.tipo) ? { ...o, tipo: n === 2 ? "porta_giro2" : "porta_giro", folhas: undefined } : { ...o, folhas: n })); }}>
                      {fc == null && <option value="">várias</option>}
                      {TP_FOLHAS_OPC[t.id].map((n) => <option key={n} value={n}>{n} folha{n > 1 ? "s" : ""}</option>)}
                    </select>
                  </div>
                );
              })()}
              <TpCampo id="tp-o-larg" rotulo="Largura (m)" valor={comum(selO, (x) => x.o.larg)} onConfirmar={(v) => editarAberturas(ids, (o) => ({ ...o, larg: v }))} />
              <TpCampo id="tp-o-alt" rotulo="Altura (m)" valor={comum(selO, (x) => x.o.alt)} onConfirmar={(v) => editarAberturas(ids, (o) => ({ ...o, alt: v }))} />
              <TpCampo id="tp-o-peit" rotulo="Peitoril (m)" min={-0.0001} valor={comum(selO, (x) => x.o.peit || 0)} somenteLeitura={!!t && t.cat !== "J" && t.cat !== "G"} onConfirmar={(v) => editarAberturas(ids, (o) => ({ ...o, peit: v }))} />
              {t && t.mat && tpGiro(t.id) ? (
                <div style={{ minWidth: 0 }}>
                  <label htmlFor="tp-o-mat" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>Material</label>
                  <select id="tp-o-mat" value={madeiraSel ? "madeira" : "aluminio"} style={selStyle} onChange={(e) => editarAberturas(ids, (o) => ({ ...o, mat: e.target.value }))}>
                    <option value="madeira">Madeira</option><option value="aluminio">Alumínio</option>
                  </select>
                </div>
              ) : <TpCampo id="tp-o-area" rotulo="Área do vão (m²)" valor={comum(selO, (x) => x.o.larg * x.o.alt)} somenteLeitura onConfirmar={() => {}} />}
              {t && t.cat === "G" && (() => {
                const md0 = selO.map((x) => x.o.modelo || "barras"), mc = md0.every((v) => v === md0[0]) ? md0[0] : null, mo = comum(selO, (x) => (x.o.motor ? 1 : 0));
                return (<>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <label htmlFor="tp-o-modelo" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>Modelo</label>
                    <select id="tp-o-modelo" value={mc || ""} style={selStyle} onChange={(e) => editarAberturas(ids, (o) => ({ ...o, modelo: e.target.value }))}>
                      {mc == null && <option value="">vários</option>}
                      {TP_PORTAO_MODELOS.map((m) => <option key={m.id} value={m.id}>{m.rotulo}</option>)}
                    </select>
                  </div>
                  {(() => { const ma0 = selO.map((x) => x.o.mat || "aco"), mac = ma0.every((v) => v === ma0[0]) ? ma0[0] : null; return (
                    <div style={{ gridColumn: "1 / -1" }}>
                      <label htmlFor="tp-o-pmat" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>Material</label>
                      <select id="tp-o-pmat" value={mac || ""} style={selStyle} onChange={(e) => editarAberturas(ids, (o) => ({ ...o, mat: e.target.value }))}>
                        {mac == null && <option value="">vários</option>}
                        {TP_PORTAO_MATERIAIS.map((m) => <option key={m.id} value={m.id}>{m.rotulo}</option>)}
                      </select>
                    </div>); })()}
                  {mc === "barras" && <TpCampo id="tp-o-perfil" rotulo="Perfil da barra (mm)" casas={0} valor={comum(selO, (x) => tpPortaoParams(x.o).perfil)} onConfirmar={(v) => editarAberturas(ids, (o) => ({ ...o, perfil: Math.max(10, Math.min(80, v)) }))} />}
                  {mc === "barras" && <TpCampo id="tp-o-vaob" rotulo="Vão entre barras (cm)" casas={1} valor={comum(selO, (x) => tpPortaoParams(x.o).vaoBarras)} onConfirmar={(v) => editarAberturas(ids, (o) => ({ ...o, vaoBarras: Math.max(2, Math.min(40, v)) }))} />}
                  {t.id !== "grade_fixa" && <label data-tp-portao-motor="1" style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#111827", cursor: "pointer" }}>
                    <input type="checkbox" checked={mo === 1} onChange={(e) => editarAberturas(ids, (o) => ({ ...o, motor: e.target.checked }))} />
                    Automatizado (com motor)
                  </label>}
                </>);
              })()}
              {um && <TpCampo id="tp-o-da" rotulo="Até a parede (lado A)" min={-0.0001} valor={Math.max(0, dA)} onConfirmar={(v) => editarAberturas(ids, (o) => ({ ...o, x: r3(viz.antes + v + o.larg / 2) }))} />}
              {um && <TpCampo id="tp-o-db" rotulo="Até a parede (lado B)" min={-0.0001} valor={Math.max(0, dB)} onConfirmar={(v) => editarAberturas(ids, (o) => ({ ...o, x: r3(viz.depois - v - o.larg / 2) }))} />}
              {um && (
                <button style={{ ...btn, gridColumn: "1 / -1", minHeight: 30, padding: "4px 8px", fontSize: 12.5 }} disabled={Math.abs(dA - dB) < 0.005}
                  onClick={() => editarAberturas(ids, (o) => ({ ...o, x: r3((viz.antes + viz.depois) / 2) }))}>
                  {Math.abs(dA - dB) < 0.005 ? "Centralizada entre as paredes" : "Centralizar entre as paredes (EQ)"}
                </button>
              )}
              {t && t.cat !== "V" && t.id !== "fixo" && t.id !== "grade_fixa" && (
                <div style={{ gridColumn: "1 / -1", display: "flex", gap: 6 }}>
                  <button style={{ ...btn, flex: 1, minHeight: 30, padding: "4px 8px", fontSize: 12.5 }} title="Espaço" onClick={() => inverterAberturas("mao")}>Inverter mão</button>
                  <button style={{ ...btn, flex: 1, minHeight: 30, padding: "4px 8px", fontSize: 12.5 }} title="Shift + Espaço" onClick={() => inverterAberturas("lado")}>Inverter lado</button>
                </div>
              )}
              <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: "#4b5563", lineHeight: 1.4 }}>
                {madeiraSel
                  ? "Porta de madeira: no orçamento entra pelos Cômodos da obra (kit de porta)."
                  : t && t.cat === "V" ? "Vão livre: abre a parede, sem esquadria. Entra no desconto de aberturas."
                  : t && t.id === "grade_fixa" ? "Grade fixa: vai para Portões do orçamento de obra (m² do vão pelo material e modelo), pelo código GR do quadro."
                  : t && t.cat === "G" ? "Portão: vai para Portões do orçamento de obra (m² do vão pelo material e modelo, mais o motor se automatizado), pelo código PT do quadro."
                  : "Alumínio: vai para as esquadrias do orçamento de obra (linha Gold), agrupada pelo código do quadro."}
                {" "}Arraste na planta para mudar de posição ou de parede.
              </div>
            </div>
          );
        })()}
        {selP.length > 0 && !selA.length && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {selP.length === 1 && (() => {
              // parede quase no esquadro (até 15°): um clique deixa a 90°, levando
              // junto as paredes ligadas na ponta que se move (elas esticam/encolhem)
              const w = paredes[selP[0]], dx = w.b.x - w.a.x, dy = w.b.y - w.a.y, desvio = Math.atan2(Math.min(Math.abs(dx), Math.abs(dy)), Math.max(Math.abs(dx), Math.abs(dy))) * 180 / Math.PI;
              if (!(desvio > 0.05 && desvio < 15)) return null;
              return <button style={{ ...btn, gridColumn: "1 / -1", minHeight: 30, padding: "4px 8px", fontSize: 12.5 }} title={`Está ${tpFmt(desvio, 1)}° fora do esquadro`} onClick={() => endireitarParede(selP[0])}>Endireitar a 90° <span style={{ color: "#9ca3af" }}>({tpFmt(desvio, 1)}° fora)</span></button>;
            })()}
            {selP.length === 1 && <div style={{ gridColumn: "1 / -1" }}><TpCampo id="tp-p-comp" rotulo="Comprimento (m)" valor={tpLen(paredes[selP[0]])} onConfirmar={(v) => mudarComprimento(selP[0], v)} /></div>}
            <TpCampo id="tp-p-alt" rotulo="Altura (m)" valor={comum(selP, (i) => paredes[i].h)} onConfirmar={(v) => editarParedes(selP, (w) => ({ ...w, h: v }))} />
            <TpCampo id="tp-p-esp" rotulo="Espessura (cm)" casas={0} valor={comum(selP, (i) => Math.round(paredes[i].t * 100))} onConfirmar={(v) => editarParedes(selP, (w) => ({ ...w, t: v / 100 }))} />
            {(() => {
              // tipo de alvenaria: dá o peso da parede (NBR 6120) para as cargas
              const cs = selP.map((i) => esAlvenariaDe(paredes[i]));
              const sist = igualEm(cs, (c) => c.sist), bloco = igualEm(cs, (c) => c.bloco), rev = igualEm(cs, (c) => c.rev);
              const S = esAlvSistema(sist || cs[0].sist), blocos = Object.keys(S.esp).map(Number).sort((a, b) => a - b);
              const mudar = (patch) => editarParedes(selP, (w) => {
                const a = { ...esAlvenariaDe(w), ...patch }, s2 = esAlvSistema(a.sist), bs = Object.keys(s2.esp).map(Number);
                if (!bs.includes(+a.bloco)) a.bloco = bs.reduce((m, b) => (Math.abs(b - a.bloco) < Math.abs(m - a.bloco) ? b : m), bs[0]);
                return { ...w, alv: { sist: a.sist, bloco: +a.bloco, rev: +a.rev } };
              });
              const c1 = selP.length === 1 ? esCargaParede(paredes[selP[0]], hVigaEst) : null;
              return (<>
                <div style={{ gridColumn: "1 / -1" }}>
                  <label htmlFor="tp-p-alv" style={lblCarga}>Alvenaria</label>
                  <select id="tp-p-alv" value={sist || ""} onChange={(e) => mudar({ sist: e.target.value })} style={selCarga}>
                    {!sist && <option value="">vários</option>}
                    {ES_CARGAS.alvenarias.sistemas.map((x) => <option key={x.id} value={x.id}>{x.rotulo}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="tp-p-bloco" style={lblCarga}>Bloco (cm)</label>
                  <select id="tp-p-bloco" value={bloco == null ? "" : String(bloco)} onChange={(e) => mudar({ bloco: +e.target.value })} style={selCarga}>
                    {bloco == null && <option value="">vários</option>}
                    {blocos.map((b) => <option key={b} value={String(b)}>{tpFmt(b, b % 1 ? 1 : 0)}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="tp-p-rev" style={lblCarga}>Revest. por face</label>
                  <select id="tp-p-rev" value={rev == null ? "" : String(rev)} onChange={(e) => mudar({ rev: +e.target.value })} style={selCarga}>
                    {rev == null && <option value="">vários</option>}
                    <option value="0">sem</option><option value="1">1 cm</option><option value="2">2 cm</option>
                  </select>
                </div>
                {c1 && (
                  <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "#374151", lineHeight: 1.45 }}>
                    Peso: <b style={{ fontWeight: 600 }}>{tpFmt(c1.g)} kN/m²</b> · {tpFmt(c1.linha)} kN/m sobre {hVigaEst ? "a viga" : "a base"} ({tpFmt(c1.hLivre)} m de parede)
                    {c1.auto && <span style={{ display: "block", fontSize: 11.5, color: "#6b7280" }}>Deduzido da espessura; escolha a alvenaria para fixar.</span>}
                  </div>
                )}
                {notaNorma(ES_CARGAS.alvenarias.fonte)}
              </>);
            })()}
          </div>
        )}
        {selP.length > 0 && pavsOrd.findIndex((p) => p.id === pavAtivo) < pavsOrd.length - 1 && (
          <button style={{ ...btn, width: "100%", minHeight: 30, padding: "4px 8px", fontSize: 12.5, marginTop: 8 }} onClick={() => levarParaCima(selP)}>
            Levar {selP.length > 1 ? `estas ${selP.length} paredes` : "esta parede"} para o {pavsOrd[pavsOrd.findIndex((p) => p.id === pavAtivo) + 1].nome}
          </button>
        )}
        {selP.length > 0 && selP.some((i) => paredes[i] && (paredes[i].semCota || paredes[i].cotaDesl)) && (
          <button style={{ ...btn, width: "100%", minHeight: 30, padding: "4px 8px", fontSize: 12.5, marginTop: 8 }}
            onClick={() => editarParedes(selP, (w) => { const { semCota, cotaDesl, ...r } = w; return r; })}>
            Voltar o comprimento da parede (mostrar no lugar padrão)
          </button>
        )}
        {sel.length === 1 && sel[0][0] === "x" && cortes[+sel[0].slice(1)] && (() => {
          const ci = +sel[0].slice(1), ct = cortes[ci], mudarCt = (f) => registrar() || setCortes((cs) => cs.map((c, i) => (i === ci ? { ...c, ...f } : c)));
          return (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <label style={{ fontSize: 12, color: "#4b5563", display: "grid", gap: 4 }}>Nome
                <input key={ct.id} defaultValue={ct.nome} maxLength={4} onBlur={(e) => { const v = e.target.value.trim().toUpperCase(); if (v && v !== ct.nome) mudarCt({ nome: v }); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); e.stopPropagation(); }}
                  style={{ padding: "6px 8px", border: "1px solid #d1d5db", borderRadius: 6, fontSize: 13, textTransform: "uppercase", fontFamily: "inherit" }} />
              </label>
              <TpCampo id="tp-corte-prof" rotulo="Vista até (m)" valor={ct.prof || 15} onConfirmar={(x) => mudarCt({ prof: Math.max(0.5, Math.min(100, x)) })} />
              <button style={{ ...btn, minHeight: 30, padding: "4px 8px", fontSize: 12.5 }} onClick={() => mudarCt({ lado: -(ct.lado || 1) })}>Inverter direção</button>
              <button style={{ ...btn, minHeight: 30, padding: "4px 8px", fontSize: 12.5, fontWeight: 600 }} onClick={() => { setVerCorte(ct.id); setModo("corte"); if (isMobile) setMenuAberto(false); }}>Ver o corte</button>
              <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: "#4b5563", lineHeight: 1.4 }}>Arraste a linha para mover e os quadradinhos das pontas para esticar. “Vista até” é quanto se enxerga além da linha. Vale para todos os pavimentos.</div>
              <button style={{ ...btn, gridColumn: "1 / -1", minHeight: 30, padding: "4px 8px", fontSize: 12.5, color: "#b91c1c" }} onClick={excluirSelecao}>Excluir corte</button>
            </div>
          );
        })()}
        {sel.length > 0 && sel.every((k) => k[0] === "l") && (
          <div style={{ fontSize: 12, color: "#4b5563", lineHeight: 1.45 }}>
            Comprimento da parede: arraste para mudar de lugar; Delete (ou Excluir) tira da planta. Para voltar, selecione a parede e use “Voltar o comprimento da parede”.
            <button style={{ ...btn, width: "100%", minHeight: 30, padding: "4px 8px", fontSize: 12.5, marginTop: 8, color: "#b91c1c" }} onClick={excluirSelecao}>Excluir comprimento</button>
          </div>
        )}
        {selA.length === 1 && !selP.length && areas[selA[0]].tipo === "separador" && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 8 }}>
            <TpCampo id="tp-sep-comp" rotulo="Comprimento (m)" valor={tpLen({ a: areas[selA[0]].pts[0], b: areas[selA[0]].pts[1] })}
              onConfirmar={(Lnovo) => editarAreas([selA[0]], (x) => { const a = x.pts[0], b = x.pts[1], l0 = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { ...x, pts: [a, { x: r3(a.x + (b.x - a.x) / l0 * Lnovo), y: r3(a.y + (b.y - a.y) / l0 * Lnovo) }] }; })} />
            <div style={{ fontSize: 11.5, color: "#4b5563", lineHeight: 1.4 }}>Divide ambientes sem parede (ex.: cozinha integrada à sala). Não entra no quantitativo. Arraste as pontas para ajustar.</div>
          </div>
        )}
        {selA.length === 1 && !selP.length && areas[selA[0]].tipo === "ambiente" && (() => {
          const ai = selA[0], a = areas[ai];
          return (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div style={{ gridColumn: "1 / -1" }}>
                <label htmlFor="tp-amb-nome" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>Nome</label>
                <input id="tp-amb-nome" key={"amb" + ai + (a.nome || "")} defaultValue={a.nome || ""}
                  onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== a.nome) editarAreas([ai], (x) => ({ ...x, nome: v })); }}
                  onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                  style={{ width: "100%", boxSizing: "border-box", padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontFamily: "inherit" }} />
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
                  {TP_NOMES_AMBIENTE.slice(0, 9).map((n) => (
                    <button key={n} onClick={() => editarAreas([ai], (x) => ({ ...x, nome: n }))} style={{ border: "1px solid #e5e7eb", background: a.nome === n ? "#eef5ff" : "#fff", color: a.nome === n ? TP_AZUL : "#374151", borderRadius: 999, padding: "3px 9px", fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>{n}</button>
                  ))}
                </div>
              </div>
              <TpCampo id="tp-amb-area" rotulo="Área (m²)" valor={tpAreaPoli(a.pts)} somenteLeitura onConfirmar={() => {}} />
              <TpCampo id="tp-amb-per" rotulo="Perímetro (m)" valor={tpPerimPoli(a.pts)} somenteLeitura onConfirmar={() => {}} />
              <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: a.aberto ? "#92400e" : "#4b5563", lineHeight: 1.4 }}>
                {a.aberto ? "As paredes em volta não fecham mais este cômodo; a área mostrada é a última válida." : "Área pela face interna das paredes. Mexeu nas paredes, ela se refaz sozinha."}
              </div>
              {(() => {
                const cpA = tpContrapisosAmbientes(areas).find((c) => c.i === ai);
                const cpDesenhado = !a.semContrapiso && !a.aberto && !cpA;
                return (
                  <div data-tp-amb-contrapiso="1" style={{ gridColumn: "1 / -1", borderTop: "1px solid #f0f2f5", paddingTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, alignItems: "end" }}>
                    <label style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#111827", cursor: "pointer" }}>
                      <input type="checkbox" checked={!a.semContrapiso} onChange={(e) => editarAreas([ai], (x) => { const { semContrapiso: _s, ...y } = x; return e.target.checked ? y : { ...y, semContrapiso: true }; })} />
                      Contrapiso sob o piso
                    </label>
                    {!a.semContrapiso && !cpDesenhado && <TpCampo id="tp-amb-cpesp" rotulo="Espessura (cm)" casas={0} valor={Math.round((a.cpEsp > 0 ? a.cpEsp : TP_CP_AMB_ESP) * 100)} onConfirmar={(v) => editarAreas([ai], (x) => ({ ...x, cpEsp: Math.max(1, v) / 100 }))} />}
                    {cpA && <TpCampo id="tp-amb-cpvol" rotulo="Volume (m³)" valor={cpA.vol} somenteLeitura onConfirmar={() => {}} />}
                    <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: "#4b5563", lineHeight: 1.4 }}>
                      {a.semContrapiso ? "Sem contrapiso neste ambiente (não entra no 3D nem no quantitativo)." : cpDesenhado ? "Já há um contrapiso desenhado debaixo deste ambiente; vale o desenhado." : "Mesma área do piso; aparece no 3D e entra no quantitativo e no orçamento."}
                    </div>
                  </div>
                );
              })()}
              {TP_PECAS_POR_COMODO[tpComodoDoNome(a.nome || "")] && (
                <button data-tp-sugerir-amb="1" style={{ ...btn, gridColumn: "1 / -1", minHeight: 30, padding: "4px 8px", fontSize: 12.5 }} onClick={() => sugerirPecas([ai])}>
                  Sugerir peças ({[...new Set(TP_PECAS_POR_COMODO[tpComodoDoNome(a.nome || "")].map((x) => tpPecaDef(x.peca).nome.toLowerCase()))].join(", ")})
                </button>
              )}
              {!(a.id && areas.some((x) => x.tipo === "cota" && x.amb === a.id)) && (
                <button style={{ ...btn, gridColumn: "1 / -1", minHeight: 30, padding: "4px 8px", fontSize: 12.5 }}
                  onClick={() => { const id = a.id || tpNovoIdAmb(), am = { ...a, id }; mudar(null, [...areas.map((x, i) => (i === ai ? am : x)), ...tpCotasNovas(am, areas, paredes)]); }}>
                  Inserir cotas do ambiente
                </button>
              )}
            </div>
          );
        })()}
        {selA.length === 1 && !selP.length && areas[selA[0]].tipo === "telhado" && (() => {
          const ai = selA[0], a = areas[ai], g = geoTelhado(a);
          const mudarLado = (k, patch) => editarAreas([ai], (x) => ({ ...x, lados: x.pts.map((_, j) => ({ inclina: true, pct: tpTelha(x.telha).pct, ...((x.lados || [])[j] || {}), ...(j === k ? patch : {}) })) }));
          return (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div style={{ gridColumn: "1 / -1" }}>
                <label htmlFor="tp-t-telha" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>Telha</label>
                <select id="tp-t-telha" value={tpTelha(a.telha).id} onChange={(e) => editarAreas([ai], (x) => { const { telhaPor: _p, ...y } = x; return { ...y, telha: e.target.value }; })}
                  style={{ width: "100%", padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13.5, fontFamily: "inherit", background: "#fff" }}>
                  {TP_TELHAS.map((t) => <option key={t.id} value={t.id}>{t.rotulo} · {t.pct}%</option>)}
                </select>
                {a.telhaPor && (
                  <div data-tp-telha-origem="1" style={{ fontSize: 11.5, lineHeight: 1.4, marginTop: 4, color: a.telhaPor === "nome" ? "#6b7280" : "#92400e" }}>
                    {a.telhaPor === "nome" ? `Do IFC, pelo material${a.nomeIfc ? `: ${a.nomeIfc.split("|")[0].replace(/^Telhado b[aá]sico:/i, "").trim()}` : ""}.` : "Do IFC: o arquivo não diz o material; a telha foi escolhida pela inclinação. Confira e troque se for outra."}
                  </div>
                )}
                <button style={{ ...btn, minHeight: 28, padding: "3px 8px", fontSize: 12, marginTop: 6, width: "100%" }}
                  onClick={() => editarAreas([ai], (x) => ({ ...x, lados: x.pts.map((_, j) => ({ ...((x.lados || [])[j] || { inclina: true }), pct: tpTelha(x.telha).pct })) }))}>
                  Usar {tpTelha(a.telha).pct}% nos lados inclinados
                </button>
              </div>
              {(() => {
                const ct = esCargaTelhado(a, pctMedioTelhado(a));
                return (<>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <label htmlFor="tp-t-estr" style={lblCarga}>Estrutura do telhado</label>
                    <select id="tp-t-estr" value={a.estrutura || "madeira"} onChange={(e) => editarAreas([ai], (x) => ({ ...x, estrutura: e.target.value }))} style={selCarga}>
                      <option value="madeira">Madeira (tesouras, terças, caibros e ripas)</option>
                      <option value="aco">Metálica (aço)</option>
                    </select>
                  </div>
                  {ct.modo === "somado" && ct.telhaG == null && <div style={{ gridColumn: "1 / -1" }}><TpCampo id="tp-t-ptelha" rotulo="Peso da telha (kN/m², do fabricante)" vazio="Informe o peso" min={-0.0001} valor={a.pesoTelha != null ? +a.pesoTelha : null} onConfirmar={(v) => editarAreas([ai], (x) => ({ ...x, pesoTelha: v }))} /></div>}
                  {ct.modo === "somado" && <div style={{ gridColumn: "1 / -1" }}><TpCampo id="tp-t-pestr" rotulo="Peso da estrutura (kN/m² em planta)" vazio="Informe o peso" min={-0.0001} valor={a.pesoEstrutura != null && a.pesoEstrutura !== "" ? +a.pesoEstrutura : null} onConfirmar={(v) => editarAreas([ai], (x) => ({ ...x, pesoEstrutura: v }))} /></div>}
                  <div style={{ gridColumn: "1 / -1" }}><TpCampo id="tp-t-sobre" rotulo="Sobrecarga (kN/m² em planta, NBR 6120)" vazio={`${tpFmt(ct.q)} (pela inclinação)`} min={-0.0001} valor={ct.qInformada ? ct.q : null} onConfirmar={(v) => editarAreas([ai], (x) => ({ ...x, sobrecarga: v != null && v >= 0 ? v : null }))} /></div>
                  <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "#374151", lineHeight: 1.45 }}>
                    {ct.falta
                      ? <span style={{ color: "#b45309" }}>Peso estimado: <b style={{ fontWeight: 600 }}>{tpFmt(ct.g)} kN/m²</b> em planta (telha {tpFmt(ct.telhaPlanta)}{ct.estimado.telha ? " estimada" : ""} + estrutura {tpFmt(ct.estr)}{ct.estimado.estrutura ? " estimada" : ""}) · total {tpFmt(ct.g * (g.areaProjecao || 0), 1)} kN. Informe o peso {ct.estimado.telha ? "da telha (não está na tabela da norma)" : "da estrutura (a tabela da norma não traz esta combinação)"} do fabricante para trocar a estimativa.</span>
                      : <>Peso: <b style={{ fontWeight: 600 }}>{tpFmt(ct.g)} kN/m²</b> em planta {ct.modo === "pronto" ? <span style={{ color: "#6b7280" }}>(telhado pronto da tabela, com a estrutura)</span> : <span style={{ color: "#6b7280" }}>(telha {tpFmt(ct.telhaPlanta)} + estrutura {tpFmt(ct.estr)})</span>}{" "}· total {tpFmt(ct.g * (g.areaProjecao || 0), 1)} kN · sobrecarga {tpFmt(ct.q)} kN/m² ({tpFmt(ct.q * (g.areaProjecao || 0), 1)} kN){ct.qInformada ? "" : <span style={{ color: "#6b7280" }}> pela inclinação</span>}</>}
                  </div>
                  {notaNorma(ES_CARGAS.telhas.fonte)}
                </>);
              })()}
              <TpCampo id="tp-t-beiral" rotulo="Beiral (cm)" casas={0} min={-0.0001} valor={Math.round((a.beiral || 0) * 100)} onConfirmar={(v) => editarAreas([ai], (x) => ({ ...x, beiral: v / 100, ...(x.lados ? { lados: x.lados.map((l) => { if (!l || l.beiral == null) return l; const { beiral: _b, ...r } = l; return r; }) } : {}) }))} />
              {(a.lados || []).some((l) => l && l.beiral != null) && <div data-tp-beiral-lados="1" style={{ gridColumn: "1 / -1", fontSize: 11.5, color: "#6b7280", lineHeight: 1.4 }}>Do IFC: beiral por lado ({(a.lados || []).map((l) => tpFmt(((l && l.beiral != null ? l.beiral : a.beiral) || 0) * 100, 0)).join(" · ")} cm); o lado que termina na parede ou platibanda fica sem beiral. Digitar o beiral vale para todos os lados.</div>}
              <div style={{ minWidth: 0 }}>
                <TpCampo id="tp-a-cota" rotulo="Nível do apoio (m)" min={-0.0001} valor={g.cota} onConfirmar={(v) => editarAreas([ai], (x) => ({ ...x, cota: v, cotaManual: true }))} />
                {a.cotaManual
                  ? <button style={{ border: "none", background: "none", color: TP_AZUL, fontSize: 11.5, padding: "3px 0 0", cursor: "pointer", fontFamily: "inherit" }} onClick={() => editarAreas([ai], (x) => ({ ...x, cotaManual: false }))}>Voltar ao automático</button>
                  : <div style={{ fontSize: 11, color: "#6b7280", paddingTop: 3 }}>automático: topo da laje/paredes</div>}
              </div>
              <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "#4b5563", marginTop: 2 }}>Lados (o número aparece na planta)</div>
              <div style={{ gridColumn: "1 / -1", display: "flex", flexDirection: "column", gap: 6 }}>
                {g.lados.map((L, k) => (
                  <div key={k} style={{ display: "grid", gridTemplateColumns: "22px 1fr 76px", gap: 6, alignItems: "center" }}>
                    <span style={{ width: 20, height: 20, borderRadius: 10, background: TP_AZUL, color: "#fff", fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>{k + 1}</span>
                    <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "#111827", cursor: "pointer", minWidth: 0 }}>
                      <input type="checkbox" id={"tp-t-l" + k} checked={L.inclina} onChange={(e) => mudarLado(k, { inclina: e.target.checked })} />
                      <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{tpFmt(L.l)} m · {L.inclina ? "água" : "oitão"}</span>
                    </label>
                    {L.inclina
                      ? <TpCampo id={"tp-t-p" + k} rotulo="" casas={0} valor={L.s * 100} onConfirmar={(v) => mudarLado(k, { pct: v })} />
                      : <span style={{ fontSize: 12, color: "#9ca3af", textAlign: "center" }}>—</span>}
                  </div>
                ))}
              </div>
              <TpCampo id="tp-t-proj" rotulo="Projeção (m²)" valor={g.areaProjecao} somenteLeitura onConfirmar={() => {}} />
              <TpCampo id="tp-t-real" rotulo="Telhado real (m²)" valor={g.areaReal} somenteLeitura onConfirmar={() => {}} />
              <TpCampo id="tp-t-cume" rotulo="Altura da cumeeira (m)" valor={g.cumeeira} somenteLeitura onConfirmar={() => {}} />
              {!g.convexo && <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: "#92400e", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 6, padding: "6px 8px" }}>O contorno tem canto para dentro (em L, em U). Divida em dois telhados retangulares, como no Revit; por enquanto ele aparece plano.</div>}
              <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: "#4b5563", lineHeight: 1.4 }}>Marque os lados que têm água. Todos marcados = 4 águas; dois opostos = 2 águas com oitões; um só = 1 água. O contorno muda arrastando os cantos e lados na planta.</div>
            </div>
          );
        })()}
        {selA.length === 1 && !selP.length && tpEhLum(areas[selA[0]]) && (() => {
          const ai = selA[0], a = areas[ai], ed = (m) => editarAreas([ai], (x) => ({ ...x, ...m })), luz = a.tipo === "luz";
          const am = areas.find((x) => x.tipo === "ambiente" && ((a.amb && x.id === a.amb) || (!a.amb && x.pts && tpDentroPoli(a, x.pts))));
          const letras = [...new Set([...areas.filter(tpEhLum).flatMap((x) => String(x.cmd || "").split(",")).filter(Boolean), letraLivre()])].sort();
          const vaMin = am && am.pts ? tpVaIluminacao(tpAreaPoli(am.pts)) : null, vaSoma = am ? areas.filter((x) => x.tipo === "luz" && ((am.id && x.amb === am.id) || (!x.amb && tpDentroPoli(x, am.pts)))).reduce((t, x) => t + (+x.va || 0), 0) : 0;
          return (
            <div data-tp-lum-painel="1" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {luz && (
                <div style={{ gridColumn: "1 / -1" }}>
                  <label htmlFor="tp-lum-tipo" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>Tipo</label>
                  <select id="tp-lum-tipo" value={a.tipoLuz || "plafon"} onChange={(ev) => ed({ tipoLuz: ev.target.value, va: TP_TIPOS_LUZ[ev.target.value].va })} disabled={a.tipoLuz === "fita"}
                    style={{ width: "100%", padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13.5, fontFamily: "inherit", background: "#fff" }}>
                    {Object.entries(TP_TIPOS_LUZ).filter(([k]) => k !== "fita" || a.tipoLuz === "fita").map(([k, t]) => <option key={k} value={k}>{t.nome}</option>)}
                  </select>
                </div>
              )}
              {luz ? (
                <div>
                  <label htmlFor="tp-lum-cmd" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>Comando</label>
                  <select id="tp-lum-cmd" value={a.cmd || ""} onChange={(ev) => ed({ cmd: ev.target.value })}
                    style={{ width: "100%", padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13.5, fontFamily: "inherit", background: "#fff" }}>
                    {letras.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
              ) : (
                <div>
                  <label htmlFor="tp-lum-cmds" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>Comandos (letras)</label>
                  <input id="tp-lum-cmds" defaultValue={a.cmd || ""} key={a.id + (a.cmd || "")} placeholder="Digite as letras"
                    onBlur={(ev) => { const v = ev.target.value.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join(","); if (v && v !== a.cmd) ed({ cmd: v }); }}
                    style={{ width: "100%", boxSizing: "border-box", padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13.5, fontFamily: "inherit" }} />
                </div>
              )}
              {luz ? <TpCampo id="tp-lum-va" rotulo="Carga (VA)" casas={0} valor={a.va || 100} onConfirmar={(x) => ed({ va: Math.max(10, Math.round(x)) })} />
                : <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#111827", cursor: "pointer", alignSelf: "end", paddingBottom: 6 }}>
                    <input type="checkbox" checked={!!a.paralelo} onChange={(ev) => ed({ paralelo: ev.target.checked })} /> Paralelo
                  </label>}
              {!luz && <button onClick={() => ed({ ang: Math.round(((+a.ang || 0) + Math.PI) * 1e6) / 1e6 })} style={{ ...btn, minHeight: 30, fontSize: 12.5 }}>Virar a letra</button>}
              <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "#374151", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: "6px 8px", lineHeight: 1.5 }}>
                {am ? <>
                  <div style={{ fontWeight: 600 }}>{am.nome || "Ambiente"}: {tpFmt(tpAreaPoli(am.pts))} m²</div>
                  <div>Carga dos pontos: {vaSoma} VA · mínimo da NBR 5410: {vaMin} VA. O quadro usa o maior.</div>
                </> : <div>Fora de um ambiente com nome.</div>}
                <div style={{ color: "#6b7280", marginTop: 2 }}>{luz ? "O interruptor com a mesma letra acende este ponto." : "Cada letra é uma tecla: acende os pontos com aquela letra. Paralelo: a mesma letra em mais de uma caixa (duas portas, cabeceira, escada)."}</div>
              </div>
            </div>
          );
        })()}
        {selA.length === 1 && !selP.length && areas[selA[0]].tipo === "peca" && (() => {
          const ai = selA[0], a = areas[ai], d = tpPecaDef(a.peca), dm = tpPecaDims(a), ed = (m) => editarAreas([ai], (x) => ({ ...x, ...m })), v = d.variavel || [];
          const encostar = () => { const enc = tpEncaixarPeca(paredes, tpPecaPonto(a, 0, Math.min(0.1, dm.P / 2)), a.peca, dm); if (enc.parede < 0) { avisar("Nenhuma parede a menos de 0,8 m da peça."); return; } ed({ x: enc.x, y: enc.y, ang: enc.ang }); };
          const pede = tpPecaPedeTexto(a);
          return (
            <div data-tp-peca-painel="1" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div style={{ gridColumn: "1 / -1" }}>
                <label htmlFor="tp-peca-tipo" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>Peça</label>
                <select id="tp-peca-tipo" value={d.id} onChange={(ev) => ed({ peca: ev.target.value })}
                  style={{ width: "100%", padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13.5, fontFamily: "inherit", background: "#fff" }}>
                  {TP_PECA_GRUPOS.map(([g, gr]) => <optgroup key={g} label={gr}>{TP_PECAS.filter((x) => x.grupo === g).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</optgroup>)}
                </select>
              </div>
              {v.includes("L") && (
                <label data-tp-peca-vao="1" style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#111827", cursor: "pointer" }}>
                  <input type="checkbox" checked={!!a.vao} onChange={(ev) => {
                    if (!ev.target.checked) { ed({ vao: false }); return; }
                    const r = tpPecaVao(paredes, a);
                    if (!r) { avisar("Não achei parede dos dois lados desta peça (até 6 m)."); return; }
                    ed({ ...r, vao: true });
                  }} />
                  De parede a parede (acompanha as paredes)
                </label>
              )}
              <TpCampo id="tp-peca-larg" rotulo="Largura (m)" valor={dm.L} somenteLeitura={!v.includes("L") || !!a.vao} onConfirmar={(x) => ed({ larg: Math.max(d.min || 0.3, x) })} />
              <TpCampo id="tp-peca-prof" rotulo="Profundidade (m)" valor={dm.P} somenteLeitura={!v.includes("P")} onConfirmar={(x) => ed({ prof: Math.max(0.3, x) })} />
              <button onClick={() => ed({ ang: r3((+a.ang || 0) + Math.PI / 2) })} style={{ ...btn, minHeight: 30, fontSize: 12.5 }}>Girar 90°</button>
              <button onClick={encostar} style={{ ...btn, minHeight: 30, fontSize: 12.5 }}>Encostar na parede</button>
              {pede.length > 0 && (
                <div data-tp-peca-pede="1" style={{ gridColumn: "1 / -1", fontSize: 12, color: "#374151", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: "6px 8px", lineHeight: 1.5 }}>
                  <div style={{ fontWeight: 600, marginBottom: 2 }}>Pontos que esta peça pede</div>
                  <div>{pede.join("; ")}.</div>
                  <div style={{ color: "#6b7280", marginTop: 2 }}>Vão entrar sozinhos no lançamento elétrico e hidrossanitário.</div>
                </div>
              )}
            </div>
          );
        })()}
        {selA.length === 1 && !selP.length && areas[selA[0]].tipo === "escada" && (() => {
          const ai = selA[0], e = areas[ai], g = tpEscadaGeo(e), ed = (m) => editarAreas([ai], (x) => ({ ...x, ...m }));
          return (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div style={{ gridColumn: "1 / -1" }}>
                <label htmlFor="tp-esc-forma" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>Forma</label>
                <select id="tp-esc-forma" value={e.forma || "reta"} onChange={(ev) => ed({ forma: ev.target.value })}
                  style={{ width: "100%", padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13.5, fontFamily: "inherit", background: "#fff" }}>
                  {TP_ESCADA_FORMAS.map((f) => <option key={f.id} value={f.id}>{f.rotulo}</option>)}
                </select>
              </div>
              <TpCampo id="tp-esc-larg" rotulo="Largura (m)" valor={e.largura || 0.9} onConfirmar={(v) => ed({ largura: Math.max(0.6, v) })} />
              <div style={{ gridColumn: "1 / -1" }}>
                <label htmlFor="tp-esc-corr" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>Corrimão</label>
                <select id="tp-esc-corr" value={e.corrimao || "ambos"} onChange={(ev) => ed({ corrimao: ev.target.value })}
                  style={{ width: "100%", padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13.5, fontFamily: "inherit", background: "#fff" }}>
                  <option value="ambos">Dos dois lados</option><option value="dir">Só à direita (de quem sobe)</option><option value="esq">Só à esquerda (de quem sobe)</option><option value="nenhum">Sem corrimão</option>
                </select>
              </div>
              <TpCampo id="tp-esc-alt" rotulo="Desnível (m)" valor={e.altura || 2.9} onConfirmar={(v) => ed({ altura: Math.max(0.3, v) })} />
              <TpCampo id="tp-esc-n" rotulo="Degraus (espelhos)" casas={0} valor={g.n} somenteLeitura onConfirmar={() => {}} />
              <TpCampo id="tp-esc-e" rotulo="Espelho (cm)" casas={1} valor={g.esp * 100} somenteLeitura onConfirmar={() => {}} />
              <TpCampo id="tp-esc-p" rotulo="Piso (cm)" casas={1} valor={g.piso * 100} somenteLeitura onConfirmar={() => {}} />
              <TpCampo id="tp-esc-c" rotulo={g.forma === "caracol" ? "Diâmetro (m)" : "Comprimento (m)"} valor={g.comp} somenteLeitura onConfirmar={() => {}} />
              <button onClick={() => ed({ ang: r3((e.ang || 0) + Math.PI / 2) })} style={{ ...btn, minHeight: 30, fontSize: 12.5 }}>Girar 90°</button>
              {(e.forma || "reta") !== "reta" && <button onClick={() => ed({ giro: -((e.giro || 1)) })} style={{ ...btn, minHeight: 30, fontSize: 12.5 }}>Inverter giro</button>}
              <button onClick={() => ed({ altura: alturaEscada() })} style={{ ...btn, gridColumn: "1 / -1", minHeight: 30, fontSize: 12.5 }}>Desnível até o pavimento de cima ({tpFmt(alturaEscada())} m)</button>
              {tpAvisosEscada(g, e).length > 0 && (
                <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "#b91c1c", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 8, padding: "6px 8px", lineHeight: 1.45 }}>
                  {tpAvisosEscada(g, e).map((t) => <div key={t}>{t}</div>)}
                </div>
              )}
              {(() => { const q = tpQuantEscada(e); return (
                <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "#374151", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: "6px 8px", lineHeight: 1.55 }}>
                  <div style={{ fontWeight: 600, marginBottom: 2 }}>Quantitativo (vai para o orçamento de obra)</div>
                  {q.forma === "caracol" ? <div>Caracol: estrutura pronta, sem concreto.</div> : <>
                    <div>Concreto: {tpFmt(q.concreto, 3)} m³ · Fôrma: {tpFmt(q.formaM2)} m²</div>
                    <div>Aço (80 kg/m³): ~{q.aco} kg · Escoras: {tpFmt(q.fundo)} m² de fundo</div>
                  </>}
                  <div>Revestimento (pisos + espelhos): {tpFmt(q.revestimento)} m²{q.corrimao ? ` · Corrimão: ${tpFmt(q.corrimao)} m` : ""}</div>
                </div>
              ); })()}
              <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: "#4b5563", lineHeight: 1.4 }}>
                {`2 × espelho + piso = ${tpFmt((2 * g.esp + g.piso) * 100, 1)} cm (NBR 9050: 63 a 65). `}Arraste a escada para mudar de lugar; o quadradinho do lado muda a largura e a bolinha na ponta gira. A laje deste pavimento abre sozinha sobre a escada.
              </div>
            </div>
          );
        })()}
        {selA.length === 1 && !selP.length && areas[selA[0]].tipo === "cota" && (() => {
          const c = areas[selA[0]], m = c.amb ? (c.pts && c.pts.length === 2 ? Math.hypot(c.pts[1].x - c.pts[0].x, c.pts[1].y - c.pts[0].y) : 0) : tpMedidaCota(c);
          return (
            <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 8 }}>
              <TpCampo id="tp-cota-med" rotulo="Medida (m)" valor={m} somenteLeitura onConfirmar={() => {}} />
              <div style={{ fontSize: 11.5, color: "#4b5563", lineHeight: 1.4 }}>{c.amb ? "Cota do ambiente: mede de face a face e acompanha as paredes. Arraste o número para mudar de lugar." : "Presa aos elementos: mexeu na parede, porta ou área, a cota vai junto e a medida se refaz. Arraste a linha para afastar; puxe uma ponta até outro elemento para medir dele."}</div>
              <button style={{ ...btn, minHeight: 30, padding: "4px 8px", fontSize: 12.5, color: "#b91c1c" }} onClick={excluirSelecao}>Excluir cota</button>
            </div>
          );
        })()}
        {selA.length > 0 && !selP.length && !(selA.length === 1 && ["telhado", "ambiente", "separador", "cota", "escada", "peca", "luz", "interruptor"].includes(areas[selA[0]].tipo)) && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {selA.length === 1 && <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: "#4b5563", lineHeight: 1.4, background: "#eef5ff", borderRadius: 6, padding: "6px 8px" }}>Para mudar o contorno, arraste na planta os quadrados (cantos) ou as bolinhas (lados).</div>}
            {selA.length === 1 && <TpCampo id="tp-a-area" rotulo={furadoArea(areas[selA[0]]) ? "Área sem a casa (m²)" : "Área (m²)"} valor={areaLiquida(areas[selA[0]])} somenteLeitura onConfirmar={() => {}} />}
            {selA.length === 1 && <TpCampo id="tp-a-per" rotulo={furadoArea(areas[selA[0]]) ? "Perímetro externo (m)" : "Perímetro (m)"} valor={tpPerimPoli(areas[selA[0]].pts)} somenteLeitura onConfirmar={() => {}} />}
            {selA.length === 1 && furadoArea(areas[selA[0]]) && (
              <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: "#4b5563", lineHeight: 1.4 }}>
                Contorno desenhado {tpFmt(tpAreaPoli(areas[selA[0]].pts))} m² − casa {tpFmt(tpAreaDentro(areas[selA[0]].pts, analise.pegada))} m² (pela face de fora das paredes).
              </div>
            )}
            <TpCampo id="tp-a-esp" rotulo="Espessura (cm)" casas={0} valor={comum(selA, (i) => Math.round((areas[i].esp || 0) * 100))} onConfirmar={(v) => editarAreas(selA, (a) => ({ ...a, esp: v / 100 }))} />
            <TpCampo id="tp-a-cota" rotulo="Nível (m)" min={-0.0001} valor={comum(selA, (i) => areas[i].cota || 0)} onConfirmar={(v) => editarAreas(selA, (a) => ({ ...a, cota: v }))} />
            {selA.every((i) => areas[i].tipo === "laje") && (() => {
              // laje: peso próprio, revestimento, forro e uso (NBR 6120) para as cargas
              const cs = selA.map((i) => esCargaLaje(areas[i], usoPadraoLaje));
              const tipo = igualEm(cs, (c) => c.tipo), uso = igualEm(cs, (c) => c.uso), forro = igualEm(cs, (c) => c.forro);
              // a escolha fica gravada; laje pré-fabricada leva a espessura (enchimento + capa) junto
              const mudar = (patch) => editarAreas(selA, (a) => {
                const c0 = esCargaLaje(a, usoPadraoLaje);
                const carga = { tipo: c0.tipo, uso: c0.uso, revPiso: c0.revPiso, forro: c0.forro, ...(c0.pre ? { ench: c0.pre.ench, he: c0.pre.he, capa: c0.pre.capa, intereixo: c0.pre.intereixo } : {}), ...(a.carga && a.carga.pp != null ? { pp: a.carga.pp } : {}), ...(a.carga && a.carga.vigotas ? { vigotas: a.carga.vigotas } : {}), ...patch };
                if (patch.tipo && patch.tipo !== c0.tipo) { delete carga.he; delete carga.intereixo; }
                if (!c0.pre || !("he" in patch || "capa" in patch)) { if (!("he" in patch)) delete carga.he; }
                const c1 = esCargaLaje({ ...a, carga }, usoPadraoLaje);
                // enchimento ou capa mudados: a espessura desenhada acompanha (enchimento + capa)
                return { ...a, carga, ...(c1.pre && ("he" in patch || "capa" in patch) ? { esp: Math.round(c1.pre.hTotal * 1000) / 1000 } : {}) };
              });
              const pres = cs.filter((c) => c.pre).map((c) => c.pre), preTodas = pres.length === cs.length;
              const c1 = cs.length === 1 ? cs[0] : null, A1 = selA.length === 1 ? tpAreaPoli(areas[selA[0]].pts) : 0;
              const usoPiso = uso ? esUso(uso).piso : true;
              return (<>
                <div style={{ gridColumn: "1 / -1" }}>
                  <label htmlFor="tp-l-tipo" style={lblCarga}>Tipo de laje</label>
                  <select id="tp-l-tipo" value={tipo || ""} onChange={(e) => mudar({ tipo: e.target.value })} style={selCarga}>
                    {!tipo && <option value="">vários</option>}
                    {Object.entries(ES_TIPOS_LAJE).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
                  </select>
                </div>
                {preTodas && (<>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <label htmlFor="tp-l-vig" style={lblCarga}>Sentido das vigotas</label>
                    <select id="tp-l-vig" value={igualEm(selA, (i) => (areas[i].carga || {}).vigotas || "auto") || ""} onChange={(e) => mudar({ vigotas: e.target.value })} style={selCarga}>
                      {!igualEm(selA, (i) => (areas[i].carga || {}).vigotas || "auto") && <option value="">vários</option>}
                      <option value="auto">No menor vão de cada painel (recomendado)</option>
                      <option value="u">Todas na horizontal da planta</option>
                      <option value="v">Todas na vertical da planta</option>
                    </select>
                  </div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <label htmlFor="tp-l-ench" style={lblCarga}>Enchimento</label>
                    <select id="tp-l-ench" value={igualEm(pres, (q) => q.ench) || ""} onChange={(e) => mudar({ ench: e.target.value })} style={selCarga}>
                      {!igualEm(pres, (q) => q.ench) && <option value="">vários</option>}
                      {Object.entries(ES_LAJES_PRE.enchimentos).filter(([k]) => k !== "fonte" && k !== "conferido").map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}
                    </select>
                  </div>
                  <TpCampo id="tp-l-he" rotulo="Enchimento (cm)" casas={1} valor={igualEm(pres, (q) => Math.round(q.he * 1000) / 10)} onConfirmar={(v) => mudar({ he: v / 100 })} />
                  <TpCampo id="tp-l-capa" rotulo="Capa (cm)" casas={1} valor={igualEm(pres, (q) => Math.round(q.capa * 1000) / 10)} onConfirmar={(v) => mudar({ capa: v / 100 })} />
                  <TpCampo id="tp-l-ie" rotulo="Intereixo (cm)" casas={0} valor={igualEm(pres, (q) => Math.round(q.intereixo * 100))} onConfirmar={(v) => mudar({ intereixo: v / 100 })} />
                  <TpCampo id="tp-l-alt" rotulo="Altura total (cm)" casas={1} somenteLeitura valor={igualEm(pres, (q) => Math.round(q.hTotal * 1000) / 10)} onConfirmar={() => {}} />
                </>)}
                {tipo === "informada" && (
                  <div style={{ gridColumn: "1 / -1" }}>
                    <TpCampo id="tp-l-pp" rotulo="Peso próprio (kN/m², do fabricante)" min={-0.0001} valor={comum(selA, (i) => +((areas[i].carga || {}).pp || 0))} onConfirmar={(v) => mudar({ pp: v })} />
                  </div>
                )}
                <div style={{ gridColumn: "1 / -1" }}>
                  <label htmlFor="tp-l-uso" style={lblCarga}>Uso (o que fica em cima)</label>
                  <select id="tp-l-uso" value={uso || ""} onChange={(e) => mudar({ uso: e.target.value })} style={selCarga}>
                    {!uso && <option value="">vários</option>}
                    {ES_CARGAS.usos.tipos.map((u) => <option key={u.id} value={u.id}>{u.rotulo} · {tpFmt(u.q, 1)} kN/m²</option>)}
                  </select>
                </div>
                {usoPiso && <TpCampo id="tp-l-rev" rotulo="Contrapiso + piso (cm)" casas={1} min={-0.0001} valor={comum(selA, (i) => Math.round(esCargaLaje(areas[i], usoPadraoLaje).revPiso * 1000) / 10)} onConfirmar={(v) => mudar({ revPiso: v / 100 })} />}
                <div style={{ gridColumn: usoPiso ? "auto" : "1 / -1" }}>
                  <label htmlFor="tp-l-forro" style={lblCarga}>Embaixo</label>
                  <select id="tp-l-forro" value={forro || ""} onChange={(e) => mudar({ forro: e.target.value })} style={selCarga}>
                    {!forro && <option value="">vários</option>}
                    {ES_CARGAS.forros.tipos.map((f) => <option key={f.id} value={f.id}>{f.rotulo}</option>)}
                  </select>
                </div>
                {c1 && (
                  <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "#374151", lineHeight: 1.5 }}>
                    Permanente: <b style={{ fontWeight: 600 }}>{tpFmt(c1.g)} kN/m²</b> <span style={{ color: "#6b7280" }}>(laje {tpFmt(c1.pp)}{c1.piso ? ` + piso ${tpFmt(c1.rev)}` : ""} + embaixo {tpFmt(c1.gForro)})</span><br />
                    {c1.pre && <span style={{ display: "block", fontSize: 11.5, color: "#6b7280" }}>Peso da laje calculado pela seção (capa e nervuras de concreto + {ES_LAJES_PRE.enchimentos[c1.pre.ench].rotulo.toLowerCase()}); confira com o fabricante.</span>}
                    {c1.tipoAuto && <span style={{ display: "block", fontSize: 11.5, color: "#6b7280" }}>Tipo pelo padrão: {c1.piso ? "piso = protendida" : "forro = treliçada"}.</span>}
                    Variável (uso): <b style={{ fontWeight: 600 }}>{tpFmt(c1.q)} kN/m²</b>{A1 > 0 && <span style={{ color: "#6b7280" }}> · total {tpFmt((c1.g + c1.q) * A1, 1)} kN em {tpFmt(A1)} m²</span>}
                    {c1.auto && <span style={{ display: "block", fontSize: 11.5, color: "#6b7280" }}>Uso deduzido ({usoPadraoLaje === "forro" ? "não há pavimento em cima" : "há pavimento em cima"}); escolha para fixar.</span>}
                  </div>
                )}
                {notaNorma(`${ES_CARGAS.usos.fonte}; ${ES_CARGAS.forros.fonte}`)}
              </>);
            })()}
            {selA.every((i) => areas[i].tipo === "contrapiso") && (() => {
              const ac = comum(selA, (i) => ["pedra", "deck", "porcelanato"].indexOf(areas[i].acab || "pedra"));
              const atual = ac == null ? "" : ["pedra", "deck", "porcelanato"][ac];
              return (
                <div style={{ gridColumn: "1 / -1" }}>
                  <label htmlFor="tp-a-acab" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>Acabamento (piso externo)</label>
                  <div style={{ display: "flex", gap: 6 }}>
                    <select id="tp-a-acab" value={atual} onChange={(e) => editarAreas(selA, (a) => ({ ...a, acab: e.target.value }))}
                      style={{ flex: 1, minWidth: 0, padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13.5, fontFamily: "inherit", background: "#fff" }}>
                      {ac == null && <option value="">vários</option>}
                      <option value="pedra">Pedra irregular</option><option value="deck">Deck de madeira</option><option value="porcelanato">Porcelanato externo</option>
                    </select>
                    {atual === "deck" && <button style={{ ...btn, minHeight: 34, padding: "4px 10px", fontSize: 12.5 }} title="Girar o sentido das ripas em 90°" onClick={() => editarAreas(selA, (a) => ({ ...a, angRipa: (a.angRipa || 0) ? 0 : Math.PI / 2 }))}>Girar ripas</button>}
                  </div>
                  <div style={{ fontSize: 11, color: "#6b7280", marginTop: 4, lineHeight: 1.4 }}>Vale para o piso fora da casa. O contrapiso que envolve a casa conta só a parte de fora (a casa fica recortada).</div>
                </div>
              );
            })()}
          </div>
        )}
        <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
          <button style={{ ...btnPerigo, flex: 1, minHeight: 32, padding: "4px 8px", fontSize: 12.5 }} onClick={excluirSelecao}>Excluir</button>
          <button style={{ ...btn, flex: 1, minHeight: 32, padding: "4px 8px", fontSize: 12.5 }} onClick={() => setSel([])}>Limpar seleção</button>
        </div>
      </div>
    </>
  );

  // seção que dobra no painel: título + resumo à direita; aberta/fechada lembrada neste navegador
  const icoLat = { width: 32, height: 32, flexShrink: 0, borderRadius: "50%", border: "1px solid #e5e7eb", background: "#fff", color: "#374151", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 };
  const linkLat = { border: "none", background: "none", padding: 0, fontSize: 12, color: "#4b5563", cursor: "pointer", fontFamily: "inherit", textDecoration: "underline", textDecorationColor: "#d1d5db", textUnderlineOffset: 3 };
  const dobra = (id, titulo, resumo, conteudo) => {
    const aberta = dobrasAbertas.includes(id);
    const alternar = () => setDobrasAbertas((xs) => { const n = xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]; try { localStorage.setItem("vicke-projetar-dobras", JSON.stringify(n)); } catch (err) { /* sem armazenamento */ } return n; });
    return (
      <div style={{ marginTop: 10, borderTop: "1px solid #eef0f3" }}>
        <button onClick={alternar} aria-expanded={aberta}
          style={{ width: "100%", display: "flex", alignItems: "center", gap: 6, padding: "8px 0 4px", border: "none", background: "none", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
          <span style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "#9ca3af", flex: 1 }}>{titulo}</span>
          {resumo && <span style={{ fontSize: 12, color: "#6b7280", fontVariantNumeric: "tabular-nums" }}>{resumo}</span>}
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" style={{ transform: aberta ? "rotate(180deg)" : "none", transition: "transform .15s" }}><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="#9ca3af" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        {aberta && conteudo}
      </div>
    );
  };
  const guardarFerrSolta = (v) => { setFerrSolta(v); try { if (v) localStorage.setItem("vicke-projetar-ferr-solta", JSON.stringify(v)); else localStorage.removeItem("vicke-projetar-ferr-solta"); } catch (err) { /* sem armazenamento */ } };
  const guardarPavSolta = (v) => { setPavSolta(v); try { if (v) localStorage.setItem("vicke-projetar-pav-solta", JSON.stringify(v)); else localStorage.removeItem("vicke-projetar-pav-solta"); } catch (err) { /* sem armazenamento */ } };
  const iniciarArraste = (tipo) => (e) => {
    const guardar = tipo === "pav" ? guardarPavSolta : guardarFerrSolta;
    if (e.button !== undefined && e.button !== 0) return;
    const x0 = e.clientX, y0 = e.clientY, b = e.currentTarget.getBoundingClientRect(), ox = x0 - b.left, oy = y0 - b.top;
    let moveu = false;
    const mover = (ev) => {
      if (!moveu && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      moveu = true; ev.preventDefault(); setArrasteMais({ x: ev.clientX - ox, y: ev.clientY - oy, tipo });
    };
    const soltar = (ev) => {
      window.removeEventListener("pointermove", mover); window.removeEventListener("pointerup", soltar); window.removeEventListener("pointercancel", soltar);
      setArrasteMais(null);
      if (!moveu) return;
      arrastouMais.current = true; setTimeout(() => { arrastouMais.current = false; }, 0);
      const a = asideRef.current, t = telaArea.current, cx = ev.clientX, cy = ev.clientY;
      const ra = a && a.getBoundingClientRect(), dentroMenu = ra && cx >= ra.left && cx <= ra.right && cy >= ra.top && cy <= ra.bottom && (isMobile ? menuAberto : !painelOculto);
      if (dentroMenu) { guardar(null); return; }
      if (!t) return;
      const rt = t.getBoundingClientRect();
      if (cx < rt.left || cx > rt.right || cy < rt.top || cy > rt.bottom) return;
      guardar({ x: Math.max(0, Math.min(0.95, (cx - ox - rt.left) / rt.width)), y: Math.max(0, Math.min(0.95, (cy - oy - rt.top) / rt.height)) });
      if (isMobile) setMenuAberto(false);
    };
    window.addEventListener("pointermove", mover); window.addEventListener("pointerup", soltar); window.addEventListener("pointercancel", soltar);
  };
  // bloco de ferramentas: no menu ou solto na prancheta (o "+" arrasta de um lugar para o outro)
  const botaoMais = (noCanvas) => { const ferrAberto = noCanvas ? ferrAbertoC : ferrAbertoM, setFerrAberto = noCanvas ? setFerrAbertoC : setFerrAbertoM; return (
            <button aria-label={ferrAberto ? "Fechar a lista de ferramentas" : "Abrir a lista de ferramentas"} aria-expanded={ferrAberto}
              onPointerDown={iniciarArraste("ferr")} onClick={() => { if (arrastouMais.current) { arrastouMais.current = false; return; } setFerrAberto((x) => !x); if (!noCanvas) { setPavAbertoM(false); setExibirAberto(false); setTabelasAberto(false); setObraAberta(false); setEstAberta(false); setMaisAberto(false); } }}
              title={ferrAberto ? "Fechar a lista" : noCanvas ? "Ferramentas (arraste para mover; solte no menu para tirar da prancheta)" : "Ferramentas (arraste para a prancheta para ter uma cópia à mão)"}
              style={{ width: 32, height: 32, borderRadius: "50%", touchAction: "none", border: `1px solid ${ferrAberto ? TP_AZUL : "#e5e7eb"}`, background: ferrAberto ? "#eef5ff" : "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, transition: "transform .15s", transform: ferrAberto ? "rotate(45deg)" : "none" }}>
              <svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v14M3 10h14" stroke={ferrAberto ? TP_AZUL : "#111827"} strokeWidth="2" strokeLinecap="round" /></svg>
            </button>
  ); };
  // pavimentos: mesma dinâmica do "+" (abre a lista embaixo, arrasta para a prancheta)
  const botaoPav = (noCanvas) => { const pavAberto = noCanvas ? pavAbertoC : pavAbertoM, setPavAberto = noCanvas ? setPavAbertoC : setPavAbertoM; return (
            <button aria-label={pavAberto ? "Fechar a lista de pavimentos" : "Abrir a lista de pavimentos"} aria-expanded={pavAberto}
              onPointerDown={iniciarArraste("pav")} onClick={() => { if (arrastouMais.current) { arrastouMais.current = false; return; } setPavAberto((x) => !x); if (!noCanvas) { setFerrAbertoM(false); setExibirAberto(false); setTabelasAberto(false); setObraAberta(false); setEstAberta(false); setMaisAberto(false); } }}
              title={pavAberto ? "Fechar a lista" : noCanvas ? "Pavimentos (arraste para mover; solte no menu para tirar da prancheta)" : "Pavimentos (arraste para a prancheta para ter uma cópia à mão)"}
              style={{ position: "relative", width: 32, height: 32, borderRadius: "50%", touchAction: "none", border: `1px solid ${pavAberto ? TP_AZUL : "#e5e7eb"}`, background: pavAberto ? "#eef5ff" : "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, color: pavAberto ? TP_AZUL : "#111827" }}>
              {!noCanvas && pavsOrd.length > 1 && (
                <span aria-hidden="true" title={pavAt.nome} style={{ position: "absolute", right: -4, bottom: -3, minWidth: 14, height: 14, padding: "0 3px", boxSizing: "border-box", borderRadius: 7, background: TP_AZUL, color: "#fff", fontSize: 8.5, fontWeight: 700, lineHeight: "14px", textAlign: "center" }}>
                  {pavAt.nome === "Térreo" ? "T" : (pavAt.nome.match(/\d+/) || [pavAt.nome.slice(0, 1).toUpperCase()])[0]}
                </span>
              )}
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d="M8 2 14 5 8 8 2 5z" /><path d="M2 8.25 8 11.25l6-3" /><path d="M2 11.25 8 14.25l6-3" /></svg>
            </button>
  ); };
  // exibir: escala das anotações e prancha com/sem grade
  const botaoExibir = (
    <button aria-label={exibirAberto ? "Fechar as opções de exibição" : "Exibir: escala e grade"} aria-expanded={exibirAberto} title="Exibir: escala da planta e grade"
      onClick={() => { setExibirAberto((x) => !x); setFerrAbertoM(false); setPavAbertoM(false); setTabelasAberto(false); setObraAberta(false); setEstAberta(false); setMaisAberto(false); }}
      style={{ width: 32, height: 32, borderRadius: "50%", border: `1px solid ${exibirAberto ? TP_AZUL : "#e5e7eb"}`, background: exibirAberto ? "#eef5ff" : "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, color: exibirAberto ? TP_AZUL : "#111827" }}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" /><circle cx="8" cy="8" r="2" /></svg>
    </button>
  );
  const botaoTabelas = (
    <button aria-label={tabelasAberto ? "Fechar as tabelas" : "Tabelas: esquadrias, ambientes e estrutura"} aria-expanded={tabelasAberto} title="Tabelas: esquadrias, ambientes e estrutura"
      onClick={() => { setTabelasAberto((x) => !x); setFerrAbertoM(false); setPavAbertoM(false); setExibirAberto(false); setObraAberta(false); setEstAberta(false); setMaisAberto(false); }}
      style={{ width: 32, height: 32, borderRadius: "50%", border: `1px solid ${tabelasAberto ? TP_AZUL : "#e5e7eb"}`, background: tabelasAberto ? "#eef5ff" : "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, color: tabelasAberto ? TP_AZUL : "#111827" }}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="2.5" width="12" height="11" rx="1.5" /><path d="M2 6h12M2 9.5h12M6.5 6v7.5" /></svg>
    </button>
  );
  // obra: gerar/atualizar o orçamento e o preencher sozinho (capacete de obra)
  // estrutura: pilares, vigas e lajes (estrutural.jsx)
  const botaoEstrutura = (
    <button aria-label={estAberta ? "Fechar estrutura" : "Estrutura: pilares, vigas e lajes"} aria-expanded={estAberta} title="Estrutura: pilares, vigas e lajes (NBR 6118)"
      onClick={() => { setEstAberta((x) => !x); setObraAberta(false); setFerrAbertoM(false); setPavAbertoM(false); setExibirAberto(false); setTabelasAberto(false); setMaisAberto(false); }}
      style={{ position: "relative", width: 32, height: 32, borderRadius: "50%", border: `1px solid ${estAberta ? TP_AZUL : "#e5e7eb"}`, background: estAberta ? "#eef5ff" : "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, color: estAberta ? TP_AZUL : "#111827" }}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true"><rect x="1.75" y="2.5" width="12.5" height="2.5" rx="0.4" /><rect x="3" y="5" width="2.25" height="8.75" /><rect x="10.75" y="5" width="2.25" height="8.75" /></svg>
      {estrutura.ativa && estAvisos.some((a) => a.tipo !== "atencao") && <span aria-hidden="true" style={{ position: "absolute", right: -1, top: -1, width: 8, height: 8, borderRadius: "50%", background: "#b91c1c", border: "1.5px solid #fff" }} />}
    </button>
  );
  const botaoObra = (
    <button aria-label={obraAberta ? "Fechar obra" : "Obra: quantitativo e orçamento"} aria-expanded={obraAberta} title={obraLigada ? `Obra "${obraLigada.nome}": quantitativo e orçamento` : "Obra: quantitativo e orçamento"}
      onClick={() => { setObraAberta((x) => !x); setEstAberta(false); setFerrAbertoM(false); setPavAbertoM(false); setExibirAberto(false); setTabelasAberto(false); setMaisAberto(false); }}
      style={{ width: 32, height: 32, borderRadius: "50%", border: `1px solid ${obraAberta ? TP_AZUL : "#e5e7eb"}`, background: obraAberta ? "#eef5ff" : "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, color: obraAberta ? TP_AZUL : "#111827" }}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 14.5h5" /><path d="M5 14.5V2" /><path d="M1.5 5h13" /><path d="M2 5 5 2l6.5 3" /><path d="M11.5 5v3.5" /><path d="M10 8.5h3v2.5h-3z" /></svg>
    </button>
  );
  // Fases: da reforma (a vista do desenho) e do projeto (a etapa, que sai no carimbo)
  const COR_FASE = { existente: "#6b7280", demolicao: "#dc2626", construcao: "#d97706", final: TP_AZUL };
  const faseAt = TP_FASES_REFORMA.find((x) => x.id === faseVista) || TP_FASES_REFORMA[3];
  const etapaAt = TP_ETAPAS_PROJETO.find((x) => x.id === etapa) || null;
  useEffect(() => { if (ferrAbertoM || pavAbertoM || exibirAberto || tabelasAberto || obraAberta || estAberta || maisAberto) setFasesAberto(false); }, [ferrAbertoM, pavAbertoM, exibirAberto, tabelasAberto, obraAberta, estAberta, maisAberto]);
  const botaoFases = (
    <button data-tp-fases-abrir="1" aria-label={fasesAberto ? "Fechar as fases" : "Fases da reforma e do projeto"} aria-expanded={fasesAberto} title={ehReforma ? `Fases · vista: ${faseAt.rotulo}${etapaAt ? ` · ${etapaAt.rotulo}` : ""}` : `Fases do projeto${etapaAt ? ` · ${etapaAt.rotulo}` : ""}`}
      onClick={() => { setFasesAberto((x) => !x); setFerrAbertoM(false); setPavAbertoM(false); setExibirAberto(false); setTabelasAberto(false); setObraAberta(false); setEstAberta(false); setMaisAberto(false); }}
      style={{ position: "relative", width: 32, height: 32, borderRadius: "50%", border: `1px solid ${fasesAberto ? TP_AZUL : "#e5e7eb"}`, background: fasesAberto ? "#eef5ff" : "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, color: fasesAberto ? TP_AZUL : "#111827" }}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M4 3v10" /><circle cx="4" cy="3" r="1.6" fill="currentColor" /><circle cx="4" cy="8" r="1.6" fill="#fff" /><circle cx="4" cy="13" r="1.6" fill="#fff" /><path d="M8 3h5.5M8 8h4M8 13h5" /></svg>
      {ehReforma && <span aria-hidden="true" style={{ position: "absolute", right: -4, bottom: -3, minWidth: 14, height: 14, padding: "0 3px", boxSizing: "border-box", borderRadius: 7, background: COR_FASE[faseAt.id], color: "#fff", fontSize: 8.5, fontWeight: 700, lineHeight: "14px", textAlign: "center" }}>{faseAt.rotulo.charAt(0)}</span>}
    </button>
  );
  // linha do tempo: bolinhas ligadas por um traço, como no papel
  const linhaFases = (itens, ativo, escolher, attr, cor) => (
    <div style={{ position: "relative", paddingLeft: 16, margin: "2px 0 4px 2px" }}>
      <span aria-hidden="true" style={{ position: "absolute", left: 5, top: 12, bottom: 12, width: 2, borderRadius: 1, background: "#e5e7eb" }} />
      {itens.map((x) => {
        const on = x.id === ativo, c = (cor && cor[x.id]) || TP_AZUL;
        return (
          <button key={x.id} {...{ [attr]: x.id }} aria-pressed={on} title={x.dica || x.rotulo} onClick={() => escolher(x.id)}
            style={{ position: "relative", display: "flex", alignItems: "center", width: "100%", minHeight: 30, padding: "4px 8px", margin: "1px 0", border: "none", borderRadius: 7, boxSizing: "border-box",
              background: on ? "#eef5ff" : "transparent", color: on ? "#111827" : "#4b5563", fontWeight: on ? 600 : 500, fontSize: 12.5, fontFamily: "inherit", cursor: "pointer", textAlign: "left" }}>
            <span aria-hidden="true" style={{ position: "absolute", left: -16, top: "50%", width: 12, height: 12, marginTop: -6, borderRadius: "50%", boxSizing: "border-box", background: on ? c : "#fff", border: `2px solid ${on ? c : "#cbd5e1"}` }} />
            {x.rotulo}
          </button>
        );
      })}
    </div>
  );
  const notaFase = { demolicao: "Só o que sai, em vermelho. Para marcar mais, vá na fase Existente, selecione e marque \"A demolir\".", construcao: "Só o que se faz novo; o que você desenhar aqui é novo. Parede que fica e recebe porta ou janela nova aparece clara.", existente: "Desenhe o que existe hoje. Paredes e portas desenhadas aqui são do existente.", final: "Como fica depois da obra: o que fica e o novo." };
  const listaFases = fasesAberto && (
    <div data-tp-fases="1" style={{ marginTop: 2 }}>
      <div style={{ ...secao, margin: "2px 0 4px" }}>Fases da reforma</div>
      {ehReforma ? (
        <>
          {linhaFases(TP_FASES_REFORMA, faseVista, trocarFase, "data-tp-fase", COR_FASE)}
          <div style={{ fontSize: 11.5, color: "#6b7280", lineHeight: 1.45, margin: "0 0 4px 2px" }}>{notaFase[faseVista]}</div>
        </>
      ) : (
        <div style={{ fontSize: 11.5, color: "#6b7280", lineHeight: 1.45, margin: "0 0 4px" }}>
          Para obra de reforma.{" "}
          <button data-tp-virar-reforma="1" onClick={() => mudarVars({ ...varsAtuais, tipoObra: "reforma" })} style={{ background: "none", border: "none", padding: 0, color: TP_AZUL, fontSize: 11.5, fontFamily: "inherit", cursor: "pointer", textDecoration: "underline" }}>Marcar este projeto como reforma</button>
        </div>
      )}
      <div style={{ ...secao, margin: "12px 0 4px" }}>Fases do projeto</div>
      {linhaFases(TP_ETAPAS_PROJETO, etapa, (id) => setEtapa((e) => (e === id ? null : id)), "data-tp-etapa")}
      {etapa === "executivo" && <div data-tp-subfases="1" style={{ paddingLeft: 22 }}>{linhaFases(TP_SUBFASES_EXEC, subfase, trocarSubfase, "data-tp-subfase")}</div>}
      <div style={{ fontSize: 11.5, color: "#6b7280", lineHeight: 1.45, margin: "0 0 2px 2px" }}>{etapaAt ? "Sai no carimbo das pranchas." : "Escolha a etapa: ela sai no carimbo das pranchas."}</div>
    </div>
  );
  // selo na prancheta (reforma): mostra a fase em uso e abre a lista para trocar
  const seloFase = ehReforma && (
    <div data-tp-selo-fase="1" style={{ position: "absolute", top: 10, left: "50%", transform: "translateX(-50%)", zIndex: 5, display: "flex", flexDirection: "column", alignItems: "stretch", minWidth: 150,
      background: "rgba(255,255,255,0.75)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)", border: "1px solid rgba(229,231,235,0.9)", borderRadius: 12, padding: 4, boxSizing: "border-box" }}>
      <button data-tp-selo-abrir="1" aria-expanded={fasesAbertoC} onClick={() => setFasesAbertoC((x) => !x)} title="Fase da reforma em uso (clique para trocar)"
        style={{ display: "flex", alignItems: "center", gap: 7, padding: "4px 8px", border: "none", background: "transparent", cursor: "pointer", fontFamily: "inherit", fontSize: 12.5, fontWeight: 600, color: "#111827" }}>
        <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: "50%", background: COR_FASE[faseAt.id], flexShrink: 0 }} />
        <span style={{ flex: 1, textAlign: "left" }}>{faseAt.rotulo}</span>
        <span aria-hidden="true" style={{ fontSize: 10, color: "#6b7280" }}>{fasesAbertoC ? "▴" : "▾"}</span>
      </button>
      {fasesAbertoC && <div style={{ padding: "2px 4px 0" }}>{linhaFases(TP_FASES_REFORMA, faseVista, (id) => { trocarFase(id); setFasesAbertoC(false); }, "data-tp-selo-fase-item", COR_FASE)}</div>}
    </div>
  );
  const listaExibir = exibirAberto && (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6, padding: 8, border: "1px solid #e5e7eb", borderRadius: 8, background: "#fff" }}>
      <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 12, color: "#4b5563" }} title="Tamanho das anotações (cotas, nomes, esquadrias) como na prancha impressa">
        Escala da planta
        <select id="tp-escala" value={String(escala)} onChange={(e) => setEscala(+e.target.value)}
          style={{ padding: "3px 6px", border: "1px solid #e5e7eb", borderRadius: 7, fontSize: 12, fontFamily: "inherit", background: "#fff" }}>
          {[20, 25, 50, 75, 100, 200].map((n) => <option key={n} value={n}>1:{n}</option>)}
        </select>
      </label>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 12, color: "#4b5563" }}>
        Prancha
        <div style={{ display: "flex", border: "1px solid #e5e7eb", borderRadius: 7, overflow: "hidden", flexShrink: 0 }}>
          {[[true, "Com grade"], [false, "Sem grade"]].map(([v, rot], k) => (
            <button key={rot} onClick={() => { setMostrarGrade(v); try { localStorage.setItem("vicke-projetar-grade", v ? "1" : "0"); } catch (err) { /* sem armazenamento */ } }} aria-pressed={mostrarGrade === v}
              style={{ border: "none", borderLeft: k ? "1px solid #e5e7eb" : "none", padding: "4px 8px", fontSize: 11.5, fontFamily: "inherit", cursor: "pointer", background: mostrarGrade === v ? "#eef5ff" : "#fff", color: mostrarGrade === v ? TP_AZUL : "#374151", fontWeight: mostrarGrade === v ? 600 : 500 }}>{rot}</button>
          ))}
        </div>
      </div>
    </div>
  );
  const listaPav = (noCanvas) => { const pavAberto = noCanvas ? pavAbertoC : pavAbertoM, setPavAberto = noCanvas ? setPavAbertoC : setPavAbertoM; return (
    <>
      {/* pavimentos de baixo para cima, um por linha: Térreo (com o + ao lado),
          Pav 1, Pav 2… e, havendo telhado, Cobertura por último. Clicar de novo
          no pavimento em uso abre nome, nível, excluir e o que aparece no 3D. */}
      {(() => {
        const pilPav = (p, k) => (
          <div key={p.id} style={{ display: "flex", gap: 4 }}>
            <button onClick={() => { if (p.id === pavAtivo && (!mostra3d || vis3d === "so" || (pavsOrd.length < 2 && !comTelhado))) { setEditPav((x) => !x); return; } irParaPav(p.id); if (mostra3d) setVis3d("so"); setPavAberto(false); }} onDoubleClick={() => { irParaPav(p.id); setEditPav(true); }}
              title={`${p.nome} · nível ${tpFmt(p.nivel)}. Clique de novo no pavimento em uso para editar (nome, nível, excluir). Page Up / Page Down troca.`}
              style={{ ...btn, width: 140, minHeight: 28, padding: "3px 10px", fontSize: 12, borderRadius: 7, display: "flex", justifyContent: "space-between", alignItems: "center", borderColor: p.id === pavAtivo ? TP_AZUL : "#e5e7eb", background: p.id === pavAtivo && !(mostra3d && (vis3d === "todos" || vis3d === "cob") && (pavsOrd.length > 1 || comTelhado)) ? "#eef5ff" : "#fff", color: p.id === pavAtivo ? TP_AZUL : "#374151", fontWeight: p.id === pavAtivo ? 600 : 500 }}>
              <span>{p.nome}</span><span style={{ fontSize: 11, color: "#9ca3af", fontWeight: 500 }}>{tpFmt(p.nivel)}</span>
            </button>
            {k === 0 && (
              <button onClick={() => { novoPavimento(); if (isMobile) setMenuAberto(false); }} aria-label="Novo pavimento acima" title="Novo pavimento acima (copia as paredes de fora e cria a laje)"
                style={{ ...btn, minHeight: 28, width: 30, padding: 0, fontSize: 15, borderRadius: 7, borderColor: "#e5e7eb", color: "#374151" }}>+</button>
            )}
          </div>
        );
        // cobertura: aparece sozinha quando algum pavimento tem telhado
        const comTelhado = [...pavsOrd].reverse().find((p) => (dadosDe(p.id).areas || []).some((a) => a.tipo === "telhado"));
        const selTelhado = comTelhado && comTelhado.id === pavAtivo && sel.length > 0 && sel.every((k) => k[0] === "a" && areas[+k.slice(1)] && areas[+k.slice(1)].tipo === "telhado");
        // no menu, fechado não mostra nada (o selo no ícone indica o pavimento); na prancheta mostra o ativo
        if (!pavAberto && !noCanvas) return null;
        const lista = pavAberto ? pavsOrd : pavsOrd.filter((p) => p.id === pavAtivo);
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 3 }}>
            {pavAberto && mostra3d && (pavsOrd.length > 1 || comTelhado) && (
              <button onClick={() => { setVis3d("todos"); setEditPav(false); setPavAberto(false); }} title="Todos os pavimentos no 3D (o desenho continua no pavimento em uso)"
                style={{ ...btn, width: 140, minHeight: 28, padding: "3px 10px", fontSize: 12, borderRadius: 7, textAlign: "left", borderColor: vis3d === "todos" ? TP_AZUL : "#e5e7eb", background: vis3d === "todos" ? "#eef5ff" : "#fff", color: vis3d === "todos" ? TP_AZUL : "#374151", fontWeight: vis3d === "todos" ? 600 : 500 }}>
                Todos
              </button>
            )}
            {lista.map((p) => pilPav(p, pavsOrd.indexOf(p) === 0 && pavAberto ? 0 : 1))}
            {comTelhado && pavAberto && (
              <button onClick={() => {
                  const ir = comTelhado.id !== pavAtivo; if (ir) irParaPav(comTelhado.id);
                  const ids = (dadosDe(comTelhado.id).areas || []).map((a, i) => (a.tipo === "telhado" ? "a" + i : null)).filter(Boolean);
                  trocarFerramenta("selecionar"); setTimeout(() => setSel(ids), 0); if (mostra3d) setVis3d("cob"); setPavAberto(false); if (isMobile) setMenuAberto(false);
                }} title="Cobertura: seleciona o telhado"
                style={{ ...btn, width: 140, minHeight: 28, padding: "3px 10px", fontSize: 12, borderRadius: 7, textAlign: "left", borderColor: (mostra3d && vis3d === "cob") || selTelhado ? TP_AZUL : "#e5e7eb", background: mostra3d && vis3d === "cob" ? "#eef5ff" : "#fff", color: (mostra3d && vis3d === "cob") || selTelhado ? TP_AZUL : "#374151", fontWeight: (mostra3d && vis3d === "cob") || selTelhado ? 600 : 500 }}>
                Cobertura
              </button>
            )}
          </div>
        );
      })()}
    </>
  ); };
  const listaFerr = (noCanvas) => { const ferrAberto = noCanvas ? ferrAbertoC : ferrAbertoM, setFerrAberto = noCanvas ? setFerrAbertoC : setFerrAbertoM; return (
    <>
      {/* "+" abre a lista de ferramentas logo abaixo; escolher uma fecha a
          lista e deixa à mostra só a ferramenta em uso (em azul). Selecionar é
          o estado normal: clicar de novo na ferramenta em uso (ou Esc) volta
          a selecionar. */}
      {(() => {
        const lista = FERRAMENTAS.filter((f) => f.id !== "selecionar" && ferrNaSubfase(f));
        const visiveis = ferrAberto ? lista : lista.filter((f) => f.id === ferramenta);
        const pilula = (f) => {
          const ativa = ferramenta === f.id;
          return (
            <button key={f.id} title={f.dica} onClick={() => { trocarFerramenta(ativa ? "selecionar" : f.id); setFerrAberto(false); if (isMobile && !ativa) setMenuAberto(false); }}
              style={{ ...btn, width: 140, minHeight: 28, padding: "3px 8px", fontSize: 12, borderRadius: 7, borderColor: ativa ? TP_AZUL : "#e5e7eb", background: ativa ? "#eef5ff" : "#fff", color: ativa ? TP_AZUL : "#111827", fontWeight: ativa ? 600 : 500 }}>
              {f.rotulo}
            </button>
          );
        };
        return (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "stretch", gap: 3 }}>
            {visiveis.map(pilula)}
          </div>
        );
      })()}
      {/* modo do traço (antes na barra de cima da planta) */}
      {(ferramenta === "parede" || tpEhPoli(ferramenta)) && (
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${TP_MODOS_TRACO.length}, 1fr)`, gap: 4, marginTop: 8 }}>
          {TP_MODOS_TRACO.map((m) => (
            <button key={m.id} title={m.dica} onClick={() => { setModoTraco(m.id); setAncora(null); setDigitado(""); if (m.id === "retangulo") { setInicio(null); } }}
              style={{ ...btn, minHeight: 26, padding: "2px 6px", fontSize: 11.5, borderRadius: 7, display: "flex", alignItems: "center", justifyContent: "center", gap: 4, borderColor: modoTraco === m.id ? TP_AZUL : "#e5e7eb", background: modoTraco === m.id ? "#eef5ff" : "#fff", color: modoTraco === m.id ? TP_AZUL : "#374151", fontWeight: 600 }}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                {m.id === "linha" && <path d="M2 12 L6 4 L12 7" />}
                {m.id === "retangulo" && <rect x="2" y="3" width="10" height="8" />}
                {m.id === "arco" && <path d="M2 11 Q7 1 12 11" />}
              </svg>
              {m.rotulo}
            </button>
          ))}
        </div>
      )}
      {poli.length >= 3 && (
        <button onClick={finalizarPoli} style={{ ...btn, marginTop: 8, background: TP_AZUL, borderColor: TP_AZUL, color: "#fff" }}>Fechar {ferramenta === "laje" ? "laje" : ferramenta === "telhado" ? "telhado" : ferramenta === "terreno" ? "terreno" : "contorno"}</button>
      )}

    </>
  ); };
  const temConteudo = ferrAbertoM || ferramenta !== "selecionar" || pavAbertoM || editPav || exibirAberto || fasesAberto || tabelasAberto || obraAberta || estAberta || maisAberto || sel.length > 0 || !!inicio || poli.length > 0 || confirmarLimpar;
  const menu = (
    <aside ref={asideRef} style={{ display: "flex", alignItems: "flex-start", gap: 6, boxSizing: "border-box",
      ...(isMobile ? { position: "absolute", top: 0, left: 0, bottom: 0, zIndex: 3, width: "min(88vw, 320px)", background: "#fff", boxShadow: "4px 0 20px rgba(0,0,0,0.15)", transform: menuAberto ? "none" : "translateX(-105%)", transition: "transform .2s ease",
          paddingTop: "max(12px, env(safe-area-inset-top, 0px))", paddingBottom: "max(12px, env(safe-area-inset-bottom, 0px))", paddingLeft: "max(8px, env(safe-area-inset-left, 0px))", paddingRight: 10 }
        // desktop: trilho de ícones suspenso sobre o desenho; o conteúdo do ícone aberto aparece num cartão ao lado
        : { position: "absolute", top: 10, left: 10, maxHeight: "calc(100% - 20px)", zIndex: 3, pointerEvents: "none", transform: painelOculto ? "translateX(calc(-100% - 20px))" : "none", transition: "transform .2s ease" }) }}>
      {/* trilho vertical: voltar, ferramentas, pavimentos, exibir, tabelas, obra, desfazer/refazer, mais */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: 6, flexShrink: 0, borderRadius: 14, pointerEvents: "auto",
        ...(isMobile ? {} : { background: "rgba(255,255,255,0.55)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)", border: "1px solid rgba(229,231,235,0.8)" }) }}>
        <button onClick={onVoltar} aria-label="Voltar ao menu principal" title="Menu principal" style={icoLat}>
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4 6 10l6 6" /></svg>
        </button>
        <span aria-hidden="true" style={{ width: 18, height: 1, background: "#e5e7eb" }} />
        {botaoMais(false)}{botaoPav(false)}{botaoFases}{botaoExibir}{botaoTabelas}{botaoEstrutura}{botaoObra}
        <span aria-hidden="true" style={{ width: 18, height: 1, background: "#e5e7eb" }} />
        <button onClick={desfazer} disabled={!historico.current.length} aria-label="Desfazer" title="Desfazer (Ctrl+Z)" style={{ ...icoLat, opacity: historico.current.length ? 1 : 0.4 }}>
          <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 5 3 9l4 4" /><path d="M3 9h9a5 5 0 0 1 0 10h-2" /></svg>
        </button>
        <button onClick={refazer} disabled={!futuro.current.length} aria-label="Refazer" title="Refazer (Ctrl+Y)" style={{ ...icoLat, opacity: futuro.current.length ? 1 : 0.4 }}>
          <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M13 5l4 4-4 4" /><path d="M17 9H8a5 5 0 0 0 0 10h2" /></svg>
        </button>
        <button onClick={() => { setMaisAberto((x) => !x); setFerrAbertoM(false); setPavAbertoM(false); setExibirAberto(false); setTabelasAberto(false); setObraAberta(false); setEstAberta(false); }} aria-label="Mais: projeto, atalhos, suporte e limpar" aria-expanded={maisAberto} title="Mais"
          style={{ ...icoLat, borderColor: maisAberto ? TP_AZUL : "#e5e7eb", background: maisAberto ? "#eef5ff" : "#fff", color: maisAberto ? TP_AZUL : "#374151" }}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="3.5" cy="8" r="1.3" /><circle cx="8" cy="8" r="1.3" /><circle cx="12.5" cy="8" r="1.3" /></svg>
        </button>
        {!isMobile && (
          <button onClick={() => setPainelOculto(true)} aria-label="Recolher o painel" title="Recolher (o desenho ocupa a tela toda)" style={icoLat}>
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5" /></svg>
          </button>
        )}
      </div>
      {/* cartão ao lado do trilho: o que o ícone aberto mostra, as opções da
          ferramenta em uso e as propriedades do que está selecionado */}
      {(isMobile || temConteudo) && (
      <div style={{ minWidth: 0, boxSizing: "border-box", overflowY: "auto", scrollbarWidth: "thin", pointerEvents: "auto",
        ...(isMobile ? { flex: 1, alignSelf: "stretch", paddingTop: 2 } : { width: 214, maxHeight: "calc(100vh - 40px)", padding: 10, borderRadius: 14, background: "rgba(255,255,255,0.55)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)", border: "1px solid rgba(229,231,235,0.8)" }) }}>
      {listaFerr(false)}
      {listaPav(false)}
      {listaExibir}
      {listaFases}
      {obraAberta && (
        <div style={{ marginTop: 2 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "#9ca3af", padding: "4px 0 2px" }}>
            <span>Quantitativo</span><span style={{ fontWeight: 500, textTransform: "none", letterSpacing: 0, fontVariantNumeric: "tabular-nums" }}>{tpFmt(qtd.A - qtd.ab)} m²</span>
          </div>
      <div>
        {pavimentos.length > 1 && (
          <div role="group" aria-label="Quantitativo de" style={{ display: "flex", gap: 2, padding: 2, margin: "4px 0 2px", background: "#f3f4f6", borderRadius: 8 }}>
            {[[false, pavAt.nome], [true, "Total"]].map(([v, rot]) => (
              <button key={rot} onClick={() => escolherQtdTotal(v)} aria-pressed={qtdTotal === v}
                style={{ flex: 1, minWidth: 0, padding: "4px 6px", border: "none", borderRadius: 6, cursor: "pointer", fontFamily: "inherit", fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                  background: qtdTotal === v ? "#fff" : "transparent", color: qtdTotal === v ? TP_AZUL : "#6b7280", fontWeight: qtdTotal === v ? 600 : 500, boxShadow: qtdTotal === v ? "0 1px 2px rgba(0,0,0,0.08)" : "none" }}>{rot}</button>
            ))}
          </div>
        )}
        {grupoQ("par", "Paredes", `${tpFmt(qtd.A - qtd.ab)} m²`)}
        {!qFechado("par") && (<>
        {linhaTab("Quantidade", qtd.n, "un")}
        {linhaTab("Comprimento", tpFmt(qtd.L), "m")}
        {linhaTab(qtd.ab > 0 ? "Área bruta" : "Área", tpFmt(qtd.A), "m²")}
        {qtd.ab > 0 && linhaTab("Aberturas", tpFmt(qtd.ab), "m²", true)}
        {qtd.ab > 0 && linhaTab("Área líquida", tpFmt(qtd.A - qtd.ab), "m²")}
        {linhaTab("Reboco (2 faces)", tpFmt((qtd.A - qtd.ab) * 2), "m²")}
        </>)}
        {grupoQ("are", "Áreas", `${tpFmt(qtd.coberta)} m²`)}
        {!qFechado("are") && (<>
        {linhaTab("Construída (coberta)", tpFmt(qtd.coberta), "m²")}
        {linhaTab("Contrapiso", tpFmt(qtd.cp), "m²")}
        {qtd.cpAmb > 0 && linhaTab("dos ambientes", tpFmt(qtd.cpAmb), "m²", true)}
        {qtd.mostraIntExt && qtd.cp > 0 && linhaTab("interno", tpFmt(qtd.cpInt), "m²", true)}
        {qtd.mostraIntExt && qtd.cp > 0 && linhaTab("externo", tpFmt(qtd.cpExt), "m²", true)}
        {linhaTab("Volume contrapiso", tpFmt(qtd.volCp), "m³", true)}
        {linhaTab("Laje", tpFmt(qtd.lj), "m²")}
        {linhaTab("Volume laje", tpFmt(qtd.volLj), "m³", true)}
        {linhaTab("Telhado (projeção)", tpFmt(qtd.telP), "m²")}
        {linhaTab("Telhado (real)", tpFmt(qtd.telR), "m²", true)}
        </>)}
        {qtd.terreno > 0 && grupoQ("ter", "Terreno", `${tpFmt(qtd.terreno)} m²`)}
        {qtd.terreno > 0 && !qFechado("ter") && (<>
        {linhaTab("Área do terreno", tpFmt(qtd.terreno), "m²")}
        {linhaTab("Taxa de ocupação", tpFmt(qtd.ocupada / qtd.terreno * 100, 1), "%")}
        {linhaTab("Área livre", tpFmt(qtd.livre), "m²")}
        </>)}
      </div>
        </div>
      )}
      {estAberta && (() => {
        const P = { ...ES_PADRAO, ...(estrutura.params || {}) };
        const mudarParam = (k, v) => { registrar(); setEstrutura((e) => ({ ...e, params: { ...(e.params || {}), [k]: v } })); };
        const secao = (k, rot) => (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 6 }}>
            <TpCampo id={"tp-est-" + k + "b"} rotulo={`${rot} b (cm)`} casas={0} valor={Math.round(P[k].b * 100)} onConfirmar={(v) => mudarParam(k, { ...P[k], b: v / 100 })} />
            <TpCampo id={"tp-est-" + k + "h"} rotulo={`${rot} h (cm)`} casas={0} valor={Math.round(P[k].h * 100)} onConfirmar={(v) => mudarParam(k, { ...P[k], h: v / 100 })} />
          </div>
        );
        const nNbr = estAvisos.filter((a) => a.tipo === "nbr").length, nComp = estAvisos.filter((a) => a.tipo === "compat").length, nAt = estAvisos.filter((a) => a.tipo === "atencao").length;
        const corTipo = { nbr: "#b91c1c", compat: "#b45309", atencao: "#6b7280" }, rotTipo = { nbr: "NBR", compat: "Conflito", atencao: "Atenção" };
        const selCss = { width: "100%", padding: "6px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13, fontFamily: "inherit", background: "#fff" };
        return (
          <div style={{ marginTop: 2 }}>
            <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "#9ca3af", padding: "4px 0 6px" }}>Estrutura</div>
            {!estrutura.ativa ? (
              <>
                <div style={{ fontSize: 12.5, color: "#4b5563", lineHeight: 1.45 }}>Lança pilares, vigas, baldrames e lajes a partir das paredes de todos os pavimentos e confere com a NBR 6118. A estrutura acompanha o desenho: mudou a parede, ela se refaz.</div>
                {ehReforma && <div data-tp-est-reforma="1" style={{ fontSize: 12, color: "#92400e", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 8, padding: "6px 8px", marginTop: 8, lineHeight: 1.4 }}>Reforma: só a construção nova entra (paredes, lajes, telhados e escadas da fase Nova). A estrutura aparece nas fases Construção e Final.</div>}
                <button style={{ ...btn, width: "100%", minHeight: 32, fontSize: 12.5, marginTop: 10, background: "#111827", borderColor: "#111827", color: "#fff" }}
                  onClick={() => { registrar(); setEstrutura((e) => ({ ...e, ativa: true, mostrar: true })); }}>Lançar estrutura</button>
              </>
            ) : (
              <>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "#374151", cursor: "pointer" }}>
                  <input type="checkbox" checked={estrutura.mostrar !== false} onChange={(e) => setEstrutura((x) => ({ ...x, mostrar: e.target.checked }))} /> Mostrar na planta e no 3D
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "#374151", cursor: "pointer", marginTop: 6 }}>
                  <input type="checkbox" checked={!!estrutura.so3d} onChange={(e) => setEstrutura((x) => ({ ...x, so3d: e.target.checked, mostrar: true }))} /> Só a estrutura no 3D
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "#374151", cursor: "pointer", marginTop: 6 }}>
                  <input type="checkbox" checked={!!estrutura.noCorte} onChange={(e) => setEstrutura((x) => ({ ...x, noCorte: e.target.checked }))} /> Mostrar nos cortes
                </label>
                {(() => {
                  const nEd = Object.values(estrutura.edicoes || {}).reduce((t, l) => t + (l || []).length, 0), nAqui = ((estrutura.edicoes || {})[pavAtivo] || []).length;
                  const bt = (ativo) => ({ ...btn, flex: 1, minHeight: 32, fontSize: 12.5, background: ativo ? "#eef5ff" : "#fff", color: ativo ? TP_AZUL : "#111827", borderColor: ativo ? TP_AZUL : "#d1d5db" });
                  return (
                    <div style={{ marginTop: 10, paddingTop: 8, borderTop: "1px solid #f0f2f5" }}>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: "#111827" }}>Lançar e alterar à mão</div>
                      <div style={{ fontSize: 11.5, color: "#6b7280", lineHeight: 1.4, margin: "2px 0 6px" }}>Clique num pilar ou numa viga na planta para mudar a seção, mover ou apagar. As alterações ficam marcadas com * e continuam valendo se a arquitetura mudar.</div>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button style={bt(ferramenta === "estPilar")} onClick={() => { trocarFerramenta(ferramenta === "estPilar" ? "selecionar" : "estPilar"); if (isMobile) setMenuAberto(false); }}>Inserir pilar</button>
                        <button style={bt(ferramenta === "estViga")} onClick={() => { trocarFerramenta(ferramenta === "estViga" ? "selecionar" : "estViga"); if (isMobile) setMenuAberto(false); }}>Inserir viga</button>
                      </div>
                      {nEd > 0 && (
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 6, fontSize: 12, color: "#4b5563" }}>
                          <span>{nAqui} alteraç{nAqui === 1 ? "ão" : "ões"} neste pavimento{nEd > nAqui ? ` · ${nEd} no total` : ""}</span>
                          {nAqui > 0 && <button style={{ ...btn, minHeight: 28, fontSize: 12, padding: "2px 10px" }} onClick={() => { registrar(); setEstrutura((e) => { const ed = { ...(e.edicoes || {}) }; delete ed[pavAtivo]; return { ...e, edicoes: ed }; }); }}>Voltar tudo ao automático</button>}
                        </div>
                      )}
                    </div>
                  );
                })()}
                {grupoQ("est-av", `Verificações${estAvisos.length ? ` (${estAvisos.length})` : ""}`, nNbr + nComp ? `${nNbr + nComp} a resolver` : "ok")}
                {!qFechado("est-av") && (
                  <div>
                    {((estPorPav._calc || {}).compat || []).length > 0 && (
                      <div style={{ padding: "4px 0 6px", borderBottom: "1px solid #f0f2f5" }}>
                        <div style={{ fontSize: 11.5, fontWeight: 600, color: "#047857", padding: "2px 0" }}>Resolvido automaticamente</div>
                        {estPorPav._calc.compat.map((a, k) => (
                          <div key={k} style={{ fontSize: 12.5, color: a.tipo === "pendente" ? "#b45309" : "#374151", lineHeight: 1.4, padding: "2px 0" }}>{a.tipo === "pendente" ? "⚠ " : "✓ "}{a.texto}{pavimentos.length > 1 && a.k != null ? <span style={{ color: "#9ca3af" }}> · {(pavsOrd[a.k] || {}).nome}</span> : null}</div>
                        ))}
                      </div>
                    )}
                    {!estAvisos.length && <div style={{ fontSize: 12.5, color: "#4b5563", padding: "4px 0" }}>Nada a apontar nas verificações desta etapa.</div>}
                    {estAvisos.length > 0 && <div style={{ fontSize: 11.5, color: "#6b7280", padding: "2px 0 4px" }}>{nNbr} NBR · {nComp} conflito{nComp === 1 ? "" : "s"} · {nAt} atenção</div>}
                    {estAvisos.slice(0, 60).map((a, k) => (
                      <button key={k} onClick={() => { if (a.pav !== pavAtivo) irParaPav(a.pav); if (a.ponto) setFocoEst({ x: a.ponto.x, y: a.ponto.y, t: Date.now() }); if (isMobile) setMenuAberto(false); }}
                        style={{ display: "block", width: "100%", textAlign: "left", border: "none", borderBottom: "1px solid #f0f2f5", background: "none", padding: "5px 0", cursor: a.ponto ? "pointer" : "default", fontFamily: "inherit" }}>
                        <span style={{ fontSize: 10.5, fontWeight: 600, color: corTipo[a.tipo], marginRight: 6 }}>{rotTipo[a.tipo]}</span>
                        <span style={{ fontSize: 12.5, color: "#374151", lineHeight: 1.4 }}>{a.texto}</span>
                        {(a.norma || pavimentos.length > 1) && <span style={{ display: "block", fontSize: 11, color: "#9ca3af", marginTop: 1 }}>{[pavimentos.length > 1 ? a.pavNome : null, a.norma].filter(Boolean).join(" · ")}</span>}
                      </button>
                    ))}
                  </div>
                )}
                {grupoQ("est-q", "Quantitativo", `${tpFmt(estQtd.concreto)} m³`)}
                {!qFechado("est-q") && (<>
                  {linhaTab("Pilares", estQtd.pilares.n, "un")}
                  {linhaTab("Concreto", tpFmt(estQtd.pilares.concreto), "m³", true)}
                  {linhaTab("Vigas", tpFmt(estQtd.vigas.comprimento), "m")}
                  {linhaTab("Concreto", tpFmt(estQtd.vigas.concreto), "m³", true)}
                  {estQtd.baldrames.n > 0 && linhaTab("Baldrames", tpFmt(estQtd.baldrames.comprimento), "m")}
                  {estQtd.baldrames.n > 0 && linhaTab("Concreto", tpFmt(estQtd.baldrames.concreto), "m³", true)}
                  {linhaTab("Lajes", tpFmt(estQtd.lajes.area), "m²")}
                  {linhaTab("Concreto", tpFmt(estQtd.lajes.concreto), "m³", true)}
                  {linhaTab("Concreto total", tpFmt(estQtd.concreto), "m³")}
                  {linhaTab("Fôrma", tpFmt(estQtd.forma), "m²")}
                </>)}
                {grupoQ("est-c", "Cargas (NBR 6120)", `${tpFmt(estCargas.reduce((t, c) => t + c.total, 0), 1)} kN`)}
                {!qFechado("est-c") && (<>
                  {estCargas.map((c) => (
                    <div key={c.id}>
                      {pavimentos.length > 1 && <div style={{ fontSize: 11.5, fontWeight: 600, color: "#4b5563", padding: "6px 0 0" }}>{c.nome}</div>}
                      {linhaTab("Paredes (sobre vigas)", tpFmt(c.paredes, 1), "kN")}
                      {linhaTab("Lajes — permanente", tpFmt(c.lajeG, 1), "kN")}
                      {linhaTab("Lajes — uso", tpFmt(c.lajeQ, 1), "kN", true)}
                      {c.telhado > 0 && linhaTab("Telhado — permanente", tpFmt(c.telhado, 1), "kN")}
                      {c.telhadoQ > 0 && linhaTab("Telhado — sobrecarga", tpFmt(c.telhadoQ, 1), "kN", true)}
                      {linhaTab("Total", tpFmt(c.total, 1), "kN")}
                      {c.falta.length > 0 && <div style={{ fontSize: 11.5, color: "#b45309", padding: "4px 0" }}>Entrou estimado (informe o do fabricante): {[...new Set(c.falta)].join(", ")}.</div>}
                    </div>
                  ))}
                  <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 6, lineHeight: 1.4 }}>Peso próprio de vigas e pilares entra em Cargas nos pilares. Escolha a alvenaria de cada parede, o uso de cada laje e a estrutura do telhado clicando no elemento. Valores da NBR 6120 a conferir no texto oficial.</div>
                </>)}
                {estDescida && grupoQ("est-f", "Cargas nos pilares (fundação)", `${tpFmt(estDescida.total, 1)} kN`)}
                {estDescida && !qFechado("est-f") && (<>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr auto auto", columnGap: 10, fontSize: 11, color: "#9ca3af", padding: "4px 0 2px" }}><span>Pilar</span><span style={{ textAlign: "right" }}>Nk</span><span style={{ textAlign: "right", minWidth: 54 }}>Nd</span></div>
                  {estDescida.fundacao.map((f) => {
                    const pl = (estPorPav[(estPorPav._ids || [])[0]] || { pilares: [] }).pilares.find((x) => x.id === f.id);
                    const bcm = pl ? Math.round(Math.min(pl.b, pl.h) * 100) : 19, gn = bcm < 19 ? ES_NBR.gamaN(bcm) : 1;
                    return (
                      <button key={f.id} onClick={() => { const id0 = (estPorPav._ids || [])[0]; if (id0 && id0 !== pavAtivo) irParaPav(id0); if (pl) { setSel(["e" + f.id]); setFocoEst({ x: pl.no.x, y: pl.no.y, t: Date.now() }); } if (isMobile) setMenuAberto(false); }}
                        style={{ display: "grid", gridTemplateColumns: "1fr auto auto", columnGap: 10, width: "100%", border: "none", borderBottom: "1px solid #f0f2f5", background: "none", padding: "4px 0", cursor: "pointer", fontFamily: "inherit", fontSize: 12.5, color: "#374151", textAlign: "left" }}>
                        <span>{f.id}</span><span style={{ textAlign: "right" }}>{tpFmt(f.Nk, 1)} kN</span><span style={{ textAlign: "right", minWidth: 54, color: "#6b7280" }}>{tpFmt(1.4 * f.Nk * gn, 1)}</span>
                      </button>
                    );
                  })}
                  {estDescida.avisos.length > 0 && <div style={{ fontSize: 11.5, color: "#b45309", padding: "4px 0" }}>{[...new Set(estDescida.avisos)].join(" ")}</div>}
                  <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 6, lineHeight: 1.4 }}>Nk = permanente + uso, característica, no topo da fundação. Nd = 1,4 × Nk (× γn nos pilares abaixo de 19 cm). Lajes repartidas pelas áreas de influência e vigas biapoiadas: pré-cálculo para o dimensionamento.</div>
                </>)}
                {Object.keys(estMadeira).length > 0 && grupoQ("est-mad", "Estrutura do telhado", (() => { const ms = Object.values(estMadeira), f = ms.reduce((s, m) => s + m.verif.filter((v) => !v.ok).length + m.avisos.length, 0); return f ? `${f} a rever` : `${ms.length} telhado${ms.length > 1 ? "s" : ""} ✓`; })())}
                {Object.keys(estMadeira).length > 0 && !qFechado("est-mad") && (() => {
                  const ms = Object.values(estMadeira), Pm = (P.madeira || {}), resumo = {}, temMadeira = ms.some((m) => m.material !== "aco" || !m.semCaibro);
                  for (const m of ms) for (const [k, v] of Object.entries(m.resumo)) resumo[k] = (resumo[k] || 0) + v;
                  const nPont = ms.reduce((s, m) => s + m.pecas.filter((p) => p.tipo === "pontalete").length, 0);
                  return (<div data-tp-est-madeira="1">
                    {temMadeira && <label htmlFor="tp-est-mclasse" style={{ display: "block", fontSize: 12, color: "#4b5563", margin: "6px 0 4px" }}>Madeira (classe de resistência, dicotiledônea — confira com o fornecedor)</label>}
                    {temMadeira && <select id="tp-est-mclasse" value={esClasseMadeira(Pm.classe || "D30")} onChange={(e) => mudarParam("madeira", { ...Pm, classe: e.target.value })} style={selCss}>
                      <option value="D20">D20 (fc0,k 20 MPa)</option>
                      <option value="D30">D30 (fc0,k 30 MPa) — padrão</option>
                      <option value="D40">D40 (fc0,k 40 MPa)</option>
                      <option value="D50">D50 (fc0,k 50 MPa)</option>
                      <option value="D60">D60 (fc0,k 60 MPa)</option>
                    </select>}
                    {temMadeira && <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "#374151", marginTop: 8, cursor: "pointer" }}>
                      <input type="checkbox" data-tp-madeira-tratada="1" checked={Pm.tratada !== false} onChange={(e) => mudarParam("madeira", { ...Pm, tratada: e.target.checked })} style={{ width: 15, height: 15, margin: 0 }} />
                      Eucalipto tratado em autoclave (recomendado para telhado)
                    </label>}
                    <label htmlFor="tp-est-mcpi" style={{ display: "block", fontSize: 12, color: "#4b5563", margin: "8px 0 4px" }}>Vento — a edificação é (NBR 6123, pressão interna)</label>
                    <select id="tp-est-mcpi" value={String(Pm.cpi != null ? +Pm.cpi : 0)} onChange={(e) => mudarParam("madeira", { ...Pm, cpi: +e.target.value })} style={selCss}>
                      <option value="0">Fechada, aberturas distribuídas (cpi 0)</option>
                      <option value="0.8">Com abertura grande a barlavento — garagem, varanda (cpi +0,8)</option>
                    </select>
                    <div style={{ fontSize: 11, color: "#6b7280", margin: "6px 0 2px", lineHeight: 1.4 }}>Clique num pontalete, tesoura ou terça na planta para apagar um apoio ou pôr um pontalete (alteração à mão).</div>
                    {ms.map((m, im) => (
                      <div key={m.pav + ":" + m.area} style={{ marginTop: 8 }}>
                        <div style={{ fontSize: 11.5, fontWeight: 600, color: "#4b5563" }}>{ms.length > 1 ? `Telhado ${im + 1}` : "Telhado"} · {m.material === "aco" ? "metálica (perfis Ue)" : "madeira"}{m.tesouras && m.tesouras.some((x) => !x.meia) ? ` · ${m.tesouras.filter((x) => !x.meia).length} tesoura${m.tesouras.filter((x) => !x.meia).length > 1 ? "s" : ""}` : ""}{m.tesouras && m.tesouras.some((x) => x.meia) ? ` · ${m.tesouras.filter((x) => x.meia).length} meia${m.tesouras.filter((x) => x.meia).length > 1 ? "s" : ""}-tesoura${m.tesouras.filter((x) => x.meia).length > 1 ? "s" : ""}` : ""}{pavimentos.length > 1 ? ` · ${(pavimentos.find((p) => p.id === m.pav) || {}).nome || ""}` : ""}</div>
                        {m.verif.map((v, iv) => (
                          <div key={iv} style={{ fontSize: 12, color: v.aviso ? "#b45309" : v.ok ? "#374151" : "#b91c1c", padding: "3px 0", borderBottom: "1px solid #f0f2f5", lineHeight: 1.4 }}>
                            <span style={{ fontWeight: 600 }}>{v.tipo}</span> {v.aviso ? "⚠" : <>{v.sec.aco ? v.sec.nome : `${v.sec.n === 2 ? "2 × " : ""}${v.sec.nome.replace("Vigas ", "").replace("Caibros ", "").replace("Ripas ", "")} cm`} {v.ok ? "✓" : "✗"}</>} <span style={{ color: "#6b7280" }}>· {ms[im].verif.filter((x) => x.tipo === v.tipo).length > 1 ? `${v.agua} · ` : ""}{v.texto}{isFinite(v.r) ? ` · ${Math.round(v.r * 100)}% do limite` : ""}</span>
                          </div>
                        ))}
                        {m.avisos.map((a, ia) => <div key={"a" + ia} style={{ fontSize: 11.5, color: "#b91c1c", padding: "3px 0", lineHeight: 1.4 }}>{a}</div>)}
                      </div>
                    ))}
                    <div style={{ marginTop: 8 }}>
                      {Object.entries(resumo).map(([k, v]) => { const un = ms.map((m) => (m.unidades || {})[k]).find(Boolean) || "m"; return linhaTab(k.replace(/^Telhado - (Estrutura( metálica)? - (Eucalipto (S\/ Tratar|Tratado) - |Perfil )?|Ancoragem - )/, ""), tpFmt(v, un === "m" ? 1 : un === "kg" && v < 10 ? 1 : 0), un.replace("m2", "m²")); })}
                      {nPont > 0 && linhaTab("Pontaletes", nPont, "un", true)}
                    </div>
                    <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 6, lineHeight: 1.4 }}>Terças paralelas ao beiral (a primeira é o frechal, a última a cumeeira), caibros a cada 50 cm, ripas no passo da telha; terças em pontaletes sobre a laje (a cada 2 m), nas paredes ou, sem laje, em tesouras a cada 2,5 m (treliça de parede a parede), com tesoura na ponta da cumeeira e meias-tesouras nas águas das pontas; espigões (viga do canto à cumeeira) recebem as pontas das terças e os caibros do canto. Travamento: mãos-francesas a 45° nos pontaletes e contraventamento das tesouras (X nos vãos das pontas, vertical na cumeeira e linha nos banzos inferiores). Pontalete sobre a laje com berço: a laje recebe o telhado como carga distribuída e é verificada com ela. Telhados que se tocam (em L ou em pedaços vindos do IFC) são lançados juntos: cada pedaço com tesouras na sua direção, e espigões ou rincões nas arestas que eles dividem. Amarração com arame galvanizado (madeira) ou chumbadores (aço). Cobertura de vidro tem estrutura própria (no preço dela). Madeira ({ES_MADEIRA.fonte}): classes D20 a D60 da Tabela 2; kmod 0,70 × 0,80 (carga de longa duração, umidade classe 3; a força de 1 kN da montagem como curta duração); flexão, cisalhamento (0,10·fc0,d) e flecha (instantânea L/300 e final com fluência L/250); compressão com flambagem pelo kc, λ até 140 e comprimento até 40 vezes a espessura; peça dupla ligada a cada 45 cm; tesoura com flecha dobrada pela fluência e pelas ligações (contraflecha L/300 recomendada); contraventamento com força Nd/150 por nó. Aço: perfis Ue pela {ES_ACO.fonte} — compressão com flambagem por flexão e por flexo-torção, local (seção efetiva) e distorcional (análise elástica da seção); flexão com flambagem local, distorcional e, na sucção do vento (mesa de baixo solta), lateral com torção; cortante; flecha L/180 e L/120 na sucção. Ligações (parafusos e soldas) ficam para o projeto da estrutura metálica. Cargas: telha, estrutura, sobrecarga da cobertura (NBR 6120; terça também com 1 kN no meio do vão) e vento (NBR 6123:2023, Tabela 7 pela inclinação e h/b, ou Tabela 8 no telhado de uma água; cpe local nas bordas; onde a sucção vence o peso, as peças são verificadas ao contrário e o apoio pede ancoragem). Metros e kg sem perda (o orçamento soma 10%).</div>
                  </div>);
                })()}
                {estDescida && estDescida.fundacao.length > 0 && grupoQ("est-fu", "Fundação (NBR 6122)", (() => { const fs = estDescida.fundacao, ne = fs.reduce((t, f) => t + (f.n || 0), 0); return fs[0].sapata ? `${fs.length} sapatas` : `${ne} estaca${ne === 1 ? "" : "s"}`; })())}
                {estDescida && estDescida.fundacao.length > 0 && !qFechado("est-fu") && (() => {
                  const fs = estDescida.fundacao, F = P.fundacao || {}, mf = (k, v) => mudarParam("fundacao", { ...ES_PADRAO.fundacao, ...F, [k]: v }), sap = F.tipo === "sapata";
                  const ne = fs.reduce((t, f) => t + (f.n || 0), 0), vol = fs.reduce((t, f) => t + f.concreto.estacas + f.concreto.blocos + f.concreto.sapatas, 0);
                  return (<>
                    {fs.some((f) => f.estimado) && <div style={{ fontSize: 11.5, color: "#b45309", padding: "6px 0", lineHeight: 1.4 }}>Sem sondagem: {sap ? `tensão admissível estimada de ${ES_FUND.sigmaPadrao} kPa` : `o comprimento de cada broca sai da carga do pilar (atrito lateral estimado de ${ES_FUND.fsLateral} kPa, fator de segurança ${ES_FUND.FS}, até ${ES_FUND.pMaxBroca} kN por broca), entre ${tpFmt(+F.profMin || ES_PADRAO.fundacao.profMin, 1)} e ${tpFmt(+F.prof || ES_PADRAO.fundacao.prof, 1)} m`}, típico de solo médio, sem contar a ponta (cerca de 1 t por metro em Ø20–25). Solo poroso ou colapsível, comum na região, só a sondagem SPT mostra (NBR 6122): informe o valor dela abaixo.</div>}
                    {(() => { const Ap = esAreaCasco((estPorPav._ids || []).flatMap((id) => ((estPorPav[id] || {}).pilares || []).map((p) => p.no))), nS = esSondagens(Ap);
                      return Ap > 0 ? <div data-tp-sondagens style={{ fontSize: 11.5, color: "#4b5563", padding: "4px 0 6px", lineHeight: 1.4 }}>Sondagem SPT (NBR 8036): {nS ? <>no mínimo <b style={{ fontWeight: 600 }}>{nS} furos</b></> : "plano próprio de furos"} para {tpFmt(Ap, 0)} m² de projeção{nS > 3 ? ", fora de um mesmo alinhamento" : ""}, até onde a carga da obra deixa de pesar no solo{sap ? "" : " (contando da ponta das estacas)"}.</div> : null; })()}
                    <label htmlFor="tp-est-ftipo" style={{ display: "block", fontSize: 12, color: "#4b5563", margin: "6px 0 4px" }}>Tipo</label>
                    <select id="tp-est-ftipo" value={sap ? "sapata" : "estaca"} onChange={(e) => mf("tipo", e.target.value)} style={selCss}>
                      <option value="estaca">Estacas escavadas (brocas) com bloco</option>
                      <option value="sapata">Sapatas</option>
                    </select>
                    {sap ? (
                      <div style={{ marginTop: 6 }}><TpCampo id="tp-est-fsig" rotulo="Tensão admissível do solo (kPa)" casas={0} vazio="Da sondagem" valor={+F.sigma > 0 ? +F.sigma : null} onConfirmar={(v) => mf("sigma", v > 0 ? v : null)} /></div>
                    ) : (
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 6 }}>
                        <TpCampo id="tp-est-fdiam" rotulo="Ø mínimo (cm)" casas={0} valor={Math.round((+F.diam || 0.25) * 100)} onConfirmar={(v) => mf("diam", Math.max(0.15, v / 100))} />
                        <TpCampo id="tp-est-fprof" rotulo={+F.padm > 0 ? "Profundidade (m)" : "Prof. máxima (m)"} casas={1} valor={+F.prof || ES_PADRAO.fundacao.prof} onConfirmar={(v) => mf("prof", Math.max(3, v))} />
                        {!(+F.padm > 0) && <TpCampo id="tp-est-fprofmin" rotulo="Prof. mínima (m)" casas={1} valor={+F.profMin || ES_PADRAO.fundacao.profMin} onConfirmar={(v) => mf("profMin", Math.max(3, v))} />}
                        <div style={{ gridColumn: "1 / -1" }}><TpCampo id="tp-est-fpadm" rotulo="Carga admissível por estaca (kN)" casas={0} vazio="Da sondagem" valor={+F.padm > 0 ? +F.padm : null} onConfirmar={(v) => mf("padm", v > 0 ? v : null)} /></div>
                      </div>
                    )}
                    {fs.map((f) => (
                      <button key={f.id} onClick={() => { const id0 = (estPorPav._ids || [])[0]; if (id0 && id0 !== pavAtivo) irParaPav(id0); const pl = ((estPorPav[id0] || {}).pilares || []).find((x) => x.id === f.id); if (pl) { setSel(["e" + f.id]); setFocoEst({ x: pl.no.x, y: pl.no.y, t: Date.now() }); } if (isMobile) setMenuAberto(false); }}
                        style={{ display: "block", width: "100%", textAlign: "left", border: "none", borderBottom: "1px solid #f0f2f5", background: "none", padding: "5px 0", cursor: "pointer", fontFamily: "inherit", fontSize: 12.5, color: "#374151", lineHeight: 1.4 }}>
                        <span style={{ fontWeight: 600, color: f.ok ? "#111827" : "#b91c1c" }}>{f.id}</span> <span style={{ color: "#6b7280" }}>· {tpFmt(f.Nk, 0)} kN</span>
                        <span style={{ display: "block", fontSize: 11.5, color: "#6b7280" }}>{f.ok ? tpTextoFundacao(f) : f.motivos.join("; ")}</span>
                      </button>
                    ))}
                    {(() => { const es = fs.filter((f) => f.n && f.L), m = es.reduce((s, f) => s + f.n * f.L, 0), Ls = es.map((f) => f.L); return es.length ? linhaTab("Estacas", `${ne} · ${tpFmt(Math.min(...Ls), 1)}${Math.max(...Ls) > Math.min(...Ls) ? ` a ${tpFmt(Math.max(...Ls), 1)}` : ""} m · ${tpFmt(m, 1)} m perfurados`, "") : null; })()}
                    {linhaTab("Concreto da fundação", tpFmt(vol), "m³")}
                    <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 6, lineHeight: 1.4 }}>{sap ? "Sapata rígida (h ≥ (A − ap)/3), armadura pelo método das bielas." : "Um diâmetro para a obra toda (o de menor volume com até 4 estacas por bloco). Blocos pelo método das bielas (Blévot), estacas a 3Ø. Estaca com armadura de ligação 4 Ø10 × 2,5 m."} Arranques do pilar com 40Ø de emenda.</div>
                  </>);
                })()}
                {estDescida && estDescida.vento && (() => {
                  const vt = estDescida.vento, Wp = { ...ES_PADRAO.vento, ...(P.vento || {}) }, dx = vt.dirs.x || {}, dy = vt.dirs.y || {};
                  const mudarV = (k, x) => mudarParam("vento", { ...(P.vento || {}), [k]: x });
                  const gzTxt = (d) => d.gz == null ? "—" : !isFinite(d.gz) ? "instável" : tpFmt(d.gz, 2);
                  const pior = Math.max(dx.gz || 0, dy.gz || 0);
                  return (<>
                    {grupoQ("est-v", "Vento e estabilidade global", dx.porAlfa ? `α ${dx.alfa != null ? tpFmt(dx.alfa, 2) : "—"} / ${dy.alfa != null ? tpFmt(dy.alfa, 2) : "—"}` : `γz ${gzTxt(dx)} / ${gzTxt(dy)}`)}
                    {!qFechado("est-v") && (<>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 6 }}>
                        <TpCampo id="tp-est-v0" rotulo="V0 (m/s)" casas={0} valor={Wp.V0} onConfirmar={(x) => x >= 25 && x <= 60 && mudarV("V0", x)} />
                        <TpCampo id="tp-est-ca" rotulo="Ca (arrasto)" casas={2} valor={Wp.Ca} onConfirmar={(x) => x >= 0.5 && x <= 2.2 && mudarV("Ca", x)} />
                      </div>
                      <label style={{ display: "block", fontSize: 12, color: "#4b5563", margin: "8px 0 4px" }}>Rugosidade do terreno (categoria)</label>
                      <select value={Wp.categoria} onChange={(e) => mudarV("categoria", +e.target.value)} style={selCss}>
                        {[[1, "I — mar calmo, lagos"], [2, "II — campo aberto, poucas árvores"], [3, "III — chácaras, casas esparsas"], [4, "IV — bairro, casas próximas"], [5, "V — centro com prédios altos"]].map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                      </select>
                      {[["X", dx], ["Y", dy]].map(([rot, d]) => (
                        <div key={rot} style={{ marginTop: 8, fontSize: 12.5, color: "#374151", lineHeight: 1.5 }}>
                          <div style={{ fontWeight: 600 }}>Vento em {rot}</div>
                          {d.F && <div>Forças: {d.F.map((f) => tpFmt(f, 1)).join(" · ")} kN (de baixo para cima)</div>}
                          {d.porAlfa ? <div>α = <b style={{ color: d.fixos ? "#047857" : "#b45309" }}>{tpFmt(d.alfa, 2)}</b> (limite α1 = {tpFmt(d.alfa1, 2)}) {d.fixos ? "(nós fixos)" : `(nós móveis: análise de 2ª ordem no projeto; vento ×${tpFmt(d.amp, 2)})`}</div>
                            : <div>γz = <b style={{ color: d.gz > 1.3 ? "#b91c1c" : d.gz > 1.1 ? "#b45309" : "#047857" }}>{gzTxt(d)}</b> {d.gz != null && isFinite(d.gz) ? (d.gz <= 1.1 ? "(nós fixos)" : d.gz <= 1.3 ? `(nós móveis: vento ×${tpFmt(d.amp, 2)})` : "(não atende)") : ""}</div>}
                          {d.uS && <div>Topo desloca {tpFmt(d.uS[d.uS.length - 1] * 1000, 2)} mm (limite H/1700 = {tpFmt(d.limTopo * 1000, 1)} mm){d.okTopo && d.okAndar ? " ✓" : " ✗"}</div>}
                        </div>
                      ))}
                      <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 6, lineHeight: 1.4 }}>NBR 6123:2023: V0 do mapa de isopletas (Figura 1) no município — o padrão de 45 m/s cobre o oeste paulista e o norte do Paraná, entre as isopletas de 40 e 45 (a favor da segurança); terreno plano (S1 = 1), residência (S3 = 1), S2 da Tabela 3 (abaixo de 5 m, o de 5 m); Ca 1,2 a favor da segurança (Figura 4). Estabilidade global (NBR 6118:2026): até três andares pelo parâmetro α (15.5.2, α1 = 0,2 + 0,1n); a partir de quatro, pelo γz (15.5.3). Classe {vt.classe}. Rigidez dos pilares e vigas pelo método de Muto com 0,8 e 0,4 EI (NBR 6118, 15.7.3); a alvenaria não entra. O momento do vento soma nos pilares{pior > 1.1 ? ", ampliado por 0,95·γz" : ""}.</div>
                    </>)}
                  </>);
                })()}
                {estDescida && estDescida.nV > 0 && grupoQ("est-d", "Dimensionamento (NBR 6118)", estDescida.falhas.length ? `${estDescida.falhas.length} não atende${estDescida.falhas.length === 1 ? "" : "m"}` : "tudo atende")}
                {estDescida && estDescida.nV > 0 && !qFechado("est-d") && (<>
                  <div style={{ fontSize: 11.5, color: "#6b7280", padding: "4px 0" }}>{estDescida.nV} trechos de viga e {estDescida.nP} lances de pilar verificados.{Object.values(estDescida.porPav || {}).some((p) => p && p.grelha) ? " Vigas calculadas em grelha (todas juntas, com torção reduzida e os pilares como apoios elásticos — NBR 6118, 14.6.7); combinações com vento; fissura (ELS-W) conferida." : ""}</div>
                  {estDescida.falhas.map((f, k) => (
                    <button key={k} onClick={() => { if (f.pav !== pavAtivo) irParaPav(f.pav); if (f.id) setSel(["e" + f.id]); const e0 = estPorPav[f.pav], pc = f.id && e0 && (e0.pilares.find((x) => x.id === f.id) || e0.vigas.find((x) => x.id === f.id)); const pt = f.ponto || (pc ? pc.no || { x: (pc.a.x + pc.b.x) / 2, y: (pc.a.y + pc.b.y) / 2 } : null); if (pt) setFocoEst({ x: pt.x, y: pt.y, t: Date.now() }); if (isMobile) setMenuAberto(false); }}
                      style={{ display: "block", width: "100%", textAlign: "left", border: "none", borderBottom: "1px solid #f0f2f5", background: "none", padding: "5px 0", cursor: "pointer", fontFamily: "inherit" }}>
                      <span style={{ fontSize: 10.5, fontWeight: 600, color: "#b91c1c", marginRight: 6 }}>{f.nome}</span>
                      <span style={{ fontSize: 12.5, color: "#374151", lineHeight: 1.4 }}>{f.texto}</span>
                      <span style={{ display: "block", fontSize: 11, color: "#9ca3af", marginTop: 1 }}>{[pavimentos.length > 1 ? f.pavNome : null, f.sugestao].filter(Boolean).join(" · ")}</span>
                    </button>
                  ))}
                  {estDescida.ajustes.length > 0 && <div style={{ fontSize: 12, color: "#374151", padding: "6px 0 4px", lineHeight: 1.45 }}>
                    <span style={{ fontWeight: 600 }}>Ajustadas pelo cálculo: </span>{estDescida.ajustes.map((a) => `${a.id}${pavimentos.length > 1 ? ` (${a.pavNome})` : ""} ${Math.round(a.de * 100)} → ${Math.round(a.para * 100)} cm`).join(" · ")}
                    <span style={{ display: "block", fontSize: 11, color: "#9ca3af" }}>A menor altura que atende flexão, cortante e flecha. Se o fundo novo bater em porta ou janela, aparece nas verificações.</span>
                  </div>}
                  {(() => { const cs = (estPorPav._ids || []).flatMap((id) => ((estPorPav[id] || {}).vigas || []).filter((v) => v.cinta).map((v) => v.id + (pavimentos.length > 1 ? ` (${(pavimentos.find((p) => p.id === id) || {}).nome})` : "")));
                    return cs.length ? <div style={{ fontSize: 12, color: "#374151", padding: "6px 0", lineHeight: 1.45 }}><span style={{ fontWeight: 600 }}>Cintas de 20 cm: </span>{cs.join(" · ")}<span style={{ display: "block", fontSize: 11, color: "#9ca3af" }}>Sem laje, sem parede e sem viga em cima: amarração da alvenaria em vez de viga de 40 cm.</span></div> : null; })()}
                  {estDescida.lajes.length > 0 && <div style={{ fontSize: 11.5, fontWeight: 600, color: "#4b5563", padding: "8px 0 2px" }}>Lajes (por painel)</div>}
                  {estDescida.lajes.map(({ pav, pavNome, r, pn }, k) => (
                    <button key={"l" + k} onClick={() => { if (pav !== pavAtivo) irParaPav(pav); setFocoEst({ x: pn.centro.x, y: pn.centro.y, t: Date.now() }); if (isMobile) setMenuAberto(false); }}
                      style={{ display: "block", width: "100%", textAlign: "left", border: "none", borderBottom: "1px solid #f0f2f5", background: "none", padding: "5px 0", cursor: "pointer", fontFamily: "inherit", fontSize: 12.5, color: "#374151", lineHeight: 1.4 }}>
                      <span style={{ color: r.ok ? "#111827" : "#b91c1c", fontWeight: 600 }}>{r.balanco ? `Balanço de ${tpFmt(r.l)} m` : `${r.tipo === "macica" ? "Maciça" : r.tipo === "trelicada" ? "Treliçada" : "Protendida"} · vão ${tpFmt(r.l)} m`}</span>
                      <span style={{ display: "block", fontSize: 11.5, color: "#6b7280" }}>{[pavimentos.length > 1 ? pavNome : null,
                        r.balanco && r.ok ? `${r.macicar ? `faixa maciça de ${Math.round(r.h * 100)} cm · ` : ""}negativa Ø${esFmtBit(r.arm.d)} c/${Math.round(r.arm.s * 100)}, entra ${tpFmt(r.ancoragem)} m na laje de dentro · γn ${tpFmt(r.gn)}` : null,
                        r.consultar ? `fabricante: ${tpFmt(r.cargaAlem, 2)} kN/m² além do peso próprio · Mk ${tpFmt(r.Mk, 2)} kN·m/vigota` : null,
                        r.tipo === "trelicada" && r.ok ? `${r.adicional ? `${r.adicional.n} Ø${esFmtBit(r.adicional.d)} adicional por nervura` : "só a treliça"} · flecha ${tpFmt(r.flecha.total * 100, 1)} cm${r.flecha.contraflecha ? ` com contraflecha de ${tpFmt(r.flecha.contraflecha * 100, 1)} cm` : ""}` : null,
                        r.tipo === "macica" && r.ok ? r.dir.map((dd, i) => dd.arm ? `${i ? "y" : "x"}: Ø${esFmtBit(dd.arm.d)} c/${Math.round(dd.arm.s * 100)}` : "").join(" · ") + ` · flecha ${tpFmt(r.flecha.total * 100, 1)} cm` : null,
                        !r.ok ? "não atende (veja acima)" : null,
                        r.ensaio ? "vão acima de 6 m ou carga acima de 5 kN/m²: pedir o ensaio das vigotas (NBR 14859-1 e 14859-5)" : null].filter(Boolean).join(" · ")}</span>
                    </button>
                  ))}
                  {estDescida.negativas.length > 0 && <div style={{ fontSize: 12, color: "#374151", padding: "6px 0", borderBottom: "1px solid #f0f2f5", lineHeight: 1.45 }}>
                    <span style={{ fontWeight: 600 }}>Negativas entre lajes maciças: </span>{estDescida.negativas.map((n) => n.arm ? `${n.viga} Ø${esFmtBit(n.arm.d)} c/${Math.round(n.arm.s * 100)} (${tpFmt(n.extensao)} m para cada lado)` : `${n.viga}: não cabe`).join(" · ")}
                  </div>}
                  {estDescida.escadas.map((e, k) => (
                    <div key={"es" + k} style={{ fontSize: 12, color: "#374151", padding: "6px 0", borderBottom: "1px solid #f0f2f5", lineHeight: 1.45 }}>
                      <span style={{ fontWeight: 600, color: e.ok ? "#111827" : "#b91c1c" }}>Escada · vão {tpFmt(e.l)} m</span>
                      <span style={{ display: "block", fontSize: 11.5, color: "#6b7280" }}>{e.ok ? `laje de ${Math.round(e.h * 100)} cm · Ø${esFmtBit(e.arm.d)} c/${Math.round(e.arm.s * 100)} · chega na ${e.viga || "—"} (vigas VE na borda do furo)` : "não atende (veja acima)"}</span>
                    </div>
                  ))}
                  {linhaTab("Aço CA-50", tpFmt(estDescida.ca50, 0), "kg")}
                  {linhaTab("Aço CA-60 (estribo Ø5)", tpFmt(estDescida.ca60, 0), "kg")}
                  {Object.entries(estDescida.aco).sort((a, b) => +a[0] - +b[0]).map(([d, kg]) => <div key={d}>{linhaTab(`Ø ${esFmtBit(+d)} mm`, tpFmt(kg, 0), "kg", true)}</div>)}
                  {estQtd.concreto > 0 && linhaTab("Taxa (vigas e pilares)", `${tpFmt((estDescida.ca50 + estDescida.ca60) / Math.max(0.001, estQtd.pilares.concreto + estQtd.vigas.concreto + estQtd.baldrames.concreto), 0)} kg/m³`, "")}
                  <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 6, lineHeight: 1.4 }}>Vigas contínuas apoiadas nos pilares (14.6.7.1), flexão, cisalhamento (modelo I) e flecha com fissuração e fluência. Pilares com momento mínimo e 2ª ordem pelo pilar-padrão (15.8.3.3.2). Lajes: treliçada como nervura em T com alma de 10 cm sobre a base da vigota de 13 × 3 cm (NBR 14859-1) e capa de no mínimo 4 cm (banzo da treliça 2 Ø4,2 + adicional), protendida pela tabela do fabricante, maciça como placa apoiada nas bordas. Aço com ganchos e ancoragens estimados; o detalhamento vem depois.</div>
                </>)}
                {grupoQ("est-p", "Parâmetros", `C${P.fck} · CAA ${["", "I", "II", "III", "IV"][P.caa]}`)}
                {!qFechado("est-p") && (
                  <div style={{ paddingTop: 4 }}>
                    <label htmlFor="tp-est-caa" style={{ display: "block", fontSize: 12, color: "#4b5563", margin: "4px 0" }}>Agressividade do ambiente</label>
                    <select id="tp-est-caa" value={P.caa} onChange={(e) => mudarParam("caa", +e.target.value)} style={selCss}>
                      {[1, 2, 3, 4].map((c) => <option key={c} value={c}>{ES_NBR.caa[c].rotulo} ({ES_NBR.caa[c].ambiente})</option>)}
                    </select>
                    <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 4, lineHeight: 1.4 }}>Cobrimento: laje {ES_NBR.cobrimento.laje[P.caa]} mm, viga e pilar {ES_NBR.cobrimento.vigaPilar[P.caa]} mm, em contato com o solo {ES_NBR.cobrimento.contatoSolo[P.caa]} mm (pilar no trecho enterrado junto à fundação {ES_NBR.cobrimento.pilarSolo} mm). Concreto mínimo C{ES_NBR.classeMinima[P.caa]}, a/c até {tpFmt(ES_NBR.acMaxima[P.caa])}.</div>
                    <label htmlFor="tp-est-fck" style={{ display: "block", fontSize: 12, color: "#4b5563", margin: "8px 0 4px" }}>Concreto</label>
                    <select id="tp-est-fck" value={P.fck} onChange={(e) => mudarParam("fck", +e.target.value)} style={selCss}>
                      {[20, 25, 30, 35, 40, 45, 50].map((f) => <option key={f} value={f}>C{f} (fck {f} MPa)</option>)}
                    </select>
                    <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12.5, color: "#374151", cursor: "pointer", marginTop: 10, lineHeight: 1.4 }}>
                      <input type="checkbox" checked={P.pilar.auto !== false} onChange={(e) => mudarParam("pilar", { ...P.pilar, auto: e.target.checked })} style={{ marginTop: 2 }} />
                      <span>Pilar com a menor seção da norma que cabe na parede<span style={{ display: "block", fontSize: 11.5, color: "#6b7280" }}>Parede de 14 → 14 × 30 (com γn); de 19 → 19 × 19. O cálculo da carga aumenta onde precisar.</span></span>
                    </label>
                    {P.pilar.auto === false && secao("pilar", "Pilar")}
                    {secao("viga", "Viga")}
                    {secao("baldrame", "Baldrame")}
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 6 }}>
                      <TpCampo id="tp-est-laje" rotulo="Laje (cm)" casas={0} valor={Math.round(P.lajeEsp * 100)} onConfirmar={(v) => mudarParam("lajeEsp", v / 100)} />
                      <TpCampo id="tp-est-vao" rotulo="Vão entre pilares (m)" valor={P.vaoMax} onConfirmar={(v) => mudarParam("vaoMax", v)} />
                    </div>
                    <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 6, lineHeight: 1.4 }}>Seções e vão são escolhas de projeto (não são norma); as verificações dizem onde a NBR pede outra coisa.</div>
                    <button style={{ ...btn, width: "100%", minHeight: 30, fontSize: 12.5, marginTop: 10, color: "#b91c1c" }} onClick={() => { registrar(); setEstrutura((e) => ({ ...e, ativa: false })); }}>Retirar a estrutura</button>
                  </div>
                )}
              </>
            )}
            <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 10, lineHeight: 1.4 }}>Apoio ao projeto estrutural. Para executar, a estrutura precisa de projeto de engenheiro com ART.</div>
          </div>
        );
      })()}
      {obraAberta && data && save && projeto.clienteId && (
        <div style={{ marginTop: 12, padding: 8, border: "1px solid #e5e7eb", borderRadius: 8, background: "#fff" }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: "#111827", marginBottom: 6 }}>Ligado a</div>
          <TpVinculos compacto data={data} clienteId={projeto.clienteId} projetoId={projeto.id} obra={obraLigada ? obraLigada.id : null} servico={servicoId}
            onObra={ligarObra} onServico={(id) => { setServicoId(id); avisar(id ? `Ligado ao serviço ${id}.` : "Desligado do serviço."); }} />
        </div>
      )}
      {obraAberta && (
        <div style={{ marginTop: 10, padding: 8, border: "1px solid #e5e7eb", borderRadius: 8, background: "#fff" }}>
          <button type="button" data-tp-vars-abrir="1" onClick={() => setVarsAberto((x) => !x)}
            style={{ background: "none", border: "none", padding: 0, width: "100%", display: "flex", justifyContent: "space-between", gap: 6, cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: "#111827" }}>Variáveis do orçamento</span>
            <span style={{ fontSize: 11.5, color: "#6b7280" }}>{varsAberto ? "▾" : "▸"}</span>
          </button>
          {!varsAberto && <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 3, lineHeight: 1.4 }}>{[varsAtuais.tipoObra === "reforma" ? "Reforma" : "Obra nova", varsAtuais.tipologia, `padrão ${varsAtuais.padrao}`, `cômodos ${String(varsAtuais.tamanhoComodos).toLowerCase()}`, varsAtuais.temPiscina ? "com piscina" : null].filter(Boolean).join(" · ")}</div>}
          {varsAberto && (
            <div style={{ marginTop: 8 }}>
              <TpVariaveisOrcamento compacto v={varsAtuais} onChange={mudarVars} />
              <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 6, lineHeight: 1.4 }}>{obraLigada ? "Cada mudança já vai para o orçamento da obra (bloco Geral e Instalações)." : "Ligue uma obra para levar estas variáveis ao orçamento."}</div>
            </div>
          )}
        </div>
      )}
      {podeOrcar && obraAberta && (
        <div style={{ marginTop: 12, padding: 8, border: "1px solid #e5e7eb", borderRadius: 8, background: "#fff" }}>
          <button style={{ ...btn, width: "100%", minHeight: 32, fontSize: 12.5, marginTop: 0, background: "#111827", borderColor: "#111827", color: "#fff" }} onClick={() => setPainelObra("confirmar")}>
            {obraLigada ? "Atualizar orçamento da obra" : "Gerar orçamento de obra"}
          </button>
          <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 6, lineHeight: 1.4 }}>
            {obraLigada ? `Ligado à obra "${obraLigada.nome}". O botão recalcula o orçamento com o desenho atual.` : `Cria a obra "${projeto.nome}" em ${nomeCliente || "o cliente"} com o orçamento calculado pelo desenho.`}
          </div>
          {obraLigada && typeof api !== "undefined" && api.portalEmpreiteiros && (
            <div style={{ marginTop: 8 }}>
              <button data-tp-portal3d style={{ ...btn, width: "100%", minHeight: 30, fontSize: 12.5, marginTop: 0 }} disabled={portal3d === "enviando"}
                onClick={async () => {
                  setPortal3d("enviando");
                  try {
                    const THREE = await tpCarregarThree();
                    if (!three.current) throw new Error("Abra a vista 3D uma vez e tente de novo.");
                    exportando.current = true;
                    let modelo;
                    try { atual.current.desenhar3d(); modelo = tpSerializar3D(THREE, three.current.group); }
                    finally { exportando.current = false; atual.current.desenhar3d(); }
                    if (!modelo.malhas.length) throw new Error("O desenho ainda não tem nada em 3D.");
                    // desenho muito grande: vai sem os contornos, que são a parte mais pesada
                    if (JSON.stringify(modelo).length > 7 * 1024 * 1024) modelo.linhas = [];
                    await api.portalEmpreiteiros.mandarModelo3d(obraLigada.id, modelo, projeto.id);
                    setPortal3d(`3D mandado ao portal às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}. Na obra, card Portal de cotação, ele aparece para os prestadores liberados.`);
                  } catch (e) { setPortal3d(e.message || "Não foi possível mandar o 3D."); }
                }}>
                {portal3d === "enviando" ? "Mandando o 3D…" : "Mandar o 3D para o portal de cotação"}
              </button>
              {portal3d && portal3d !== "enviando" && <div data-tp-portal3d-aviso style={{ fontSize: 11.5, color: "#6b7280", marginTop: 4, lineHeight: 1.4 }}>{portal3d}</div>}
              <button data-tp-pranchas style={{ ...btn, width: "100%", minHeight: 30, fontSize: 12.5, marginTop: 6 }} disabled={pranchas.estado === "gerando"}
                onClick={async () => {
                  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
                  const antes = { pav: pavAtivo, modo, corte: verCorte };
                  setPranchas({ estado: "gerando", aviso: "Montando as pranchas…", url: "" });
                  const paginas = [];
                  try {
                    const jsPDF = await carregarJsPDF();
                    trocarFerramenta("selecionar"); setSel([]); setHover(null);
                    if (modo === "3d") setModo("planta");
                    await espera(400);
                    // uma planta por pavimento
                    for (const p of pavsOrd) {
                      atual.current.irParaPav(p.id); await espera(450);
                      const im = atual.current.plantaParaImagem(2362, 1400);
                      if (im) paginas.push({ titulo: `Planta baixa — ${p.nome || (p.nivel ? "Pavimento" : "Térreo")}`, img: im.url, escala: im.escala });
                    }
                    atual.current.irParaPav(antes.pav); await espera(300);
                    // quadro de esquadrias e portões (tabelas, os mesmos códigos da planta)
                    { const tabs = [];
                      for (const p of pavsOrd) {
                        const ps = (p.id === pavAtivo ? paredes : ((visDe(dadosDe(p.id)) || {}).paredes || []));
                        const q = tpQuadroEsquadrias(ps), nome = pavsOrd.length > 1 ? ` — ${p.nome || "Pavimento"}` : "";
                        const esq = q.grupos.filter((g) => !g.portao), pt = q.grupos.filter((g) => g.portao);
                        if (esq.length) tabs.push({ titulo: "Esquadrias" + nome, cab: ["Código", "Tipo", "Material", "Folhas", "Largura (m)", "Altura (m)", "Peitoril (m)", "Qtd."],
                          linhas: esq.map((g) => [g.codigo, g.rot, tpMatRotulo(g.mat) || "—", g.folhas || "—", tpFmt(g.larg), tpFmt(g.alt), g.peit ? tpFmt(g.peit) : "—", g.qtd]) });
                        if (pt.length) tabs.push({ titulo: "Portões e grades" + nome, cab: ["Código", "Tipo", "Material", "Modelo", "Folhas", "Largura (m)", "Altura (m)", "Área (m2)", "Motor", "Qtd."],
                          linhas: pt.map((g) => [g.codigo, g.rot, tpMatRotulo(g.mat || "aco"), g.modelo === "fechado" ? "fechado" : `barras ${g.perfil} mm / ${tpFmt(g.vaoBarras, 1)} cm`, g.folhas || 1, tpFmt(g.larg), tpFmt(g.alt), tpFmt(g.larg * g.alt), g.portao === "GRADE" ? "—" : g.motor ? "sim" : "não", g.qtd]) });
                      }
                      if (tabs.length) paginas.push({ titulo: "Quadro de esquadrias e portões", tabelas: tabs, escala: null }); }
                    // cada corte
                    if (cortes.length) {
                      setModo("corte"); await espera(600);
                      for (const ct of cortes) {
                        setVerCorte(ct.id); await espera(450);
                        const u = atual.current.corteParaImagem(1700, 900);
                        if (u) paginas.push({ titulo: `Corte ${tpNomeCorte(ct)}`, img: u, escala: null });
                      }
                    }
                    // vistas do 3D numa folha
                    const THREE = await tpCarregarThree();
                    if (three.current) {
                      exportando.current = true;
                      let modelo;
                      try { atual.current.desenhar3d(); modelo = tpSerializar3D(THREE, three.current.group); }
                      finally { exportando.current = false; atual.current.desenhar3d(); }
                      if (modelo.malhas.length) paginas.push({ titulo: "Vistas em 3D", imgs: tpVistas3D(THREE, modelo, 1400, 900), escala: null });
                    }
                    if (!paginas.length) throw new Error("O desenho ainda não tem o que pôr nas pranchas.");
                    const pubAnt = obraLigada.portalEmpreiteiro || null;
                    const blob = tpPdfDasPranchas(jsPDF, paginas, {
                      obra: (pubAnt && pubAnt.titulo) || projeto.nome || "", escritorio: ((data && data.escritorio) || {}).nome || "",
                      data: new Date().toLocaleDateString("pt-BR"), etapa: etapaAt ? etapaAt.rotulo : "", fase: vistaEf ? faseAt.rotulo : "" });
                    if (blob.size > 9.5 * 1024 * 1024) throw new Error("As pranchas passaram de 10 MB. Tire algum corte ou pavimento e tente de novo.");
                    setPranchas({ estado: "gerando", aviso: "Mandando o PDF…", url: "" });
                    const arq = new File([blob], "pranchas.pdf", { type: "application/pdf" });
                    const r = await api.uploads.send(arq, "projeto_obra");
                    // entra no portal da obra no lugar das pranchas geradas antes
                    const pub = pubAnt || (typeof pePublicacaoInicial === "function" ? pePublicacaoInicial(obraLigada) : { etapas: [], dados: [] });
                    const item = { id: r.public_id, url: r.url, public_id: r.public_id, nome: `Pranchas (${paginas.length} folhas)`, formato: "pdf", tipo: "pdf", bytes: r.bytes || blob.size, geradaPeloVicke: true, geradaEm: new Date().toISOString() };
                    const novaPub = { ...pub, arquivos: [item, ...((pub.arquivos || []).filter((a) => !a.geradaPeloVicke))] };
                    save({ ...data, obras: (data.obras || []).map((o) => (o.id === obraLigada.id ? { ...o, portalEmpreiteiro: novaPub } : o)) });
                    setPranchas({ estado: "pronto", url: URL.createObjectURL(blob),
                      aviso: `${paginas.length} folha(s) no portal de cotação da obra${pub.publicadoEm ? "" : " (aparecem quando a obra for publicada)"}.` });
                  } catch (e) {
                    setPranchas({ estado: "erro", aviso: e.message || "Não foi possível gerar as pranchas.", url: "" });
                  } finally {
                    setModo(antes.modo); setVerCorte(antes.corte);
                    await espera(50); if (atual.current.irParaPav) atual.current.irParaPav(antes.pav);
                  }
                }}>
                {pranchas.estado === "gerando" ? "Gerando as pranchas…" : "Gerar as pranchas (PDF) para o portal"}
              </button>
              {pranchas.aviso && pranchas.estado !== "gerando" && (
                <div data-tp-pranchas-aviso style={{ fontSize: 11.5, color: pranchas.estado === "erro" ? "#b91c1c" : "#6b7280", marginTop: 4, lineHeight: 1.4 }}>
                  {pranchas.aviso}{pranchas.url && <> <a href={pranchas.url} download="pranchas.pdf" style={{ color: TP_AZUL }}>Baixar o PDF</a></>}
                </div>
              )}
              {pranchas.estado === "gerando" && <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 4 }}>{pranchas.aviso}</div>}
            </div>
          )}
          {obraLigada && (
            <div data-tp-sinc="1" style={{ fontSize: 12.5, color: "#374151", marginTop: 8, lineHeight: 1.4 }}>
              O desenho manda no orçamento da obra
              <span style={{ display: "block", fontSize: 11.5, color: "#6b7280" }}>
                {ultimaSinc ? `Atualizado às ${ultimaSinc.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}. ` : ""}{ehReforma ? "Reforma: o novo vai para os blocos; demolir e esquadria em parede existente, para a Construção existente." : "Paredes, área coberta, laje, telhado, cômodos, portas e esquadrias."}
              </span>
            </div>
          )}
        </div>
      )}
      {tabelasAberto && (
        <div style={{ marginTop: 2 }}>
      {quadro.grupos.some((g) => !g.portao) && dobra("esq", "Esquadrias", `${quadro.grupos.filter((g) => !g.portao).reduce((t, g) => t + g.qtd, 0)} un`, (
          <div>
            {quadro.grupos.filter((g) => !g.portao).map((g) => (
              <button key={g.codigo} onClick={() => { trocarFerramenta("selecionar"); setSel(g.ids.map((id) => "o" + id)); }}
                style={{ ...linhaQ, width: "100%", background: "none", border: "none", borderBottom: "1px solid #f0f2f5", cursor: "pointer", fontFamily: "inherit", textAlign: "left", alignItems: "flex-start" }}>
                <span style={{ minWidth: 0 }}>
                  <strong style={{ color: "#111827" }}>{g.codigo}</strong> {g.rot}{g.mat === "madeira" ? " (madeira)" : ""}
                  <span style={{ display: "block", fontSize: 11.5, color: "#6b7280" }}>{tpFmt(g.larg)} × {tpFmt(g.alt)} m{g.peit ? ` · peitoril ${tpFmt(g.peit)}` : ""}</span>
                </span>
                <span style={numQ}>{g.qtd} un</span>
              </button>
            ))}
          </div>
      ))}
      {quadro.grupos.some((g) => g.portao) && dobra("portoes", "Portões e grades", `${quadro.grupos.filter((g) => g.portao).reduce((t, g) => t + g.qtd, 0)} un`, (
          <div data-tp-tab="portoes">
            {quadro.grupos.filter((g) => g.portao).map((g) => (
              <button key={g.codigo} onClick={() => { trocarFerramenta("selecionar"); setSel(g.ids.map((id) => "o" + id)); }}
                style={{ ...linhaQ, width: "100%", background: "none", border: "none", borderBottom: "1px solid #f0f2f5", cursor: "pointer", fontFamily: "inherit", textAlign: "left", alignItems: "flex-start" }}>
                <span style={{ minWidth: 0 }}>
                  <strong style={{ color: "#111827" }}>{g.codigo}</strong> {g.rot}{g.portao === "GIRO" || g.portao === "CORRER" ? ` ${g.folhas} folha${g.folhas > 1 ? "s" : ""}` : ""}
                  <span style={{ display: "block", fontSize: 11.5, color: "#6b7280" }}>{tpFmt(g.larg)} × {tpFmt(g.alt)} m · {tpFmt(g.larg * g.alt)} m² · {tpMatRotulo(g.mat || "aco")} · {g.modelo === "fechado" ? "fechado" : `barras ${g.perfil} mm, vão ${tpFmt(g.vaoBarras, 1)} cm`}{g.motor ? " · com motor" : ""}</span>
                </span>
                <span style={numQ}>{g.qtd} un</span>
              </button>
            ))}
            <div data-tp-tab-orc="1" style={{ fontSize: 11.5, color: "#1e3a8a", background: "#eff6ff", borderRadius: 6, padding: "5px 7px", margin: "6px 0 2px", lineHeight: 1.4 }}>
              No orçamento: bloco Portões — {tpFmt(quadro.grupos.filter((g) => g.portao).reduce((s, g) => s + g.qtd * g.larg * g.alt, 0))} m² de portão e grade{quadro.grupos.some((g) => g.portao && g.motor) ? ` e ${quadro.grupos.filter((g) => g.portao && g.motor).reduce((s, g) => s + g.qtd, 0)} motor(es)` : ""}{ehReforma ? " (só os novos da reforma)" : ""}.
            </div>
          </div>
      ))}
      {areas.some((a) => a.tipo === "ambiente") && (() => {
        // área útil sem o ambiente repetido; paredes = o que as paredes ocupam em planta
        // em volta dos cômodos; área total = útil + paredes (nunca menor que a útil)
        const repet = tpAmbientesRepetidos(areas);
        const validos = areas.map((a, i) => ({ a, i })).filter(({ a, i }) => a.tipo === "ambiente" && !a.aberto && a.pts && a.pts.length >= 3 && !repet.has(i));
        const util = validos.reduce((s, { a }) => s + tpAreaPoli(a.pts), 0);
        const parUt = Math.max(0, tpAreaBruta(paredes, areas) - tpUniaoArea(validos.map(({ a }) => a.pts))), totalAmb = util + parUt;
        return dobra("amb", "Ambientes", `${tpFmt(util)} m²`, (
          <div>
            {areas.map((a, i) => (a.tipo === "ambiente" ? (
              <button key={i} onClick={() => { trocarFerramenta("selecionar"); setSel(["a" + i]); }} style={{ ...linhaQ, width: "100%", background: "none", border: "none", borderBottom: "1px solid #f0f2f5", cursor: "pointer", fontFamily: "inherit", textAlign: "left", alignItems: "flex-start" }}>
                <span style={{ minWidth: 0 }}>{a.nome || "Ambiente"}{(() => { const pdv = repet.has(i) ? null : tpPeDireito(a, areas); return pdv && !pdv.ok ? <span data-tp-pe-direito="1" style={{ display: "block", fontSize: 11.5, color: "#b45309", lineHeight: 1.35 }}>pé-direito de {tpFmt(pdv.pd)} m, abaixo do mínimo de {tpFmt(pdv.min)} m (NBR 15575-1)</span> : null; })()}{repet.has(i) && <span data-tp-amb-repetido="1" style={{ display: "block", fontSize: 11.5, color: "#b45309", lineHeight: 1.35 }}>no mesmo lugar de {(areas[repet.get(i)] || {}).nome || "outro ambiente"}: não conta (no Revit, feche as paredes dele)</span>}</span>
                <span style={{ ...numQ, ...(repet.has(i) ? { color: "#9ca3af", textDecoration: "line-through" } : {}) }}>{a.aberto ? "não fechado" : `${tpFmt(tpAreaPoli(a.pts))} m²`}</span>
              </button>
            ) : null))}
            <div style={{ ...linhaQ, fontWeight: 600 }}><span>Área útil{pavimentos.length > 1 ? ` (${pavAt.nome})` : ""}</span><span style={numQ}>{tpFmt(util)} m²</span></div>
            <div data-tp-area-paredes="1" style={linhaQ} title="Área que as paredes em volta dos cômodos ocupam em planta (espessura × comprimento), com os vãos de porta e janela"><span>Paredes</span><span style={numQ}>{tpFmt(parUt)} m²</span></div>
            <div data-tp-area-bruta="1" style={{ ...linhaQ, fontWeight: 600 }} title="Área útil mais as paredes, pela face de fora"><span>Área total{pavimentos.length > 1 ? ` (${pavAt.nome})` : ""}</span><span style={numQ}>{tpFmt(totalAmb)} m²</span></div>
            {pavimentos.length > 1 && pavsOrd.filter((p) => p.id !== pavAtivo).map((p) => {
              const am = (dadosDe(p.id).areas || []).filter((a) => a.tipo === "ambiente" && a.pts && a.pts.length >= 3);
              if (!am.length) return null;
              return (
                <div key={p.id} style={{ marginTop: 6 }}>
                  <button onClick={() => irParaPav(p.id)} style={{ ...linhaQ, width: "100%", background: "none", border: "none", padding: "4px 0", cursor: "pointer", color: "#6b7280", fontFamily: "inherit", fontSize: 12 }}>
                    <span>{p.nome} — {am.length} ambiente{am.length > 1 ? "s" : ""}</span><span style={numQ}>{tpFmt(tpAmbientesValidos(am).filter((a) => !a.aberto).reduce((t, a) => t + tpAreaPoli(a.pts), 0))} m²</span>
                  </button>
                </div>
              );
            })}
          </div>
        ));
      })()}
      {areas.some((a) => a.tipo === "ambiente") && (() => {
        // ar-condicionado: carga térmica de cada ambiente com ar (NBR 16655-3) e o aparelho comercial
        const repet = tpAmbientesRepetidos(areas);
        const ambs = areas.map((a, i) => ({ a, i })).filter(({ a, i }) => a.tipo === "ambiente" && !a.aberto && a.pts && a.pts.length >= 3 && !repet.has(i));
        const iAt = pavsOrd.findIndex((p) => p.id === pavAtivo), pCima = iAt >= 0 ? pavsOrd[iAt + 1] : null;
        const ambCima = pCima ? (dadosDe(pCima.id).areas || []).filter((b) => b.tipo === "ambiente" && b.pts && b.pts.length >= 3 && !b.aberto) : [];
        let peg = []; try { peg = tpPegadaConstruida(tpParedesDesenho(paredes)) || []; } catch (err) { peg = []; }
        const centro = (pts) => ({ x: pts.reduce((t, q) => t + q.x, 0) / pts.length, y: pts.reduce((t, q) => t + q.y, 0) / pts.length });
        const acimaDe = (a) => { const c = a.ponto || centro(a.pts), b = ambCima.find((x) => tpDentroPoli(c, x.pts)); return !b ? "cobertura" : tpAmbienteComAr(b) ? "ar" : "interno"; };
        const calc = norte == null ? [] : ambs.filter(({ a }) => tpAmbienteComAr(a)).map(({ a, i }) => { let r = null; try { r = tpCargaAr(a, areas, paredes, { norte, acima: acimaDe(a), pegada: peg }); } catch (err) { r = null; } return { a, i, r }; });
        const nAp = calc.filter((c) => c.r && c.r.aparelho).length;
        const btuTxt = (b) => (b >= 1000 ? `${Math.round(b / 1000)} mil BTU/h` : `${Math.round(b)} BTU/h`);
        const alternar = (i) => mudar(null, areas.map((b, j) => (j === i ? { ...b, ar: !tpAmbienteComAr(b) } : b)), true);
        return dobra("ar", "Ar-condicionado", norte == null ? "falta o norte" : `${nAp} aparelho${nAp === 1 ? "" : "s"}`, (
          <div data-tp-ar="1">
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0 6px", flexWrap: "wrap" }}>
              <label htmlFor="tp-norte" style={{ fontSize: 12, color: "#4b5563" }}>Norte da planta (graus)</label>
              <input id="tp-norte" type="number" min="0" max="359" step="1" value={norte == null ? "" : norte} placeholder="Digite o ângulo"
                onChange={(e) => { const v = e.target.value; registrar(); setNorte(v === "" ? null : ((Math.round(+v) % 360) + 360) % 360); }}
                style={{ width: 96, padding: "5px 7px", border: "1px solid #d1d5db", borderRadius: 6, fontSize: 13, fontFamily: "inherit" }} />
              <span style={{ display: "block", width: "100%", fontSize: 11, color: "#6b7280", lineHeight: 1.4 }}>0 = norte para o topo da planta; 90 = para a direita (sentido horário). A seta N aparece no canto da planta.</span>
            </div>
            {norte == null ? (
              <div style={{ fontSize: 12, color: "#b45309", lineHeight: 1.45, padding: "2px 0 6px" }}>Informe o norte para o cálculo considerar o sol em cada fachada.</div>
            ) : (<>
              {ambs.map(({ a, i }) => {
                const c = calc.find((x) => x.i === i), com = tpAmbienteComAr(a);
                return (
                  <div key={i} data-tp-ar-amb={a.nome || "Ambiente"} style={{ ...linhaQ, borderBottom: "1px solid #f0f2f5", alignItems: "flex-start", gap: 8 }}>
                    <label style={{ display: "flex", gap: 7, alignItems: "flex-start", minWidth: 0, cursor: "pointer" }}>
                      <input type="checkbox" checked={com} onChange={() => alternar(i)} style={{ marginTop: 3 }} aria-label={`Ar-condicionado em ${a.nome || "Ambiente"}`} />
                      <span style={{ minWidth: 0 }}>{a.nome || "Ambiente"}
                        {c && c.r && <span style={{ display: "block", fontSize: 11.5, color: "#6b7280", lineHeight: 1.35 }}>
                          {tpFmt(c.r.W / 1000, 2)} kW ≈ {Math.round(c.r.btu).toLocaleString("pt-BR")} BTU/h · {c.r.pessoas} pessoa{c.r.pessoas > 1 ? "s" : ""}{c.r.acima === "cobertura" ? " · sob a cobertura" : c.r.acima === "interno" ? " · cômodo sem ar em cima" : ""}
                          {(() => { const v = c.r.itens.filter((x) => x.tipo === "vidro"); return v.length ? ` · vidro ${v.map((x) => `${TP_RUMO_NOME[x.rumo]} ${tpFmt(x.area)} m²`).join(", ")}` : ""; })()}
                        </span>}
                      </span>
                    </label>
                    <span style={{ ...numQ, whiteSpace: "nowrap", color: !com ? "#9ca3af" : "#111827", fontWeight: com ? 600 : 400 }}>{!com ? "sem ar" : !c || !c.r ? "—" : c.r.aparelho ? btuTxt(c.r.aparelho) : "dividir em 2"}</span>
                  </div>
                );
              })}
              <div style={{ fontSize: 11, color: "#6b7280", lineHeight: 1.45, padding: "6px 0 2px" }}>NBR 16655-3: paredes e vidros pelo rumo de cada fachada (sol das 16 h), teto, paredes para cômodos sem ar, infiltração e pessoas. Vidro simples sem cortina; com película e cortina a carga cai. Aparelho: o tamanho comercial mais próximo, sem folga, como a norma pede.{pavimentos.length > 1 ? " Os outros pavimentos aparecem ao trocar de pavimento." : ""}</div>
            </>)}
          </div>
        ));
      })()}
      {areas.some((a) => a.tipo === "ambiente" && TP_APP.includes(tpComodoDoNome(a.nome))) && (() => {
        // ventilação e vidros dos ambientes de permanência prolongada (NBR 15575-4, procedimento simplificado)
        const repet = tpAmbientesRepetidos(areas);
        let peg = []; try { peg = tpPegadaConstruida(tpParedesDesenho(paredes)) || []; } catch (err) { peg = []; }
        const lista = areas.map((a, i) => ({ a, i })).filter(({ a, i }) => !repet.has(i)).map(({ a, i }) => { let r = null; try { r = tpDesempenhoAPP(a, paredes, { norte, zona: zonaBio, pegada: peg }); } catch (err) { r = null; } return { a, i, r }; }).filter((x) => x.r);
        const falhas = lista.filter((x) => !x.r.vidroOk || x.r.ventOk === false).length;
        const pct = (v) => `${tpFmt(v, 1)}%`;
        return dobra("desemp", "Ventilação e vidros", falhas ? `${falhas} a rever` : zonaBio ? "atende" : "falta a zona", (
          <div data-tp-desemp="1">
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0 6px", flexWrap: "wrap" }}>
              <label htmlFor="tp-zona-bio" style={{ fontSize: 12, color: "#4b5563" }}>Zona bioclimática</label>
              <select id="tp-zona-bio" value={zonaBio || ""} onChange={(e) => { registrar(); setZonaBio(e.target.value || null); }}
                style={{ padding: "5px 7px", border: "1px solid #d1d5db", borderRadius: 6, fontSize: 13, fontFamily: "inherit", background: "#fff" }}>
                <option value="">Escolha a zona</option>
                {TP_ZONAS_BIO.map((z) => <option key={z.id} value={z.id}>{z.rotulo} (ventilação ≥ {z.pv}%)</option>)}
              </select>
              <span style={{ display: "block", width: "100%", fontSize: 11, color: "#6b7280", lineHeight: 1.4 }}>Pela NBR 15220-3:2024 (a zona de cada cidade está no ABNT TR 15220-3-1). Zonas 1 a 4 são as cidades com média anual abaixo de 25 °C. O código de obras da cidade, se exigir outra área de ventilação, vale antes.</span>
            </div>
            {lista.map(({ a, i, r }) => {
              const ok = r.vidroOk && r.ventOk !== false;
              return (
                <button key={i} data-tp-desemp-amb={a.nome || "Ambiente"} onClick={() => { trocarFerramenta("selecionar"); setSel(["a" + i]); }}
                  style={{ ...linhaQ, width: "100%", background: "none", border: "none", borderBottom: "1px solid #f0f2f5", cursor: "pointer", fontFamily: "inherit", textAlign: "left", alignItems: "flex-start" }}>
                  <span style={{ minWidth: 0 }}>{a.nome || "Ambiente"}
                    <span style={{ display: "block", fontSize: 11.5, lineHeight: 1.35, color: "#6b7280" }}>
                      <span style={{ color: r.ventOk === false ? "#b45309" : undefined }}>ventilação {pct(r.Pv)}{r.pvMin != null ? ` (mín. ${r.pvMin}%)` : ""}</span>
                      {" · "}
                      <span style={{ color: !r.vidroOk ? "#b45309" : undefined }}>{r.Ap <= 20 ? `vidro ${pct(r.Pt)} (máx. ${r.ptMax}%)` : `vidro ${tpFmt(r.At)} m² (máx. ${tpFmt(r.atMax, 0)} m²)`}{r.sulUnica ? ", única janela ao sul" : ""}</span>
                    </span>
                  </span>
                  <span style={{ ...numQ, whiteSpace: "nowrap", color: ok ? (r.ventOk == null ? "#6b7280" : "#15803d") : "#b45309" }}>{!ok ? "rever" : r.ventOk == null ? "—" : "atende"}</span>
                </button>
              );
            })}
            <div style={{ fontSize: 11, color: "#6b7280", lineHeight: 1.45, padding: "6px 0 2px" }}>NBR 15575-4 (procedimento simplificado): ventilação pela área que abre (janela de correr ~45% do vão, maxim-ar ~50%, vidro fixo 0); vidro pelo vão inteiro. Quem não atende vai para a simulação computacional da NBR 15575-1 ou usa vidro de controle solar ou brise.{norte == null ? " Informe o norte (em Ar-condicionado) para valer a exceção da janela ao sul." : ""}</div>
          </div>
        ));
      })()}
      {(() => {
        // tabelas de todos os elementos, e ao pé de cada uma o que vai para o orçamento da obra
        const cobFinal = vistaEf ? (tpSepararFase(tpJuntarFase({ paredes, areas }, ocultos), "final").areas || []).filter((a) => (a.tipo === "laje" || a.tipo === "telhado") && a.pts && a.pts.length >= 3).map((a) => a.pts) : null;
        const T = tpTabelasDesenho(paredes, areas, cobFinal);
        let cv = null; try { cv = convObra(); } catch (err) { cv = null; }
        const P = (cv && cv.projeto) || {}, te = P.terreo || {}, ar = P.arquitetura || {}, ex = P.externa || {};
        const orc = (txt) => <div data-tp-tab-orc="1" style={{ fontSize: 11.5, color: "#1e3a8a", background: "#eff6ff", borderRadius: 6, padding: "5px 7px", margin: "6px 0 2px", lineHeight: 1.4 }}>{ehReforma ? "No orçamento (só o novo da reforma): " : pavimentos.length > 1 ? "No orçamento (projeto todo): " : "No orçamento: "}{txt}</div>;
        const linha = (k, rot, sub, val, chaves) => (
          <button key={k} onClick={chaves && chaves.length ? () => { trocarFerramenta("selecionar"); setSel(chaves); } : undefined}
            style={{ ...linhaQ, width: "100%", background: "none", border: "none", borderBottom: "1px solid #f0f2f5", cursor: chaves && chaves.length ? "pointer" : "default", fontFamily: "inherit", textAlign: "left", alignItems: "flex-start" }}>
            <span style={{ minWidth: 0 }}>{rot}{sub && <span style={{ display: "block", fontSize: 11.5, color: "#6b7280" }}>{sub}</span>}</span><span style={numQ}>{val}</span>
          </button>);
        const total = (rot, val) => <div style={{ ...linhaQ, fontWeight: 600 }}><span>{rot}</span><span style={numQ}>{val}</span></div>;
        const m2 = (x) => `${tpFmt(x)} m²`, soma = (l, k = "area") => l.reduce((s, x) => s + (x[k] || 0), 0);
        return (<>
          {(T.paredes.length > 0 || T.muros.idx.length > 0) && dobra("tpar", "Paredes", m2(soma(T.paredes, "A")), (<div data-tp-tab="paredes">
            {T.paredes.map((g) => linha("t" + g.t, `Alvenaria ${g.t} cm`, `${g.idx.length} parede${g.idx.length > 1 ? "s" : ""} · ${tpFmt(g.L)} m`, m2(g.A), g.idx.map((i) => "p" + i)))}
            {total("Paredes da casa", m2(soma(T.paredes, "A")))}
            {T.muros.idx.length > 0 && linha("muro", "Muro (fora da cobertura)", `${T.muros.idx.length} trecho${T.muros.idx.length > 1 ? "s" : ""} · ${tpFmt(T.muros.L)} m × ${tpFmt(T.muros.altura)} m`, m2(T.muros.A), T.muros.idx.map((i) => "p" + i))}
            {orc(`Paredes — 15 cm ${m2(te.m2Parede15 || 0)} · 20 cm ${m2(te.m2Parede20 || 0)} · 25 cm ${m2(te.m2Parede25 || 0)} (internas ${m2(ar.m2ParedesInternas || 0)}, externas ${m2(ar.m2ParedesExternas || 0)})${ex.muroDivisa ? `; Muro de divisa ${tpFmt(ex.muroDivisa.comprimento)} m × ${tpFmt(ex.muroDivisa.altura)} m` : ""}. Chapisco, reboco e pintura saem dessas áreas.`)}
          </div>))}
          {(T.lajes.length > 0 || T.coberta > 0) && dobra("tlaj", "Lajes e forro", m2(T.forro.laje), (<div data-tp-tab="lajes">
            {T.lajes.map((l) => linha("l" + l.i, `Laje ${Math.round(l.esp * 100)} cm`, `${tpFmt(l.vol)} m³ de concreto`, m2(l.area), ["a" + l.i]))}
            {total("Forro (sob as lajes)", m2(T.forro.laje))}
            {T.forro.semLaje > 0.5 && linha("sl", "Coberto sem laje", "telhado direto, sem forro no orçamento", m2(T.forro.semLaje))}
            {orc(`Laje ${m2(te.areaLoje || 0)}${P.pav1 ? ` + ${m2(P.pav1.areaLoje || 0)} no pavimento de cima` : ""}; Forros pela área da laje (o tipo de forro escolhe-se no orçamento).`)}
          </div>))}
          {(T.cpInterno.length > 0 || T.cpAmbientes.length > 0 || te.areaContrapiso > 0) && dobra("tcpi", "Contrapiso e piso interno", m2(soma(T.cpAmbientes) + soma(T.cpInterno)), (<div data-tp-tab="contrapiso">
            {T.cpAmbientes.map((c) => linha("ca" + c.i, `Contrapiso — ${c.nome}`, `${Math.round(c.esp * 100)} cm · ${tpFmt(c.vol)} m³`, m2(c.area), ["a" + c.i]))}
            {T.cpInterno.map((c) => linha("c" + c.i, c.acab || "Contrapiso desenhado", `${Math.round(c.esp * 100)} cm`, m2(c.area), ["a" + c.i]))}
            {T.cpAmbientes.length + T.cpInterno.length > 1 && total("Total", `${m2(soma(T.cpAmbientes) + soma(T.cpInterno))} · ${tpFmt(soma(T.cpAmbientes, "vol") + T.cpInterno.reduce((s, c) => s + c.area * c.esp, 0))} m³`)}
            {orc(te.areaContrapiso > 0 ? `Contrapiso interno ${m2(te.areaContrapiso)} — o contrapiso dos ambientes${T.coberta > 0 ? " cobertos" : ""} (a mesma área do piso, tabela de Pisos e rodapés)${T.cpInterno.length ? " e o desenhado dentro da casa" : ""}.` : ehReforma ? `Contrapiso interno pela área nova coberta: ${m2(ar.areaConstruida || 0)} (nenhum ambiente novo desenhado; o contrapiso dos ambientes existentes que ficam não entra).` : `Contrapiso interno pela área construída (coberta): ${m2(ar.areaConstruida || 0)}; desenhe os ambientes para o contrapiso seguir a área do piso.`)}
          </div>))}
          {T.cpExterno.length > 0 && dobra("tcpe", "Calçada e piso externo", m2(soma(T.cpExterno)), (<div data-tp-tab="calcada">
            {T.cpExterno.map((c) => linha("c" + c.i, c.acab || "Piso externo", `${Math.round(c.esp * 100)} cm`, m2(c.area), ["a" + c.i]))}
            {orc(`Pavimentação externa ${m2(ex.pavimentacao || 0)}.`)}
          </div>))}
          {Array.isArray(P.ambientesDesenho) && P.ambientesDesenho.length > 0 && dobra("tpis", "Pisos e rodapés (por ambiente)", m2(P.ambientesDesenho.reduce((s, a) => s + (a.area || 0), 0)), (<div data-tp-tab="pisos">
            {P.ambientesDesenho.map((a, k) => linha("pa" + k, a.nome + (a.pavimento ? ` (${a.pavimento})` : ""), `rodapé ${tpFmt(Math.max(0, (a.perimetro || 0) - (a.portas || 0) - (a.semParede || 0)))} m`, m2(a.area || 0)))}
            {orc("Pisos e revestimentos, ambiente por ambiente (piso, rodapé e revestimento de parede).")}
          </div>))}
          {T.telhados.length > 0 && dobra("ttel", "Telhados", m2(soma(T.telhados, "real")), (<div data-tp-tab="telhados">
            {T.telhados.map((x) => linha("tl" + x.i, x.telha, `projeção ${m2(x.proj)}${x.pct ? ` · ${tpFmt(x.pct, 0)}%` : ""}`, m2(x.real), ["a" + x.i]))}
            {orc(`Cobertura — ${(P.cobertura || []).length} telhado${(P.cobertura || []).length === 1 ? "" : "s"} (telha, comprimento, largura, águas e inclinação).`)}
          </div>))}
          {T.escadas.length > 0 && dobra("tesc", "Escadas", `${T.escadas.length} un`, (<div data-tp-tab="escadas">
            {T.escadas.map((x) => linha("e" + x.i, `Escada${x.forma === "caracol" ? " caracol" : ""}`, `${x.degraus} degraus`, x.forma === "caracol" ? "pronta" : `${tpFmt(x.concreto, 2)} m³`, ["a" + x.i]))}
            {orc(`Escadas — ${(P.escadas || []).length}.`)}
          </div>))}
          {(T.coberta > 0 || T.terreno > 0) && dobra("tare", "Áreas", m2(T.coberta), (<div data-tp-tab="areas">
            {total("Área construída (coberta)", m2(T.coberta))}
            {T.terreno > 0 && linha("ter", "Terreno", `ocupação ${tpFmt(T.coberta / T.terreno * 100, 1)}%`, m2(T.terreno))}
            {orc(`Área construída ${m2(ar.areaConstruida || 0)}.`)}
          </div>))}
        </>);
      })()}
      {estResumo && estResumo.aco.length > 0 && dobra("estmat", "Estrutura: aço e concreto", `${tpFmt(estResumo.aco.reduce((t, a) => t + a.kg, 0), 0)} kg · ${tpFmt(estResumo.concreto, 1)} m³`, (
          <div>
            {[["CA-50", estResumo.aco.filter((a) => a.d > 5)], ["CA-60", estResumo.aco.filter((a) => a.d <= 5)]].filter(([, l]) => l.length).map(([t, l]) => (
              <div key={t} style={linhaQ}><span style={{ minWidth: 0 }}>Aço {t}<span style={{ display: "block", fontSize: 11.5, color: "#9ca3af" }}>{l.map((a) => "Ø" + esFmtBit(a.d)).join(" · ")}</span></span><span style={{ ...numQ, textAlign: "right" }}>{tpFmt(l.reduce((x, a) => x + a.kg, 0), 0)} kg<span style={{ display: "block", fontSize: 11.5, color: "#6b7280" }}>{l.reduce((x, a) => x + a.barras, 0)} barras</span></span></div>
            ))}
            <div style={linhaQ}><span>Concreto</span><span style={numQ}>{tpFmt(estResumo.concreto)} m³</span></div>
            <button onClick={() => { setResumoAberto(true); if (isMobile) setMenuAberto(false); }} style={{ ...btn, width: "100%", minHeight: 32, fontSize: 13, marginTop: 8, fontWeight: 600, color: TP_AZUL, borderColor: TP_AZUL }}>Abrir a tabela completa</button>
          </div>
      ))}
        </div>
      )}
      {editPav && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8, padding: 8, border: "1px solid #e5e7eb", borderRadius: 8, background: "#fff" }}>
          <div>
            <label htmlFor="tp-pav-nome" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>Nome</label>
            <input id="tp-pav-nome" key={"pn" + pavAtivo + pavAt.nome} defaultValue={pavAt.nome}
              onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== pavAt.nome) editarPav(pavAtivo, { nome: v }); }}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
              style={{ width: "100%", boxSizing: "border-box", padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13.5, fontFamily: "inherit" }} />
          </div>
          {pavsOrd[0].id === pavAtivo
            ? <TpCampo id="tp-pav-nivel" rotulo="Nível (m)" valor={pavAt.nivel} somenteLeitura onConfirmar={() => {}} />
            : <TpCampo id="tp-pav-nivel" rotulo="Nível (m)" valor={pavAt.nivel} onConfirmar={(v) => editarPav(pavAtivo, { nivel: r3(v) })} />}
          {pavsOrd[0].id !== pavAtivo && (confirmarPav === pavAtivo
            ? <div style={{ gridColumn: "1 / -1", display: "flex", gap: 6 }}>
                <button onClick={() => { excluirPav(pavAtivo); setConfirmarPav(null); }} style={{ ...btn, flex: 1, minHeight: 30, fontSize: 12.5, color: "#fff", background: "#b91c1c", borderColor: "#b91c1c" }}>Excluir {pavAt.nome} e o desenho dele</button>
                <button onClick={() => setConfirmarPav(null)} style={{ ...btn, minHeight: 30, fontSize: 12.5 }}>Cancelar</button>
              </div>
            : <button onClick={() => setConfirmarPav(pavAtivo)} style={{ ...btn, gridColumn: "1 / -1", minHeight: 30, fontSize: 12.5, color: "#b91c1c" }}>Excluir pavimento</button>)}
          <div style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="tp-vis3d" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>No 3D</label>
            <select id="tp-vis3d" value={vis3d} onChange={(e) => setVis3d(e.target.value)} style={{ width: "100%", padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13.5, fontFamily: "inherit", background: "#fff" }}>
              <option value="todos">Todos os pavimentos</option><option value="cob">Só a cobertura</option><option value="ate">Até o pavimento ativo (corta acima)</option><option value="so">Só o pavimento ativo</option>
            </select>
          </div>
          <button onClick={() => setEditPav(false)} style={{ ...btn, gridColumn: "1 / -1", minHeight: 28, fontSize: 12 }}>Fechar</button>
        </div>
      )}

      {(ferramenta === "parede" || ferramenta === "laje") && (
        <div style={{ display: "grid", gridTemplateColumns: ferramenta === "parede" ? "1fr 1fr" : "1fr", gap: 8, marginTop: 8 }}>
          {ferramenta === "parede" && <div><div style={lbl}>Espessura (cm)</div><input id="tp-esp" style={inp} inputMode="decimal" value={esp} onChange={(e) => setEsp(e.target.value)} /></div>}
          <div title="A laje nova entra no nível dessa altura, com 10 cm; o contrapiso, no nível 0 com 5 cm. Dá para mudar depois na laje selecionada."><div style={lbl}>{ferramenta === "parede" ? "Altura (m)" : "Laje no nível (m)"}</div><input id="tp-alt" style={inp} inputMode="decimal" value={alt} onChange={(e) => setAlt(e.target.value)} /></div>
        </div>
      )}
      {(inicio || poli.length > 0) && (
        <button style={{ ...btn, width: "100%", marginTop: 8, minHeight: 32, fontSize: 12.5, background: TP_AZUL, borderColor: TP_AZUL, color: "#fff" }} onClick={finalizar}>Finalizar traço <span style={{ opacity: 0.75 }}>(Enter)</span></button>
      )}
      {emLum && (ferramenta === "luz" || ferramenta === "distribuir" || ferramenta === "interruptor" || ferramenta === "selecionar") && (<>
        <div style={secao}>Luminotécnico</div>
        <div data-tp-lum-opcoes="1" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 6 }}>
          <button data-tp-lum-lancar="1" onClick={() => lancarLuminotecnico(false)} style={{ ...btn, minHeight: 32, fontSize: 12.5, background: TP_AZUL, borderColor: TP_AZUL, color: "#fff" }}>Lançar nos cômodos</button>
          <button data-tp-lum-refazer="1" onClick={() => lancarLuminotecnico(true)} style={{ ...btn, minHeight: 30, fontSize: 12.5 }}>Refazer (apaga e lança de novo)</button>
          <div style={{ fontSize: 11.5, color: "#4b5563", lineHeight: 1.4 }}>Pelas regras do escritório, usando a mobília: cálculo base (pontas com metade do espaçamento, no máximo 2,00 m), spots na área de circulação, ponto no centro do quarto e da mesa, spots na frente do guarda-roupa e sobre os criados, spot duplo da sala, banheiro pelo lavatório, vaso e box, fita no nicho, sob o armário aéreo e em todo cortineiro (toda parede com janela). No cômodo que já tem luz, só completa as fitas que faltam.</div>
          {ferramenta === "distribuir" && novaLuz !== "fita" && opcoesDistribuir}
          {(ferramenta === "luz" || ferramenta === "distribuir") && (
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 6 }}>
              {Object.entries(TP_TIPOS_LUZ).filter(([k]) => k !== "fita" || ferramenta === "distribuir").map(([k, t]) => (
                <button key={k} data-tp-luz-op={k} onClick={() => setNovaLuz(k)} style={{ ...btn, minHeight: 30, fontSize: 12, borderColor: novaLuz === k ? TP_AZUL : "#e5e7eb", background: novaLuz === k ? "#eef5ff" : "#fff", color: novaLuz === k ? TP_AZUL : "#111827" }}>{t.nome}</button>
              ))}
            </div>
          )}
        </div>
      </>)}
      {ferramenta === "peca" && (<>
        <div style={secao}>Nova peça</div>
        <div data-tp-pecas-lista="1" style={{ display: "grid", gap: 6 }}>
          {TP_PECA_GRUPOS.map(([g, gr]) => (
            <div key={g}>
              <div style={{ fontSize: 11, fontWeight: 600, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.3, marginBottom: 3 }}>{gr}</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                {TP_PECAS.filter((x) => x.grupo === g).map((x) => (
                  <button key={x.id} data-tp-peca-op={x.id} onClick={() => { setNovaPeca(x.id); setPreviaPeca(null); }}
                    style={{ ...btn, minHeight: 32, fontSize: 12.5, borderColor: novaPeca === x.id ? TP_AZUL : "#e5e7eb", background: novaPeca === x.id ? "#eef5ff" : "#fff", color: novaPeca === x.id ? TP_AZUL : "#111827" }}>{x.nome}</button>
                ))}
              </div>
            </div>
          ))}
          <div style={{ fontSize: 11.5, color: "#4b5563", lineHeight: 1.4 }}>Clique perto da parede: a peça encosta na face do lado do clique, de frente para o cômodo. Medidas de bancada e box mudam depois, na peça selecionada.</div>
          <button data-tp-sugerir-todos="1" onClick={() => sugerirPecas(ambientesComKit())} style={{ ...btn, minHeight: 32, fontSize: 12.5 }}>Sugerir peças nos cômodos</button>
          <div style={{ fontSize: 11.5, color: "#4b5563", lineHeight: 1.4 }}>Pelo nome do ambiente: banheiro (box no fundo, vaso, lavatório), cozinha (pia sob a janela, fogão, geladeira, armário aéreo), lavanderia, quarto (cama na parede sem porta nem janela, criados, guarda-roupa), sala (sofá e rack de frente), jantar (mesa no meio) e garagem (carros). Fora da porta e do giro dela; não repete o que já está lá.</div>
        </div>
      </>)}
      {ferramenta === "escada" && (<>
        <div style={secao}>Nova escada</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
          {TP_ESCADA_FORMAS.map((f) => (
            <button key={f.id} onClick={() => setNovaEscada({ ...novaEscada, forma: f.id })}
              style={{ ...btn, minHeight: 32, fontSize: 12.5, borderColor: novaEscada.forma === f.id ? TP_AZUL : "#e5e7eb", background: novaEscada.forma === f.id ? "#eef5ff" : "#fff", color: novaEscada.forma === f.id ? TP_AZUL : "#111827" }}>{f.rotulo}</button>
          ))}
          <TpCampo id="tp-ne-larg" rotulo="Largura (m)" valor={novaEscada.largura} onConfirmar={(v) => setNovaEscada({ ...novaEscada, largura: Math.max(0.6, v) })} />
          {novaEscada.forma !== "reta" && <button onClick={() => setNovaEscada({ ...novaEscada, giro: -(novaEscada.giro || 1) })} style={{ ...btn, minHeight: 32, fontSize: 12.5, alignSelf: "end" }}>{novaEscada.forma === "caracol" ? (novaEscada.giro >= 0 ? "Gira horário" : "Gira anti-horário") : (novaEscada.giro >= 0 ? "Vira à direita" : "Vira à esquerda")}</button>}
          <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: "#4b5563", lineHeight: 1.4 }}>Desnível {tpFmt(alturaEscada())} m (até o pavimento de cima). Degraus calculados pela fórmula de Blondel.</div>
        </div>
      </>)}

      {ferramenta === "esquadria" && (() => {
        const t = tpEsq(tipoEsq), dm = dimsEsq[tipoEsq] || t;
        const setDm = (patch) => setDimsEsq((d) => ({ ...d, [tipoEsq]: { ...(d[tipoEsq] || t), ...patch } }));
        return (
          <>
            <div style={secao}>Nova esquadria</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              {TP_ESQ.map((x) => (
                <button key={x.id} onClick={() => setTipoEsq(x.id)}
                  style={{ ...btn, padding: "6px 6px", fontSize: 12, minHeight: 32, borderColor: tipoEsq === x.id ? TP_AZUL : "#e5e7eb", background: tipoEsq === x.id ? "#eef5ff" : "#fff", color: tipoEsq === x.id ? TP_AZUL : "#111827", fontWeight: tipoEsq === x.id ? 600 : 500 }}>{x.curto}</button>
              ))}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
              <TpCampo id="tp-ne-larg" rotulo="Largura (m)" valor={dm.larg} onConfirmar={(v) => setDm({ larg: v })} />
              <TpCampo id="tp-ne-alt" rotulo="Altura (m)" valor={dm.alt} onConfirmar={(v) => setDm({ alt: v })} />
              {(t.cat === "J" || t.cat === "G") && <TpCampo id="tp-ne-peit" rotulo="Peitoril (m)" min={-0.0001} valor={dm.peit} onConfirmar={(v) => setDm({ peit: v })} />}
              {t.cat === "G" && (() => {
                const sel2 = { width: "100%", padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13.5, fontFamily: "inherit", background: "#fff" }, lb = { display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 };
                const modelo = dm.modelo || "barras";
                return (<>
                  <div style={{ minWidth: 0 }}><label htmlFor="tp-ne-pmod" style={lb}>Modelo</label>
                    <select id="tp-ne-pmod" value={modelo} onChange={(e) => setDm({ modelo: e.target.value })} style={sel2}>{TP_PORTAO_MODELOS.map((m) => <option key={m.id} value={m.id}>{m.id === "barras" ? "Barras" : "Fechado"}</option>)}</select></div>
                  <div style={{ minWidth: 0 }}><label htmlFor="tp-ne-pmat" style={lb}>Material</label>
                    <select id="tp-ne-pmat" value={dm.mat || "aco"} onChange={(e) => setDm({ mat: e.target.value })} style={sel2}>{TP_PORTAO_MATERIAIS.map((m) => <option key={m.id} value={m.id}>{m.rotulo}</option>)}</select></div>
                  {TP_FOLHAS_OPC[t.id] && <div style={{ minWidth: 0 }}><label htmlFor="tp-ne-pfol" style={lb}>Folhas</label>
                    <select id="tp-ne-pfol" value={String(dm.folhas || t.folhas)} onChange={(e) => setDm({ folhas: +e.target.value })} style={sel2}>{TP_FOLHAS_OPC[t.id].map((n) => <option key={n} value={n}>{n} folha{n > 1 ? "s" : ""}</option>)}</select></div>}
                  {modelo === "barras" && <TpCampo id="tp-ne-pperf" rotulo="Perfil da barra (mm)" casas={0} valor={dm.perfil || TP_PORTAO_PERFIL} onConfirmar={(v) => setDm({ perfil: Math.max(10, Math.min(80, v)) })} />}
                  {modelo === "barras" && <TpCampo id="tp-ne-pvao" rotulo="Vão entre barras (cm)" casas={1} valor={dm.vaoBarras || TP_PORTAO_VAO} onConfirmar={(v) => setDm({ vaoBarras: Math.max(2, Math.min(40, v)) })} />}
                  {t.id !== "grade_fixa" && <label data-tp-ne-motor="1" style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#111827", cursor: "pointer" }}>
                    <input type="checkbox" checked={!!dm.motor} onChange={(e) => setDm({ motor: e.target.checked })} /> Automatizado (com motor)
                  </label>}
                </>);
              })()}
              {tpGiro(t.id) && (
                <div style={{ minWidth: 0 }}>
                  <label htmlFor="tp-ne-mat" style={{ display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }}>Material</label>
                  <select id="tp-ne-mat" value={dm.mat || "madeira"} onChange={(e) => setDm({ mat: e.target.value })} style={{ width: "100%", padding: "7px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 13.5, fontFamily: "inherit", background: "#fff" }}>
                    <option value="madeira">Madeira</option><option value="aluminio">Alumínio</option>
                  </select>
                </div>
              )}
            </div>
            <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 6, lineHeight: 1.4 }}>Passe na parede e clique. Gruda no meio da parede e a 10 cm do canto; digite a distância até a parede + Enter para medida exata.</div>
          </>
        );
      })()}

      {propriedades}

      {maisAberto && (<>
      <div style={{ marginTop: 2 }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: "#111827", lineHeight: 1.25, wordBreak: "break-word" }}>{projeto.nome}</div>
        <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>{nomeCliente || "Sem cliente"}</div>
      </div>
      <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid #eef0f3", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8 }}>
        <button style={linkLat} data-tp-arquivos-ifc="1" onClick={() => { setIfcAberto(true); setMaisAberto(false); }}>Arquivos IFC</button>
        <button style={linkLat} onClick={() => setVerAtalhos(true)}>Atalhos (?)</button>
        <button style={linkLat} title="Copia o desenho deste projeto (paredes, áreas, ambientes) para colar na conversa de suporte e reproduzir um problema"
          onClick={() => {
            const txt = JSON.stringify({ v: 1, nome: projeto.nome, paredes, areas });
            const ok = () => avisar("Dados do projeto copiados. Cole na conversa de suporte.");
            try { navigator.clipboard.writeText(txt).then(ok, () => { window.prompt("Copie o texto abaixo:", txt); }); } catch (err) { window.prompt("Copie o texto abaixo:", txt); }
          }}>Copiar dados (suporte)</button>
        <button style={{ ...linkLat, color: "#b91c1c" }} onClick={() => setConfirmarLimpar(true)}>Limpar desenho</button>
      </div>
      {confirmarLimpar && (
        <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 8, padding: 10, fontSize: 12.5, color: "#7f1d1d", marginTop: 8 }}>
          Apagar todas as paredes, contrapisos e lajes deste pavimento?
          <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
            <button style={{ ...btn, minHeight: 30, padding: "4px 10px", fontSize: 12.5 }} onClick={() => setConfirmarLimpar(false)}>Cancelar</button>
            <button style={{ ...btnPerigo, minHeight: 30, padding: "4px 10px", fontSize: 12.5 }} onClick={() => { mudar([], []); setInicio(null); setPoli([]); setConfirmarLimpar(false); }}>Apagar</button>
          </div>
        </div>
      )}
      </>)}
      </div>
      )}
    </aside>
  );

  const barraFerramentas = (
    <div style={{ position: "absolute", left: 12, top: 32, right: 56, display: "flex", flexWrap: "wrap", gap: 4, zIndex: 1, pointerEvents: "none" }}>
      <div ref={barraRef} style={{ display: "flex", flexWrap: "wrap", gap: 2, background: "rgba(255,255,255,0.94)", borderRadius: 10, padding: 3, border: "1px solid #e5e7eb", pointerEvents: "auto" }}>
        {/* no celular a barra fica numa linha só: as mais usadas + a ativa; "Mais" abre o resto */}
        {(isMobile && !barraAberta ? FERRAMENTAS.filter((f) => (emLum ? ["selecionar", "luz", "distribuir"] : ["selecionar", "parede", "esquadria"]).includes(f.id) || f.id === ferramenta) : FERRAMENTAS.filter(ferrNaSubfase)).map((f) => (
          <button key={f.id} title={f.dica} onClick={() => { trocarFerramenta(f.id); setBarraAberta(false); }}
            style={{ border: "none", borderRadius: 7, padding: isMobile ? "6px 7px" : "6px 10px", fontSize: isMobile ? 12 : 12.5, cursor: "pointer", fontFamily: "inherit", background: ferramenta === f.id ? TP_AZUL : "transparent", color: ferramenta === f.id ? "#fff" : "#374151", fontWeight: 600 }}>
            {isMobile && !barraAberta && f.id === "esquadria" ? "Porta" : f.rotulo}
          </button>
        ))}
        {isMobile && (
          <button onClick={() => setBarraAberta((x) => !x)} aria-expanded={barraAberta}
            style={{ border: "none", borderRadius: 7, padding: "6px 8px", fontSize: 12, cursor: "pointer", fontFamily: "inherit", background: barraAberta ? "#e5e7eb" : "transparent", color: "#374151", fontWeight: 600 }}>
            {barraAberta ? "Menos ▴" : "Mais ▾"}
          </button>
        )}
      </div>
      {(ferramenta === "parede" || tpEhPoli(ferramenta)) && (
        <div style={{ display: "flex", gap: 2, background: "rgba(255,255,255,0.94)", borderRadius: 10, padding: 3, border: "1px solid #e5e7eb", pointerEvents: "auto" }}>
          {TP_MODOS_TRACO.map((m) => (
            <button key={m.id} title={m.dica} onClick={() => { setModoTraco(m.id); setAncora(null); setDigitado(""); if (m.id === "retangulo") { setInicio(null); } }}
              style={{ border: "none", borderRadius: 7, padding: isMobile ? "6px 7px" : "6px 10px", fontSize: isMobile ? 12 : 12.5, cursor: "pointer", fontFamily: "inherit", background: modoTraco === m.id ? "#111827" : "transparent", color: modoTraco === m.id ? "#fff" : "#374151", fontWeight: 600, display: "flex", alignItems: "center", gap: 5 }}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                {m.id === "linha" && <path d="M2 12 L6 4 L12 7" />}
                {m.id === "retangulo" && <rect x="2" y="3" width="10" height="8" />}
                {m.id === "arco" && <path d="M2 11 Q7 1 12 11" />}
              </svg>
              {m.rotulo}
            </button>
          ))}
        </div>
      )}
      {ferramenta === "esquadria" && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 2, background: "rgba(255,255,255,0.94)", borderRadius: 10, padding: 3, border: "1px solid #e5e7eb", pointerEvents: "auto" }}>
          {TP_ESQ.map((x) => (
            <button key={x.id} title={x.rotulo} onClick={() => setTipoEsq(x.id)}
              style={{ border: "none", borderRadius: 7, padding: isMobile ? "6px 7px" : "6px 10px", fontSize: isMobile ? 12 : 12.5, cursor: "pointer", fontFamily: "inherit", background: tipoEsq === x.id ? "#111827" : "transparent", color: tipoEsq === x.id ? "#fff" : "#374151", fontWeight: 600 }}>
              {x.curto}
            </button>
          ))}
        </div>
      )}
      {poli.length >= 3 && (
        <button onClick={finalizarPoli} style={{ ...btn, minHeight: 32, padding: "4px 10px", fontSize: 12.5, background: TP_AZUL, borderColor: TP_AZUL, color: "#fff", pointerEvents: "auto" }}>Fechar {ferramenta === "laje" ? "laje" : ferramenta === "telhado" ? "telhado" : ferramenta === "terreno" ? "terreno" : "contrapiso"}</button>
      )}
    </div>
  );

  return (
    <div onContextMenu={(e) => { const tg = (e.target && e.target.tagName) || ""; if (tg !== "INPUT" && tg !== "TEXTAREA") e.preventDefault(); }}
      style={{ position: "fixed", inset: 0, zIndex: 2000, display: "flex", background: "#e5e7eb", fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" }}>
      {menu}
      {arrasteMais && (
        <div aria-hidden="true" style={{ position: "fixed", left: arrasteMais.x, top: arrasteMais.y, width: 32, height: 32, borderRadius: "50%", border: `1px solid ${TP_AZUL}`, background: "#eef5ff", zIndex: 5000, pointerEvents: "none", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 4px 14px rgba(0,0,0,0.18)" }}>
          {arrasteMais.tipo === "pav"
            ? <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke={TP_AZUL} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round"><path d="M8 2 14 5 8 8 2 5z" /><path d="M2 8.25 8 11.25l6-3" /><path d="M2 11.25 8 14.25l6-3" /></svg>
            : <svg width="14" height="14" viewBox="0 0 20 20"><path d="M10 3v14M3 10h14" stroke={TP_AZUL} strokeWidth="2" strokeLinecap="round" /></svg>}
        </div>
      )}
      {isMobile && menuAberto && <div onClick={() => setMenuAberto(false)} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.3)", zIndex: 2 }} />}
      <main style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", position: "relative" }}>
        {isMobile && <div style={{ display: "flex", alignItems: "center", gap: 10, background: "#fff", borderBottom: "1px solid #e5e7eb",
          paddingTop: isMobile ? "max(8px, env(safe-area-inset-top, 0px))" : 8, paddingBottom: 8, paddingLeft: isMobile ? "max(12px, env(safe-area-inset-left, 0px))" : 14, paddingRight: "max(12px, env(safe-area-inset-right, 0px))" }}>
          {isMobile && <button aria-label="Abrir menu do projeto" onClick={() => setMenuAberto(true)} style={{ ...ctrl, fontSize: 18 }}>☰</button>}
          <div style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: "#6b7280", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: isMobile ? "nowrap" : "normal" }}>
            <strong style={{ color: "#111827", marginRight: 6 }}>{projeto.nome}</strong>
          </div>
          {grupoVistas}
        </div>}
        <div ref={telaArea} style={{ flex: 1, minHeight: 0, position: "relative", isolation: "isolate", background: "#e5e7eb", overflow: "hidden",
          marginBottom: "env(safe-area-inset-bottom, 0px)", marginRight: "env(safe-area-inset-right, 0px)" }}>
          {!isMobile && <div style={{ position: "absolute", top: 10, right: 10, zIndex: 5 }}>{grupoVistas}</div>}
          {seloFase}
          {emLum && (
            <div data-tp-selo-lum="1" style={{ position: "absolute", top: ehReforma ? 52 : 10, width: "max-content", maxWidth: "calc(100% - 16px)", boxSizing: "border-box", left: "50%", transform: "translateX(-50%)", zIndex: 5, display: "flex", flexWrap: isMobile ? "wrap" : "nowrap", justifyContent: "center", alignItems: "center", gap: 6, padding: "4px 6px 4px 10px", background: "rgba(238,245,255,0.95)", border: "1px solid #bfdbfe", borderRadius: 12, fontSize: 12.5, fontWeight: 600, color: "#111827", whiteSpace: "nowrap" }}>
              {isMobile ? "Luminotécnico" : "Executivo · Luminotécnico"}
              {[["cotas", "Cotas", () => setCotasLuz((x) => !x), cotasLuz], ["quant", "Quantitativo", () => setQuantLuz(true)], ["sair", isMobile ? "Arquitetura" : "Voltar à arquitetura", () => trocarSubfase("arquitetura")]].map(([id, rot, acao, lig]) => (
                <button key={id} {...(id === "sair" ? { "data-tp-sair-lum": "1" } : { ["data-tp-lum-" + id]: "1" })} aria-pressed={id === "cotas" ? lig : undefined} title={id === "cotas" ? "Mostrar ou esconder as cotas dos pontos" : id === "sair" ? "Voltar à arquitetura" : "Pontos de luz por tipo e por cômodo"} onClick={acao}
                  style={{ border: `1px solid ${lig ? TP_AZUL : "#bfdbfe"}`, background: lig ? TP_AZUL : "#fff", color: lig ? "#fff" : TP_AZUL, borderRadius: 8, padding: isMobile ? "5px 8px" : "2px 8px", fontSize: 12, fontFamily: "inherit", cursor: "pointer" }}>{rot}</button>
              ))}
            </div>
          )}
          {ferrSolta && (
            <div style={{ position: "absolute", zIndex: 6, left: `min(${ferrSolta.x * 100}%, calc(100% - 236px))`, top: `min(${ferrSolta.y * 100}%, calc(100% - 50px))`, width: (ferramenta === "parede" || tpEhPoli(ferramenta)) ? 226 : (ferrAbertoC || ferramenta !== "selecionar") ? 154 : "auto", padding: 6, boxSizing: "border-box",
              background: "rgba(255,255,255,0.6)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)", border: "1px solid rgba(229,231,235,0.8)", borderRadius: 12, maxHeight: "calc(100% - 20px)", overflowY: "auto" }}>
              {botaoMais(true)}
              {listaFerr(true)}
            </div>
          )}
          {pavSolta && (
            <div style={{ position: "absolute", zIndex: 6, left: `min(${pavSolta.x * 100}%, calc(100% - 196px))`, top: `min(${pavSolta.y * 100}%, calc(100% - 50px))`, width: pavAbertoC ? 186 : "auto", padding: 6, boxSizing: "border-box",
              background: "rgba(255,255,255,0.6)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)", border: "1px solid rgba(229,231,235,0.8)", borderRadius: 12, maxHeight: "calc(100% - 20px)", overflowY: "auto" }}>
              {botaoPav(true)}
              {pavAbertoC && listaPav(true)}
            </div>
          )}
          {dividido && docaEf !== "livre" && (
            <div onPointerDown={arrastoTela("divisoria")} title="Arraste para mudar o tamanho"
              style={{ position: "absolute", zIndex: 5, touchAction: "none", background: "transparent", ...(docaEf === "direita"
                ? { top: 0, bottom: 0, width: 10, left: `calc(${(1 - fracao) * 100}% - 8px)`, cursor: "col-resize" }
                : { left: 0, right: 0, height: 10, top: `calc(${(1 - fracao) * 100}% - 8px)`, cursor: "row-resize" }) }}>
              <div style={{ position: "absolute", ...(docaEf === "direita" ? { left: 3, top: "50%", width: 4, height: 40, marginTop: -20 } : { top: 3, left: "50%", height: 4, width: 40, marginLeft: -20 }), borderRadius: 2, background: "#9ca3af" }} />
            </div>
          )}
          <div ref={planBox} style={{ ...estiloVista("planta"), display: mostraPlanta ? "block" : "none" }}>
            {vistaSegunda === "planta" && barraSegunda}{vistaSegunda === "planta" && alcasJanela}
            {!isMobile && painelOculto && (
              <button onClick={() => setPainelOculto(false)} aria-label="Mostrar o painel" title="Mostrar o painel"
                style={{ position: "absolute", top: 10, left: 10, zIndex: 2, ...ctrl, fontSize: 18 }}>☰</button>
            )}
            {norte != null && (
              <div data-tp-norte="1" title={`Norte a ${norte}° (sentido horário a partir do topo)`} style={{ position: "absolute", right: 12, bottom: 12, zIndex: 2, width: 46, height: 46, borderRadius: "50%", background: "rgba(255,255,255,0.92)", border: "1px solid #d1d5db", pointerEvents: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width="38" height="38" viewBox="-15 -15 30 30" style={{ transform: `rotate(${norte}deg)` }} aria-hidden="true">
                  <text x="0" y="-5.5" textAnchor="middle" fontSize="9" fontWeight="800" fill="#111827">N</text>
                  <path d="M0 -4 L5 12 L0 9 L-5 12 Z" fill="#111827" />
                </svg>
              </div>
            )}
            <canvas ref={planRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", touchAction: "none", cursor: ferramenta === "mover" ? "grab" : ferramenta === "selecionar" ? "default" : "crosshair" }}
              onContextMenu={(e) => e.preventDefault()} onDoubleClick={(e) => { if (poli.length >= 3) finalizarPoli(); else if (ferramenta === "selecionar" && !inicio && !elementoNoPonto(devPx(e))) ajustar(); }}
              onPointerCancel={planUpT}
              onPointerDown={planDownT} onPointerMove={(e) => { if (planMoveT(e)) return; planMove(e);
                // pré-seleção (mouse): o que o clique vai pegar; a dica acompanha o cursor
                if (!gesto.current && ferramenta === "selecionar" && e.pointerType === "mouse") {
                  const l = elementosNoPonto(devPx(e));
                  setPreSel((ps) => (!l.length ? null : ps && ps.lista.join("|") === l.join("|") ? ps : { lista: l, idx: 0 }));
                  { const r = e.currentTarget.getBoundingClientRect(); preXY.current = { x: e.clientX - r.left + 14, y: e.clientY - r.top + 18 }; }
                  const el = dicaPreRef.current; if (el) { el.style.left = preXY.current.x + "px"; el.style.top = preXY.current.y + "px"; }
                } else if (preSelRef.current && gesto.current) setPreSel(null);
                if (!gesto.current && ferramenta === "selecionar") { const dd = devPx(e), eq = iconeEq.current; e.currentTarget.style.cursor = (eq && Math.abs(dd.x - eq.x) <= eq.r && Math.abs(dd.y - eq.y) <= eq.r) || cotasClic.current.some((q) => Math.abs(dd.x - q.x) <= q.r && Math.abs(dd.y - q.y) <= q.r * 0.6) ? "pointer" : (alcasEsq.current.some((q) => Math.abs(dd.x - q.x) <= 9 * (window.devicePixelRatio || 1) && Math.abs(dd.y - q.y) <= 9 * (window.devicePixelRatio || 1)) || alcaNoPonto(dd) || rotulosClic.current.some((q) => dd.x >= q.x0 && dd.x <= q.x1 && dd.y >= q.y0 && dd.y <= q.y1)) ? "move" : "default"; } }} onPointerUp={planUpT} onPointerLeave={() => { setPreSel(null); if (!inicio && !poli.length && !gesto.current) setHover(null); else if (!gesto.current && hover && hover.guias) setHover({ x: hover.x, y: hover.y }); if (!gesto.current) setPreviaEsq(null); }} />
            {preSel && ferramenta === "selecionar" && !gesto.current && (
              <div ref={dicaPreRef} data-tp-presel="1" style={{ position: "absolute", left: preXY.current.x, top: preXY.current.y, zIndex: 3, pointerEvents: "none", background: "rgba(17,24,39,0.92)", color: "#fff", fontSize: 12, lineHeight: 1.35, borderRadius: 6, padding: "4px 8px", whiteSpace: "nowrap", boxShadow: "0 2px 6px rgba(0,0,0,0.18)" }}>
                {descricaoDaChave(preSel.lista[preSel.idx])}
                {preSel.lista.length > 1 && <span style={{ opacity: 0.75 }}> · Tab: próximo ({preSel.idx + 1} de {preSel.lista.length})</span>}
              </div>
            )}
            {editNome && (
              <input ref={(el) => { if (el && document.activeElement !== el) { el.focus({ preventScroll: true }); el.select(); } }} aria-label="Nome do ambiente" value={editNome.txt}
                onChange={(e) => setEditNome({ ...editNome, txt: e.target.value })}
                onKeyDown={(e) => { if (e.key === "Enter") aplicarNome(editNome); if (e.key === "Escape") setEditNome(null); e.stopPropagation(); }}
                onBlur={(e) => { if (Date.now() - editNome.t < 300) { const el = e.currentTarget; setTimeout(() => el.focus({ preventScroll: true }), 0); return; } aplicarNome(editNome); }}
                style={{ position: "absolute", left: editNome.x, top: editNome.y, transform: "translate(-50%, -50%)", zIndex: 3, width: 130, padding: "3px 6px", border: "2px solid " + TP_AZUL, outline: "none", borderRadius: 6, fontSize: 13, fontWeight: 600, textAlign: "center", color: TP_AZUL, fontFamily: "inherit", boxShadow: "0 2px 8px rgba(0,0,0,0.15)" }} />
            )}
            {editCota && (
              <input ref={(el) => { if (el && document.activeElement !== el) { el.focus({ preventScroll: true }); el.select(); } }} inputMode="decimal" aria-label={editCota.parede ? (editCota.parede.tipo === "comp" || editCota.parede.tipo === "lig" ? "Comprimento da parede (m)" : "Distância até a parede (m)") : "Distância até a parede (m)"} value={editCota.txt}
                onChange={(e) => setEditCota({ ...editCota, txt: e.target.value })}
                onKeyDown={(e) => { if (e.key === "Enter") aplicarCota(editCota); if (e.key === "Escape") setEditCota(null); e.stopPropagation(); }}
                onBlur={(e) => { if (Date.now() - editCota.t < 300) { const el = e.currentTarget; setTimeout(() => el.focus({ preventScroll: true }), 0); return; } setEditCota(null); }}
                style={{ position: "absolute", left: editCota.x, top: editCota.y, transform: "translate(-50%, -50%)", zIndex: 3, width: 72, padding: "3px 6px", border: "2px solid #0284c7", outline: "none", borderRadius: 6, fontSize: 13, fontWeight: 600, textAlign: "center", color: "#0284c7", fontVariantNumeric: "tabular-nums", fontFamily: "inherit", boxShadow: "0 2px 8px rgba(0,0,0,0.15)" }} />
            )}
            {aviso && (
              <div role="status" style={{ position: "absolute", left: "50%", bottom: isMobile && emLum && ferramenta === "distribuir" ? 150 : 64, ...(isMobile ? { width: "max-content" } : {}), transform: "translateX(-50%)", zIndex: 2, maxWidth: "min(460px, 90%)", background: "#111827", color: "#fff", borderRadius: 8, padding: "8px 12px", fontSize: 13, lineHeight: 1.4, boxShadow: "0 4px 12px rgba(0,0,0,0.2)" }}>{aviso}</div>
            )}
            {digitado && (
              <div style={{ position: "absolute", left: "50%", top: 74, transform: "translateX(-50%)", zIndex: 1, background: "#111827", color: "#fff", borderRadius: 8, padding: "6px 12px", fontSize: 14, fontWeight: 600, fontVariantNumeric: "tabular-nums", boxShadow: "0 4px 12px rgba(0,0,0,0.2)" }}>
                {ferramenta === "esquadria" ? "Até a parede: " : modoTraco === "retangulo" && ancora && ancora.ret ? (ancora.d1 ? "2ª medida: " : "1ª medida: ") : ""}{digitado} m <span style={{ fontWeight: 400, opacity: 0.7, fontSize: 12, marginLeft: 6 }}>Enter</span>
              </div>
            )}
          </div>
          <div ref={v3dBox} style={{ ...estiloVista("3d"), display: mostra3d ? "block" : "none" }}>
            {vistaSegunda === "3d" && barraSegunda}{vistaSegunda === "3d" && alcasJanela}
            <canvas ref={v3dRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", touchAction: "none" }}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={v3dDown} onPointerMove={v3dMove} onPointerUp={v3dUp} />
            <div style={{ position: "absolute", right: 8, bottom: sel.length && (isMobile || vistaPrinc === "3d" || docaEf === "baixo") ? 62 : 8, zIndex: 2, ...barraVidro, flexWrap: "wrap", justifyContent: "flex-end", maxWidth: "calc(100% - 16px)" }}>
              <button data-tp-qtd-botao="1" onClick={() => setModoQtd((x) => !x)} aria-pressed={modoQtd} title="Quantitativo da obra: cada peça na cor da etapa do orçamento; o que não entra fica apagado"
                style={{ height: 28, padding: "0 10px", border: "none", borderRadius: 7, background: modoQtd ? "#111827" : "transparent", color: modoQtd ? "#fff" : "#4b5563", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>Quantitativo</button>
              {VISTAS_3D.map((v) => (
                <button key={v.id} onClick={() => irVista3d(v)} title={v.id === "persp" ? "Perspectiva" : `Vista ${v.rot.replace(".", "")}`.replace("Esq", "esquerda").replace("Dir", "direita")}
                  style={{ height: 28, padding: "0 8px", border: "none", borderRadius: 7, background: "transparent", color: "#4b5563", fontSize: 12, fontWeight: 500, cursor: "pointer", fontFamily: "inherit" }}>{v.rot}</button>
              ))}
            </div>
            {modoQtd && legendaQtd}
            {erro3d && <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#6b7280", fontSize: 13, padding: 16, textAlign: "center" }}>{erro3d} Verifique a conexão e abra o projeto de novo.</div>}
          </div>
          <div ref={corteBox} style={{ ...estiloVista("corte"), display: mostraCorte ? "block" : "none" }}>
            {vistaSegunda === "corte" && barraSegunda}{vistaSegunda === "corte" && alcasJanela}
            {cortes.length > 0 && (
              <div style={{ position: "absolute", top: isMobile && vistaSegunda === "corte" ? 50 : 6, left: "50%", transform: "translateX(-50%)", zIndex: 1, display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "center", maxWidth: isMobile ? "94%" : "60%" }}>
                {cortes.map((c, i) => (
                  <button key={c.id} onClick={() => { setVerCorte(c.id); setSel(["x" + i]); }}
                    style={{ ...btn, minHeight: 28, padding: "2px 10px", fontSize: 12, fontWeight: 700, background: (verCorte || cortes[0].id) === c.id ? "#111827" : "#fff", color: (verCorte || cortes[0].id) === c.id ? "#fff" : "#111827", borderRadius: 999 }}>{tpNomeCorte(c)}</button>
                ))}
                <button onClick={() => { setCotaCSel(null); setCotaC((cc) => (cc ? null : { ctId: verCorte || cortes[0].id, pts: [], hover: null })); }} aria-pressed={!!cotaC} title="Cota no corte: clique o 1º ponto, o 2º e onde fica a linha (Esc sai)"
                  style={{ ...btn, minHeight: 28, padding: "2px 10px", fontSize: 12, fontWeight: 600, borderRadius: 999, marginLeft: 6, background: cotaC ? "#eef5ff" : "#fff", color: cotaC ? TP_AZUL : "#4b5563", borderColor: cotaC ? TP_AZUL : "#d1d5db" }}>
                  {cotaC ? "✓ Cota" : "Cota"}
                </button>
                {cotaCSel != null && (
                  <button onClick={() => { const ci = cortes.findIndex((cc) => cc.id === (verCorte || cortes[0].id)); if (ci < 0) return; registrar(); setCortes((cs) => cs.map((cc, i) => (i === ci ? { ...cc, cotas: (cc.cotas || []).filter((_, j) => j !== cotaCSel) } : cc))); setCotaCSel(null); }}
                    style={{ ...btn, minHeight: 28, padding: "2px 10px", fontSize: 12, fontWeight: 600, borderRadius: 999, color: "#b91c1c", borderColor: "#fca5a5" }}>Excluir cota</button>
                )}
                {estrutura.ativa && (
                  <button onClick={() => setEstrutura((x) => ({ ...x, noCorte: !x.noCorte }))} aria-pressed={!!estrutura.noCorte} title="Mostrar a estrutura (pilares, vigas e fundação) no corte"
                    style={{ ...btn, minHeight: 28, padding: "2px 10px", fontSize: 12, fontWeight: 600, borderRadius: 999, marginLeft: 6, background: estrutura.noCorte ? "#eef5ff" : "#fff", color: estrutura.noCorte ? TP_AZUL : "#4b5563", borderColor: estrutura.noCorte ? TP_AZUL : "#d1d5db" }}>
                    {estrutura.noCorte ? "✓ Estrutura" : "Estrutura"}
                  </button>
                )}
              </div>
            )}
            <canvas ref={corteRef} onClick={cliqueCorte} onPointerDown={descerCorte} onPointerMove={moverCorte} onPointerUp={soltarCorte} onPointerCancel={soltarCorte} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", cursor: cotaC ? "crosshair" : "pointer", touchAction: "none" }} />
            {corteVista.current.ct === (verCorte || (cortes[0] && cortes[0].id)) && (corteVista.current.z !== 1 || corteVista.current.dx || corteVista.current.dy) && (
              <button onClick={ajustarCorte} title="Voltar o corte inteiro na tela" style={{ ...btn, position: "absolute", right: 10, bottom: 10, zIndex: 1, minHeight: 30, padding: "2px 12px", fontSize: 12.5, fontWeight: 600 }}>Ajustar à tela</button>
            )}
            {cotaC && (
              <div style={{ position: "absolute", left: "50%", bottom: 12, transform: "translateX(-50%)", background: "rgba(17,24,39,0.85)", color: "#fff", fontSize: 12, padding: "5px 10px", borderRadius: 999, pointerEvents: "none", whiteSpace: "nowrap" }}>
                {cotaC.pts.length === 0 ? "Cota: clique o 1º ponto" : cotaC.pts.length === 1 ? "Clique o 2º ponto" : "Clique onde fica a linha da cota"}
              </div>
            )}
            {!cortes.length && (
              <div style={{ position: "absolute", left: "50%", bottom: 16, transform: "translateX(-50%)" }}>
                <button style={{ ...btn, minHeight: 32, padding: "4px 12px", fontSize: 13, fontWeight: 600 }} onClick={() => trocarFerramenta("corte")}>Desenhar linha de corte</button>
              </div>
            )}
          </div>
        </div>
        {isMobile && emLum && (ferramenta === "luz" || ferramenta === "interruptor") && (
          <div data-tp-lum-barra="1" style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", bottom: "calc(14px + env(safe-area-inset-bottom, 0px))", display: "flex", gap: 6, alignItems: "center", zIndex: 2, background: "#fff", border: "1px solid #e5e7eb", borderRadius: 10, padding: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.12)", maxWidth: "calc(100% - 24px)" }}>
            <button style={{ ...btn, minHeight: 32, padding: "4px 10px", fontSize: 13, whiteSpace: "nowrap" }} onClick={() => lancarLuminotecnico(false)}>Lançar</button>
            <button style={{ ...btn, minHeight: 32, padding: "4px 10px", fontSize: 13, whiteSpace: "nowrap" }} onClick={() => lancarLuminotecnico(true)}>Refazer</button>
            <button style={{ ...btn, minHeight: 32, padding: "4px 10px", fontSize: 13, whiteSpace: "nowrap" }} onClick={() => trocarFerramenta("selecionar")}>Pronto</button>
          </div>
        )}
        {isMobile && emLum && ferramenta === "distribuir" && (
          <div data-tp-dist-barra="1" style={{ position: "absolute", left: 12, right: 12, bottom: "calc(14px + env(safe-area-inset-bottom, 0px))", display: "grid", gap: 6, zIndex: 2, background: "#fff", border: "1px solid #e5e7eb", borderRadius: 10, padding: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.12)" }}>
            <div style={{ display: "flex", gap: 6 }}>
              <select aria-label="Tipo de ponto" value={novaLuz} onChange={(ev) => { setNovaLuz(ev.target.value); setInicio(null); }}
                style={{ flex: 1, minWidth: 0, minHeight: 32, padding: "4px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontFamily: "inherit", background: "#fff" }}>
                {Object.entries(TP_TIPOS_LUZ).map(([k, t]) => <option key={k} value={k}>{t.nome}</option>)}
              </select>
              <button style={{ ...btn, minHeight: 32, padding: "4px 10px", fontSize: 13, whiteSpace: "nowrap" }} onClick={() => trocarFerramenta("selecionar")}>Pronto</button>
            </div>
            {novaLuz !== "fita" && opcoesDistribuir}
            <div style={{ fontSize: 12.5, color: "#4b5563", padding: "0 4px" }}>{(() => { const ar = distLuz.modo === "area" && novaLuz !== "fita"; return inicio ? (ar ? "Agora toque o canto oposto." : "Agora toque o fim do trecho.") : (ar ? "Toque um canto da área." : "Toque o começo do trecho."); })()}</div>
          </div>
        )}
        {isMobile && ferramenta === "peca" && (
          <div data-tp-peca-barra="1" style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", bottom: "calc(14px + env(safe-area-inset-bottom, 0px))", display: "flex", gap: 6, alignItems: "center", zIndex: 2, background: "#fff", border: "1px solid #e5e7eb", borderRadius: 10, padding: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.12)", maxWidth: "calc(100% - 24px)" }}>
            <select aria-label="Peça a colocar" value={novaPeca} onChange={(ev) => { setNovaPeca(ev.target.value); setPreviaPeca(null); }}
              style={{ minWidth: 0, padding: "6px 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontFamily: "inherit", background: "#fff" }}>
              {TP_PECA_GRUPOS.map(([g, gr]) => <optgroup key={g} label={gr}>{TP_PECAS.filter((x) => x.grupo === g).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</optgroup>)}
            </select>
            <button style={{ ...btn, minHeight: 32, padding: "4px 10px", fontSize: 13, whiteSpace: "nowrap" }} onClick={() => sugerirPecas(ambientesComKit())}>Sugerir</button>
            <button style={{ ...btn, minHeight: 32, padding: "4px 10px", fontSize: 13, whiteSpace: "nowrap" }} onClick={() => trocarFerramenta("selecionar")}>Pronto</button>
          </div>
        )}
        {(sel.length > 0 || Object.keys(selOutros).length > 0) && (
          <div style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", bottom: "calc(14px + env(safe-area-inset-bottom, 0px))", display: "flex", gap: 6, zIndex: 2, background: "#fff", border: "1px solid #e5e7eb", borderRadius: 10, padding: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.12)", alignItems: "center", whiteSpace: "nowrap" }}>
            {(() => {
              const outrosIds = Object.keys(selOutros).filter((id) => dadosPav[id]);
              let n = sel.length, m2 = sel.reduce((t, k) => t + areaDaChaveEm(k, paredes, areas, geoTelhado), 0);
              for (const id of outrosIds) { const d = dadosPav[id]; n += selOutros[id].length; m2 += selOutros[id].reduce((t, k) => t + areaDaChaveEm(k, d.paredes || [], d.areas || [], (a) => tpTelhadoGeo(a)), 0); }
              return (
                <span style={{ fontSize: 12.5, color: "#374151", padding: isMobile ? "0 2px" : "0 6px", whiteSpace: "nowrap" }}>
                  <b style={{ fontWeight: 600 }}>{n} selecionado{n === 1 ? "" : "s"}</b>
                  {outrosIds.length > 0 && !isMobile && <span style={{ color: "#6b7280" }}> · {outrosIds.length + (sel.length ? 1 : 0)} pav.</span>}
                  {m2 > 0 && <span style={{ fontVariantNumeric: "tabular-nums" }}> · {tpFmt(m2)} m²</span>}
                </span>
              );
            })()}
            {isMobile && <button onClick={() => setMenuAberto(true)} style={{ ...btn, minHeight: 30, padding: "4px 10px", fontSize: 12.5 }}>Editar</button>}
            <button onClick={excluirSelecao} style={{ ...btnPerigo, minHeight: 30, padding: "4px 10px", fontSize: 12.5 }}>Excluir</button>
            <button onClick={() => { setSel([]); setSelOutros({}); }} aria-label="Limpar seleção" style={{ ...btn, minHeight: 30, padding: "4px 10px", fontSize: 12.5 }}>✕</button>
          </div>
        )}
      </main>

      {resumoAberto && estResumo && (() => {
        const R = estResumo, kgTot = R.aco.reduce((t, a) => t + a.kg, 0), barTot = R.aco.reduce((t, a) => t + a.barras, 0);
        const th = { padding: "8px 10px", fontSize: 11.5, fontWeight: 600, color: "#4b5563", background: "#f7f7f8", borderBottom: "1px solid #e5e7eb", whiteSpace: "nowrap", textAlign: "right" };
        const td = { padding: "7px 10px", fontSize: 13, borderBottom: "1px solid #f0f2f5", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", textAlign: "right", color: "#111827" };
        const esq = { textAlign: "left" }, fixa = { position: "sticky", left: 0, background: "#fff", zIndex: 1 }, tot = { fontWeight: 700, background: "#fafafa" };
        const kgDe = (g) => Object.entries(g.m).reduce((t, [d, m]) => t + m * esKgBarra(+d), 0);
        const caixa = { border: "1px solid #e5e7eb", borderRadius: 10, overflowX: "auto", marginTop: 8 };
        return (
          <div style={{ position: "fixed", inset: 0, zIndex: 30, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: isMobile ? "stretch" : "center", justifyContent: "center", padding: isMobile ? 0 : 24 }} onClick={() => setResumoAberto(false)}>
            <div role="dialog" aria-modal="true" aria-label="Resumo de aço e concreto" onClick={(e) => e.stopPropagation()}
              style={{ background: "#fff", borderRadius: isMobile ? 0 : 12, width: "100%", maxWidth: 980, maxHeight: isMobile ? "100%" : "90vh", overflowY: "auto", padding: isMobile ? "16px 14px 24px" : "20px 24px 24px", boxShadow: "0 10px 30px rgba(0,0,0,0.25)", boxSizing: "border-box" }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 18, fontWeight: 700, color: "#111827" }}>Resumo de aço e concreto</div>
                  <div style={{ fontSize: 13, color: "#6b7280", marginTop: 2 }}>{projeto.nome}{pavimentos.length > 1 ? ` · ${pavimentos.length} pavimentos` : ""}</div>
                </div>
                <button onClick={copiarResumo} style={{ ...btn, minHeight: 34, fontSize: 13, whiteSpace: "nowrap" }}>{copiouResumo ? "Copiado" : isMobile ? "Copiar" : "Copiar para o Excel"}</button>
                <button onClick={() => setResumoAberto(false)} aria-label="Fechar" style={{ ...btn, minHeight: 34, width: 34, padding: 0, fontSize: 16 }}>✕</button>
              </div>

              <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginTop: 18 }}>Aço — barras de 12 m</div>
              <div style={caixa}>
                <table style={{ borderCollapse: "collapse", width: "100%" }}>
                  <thead><tr>{!isMobile && <th style={{ ...th, ...esq }}>Aço</th>}<th style={{ ...th, ...esq }}>Bitola</th><th style={th}>{isMobile ? "Metros" : "Comprimento (m)"}</th><th style={th}>Barras</th><th style={th}>Peso (kg)</th></tr></thead>
                  <tbody>
                    {R.aco.map((a) => (
                      <tr key={a.d}>{!isMobile && <td style={{ ...td, ...esq, color: "#6b7280" }}>{a.aco}</td>}<td style={{ ...td, ...esq, fontWeight: 600 }}>Ø{esFmtBit(a.d)} mm{isMobile && <span style={{ display: "block", fontSize: 11, fontWeight: 400, color: "#9ca3af" }}>{a.aco}</span>}</td><td style={td}>{tpFmt(a.m, 0)}</td><td style={td}>{a.barras}</td><td style={td}>{tpFmt(a.kg, 0)}</td></tr>
                    ))}
                    {[["CA-50", R.aco.filter((a) => a.d > 5)], ["CA-60", R.aco.filter((a) => a.d <= 5)]].filter(([, l]) => l.length).map(([t, l]) => (
                      <tr key={t}><td style={{ ...td, ...esq, color: "#4b5563" }} colSpan={isMobile ? 2 : 3}>Subtotal {t}</td><td style={td}>{l.reduce((x, a) => x + a.barras, 0)}</td><td style={td}>{tpFmt(l.reduce((x, a) => x + a.kg, 0), 0)}</td></tr>
                    ))}
                    <tr><td style={{ ...td, ...esq, ...tot }} colSpan={isMobile ? 2 : 3}>Total</td><td style={{ ...td, ...tot }}>{barTot}</td><td style={{ ...td, ...tot }}>{tpFmt(kgTot, 0)}</td></tr>
                  </tbody>
                </table>
              </div>

              <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginTop: 20 }}>Por elemento — concreto e barras de 12 m</div>
              <div style={caixa}>
                <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 260 + 70 * R.bitolas.length }}>
                  <thead><tr>
                    <th style={{ ...th, ...esq, ...fixa, background: "#f7f7f8" }}>Elemento</th><th style={th}>Concreto (m³)</th>
                    {R.bitolas.map((d) => <th key={d} style={th}>Ø{esFmtBit(d)}</th>)}<th style={th}>Aço (kg)</th>
                  </tr></thead>
                  <tbody>
                    {R.grupos.map((g) => (
                      <tr key={g.nome}>
                        <td style={{ ...td, ...esq, ...fixa }}>{g.nome}</td><td style={td}>{g.concreto > 0.005 ? tpFmt(g.concreto) : "—"}</td>
                        {R.bitolas.map((d) => <td key={d} style={{ ...td, color: g.barras[d] ? "#111827" : "#d1d5db" }}>{g.barras[d] || "—"}</td>)}
                        <td style={td}>{kgDe(g) > 0.5 ? tpFmt(kgDe(g), 0) : "—"}</td>
                      </tr>
                    ))}
                    <tr>
                      <td style={{ ...td, ...esq, ...fixa, ...tot }}>Total</td><td style={{ ...td, ...tot }}>{tpFmt(R.concreto)}</td>
                      {R.bitolas.map((d) => <td key={d} style={{ ...td, ...tot }}>{(R.aco.find((a) => a.d === d) || {}).barras || "—"}</td>)}
                      <td style={{ ...td, ...tot }}>{tpFmt(kgTot, 0)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div style={{ fontSize: 12, color: "#6b7280", marginTop: 12, lineHeight: 1.5 }}>
                Barras de 12 m com 10% de perda, arredondadas para cima (a mesma conta do orçamento de obra; o total pode dar uma barra a menos que a soma dos elementos, que arredonda cada um). Peso pela massa nominal da NBR 7480. Concreto sem perda. Lajes pré-fabricadas: só o concreto da capa e das nervuras — vigota e treliça vêm do fabricante. {estDescida && (estDescida.fundacao || []).some((f) => f.estimado) ? "Fundação estimada sem sondagem (informe a sondagem no painel Estrutura)." : ""}
              </div>
            </div>
          </div>
        );
      })()}
      {painelObra && (() => {
        const conv = convObra();
        const vazio = !paredes.length && !areas.length;
        return (
          <div style={{ position: "fixed", inset: 0, zIndex: 20, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
            <div role="dialog" aria-modal="true" style={{ background: "#fff", borderRadius: 12, width: "100%", maxWidth: 520, maxHeight: "85vh", overflowY: "auto", padding: 20, boxShadow: "0 10px 30px rgba(0,0,0,0.25)" }}>
              {painelObra === "feito" ? (
                <>
                  <div style={{ fontSize: 17, fontWeight: 700, color: "#111827" }}>Orçamento gerado</div>
                  <div style={{ fontSize: 14, color: "#374151", margin: "8px 0 16px", lineHeight: 1.5 }}>
                    A obra <strong>{(obraLigada && obraLigada.nome) || projeto.nome}</strong> está em Clientes → {nomeCliente} → Obras, já com o orçamento calculado.
                    Complete lá o que o desenho ainda não tem (padrão, cômodos, esquadrias, fundação, prestadores) e clique em Recalcular.
                  </div>
                  <div style={{ display: "flex", justifyContent: "flex-end" }}><button style={btn} onClick={() => setPainelObra(null)}>Fechar</button></div>
                </>
              ) : (
                <>
                  <div style={{ fontSize: 17, fontWeight: 700, color: "#111827" }}>{obraLigada ? "Atualizar orçamento da obra" : "Gerar orçamento de obra"}</div>
                  <div style={{ fontSize: 13.5, color: "#374151", margin: "6px 0 12px", lineHeight: 1.5 }}>
                    {obraLigada
                      ? <>Vai atualizar a obra <strong>{obraLigada.nome}</strong> com estes valores e recalcular o orçamento. O resto dos dados da obra fica como está.</>
                      : <>Vai criar a obra <strong>{projeto.nome}</strong> em <strong>{nomeCliente}</strong>, com estes valores, e calcular o orçamento:</>}
                  </div>
                  <div style={{ border: "1px solid #e5e7eb", borderRadius: 8, overflow: "hidden" }}>
                    {conv.linhas.map(([k, v], i) => (
                      <div key={k + i} style={{ display: "flex", gap: 12, padding: "7px 10px", fontSize: 13, borderTop: i ? "1px solid #f0f2f5" : "none" }}>
                        <span style={{ flex: "0 0 42%", color: "#4b5563" }}>{k}</span><span style={{ color: "#111827", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{v}</span>
                      </div>
                    ))}
                  </div>
                  <div style={{ fontSize: 12, color: "#6b7280", marginTop: 10, lineHeight: 1.45 }}>
                    Parede em m² líquido (descontando portas e janelas), parede externa identificada pelo contorno da casa. Cômodos pelos ambientes desenhados e portas internas pelas portas desenhadas. Por enquanto só obra térrea.
                  </div>
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
                    <button style={btn} onClick={() => setPainelObra(null)}>Cancelar</button>
                    <button style={{ ...btn, background: TP_AZUL, borderColor: TP_AZUL, color: "#fff", opacity: vazio ? 0.5 : 1 }} disabled={vazio} onClick={gerarObra}>
                      {obraLigada ? "Atualizar e recalcular" : "Criar obra e orçamento"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })()}

      {quantLuz && emLum && (() => {
        const Q = tpQuantLuz(pavsOrd.map((p) => dadosDe(p.id).areas || [])), th = { textAlign: "left", fontSize: 12, fontWeight: 600, color: "#4b5563", padding: "6px 8px", borderBottom: "1px solid #d1d5db" }, td = { fontSize: 13.5, color: "#111827", padding: "6px 8px", borderBottom: "1px solid #f0f2f5" }, num = { textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
        const quanto = (l) => (l.tipo === "fita" ? `${tpFmt(l.metros)} m` : l.qtd);
        const resumo = (ts) => Object.keys(TP_TIPOS_LUZ).filter((t) => ts[t]).map((t) => (t === "fita" ? `fita de LED ${tpFmt(ts[t].metros)} m` : `${ts[t].qtd} ${{ spot: ts[t].qtd > 1 ? "spots" : "spot", duplo: ts[t].qtd > 1 ? "spots duplos" : "spot duplo", plafon: ts[t].qtd > 1 ? "pontos no teto" : "ponto no teto", solo: ts[t].qtd > 1 ? "spots de solo" : "spot de solo", arandela: ts[t].qtd > 1 ? "arandelas" : "arandela" }[t]}`)).join(", ");
        return (
          <div style={{ position: "fixed", inset: 0, zIndex: 20, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: isMobile ? 8 : 16 }}>
            <div role="dialog" aria-modal="true" aria-label="Quantitativo de pontos" data-tp-quant-luz="1" style={{ background: "#fff", borderRadius: 12, width: "100%", maxWidth: 560, maxHeight: "88vh", overflowY: "auto", padding: isMobile ? 14 : 20, boxSizing: "border-box", boxShadow: "0 10px 30px rgba(0,0,0,0.25)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 8 }}>
                <div style={{ fontSize: 17, fontWeight: 700, color: "#111827" }}>Quantitativo de pontos</div>
                <button style={btn} onClick={() => setQuantLuz(false)}>Fechar</button>
              </div>
              {!Q.linhas.length && !Q.interruptores.length ? <div style={{ fontSize: 13.5, color: "#4b5563", padding: "10px 0" }}>Nenhum ponto lançado ainda. Use “Lançar nos cômodos” ou as ferramentas de ponto de luz.</div> : (<>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr><th style={{ ...th, width: 34 }}><span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Símbolo</span></th><th style={th}>Ponto</th><th style={{ ...th, textAlign: "right" }}>Quantidade</th></tr></thead>
                  <tbody>
                    {Q.linhas.map((l) => <tr key={l.tipo}><td style={td}><TpSimboloLuz tipo={l.tipo} /></td><td style={td}>{l.nome}</td><td style={{ ...td, ...num }}>{quanto(l)}</td></tr>)}
                    {Q.interruptores.map((c) => <tr key={c.teclas + "" + c.paralelo}><td style={td}><TpSimboloLuz tipo={c.paralelo ? "paralelo" : "interruptor"} /></td><td style={td}>Interruptor{c.paralelo ? " paralelo" : ""}, {c.teclas} tecla{c.teclas > 1 ? "s" : ""}</td><td style={{ ...td, ...num }}>{c.qtd}</td></tr>)}
                  </tbody>
                </table>
                <div style={{ fontSize: 13, color: "#4b5563", margin: "8px 8px 14px" }}>{Q.pontos} ponto{Q.pontos === 1 ? "" : "s"} de luz, fora a fita{pavsOrd.length > 1 ? "; soma de todos os pavimentos" : ""}.</div>
                {Q.ambientes.length > 0 && <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr><th style={th}>Cômodo</th><th style={th}>Pontos</th></tr></thead>
                  <tbody>{Q.ambientes.map((a, k) => <tr key={k}><td style={{ ...td, fontWeight: 600, verticalAlign: "top" }}>{a.nome}</td><td style={td}>{resumo(a.tipos)}</td></tr>)}</tbody>
                </table>}
              </>)}
            </div>
          </div>
        );
      })()}

      {novoAmbiente && (
        <div style={{ position: "fixed", inset: 0, zIndex: 20, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div role="dialog" aria-modal="true" style={{ background: "#fff", borderRadius: 12, width: "100%", maxWidth: 420, padding: 20, boxShadow: "0 10px 30px rgba(0,0,0,0.25)" }}>
            <div style={{ fontSize: 17, fontWeight: 700, color: "#111827" }}>Novo ambiente</div>
            <div style={{ fontSize: 13, color: "#4b5563", margin: "4px 0 12px" }}>Área: <strong>{tpFmt(tpAreaPoli(novoAmbiente.pts))} m²</strong> · perímetro {tpFmt(tpPerimPoli(novoAmbiente.pts))} m</div>
            <label htmlFor="tp-amb-novo" style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 4 }}>Nome</label>
            <input id="tp-amb-novo" autoFocus value={novoAmbiente.nome} placeholder="Digite o nome do ambiente" onChange={(e) => setNovoAmbiente({ ...novoAmbiente, nome: e.target.value })}
              onKeyDown={(e) => { if (e.key === "Enter") confirmarAmbiente(novoAmbiente.nome); if (e.key === "Escape") setNovoAmbiente(null); }}
              style={{ width: "100%", boxSizing: "border-box", padding: "9px 10px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontFamily: "inherit" }} />
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
              {TP_NOMES_AMBIENTE.map((n) => (
                <button key={n} onClick={() => confirmarAmbiente(n)} style={{ border: "1px solid #e5e7eb", background: "#fff", color: "#374151", borderRadius: 999, padding: "5px 11px", fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>{n}</button>
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
              <button style={btn} onClick={() => setNovoAmbiente(null)}>Cancelar</button>
              <button style={{ ...btn, background: TP_AZUL, borderColor: TP_AZUL, color: "#fff" }} onClick={() => confirmarAmbiente(novoAmbiente.nome)}>Criar ambiente</button>
            </div>
          </div>
        </div>
      )}

      {ifcAberto && (
        <div style={{ position: "fixed", inset: 0, zIndex: 20, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: isMobile ? 8 : 16 }}>
          <div role="dialog" aria-modal="true" data-tp-ifc-janela="1" style={{ background: "#fff", borderRadius: 12, width: "100%", maxWidth: 640, maxHeight: "90vh", overflowY: "auto", padding: isMobile ? 14 : 20, boxSizing: "border-box", boxShadow: "0 10px 30px rgba(0,0,0,0.2)" }}>
            {obraLigada && typeof ProjetoDaObra === "function" ? (
              <ProjetoDaObra obra={obraLigada} obras={(data.obras || []).filter((o) => o.clienteId === obraLigada.clienteId)} cliente={null} data={data} save={save}
                isMobile={isMobile} embutido quem={(() => { try { const u = JSON.parse(localStorage.getItem("vicke-user") || "{}"); return u.nome || ""; } catch (err) { return ""; } })()}
                onVoltar={() => setIfcAberto(false)} aoUsarNoDesenho={usarIfcNoDesenho} />
            ) : (
              <div style={{ display: "grid", gap: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <div style={{ fontSize: 17, fontWeight: 700, color: "#111827" }}>Arquivos IFC</div>
                  <button style={btn} onClick={() => { setIfcAberto(false); setIfcSolto(null); }}>Fechar</button>
                </div>
                <div style={{ fontSize: 13, color: "#4b5563", lineHeight: 1.5 }}>Este desenho não está ligado a uma obra. Para guardar os IFC (um por fase, na reforma) e mandá-los ao portal de cotação, ligue a obra pelo botão Obra do painel. Sem obra, dá para só trazer as paredes do arquivo para o desenho.</div>
                <TpCampoIfc res={ifcSolto} onLido={(r) => setIfcSolto(r || null)} />
                {ifcSolto && <button style={{ ...btn, background: TP_AZUL, borderColor: TP_AZUL, color: "#fff", justifySelf: "start" }} onClick={() => usarIfcNoDesenho(ifcSolto, "")}>Usar no desenho</button>}
              </div>
            )}
          </div>
        </div>
      )}

      {verAtalhos && (
        <div style={{ position: "fixed", inset: 0, zIndex: 20, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div role="dialog" aria-modal="true" style={{ background: "#fff", borderRadius: 12, width: "100%", maxWidth: 560, maxHeight: "85vh", overflowY: "auto", padding: 20, boxShadow: "0 10px 30px rgba(0,0,0,0.25)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <div style={{ fontSize: 17, fontWeight: 700, color: "#111827" }}>Atalhos</div>
              <button style={btn} onClick={() => setVerAtalhos(false)}>Fechar</button>
            </div>
            {[
              ["Seleção", [["Clique", "seleciona (substitui)"], ["Ctrl + clique / área", "soma à seleção"], ["Shift + clique / área", "tira da seleção"], ["Arrastar esq. → dir.", "pega o que está inteiro dentro"], ["Arrastar dir. → esq.", "pega o que a área tocar"], ["Ctrl + A", "seleciona tudo"], ["Setas", "movem a seleção 0,10 m (Shift: 1,00 m)"], ["Delete", "exclui a seleção"], ["Botão direito", "menu de ações (no celular: toque longo)"]]],
              ["Desenho", [["P / C / L", "parede / contrapiso / laje"], ["V", "selecionar"], ["Digitar número + Enter", "trecho com esse comprimento, na direção do cursor"], ["Shift (desenhando)", "trava em 0° / 90°"], ["Pontas existentes", "o cursor gruda nelas (ímã)"], ["D / J", "porta / janela: passe na parede e clique"], ["Espaço", "inverte a mão da porta (Shift+Espaço: o lado)"], ["Enter", "encerra o traço; sem traço, repete o último comando"], ["Esc", "cancela em camadas: número → traço → seleção"]]],
              ["Vista", [["Rodinha", "zoom no cursor"], ["Arrastar com rodinha ou botão direito", "move a vista (planta e 3D)"], ["Duplo clique na rodinha / Z / F", "ajustar à tela"], ["Arrastar no 3D", "gira"], ["H", "ferramenta mover"]]],
              ["Histórico", [["Ctrl + Z", "desfazer"], ["Ctrl + Y / Ctrl + Shift + Z", "refazer"]]],
            ].map(([titulo, linhas]) => (
              <div key={titulo} style={{ marginTop: 12 }}>
                <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "#9ca3af", marginBottom: 4 }}>{titulo}</div>
                {linhas.map(([k, d]) => (
                  <div key={k} style={{ display: "flex", gap: 12, padding: "5px 0", borderBottom: "1px solid #f0f2f5", fontSize: 13 }}>
                    <span style={{ flex: "0 0 44%", fontWeight: 600, color: "#111827" }}>{k}</span>
                    <span style={{ color: "#4b5563" }}>{d}</span>
                  </div>
                ))}
              </div>
            ))}
            <div style={{ fontSize: 12, color: "#9ca3af", marginTop: 12 }}>Seguem a convenção do Revit; onde ele não tem atalho, AutoCAD e SketchUp.</div>
          </div>
        </div>
      )}

      {menuCtx && (() => {
        const desenhando = !!inicio || poli.length > 0;
        const item = (rotulo, atalho, acao, opts = {}) => (
          <button key={rotulo} role="menuitem" disabled={opts.desativado}
            onClick={() => { setMenuCtx(null); acao(); }}
            style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 24, width: "100%", border: "none", background: "transparent", padding: "0 20px", height: 34, borderRadius: 0, fontSize: 14, fontFamily: "inherit", textAlign: "left",
              cursor: opts.desativado ? "default" : "pointer", color: opts.desativado ? "#9aa0a6" : (opts.perigo ? "#c5221f" : "#202124"), fontWeight: 400 }}
            onMouseEnter={(e) => { if (!opts.desativado) e.currentTarget.style.background = "#f1f3f4"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
            <span>{rotulo}</span>{atalho && <span style={{ fontSize: 13, color: "#5f6368" }}>{atalho}</span>}
          </button>
        );
        const linha = (k) => <div key={k} style={{ height: 1, background: "#dadce0", margin: "6px 0" }} />;
        return (
          <>
            {/* No Windows o evento "contextmenu" chega DEPOIS de soltar o botão direito —
                ou seja, depois de o menu abrir, já em cima desta camada. Ignorar os
                primeiros 400 ms evita que o próprio clique que abriu o feche. */}
            <div onPointerDown={() => { if (Date.now() - menuCtx.t > 150) setMenuCtx(null); }} onContextMenu={(e) => { e.preventDefault(); if (Date.now() - menuCtx.t > 400) setMenuCtx(null); }} style={{ position: "fixed", inset: 0, zIndex: 9 }} />
            <div role="menu" ref={menuRef} onContextMenu={(e) => e.preventDefault()} style={{ position: "fixed", left: menuCtx.x, top: menuCtx.y, zIndex: 10, width: 290, maxHeight: menuCtx.maxH || "calc(100vh - 16px)", overflowY: "auto", visibility: menuCtx.medido ? "visible" : "hidden", background: "#fff", border: "none", borderRadius: 12, boxShadow: "0 2px 6px rgba(60,64,67,0.15), 0 8px 24px rgba(60,64,67,0.2)", padding: "8px 0" }}>
              {desenhando && item("Finalizar traço", "Enter", finalizar)}
              {desenhando && linha("l0")}
              {sel.length > 0 && item(`Excluir${sel.length > 1 ? ` (${sel.length})` : ""}`, "Delete", excluirSelecao, { perigo: true })}
              {sel.length > 0 && item("Editar propriedades", null, editarPropriedades, { desativado: selP.length > 0 && selA.length > 0 })}
              {selP.length > 0 && pavsOrd.findIndex((p) => p.id === pavAtivo) < pavsOrd.length - 1 && item("Levar para o pavimento de cima", null, () => levarParaCima(selP))}
              {selA.length === 1 && !selP.length && areas[selA[0]].tipo !== "cota" && areas[selA[0]].tipo !== "escada" && areas[selA[0]].tipo !== "peca" && !tpEhLum(areas[selA[0]]) && item("Editar contorno", null, () => { setFerramenta("selecionar"); if (modo === "3d") setModo("ambos"); })}
              {selO.length > 0 && item("Inverter mão", "Espaço", () => inverterAberturas("mao"))}
              {selO.length > 0 && item("Inverter lado de abertura", "Shift+Espaço", () => inverterAberturas("lado"))}
              {sel.length > 0 && item("Limpar seleção", "Esc", () => setSel([]))}
              {sel.length > 0 && linha("l1")}
              {item("Desfazer", "Ctrl+Z", desfazer, { desativado: !historico.current.length })}
              {item("Refazer", "Ctrl+Y", refazer, { desativado: !futuro.current.length })}
              {item("Selecionar tudo", "Ctrl+A", () => { trocarFerramenta("selecionar"); setSel(todasChaves()); }, { desativado: !paredes.length && !areas.length })}
              {(() => {
                // "Na vista" só faz sentido com a planta na tela
                const temVista = !!retanguloVista();
                const rotTudo = "Projeto";
                const chip = (rot, acao) => (
                  <button key={rot} onClick={(e) => { e.stopPropagation(); setMenuCtx(null); acao(); }}
                    style={{ border: "1px solid #dadce0", background: "#fff", borderRadius: 6, padding: "2px 8px", fontSize: 12, fontFamily: "inherit", color: "#202124", cursor: "pointer", whiteSpace: "nowrap" }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = TP_AZUL; e.currentTarget.style.color = TP_AZUL; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = "#dadce0"; e.currentTarget.style.color = "#202124"; }}>{rot}</button>
                );
                const linhaCat = (cat, rot, recuo) => (
                  <div key={"c" + cat} style={{ display: "flex", alignItems: "center", gap: 6, padding: `0 12px 0 ${recuo ? 32 : 20}px`, height: 32, fontSize: recuo ? 13.5 : 14, color: "#202124" }}>
                    <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{rot}</span>
                    {temVista && chip("Na vista", () => selecionarCat(cat, true))}
                    {chip(rotTudo, () => selecionarCat(cat, false))}
                  </div>
                );
                const cats = sel.length ? [...new Set(sel.map(catDaChave))] : [];
                const presentes = CATS_SEL.filter(([c]) => quantosDaCatProjeto(c));
                return (
                  <>
                    {cats.length === 1 && cats[0] && linhaCat(cats[0], `Todos: ${(CATS_SEL.find((c) => c[0] === cats[0]) || [, cats[0]])[1]}`)}
                    {presentes.length > 0 && (
                      <button role="menuitem" aria-expanded={!!menuCtx.porTipo} onClick={() => setMenuCtx({ ...menuCtx, porTipo: !menuCtx.porTipo, medido: false })}
                        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", border: "none", background: "transparent", padding: "0 20px", height: 34, fontSize: 14, fontFamily: "inherit", textAlign: "left", cursor: "pointer", color: "#202124" }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = "#f1f3f4"; }} onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
                        <span>Selecionar por tipo</span><span style={{ fontSize: 12, color: "#5f6368", transform: menuCtx.porTipo ? "rotate(90deg)" : "none", transition: "transform .15s" }}>›</span>
                      </button>
                    )}
                    {menuCtx.porTipo && presentes.map(([c, rot]) => linhaCat(c, `${rot} (${quantosDaCatProjeto(c)})`, true))}
                  </>
                );
              })()}
              {linha("l2")}
              {item("Desenhar parede", "P", () => trocarFerramenta("parede"))}
              {item("Inserir contrapiso", "C", () => trocarFerramenta("contrapiso"))}
              {item("Inserir laje", "L", () => trocarFerramenta("laje"))}
              {item("Inserir telhado", "T", () => trocarFerramenta("telhado"))}
              {item("Desenhar terreno", "R", () => trocarFerramenta("terreno"))}
              {item("Inserir porta", "D", () => { trocarFerramenta("esquadria"); setTipoEsq("porta_giro"); })}
              {item("Inserir janela", "J", () => { trocarFerramenta("esquadria"); setTipoEsq("janela_correr"); })}
              {item("Inserir portão", null, () => { trocarFerramenta("esquadria"); setTipoEsq("portao_correr"); })}
              {menuCtx.mundo && item("Inserir ambiente aqui", "A", () => inserirAmbienteEm(menuCtx.mundo))}
              {selA.length === 1 && !selP.length && areas[selA[0]].tipo === "ambiente" && item("Dividir ambiente", null, () => { const ai = selA[0]; setFerramenta("separador"); setInicio(null); setDividir({ ai }); avisar(`Dividir "${areas[ai].nome || "ambiente"}": desenhe a linha de uma parede até a outra.`); })}
              {item("Separador de ambiente", "S", () => trocarFerramenta("separador"))}
              {linha("l3")}
              {item("Ajustar à tela", null, ajustar, { desativado: modo === "3d" })}
            </div>
          </>
        );
      })()}
    </div>
  );
}


// ───────────────────────────────────────────────────────────────
// Lista de projetos + novo projeto (nome + cliente). Os projetos ficam no
// servidor (/api/projetos-desenho, por empresa) e numa cópia no navegador
// (localStorage), que serve de segurança e para continuar sem internet:
// o que muda grava na hora aqui e sobe ao servidor alguns segundos depois.
// ───────────────────────────────────────────────────────────────
// Obra criada junto com o projeto: mesmo nome, mesmo cliente, ainda sem
// orçamento — o botão "Atualizar orçamento da obra" do editor preenche.
// ── Variáveis do orçamento da obra, definidas antes de projetar ──
// (tipo de obra, tipologia, padrão, tamanho dos cômodos, piscina, aquecimento,
// pressurizador, canteiro): cada uma muda o orçamento. Ficam no projeto
// (projeto.orcamento) e vão para a obra ligada (obra.projeto), os mesmos
// campos do bloco Geral e de Instalações do Orçamento da obra.
const TP_ORC_PADRAO = { tipoObra: "nova", tipologia: "Térrea", padrao: "Médio", tamanhoComodos: "Médio", temPiscina: false, aquecimento: "nenhum", pressurizador: false, canteiroNovo: true };
function tpVarsDaObra(obra) {
  const p = (obra && obra.projeto) || null;
  if (!p) return { ...TP_ORC_PADRAO };
  const inst = p.instalacoes || {};
  return { tipoObra: p.tipoObra === "reforma" ? "reforma" : "nova", tipologia: p.tipologia === "Sobrado" ? "Sobrado" : "Térrea",
    padrao: p.padrao || "Médio", tamanhoComodos: p.tamanhoComodos || "Médio", temPiscina: !!p.temPiscina,
    aquecimento: inst.aquecimento || "nenhum", pressurizador: !!inst.pressurizador,
    canteiroNovo: p.canteiroNovo == null ? p.tipoObra !== "reforma" : !!p.canteiroNovo };
}
function tpAplicarVarsNaObra(projetoObra, v) {
  const base = projetoObra || (typeof projetoVazio === "function" ? projetoVazio() : {});
  if (!v) return base;
  return { ...base, tipoObra: v.tipoObra, tipologia: v.tipologia, padrao: v.padrao, tamanhoComodos: v.tamanhoComodos, temPiscina: !!v.temPiscina,
    canteiroNovo: !!v.canteiroNovo, instalacoes: { ...(base.instalacoes || {}), aquecimento: v.aquecimento || "nenhum", pressurizador: !!v.pressurizador } };
}
// liga o projeto a uma obra que já existe e grava nela as variáveis
function tpVarsEmData(data, obraId, v) {
  return { ...data, obras: (data.obras || []).map((o) => (o.id === obraId ? { ...o, projeto: tpAplicarVarsNaObra(o.projeto, v) } : o)) };
}
// símbolo de cada tipo (legenda), igual ao da planta
function TpSimboloLuz({ tipo }) {
  const c = "#be185d", alvo = (x, r = 5) => <g key={x}><circle cx={x} cy="10" r={r} fill="#fff" stroke={c} strokeWidth="1.5" /><circle cx={x} cy="10" r={r * 0.4} fill={c} /></g>;
  return (
    <svg width="26" height="20" viewBox="0 0 26 20" aria-hidden="true" style={{ display: "block" }}>
      {tipo === "spot" && alvo(13)}
      {tipo === "duplo" && [alvo(7.7), alvo(18.3)]}
      {tipo === "plafon" && <g fill="#fff" stroke={c} strokeWidth="1.4"><circle cx="13" cy="10" r="7.5" /><path d="M5.5 10h15M13 2.5v9" /></g>}
      {tipo === "solo" && <g><rect x="7" y="4" width="12" height="12" fill="#fff" stroke={c} strokeWidth="1.5" />{alvo(13, 3.6)}</g>}
      {tipo === "arandela" && <path d="M6 13a7 7 0 0 1 14 0z" fill="#fff" stroke={c} strokeWidth="1.5" />}
      {tipo === "fita" && <path d="M2 10h22" stroke="#db2777" strokeWidth="2.4" strokeDasharray="6 3" />}
      {tipo === "interruptor" && <circle cx="13" cy="10" r="4" fill={c} />}
      {tipo === "paralelo" && <g><circle cx="13" cy="10" r="3.6" fill={c} /><circle cx="13" cy="10" r="7" fill="none" stroke={c} strokeWidth="1.3" /></g>}
    </svg>
  );
}
function TpVariaveisOrcamento({ v, onChange, compacto }) {
  const val = { ...TP_ORC_PADRAO, ...(v || {}) };
  const mudar = (k, x) => onChange({ ...val, [k]: x });
  const padroes = typeof PADROES_OBRA !== "undefined" ? PADROES_OBRA : ["MCMV", "Baixo", "Médio", "Alto", "Altíssimo"];
  const tamanhos = typeof TAMANHOS_COMODOS !== "undefined" ? TAMANHOS_COMODOS : ["Grande", "Médio", "Pequeno", "Compacta"];
  const aquec = (typeof SISTEMAS_AQUECIMENTO !== "undefined" ? SISTEMAS_AQUECIMENTO : [{ id: "nenhum", nome: "Nenhum" }]).map((x) => [x.id, x.nome]);
  const campos = [
    ["tipoObra", "Tipo de obra", [["nova", "Obra nova"], ["reforma", "Reforma"]]],
    ["tipologia", "Tipologia", [["Térrea", "Térrea"], ["Sobrado", "Sobrado"]]],
    ["padrao", "Padrão", padroes.map((x) => [x, x])],
    ["tamanhoComodos", "Tamanho dos cômodos", tamanhos.map((x) => [x, x])],
    ["temPiscina", "Piscina", [[false, "Não"], [true, "Sim"]]],
    ["aquecimento", "Aquecimento de água", aquec],
    ["pressurizador", "Pressurizador", [[false, "Não"], [true, "Sim"]]],
    ["canteiroNovo", "Canteiro novo (poste e ferramentas)", [[true, "Sim"], [false, "Não — já existe no local"]]],
  ];
  const sel = { width: "100%", boxSizing: "border-box", padding: compacto ? "6px 8px" : "8px 10px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: compacto ? 13 : 14, fontFamily: "inherit", background: "#fff", minWidth: 0 };
  return (
    <div data-tp-vars-orc="1" style={{ display: "grid", gridTemplateColumns: compacto ? "1fr" : "repeat(auto-fit, minmax(150px, 1fr))", gap: compacto ? 6 : 10 }}>
      {campos.map(([k, rot, ops]) => (
        <label key={k} style={{ display: "grid", gap: 3, fontSize: 12, fontWeight: 600, color: "#374151", minWidth: 0 }}>{rot}
          <select data-tp-var={k} style={sel} value={String(val[k])} onChange={(e) => { const o = ops.find(([x]) => String(x) === e.target.value); mudar(k, o ? o[0] : e.target.value); }}>
            {ops.map(([x, t]) => <option key={String(x)} value={String(x)}>{t}</option>)}
          </select>
        </label>
      ))}
    </div>
  );
}

function tpObraDoProjeto(p) {
  return {
    id: "obra_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), clienteId: p.clienteId, nome: p.nome,
    status: "planejamento", dataInicio: "", dataFim: "", responsavel: "", descricao: "Criada a partir do Projetar.", ativo: true, clientePagaDireto: false,
    enderecoProprio: false, cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", estado: "",
    projetoDesenhoId: p.id,
    // as variáveis definidas antes de projetar já entram no orçamento da obra
    ...(p.orcamento ? { projeto: tpAplicarVarsNaObra(null, p.orcamento) } : {}),
  };
}
function tpChave(empresaId) { return "vicke-teste-projetos-" + (empresaId || "x"); }
function tpLer(empresaId) {
  try { const v = JSON.parse(localStorage.getItem(tpChave(empresaId)) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
function tpGravar(empresaId, lista) {
  try { localStorage.setItem(tpChave(empresaId), JSON.stringify(lista)); } catch {}
}

// ---------- servidor ----------
// Na cópia local cada projeto leva _sinc (já esteve no servidor) e _pend
// (tem mudança que ainda não subiu). Projeto com _sinc que sumiu do servidor
// foi excluído em outro lugar; sem _sinc, ainda não subiu (migração do tempo
// em que tudo ficava só no navegador).
const tpServ = { versoes: {}, timers: {}, estado: "local", ouvintes: new Set(), aviso: "" };
function tpApi() { return typeof api !== "undefined" && api && api.projetosDesenho ? api.projetosDesenho : null; }
function tpEstado(estado, aviso) { tpServ.estado = estado; if (aviso !== undefined) tpServ.aviso = aviso; tpServ.ouvintes.forEach((f) => f()); }
function useTpServidor() {
  const [, setN] = useState(0);
  useEffect(() => { const f = () => setN((n) => n + 1); tpServ.ouvintes.add(f); return () => tpServ.ouvintes.delete(f); }, []);
  return tpServ;
}
const tpLimpo = (p) => { const { _sinc, _pend, _versao, ...r } = p || {}; return r; };
function tpChaveApagar(empresaId) { return "vicke-teste-projetos-apagar-" + (empresaId || "x"); }
function tpLerApagar(empresaId) { try { const v = JSON.parse(localStorage.getItem(tpChaveApagar(empresaId)) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } }
function tpGravarApagar(empresaId, l) { try { localStorage.setItem(tpChaveApagar(empresaId), JSON.stringify(l)); } catch {} }
// sobe um projeto (o que está na cópia local agora); conflito: fica valendo esta tela
async function tpEnviarAgora(empresaId, id, tentativa = 0) {
  const A = tpApi(); if (!A) return;
  clearTimeout(tpServ.timers[id]); delete tpServ.timers[id]; // este envio cobre o que estava agendado
  const p = tpLer(empresaId).find((x) => x.id === id); if (!p) return;
  tpEstado("enviando");
  try {
    const r = await A.save({ ...tpLimpo(p), ...(tpServ.versoes[id] != null ? { _versao: tpServ.versoes[id] } : {}) });
    tpServ.versoes[id] = r && r._versao;
    // marca como gravado só se ninguém mudou de novo enquanto subia
    tpGravar(empresaId, tpLer(empresaId).map((x) => (x.id === id ? (x.atualizadoEm === p.atualizadoEm ? { ...x, _sinc: true, _pend: false } : { ...x, _sinc: true }) : x)));
    tpEstado(Object.keys(tpServ.timers).length ? "enviando" : "ok");
  } catch (e) {
    if (e && e.conflito && tentativa < 1) {
      tpServ.versoes[id] = e.atual && e.atual._versao;
      tpEstado("enviando", "Este projeto também foi alterado em outra tela; ficou valendo a gravação desta.");
      return tpEnviarAgora(empresaId, id, tentativa + 1);
    }
    tpEstado("offline");
    // sem conexão (ou servidor fora): tenta de novo daqui a pouco
    tpAgendarEnvio(empresaId, id, 15000);
  }
}
function tpAgendarEnvio(empresaId, id, atraso = 2500) {
  clearTimeout(tpServ.timers[id]);
  tpServ.timers[id] = setTimeout(() => { delete tpServ.timers[id]; tpEnviarAgora(empresaId, id); }, atraso);
}
// grava na cópia local (marcado como pendente) e agenda a subida
function tpSalvarProjeto(empresaId, p, atraso) {
  const lista = tpLer(empresaId), existe = lista.some((x) => x.id === p.id);
  const nova = existe ? lista.map((x) => (x.id === p.id ? { ...p, _sinc: x._sinc, _pend: true } : x)) : [{ ...p, _pend: true }, ...lista];
  tpGravar(empresaId, nova);
  tpAgendarEnvio(empresaId, p.id, atraso);
  return nova;
}
async function tpApagarProjeto(empresaId, id) {
  clearTimeout(tpServ.timers[id]); delete tpServ.timers[id];
  const lista = tpLer(empresaId).filter((x) => x.id !== id);
  tpGravar(empresaId, lista);
  tpGravarApagar(empresaId, [...new Set([...tpLerApagar(empresaId), id])]);
  const A = tpApi();
  if (A) { try { await A.delete(id); tpGravarApagar(empresaId, tpLerApagar(empresaId).filter((x) => x !== id)); } catch { tpEstado("offline"); } }
  return lista;
}
// junta servidor e cópia local; devolve a lista para a tela
async function tpSincronizar(empresaId) {
  const A = tpApi(); if (!A) return tpLer(empresaId);
  tpEstado("carregando");
  try {
    for (const id of tpLerApagar(empresaId)) { try { await A.delete(id); tpGravarApagar(empresaId, tpLerApagar(empresaId).filter((x) => x !== id)); } catch {} }
    const srv = await A.list(), local = tpLer(empresaId), noSrv = new Set(srv.map((p) => p.id)), subir = [];
    const final = [];
    for (const p of srv) {
      tpServ.versoes[p.id] = p._versao;
      const l = local.find((x) => x.id === p.id);
      if (l && l._pend && String(l.atualizadoEm || "") >= String(p.atualizadoEm || "")) { final.push(l); subir.push(l.id); }
      else final.push({ ...tpLimpo(p), _sinc: true, _pend: false });
    }
    for (const l of local) {
      if (noSrv.has(l.id)) continue;
      if (l._sinc) continue;           // excluído em outro lugar
      final.push(l); subir.push(l.id); // ainda não subiu
    }
    final.sort((a, b) => String(b.atualizadoEm || "").localeCompare(String(a.atualizadoEm || "")));
    tpGravar(empresaId, final);
    tpEstado(subir.length ? "enviando" : "ok", "");
    for (const id of subir) await tpEnviarAgora(empresaId, id);
    return tpLer(empresaId);
  } catch (e) {
    tpEstado("offline");
    return tpLer(empresaId);
  }
}
// linha discreta: onde o projeto está guardado
function TpEstadoServidor() {
  const sv = useTpServidor();
  if (!tpApi()) return null;
  const txt = { carregando: "Carregando do servidor…", enviando: "Salvando no servidor…", ok: "Salvo no servidor", offline: "Sem conexão com o servidor: as mudanças ficam neste navegador e sobem quando voltar", local: "" }[sv.estado] || "";
  return (
    <div style={{ fontSize: 12, color: sv.estado === "offline" ? "#b91c1c" : "#6b7280" }} role="status">
      {txt}{sv.aviso ? <span style={{ display: "block", color: "#4b5563" }}>{sv.aviso}</span> : null}
    </div>
  );
}

// ---------- ligar o desenho a uma obra e a um serviço do cliente ----------
// obra: data.obras (o desenho preenche os campos da obra; a obra aponta de
// volta em projetoDesenhoId). Serviço: orçamento de projeto do cliente
// (data.orcamentosProjeto; o ganho é o "serviço" com página própria).
function tpObrasDoCliente(data, clienteId) { return ((data && data.obras) || []).filter((o) => o && o.clienteId === clienteId && o.ativo !== false); }
function tpServicosDoCliente(data, clienteId) {
  const st = { ganho: 0, aberto: 1, rascunho: 2 };
  return ((data && data.orcamentosProjeto) || []).filter((o) => o && o.clienteId === clienteId && o.status !== "perdido")
    .sort((a, b) => (st[a.status] ?? 3) - (st[b.status] ?? 3));
}
function tpRotuloServico(o) {
  if (!o) return "";
  const t = typeof spTituloDoServico === "function" ? spTituloDoServico(o) : [o.tipo || "Projeto", o.subtipo].filter(Boolean).join(" — ");
  const st = { ganho: "ganho", aberto: "em aberto", rascunho: "rascunho" }[o.status] || o.status || "";
  return `${o.id} · ${t}${o.referencia && o.referencia !== "(sem referência)" ? ` · ${o.referencia}` : ""}${st ? ` (${st})` : ""}`;
}
// data com a obra nova apontando para o desenho e a antiga solta dele
// ── 3D para o portal do empreiteiro ─────────────────────────────
// As malhas da cena já montadas (posição no mundo, em milímetros), juntas por
// cor: o portal só desenha, sem precisar do editor. A grade fica de fora.
function tpBase64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function tpSerializar3D(THREE, raiz) {
  raiz.updateMatrixWorld(true);
  const malhas = new Map(), linhas = new Map();
  const hex = (c) => "#" + c.getHexString();
  raiz.traverse((o) => {
    if (!o.geometry || o.type === "GridHelper" || o.visible === false) return;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!mat || !mat.color) return;
    let g = o.geometry;
    if (o.isMesh && g.index) g = g.toNonIndexed();
    const pos = g.getAttribute && g.getAttribute("position");
    if (!pos) return;
    const v = new THREE.Vector3(), out = [];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      out.push(Math.round(v.x * 1000), Math.round(v.y * 1000), Math.round(v.z * 1000));
    }
    const op = mat.transparent ? Math.round((mat.opacity == null ? 1 : mat.opacity) * 100) / 100 : 1;
    const destino = o.isMesh ? malhas : (o.isLineSegments ? linhas : null);
    if (!destino) return;
    const k = hex(mat.color) + "|" + op;
    if (!destino.has(k)) destino.set(k, { c: hex(mat.color), o: op, n: [] });
    const d = destino.get(k);
    for (const x of out) d.n.push(x);
  });
  const fechar = (m) => [...m.values()].map((x) => ({ c: x.c, o: x.o, p: tpBase64(new Uint8Array(new Int32Array(x.n).buffer)) }));
  return { v: 1, malhas: fechar(malhas), linhas: fechar(linhas) };
}

// Vistas do 3D para a prancha: as malhas serializadas, num renderizador à
// parte (o do editor fica como está). Devolve as imagens em JPEG.
function tpVistas3D(THREE, modelo, W, H) {
  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  r.setSize(W, H, false);
  const cena = new THREE.Scene(); cena.background = new THREE.Color(0xffffff);
  cena.add(new THREE.HemisphereLight(0xffffff, 0x888877, 0.9));
  const sol = new THREE.DirectionalLight(0xffffff, 0.6); sol.position.set(6, 12, 4); cena.add(sol);
  const caixa = new THREE.Box3();
  const geo = (b64) => {
    const bin = atob(b64 || ""), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const n = new Int32Array(u8.buffer, 0, Math.floor(u8.length / 4)), fl = new Float32Array(n.length);
    for (let i = 0; i < n.length; i++) fl[i] = n[i] / 1000;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(fl, 3)); g.computeBoundingBox();
    if (g.boundingBox) caixa.union(g.boundingBox);
    return g;
  };
  for (const x of modelo.malhas || []) { const g = geo(x.p); g.computeVertexNormals(); cena.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: x.c, side: THREE.DoubleSide, transparent: x.o < 1, opacity: x.o == null ? 1 : x.o }))); }
  for (const x of modelo.linhas || []) cena.add(new THREE.LineSegments(geo(x.p), new THREE.LineBasicMaterial({ color: x.c })));
  const c = caixa.getCenter(new THREE.Vector3()), t = caixa.getSize(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(35, W / H, 0.1, 2000);
  const dist = Math.max(8, Math.max(t.x, t.y, t.z) * 2.1);
  const vistas = [["Perspectiva", -0.7, 1.0], ["Perspectiva (fundo)", 2.4, 1.0], ["Frente", Math.PI / 2, 1.45], ["Lateral", 0, 1.45]];
  const saida = vistas.map(([nome, th, ph]) => {
    cam.position.set(c.x + dist * Math.sin(ph) * Math.cos(th), c.y + dist * Math.cos(ph), c.z + dist * Math.sin(ph) * Math.sin(th));
    cam.lookAt(c.x, c.y, c.z); r.render(cena, cam);
    return { nome, url: canvas.toDataURL("image/jpeg", 0.9) };
  });
  r.dispose();
  return saida;
}
// As pranchas num PDF A3 deitado: uma folha por desenho, com o carimbo.
// paginas: [{ titulo, img (dataURL) | imgs [{nome,url}], escala, formato }]
function tpPdfDasPranchas(jsPDF, paginas, info) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a3" });
  const W = 420, H = 297, m = 10, carH = 26;
  const area = { x: m + 4, y: m + 4, w: W - 2 * m - 8, h: H - 2 * m - carH - 10 };
  const total = paginas.length;
  paginas.forEach((pg, i) => {
    if (i) doc.addPage("a3", "landscape");
    doc.setDrawColor(17, 24, 39); doc.setLineWidth(0.5); doc.rect(m, m, W - 2 * m, H - 2 * m);
    const caber = (url, x, y, w, h, fmt) => {
      const p = doc.getImageProperties(url), k = Math.min(w / p.width, h / p.height), iw = p.width * k, ih = p.height * k;
      doc.addImage(url, fmt || "PNG", x + (w - iw) / 2, y + (h - ih) / 2, iw, ih, undefined, "FAST");
    };
    if (pg.img) caber(pg.img, area.x, area.y, area.w, area.h, pg.formato);
    // tabelas (quadro de esquadrias e portões)
    if (pg.tabelas) {
      let y = area.y + 6; const largT = Math.min(area.w, 330);
      for (const tb of pg.tabelas) {
        const n = tb.cab.length, c0 = 20, c1 = 62, resto = (largT - c0 - c1) / Math.max(1, n - 2), xs = [area.x];
        for (let k = 0; k < n; k++) xs.push(xs[k] + (k === 0 ? c0 : k === 1 ? c1 : resto));
        if (y + 16 > area.y + area.h) break;
        doc.setFontSize(11); doc.setTextColor(17, 24, 39); doc.text(String(tb.titulo), area.x, y); y += 3;
        doc.setFillColor(243, 244, 246); doc.rect(area.x, y, largT, 7, "F");
        doc.setFontSize(8.5); doc.setTextColor(55, 65, 81);
        tb.cab.forEach((c, k) => doc.text(String(c), xs[k] + 1.5, y + 4.8));
        y += 7;
        doc.setTextColor(17, 24, 39); doc.setDrawColor(229, 231, 235); doc.setLineWidth(0.2);
        for (const l of tb.linhas) {
          if (y + 6.5 > area.y + area.h) break;
          l.forEach((c, k) => doc.text(String(c), xs[k] + 1.5, y + 4.5, { maxWidth: (xs[k + 1] - xs[k]) - 2 }));
          y += 6.5; doc.line(area.x, y, area.x + largT, y);
        }
        doc.setDrawColor(17, 24, 39); y += 9;
      }
    }
    if (pg.imgs) {
      const cw = area.w / 2, ch = area.h / 2;
      pg.imgs.forEach((im, k) => {
        const x = area.x + (k % 2) * cw, y = area.y + Math.floor(k / 2) * ch;
        caber(im.url, x + 2, y + 2, cw - 4, ch - 10, "JPEG");
        doc.setFontSize(9); doc.setTextColor(75, 85, 99); doc.text(im.nome, x + cw / 2, y + ch - 3, { align: "center" });
      });
    }
    // carimbo
    const cx = W - m - 190, cy = H - m - carH;
    doc.setLineWidth(0.3); doc.line(m, cy, W - m, cy); doc.line(cx, cy, cx, H - m); doc.line(cx + 120, cy, cx + 120, H - m);
    doc.setTextColor(17, 24, 39);
    doc.setFontSize(13); doc.text(String(pg.titulo || ""), cx + 4, cy + 8);
    doc.setFontSize(9); doc.setTextColor(75, 85, 99);
    doc.text(String(info.obra || ""), cx + 4, cy + 14);
    doc.text(String(info.escritorio || ""), cx + 4, cy + 19);
    doc.text(`Escala: ${pg.escala ? "1:" + pg.escala : "sem escala"}`, cx + 124, cy + 8);
    doc.text(`Data: ${info.data || ""}`, cx + 124, cy + 14);
    if (info.etapa) doc.text(`Etapa: ${info.etapa}`, cx + 124, cy + 20);
    if (info.fase) doc.text(`Fase da reforma: ${info.fase}`, cx + 4, cy + 24);
    doc.setFontSize(13); doc.setTextColor(17, 24, 39); doc.text(`${String(i + 1).padStart(2, "0")}/${String(total).padStart(2, "0")}`, W - m - 4, cy + 20, { align: "right" });
    doc.setFontSize(8); doc.setTextColor(107, 114, 128);
    doc.text("Prancha para orçamento, gerada pelo VICKE a partir do desenho. Não substitui o projeto aprovado.", m + 4, cy + 8);
    doc.text("Medidas em metros. Confira as medidas na obra.", m + 4, cy + 13);
  });
  return doc.output("blob");
}

function tpLigarObraEmData(data, projetoId, obraNova, obraAntiga) {
  return { ...data, obras: ((data && data.obras) || []).map((o) => {
    if (obraNova && o.id === obraNova) return { ...o, projetoDesenhoId: projetoId };
    if (obraAntiga && o.id === obraAntiga && o.projetoDesenhoId === projetoId) { const { projetoDesenhoId, ...r } = o; return r; }
    return o;
  }) };
}
// os dois campos (obra e serviço); comNova: oferece "Criar uma obra nova"
function TpVinculos({ data, clienteId, projetoId, obra, servico, onObra, onServico, comNova, compacto }) {
  const obras = tpObrasDoCliente(data, clienteId), servs = tpServicosDoCliente(data, clienteId);
  const lbl = { display: "block", fontSize: compacto ? 12 : 12, fontWeight: 600, color: "#374151", marginBottom: 4 };
  const sel = { width: "100%", boxSizing: "border-box", padding: compacto ? "6px 8px" : "9px 10px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: compacto ? 13 : 14, background: "#fff", fontFamily: "inherit" };
  const obraSel = obras.find((o) => o.id === obra), deOutro = obraSel && obraSel.projetoDesenhoId && obraSel.projetoDesenhoId !== projetoId;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: compacto ? 8 : 12 }}>
      <div>
        <label style={lbl} htmlFor={`tp-vinc-obra${compacto ? "-e" : ""}`}>Obra</label>
        <select id={`tp-vinc-obra${compacto ? "-e" : ""}`} style={sel} value={obra || ""} disabled={!clienteId} onChange={(e) => onObra(e.target.value || null)}>
          <option value="">Não ligar a uma obra</option>
          {comNova && <option value="nova">Criar uma obra nova</option>}
          {obras.map((o) => <option key={o.id} value={o.id}>{o.nome || o.id}{o.projetoDesenhoId && o.projetoDesenhoId !== projetoId ? " (já tem desenho)" : ""}</option>)}
        </select>
        {obra && obra !== "nova" && (
          <div style={{ fontSize: 11.5, color: deOutro ? "#b45309" : "#6b7280", marginTop: 4, lineHeight: 1.4 }}>
            {deOutro ? "Esta obra já recebe outro desenho: ao ligar, ela passa a vir deste. " : ""}O desenho preenche na obra paredes, área, laje, telhado, cômodos e esquadrias (os outros dados da obra ficam como estão).
          </div>
        )}
      </div>
      <div>
        <label style={lbl} htmlFor={`tp-vinc-serv${compacto ? "-e" : ""}`}>Serviço / projeto</label>
        <select id={`tp-vinc-serv${compacto ? "-e" : ""}`} style={sel} value={servico || ""} disabled={!clienteId} onChange={(e) => onServico(e.target.value || null)}>
          <option value="">Não ligar a um serviço</option>
          {servs.map((o) => <option key={o.id} value={o.id}>{tpRotuloServico(o)}</option>)}
        </select>
        {!servs.length && clienteId && <div style={{ fontSize: 11.5, color: "#9ca3af", marginTop: 4 }}>O cliente não tem serviço ou orçamento de projeto.</div>}
      </div>
    </div>
  );
}
// rótulo curto dos vínculos, para as listas
function tpTextoVinculos(p, data) {
  const ob = p.obraId ? ((data && data.obras) || []).find((o) => o.id === p.obraId) : null, sv = p.servicoId ? ((data && data.orcamentosProjeto) || []).find((o) => o.id === p.servicoId) : null;
  return [ob ? `obra ${ob.nome || ""}`.trim() : null, sv ? sv.id : null].filter(Boolean).join(" · ");
}

// ---------- importar IFC (ifc-import.jsx) ----------
// o resultado do leitor vira o desenho do projeto: térreo em paredes/areas,
// os outros em pavimentos; os IfcSpace viram ambientes (contorno detectado
// pelas paredes, como no clique da ferramenta Ambiente)
function tpProjetoDoIfc(res) {
  const pavs = (res && res.pavimentos) || [];
  const comAmb = pavs.map((p) => {
    const ambs = [];
    const area = (pts) => { let A = 0; for (let i = 0; i < pts.length; i++) { const q = pts[i], r = pts[(i + 1) % pts.length]; A += q.x * r.y - r.x * q.y; } return Math.abs(A) / 2; };
    for (const e of p.espacos || []) {
      // contorno do próprio IfcSpace (ambientes integrados ficam separados, como no arquivo);
      // sem ele, o contorno pelas paredes (como o clique da ferramenta Ambiente)
      if (e.pts && e.pts.length >= 3 && area(e.pts) > 0.5) { ambs.push({ tipo: "ambiente", id: tpNovoIdAmb(), nome: e.nome, ponto: e.ponto, pts: e.pts, ...(e.fase ? { fase: e.fase } : {}) }); continue; }
      if (ambs.some((a) => tpDentroPoli(e.ponto, a.pts))) continue;
      let r = null; try { r = tpDetectarAmbiente(p.paredes, e.ponto, (p.areas || []).filter((x) => x.tipo === "separador" && x.pts && x.pts.length >= 2).map((x) => ({ a: x.pts[0], b: x.pts[1] }))); } catch (err) { r = null; }
      if (!r || r.aberto || !r.pts || r.pts.length < 3) continue;
      ambs.push({ tipo: "ambiente", id: tpNovoIdAmb(), nome: e.nome, ponto: e.ponto, pts: r.pts, ...(e.fase ? { fase: e.fase } : {}) });
    }
    return { id: p.id, nome: p.nome, nivel: p.nivel, paredes: p.paredes, areas: [...(p.areas || []), ...ambs] };
  });
  if (!comAmb.length) return {};
  const t = comAmb[0];
  return comAmb.length > 1 ? { paredes: t.paredes, areas: t.areas, pavimentos: comAmb } : { paredes: t.paredes, areas: t.areas };
}
// campo "Começar de um arquivo IFC": lê, mostra o que achou; onLido(res | null, nomeArquivo)
function TpCampoIfc({ res, onLido }) {
  const [lendo, setLendo] = useState(false), [erro, setErro] = useState("");
  const ler = (file) => {
    if (!file) return; setErro(""); setLendo(true);
    const fr = new FileReader();
    fr.onerror = () => { setLendo(false); setErro("Não consegui abrir o arquivo."); };
    fr.onload = () => {
      // deixa a tela mostrar "Lendo…" antes do trabalho pesado
      setTimeout(() => {
        let r = null; try { r = tpLerIfc(String(fr.result || "")); } catch (err) { r = { erro: "O arquivo não pôde ser lido como IFC." }; }
        setLendo(false);
        if (!r || r.erro) { setErro((r && r.erro) || "O arquivo não pôde ser lido como IFC."); onLido(null); return; }
        onLido(r, file.name.replace(/\.ifc$/i, ""));
      }, 30);
    };
    fr.readAsText(file, "ISO-8859-1");
  };
  const R = res && res.resumo, plur = (n, um, v) => `${n} ${n === 1 ? um : v}`;
  return (
    <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 4 }}>Começar de um arquivo IFC <span style={{ fontWeight: 400, color: "#6b7280" }}>(opcional)</span></div>
      <label style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 40, border: "1px dashed #c3c9d2", borderRadius: 8, fontSize: 13, color: lendo ? "#6b7280" : TP_AZUL, cursor: lendo ? "wait" : "pointer", background: "#fafbfc" }}>
        <input type="file" accept=".ifc,.IFC" style={{ display: "none" }} disabled={lendo} onChange={(e) => { ler(e.target.files && e.target.files[0]); e.target.value = ""; }} />
        {lendo ? "Lendo o arquivo…" : R ? "Trocar o arquivo IFC" : "Escolher arquivo .ifc (Revit, ArchiCAD…)"}
      </label>
      {erro && <div style={{ fontSize: 12, color: "#b91c1c", marginTop: 6 }}>{erro}</div>}
      {R && (
        <div style={{ marginTop: 8, background: "#f6f9ff", border: "1px solid #dbe7ff", borderRadius: 8, padding: "8px 10px", fontSize: 12.5, color: "#1f2937", lineHeight: 1.5 }}>
          <div style={{ fontWeight: 600 }}>{R.schema}{R.programa ? ` · ${R.programa.split(" - ")[0].slice(0, 40)}` : ""}</div>
          <div>{plur(R.pavimentos, "pavimento", "pavimentos")} · {plur(R.paredes, "parede", "paredes")} · {plur(R.portas, "porta", "portas")} · {plur(R.janelas, "janela", "janelas")}{R.vaos ? ` · ${plur(R.vaos, "vão", "vãos")}` : ""} · {plur(R.lajes, "laje", "lajes")} · {plur(R.ambientes, "ambiente", "ambientes")}</div>
          {(res.avisos || []).length > 0 && <ul style={{ margin: "4px 0 0", paddingLeft: 16, color: "#6b7280", fontSize: 12 }}>{res.avisos.map((a, i) => <li key={i}>{a}</li>)}</ul>}
          <button type="button" onClick={() => onLido(null)} style={{ marginTop: 6, background: "none", border: "none", padding: 0, color: "#b91c1c", fontSize: 12, cursor: "pointer" }}>Não usar o arquivo</button>
        </div>
      )}
    </div>
  );
}

function TesteProjeto({ data, usuario, save }) {
  const empresaId = usuario?.empresa_id;
  const [projetos, setProjetos] = useState(() => tpLer(empresaId));
  const [abertoId, setAbertoId] = useState(null);
  const [novo, setNovo] = useState(null);       // { nome, clienteId } enquanto o formulário está aberto
  const [excluir, setExcluir] = useState(null); // projeto aguardando confirmação
  const [busca, setBusca] = useState("");
  useEffect(() => { let vivo = true; tpSincronizar(empresaId).then((l) => { if (vivo) setProjetos(l); }); return () => { vivo = false; }; }, [empresaId]);

  const clientes = (data?.clientes || []).slice().sort((a, b) => String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR"));
  const nomeCliente = (id) => (clientes.find((c) => c.id === id) || {}).nome || "";

  const aberto = projetos.find((p) => p.id === abertoId);
  if (aberto) {
    return (
      <TpEditor key={aberto.id} projeto={aberto} nomeCliente={nomeCliente(aberto.clienteId)} data={data} save={save}
        onAlterar={(p) => setProjetos(tpSalvarProjeto(empresaId, p))}
        onVoltar={() => { setProjetos(tpLer(empresaId)); setAbertoId(null); }} />
    );
  }

  const criar = () => {
    const nome = String(novo.nome || "").trim();
    if (!nome || !novo.clienteId) return;
    const agora = new Date().toISOString();
    const p = { id: "tp_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), nome, clienteId: novo.clienteId, paredes: [], criadoEm: agora, atualizadoEm: agora, ...(novo.ifc ? tpProjetoDoIfc(novo.ifc) : {}), ...(novo.servico ? { servicoId: novo.servico } : {}) };
    if (novo.vars) p.orcamento = novo.vars;
    if (novo.obra === "nova" && data && save) {
      const obra = tpObraDoProjeto(p); p.obraId = obra.id;
      save({ ...data, obras: [...(data.obras || []), obra] });
    } else if (novo.obra && data && save) { p.obraId = novo.obra; save(tpVarsEmData(tpLigarObraEmData(data, p.id, novo.obra, null), novo.obra, novo.vars)); }
    // base = o que está gravado agora, não a lista lida ao abrir a tela: outra
    // aba pode ter desenhado nesse meio-tempo (igual a TpProjetosDoCliente)
    setProjetos(tpSalvarProjeto(empresaId, p, 0));
    setNovo(null); setAbertoId(p.id);
  };

  const filtrados = projetos.filter((p) => {
    const q = busca.trim().toLowerCase();
    return !q || p.nome.toLowerCase().includes(q) || nomeCliente(p.clienteId).toLowerCase().includes(q);
  });
  const dataBR = (iso) => { try { return new Date(iso).toLocaleDateString("pt-BR"); } catch { return ""; } };

  const btn = { padding: "8px 14px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#111827", fontSize: 14, fontWeight: 500, cursor: "pointer", minHeight: 38 };
  const btnAzul = { ...btn, background: TP_AZUL, borderColor: TP_AZUL, color: "#fff" };
  const lbl = { display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 4 };
  const inp = { width: "100%", boxSizing: "border-box", padding: "9px 10px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, background: "#fff" };
  const fundo = { position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 };
  const caixa = { background: "#fff", borderRadius: 12, padding: 20, width: "100%", maxWidth: 440, maxHeight: "calc(100vh - 32px)", overflowY: "auto", boxSizing: "border-box", boxShadow: "0 10px 30px rgba(0,0,0,0.2)" };

  return (
    <div style={{ maxWidth: VK_PAGINA_MAX, margin: 0, display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 700, color: "#111827" }}>Projetar</div>
          <div style={{ fontSize: 13, color: "#6b7280", marginTop: 2 }}>Projetos desenhados no VICKE. Fase de teste.</div>
          <TpEstadoServidor />
        </div>
        <button style={btnAzul} onClick={() => setNovo({ nome: "", clienteId: "", obra: "nova", servico: null, vars: { ...TP_ORC_PADRAO } })}>+ Novo projeto</button>
      </div>

      {projetos.length > 0 && (
        <input style={inp} placeholder="Buscar por projeto ou cliente" value={busca} onChange={(e) => setBusca(e.target.value)} />
      )}

      {projetos.length === 0 ? (
        <div style={{ background: "#fff", border: "1px dashed #d1d5db", borderRadius: 12, padding: "36px 20px", textAlign: "center" }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: "#111827" }}>Nenhum projeto ainda</div>
          <div style={{ fontSize: 13, color: "#6b7280", margin: "6px 0 14px" }}>Crie um projeto, escolha o cliente e comece a traçar as paredes.</div>
          <button style={btnAzul} onClick={() => setNovo({ nome: "", clienteId: "", obra: "nova", servico: null, vars: { ...TP_ORC_PADRAO } })}>+ Novo projeto</button>
        </div>
      ) : (
        <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, overflow: "hidden" }}>
          {filtrados.map((p, i) => (
            <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", borderTop: i ? "1px solid #f0f2f5" : "none" }}>
              <button onClick={() => setAbertoId(p.id)} style={{ flex: 1, minWidth: 0, textAlign: "left", background: "none", border: "none", padding: 0, cursor: "pointer" }}>
                <div style={{ fontSize: 15, fontWeight: 600, color: "#111827", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.nome}</div>
                <div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>
                  {nomeCliente(p.clienteId) || "Cliente não encontrado"} · {(p.paredes || []).length} parede{(p.paredes || []).length === 1 ? "" : "s"} · {dataBR(p.atualizadoEm)}{tpTextoVinculos(p, data) ? ` · ${tpTextoVinculos(p, data)}` : ""}
                </div>
              </button>
              <button style={{ ...btn, padding: "6px 10px", minHeight: 32, fontSize: 13 }} onClick={() => setAbertoId(p.id)}>Abrir</button>
              <button style={{ ...btn, padding: "6px 10px", minHeight: 32, fontSize: 13, color: "#b91c1c" }} onClick={() => setExcluir(p)}>Excluir</button>
            </div>
          ))}
          {filtrados.length === 0 && <div style={{ padding: 16, fontSize: 13, color: "#6b7280" }}>Nenhum projeto com esse nome ou cliente.</div>}
        </div>
      )}

      {novo && (
        <div style={fundo}>
          <div style={caixa} role="dialog" aria-modal="true">
            <div style={{ fontSize: 17, fontWeight: 700, color: "#111827", marginBottom: 14 }}>Novo projeto</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <label style={lbl} htmlFor="tp-novo-nome">Nome do projeto</label>
                <input id="tp-novo-nome" style={inp} autoFocus placeholder="Digite o nome" value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />
              </div>
              <div>
                <label style={lbl} htmlFor="tp-novo-cliente">Cliente</label>
                <select id="tp-novo-cliente" style={inp} value={novo.clienteId} onChange={(e) => setNovo({ ...novo, clienteId: e.target.value, obra: tpObrasDoCliente(data, e.target.value).length ? "" : "nova", servico: null })}>
                  <option value="">Escolha o cliente</option>
                  {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
                {clientes.length === 0 && <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>Nenhum cliente cadastrado. Cadastre em Clientes primeiro.</div>}
              </div>
              <TpCampoIfc res={novo.ifc} onLido={(r, nomeArq) => setNovo((n) => ({ ...n, ifc: r || null, nome: r && !String(n.nome || "").trim() && nomeArq ? nomeArq : n.nome,
                vars: r && r.quantidades && r.quantidades.tipologia ? { ...(n.vars || TP_ORC_PADRAO), tipologia: r.quantidades.tipologia } : n.vars }))} />
              <TpVinculos comNova data={data} clienteId={novo.clienteId} projetoId={null} obra={novo.obra} servico={novo.servico}
                onObra={(v) => setNovo((n) => ({ ...n, obra: v, vars: v && v !== "nova" ? tpVarsDaObra((data.obras || []).find((o) => o.id === v)) : n.vars }))} onServico={(v) => setNovo((n) => ({ ...n, servico: v }))} />
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 2 }}>Variáveis do orçamento da obra</div>
                <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 8 }}>Cada uma muda o orçamento. Dá para mudar depois, no painel Obra do projeto.</div>
                <TpVariaveisOrcamento v={novo.vars} onChange={(v) => setNovo((n) => ({ ...n, vars: v }))} />
              </div>
              {novo.obra === "nova" && <div style={{ fontSize: 12, color: "#6b7280", marginTop: -6 }}>A obra <strong>{String(novo.nome || "").trim() || "com o nome do projeto"}</strong> é criada nas Obras do cliente, para o orçamento de obra.</div>}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
              <button style={btn} onClick={() => setNovo(null)}>Cancelar</button>
              <button style={{ ...btnAzul, opacity: String(novo.nome || "").trim() && novo.clienteId ? 1 : 0.5 }} disabled={!String(novo.nome || "").trim() || !novo.clienteId} onClick={criar}>Criar e projetar</button>
            </div>
          </div>
        </div>
      )}

      {excluir && (
        <div style={fundo}>
          <div style={caixa} role="dialog" aria-modal="true">
            <div style={{ fontSize: 17, fontWeight: 700, color: "#111827" }}>Excluir projeto?</div>
            <div style={{ fontSize: 14, color: "#374151", margin: "8px 0 18px" }}>"{excluir.nome}" e todo o desenho serão apagados.</div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button style={btn} onClick={() => setExcluir(null)}>Cancelar</button>
              <button style={{ ...btn, background: "#b91c1c", borderColor: "#b91c1c", color: "#fff" }} onClick={() => { const id = excluir.id; setProjetos(tpLer(empresaId).filter((p) => p.id !== id)); tpApagarProjeto(empresaId, id).then(setProjetos); setExcluir(null); }}>Excluir</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ───────────────────────────────────────────────────────────────
// Dentro do cliente (aba Projetos): os desenhos daquele cliente, com
// abrir, excluir e novo desenho já vinculado a ele. Mesmo armazenamento
// da tela Projetar (localStorage por empresa) — um projeto criado
// lá aparece aqui e vice-versa. Só aparece para a empresa piloto.
// ───────────────────────────────────────────────────────────────
const TP_EMPRESA_PILOTO = "emp_padovan-arquitetos_moebj62t";
function tpEmpresaAtual() {
  try { return (JSON.parse(localStorage.getItem("vicke-user") || "{}") || {}).empresa_id || ""; } catch { return ""; }
}

// servico: dentro da página do serviço, só os desenhos ligados a ele (e o novo já nasce ligado)
// obra: só os desenhos ligados a esta obra (o card Projeto da obra)
function TpProjetosDoCliente({ cliente, data, save, servico, obra }) {
  const empresaId = tpEmpresaAtual();
  const [todos, setTodos] = useState(() => tpLer(empresaId));
  const [abertoId, setAbertoId] = useState(null);
  const [novoNome, setNovoNome] = useState(null);  // string enquanto a janela está aberta
  const [obraNovo, setObraNovo] = useState("nova");
  const [servNovo, setServNovo] = useState(null);
  const [ligandoExistente, setLigandoExistente] = useState(false);
  const [ifcNovo, setIfcNovo] = useState(null); // resultado do IFC escolhido na janela de novo projeto
  const [varsNovo, setVarsNovo] = useState(null); // variáveis do orçamento da obra do projeto novo
  const [excluir, setExcluir] = useState(null);
  useEffect(() => { if (empresaId !== TP_EMPRESA_PILOTO) return; let vivo = true; tpSincronizar(empresaId).then((l) => { if (vivo) setTodos(l); }); return () => { vivo = false; }; }, [empresaId]);
  if (empresaId !== TP_EMPRESA_PILOTO || !cliente) return null;

  const doCliente = todos.filter((p) => p.clienteId === cliente.id);
  const meus = obra ? doCliente.filter((p) => p.obraId === obra.id || (obra.projetoDesenhoId && p.id === obra.projetoDesenhoId))
    : servico ? doCliente.filter((p) => p.servicoId === servico.id) : doCliente;
  const aberto = meus.find((p) => p.id === abertoId);
  const abrirNovo = () => { setNovoNome(""); setObraNovo(obra ? obra.id : tpObrasDoCliente(data, cliente.id).length ? "" : "nova"); setServNovo(servico ? servico.id : null); setVarsNovo(obra ? tpVarsDaObra(obra) : { ...TP_ORC_PADRAO }); };

  const btn = { padding: "8px 14px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#111827", fontSize: 14, fontWeight: 500, cursor: "pointer", minHeight: 38, fontFamily: "inherit" };
  const btnAzul = { ...btn, background: TP_AZUL, borderColor: TP_AZUL, color: "#fff" };
  const fundo = { position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 };
  const caixa = { background: "#fff", borderRadius: 12, padding: 20, width: "100%", maxWidth: 440, maxHeight: "calc(100vh - 32px)", overflowY: "auto", boxSizing: "border-box", boxShadow: "0 10px 30px rgba(0,0,0,0.2)" };
  const dataBR = (iso) => { try { return new Date(iso).toLocaleDateString("pt-BR"); } catch { return ""; } };

  if (aberto) {
    return (
      <TpEditor key={aberto.id} projeto={aberto} nomeCliente={cliente.nome} data={data} save={save}
        onAlterar={(p) => setTodos(tpSalvarProjeto(empresaId, p))}
        onVoltar={() => { setTodos(tpLer(empresaId)); setAbertoId(null); }} />
    );
  }

  const criar = () => {
    const nome = String(novoNome || "").trim(); if (!nome) return;
    const agora = new Date().toISOString();
    const p = { id: "tp_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), nome, clienteId: cliente.id, paredes: [], criadoEm: agora, atualizadoEm: agora, ...(ifcNovo ? tpProjetoDoIfc(ifcNovo) : {}), ...(servNovo ? { servicoId: servNovo } : {}) };
    if (varsNovo) p.orcamento = varsNovo;
    if (obraNovo === "nova" && data && save) {
      const obra = tpObraDoProjeto(p); p.obraId = obra.id;
      save({ ...data, obras: [...(data.obras || []), obra] });
    } else if (obraNovo && data && save) { p.obraId = obraNovo; save(tpVarsEmData(tpLigarObraEmData(data, p.id, obraNovo, null), obraNovo, varsNovo)); }
    setTodos(tpSalvarProjeto(empresaId, p, 0));
    setNovoNome(null); setIfcNovo(null); setAbertoId(p.id);
  };

  return (
    <div style={{ marginTop: 20, background: "#fff", border: "1.5px solid rgba(38,36,33,0.16)", borderRadius: 16, padding: 16 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between", marginBottom: meus.length ? 10 : 0 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>{obra ? "Desenhos desta obra (Projetar)" : servico ? "Desenhos deste serviço" : "Projetos desenhados"} <span style={{ fontSize: 11, fontWeight: 600, color: TP_AZUL, background: "#eef5ff", borderRadius: 999, padding: "2px 8px", marginLeft: 6 }}>teste</span></div>
          <div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>{meus.length ? `${meus.length} projeto${meus.length === 1 ? "" : "s"}` : "Nenhum desenho para este cliente ainda."}</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {servico && doCliente.some((p) => p.servicoId !== servico.id) && <button style={btn} onClick={() => setLigandoExistente(true)}>Ligar desenho existente</button>}
          {obra && doCliente.some((p) => p.obraId !== obra.id) && <button style={btn} onClick={() => setLigandoExistente(true)}>Ligar desenho existente</button>}
          <button style={btnAzul} onClick={abrirNovo}>+ Novo projeto</button>
        </div>
      </div>
      {ligandoExistente && obra && !servico && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", margin: "4px 0 10px" }}>
          <select aria-label="Desenho do cliente" defaultValue="" style={{ flex: "1 1 220px", padding: "8px 10px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, background: "#fff", fontFamily: "inherit" }}
            onChange={(e) => { const p = doCliente.find((x) => x.id === e.target.value); if (!p) return; if (save) save(tpLigarObraEmData(data, p.id, obra.id, p.obraId || null)); setTodos(tpSalvarProjeto(empresaId, { ...p, obraId: obra.id })); setLigandoExistente(false); }}>
            <option value="" disabled>Escolha o desenho</option>
            {doCliente.filter((p) => p.obraId !== obra.id).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
          <button style={btn} onClick={() => setLigandoExistente(false)}>Cancelar</button>
        </div>
      )}
      {ligandoExistente && servico && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", margin: "4px 0 10px" }}>
          <select aria-label="Desenho do cliente" defaultValue="" style={{ flex: "1 1 220px", padding: "8px 10px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, background: "#fff", fontFamily: "inherit" }}
            onChange={(e) => { const p = doCliente.find((x) => x.id === e.target.value); if (!p) return; setTodos(tpSalvarProjeto(empresaId, { ...p, servicoId: servico.id })); setLigandoExistente(false); }}>
            <option value="" disabled>Escolha o desenho</option>
            {doCliente.filter((p) => p.servicoId !== servico.id).map((p) => <option key={p.id} value={p.id}>{p.nome}{p.servicoId ? ` (hoje em ${p.servicoId})` : ""}</option>)}
          </select>
          <button style={btn} onClick={() => setLigandoExistente(false)}>Cancelar</button>
        </div>
      )}
      {meus.map((p, i) => (
        <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 0", borderTop: "1px solid #f0f2f5" }}>
          <button onClick={() => setAbertoId(p.id)} style={{ flex: 1, minWidth: 0, textAlign: "left", background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit" }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: "#111827", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.nome}</div>
            <div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>{(p.paredes || []).length} parede{(p.paredes || []).length === 1 ? "" : "s"} · {dataBR(p.atualizadoEm)}{tpTextoVinculos(p, data) ? ` · ${tpTextoVinculos(p, data)}` : ""}</div>
          </button>
          <button style={{ ...btn, padding: "6px 10px", minHeight: 32, fontSize: 13 }} onClick={() => setAbertoId(p.id)}>Abrir</button>
          <button style={{ ...btn, padding: "6px 10px", minHeight: 32, fontSize: 13, color: "#b91c1c" }} onClick={() => setExcluir(p)}>Excluir</button>
        </div>
      ))}

      {novoNome !== null && (
        <div style={fundo}>
          <div style={caixa} role="dialog" aria-modal="true">
            <div style={{ fontSize: 17, fontWeight: 700, color: "#111827" }}>Novo projeto</div>
            <div style={{ fontSize: 13, color: "#6b7280", margin: "4px 0 14px" }}>Cliente: {cliente.nome}</div>
            <label htmlFor="tp-cli-nome" style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 4 }}>Nome do projeto</label>
            <input id="tp-cli-nome" autoFocus value={novoNome} onChange={(e) => setNovoNome(e.target.value)} placeholder="Digite o nome"
              onKeyDown={(e) => { if (e.key === "Enter") criar(); }}
              style={{ width: "100%", boxSizing: "border-box", padding: "9px 10px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14 }} />
            <div style={{ marginTop: 12 }}><TpCampoIfc res={ifcNovo} onLido={(r, nomeArq) => { setIfcNovo(r || null); if (r && !String(novoNome || "").trim() && nomeArq) setNovoNome(nomeArq); if (r && r.quantidades && r.quantidades.tipologia) setVarsNovo((v) => ({ ...(v || TP_ORC_PADRAO), tipologia: r.quantidades.tipologia })); }} /></div>
            <div style={{ marginTop: 12 }}>
              <TpVinculos comNova data={data} clienteId={cliente.id} projetoId={null} obra={obraNovo} servico={servNovo}
                onObra={(v) => { setObraNovo(v); if (v && v !== "nova") setVarsNovo(tpVarsDaObra((data.obras || []).find((o) => o.id === v))); }} onServico={setServNovo} />
              {obraNovo === "nova" && <div style={{ fontSize: 12, color: "#6b7280", marginTop: 6 }}>A obra <strong>{String(novoNome || "").trim() || "com o nome do projeto"}</strong> é criada nas Obras deste cliente, para o orçamento de obra.</div>}
            </div>
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 2 }}>Variáveis do orçamento da obra</div>
              <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 8 }}>Cada uma muda o orçamento. Dá para mudar depois, no painel Obra do projeto.</div>
              <TpVariaveisOrcamento v={varsNovo} onChange={setVarsNovo} />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
              <button style={btn} onClick={() => { setNovoNome(null); setIfcNovo(null); }}>Cancelar</button>
              <button style={{ ...btnAzul, opacity: String(novoNome).trim() ? 1 : 0.5 }} disabled={!String(novoNome).trim()} onClick={criar}>Criar e projetar</button>
            </div>
          </div>
        </div>
      )}

      {excluir && (
        <div style={fundo}>
          <div style={caixa} role="dialog" aria-modal="true">
            <div style={{ fontSize: 17, fontWeight: 700, color: "#111827" }}>Excluir projeto?</div>
            <div style={{ fontSize: 14, color: "#374151", margin: "8px 0 18px" }}>"{excluir.nome}" e todo o desenho serão apagados.</div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button style={btn} onClick={() => setExcluir(null)}>Cancelar</button>
              <button style={{ ...btn, background: "#b91c1c", borderColor: "#b91c1c", color: "#fff" }} onClick={() => { const id = excluir.id; setTodos(tpLer(empresaId).filter((p) => p.id !== id)); tpApagarProjeto(empresaId, id).then(setTodos); setExcluir(null); }}>Excluir</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
