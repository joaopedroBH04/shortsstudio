// Criar com IA: tema → roteiro → voz → cenas → montagem. Cada etapa pode ser feita à mão ou pelo modelo escolhido.
import { api, h, aviso, tarefa, acompanhar, enviarArquivo, fmtTempo, processo, comProcesso, fmtTokens } from './api.js';
import { conexoes, seletor, seletorDeVoz } from './provedores.js';
import { montar } from './montar.js';
import { garantirRequisitos } from './guia.js';
import { MODELOS_LEGENDA } from './editor/modelos.js';

const nomeModelo = (m) => ({ haiku: 'Haiku 5.5', sonnet: 'Sonnet 5.5', opus: 'Opus 5.5', fable: 'Fable 5.2' }[m] || m || '—');

export async function abrirCriar(tela, id) {
  let projeto = await api(`/projetos/${id}`);
  let c;
  try { c = await conexoes(true); } catch (e) { tela.replaceChildren(h('div.pagina', h('h1', 'Criar com IA'), h('p.erro', 'As conexões não carregaram: ' + e.message))); return; }
  const sinal = { cancelado: false };
  const recarregar = async () => { projeto = await api(`/projetos/${id}`); };
  const salvar = async () => { await api(`/projetos/${id}`, { metodo: 'PUT', corpo: projeto }); };

  const logEl = h('pre.log.alto');
  const log = (l) => { logEl.textContent += (logEl.textContent ? '\n' : '') + l; logEl.scrollTop = logEl.scrollHeight; };
  const ocupar = async (botao, fn) => {
    const rot = botao.textContent; botao.disabled = true; botao.textContent = 'Trabalhando…';
    try { await fn(); } catch (e) { aviso(e.message, 'erro', 9000); log('✗ ' + e.message); throw e; } finally { botao.disabled = false; botao.textContent = rot; }
  };

  // ---------- 1. roteiro ----------
  const tema = h('textarea', { rows: 2, placeholder: 'Ex.: Nesse mundo, todo mundo nasce com um relógio que mostra quantos abraços ainda vai receber', value: projeto.roteiro?.tema || '' });
  const preRoteiro = h('textarea', { rows: 4, placeholder: 'Opcional: a linha da história (premissa, problema, virada). Vem pronta ao escolher uma das 20 histórias; o roteiro segue essa linha.', value: projeto.roteiro?.preRoteiro || '' });
  const links = h('textarea', { rows: 2, placeholder: 'Opcional: cole um ou mais links (um por linha) de notícia, artigo ou Wikipédia. A IA lê e escreve o roteiro só com o que está neles.', value: projeto.roteiro?.links || '' });
  const tipo = h('select', c.tiposConteudo.map((t) => h('option', { value: t.id }, t.nome)));
  const segundos = h('select', [[30, '30 s'], [45, '45 s'], [60, '1 min'], [90, '1 min 30'], [150, '2 min 30']].map(([v, t]) => h('option', { value: v, selected: v === 60 }, t)));
  // Tempo mínimo: o roteiro é esticado (pela IA) até a narração durar pelo menos isso.
  const minimoSel = h('select', { title: 'Se o roteiro sair curto, a IA estica a história (mais detalhes, uma complicação a mais) até dar esse tempo narrado.' },
    [[0, 'Sem mínimo'], [30, '30 s'], [45, '45 s'], [60, '1 min'], [75, '1 min 15'], [90, '1 min 30'], [120, '2 min'], [150, '2 min 30'], [180, '3 min']].map(([v, t]) => h('option', { value: v }, t)));
  const cta = h('input', { type: 'text', placeholder: 'Sem chamada no fim', title: 'Última frase do vídeo, para o público comentar. Muda sozinha com o tipo; você pode reescrever.' });
  let ctaEditada = false;
  cta.addEventListener('input', () => { ctaEditada = true; });
  let ppm = 155; // palavras por minuto da voz (o servidor devolve o medido nas suas narrações)
  const comSistema = h('input', { type: 'checkbox' });
  // História real, curiosidade e resumo: pesquisa na web nomes, lugares, datas e números antes de escrever
  const pesqWeb = h('input', { type: 'checkbox', checked: true });
  // Final em aberto: a história para na escolha e os comentários decidem (Final A ou Final B)
  const finalAberto = h('input', { type: 'checkbox', checked: !!projeto.roteiro?.finais });
  const sLlm = await seletor('llm');
  const promptsMae = await api('/prompts-mae').catch(() => []);
  const selMae = h('select', h('option', { value: '' }, 'Nenhum (pedido completo)'), promptsMae.map((p) => h('option', { value: p.id, title: p.situacao }, `${p.nome} · ${p.segundos} s`)));
  const escolherMaePorTipo = () => { const m = promptsMae.find((p) => p.tipo === tipo.value && p.padrao); if (m) selMae.value = m.id; };
  selMae.addEventListener('change', () => { const m = promptsMae.find((p) => p.id === selMae.value); if (m) { if ([...tipo.options].some((o) => o.value === m.tipo)) tipo.value = m.tipo; if ([...segundos.options].some((o) => +o.value === m.segundos)) segundos.value = m.segundos; } });
  tipo.addEventListener('change', escolherMaePorTipo);
  const textoMae = h('textarea', { rows: 8, style: { display: 'none' } });
  let maeEditada = false;
  textoMae.addEventListener('input', () => { maeEditada = true; });
  const encherMae = () => { const m = promptsMae.find((p) => p.id === selMae.value); if (!maeEditada) textoMae.value = m?.texto || ''; };
  const bEditarMae = h('button.botao.pequeno', { type: 'button', onclick: () => { encherMae(); const ab = textoMae.style.display === 'none'; textoMae.style.display = ab ? '' : 'none'; bEditarMae.textContent = ab ? 'Fechar o prompt' : 'Ver / editar o prompt'; } }, 'Ver / editar o prompt');
  selMae.addEventListener('change', () => { maeEditada = false; encherMae(); });
  const roteiro = h('textarea.roteiro', { rows: 12, placeholder: 'Uma frase por linha. Cada linha vira uma cena.\nVocê pode colar o seu roteiro aqui e pular a geração.', value: projeto.roteiro?.texto || '' });
  const conta = h('small.dica');
  const contar = () => { const linhas = roteiro.value.split('\n').filter((l) => l.trim()); const pal = roteiro.value.split(/\s+/).filter(Boolean).length; const seg = Math.round(pal / ppm * 60); const min = +minimoSel.value; conta.textContent = `${linhas.length} frases · ${pal} palavras · cerca de ${seg} s falando` + (min && pal && seg < min * 0.97 ? ` · ⚠ abaixo do mínimo (${minimoSel.selectedOptions[0].textContent}): faltam ~${Math.ceil((min - seg) / 60 * ppm)} palavras` : ''); conta.classList.toggle('abaixo-minimo', !!(min && pal && seg < min * 0.97)); };
  roteiro.addEventListener('input', contar); contar();
  let finais = projeto.roteiro?.finais || null;
  const guardarRoteiro = async () => { projeto.roteiro = { ...(projeto.roteiro?.finalDe ? { finalDe: projeto.roteiro.finalDe } : {}), tema: tema.value.trim(), links: links.value.trim(), texto: roteiro.value.trim(), preRoteiro: preRoteiro.value.trim(), ...(finais ? { finais } : {}) }; if (!projeto.nomeado && tema.value.trim()) { projeto.nome = tema.value.trim().slice(0, 48); projeto.nomeado = true; } await salvar(); };
  const bRoteiro = h('button.botao.primario', 'Escrever o roteiro');
  const fazerRoteiro = async () => {
    const r = await tarefa('/gerar/roteiro', { ...sLlm.valor(), tema: tema.value, links: links.value, tipo: tipo.value, segundos: +segundos.value, minimo: +minimoSel.value || undefined, cta: (ctaEditada ? cta.value : (cta.value = ctaDoTipo())).trim(), comSistema: comSistema.checked, pesquisar: pesqWeb.checked, finalAberto: finalAberto.checked, preRoteiro: preRoteiro.value.trim() || undefined, promptMae: selMae.value || undefined, promptMaeTexto: maeEditada && textoMae.value.includes('{tema}') ? textoMae.value : undefined }, log, sinal);
    if (r.ritmo) ppm = r.ritmo;
    roteiro.value = r.texto; contar(); finais = r.finais || null; await guardarRoteiro(); pintarFinais(); log('✓ Roteiro pronto.');
  };
  bRoteiro.addEventListener('click', () => ocupar(bRoteiro, fazerRoteiro).catch(() => {}));
  // Caixa dos dois finais: dá para editar e gerar cada um como um vídeo novo que continua este.
  const caixaFinais = h('div.caixa-finais');
  function pintarFinais() {
    if (!finais) { caixaFinais.replaceChildren(); return; }
    const bloco = (q) => {
      const ta = h('textarea', { rows: 5, value: (finais[q] || []).join('\n') });
      ta.addEventListener('change', () => { finais[q] = ta.value.split('\n').map((l) => l.trim()).filter(Boolean); guardarRoteiro().catch(() => {}); });
      const b = h('button.botao.primario', `🎬 Gerar o Final ${q}`);
      b.addEventListener('click', () => ocupar(b, async () => {
        await guardarRoteiro();
        const n = await api(`/projetos/${id}/final`, { metodo: 'POST', corpo: { qual: q } });
        aviso(`"${n.nome}" criado com o mesmo estilo${n.pastaAgente ? ', os mesmos personagens' : ''} e a mesma voz. Fazendo tudo…`, 'ok', 7000);
        location.hash = `#/criar/${n.id}?etapa=voz&tudo=1`;
      }).catch((e) => aviso(e.message, 'erro', 8000)));
      return h('div.final-bloco', h('b', `Final ${q}`), ta, b);
    };
    caixaFinais.replaceChildren(h('h4', 'Final em aberto: os comentários decidem'),
      h('small.dica', 'O vídeo termina na escolha. Quando o público decidir, gere o final escolhido: sai um vídeo novo que continua este, com o mesmo estilo, personagens e voz.'),
      h('div.finais-grade', bloco('A'), bloco('B')));
  }
  pintarFinais();

  // ---------- 2. voz ----------
  let voz = null, vozSis = null;
  const sTts = await seletor('tts', { comModelo: false, aoMudar: () => { voz?.carregar(); vozSis?.carregar(); } });
  voz = await seletorDeVoz(() => sTts.valor().provedor);
  vozSis = await seletorDeVoz(() => sTts.valor().provedor);
  voz.carregar(); vozSis.carregar();
  const linhaSis = h('label.campo', { style: { display: 'none' } }, h('span', 'Voz do Sistema'), vozSis.el);
  comSistema.addEventListener('change', () => { linhaSis.style.display = comSistema.checked ? '' : 'none'; });
  const tocador = h('audio', { controls: true, style: { display: 'none' } });
  const infoVoz = h('small.dica');
  const mostrarVoz = () => {
    const m = projeto.narracao && projeto.midia.find((x) => x.id === projeto.narracao.midia);
    if (!m) return;
    tocador.src = m.url; tocador.style.display = '';
    infoVoz.textContent = `${fmtTempo(m.duracao)} · ${projeto.narracao.frases.length} frases · ${projeto.narracao.medido ? 'tempos medidos palavra por palavra' : 'tempos estimados (o Whisper não rodou)'}`;
  };
  const bVoz = h('button.botao.primario', 'Gerar a narração');
  const fazerVoz = async () => {
    if (!roteiro.value.trim()) throw new Error('Escreva ou gere o roteiro antes.');
    await guardarRoteiro();
    const temSis = /^SISTEMA\s*:/im.test(roteiro.value);
    await tarefa('/gerar/voz', { projeto: id, provedor: sTts.valor().provedor, voz: voz.valor(), texto: roteiro.value, sistema: temSis && vozSis.valor() ? { voz: vozSis.valor() } : undefined }, log, sinal);
    await recarregar(); mostrarVoz(); log('✓ Narração pronta.');
  };
  bVoz.addEventListener('click', () => ocupar(bVoz, fazerVoz).catch(() => {}));
  const arqVoz = h('input', { type: 'file', accept: 'audio/*', style: { display: 'none' } });
  arqVoz.addEventListener('change', async () => {
    if (!arqVoz.files[0]) return;
    try {
      log('Enviando o seu áudio…'); const m = await comProcesso('Enviando o seu áudio', (pr) => enviarArquivo(id, arqVoz.files[0], (fr) => pr.progresso(fr)));
      await recarregar(); projeto.midia.push(m); await salvar();
      const r = await tarefa('/gerar/narracao-pronta', { projeto: id, midia: m.id, texto: roteiro.value }, log, sinal);
      if (!roteiro.value.trim() && r.texto) { roteiro.value = r.texto; contar(); }
      await recarregar(); mostrarVoz(); log('✓ Áudio medido.');
    } catch (e) { aviso(e.message, 'erro', 8000); }
  });
  mostrarVoz();

  // ---------- 3. cenas ----------
  const MODOS = [
    ['acervo', 'Vídeos de acervo', 'Busca no Pexels ou Pixabay um clipe gratuito para cada frase. Rápido, sem custo, visual de banco de imagens.'],
    ['imagens', 'Imagens geradas', 'O modelo escreve um prompt por frase e o gerador de imagem cria cada cena. A câmera passeia sobre as imagens.'],
    ['codigo', 'Animação por código', 'O Claude Code desenha e anima as cenas no estilo escolhido (papercraft, bonecos 2D, mundo 3D). Demora bem mais.'],
    ['meus', 'Meus arquivos', 'Usa as imagens e vídeos que você enviar, na ordem, um por frase.'],
    ['fundo', 'Só fundo e legenda', 'Sem cenas: fundo em degradê com a legenda grande. Serve de rascunho.'],
  ];
  let modo = 'acervo';
  const sImg = await seletor('imagem');
  const sAcervo = await seletor('acervo', { comModelo: false });
  const estiloImg = h('select', c.estilosImagem.map((e) => h('option', { value: e.id }, e.nome)));
  const fraseEstilo = h('textarea', { rows: 2, placeholder: 'Frase de estilo do canal (opcional, em inglês). Se preencher, ela vale no lugar do estilo acima e fica igual em todos os vídeos.', value: c.padroes?.fraseDeEstilo || '' });
  fraseEstilo.addEventListener('change', () => api('/conexoes/padroes', { metodo: 'PUT', corpo: { fraseDeEstilo: fraseEstilo.value.trim() } }).catch(() => {}));
  const comFolha = h('input', { type: 'checkbox' });
  const gruposAg = [...new Set(c.estilosAgente.map((e) => e.grupo))];
  const estiloAg = h('select', gruposAg.map((g) => h('optgroup', { label: g }, c.estilosAgente.filter((e) => e.grupo === g).map((e) => h('option', { value: e.id, title: e.resumo }, `${e.nome}  ·  ${nomeModelo(e.consumo?.modelo)} · ${e.consumo?.custo || ''} · ${e.consumo?.tempo || ''}`)))));
  const resumoAg = h('div.consumo');
  // Modelo da animação: o recomendado do estilo (econômico) ou outro, de mais barato a mais caro.
  const modeloAg = h('select', { title: 'Modelo que o Claude Code usa para animar' }, [['', 'Recomendado do estilo'], ['haiku', 'Haiku 5.5 · mais barato'], ['sonnet', 'Sonnet 5.5 · equilíbrio'], ['opus', 'Opus 5.5 · gasta mais'], ['fable', 'Fable 5.2 · o mais forte, gasta muito']].map(([v, t]) => h('option', { value: v }, t)));
  const etiquetas = (cons) => h('div.etiquetas', h('span.etq.modelo', '🤖 ' + nomeModelo(cons.modelo) + (cons.esforco ? ' · esforço ' + ({ low: 'baixo', medium: 'médio', high: 'alto' }[cons.esforco] || cons.esforco) : '')),
    h('span.etq', '🔤 ' + cons.tokens + ' tokens'), h('span.etq', '⏱ ' + cons.tempo), h(`span.etq.custo-${(cons.custo || '').replace(/[^a-z]/gi, '')}`, '💳 custo ' + cons.custo), ...(cons.tags || []).map((t) => h('span.etq.tag', t)));
  const pintarResumoAg = () => {
    const e = c.estilosAgente.find((x) => x.id === estiloAg.value); if (!e) return;
    const cons = { ...e.consumo, ...(modeloAg.value ? { modelo: modeloAg.value } : {}) };
    resumoAg.replaceChildren(h('small.dica', e.resumo || ''), etiquetas(cons), h('small.dica', 'Tokens e tempo são estimativas: saem do seu limite do Claude, não de uma cobrança à parte.'));
  };
  modeloAg.addEventListener('change', () => pintarResumoAg());
  estiloAg.addEventListener('change', pintarResumoAg); pintarResumoAg();
  const estilosPrompts = await api('/prompts-estilo').catch(() => []);
  const textoAg = h('textarea', { rows: 9, style: { display: 'none' } });
  let agEditado = false;
  textoAg.addEventListener('input', () => { agEditado = true; });
  // Referência escolhida em Biblioteca → Curtas de referência (Clacky): o prompt original vai citado, abaixo de um cabeçalho nosso.
  let refClacky = null;
  // Igual a REGRA_HISTORIA de server/clacky.mjs (o servidor não repete a regra se ela já estiver aqui).
  const REGRA_HISTORIA = 'A história, o tema, os personagens, as falas, as piadas e a reviravolta são SEMPRE os do roteiro.txt do usuário. Ignore qualquer história, tema, personagem, fala, piada, exemplo de assunto ou roteiro que a referência traga: dela valem só visual, técnica, ritmo, câmera, estrutura de cena e materiais.';
  const caixaRef = h('div.cr-ref-criar');
  const extrasRef = () => [...new Set((refClacky?.ferramentas || []).map((f) => f.id).filter(Boolean))];
  const textoComRef = () => {
    const base = estilosPrompts.find((p) => p.tipo === 'agente' && p.id === estiloAg.value);
    // A referência é a instrução PRINCIPAL (antes ela era "só direção de estilo" e o estilo base do programa
    // vinha primeiro: o agente seguia o estilo base e o vídeo saía bem diferente do prompt).
    // A história é SEMPRE a do usuário: regra no topo e no fim, e o prompt citado já vem sem as linhas de história
    // (promptEstilo do servidor; o servidor confere de novo ao montar o PEDIDO.md).
    const pacotes = [...(refClacky.pacotesPython || []).map((x) => x + ' (Python)'), ...(refClacky.pacotesNpm || []).map((x) => x + ' (npm)')];
    return [
      'REGRA PRINCIPAL: ' + REGRA_HISTORIA,
      '',
      `Siga a REFERÊNCIA DE ESTILO abaixo (de ${refClacky.autor || 'autor não informado'}) como a instrução principal de COMO fazer este vídeo: visual, técnica, materiais (fotos, recortes, documentos), estrutura de cenas, câmera e ritmo, do jeito que ela descreve. O QUE contar é só o roteiro.txt.`,
      'O que muda em relação à referência:',
      '- O roteiro (roteiro.txt), a narração (narracao.wav) e os tempos de cada frase (tempos.json) já estão prontos nesta pasta: pule as etapas que pedem tema, história, roteiro, voz, música ou legenda e não pergunte nada ao usuário. Encaixe as cenas da referência nas frases e nos tempos de tempos.json (uma cena por frase ou grupo de frases). Onde a referência dizia "[história da referência omitida…]", a cena mostra o que a frase do roteiro.txt conta.',
      pacotes.length ? '- Pacotes que a referência usa: ' + pacotes.join(', ') + '.' : null,
      '- Tamanho, fps, duração, sem áudio e sem legenda: valem as regras de entrega do PEDIDO.md. Entregue saida.mp4 nesta pasta.',
      '- Se a referência pede fotos ou imagens de acervo (domínio público, CC0, CC BY), busque e baixe de verdade (WebSearch/WebFetch/curl), anote fonte e licença de cada uma em SOURCES.md e use-as: não troque por desenho.',
      '- Se pede pacotes Python (rembg, mediapipe…) ou npm (remotion…), instale nesta pasta (python -m pip / npm.cmd) e use. Só troque uma ferramenta se ela for paga ou impossível aqui, e explique a troca no relatorio.md.',
      '- No relatorio.md, diga em que pontos ficou diferente da referência e por quê.',
      '',
      'REFERÊNCIA DE ESTILO (a história dela não vale):',
      '"""', String(refClacky.instrucaoClacky || '').trim(), '"""',
      base?.texto ? `\n(Só se precisar de um esqueleto técnico, o estilo "${base.nome}" do ShortsStudio faz assim — a referência acima manda:)\n${base.texto}` : '',
      '',
      'REPETINDO A REGRA PRINCIPAL: ' + REGRA_HISTORIA,
    ].filter((l) => l != null).join('\n');
  };
  const encherAg = () => { if (!agEditado) textoAg.value = refClacky?.instrucaoClacky ? textoComRef() : estilosPrompts.find((p) => p.tipo === 'agente' && p.id === estiloAg.value)?.texto || ''; };
  async function pintarRef() {
    if (!refClacky) { caixaRef.replaceChildren(); return; }
    // Ferramentas do original sempre à vista; a conferência deste computador fica recolhida (▸) com o Me guie.
    const { painelFerramentas } = await import('./curtas.js');
    caixaRef.replaceChildren(
      h('div', h('b', 'Referência: ' + refClacky.nome), h('small.dica', `${refClacky.autor ? ' · de ' + refClacky.autor : ''}. ${refClacky.instrucaoClacky ? 'O prompt original vai citado no pedido ao Claude Code (veja em "Ver / editar o prompt").' : 'Este item não tem prompt: vale só o estilo.'}`)),
      // sem narração o agente nem começa (ele anima nos tempos da voz): avisa antes do clique
      !projeto.narracao?.frases?.length ? h('p.erro', { style: { margin: '6px 0' } }, '⚠ Falta a narração: gere a voz na etapa Voz antes de animar. As cenas seguem o tempo de cada frase falada.') : null,
      h('small.dica', 'Ferramentas do original:'),
      painelFerramentas(refClacky.ferramentas || [], { titulo: refClacky.nome, projeto: id, modo: 'codigo', estilo: estiloAg.value }),
      h('div.linha-botoes',
        h('a.botao.pequeno', { href: `#/prompts?ref=${encodeURIComponent(refClacky.refId || '')}` }, 'Ver a referência'),
        h('button.botao.pequeno.fantasma', { type: 'button', onclick: () => { refClacky = null; agEditado = false; encherAg(); pintarRef(); if (projeto.preferencias?.refClacky) { delete projeto.preferencias.refClacky; salvar().catch(() => {}); } aviso('Referência tirada: vale só o estilo.', 'info'); } }, 'Tirar a referência')));
  }
  const prontoAg = h('select', h('option', { value: '' }, 'Prompt pronto de outro estilo…'), estilosPrompts.filter((p) => p.tipo === 'agente').map((p) => h('option', { value: p.id }, p.nome)));
  prontoAg.addEventListener('change', () => { const p = estilosPrompts.find((x) => x.tipo === 'agente' && x.id === prontoAg.value); if (p) { textoAg.value = p.texto; agEditado = true; textoAg.style.display = ''; bEditarAg.textContent = 'Fechar o prompt'; } prontoAg.value = ''; });
  const bEditarAg = h('button.botao.pequeno', { type: 'button', onclick: () => { encherAg(); const ab = textoAg.style.display === 'none'; textoAg.style.display = ab ? '' : 'none'; bEditarAg.textContent = ab ? 'Fechar o prompt' : 'Ver / editar o prompt'; } }, 'Ver / editar o prompt');
  const bVoltarAg = h('button.botao.pequeno', { type: 'button', onclick: () => { agEditado = false; encherAg(); } }, 'Voltar ao do estilo');
  estiloAg.addEventListener('change', () => { agEditado = false; encherAg(); });
  const extraAg = h('textarea', { rows: 2, placeholder: 'Pedido extra para o estilo (opcional). Ex.: paleta fria, cidade à noite, protagonista é uma menina de capa amarela.' });
  const arqCenas = h('input', { type: 'file', multiple: true, accept: 'image/*,video/*', style: { display: 'none' } });
  const listaMeus = h('small.dica');
  const meus = () => projeto.midia.filter((m) => (m.tipo === 'imagem' || m.tipo === 'video') && !m.origem);
  const pintarMeus = () => { listaMeus.textContent = `${meus().length} arquivo(s) no projeto.`; };
  arqCenas.addEventListener('change', async () => { for (const a of arqCenas.files) { try { const m = await comProcesso('Enviando ' + a.name, (pr) => enviarArquivo(id, a, (fr) => pr.progresso(fr))); await recarregar(); projeto.midia.push(m); await salvar(); pintarMeus(); } catch (e) { aviso(e.message, 'erro'); } } });
  const opcoesModo = h('div.opcoes-modo');
  const cartoes = h('div.modos', MODOS.map(([mid, nome, desc]) => { const cm = c.consumoModos?.[mid]; return h('button.modo', { 'data-modo': mid, onclick: () => { modo = mid; pintarModo(); } }, h('b', nome), h('span', desc), cm ? h('span.etq-linha', `🔤 ${cm.tokens} · ⏱ ${cm.tempo} · 💳 ${cm.custo}`) : h('span.etq-linha', 'varia com o estilo: veja abaixo')); }));
  function pintarModo() {
    for (const b of cartoes.children) b.classList.toggle('on', b.dataset.modo === modo);
    const campo = (rot, el) => h('label.campo', h('span', rot), el);
    opcoesModo.replaceChildren(...({
      acervo: [campo('Acervo', sAcervo.el), h('small.dica', 'Os termos de busca são escritos pelo modelo de texto escolhido na etapa 1.')],
      imagens: [campo('Gerador de imagem', sImg.el), campo('Estilo', estiloImg), fraseEstilo, h('label.chave', comFolha, ' Gerar também a folha do personagem principal (referência para conferir se ele não muda entre as cenas)')],
      codigo: [caixaRef, campo('Estilo', estiloAg), campo('Modelo', modeloAg), resumoAg, h('div.linha-botoes', bEditarAg, prontoAg, bVoltarAg), textoAg, extraAg, h('small.dica', 'Usa o Claude Code deste computador (a sua assinatura). Leva de 15 minutos a mais de uma hora e o resultado varia: confira antes de publicar.')],
      meus: [h('button.botao', { onclick: () => arqCenas.click() }, '+ Enviar imagens e vídeos'), arqCenas, listaMeus],
      fundo: [],
    })[modo]);
    pintarMeus();
  }
  pintarModo();

  const porVez = h('select', [[0, 'Do modelo'], [1, '1 palavra'], [2, '2 palavras'], [3, '3 palavras'], [4, '4 palavras']].map(([v, t]) => h('option', { value: v }, t)));
  const posicao = h('select', h('option', { value: 'baixo' }, 'Terço inferior'), h('option', { value: 'meio' }, 'Meio da tela'));
  const modeloLeg = h('select', MODELOS_LEGENDA.map((m) => h('option', { value: m.id, title: m.dica }, m.nome)));

  const tituloDoModo = () => (modo === 'codigo' ? estiloAg.selectedOptions[0]?.textContent : MODOS.find((m) => m[0] === modo)?.[1]);
  async function fazerCenas() {
    await recarregar();
    projeto.preferencias = { ...(projeto.preferencias || {}), cena: { modo, estiloAg: estiloAg.value, estiloImg: estiloImg.value, modeloAg: modeloAg.value } }; await salvar().catch(() => {});
    // Antes de gastar tempo: confere tudo o que o modo/estilo pede e guia o usuário se faltar algo.
    if (!(await garantirRequisitos({ projeto: id, modo, estilo: estiloAg.value, titulo: tituloDoModo(), extras: modo === 'codigo' ? extrasRef() : undefined }))) throw new Error('Faltam requisitos para este modo. Clique em "O que precisa?" para ver e resolver.');
    await recarregar();
    if (!projeto.narracao) throw new Error('Gere a narração antes: as cenas seguem o tempo da voz.');
    const frases = projeto.narracao.frases.map((f) => f.texto);
    const opcoes = { legenda: { ...(+porVez.value ? { porVez: +porVez.value } : {}), posicao: posicao.value, modelo: modeloLeg.value }, destaques: [] };
    if (modo === 'imagens') {
      const r = await tarefa('/gerar/cenas', { ...sLlm.valor(), frases, estilo: estiloImg.value, tema: tema.value, fraseDeEstilo: fraseEstilo.value.trim() }, log, sinal);
      opcoes.destaques = r.cenas.map((x) => x.destaque);
      opcoes.visuais = [];
      if (comFolha.checked && r.folha) {
        log('Folha do personagem…');
        try { await tarefa('/gerar/imagem', { projeto: id, ...sImg.valor(), prompt: r.folha, nome: 'folha-do-personagem', referencia: true }, null, sinal, { titulo: 'Gerando a folha do personagem' }); log('  ✓ folha salva na mídia do projeto'); }
        catch (e) { if (sinal.cancelado) throw e; log('  ✗ folha: ' + e.message); }
      }
      const lote = processo('Gerando as imagens das cenas', { aoCancelar: () => { sinal.cancelado = true; setTimeout(() => { sinal.cancelado = false; }, 2500); } });
      try {
      for (const cena of r.cenas) {
        lote.progresso((cena.n - 1) / r.cenas.length, `Imagem ${cena.n} de ${r.cenas.length}`);
        log(`Imagem ${cena.n}/${r.cenas.length}…`);
        try { const g = await tarefa('/gerar/imagem', { projeto: id, ...sImg.valor(), prompt: cena.prompt, nome: `cena-${String(cena.n).padStart(2, '0')}` }, null, sinal, { quieto: true }); opcoes.visuais.push(g.midia.id); }
        catch (e) { if (sinal.cancelado) throw e; log(`  ✗ cena ${cena.n}: ${e.message}`); opcoes.visuais.push(null); }
      }
      lote.ok(`${opcoes.visuais.filter(Boolean).length} de ${r.cenas.length} imagens prontas.`);
      } catch (e) { lote.erro(e.message); throw e; }
      if (!opcoes.visuais.some(Boolean)) throw new Error('Nenhuma imagem foi gerada. Veja o erro acima e confira o provedor em Conexões.');
    } else if (modo === 'acervo') {
      const r = await tarefa('/gerar/buscas', { ...sLlm.valor(), frases, tema: tema.value }, log, sinal);
      opcoes.destaques = r.cenas.map((x) => x.destaque);
      opcoes.visuais = []; const usados = new Set();
      const orientacao = projeto.altura > projeto.largura ? 'vertical' : projeto.altura === projeto.largura ? 'quadrado' : 'horizontal';
      const lote = processo('Buscando os vídeos de acervo', { aoCancelar: () => { sinal.cancelado = true; setTimeout(() => { sinal.cancelado = false; }, 2500); } });
      try {
      for (const cena of r.cenas) {
        lote.progresso((cena.n - 1) / r.cenas.length, `Cena ${cena.n} de ${r.cenas.length}: ${cena.busca}`);
        log(`Acervo ${cena.n}/${r.cenas.length}: "${cena.busca}"`);
        try {
          const achados = await api('/acervo/buscar', { metodo: 'POST', corpo: { provedor: sAcervo.valor().provedor, busca: cena.busca || cena.frase, tipo: 'video', orientacao, quantidade: 8 } });
          const escolha = achados.find((a) => !usados.has(a.id)) || achados[0];
          if (!escolha) { log('  nada encontrado, repete a cena anterior'); opcoes.visuais.push(null); continue; }
          usados.add(escolha.id);
          const g = await tarefa('/gerar/acervo', { projeto: id, url: escolha.url, nome: `cena-${String(cena.n).padStart(2, '0')}`, autor: escolha.autor, pagina: escolha.pagina }, null, sinal, { quieto: true });
          opcoes.visuais.push(g.midia.id);
        } catch (e) { if (sinal.cancelado) throw e; log(`  ✗ ${e.message}`); opcoes.visuais.push(null); }
      }
      lote.ok(`${opcoes.visuais.filter(Boolean).length} de ${r.cenas.length} vídeos baixados.`);
      } catch (e) { lote.erro(e.message); throw e; }
      if (!opcoes.visuais.some(Boolean)) throw new Error('Não consegui baixar nenhum vídeo de acervo. Confira a chave em Conexões.');
    } else if (modo === 'codigo') {
      const r = await tarefa('/gerar/agente', { projeto: id, estilo: estiloAg.value, extra: extraAg.value.trim(), modelo: modeloAg.value || undefined, instrucao: agEditado || refClacky?.instrucaoClacky ? (encherAg(), textoAg.value.trim()) : undefined, refId: refClacky?.refId || undefined }, log, sinal);
      opcoes.videoInteiro = r.midia.id;
      if (/COM LEGENDA/i.test(r.relatorio || '')) { opcoes.semLegenda = true; log('O vídeo já veio com legenda: a trilha de legenda do editor fica escondida (dá para ligar no olho da trilha).'); }
      if (r.relatorio) log('— Relatório do agente —\n' + r.relatorio);
    } else if (modo === 'meus') {
      const l = meus(); if (!l.length) throw new Error('Envie as imagens ou vídeos primeiro.');
      opcoes.visuais = frases.map((_, i) => l[Math.min(i, l.length - 1)].id);
    }
    await recarregar();
    montar(projeto, opcoes);
    await salvar();
    log('✓ Linha do tempo montada.');
  }
  // Animações por código deste projeto que ficaram pelo caminho (ou que ainda estão rodando).
  const avisoAgentes = h('div');
  async function terminarAgente(r) {
    await recarregar();
    const opcoes = { legenda: { ...(+porVez.value ? { porVez: +porVez.value } : {}), posicao: posicao.value, modelo: modeloLeg.value }, destaques: [], videoInteiro: r.midia.id };
    if (/COM LEGENDA/i.test(r.relatorio || '')) opcoes.semLegenda = true;
    montar(projeto, opcoes); await salvar();
    log('✓ Linha do tempo montada.'); location.hash = `#/editor/${id}`;
  }
  // Envia um vídeo pronto (MP4 feito por você ou achado na pasta do trabalho) e monta a linha do tempo com ele.
  function botaoEnviarVideo(rotulo = 'Enviar o vídeo') {
    const arq = h('input', { type: 'file', accept: 'video/*', style: { display: 'none' } });
    const b = h('button.botao.pequeno', { type: 'button', title: 'Use um MP4 que você já tem no lugar das cenas animadas', onclick: () => arq.click() }, rotulo);
    arq.addEventListener('change', async () => {
      const a = arq.files[0]; if (!a) return;
      try {
        const m = await comProcesso('Enviando ' + a.name, (pr) => enviarArquivo(id, a, (fr) => pr.progresso(fr)));
        await recarregar(); if (!projeto.midia.some((x) => x.id === m.id)) projeto.midia.push(m); await salvar();
        log('✓ Vídeo enviado: ' + a.name);
        await terminarAgente({ midia: m, relatorio: '' });
      } catch (e) { aviso(e.message, 'erro', 8000); }
    });
    return h('span', b, arq);
  }
  async function pintarAgentes() {
    let l = []; try { l = await api(`/projetos/${id}/agentes`); } catch { return; }
    avisoAgentes.replaceChildren(...l.map((t) => {
      const quando = t.inicio ? new Date(t.inicio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
      const gasto = t.uso?.total ? ` 🔤 ${fmtTokens(t.uso.total)} tokens até agora.` : '';
      const b = h('button.botao.pequeno.primario', t.estado === 'rodando' ? 'Acompanhar' : t.estado === 'sem-limite' ? 'Continuar agora' : t.estado === 'sem-video' ? 'Tentar de novo' : 'Retomar de onde parou');
      b.addEventListener('click', () => ocupar(b, async () => {
        const pr = processo('Animando as cenas por código', { aoCancelar: () => { sinal.cancelado = true; setTimeout(() => { sinal.cancelado = false; }, 2500); } });
        try {
          const idT = t.estado === 'rodando' ? t.tarefa : (await api('/gerar/agente', { metodo: 'POST', corpo: { projeto: id, retomar: t.pasta } })).tarefa;
          const r = await acompanhar(idT, log, sinal, pr); pr.ok('Cenas prontas.');
          await terminarAgente(r);
        } catch (e) { pr.erro(e.message); throw e; }
      }).catch(() => {}));
      if (t.estado === 'sem-video') {
        return h('div.aviso-agente', h('span', `A animação (${t.estilo}) começada às ${quando} terminou sem entregar o vídeo. Peça para tentar de novo ou envie um MP4 pronto.${gasto}`), b, botaoEnviarVideo());
      }
      if (t.estado === 'sem-limite') {
        const volta = t.retomarEm ? new Date(t.retomarEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '?';
        const auto = h('input', { type: 'checkbox', checked: t.autoRetomar });
        auto.addEventListener('change', () => api('/gerar/auto-retomar', { metodo: 'POST', corpo: { projeto: id, pasta: t.pasta, ligar: auto.checked } }).then(() => aviso(auto.checked ? `Continua sozinho às ${volta}.` : 'Continuação automática desligada.')).catch((e) => aviso(e.message, 'erro')));
        return h('div.aviso-agente', h('span', `A animação (${t.estilo}) parou porque acabou o limite de uso do Claude. Tudo o que foi feito está guardado.${gasto}`),
          h('label.chave', auto, h('span', ` Continuar sozinho às ${volta}`)), b);
      }
      return h('div.aviso-agente', h('span', t.estado === 'rodando' ? `Uma animação (${t.estilo}) começada às ${quando} continua rodando.${gasto}` : `Uma animação (${t.estilo}) começada às ${quando} parou no meio.${gasto}`), b);
    }));
  }
  pintarAgentes();
  const bMontar = h('button.botao.primario', 'Gerar as cenas e montar');
  bMontar.addEventListener('click', () => ocupar(bMontar, async () => { await fazerCenas(); location.hash = `#/editor/${id}`; }).catch(() => {}));

  // ---------- tudo de uma vez ----------
  const bTudo = h('button.botao.primario.grande', '✦ Fazer tudo e abrir o editor');
  bTudo.addEventListener('click', () => ocupar(bTudo, async () => {
    const geral = processo('Criando o Short', { etapas: ['Roteiro', 'Narração', 'Cenas', 'Montagem'] });
    try {
    geral.etapa(0);
    if (!roteiro.value.trim()) { if (!tema.value.trim() && !links.value.trim()) throw new Error('Escreva o tema ou cole um link.'); await fazerRoteiro(); }
    await recarregar();
    const m = projeto.narracao && projeto.midia.find((x) => x.id === projeto.narracao.midia);
    const mesmoTexto = projeto.narracao?.frases.map((f) => f.texto).join('\n') === roteiro.value.split('\n').map((l) => l.trim().replace(/^SISTEMA\s*:\s*/i, '')).filter(Boolean).join('\n');
    geral.etapa(1);
    if (!m || !mesmoTexto) await fazerVoz();
    geral.etapa(2);
    await fazerCenas();
    geral.etapa(3, 'Abrindo o editor');
    geral.ok('Short montado.');
    } catch (e) { geral.erro(e.message); throw e; }
    location.hash = `#/editor/${id}`;
  }).catch(() => {}));

  // ---------- publicação ----------
  const pub = h('div.publicacao');
  const bPub = h('button.botao', 'Sugerir título, descrição e hashtags');
  bPub.addEventListener('click', () => ocupar(bPub, async () => {
    if (!roteiro.value.trim()) throw new Error('Precisa do roteiro.');
    const r = await tarefa('/gerar/publicacao', { ...sLlm.valor(), roteiro: roteiro.value }, log, sinal);
    pub.replaceChildren(h('b', 'Títulos'), h('ul', (r.titulos || []).map((t) => h('li', t))), h('b', 'Descrição'), h('p', r.descricao || ''), h('p', (r.hashtags || []).join(' ')));
  }).catch(() => {}));

  const campo = (rot, el) => h('label.campo', h('span', rot), el);
  const etapa = (n, titulo, ...filhos) => h('section.etapa', h('h2', h('i', n), titulo), filhos);
  // Assistente por etapas (plano visual, p. 15): uma etapa por vez, com a navegação em pílulas no topo.
  const ETAPAS = [['brief', 'Brief'], ['roteiro', 'Roteiro'], ['voz', 'Voz'], ['cenas', 'Cenas'], ['montagem', 'Montagem']];
  const feita = { brief: () => !!(tema.value.trim() || links.value.trim() || roteiro.value.trim()), roteiro: () => !!roteiro.value.trim(), voz: () => !!projeto.narracao, cenas: () => projeto.trilhas?.some((t) => t.tipo === 'video' && t.clipes.some((x) => x.tipo !== 'cor')), montagem: () => false };
  let atual = new URLSearchParams(location.hash.split('?')[1] || '').get('etapa') || (projeto.narracao ? 'cenas' : roteiro.value.trim() ? 'voz' : 'brief');
  const nav = h('div.etapas-nav');
  const corpo = h('div');
  const proxima = (id) => h('div.linha-botoes', h('span.esp'), h('button.botao.primario', { onclick: () => ir(id) }, 'Continuar →'));
  const telas = {
    brief: () => [h('h2', 'Brief e formato'),
      campo('Tema', tema), campo('Pré-roteiro', preRoteiro), h('button.botao.pequeno', { type: 'button', onclick: async () => { const { abrirIdeias } = await import('./ideias.js'); abrirIdeias({ tema: tema.value.trim(), tipo: tipo.value, aoEscolher: (t, x) => { tema.value = t; preRoteiro.value = ((x) => [x.titulo && 'Título: ' + x.titulo, 'Premissa: ' + x.ideia, x.problema && 'Problema: ' + x.problema, x.virada && 'Virada/final: ' + x.virada].filter(Boolean).join('\n'))(x); guardarRoteiro().catch(() => {}); } }); } }, '💡 Gerar 20 histórias e escolher'), campo('Fontes (links)', links),
      h('div.lado', campo('Tipo', tipo), campo('Duração', segundos), campo('Tempo mínimo', minimoSel)),
      campo('Final para interagir', cta),
      campo('Prompt mãe', selMae), h('div.linha-botoes', bEditarMae, h('small.dica', 'Use um pronto ou edite só para este vídeo (mantenha {tema}). Para mudar de vez: Ajustes → Configurações.')), textoMae,
      campo('Modelo de texto', sLlm.el),
      h('label.chave', comSistema, ' A história tem um "Sistema" que fala com voz própria'),
      h('label.chave', { title: 'A história para no momento da escolha e pede para comentar A ou B. Os dois finais já saem escritos.' }, finalAberto, ' Deixar o final em aberto para os comentários decidirem (Final A ou Final B)'),
      h('label.chave', { title: 'Vale para história real, curiosidade e resumo. Leva de 30 s a 1 min a mais e usa a sua assinatura do Claude.' }, pesqWeb, ' Pesquisar nomes, lugares, datas e números na web (história real, curiosidade e resumo)'),
      h('div.linha-botoes', h('span.esp'), h('button.botao.primario', { onclick: async () => { await guardarRoteiro(); ir('roteiro'); } }, 'Continuar →'))],
    roteiro: () => [h('h2', 'Roteiro'), h('p.dica', 'Uma frase por linha; cada linha vira uma cena. Escreva à mão, cole o seu ou peça à IA (nada é gerado sem você pedir).'),
      h('div.linha-botoes', bRoteiro,
        h('button.botao', { title: 'Carregar o seu roteiro de um arquivo .txt', onclick: async () => { const { lerArquivoTexto, separarFrases } = await import('./api.js'); const t = await lerArquivoTexto(); if (t == null) return; if (roteiro.value.trim() && !confirm('Trocar o roteiro atual pelo do arquivo?')) return; roteiro.value = separarFrases(t); contar(); await guardarRoteiro(); aviso('Roteiro carregado do arquivo.'); } }, '⇪ Enviar .txt'),
        h('button.botao', { title: 'Quebra parágrafos colados em uma frase por linha', onclick: async () => { const { separarFrases } = await import('./api.js'); roteiro.value = separarFrases(roteiro.value); contar(); await guardarRoteiro(); } }, '¶ Separar em frases')),
      roteiro, conta, caixaFinais, h('div.linha-botoes', h('span.esp'), h('button.botao.primario', { onclick: async () => { await guardarRoteiro(); ir('voz'); } }, 'Continuar →'))],
    voz: () => [h('h2', 'Narração'), campo('Serviço de voz', sTts.el), campo('Voz', voz.el), linhaSis,
      h('div.linha-botoes', bVoz, h('button.botao', { onclick: () => arqVoz.click() }, 'Usar um áudio meu'), arqVoz), tocador, infoVoz, proxima('cenas')],
    cenas: () => [h('h2', 'Cenas'), avisoAgentes, cartoes, opcoesModo,
      h('div.lado', campo('Legenda', modeloLeg), campo('Palavras por vez', porVez), campo('Posição', posicao)),
      h('div.linha-botoes', h('button.botao', { onclick: () => garantirRequisitos({ projeto: id, modo, estilo: estiloAg.value, titulo: tituloDoModo(), extras: modo === 'codigo' ? extrasRef() : undefined, sempre: true }).catch((e) => aviso(e.message, 'erro')) }, 'O que precisa?'), h('span.esp'), bMontar)],
    montagem: () => [h('h2', 'Montagem e publicação'), h('p.dica', 'A linha do tempo é montada a partir da narração e das cenas. Depois de montada, ajuste tudo no editor.'),
      h('div.linha-botoes', h('a.botao.primario', { href: `#/editor/${id}` }, 'Abrir no editor'), bPub), pub],
  };
  function ir(id) {
    atual = id;
    nav.replaceChildren(...ETAPAS.map(([e, nome]) => h(`button${e === atual ? '.on' : ''}${feita[e]() ? '.feita' : ''}`, { onclick: () => ir(e) }, nome)));
    corpo.replaceChildren(h('section.etapa', telas[id]()));
  }
  tela.replaceChildren(h('div.pagina.criar',
    h('div.cab-pagina', h('div', h('h1', projeto.nomeado ? projeto.nome : 'Novo vídeo'), h('p', `${c.tiposConteudo.find((t) => t.id === tipo.value)?.nome || ''} · ${segundos.selectedOptions[0]?.textContent || ''}`)), h('span.esp'), h('a.botao', { href: `#/editor/${id}` }, 'Abrir o editor')),
    nav,
    h('div.colunas', corpo,
      h('aside.lateral',
        bTudo,
        h('p.dica', 'Faz as etapas que faltam com as escolhas de cada etapa e abre o editor. O que já foi feito não é refeito.'),
        h('button.botao.cheio', { onclick: () => { sinal.cancelado = true; aviso('Cancelando…', 'info'); setTimeout(() => { sinal.cancelado = false; }, 2500); } }, 'Cancelar o que está rodando'),
        h('h3', { style: { marginTop: '14px' } }, 'Andamento'), logEl))));
  // Preferências escolhidas na tela Criar (tipo, legenda) e início automático do roteiro.
  if (projeto.preferencias?.tipo && [...tipo.options].some((o) => o.value === projeto.preferencias.tipo)) tipo.value = projeto.preferencias.tipo;
  { const m = projeto.preferencias?.minimo ?? (() => { try { return +localStorage.getItem('ss.minimo') || 0; } catch { return 0; } })(); if ([...minimoSel.options].some((o) => +o.value === m)) minimoSel.value = String(m); }
  const ctaDoTipo = () => c.tiposConteudo.find((t) => t.id === tipo.value)?.cta || '';
  cta.value = projeto.preferencias?.cta ?? ctaDoTipo(); ctaEditada = projeto.preferencias?.cta != null;
  tipo.addEventListener('change', () => { if (!ctaEditada || !cta.value.trim()) { cta.value = ctaDoTipo(); ctaEditada = false; } });
  cta.addEventListener('change', () => { projeto.preferencias = { ...(projeto.preferencias || {}), cta: cta.value.trim() }; salvar().catch(() => {}); });
  minimoSel.addEventListener('change', () => { contar(); try { localStorage.setItem('ss.minimo', minimoSel.value); } catch { /* sem armazenamento */ } projeto.preferencias = { ...(projeto.preferencias || {}), minimo: +minimoSel.value }; salvar().catch(() => {}); });
  contar();
  if (projeto.preferencias?.legenda && [...modeloLeg.options].some((o) => o.value === projeto.preferencias.legenda)) modeloLeg.value = projeto.preferencias.legenda;
  try {
    let esc = JSON.parse(localStorage.getItem('ss.estiloCena') || 'null');
    let deVolta = false;
    // Projeto que já tinha uma referência: o projeto guarda só o id; o texto é relido da pasta do Clacky.
    const guardada = projeto.preferencias?.refClacky;
    if (!esc && guardada?.refId) {
      const b = await api('/clacky/biblioteca').catch(() => null);
      const it = b?.itens?.find((x) => x.id === guardada.refId);
      // promptEstilo = o prompt sem as linhas de história da referência (a história é sempre a do usuário)
      if (it) { esc = { modo: 'codigo', estilo: guardada.estilo || it.estiloSugerido, nome: it.titulo, instrucaoClacky: it.promptEstilo ?? it.prompt, autor: it.autor, refId: it.id, pacotesPython: it.pacotesPython, pacotesNpm: it.pacotesNpm, ferramentas: it.ferramentas.map((f) => ({ nome: f.nome, id: f.id || null, tipo: f.tipo })) }; deVolta = true; }
    }
    // O roteiro segue o FORMATO da referência (só a estrutura, com marcadores [seu tema]; nunca o assunto dela).
    const preDaRef = (e) => {
      const f = e.formatoRoteiro || '';
      if (deVolta || !f || preRoteiro.value.trim()) return;
      // Duração da referência (ex.: "20-26s"): o roteiro tem que caber nela, senão o vídeo vira outra coisa (74 s em vez de 26 s).
      const maxSeg = Math.max(0, ...String(e.duracao || '').match(/\d+/g)?.map(Number) || [0]);
      const linhas = ['Formato do curta de referência (só a estrutura): ' + f,
        'Escreva o roteiro nesta estrutura com o tema do usuário. O assunto, os personagens e as falas são os do tema, nunca os da referência.'];
      if (maxSeg && maxSeg <= 180) linhas.push(`Duração do formato: ${e.duracao}. Escreva para caber nisso (cerca de ${Math.round(maxSeg * 2.5)} palavras), uma ideia por frase.`);
      // Formato com fotos de acervo, números e datas: precisa de fatos reais com nome, senão o vídeo não tem o que mostrar.
      if (e.precisaWeb) linhas.push('Use pessoas, lugares, empresas, datas e números REAIS e verificáveis, sempre com o nome (ex.: o nome do inventor, o ano, o valor). Eles viram as fotos de acervo, os números gigantes e as etiquetas de data do vídeo. Nada de "alguém" ou "um criador" genérico, nem de narração de ficção ("Nesse mundo…").');
      preRoteiro.value = linhas.join('\n');
      // a duração escolhida no Brief acompanha a da referência
      if (maxSeg && maxSeg <= 180) { const op = [...segundos.options].map((o) => +o.value).sort((a, b) => a - b).find((v) => v >= maxSeg) || +segundos.options[segundos.options.length - 1].value; segundos.value = String(op); }
      guardarRoteiro().catch(() => {});
    };
    if (esc?.modo === 'codigo' && [...estiloAg.options].some((o) => o.value === esc.estilo)) {
      modo = 'codigo'; estiloAg.value = esc.estilo; pintarResumoAg();
      if (esc.refId) {
        refClacky = esc; agEditado = false; encherAg();
        if (esc.instrucaoClacky && !deVolta) { textoAg.style.display = ''; bEditarAg.textContent = 'Fechar o prompt'; }
        pintarRef();
        if (!deVolta) { projeto.preferencias = { ...(projeto.preferencias || {}), refClacky: { refId: esc.refId, estilo: esc.estilo } }; salvar().catch(() => {}); }
        // o roteiro também segue o FORMATO da referência (ex.: "o que A e B têm em comum"), senão o vídeo não casa com o prompt
        preDaRef(esc);
      }
      pintarModo(); localStorage.removeItem('ss.estiloCena');
      const nomeEst = estiloAg.selectedOptions[0]?.textContent.split('  ·  ')[0] || esc.estilo;
      if (!deVolta) aviso(esc.refId ? `Estilo "${nomeEst}" escolhido, com a referência "${esc.nome}".` : `Estilo "${esc.nome}" escolhido na biblioteca.`, 'info', 6000);
    }
    else if (esc?.modo === 'imagens' && [...estiloImg.options].some((o) => o.value === esc.estilo)) { modo = 'imagens'; estiloImg.value = esc.estilo; pintarModo(); localStorage.removeItem('ss.estiloCena'); if (esc.refId) { preDaRef(esc); if (projeto.preferencias?.refClacky) { delete projeto.preferencias.refClacky; salvar().catch(() => {}); } } aviso(esc.refId ? `Modo Imagens geradas (${esc.estilo}) escolhido para a referência "${esc.nome}": o original é feito com gerador de imagem.` : `Estilo "${esc.nome}" escolhido na biblioteca.`, 'info', 6000); }
  } catch { /* sem armazenamento */ }
  escolherMaePorTipo();
  // Repete o modo/estilo de cena guardado (ex.: vídeo do Final A/B herda o do original)
  const cenaGuardada = projeto.preferencias?.cena;
  if (cenaGuardada && !localStorage.getItem?.('ss.estiloCena')) {
    if ([...estiloAg.options].some((o) => o.value === cenaGuardada.estiloAg)) estiloAg.value = cenaGuardada.estiloAg;
    if ([...estiloImg.options].some((o) => o.value === cenaGuardada.estiloImg)) estiloImg.value = cenaGuardada.estiloImg;
    if (cenaGuardada.modeloAg != null && [...modeloAg.options].some((o) => o.value === cenaGuardada.modeloAg)) modeloAg.value = cenaGuardada.modeloAg;
    if (cenaGuardada.modo) { modo = cenaGuardada.modo; pintarModo(); pintarResumoAg(); }
  }
  if (projeto.continuacao) log(`Este vídeo continua "${projeto.continuacao.nome}" (Final ${projeto.continuacao.qual}).${projeto.continuacao.pastaAgente ? ' O agente vai reaproveitar os personagens e o código do original.' : ''}`);
  try { const pm = localStorage.getItem('ss.promptMae'); if (pm && promptsMae.some((p) => p.id === pm)) { selMae.value = pm; selMae.dispatchEvent(new Event('change')); localStorage.removeItem('ss.promptMae'); } } catch { /* segue */ }
  ir(atual);
  // depois de gerar roteiro/voz, a navegação marca a etapa como feita
  const marcar = () => ir(atual);
  for (const b of [bRoteiro, bVoz]) b.addEventListener('click', () => setTimeout(function espera() { if (b.disabled) setTimeout(espera, 800); else marcar(); }, 800));
  if (/[?&]tudo=1/.test(location.hash)) { history.replaceState(null, '', location.hash.replace(/[?&]tudo=1/, '')); setTimeout(() => bTudo.click(), 400); }
  if (/[?&]auto=1/.test(location.hash) && !roteiro.value.trim()) { history.replaceState(null, '', location.hash.replace(/[?&]auto=1/, '')); bRoteiro.click(); }
  return () => { sinal.cancelado = true; };
}
