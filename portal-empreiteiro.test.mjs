// Testes do portal do empreiteiro — node puro, sem framework.
//   node portal-empreiteiro.test.mjs
// O módulo é cortado no marcador da UI: só as regras.
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const arquivo = readFileSync(join(raiz, "src", "modules", "portal-empreiteiro.jsx"), "utf8");
const corte = arquivo.indexOf("// UI — daqui para baixo");
if (corte < 0) throw new Error("Marcador de início da UI não encontrado em portal-empreiteiro.jsx");
const M = new Function("_API_URL", arquivo.slice(0, corte) + `
  return { peNum, peNumeroDigitado, peIdDaEtapa, peEtapasDoOrcamento, peDadosDaObra, peTituloPadrao, pePublicacaoInicial,
           peEtapasAtualizadas, pePublicar, peTotais, peOrcamentosEnviados, peComparativo, peEhEmpreiteiro, peTelefoneWhats,
           peEscolhasPadrao, peGruposDaEscolha, peCotacoesDoFechamento, peSomaDias,
           peEtapaAvulsa, peOficio, peEtapasSugeridas, peContaDoPrestador, pePublicacaoParaPrestador, peOrdemPrestadores, peLinkDoPortal, peDiasParaOPrazo, peMensagemLembrete, peSituacaoParcela, peLinkDoConvite, PE_CATEGORIAS_CONVITE, peMemorialDaObra, peBlocosDosDados, peDadosComComodo, peDadosComEscolha, peDadosRefeitos };`)("");

const testes = [];
const teste = (nome, fn) => testes.push([nome, fn]);

const ORC = { itens: [
  { ordem: 0, tipo: "Prestadores de serviços", etapa: "Prestadores de serviços", item: "Empreiteiro - Casa", unidade: "m2", qtd: 142, total: 63900 },
  { ordem: 2, tipo: "Bruto", etapa: "Fundação", item: "Concreto", unidade: "m3", qtd: 6, total: 3000 },
  { ordem: 2, tipo: "Bruto", etapa: "Fundação", item: "Concreto", unidade: "m3", qtd: 3.8, total: 1900 },
  { ordem: 2, tipo: "Bruto", etapa: "Fundação", item: "Aço CA-50", unidade: "kg", qtd: 410, total: 4900 },
  { ordem: 25, tipo: "Acabamento", etapa: "Pisos e revestimentos", item: "Piso", unidade: "m2", qtd: 128, total: 9000 },
  { ordem: 14, tipo: "Bruto", etapa: "Muro Divisa", item: "Bloco", unidade: "Unidades", qtd: 600, total: 2400 },
  { ordem: 27, tipo: "Bruto", etapa: "Locação Equipamentos", item: "Betoneira", unidade: "Meses", qtd: 8, total: 1600 },
  { ordem: 5, tipo: "Bruto", etapa: "Supra estrutura e paredes", item: "Bloco", unidade: "Unidades", qtd: 0, total: 0 },
] };

teste("Etapas saem do Orçamento: sem prestadores, juntando o mesmo item, com o material do VICKE", () => {
  const e = M.peEtapasDoOrcamento(ORC);
  assert.deepStrictEqual(e.map((x) => x.nome), ["Fundação", "Locação Equipamentos", "Pisos e revestimentos", "Muro Divisa"]);
  const fund = e[0];
  assert.strictEqual(fund.id, "fundacao");
  assert.strictEqual(fund.grupo, "Bruto");
  assert.deepStrictEqual(fund.itens, [{ nome: "Concreto", unidade: "m3", qtd: 9.8 }, { nome: "Aço CA-50", unidade: "kg", qtd: 410 }]);
  assert.strictEqual(fund.materialVicke, 9800);
  assert.strictEqual(e.find((x) => x.nome === "Muro Divisa").grupo, "Área externa");
  assert.strictEqual(e.find((x) => x.nome === "Pisos e revestimentos").grupo, "Acabamento");
  assert.strictEqual(e.find((x) => x.nome === "Locação Equipamentos").incluir, false, "locação vem desmarcada");
  assert.ok(!e.some((x) => x.nome === "Supra estrutura e paredes"), "etapa só com quantidade zero não entra");
  assert.deepStrictEqual(M.peEtapasDoOrcamento(null), []);
});

