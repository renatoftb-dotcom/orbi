// Segunda leitura do IFC, para conferir a do VICKE (src/modules/ifc-conferencia.jsx).
// Roda fora da tela (Web Worker) e usa a biblioteca web-ifc (MPL-2.0, ThatOpen),
// que não tem nada a ver com o leitor do VICKE: se os dois concordam, está certo.
// Recebe { arquivo: Blob, transf: { giro, cx, cy }, z00 } e devolve as peças já nos
// eixos do desenho (x, y da planta; z = altura do piso do primeiro pavimento).
"use strict";
const IC_CLASSES = ["IFCWALL", "IFCWALLSTANDARDCASE", "IFCWALLELEMENTEDCASE", "IFCCURTAINWALL", "IFCPLATE", "IFCMEMBER", "IFCSLAB", "IFCROOF", "IFCDOOR", "IFCWINDOW", "IFCCOLUMN", "IFCBEAM", "IFCBUILDINGELEMENTPROXY", "IFCGEOGRAPHICELEMENT", "IFCSITE"];
const IC_ESQ_SOLTA = (n) => /esquadria|caixilho|painel|panel|\bfolha|vidro|glass|glazing|vitr[oô]|veneziana/i.test(n) && !/\bbox\b|espelho|mirror|mesa|arm[aá]rio|cristaleira|m[oó]vel|estante|corrim[aã]o|\btv\b|quadro|coifa|forno|cooktop|puxador|ferragem|soleira|pingadeira|guarni[cç]|ripad|\bmdf\b|forro|lumin|cobog|piscina|porta.?retrato|tapete|adega|geladeira|refriger/i.test(n);
function icExtrair(api, W, bytes, transf, z00) {
  const m = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: false }), pecas = [], info = new Map(), ids = [];
  try {
    for (const c of IC_CLASSES) {
      if (W[c] == null) continue; const l = api.GetLineIDsWithType(m, W[c]);
      for (let k = 0; k < l.size(); k++) {
        const id = l.get(k); let n = ""; try { const e = api.GetLine(m, id); n = String((e && e.Name && e.Name.value) || ""); } catch (x) { n = ""; }
        // dos objetos soltos (árvore, móvel, tapete) só interessam o terreno e a esquadria desmontada (folha, painel de vidro)
        if ((c === "IFCBUILDINGELEMENTPROXY" || c === "IFCGEOGRAPHICELEMENT") && !IC_ESQ_SOLTA(n) && (!/topogr|toposol|terreno|\blote\b/i.test(n) || /entorno|vizinh/i.test(n))) continue;
        info.set(id, { t: c, n }); ids.push(id);
      }
    }
    const cg = Math.cos(-(transf.giro || 0)), sg = Math.sin(-(transf.giro || 0));
    api.StreamMeshes(m, ids, (mesh) => {
      const gs = mesh.geometries, partes = []; let nv = 0, ni = 0;
      for (let k = 0; k < gs.size(); k++) {
        const pg = gs.get(k), g = api.GetGeometry(m, pg.geometryExpressID), v = api.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize()), ix = api.GetIndexArray(g.GetIndexData(), g.GetIndexDataSize());
        partes.push([v, ix, pg.flatTransformation]); nv += v.length / 6; ni += ix.length; if (g.delete) g.delete();
      }
      if (!ni) return;
      const V = new Float32Array(nv * 3), I = new Uint32Array(ni); let pv = 0, pi = 0;
      for (const [v, ix, M] of partes) {
        // a planta do VICKE é espelhada em y: troca a volta do triângulo para a face continuar olhando para fora
        for (let k = 0; k + 2 < ix.length; k += 3) { I[pi++] = ix[k] + pv; I[pi++] = ix[k + 2] + pv; I[pi++] = ix[k + 1] + pv; }
        for (let k = 0; k < v.length; k += 6) {
          // a biblioteca entrega y para cima; volta para os eixos do IFC (z para cima)
          const a = v[k], b = v[k + 1], c = v[k + 2], X = M[0] * a + M[4] * b + M[8] * c + M[12], Y = M[1] * a + M[5] * b + M[9] * c + M[13], Z = M[2] * a + M[6] * b + M[10] * c + M[14];
          const dx = X - transf.cx, dy = -Z - transf.cy; V[pv * 3] = dx * cg - dy * sg; V[pv * 3 + 1] = -(dx * sg + dy * cg); V[pv * 3 + 2] = Y - z00; pv++;
        }
      }
      const e = info.get(mesh.expressID); pecas.push({ id: mesh.expressID, t: e ? e.t : "", n: e ? e.n : "", v: V, i: I });
    });
  } finally { try { api.CloseModel(m); } catch (x) { /* já fechado */ } }
  // parede cortina que o programa exportou sem geometria nenhuma
  const comMalha = new Set(pecas.map((p) => p.id)); for (const [id, e] of info) if (e.t === "IFCCURTAINWALL" && !comMalha.has(id)) pecas.push({ id, t: "CORTINA_VAZIA", n: e.n, v: new Float32Array(0), i: new Uint32Array(0) });
  return pecas;
}
if (typeof importScripts === "function") {
  let pronto = null;
  const preparar = () => { if (!pronto) pronto = (async () => { importScripts("web-ifc-api-iife.js"); const api = new WebIFC.IfcAPI(); await api.Init((p) => new URL(p, self.location.href).href, true); api.SetLogLevel(WebIFC.LogLevel.LOG_LEVEL_OFF); return api; })(); return pronto; };
  self.onmessage = async (ev) => {
    try {
      const { arquivo, transf, z00 } = ev.data, api = await preparar(), bytes = new Uint8Array(await arquivo.arrayBuffer());
      const pecas = icExtrair(api, WebIFC, bytes, transf, z00);
      self.postMessage({ ok: true, pecas }, pecas.flatMap((p) => [p.v.buffer, p.i.buffer]));
    } catch (e) { self.postMessage({ ok: false, erro: String((e && e.message) || e) }); }
  };
}
