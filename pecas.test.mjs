// Testes do gerador de peças do condomínio (src/modules/pecas-condominio.jsx)
// com a ficha (ficha-condominio.jsx) e o catálogo (documentacao-modelos.jsx).
//   node pecas.test.mjs
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const pedaco = (arq, ini, fim) => { const s = readFileSync(join(raiz, "src", "modules", arq), "utf8"); return s.slice(s.indexOf(ini), s.indexOf(fim)); };
const F = new Function(
  pedaco("documentacao-modelos.jsx", "// ── Modelos da documentação: parte pura", "// ── Modelos da documentação: fim da parte pura")
  + pedaco("ficha-condominio.jsx", "// ── Ficha: parte pura", "// ── Ficha: fim da parte pura")
  + pedaco("pecas-condominio.jsx", "// ── Peças: parte pura", "// ── Peças: fim da parte pura")
  + "\nreturn { fcSugestoes, fcMontar, pcRender, pcContexto, pcPacote, pcPendencias, pcBlocos, pcIndice, PC_MODELOS };")();

const testes = []; let falhas = 0;
const teste = (n, fn) => testes.push([n, fn]);
const projeto = { conjunto: { titulo: "Construção de 04 galpões comerciais", proprietario: "Empresa Exemplo Ltda", documentoProprietario: "11.222.333/0001-44",
  endereco: "Rua Exemplo", lote: "42", quadra: "M", cidade: "Cidade Exemplo", uf: "SP", areaTerreno: 238.39, areaConstruidaTotal: 212.5046, autor: "Arquiteto Exemplo", registroAutor: "CAU A00000-0" },
  unidades: [{ nome: "Galpão 01", areaConstruida: 61.374, fracaoIdeal: 68.85003 }, { nome: "Galpão 02", areaConstruida: 60.216, fracaoIdeal: 67.55097 },
    { nome: "Galpão 03", areaConstruida: 45.8646, fracaoIdeal: 51.45141 }, { nome: "Galpão 04", areaConstruida: 45.05, fracaoIdeal: 50.53759 }] };
const doc = { itens: [{ id: "geral", entradas: [] }, { id: "g1", nome: "Lote 42", entradas: [], projeto }], modelo: { id: "instituicao" } };
const montar = (campos, unidades) => F.fcMontar({ ficha: { campos, unidades: unidades || {} }, sugestoes: F.fcSugestoes({ doc, alvo: "g1", modeloId: "instituicao", cliente: {}, escritorio: { cidade: "Cidade Escritório", estado: "SP" } }), modeloId: "instituicao" });
const completo = { nome_empreendimento: "Condomínio Exemplo", cartorio_ri: "Oficial de Registro de Imóveis de Cidade Exemplo/SP", matricula_numero: "12.345",
  construcao_averbada: "sim", forma_instrumento: "instrumento_particular", pessoa_natureza_juridica: "sociedade empresária limitada", pessoa_endereco: "Rua da Sede, nº 1, Cidade/SP",
  representante_nome: "Fulano de Tal", representante_cpf: "000.000.000-00", representante_residencia: "Cidade/SP", numero_pavimentos: 1 };

teste("instituição: pacote na ordem, sem averbação quando a construção já está averbada", () => {
  const ctx = F.pcContexto(montar(completo), "instituicao");
  const p = F.pcPacote("instituicao", ctx);
  assert.deepStrictEqual(p.map((x) => x.id.split(":")[0]), ["requerimento_registro_instituicao", "instrumento_instituicao", "convencao_condominio", "memorial_descritivo_geral",
    "memorial_descritivo_unidade", "memorial_descritivo_unidade", "memorial_descritivo_unidade", "memorial_descritivo_unidade"]);
  assert.deepStrictEqual(p.map((x) => x.numero).slice(0, 3), ["01", "02", "03"]);
  const p2 = F.pcPacote("instituicao", F.pcContexto(montar({ ...completo, construcao_averbada: "nao" }), "instituicao"));
  assert.strictEqual(p2[0].id, "requerimento_averbacao_construcao");
});

teste("texto: rótulo no lugar do código, números pt-BR, frações, pessoa jurídica e 1 pavimento", () => {
  const p = F.pcPacote("instituicao", F.pcContexto(montar(completo), "instituicao"));
  const inst = p.find((x) => x.id === "instrumento_instituicao").texto;
  assert.ok(inst.includes("Empresa Exemplo Ltda, sociedade empresária limitada, inscrita no CNPJ sob o nº 11.222.333/0001-44"));
  assert.ok(inst.includes("238,39 m²"));
  assert.ok(inst.includes("fração ideal de 0,28881 (28,881%)") || inst.includes("fração ideal de 0,28881 ("), inst.slice(inst.indexOf("fração ideal"), inst.indexOf("fração ideal") + 60));
  assert.ok(inst.includes("68,85003 m² do terreno"));
  assert.ok(!/titular de 1 do domínio/.test(inst));
  assert.ok(!/vaga/.test(inst.split("CLÁUSULA QUINTA")[1].split("CLÁUSULA SEXTA")[0])); // sem vaga
  const req = p.find((x) => x.id === "requerimento_registro_instituicao").texto;
  assert.ok(req.includes("lavrado por instrumento particular"));
  assert.ok(req.includes("em 1 (um) pavimento"));
  assert.ok(req.includes("de destinação comercial"));
  assert.deepStrictEqual(F.pcPendencias(p).codigos, []);
});