teste("Atualizar pelo Orçamento mantém o que o escritório desmarcou", () => {
  const pub = { etapas: M.peEtapasDoOrcamento(ORC).map((x) => (x.id === "fundacao" ? { ...x, incluir: false } : x)) };
  const n = M.peEtapasAtualizadas(pub, ORC);
  assert.strictEqual(n.find((x) => x.id === "fundacao").incluir, false);
  assert.strictEqual(n.find((x) => x.id === "muro-divisa").incluir, true);
});

teste("Dados da obra em tabela, sem endereço nem proprietário", () => {
  const obra = { nome: "Casa do Fulano", endereco: "Rua X", projeto: {
    tipologia: "Térrea", padrao: "Médio", arquitetura: { areaConstruida: 142 }, externa: { pavimentacao: 36, muroDivisa: { comprimento: 26.7, altura: 1.8 } },
    ambientes: { dormitorio: 2, suite: 1, wc: 1, wcSuite: 1 } } };
  const d = M.peDadosDaObra(obra);
  const v = Object.fromEntries(d);
  assert.strictEqual(v["Tipo"], "Construção nova · casa térrea");
  assert.strictEqual(v["Área construída"], "142 m²");
  assert.strictEqual(v["Pavimentos"], "1");
  assert.strictEqual(v["Cômodos"], "3 dormitórios (1 suíte) · 2 banheiros");
  assert.strictEqual(v["Pavimentação externa"], "36 m²");
  assert.strictEqual(v["Muro de divisa"], "26,7 m × 1,8 m · 48,06 m²");
  assert.ok(!JSON.stringify(d).includes("Fulano") && !JSON.stringify(d).includes("Rua X"));
  assert.strictEqual(M.peTituloPadrao(obra), "Construção nova · casa térrea · 142 m²");
  const pub = M.pePublicacaoInicial({ ...obra, orcamento: ORC });
  assert.strictEqual(pub.titulo, "Construção nova · casa térrea · 142 m²");
  assert.strictEqual(pub.publicadoEm, "");
  assert.strictEqual(pub.etapas.length, 4);
  // já publicada: volta o que foi publicado
  const ja = M.pePublicar({ ...pub, titulo: "Obra 014" }, "2026-12-09T10:00:00Z", "Renato");
  assert.strictEqual(M.pePublicacaoInicial({ ...obra, portalEmpreiteiro: ja }).titulo, "Obra 014");
  assert.strictEqual(ja.publicadoPor, "Renato");
});

teste("Reforma no portal: Dados da obra com as áreas e o memorial em Demolição e Construção nova", () => {
  const memorialReforma = { demolicao: [{ servico: "Demolição de parede de alvenaria (15 cm)", memorial: "Demolir…", qtd: 50.32, un: "m²" }],
    construcao: [{ servico: "Alvenaria de vedação (15 cm)", memorial: "Bloco cerâmico…", qtd: 129.7, un: "m²" }, { servico: "Zero", qtd: 0, un: "m²" }],
    resumo: { areaExistente: 198, areaNova: 60, areaDemolida: 12 } };
  const obra = { projeto: { tipoObra: "reforma", padrao: "Médio", arquitetura: { areaConstruida: 60 }, existente: { alvenaria: { remover: 50.32 } }, memorialReforma } };
  const v = Object.fromEntries(M.peDadosDaObra(obra));
  assert.strictEqual(v["Tipo"], "Reforma");
  assert.deepStrictEqual([v["Área construída existente (que fica)"], v["Área nova (ampliação)"], v["Área coberta demolida"]], ["198 m²", "60 m²", "12 m²"]);
  assert.ok(!("Paredes de alvenaria" in v), "o que se faz vai para o memorial");
  const pub = M.pePublicacaoInicial(obra);
  assert.strictEqual(pub.memorial.demolicao[0].qtd, 50.32);
  assert.deepStrictEqual(pub.memorial.construcao.map((l) => l.servico), ["Alvenaria de vedação (15 cm)"]); // linha zerada sai
  const ob = M.pePublicacaoParaPrestador(pub, null);
  assert.strictEqual(ob.memorial.construcao.length, 1);
  // obra nova não tem memorial de reforma
  assert.strictEqual(M.peMemorialDaObra({ projeto: { tipologia: "Térrea" } }), null);
});

