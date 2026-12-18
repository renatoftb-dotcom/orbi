// Testes do contrato do orçamento ganho (src/modules/contrato-projeto.jsx)
//   node contrato-projeto.test.mjs
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const ler = (f) => readFileSync(join(raiz, "src", "modules", f), "utf8");
const fatia = (src, de, ate) => { const i = src.indexOf(de), j = src.indexOf(ate, i); if (i < 0 || j < 0) throw new Error("trecho não encontrado: " + de); return src.slice(i, j); };
const ctr = ler("contratos-obra.jsx"), cp = ler("contrato-projeto.jsx"), txt = ler("shared-textos.jsx");
const codigo = txt + "\n"
  + fatia(ctr, "const CTR_UNI", "// ── Máscaras de digitação")
  + fatia(ctr, "const ID_PRESTADOR_ESCRITORIO", "// Grava a fatia de um cliente")
  + fatia(ctr, "const CTR_ORDINAIS", "function numCtr")
  + fatia(cp, "// ── Contrato do projeto: parte pura", "// ── Contrato do projeto: fim da parte pura")
  + fatia(ler("servico-projeto.jsx"), "// ── Módulo do serviço: parte pura", "// ── Módulo do serviço: fim da parte pura")
  + "\nreturn { montarContratoDoProjeto, cpAplicarCondicoes, cpNovaVersao, cpMudancasDaVersao, cpIncluirPropostas, cpServicos, cpEscopo, cpNaoInclusos, cpPrazos, spResumoDoFechamento, spTituloDoServico };";
const C = new Function(codigo)();

const testes = [];
let falhas = 0;
const teste = (nome, fn) => testes.push([nome, fn]);
const texto = (d) => [d.titulo, d.subtitulo, ...d.preambulo, ...d.clausulas.flatMap((c) => [c.titulo, ...c.itens]), ...d.anexo.flatMap((a) => [a.titulo, a.texto])].join("\n");

const escritorio = { nome: "Escritório Exemplo Arquitetura", cnpj: "00.000.000/0001-00", endereco: "Rua do Escritório", numero: "10", bairro: "Centro",
  cidade: "Ourinhos", estado: "SP", cep: "19900-000", responsaveis: [{ id: "r1", nome: "Arquiteta Exemplo", cpf: "000.000.000-11", cau: "A00000-0" }],
  pixChave: "00.000.000/0001-00", banco: "Banco Exemplo", agencia: "0001", conta: "12345-6" };
const cliente = { id: "c1", tipo: "PF", nome: "Cliente Exemplo", cpfCnpj: "111.111.111-11", logradouro: "Rua do Cliente", numero: "20", bairro: "Jardim", cidade: "Ourinhos", estado: "SP", cep: "19900-100" };
const escopoState = [
  { etapaId: 1, titulo: "1. Estudo de Viabilidade", objetivo: "Viabilidade", itens: ["a"], entregaveis: [] },
  { etapaId: 2, titulo: "2. Estudo Preliminar", objetivo: "Conceito", itens: ["Briefing", "Programa"], entregaveis: ["Planta preliminar"], obs: "" },
  { etapaId: 4, titulo: "3. Projeto Executivo", objetivo: "Detalhar", itens: ["Desenhos"], entregaveis: ["Executivo"] },
  { etapaId: 5, titulo: "4. Projetos Complementares de Engenharia", itens: ["Estrutural"], isEng: true },
  { etapaId: "marc", titulo: "Projeto de Marcenaria", itens: ["Móveis"], isMarc: true },
];
const orc = { id: "ORC-0042", clienteId: "c1", status: "ganho", tipo: "Residencial",
  propostas: [{ tipoPgto: "padrao", incluiArq: true, incluiEng: true, incluiMarcenaria: false, resumoEdit: "Construção nova de residência térrea, totalizando 150,00m².",
    escopoState, naoInclEdit: ["Impostos", "Projeto de paisagismo", { label: "Taxas municipais", sub: "e emolumentos" }], prazoEdit: ["Arquitetônico: 30 dias úteis."] }],
  fechamento: { inclArq: true, inclEng: true, inclMarc: false, valorArqFechado: 18000, valorEngFechado: 6000, valorMarcFechado: 0, valorTotalFechado: 24000,
    descontoRs: 1000, incluirImposto: true,
    condicao: { tipo: "parcelado", parcelas: [{ numero: 1, nome: "Entrada", valor: 12000, data: "2026-12-10", recebida: true }, { numero: 2, nome: "Executivo", valor: 12000, data: "2027-02-10" }] } } };

