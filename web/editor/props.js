// Painel de propriedades do clipe selecionado (ou do projeto, quando nada está selecionado).
import { h } from '../api.js';
import { valor, TRANSICOES, FONTES, PADRAO, SUAVES } from './compositor.js';
import { MODELOS_LEGENDA, aplicarModeloLegenda } from './modelos.js';
import { previaTransicao } from './previas.js';

const ROTULO = { x: 'Posição X', y: 'Posição Y', escala: 'Escala', rot: 'Rotação', opacidade: 'Opacidade' };
const PASSO = { x: 1, y: 1, escala: 0.01, rot: 1, opacidade: 0.01 };

// Movimentos prontos (deriva de câmera): viram quadros-chave no começo e no fim do clipe.
const MOVIMENTOS = [
  ['', 'Movimento pronto…'], ['nenhum', 'Parado'], ['aprox', 'Aproximar devagar'], ['afasta', 'Afastar devagar'],
  ['esqdir', 'Deriva para a direita'], ['diresq', 'Deriva para a esquerda'], ['sobe', 'Subir'], ['desce', 'Descer'], ['soco', 'Soco (aproxima rápido)'],
];
export function aplicarMovimento(clip, tipo, W = 1080) {
  const d = clip.duracao, kf = (clip.kf = clip.kf || {});
  delete kf.escala; delete kf.x; delete kf.y;
  const par = (p, a, b, e = 'linear') => { kf[p] = [{ t: 0, v: a, e: 'linear' }, { t: d, v: b, e }]; };
  const f = W * 0.045;
  if (tipo === 'aprox') par('escala', 1.02, 1.16);
  else if (tipo === 'afasta') par('escala', 1.16, 1.02);
  else if (tipo === 'esqdir') { clip.escala = 1.14; par('x', -f, f); }
  else if (tipo === 'diresq') { clip.escala = 1.14; par('x', f, -f); }
  else if (tipo === 'sobe') { clip.escala = 1.14; par('y', f, -f); }
  else if (tipo === 'desce') { clip.escala = 1.14; par('y', -f, f); }
  else if (tipo === 'soco') { kf.escala = [{ t: 0, v: 1.0, e: 'linear' }, { t: Math.min(0.35, d * 0.4), v: 1.18, e: 'sai' }, { t: d, v: 1.24, e: 'linear' }]; }
  else { clip.escala = 1; clip.x = 0; clip.y = 0; }
  if (!Object.keys(kf).length) delete clip.kf;
}