teste("Ficha da reforma: só os cômodos em que se mexe, rodapé junto do piso, escolhas do escritório", () => {
  const comodos = [
    { nome: "Banheiro", area: 4.2, pisoM2: 4.2, rodapeM: 7.4, servicos: ["piso novo (Porcelanato)"], reforma: true },
    { nome: "Gourmet", area: 18, pisoM2: 18, rodapeM: 12, servicos: ["piso novo", "parede nova"], reforma: true },
    { nome: "Dormitório", area: 12, pisoM2: 0, rodapeM: 13, servicos: [], reforma: false }];
  const obra = { projeto: { tipoObra: "reforma", padrao: "Médio", ambientes: { dormitorio: 1, wc: 1 }, portoes: [{ qtd: 1, largura: 3, altura: 2.5, tipo: "BASCULANTE" }],
    externa: { muroDivisa: { comprimento: 29, altura: 2 } }, memorialReforma: { demolicao: [], construcao: [], resumo: { areaExistente: 198 }, casa: { pavimentos: 1, peDireito: 2.8 }, comodos } } };
  const d = M.peDadosDaObra(obra), b = M.peBlocosDosDados(d), v = Object.fromEntries(d);
  assert.deepStrictEqual(b.comodos, [["Banheiro", "4,2 m² · piso novo (Porcelanato)"], ["Gourmet", "18 m² · piso novo · parede nova"]]);
  assert.strictEqual(v["Piso novo"], "22,2 m² · mais 19,4 m de rodapé");
  assert.deepStrictEqual([v["Pavimentos"], v["Pé-direito"]], ["1", "2,80 m"]);
  for (const r of ["Cômodos", "Rodapé", "Piso interno", "Portões", "Muro de divisa"]) assert.ok(!(r in v), r);
  // marcar o dormitório (só pintura): entra na ordem do desenho, o piso não muda; desmarcar o gourmet tira o piso dele
  let e = M.peDadosComComodo(d, comodos, "Dormitório", true, "");
  assert.deepStrictEqual(M.peBlocosDosDados(e).comodos.map((l) => l[0]), ["Banheiro", "Gourmet", "Dormitório"]);
  e = M.peDadosComComodo(e, comodos, "Gourmet", false, "");
  assert.strictEqual(Object.fromEntries(e)["Piso novo"], "4,2 m² · mais 7,4 m de rodapé");
  // escolhas: entram no bloco delas; em branco saem; "Refazer" mantém as escolhas e o cômodo marcado à mão
  e = M.peDadosComEscolha(M.peDadosComEscolha(e, "Imóvel durante a obra", "Ocupado"), "Pintura", "A casa toda");
  assert.deepStrictEqual(M.peBlocosDosDados(e).cond, [["Imóvel durante a obra", "Ocupado"]]);
  const f = M.peBlocosDosDados(M.peDadosRefeitos(e, obra));
  assert.deepStrictEqual(f.comodos.map((l) => l[0]), ["Banheiro", "Gourmet", "Dormitório"]);
  assert.deepStrictEqual([f.acab.map((l) => l[0]), f.cond.length], [["Piso novo", "Pintura"], 1]);
  assert.ok(!M.peDadosComEscolha(e, "Pintura", "").some((l) => l[0] === "Pintura"));
  // cabe no que o servidor aceita: 40 linhas, rótulo de 60 e valor de 160
  const longo = Object.fromEntries(M.peDadosDaObra({ projeto: { ...obra.projeto, memorialReforma: { ...obra.projeto.memorialReforma, comodos: [{ nome: "x".repeat(90), area: 1, servicos: ["y".repeat(300)], reforma: true }] } } }));
  assert.ok(Object.entries(longo).every(([a, c]) => a.length <= 60 && c.length <= 160));
});