teste("partes, objeto, preço e parcelas saem do cadastro e do fechamento", () => {
  const d = C.montarContratoDoProjeto(orc, { cliente, escritorio, dataAssinatura: "2026-12-04" });
  const t = texto(d);
  assert.ok(d.preambulo[0].startsWith("CONTRATANTE: CLIENTE EXEMPLO, pessoa física, inscrito no CPF sob o nº 111.111.111-11, residente e domiciliado na Rua do Cliente, nº 20"), d.preambulo[0]);
  assert.ok(d.preambulo[1].includes("ESCRITÓRIO EXEMPLO ARQUITETURA, pessoa jurídica de direito privado, inscrita no CNPJ sob o nº 00.000.000/0001-00"));
  assert.ok(d.preambulo[1].includes("ARQUITETA EXEMPLO, inscrito no CPF sob o nº 000.000.000-11, CAU nº A00000-0"));
  assert.ok(t.includes("referentes a: Construção nova de residência térrea, totalizando 150,00m²."));
  assert.ok(t.includes("R$ 24.000,00 (vinte e quatro mil reais)"), t.slice(0, 2000));
  assert.ok(t.includes("desconto de R$ 1.000,00"));
  const preco = d.clausulas.find((c) => /PREÇO/.test(c.titulo));
  assert.deepStrictEqual(preco.tabela.linhas.map((l) => l[2]), ["18.000,00", "6.000,00"]);
  const pg = d.clausulas.find((c) => /PAGAMENTO/.test(c.titulo));
  assert.deepStrictEqual(pg.tabela.linhas.map((l) => [l[1], l[2], l[3]]), [["Entrada", "recebida", "12.000,00"], ["Executivo", "10/02/2027", "12.000,00"]]);
  assert.ok(t.includes("PIX (chave 00.000.000/0001-00) ou transferência para o banco Banco Exemplo, agência 0001, conta 12345-6"));
  assert.ok(t.includes("foro da Comarca de Ourinhos/SP"));
  assert.strictEqual(d.numeroContrato, "CTR-0042");
  assert.strictEqual(d.dataAssinaturaExtenso, "4 de dezembro de 2026");
  assert.deepStrictEqual(d.faltaCliente, []);
  assert.deepStrictEqual(d.faltaEscritorio, []);
  assert.ok(d.clausulas[0].titulo.startsWith("CLÁUSULA PRIMEIRA — DO OBJETO"));
});

teste("parcela em permuta: o contrato diz o que o escritório recebe, o valor e a entrega; PIX e atraso só para o dinheiro", () => {
  const ps = [{ numero: 1, nome: "Permuta", valor: 14000, data: "2026-06-15", permuta: { destino: "obra", descricao: "estrutura do telhado de três casas", obraId: "o1", contaObraId: "k1" } },
    { numero: 2, nome: "Saldo", valor: 10000, data: "2027-01-10" }];
  const d = C.montarContratoDoProjeto({ ...orc, fechamento: { ...orc.fechamento, condicao: { tipo: "parcelado", parcelas: ps } } }, { cliente, escritorio, dataAssinatura: "2026-12-04" });
  const pg = d.clausulas.find((c) => /PAGAMENTO/.test(c.titulo));
  assert.deepStrictEqual(pg.tabela.linhas.map((l) => [l[1], l[2]]), [["Permuta — estrutura do telhado de três casas", "entregue"], ["Saldo", "10/01/2027"]]);
  const t = pg.itens.join("\n");
  assert.ok(/A 1ª parcela será quitada em permuta, mediante a entrega, pelo CONTRATANTE, de estrutura do telhado de três casas/.test(t), t);
  assert.ok(/Os pagamentos em dinheiro serão feitos/.test(t));
  // só permuta: sem PIX nem juros
  const so = C.montarContratoDoProjeto({ ...orc, fechamento: { ...orc.fechamento, condicao: { parcelas: [{ ...ps[0], valor: 24000, permuta: { ...ps[0].permuta, contaObraId: "", criadaNoGanho: false } }] } } }, { cliente, escritorio, dataAssinatura: "2026-12-04" });
  const t2 = so.clausulas.find((c) => /PAGAMENTO/.test(c.titulo)).itens.join("\n");
  assert.ok(/O pagamento será feito em permuta/.test(t2) && /entrega prevista até 15\/06\/2026/.test(t2), t2);
  assert.ok(!/PIX/.test(t2) && !/juros/.test(t2));
});

