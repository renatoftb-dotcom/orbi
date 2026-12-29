// Esquadrias em 3D (src/modules/esquadria-3d.jsx): folhas, perfis e vidro nas medidas do vão.
//   node esquadria-3d.test.mjs
import { readFileSync } from "fs";
import assert from "assert";
const E = new Function(readFileSync(new URL("./src/modules/esquadria-3d.jsx", import.meta.url), "utf-8") + "\nreturn { e3Folhas, e3Esquadria, e3Malha, e3LinhasNaFace, e3CorDoTexto, e3CorDe };")();
let ok = 0, falhou = 0; const t = (n, f) => { try { f(); ok++; } catch (e) { falhou++; console.log("FALHOU:", n, "\n ", e.message); } };
const lim = (l, k) => [Math.min(...l.map((c) => c[k] - c[3 + k] / 2)), Math.max(...l.map((c) => c[k] + c[3 + k] / 2))];
t("correr: um vidro por folha, dentro do vão e em trilhos diferentes", () => {
  for (const n of [2, 3, 4, 7]) { const e = E.e3Esquadria({ larg: 1.1 * n, alt: 2.5, peit: 0 }, "porta_correr", n, "aluminio", 0.2); assert.strictEqual(e.vidro.length, n); assert.strictEqual(new Set(e.vidro.map((c) => c[2].toFixed(3))).size, n);
    const [a, b] = lim(e.perfil, 0), [c, d] = lim(e.perfil, 1); assert.ok(Math.abs(a + 0.55 * n) < 1e-6 && Math.abs(b - 0.55 * n) < 1e-6 && c >= -1e-9 && Math.abs(d - 2.5) < 1e-6); }
});
t("nenhuma peça sai com medida negativa, mesmo em vão pequeno", () => { for (const f of ["porta_giro", "porta_giro2", "porta_correr", "janela_correr", "maxim_ar", "fixo"]) for (const [l, a] of [[0.3, 0.3], [0.6, 0.6], [0.8, 2.1], [7.5, 2.8]]) for (const m of ["madeira", "aluminio"]) for (const e of [0.06, 0.15, 0.25]) for (const k of Object.values(E.e3Esquadria({ larg: l, alt: a, peit: 1 }, f, 2, m, e))) for (const c of k) assert.ok(c.every(Number.isFinite) && c[3] > 0 && c[4] > 0 && c[5] > 0); });
t("porta de madeira não tem vidro; a maçaneta fica longe da dobradiça", () => { const p = (mao) => E.e3Esquadria({ larg: 0.9, alt: 2.1, peit: 0, mao }, "porta_giro", 1, "madeira", 0.15); assert.strictEqual(p(1).vidro.length, 0); assert.ok(p(1).metal[0][0] > 0.2 && p(-1).metal[0][0] < -0.2); });
t("as faces da malha olham para fora", () => { const g = E.e3Malha([[1, 2, 3, 1, 2, 3]]); for (let i = 0; i < g.pos.length; i += 9) { const v = (k) => g.pos.slice(i + k * 3, i + k * 3 + 3), a = v(0), u = v(1).map((x, k) => x - a[k]), w = v(2).map((x, k) => x - a[k]); assert.ok((u[1] * w[2] - u[2] * w[1]) * g.nor[i] + (u[2] * w[0] - u[0] * w[2]) * g.nor[i + 1] + (u[0] * w[1] - u[1] * w[0]) * g.nor[i + 2] > 0); } });
t("linhas da telha seguem a queda e ficam dentro da água", () => { const l = E.e3LinhasNaFace([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 0, y: 3 }], { x: 0, y: -0.1 }, 0.5); assert.strictEqual(l.length, 7); assert.ok(l.every(([p, q]) => Math.abs(p.x - q.x) < 1e-6 && Math.abs(Math.abs(p.y - q.y) - 3) < 1e-6)); });
t("cor pelo texto do arquivo", () => { assert.strictEqual(E.e3CorDoTexto("Janela em alumínio preto"), "preto"); assert.strictEqual(E.e3CorDoTexto("Esmalte Fendi", true), "branco"); assert.strictEqual(E.e3CorDoTexto("MDF laminado branco", true), null); assert.strictEqual(E.e3CorDe({}, "madeira"), "madeira"); assert.strictEqual(E.e3CorDe({ corPerfil: "bronze" }, "aluminio"), "bronze"); });
t("folhas de correr cobrem o vão inteiro; 6 e 8 abrem pelo meio", () => { for (let n = 2; n <= 8; n++) { const F = E.e3Folhas(n, 6, 0.06), l = F.folhas, meio = n === 6 || n === 8; assert.ok(Math.abs(l[0].x) < 1e-9 && Math.abs(l[n - 1].x + l[n - 1].w - 6) < 1e-9); assert.strictEqual(F.trilhos, meio ? n / 2 : n);
  for (let k = 1; k < n; k++) assert.ok(Math.abs(l[k - 1].x + l[k - 1].w - l[k].x - (meio && k === n / 2 ? 0 : 0.06)) < 1e-9, n + " " + k); } });
console.log(`${ok} passou, ${falhou} falhou`);
if (falhou) process.exitCode = 1;
