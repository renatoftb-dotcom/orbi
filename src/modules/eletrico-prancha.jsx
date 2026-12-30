// eletrico-prancha.jsx: pranchas do projeto elétrico em PDF. Uma planta por pavimento (a mesma da tela, na escala),
// a tabela dos trechos de eletroduto, o quadro de cargas, o diagrama unifilar, a entrada e a lista de material.
// Usa as folhas, a caneta e a janela de estrutural-prancha.jsx e o cálculo de eletrico.jsx.

// Trechos numerados: tudo menos as descidas até as caixas de parede, que seguem o circuito escrito no ponto
function elpTrechos(dt, pavs) {
  const l = []; if (!dt) return l; for (const p of pavs) for (const e of dt.tr) if (e.pav === p.id && e.tipo !== "desce") l.push({ n: l.length + 1, e, pav: p.id }); return l;
}
// "2F+N 2,5": condutores juntos por circuito; o terra vem no fim, um só por tubo
function elpFios(x) {
  const porC = new Map(); let T = ""; for (const f of x.fios) { if (f.t === "T") { T = `T ${tpFmt(f.s, f.s % 1 ? 1 : 0)}`; continue; } if (!porC.has(f.c)) porC.set(f.c, { s: f.s, q: { F: 0, N: 0, R: 0 } }); porC.get(f.c).q[f.t] += f.n; }
  return [...porC].map(([c, o]) => `C${c}: ${["F", "N", "R"].filter((t) => o.q[t]).map((t) => (o.q[t] > 1 ? o.q[t] : "") + t).join("+")} ${tpFmt(o.s, o.s % 1 ? 1 : 0)}`).concat(T || []).join("; ");
}
const elpMm = (s) => `${tpFmt(s, s % 1 ? 1 : 0)} mm²`;
// Quadro de cargas: linhas prontas para a tabela
function elpQuadroCargas(R) {
  const l = R.circuitos.map((c) => [`C${c.n}`, c.nome, elNomeV(c.V), String(c.pts), c.va ? tpFmt(c.va, 0) : "—", c.va ? tpFmt(c.A, 1) : "—", c.fase || "—", c.s ? elpMm(c.s) : "—", c.s ? elpMm(elPe(c.s)) : "—", c.disj ? `${c.polos}P ${c.disj} A` : "—", c.disj ? c.curva || "—" : "—", c.s ? tpFmt(c.L, 0) : "—", c.s ? `${tpFmt(c.quedaT, 1)}%` : "—"]);
  const t = ["", "Total", "", String(R.circuitos.reduce((s, c) => s + c.pts, 0)), tpFmt(R.total, 0), "", "", "", "", "", "", "", ""]; t.negrito = 1; return [...l, t];
}
// O que tem de ser resolvido antes de a prancha valer
function elpPendencias(R) { return [...R.avisos]; }

