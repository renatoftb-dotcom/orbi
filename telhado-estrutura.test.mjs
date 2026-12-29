// Estrutura do telhado lançada sobre a geometria do Projetar (tpTelhadoGeo) —
// espigões, meias-tesouras, mãos-francesas e contraventamento.
//   node telhado-estrutura.test.mjs
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(raiz, "src", "modules", "teste-projeto.jsx"), "utf8"), es = readFileSync(join(raiz, "src", "modules", "estrutural.jsx"), "utf8");
const corte = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error("Marcador não encontrado: " + (i < 0 ? a : b)); return src.slice(i, j); };
const puro = corte("const TP_AZUL", "let _tpThreePromise") + "\n" + corte("// Geometria de polígonos", "// Editor em tela cheia.");
const T = new Function("useState", "useRef", "useEffect", es + "\n" + puro + "\nreturn { tpAreaPoli, tpDentroPoli, tpLimparContorno, tpLadosRecuados, tpDividirLado, tpTirarCanto, tpMoverLado, tpContornoNoPonto, tpOitoes, tpLinhasOitao, tpDesenhoParaObra, tpDesenhoParaObraPavs, tpClassificarQtd, tpTabelasDesenho, tpTelhadoGeo, esMadeiramento, tpJuntarGeosTelhado, tpEncostam, esVentoTelhado, esCalcularEstrutura };")(() => [], () => ({}), () => {});

const testes = []; let falhas = 0; const teste = (n, f) => testes.push([n, f]);
const ret = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const W = (ax, ay, bx, by) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, t: 0.14, h: 2.8 });
const paredes = [W(0, 0, 10, 0), W(10, 0, 10, 8), W(10, 8, 0, 8), W(0, 8, 0, 0), W(5, 0, 5, 8)];
const quatro = [0, 1, 2, 3].map(() => ({ inclina: true, pct: 30 })), duas = [{ inclina: true, pct: 30 }, { inclina: false }, { inclina: true, pct: 30 }, { inclina: false }];
const lanca = (lados, lajes, material = "madeira") => {
  const a = { tipo: "telhado", pts: ret(0, 0, 10, 8), telha: material === "aco" ? "Telha Metálica Simples" : "Telha Barro Portuguesa", beiral: 0.5, lados, cota: 2.8 }, g = T.tpTelhadoGeo(a);
  return { g, r: T.esMadeiramento(g, { telha: a.telha, gTelha: material === "aco" ? 0.06 : 0.45, q: 0.25, material, lajes, paredes, vento: { V0: 45 } }) };
};
const n = (r, tp) => r.pecas.filter((p) => p.tipo === tp).length;

teste("4 águas sobre laje: 4 espigões verificados, apoiados em pontaletes, e a sobrecarga chega toda aos apoios", () => {
  const { g, r } = lanca(quatro, [ret(0, 0, 10, 8)]);
  assert.ok(r.ok, JSON.stringify(r.verif.filter((v) => !v.ok)));
  assert.strictEqual(n(r, "espigao"), 4);
  assert.ok(r.verif.some((v) => v.tipo === "Espigões" && v.ok));
  assert.ok(Math.abs(r.qTotal - 0.25 * g.areaProjecao) / (0.25 * g.areaProjecao) < 0.03, `${r.qTotal} × ${0.25 * g.areaProjecao}`);
});
teste("4 águas sem laje: tesouras de espigão nas pontas da cumeeira, meias-tesouras nas águas das pontas e, na madeira, espigão longo apoiado numa meia-tesoura de canto", () => {
  for (const mat of ["madeira", "aco"]) {
    const { r } = lanca(quatro, [], mat);
    const falhas = r.verif.filter((v) => !v.ok);
    assert.ok(r.ok, mat + ": " + JSON.stringify(falhas));
    if (mat === "madeira") assert.ok(r.verif.some((v) => v.tipo === "Espigões em tesoura de canto"), "espigão de 6,4 m sem apoio no meio vira banzo de meia-tesoura de canto");
    assert.ok(r.tesouras.some((x) => x.meia), mat + ": meias-tesouras");
    assert.ok(n(r, "contraventamento") > 0, mat + ": contraventamento");
  }
});
teste("2 águas sobre laje: mãos-francesas nos pontaletes (travamento longitudinal); sem espigão", () => {
  const { r } = lanca(duas, [ret(0, 0, 10, 8)]);
  assert.ok(n(r, "maoFrancesa") > 0 && n(r, "espigao") === 0);
  assert.ok(r.verif.some((v) => v.tipo === "Mãos-francesas" && v.ok));
});
teste("2 águas sem laje: contraventamento das tesouras (X nas pontas, vertical na cumeeira, linha nos banzos inferiores)", () => {
  const { r } = lanca(duas, []);
  assert.ok(r.ok, JSON.stringify(r.verif.filter((v) => !v.ok)));
  assert.strictEqual(n(r, "contraventamento"), 7, "2 tesouras: X no plano (4) + X vertical na cumeeira (2) + 1 linha");
});

