// Testes do cadastro do cliente lido por IA (src/modules/cadastro-ia.jsx)
// e da limpeza da resposta no servidor (../vicke-backend/ia.js).
//   node cadastro-ia.test.mjs
import { readFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { createRequire } from "module";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(raiz, "src", "modules", "cadastro-ia.jsx"), "utf8");
const a = src.indexOf("// ── Cadastro por IA: parte pura"), b = src.indexOf("// ── Cadastro por IA: fim da parte pura");
if (a < 0 || b < 0) throw new Error("Marcadores não encontrados");
const C = new Function(src.slice(a, b) + "\nreturn { ciPropostas, ciAplicar };")();
const caminhoIa = join(raiz, "..", "vicke-backend", "ia.js");
const IA = existsSync(caminhoIa) ? createRequire(import.meta.url)(caminhoIa) : null;

const testes = [];
let falhas = 0;
const teste = (nome, fn) => testes.push([nome, fn]);

const form0 = { tipo: "PF", nome: "Construbrax", cpfCnpj: "", email: "", representanteNome: "", representanteCpf: "", cep: "", logradouro: "", numero: "",
  complemento: "", bairro: "", cidade: "", estado: "SP", contatos: [{ id: "c1", nome: "", telefone: "", cargo: "", whatsapp: false }], observacoes: "" };
const lido = { tipoPessoa: "PJ", nome: "CONSTRUBRAX CONSTRUÇÕES LTDA", nomeFantasia: "Construbrax", cpfCnpj: "12.345.678/0001-90", inscricaoEstadual: "",
  rg: "", nascimento: "", estadoCivil: "", profissao: "", nacionalidade: "", email: "Contato@Exemplo.com", representanteNome: "Fulano de Tal", representanteCpf: "111.111.111-11",
  cep: "19900-000", logradouro: "Rua Exemplo", numero: "100", complemento: "Sala 2", bairro: "Centro", cidade: "Ourinhos", estado: "SP",
  contatos: [{ nome: "", telefone: "(14) 3322-1100", cargo: "", whatsapp: false }, { nome: "Fulano", telefone: "(14) 99999-0000", cargo: "sócio", whatsapp: true }],
  outros: "Atividade: construção de edifícios", documentos: ["cartão CNPJ", "RG"] };

teste("propostas: só o que muda, com o valor que será trocado", () => {
  const p = C.ciPropostas(form0, lido);
  const ids = p.map((x) => x.id);
  assert.ok(ids.includes("campo:tipo") && ids.includes("campo:nome") && ids.includes("campo:cpfCnpj"));
  assert.ok(!ids.includes("campo:estado"), "estado igual não entra");
  assert.strictEqual(p.find((x) => x.id === "campo:nome").atual, "Construbrax");
  assert.strictEqual(p.find((x) => x.id === "campo:tipo").mostrar, "Pessoa jurídica");
  assert.strictEqual(p.filter((x) => x.tipo === "contato").length, 2);
  assert.deepStrictEqual(p.filter((x) => x.tipo === "extra").map((x) => x.linha), ["Nome fantasia: Construbrax", "Outros: Atividade: construção de edifícios"]);
  assert.ok(p.every((x) => x.marcado));
});

teste("aplicar: campos, contato no vazio e o resto nas observações", () => {
  const p = C.ciPropostas(form0, lido);
  let n = 0;
  const f = C.ciAplicar(form0, p, () => "novo" + (++n), "04/12/2026");
  assert.strictEqual(f.tipo, "PJ");
  assert.strictEqual(f.nome, "CONSTRUBRAX CONSTRUÇÕES LTDA");
  assert.strictEqual(f.representanteCpf, "111.111.111-11");
  assert.strictEqual(f.cidade, "Ourinhos");
  assert.strictEqual(f.contatos.length, 2);
  assert.deepStrictEqual([f.contatos[0].id, f.contatos[0].telefone], ["c1", "(14) 3322-1100"], "o contato vazio é usado");
  assert.deepStrictEqual([f.contatos[1].id, f.contatos[1].nome, f.contatos[1].whatsapp], ["novo1", "Fulano", true]);
  assert.ok(f.observacoes.startsWith("Dados lidos dos documentos em 04/12/2026:\nNome fantasia: Construbrax"));
  // lendo de novo, nada se repete
  const de2 = C.ciPropostas(f, lido);
  assert.deepStrictEqual(de2.map((x) => x.id), [], JSON.stringify(de2));
});

teste("desmarcado não entra; CPF com pontuação diferente conta como igual", () => {
  const f1 = { ...form0, cpfCnpj: "12345678000190" };
  const p = C.ciPropostas(f1, lido);
  assert.ok(!p.some((x) => x.id === "campo:cpfCnpj"));
  const marcados = p.map((x) => (x.id === "campo:nome" ? { ...x, marcado: false } : x));
  assert.strictEqual(C.ciAplicar(f1, marcados, () => "x", "").nome, "Construbrax");
});

teste("servidor: a resposta da IA é limpa antes de voltar", () => {
  if (!IA) return;
  const c = IA.sanearCadastro({ tipoPessoa: "XX", nome: "  Maria  ", estado: "sp ", email: "A@B.COM", nascimento: "12/03/1980",
    contatos: [{ telefone: "123", nome: "x" }, { telefone: "(14) 98888-7777", whatsapp: 1 }], documentos: ["RG", ""] });
  assert.strictEqual(c.tipoPessoa, "");
  assert.strictEqual(c.nome, "Maria");
  assert.strictEqual(c.estado, "SP");
  assert.strictEqual(c.email, "a@b.com");
  assert.strictEqual(c.nascimento, "", "data fora do formato fica vazia");
  assert.deepStrictEqual(c.contatos, [{ nome: "", telefone: "(14) 98888-7777", cargo: "", whatsapp: true }]);
  assert.deepStrictEqual(c.documentos, ["RG"]);
  assert.ok(IA.SCHEMA_CADASTRO.required.every((k) => k in IA.SCHEMA_CADASTRO.properties));
});

for (const [nome, fn] of testes) {
  try { await fn(); console.log("  ok   " + nome); }
  catch (e) { falhas++; console.log("  FALHOU " + nome + "\n         " + e.message); }
}
console.log(`\n${testes.length - falhas}/${testes.length} passaram${IA ? "" : " (sem o ia.js ao lado)"}`);
process.exit(falhas ? 1 : 0);
