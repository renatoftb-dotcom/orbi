// combine.js — Gera AppCombined.jsx concatenando os módulos na ordem correta
// Uso: node combine.js

import { readFileSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const MODULES_DIR = join(__dirname, "src", "modules");
const OUTPUT = join(__dirname, "src", "AppCombined.jsx");

const ORDER = [
  "shared.jsx",
  "api.js",
  "outros.jsx",
  // briefing.jsx: o formulário de briefing do cliente (rota pública
  // /briefing/{token}) e o painel do escritório, aberto pelo card em Etapas.
  "briefing.jsx",
  // insumos-seed.jsx + insumos.jsx vêm antes de obra-financeiro.jsx e de
  // orcamento-obra.jsx: o catálogo de insumos é a fonte de preço da
  // estimativa (precoInsumo) e a chave (insumo.codigo) que liga estimado e
  // realizado. A semente é um arquivo gerado — ver docs/SPEC-INSUMOS.md.
  "insumos-seed-cadastro.jsx",
  "insumos-seed.jsx",
  "composicoes-seed.jsx",
  "cronograma-seed.jsx",
  "insumos.jsx",
  // obra-financeiro.jsx vem ANTES de clientes.jsx: clientes.jsx
  // (GestaoObraPanel) consome a taxonomia (PLANO_CONTAS, ETAPAS_OBRA,
  // GRUPOS_MATERIAL) e, nas próximas entregas, calcularPLObra().
  "obra-financeiro.jsx",
  // escritorio-financeiro.jsx: taxonomia e cálculo do extrato do ESCRITÓRIO
  // (não da obra). Vem logo depois de obra-financeiro.jsx porque as duas
  // taxonomias se encostam — o bloco de gestão do escritório é o dinheiro
  // que a obra movimenta — e antes de clientes.jsx, que é quem vai
  // renderizar a tela.
  "escritorio-financeiro.jsx",
  // orcamento-obra.jsx vem depois de obra-financeiro.jsx (não logo após
  // outros.jsx) porque o §6 da SPEC-ORCAMENTO-OBRA.md pede pra importar
  // ETAPAS_OBRA de lá quando a ponte com o P&L for implementada; e antes de
  // clientes.jsx porque é lá (GestaoObraPanel) que a UI futura vai entrar.
  "orcamento-obra.jsx",
  // cronograma-obra.jsx usa normalizarProjeto/calcularTelhado de orcamento-obra.jsx
  // e é renderizado dentro do resultado do orçamento (OrcamentoObraView).
  "cronograma-obra.jsx",
  // contratos-obra.jsx vem antes de clientes.jsx: é lá (aba Contratos da
  // obra) que o gerador e o documento são renderizados.
  "contratos-obra.jsx",
  "contas-pagar.jsx",
  // cotacoes-obra.jsx depois de contas-pagar.jsx (usa contaAvulsaVazia e o
  // plano de contas) e antes de clientes.jsx, que é quem renderiza a tela
  // dentro do painel da obra.
  "cotacoes-obra.jsx",
  // portal-empreiteiro.jsx: o link do empreiteiro (rota pública
  // /empreiteiro/{token}) e as telas do escritório — usa as etapas do
  // Orçamento da obra e é renderizado por clientes.jsx e outros.jsx (Obras).
  "portal-empreiteiro.jsx",
  // projeto-obra.jsx: o card Projeto da obra (desenhos do Projetar e os IFC,
  // por fase na reforma). Usa tpLerIfc (ifc-import.jsx) e TpProjetosDoCliente.
  "projeto-obra.jsx",
  // cadastro-ia.jsx: documentos do cliente (cartão CNPJ, RG, print) lidos
  // pela IA preenchem o cadastro — usado no formulário de clientes.jsx.
  "cadastro-ia.jsx",
  "clientes.jsx",
  // contas-receber.jsx: a tela do Contas a receber do escritório. Usa as
  // regras do financeiro do escritório (parcelas de projeto, ponte da obra).
  "contas-receber.jsx",
  // investidores.jsx: mútuo do empreendimento (cadastro, contrato e nota em
  // PDF, relatórios) e o portal do investidor. Usa carregarJsPDF
  // (contas-pagar.jsx), enviarAnexo (cotacoes-obra.jsx) e EF_ESTILO.
  "investidores.jsx",
  "resultado-pdf.jsx",
  // shared-textos.jsx vem antes de quem o consome (modelo-padrao.jsx,
  // template-edicao.jsx). Contém defaults/helpers de texto da proposta —
  // fonte única pra evitar duplicação entre modelo e template.
  "shared-textos.jsx",
  // modelo-padrao.jsx vem ANTES de orcamento-teste.jsx — embora função
  // declarations hoist independente de ordem, deixar antes torna a leitura
  // do bundle final mais natural (templates antes do form que os usa).
  // modelos-registry.jsx vem DEPOIS de modelo-padrao.jsx pra que o
  // typeof PropostaPreview !== "undefined" check passe na inicialização
  // (ordem importa pra const declarations).
  "modelo-padrao.jsx",
  // proposta-word.jsx: "Gerar Word" — a proposta da tela em .docx editável
  "proposta-word.jsx",
  // contrato-projeto.jsx: o contrato do orçamento de projeto ganho. Usa o
  // documento e a qualificação das partes de contratos-obra.jsx e o Word de
  // proposta-word.jsx.
  "contrato-projeto.jsx",
  // servico-projeto.jsx: a página do serviço (projeto ganho) — orçamento
  // fechado, contrato e o que vier depois. Usa contrato-projeto.jsx.
  // documentacao-modelos.jsx: os checklists por tipo de serviço (instituição,
  // incorporação), usados pela documentacao-servico.jsx
  "documentacao-modelos.jsx",
  "documentacao-servico.jsx",
  // ficha-condominio.jsx: a ficha de dados das peças (instituição/incorporação)
  "ficha-condominio.jsx",
  // leitura-campos.jsx: lê projeto, alvará e matrícula campo a campo (com
  // confiança) para a ficha — recorta a prancha no navegador antes da IA
  "leitura-campos.jsx",
  // pecas-condominio.jsx: gera as peças (requerimentos, instrumento, convenção,
  // memoriais) a partir da ficha, em PDF e Word
  "pecas-condominio.jsx",
  // quadros-nbr.jsx: os quadros da ABNT NBR 12721 (Informações Preliminares e
  // Quadros I a VIII) com todas as contas; a ficha usa as mesmas contas
  "quadros-nbr.jsx",
  // imovel-ia.jsx: o assistente (conversa com a IA) dentro de cada imóvel
  "imovel-ia.jsx",
  // espaco-imovel.jsx: a aba Imóveis — pastas, arrastar documentos, conversa,
  // diagnóstico, checklist e peças num lugar só (usa os quatro acima)
  "espaco-imovel.jsx",
  // dados-pecas.jsx: o bloco "Dados para as peças" da pasta do imóvel
  "dados-pecas.jsx",
  // revisar-fechamento.jsx: revisar serviços e parcelas de um orçamento ganho
  "revisar-fechamento.jsx",
  "servico-projeto.jsx",
  "modelos-registry.jsx",
  // template-edicao.jsx vem antes de orcamento-teste.jsx pq esta usa
  // <TemplateEdicao /> diretamente.
  "template-edicao.jsx",
  // orcamento-onboarding.jsx (Beta) — fluxo guiado de criação de orçamento.
  // Vem antes de orcamento-teste.jsx pq o componente <TesteOrcamento> usa
  // <OrcamentoOnboarding /> diretamente quando dev_mode=true.
  "orcamento-onboarding.jsx",
  "orcamento-teste.jsx",
  "escritorio.jsx",
  "admin.jsx",
  // legal.jsx: Política de Privacidade e Termos (páginas /privacidade e
  // /termos, aceite no cadastro e o aviso para o admin). Antes de login.jsx.
  "legal.jsx",
  "login.jsx",
  "mensagens.jsx",
  "onboarding.jsx",
  "orcamento-config.jsx",
  // whatsapp-piloto.jsx: tela do teste grátis da WhatsApp Cloud API (só a
  // empresa piloto). Antes de app.jsx, que monta o menu e a aba.
  "whatsapp-piloto.jsx",
  // estrutural.jsx: motor da estrutura (lançamento e verificações da NBR 6118)
  // usado pelo Projetar. JS puro; vem antes de teste-projeto.jsx.
  "estrutural.jsx",
  // estrutural-prancha.jsx: detalhamento da armação e as pranchas em PDF.
  "estrutural-prancha.jsx",
  // esquadria-3d.jsx: portas e janelas com folhas e perfis, luz e sombra do 3D do
  // Projetar; a cor do perfil é lida por ifc-import.jsx. Vem antes dos dois.
  "esquadria-3d.jsx",
  // ifc-import.jsx: leitor de arquivo IFC (Revit, ArchiCAD…) para começar um
  // projeto do Projetar. JS puro; vem antes de teste-projeto.jsx.
  "ifc-import.jsx",
  // ifc-conferencia.jsx: a segunda leitura do IFC (web-ifc, em public/web-ifc) e a
  // comparação com o que entrou no desenho.
  "ifc-conferencia.jsx",
  // imagem-fachada.jsx: a imagem realista gerada do 3D do Projetar. Usa a luz de
  // esquadria-3d.jsx; vem antes de teste-projeto.jsx, que abre a janela.
  "imagem-fachada.jsx",
  // teste-projeto.jsx: protótipo isolado de traço de parede (planta + 3D +
  // quantitativo). Só no menu da Padovan. Antes de app.jsx, que monta a aba.
  "teste-projeto.jsx",
  // eletrico.jsx: projeto elétrico do Projetar (cargas e circuitos). JS puro mais a
  // janela dos circuitos; só funções, chamadas por teste-projeto.jsx ao desenhar.
  "eletrico.jsx",
  // eletrico-prancha.jsx: as pranchas do elétrico em PDF (planta, quadro de cargas, unifilar).
  "eletrico-prancha.jsx",
  // hidraulico.jsx: água fria, água quente e esgoto do Projetar (NBR 5626 e NBR 8160), com a
  // lista resumida e os tubos em 3D.
  "hidraulico.jsx",
  // hidraulico-prancha.jsx: as pranchas do hidráulico em PDF (plantas, vista 3D, cortes por parede, tabelas).
  "hidraulico-prancha.jsx",
  // licitacoes.jsx: radar das licitações abertas (PNCP). Só no menu da Padovan.
  "licitacoes.jsx",
  "app.jsx",
  // Rota standalone /render-pdf/:uuid pra Puppeteer capturar PDFs.
  // Tem que vir DEPOIS de orcamento-teste.jsx (pra ter PropostaPreview disponível)
  // e DEPOIS de app.jsx (pra não conflitar com nada).
  "render-pdf-route.jsx",
];

console.log("🔧 Gerando AppCombined.jsx...\n");

const parts = ORDER.map((filename) => {
  const path = join(MODULES_DIR, filename);
  const content = readFileSync(path, "utf-8");
  console.log(`  ✅ ${filename} (${content.split("\n").length} linhas)`);
  return `// ${"═".repeat(60)}\n// ${filename}\n// ${"═".repeat(60)}\n\n${content}`;
});

const combined = parts.join("\n\n");
writeFileSync(OUTPUT, combined, "utf-8");

console.log(`\n✅ AppCombined.jsx gerado com sucesso!`);
console.log(`   ${combined.split("\n").length} linhas totais`);
console.log(`   ${(combined.length / 1024).toFixed(0)}KB\n`);
