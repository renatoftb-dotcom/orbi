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
const C = new Function(src.slice(a, b) + "\nreturn { ciPropostas, ciAplicar, coPropostas, coAplicar };")();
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

teste("obra: o projeto vira campos da obra; endereço igual ao do cliente não entra", () => {
  const cliente = { logradouro: "Rua Exemplo", numero: "85", bairro: "Centro", cidade: "Ourinhos", estado: "SP", cep: "19900-000" };
  const lido = { nome: "Residência unifamiliar — Rua Exemplo, 85", descricao: "Construção de residência térrea com 137,23 m².", tipologia: "residência térrea",
    areaConstruida: 137.23, areaTerreno: 250, pavimentos: 1, responsavel: "Arquiteto Exemplo — CAU A00000-0", alvaraNumero: "123/2026", alvaraData: "2026-03-05",
    dataInicio: "", dataFim: "", cep: "19900-000", logradouro: "Rua Exemplo", numero: "85", complemento: "", bairro: "Centro", cidade: "Ourinhos", estado: "SP", outros: "Matrícula 1.234" };
  const ps = C.coPropostas({ nome: "", enderecoProprio: false }, lido, cliente);
  const ids = ps.map((p) => p.id);
  assert.ok(["campo:nome", "campo:descricao", "campo:areaConstruida", "campo:areaTerreno", "campo:pavimentos", "campo:responsavel", "campo:alvaraNumero", "campo:alvaraData", "campo:tipologia", "extra:outros"].every((x) => ids.includes(x)), ids.join(","));
  assert.ok(!ids.includes("endereco") && !ids.includes("campo:dataInicio"));
  assert.strictEqual(ps.find((p) => p.id === "campo:areaConstruida").mostrar, "137,23 m²");
  assert.strictEqual(ps.find((p) => p.id === "campo:alvaraData").mostrar, "05/03/2026");
  const f = C.coAplicar({ nome: "", descricao: "" }, ps, "07/12/2026");
  assert.deepStrictEqual([f.nome, f.areaConstruida, f.pavimentos, f.alvaraNumero], ["Residência unifamiliar — Rua Exemplo, 85", 137.23, 1, "123/2026"]);
  assert.ok(f.descricao.startsWith("Construção de residência térrea") && f.descricao.includes("Matrícula 1.234") && !f.enderecoProprio);
  // endereço diferente do cliente: entra e vira "endereço diferente"
  const ps2 = C.coPropostas({}, { ...lido, logradouro: "Rua da Obra", numero: "10", cep: "19900-111", complemento: "Lote 07, Quadra 05" }, cliente);
  const e = ps2.find((p) => p.id === "endereco");
  assert.ok(e && e.mostrar.includes("Rua da Obra, nº 10, Lote 07, Quadra 05") && e.atual.includes("(do cliente)"));
  const f2 = C.coAplicar({}, ps2.filter((p) => p.id === "endereco"));
  assert.deepStrictEqual([f2.enderecoProprio, f2.logradouro, f2.numero, f2.complemento, f2.estado], [true, "Rua da Obra", "10", "Lote 07, Quadra 05", "SP"]);
  // o que já está igual não volta; desmarcado não entra
  assert.ok(!C.coPropostas({ nome: lido.nome, areaConstruida: 137.23 }, lido, cliente).some((p) => p.id === "campo:nome" || p.id === "campo:areaConstruida"));
  assert.strictEqual(C.coAplicar({ nome: "A" }, ps.map((p) => ({ ...p, marcado: p.id !== "campo:nome" }))).nome, "A");
});

if (IA) teste("servidor: a resposta da obra sai limpa", () => {
  const o = IA.sanearObra({ nome: "  Obra X ", areaConstruida: "137.234", areaTerreno: -5, pavimentos: 2.4, estado: "sp", alvaraData: "05/03/2026", dataInicio: "2026-12-01", documentos: ["projeto", ""] });
  assert.deepStrictEqual([o.nome, o.areaConstruida, o.areaTerreno, o.pavimentos, o.estado, o.alvaraData, o.dataInicio, o.documentos], ["Obra X", 137.23, 0, 2, "SP", "", "2026-12-01", ["projeto"]]);
  assert.ok(IA.SCHEMA_OBRA.required.length === Object.keys(IA.SCHEMA_OBRA.properties).length);
});

if (IA) teste("servidor: boleto — confere a linha digitável e tira dela valor e vencimento", () => {
  const mod10 = (n) => { let t = 0, p = 2; for (let i = n.length - 1; i >= 0; i--) { let x = Number(n[i]) * p; if (x > 9) x = Math.floor(x / 10) + (x % 10); t += x; p = p === 2 ? 1 : 2; } const r = t % 10; return r ? 10 - r : 0; };
  const mod11 = (n) => { let t = 0, p = 2; for (let i = n.length - 1; i >= 0; i--) { t += Number(n[i]) * p; p = p === 9 ? 2 : p + 1; } const d = 11 - (t % 11); return d === 0 || d === 10 || d === 11 ? 1 : d; };
  const livre = "1234567890123456789012345", fator = String(1000 + Math.round((Date.UTC(2027, 0, 5) - Date.UTC(2025, 1, 22)) / 864e5)), valor = "0000650000";
  const dv = mod11("0019" + fator + valor + livre);
  const c1 = "0019" + livre.slice(0, 5), c2 = livre.slice(5, 15), c3 = livre.slice(15, 25);
  const linha = c1 + mod10(c1) + c2 + mod10(c2) + c3 + mod10(c3) + dv + fator + valor;
  const ok = IA.conferirLinhaDigitavel(linha);
  assert.deepStrictEqual([ok.confere, ok.valor, ok.vencimento, ok.codigoBarras.length], [true, 6500, "2027-01-05", 44]);
  assert.strictEqual(IA.conferirLinhaDigitavel(linha.slice(0, 46) + ((Number(linha[46]) + 1) % 10)).confere, false);
  const [b] = IA.sanearBoletos({ boletos: [{ arquivo: 3, pagina: 2, linhaDigitavel: linha, valor: 6000, vencimento: "2027-01-09", beneficiario: "X", pagador: "Y", numeroDocumento: "" }] }, 1);
  assert.deepStrictEqual([b.arquivo, b.pagina, b.valor, b.vencimento, b.confere], [1, 2, 6500, "2027-01-05", true]);
  // linha que não confere: fica o que a IA leu, marcada para conferir
  const [m] = IA.sanearBoletos({ boletos: [{ arquivo: 1, pagina: 1, linhaDigitavel: "123", valor: 10, vencimento: "2027-01-09", beneficiario: "", pagador: "", numeroDocumento: "" }] }, 1);
  assert.deepStrictEqual([m.confere, m.valor, m.vencimento], [false, 10, "2027-01-09"]);
});

for (const [nome, fn] of testes) {
  try { await fn(); console.log("  ok   " + nome); }
  catch (e) { falhas++; console.log("  FALHOU " + nome + "\n         " + e.message); }
}
console.log(`\n${testes.length - falhas}/${testes.length} passaram${IA ? "" : " (sem o ia.js ao lado)"}`);
process.exit(falhas ? 1 : 0);