teste("resumo do serviço: pagamento em permuta aparece como Permuta, fora do a receber em dinheiro", () => {
  const so = { ...orc, fechamento: { ...orc.fechamento, valorTotalFechado: 20000, descontoRs: 0, condicao: { tipo: "antecipado", label: "Antecipado",
    parcelas: [{ numero: 1, nome: "1ª Parcela", valor: 20000, data: "2026-12-18", permuta: { destino: "obra", descricao: "Estruturas de cobertura", obraId: "o1" } }] } } };
  const r = C.spResumoDoFechamento(so, []);
  assert.strictEqual(r.condicao, "Permuta");
  assert.strictEqual(r.permuta, 20000);
  assert.strictEqual(r.parcelas[0].entregue, false);
  const misto = { ...so, fechamento: { ...so.fechamento, condicao: { label: "Parcelado 2x", parcelas: [so.fechamento.condicao.parcelas[0], { numero: 2, nome: "Saldo", valor: 4000, data: "2027-01-10" }] } } };
  assert.strictEqual(C.spResumoDoFechamento(misto, []).condicao, "Parcelado 2x + permuta");
});

teste("escopo do Anexo I: etapas da proposta fechada, sem a viabilidade no padrão e sem a marcenaria que não entrou", () => {
  const e = C.cpEscopo(orc);
  assert.deepStrictEqual(e.map((b) => b.titulo), ["Estudo Preliminar", "Projeto Executivo", "Projetos Complementares de Engenharia"]);
  assert.ok(e[0].texto.includes("Compreende:\n• Briefing\n• Programa") && e[0].texto.includes("Entregáveis:\n• Planta preliminar"));
  // fechado só a arquitetura: engenharia sai do escopo e entra em "não incluídos"
  const soArq = { ...orc, fechamento: { ...orc.fechamento, inclEng: false, valorEngFechado: 0, valorArqFechado: 24000 } };
  assert.ok(!C.cpEscopo(soArq).some((b) => /Engenharia/.test(b.titulo)));
  assert.ok(C.cpNaoInclusos(soArq).some((x) => /engenharia/i.test(x)));
  // com imposto no fechamento, "Impostos" não aparece como não incluso
  assert.ok(!C.cpNaoInclusos(orc).includes("Impostos"));
  assert.ok(C.cpNaoInclusos(orc).includes("Taxas municipais — e emolumentos"));
});

teste("por etapas: só as etapas fechadas; texto do Template tem prioridade", () => {
  const porEtapas = { ...orc, propostas: [{ ...orc.propostas[0], tipoPgto: "etapas" }],
    fechamento: { ...orc.fechamento, etapasFechadas: [{ id: 1, nome: "Estudo de Viabilidade" }, { id: 2, nome: "Estudo Preliminar" }] } };
  assert.deepStrictEqual(C.cpEscopo(porEtapas).map((b) => b.titulo), ["Estudo de Viabilidade", "Estudo Preliminar", "Projetos Complementares de Engenharia"]);
  assert.ok(C.cpServicos(porEtapas)[0].descricao.includes("Estudo de Viabilidade e Estudo Preliminar"));
  const comTpl = { ...orc, template: { textos: { escopo: "1. Levantamento\nMedição do imóvel\n\n────────\n\n2. Projeto\nDesenhos", prazo: "• 20 dias úteis" } } };
  assert.deepStrictEqual(C.cpEscopo(comTpl), [{ titulo: "Levantamento", texto: "Medição do imóvel" }, { titulo: "Projeto", texto: "Desenhos" }]);
  assert.deepStrictEqual(C.cpPrazos(comTpl), ["20 dias úteis"]);
});

teste("procurador do escritório representa e assina pela contratada", () => {
  const d = C.montarContratoDoProjeto(orc, { cliente, escritorio: { ...escritorio, procuradores: [{ id: "x", nome: " ", cpf: "" }, { id: "p1", nome: "Procurador Exemplo", cpf: "222.222.222-22" }, { id: "p2", nome: "Outro", cpf: "3" }] } });
  // cadastro antigo (campos soltos) continua valendo
  const antigo = C.montarContratoDoProjeto(orc, { cliente, escritorio: { ...escritorio, procuradorNome: "Procurador Exemplo", procuradorCpf: "222.222.222-22" } });
  assert.strictEqual(antigo.preambulo[1], C.montarContratoDoProjeto(orc, { cliente, escritorio: { ...escritorio, procuradores: [{ nome: "Procurador Exemplo", cpf: "222.222.222-22" }] } }).preambulo[1]);
  assert.ok(d.preambulo[1].includes("neste ato representada por seu procurador, PROCURADOR EXEMPLO, inscrito no CPF sob o nº 222.222.222-22."), d.preambulo[1]);
  assert.ok(!d.preambulo[1].includes("CAU"));
  assert.deepStrictEqual([d.assinaturas[1].representante, d.assinaturas[1].cpf], ["Procurador Exemplo (procurador)", "222.222.222-22"]);
});

