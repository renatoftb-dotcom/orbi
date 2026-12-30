// Fases da reforma no Projetar (teste-projeto.jsx): separar a vista e juntar de novo.
//   node projetar-fases.test.mjs
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(raiz, "src", "modules", "teste-projeto.jsx"), "utf8");
const i = src.indexOf("// ---------- fases (reforma e etapas do projeto)"), j = src.indexOf("// Editor em tela cheia.", i);
if (i < 0 || j < 0) throw new Error("Marcadores das fases não encontrados em teste-projeto.jsx");
const F = new Function(src.slice(i, j) + "\nreturn { tpSepararFase, tpSoSuporteNaFase, tpSoConstrucaoNova, tpJuntarFase, tpMarcarFase, tpVisivelNaFase, tpFaseDaVista, tpQuantidadesDasFases, TP_FASES_REFORMA, TP_ETAPAS_PROJETO };")();

const testes = [];
let falhas = 0;
const teste = (nome, fn) => testes.push([nome, fn]);
const W = (ax, ay, bx, by, extra = {}) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, t: 0.14, h: 2.8, ...extra });
const casa = () => ({
  paredes: [
    W(0, 0, 6, 0, { fase: "existente" }),
    W(6, 0, 6, 4, { fase: "existente", demolir: true }),
    W(0, 0, 0, 4, { fase: "existente", ab: [{ id: "p1", tipo: "porta_giro", x: 1, larg: 0.8, alt: 2.1, peit: 0, fase: "existente" }, { id: "j1", tipo: "janela_correr", x: 3, larg: 1.2, alt: 1, peit: 1.1, fase: "nova" }] }),
    W(3, 0, 3, 4, { fase: "nova" }),
  ],
  areas: [
    { tipo: "ambiente", id: "am1", nome: "Sala", fase: "existente", pts: [] },
    { tipo: "ambiente", id: "am2", nome: "Quarto novo", fase: "nova", pts: [] },
    { tipo: "cota", amb: "am2", pts: [] },
    { tipo: "contrapiso", fase: "nova", pts: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 3 }, { x: 0, y: 3 }] },
  ],
});

teste("Menu: 4 fases da reforma e 4 etapas do projeto, na ordem do desenho", () => {
  assert.deepStrictEqual(F.TP_FASES_REFORMA.map((f) => f.rotulo), ["Existente", "Demolição", "Construção", "Final"]);
  assert.deepStrictEqual(F.TP_ETAPAS_PROJETO.map((f) => f.rotulo), ["Estudo preliminar", "Projeto legal", "Executivo", "Complementares"]);
});

teste("Existente mostra só o existente (inclusive o que será demolido)", () => {
  const s = F.tpSepararFase(casa(), "existente");
  assert.strictEqual(s.paredes.length, 3);
  assert.ok(s.paredes.some((w) => w.demolir));
  assert.deepStrictEqual(s.paredes[2].ab.map((o) => o.id), ["p1"]); // a janela nova some
  assert.deepStrictEqual(s.areas.map((a) => a.id || a.tipo), ["am1"]); // cota do ambiente novo vai junto com ele
});

teste("Demolição mostra só o que sai; a parede que sai leva as portas dela", () => {
  const d = casa(); d.paredes[2].ab[0].demolir = true; // porta existente que sai de uma parede que fica
  const s = F.tpSepararFase(d, "demolicao");
  assert.strictEqual(s.paredes.length, 2);
  assert.ok(s.paredes[0].demolir);
  const sup = s.paredes[1]; assert.ok(!sup.demolir && F.tpSoSuporteNaFase(sup, "demolicao")); // só suporte da porta
  assert.deepStrictEqual(sup.ab.map((o) => o.id), ["p1"]);
  assert.strictEqual(s.areas.length, 0);
});

teste("Construção mostra só o novo; parede que fica com janela nova aparece só como suporte", () => {
  const s = F.tpSepararFase(casa(), "construcao");
  assert.strictEqual(s.paredes.length, 2);
  const sup = s.paredes.find((w) => w.fase === "existente");
  assert.ok(F.tpSoSuporteNaFase(sup, "construcao"));
  assert.deepStrictEqual(sup.ab.map((o) => o.id), ["j1"]);
  assert.ok(!F.tpSoSuporteNaFase(s.paredes.find((w) => w.fase === "nova"), "construcao"));
  assert.deepStrictEqual(s.areas.map((a) => a.id || a.tipo), ["am2", "cota", "contrapiso"]);
});

