// Testes da leitura por campos (src/modules/leitura-campos.jsx), da ficha
// usando a leitura (ficha-condominio.jsx) e do servidor (../vicke-backend:
// ia.js e documentacao.js). Usa os projetos reais de ../incorporacoes quando
// a pasta estiver ao lado.
//   node leitura-campos.test.mjs
import { readFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { createRequire } from "module";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const pedaco = (arq, ini, fim) => { const s = readFileSync(join(raiz, "src", "modules", arq), "utf8"); return s.slice(s.indexOf(ini), s.indexOf(fim)); };
const F = new Function(
  pedaco("documentacao-modelos.jsx", "// ── Modelos da documentação: parte pura", "// ── Modelos da documentação: fim da parte pura")
  + pedaco("ficha-condominio.jsx", "// ── Ficha: parte pura", "// ── Ficha: fim da parte pura")
  + pedaco("leitura-campos.jsx", "// ── Leitura por campos: parte pura", "// ── Leitura por campos: fim da parte pura")
  + "\nreturn { lcCamposParaLer, lcCamposDaUnidade, lcJpegDoPdf, lcCaixa, lcPedacos, lcRecortes, lcGrade, lcResumo, lcParaOriginal, lcGradeGirada, lcRegioesNomeadas, fcSugestoes, fcMontar, fcAlvos, lcJuntarLeituras, lcCamposDoTipo, lcNormal };")();

const testes = []; let falhas = 0;
const teste = (n, fn) => testes.push([n, fn]);
const bytes = (s) => Uint8Array.from(Buffer.from(s, "latin1"));

teste("leitura por documento: cada tipo lê os seus campos; juntar escolhe a fonte certa e cruza (casos reais do Salaro)", () => {
  const rrt = F.lcCamposDoTipo("rrt", "incorporacao").campos.map((c) => c.id);
  assert.deepStrictEqual(rrt.sort(), ["rt_endereco", "rt_nome", "rt_registro", "rt_rrt_art"]);
  const proj = F.lcCamposDoTipo("projeto", "incorporacao");
  assert.ok(proj.campos.some((c) => c.id === "area_coberta_padrao") && proj.camposDaUnidade.length > 3 && !proj.campos.some((c) => c.id === "descricao_terreno"));
  assert.ok(F.lcCamposDoTipo("matricula", "incorporacao").campos.some((c) => c.id === "descricao_terreno"));
  const c = (id, valor, confianca) => ({ id, valor, confianca: confianca || "alta", observacao: "" });
  const J = F.lcJuntarLeituras([
    { tipo: "projeto", arquivos: ["PROJETO.pdf"], leitura: { campos: [c("rt_registro", "5060257268"), c("pessoa_cpf_cnpj", "24.582.472/0001-13"), c("area_terreno", "579,20"), c("alvara_numero", "47.184")],
      unidades: [{ designacao: "Residência 1", campos: [c("unidade_area_coberta_padrao", "71,73")] }], diagnostico: "7 residências", pasta: "Residencial Salaro" } },
    { tipo: "rrt", arquivos: ["RRT.pdf"], leitura: { campos: [c("rt_registro", "000A302783")] } },
    { tipo: "titular", arquivos: ["CNPJ AE.pdf"], leitura: { campos: [c("pessoa_cpf_cnpj", "24.582.471/0001-13"), c("pessoa_nome", "ALIARA ENERGYS EIRELI")] } },
    { tipo: "matricula", arquivos: ["MATRICULA.pdf"], leitura: { campos: [c("area_terreno", "579.20"), c("pessoa_nome", "Aliara Energys Ltda", "media")] } },
    { tipo: "alvara", arquivos: ["ALVARA.pdf"], leitura: { campos: [c("alvara_numero", "47184")] } },
  ]);
  const v = (id) => J.campos.find((x) => x.id === id);
  assert.deepStrictEqual([v("rt_registro").valor, v("rt_registro").fonte], ["000A302783", "rrt"]);        // o RRT manda no CAU
  assert.deepStrictEqual([v("pessoa_cpf_cnpj").valor, v("pessoa_cpf_cnpj").fonte], ["24.582.471/0001-13", "titular"]);
  assert.strictEqual(v("area_terreno").fonte, "matricula");
  assert.ok(/também em projeto: 5060257268/.test(v("rt_registro").observacao));
  const div = Object.fromEntries(J.divergencias.map((d) => [d.campo, d.valores.map((x) => x.valor)]));
  assert.deepStrictEqual(Object.keys(div).sort(), ["pessoa_cpf_cnpj", "pessoa_nome", "rt_registro"]);   // área 579,20 = 579.20 e alvará 47.184 = 47184 não divergem
  assert.deepStrictEqual(div.pessoa_nome, ["ALIARA ENERGYS EIRELI", "Aliara Energys Ltda"]);             // razão social antiga (exigência 6)
  assert.strictEqual(J.unidades.length, 1); assert.strictEqual(J.pasta, "Residencial Salaro");
  assert.strictEqual(F.lcNormal("alvara_data", "28/01/2026"), F.lcNormal("alvara_data", "28-1-26"));
  // prancha ilegível: as áreas das unidades vêm do alvará
  const J2 = F.lcJuntarLeituras([
    { tipo: "projeto", leitura: { campos: [], unidades: [{ designacao: "Residência 1", campos: [c("unidade_composicao", "sala, cozinha")] }, { designacao: "Residência 2", campos: [c("unidade_area_coberta_padrao", "7,3", "baixa")] }] } },
    { tipo: "alvara", leitura: { campos: [], unidades: [{ designacao: "Unidade 01", campos: [c("unidade_area_coberta_padrao", "71,73")] }, { designacao: "Unidade 02", campos: [c("unidade_area_coberta_padrao", "71,73")] }] } },
    { tipo: "escritura", leitura: { campos: [], diagnostico: "cadeia: R.3 compra e venda" } },
  ]);
  assert.deepStrictEqual(J2.unidades.map((u) => [u.designacao, (u.campos.find((x) => x.id === "unidade_area_coberta_padrao") || {}).valor]), [["Residência 1", "71,73"], ["Residência 2", "71,73"]]);
  assert.ok(J2.unidades[0].campos.some((x) => x.id === "unidade_composicao"));
  const soAlvara = F.lcJuntarLeituras([{ tipo: "projeto", leitura: { campos: [], unidades: [] } }, { tipo: "alvara", leitura: { campos: [], unidades: [{ designacao: "Casa 1", campos: [c("unidade_area_coberta_padrao", "50")] }] } }]);
  assert.strictEqual(soAlvara.unidades.length, 1);
  // da escritura e da matrícula vem a qualificação do titular atual (o comprador / adquirente); nada do imóvel pela escritura
  const esc = F.lcCamposDoTipo("escritura", "incorporacao").campos.map((x) => x.id);
  assert.ok(esc.length > 0 && esc.every((id) => /^(pessoa_|conjuge_)/.test(id)) && esc.includes("pessoa_estado_civil") && esc.includes("pessoa_endereco"));
  const mat = F.lcCamposDoTipo("matricula", "incorporacao").campos.map((x) => x.id);
  assert.ok(["pessoa_estado_civil", "pessoa_profissao", "pessoa_endereco", "pessoa_rg"].every((id) => mat.includes(id)));
  assert.deepStrictEqual(F.lcCamposDoTipo("alvara", "incorporacao").camposDaUnidade.map((x) => x.id).sort(), ["unidade_area_coberta_padrao", "unidade_designacao", "unidade_destinacao"]);
});

teste("lista fechada de campos: o que se lê nos papéis, sem calculados nem derivados", () => {
  const ids = F.lcCamposParaLer("instituicao").map((c) => c.id);
  for (const k of ["area_terreno", "descricao_terreno", "matricula_numero", "alvara_numero", "alvara_data", "rt_registro", "area_comum_real", "construcao_averbada"]) assert.ok(ids.includes(k), k);
  assert.ok(ids.includes("nome_empreendimento"));   // o nome vem do carimbo ou do alvará
  for (const k of ["eh_instituicao", "area_real_global", "data_assinatura", "tem_vagas", "unidade_composicao"]) assert.ok(!ids.includes(k), k);
  assert.ok(F.lcCamposParaLer("instituicao").every((c) => c.onde && c.rotulo));
  const u = F.lcCamposDaUnidade("instituicao").map((c) => c.id);
  assert.ok(u.includes("unidade_composicao") && u.includes("unidade_area_coberta_padrao") && u.includes("unidade_vaga_largura"));
  assert.ok(!u.includes("unidade_coeficiente") && !u.includes("unidade_indice"));
});

teste("JPEG de dentro do PDF: pega o maior; PDF sem imagem → nada", () => {
  const pdf = bytes("%PDF-1.4\n1 0 obj<</Filter/DCTDecode/Length 6>>stream\r\n\xff\xd8\xff\xe0AB\xff\xd9\nendstream\nendobj\n2 0 obj<</Filter/DCTDecode>>stream\n\xff\xd8\xff\xe1" + "x".repeat(50) + "\xff\xd9\r\nendstream\nendobj\n");
  const j = F.lcJpegDoPdf(pdf);
  assert.strictEqual(j.length, 56);
  assert.deepStrictEqual([j[0], j[1], j[j.length - 2], j[j.length - 1]], [0xff, 0xd8, 0xff, 0xd9]);
  assert.strictEqual(F.lcJpegDoPdf(bytes("%PDF-1.4\n1 0 obj<</Length 4>>stream\nq Q\nendstream\n")), null);
});

const casos = [["Salaro", "incorporacoes/Salaro/PROJETO-autenticado.pdf", [6616, 9357]], ["Alice", "incorporacoes/alice/documentos/projeto-autenticado.pdf", [5176, 9062]],
  ["Cristiane", "incorporacoes/CRISTIANE/documentos/PROJETO APROVADO.pdf", null]];
for (const [nome, rel, dims] of casos) {
  const arq = join(raiz, "..", rel);
  if (!existsSync(arq)) continue;
  teste(`projeto real (${nome}): a prancha sai inteira do PDF`, () => {
    const j = F.lcJpegDoPdf(new Uint8Array(readFileSync(arq)));
    assert.ok(j && j.length > 500000, "jpeg pequeno demais");
    assert.deepStrictEqual([j[0], j[1], j[2]], [0xff, 0xd8, 0xff]);
    assert.deepStrictEqual([j[j.length - 2], j[j.length - 1]], [0xff, 0xd9]);
    // dimensões no marcador SOF
    let i = 2, w = 0, h = 0;
    while (i < j.length) { if (j[i] !== 0xff) { i++; continue; } const m = j[i + 1]; if (m >= 0xc0 && m <= 0xc3) { h = (j[i + 5] << 8) | j[i + 6]; w = (j[i + 7] << 8) | j[i + 8]; break; } i += 2 + ((j[i + 2] << 8) | j[i + 3]); }
    if (dims) assert.deepStrictEqual([w, h], dims);
    assert.ok(w > 2000 && h > 2000);
  });
}

teste("recortes: caixa com folga, pedaços com sobreposição, limite de imagens e prioridade", () => {
  const c = F.lcCaixa({ x: 0.5, y: 0.5, w: 0.2, h: 0.1 }, 1000, 2000);
  assert.deepStrictEqual(c, { sx: 470, sy: 940, sw: 260, sh: 320 });
  assert.deepStrictEqual(F.lcCaixa({ x: 0, y: 0, w: 1, h: 1 }, 100, 100), { sx: 0, sy: 0, sw: 100, sh: 100 });
  const ps = F.lcPedacos({ sx: 0, sy: 0, sw: 5000, sh: 2000 }, 2400);
  assert.strictEqual(ps.length, 3);
  assert.ok(ps[1].sx < ps[0].sx + ps[0].sw); // sobrepõe
  assert.strictEqual(ps[2].sx + ps[2].sw, 5000);
  const regs = [{ tipo: "fachada", rotulo: "FACHADA", unidade: "", x: 0, y: 0, w: 0.2, h: 0.2 }, { tipo: "carimbo", rotulo: "", unidade: "", x: 0.7, y: 0.8, w: 0.3, h: 0.2 },
    { tipo: "planta_baixa", rotulo: "PLANTA", unidade: "Casa 1", x: 0.1, y: 0.1, w: 0.4, h: 0.4 }];
  const r = F.lcRecortes(regs, 6000, 9000, 22);
  assert.strictEqual(r[0].legenda, "carimbo");
  assert.ok(r.some((x) => /planta baixa — PLANTA \(Casa 1\)/.test(x.legenda)));
  assert.ok(F.lcRecortes(regs, 6000, 9000, 2).length <= 2);
  assert.ok(F.lcGrade(6616, 9357).length >= 6);
});

teste("ficha: leitura alta/média vira sugestão, baixa vira dúvida; unidades casam pela ordem", () => {
  const doc = { itens: [{ id: "geral", entradas: [] }, { id: "i1", nome: "Lote", servico: { id: "instituicao" }, entradas: [],
    projeto: { conjunto: { areaTerreno: 240 }, unidades: [{ nome: "Unidade 1", areaConstruida: 50 }, { nome: "Unidade 2", areaConstruida: 77 }] } }],
    leituras: { i1: { campos: { area_terreno: { valor: "250,00", confianca: "alta" }, matricula_numero: { valor: "48.763", confianca: "media" }, cadastro_municipal: { valor: "7-15-11", confianca: "baixa", observacao: "borrado" } },
      unidades: [{ designacao: "Casa 1", campos: { unidade_area_coberta_padrao: { valor: "68,40", confianca: "alta" }, unidade_composicao: { valor: "sala, cozinha", confianca: "baixa" } } },
        { designacao: "Casa 2", campos: { unidade_area_coberta_padrao: { valor: "68,83", confianca: "media" } } }] } } };
  const s = F.fcSugestoes({ doc, alvo: "i1", modeloId: "instituicao", cliente: {}, escritorio: {} });
  assert.deepStrictEqual(s.conj.area_terreno, { valor: 250, fonte: "lido" });
  assert.deepStrictEqual(s.conj.matricula_numero, { valor: "48.763", fonte: "lido_media" });
  assert.ok(!s.conj.cadastro_municipal);
  assert.strictEqual(s.duvidas.conj.cadastro_municipal.valor, "7-15-11");
  assert.strictEqual(s.unidades.length, 2);
  assert.deepStrictEqual(s.unidades[0].campos.unidade_area_coberta_padrao, { valor: 68.4, fonte: "lido" });
  assert.strictEqual(s.duvidas.unidades[s.unidades[0].chave].unidade_composicao.valor, "sala, cozinha");
  // a ficha gravada continua mandando
  const m = F.fcMontar({ ficha: { campos: { area_terreno: 251 } }, sugestoes: s, modeloId: "instituicao" });
  assert.strictEqual(m.conj.area_terreno.valor, 251);
  // imóvel com serviço de instituição, sem projeto, já aparece como alvo da ficha
  const alvos = F.fcAlvos({ itens: [{ id: "geral" }, { id: "x", nome: "Galpão", servico: { id: "instituicao" } }] });
  assert.ok(alvos.some((a) => a.id === "x"));
});

teste("grade como no chat: quadros A1… cobrem a prancha de pé e voltam para a imagem original", () => {
  // um ponto marcado na imagem original cai no quadro certo depois de girar
  for (const rot of [0, 90, 180, 270]) {
    const W = 6616, H = 9357;
    const g = F.lcGradeGirada(W, H, rot, 1800);
    const area = g.quadros.reduce((s, q) => s + q.girada.sw * q.girada.sh, 0);
    assert.ok(area >= g.Wr * g.Hr, `rot ${rot}: a grade cobre a prancha`);
    for (const q of g.quadros) {
      const c = q.caixa;
      assert.ok(c.sx >= 0 && c.sy >= 0 && c.sx + c.sw <= W && c.sy + c.sh <= H, `rot ${rot} ${q.nome} dentro da imagem`);
      assert.strictEqual(c.sw * c.sh, q.girada.sw * q.girada.sh);
    }
    if (rot === 90) {
      assert.deepStrictEqual([g.cols, g.linhas, g.quadros[0].nome, g.quadros[g.quadros.length - 1].nome], [6, 4, "A1", "F4"]);
      // o canto de cima à esquerda da prancha de pé é o canto de baixo à esquerda da original (giro horário)
      const a1 = g.quadros[0].caixa; assert.strictEqual(a1.sx, 0); assert.strictEqual(a1.sy + a1.sh, H);
    }
  }
  assert.deepStrictEqual(F.lcParaOriginal({ sx: 10, sy: 20, sw: 30, sh: 40 }, 100, 200, 90), { sx: 20, sy: 160, sw: 40, sh: 30 });
  assert.deepStrictEqual(F.lcParaOriginal({ sx: 10, sy: 20, sw: 30, sh: 40 }, 100, 200, 270), { sx: 40, sy: 10, sw: 40, sh: 30 });
  const rn = F.lcRegioesNomeadas([{ tipo: "corte", rotulo: "CORTE AA", unidade: "", x: 0.1, y: 0.1, w: 0.2, h: 0.2 }, { tipo: "carimbo", rotulo: "", unidade: "", x: 0.7, y: 0.8, w: 0.2, h: 0.1 }], 1000, 1000);
  assert.deepStrictEqual(rn.map((r) => [r.nome, r.legenda]), [["R1", "carimbo"], ["R2", "corte — CORTE AA"]]);
});

teste("resumo da leitura por confiança", () => {
  assert.deepStrictEqual(F.lcResumo({ campos: [{ confianca: "alta" }, { confianca: "baixa" }], unidades: [{ campos: [{ confianca: "media" }] }] }),
    { alta: 1, media: 1, baixa: 1, total: 3, unidades: 1 });
});

const back = join(raiz, "..", "vicke-backend");
if (existsSync(join(back, "ia.js"))) {
  const req = createRequire(join(back, "ia.js"));
  teste("servidor: regiões e campos saneados; recortes com legenda vão para a IA; leitura gravada no imóvel", async () => {
    const I = req(join(back, "ia.js"));
    const rg = I.sanearRegioes({ rotacao: 90, regioes: [{ tipo: "carimbo", rotulo: "SELO", unidade: "", x: 0.9, y: 0.5, w: 0.5, h: 0.2 }, { tipo: "xx", rotulo: "", unidade: "", x: 0, y: 0, w: 0.001, h: 0.5 }], observacao: "deitada" });
    assert.strictEqual(rg.rotacao, 90); assert.strictEqual(rg.regioes.length, 1);
    assert.ok(Math.abs(rg.regioes[0].w - 0.1) < 1e-9); // não passa da borda
    assert.strictEqual(I.sanearRegioes({ rotacao: 45, regioes: [] }).rotacao, 0);
    const campos = F.lcCamposParaLer("instituicao"), camposDaUnidade = F.lcCamposDaUnidade("instituicao");
    // como o agente do chat: rodada 1 vê a visão geral e os documentos e pede para ampliar; rodada 2 recebe o que pediu
    const conteudos = [];
    let rodada = 0;
    const sdk = { query: (a) => { rodada++; const n = rodada; (async () => { try { for await (const m of a.prompt) conteudos[n - 1] = { conteudo: m.message.content, modelo: a.options.model }; } catch (_) { /* */ } })();
      return (async function* () { yield { type: "result", subtype: "success", structured_output: n === 1 ? {
        diagnostico: "Projeto com 2 casas; carimbo ilegível na visão geral.", ver: ["B2", "R1", "XX9", "MATRICULA"],
        campos: [{ id: "area_terreno", valor: "250,00", confianca: "media", fonte: "matricula", imagem: 0, observacao: "matrícula" }], unidades: [], observacoes: "" } : {
        diagnostico: "Projeto com 2 casas de 68,40 e 68,83 m²; confere com o alvará.", ver: [],
        campos: [{ id: "area_terreno", valor: "250,00", confianca: "alta", fonte: "matricula", imagem: 0, observacao: "matrícula" }, { id: "inventado", valor: "x", confianca: "alta", fonte: "projeto", imagem: 1, observacao: "" },
          { id: "area_terreno", valor: "999", confianca: "baixa", fonte: "projeto", imagem: 2, observacao: "" }, { id: "cadastro_municipal", valor: "7-15", confianca: "nada", fonte: "zz", imagem: 99, observacao: "" }],
        unidades: [{ designacao: "Casa 1", campos: [{ id: "unidade_composicao", valor: "sala", confianca: "media", fonte: "projeto", imagem: 2, observacao: "planta" }, { id: "area_terreno", valor: "1", confianca: "alta", fonte: "projeto", imagem: 2, observacao: "" }] }, { designacao: "", campos: [] }],
        observacoes: "alvará e carimbo batem" } }; })(); } };
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
    const r = await I.lerCamposComIA({ visao: { buffer: jpg, mimetype: "image/jpeg" },
      acervo: [{ nome: "A1", buffer: jpg, mimetype: "image/jpeg", legenda: "quadro A1 da grade" }, { nome: "B2", buffer: jpg, mimetype: "image/jpeg", legenda: "quadro B2 da grade" }, { nome: "R1", buffer: jpg, mimetype: "image/jpeg", legenda: "carimbo" }],
      documentos: [{ buffer: Buffer.from("%PDF-1.4"), mimetype: "application/pdf", tipo: "alvara" }, { buffer: Buffer.from("%PDF-1.4"), mimetype: "application/pdf", tipo: "matricula" },
        { buffer: Buffer.from("%PDF-1.4"), mimetype: "application/pdf", tipo: "outro", nome: "rrt", legenda: "ART ou RRT do responsável técnico (RRT PROJETO.pdf)" }],
      campos, camposDaUnidade, unidadesEsperadas: 2 }, { sdk });
    assert.strictEqual(rodada, 2);
    assert.deepStrictEqual(r.leitura.campos.map((x) => [x.id, x.valor, x.confianca]), [["area_terreno", "250,00", "alta"], ["cadastro_municipal", "7-15", "baixa"]]);
    assert.strictEqual(r.leitura.campos[1].fonte, "outro");
    assert.deepStrictEqual(r.leitura.unidades.map((u) => [u.designacao, u.campos.map((x) => x.id)]), [["Casa 1", ["unidade_composicao"]]]);
    assert.ok(/68,40/.test(r.leitura.diagnostico));
    assert.deepStrictEqual(r.leitura.vistos, ["R1", "B2"]);
    assert.ok(!("ver" in r.leitura));
    await new Promise((z) => setTimeout(z, 20));
    if (conteudos[0]) {
      const t1 = conteudos[0].conteudo.filter((b) => b.type === "text").map((b) => b.text);
      assert.ok(/RODADA 1/.test(t1[0]) && /A1 — quadro A1 da grade/.test(t1[0]) && /O projeto deve ter 2 unidades/.test(t1[0]));
      assert.ok(t1.includes("ALVARA") && t1.includes("MATRICULA") && t1.some((t) => /VISÃO GERAL/.test(t)));
      assert.ok(t1.includes("RRT — ART ou RRT do responsável técnico (RRT PROJETO.pdf)"));   // os documentos das peças vão junto, com nome
      assert.ok(t1.includes("Imagem R1 — carimbo"));                                          // o carimbo já vai ampliado na 1ª rodada
      assert.strictEqual(conteudos[0].conteudo.filter((b) => b.type === "image").length, 2); // visão geral + carimbo
      assert.strictEqual(conteudos[0].modelo, "opus");
      const t2 = conteudos[1].conteudo.filter((b) => b.type === "text").map((b) => b.text);
      assert.ok(/Sua leitura até a rodada anterior/.test(t2[0]) && t2.includes("Imagem B2 — quadro B2 da grade") && t2.includes("Imagem R1 — carimbo") && t2.includes("MATRICULA") && !t2.includes("ALVARA"));
      assert.strictEqual(conteudos[1].conteudo.filter((b) => b.type === "image").length, 3); // visão + B2 + R1
    }
    const D = req(join(back, "documentacao.js"));
    const base = { itens: [{ id: "geral", entradas: [] }, { id: "i1", nome: "Lote", entradas: [] }] };
    const g = D.aplicarNaDocumentacao(base, { acao: "gravarLeitura", alvo: "i1", leitura: { ...r.leitura, arquivos: [{ tipo: "projeto", nome: "p.pdf" }], regioes: rg.regioes } }, { perfil: "escritorio", nome: "Renato", agora: "2026-12-06T10:00:00Z" });
    const L = g.doc.leituras.i1;
    assert.ok(/68,40/.test(L.diagnostico)); assert.deepStrictEqual(L.vistos, ["R1", "B2"]);
    assert.deepStrictEqual(Object.keys(L.campos), ["area_terreno", "cadastro_municipal"]);
    assert.strictEqual(L.unidades[0].campos.unidade_composicao.valor, "sala");
    assert.strictEqual(L.regioes[0].tipo, "carimbo"); assert.strictEqual(L.em, "2026-12-06T10:00:00Z");
    assert.ok(D.aplicarNaDocumentacao(base, { acao: "gravarLeitura", alvo: "i1", leitura: {} }, { perfil: "cliente" }).erro);
    assert.ok(D.aplicarNaDocumentacao(base, { acao: "gravarLeitura", alvo: "zz", leitura: {} }, { perfil: "escritorio" }).erro);
  });
}

if (existsSync(join(back, "documentacao.js"))) {
  const req2 = createRequire(join(back, "documentacao.js"));
  teste("servidor: o cliente não recebe ficha, leitura, conversa nem dados do projeto; tirar o imóvel tira a ficha e a leitura", () => {
    const D = req2(join(back, "documentacao.js"));
    const doc = { modelo: { id: "x" }, fichas: { i1: { campos: { pessoa_cpf_cnpj: "000" } } }, leituras: { i1: { campos: {} } },
      itens: [{ id: "geral", entradas: [] }, { id: "i1", nome: "Lote", conversa: [{ texto: "oi" }], projeto: { conjunto: {} }, servico: { id: "incorporacao" },
        entradas: [{ id: "e", nome: "Matrícula", obs: "nota interna", arquivos: [] }] }] };
    const c = D.documentacaoParaCliente(doc);
    assert.ok(!c.fichas && !c.leituras && !c.modelo);
    assert.ok(!c.itens[1].conversa && !c.itens[1].projeto && !c.itens[1].entradas[0].obs);
    assert.strictEqual(c.itens[1].entradas[0].nome, "Matrícula");
    assert.ok(!JSON.stringify(c).includes("000"));
    assert.strictEqual(D.orcamentoParaCliente({ id: "o", documentacao: doc }).documentacao.fichas, undefined);
    const r = D.aplicarNaDocumentacao(doc, { acao: "removerItem", itemId: "i1" }, { perfil: "escritorio" });
    assert.deepStrictEqual([Object.keys(r.doc.fichas), Object.keys(r.doc.leituras)], [[], []]);
  });
}

for (const [n, fn] of testes) { try { await fn(); console.log("  ok   " + n); } catch (e) { falhas++; console.log("  FALHOU " + n + "\n         " + e.message); } }
console.log(`\n${testes.length - falhas}/${testes.length} passaram`);
process.exit(falhas ? 1 : 0);