teste("quem assina pelo escritório: representante legal ou procurador escolhido", () => {
  const esc2 = { ...escritorio, procuradores: [{ id: "p1", nome: "Procurador Um", cpf: "1" }, { id: "p2", nome: "Procurador Dois", cpf: "2" }] };
  const padrao = C.montarContratoDoProjeto(orc, { cliente, escritorio: esc2 });
  assert.strictEqual(padrao.assinanteId, "proc:p1", "padrão: o primeiro procurador");
  const rep = C.montarContratoDoProjeto(orc, { cliente, escritorio: esc2, assinante: "resp:r1" });
  assert.ok(rep.preambulo[1].includes("neste ato representada por ARQUITETA EXEMPLO, inscrito no CPF sob o nº 000.000.000-11, CAU nº A00000-0"), rep.preambulo[1]);
  assert.strictEqual(rep.assinaturas[1].representante, "Arquiteta Exemplo");
  const dois = C.montarContratoDoProjeto(orc, { cliente, escritorio: esc2, assinante: "proc:p2" });
  assert.strictEqual(dois.assinaturas[1].representante, "Procurador Dois (procurador)");
  // escolhido que saiu do cadastro: volta ao padrão
  assert.strictEqual(C.montarContratoDoProjeto(orc, { cliente, escritorio: esc2, assinante: "proc:xx" }).assinanteId, "proc:p1");
  // sem procurador, assina o representante legal
  assert.strictEqual(C.montarContratoDoProjeto(orc, { cliente, escritorio }).assinanteId, "resp:r1");
});

teste("testemunhas: com (padrão) ou sem", () => {
  assert.strictEqual(C.montarContratoDoProjeto(orc, { cliente, escritorio }).testemunhas, true);
  assert.strictEqual(C.montarContratoDoProjeto(orc, { cliente, escritorio, testemunhas: false }).testemunhas, false);
});

teste("módulo do serviço: resumo do fechamento", () => {
  const r = C.spResumoDoFechamento(orc);
  assert.strictEqual(r.total, 24000);
  assert.deepStrictEqual(r.servicos.map((x) => x.valor), [18000, 6000]);
  assert.deepStrictEqual(r.parcelas.map((p) => [p.n, p.nome, p.recebida]), [[1, "Entrada", true], [2, "Executivo", false]]);
  assert.strictEqual(r.recebido, 12000);
  assert.strictEqual(r.desconto, 1000);
  assert.strictEqual(r.condicao, "Parcelado 2x");
  assert.deepStrictEqual(r.escopo, ["Estudo Preliminar", "Projeto Executivo", "Projetos Complementares de Engenharia"]);
  assert.strictEqual(C.spTituloDoServico({ tipo: "Galpão", subtipo: "Existente" }), "Galpão — Existente");
});

teste("cadastro incompleto: lista o que falta e deixa linha em branco", () => {
  const d = C.montarContratoDoProjeto(orc, { cliente: { tipo: "PJ", nome: "Empresa X" }, escritorio: { nome: "Escritório" } });
  assert.deepStrictEqual(d.faltaCliente, ["CNPJ", "endereço", "representante legal"]);
  assert.ok(d.faltaEscritorio.includes("CNPJ"));
  assert.ok(texto(d).includes("foro da Comarca de ______________________"));
  assert.strictEqual(d.dataAssinaturaExtenso, "");
});

teste("condições do escritório: substitui item, acrescenta e cria cláusula antes do foro", () => {
  const cl = [{ nome: "DA RESCISÃO", itens: ["Aviso de 15 (quinze) dias.", "Outro item."] }, { nome: "DO FORO", itens: ["Foro."] }];
  const r = C.cpAplicarCondicoes(cl, [
    { clausula: "DA RESCISÃO", substitui: "aviso de 15 (quinze) dias.", texto: "Aviso de 30 (trinta) dias." },
    { clausula: "DA RESCISÃO", substitui: "", texto: "Item novo." },
    { clausula: "", titulo: "do reajuste", texto: "Reajuste pelo IPCA." },
    { clausula: "", titulo: "", texto: "   " },
  ]);
  assert.deepStrictEqual(r.map((x) => x.nome), ["DA RESCISÃO", "DO REAJUSTE", "DO FORO"]);
  assert.deepStrictEqual(r[0].itens, ["Aviso de 30 (trinta) dias.", "Outro item.", "Item novo."]);
  assert.deepStrictEqual(cl[0].itens, ["Aviso de 15 (quinze) dias.", "Outro item."]); // não mexe no original
});

