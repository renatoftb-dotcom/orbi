// ═══════════════════════════════════════════════════════════════
// CAMPOS SEMPRE ALINHADOS — vale para o sistema inteiro
//
// Numa linha de formulário, quando um rótulo quebra em duas linhas o campo
// dele desce e fica torto em relação ao vizinho. Aqui se corrige na origem,
// para qualquer tela: a célula de rótulo mais curto ganha o espaço que falta
// em cima, e os campos da mesma linha ficam na mesma altura.
//
// Só mexe em célula de grade (grid) ou de linha flex que tenha um campo com
// rótulo em cima, e só quando há diferença. Nada a fazer nos módulos.
// ═══════════════════════════════════════════════════════════════

const CAMPO = [
  'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=color])',
  'select', 'textarea', '[role=combobox]', 'button[aria-haspopup=listbox]',
  '[data-vk-campo]',
].join(',')

let mexidas = []          // [{ el, antes }] — células que ganharam espaço
let grades = new Set()    // grades observadas, para refazer quando mudam de largura
let obsTamanho = null

const emLinha = (cs) => cs.display.endsWith('grid') || (cs.display.endsWith('flex') && cs.flexDirection.startsWith('row'))

// a célula do campo: o primeiro ancestral, com rótulo em cima, que divide a linha com
// outro campo (dois campos lado a lado sob um rótulo só — de/até — são uma célula)
function celulaDe(campo) {
  let el = campo
  for (let k = 0; k < 6 && el.parentElement && el.parentElement !== document.body; k++) {
    const pai = el.parentElement
    if (pai.children.length > 1 && emLinha(getComputedStyle(pai))) {
      let n = 0
      for (const f of pai.children) if ((f.matches(CAMPO) || f.querySelector(CAMPO)) && ++n > 1) { if (el !== campo && campo.getBoundingClientRect().top - el.getBoundingClientRect().top >= 8) return el; break }
    }
    el = pai
  }
  return null
}

export function alinharCampos(raiz = document) {
  for (const { el, antes } of mexidas) el.style.paddingTop = antes
  mexidas = []
  const porGrade = new Map()
  for (const campo of raiz.querySelectorAll(CAMPO)) {
    const cel = celulaDe(campo); if (!cel) continue
    const g = cel.parentElement; if (!porGrade.has(g)) porGrade.set(g, new Map())
    const m = porGrade.get(g); if (!m.has(cel)) m.set(cel, []); m.get(cel).push(campo)
  }
  const mudar = []
  for (const [g, celulas] of porGrade) {
    if (!/^(normal|stretch|start|flex-start|self-start)$/.test(getComputedStyle(g).alignItems)) continue
    const itens = []
    for (const [el, campos] of celulas) {
      const r = el.getBoundingClientRect(); if (!r.height) continue
      const tops = campos.map((c) => c.getBoundingClientRect()).filter((q) => q.height).map((q) => q.top)
      // um campo só (ou vários lado a lado) com rótulo em cima; cartão com vários campos empilhados não é célula
      if (!tops.length || Math.max(...tops) - Math.min(...tops) > 2) continue
      const d = tops[0] - r.top; if (d < 8 || d > 110) continue
      itens.push({ el, top: r.top, d })
    }
    for (const a of itens) {
      const falta = Math.max(...itens.filter((b) => Math.abs(b.top - a.top) < 2).map((b) => b.d)) - a.d
      if (falta > 0.9 && falta < 70) mudar.push([a.el, falta])
    }
  }
  for (const [el, falta] of mudar) {
    const antes = el.style.paddingTop
    mexidas.push({ el, antes }); el.style.paddingTop = `${(parseFloat(getComputedStyle(el).paddingTop) || 0) + falta}px`
  }
  if (obsTamanho) {
    for (const g of grades) if (!porGrade.has(g)) obsTamanho.unobserve(g)
    for (const g of porGrade.keys()) if (!grades.has(g)) obsTamanho.observe(g)
    grades = new Set(porGrade.keys())
  }
  return mudar.length
}

// refaz quando a tela muda: antes de pintar, e no máximo a cada 150 ms
export function manterCamposAlinhados() {
  if (typeof MutationObserver === 'undefined') return
  let ultimo = 0, marcado = false
  const rodar = () => { marcado = false; ultimo = performance.now(); try { alinharCampos() } catch (e) { console.error('[vicke] alinhar campos:', e) } }
  const pedir = () => {
    if (marcado) return; marcado = true
    const espera = 150 - (performance.now() - ultimo)
    if (espera <= 0) requestAnimationFrame(rodar); else setTimeout(() => requestAnimationFrame(rodar), espera)
  }
  if (typeof ResizeObserver !== 'undefined') obsTamanho = new ResizeObserver(pedir)
  new MutationObserver(pedir).observe(document.body, { childList: true, subtree: true, characterData: true })
  window.addEventListener('resize', pedir)
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(pedir)
  pedir()
}