teste("Número em português: milhar com ponto, decimal com vírgula", () => {
  assert.strictEqual(M.peNumeroDigitado("1.250,50"), 1250.5);
  assert.strictEqual(M.peNumeroDigitado("1.150"), 1150);
  assert.strictEqual(M.peNumeroDigitado("62,5"), 62.5);
  assert.strictEqual(M.peNumeroDigitado(""), null);
  assert.strictEqual(M.peNumeroDigitado(null), null);
  assert.strictEqual(M.peNumeroDigitado(800), 800);
});

const ETAPAS = M.peEtapasDoOrcamento(ORC);
teste("Totais do orçamento: só as etapas publicadas; Não faço e sem resposta contados à parte", () => {
  const t = M.peTotais({ etapas: { fundacao: { mo: "4.000", mm: "15.000" }, "pisos-e-revestimentos": { naoFaco: true }, "muro-divisa": { mo: "1200" },
    "locacao-equipamentos": { mo: 999 } } }, ETAPAS);
  assert.strictEqual(t.mo, 5200);
  assert.strictEqual(t.mm, 15000);
  assert.strictEqual(t.comPreco, 2);
  assert.strictEqual(t.naoFaz, 1);
  assert.strictEqual(t.semResposta, 0);
});

teste("Comparativo: MO + material do VICKE contra empreitada com material; só orçamentos enviados", () => {
  const pub = { etapas: ETAPAS };
  const orcs = {
    a: { fornecedorId: "a", status: "enviado", enviadoEm: "2026-12-02", etapas: { fundacao: { mo: 4000, mm: 15000 }, "muro-divisa": { mo: 1000, mm: 3000 } } },
    b: { fornecedorId: "b", status: "enviado", enviadoEm: "2026-12-01", etapas: { fundacao: { mo: 5000, mm: 13000 }, "muro-divisa": { naoFaco: true } } },
    c: { fornecedorId: "c", status: "rascunho", etapas: { fundacao: { mo: 1 } } },
  };
  const c = M.peComparativo(pub, orcs);
  assert.deepStrictEqual(c.enviados.map((o) => o.fornecedorId), ["b", "a"], "rascunho fica de fora; ordem de envio");
  const fund = c.linhas.find((l) => l.etapa.id === "fundacao");
  // a: 4000 + 9800 = 13800; b: 13000 com material → b com material
  assert.deepStrictEqual(fund.melhor, { fornecedorId: "b", modalidade: "mm", valor: 13000 });
  const muro = c.linhas.find((l) => l.etapa.id === "muro-divisa");
  // a: 1000 + 2400 = 3400 contra 3000 com material
  assert.deepStrictEqual(muro.melhor, { fornecedorId: "a", modalidade: "mm", valor: 3000 });
  assert.strictEqual(muro.celulas.find((x) => x.fornecedorId === "b").naoFaco, true);
  const pisos = c.linhas.find((l) => l.etapa.id === "pisos-e-revestimentos");
  assert.strictEqual(pisos.melhor, null);
  assert.ok(!c.linhas.some((l) => l.etapa.id === "locacao-equipamentos"), "etapa desmarcada não entra");
  assert.strictEqual(c.totalMelhor, 16000);
  assert.strictEqual(c.materialTotal, 21200);
  assert.deepStrictEqual(c.totais.find((t) => t.fornecedorId === "a").mo, 5000);
});

