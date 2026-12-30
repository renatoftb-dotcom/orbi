// eletrico.jsx — projeto elétrico do Projetar, etapa 1: a carga de cada ponto e a
// divisão dos circuitos (NBR 5410:2004; resumo em Claude outputs/Normas NBRs).
// JS puro: usa as funções tp* de teste-projeto.jsx. Cabo, disjuntor, DR/DPS e
// eletroduto são a etapa seguinte. Testes: node eletrico.test.mjs
//
// pavs = [{ id, nome, paredes, areas }]; cfg = projeto.eletrico (só o que mudou do padrão).

const EL_PADRAO = { chuveiro: "eletrico", chuveiroW: 7500, carro: false, carroW: 7400, solar: false, avulsas: [], circ: {}, pot: {} };
const elConfig = (c) => ({ ...EL_PADRAO, ...(c || {}), avulsas: (c && c.avulsas) || [], circ: (c && c.circ) || {}, pot: (c && c.pot) || {} });
// limites da divisão: luz e tomadas em 127 V; 2.000 VA dá 15,7 A (cabo de 2,5 mm²)
const EL_LIM = { luz: { va: 1200, pts: Infinity }, tug: { va: 2000, pts: 10 }, tug2: { va: 3000, pts: 10 } };
// Carga de cada aparelho (VA). É valor usual de catálogo, não da norma: a etiqueta do
// aparelho manda, e o usuário ajusta no ponto. Sem valor aqui, vale o mínimo da norma.
const EL_APARELHO_VA = { geladeira: 500, freezer: 500, maquina: 1000, lava_loucas: 1500, microondas: 1500, secadora: 2000, adega: 200, coifa: 300, forno: 3000 };
const EL_BANHEIROS = ["wc", "wcSuite", "wcSuiteMaster", "lavabo", "lavaboLazer"], EL_MOLHADOS = ["cozinha", "lavanderia", "areaLazer"];
const elNomeV = (V) => (V === 220 ? "220 V" : "127 V");

// Split: consumo pela capacidade (média dos catálogos usados nos projetos do escritório)
function elVaAr(btu) {
  const T = [[7000, 750], [9000, 950], [12000, 1390], [18000, 2350], [24000, 2900], [30000, 3510], [36000, 4200]], b = +btu || 9000;
  if (b <= T[0][0]) return T[0][1]; for (let k = 1; k < T.length; k++) if (b <= T[k][0]) { const [a, x] = T[k - 1], [c, y] = T[k]; return Math.round((x + (y - x) * (b - a) / (c - a)) / 10) * 10; }
  return Math.round(b * 4200 / 36000 / 10) * 10;
}
// o que o aparelho puxa: { nome, va, proprio } ou null (vale o mínimo da norma)
function elAparelho(p, req) {
  const mo = tpModeloDe(p) || {}, nome = tpPecaDef(p.peca).nome, para = req.para || "";
  if (/coifa/.test(para) || p.peca === "coifa") return { nome: "Coifa", va: EL_APARELHO_VA.coifa };
  if (/micro/.test(para) || p.peca === "microondas") return { nome: "Micro-ondas", va: EL_APARELHO_VA.microondas };
  if (/secadora/.test(para) || p.peca === "secadora") return { nome: "Secadora", va: EL_APARELHO_VA.secadora };
  if (p.peca === "cooktop") return mo.ind ? { nome: "Cooktop elétrico", va: mo.w || 7000, proprio: true } : { nome: "Cooktop a gás", va: 100 };
  if (p.peca === "forno" || p.peca === "torre_forno") return mo.gas ? { nome: "Forno a gás", va: 100 } : { nome: para && para !== "forno" ? para[0].toUpperCase() + para.slice(1) : "Forno elétrico", va: EL_APARELHO_VA.forno, proprio: true };
  if (p.peca === "fogao") return { nome: "Fogão", va: 100 };
  if (p.peca === "maquina") return mo.id === "lavaseca" ? { nome: "Lava e seca", va: 2200, proprio: true } : { nome: "Máquina de lavar", va: EL_APARELHO_VA.maquina };
  if (EL_APARELHO_VA[p.peca]) return { nome, va: EL_APARELHO_VA[p.peca] };
  return null;
}