teste("vento pela NBR 6123:2023 (Tabela 7 duas águas, Tabela 8 uma água): valor da tabela e interpolação entre inclinações", () => {
  const u = T.esVentoTelhado(15, 0.4, true); assert.deepStrictEqual([u.ce, u.cpe], [-1.0, -2.0]);
  const a = T.esVentoTelhado(15, 0.4), b = T.esVentoTelhado(12.5, 1);
  assert.deepStrictEqual([a.ce, a.cpe], [-1.0, -1.4]);
  assert.ok(Math.abs(b.ce + 1.05) < 1e-9 && Math.abs(b.cpe + 1.9) < 1e-9, JSON.stringify(b));
});
teste("telhado em pedaços que se encostam (IFC / em L): junta num só, cada pedaço com tesouras na sua direção e nada sem apoio", () => {
  const I = { inclina: true, pct: 30 }, N = { inclina: false };
  const A = { tipo: "telhado", pts: ret(0, 0, 10, 8), telha: "Telha Barro Portuguesa", beiral: 0, lados: [I, N, I, N], cota: 2.8 };
  const B = { tipo: "telhado", pts: ret(3, 8, 7, 14), telha: "Telha Barro Portuguesa", beiral: 0, lados: [N, I, N, I], cota: 2.8 };
  assert.ok(T.tpEncostam(A.pts, B.pts));
  const pl = [W(0, 0, 10, 0), W(10, 0, 10, 8), W(10, 8, 7, 8), W(7, 8, 7, 14), W(7, 14, 3, 14), W(3, 14, 3, 8), W(3, 8, 0, 8), W(0, 8, 0, 0), W(3, 8, 7, 8)];
  const g = T.tpJuntarGeosTelhado([T.tpTelhadoGeo(A), T.tpTelhadoGeo(B)]);
  const r = T.esMadeiramento(g, { telha: A.telha, gTelha: 0.45, q: 0.25, lajes: [], paredes: pl, vento: { V0: 45 } });
  assert.ok(r.ok, JSON.stringify(r.verif.filter((v) => !v.ok)));
  assert.ok(r.tesouras.every((x) => Math.hypot(x.p1.x - x.p0.x, x.p1.y - x.p0.y) <= 8.01), "nenhuma tesoura atravessa os dois pedaços");
  assert.ok(r.tesouras.some((x) => Math.abs(x.p0.y - x.p1.y) < 0.01 && x.p0.y > 8), "o pedaço de trás tem tesouras na direção dele");
});
teste("peças à mão: apagar um pontalete tira o apoio; sem alterações volta ao automático; apoio novo vira pontalete", () => {
  const I = { inclina: true, pct: 30 }, N = { inclina: false };
  const a = { tipo: "telhado", pts: ret(0, 0, 10, 8), telha: "Telha Barro Portuguesa", beiral: 0, lados: [I, N, I, N], cota: 2.8 }, g = T.tpTelhadoGeo(a);
  const o = { telha: a.telha, gTelha: 0.45, q: 0.25, lajes: [ret(0, 0, 10, 8)], paredes, vento: { V0: 45 } };
  const r = T.esMadeiramento(g, o), pont = r.pecas.filter((p) => p.tipo === "pontalete");
  const p0 = pont.find((p) => p.a.x > 2 && p.a.x < 8);
  const r2 = T.esMadeiramento(g, { ...o, edicoes: [{ tipo: "apagar", x: p0.a.x, y: p0.a.y }] });
  assert.strictEqual(r2.pecas.filter((p) => p.tipo === "pontalete").length, pont.length - 1);
  assert.strictEqual(T.esMadeiramento(g, { ...o, edicoes: [] }).pecas.filter((p) => p.tipo === "pontalete").length, pont.length);
  const r3 = T.esMadeiramento(g, { ...o, edicoes: [{ tipo: "apagar", x: p0.a.x, y: p0.a.y }, { tipo: "apoio", x: p0.a.x + 0.4, y: p0.a.y }] });
  assert.strictEqual(r3.pecas.filter((p) => p.tipo === "pontalete").length, pont.length);
});
teste("telhado do IFC em águas separadas (uma água por pedaço): as tesouras atravessam o telhado inteiro, de parede a parede", () => {
  const I = { inclina: true, pct: 30 }, N = { inclina: false };
  const A = { tipo: "telhado", pts: ret(0, 0, 10, 4), telha: "Telha Barro Portuguesa", beiral: 0, lados: [I, N, N, N], cota: 2.8 };
  const B = { tipo: "telhado", pts: ret(0, 4, 10, 8), telha: "Telha Barro Portuguesa", beiral: 0, lados: [N, N, I, N], cota: 2.8 };
  const g = T.tpJuntarGeosTelhado([T.tpTelhadoGeo(A), T.tpTelhadoGeo(B)]);
  const r = T.esMadeiramento(g, { telha: A.telha, gTelha: 0.45, q: 0.25, lajes: [], paredes: paredes.slice(0, 4), vento: { V0: 45 } });
  assert.ok(r.ok, JSON.stringify(r.verif.filter((v) => !v.ok)));
  assert.ok(r.tesouras.length >= 3 && r.tesouras.every((x) => Math.abs(Math.hypot(x.p1.x - x.p0.x, x.p1.y - x.p0.y) - 8) < 0.05), JSON.stringify(r.tesouras.map((x) => [x.p0, x.p1])));
});
teste("caibro com vão acima de 70 cm leva 1 kN da montagem (NBR 7190-1, 10.2.1) e ripa respeita a seção mínima de 18 cm² (9.2.1)", () => {
  const { r } = lanca(duas, [ret(0, 0, 10, 8)]);
  const c = r.verif.find((v) => v.tipo === "Caibros"), rp = r.verif.find((v) => v.tipo === "Ripas");
  assert.ok(/1 kN/.test(c.texto) && c.sec.b * c.sec.h >= 0.0018 && rp.sec.b * rp.sec.h >= 0.0018 - 1e-9 && Math.min(rp.sec.b, rp.sec.h) >= 0.025, JSON.stringify([c, rp]));
});
teste("telhado sobre laje: os pontaletes descarregam na laje (carga distribuída dela), não direto nas vigas", () => {
  const P = (x, y) => ({ x, y }), casa = [W(0, 0, 8, 0), W(8, 0, 8, 6), W(8, 6, 0, 6), W(0, 6, 0, 0)];
  const laje = { tipo: "laje", pts: ret(0, 0, 8, 6), cota: 2.8, esp: 0.12 };
  const ap = [P(2, 2), P(4, 2), P(6, 2), P(2, 4), P(4, 4), P(6, 4)].map((p) => ({ ...p, g: 1, q: 0.5, sobre: "laje" }));
  const tel = { tipo: "telhado", pts: ret(-0.5, -0.5, 8.5, 6.5), telha: "Telha Barro Portuguesa", lados: [], _apoiosTelhado: ap };
  const r = T.esCalcularEstrutura([{ paredes: casa, areas: [laje, tel], nivel: 0 }], {});
  const pn = r.desc.pavimentos[0].paineis.filter((x) => x.laje === 0);
  const s = T.esCalcularEstrutura([{ paredes: casa, areas: [laje, { ...tel, _apoiosTelhado: [] }], nivel: 0 }], {}).desc.pavimentos[0].paineis.filter((x) => x.laje === 0);
  assert.ok(pn.length && Math.abs((pn[0].g - s[0].g) - 6 / 48) < 1e-6 && Math.abs((pn[0].q - s[0].q) - 3 / 48) < 1e-6, `${pn[0] && pn[0].g} × ${s[0] && s[0].g}`);
});