teste("Fechar: escolha padrão é a mais barata; grupos por empreiteiro e modalidade viram cotações", () => {
  const pub = { etapas: ETAPAS };
  const orcs = {
    a: { fornecedorId: "a", status: "enviado", enviadoEm: "2026-12-02T10:00:00Z", validadeDias: 30, prazoDias: 120, condicaoPagamento: "Medição quinzenal",
      anexo: { url: "https://x/a.pdf", nome: "orc-a" }, etapas: { fundacao: { mo: 4000, mm: 15000 }, "muro-divisa": { mo: 1000, mm: 3000 }, "pisos-e-revestimentos": { mo: 2000 } } },
    b: { fornecedorId: "b", status: "enviado", enviadoEm: "2026-12-01T10:00:00Z", etapas: { fundacao: { mo: 5000, mm: 13000 }, "muro-divisa": { naoFaco: true }, "pisos-e-revestimentos": { mo: 2500 } } },
  };
  const cmp = M.peComparativo(pub, orcs);
  const esc = M.peEscolhasPadrao(cmp);
  assert.deepStrictEqual(esc.fundacao, { fornecedorId: "b", modalidade: "mm" });
  assert.deepStrictEqual(esc["muro-divisa"], { fornecedorId: "a", modalidade: "mm" });
  assert.deepStrictEqual(esc["pisos-e-revestimentos"], { fornecedorId: "a", modalidade: "mo" });
  // o escritório troca a fundação para a mão de obra do A
  const grupos = M.peGruposDaEscolha({ ...esc, fundacao: { fornecedorId: "a", modalidade: "mo" } }, pub, orcs);
  assert.deepStrictEqual(grupos.map((g) => [g.fornecedorId, g.modalidade, g.etapas.map((e) => e.id), g.total]),
    [["a", "mo", ["fundacao", "pisos-e-revestimentos"], 6000], ["a", "mm", ["muro-divisa"], 3000]]);
  const cots = M.peCotacoesDoFechamento(grupos, orcs, { obraId: "ob1", quem: "Renato", agora: "2026-12-09T12:00:00Z", nomeDe: (id) => "Emp " + id });
  assert.strictEqual(cots.length, 2);
  const mo = cots[0];
  assert.strictEqual(mo.titulo, "Mão de obra — Fundação, Pisos e revestimentos");
  assert.strictEqual(mo.contaId, "empreiteiro");
  assert.strictEqual(M.peCotacoesDoFechamento(grupos, orcs, { contaDe: (id) => (id === "a" ? "pintor" : "") })[0].contaId, "pintor");
  assert.strictEqual(mo.destino, "contrato");
  assert.strictEqual(mo.obraId, "ob1");
  // os dois orçaram as duas etapas em mão de obra: duas propostas, a do A escolhida
  assert.deepStrictEqual(mo.propostas.map((p) => [p.fornecedorId, p.valor]), [["b", 7500], ["a", 6000]]);
  assert.strictEqual(mo.escolhidaId, mo.propostas.find((p) => p.fornecedorId === "a").id);
  const pa = mo.propostas.find((p) => p.fornecedorId === "a");
  assert.strictEqual(pa.validade, "2027-01-01");
  assert.strictEqual(pa.prazoDias, "120");
  assert.strictEqual(pa.favorecido, "Emp a");
  assert.ok(pa.observacao.includes("Fundação: R$ 4.000,00"));
  assert.deepStrictEqual(pa.anexo, { url: "https://x/a.pdf", nome: "orc-a" });
  assert.ok(mo.escopo.includes("o material é comprado pela obra"));
  // muro com material: só o A orçou (o B não faz) — uma proposta
  assert.deepStrictEqual(cots[1].propostas.map((p) => p.fornecedorId), ["a"]);
  assert.strictEqual(cots[1].titulo, "Empreitada com material — Muro Divisa");
  // etapa deixada para depois não entra
  assert.strictEqual(M.peGruposDaEscolha({ fundacao: null }, pub, orcs).length, 0);
  assert.strictEqual(M.peSomaDias("2026-12-02T10:00:00Z", ""), "");
});

