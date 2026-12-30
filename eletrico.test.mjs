// Projeto elétrico do Projetar, etapa 1: cargas e divisão dos circuitos.   node eletrico.test.mjs
import { readFileSync } from "fs";
import assert from "assert";
const ler = (f) => readFileSync(new URL("./src/modules/" + f, import.meta.url), "utf-8"), src = ler("teste-projeto.jsx");
const corte = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error("Marcador não encontrado: " + (i < 0 ? a : b)); return src.slice(i, j); };
const E = new Function("useState", "useRef", "useEffect", corte("const TP_AZUL", "let _tpThreePromise") + "\n" + corte("// Geometria de polígonos", "// Editor em tela cheia.").replace(/^/, "") + "\n" + ler("eletrico.jsx").split("// ---------- Janela dos circuitos")[0] + "\nreturn { elCargas, elCircuitos, elVaAr, elConfig, elNumerosDe, EL_LIM };")();
let ok = 0, falhou = 0; const t = (n, f) => { try { f(); ok++; } catch (e) { falhou++; console.log("FALHOU:", n, "\n ", e.message); } };
const ret = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], W = (ax, ay, bx, by, ab) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, t: 0.14, h: 2.8, ab: ab || [] });
const amb = (id, nome, x0, y0, x1, y1) => ({ tipo: "ambiente", id, nome, pts: ret(x0, y0, x1, y1) }), luz = (id, a, x, y, va = 10) => ({ tipo: "luz", tipoLuz: "spot", id, amb: a, x, y, va, cmd: "1" }), tom = (id, a, x, y, ang, itens, alt = "baixa", ex = {}) => ({ tipo: "tomada", id, amb: a, x, y, ang, itens, alt, ...ex });
const S = Math.PI / 2;   // paredes de cima (y = 0) viradas para baixo
const paredes = [W(0, 0, 14, 0), W(14, 0, 14, 4), W(14, 4, 0, 4), W(0, 4, 0, 0), W(4, 0, 4, 4), W(9, 0, 9, 4), W(12, 0, 12, 4)];
const base = [amb("q", "Quarto 1", 0.07, 0.07, 3.93, 3.93), amb("c", "Cozinha", 4.07, 0.07, 8.93, 3.93), amb("l", "Lavanderia", 9.07, 0.07, 11.93, 3.93), amb("w", "Banheiro", 12.07, 0.07, 13.93, 3.93),
  luz("l1", "q", 2, 2), luz("l2", "c", 6, 2), luz("l3", "l", 10, 2), luz("l4", "w", 13, 2),
  { tipo: "peca", id: "g", peca: "geladeira", x: 5, y: 0.07, ang: S }, { tipo: "peca", id: "f", peca: "forno", modelo: "eletrico", x: 6.5, y: 0.07, ang: S }, { tipo: "peca", id: "m", peca: "lava_loucas", modelo: "s14", x: 8, y: 0.07, ang: S },
  { tipo: "peca", id: "b", peca: "chuveiro", x: 13, y: 0.07, ang: S },
  tom("t1", "q", 1, 0.07, S, { t10: 2 }), tom("t2", "q", 2, 0.07, S, { t10: 1 }), tom("t3", "c", 5, 0.07, S, { t20: 1 }, "media"), tom("t4", "c", 6.5, 0.07, S, { t220: 1 }), tom("t5", "c", 8, 0.07, S, { t20: 1 }), tom("t6", "c", 4.07, 2, 0, { t10: 1, t20: 1 }, "media"),
  tom("t7", "l", 10, 0.07, S, { t20: 1 }), tom("t8", "w", 13, 0.07, S, { t220: 1 }, "alta", { chuveiro: true }), tom("t9", "w", 12.07, 2, 0, { t20: 1 }, "media"),
  { tipo: "ar", id: "a1", amb: "q", x: 3, y: 0.07, ang: S, btu: 12000 }, { tipo: "quadro", id: "qd", x: 9, y: 2, ang: 0 }];
const P = (areas = base, ps = paredes) => [{ id: "t", nome: "Térreo", paredes: ps, areas }], um = (R, re) => R.circuitos.filter((c) => re.test(c.nome));

