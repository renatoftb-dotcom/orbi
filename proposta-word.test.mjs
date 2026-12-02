// Testes da parte pura do "Gerar Word" (src/modules/proposta-word.jsx)
//   node proposta-word.test.mjs
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import assert from "assert";

const raiz = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(raiz, "src", "modules", "proposta-word.jsx"), "utf8");
const a = src.indexOf("// ── Proposta Word: parte pura"), b = src.indexOf("// ── Proposta Word: fim da parte pura");
if (a < 0 || b < 0) throw new Error("Marcadores não encontrados");
const W = new Function(src.slice(a, b) + "\nreturn { pwLargurasDasColunas, pwCrc32, pwZip, pwXml, pwCor, pwFonte, pwRun, pwParagrafo, pwTabela, pwImagemXml, pwMontarDocx };")();

const testes = [];
let falhas = 0;
const teste = (nome, fn) => testes.push([nome, fn]);
const texto = (bytes) => new TextDecoder().decode(bytes);
// lê as entradas de um zip "stored" (o que o pwZip grava)
function lerZip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = {};
  let p = 0;
  while (v.getUint32(p, true) === 0x04034b50) {
    const crc = v.getUint32(p + 14, true), tam = v.getUint32(p + 18, true), n = v.getUint16(p + 26, true), x = v.getUint16(p + 28, true);
    const nome = texto(bytes.slice(p + 30, p + 30 + n));
    const dados = bytes.slice(p + 30 + n + x, p + 30 + n + x + tam);
    out[nome] = { dados, crc };
    p += 30 + n + x + tam;
  }
  return out;
}

teste("CRC32 e zip: entradas legíveis, CRC confere, diretório central no fim", () => {
  assert.strictEqual(W.pwCrc32(new TextEncoder().encode("123456789")), 0xCBF43926);
  const z = W.pwZip([{ nome: "a.txt", dados: "olá" }, { nome: "pasta/b.bin", dados: new Uint8Array([1, 2, 3]) }]);
  const e = lerZip(z);
  assert.deepStrictEqual(Object.keys(e), ["a.txt", "pasta/b.bin"]);
  assert.strictEqual(texto(e["a.txt"].dados), "olá");
  assert.strictEqual(e["a.txt"].crc, W.pwCrc32(new TextEncoder().encode("olá")));
  const v = new DataView(z.buffer);
  assert.strictEqual(v.getUint32(z.length - 22, true), 0x06054b50);
  assert.strictEqual(v.getUint16(z.length - 22 + 10, true), 2);
});

teste("cores, fonte e escape de XML", () => {
  assert.strictEqual(W.pwCor("rgb(17, 24, 39)"), "111827");
  assert.strictEqual(W.pwCor("rgba(0, 0, 0, 0)"), null);
  assert.strictEqual(W.pwCor("transparent"), null);
  assert.strictEqual(W.pwFonte("Inter, system-ui, sans-serif"), "Arial");
  assert.strictEqual(W.pwFonte("Georgia, serif"), "Georgia");
  assert.strictEqual(W.pwXml('a<b & "c"\u0001'), "a&lt;b &amp; &quot;c&quot;");
});

teste("run e parágrafo: ordem do esquema do Word (sz antes de shd; pBdr, spacing, jc)", () => {
  const r = W.pwRun({ texto: "RECOMENDADO", b: true, cor: "FFFFFF", fundo: "047857", px: 9, fonte: "Arial" });
  const ordem = ["<w:rFonts", "<w:b/>", "<w:color", "<w:sz ", "<w:szCs", "<w:shd"].map((t) => r.indexOf(t));
  assert.ok(ordem.every((x, i) => x >= 0 && (i === 0 || x > ordem[i - 1])), r);
  const p = W.pwParagrafo({ runs: [{ texto: "x", fonte: "Arial" }], alinha: "right", linhaAbaixo: "E5E7EB", antes: 30 });
  const op = ["<w:pBdr>", "<w:spacing", '<w:jc w:val="right"/>'].map((t) => p.indexOf(t));
  assert.ok(op.every((x, i) => x >= 0 && (i === 0 || x > op[i - 1])), p);
  assert.ok(W.pwRun({ quebra: true }).includes("<w:br/>"));
});