export function montarProps(ed, raiz) {
  let ultimoSel = undefined, ultimoTipo = null;

  // Campo que grava no histórico só quando a edição termina (um desfazer por ajuste).
  function campo(rot, entrada) { return h('label.campo', h('span', rot), entrada); }
  function ligar(el, ler, gravar, { aoVivo = true } = {}) {
    let antes = null;
    const aplicar = () => { if (antes == null) antes = ed.foto(); gravar(el.type === 'checkbox' ? el.checked : el.type === 'number' || el.type === 'range' ? (el.value === '' ? 0 : +el.value) : el.value); ed.pedirQuadro(); };
    if (aoVivo) el.addEventListener('input', aplicar);
    el.addEventListener('change', () => { aplicar(); const a = antes; antes = null; ed.marcar(a); });
    el._ler = ler;
    return el;
  }
  const num = (ler, gravar, o = {}) => ligar(h('input', { type: 'number', step: o.passo ?? 0.1, min: o.min, max: o.max, value: ler() }), ler, gravar);
  const faixa = (ler, gravar, o = {}) => ligar(h('input', { type: 'range', step: o.passo ?? 0.01, min: o.min ?? 0, max: o.max ?? 1, value: ler() }), ler, gravar);
  const cor = (ler, gravar) => ligar(h('input', { type: 'color', value: ler() || '#000000' }), ler, gravar);
  const caixa = (ler, gravar) => ligar(h('input', { type: 'checkbox', checked: !!ler() }), ler, gravar, { aoVivo: false });
  const escolha = (ler, gravar, opcoes) => ligar(h('select', opcoes.map(([v, t]) => h('option', { value: v, selected: String(ler()) === String(v) }, t))), ler, gravar, { aoVivo: false });
  const texto = (ler, gravar, linhas) => ligar(linhas ? h('textarea', { rows: linhas, value: ler() }) : h('input', { type: 'text', value: ler() }), ler, gravar);
  const grupo = (titulo, ...filhos) => h('fieldset', h('legend', titulo), filhos);

  function animavel(clip, prop) {
    const tl = () => Math.max(0, Math.min(clip.duracao, ed.t - clip.inicio));
    const ler = () => +valor(clip, prop, tl()).toFixed(3);
    const entrada = num(ler, (v) => ed.definir(clip, prop, v), { passo: PASSO[prop], ...(prop === 'opacidade' ? { min: 0, max: 1 } : {}) });
    entrada.dataset.anim = prop;
    const tem = () => clip.kf?.[prop]?.some((k) => Math.abs(k.t - tl()) < 0.04);
    const diamante = h('button.mini.kfb', { title: 'Quadro-chave: grava o valor neste instante. Com dois ou mais, o valor anima entre eles.' }, '◆');
    diamante.addEventListener('click', () => ed.mudar(() => {
      clip.kf = clip.kf || {}; const l = (clip.kf[prop] = clip.kf[prop] || []);
      const i = l.findIndex((k) => Math.abs(k.t - tl()) < 0.04);
      if (i >= 0) { const v = l[i].v; l.splice(i, 1); if (!l.length) { delete clip.kf[prop]; clip[prop] = v; } }
      else { l.push({ t: tl(), v: ler(), e: 'suave' }); l.sort((a, b) => a.t - b.t); }
      if (!Object.keys(clip.kf).length) delete clip.kf;
    }));
    diamante._atualiza = () => { diamante.classList.toggle('on', !!tem()); diamante.classList.toggle('tem', !!clip.kf?.[prop]?.length); };
    const pular = (dir) => h('button.mini', { title: dir < 0 ? 'Quadro-chave anterior' : 'Próximo quadro-chave', onclick: () => { const l = (clip.kf?.[prop] || []).map((k) => clip.inicio + k.t); const alvo = dir < 0 ? l.filter((t) => t < ed.t - 0.02).pop() : l.find((t) => t > ed.t + 0.02); if (alvo != null) ed.irPara(alvo); } }, dir < 0 ? '‹' : '›');
    return h('div.linha-anim', h('span', ROTULO[prop]), entrada, pular(-1), diamante, pular(1));
  }

  function editorPalavras(clip) {
    const leg = clip.legenda;
    const sem = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
    const caixaP = h('div.palavras');
    const pintar = () => {
      const marcadas = new Set((leg.destaques || []).map(sem));
      caixaP.replaceChildren(...leg.palavras.map((p, i) => {
        const el = h(`button.palavra${marcadas.has(sem(p.w)) ? '.dest' : ''}`, { title: 'Clique: destaque. Dois cliques: corrigir a palavra. Botão direito: ir até ela.' }, p.w);
        el.addEventListener('click', () => ed.mudar(() => { const k = sem(p.w); const l = new Set((leg.destaques || []).map(sem)); l.has(k) ? l.delete(k) : l.add(k); leg.destaques = [...l]; pintar(); }));
        el.addEventListener('dblclick', () => { const novo = prompt('Corrigir a palavra:', p.w); if (novo != null) ed.mudar(() => { if (novo.trim()) p.w = novo.trim(); else leg.palavras.splice(i, 1); pintar(); }); });
        el.addEventListener('contextmenu', (e) => { e.preventDefault(); ed.irPara(clip.inicio + p.s + 0.01); });
        return el;
      }));
    };
    pintar();
    return caixaP;
  }

  function construir() {
    const c = ed.clipe();
    const p = ed.projeto;
    if (!c) {
      raiz.replaceChildren(h('h3', 'Projeto'),
        grupo('Formato',
          campo('Tamanho', escolha(() => `${p.largura}x${p.altura}`, (v) => { const [w, a] = v.split('x').map(Number); p.largura = w; p.altura = a; }, [['1080x1920', 'Short vertical 9:16'], ['1080x1080', 'Quadrado 1:1'], ['1080x1350', 'Retrato 4:5'], ['1920x1080', 'Paisagem 16:9']])),
          campo('Quadros por segundo', escolha(() => p.fps, (v) => { p.fps = +v; }, [[24, '24'], [30, '30'], [60, '60']])),
          campo('Cor de fundo', cor(() => p.fundo || '#000000', (v) => { p.fundo = v; }))),
        h('p.dica', 'Selecione um clipe na linha do tempo ou na prévia para ver as propriedades dele.'),
        h('p.dica', 'Atalhos: Espaço toca, S divide, Delete apaga, Ctrl+D duplica, Ctrl+Z desfaz, setas andam quadro a quadro, Ctrl+rolagem dá zoom na linha do tempo. Segure Alt ao arrastar para desligar o ímã.'));
      return;
    }
    const visual = c.tipo !== 'audio';
    const m = p.midia.find((x) => x.id === c.midia);
    const partes = [h('h3', { video: 'Vídeo', imagem: 'Imagem', audio: 'Áudio', texto: 'Texto', legenda: 'Legenda', cor: 'Cor' }[c.tipo])];

    partes.push(grupo('Tempo',
      campo('Início (s)', num(() => +c.inicio.toFixed(3), (v) => { c.inicio = Math.max(0, v); }, { passo: 0.05, min: 0 })),
      campo('Duração (s)', num(() => +c.duracao.toFixed(3), (v) => { c.duracao = Math.max(0.1, v); }, { passo: 0.05, min: 0.1 })),
      'velocidade' in c ? campo('Velocidade', num(() => c.velocidade || 1, (v) => { const nova = Math.min(4, Math.max(0.25, v || 1)); c.duracao = c.duracao * (c.velocidade || 1) / nova; c.velocidade = nova; }, { passo: 0.05, min: 0.25, max: 4 })) : null,
      'corte' in c ? campo('Começa em (s da mídia)', num(() => +(c.corte || 0).toFixed(3), (v) => { c.corte = Math.max(0, v); }, { passo: 0.05, min: 0 })) : null));

    if (c.tipo === 'texto') {
      const t = c.texto;
      partes.push(grupo('Texto', campo('Conteúdo', texto(() => t.conteudo, (v) => { t.conteudo = v; }, 3))));
    }
    if (c.tipo === 'legenda') {
      const l = c.legenda;
      const modelo = h('select', h('option', { value: '' }, 'Modelo pronto…'), MODELOS_LEGENDA.map((m) => h('option', { value: m.id, selected: l.modelo === m.id }, m.nome)));
      modelo.addEventListener('change', () => { if (modelo.value) ed.mudar(() => aplicarModeloLegenda(c, modelo.value, p.largura)); });
      partes.push(grupo('Legenda',
        campo('Modelo', modelo),
        campo('Palavras por vez', num(() => l.porVez || 2, (v) => { l.porVez = Math.max(1, Math.round(v)); }, { passo: 1, min: 1, max: 8 })),
        campo('Cor do destaque', cor(() => l.corDestaque || '#ffd60a', (v) => { l.corDestaque = v; })),
        campo('Cor da palavra falada', cor(() => l.corAtiva || c.texto.cor || '#ffffff', (v) => { l.corAtiva = v; })),
        campo('Pulinho ao entrar', caixa(() => l.pop !== false, (v) => { l.pop = v; })),
        h('p.dica', 'Clique nas palavras que devem ficar na cor de destaque:'),
        editorPalavras(c)));
    }
    if (c.tipo === 'texto' || c.tipo === 'legenda') {
      const t = c.texto;
      partes.push(grupo('Estilo do texto',
        campo('Fonte', escolha(() => t.fonte, (v) => { t.fonte = v; }, FONTES)),
        campo('Tamanho', num(() => t.tamanho, (v) => { t.tamanho = Math.max(10, v); }, { passo: 2, min: 10 })),
        campo('Cor', cor(() => t.cor, (v) => { t.cor = v; })),
        campo('Contorno', num(() => t.contorno || 0, (v) => { t.contorno = Math.max(0, v); }, { passo: 1, min: 0 })),
        campo('Cor do contorno', cor(() => t.corContorno || '#000000', (v) => { t.corContorno = v; })),
        campo('Sombra', num(() => t.sombra || 0, (v) => { t.sombra = Math.max(0, v); }, { passo: 2, min: 0 })),
        campo('Caixa alta', caixa(() => t.caixaAlta, (v) => { t.caixaAlta = v; })),
        c.tipo === 'texto' ? campo('Fundo', escolha(() => t.fundo || '', (v) => { t.fundo = v; }, [['', 'Sem fundo'], ['#000000cc', 'Preto'], ['#ffffffee', 'Branco'], ['#ffd60a', 'Amarelo'], ['#ff3b4e', 'Vermelho'], ['#1e6bff', 'Azul']])) : null,
        c.tipo === 'texto' ? campo('Alinhamento', escolha(() => t.alinhamento || 'centro', (v) => { t.alinhamento = v; }, [['centro', 'Centro'], ['esquerda', 'Esquerda'], ['direita', 'Direita']])) : null));
    }
    if (c.tipo === 'cor') {
      partes.push(grupo('Cor',
        campo('Cor de cima', cor(() => c.cor, (v) => { c.cor = v; })),
        campo('Degradê', caixa(() => !!c.cor2, (v) => { c.cor2 = v ? (c.cor2 || '#3b1d5e') : ''; })),
        campo('Cor de baixo', cor(() => c.cor2 || c.cor, (v) => { c.cor2 = v; })),
        campo('Largura (0 a 1)', num(() => c.larguraRel ?? 1, (v) => { c.larguraRel = Math.max(0.01, v); }, { passo: 0.01, min: 0.01, max: 2 })),
        campo('Altura (0 a 1)', num(() => c.alturaRel ?? 1, (v) => { c.alturaRel = Math.max(0.01, v); }, { passo: 0.01, min: 0.01, max: 2 })),
        campo('Cantos', num(() => c.raio || 0, (v) => { c.raio = Math.max(0, v); }, { passo: 2, min: 0 }))));
    }
    if (visual) {
      const mov = h('select', MOVIMENTOS.map(([v, t]) => h('option', { value: v }, t)));
      mov.addEventListener('change', () => { if (mov.value) ed.mudar(() => aplicarMovimento(c, mov.value, p.largura)); });
      partes.push(grupo('Posição e animação',
        (c.tipo === 'video' || c.tipo === 'imagem') ? campo('Encaixe', escolha(() => c.ajuste || 'cobrir', (v) => { c.ajuste = v; }, [['cobrir', 'Preencher a tela'], ['conter', 'Mostrar inteiro']])) : null,
        ['x', 'y', 'escala', 'rot', 'opacidade'].map((pr) => animavel(c, pr)),
        campo('Movimento', mov),
        h('div.linha-botoes',
          h('button.botao.pequeno', { onclick: () => ed.mudar(() => { delete c.kf; Object.assign(c, PADRAO, c.tipo === 'legenda' ? { y: 480 } : {}); }) }, 'Zerar'),
          h('button.botao.pequeno', { title: 'Curva do trecho que termina no quadro-chave seguinte', onclick: () => ed.mudar(() => { const ordem = Object.keys(SUAVES); for (const l of Object.values(c.kf || {})) for (const k of l) k.e = ordem[(ordem.indexOf(k.e) + 1) % ordem.length]; }) }, `Curva: ${Object.values(c.kf || {})[0]?.[1]?.e || 'suave'}`))));
      const tr = (lado) => {
        const o = () => (c[lado] = c[lado] || { tipo: 'nenhuma', dur: 0.35 });
        // A prévia mostra a transição escolhida em laço e troca junto com a caixa de seleção.
        const caixaPrevia = h('div.previa-prop', previaTransicao(c[lado]?.tipo || 'nenhuma', lado));
        const sel = escolha(() => c[lado]?.tipo || 'nenhuma', (v) => { o().tipo = v; caixaPrevia.replaceChildren(previaTransicao(v, lado)); }, TRANSICOES);
        return [h('div.linha-previa', caixaPrevia, h('div', campo(lado === 'entrada' ? 'Entrada' : 'Saída', sel),
          campo('Duração (s)', num(() => c[lado]?.dur ?? 0.35, (v) => { o().dur = Math.max(0.03, v); }, { passo: 0.05, min: 0.03, max: 3 }))))];
      };
      partes.push(grupo('Transições', tr('entrada'), tr('saida')));
      const f = () => (c.filtros = c.filtros || {});
      const fx = (rot, k, min, max, padrao) => campo(rot, faixa(() => c.filtros?.[k] ?? padrao, (v) => { f()[k] = v; }, { min, max, passo: (max - min) / 200 }));
      partes.push(grupo('Filtros',
        fx('Brilho', 'brilho', 0.3, 1.7, 1), fx('Contraste', 'contraste', 0.3, 1.9, 1), fx('Saturação', 'saturacao', 0, 2.4, 1),
        fx('Matiz', 'matiz', 0, 360, 0), fx('Sépia', 'sepia', 0, 1, 0), fx('Desfoque', 'desfoque', 0, 40, 0),
        h('button.botao.pequeno', { onclick: () => ed.mudar(() => { delete c.filtros; }) }, 'Limpar filtros')));
    }
    if (c.tipo === 'audio' || (c.tipo === 'video' && m?.temAudio)) {
      partes.push(grupo('Som',
        campo('Volume', faixa(() => c.volume ?? 1, (v) => { c.volume = v; }, { min: 0, max: 1 })),
        campo('Sobe em (s)', num(() => c.fadeIn || 0, (v) => { c.fadeIn = Math.max(0, v); }, { passo: 0.1, min: 0 })),
        campo('Some em (s)', num(() => c.fadeOut || 0, (v) => { c.fadeOut = Math.max(0, v); }, { passo: 0.1, min: 0 }))));
    }
    raiz.replaceChildren(...partes.filter(Boolean));
  }

  // Atualiza só os valores que dependem do tempo (campos animáveis) sem refazer o painel.
  function refrescar() {
    for (const el of raiz.querySelectorAll('input[data-anim]')) if (document.activeElement !== el) el.value = el._ler();
    for (const b of raiz.querySelectorAll('.kfb')) b._atualiza?.();
  }
  let assinatura = '';
  ed.ouvintes.add(() => {
    const c = ed.clipe();
    // Refaz o painel quando muda a seleção ou a estrutura; senão só atualiza valores.
    const nova = `${ed.sel}|${c?.tipo}|${c?.legenda?.palavras?.length}|${Object.keys(c?.kf || {}).join()}|${!!c?.cor2}|${ed.historico.length}|${ed.futuro.length}`;
    const focoDentro = raiz.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
    if (nova !== assinatura && !focoDentro) { assinatura = nova; construir(); }
    else if (ultimoSel !== ed.sel || ultimoTipo !== c?.tipo) { assinatura = nova; construir(); }
    ultimoSel = ed.sel; ultimoTipo = c?.tipo;
    refrescar();
  });
  ed._aoTempoProps = refrescar;
  construir();
}