// ---- telhado recortado (L, T, U, com degraus)
const Pt = (l) => l.map(([x, y]) => ({ x, y })), emL = [[0, 0], [10, 0], [10, 4], [6, 4], [6, 9], [0, 9]];
const recorte = (l, inclina = () => true, beiral = 0.6, pct = () => 30) => { const pts = Pt(l); return T.tpTelhadoGeo({ tipo: "telhado", pts, telha: "Telha Barro Portuguesa", beiral, cota: 2.8, lados: pts.map((_, k) => ({ inclina: inclina(k), pct: pct(k) })) }); };
const perto = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;
teste("telhado em L, 30% em todos os lados: inclina, com uma água por lado, cumeeira no lugar e rincão", () => {
  for (const l of [emL, [...emL].reverse()]) {
    const g = recorte(l, undefined, 0);
    assert.strictEqual(g.plano, null); assert.strictEqual(g.facetas.length, 6);
    assert.ok(perto(g.areaProjecao, 70) && perto(g.areaReal, 70 * Math.sqrt(1.09)), `${g.areaReal}`);
    assert.ok(perto(g.cumeeira, 2.8 + 3 * 0.3), `${g.cumeeira}`);            // braço de 6 m: 3 m até a cumeeira
    assert.ok(perto(g.z({ x: 7, y: 2 }), 2.8 + 2 * 0.3) && perto(g.z({ x: 3, y: 5 }), 2.8 + 0.9)); // a cumeeira do braço de 4 m é mais baixa
    assert.ok(perto(g.z({ x: 5, y: 3 }), 2.8 + 0.3));                       // no rincão, 1 m para dentro do canto
    for (const f of g.facetas) for (const p of f.pts) assert.ok(perto(f.z(p), g.z(p), 2e-3), "as águas se encontram na mesma altura");
  }
  const b = recorte(emL); assert.ok(perto(b.areaProjecao, 94.24, 1e-2) && !b.beiralMenor); // 0,6 em volta
});
teste("recortado: oitão, uma água só, degrau de parede, T, U e recorte mais estreito que o beiral", () => {
  const o = recorte(emL, (k) => k !== 1 && k !== 4, 0); assert.strictEqual(o.facetas.length, 4); assert.ok(perto(o.areaReal, 70 * Math.sqrt(1.09)) && perto(o.z({ x: 9.99, y: 2 }), 3.4));
  const u = recorte(emL, (k) => k === 0, 0); assert.strictEqual(u.facetas.length, 1); assert.ok(perto(u.z({ x: 1, y: 9 }), 2.8 + 2.7));
  const d = recorte([[0, 0], [11, 0], [11, 6], [3, 6], [3, 6.2], [0, 6.2]]); assert.strictEqual(d.plano, null); assert.ok(perto(d.areaReal, d.areaProjecao * Math.sqrt(1.09)) && d.cumeeira > 3.6);
  const t = recorte([[0, 0], [12, 0], [12, 4], [8, 4], [8, 9], [4, 9], [4, 4], [0, 4]]); assert.ok(perto(t.areaProjecao, 94.64, 1e-2) && t.facetas.length === 8);
  const e = recorte([[0, 0], [12, 0], [12, 9], [7, 9], [7, 4], [6, 4], [6, 9], [0, 9]]); assert.ok(e.beiralMenor && e.plano === null && e.areaProjecao > 103);
  assert.strictEqual(recorte(emL, () => false).plano, "nenhum");
});
teste("recortado: 600 contornos sorteados fecham (as águas cobrem o contorno, sem buraco nem sobra)", () => {
  let s = 7; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let q = 0; q < 600; q++) {
    const n = 3 + Math.floor(R() * 4), xs = [0], a = [], b = []; for (let i = 0; i < n; i++) { xs.push(xs[i] + 0.2 + R() * 5); a.push(-R() * 4); b.push(3 + R() * 5); }
    const l = []; for (let i = 0; i < n; i++) l.push([xs[i], a[i]], [xs[i + 1], a[i]]); for (let i = n - 1; i >= 0; i--) l.push([xs[i + 1], b[i]], [xs[i], b[i]]);
    const g = recorte(l, q % 2 ? () => true : () => R() > 0.25, 0, q % 3 ? () => 30 : () => 10 + R() * 40), soma = g.facetas.reduce((t, f) => t + T.tpAreaPoli(f.pts), 0);
    assert.ok(g.plano !== "conta" && perto(soma, g.areaProjecao, 0.002 * g.areaProjecao), `contorno ${q}: ${soma} × ${g.areaProjecao}`);
  }
});
teste("recortado com inclinação diferente em cada lado: o rincão e o espigão passam pelo canto da parede e as águas se encontram na mesma altura", () => {
  const T_ = [[0, 0], [12, 0], [12, 4], [8, 4], [8, 9], [4, 9], [4, 4], [0, 4]];
  for (const l of [emL, [...emL].reverse(), T_]) for (const pct of [(k) => (k === 2 ? 45 : 30), (k) => (k === 3 ? 20 : 30), (k) => 25 + 3 * k]) {
    if (l === T_ && pct(2) !== pct(6)) continue; // no T, dois lados na mesma linha com inclinação diferente têm mesmo um degrau entre eles
    const g = recorte(l, undefined, 0.6, pct); assert.strictEqual(g.plano, null);
    assert.ok(perto(g.facetas.reduce((t, f) => t + T.tpAreaPoli(f.pts), 0), g.areaProjecao, 0.01), "cobre o contorno");
    assert.strictEqual(g.degraus.length, 0);
    for (const f of g.facetas) f.pts.forEach((p, i) => { const q = f.pts[(i + 1) % f.pts.length], ms = [0.1, 0.5, 0.9].map((u) => ({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u }));
      for (const m of ms) for (const h of g.facetas) if (h !== f && [[1e-3, 0], [-1e-3, 0], [0, 1e-3], [0, -1e-3]].some(([dx, dy]) => T.tpDentroPoli({ x: m.x + dx, y: m.y + dy }, h.pts))) assert.ok(perto(f.z(m), h.z(m), 2e-3), `${JSON.stringify(m)}: ${f.z(m)} × ${h.z(m)}`); });
  }
});
teste("casa com recuo na frente, duas águas: sem água no lado recuado, o telhado segue numa água só e a parede sobe até ele", () => {
  const P = [[0, 0], [5, 0], [5, 1.2], [6.2, 1.2], [6.2, 10], [0, 10]];
  for (const [l, com] of [[P, [1, 3, 5]], [[...P].reverse(), [1, 3, 5].map((k) => (10 - k) % 6)]]) for (const b of [0, 0.6]) {
    const g0 = recorte(l, (k) => com.includes(k), b), rec = T.tpLadosRecuados(g0); assert.strictEqual(rec.length, 1); assert.strictEqual(g0.lados[rec[0][0]].a.x, 5); assert.strictEqual(g0.lados[rec[0][1]].a.x, 6.2);
    const g = recorte(l, (k) => com.includes(k) && k !== rec[0][0], b); assert.strictEqual(T.tpLadosRecuados(g).length, 0);
    assert.strictEqual(g.facetas.length, 2); assert.strictEqual(g.degraus.length, 0); assert.strictEqual(g.plano, null);
    assert.ok(perto(g.cumeeira, 2.8 + 3.1 * 0.3) && perto(g.z({ x: 3.1, y: 0.5 }), g.z({ x: 3.1, y: 8 })), "cumeeira na mesma linha, de ponta a ponta");
    assert.ok(perto(g.z({ x: 4.99, y: 0.5 }), 2.8 + 1.21 * 0.3) && perto(g.z({ x: 4.99, y: 5 }), 2.8 + 1.21 * 0.3), "a água segue sobre o recuo");
    assert.ok(perto(g.facetas.reduce((t, f) => t + T.tpAreaPoli(f.pts), 0), g.areaProjecao, 0.01));
    const ws = Pt(l).map((p, k, a) => ({ a: p, b: a[(k + 1) % 6], t: 0.14, h: 2.8 })), r = T.esMadeiramento(g, { telha: "Telha Barro Portuguesa", gTelha: 0.45, q: 0.25, lajes: [Pt(l)], paredes: ws, vento: { V0: 45 } });
    assert.ok(r.ok && !r.pecas.some((p) => p.rincao || p.tipo === "espigao") && Math.abs(r.qTotal / (0.25 * g.areaProjecao) - 1) < 0.06, JSON.stringify([r.avisos, r.verif.filter((v) => !v.ok), r.qTotal, 0.25 * g.areaProjecao]));
  }
  // beiral reto dividido em meio água, meio oitão: não se engolem
  const d = recorte([[0, 0], [5, 0], [10, 0], [10, 6], [4, 6], [4, 9], [0, 9]], (k) => k !== 0, 0); assert.ok(d.plano !== "conta");
});
teste("oitão é parede: entra no m² de alvenaria do orçamento, do quantitativo e das tabelas", () => {
  const cx = Pt([[0, 0], [5, 0], [5, 8], [0, 8]]), ws = cx.map((p, k) => ({ a: p, b: cx[(k + 1) % 4], t: 0.14, h: 2.8 }));
  const tel = (lados, extra) => ({ tipo: "telhado", pts: cx, telha: "Telha Barro Portuguesa", beiral: 0.6, cota: 2.8, lados: lados.map((x) => ({ inclina: !!x, pct: 30 })), ...extra }), laje = { tipo: "laje", pts: cx, cota: 2.8, esp: 0.1 };
  const obra = (areas, p = ws) => T.tpDesenhoParaObra(p, areas).projeto;
  // duas águas em 5 m a 30%: cada oitão 5 × 0,75 ÷ 2 = 1,875 m²
  const os = T.tpOitoes(ws, [tel([0, 1, 0, 1])]); assert.deepStrictEqual(os.map((o) => [o.k, o.m2, o.t, o.forro]), [[0, 1.88, 0.14, false], [2, 1.88, 0.14, false]]);
  assert.ok(perto(os[0].hMax, 0.75, 2e-3) && perto(os[0].h, 0.375, 2e-3));
  const a4 = obra([tel([1, 1, 1, 1])]), a2 = obra([tel([0, 1, 0, 1])]);
  assert.strictEqual(a4.arquitetura.m2ParedesTotal, 72.8); assert.ok(perto(a2.arquitetura.m2ParedesTotal, 76.56, 0.011)); assert.ok(perto(a2.arquitetura.m2ParedesExternas, 76.56, 0.011) && perto(a2.terreo.m2Parede15, 76.56, 0.011));
  assert.strictEqual(a2.terreo.perimetroParedes, a4.terreo.perimetroParedes); assert.strictEqual(a2.arquitetura.m2OitoesForro, undefined);
  assert.ok(perto(obra([laje, tel([0, 1, 0, 1])]).arquitetura.m2OitoesForro, 3.76, 0.011)); // com laje, a face de dentro fica no forro
  // uma água: a parede alta e as duas laterais → 8 × 1,5 + 2 × (5 × 1,5 ÷ 2)
  assert.ok(perto(T.tpOitoes(ws, [tel([0, 1, 0, 0])]).reduce((s, o) => s + o.m2, 0), 19.5, 0.02));
  // parede que já sobe (platibanda) desconta; telhado do IFC e cobertura de vidro não entram
  const alta = ws.map((w, k) => (k === 0 ? { ...w, h: 4 } : w)); assert.deepStrictEqual(T.tpOitoes(alta, [tel([0, 1, 0, 1], { cotaManual: true })]).map((o) => o.k), [2]);
  assert.strictEqual(T.tpOitoes(ws, [tel([0, 1, 0, 1], { nomeIfc: "Telhado" })]).length + T.tpOitoes(ws, [tel([0, 1, 0, 1], { telha: "Cobertura de Vidro" })]).length, 0);
  // recuo que segue a água: parede do recuo sobe 1,2 × 0,30 = 0,36 m, em 1,2 m; o oitão da frente acompanha a cumeeira
  const R = Pt([[0, 0], [5, 0], [5, 1.2], [6.2, 1.2], [6.2, 10], [0, 10]]), rw = R.map((p, k) => ({ a: p, b: R[(k + 1) % 6], t: 0.14, h: 2.8 })), rt = { ...tel([]), pts: R, lados: R.map((_, k) => ({ inclina: k === 3 || k === 5, pct: 30 })) };
  const ro = T.tpOitoes(rw, [rt]); assert.ok(perto(ro.find((o) => o.k === 1).m2, 0.43, 0.011)); assert.ok(perto(ro.reduce((s, o) => s + o.m2, 0), 2 * 3.1 * 0.93 + 1.2 * 0.36, 0.03), JSON.stringify(ro.map((o) => [o.k, o.m2])));
  // dois telhados encostados: na divisa em que o vizinho chega com água não há parede
  const B = Pt([[5, 2], [8, 2], [8, 6], [5, 6]]), tb = { ...tel([1, 0, 1, 0]), pts: B, cotaManual: true }; assert.deepStrictEqual(T.tpOitoes(ws, [tel([1, 1, 1, 1], { cotaManual: true }), tb]).map((o) => [o.i, o.k]), [[1, 1]]);
  // painel, tabelas e obra contam o mesmo
  const q = T.tpClassificarQtd(ws, [tel([0, 1, 0, 1])]), tb2 = T.tpTabelasDesenho(ws, [tel([0, 1, 0, 1])]); assert.ok(perto(q.totais.alvenaria, a2.arquitetura.m2ParedesTotal, 0.011)); assert.ok(perto(tb2.oitoes.A, 3.76, 0.011) && tb2.oitoes.n === 2);
  // sobrado: o oitão conta no pavimento do telhado
  const s = T.tpDesenhoParaObraPavs([{ paredes: ws, areas: [laje] }, { paredes: ws, areas: [laje, tel([0, 1, 0, 1])] }]).projeto; assert.strictEqual(s.terreo.m2Parede15, 72.8); assert.ok(perto(s.pav1.m2Parede15, 76.56, 0.011) && perto(s.arquitetura.m2ParedesTotal, 149.36, 0.011) && perto(s.arquitetura.m2OitoesForro, 3.76, 0.011));
});
teste("oitão sobe na reta da parede: telhado riscado na borda da laje, 50 cm para fora", () => {
  const casa = (l) => { const p = Pt(l); return p.map((q, k) => ({ a: q, b: p[(k + 1) % p.length], t: 0.14, h: 2.8 })); }, tel = (l, com, extra) => ({ tipo: "telhado", pts: Pt(l), telha: "Telha Barro Portuguesa", beiral: 0, cota: 2.9, cotaManual: true, lados: l.map((_, k) => ({ inclina: com.includes(k), pct: 30 })), ...extra });
  const ws = casa([[0, 0], [5, 0], [5, 8], [0, 8]]), t = tel([[-0.5, -0.5], [5.5, -0.5], [5.5, 8.5], [-0.5, 8.5]], [1, 3]), os = T.tpOitoes(ws, [t]);
  assert.deepStrictEqual(os.map((o) => [o.k, +o.a.x.toFixed(3), +o.a.y.toFixed(3), +o.b.x.toFixed(3), +o.b.y.toFixed(3)]), [[0, 0, 0, 5, 0], [2, 5, 8, 0, 8]]);
  assert.ok(perto(os[0].m2, 5 * 0.15 + 5 * 0.75 / 2, 0.011), `${os[0].m2}`); // na ponta da parede o telhado já está 15 cm acima da laje
  // a mesma casa com recuo: os três trechos da frente na reta das três paredes
  const P = [[0, 0], [5, 0], [5, 1.5], [6.5, 1.5], [6.5, 10], [0, 10]], F = [[-0.4, -0.4], [5.4, -0.4], [5.4, 1.1], [6.9, 1.1], [6.9, 10.4], [-0.4, 10.4]], r = T.tpOitoes(casa(P), [tel(F, [3, 5])]);
  for (const [k, a, b] of [[0, [0, 0], [5, 0]], [1, [5, 0], [5, 1.5]], [2, [5, 1.5], [6.5, 1.5]]]) { const o = r.find((x) => x.k === k); assert.ok(perto(o.a.x, a[0], 1e-3) && perto(o.a.y, a[1], 1e-3) && perto(o.b.x, b[0], 1e-3) && perto(o.b.y, b[1], 1e-3), JSON.stringify(o)); }
  assert.ok(perto(r.find((x) => x.k === 1).h, (6.9 - 5) * 0.3, 2e-3)); // sobe até a água do fundo, que passa por cima
  // sentido contrário dá o mesmo; sem parede perto (varanda de pilares) fica na linha riscada; mureta não puxa o oitão
  assert.ok(perto(T.tpOitoes(casa([...P].reverse()), [tel([...F].reverse(), [1, 5])]).reduce((s, o) => s + o.m2, 0), r.reduce((s, o) => s + o.m2, 0), 0.03));
  const V = tel([[-0.5, -3], [5.5, -3], [5.5, 8.5], [-0.5, 8.5]], [1, 3]), v = T.tpOitoes([...ws, { a: { x: 0, y: -2.5 }, b: { x: 5, y: -2.5 }, t: 0.14, h: 1 }], [V]); assert.ok(perto(v.find((o) => o.k === 0).a.y, -3, 1e-6)); assert.ok(perto(v.find((o) => o.k === 2).a.y, 8, 1e-6));
});
teste("editar o contorno: dividir um lado, arrastar só a metade (nasce um degrau) e tirar canto", () => {
  const A = { tipo: "telhado", pts: Pt([[0, 0], [10, 0], [10, 8], [0, 8]]), telha: "Telha Barro Portuguesa", beiral: 0, cota: 2.8, lados: [0, 1, 0, 1].map((x) => ({ inclina: !!x, pct: 30 })) }, xy = (a) => a.pts.map((p) => [p.x, p.y]);
  assert.deepStrictEqual([T.tpContornoNoPonto(A.pts, { x: 9.9, y: 0.1 }, 0.2), T.tpContornoNoPonto(A.pts, { x: 4, y: 0.1 }, 0.2), T.tpContornoNoPonto(A.pts, { x: 4, y: 3 }, 0.2)], [{ canto: 1 }, { lado: 0 }, null]);
  const d = T.tpDividirLado(A, 0, { x: 6.02, y: 0.1 }, []); assert.deepStrictEqual(xy(d), [[0, 0], [6, 0], [10, 0], [10, 8], [0, 8]]); assert.strictEqual(d.lados.length, 5); assert.strictEqual(d.lados[1].inclina, false);
  assert.strictEqual(T.tpDividirLado(A, 0, { x: 6.02, y: 0 }, [W(6.13, 0.4, 6.13, 5)]).pts[1].x, 6.13); // na reta da parede perto dali
  const g0 = T.tpTelhadoGeo(A), g1 = T.tpTelhadoGeo(d); assert.ok(perto(g0.areaReal, g1.areaReal) && perto(g0.cumeeira, g1.cumeeira)); // dividir sozinho não muda nada
  const e = T.tpDividirLado(A, 1, { x: 10, y: 5 }, []), g2 = T.tpTelhadoGeo(e); assert.ok(perto(g2.areaReal, g0.areaReal) && perto(g2.cumeeira, g0.cumeeira) && g2.facetas.length === 2, "lado com água dividido: uma água só, sem contar duas vezes");
  // arrastar a metade direita 1,5 m para dentro: a outra fica onde estava
  const m = T.tpMoverLado(d, 1, 1.5); assert.deepStrictEqual(xy(m), [[0, 0], [6, 0], [6, 1.5], [10, 1.5], [10, 8], [0, 8]]); assert.deepStrictEqual(m.lados.map((l) => l.inclina), [false, true, false, true, false, true]);
  const gm = T.tpTelhadoGeo(m); assert.ok(gm.plano === null && perto(gm.areaProjecao, 74)); assert.deepStrictEqual(T.tpLadosRecuados(gm), [[1, 3]]); // o painel oferece seguir a água
  assert.deepStrictEqual(xy(T.tpMoverLado(d, 0, -1)), [[0, -1], [6, -1], [6, 0], [10, 0], [10, 8], [0, 8]]);
  assert.deepStrictEqual(xy(T.tpMoverLado(A, 0, 1)), [[0, 1], [10, 1], [10, 8], [0, 8]]); assert.strictEqual(T.tpMoverLado(d, 1, 0), d); // sem divisão, estica os vizinhos como sempre
  // três pedaços: o do meio sai sozinho, com dois degraus
  const t3 = T.tpMoverLado(T.tpDividirLado(d, 0, { x: 3, y: 0 }, []), 1, -1); assert.deepStrictEqual(xy(t3), [[0, 0], [3, 0], [3, -1], [6, -1], [6, 0], [10, 0], [10, 8], [0, 8]]); assert.strictEqual(t3.lados.length, 8); assert.deepStrictEqual([t3.lados[1].inclina, t3.lados[3].inclina], [true, true]);
  // tirar o canto volta; laje (sem lados) também se edita; triângulo não perde canto
  assert.deepStrictEqual(xy(T.tpTirarCanto(d, 1)), xy(A)); assert.strictEqual(T.tpTirarCanto(d, 1).lados.length, 4); const lj = { tipo: "laje", pts: A.pts }; assert.strictEqual(T.tpMoverLado(T.tpDividirLado(lj, 0, { x: 5, y: 0 }, []), 0, 1).pts.length, 6); assert.strictEqual(T.tpDividirLado(lj, 0, { x: 5, y: 0 }, []).lados, undefined);
  const tri = { pts: Pt([[0, 0], [4, 0], [0, 4]]) }; assert.strictEqual(T.tpTirarCanto(tri, 0), tri);
});
teste("oitão pesa na estrutura: a carga vai para a viga embaixo dele", () => {
  const cx = Pt([[0, 0], [5, 0], [5, 8], [0, 8]]), ws = cx.map((p, k) => ({ a: p, b: cx[(k + 1) % 4], t: 0.14, h: 2.8 })), tel = { tipo: "telhado", pts: cx, telha: "Telha Barro Portuguesa", beiral: 0, cota: 2.8, lados: [0, 1, 0, 1].map((x) => ({ inclina: !!x, pct: 30 })) };
  const N = (oitoes) => { const r = T.esCalcularEstrutura([{ paredes: ws, areas: [tel], nivel: 0, oitoes }], {}); return Object.values(r.desc.pavimentos[0].pilares).reduce((s, p) => s + p.Ng, 0); };
  const os = T.tpOitoes(ws, [tel]), d = N(os) - N([]); assert.ok(d > 3.76 * 1.2 && d < 3.76 * 1.34 * 4, `acréscimo ${d} kN`);
});
teste("contorno riscado à mão: ponto repetido, ponto quase na reta e degrau de milímetros não estragam o telhado", () => {
  const riscado = [[0, 0], [5, 0.004], [10, 0], [10, 0], [10, 6], [6, 6], [6, 6.03], [0, 6.03], [0, 0.005]];
  const l = T.tpLimparContorno(Pt(riscado)); assert.strictEqual(l.length, 4, JSON.stringify(l));
  const g = recorte(l.map((p) => [p.x, p.y])); assert.ok(g.convexo && g.facetas.length === 4 && g.cumeeira > 3.6);
  assert.deepStrictEqual(T.tpLimparContorno(Pt(emL)), Pt(emL)); // recorte de verdade fica
  assert.strictEqual(T.tpLimparContorno(Pt([[0, 0], [10, 0], [10, 6], [6, 6], [6, 6.2], [0, 6.2]])).length, 6); // degrau de 20 cm também
  // já desenhado com ponto repetido: inclina do mesmo jeito
  const r = recorte([[0, 0], [10, 0], [10, 0], [10, 4], [6, 4], [6, 9], [0, 9]]); assert.ok(r.plano === null && perto(r.areaProjecao, 94.24, 1e-2), `${r.plano} ${r.areaProjecao}`);
  const q = recorte(riscado); assert.ok(q.plano === null && q.cumeeira > 3.5 && perto(q.areaReal, q.areaProjecao * Math.sqrt(1.09), 0.05), `${q.plano} ${q.cumeeira} ${q.areaReal}`);
});
teste("recortado sobre laje: madeiramento verificado, com rincão, e a sobrecarga chega aos apoios", () => {
  for (const l of [emL, [[0, 0], [12, 0], [12, 4], [8, 4], [8, 9], [4, 9], [4, 4], [0, 4]]]) {
    const g = recorte(l), pts = Pt(l), ws = pts.map((p, k) => ({ a: p, b: pts[(k + 1) % pts.length], t: 0.14, h: 2.8 }));
    const r = T.esMadeiramento(g, { telha: "Telha Barro Portuguesa", gTelha: 0.45, q: 0.25, lajes: [pts], paredes: ws, vento: { V0: 45 } });
    assert.ok(r.ok, JSON.stringify([r.avisos, r.verif.filter((v) => !v.ok)])); assert.ok(r.pecas.some((p) => p.rincao));
    assert.ok(Math.abs(r.qTotal / (0.25 * g.areaProjecao) - 1) < 0.05, `${r.qTotal} × ${0.25 * g.areaProjecao}`);
    // nenhuma peça fora do telhado
    const dentro = (q) => g.facetas.some((f) => T.tpDentroPoli(q, f.pts)); for (const p of r.pecas.filter((x) => ["terca", "caibro", "ripa", "cumeeira"].includes(x.tipo))) assert.ok(dentro({ x: (p.a.x + p.b.x) / 2 + 1e-3, y: (p.a.y + p.b.y) / 2 + 1e-3 }) || dentro({ x: (p.a.x + p.b.x) / 2 - 1e-3, y: (p.a.y + p.b.y) / 2 - 1e-3 }), p.tipo + " fora do telhado");
  }
});

for (const [nome, f] of testes) { try { f(); console.log("  ✓ " + nome); } catch (e) { falhas++; console.log("  ✗ " + nome + "\n    " + e.message); } }
console.log(`\n${testes.length - falhas}/${testes.length} passaram`);
if (falhas) process.exit(1);
