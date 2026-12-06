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
  + pedaco("quadros-nbr.jsx", "// ── Quadros NBR: parte pura", "// ── Quadros NBR: fim da parte pura")
  + pedaco("pecas-condominio.jsx", "// ── Peças: parte pura", "// ── Peças: fim da parte pura")
  + "\nreturn { fcSugestoes, fcMontar, pcRender, pcContexto, pcPacote, pcPendencias, pcBlocos, pcIndice, pcExtenso, pcReaisPorExtenso, PC_MODELOS };")();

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
  assert.deepStrictEqual(p.map((x) => x.id.split(":")[0]), ["requerimento_registro_instituicao", "instrumento_instituicao", "convencao_instituicao", "memorial_descritivo_geral_instituicao",
    "memorial_descritivo_unidade", "memorial_descritivo_unidade", "memorial_descritivo_unidade", "memorial_descritivo_unidade", "quadros_nbr"]);
  assert.deepStrictEqual(p.map((x) => x.numero).slice(0, 3), ["01", "02", "03"]);
  const p2 = F.pcPacote("instituicao", F.pcContexto(montar({ ...completo, construcao_averbada: "nao" }), "instituicao"));
  assert.strictEqual(p2[0].id, "requerimento_averbacao_construcao");
});

teste("texto: rótulo no lugar do código, números pt-BR, frações, pessoa jurídica e 1 pavimento", () => {
  const p = F.pcPacote("instituicao", F.pcContexto(montar(completo), "instituicao"));
  const inst = p.find((x) => x.id === "instrumento_instituicao").texto;
  assert.ok(inst.includes("Empresa Exemplo Ltda, sociedade empresária limitada, inscrita no CNPJ sob o nº 11.222.333/0001-44"));
  assert.ok(inst.includes("238,39 m²"));
  // coeficiente pela NBR (arredondado, com a sobra na unidade de maior coeficiente)
  assert.ok(inst.includes("fração ideal de 0,28880 (28,88%)"), inst.slice(inst.indexOf("fração ideal"), inst.indexOf("fração ideal") + 60));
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
  assert.ok(t.includes("residente e domiciliada na Rua A"));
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

teste("incorporação: pacote como o registrado (01 a 04, 05.n, 06 a 09, 10 quadros, 11 ata), sem as declarações avulsas", () => {
  const ctx = F.pcContexto(montar({ ...completo, tem_patrimonio_afetacao: "sim", tem_permuta: "nao", endereco_imovel: "Rua Exemplo, nº 42", cidade_uf: "Cidade Exemplo/SP" }), "incorporacao");
  const p = F.pcPacote("incorporacao", ctx);
  assert.deepStrictEqual(p.map((x) => `${x.numero} ${x.id.split(":")[0]}`), ["01 requerimento_registro_incorporacao", "02 memorial_incorporacao", "03 convencao_condominio",
    "04 memorial_descritivo_geral", "05.1 memorial_descritivo_unidade", "05.2 memorial_descritivo_unidade", "05.3 memorial_descritivo_unidade", "05.4 memorial_descritivo_unidade",
    "06 declaracao_carencia", "07 declaracao_proprietario_unico", "08 requerimento_patrimonio_afetacao", "09 historico_vintenario", "10 quadros_nbr", "11 ata_comissao_representantes"]);
  assert.ok(p.find((x) => x.id === "quadros_nbr").externo);
  const mem = p.find((x) => x.id === "memorial_incorporacao").texto;
  assert.ok(mem.startsWith('MEMORIAL DA INCORPORAÇÃO IMOBILIÁRIA DO CONDOMÍNIO DENOMINADO "CONDOMÍNIO EXEMPLO"') || mem.startsWith('MEMORIAL DA INCORPORAÇÃO IMOBILIÁRIA DO CONDOMÍNIO DENOMINADO "EXEMPLO"'), mem.slice(0, 120));
  assert.ok(mem.includes("É incorporadora do empreendimento Empresa Exemplo Ltda, sociedade empresária limitada, inscrita no CNPJ sob o nº 11.222.333/0001-44, com sede na Rua da Sede"));
  assert.ok(mem.includes("O empreendimento será erguido na Rua Exemplo, nº 42, Cidade Exemplo/SP"));
  assert.ok(mem.includes("Não há permuta na aquisição do terreno"));
  assert.ok(mem.includes("O empreendimento não prevê vagas de garagem."));
  assert.ok(mem.includes("4 (quatro) unidades edificadas"));
  assert.ok(F.pcIndice(p, ctx).includes("10 Quadros de áreas da ABNT NBR 12721"));
  const md = F.pcBlocos(p.find((x) => x.id === "memorial_descritivo_geral").texto);
  assert.ok(md.blocos.some((b) => b.tipo === "secao" && b.texto === "ESPECIFICAÇÕES DA OBRA"));
  assert.deepStrictEqual(F.pcPendencias(p).codigos, []);
});

teste("incorporação: Residencial Salaro igual ao pacote registrado (unidade 4, vaga, valor por extenso, ata)", () => {
  const areas = [71.73, 71.73, 71.73, 76.49, 71.73, 71.73, 73.38], larg = [3.15, 3.16, 3.14, 3, 3, 3.13, 2.5];
  const campos = { ...completo, pessoa_tipo: "pessoa_juridica", pessoa_nome: "Empresa Exemplo Ltda", pessoa_cpf_cnpj: "11.222.333/0001-44", nome_empreendimento: "Residencial Salaro", tem_patrimonio_afetacao: "sim", tem_permuta: "nao", regime_construcao: "administracao", area_terreno: 579.2,
    area_comum_real: 318.21, area_coberta_terreo: 256.85, area_coberta_superior: 251.67, cub_valor: 2123.23, custo_projeto_arquitetonico: 1500, custo_projeto_estrutural: 1500,
    emolumentos_cartoriais: 2250, vagas_area_comum: 7, vagas_total: 7, destinacao_empreendimento: "residencial", data_assinatura: "09/09/2026", ata_hora: "14h00",
    representante_nacionalidade: "brasileira", representante_cargo: "sócia única e administradora", representante_feminino: "sim", pessoa_registro_junta: "JUCESP sob o NIRE 00.000.000.000" };
  const unidades = {};
  areas.forEach((a, i) => { unidades[`residencia ${i + 1}`] = { unidade_designacao: `Residência ${i + 1}`, unidade_area_coberta_padrao: a, unidade_area_descoberta: 0, unidade_tem_vaga: "sim",
    unidade_vaga_identificacao: `vaga ${i + 1}`, unidade_vaga_largura: larg[i], unidade_vaga_comprimento: 4.5, unidade_composicao: "pavimento térreo com sala", unidade_confrontacoes: "x" }; });
  const m = F.fcMontar({ ficha: { campos, unidades }, sugestoes: { conj: {}, unidades: [] }, modeloId: "incorporacao" });
  const ctx = F.pcContexto(m, "incorporacao");
  const p = F.pcPacote("incorporacao", ctx);
  const mem = p.find((x) => x.id === "memorial_incorporacao").texto;
  [ "4.4 Um coeficiente de proporcionalidade de 0,15040 (conforme coluna 31 do quadro de áreas)",
    "4.4.2 47,86 m² de área de divisão proporcional coberta de padrão diferente ou descoberta, área de uso comum, nela incluída a vaga de garagem de uso desta unidade, identificada no projeto como “vaga 4”, com 3,00 m de largura por 4,50 m de comprimento, correspondente a 13,50 m², conforme coluna 33 do quadro de áreas;",
    "4.5 Uma área total de 124,35 m² de área da unidade, conforme coluna 37 do quadro de áreas",
    "4.6 Vagas de garagem: 1 (uma), de uso exclusivo desta unidade, demarcada na área comum do condomínio, medindo 3,00 m de largura por 4,50 m de comprimento.",
    "o valor total de R$ 1.118.736,57 (um milhão, cento e dezoito mil, setecentos e trinta e seis reais e cinquenta e sete centavos).",
    "11.5 Quantidade total: 7 (sete) vagas, uma para cada unidade autônoma.", "7.8 Área comum do condomínio",
    "neste ato representada por Fulano de Tal, brasileira, sócia única e administradora, inscrita no CPF/MF sob o nº 000.000.000-00, residente e domiciliada em Cidade/SP",
  ].forEach((frase) => assert.ok(mem.includes(frase), frase));
  const un = p.find((x) => x.id === "memorial_descritivo_unidade:3").texto;
  assert.ok(un.startsWith("MEMORIAL DESCRITIVO — RESIDÊNCIA 4"));
  assert.ok(un.includes("Fração ideal: 0,15040 (15,04%)"));
  const ata = p.find((x) => x.id === "ata_comissao_representantes").texto;
  // livro lido como "2 - Registro Geral" e residência com logradouro
  const c2 = F.pcContexto(F.fcMontar({ ficha: { campos: { ...campos, matricula_livro: "2 - Registro Geral", representante_residencia: "Rua Um, 10, Cidade/SP" }, unidades }, sugestoes: { conj: {}, unidades: [] }, modeloId: "incorporacao" }), "incorporacao");
  const p2 = F.pcPacote("incorporacao", c2);
  assert.ok(p2[0].texto.includes("do Livro 2 a INCORPORAÇÃO"));
  assert.ok(p2[0].texto.includes("residente e domiciliada na Rua Um, 10, Cidade/SP"));
  assert.ok(ata.includes("Aos 09 (nove) dias do mês de setembro de 2026, às 14h00"));
  assert.ok(ata.includes("registrada na JUCESP sob o NIRE 00.000.000.000, neste ato representada por sua sócia única e administradora FULANO DE TAL, brasileira"));
  assert.ok(ata.includes("pelo regime de administração previsto no artigo 48 da mesma lei"));
  assert.ok(F.pcBlocos(ata).assinaturas.data.includes("09 de setembro de 2026"));
  assert.ok(F.pcBlocos(p[0].texto).assinaturas.blocos[0].includes("por Fulano de Tal — brasileira, sócia única e administradora"));
  // convenção residencial: como a registrada
  const conv = p.find((x) => x.id === "convencao_condominio").texto;
  assert.ok(conv.includes("com finalidade exclusivamente residencial") && conv.includes("Crianças menores devem estar acompanhadas") && !conv.includes("alvará de funcionamento"));
  // galpões para comércio e armazenagem: destinação ampla, zoneamento e licenças de cada unidade, regras de carga
  const cg = F.pcContexto(F.fcMontar({ ficha: { campos: { ...campos, destinacao_usos: "comercial,armazenagem", conv_carga: "nao" }, unidades }, sugestoes: { conj: {}, unidades: [] }, modeloId: "incorporacao" }), "incorporacao");
  const convG = F.pcPacote("incorporacao", cg).find((x) => x.id === "convencao_condominio").texto;
  ["com finalidade comercial, de prestação de serviços, de armazenagem e de logística", "As unidades autônomas destinam-se ao uso comercial, de prestação de serviços, de armazenagem e de logística",
    "de acordo com a lei de zoneamento e de uso e ocupação do solo do Município", "o alvará de funcionamento e as demais licenças", "Os contratos de venda, locação ou cessão das unidades deverão mencionar",
    "Não é permitida a permanência de veículos de carga", "bem como de seus clientes e visitantes", "somente poderão ser mantidos nas unidades com as licenças"].forEach((f) => assert.ok(convG.includes(f), f));
  assert.ok(!convG.includes("Crianças menores") && !convG.includes("{{"));
  const pI = F.pcPacote("instituicao", F.pcContexto(montar({ ...completo, destinacao_usos: "comercial,armazenagem", md_incendio: "Sistema conforme o projeto aprovado pelo Corpo de Bombeiros" }), "instituicao"));
  const convI = pI.find((x) => x.id === "convencao_instituicao").texto;
  assert.ok(convI.includes("destinação comercial, de prestação de serviços, de armazenagem e de logística") && convI.includes("lei de zoneamento"));
  // instituição de galpões: regras de uso na convenção, mesma destinação no instrumento, incêndio sem repetir
  assert.ok(convI.includes("Art. 9º-A. Do uso das unidades e das áreas comuns") && convI.includes("veículos de carga") && !convI.includes("{{"));
  assert.ok(pI.find((x) => x.id === "instrumento_instituicao").texto.includes("As unidades autônomas destinam-se a uso comercial, de prestação de serviços, de armazenagem e de logística, nelas podendo"));
  const memI = pI.find((x) => x.id === "memorial_descritivo_geral_instituicao").texto;
  // galpão: certificado de conclusão de obra (ocupe-se) no lugar do habite-se
  const pA = F.pcPacote("instituicao", F.pcContexto(montar({ ...completo, construcao_averbada: "nao", destinacao_usos: "comercial,armazenagem", habite_se_numero: "nº 123/2026" }), "instituicao"));
  const req = pA.find((x) => x.id === "requerimento_averbacao_construcao").texto;
  assert.ok(req.includes("recebeu o Certificado de Conclusão de Obra (Ocupe-se) nº 123/2026") && !/habite-se/i.test(req));
  const reqR = F.pcPacote("instituicao", F.pcContexto(montar({ ...completo, construcao_averbada: "nao", destinacao_usos: "residencial", habite_se_numero: "nº 9" }), "instituicao"))[0].texto;
  assert.ok(reqR.includes("recebeu o habite-se nº 9"));
  assert.strictEqual((memI.match(/Corpo de Bombeiros/g) || []).length, 1);
  // requerimento: convenção no Livro 3 sempre; abertura das matrículas só se pedida (padrão: sim)
  const reqI = (x) => F.pcPacote("instituicao", F.pcContexto(montar({ ...completo, ...x }), "instituicao"));
  const rS = reqI({}), rN = reqI({ abrir_matriculas: "nao" });
  const txt = (p, id) => p.find((y) => y.id === id).texto;
  const idReq = rS.find((y) => /^REQUERIMENTO PARA REGISTRO DE INSTITUIÇÃO/.test(y.texto)).id, idIns = rS.find((y) => /^INSTITUIÇÃO E ESPECIFICAÇÃO/.test(y.texto)).id;
  assert.ok(/Livro nº 3 — Registro Auxiliar/.test(txt(rS, idReq)) && /abertura de matrícula/.test(txt(rS, idReq)) && /abertura de matrícula/.test(txt(rS, idIns)));
  assert.ok(/Livro nº 3 — Registro Auxiliar/.test(txt(rN, idReq)) && !/abertura de matrícula/.test(txt(rN, idReq)) && !/abertura de matrícula/.test(txt(rN, idIns)) && /Livro nº 3/.test(txt(rN, idIns)));
  // sem AVCB: não cita Bombeiros; sem nada escolhido, a frase neutra (cada unidade conforme a atividade)
  const semAvcb = (md) => F.pcPacote("instituicao", F.pcContexto(montar({ ...completo, destinacao_usos: "comercial", md_incendio: md }), "instituicao")).find((x) => x.id === "memorial_descritivo_geral_instituicao").texto;
  const mExt = semAvcb("Prevenção e combate a incêndio nas áreas comuns: extintores");
  assert.ok(mExt.includes("áreas comuns: extintores.") && !/Bombeiros/.test(mExt));
  const mNada = semAvcb("");
  assert.ok(mNada.includes("providenciadas pelo respectivo proprietário ou ocupante") && !/Bombeiros/.test(mNada) && !/INCÊNDIO\n\n\./.test(mNada));
});

teste("por extenso: quantidades no feminino e valores em reais", () => {
  assert.strictEqual(F.pcExtenso(7, true), "sete"); assert.strictEqual(F.pcExtenso(2, true), "duas"); assert.strictEqual(F.pcExtenso(21, true), "vinte e uma");
  assert.strictEqual(F.pcExtenso(200, true), "duzentas"); assert.strictEqual(F.pcExtenso(1100), "mil e cem"); assert.strictEqual(F.pcExtenso(2001), "dois mil e um");
  assert.strictEqual(F.pcReaisPorExtenso(307092.69), "R$ 307.092,69 (trezentos e sete mil e noventa e dois reais e sessenta e nove centavos)");
  assert.strictEqual(F.pcReaisPorExtenso(2000000), "R$ 2.000.000,00 (dois milhões de reais)");
  assert.strictEqual(F.pcReaisPorExtenso(1.01), "R$ 1,01 (um real e um centavo)");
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