// Todas as cargas da casa. → [{ k, tipo: "luz"|"tug"|"tue", V, va, nome, onde, zona, pav, i: [índices em areas], pts, molhado, dr, amb }]
// k é estável (pavimento + id do elemento): os ajustes do usuário ficam presos nele.
function elCargas(pavs, conf) {
  const cfg = elConfig(conf), out = [], casa = (pavs || []).length > 1;
  for (const pv of pavs || []) {
    const areas = pv.areas || [], paredes = pv.paredes || [], sufixo = casa ? ` (${pv.nome || "pavimento"})` : "";
    const ambs = areas.map((a, i) => ({ a, i, id: tpComodoDoNome(a.nome || "") })).filter(({ a }) => a.tipo === "ambiente" && a.pts && a.pts.length >= 3 && !a.aberto);
    const chAmb = (o) => `${pv.id}|${o.a.id || "amb" + o.i}`, noAmb = (a) => { const n = a.ang != null ? { x: Math.cos(+a.ang) * 0.06, y: Math.sin(+a.ang) * 0.06 } : { x: 0, y: 0 }; return ambs.find((o) => a.amb && o.a.id === a.amb) || ambs.find((o) => tpDentroPoli({ x: a.x + n.x, y: a.y + n.y }, o.a.pts)) || null; };
    const soma = (c) => { const p = cfg.pot[c.k]; if (p > 0) { c.va = Math.round(p); c.ajustada = true; } c.onde = (c.onde || "") + sufixo; out.push({ pav: pv.id, i: [], pts: 1, ...c }); };
    // luz: uma carga por cômodo, a maior entre a soma das luminárias e o mínimo da norma
    const luzes = areas.map((a, i) => ({ a, i })).filter(({ a }) => a.tipo === "luz"), porAmb = new Map();
    for (const l of luzes) { const o = l.a.externa ? null : noAmb(l.a), k = o ? chAmb(o) : `${pv.id}|fora`; if (!porAmb.has(k)) porAmb.set(k, { o, l: [] }); porAmb.get(k).l.push(l); }
    for (const [k, { o, l }] of porAmb) {
      const s = l.reduce((t, { a }) => t + (+a.va || 0), 0), min = o ? tpVaIluminacao(tpAreaPoli(o.a.pts)) : 0, ext = !o || tpAmbienteExterno(o.a);
      soma({ k: "luz|" + k, tipo: "luz", V: 127, va: Math.max(Math.round(s), min), nome: "Iluminação", onde: o ? o.a.nome || "Ambiente" : "Área externa", zona: ext ? "externa" : "casa", i: l.map((q) => q.i), pts: l.length, amb: o ? chAmb(o) : null,
        dr: !!o && areas.some((p) => p.tipo === "peca" && p.peca === "chuveiro" && tpDentroPoli(tpCentro(tpPecaContorno(p)), o.a.pts)), minimo: min > s });
    }
    // que aparelho cada caixa atende (a caixa mais perto dele, na tensão e na altura certas)
    const caixas = areas.map((a, i) => ({ a, i })).filter(({ a }) => a.tipo === "tomada" || (a.tipo === "interruptor" && a.tom)), serve = new Map();
    for (const p of areas.flatMap((a) => (a.tipo === "peca" ? [a, ...tpSubPecas(a)] : []))) for (const q of tpTomadasDe(p) || []) {
      const ap = p.peca === "chuveiro" ? { nome: "Chuveiro", chuveiro: true } : elAparelho(p, q); if (!ap) continue; const v = q.it.t220 ? 220 : 127, c = tpCentro(tpPecaContorno(p));
      const bons = caixas.filter(({ a }) => a.tipo === "tomada" && a.itens && (v === 220 ? a.itens.t220 : a.itens.t20 || (!q.it.t20 && a.itens.t10)) && q.alts.includes(a.alt || "baixa") && tpAtendePeca(a, p, paredes)).sort((x, y) => Math.hypot(x.a.x - c.x, x.a.y - c.y) - Math.hypot(y.a.x - c.x, y.a.y - c.y));
      const livre = bons.find(({ i }) => !serve.has(i + "|" + v)) || null; if (livre) serve.set(livre.i + "|" + v, ap);
    }
    // tomadas: uma carga por caixa e por tensão (caixa dupla é um ponto só)
    const doComodo = new Map();
    for (const { a, i } of caixas) {
      const it = a.tipo === "interruptor" ? { t10: 1 } : a.itens || {}, o = a.externa ? null : noAmb(a), id = o ? o.id : null, ch = o ? chAmb(o) : `${pv.id}|fora`;
      for (const V of [127, 220]) {
        if (!(V === 220 ? it.t220 : it.t10 || it.t20)) continue;
        const k = `tom|${pv.id}|${a.id || "i" + i}|${V}`, ap = serve.get(i + "|" + V) || (a.chuveiro && V === 220 ? { nome: "Chuveiro", chuveiro: true } : null);
        const base = { k, V, onde: o ? o.a.nome || "Ambiente" : "Área externa", i: [i], amb: o ? ch : null, molhado: EL_MOLHADOS.includes(id), dr: !o || EL_BANHEIROS.includes(id) || EL_MOLHADOS.includes(id) || id === "garagem" || tpAmbienteExterno(o.a) };
        if (ap && ap.chuveiro) { if (cfg.chuveiro === "eletrico") soma({ ...base, tipo: "tue", nome: "Chuveiro", va: cfg.chuveiroW, chuveiro: true, dr: true }); continue; }
        const zona = EL_MOLHADOS.includes(id) ? (V === 220 ? "molhada" : "m:" + ch) : EL_BANHEIROS.includes(id) ? "banheiros" : !o || id === "garagem" || tpAmbienteExterno(o.a) ? "externa" : TP_DORMITORIOS.includes(id) || /^closet/.test(id || "") ? "quartos" : "social";
        const va0 = cfg.pot[k] > 0 ? cfg.pot[k] : ap ? ap.va : 0, propria = !!ap && (ap.proprio || va0 / V > 10 + 1e-9);   // NBR 5410, 9.5.3.1: acima de 10 A, circuito próprio
        if (propria || (!ap && va0 / V > 10 + 1e-9)) { soma({ ...base, tipo: "tue", nome: ap ? ap.nome : "Tomada de uso específico", va: va0 }); continue; }
        // 600 VA nos três primeiros pontos de cozinha, serviço e banheiro; 100 VA nos demais
        const nj = doComodo.get(ch) || 0; doComodo.set(ch, nj + 1); const min = (EL_MOLHADOS.includes(id) || EL_BANHEIROS.includes(id)) && nj < 3 ? 600 : 100;
        soma({ ...base, tipo: "tug", nome: ap ? ap.nome : "Tomada", va: Math.max(min, ap ? ap.va : 0), zona });
      }
    }
    for (const [i, a] of areas.entries()) if (a.tipo === "ar") { const o = noAmb(a); soma({ k: `ar|${pv.id}|${a.id || "i" + i}`, tipo: "tue", V: 220, va: elVaAr(a.btu), nome: `Ar-condicionado${a.btu ? ` ${tpFmt(+a.btu, 0)} BTU/h` : ""}`, onde: o ? o.a.nome || "Ambiente" : "", i: [i] }); }
    // portão automatizado: ponto de força próprio
    paredes.forEach((w) => (w.ab || []).forEach((o) => { if (o.motor && tpEsq(o.tipo).cat === "G" && o.tipo !== "grade_fixa") soma({ k: `portao|${pv.id}|${o.id}`, tipo: "tue", V: 220, va: 600, nome: "Motor do portão", onde: "", dr: true }); }));
  }
  if (cfg.carro) out.push({ k: "carro", tipo: "tue", V: 220, va: cfg.pot.carro > 0 ? cfg.pot.carro : cfg.carroW, nome: "Carregador de carro elétrico", onde: "", i: [], pts: 1, dr: true });
  if (cfg.solar) out.push({ k: "solar", tipo: "tue", V: 220, va: 0, nome: "Espera para energia solar", onde: "", i: [], pts: 1, gera: true });
  cfg.avulsas.forEach((x) => out.push({ k: "avulsa|" + x.id, tipo: "tue", V: x.V === 127 ? 127 : 220, va: Math.max(0, Math.round(+x.va || 0)), nome: x.nome || "Carga avulsa", onde: "", i: [], pts: 1, avulsa: x.id }));
  return out;
}

