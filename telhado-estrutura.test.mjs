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
const T = new Function("useState", "useRef", "useEffect", es + "\n" + puro + "\nreturn { tpTelhadoGeo, esMadeiramento, tpJuntarGeosTelhado, tpEncostam, esVentoTelhado, esCalcularEstrutura };")(() => [], () => ({}), () => {});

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

for (const [nome, f] of testes) { try { f(); console.log("  ✓ " + nome); } catch (e) { falhas++; console.log("  ✗ " + nome + "\n    " + e.message); } }
console.log(`\n${testes.length - falhas}/${testes.length} passaram`);
if (falhas) process.exit(1);
