// Mede a leitura por campos contra o gabarito de um caso.
//   node docs/incorporacao/teste/comparar.mjs <gabarito.json> <leitura-baixada.json>
// Para cada campo do gabarito: certo, parcial (texto longo quase igual),
// errado ou não leu. Mostra o acerto por grupo (carimbo/alvará, matrícula,
// plantas/implantação) e por confiança — a de confiança alta errada é a que
// mais importa, porque entra na ficha como sugestão.
import { readFileSync } from "fs";

const [gArq, lArq] = process.argv.slice(2);
if (!gArq || !lArq) { console.log("uso: node comparar.mjs <gabarito.json> <leitura.json>"); process.exit(1); }
const G = JSON.parse(readFileSync(gArq, "utf8"));
const Lraw = JSON.parse(readFileSync(lArq, "utf8"));
const L = Lraw.leitura || Lraw;

const semAcento = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const texto = (s) => semAcento(s).replace(/[^a-z0-9]+/g, " ").trim();
const numero = (v) => {
  if (typeof v === "number") return v;
  const s = String(v == null ? "" : v).replace(/[^\d.,-]/g, "");
  if (!s) return null;
  const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "") : s);
  return Number.isFinite(n) ? n : null;
};
const palavras = (s) => new Set(texto(s).split(" ").filter((w) => w.length > 2));
function comparar(esperado, lido) {
  if (lido == null || lido === "") return "não leu";
  if (typeof esperado === "number") { const n = numero(lido); return n != null && Math.abs(n - esperado) <= Math.max(0.005, Math.abs(esperado) * 0.0005) ? "certo" : "errado"; }
  const a = texto(esperado), b = texto(lido);
  if (!a) return "sem gabarito";
  if (a === b || a.replace(/ /g, "") === b.replace(/ /g, "")) return "certo";
  const A = palavras(esperado), B = palavras(lido);
  const inter = [...A].filter((w) => B.has(w)).length;
  const sim = inter / Math.max(1, Math.max(A.size, B.size));
  return a.length > 40 && sim >= 0.85 ? "certo" : sim >= 0.6 ? "parcial" : "errado";
}
const grupo = (fonte) => { const f = semAcento(fonte); return /planta|implanta|corte|quadro|tabela/.test(f) ? "plantas/quadros" : /matricula/.test(f) && !/carimbo|alvara/.test(f) ? "matrícula" : "carimbo/alvará"; };

const linhas = [];
const lidos = {}; (L.campos || []).forEach((x) => { lidos[x.id] = x; });
for (const sec of ["conjunto", "pessoa"]) for (const [id, g] of Object.entries(G[sec] || {})) {
  if (g.valor === "" || g.valor == null || g.fonte === "escritorio") continue; // decisão do escritório não se lê nos papéis
  const x = lidos[id];
  linhas.push({ onde: "conjunto", id, esperado: g.valor, lido: x ? x.valor : "", confianca: x ? x.confianca : "", r: comparar(g.valor, x && x.valor), grupo: grupo(g.fonte) });
}
// unidades: pela ordem (o nome pode vir diferente: Casa 1 × Unidade 1)
const LU = L.unidades || [];
(G.unidades || []).forEach((gu, i) => {
  const lu = LU[i] || {};
  const lc = {}; (lu.campos || []).forEach((x) => { lc[x.id] = x; });
  for (const [id, g] of Object.entries(gu)) {
    if (g.valor === "" || g.valor == null) continue;
    const x = id === "unidade_designacao" ? { valor: lu.designacao, confianca: "" } : lc[id];
    linhas.push({ onde: (gu.unidade_designacao && gu.unidade_designacao.valor) || `unidade ${i + 1}`, id, esperado: g.valor, lido: x ? x.valor : "", confianca: x ? x.confianca : "", r: comparar(g.valor, x && x.valor), grupo: "plantas/quadros" });
  }
});

const pct = (l) => { const v = l.filter((x) => x.r !== "sem gabarito"); return v.length ? Math.round(100 * v.filter((x) => x.r === "certo").length / v.length) : 0; };
console.log(`\n${G.caso} — ${linhas.length} campos com gabarito\n`);
for (const gr of ["carimbo/alvará", "matrícula", "plantas/quadros"]) { const l = linhas.filter((x) => x.grupo === gr); if (l.length) console.log(`  ${gr.padEnd(16)} ${String(pct(l)).padStart(3)}% certo (${l.filter((x) => x.r === "certo").length}/${l.length})`); }
console.log(`  ${"TOTAL".padEnd(16)} ${String(pct(linhas)).padStart(3)}% certo`);
const altaErrada = linhas.filter((x) => x.confianca === "alta" && x.r === "errado");
console.log(`\n  confiança alta e errado: ${altaErrada.length}  ← o que mais importa zerar`);
console.log(`  não leu: ${linhas.filter((x) => x.r === "não leu").length}\n`);
for (const x of linhas.filter((y) => y.r !== "certo")) {
  const c = (v) => String(v).replace(/\s+/g, " ").slice(0, 90);
  console.log(`  [${x.r}${x.confianca ? ` · ${x.confianca}` : ""}] ${x.onde} · ${x.id}\n      esperado: ${c(x.esperado)}\n      lido:     ${c(x.lido) || "—"}`);
}