teste("Prestadores: cada ofício recebe as etapas dele e a conta certa", () => {
  const et = [
    { id: "fundacao", nome: "Fundação", incluir: true }, { id: "pintura", nome: "Pintura", incluir: true },
    { id: "eletrica", nome: "Elétrica e iluminação", incluir: true }, { id: "hidraulica", nome: "Hidráulica (água fria e quente)", incluir: true },
    { id: "esgoto", nome: "Esgoto e pluvial", incluir: true }, { id: "forros", nome: "Forros", incluir: true },
    { id: "cob", nome: "Cobertura", incluir: true }, { id: "locacao", nome: "Locação Equipamentos", incluir: false },
    { id: "av-1", nome: "Portão de garagem", incluir: true, avulsa: true },
  ];
  assert.deepStrictEqual(M.peEtapasSugeridas({ categoria: "Pintor" }, et), ["pintura"]);
  assert.deepStrictEqual(M.peEtapasSugeridas({ categoria: "Eletricista" }, et), ["eletrica"]);
  assert.deepStrictEqual(M.peEtapasSugeridas({ categoria: "Encanador" }, et), ["hidraulica", "esgoto"]);
  assert.deepStrictEqual(M.peEtapasSugeridas({ categoria: "Gesseiro" }, et), ["forros"]);
  assert.deepStrictEqual(M.peEtapasSugeridas({ categoria: "Carpinteiro" }, et), ["cob"]);
  assert.deepStrictEqual(M.peEtapasSugeridas({ categoria: "Serralheiro" }, et), ["av-1"]);
  // empreiteiro (sem ofício): todas as publicadas, menos as desmarcadas
  assert.deepStrictEqual(M.peEtapasSugeridas({ categoria: "Empreiteiro" }, et), ["fundacao", "pintura", "eletrica", "hidraulica", "esgoto", "forros", "cob", "av-1"]);
  assert.strictEqual(M.peContaDoPrestador({ categoria: "Pintor" }), "pintor");
  assert.strictEqual(M.peContaDoPrestador({ categoria: "Esquadria de Alumínio" }), "serralheiro");
  assert.strictEqual(M.peContaDoPrestador({ categoria: "Empreiteiro" }), "empreiteiro");
  assert.strictEqual(M.peContaDoPrestador(null), "empreiteiro");
  const lista = [{ nome: "Loja X", categoria: "Loja / Comércio" }, { nome: "Pintor Y", categoria: "Pintor" }, { nome: "Emp Z", categoria: "Empreiteiro" }].sort(M.peOrdemPrestadores);
  assert.deepStrictEqual(lista.map((x) => x.nome), ["Emp Z", "Pintor Y", "Loja X"]);
});

teste("O que o prestador vê: só as etapas dele, sem o material do VICKE; avulsos ficam ao atualizar", () => {
  const pub = { titulo: "Obra 14", dados: [["Tipo", "Casa"], ["", ""]], etapas: [
    { id: "fundacao", nome: "Fundação", grupo: "Bruto", incluir: true, materialVicke: 9800, itens: [{ nome: "Concreto", unidade: "m3", qtd: 9.8 }] },
    { id: "pintura", nome: "Pintura", grupo: "Acabamento", incluir: true, materialVicke: 5300, itens: [{ nome: "Tinta", unidade: "un", qtd: 14 }] },
    { id: "locacao", nome: "Locação", grupo: "Bruto", incluir: false, itens: [] },
  ], arquivos: [{ id: "a1", nome: "Planta", tipo: "pdf", url: "https://x" }] };
  const v = M.pePublicacaoParaPrestador(pub, ["pintura"]);
  assert.deepStrictEqual(v.etapas.map((e) => e.id), ["pintura"]);
  assert.ok(!JSON.stringify(v).includes("materialVicke") && !JSON.stringify(v).includes("5300"));
  assert.deepStrictEqual(v.dados, [["Tipo", "Casa"]]);
  assert.strictEqual(v.arquivos.length, 1);
  assert.deepStrictEqual(M.pePublicacaoParaPrestador(pub, null).etapas.map((e) => e.id), ["fundacao", "pintura"]);
  assert.deepStrictEqual(M.pePublicacaoParaPrestador(pub, []).etapas, []);
  const av = M.peEtapaAvulsa("Portão");
  assert.ok(av.id.startsWith("av-") && av.avulsa && av.grupo === "Outros serviços" && av.itens.length === 1);
  const nova = M.peEtapasAtualizadas({ etapas: [...ETAPAS, av] }, ORC);
  assert.ok(nova.some((e) => e.id === av.id), "o serviço avulso continua depois de atualizar pelo Orçamento");
  assert.ok(M.peLinkDoPortal("abc", true).endsWith("/empreiteiro/abc?previa=1"));
  assert.ok(M.peLinkDoPortal("abc").endsWith("/empreiteiro/abc"));
});