teste("Final mostra o que fica de pé: sem o demolido, com o novo", () => {
  const s = F.tpSepararFase(casa(), "final");
  assert.strictEqual(s.paredes.length, 3);
  assert.ok(!s.paredes.some((w) => w.demolir));
  assert.strictEqual(s.paredes.find((w) => w.a.x === 0 && w.b.y === 4).ab.length, 2);
  assert.strictEqual(s.areas.length, 4);
});

teste("Estrutura da reforma: só a construção nova entra no lançamento", () => {
  const d = casa(); d.areas.push({ tipo: "laje", fase: "existente", pts: [] }, { tipo: "laje", fase: "nova", pts: [] }, { tipo: "cota", pts: [] });
  const n = F.tpSoConstrucaoNova(d);
  assert.strictEqual(n.paredes.length, 1); assert.strictEqual(n.paredes[0].fase, "nova");
  assert.deepStrictEqual(n.areas.map((a) => a.tipo + ":" + (a.fase || "")), ["ambiente:nova", "contrapiso:nova", "laje:nova"]);
});

teste("Separar e juntar de volta não perde nada (a janela volta para a mesma parede)", () => {
  const d = casa();
  for (const v of ["existente", "demolicao", "construcao", "final"]) {
    const s = F.tpSepararFase(d, v), j = F.tpJuntarFase(s, s.ocultos);
    assert.strictEqual(j.paredes.length, d.paredes.length, v);
    assert.strictEqual(j.areas.length, d.areas.length, v);
    const pe = j.paredes.find((w) => w.a.x === 0 && w.b.y === 4);
    assert.deepStrictEqual(pe.ab.map((o) => [o.id, o.x]).sort(), [["j1", 3], ["p1", 1]], v);
  }
});

teste("Parede mexida com a janela escondida: a janela volta para o mesmo ponto da parede", () => {
  const s = F.tpSepararFase(casa(), "existente");
  // a parede de esquerda (0,0)-(0,4) é esticada para (0,-1)-(0,4)
  const ps = s.paredes.map((w) => (w.a.x === 0 && w.b.y === 4 ? { ...w, a: { x: 0, y: -1 } } : w));
  const j = F.tpJuntarFase({ paredes: ps, areas: s.areas }, s.ocultos);
  const jan = j.paredes.find((w) => w.a.y === -1).ab.find((o) => o.id === "j1");
  assert.strictEqual(jan.x, 4); // continua em y = 3
});

teste("Sem vista (obra nova): nada some", () => {
  const d = casa(), s = F.tpSepararFase(d, null);
  assert.strictEqual(s.paredes, d.paredes); assert.strictEqual(s.areas, d.areas);
});

teste("Quem nasce desenhado ganha a fase da vista; o que já tem fase não muda", () => {
  assert.strictEqual(F.tpFaseDaVista("existente"), "existente");
  assert.strictEqual(F.tpFaseDaVista("demolicao"), "existente");
  assert.strictEqual(F.tpFaseDaVista("construcao"), "nova");
  assert.strictEqual(F.tpFaseDaVista("final"), "nova");
  const d = { paredes: [W(0, 0, 1, 0), W(1, 0, 2, 0, { fase: "existente", ab: [{ id: "x", tipo: "vao", x: 0.5, larg: 0.6 }] })], areas: [{ tipo: "cota", pts: [] }, { tipo: "laje", pts: [] }] };
  const m = F.tpMarcarFase(d, "nova");
  assert.deepStrictEqual(m.paredes.map((w) => w.fase), ["nova", "existente"]);
  assert.strictEqual(m.paredes[1].ab[0].fase, "nova");
  assert.strictEqual(m.areas[0].fase, undefined); assert.strictEqual(m.areas[1].fase, "nova");
  const m2 = F.tpMarcarFase(m, "existente");
  assert.strictEqual(m2.paredes, m.paredes); assert.strictEqual(m2.areas, m.areas);
});

teste("Quantidades do desenho: o que se demole e o que se constrói", () => {
  const q = F.tpQuantidadesDasFases([casa()]);
  assert.deepStrictEqual([q.demolir.paredes, q.demolir.paredesM2], [1, 11.2]);
  // parede nova de 4 m e a janela nova na parede existente
  assert.deepStrictEqual([q.construir.paredes, q.construir.paredesM2, q.construir.janelas, q.construir.portas, q.construir.pisosM2], [1, 11.2, 1, 0, 6]);
});

for (const [nome, fn] of testes) {
  try { fn(); console.log("  ✓", nome); } catch (e) { falhas++; console.log("  ✗", nome, "\n    ", e.message); }
}
console.log(`\n${testes.length - falhas}/${testes.length} passaram`);
if (falhas) process.exit(1);
