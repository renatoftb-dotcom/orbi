// Testes do importador de IFC (src/modules/ifc-import.jsx). Uso: node ifc-import.test.mjs
import { readFileSync } from "fs";
import assert from "assert";
const src = readFileSync(new URL("./src/modules/ifc-import.jsx", import.meta.url), "utf-8");
const M = new Function(src + "\nreturn { ifcNomearComodos, tpLerIfc, ifcLerEntidades, ifcSeparadores, ifcTipoTelha, ifcInclinacao, ifcTipoPortao, ifcModeloPortao, ifcMaterialPortao, ifcSuperficieDeCima, ifcComFuros, ifcFaceMenos, ifcFecharLinhas, ifcAreaPoli, ifcDentro, ifcRecortesDaParede, ifcRecorte, ifcCurva, ifcModelo, ifcMaterialDaPorta };")();
let ok = 0, falhou = 0;
const t = (nome, fn) => { try { fn(); ok++; } catch (e) { falhou++; console.log("FALHOU:", nome, "\n ", e.message); } };

// casa 6 × 4 m em milímetros, eixo das paredes no contorno, girada 30° no
// arquivo; porta de 80 cm na parede de baixo, janela 120 × 100 com peitoril
// 110 na de cima, laje de 10 cm sobre as paredes de 280, um ambiente e dois
// pavimentos (o de cima com paredes de 270)
function casa(opts = {}) {
  const L = [];
  let n = 100; const id = () => ++n;
  const ent = (txt) => { const i = id(); L.push(`#${i}= ${txt};`); return "#" + i; };
  const pt3 = (x, y, z = 0) => ent(`IFCCARTESIANPOINT((${x}.,${y}.,${z}.))`);
  const pt2 = (x, y) => ent(`IFCCARTESIANPOINT((${x}.,${y}.))`);
  const dir3 = (x, y, z) => ent(`IFCDIRECTION((${x},${y},${z}))`);
  const ax3 = (o, z, x) => ent(`IFCAXIS2PLACEMENT3D(${o},${z || "$"},${x || "$"})`);
  const lp = (rel, a) => ent(`IFCLOCALPLACEMENT(${rel || "$"},${a})`);
  const un = ent("IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)"), ua = ent(`IFCUNITASSIGNMENT((${un}))`);
  ent(`IFCPROJECT('p',$,'Casa',$,$,$,$,$,${ua})`);
  const ang = Math.PI / 6, c = Math.cos(ang).toFixed(6), s = Math.sin(ang).toFixed(6);
  const plSite = lp(null, ax3(pt3(5000, 7000, 0), dir3(0, 0, 1), dir3(c, s, 0)));
  const rel = (est, els) => ent(`IFCRELCONTAINEDINSPATIALSTRUCTURE('r',$,$,$,(${els.join(",")}),${est})`);
  const pavs = opts.pavs || [{ z: 0, h: 2800 }, { z: 2900, h: 2700 }];
  pavs.forEach((pv, k) => {
    const plSt = lp(plSite, ax3(pt3(0, 0, pv.z)));
    const st = ent(`IFCBUILDINGSTOREY('s${k}',$,'${pv.nome || `Piso ${k}`}',$,$,${plSt},$,$,.ELEMENT.,${pv.z}.)`);
    const els = [];
    const parede = (x0, y0, x1, y1, z = 0, h = pv.h, nome = "Parede", esp = 140) => {
      const Lw = Math.hypot(x1 - x0, y1 - y0), dx = ((x1 - x0) / Lw).toFixed(6), dy = ((y1 - y0) / Lw).toFixed(6);
      const pl = lp(plSt, ax3(pt3(x0, y0, z), dir3(0, 0, 1), dir3(dx, dy, 0)));
      const eixo = ent(`IFCPOLYLINE((${pt2(0, 0)},${pt2(Lw, 0)}))`);
      const repA = ent(`IFCSHAPEREPRESENTATION($,'Axis','Curve2D',(${eixo}))`);
      const perf = ent(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${ent(`IFCAXIS2PLACEMENT2D(${pt2(Lw / 2, 0)},$)`)},${Lw}.,${esp}.)`);
      const sol = ent(`IFCEXTRUDEDAREASOLID(${perf},${ax3(pt3(0, 0, 0))},${dir3(0, 0, 1)},${h}.)`);
      const repB = ent(`IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(${sol}))`);
      const w = ent(`IFCWALLSTANDARDCASE('w',$,'${nome}',$,$,${pl},${ent(`IFCPRODUCTDEFINITIONSHAPE($,$,(${repA},${repB}))`)},$)`);
      els.push(w); return { w, pl, Lw };
    };
    const sul = parede(0, 0, 6000, 0); parede(6000, 0, 6000, 4000); const norte = parede(6000, 4000, 0, 4000); parede(0, 4000, 0, 0);
    for (const x of pv.mais || []) parede(...x);
    if (k === 0) {
      // abertura: caixa em coordenadas da parede (x ao longo do eixo, y atravessa, z para cima)
      const abertura = (host, x0, larg, z0, alt, fill, prof = 400) => {
        const pl = lp(host.pl, ax3(pt3(x0, -200, z0)));
        const perf = ent(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${ent(`IFCAXIS2PLACEMENT2D(${pt2(larg / 2, prof / 2)},$)`)},${larg}.,${prof}.)`);
        const sol = ent(`IFCEXTRUDEDAREASOLID(${perf},${ax3(pt3(0, 0, 0))},${dir3(0, 0, 1)},${alt}.)`);
        const op = ent(`IFCOPENINGELEMENT('o',$,$,$,$,${pl},${ent(`IFCPRODUCTDEFINITIONSHAPE($,$,(${ent(`IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(${sol}))`)}))`)},$,.OPENING.)`);
        ent(`IFCRELVOIDSELEMENT('v',$,$,$,${host.w},${op})`);
        if (fill) { const el = ent(fill(lp(pl, ax3(pt3(0, 0, 0))))); ent(`IFCRELFILLSELEMENT('f',$,$,$,${op},${el})`); }
      };
      abertura(sul, 1000, 800, 0, 2100, (pl) => `IFCDOOR('d',$,'Porta',$,$,${pl},$,$,2100.,800.,.DOOR.,.SINGLE_SWING_LEFT.,$)`);
      abertura(norte, 2500, 1200, 1100, 1000, (pl) => `IFCWINDOW('j',$,'Janela',$,$,${pl},$,$,1000.,1200.,.WINDOW.,.SINGLE_PANEL.,$)`);
      if (opts.nicho) abertura(norte, 4500, 600, 1200, 600, null, 200); // de −200 a 0: entra só até o meio da parede
      if (opts.demolida) abertura(norte, 4200, 1500, 1100, 1000);
      if (opts.swing) abertura(sul, 3000, 900, 0, 2100, (pl) => `IFCDOOR('d2',$,'Porta de Giro Lisa',$,$,${pl},$,$,2100.,900.,.DOOR.,.DOUBLE_SWING_LEFT.,$)`);
      // laje: contorno externo, face de baixo em 2800
      const pts = [[-70, -70], [6070, -70], [6070, 4070], [-70, 4070], [-70, -70]].map(([x, y]) => pt2(x, y)).join(",");
      const perfL = ent(`IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,${ent(`IFCPOLYLINE((${pts}))`)})`);
      const solL = ent(`IFCEXTRUDEDAREASOLID(${perfL},${ax3(pt3(0, 0, 2800))},${dir3(0, 0, 1)},100.)`);
      els.push(ent(`IFCSLAB('l',$,'Laje',$,$,${lp(plSt, ax3(pt3(0, 0, 0)))},${ent(`IFCPRODUCTDEFINITIONSHAPE($,$,(${ent(`IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(${solL}))`)}))`)},$,.FLOOR.)`));
      // ambiente
      const ptsE = [[70, 70], [5930, 70], [5930, 3930], [70, 3930], [70, 70]].map(([x, y]) => pt2(x, y)).join(",");
      const solE = ent(`IFCEXTRUDEDAREASOLID(${ent(`IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,${ent(`IFCPOLYLINE((${ptsE}))`)})`)},${ax3(pt3(0, 0, 0))},${dir3(0, 0, 1)},2800.)`);
      const sp = ent(`IFCSPACE('e',$,'1',$,$,${lp(plSt, ax3(pt3(0, 0, 0)))},${ent(`IFCPRODUCTDEFINITIONSHAPE($,$,(${ent(`IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(${solE}))`)}))`)},'Sala \\X2\\00E9\\X0\\ estar',.ELEMENT.,.INTERNAL.,$)`);
      ent(`IFCRELAGGREGATES('a',$,$,$,${st},(${sp}))`);
    }
    rel(st, els);
  });
  return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((''),'2;1');\nFILE_NAME('casa.ifc','2026-01-01T00:00:00',(''),(''),'Teste','Teste','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n${L.join("\n")}\nENDSEC;\nEND-ISO-10303-21;\n`;
}