teste("Prazo para responder e a mensagem de lembrete", () => {
  assert.strictEqual(M.peDiasParaOPrazo("2026-12-11", "2026-12-09"), 2);
  assert.strictEqual(M.peDiasParaOPrazo("2026-12-09", "2026-12-09"), 0);
  assert.strictEqual(M.peDiasParaOPrazo("2026-12-08", "2026-12-09"), -1);
  assert.strictEqual(M.peDiasParaOPrazo("", "2026-12-09"), null);
  assert.strictEqual(M.peMensagemLembrete("Pintor Delta", "Obra 14", "2026-12-11", "https://x/l", "2026-12-09"),
    "Olá, Pintor! Lembrete do orçamento da obra Obra 14. O prazo termina em 11/12/2026. É só abrir o seu link: https://x/l");
  assert.ok(M.peMensagemLembrete("", "Obra 14", "2026-12-01", "L", "2026-12-09").includes("venceu em 01/12/2026, mas ainda dá para mandar"));
  assert.ok(M.peMensagemLembrete("", "Obra 14", "2026-12-09", "L", "2026-12-09").includes("termina hoje"));
});

teste("Depois do contrato: situação das parcelas; convite", () => {
  assert.strictEqual(M.peSituacaoParcela({ pago: true, vencimento: "2026-01-01" }, "2026-12-09"), "paga");
  assert.strictEqual(M.peSituacaoParcela({ pago: false, vencimento: "2026-12-01" }, "2026-12-09"), "atrasada");
  assert.strictEqual(M.peSituacaoParcela({ pago: false, vencimento: "2026-12-09" }, "2026-12-09"), "a_vencer");
  assert.strictEqual(M.peSituacaoParcela({ pago: false, vencimento: "" }, "2026-12-09"), "a_vencer");
  assert.ok(M.peLinkDoConvite("tok").endsWith("/convite-prestador/tok"));
  assert.ok(M.PE_CATEGORIAS_CONVITE.includes("Pintor") && !M.PE_CATEGORIAS_CONVITE.includes("Loja / Comércio"));
});

teste("Empreiteiro e WhatsApp", () => {
  assert.ok(M.peEhEmpreiteiro({ categoria: "Empreiteiro" }));
  assert.ok(M.peEhEmpreiteiro({ categoria: "Pedreiro" }));
  assert.ok(!M.peEhEmpreiteiro({ categoria: "Loja / Comércio" }));
  assert.strictEqual(M.peTelefoneWhats({ telefone: "(14) 99999-0000" }), "5514999990000");
  assert.strictEqual(M.peTelefoneWhats({}), "");
});

let falhas = 0;
for (const [nome, fn] of testes) {
  try { fn(); console.log("  ✓ " + nome); } catch (e) { falhas++; console.log("  ✗ " + nome + "\n    " + (e.stack || e.message).split("\n").slice(0, 3).join("\n    ")); }
}
console.log(`\n${testes.length - falhas}/${testes.length} passaram`);
if (falhas) process.exit(1);