// Divide as cargas em circuitos e numera. cfg.circ[k] = chave do circuito ou "proprio" (escolha do usuário).
// → { cargas, circuitos: [{ n, ch, tipo, V, va, A, pts, cargas, nome, dr }], de: { chave da carga: circuito }, total, reserva, avisos }
function elCircuitos(pavs, conf) {
  const cfg = elConfig(conf), cargas = elCargas(pavs, cfg), circ = [], ordPav = new Map((pavs || []).map((p, i) => [p.id, i]));
  const novo = (ch, tipo, V) => { const c = { ch, tipo, V, cargas: [] }; circ.push(c); return c; }, vaDe = (c) => c.cargas.reduce((t, q) => t + q.va, 0), ptsDe = (c) => c.cargas.reduce((t, q) => t + q.pts, 0);
  const grupos = new Map(), chG = (q) => (q.tipo === "luz" ? `luz|${q.pav}|${q.zona}` : `tug|${q.pav}|${q.zona}|${q.V}`);
  for (const q of cargas) { if (q.tipo === "tue") { novo("p|" + q.k, "tue", q.V).cargas.push(q); continue; } const g = chG(q); if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(q); }
  for (const [g, l] of grupos) {
    const tipo = l[0].tipo, lim = EL_LIM[tipo === "luz" ? "luz" : l[0].V === 220 ? "tug2" : "tug"], blocos = new Map(); let n = 0;
    for (const q of l) { const b = q.amb || q.k; if (!blocos.has(b)) blocos.set(b, []); blocos.get(b).push(q); }
    const meus = [], abre = () => { const c = novo(`${g}|${n++}`, tipo, l[0].V); meus.push(c); return c; }, cabe = (c, qs) => vaDe(c) + qs.reduce((t, q) => t + q.va, 0) <= lim.va + 1e-9 && (tipo === "luz" || ptsDe(c) + qs.length <= lim.pts);
    // o cômodo fica inteiro num circuito; só se divide quando sozinho já passa do limite
    for (const qs of blocos.values()) { let c = meus.find((m) => cabe(m, qs)); if (c || cabe({ cargas: [] }, qs)) { (c || abre()).cargas.push(...qs); continue; } for (const q of qs) { c = [...meus].reverse().find((m) => cabe(m, [q])) || abre(); c.cargas.push(q); } }
  }
  // escolhas do usuário: outro circuito do mesmo tipo e tensão, ou um só para ele
  for (const q of cargas) {
    const alvo = cfg.circ[q.k]; if (!alvo || q.tipo === "tue") continue; const de = circ.find((c) => c.cargas.includes(q)), para = alvo === "proprio" ? (de.cargas.length > 1 ? novo("p|" + q.k, q.tipo, q.V) : null) : circ.find((c) => c.ch === alvo && c.tipo === q.tipo && c.V === q.V);
    if (para && para !== de) { de.cargas = de.cargas.filter((x) => x !== q); para.cargas.push(q); q.movida = true; }
  }
  const ordem = (c) => [c.tipo === "luz" ? 0 : c.tipo === "tug" ? (c.V === 127 ? 1 : 2) : 3, ordPav.has(c.cargas[0].pav) ? ordPav.get(c.cargas[0].pav) : 99], vivos = circ.filter((c) => c.cargas.length).map((c, i) => ({ c, i, o: ordem(c) })).sort((a, b) => a.o[0] - b.o[0] || a.o[1] - b.o[1] || a.i - b.i).map(({ c }) => c), de = {};
  vivos.forEach((c, i) => { c.n = i + 1; c.va = vaDe(c); c.A = c.va / c.V; c.pts = ptsDe(c); c.dr = c.cargas.some((q) => q.dr); c.nome = elNomeCircuito(c); c.cargas.forEach((q) => { de[q.k] = c; }); });
  const N = vivos.length, reserva = !N ? 0 : N <= 6 ? 2 : N <= 12 ? 3 : N <= 30 ? 4 : Math.ceil(0.15 * N);   // NBR 5410, Tabela 59
  return { cfg, cargas, circuitos: vivos, de, total: vivos.reduce((t, c) => t + c.va, 0), reserva, avisos: elAvisos(vivos, pavs, cfg) };
}
function elNomeCircuito(c) {
  const lug = [...new Set(c.cargas.map((q) => q.onde).filter(Boolean))], l = lug.length > 3 ? `${lug.slice(0, 2).join(", ")} e mais ${lug.length - 2}` : lug.length > 1 ? `${lug.slice(0, -1).join(", ")} e ${lug[lug.length - 1]}` : lug[0] || "";
  if (c.tipo === "luz") return `Iluminação: ${l}`; if (c.tipo === "tue") return `${c.cargas[0].nome}${l ? `: ${l}` : ""}`;
  return c.cargas.length === 1 && c.cargas[0].nome !== "Tomada" ? `${c.cargas[0].nome}: ${l}` : `Tomadas${c.V === 220 ? " 220 V" : ""}: ${l}`;
}
function elAvisos(circ, pavs, cfg) {
  const av = [];
  for (const c of circ) {
    const tomada = c.cargas[0];
    if (c.V === 127 && c.A > 16 + 1e-9) av.push(c.tipo === "tue" ? `${tomada.nome}${tomada.onde ? ` (${tomada.onde})` : ""}: ${tpFmt(c.A, 1)} A em 127 V. Prefira um aparelho de 220 V e troque a tomada` : `Circuito ${c.n}: ${tpFmt(c.A, 1)} A. Passe um dos pontos para outro circuito`);
    if (c.V === 220 && c.tipo === "tug" && c.A > 16 + 1e-9) av.push(`Circuito ${c.n}: ${tpFmt(c.A, 1)} A. Passe um dos pontos para outro circuito`);
    if (c.tipo === "luz" && c.A > 10 + 1e-9) av.push(`Circuito ${c.n}: ${tpFmt(c.A, 1)} A de iluminação. Divida em dois`);
  }
  if (cfg.chuveiro === "eletrico" && circ.some((c) => c.cargas.some((q) => q.chuveiro && q.va / q.V > 32.8))) av.push("Chuveiro acima de 32 A: eletroduto só dele, com cabo de 6 mm²; se dividir o eletroduto com outro circuito, o cabo passa a 10 mm²");
  const tem = (t) => (pavs || []).some((p) => (p.areas || []).some((a) => a.tipo === t));
  if (!tem("luz")) av.push("Nenhuma luz lançada: abra a planta do forro no Luminotécnico"); if (!tem("tomada")) av.push("Nenhuma tomada lançada: use Lançar"); if (!tem("quadro")) av.push("Falta o quadro de energia: use Lançar");
  return av;
}
// circuitos que passam por um elemento da planta: { luz, t127, t220 } → números
function elNumerosDe(R, pav, a, i) {
  const n = R.circuitos.filter((c) => c.cargas.some((q) => q.pav === pav && q.i.includes(i))); return n.map((c) => c.n);
}

