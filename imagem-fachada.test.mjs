// Imagem da fachada (src/modules/imagem-fachada.jsx): proporção, enquadramento e o que o projeto conta para o pedido.
//   node imagem-fachada.test.mjs
import { readFileSync } from "fs";
import assert from "assert";
const src = readFileSync(new URL("./src/modules/imagem-fachada.jsx", import.meta.url), "utf-8");
const corte = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
const F = new Function(src.slice(0, src.indexOf("// Quais portas e janelas aparecem")) + corte("const IF_PLANTAS", "// As plantas que aparecem") + "\nreturn { ifPisosAoPe, ifProporcao, ifCampo, ifOpcoesDe, ifTextoOpcoes, ifFatos, ifRevest, ifRevestDe, ifPlantaDe, ifCorDaPeca, IF_OPCOES };")();
let ok = 0, falhou = 0; const t = (n, f) => { try { f(); ok++; } catch (e) { falhou++; console.log("FALHOU:", n, "\n ", e.message); } };
t("proporção aceita mais perto da janela, deitada e em pé", () => { assert.strictEqual(F.ifProporcao(1920, 1080)[0], "16:9"); assert.strictEqual(F.ifProporcao(1400, 900)[0], "3:2"); assert.strictEqual(F.ifProporcao(390, 844)[0], "1:1"); assert.strictEqual(F.ifProporcao(800, 800)[0], "1:1"); assert.strictEqual(F.ifProporcao(0, 0)[0], "4:3"); });
t("proporção mais estreita abre a câmera e não corta os lados; mais larga não mexe", () => { assert.strictEqual(F.ifCampo(40, 1.4, 1.5), 40); const v = F.ifCampo(40, 1.6, 1.5), tan = (g) => Math.tan((g * Math.PI) / 360); assert.ok(v > 40 && Math.abs(tan(v) * 1.5 - tan(40) * 1.6) < 1e-9); const c = F.ifCampo(40, 0.5, 1); assert.ok(c < 40 && Math.abs(tan(c) - tan(40) * 0.5) < 1e-9); });
t("opção desconhecida volta para a primeira", () => { const o = F.ifOpcoesDe({ hora: "noite", paredes: "xyz" }); assert.strictEqual(o.hora, "noite"); assert.strictEqual(o.paredes, "auto"); assert.strictEqual(F.ifTextoOpcoes(o), "Noite"); assert.ok(F.IF_OPCOES.every((g) => g.itens[0][0] === "auto")); });
t("fatos: só as aberturas que aparecem, da esquerda para a direita; telha e piso do projeto", () => {
  const P = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], d = { telha: (a) => a.telha, abertura: (o) => ({ tipo: o.tipo }) };
  const pavs = [{ id: "t", areas: [{ tipo: "telhado", pts: P, telha: "X" }, { tipo: "telhado", pts: P, telha: "X" }, { tipo: "solido", uso: "piscina", pts: P }, { tipo: "contrapiso", acab: "deck", pts: P }, { tipo: "ambiente", pts: P }], paredes: [{ ab: [{ id: "a", tipo: "fixo", larg: 1, alt: 1 }, { id: "b", tipo: "vao", larg: 1, alt: 1 }, { id: "c", tipo: "porta_giro", larg: 0.9, alt: 2.1 }] }] }];
  const f = F.ifFatos(pavs, { "t|a": { x: 0.808, y: 0.5 }, "t|c": { x: 0.2, y: 0.5 }, "outro|b": { x: 0.1, y: 0.1 } }, d);
  assert.deepStrictEqual(f.telhas, ["X"]); assert.deepStrictEqual(f.elementos, ["piscina", "piso_deck"]); assert.deepStrictEqual(f.aberturas.map((a) => [a.tipo, a.x]), [["porta_giro", 0.2], ["fixo", 0.81]]);
  assert.ok(!("aberturas" in F.ifFatos(pavs, null, d)));
  const g = F.ifFatos(pavs, {}, d, { "t|a3": { x0: 0, y0: 0, x1: 1, y1: 1 } }); assert.deepStrictEqual(g.elementos, ["piso_deck"]); assert.deepStrictEqual(g.telhas, []); assert.strictEqual(g.telhadoEscondido, true); // piscina e telhado fora do ângulo não entram
  const h = F.ifFatos(pavs, {}, d, { "t|a2": { x0: 0.5, y0: 0.4, x1: 0.6, y1: 0.5 } }, null, { x0: 0.1, y0: 0.3, x1: 0.68, y1: 0.8 }); assert.deepStrictEqual(h.caixas, [{ que: "obra", x0: 10, y0: 30, x1: 68, y1: 80 }, { que: "piscina", x0: 50, y0: 40, x1: 60, y1: 50 }]);
});
t("revestimento pelo nome da peça no arquivo", () => { const q = (n) => (F.ifRevest(n) || [""])[0]; assert.deepStrictEqual(["Parede básica:REVESTIMENTO  PEDRA MOLEDO", "PAREDE PAINEL DE GRANITO", "SI_5cm_INT_MADEIRA", "Tijolinho aparente", "Parede básica:PAREDE 20 CM"].map(q), ["pedra", "granito", "madeira", "tijolo", ""]); assert.strictEqual(F.ifRevestDe({ nomeIfc: "SI_5cm_INT_MADEIRA", matIfc: "SI_madeira ripada" })[0], "ripado"); assert.strictEqual(F.ifCorDaPeca({ uso: "parede", nomeIfc: "PEDRA" }), null); assert.ok(F.ifCorDaPeca({ uso: "revestimento", nomeIfc: "PEDRA MOLEDO" })); });
t("acabamento definido no clique entra no lugar do que veio do arquivo; vidro vira janela fixa", () => {
  const P = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], d = { telha: () => "", abertura: () => ({}) }, cx = { x0: 0.2, y0: 0.2, x1: 0.4, y1: 0.5 }, pavs = [{ id: "t", paredes: [], areas: [{ tipo: "solido", uso: "revestimento", nomeIfc: "MADEIRA", pts: P }] }];
  const f = F.ifFatos(pavs, {}, d, { "t|a0": cx, "|r0": cx, "|r1": cx }, null, null, { acab: [{ i: 0, mat: "pedra", larg: 4, alt: 3 }, { i: 1, mat: "vidro", larg: 3.2, alt: 1.08, apoia: "rev_ripado" }, { i: 2, mat: "tijolo", larg: 1, alt: 1 }], cobertas: new Set(["t|a0"]), pintura: { cor: "#dcdcd6" }, muros: [{ h: 0.3, comp: 3.2 }] }); assert.strictEqual(f.muros[0].h, 0.3); const J = F.ifFatos([], null, d, {}, null, null, { marcas: [{ i: 0, id: "capim", u: 0.384, v: 0.78 }] }); assert.deepStrictEqual(J.jardim, [{ id: "capim", x: 38, y: 78 }]);
  assert.deepStrictEqual(f.elementos, ["ac_pedra"]); assert.strictEqual(f.pintura, "#dcdcd6"); assert.deepStrictEqual([f.aberturas[0].apoia, f.aberturas[0].y0, f.aberturas[0].y1], ["rev_ripado", 20, 50]); assert.deepStrictEqual([f.aberturas.length, f.aberturas[0].tipo, f.aberturas[0].folhas, f.aberturas[0].alt], [1, "fixo", 2, 1.08]); assert.deepStrictEqual(f.caixas.map((c) => c.que), ["ac_pedra"]);
});
t("planta pelo nome do arquivo, com a altura", () => { const q = (n) => { const x = F.ifPlantaDe(n); return x && [x.id, x.alt]; }; assert.deepStrictEqual(q("ideia_RPC_Palmeira Real:300x1000"), ["palmeira_real", 10]); assert.deepStrictEqual(q("Coco da Bahia:L=3,50m, H=10,00m"), ["coqueiro", 10]); assert.deepStrictEqual(q("ideia_RPC_Moréia:60x60"), ["moreia", 0.6]); assert.deepStrictEqual(q("ideia_RPC_Ipê Amarelo:220x350"), ["ipe_amarelo", 3.5]); assert.strictEqual(q("Sofá"), null); });
t("piso entre a parede e o gramado vira faixa sem planta; gramado encostado na parede não", () => {
  const pavs = [{ id: "t", areas: [{ tipo: "contrapiso" }, { tipo: "terreno" }] }], col = (u, ks) => ({ u, l: ks.map((k, i) => ({ v: 0.6 + i * 0.01, k, x: i * 0.3, z: 0 })) });
  const f = F.ifFatos([], null, {}, {}, null, null, {}); assert.strictEqual(f.pisos, undefined);
  const g = F.ifPisosAoPe([col(0.4, ["t|p1", "t|a1", "t|a1"]), col(0.5, ["|r0", "t|a0", "t|a0", "t|a1"]), col(0.52, ["|r0", "t|a0", "t|a0", "t|a1"]), col(0.54, ["|r0", "t|a0", "t|a0", "t|a1"])], pavs);
  assert.deepStrictEqual(g, [{ x0: 50, x1: 54, y0: 61, y1: 62, larg: 0.6 }]);
});
console.log(`${ok} passou, ${falhou} falhou`);
if (falhou) process.exitCode = 1;