teste("alteração do cliente: tirar item, trocar condição já incluída, versão guardada e o que mudou", () => {
  const cl = [{ nome: "DA RESCISÃO", itens: ["Aviso de 15 (quinze) dias.", "Multa de 10%."] }, { nome: "DO REAJUSTE", itens: ["Só IPCA."] }, { nome: "DO FORO", itens: ["Foro."] }];
  // tirar item da base; cláusula que fica vazia some
  const r = C.cpAplicarCondicoes(cl, [{ clausula: "DA RESCISÃO", substitui: "Multa de 10%.", texto: "", remover: true }, { clausula: "DO REAJUSTE", substitui: "só ipca.", remover: true }]);
  assert.deepStrictEqual(r.map((x) => x.nome), ["DA RESCISÃO", "DO FORO"]);
  assert.deepStrictEqual(r[0].itens, ["Aviso de 15 (quinze) dias."]);
  // condições v1 → pedido do cliente muda uma delas e tira outra
  const v1 = [{ id: "a", clausula: "DA RESCISÃO", texto: "Aviso de 30 (trinta) dias.", substitui: "Aviso de 15 (quinze) dias." }, { id: "b", clausula: "", titulo: "DO SIGILO", texto: "Sigilo." }];
  const inc = C.cpIncluirPropostas(v1, [
    { clausula: "DA RESCISÃO", substitui: "Aviso de 30 (trinta) dias.", texto: "Aviso de 45 (quarenta e cinco) dias." },
    { clausula: "DO SIGILO", substitui: "Sigilo.", texto: "", remover: true },
    { clausula: "DO FORO", substitui: "Foro.", texto: "", remover: true },
    { clausula: "", titulo: "DO REAJUSTE", texto: "IPCA anual." }], "x");
  assert.strictEqual(inc.n, 4);
  assert.deepStrictEqual(inc.condicoes.map((c) => [c.id, c.texto, !!c.remover]), [["a", "Aviso de 45 (quarenta e cinco) dias.", false], ["x2", "", true], ["x3", "IPCA anual.", false]]);
  // versão: a anterior fica com o documento como foi
  const ct = C.cpNovaVersao({ numero: "CTR-1", condicoes: v1, geradoEm: "2026-12-05T10:00:00Z", data: "2026-12-05" }, { titulo: "DOC", faltaCliente: ["x"] }, "cliente pediu 45 dias", "2026-12-08T09:00:00Z");
  assert.strictEqual(ct.versao, 2); assert.strictEqual(ct.pendenteGerar, true); assert.strictEqual(ct.motivo, "cliente pediu 45 dias");
  assert.deepStrictEqual(ct.versoes.map((v) => [v.versao, v.documento.titulo, v.condicoes.length, v.substituidaEm]), [[1, "DOC", 2, "2026-12-08T09:00:00Z"]]);
  assert.ok(!("faltaCliente" in ct.versoes[0].documento));
  const ct3 = C.cpNovaVersao(ct, { titulo: "DOC2" }, "outra");
  assert.deepStrictEqual(ct3.versoes.map((v) => v.versao), [1, 2]);
  const m = C.cpMudancasDaVersao(inc.condicoes, v1);
  assert.deepStrictEqual(m.marca, { a: "alterada", x2: "nova", x3: "nova" });
  assert.deepStrictEqual(m.retiradas.map((c) => c.id), ["b"]);
});