t("leitura STEP: texto com aspas, unicode \\X2\\, enumeração, valor tipado e lista vazia", () => {
  const E = M.ifcLerEntidades("DATA;\n#1= IFCLABEL('a''b');\n#2=IFCX('\\X2\\00E7\\X0\\ao',.T.,IFCLENGTHMEASURE(2.5),(),$,#1);\nENDSEC;");
  assert.strictEqual(E.get(1).a[0], "a'b");
  const e2 = E.get(2).a; assert.strictEqual(e2[0], "çao"); assert.deepStrictEqual(e2[1], { e: "T" }); assert.deepStrictEqual(e2[2], { t: "IFCLENGTHMEASURE", v: 2.5 }); assert.deepStrictEqual(e2[3], []); assert.strictEqual(e2[4], null); assert.deepStrictEqual(e2[5], { r: 1 });
});
t("casa: pavimentos, paredes alinhadas, porta, janela, laje e ambiente", () => {
  const r = M.tpLerIfc(casa());
  assert.ok(!r.erro, r.erro);
  assert.strictEqual(r.pavimentos.length, 2); assert.deepStrictEqual(r.pavimentos.map((p) => p.nivel), [0, 2.9]);
  const t0 = r.pavimentos[0];
  assert.strictEqual(t0.paredes.length, 4);
  // milímetro → metro, espessura e altura
  for (const w of t0.paredes) { assert.strictEqual(w.t, 0.14); assert.strictEqual(w.h, 2.8); }
  assert.ok(r.pavimentos[1].paredes.every((w) => w.h === 2.7));
  // girada 30° no arquivo: entra alinhada aos eixos, 6 × 4, centrada
  const xs = t0.paredes.flatMap((w) => [w.a.x, w.b.x]), ys = t0.paredes.flatMap((w) => [w.a.y, w.b.y]);
  assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - 6) < 0.01 && Math.abs(Math.max(...ys) - Math.min(...ys) - 4) < 0.01, `${xs} ${ys}`);
  assert.ok(Math.abs(Math.max(...xs) + Math.min(...xs)) < 0.01, "centrada");
  assert.ok(r.avisos.some((a) => /girada 30/.test(a)), JSON.stringify(r.avisos));
  // porta: centro a 1,4 m da ponta, 0,80 × 2,10; janela 1,20 × 1,00 com peitoril 1,10
  const abs = t0.paredes.flatMap((w) => (w.ab || []).map((o) => ({ ...o, L: Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) })));
  const porta = abs.find((o) => o.tipo === "porta_giro"), jan = abs.find((o) => o.tipo === "janela_correr");
  assert.ok(porta && porta.larg === 0.8 && porta.alt === 2.1 && porta.peit === 0 && Math.abs(porta.x - 1.4) < 0.01, JSON.stringify(porta));
  assert.strictEqual(porta.mao, -1);
  assert.ok(jan && jan.larg === 1.2 && jan.alt === 1 && Math.abs(jan.peit - 1.1) < 1e-9 && Math.abs(jan.x - 3.1) < 0.01, JSON.stringify(jan));
  // laje: 6,14 × 4,14 com 10 cm, cota 2,80 (face de baixo)
  const lj = t0.areas.find((a) => a.tipo === "laje"); assert.ok(lj && lj.esp === 0.1 && lj.cota === 2.8 && lj.pts.length === 4, JSON.stringify(lj));
  // ambiente com o nome decodificado
  assert.deepStrictEqual(t0.espacos.map((e) => e.nome), ["Sala é estar"]); assert.ok(t0.espacos[0].pts.length === 4);
  assert.deepStrictEqual({ p: r.resumo.portas, j: r.resumo.janelas, l: r.resumo.lajes, a: r.resumo.ambientes }, { p: 1, j: 1, l: 1, a: 1 });
});
t("separador entre dois ambientes encostados sem parede", () => {
  const P = (x, y) => ({ x, y });
  const esp = [{ nome: "Sala", pts: [P(0, 0), P(4, 0), P(4, 3), P(0, 3)] }, { nome: "Cozinha", pts: [P(4, 0), P(7, 0), P(7, 3), P(4, 3)] }];
  const sem = M.ifcSeparadores(esp, []); assert.strictEqual(sem.length, 1); assert.ok(Math.abs(sem[0][0].x - 4) < 1e-9);
  // com parede entre eles: nada
  assert.strictEqual(M.ifcSeparadores(esp, [{ a: P(4, -0.1), b: P(4, 3.1), t: 0.14 }]).length, 0);
  // parede só em parte: separador no resto
  const parte = M.ifcSeparadores(esp, [{ a: P(4, 0), b: P(4, 1.5), t: 0.14 }]); assert.strictEqual(parte.length, 1); assert.ok(Math.abs(Math.hypot(parte[0][1].x - parte[0][0].x, parte[0][1].y - parte[0][0].y) - 1.5) < 1e-9);
});
t("quantidades do arquivo inteiro: paredes sem os vãos, porta, janela, piso, ambiente e tipologia", () => {
  const q = M.tpLerIfc(casa()).quantidades;
  assert.strictEqual(q.paredes, 8);
  assert.ok(Math.abs(q.paredesM2 - 107.12) < 0.02, q.paredesM2);   // 20 m × 2,80 − (0,8×2,1 + 1,2×1,0) + 20 m × 2,70
  assert.deepStrictEqual([q.portas, q.janelas, q.portoes, q.murosM2], [1, 1, 0, 0]);
  assert.ok(Math.abs(q.pisosM2 - 25.42) < 0.02, q.pisosM2);         // 6,14 × 4,14
  assert.deepStrictEqual([q.ambientes, q.pavimentosHab, q.tipologia], [1, 2, "Sobrado"]);
  assert.deepStrictEqual(q.espacos.map((e) => e.nome), ["Sala é estar"]);
});
t("níveis do Revit a menos de 2 m (rua, térreo) são um pavimento só: térrea", () => {
  const r = M.tpLerIfc(casa({ pavs: [{ z: 0, h: 2800 }, { z: 400, h: 2700 }] }));
  assert.strictEqual(r.pavimentos.length, 1); assert.strictEqual(r.pavimentos[0].paredes.length, 8);
  assert.strictEqual(r.quantidades.tipologia, "Térrea");
});
t("platibanda fica na altura do arquivo e nível de cobertura não vira pavimento (LCarvalho)", () => {
  // térreo com platibanda a 3,00 m; "N3-COBERTURA" com as 4 paredes da torre (2,50 m), sem porta
  const r = M.tpLerIfc(casa({ pavs: [{ z: 0, h: 2800, mais: [[0, 0, 6000, 0, 3000, 700]] }, { z: 2900, h: 2500, nome: "N3-COBERTURA" }] }));
  assert.ok(!r.erro, r.erro); assert.strictEqual(r.pavimentos.length, 1, "térrea"); const p = r.pavimentos[0];
  assert.strictEqual(p.paredes.length, 4, "só as paredes de piso"); assert.ok(p.paredes.every((w) => w.h === 2.8));
  const s = p.areas.filter((a) => a.tipo === "solido"); assert.ok(s.length === 5 && s.every((a) => a.uso === "parede"), JSON.stringify(s));
  const pl = s.find((a) => a.cota === 3); assert.ok(pl && pl.esp === 0.7, JSON.stringify(pl));
  assert.ok(s.filter((a) => a.cota === 2.9 && a.esp === 2.5).length === 4, "torre em 2,90");
  assert.ok(r.avisos.some((a) => /N3-COBERTURA/.test(a)), JSON.stringify(r.avisos));
  assert.ok(!p.areas.some((a) => a.tipo === "contrapiso"), "a laje de cobertura não vira contrapiso de cima");
  // um segundo pavimento de verdade continua pavimento
  assert.strictEqual(M.tpLerIfc(casa()).pavimentos.length, 2);
});
t("nicho não é vão; vai e vem é porta de uma folha; revestimento e contenção não são alvenaria", () => {
  const r = M.tpLerIfc(casa({ swing: true, nicho: true, pavs: [{ z: 0, h: 2800, mais: [[0, -150, 6000, -150, 0, 2800, "REVESTIMENTO PEDRA", 60], [0, -3000, 6000, -3000, -1500, 1300, "parede de contencao", 200], [0, -2000, 3000, -2000, -1500, 1400, "PAREDE PISCINA", 200]] }] }));
  const p = r.pavimentos[0], abs = p.paredes.flatMap((w) => w.ab || []); assert.strictEqual(p.paredes.length, 4);
  assert.strictEqual(abs.filter((o) => o.tipo === "porta_giro").length, 2); assert.ok(!abs.some((o) => o.tipo === "porta_giro2"));
  assert.ok(!abs.some((o) => o.tipo === "vao"), JSON.stringify(abs)); assert.ok(r.avisos.some((a) => /nicho/.test(a)));
  assert.deepStrictEqual(p.areas.filter((a) => a.tipo === "solido").map((a) => [a.uso, a.cota]).sort(), [["contencao", -1.5], ["piscina", -1.5], ["revestimento", 0]]);
  assert.ok(Math.abs(r.quantidades.revestimentoM2 - 16.8) < 0.01, r.quantidades.revestimentoM2);
});
t("malha: contorno verdadeiro com furo (rua em volta do lote), não a casca convexa", () => {
  const z = (x) => -0.1 * x, F = (l) => ({ pts: l.map(([x, y]) => [x, y, z(x)]), furos: [] });
  // anel 10 × 10 com miolo 4 × 4 aberto, em 8 faces
  const xs = [0, 3, 7, 10], faces = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== 1 || j !== 1) faces.push(F([[xs[i], xs[j]], [xs[i + 1], xs[j]], [xs[i + 1], xs[j + 1]], [xs[i], xs[j + 1]]]));
  const s = M.ifcSuperficieDeCima(faces); assert.strictEqual(s.contornos.length, 1); assert.strictEqual(s.contornos[0].furos.length, 1); assert.ok(Math.abs(s.area - 84) < 1e-9);
  const P = M.ifcComFuros(s.contornos[0].pts, s.contornos[0].furos); assert.ok(Math.abs(M.ifcAreaPoli(P) - 84) < 1e-9, "área sem o miolo");
  assert.ok(!M.ifcDentro([5, 5.01], P) && M.ifcDentro([1.5, 5.01], P) && M.ifcDentro([8.5, 1.3], P));
  // terreno com o buraco da piscina, e a divisa em linhas soltas (uma ao contrário)
  const f = M.ifcFaceMenos([[0, 0, 0], [10, 0, 1], [10, 10, 1], [0, 10, 0]], [[2, 2], [5, 2], [5, 4], [2, 4]]);
  assert.ok(Math.abs(f.reduce((t, q) => t + M.ifcAreaPoli(q), 0) - 94) < 1e-6); assert.ok(f.every((q) => q.every((p) => Math.abs(p[2] - p[0] / 10) < 1e-9)), "altura interpolada");
  assert.ok(Math.abs(M.ifcAreaPoli(M.ifcFecharLinhas([[[0, 0], [10, 0]], [[10, 20], [10, 0]], [[10, 20], [0, 20]], [[0, 20], [0, 0]]])) - 200) < 1e-9);
  assert.strictEqual(M.ifcFecharLinhas([[[0, 0], [10, 0]], [[10, 20], [0, 20]]]), null);
});
t("parede com o perfil editado no Revit: a passagem vira vão, a porta não se repete e o topo inclinado não conta (Tiago)", () => {
  // face da parede de 10 × 3 m, com passagem de 4 × 2 (de x 2 a 6, z 0,5 a 2,5) e o buraco de uma porta (x 8 a 9)
  const q = (x, z) => [x, 0, z], face = (P, furos = []) => ({ pts: P.map(([x, z]) => q(x, z)), furos: furos.map((h) => h.map(([x, z]) => q(x, z))) });
  const f = face([[0, 0], [8, 0], [8, 2.1], [9, 2.1], [9, 0], [10, 0], [10, 3], [0, 3]], [[[2, 0.5], [2, 2.5], [6, 2.5], [6, 0.5]]]);
  const r = M.ifcRecortesDaParede([f], [0, 0], [1, 0], 10, 0, 3, [[8, 9, 0, 2.1]]);
  assert.strictEqual(r.length, 1, JSON.stringify(r)); assert.deepStrictEqual(r[0].map((v) => Math.round(v * 100) / 100), [2, 6, 0.5, 2.5]);
  const oitao = face([[0, 0], [10, 0], [10, 1], [5, 3], [0, 1]]); assert.strictEqual(M.ifcRecortesDaParede([oitao], [0, 0], [1, 0], 10, 0, 3, []).filter((x) => x[2] < 1).length, 0);
});
t("muro em arco de raio grande acompanha a curva (até 1 cm)", () => {
  const m = M.ifcModelo("DATA;\n#1=IFCCARTESIANPOINT((0.,0.));\n#2=IFCAXIS2PLACEMENT2D(#1,$);\n#3=IFCCIRCLE(#2,250.);\n#4=IFCTRIMMEDCURVE(#3,(IFCPARAMETERVALUE(0.)),(IFCPARAMETERVALUE(0.12)),.T.,.PARAMETER.);\nENDSEC;");
  const c = M.ifcCurva(m, { r: 4 }); for (let i = 0; i + 1 < c.length; i++) assert.ok(250 - Math.hypot((c[i][0] + c[i + 1][0]) / 2, (c[i][1] + c[i + 1][1]) / 2) <= 0.0101, "corda longe do arco");
  assert.ok(Math.abs(M.ifcAreaPoli(M.ifcRecorte([[0, 0], [10, 0], [10, 5], [0, 5]], [[4, 9], [4, -9], [20, -9], [20, 9]])) - 30) < 1e-9);
});
t("correções confirmadas (IA): valem por tipo de peça, a medida continua a do arquivo, e sem correção nada muda", () => {
  const op = { swing: true, pavs: [{ z: 0, h: 2800, mais: [[0, -150, 6000, -150, 0, 2800, "PEDRA FINA", 100], [0, -3000, 6000, -3000, 0, 1600, "BARREIRA", 200]] }, { z: 2900, h: 2500, nome: "COBERTURA" }] }, sem = M.tpLerIfc(casa(op));
  const g = (r, c, n) => r.tipos.find((t) => t.classe === c && t.nome === n);
  assert.deepStrictEqual([g(sem, "parede", "PEDRA FINA").atual, g(sem, "nivel", "COBERTURA").atual, g(sem, "porta", "Porta de Giro Lisa").material], ["alvenaria", "cobertura", "madeira"]);
  assert.ok(Math.abs(g(sem, "parede", "PEDRA FINA").m2 - 16.8) < 0.01 && g(sem, "piso", "Laje").atual === "laje");
  assert.ok(sem.tipos.every((t) => t.materiais === undefined), "arquivo sem material não inventa");
  const regras = { "parede|pedra fina": { destino: "revestimento" }, "parede|barreira": { destino: "contencao" }, "nivel|cobertura": { destino: "pavimento" }, "porta|porta de giro lisa": { destino: "porta_correr", material: "aluminio" }, "ambiente|sala é estar": { destino: "area" }, "ambiente|sala e estar": { destino: "area" }, "piso|laje": { destino: "inventado" } };
  const com = M.tpLerIfc(casa(op), { regras }), p = com.pavimentos[0]; assert.strictEqual(sem.pavimentos.length, 1); assert.strictEqual(com.pavimentos.length, 2);
  assert.deepStrictEqual(p.areas.filter((a) => a.tipo === "solido" && a.uso !== "parede").map((a) => a.uso).sort(), ["contencao", "revestimento"]); assert.strictEqual(p.paredes.length, 4);
  const pt = p.paredes.flatMap((w) => w.ab || []).find((o) => o.nomeIfc === "Porta de Giro Lisa"); assert.deepStrictEqual([pt.tipo, pt.mat, pt.larg, pt.alt], ["porta_correr", "aluminio", 0.9, 2.1]);
  assert.strictEqual(p.espacos.length, 0); assert.ok(p.areas.some((a) => a.tipo === "laje"), "destino que não existe é ignorado"); assert.ok(g(com, "parede", "PEDRA FINA").corrigido);
});
t("fase só com muros (demolir): mede sem desenhar", () => {
  const txt = casa({ pavs: [{ z: 0, h: 1600 }] });
  assert.ok(M.tpLerIfc(txt).erro, "sem a opção, o desenho continua recusando");
  const r = M.tpLerIfc(txt, { aceitarSemPavimento: true });
  assert.ok(!r.erro && r.pavimentos.length === 0, JSON.stringify(r.erro));
  assert.deepStrictEqual([r.quantidades.paredes, r.quantidades.muros, r.quantidades.tipologia], [4, 4, ""]);
  assert.ok(Math.abs(r.quantidades.murosM2 - 29.12) < 0.02, r.quantidades.murosM2);   // 20 × 1,60 − 2,88
  assert.ok(Math.abs(r.quantidades.paredesM2 - r.quantidades.murosM2) < 1e-9, "muro é alvenaria");
});
t("arquivo que não é IFC: erro claro", () => {
  assert.ok(M.tpLerIfc("isto não é um ifc").erro);
  assert.ok(/paredes/.test(M.tpLerIfc("ISO-10303-21;\nDATA;\n#1=IFCPROJECT('p',$,$,$,$,$,$,$,$);\nENDSEC;").erro));
});

