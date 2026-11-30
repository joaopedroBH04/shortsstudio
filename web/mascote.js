// Claquetinha, o mascote do ShortsStudio: duas camadas (corpo e claquete) + olhos desenhados por cima,
// para piscar, olhar em volta e bater a claquete. Humores: 'parado', 'trabalhando', 'feliz', 'erro'.
// As camadas saem de web/mascote/ (recortadas de claquetinha.png em 512 px).

// Posições na arte (em % do quadrado): olhos e a dobradiça da claquete.
const OLHOS = [{ x: 32.67, y: 54.15 }, { x: 51.08, y: 54.15 }];
const OLHO_L = 5.6, OLHO_A = 9.2;

/** Cria o mascote. tamanho em px; humor muda o jeito de se mexer; fala = balãozinho opcional. */
export function mascote({ tamanho = 64, humor = 'parado', fala = '', titulo = 'Claquetinha' } = {}) {
  const el = document.createElement('div');
  el.className = `claquetinha humor-${humor}`;
  el.style.setProperty('--tam', tamanho + 'px');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', titulo);
  el.innerHTML = `<div class="cq-corpo-mov">
      <img class="cq-corpo" src="/mascote/corpo.png" alt="" draggable="false">
      <div class="cq-olhos">${OLHOS.map((o) => `<i class="cq-olho" style="left:${o.x - OLHO_L / 2}%;top:${o.y - OLHO_A / 2}%;width:${OLHO_L}%;height:${OLHO_A}%"></i>`).join('')}</div>
      <i class="cq-boca-tapa"></i><i class="cq-boca-triste"></i>
      <img class="cq-tampa" src="/mascote/tampa.png" alt="" draggable="false">
    </div>${fala ? `<span class="cq-fala"></span>` : ''}`;
  if (fala) el.querySelector('.cq-fala').textContent = fala;
  // olhar em volta de vez em quando (deslocamento pequeno dos olhos)
  const olhos = el.querySelector('.cq-olhos');
  const olhar = () => {
    if (!el.isConnected) return;
    const dx = humor === 'trabalhando' ? (Math.random() - 0.5) * 3 : (Math.random() - 0.5) * 5;
    const dy = humor === 'trabalhando' ? 1.5 : (Math.random() - 0.5) * 2.5;
    olhos.style.transform = `translate(${dx}%, ${dy}%)`;
    setTimeout(olhar, 1400 + Math.random() * 2600);
  };
  setTimeout(olhar, 800 + Math.random() * 1500);
  // um pequeno atraso aleatório para vários mascotes na tela não piscarem juntos
  el.style.setProperty('--atraso', (-Math.random() * 4).toFixed(2) + 's');
  el.mudar = (novo) => { el.classList.remove(`humor-${humor}`); humor = novo; el.classList.add(`humor-${novo}`); };
  el.falar = (t) => { let b = el.querySelector('.cq-fala'); if (!t) { b?.remove(); return; } if (!b) { b = document.createElement('span'); b.className = 'cq-fala'; el.append(b); } b.textContent = t; };
  return el;
}

/** Pergunta antes de apagar: Claquetinha triste com uma nuvem de chuva em cima. Resolve true se confirmar. */
export function confirmarTriste({ titulo = 'Apagar mesmo?', texto = '', nome = '', botao = 'Apagar', cancelar = 'Não, deixa' } = {}) {
  return new Promise((resolve) => {
    const fundo = document.createElement('div');
    fundo.className = 'modal cq-confirma';
    const caixa = document.createElement('div');
    caixa.className = 'caixa cq-confirma-caixa';
    caixa.setAttribute('role', 'alertdialog'); caixa.setAttribute('aria-modal', 'true'); caixa.setAttribute('aria-label', titulo);
    const cena = document.createElement('div'); cena.className = 'cq-cena-triste';
    // nuvem + gotas (desenhadas em SVG; as gotas caem em CSS)
    cena.innerHTML = `<svg class="cq-nuvem" viewBox="0 0 120 60" aria-hidden="true"><path d="M30 50h62a18 18 0 0 0 2-35.9A26 26 0 0 0 45 12a20 20 0 0 0-15 38z" fill="#5B6270" stroke="#3B404A" stroke-width="3"/><path d="M42 20a14 14 0 0 1 20-4" stroke="#7C8492" stroke-width="3" fill="none" stroke-linecap="round"/></svg>
      <div class="cq-chuva" aria-hidden="true">${Array.from({ length: 9 }, (_, i) => `<i style="left:${8 + i * 10}%;animation-delay:${(i * 0.37) % 1}s;animation-duration:${0.7 + (i % 3) * 0.12}s"></i>`).join('')}</div>`;
    cena.append(mascote({ tamanho: 120, humor: 'triste', titulo: 'Claquetinha triste' }));
    const h2 = document.createElement('h2'); h2.textContent = titulo;
    const p = document.createElement('p'); p.className = 'cq-confirma-texto';
    if (nome) { const b = document.createElement('b'); b.textContent = `"${nome}"`; p.append(b, document.createElement('br')); }
    p.append(texto);
    const linha = document.createElement('div'); linha.className = 'linha-botoes cq-confirma-botoes';
    const bNao = document.createElement('button'); bNao.className = 'botao primario'; bNao.textContent = cancelar;
    const bSim = document.createElement('button'); bSim.className = 'botao perigo'; bSim.textContent = botao;
    linha.append(bSim, bNao);
    caixa.append(cena, h2, p, linha); fundo.append(caixa); document.body.append(fundo);
    const fim = (v) => { window.removeEventListener('keydown', tecla); fundo.classList.add('saindo'); setTimeout(() => fundo.remove(), 180); resolve(v); };
    const tecla = (e) => { if (e.key === 'Escape') fim(false); };
    window.addEventListener('keydown', tecla);
    fundo.addEventListener('click', (e) => { if (e.target === fundo) fim(false); });
    bNao.addEventListener('click', () => fim(false));
    bSim.addEventListener('click', () => fim(true));
    bNao.focus(); // o padrão é NÃO apagar
  });
}

/** Coloca o mascote nos lugares de espera e de vazio do app inteiro (carregando, listas vazias, painel de processos). */
export function espalharMascote() {
  const enfeitar = (raiz) => {
    for (const c of raiz.querySelectorAll?.('p.carregando:not([data-cq]), .carregando:not([data-cq])') || []) { c.dataset.cq = '1'; c.prepend(mascote({ tamanho: 40, humor: 'trabalhando' })); }
    for (const v of raiz.querySelectorAll?.('.vazio:not([data-cq])') || []) { v.dataset.cq = '1'; v.prepend(mascote({ tamanho: 72, humor: 'parado' })); }
    for (const p of raiz.querySelectorAll?.('.proc:not([data-cq])') || []) {
      p.dataset.cq = '1';
      const m = mascote({ tamanho: 38, humor: 'trabalhando' });
      p.querySelector('.proc-topo')?.prepend(m);
      // fica feliz quando termina, triste quando falha
      new MutationObserver(() => { if (p.classList.contains('ok')) m.mudar('feliz'); else if (p.classList.contains('falhou')) m.mudar('erro'); }).observe(p, { attributes: true, attributeFilter: ['class'] });
    }
  };
  enfeitar(document);
  new MutationObserver((muds) => { for (const m of muds) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches?.('.carregando, .vazio, .proc')) enfeitar(n.parentNode || document); else enfeitar(n); } })
    .observe(document.body, { childList: true, subtree: true });
}