teste("gestão de obra: o modelo de gerenciamento recebe as condições do escritório", () => {
  const G = new Function(txt + "\n" + fatia(ctr, "const CONTRATO_MODELOS", "// UI — documento e gerador")
    + fatia(cp, "// ── Contrato do projeto: parte pura", "// ── Contrato do projeto: fim da parte pura")
    + "\nreturn { montarContrato, contratoVazio, prestadorDoEscritorio, ID_PRESTADOR_ESCRITORIO };")();
  const ct = { ...G.contratoVazio("gerenciamentoObra", "c1", "o1", "gestaoObra"), prestadorId: G.ID_PRESTADOR_ESCRITORIO, referenciaObra: "Reforma residencial", valor: 30000, parcelas: 10, diaVencimento: 5 };
  const obra = { id: "o1", nome: "Reforma residencial", enderecoProprio: false };
  const prest = G.prestadorDoEscritorio(escritorio);
  const semCond = G.montarContrato(ct, { cliente, obra, prestador: prest });
  const nomes = semCond.clausulas.map((c) => c.nome);
  assert.ok(nomes[0] === "OBJETO DO CONTRATO" && /FORO/.test(nomes[nomes.length - 1]), nomes.join(" | "));
  const tx = (d) => d.clausulas.flatMap((c) => [c.titulo, ...c.itens]).join("\n");
  assert.ok(/R\$ 30\.000,00/.test(tx(semCond)) && /Rua do Cliente/.test(tx(semCond)));
  const itemRes = semCond.clausulas.find((c) => c.nome === "RESCISÃO").itens[1].replace(/^\d+\.\d+\.?\s+/, "");
  const com = G.montarContrato(ct, { cliente, obra, prestador: prest, condicoes: [
    { id: "a", clausula: "GESTÃO DA OBRA", texto: "A CONTRATADA fará visitas semanais à obra." },
    { id: "b", clausula: "", titulo: "DA CONFIDENCIALIDADE", texto: "As partes manterão sigilo sobre os valores deste contrato." },
    { id: "c", clausula: "RESCISÃO", substitui: itemRes, texto: "POR INTERRUPÇÃO DA OBRA: interrompida por mais de 60 (sessenta) dias, rescinde-se o contrato." },
  ] });
  const n2 = com.clausulas.map((c) => c.nome);
  assert.ok(n2[n2.length - 1].includes("FORO") && n2[n2.length - 2] === "DA CONFIDENCIALIDADE", n2.join(" | "));
  assert.ok(/visitas semanais/.test(tx(com)) && /60 \(sessenta\) dias/.test(tx(com)) && !/por mais de 90/.test(tx(com)));
  // 1ª parcela no PIX na assinatura, as demais por boleto todo dia 05
  const pix = G.montarContrato({ ...ct, meioPrimeiraParcela: "pix", primeiraNaAssinatura: true, pixRecebedor: { chave: "36.122.417/0001-74", tipo: "CNPJ" }, dataAssinatura: "2026-12-07" }, { cliente, obra, prestador: prest });
  const tp = tx(pix);
  assert.ok(/vencendo a primeira na assinatura deste contrato e as demais todo dia 05 dos meses subsequentes/.test(tp), tp.slice(tp.indexOf("VALORES"), tp.indexOf("VALORES") + 600));
  assert.ok(/A primeira parcela será paga por PIX \(chave 36\.122\.417\/0001-74\) na assinatura deste contrato, e as demais por boleto bancário/.test(tp));
  // data do 1º pagamento escolhida e demais a cada 30 dias
  const d30 = tx(G.montarContrato({ ...ct, meioPrimeiraParcela: "pix", primeiraParcelaEm: "2026-12-10", demaisVencem: "30dias", pixRecebedor: { chave: "36.122.417/0001-74", tipo: "CNPJ" }, dataAssinatura: "2026-12-07" }, { cliente, obra, prestador: prest }));
  assert.ok(/vencendo a primeira em 10\/12\/2026 e as demais a cada 30 \(trinta\) dias/.test(d30) && /paga por PIX \(chave 36\.122\.417\/0001-74\), e as demais por boleto/.test(d30), d30.slice(d30.indexOf("VALORES"), d30.indexOf("VALORES") + 600));
  const d05 = tx(G.montarContrato({ ...ct, meioPrimeiraParcela: "pix", primeiraParcelaEm: "2026-12-10", dataAssinatura: "2026-12-07" }, { cliente, obra, prestador: prest }));
  assert.ok(/vencendo a primeira em 10\/12\/2026 e as demais todo dia 05 dos meses subsequentes/.test(d05));
  // a numeração segue o modelo (simples): "N NOME"
  assert.ok(/^\d+ DA CONFIDENCIALIDADE$/.test(com.clausulas[n2.length - 2].titulo));
});

for (const [nome, fn] of testes) {
  try { await fn(); console.log("  ok   " + nome); }
  catch (e) { falhas++; console.log("  FALHOU " + nome + "\n         " + e.message); }
}
console.log(`\n${testes.length - falhas}/${testes.length} passaram`);
process.exit(falhas ? 1 : 0);
