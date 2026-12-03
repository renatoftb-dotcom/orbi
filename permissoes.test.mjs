// Testes das permissões por módulo: a regra do app (src/modules/shared.jsx)
// e a do servidor (../vicke-backend/server.js) têm de dar o mesmo resultado.
//   node permissoes.test.mjs
import { readFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const shared = readFileSync(join(raiz, "src", "modules", "shared.jsx"), "utf8");
const a = shared.indexOf("// ── Permissões por módulo"), b = shared.indexOf("// As permissões que o servidor mandou");
if (a < 0 || b < 0) throw new Error("Marcadores do shared.jsx não encontrados");
const F = new Function(shared.slice(a, b) + "\nreturn { PERM_MODULOS, permissoesPadrao, normalizarPermissoes, motivoDoMinimo };")();

const caminhoSrv = join(raiz, "..", "vicke-backend", "server.js");
let S = null;
if (existsSync(caminhoSrv)) {
  const srv = readFileSync(caminhoSrv, "utf8");
  const c = srv.indexOf("// ── Permissões por módulo (usuário do escritório)"), d = srv.indexOf('app.use("/api", (req, res, next)');
  if (c < 0 || d < 0) throw new Error("Marcadores do server.js não encontrados");
  S = new Function(srv.slice(c, d) + "\nreturn { permissoesPadrao, normalizarPermissoes, nivelDasPermissoes, permissoesDoUsuario, podeNoModulo, clienteParaGravar, clienteParaOUsuario, lancamentoDaObra, faturaResumida, podeGravarNoCaminho };")();
}

const testes = [];
let falhas = 0;
const teste = (nome, fn) => testes.push([nome, fn]);
const req = (nivel, permissoes, perfil) => ({ user: { perfil: perfil || "escritorio", nivel, permissoes } });

teste("padrão do nível: editor edita tudo menos o financeiro; visualizador só lê", () => {
  const e = F.normalizarPermissoes(null, "editor");
  assert.deepStrictEqual(e, { clientes: "editar", projetos: "editar", obras: "editar", investidores: "editar", fornecedores: "editar", insumos: "editar", financeiro: "nenhum" });
  const v = F.normalizarPermissoes(null, "visualizador");
  assert.ok(Object.entries(v).every(([k, x]) => x === (k === "financeiro" ? "nenhum" : "ler")));
});

teste("dependências: obras sobe o cliente; investidores e financeiro sobem as obras", () => {
  const p = F.normalizarPermissoes({ clientes: "nenhum", projetos: "nenhum", obras: "nenhum", investidores: "editar", fornecedores: "nenhum", insumos: "nenhum", financeiro: "nenhum" }, "visualizador");
  assert.strictEqual(p.obras, "ler");
  assert.strictEqual(p.clientes, "ler");
  const q = F.normalizarPermissoes({ clientes: "nenhum", projetos: "nenhum", obras: "nenhum", investidores: "nenhum", fornecedores: "nenhum", insumos: "nenhum", financeiro: "nenhum" }, "visualizador");
  assert.ok(Object.values(q).every((x) => x === "nenhum"), "tudo sem acesso é possível");
  // não rebaixa o que já é maior
  assert.strictEqual(F.normalizarPermissoes({ clientes: "editar", obras: "nenhum", investidores: "ler" }, "visualizador").clientes, "editar");
  assert.ok(/dentro do cliente/.test(F.motivoDoMinimo(p, "clientes")));
  assert.ok(/Investidores usa as obras/.test(F.motivoDoMinimo(p, "obras")));
});

teste("valor inválido cai no padrão do nível", () => {
  assert.strictEqual(F.normalizarPermissoes({ obras: "tudo" }, "editor").obras, "editar");
});

teste("servidor e app dão o mesmo resultado", () => {
  if (!S) return;
  const casos = [null, { investidores: "ler", obras: "nenhum", clientes: "nenhum" }, { financeiro: "editar" }, { projetos: "editar", clientes: "nenhum", obras: "nenhum" }];
  for (const nivel of ["editor", "visualizador"]) for (const c of casos)
    assert.deepStrictEqual(S.normalizarPermissoes(c, nivel), F.normalizarPermissoes(c, nivel), JSON.stringify([nivel, c]));
  assert.strictEqual(S.nivelDasPermissoes(S.normalizarPermissoes(null, "visualizador")), "visualizador");
  assert.strictEqual(S.nivelDasPermissoes(S.normalizarPermissoes({ insumos: "editar" }, "visualizador")), "editor");
});

teste("servidor: admin e master podem tudo; cliente e investidor ficam com as regras deles", () => {
  if (!S) return;
  assert.ok(S.podeNoModulo(req("admin", { financeiro: "nenhum" }), "financeiro", "editar"));
  assert.ok(S.podeNoModulo(req("visualizador", null, "master"), "financeiro", "editar"));
  assert.strictEqual(S.permissoesDoUsuario(req("editor", null, "cliente")), null);
  assert.ok(!S.podeNoModulo(req("editor", null), "financeiro", "ler"));
  assert.ok(S.podeNoModulo(req("editor", { financeiro: "ler" }), "financeiro", "ler"));
});

teste("servidor: gravar por caminho", () => {
  if (!S) return;
  const soObras = req("editor", { clientes: "ler", projetos: "nenhum", obras: "editar", investidores: "nenhum", fornecedores: "ler", insumos: "ler", financeiro: "nenhum" });
  assert.ok(S.podeGravarNoCaminho(soObras, "/obras/abc"));
  assert.ok(S.podeGravarNoCaminho(soObras, "/fornecedores"), "a obra cadastra prestador");
  assert.ok(S.podeGravarNoCaminho(soObras, "/materiais"), "a obra cadastra insumo");
  assert.ok(S.podeGravarNoCaminho(soObras, "/lancamentos"), "baixa da conta da obra");
  assert.ok(!S.podeGravarNoCaminho(soObras, "/lancamentos/batch"));
  assert.ok(!S.podeGravarNoCaminho(soObras, "/receitas"));
  assert.ok(!S.podeGravarNoCaminho(soObras, "/orcamentos"));
  assert.ok(!S.podeGravarNoCaminho(soObras, "/Clientes/x"), "maiúsculas não passam");
  assert.ok(S.podeGravarNoCaminho(soObras, "/uploads"));
  const soLe = req("visualizador", null);
  assert.ok(!S.podeGravarNoCaminho(soLe, "/uploads"));
});

teste("servidor: cliente gravado conforme a permissão de investidores", () => {
  if (!S) return;
  const banco = { id: "c1", nome: "Emp", investidores: [{ id: "i1", cpf: "1" }], mutuoConfig: { a: 1 } };
  const semInv = req("editor", { investidores: "nenhum" });
  const vindo = { id: "c1", nome: "Emp novo" };
  const g = S.clienteParaGravar(semInv, vindo, banco);
  assert.strictEqual(g.nome, "Emp novo");
  assert.deepStrictEqual(g.investidores, banco.investidores, "investidores ficam os do banco");
  assert.deepStrictEqual(g.mutuoConfig, banco.mutuoConfig);
  assert.ok(!("investidores" in S.clienteParaOUsuario(semInv, banco)), "não vê investidores");
  const soInv = req("editor", { clientes: "ler", obras: "ler", investidores: "editar" });
  const g2 = S.clienteParaGravar(soInv, { id: "c1", nome: "trocado", investidores: [] }, banco);
  assert.strictEqual(g2.nome, "Emp", "não mexe no cadastro");
  assert.deepStrictEqual(g2.investidores, []);
  assert.strictEqual(S.clienteParaGravar(req("visualizador", null), vindo, banco), null);
});

teste("servidor: o que a obra vê do financeiro do escritório", () => {
  if (!S) return;
  assert.ok(S.lancamentoDaObra({ tipo: "escritorio", origem: { obraId: "o1", tipo: "conta" } }));
  assert.ok(!S.lancamentoDaObra({ tipo: "escritorio", descricao: "Salário" }));
  const f = S.faturaResumida({ id: "f1", tipo: "escritorio", valor: 999, lancadoEm: "2026-05-10", origem: { tipo: "fatura", cartaoId: "c", competencia: "2026-04", itens: [1] } });
  assert.deepStrictEqual(Object.keys(f).sort(), ["_resumido", "id", "lancadoEm", "origem", "tipo"]);
  assert.ok(!("valor" in f) && !("itens" in f.origem));
  assert.strictEqual(S.faturaResumida({ tipo: "escritorio", origem: {} }), null);
});

for (const [nome, fn] of testes) {
  try { await fn(); console.log("  ok   " + nome); }
  catch (e) { falhas++; console.log("  FALHOU " + nome + "\n         " + e.message); }
}
console.log(`\n${testes.length - falhas}/${testes.length} passaram${S ? "" : " (sem o server.js ao lado: só a parte do app)"}`);
process.exit(falhas ? 1 : 0);