// ---------- Janela dos circuitos ----------
const EL_CAMPO = 33;   // mesma altura do TpCampo: os campos da linha ficam alinhados
function ElJanelaCircuitos({ R, isMobile, mudar, fechar, ver }) {
  const cfg = R.cfg, btn = { padding: "8px 12px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", color: "#111827", fontSize: 13.5, fontWeight: 500, cursor: "pointer", minHeight: 36, fontFamily: "inherit" };
  const [nova, setNova] = useState({ nome: "", va: null, V: 220 }), rot = { display: "block", fontSize: 12, color: "#4b5563", marginBottom: 4 }, campo = { width: "100%", boxSizing: "border-box", padding: "0 8px", border: "1px solid #d1d5db", borderRadius: 8, fontSize: 14, fontFamily: "inherit", background: "#fff", color: "#111827", height: EL_CAMPO };
  const grupos = [["Iluminação", (c) => c.tipo === "luz"], ["Tomadas em 127 V", (c) => c.tipo === "tug" && c.V === 127], ["Tomadas em 220 V", (c) => c.tipo === "tug" && c.V === 220], ["Circuitos próprios", (c) => c.tipo === "tue"]].map(([n, f]) => [n, R.circuitos.filter(f)]).filter((g) => g[1].length);
  const num = { textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }, th = { textAlign: "left", fontSize: 12, fontWeight: 600, color: "#4b5563", padding: "12px 8px 6px", borderBottom: "1px solid #d1d5db" }, td = { fontSize: 13.5, color: "#111827", padding: "7px 8px", borderBottom: "1px solid #f0f2f5", verticalAlign: "top" };
  const marcar = (id, texto, on, m) => <label key={id} data-tp-el-op={id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: "#111827", cursor: "pointer", minHeight: 32 }}><input type="checkbox" checked={on} onChange={(e) => mudar(m(e.target.checked))} />{texto}</label>;
  const [falta, setFalta] = useState(false), incluir = () => { if (!nova.nome.trim() || !(nova.va > 0)) { setFalta(true); return; } setFalta(false); mudar({ avulsas: [...cfg.avulsas, { id: Date.now().toString(36), nome: nova.nome.trim(), va: nova.va, V: nova.V }] }); setNova({ nome: "", va: null, V: 220 }); };
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 20, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: isMobile ? 8 : 16 }}>
      <div role="dialog" aria-modal="true" aria-label="Circuitos" data-tp-circuitos="1" style={{ background: "#fff", borderRadius: 12, width: "100%", maxWidth: 680, maxHeight: "88vh", overflowY: "auto", padding: isMobile ? 14 : 20, boxSizing: "border-box", boxShadow: "0 10px 30px rgba(0,0,0,0.25)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 8 }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: "#111827" }}>Circuitos</div>
          <button style={btn} onClick={fechar}>Fechar</button>
        </div>
        <div data-tp-el-resumo="1" style={{ fontSize: 13.5, color: "#374151", lineHeight: 1.5 }}><b style={{ fontWeight: 600, color: "#111827" }}>{R.circuitos.length} circuito{R.circuitos.length === 1 ? "" : "s"}</b>, {tpFmt(R.total, 0)} VA instalados. Deixe {R.reserva} espaços de reserva no quadro (NBR 5410).</div>
        {R.avisos.length > 0 && <div data-tp-el-avisos="1" style={{ fontSize: 13, color: "#111827", background: "#eef5ff", border: "1px solid #bfdbfe", borderRadius: 8, padding: "8px 10px", margin: "8px 0", lineHeight: 1.5 }}><b style={{ fontWeight: 600 }}>Para conferir</b>{R.avisos.map((a, k) => <div key={k}>{a}.</div>)}</div>}
        <details data-tp-el-opcoes="1" style={{ border: "1px solid #e5e7eb", borderRadius: 8, padding: "8px 10px", margin: "8px 0" }}>
          <summary style={{ cursor: "pointer", fontSize: 13.5, fontWeight: 600, color: "#111827" }}>Opções desta obra</summary>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 8, marginTop: 8, alignItems: "end" }}>
            <div><label htmlFor="el-chuv" style={rot}>Água quente do banho</label><select id="el-chuv" value={cfg.chuveiro} onChange={(e) => mudar({ chuveiro: e.target.value === "eletrico" ? null : e.target.value })} style={campo}><option value="eletrico">Chuveiro elétrico</option><option value="central">Aquecimento central</option></select></div>
            {cfg.chuveiro === "eletrico" ? <TpCampo id="el-chuv-w" rotulo="Potência do chuveiro (W)" casas={0} valor={cfg.chuveiroW} onConfirmar={(v) => mudar({ chuveiroW: Math.round(v) })} /> : <div />}
          </div>
          {cfg.chuveiro !== "eletrico" && <div style={{ fontSize: 12.5, color: "#4b5563", margin: "6px 0", lineHeight: 1.4 }}>Os chuveiros saem dos circuitos. Se houver apoio elétrico, bomba ou pressurizador, inclua abaixo.</div>}
          <div style={{ marginTop: 6 }}>{marcar("carro", `Carregador de carro elétrico (${tpFmt(cfg.carroW, 0)} W, circuito próprio)`, cfg.carro, (v) => ({ carro: v || null }))}{marcar("solar", "Espera para energia solar", cfg.solar, (v) => ({ solar: v || null }))}</div>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#111827", margin: "10px 0 6px" }}>Outras cargas</div>
          {cfg.avulsas.map((x) => <div key={x.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: "#111827", padding: "4px 0", borderTop: "1px solid #f0f2f5" }}><span style={{ flex: 1, minWidth: 0 }}>{x.nome}</span><span style={num}>{tpFmt(x.va, 0)} VA, {elNomeV(x.V)}</span><button onClick={() => mudar({ avulsas: cfg.avulsas.filter((y) => y.id !== x.id) })} style={{ ...btn, minHeight: 30, padding: "2px 10px", fontSize: 12.5 }}>Tirar</button></div>)}
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr) minmax(0, 1fr)" : "minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr) auto", gap: 8, alignItems: "end" }}>
            <div style={isMobile ? { gridColumn: "1 / -1" } : undefined}><label htmlFor="el-av-n" style={rot}>Nome</label><input id="el-av-n" value={nova.nome} placeholder="Digite o nome da carga" onChange={(e) => { const v = e.target.value; setNova((n) => ({ ...n, nome: v })); }} style={campo} /></div>
            <TpCampo id="el-av-va" rotulo="Potência (VA)" casas={0} valor={nova.va} vazio="Digite" onConfirmar={(v) => setNova((n) => ({ ...n, va: Math.round(v) }))} />
            <div><label htmlFor="el-av-v" style={rot}>Tensão</label><select id="el-av-v" value={nova.V} onChange={(e) => { const v = +e.target.value; setNova((n) => ({ ...n, V: v })); }} style={campo}><option value={220}>220 V</option><option value={127}>127 V</option></select></div>
            <button data-tp-el-incluir="1" onClick={incluir} style={{ ...btn, minHeight: EL_CAMPO, padding: "0 12px", ...(isMobile ? { gridColumn: "1 / -1" } : {}) }}>Incluir</button>
          </div>
          {falta && <div role="alert" style={{ fontSize: 12.5, color: "#b91c1c", marginTop: 6 }}>Preencha o nome e a potência.</div>}
        </details>
        {!R.circuitos.length ? <div style={{ fontSize: 13.5, color: "#4b5563", padding: "10px 0" }}>Nenhum ponto lançado ainda.</div> : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            {grupos.map(([nome, l]) => <tbody key={nome}><tr><th colSpan={2} style={th}>{nome}</th><th style={{ ...th, ...num }}>VA</th><th style={{ ...th, ...num }}>A</th></tr>
              {l.map((c) => <tr key={c.ch} data-tp-circuito={c.n}><td style={{ ...td, width: 26, fontWeight: 700, color: "#0474f4", fontVariantNumeric: "tabular-nums" }}>{c.n}</td>
                <td style={td}><div>{c.nome}</div><div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>{elNomeV(c.V)} · {c.pts} ponto{c.pts === 1 ? "" : "s"}{c.dr ? " · com DR" : ""}{c.cargas.some((q) => q.i.length) ? <> · <button onClick={() => ver(c)} style={{ border: "none", background: "none", padding: 0, color: "#0474f4", fontSize: 12, fontFamily: "inherit", cursor: "pointer" }}>ver na planta</button></> : null}</div></td>
                <td style={{ ...td, ...num }}>{c.va ? tpFmt(c.va, 0) : "—"}</td><td style={{ ...td, ...num }}>{c.va ? tpFmt(c.A, 1) : "—"}</td></tr>)}</tbody>)}
          </table>
        )}
        <div style={{ fontSize: 12.5, color: "#4b5563", marginTop: 10, lineHeight: 1.45 }}>Potências de aparelhos são valores usuais: confira na etiqueta e ajuste no ponto. Cabos, disjuntores e eletrodutos entram na próxima etapa.</div>
      </div>
    </div>
  );
}