t("luz: o maior entre as luminárias e o mínimo da norma; banheiro com chuveiro põe DR no circuito", () => {
  const R = E.elCircuitos(P()), l = R.cargas.filter((q) => q.tipo === "luz"); assert.strictEqual(l.find((q) => q.onde === "Quarto 1").va, 220); assert.strictEqual(l.find((q) => q.onde === "Banheiro").va, 100 + (1.86 * 3.86 > 10 ? 60 : 0));
  assert.strictEqual(R.circuitos[0].tipo, "luz"); assert.ok(R.circuitos[0].dr); const f = E.elCargas(P(base.map((a) => (a.id === "l1" ? { ...a, va: 500 } : a)))); assert.strictEqual(f.find((q) => q.tipo === "luz" && q.onde === "Quarto 1").va, 500);
});
t("aparelho acima de 10 A, chuveiro e ar ficam em circuito próprio; o resto não", () => {
  const R = E.elCircuitos(P()); for (const re of [/^Forno elétrico: Cozinha/, /^Lava-louças: Cozinha/, /^Chuveiro: Banheiro/, /^Ar-condicionado/]) { const c = um(R, re); assert.strictEqual(c.length, 1, String(re) + " " + R.circuitos.map((x) => x.nome)); assert.strictEqual(c[0].cargas.length, 1); assert.strictEqual(c[0].tipo, "tue"); }
  const ch = um(R, /^Chuveiro/)[0]; assert.strictEqual(ch.va, 7500); assert.ok(Math.abs(ch.A - 34.09) < 0.01 && ch.dr); assert.ok(R.avisos.some((a) => /eletroduto só dele/.test(a)));
  assert.strictEqual(R.cargas.find((q) => q.nome === "Geladeira").tipo, "tug");
});
t("tomadas de cozinha e de serviço em circuitos só delas, com 600 VA nos três primeiros pontos", () => {
  const R = E.elCircuitos(P()), coz = R.circuitos.filter((c) => c.tipo === "tug" && c.V === 127 && c.cargas.some((q) => q.onde === "Cozinha")); assert.strictEqual(coz.length, 1); assert.ok(coz[0].cargas.every((q) => q.onde === "Cozinha")); assert.strictEqual(coz[0].va, 1200); assert.ok(coz[0].dr);
  const lav = R.circuitos.filter((c) => c.tipo === "tug" && c.cargas.some((q) => q.onde === "Lavanderia")); assert.ok(lav.length === 1 && lav[0].cargas.every((q) => q.onde === "Lavanderia"));
  const qto = R.circuitos.find((c) => c.tipo === "tug" && c.cargas.some((q) => q.onde === "Quarto 1")); assert.ok(!qto.dr && qto.va === 200);
});
t("nenhum circuito de tomadas passa do limite, e cada carga fica em exatamente um", () => {
  const mais = [...base, ...Array.from({ length: 23 }, (_, k) => tom("x" + k, "q", 0.07, 0.3 + k * 0.15, 0, { t10: 1 }))], R = E.elCircuitos(P(mais));
  for (const c of R.circuitos.filter((x) => x.tipo === "tug")) assert.ok(c.va <= E.EL_LIM.tug2.va && c.pts <= 10, `${c.nome} ${c.va} ${c.pts}`);
  assert.strictEqual(R.circuitos.reduce((s, c) => s + c.cargas.length, 0), R.cargas.length); assert.strictEqual(new Set(R.circuitos.flatMap((c) => c.cargas.map((q) => q.k))).size, R.cargas.length); assert.strictEqual(R.total, R.cargas.reduce((s, q) => s + q.va, 0));
  assert.deepStrictEqual(R.circuitos.map((c) => c.n), R.circuitos.map((_, i) => i + 1));
});
t("escolhas do usuário: circuito próprio, outro circuito e potência; escolha que não existe mais é ignorada", () => {
  const k = "tom|t|t9|127", k2 = "tom|t|t2|127", R0 = E.elCircuitos(P()), alvo = R0.de[k2].ch, R = E.elCircuitos(P(), { circ: { [k]: alvo } }); assert.strictEqual(R.de[k].ch, alvo);
  const p = E.elCircuitos(P(), { circ: { [k2]: "proprio" } }); assert.strictEqual(p.de[k2].cargas.length, 1); assert.strictEqual(p.circuitos.length, R0.circuitos.length + 1);
  assert.strictEqual(E.elCircuitos(P(), { circ: { [k]: "tug|nada|0" } }).circuitos.length, R0.circuitos.length); const f = E.elCircuitos(P(), { circ: { [k]: R0.circuitos[0].ch } }); assert.strictEqual(f.de[k].tipo, "tug");   // tomada não entra no circuito de luz
  const w = E.elCircuitos(P(), { pot: { [k2]: 1800 } }); assert.strictEqual(w.de[k2].tipo, "tue"); assert.strictEqual(w.de[k2].va, 1800);
});
t("opções da obra: aquecimento central tira o chuveiro; carro, solar, avulsa e portão com motor entram", () => {
  const ps = [...paredes, W(-3, 6, 3, 6, [{ id: "pt", tipo: "portao_correr", x: 3, larg: 3, alt: 2.2, motor: true }])], R = E.elCircuitos(P(base, ps), { chuveiro: "central", carro: true, solar: true, avulsas: [{ id: "z", nome: "Bomba da piscina", va: 1500, V: 220 }] });
  assert.strictEqual(um(R, /^Chuveiro/).length, 0); for (const re of [/^Carregador/, /^Espera para energia solar/, /^Bomba da piscina/, /^Motor do portão/]) assert.strictEqual(um(R, re).length, 1, String(re)); assert.strictEqual(um(R, /^Carregador/)[0].va, 7400);
});
t("dois pavimentos: circuitos separados por andar, números sem repetir e o ponto certo de cada planta", () => {
  const R = E.elCircuitos([{ id: "t", nome: "Térreo", paredes, areas: base }, { id: "s", nome: "Superior", paredes, areas: base }]); for (const c of R.circuitos.filter((x) => x.tipo !== "tue")) assert.strictEqual(new Set(c.cargas.map((q) => q.pav)).size, 1);
  const i = base.findIndex((a) => a.id === "t1"), a = E.elNumerosDe(R, "t", base[i], i), b = E.elNumerosDe(R, "s", base[i], i); assert.ok(a.length === 1 && b.length === 1 && a[0] !== b[0]); assert.ok(R.circuitos.some((c) => /\(Superior\)/.test(c.nome)));
});
t("desenho vazio não quebra e avisa o que falta; reserva do quadro pela Tabela 59", () => { const R = E.elCircuitos([{ id: "t", paredes: [], areas: [] }]); assert.strictEqual(R.circuitos.length, 0); assert.strictEqual(R.avisos.length, 3); assert.strictEqual(E.elCircuitos(null).total, 0); const r = E.elCircuitos(P()); assert.strictEqual(r.reserva, r.circuitos.length <= 6 ? 2 : r.circuitos.length <= 12 ? 3 : 4); });
t("consumo do split cresce com a capacidade", () => { let a = 0; for (const b of [7000, 9000, 12000, 18000, 24000, 30000, 36000, 48000]) { const v = E.elVaAr(b); assert.ok(v > a); a = v; } });
console.log(`${ok} passou, ${falhou} falhou`); if (falhou) process.exit(1);
