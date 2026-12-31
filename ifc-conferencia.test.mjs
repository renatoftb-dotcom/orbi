// Conferência do IFC (src/modules/ifc-conferencia.jsx): a segunda leitura contra o desenho.
//   node ifc-conferencia.test.mjs
import { readFileSync } from "fs";
import assert from "assert";
const le = (f) => readFileSync(new URL(f, import.meta.url), "utf-8");
const src = le("./src/modules/teste-projeto.jsx"), corte = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > 0, a); return src.slice(i, j); };
const C = new Function("useState", "useRef", "useEffect", corte("const TP_AZUL", "let _tpThreePromise") + "\n" + corte("// Geometria de polígonos", "// Editor em tela cheia.") + "\nconst ifcChave = (c, n) => c + \"|\" + n;\n" + le("./src/modules/ifc-conferencia.jsx").split("// ---- TELA")[0] + "\nreturn { icConferir, icLajesDescobertas, icPecasDoDesenho };")();
let ok = 0, falhou = 0; const t = (n, f) => { try { f(); ok++; } catch (e) { falhou++; console.log("FALHOU:", n, "\n ", e.message); } };
// peça da segunda leitura: caixas com as faces olhando para fora
let id = 0;
const caixas = (tipo, nome, ...bs) => { const v = [], i = []; for (const [x0, y0, z0, x1, y1, z1] of bs) { const b = v.length / 3; for (const z of [z0, z1]) for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) v.push(x, y, z); for (const q of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) i.push(b + q[0], b + q[1], b + q[2], b + q[0], b + q[2], b + q[3]); } return { id: ++id, t: tipo, n: nome, v: Float32Array.from(v), i: Uint32Array.from(i) }; };
const W = (ax, ay, bx, by, x = {}) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, t: 0.2, h: 3, ...x }), ret = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
// casa 10 × 6: quatro paredes de 3 m (uma com porta), laje a 3 m e platibanda a 4 m
const arquivo = () => [
  caixas("IFCWALL", "sul", [0, -0.1, 0, 4, 0.1, 3], [5, -0.1, 0, 10, 0.1, 3], [4, -0.1, 2.1, 5, 0.1, 3]), caixas("IFCWALL", "norte", [0, 5.9, 0, 10, 6.1, 3]), caixas("IFCWALL", "oeste", [-0.1, 0, 0, 0.1, 6, 3]), caixas("IFCWALL", "leste", [9.9, 0, 0, 10.1, 6, 3]),
  caixas("IFCSLAB", "Piso:Laje:123", [0, 0, 3, 10, 6, 3.15]), caixas("IFCWALL", "Parede básica:Platibanda:77", [0, -0.1, 4, 10, 0.1, 5]), caixas("IFCDOOR", "Porta", [4, -0.05, 0, 5, 0.05, 2.1])];
const desenho = () => [{ nivel: 0, paredes: [W(0, 0, 10, 0, { ab: [{ id: "p", tipo: "porta_giro", x: 4.5, larg: 1, alt: 2.1, peit: 0 }] }), W(0, 6, 10, 6), W(0, 0, 0, 6), W(10, 0, 10, 6)],
  areas: [{ tipo: "laje", pts: ret(0, 0, 10, 6), esp: 0.15, cota: 3 }, { tipo: "solido", uso: "parede", pts: ret(0, -0.1, 10, 0.1), cota: 4, esp: 1 }] }];
t("leitura certa: nenhuma diferença", () => { const c = C.icConferir(arquivo(), desenho()); assert.deepStrictEqual(c.itens, []); assert.ok(c.resumo.lajeOkM2 === 60 && c.resumo.esquadriasOk === 1 && c.resumo.paredeOkM2 >= c.resumo.paredeM2 - 0.01, JSON.stringify(c.resumo)); });
t("muro cortado no nível do piso: a conferência acusa a parte de baixo que falta", () => {
  const arq = [...arquivo(), caixas("IFCWALL", "Parede básica:Alvenaria para muro 15 cm:9", [0, -3.1, -0.8, 10, -2.9, 2])], d = (x) => { const p = desenho(); p[0].paredes.push(W(0, -3, 10, -3, { h: 2, ...x })); return C.icConferir(arq, p).itens; };
  assert.deepStrictEqual(d({ desce: 0.8 }), []); assert.ok(d({}).some((i) => i.tipo === "falta" && i.m2 > 6), JSON.stringify(d({})));
});
t("laje sem telhado: avisa a área; com outra laje por cima, ou faixa estreita, não avisa", () => {
  const d = desenho(), L = (p) => C.icLajesDescobertas(C.icPecasDoDesenho(p)), a = L(d); assert.ok(a.length === 1 && Math.abs(a[0].m2 - 60) < 2, JSON.stringify(a));
  d[0].areas.push({ tipo: "laje", pts: ret(0, 0, 10, 5.2), esp: 0.1, cota: 5 }); assert.ok(L(d).every((x) => x.z > 5), "só sobra a de cima; a faixa de 80 cm não conta");
});
t("folhas soltas de esquadria: sem vão no desenho é grave; com vão, some", () => {
  const f = [0, 1, 2].map((k) => caixas("IFCBUILDINGELEMENTPROXY", "Esquadria - Painel de vidro:" + k, [1 + k, 5.96, 0, 2.05 + k, 6.0, 2.4])), c = C.icConferir([...arquivo(), ...f], desenho()), i = c.itens.filter((x) => x.cat === "esquadria"); assert.ok(i.length === 1 && i[0].grave && /solta/.test(i[0].titulo), JSON.stringify(c.itens));
  const d = desenho(); d[0].paredes.push(W(1, 5.98, 4.05, 5.98, { t: 0.1, h: 2.4, soPortao: true, ab: [{ id: "q", tipo: "porta_correr", x: 1.525, larg: 3.05, alt: 2.4, peit: 0 }] })); assert.ok(!C.icConferir([...arquivo(), ...f], d).itens.some((x) => /solta/.test(x.titulo)));
});
t("parede cortina sem geometria nenhuma é grave", () => { const c = C.icConferir([...arquivo(), { id: 99, t: "CORTINA_VAZIA", n: "Parede cortina", v: new Float32Array(0), i: new Uint32Array(0) }], desenho()); assert.ok(c.graves === 1 && /vazia/.test(c.itens[0].titulo)); });
t("laje que não entrou é grave, mesmo com telhado logo acima dela", () => {
  const d = desenho(); d[0].areas = d[0].areas.filter((a) => a.tipo !== "laje"); d[0].areas.push({ tipo: "telhado", pts: ret(0, 0, 10, 6), cota: 3.3, cotaManual: true, beiral: 0, lados: [{ inclina: true, pct: 5 }, { inclina: false }, { inclina: false }, { inclina: false }] });
  const f = C.icConferir(arquivo(), d).itens.find((x) => x.tipo === "falta"); assert.ok(f && f.grave && f.m2 === 60 && /Laje: 60,00 m²/.test(f.texto), JSON.stringify(f)); });
