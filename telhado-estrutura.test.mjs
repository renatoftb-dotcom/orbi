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
const T = new Function("useState", "useRef", "useEffect", es + "\n" + puro + "\nreturn { tpTelhadoGeo, esMadeiramento };")(() => [], () => ({}), () => {});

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
teste("4 águas sem laje: tesouras de espigão nas pontas da cumeeira, meias-tesouras nas águas das pontas e tudo passa", () => {
  for (const mat of ["madeira", "aco"]) {
    const { r } = lanca(quatro, [], mat);
    assert.ok(r.ok, mat + ": " + JSON.stringify(r.verif.filter((v) => !v.ok)));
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
  assert.strictEqual(n(r, "contraventamento"), 6, "2 tesouras: 5 do vão + 1 linha");
});

for (const [nome, f] of testes) { try { f(); console.log("  ✓ " + nome); } catch (e) { falhas++; console.log("  ✗ " + nome + "\n    " + e.message); } }
console.log(`\n${testes.length - falhas}/${testes.length} passaram`);
if (falhas) process.exit(1);