teste("pessoa física: gênero, estado civil, regime de bens e cônjuge", () => {
  const pf = { ...completo, pessoa_tipo: "pessoa_fisica", pessoa_nome: "Maria Exemplo", pessoa_cpf_cnpj: "111.222.333-44", pessoa_feminino: "sim", pessoa_nacionalidade: "brasileira",
    pessoa_estado_civil: "casado", pessoa_regime_bens: "comunhao_parcial", pessoa_profissao: "empresária", pessoa_rg: "1.234.567 SSP/SP", pessoa_endereco: "Rua A, 1, Cidade/SP",
    conjuge_nome: "João Exemplo", conjuge_cpf: "555.666.777-88", conjuge_rg: "7.654.321 SSP/SP" };
  const p = F.pcPacote("instituicao", F.pcContexto(montar(pf), "instituicao"));
  const t = p.find((x) => x.id === "requerimento_registro_instituicao").texto;
  assert.ok(t.includes("Maria Exemplo, brasileira, casada, sob o regime de comunhão parcial de bens, empresária, portadora do RG"), t.slice(t.indexOf("Maria"), t.indexOf("Maria") + 200));
  assert.ok(t.includes("residente e domiciliada em Rua A"));
  assert.ok(t.includes("e seu cônjuge João Exemplo, portador do RG nº 7.654.321 SSP/SP e inscrito"));
  assert.ok(t.includes("Proprietária"));
  assert.deepStrictEqual(F.pcPendencias(p).codigos, []);
});

teste("o que falta sai marcado; fecho separado com as assinaturas", () => {
  const p = F.pcPacote("instituicao", F.pcContexto(montar({ construcao_averbada: "sim" }), "instituicao"));
  const pend = F.pcPendencias(p);
  assert.ok(pend.faltas.includes("Número da matrícula"));
  const b = F.pcBlocos(p[0].texto);
  assert.strictEqual(b.blocos[0].tipo, "titulo");
  assert.ok(b.assinaturas && b.assinaturas.blocos.length >= 1);
  assert.ok(b.assinaturas.blocos[0].some((l) => /Empresa Exemplo Ltda/.test(l)));
  assert.ok(F.pcIndice(p, F.pcContexto(montar(completo), "instituicao")).includes("01 Requerimento"));
});

teste("incorporação: peças novas com qualificação, vagas sempre declaradas e memorial único", () => {
  const ctx = F.pcContexto(montar({ ...completo, tem_patrimonio_afetacao: "sim", tem_permuta: "nao" }), "incorporacao");
  const p = F.pcPacote("incorporacao", ctx);
  const ids = p.map((x) => x.id.split(":")[0]);
  assert.deepStrictEqual(ids.filter((x) => x !== "memorial_descritivo_unidade"), ["requerimento_registro_incorporacao", "memorial_incorporacao", "convencao_condominio", "memorial_descritivo_geral",
    "declaracao_carencia", "declaracao_proprietario_unico", "declaracao_parcela_preco_permuta", "declaracao_vagas_garagem", "requerimento_patrimonio_afetacao", "ata_comissao_representantes"]);
  const vagas = p.find((x) => x.id === "declaracao_vagas_garagem").texto;
  assert.ok(vagas.includes("não prevê vagas de garagem"));
  assert.ok(vagas.includes("Empresa Exemplo Ltda, sociedade empresária limitada, inscrita no CNPJ"));
  assert.ok(p.find((x) => x.id === "memorial_incorporacao").texto.includes("É incorporadora do empreendimento Empresa Exemplo Ltda"));
  assert.ok(p.find((x) => x.id === "memorial_incorporacao").texto.includes("NÃO HÁ PERMUTA") || p.find((x) => x.id === "memorial_incorporacao").texto.includes("Não há permuta"));
  const md = F.pcBlocos(p.find((x) => x.id === "memorial_descritivo_geral").texto);
  assert.ok(md.blocos.some((b) => b.tipo === "secao" && b.texto === "1. FUNDAÇÕES"));
  assert.deepStrictEqual(F.pcPendencias(p).codigos, []);
  assert.ok(!("memorial_descritivo_geral_galpao" in F.PC_MODELOS));
});

teste("todas as peças compilam sem sobrar chave", () => {
  const ctx = F.pcContexto(montar(completo), "instituicao");
  for (const id of Object.keys(F.PC_MODELOS)) {
    const t = F.pcRender(F.PC_MODELOS[id].texto, [ctx, ctx.unidades[0]]);
    assert.ok(!/\{\{|\}\}/.test(t), id);
  }
});

for (const [n, fn] of testes) { try { await fn(); console.log("  ok   " + n); } catch (e) { falhas++; console.log("  FALHOU " + n + "\n         " + e.message); } }
console.log(`\n${testes.length - falhas}/${testes.length} passaram`);
process.exit(falhas ? 1 : 0);
