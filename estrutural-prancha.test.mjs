// Testes puros (node) do detalhamento das pranchas. Roda com: node estrutural-prancha.test.mjs
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const dir = dirname(fileURLToPath(import.meta.url)), ler = (f) => readFileSync(join(dir, "src", "modules", f), "utf-8");
const M = new Function(`${ler("estrutural.jsx")}\n${ler("estrutural-prancha.jsx").split("// ---------- janela")[0]}\nreturn { esCalcularEstrutura, esResumoMateriais, esParaOrcamento, epDetalhar, epLb, epMa, epMesmoPilar };`)();
let ok = 0, falhou = 0;
const t = (nome, fn) => { try { fn(); ok++; } catch (e) { falhou++; console.log("FALHOU:", nome, "\n ", e.message); } };
const P = (x, y) => ({ x, y }), W = (a, b, c, d) => ({ a: P(a, b), b: P(c, d), t: 0.14, h: 2.8, ab: [] });
const casa = [W(0, 0, 9, 0), W(9, 0, 9, 8), W(9, 8, 0, 8), W(0, 8, 0, 0), W(0, 4, 9, 4), W(4.5, 0, 4.5, 8)], lj = [{ tipo: "laje", pts: [P(0, 0), P(9, 0), P(9, 8), P(0, 8)], cota: 2.8 }];
const pavs = [{ paredes: casa, areas: lj, nivel: 0, nome: "Térreo" }, { paredes: casa, areas: lj, nivel: 2.8, nome: "Superior" }];
const faz = (n, tipo) => { const params = { fundacao: { tipo, diam: 0.25, prof: 6, profMin: 3 } }, lista = pavs.slice(0, n), c = { lista, ...M.esCalcularEstrutura(lista, params) }; return { c, d: M.epDetalhar(c, params) }; };

for (const n of [1, 2]) for (const tipo of ["estaca", "sapata"]) {
  const { c, d } = faz(n, tipo), rot = `${n} pavimento(s), ${tipo}`;
  t(`${rot}: concreto igual ao do cálculo`, () => { const q = M.esResumoMateriais(c.lista, c).concreto; assert(Math.abs(d.concreto - q) < 0.02 * q, `${d.concreto} x ${q}`); });
  t(`${rot}: aço a menos de 6% do cálculo`, () => { const q = Object.values(c.dim.aco).reduce((a, b) => a + b, 0); assert(Math.abs(d.kg - q) < 0.06 * q, `${d.kg} x ${q}`); });
  t(`${rot}: lista de aço fecha com o total`, () => { const q = d.grupos.reduce((s, g) => s + Object.values(g.aco).reduce((a, b) => a + b, 0), 0); assert(Math.abs(q - d.kg) < 0.5, `${q} x ${d.kg}`); });
  t(`${rot}: toda viga do lançamento está numa elevação`, () => { const des = new Set(d.grupos.filter((g) => g.tipo === "vigas").flatMap((g) => g.itens.flatMap((i) => i.nomes.flatMap((x) => x.split(" · ").flatMap((y) => y.split("+")).map((y) => `${g.k}|${y.trim()}`))))), falta = c.lanc.flatMap((l, k) => l.vigas.map((v) => `${k}|${v.id}`)).filter((v) => !des.has(v)); assert(!falta.length, falta.join(", ")); });
}
t("ancoragem básica: Ø10 em C25 perto de 38Ø em boa aderência e 1/0,7 em má", () => { const b = M.epLb(10, 25, false), m = M.epLb(10, 25, true); assert(b > 0.36 && b < 0.39, b); assert(Math.abs(m / b - 1 / 0.7) < 0.01); });
t("barra de cima: má aderência passa de 30 cm do fundo", () => { assert.equal(M.epMa(0.30, 0.03), false); assert.equal(M.epMa(0.40, 0.03), true); });
t("nenhum vão com menos de 2 barras embaixo e nenhuma negativa mais curta que a ancoragem", () => { const { d } = faz(1, "estaca"); for (const g of d.grupos.filter((x) => x.tipo === "vigas")) for (const v of g.itens) { for (const b of v.pos) assert(b.n >= 2); for (const b of v.neg) assert(b.s1 - b.s0 > 0.3); } });
t("pilar que muda de número no pavimento de cima continua o mesmo pela posição", () => { const q = M.epMesmoPilar({ id: "P9", no: P(2, 3) }, [{ id: "P12", no: P(2, 3.02) }, { id: "P9", no: P(5, 3) }]); assert.equal(q.id, "P12"); assert.equal(M.epMesmoPilar({ id: "P9", no: P(2, 3) }, [{ id: "P9", no: P(5, 3) }]), null); });
t("pilares do térreo do sobrado têm emenda; os de cima terminam", () => { const { d } = faz(2, "estaca"), g = d.grupos.filter((x) => x.tipo === "pilares"); assert(g[0].itens.every((i) => i.segue && i.em > 0)); assert(g[1].itens.every((i) => !i.segue)); });
t("pilar que não passa vira aviso", () => { assert(faz(2, "estaca").d.avisos.length > 0); assert.equal(faz(1, "estaca").d.avisos.length, 0); });
t("orçamento: diâmetro da estaca é número", () => { const { c } = faz(1, "estaca"), txt = JSON.stringify(M.esParaOrcamento(c.lista, c)); assert(!/NaN|null,"D"/.test(txt)); assert(/"diametro":0\.25/.test(txt), "sem diametro 0.25"); });
console.log(`${ok} ok, ${falhou} falhou`);
process.exit(falhou ? 1 : 0);