t("platibanda no chão: um item só, com as duas alturas", () => { const d = desenho(); d[0].areas[1].cota = 0; d[0].paredes.shift();
  const a = arquivo().filter((p) => p.n !== "sul" && p.t !== "IFCDOOR"), c = C.icConferir(a, d), i = c.itens.filter((x) => x.tipo === "altura"); assert.ok(i.length === 1 && i[0].grave && /4,00 m do piso; no desenho, a 0,00 m/.test(i[0].texto), JSON.stringify(c.itens)); assert.strictEqual(c.itens.length, 1); });
t("piso que o arquivo não tem (a rua com o contorno de fora) é sobra", () => { const d = desenho(); d[0].areas.push({ tipo: "contrapiso", pts: ret(-20, -20, -5, -5), esp: 0.1 }); const s = C.icConferir(arquivo(), d).itens; assert.ok(s.length === 1 && s[0].tipo === "sobra" && s[0].grave && Math.abs(s[0].m2 - 225) < 1 && s[0].lado === "desenho", JSON.stringify(s)); });
t("alvenaria onde o arquivo tem um recorte: sobra em parte", () => { const a = arquivo(); a[1] = caixas("IFCWALL", "norte", [0, 5.9, 0, 2, 6.1, 3], [8, 5.9, 0, 10, 6.1, 3], [2, 5.9, 2.5, 8, 6.1, 3]); const s = C.icConferir(a, desenho()).itens; assert.ok(s.length === 1 && s[0].tipo === "sobra" && /em parte/.test(s[0].titulo) && Math.abs(s[0].m2 - 15) < 1.2, JSON.stringify(s)); });
t("porta que faltou, vidro cortado e nicho", () => { const d = desenho(); d[0].paredes[0].ab[0] = { id: "v", tipo: "vao", x: 4.5, larg: 1, alt: 2.1, peit: 0 }; assert.ok(C.icConferir(arquivo(), d).itens.some((x) => x.titulo === "Porta não entrou" && x.grave));
  const e = desenho(); e[0].paredes[0].ab[0].alt = 1; assert.ok(C.icConferir(arquivo(), e).itens.some((x) => x.tipo === "medida"));
  const n = desenho(); n[0].paredes[1].ab = [{ id: "n", tipo: "vao", x: 5, larg: 0.6, alt: 0.6, peit: 1 }]; const i = C.icConferir(arquivo(), n).itens; assert.ok(i.length === 1 && i[0].tipo === "nicho" && !i[0].grave, JSON.stringify(i)); });
t("parede enterrada (fundação) não é grave; linha só do portão não é parede a mais", () => { const a = [...arquivo(), caixas("IFCWALL", "baldrame", [0, 8, -2, 10, 8.2, -0.2])], d = desenho(); d[0].paredes.push(W(0, 12, 5, 12, { soPortao: true, ab: [] })); const c = C.icConferir(a, d); assert.strictEqual(c.graves, 0); assert.ok(c.itens.length === 1 && /enterrada/.test(c.itens[0].titulo), JSON.stringify(c.itens)); });
t("peça que a pessoa mandou deixar fora não vira diferença", () => { const a = [...arquivo(), caixas("IFCSLAB", "Tapete", [0, 0, 0, 5, 5, 0.1])]; assert.strictEqual(C.icConferir(a, desenho()).graves, 1); assert.strictEqual(C.icConferir(a, desenho(), { "piso|Tapete": { destino: "fora" } }).itens.length, 0); });
console.log(`${ok} passou, ${falhou} falhou`); if (falhou) process.exit(1);
