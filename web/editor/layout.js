// Tamanho dos painéis do Editor: arraste a borda do painel de abas e do painel de propriedades (para os lados)
// e o topo da linha do tempo (para cima/baixo). Duplo clique numa alça volta ao tamanho padrão. Fica salvo.
const CHAVE = 'ss.edLayout';
const PADRAO = { esq: 280, dir: 300, linha: 280 };
const LIM = { esq: [200, 620], dir: [220, 560], linha: [130, 0.72] }; // linha: até 72% da altura do editor

const ler = () => { try { return { ...PADRAO, ...JSON.parse(localStorage.getItem(CHAVE) || '{}') }; } catch { return { ...PADRAO }; } };
const gravar = (v) => { try { localStorage.setItem(CHAVE, JSON.stringify(v)); } catch { /* sem armazenamento */ } };

export function ligarLayout(editor) {
  const meio = editor.querySelector('.ed-meio');
  const esq = meio.querySelector('.painel.esq'), dir = meio.querySelector('.painel.dir');
  const linha = editor.querySelector('.linha');
  const tam = ler();
  const aplicar = () => {
    editor.style.setProperty('--w-esq', tam.esq + 'px');
    editor.style.setProperty('--w-dir', tam.dir + 'px');
    editor.style.setProperty('--h-linha', tam.linha + 'px');
  };
  aplicar();

  const alca = (classe, titulo) => { const a = document.createElement('div'); a.className = 'ed-alca ' + classe; a.title = titulo + ' (duplo clique: tamanho padrão)'; editor.append(a); return a; };
  const aEsqDoPalco = alca('v', 'Arraste para os lados para mudar a largura do painel');
  const aDirDoPalco = alca('v', 'Arraste para os lados para mudar a largura do painel');
  const aLinha = alca('h', 'Arraste para cima ou para baixo para mudar a altura da linha do tempo');

  // posiciona as alças no vão entre os painéis (o painel de abas pode estar à esquerda ou à direita)
  const posicionar = () => {
    if (!editor.isConnected) return;
    const e = editor.getBoundingClientRect(), m = meio.getBoundingClientRect(), l = linha.getBoundingClientRect();
    const visEsq = meio.classList.contains('painel-a-direita') ? dir : esq; // painel que está à esquerda do palco
    const visDir = visEsq === esq ? dir : esq;
    const r1 = visEsq.getBoundingClientRect(), r2 = visDir.getBoundingClientRect();
    Object.assign(aEsqDoPalco.style, { left: `${r1.right - e.left + 1}px`, top: `${m.top - e.top}px`, height: `${m.height}px` });
    Object.assign(aDirDoPalco.style, { left: `${r2.left - e.left - 9}px`, top: `${m.top - e.top}px`, height: `${m.height}px` });
    Object.assign(aLinha.style, { top: `${l.top - e.top - 9}px`, left: `${l.left - e.left}px`, width: `${l.width}px` });
    aEsqDoPalco.dataset.painel = visEsq === esq ? 'esq' : 'dir';
    aDirDoPalco.dataset.painel = visDir === esq ? 'esq' : 'dir';
  };
  const ro = new ResizeObserver(() => posicionar());
  ro.observe(editor); ro.observe(meio); ro.observe(linha);
  new MutationObserver(() => requestAnimationFrame(posicionar)).observe(meio, { attributes: true, attributeFilter: ['class'] });
  requestAnimationFrame(posicionar);

  const limitar = (k, v) => {
    const [a, b] = LIM[k];
    const max = b < 1 ? editor.getBoundingClientRect().height * b : b;
    return Math.round(Math.max(a, Math.min(max, v)));
  };
  const arrastar = (el, aoMover, chave) => {
    el.addEventListener('pointerdown', (ev) => {
      ev.preventDefault(); try { el.setPointerCapture(ev.pointerId); } catch { /* ponteiro já solto */ } el.classList.add('ativa'); document.body.classList.add('redimensionando');
      const mover = (e) => { aoMover(e); aplicar(); posicionar(); };
      const soltar = () => { el.removeEventListener('pointermove', mover); el.removeEventListener('pointerup', soltar); el.classList.remove('ativa'); document.body.classList.remove('redimensionando'); gravar(tam); window.dispatchEvent(new Event('resize')); };
      el.addEventListener('pointermove', mover); el.addEventListener('pointerup', soltar);
    });
    el.addEventListener('dblclick', () => { const k = chave(); tam[k] = PADRAO[k]; aplicar(); gravar(tam); requestAnimationFrame(posicionar); window.dispatchEvent(new Event('resize')); });
  };
  arrastar(aEsqDoPalco, (e) => { const k = aEsqDoPalco.dataset.painel; tam[k] = limitar(k, e.clientX - meio.getBoundingClientRect().left); }, () => aEsqDoPalco.dataset.painel);
  arrastar(aDirDoPalco, (e) => { const k = aDirDoPalco.dataset.painel; tam[k] = limitar(k, meio.getBoundingClientRect().right - e.clientX); }, () => aDirDoPalco.dataset.painel);
  // linha do tempo: cresce o quanto o mouse subiu desde o começo do arraste
  let inicioY = 0, inicioH = 0;
  aLinha.addEventListener('pointerdown', (e) => { inicioY = e.clientY; inicioH = linha.getBoundingClientRect().height; }, true);
  arrastar(aLinha, (e) => { tam.linha = limitar('linha', inicioH + (inicioY - e.clientY)); }, () => 'linha');

  return () => ro.disconnect();
}