t("telha: pelo material do arquivo; sem material, pela inclinação", () => {
  const q = (txt, pct) => { const r = M.ifcTipoTelha(txt, pct); return r.telha + " / " + r.por; };
  assert.strictEqual(q("Telhado básico:telha ceramica madeiramento | .telha ceramica | Madeira", 35), "Telha Barro Portuguesa / nome");
  assert.strictEqual(q("Telhado: Telha Metálica Trapezoidal", 30), "Telha Metálica Simples / nome");   // o material vence a inclinação
  assert.strictEqual(q("Cobertura sanduíche PIR 30 mm", 10), "Telha Metálica Termoacústica / nome");
  assert.strictEqual(q("Telhado: Fibrocimento 8mm", 15), "Telha Fibrocimento 8mm / nome");
  assert.strictEqual(q("Telhado básico:OC_ESTUDO (E=5 cm) | .OC_ESTUDO - Sem Setorização - Volume", 8), "Telha Metálica Simples / inclinação");
  assert.strictEqual(q("OC_ESTUDO", 18), "Telha Fibrocimento 6mm / inclinação");
  assert.strictEqual(q("OC_ESTUDO", 32), "Telha Barro Portuguesa / inclinação");
  // plano com 20% de caimento
  assert.ok(Math.abs(M.ifcInclinacao([[0, 0, 0], [5, 0, 0], [0, 4, 0.8], [5, 4, 0.8], [2, 2, 0.4]]) - 0.2) < 1e-9);
});