teste("tabela: célula com tabela dentro termina em parágrafo; larguras e bordas", () => {
  const dentro = W.pwTabela({ larguras: [1000], linhas: [[{ blocos: [W.pwParagrafo({ runs: [{ texto: "a", fonte: "Arial" }] })] }]] });
  const t = W.pwTabela({ larguras: [3000, 2000], linhas: [[{ blocos: [dentro], bordas: { top: "047857" } }, { blocos: [], fundo: "111111" }]] });
  assert.ok(t.includes("</w:tbl><w:p/></w:tc>"), "tabela aninhada fecha com parágrafo");
  assert.ok(t.includes('<w:gridCol w:w="3000"/><w:gridCol w:w="2000"/>'));
  assert.ok(t.includes('<w:top w:val="single" w:sz="6" w:space="0" w:color="047857"/>'));
  assert.ok(t.includes('<w:shd w:val="clear" w:color="auto" w:fill="111111"/>'));
  assert.ok(t.includes("<w:tc><w:tcPr>") && t.includes("</w:tcPr><w:p/></w:tc>"), "célula vazia ganha parágrafo");
});

teste("docx: partes obrigatórias, imagem relacionada e A4 com margem de 2 cm", () => {
  const corpo = W.pwParagrafo({ runs: [{ imagem: W.pwImagemXml("rIdImg1", 1, 100, 50) }] });
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const e = lerZip(W.pwMontarDocx(corpo, [{ rid: "rIdImg1", dados: png }], "Proposta"));
  ["[Content_Types].xml", "_rels/.rels", "docProps/core.xml", "word/document.xml", "word/_rels/document.xml.rels", "word/styles.xml", "word/media/rIdImg1.png"]
    .forEach((n) => assert.ok(e[n], "falta " + n));
  const doc = texto(e["word/document.xml"].dados);
  assert.ok(doc.includes('r:embed="rIdImg1"') && doc.includes(`cx="${100 * 9525}"`));
  assert.ok(doc.includes('<w:pgSz w:w="11906" w:h="16838"/>') && doc.includes('w:left="1134"'));
  assert.ok(texto(e["word/_rels/document.xml.rels"].dados).includes('Id="rIdImg1"'));
  assert.ok(texto(e["[Content_Types].xml"].dados).includes('Extension="png"'));
});

teste("larguras: item de uma linha fica com o que o texto pede; os que quebram dividem o resto", () => {
  // "Cliente Exemplo / subtítulo" (quebra) + "Apenas Arquitetura R$ 20.000,00" (uma linha)
  const l = W.pwLargurasDasColunas([{ larguraPx: 500, umaLinha: false }, { larguraPx: 230, umaLinha: true }], 9638);
  assert.strictEqual(Math.round(l[1]), 230 * 15 + 240);
  assert.strictEqual(Math.round(l[0] + l[1]), 9638);
  // grade sem item de uma linha: proporção da tela
  const g = W.pwLargurasDasColunas([{ larguraPx: 200 }, { larguraPx: 200 }, { larguraPx: 400 }], 8000);
  assert.deepStrictEqual(g.map(Math.round), [2000, 2000, 4000]);
  // só itens de uma linha que não cabem: encolhe proporcional
  const c = W.pwLargurasDasColunas([{ larguraPx: 600, umaLinha: true }, { larguraPx: 600, umaLinha: true }], 9638);
  assert.ok(Math.abs(c[0] - c[1]) < 1 && Math.round(c[0] + c[1]) === 9638);
});

for (const [nome, fn] of testes) {
  try { await fn(); console.log("  ok   " + nome); }
  catch (e) { falhas++; console.log("  FALHOU " + nome + "\n         " + e.message); }
}
console.log(`\n${testes.length - falhas}/${testes.length} passaram`);
process.exit(falhas ? 1 : 0);