// ---------- blocos (em mm; cn = epCaneta) ----------
function elpBlocoPlanta(cn, im) {   // im: { titulo, url, w, h, escala } com w e h em mm de papel
  return { w: im.w, h: im.h + 9, des(x, y) { cn.txt(im.titulo, x, y + 4, { s: 9.5, b: 1 }); cn.txt(`Escala 1:${im.escala}`, x, y + 7.6, { s: 6.5, c: "#4b5563" }); cn.img(im.url, x, y + 9, im.w, im.h); } };
}
function elpBlocoLegenda(cn) {
  const tri = (x, y, m) => { const p = [[x, y - 2], [x + 2, y + 2], [x - 2, y + 2]]; cn.poli(p, 0.25, "#111827", null, m === "alta" ? "#111827" : "#ffffff"); if (m === "media") cn.poli([[x, y - 2], [x, y + 2], [x - 2, y + 2]], 0.1, "#111827", null, "#111827"); };
  const cir = (x, y, m) => { cn.circ(x, y, 2, 0.25, "#111827", null, m === "paralelo" ? "#111827" : "#ffffff"); if (m === "intermediario") cn.poli([[x, y - 2], [x - 1.4, y - 1.4], [x - 2, y], [x - 1.4, y + 1.4], [x, y + 2]], 0.1, "#111827", null, "#111827"); };
  const cx = (t) => (x, y) => { cn.ret(x - 2, y - 2, 4, 4, 0.25); cn.txt(t, x, y + 0.9, { s: 7, b: 1, a: "c" }); };
  const tag = (t, c) => (x, y) => { cn.ret(x - 4, y - 1.7, 8, 3.4, 0.25, c); cn.txt(t, x, y + 0.85, { s: 6, b: 1, a: "c", c }); }, traco = (l, c, tr) => (x, y) => cn.lin(x - 5, y, x + 5, y, l, c, tr);
  const it = [
    [(x, y) => tri(x, y, "baixa"), "Tomada baixa, a 0,30 m do piso"], [(x, y) => tri(x, y, "media"), "Tomada média, a 1,10 m"], [(x, y) => tri(x, y, "alta"), "Tomada alta, a 2,20 m"],
    [(x, y) => cn.txt("20A  220", x, y + 0.9, { s: 6, b: 1, a: "c", c: "#b91c1c" }), "Tomada de 20 A; tomada em 220 V. Sem marca: 10 A em 127 V"],
    [(x, y) => cir(x, y, "simples"), "Interruptor simples, a 1,10 m; o número é o comando"], [(x, y) => cir(x, y, "paralelo"), "Interruptor paralelo"], [(x, y) => cir(x, y, "intermediario"), "Interruptor intermediário"],
    [cx("H"), "HDMI (F: fibra ótica; I: interfone)"], [(x, y) => { cn.circ(x, y, 1.6, 0.3, "#57534e", null, "#f0dc6e"); cn.circ(x, y, 0.5, 0.2, "#57534e", null, "#57534e"); }, "Ponto de luz no teto (tipos na planta do forro)"],
    [(x, y) => { cn.ret(x - 1.6, y - 2.4, 3.2, 4.8, 0.3); cn.poli([[x - 1.6, y + 2.4], [x + 1.6, y + 2.4], [x + 1.6, y - 2.4]], 0.1, "#111827", null, "#111827"); }, "Quadro de distribuição, a 1,50 m"],
    [tag("C3", "#0474f4"), "Circuito da tomada"], [tag("C1·3", "#c2410c"), "Circuito e comando da luz"],
    [traco(0.45, "#475569"), "Eletroduto no teto, tronco"], [traco(0.22, "#475569"), "Eletroduto no teto ou descida na parede"], [traco(0.22, "#0f766e"), "Eletroduto só de um circuito, direto do quadro"], [traco(0.22, "#64748b", [2, 1.2]), "Eletroduto enterrado"],
    [(x, y) => { cn.circ(x, y, 2, 0.25, "#334155", null, "#ffffff"); cn.txt("12", x, y + 0.85, { s: 6, b: 1, a: "c", c: "#334155" }); }, "Número do trecho, na tabela dos trechos"],
  ];
  return { w: 92, h: 8 + it.length * 5.4, des(x, y) { cn.txt("Legenda", x, y + 4, { s: 9.5, b: 1 }); it.forEach(([f, t], i) => { const yy = y + 9.5 + i * 5.4; f(x + 6, yy); cn.txt(t, x + 14, yy + 0.9, { s: 7 }); }); } };
}
// Diagrama unifilar: medidor em cima, quadro com o barramento na vertical e um circuito por linha
function elpBlocoUnifilar(cn, R, hMax) {
  const Q = R.quadro, F = Q.F.length, cs = R.circuitos.filter((c) => c.s), carro = Q.drCarro ? cs.filter((c) => c.cargas.some((q) => q.k === "carro")) : [], res = cs.filter((c) => !carro.includes(c)), y1 = 62 + carro.length * 9, hl = Math.max(4.4, Math.min(6.6, (hMax - y1 - 14) / Math.max(1, res.length))), w = 176, h = y1 + res.length * hl + 10;
  return { w, h, des(x, y) {
    const X = x + 24, dj = (cx, cy, v) => { if (v) { cn.ret(cx - 1.5, cy - 2.5, 3, 5, 0.3, "#111827", null, "#ffffff"); cn.lin(cx - 1.5, cy + 2.5, cx + 1.5, cy - 2.5, 0.25); } else { cn.ret(cx - 2.5, cy - 1.5, 5, 3, 0.3, "#111827", null, "#ffffff"); cn.lin(cx - 2.5, cy + 1.5, cx + 2.5, cy - 1.5, 0.25); } };
    const dr = (cx, cy) => { cn.ret(cx - 3, cy - 2.5, 6, 5, 0.3, "#111827", null, "#ffffff"); cn.txt("DR", cx, cy + 0.9, { s: 6.5, b: 1, a: "c" }); }, dps = (cx, cy) => { cn.ret(cx - 3.5, cy - 2.2, 7, 4.4, 0.3, "#111827", null, "#ffffff"); cn.txt("DPS", cx, cy + 0.9, { s: 6, b: 1, a: "c" }); cn.lin(cx + 3.5, cy, cx + 7, cy, 0.25); for (const [d, m] of [[7, 1.8], [7.8, 1.2], [8.6, 0.6]]) cn.lin(cx + d, cy - m, cx + d, cy + m, 0.25); };
    cn.txt("Diagrama unifilar", x, y + 4, { s: 9.5, b: 1 });
    cn.txt(`Rede CPFL, ${F === 1 ? "127 V" : "220/127 V"}, ${F}F+N`, X + 3, y + 10, { s: 6.5 }); cn.lin(X, y + 7, X, y + y1 + res.length * hl - hl / 2, 0.3);
    cn.circ(X, y + 15.5, 3, 0.3, "#111827", null, "#ffffff"); cn.txt("kWh", X, y + 16.2, { s: 5, a: "c" }); cn.txt(`Medidor, categoria ${Q.cat.id} (GED 13)`, X + 6, y + 16.3, { s: 6.5 });
    dj(X, y + 23, 1); cn.txt(`${F}P ${Q.cat.disj} A, ${Q.cat.disj > 100 ? 12 : 10} kA, no padrão`, X + 6, y + 23.9, { s: 6.5 });
    cn.lin(X, y + 28, X + 60, y + 28, 0.25); dps(X + 63.5, y + 28); cn.txt("classe II, 12 kA no mínimo", X + 74, y + 28.8, { s: 6 });
    cn.lin(X - 1.6, y + 34, X + 1.6, y + 31.6, 0.25); cn.txt(`${F}F ${elpMm(Q.s)} + N ${elpMm(Q.s)} + T ${elpMm(Q.pe)}, EPR 0,6/1 kV, ${tpFmt(Q.dist, 0)} m`, X + 6, y + 33.7, { s: 6.5 });
    const q0 = y + 37.5; cn.ret(x, q0, w, y + h - q0, 0.25, "#4b5563", [2, 1]); cn.txt(`Quadro de distribuição${Q.tam ? `, ${Q.tam} módulos` : ""}`, x + w - 2, q0 + 4, { s: 6.5, a: "d", c: "#4b5563" });
    dj(X, q0 + 5.5, 1); cn.txt(`Geral ${F}P ${Q.geral} A, ${Q.curto && Q.curto.icn ? tpFmt(Q.curto.icn, Q.curto.icn % 1 ? 1 : 0) : ">10"} kA`, X + 6, q0 + 6.4, { s: 6.5 });
    cn.lin(X, q0 + 11, X + 60, q0 + 11, 0.25); dps(X + 63.5, q0 + 11); cn.txt(`${Q.dps}×, classe II, 275 V, 20 kA`, X + 74, q0 + 11.8, { s: 6 });
    const linha = (c, yy, comDr) => { cn.ponto(X, yy, 0.5); cn.lin(X, yy, X + 70, yy, 0.25); let a = X + 12; if (comDr) { dr(X + 7, yy); cn.txt(`2P ${Q.drCarro} A, 30 mA`, X + 12, yy - 1, { s: 5.5 }); a = X + 34; } dj(a, yy); cn.txt(`${c.polos}P ${c.disj} A ${c.curva || ""}`, a + 4, yy - 0.8, { s: 6 }); cn.txt(`${c.V === 220 ? "2F" : "F+N"}+T ${elpMm(c.s)}`, X + 69, yy - 0.8, { s: 6, a: "d" }); cn.txt(`C${c.n}`, X + 72, yy + 0.9, { s: 7, b: 1 }); cn.txt(c.fase, X + 80, yy + 0.9, { s: 6.5 }); const t = `${c.nome}, ${tpFmt(c.va, 0)} VA`; let s = 6.5; while (s > 4.5 && cn.larg(t, s) > w - 24 - 90) s -= 0.25; cn.txt(t, X + 88, yy + 0.9, { s }); };
    carro.forEach((c, i) => linha(c, q0 + 17.5 + i * 9, 1));
    const yd = y + y1 - 7.5; dr(X, yd); cn.txt(Q.dr ? `DR geral ${Q.drPolos}P ${Q.dr} A, 30 mA` : "DR geral: dimensionar à parte", X + 6, yd + 0.9, { s: 6.5 });
    res.forEach((c, i) => linha(c, y + y1 + (i + 0.5) * hl - 0.5));
    if (R.reserva) cn.txt(`Reserva: ${R.reserva} módulos.${R.circuitos.some((c) => !c.s) ? ` Espera, só o eletroduto: ${R.circuitos.filter((c) => !c.s).map((c) => `C${c.n} ${c.nome}`).join(", ")}.` : ""}`, x + 3, y + h - 3, { s: 6.5, c: "#4b5563" });
  } };
}
const elpNotas = (R) => { const Q = R.quadro; return [
  "Cabos de cobre 750 V com PVC 70 °C, em eletroduto embutido. Neutro da mesma seção da fase. Cores: neutro azul-claro, terra verde ou verde-amarelo.",
  "Eletroduto corrugado sem indicação: Ø20 mm. Trecho com mais de uma medida na tabela leva um tubo para cada grupo.",
  "Descida até a caixa de parede: circuito escrito no ponto. Do interruptor sai um fio de retorno por comando; entre interruptores paralelos, mais dois.",
  `Cálculo com até ${R.cfg.agrup} circuitos por eletroduto e ambiente a 30 °C. Não juntar mais circuitos no mesmo tubo sem refazer a conta.`,
  `Curto-circuito calculado com ${tpFmt(R.cfg.icc, R.cfg.icc % 1 ? 1 : 0)} kA no medidor: no quadro chega a ${Q.curto ? tpFmt(Q.curto.ikQ, 1) : "—"} kA.${Q.curto && Q.curto.limita.length ? ` O I²t do disjuntor, no catálogo do fabricante, não pode passar de ${Q.curto.limita.map((q) => `${tpFmt(q.i2t, 0)} A²s nos cabos de ${elpMm(q.s)}`).join(" e ")}.` : ""}`,
  "Toda massa metálica, tomada, chuveiro e luminária de metal ligada ao terra. Do quadro em diante, neutro e terra nunca se juntam.",
  "Entrada conforme a GED 13 da CPFL. Potências de aparelhos são usuais: conferir na etiqueta do aparelho comprado.",
  "O caminho dos eletrodutos é esquemático: desviar de vigas e pilares. Furo em viga só como indicado no projeto estrutural.",
]; };
// Lista de material: eletrodutos, cabos, proteções e caixas
function elpMaterial(R) {
  const Q = R.quadro, l = [], pr = new Map(), soma = (k) => pr.set(k, (pr.get(k) || 0) + 1);
  if (Q.dutos) { for (const [d, m] of Object.entries(Q.dutos.tubos)) l.push([`Eletroduto ${+d === 40 ? "rígido" : "corrugado"} Ø${d} mm`, "m", tpFmt(Math.ceil(m * EL_FOLGA), 0)]);
    const nomes = { F: "fase", N: "neutro", T: "terra", R: "retorno" }; for (const [s, o] of Object.entries(Q.dutos.cabos).sort((a, b) => a[0] - b[0])) for (const t of ["F", "N", "T", "R"]) if (o[t]) l.push([`Cabo 750 V ${elpMm(+s)}, ${nomes[t]}`, "m", tpFmt(Math.ceil(o[t] * EL_FOLGA), 0)]);
    l.push(["Caixa de teto", "un", String(Q.dutos.caixasTeto)], ["Ponto de parede (caixa)", "un", String(Q.dutos.caixasParede)]); }
  for (const c of R.circuitos) if (c.disj) soma(`Disjuntor ${c.polos}P ${c.disj} A, curva ${c.curva || "a definir"}`); for (const [k, n] of [...pr].sort()) l.push([k, "un", String(n)]);
  l.push([`Disjuntor geral ${Q.F.length}P ${Q.geral} A`, "un", "1"]); if (Q.dr) l.push([`DR ${Q.drPolos}P ${Q.dr} A, 30 mA`, "un", "1"]); if (Q.drCarro) l.push([`DR 2P ${Q.drCarro} A, 30 mA, tipo A`, "un", "1"]); l.push(["DPS classe II, 275 V, 20 kA", "un", String(Q.dps)]); if (Q.tam) l.push([`Quadro de ${Q.tam} módulos`, "un", "1"]);
  return l;
}
// plantas: [{ pav, titulo, url, w, h, escala }]; pavs: [{ id, nome }] na ordem
function elpPdf(jsPDF, R, plantas, pavs, info = {}) {
  const { doc, cn, A, folhas, grupo, fechar } = epFolhas(jsPDF, info, { disciplina: "PROJETO ELÉTRICO", letra: "EL" }), Q = R.quadro, tr = elpTrechos(Q.dutos, pavs), pend = elpPendencias(R);
  cn.img = (u, x, y, w, h) => doc.addImage(u, "JPEG", x, y, w, h, undefined, "FAST");
  const partes = (tit, cab, lin, larg, o) => { const hl = (o && o.hl) || 4.6, por = Math.max(6, Math.floor((A.h - 16) / hl) - 1), r = []; for (let i = 0; i < lin.length; i += por) r.push(epTabela(cn, tit + (i ? " (continua)" : ""), cab, lin.slice(i, i + por), larg, o)); return r; };
  plantas.forEach((im, i) => {
    const lin = tr.filter((q) => q.pav === im.pav).flatMap((q) => q.e.tubos.map((x, k) => [k ? "" : String(q.n), `Ø${x.d}`, elpFios(x), tpFmt(q.e.L, 1)])), wF = Math.min(110, Math.max(40, ...lin.map((l) => cn.larg(l[2], 6) + 4)));
    grupo(im.titulo, [elpBlocoPlanta(cn, { ...im, titulo: "Pontos, circuitos e eletrodutos" }), i === 0 ? elpBlocoLegenda(cn) : null, ...(lin.length ? partes("Trechos de eletroduto", ["Trecho", "Tubo", "Fios (mm²)", "m"], lin, [12, 11, wF, 11], { esq: [0, 1, 2], s: 6, hl: 4 }) : [])]);
  });
  const cq = elpQuadroCargas(R), wN = Math.min(95, Math.max(40, ...cq.map((l) => cn.larg(l[1], 6.5) + 4)));
  const lar = [10, wN, 14, 13, 14, 12, 12, 17, 17, 17, 12, 12, 14];
  const kv = (tit, l) => { const a = Math.max(...l.map((q) => cn.larg(q[0], 6.5))) + 5, b = Math.min(105, Math.max(...l.map((q) => cn.larg(q[1], 6.5))) + 4), ls = l.map((q) => [q[0], epQuebra(cn, q[1], b - 2, 6.5)]), h = 6 + ls.reduce((t, q) => t + q[1].length * 3 + 1.8, 0); return { w: a + b, h: h + 1, des(x, y) { cn.txt(tit, x, y + 4, { s: 8.5, b: 1 }); let yy = y + 6; cn.ret(x, yy, a + b, h - 6, 0.25); for (const [r, v] of ls) { cn.txt(r, x + 1.2, yy + 3.3, { s: 6.5, c: "#4b5563" }); v.forEach((t, i) => cn.txt(t, x + a, yy + 3.3 + i * 3, { s: 6.5 })); yy += v.length * 3 + 1.8; if (yy < y + h - 1) cn.lin(x, yy, x + a + b, yy, 0.1, "#9ca3af"); } } }; };
  const ent = kv("Padrão de entrada (GED 13)", [["Categoria", `${Q.cat.id}, ${EL_ENTRADA[Q.tipo].toLowerCase().replace(/\(.*/, (t) => t.toUpperCase())}`], ["Carga instalada", `${tpFmt(Q.ged.kW, 1)} kW`], ["Demanda", `${tpFmt(Q.demanda / 1000, 1)} kVA, ${tpFmt(Q.Id, 0)} A`], ["Disjuntor do medidor", `${elPolos(Q.F.length)}, ${Q.cat.disj} A, ${Q.cat.disj > 100 ? 12 : 10} kA`], ["Ramal de entrada", `cobre ${elpMm(Q.cat.cu)} ou alumínio ${elpMm(Q.cat.al)}, eletroduto de ${Q.cat.duto} mm`], ["Aterramento", `cobre ${elpMm(Q.cat.terra)}, eletroduto de 20 mm, haste a até 70 cm do poste`], ["Poste e caixa", `${Q.cat.poste} daN, medição ${Q.cat.indireta ? "indireta, caixa tipo H" : `direta, caixa ${Q.tipo === "tri" ? "tipo III, E" : "tipo II, E"} ou de policarbonato`}`], ["DPS no padrão", "classe II, 12 kA no mínimo, cabo de 4 mm² com até 50 cm"], ["Carga por fase", `${Object.entries(Q.fases).map(([f, v]) => `${f} ${tpFmt(v, 0)}`).join(" · ")} VA`]]);
  const dem = epTabela(cn, "Carga e demanda para a CPFL", ["Grupo", "Carga (W)", "Demanda (VA)"], Q.ged.itens.map(([n, w, d]) => [n, tpFmt(w, 0), tpFmt(d, 0)]), [Math.max(50, ...Q.ged.itens.map((q) => cn.larg(q[0], 6.5) + 4)), 20, 24]);
  const mat = elpMaterial(R), notas = elpNotas(R), blN = (w) => { const ls = notas.flatMap((t, i) => epQuebra(cn, `${i + 1}. ${t}`, w, 7)); return { w, h: 8 + ls.length * 3.6, des(x, y) { cn.txt("Notas", x, y + 4, { s: 9.5, b: 1 }); ls.forEach((t, i) => cn.txt(t, x, y + 9 + i * 3.6, { s: 7 })); } }; };
  const lP = pend.length ? pend.flatMap((t) => epQuebra(cn, `• ${t}.`, 170, 7)) : [], blP = lP.length ? { w: 172, h: 9 + lP.length * 3.6, des(x, y) { cn.txt("Para conferir", x, y + 4, { s: 9.5, b: 1 }); lP.forEach((t, i) => cn.txt(t, x, y + 9 + i * 3.6, { s: 7 })); } } : null;
  grupo("Quadro de cargas e diagrama unifilar", [...partes("Quadro de cargas", ["Nº", "Circuito", "Tensão", "Pontos", "VA", "A", "Fase", "Fase e N", "Terra", "Disjuntor", "Curva", "m", "Queda"], cq, lar, { esq: [0, 1] }), elpBlocoUnifilar(cn, R, A.h - 9)]);
  grupo("Entrada, material e notas", [ent, dem, ...partes("Material", ["Item", "Un.", "Quant."], mat, [68, 10, 16], { esq: [0, 1] }), blN(150), blP]);
  fechar(pend.length ? "Ver itens a conferir" : "Só vale assinada");
  return { blob: doc.output("blob"), folhas, doc, trechos: tr };
}
// Janela. imagens(folha) → { R, plantas } (feita pelo editor, que desenha cada pavimento)
function ElpJanela({ R, pavs, imagens, info, isMobile, fechar }) {
  const pend = elpPendencias(R), Q = R.quadro;
  return <EpJanelaPdf titulo="Pranchas do elétrico" texto="Planta de cada pavimento com os eletrodutos, tabela dos trechos, quadro de cargas, diagrama unifilar, padrão de entrada e lista de material." arquivo={`Eletrico - ${info.obra || "projeto"}`} isMobile={isMobile} fechar={fechar}
    espera={!R.circuitos.length ? "Nenhum ponto lançado ainda. Use o botão Lançar." : null} linhas={[["Circuitos", String(R.circuitos.length)], ["Entrada", `${Q.cat.id}, ${Q.cat.disj} A`], ["Eletrodutos", Q.dutos ? `${tpFmt(Object.values(Q.dutos.tubos).reduce((a, b) => a + b, 0) * EL_FOLGA, 0)} m` : "sem quadro na planta"]]}
    avisos={pend} tituloAvisos="Conferir antes de usar as pranchas" rodape="Seguem as opções da janela Circuitos."
    gerar={async (JsPDF, folha) => { const im = await imagens(folha); return elpPdf(JsPDF, im.R, im.plantas, pavs, { ...info, folha, data: new Date().toLocaleDateString("pt-BR") }); }} />;
}