t("portão: tipo e modelo pelo nome; cobertura de vidro", () => {
  assert.strictEqual(M.ifcTipoPortao("Portão basculante - barras verticais:3,69X2,50", 3.69), "portao_basculante");
  assert.strictEqual(M.ifcTipoPortao("Portão de correr metalon", 4), "portao_correr");
  assert.strictEqual(M.ifcTipoPortao("Portão de abrir 2 folhas", 3), "portao_giro");
  assert.strictEqual(M.ifcTipoPortao("Portão social", 1.0), "portao_giro");       // estreito: de pedestre
  assert.strictEqual(M.ifcTipoPortao("Portão garagem", 3), "portao_basculante");
  assert.strictEqual(M.ifcModeloPortao("Portão basculante - barras verticais"), "barras");
  assert.strictEqual(M.ifcModeloPortao("Portão basculante chapa lambril"), "fechado");
  assert.strictEqual(M.ifcTipoTelha("Telhado básico:vidro | vidro laminado", 5).telha, "Cobertura de Vidro");
  assert.strictEqual(M.ifcTipoTelha("telha metálica sanduíche", 8).telha, "Telha Metálica Termoacústica");
});
t("esquadria desmontada (folhas soltas de parede cortina): vira uma porta de correr só, com as folhas contadas", () => {
  // três folhas de 1,05 × 2,50 m, cada uma num trilho, com o vidro dentro; e uma mesa de vidro, que não é esquadria
  let n = 900000; const L = [], ent = (x) => { L.push(`#${++n}= ${x};`); return "#" + n; };
  const caixa = (nome, x, y, z, lx, ly, h) => { const o = ent(`IFCCARTESIANPOINT((${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}))`), pl = ent(`IFCLOCALPLACEMENT($,${ent(`IFCAXIS2PLACEMENT3D(${o},$,$)`)})`), p2 = ent(`IFCAXIS2PLACEMENT2D(${ent("IFCCARTESIANPOINT((0.,0.))")},$)`), pf = ent(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${p2},${lx.toFixed(1)},${ly.toFixed(1)})`), so = ent(`IFCEXTRUDEDAREASOLID(${pf},${ent(`IFCAXIS2PLACEMENT3D(${ent("IFCCARTESIANPOINT((0.,0.,0.))")},$,$)`)},${ent("IFCDIRECTION((0.,0.,1.))")},${h.toFixed(1)})`), rp = ent(`IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(${so}))`); return ent(`IFCBUILDINGELEMENTPROXY('x',$,'${nome}',$,$,${pl},${ent(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rp}))`)},$,$)`); };
  [0, 1, 2].forEach((k) => { caixa("OC_ESQUADRIA - Painel de Vidro:Preto:" + k, 20000 + k * 1000, 3000 + k * 50, 0, 1050, 40, 2500); caixa("OC_ESQUADRIA - Painel Vertical:Vidro:" + k, 20000 + k * 1000, 3000 + k * 50, 50, 950, 10, 2400); });
  caixa("Mesa de vidro:1", 20000, 9000, 0, 1500, 50, 750); ent("IFCCURTAINWALL('c',$,'Parede cortina',$,$,$,$,$)");
  const r = M.tpLerIfc(casa().replace(/ENDSEC;\s*END-ISO/, L.join("\n") + "\nENDSEC;\nEND-ISO")), ps = r.pavimentos.flatMap((p) => p.paredes).filter((w) => w.soPortao);
  assert.strictEqual(ps.length, 1); const o = ps[0].ab[0]; assert.ok(o.tipo === "porta_correr" && o.folhas === 3 && Math.abs(o.larg - 3.05) < 0.01 && Math.abs(o.alt - 2.5) < 0.01 && o.mat === "aluminio", JSON.stringify(o)); assert.strictEqual(r.cortinasVazias, 1); assert.ok(r.avisos.some((a) => /desmontada/.test(a)));
});
t("material da porta pelo que o arquivo diz", () => {
  assert.strictEqual(M.ifcMaterialDaPorta(".Alumínio preto | .Vidro"), "aluminio"); assert.strictEqual(M.ifcMaterialDaPorta("Esmalte Fendi acetinado"), "madeira");
  assert.strictEqual(M.ifcMaterialDaPorta("Metal - Black | Wood - Birch"), null); assert.strictEqual(M.ifcMaterialDaPorta(""), null);
});
t("muro que começa abaixo do piso guarda quanto desce; parede da casa não", () => {
  const r = M.tpLerIfc(casa({ pavs: [{ z: 0, h: 2800, mais: [[-3000, -3000, 9000, -3000, -400, 2300, "Alvenaria para muro 15 cm"], [2000, 100, 2000, 3900, -400, 3200, "PAREDE"]] }, { z: 2900, h: 2700 }] })).pavimentos[0].paredes;
  const m = r.filter((w) => w.desce); assert.ok(m.length === 1 && m[0].desce === 0.4 && m[0].h === 1.9, JSON.stringify(m)); assert.ok(r.some((w) => w.h === 2.8 && Math.abs(w.a.x - w.b.x) + Math.abs(w.a.y - w.b.y) < 5.5 && w.desce == null)); assert.ok(r.every((w) => !("_muro" in w) && !("_zb" in w)));
});
t("parede com o perfil em malha: o que falta numa face só é nicho; nas duas, é vão", () => {
  const F = (y, furo) => ({ pts: y ? [[0, y, 0], [2, y, 0], [2, y, 2], [0, y, 2]] : [[0, 0, 0], [0, 0, 2], [2, 0, 2], [2, 0, 0]], furos: furo ? [[[0.5, y, 0.5], [1, y, 0.5], [1, y, 1.5], [0.5, y, 1.5]]] : [] });
  const r = (f0, f1) => M.ifcRecortesDaParede([F(0, f0), F(0.15, f1)], [0, 0], [1, 0], 2, 0, 2, []); assert.strictEqual(r(true, true).length, 1); assert.strictEqual(r(true, false).length, 0); assert.strictEqual(r(false, true).length, 0);
});
t("portão de prancha ou ripado é fechado; de barras, não", () => { assert.strictEqual(M.ifcModeloPortao("Portão giro quadro com jogo prancha madeira"), "fechado"); assert.strictEqual(M.ifcModeloPortao("Portão ripado"), "fechado"); assert.strictEqual(M.ifcModeloPortao("Portão basculante - barras verticais"), "barras"); });
t("janela demolida no Revit (vão tapado por parede do mesmo tamanho): volta na obra nova; na reforma, fica demolida", () => {
  const op = { demolida: true, pavs: [{ z: 0, h: 2800, mais: [[1800, 4000, 300, 4000, 1100, 1000, "PAREDE"]] }, { z: 2900, h: 2700 }] }, conta = (r) => r.pavimentos[0].paredes.flatMap((w) => w.ab || []).filter((o) => /demolida/.test(o.nomeIfc || ""));
  const r = M.tpLerIfc(casa(op)), j = conta(r); assert.ok(j.length === 1 && j[0].tipo === "janela_correr" && j[0].folhas === 2 && Math.abs(j[0].larg - 1.5) < 0.01 && Math.abs(j[0].peit - 1.1) < 0.01, JSON.stringify(j));
  assert.ok(r.repostas.length === 1 && r.repostas[0].paredes.length === 1 && r.avisos.some((a) => /demolida/.test(a))); assert.ok(!r.pavimentos[0].paredes.some((w) => Math.abs(w.h - 1) < 0.01), "a parede do vão sai");
  const f = M.tpLerIfc(casa(op), { reforma: true }); assert.ok(!conta(f).length && !f.repostas);
});
t("moldura em volta da janela (caixaria vazada, modelada como móvel): vira moldura de concreto da janela, com espessura mínima", () => {
  // janela da parede norte: vão de x 2300 a 3500, z 1100 a 2100; anel de 15 mm, 220 mm para fora (y 4070 a 4290)
  const faz = (x0, esp, nome) => { let n = 910000; const L = [], ent = (x) => { L.push(`#${++n}= ${x};`); return "#" + n; }, pt = (a, b) => ent(`IFCCARTESIANPOINT((${a.toFixed(1)},${b.toFixed(1)}))`), ret = (a, b, c, d) => { const P = [pt(a, b), pt(c, b), pt(c, d), pt(a, d)]; return ent(`IFCPOLYLINE((${P.join(",")},${P[0]}))`); };
    const pf = ent(`IFCARBITRARYPROFILEDEFWITHVOIDS(.AREA.,$,${ret(-esp, -esp, 1200 + esp, 1000 + esp)},(${ret(0, 0, 1200, 1000)}))`), a = Math.PI / 6, w = (x, y) => [5000 + x * Math.cos(a) - y * Math.sin(a), 7000 + x * Math.sin(a) + y * Math.cos(a)], o = w(x0, 4290);
    // eixos do perfil: x ao longo da parede, y para cima; extrusão para dentro (−n)
    const ax = ent(`IFCAXIS2PLACEMENT3D(${ent(`IFCCARTESIANPOINT((${o[0].toFixed(3)},${o[1].toFixed(3)},1100.))`)},${ent(`IFCDIRECTION((${Math.sin(a).toFixed(6)},${(-Math.cos(a)).toFixed(6)},0.))`)},${ent(`IFCDIRECTION((${Math.cos(a).toFixed(6)},${Math.sin(a).toFixed(6)},0.))`)})`);
    const so = ent(`IFCEXTRUDEDAREASOLID(${pf},${ent(`IFCAXIS2PLACEMENT3D(${ent("IFCCARTESIANPOINT((0.,0.,0.))")},$,$)`)},${ent("IFCDIRECTION((0.,0.,1.))")},220.)`), rp = ent(`IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(${so}))`);
    ent(`IFCFURNISHINGELEMENT('m',$,'${nome}',$,$,${ent(`IFCLOCALPLACEMENT($,${ax})`)},${ent(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rp}))`)},$)`); return casa().replace(/ENDSEC;\s*END-ISO/, L.join("\n") + "\nENDSEC;\nEND-ISO"); };
  const jan = (r) => r.pavimentos[0].paredes.flatMap((w) => w.ab || []).find((o) => o.tipo !== "porta_giro"), r = M.tpLerIfc(faz(2300, 15, "Caixaria:MDF 15 mm:9")), q = jan(r).moldura;
  assert.ok(q && q.esp === 0.1 && Math.abs(q.espArquivo - 0.015) < 0.001 && Math.abs(q.prof - 0.22) < 0.01, JSON.stringify(q)); assert.ok(r.molduras.length === 1 && r.avisos.some((a) => /moldura/i.test(a)));
  const g = jan(M.tpLerIfc(faz(2300, 80, "Moldura de concreto:9"))).moldura; assert.ok(g && Math.abs(g.esp - 0.08) < 0.001 && !g.espArquivo, JSON.stringify(g));
  assert.ok(!jan(M.tpLerIfc(faz(3800, 15, "Caixaria:nicho:9"))).moldura, "caixaria longe da janela continua móvel");
});
t("grade fixa e material do portão pelo nome", () => {
  assert.strictEqual(M.ifcTipoPortao("Gradil fixo metalon", 2), "grade_fixa");
  assert.strictEqual(M.ifcTipoPortao("Portão de giro com grade", 1), "portao_giro");
  assert.strictEqual(M.ifcMaterialPortao("Portão de correr alumínio"), "aluminio");
  assert.strictEqual(M.ifcMaterialPortao("Portão pivotante em ipê"), "madeira");
  assert.strictEqual(M.ifcMaterialPortao("Portão basculante - barras verticais"), "aco");
});
t("cômodo sem nome no arquivo: reconhecido pelo que tem dentro e pelas portas", () => {
  // quarto | banheiro em cima; embaixo, corredor de fora a fora; à direita, cozinha
  const R = (nome, x0, y0, x1, y1) => ({ nome, pts: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }] }), S = [R("q", 0, 0, 4, 3), R("b", 4, 0, 6, 3), R("c", 0, 3, 6, 4.2), R("k", 6, 0, 10, 4.2)], em = (p, r) => p.x > r.pts[0].x && p.x < r.pts[2].x && p.y > r.pts[0].y && p.y < r.pts[2].y;
  const w = (x0, y0, x1, y1, ab) => ({ a: { x: x0, y: y0 }, b: { x: x1, y: y1 }, t: 0.1, h: 2.8, ...(ab ? { ab } : {}) }), d = (x) => ({ tipo: "porta_giro", x, larg: 0.8, alt: 2.1, peit: 0 });
  const f = (pistas, porta = 1.5) => { const L = M.ifcNomearComodos({ pistas, abertos: [], detectar: (_, p) => { const r = S.find((q) => em(p, q)); return r ? { pts: r.pts } : { aberto: true }; }, areas: [{ tipo: "laje", pts: R("", 0, 0, 10, 4.2).pts }],
    paredes: [w(0, 0, 10, 0), w(4, 0, 4, 3, porta ? [d(porta)] : null), w(0, 3, 6, 3, [d(2)].concat(porta ? [] : [d(5)])), w(6, 0, 6, 4.2, [d(3.6)]), w(0, 4.2, 10, 4.2), w(0, 0, 0, 4.2), w(10, 0, 10, 4.2)] }); return Object.fromEntries(S.map((q) => [q.nome, (L.find((c) => c.pts === q.pts) || {}).nome])); };
  const P = [{ t: "cama", x: 2, y: 1 }, { t: "bacia", x: 5, y: 1 }, { t: "banho", x: 5, y: 2 }, { t: "fogao", x: 8, y: 1 }, { t: "sofa", x: 8, y: 3 }];
  assert.deepStrictEqual(f(P), { q: "Suíte", b: "WC Suíte", c: "Circulação", k: "Sala e cozinha" });
  assert.deepStrictEqual(f(P, 0), { q: "Quarto", b: "Banheiro", c: "Circulação", k: "Sala e cozinha" }); // banheiro que abre para o corredor
  assert.deepStrictEqual(f([{ t: "bacia", x: 5, y: 1 }], 0), { q: "Ambiente", b: "Lavabo", c: "Circulação", k: "Ambiente" });
  assert.strictEqual(M.ifcNomearComodos({ pistas: P, abertos: [], paredes: [], areas: [], detectar: () => ({ aberto: true }) }).length, 0);
});
console.log(`${ok} passou, ${falhou} falhou`);
if (falhou) process.exitCode = 1;
