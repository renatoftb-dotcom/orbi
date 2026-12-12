// Testes do importador de IFC (src/modules/ifc-import.jsx). Uso: node ifc-import.test.mjs
import { readFileSync } from "fs";
import assert from "assert";
const src = readFileSync(new URL("./src/modules/ifc-import.jsx", import.meta.url), "utf-8");
const M = new Function(src + "\nreturn { tpLerIfc, ifcLerEntidades, ifcSeparadores, ifcTipoTelha, ifcInclinacao, ifcTipoPortao, ifcModeloPortao, ifcMaterialPortao };")();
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
    const st = ent(`IFCBUILDINGSTOREY('s${k}',$,'Piso ${k}',$,$,${plSt},$,$,.ELEMENT.,${pv.z}.)`);
    const els = [];
    const parede = (x0, y0, x1, y1) => {
      const Lw = Math.hypot(x1 - x0, y1 - y0), dx = ((x1 - x0) / Lw).toFixed(6), dy = ((y1 - y0) / Lw).toFixed(6);
      const pl = lp(plSt, ax3(pt3(x0, y0, 0), dir3(0, 0, 1), dir3(dx, dy, 0)));
      const eixo = ent(`IFCPOLYLINE((${pt2(0, 0)},${pt2(Lw, 0)}))`);
      const repA = ent(`IFCSHAPEREPRESENTATION($,'Axis','Curve2D',(${eixo}))`);
      const perf = ent(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${ent(`IFCAXIS2PLACEMENT2D(${pt2(Lw / 2, 0)},$)`)},${Lw}.,140.)`);
      const sol = ent(`IFCEXTRUDEDAREASOLID(${perf},${ax3(pt3(0, 0, 0))},${dir3(0, 0, 1)},${pv.h}.)`);
      const repB = ent(`IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(${sol}))`);
      const w = ent(`IFCWALLSTANDARDCASE('w',$,'Parede',$,$,${pl},${ent(`IFCPRODUCTDEFINITIONSHAPE($,$,(${repA},${repB}))`)},$)`);
      els.push(w); return { w, pl, Lw };
    };
    const sul = parede(0, 0, 6000, 0); parede(6000, 0, 6000, 4000); const norte = parede(6000, 4000, 0, 4000); parede(0, 4000, 0, 0);
    if (k === 0) {
      // abertura: caixa em coordenadas da parede (x ao longo do eixo, y atravessa, z para cima)
      const abertura = (host, x0, larg, z0, alt, fill) => {
        const pl = lp(host.pl, ax3(pt3(x0, -200, z0)));
        const perf = ent(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${ent(`IFCAXIS2PLACEMENT2D(${pt2(larg / 2, 200)},$)`)},${larg}.,400.)`);
        const sol = ent(`IFCEXTRUDEDAREASOLID(${perf},${ax3(pt3(0, 0, 0))},${dir3(0, 0, 1)},${alt}.)`);
        const op = ent(`IFCOPENINGELEMENT('o',$,$,$,$,${pl},${ent(`IFCPRODUCTDEFINITIONSHAPE($,$,(${ent(`IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(${sol}))`)}))`)},$,.OPENING.)`);
        ent(`IFCRELVOIDSELEMENT('v',$,$,$,${host.w},${op})`);
        if (fill) { const el = ent(fill(lp(pl, ax3(pt3(0, 0, 0))))); ent(`IFCRELFILLSELEMENT('f',$,$,$,${op},${el})`); }
      };
      abertura(sul, 1000, 800, 0, 2100, (pl) => `IFCDOOR('d',$,'Porta',$,$,${pl},$,$,2100.,800.,.DOOR.,.SINGLE_SWING_LEFT.,$)`);
      abertura(norte, 2500, 1200, 1100, 1000, (pl) => `IFCWINDOW('j',$,'Janela',$,$,${pl},$,$,1000.,1200.,.WINDOW.,.SINGLE_PANEL.,$)`);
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
t("grade fixa e material do portão pelo nome", () => {
  assert.strictEqual(M.ifcTipoPortao("Gradil fixo metalon", 2), "grade_fixa");
  assert.strictEqual(M.ifcTipoPortao("Portão de giro com grade", 1), "portao_giro");
  assert.strictEqual(M.ifcMaterialPortao("Portão de correr alumínio"), "aluminio");
  assert.strictEqual(M.ifcMaterialPortao("Portão pivotante em ipê"), "madeira");
  assert.strictEqual(M.ifcMaterialPortao("Portão basculante - barras verticais"), "aco");
});
console.log(`${ok} passou, ${falhou} falhou`);
if (falhou) process.exitCode = 1;
