// Tela Assets (plano p. 21): mascotes, imagens, presets e áudio reutilizáveis por canal, com origem e licença.
import { api, h, aviso, tarefa, processo, fmtTempo } from './api.js';

const ABAS = [['mascotes', 'Mascotes'], ['imagens', 'Imagens'], ['presets', 'Presets'], ['audio', 'Áudio']];
const ORIGENS = { enviado: 'enviado', gerado: 'gerado', acervo: 'acervo' };
const cab = (titulo, sub, ...direita) => h('div.cab-pagina', h('div', h('h1', titulo), sub ? h('p', sub) : null), h('span.esp'), ...direita);
const campo = (rot, el) => h('label.campo', h('span', rot), el);
const urlDe = (it) => `/api/assets/arquivo/${it.id}?v=${it.versao || 1}`;
const linhas = (t) => String(t || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

// Envio cru com barra: o arquivo vai no corpo e os dados na query.
function enviarCru(caminho, arquivo, aoProgresso) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', caminho);
    x.upload.onprogress = (e) => aoProgresso?.(e.loaded / Math.max(1, e.total));
    x.onload = () => { let j = null; try { j = JSON.parse(x.responseText); } catch { /* sem JSON */ } x.status < 300 ? resolve(j) : reject(new Error(j?.erro || `Falha no envio (${x.status})`)); };
    x.onerror = () => reject(new Error('Falha no envio'));
    x.send(arquivo);
  });
}
async function enviarVarios(arquivos, params) {
  const l = [...arquivos];
  if (!l.length) return 0;
  const proc = processo(l.length > 1 ? `Enviando ${l.length} arquivos` : 'Enviando arquivo');
  let ok = 0;
  try {
    for (const [i, a] of l.entries()) {
      const q = new URLSearchParams({ ...params, nome: a.name });
      const r = await enviarCru(`/api/assets/enviar?${q}`, a, (f) => proc.progresso((i + f) / l.length, `${a.name} (${i + 1} de ${l.length})`));
      // Foto de mascote sem ficha: o servidor cria um rascunho no 1º envio; os próximos vão para ele.
      if (params.tipo === 'mascote' && !params.mascote && r?.mascote) { params.mascote = r.mascote; delete params.nomeMascote; }
      ok++;
    }
    proc.ok(`${ok} arquivo(s) na biblioteca.`);
  } catch (e) { proc.erro(e.message); aviso(e.message, 'erro'); }
  return ok;
}

// Seletor de serviço que chega depois: a lista de conexões pode demorar na primeira vez (testa as assinaturas)
// e a aba não deve ficar em branco esperando.
function adiado(fabrica) {
  const el = h('div', h('small.dica', 'Carregando serviços…'));
  let s = null;
  const pronto = fabrica().then((r) => { s = r; el.replaceChildren(r.el); return r; }).catch((e) => { el.replaceChildren(h('small.erro', e.message)); return null; });
  return { el, pronto, valor: () => s?.valor() || {} };
}
const seletorImagem = () => adiado(() => import('./provedores.js').then((m) => m.seletor('imagem')));

function modal(titulo, ...conteudo) {
  const fechar = () => { fundo.remove(); window.removeEventListener('keydown', esc); };
  const esc = (e) => { if (e.key === 'Escape') fechar(); };
  const fundo = h('div.modal', { onclick: (e) => { if (e.target === fundo) fechar(); } }, h('div.caixa', h('h2', titulo), ...conteudo));
  window.addEventListener('keydown', esc);
  document.body.append(fundo);
  return fechar;
}

export async function abrir(tela, id) {
  let aba = ABAS.some(([a]) => a === id) ? id : 'mascotes';
  let dados, listaCanais;
  const nomeCanal = (c) => (c ? listaCanais.canais.find((x) => x.id === c)?.nome || 'canal apagado' : 'Todos os canais');
  async function carregar() { [dados, listaCanais] = await Promise.all([api('/assets'), api('/canais')]); }
  await carregar();
  const recarregar = async () => { await carregar(); pintar(); };

  const seletorCanal = (valor, rotuloTodos = 'Todos os canais') => h('select', h('option', { value: '' }, rotuloTodos),
    listaCanais.canais.map((c) => h('option', { value: c.id, selected: c.id === valor }, c.nome + (c.id === listaCanais.ativo ? ' (ativo)' : ''))));
  const selos = (it) => [h(`span.selo-tipo.as-origem-${it.origem}`, ORIGENS[it.origem] || it.origem), h('span.selo-tipo', { title: 'Licença' }, it.licenca), it.versao > 1 ? h('span.selo-tipo', `v${it.versao}`) : null];

  // ------------------------------------------------ ações comuns de um item
  async function usarEmProjeto(it) {
    const lista = await api('/projetos');
    const fechar = modal('Usar em um projeto',
      h('p.dica', `"${it.nome}" será COPIADO para a mídia do projeto. O original continua na biblioteca, sem alteração.`),
      lista.length ? h('div.as-lista-proj', lista.map((p) => h('div.linha-item', h('b', p.nome), h('small.dica', new Date(p.alterado).toLocaleDateString('pt-BR')), h('span.esp'),
        h('button.botao.pequeno.primario', { onclick: async (e) => {
          e.target.disabled = true;
          try { const r = await api(`/assets/itens/${it.id}/usar`, { metodo: 'POST', corpo: { projeto: p.id } }); aviso(`Copiado para "${r.projeto.nome}". Está na mídia do projeto.`); fechar(); }
          catch (er) { aviso(er.message, 'erro'); e.target.disabled = false; }
        } }, 'Copiar para este')))) : h('div.vazio', h('b', 'Nenhum projeto'), 'Crie um projeto na tela Criar.'),
      h('div.linha-botoes', h('span.esp'), h('button.botao', { onclick: () => fechar() }, 'Fechar')));
  }
  function editarItem(it) {
    const nome = h('input', { type: 'text', value: it.nome });
    const licenca = h('input', { type: 'text', value: it.licenca === 'não informada' ? '' : it.licenca, placeholder: 'Ex.: própria, CC0, CC BY 4.0 – autor' });
    const credito = h('input', { type: 'text', value: it.credito || '', placeholder: 'Como dar o crédito, se a licença pedir' });
    const etiquetas = h('input', { type: 'text', value: (it.etiquetas || []).join(', '), placeholder: 'separadas por vírgula' });
    const canal = it.tipo === 'mascote' ? null : seletorCanal(it.canal);
    const arq = h('input', { type: 'file', accept: it.tipo === 'audio' ? 'audio/*' : 'image/*', style: { display: 'none' } });
    arq.addEventListener('change', async () => {
      const a = arq.files[0]; if (!a) return;
      const proc = processo('Enviando nova versão');
      try { await enviarCru(`/api/assets/itens/${it.id}/arquivo?nome=${encodeURIComponent(a.name)}`, a, (f) => proc.progresso(f)); proc.ok('Nova versão guardada.'); fechar(); recarregar(); }
      catch (e) { proc.erro(e.message); }
    });
    const fechar = modal('Editar item',
      campo('Nome', nome), campo('Licença', licenca), campo('Crédito', credito), canal ? campo('Canal', canal) : null, campo('Etiquetas', etiquetas),
      h('p.dica', `Origem: ${it.origem}${it.provedor ? ' · ' + it.provedor : ''} · versão ${it.versao || 1} · criado em ${new Date(it.criado).toLocaleString('pt-BR')}`),
      it.prompt ? h('details', h('summary.dica', 'Prompt usado'), h('pre.as-prompt', it.prompt)) : null,
      h('div.linha-botoes', h('button.botao', { onclick: () => arq.click() }, 'Enviar nova versão do arquivo'), arq, h('span.esp'),
        h('button.botao', { onclick: () => fechar() }, 'Cancelar'),
        h('button.botao.primario', { onclick: async () => {
          try {
            await api(`/assets/itens/${it.id}`, { metodo: 'PUT', corpo: { nome: nome.value, licenca: licenca.value, credito: credito.value, etiquetas: etiquetas.value, ...(canal ? { canal: canal.value || null } : {}) } });
            aviso('Item salvo.'); fechar(); recarregar();
          } catch (e) { aviso(e.message, 'erro'); }
        } }, 'Salvar')));
  }
  async function apagarItem(it, pergunta) {
    if (!confirm(pergunta || `Apagar "${it.nome}" da biblioteca?\n\nO arquivo sai da pasta assets/. Cópias já usadas em projetos continuam nos projetos.`)) return;
    try { await api(`/assets/itens/${it.id}`, { metodo: 'DELETE' }); aviso('Apagado da biblioteca.'); recarregar(); } catch (e) { aviso(e.message, 'erro'); }
  }
  const botoesItem = (it, { usar = true } = {}) => h('div.as-acoes',
    usar ? h('button.botao.pequeno', { onclick: () => usarEmProjeto(it) }, 'Usar em um projeto') : null,
    h('button.botao.pequeno', { onclick: () => editarItem(it) }, 'Editar'),
    h('button.botao.pequeno.fantasma.perigo', { title: 'Apagar', onclick: () => apagarItem(it) }, 'Apagar'));
  const cartaoImagem = (it, extra) => h('div.as-item',
    h('a.as-miniatura', { href: urlDe(it), target: '_blank', rel: 'noopener', title: 'Abrir em tamanho real' }, h('img', { src: urlDe(it), loading: 'lazy', alt: it.nome })),
    h('div.as-item-corpo', h('b', { title: it.nome }, it.nome), h('div.as-selos', selos(it)),
      h('small.dica', [it.tipo !== 'mascote' ? nomeCanal(it.canal) : null, it.largura ? `${it.largura}×${it.altura}` : null, it.credito ? `crédito: ${it.credito}` : null].filter(Boolean).join(' · ')),
      it.etiquetas?.length ? h('div.as-etiquetas', it.etiquetas.map((e) => h('span', '#' + e))) : null,
      extra || botoesItem(it)));

  // ------------------------------------------------ aba Mascotes
  let mascoteSel = dados.mascotes[0]?.id || null, novoMascote = false;
  // Ficha editada e ainda não salva (sobrevive ao repintar depois de enviar fotos ou montar com IA).
  let pendente = null; // { id, valores, ia?: { modelo, fotos, campos, incertos, anterior, nomeSugerido } }
  const CAMPOS_IA = ['nome', 'descricao', 'idade', 'roupa', 'paleta', 'proporcoes', 'personalidade', 'expressoes', 'poses', 'notas'];
  async function abaMascotes() {
    const m = novoMascote ? null : dados.mascotes.find((x) => x.id === mascoteSel) || null;
    const chave = m?.id || 'novo';
    if (pendente && pendente.id !== chave) pendente = null;
    const v = pendente ? { ...(m || {}), ...pendente.valores } : m || {};
    const el = {};
    const t = (k, ph, rows) => (el[k] = rows ? h('textarea', { rows, placeholder: ph, value: v[k] || '' }) : h('input', { type: 'text', placeholder: ph, value: v[k] || '' }));
    el.canal = seletorCanal(v.canal ?? (m ? null : listaCanais.ativo));
    const lerFicha = () => ({ id: m?.id, ...Object.fromEntries(Object.entries(el).map(([k, e]) => [k, k === 'canal' ? e.value || null : e.value.trim()])) });
    async function salvarFicha(silencioso) {
      const r = await api('/assets/mascotes', { metodo: 'POST', corpo: lerFicha() });
      mascoteSel = r.id; novoMascote = false; pendente = null;
      if (!silencioso) aviso('Ficha salva.');
      return r;
    }
    const guardarPendente = (id = chave) => { pendente = { ...(pendente || {}), id, valores: lerFicha() }; };

    // Fotos do personagem: podem ser enviadas antes de preencher a ficha (vira um rascunho).
    const fotosM = m ? dados.itens.filter((x) => x.mascote === m.id && x.referencia).sort((a, b) => a.criado - b.criado) : [];
    const fotosUsadas = fotosM.length ? fotosM : m ? dados.itens.filter((x) => x.mascote === m.id && x.estado === 'aprovado') : [];
    const entradaFotos = h('input', { type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' } });
    entradaFotos.addEventListener('change', async () => {
      const params = { tipo: 'mascote', licenca: 'própria' };
      if (m) params.mascote = m.id; else { params.nomeMascote = el.nome.value.trim(); if (el.canal.value) params.canal = el.canal.value; }
      const valores = lerFicha();
      const n = await enviarVarios(entradaFotos.files, params);
      entradaFotos.value = '';
      if (!n) return;
      if (params.mascote) {
        mascoteSel = params.mascote; novoMascote = false;
        pendente = { ...(pendente || {}), id: params.mascote, valores: { ...valores, id: params.mascote } };
        if (!valores.nome) delete pendente.valores.nome; // o rascunho já tem nome provisório
      }
      recarregar();
    });
    const bMontar = h('button.botao.primario', { disabled: !fotosUsadas.length, title: fotosUsadas.length ? '' : 'Envie fotos do personagem primeiro', onclick: () => montar() }, 'Montar com IA');
    async function montar() {
      bMontar.disabled = true;
      try {
        const r = await tarefa(`/assets/mascotes/${m.id}/montar`, {}, null, null, { titulo: 'Montando a ficha com IA' });
        const anterior = lerFicha();
        const campos = [];
        let nomeSugerido = null;
        for (const k of CAMPOS_IA) {
          const novo = r.ficha?.[k];
          if (!novo) continue;
          // Nome só é trocado em rascunho ou ficha sem nome; nos outros casos vira sugestão clicável.
          if (k === 'nome' && m && !m.rascunho && anterior.nome) { if (novo !== anterior.nome) nomeSugerido = novo; continue; }
          el[k].value = novo; campos.push(k);
        }
        pendente = { id: m.id, valores: lerFicha(), ia: { modelo: r.modelo, fotos: r.fotos, campos, incertos: r.incertos || [], anterior, nomeSugerido } };
        aviso('Ficha preenchida pela IA. Revise e clique em Salvar ficha.');
        pintar();
      } catch (e) { aviso(e.message, 'erro'); bMontar.disabled = false; }
    }
    const ia = pendente?.ia;
    const faixaIa = ia ? h('div.as-ia-faixa',
      h('div', h('span', h('b', `Preenchido por ${ia.modelo} a partir de ${ia.fotos} foto(s). `), 'Nada foi gravado ainda: revise os campos destacados e clique em ', h('b', 'Salvar ficha'), '.'),
        ia.incertos.length ? h('small.dica', `A IA não teve certeza de: ${ia.incertos.join(', ')}.`) : null,
        ia.nomeSugerido ? h('small.dica', 'Nome sugerido: ', h('button.chip', { onclick: () => { el.nome.value = ia.nomeSugerido; ia.nomeSugerido = null; guardarPendente(); pintar(); } }, ia.nomeSugerido)) : null),
      h('button.botao.pequeno', { onclick: () => { pendente = { id: chave, valores: ia.anterior }; pintar(); } }, 'Desfazer')) : null;
    const blocoFotos = h('div.as-fotos',
      h('div.as-fotos-cab', h('b', 'Fotos do personagem'), h('small.dica', m ? `${fotosM.length} enviada(s)${!fotosM.length && fotosUsadas.length ? ` · a IA usa as ${fotosUsadas.length} aprovada(s)` : ''}` : 'Envie uma ou várias imagens: a IA olha e preenche a ficha.')),
      fotosUsadas.length ? h('div.as-fotos-tira', fotosUsadas.slice(0, 6).map((it) => h('img', { src: urlDe(it), alt: it.nome, title: it.nome }))) : null,
      h('div.linha-botoes', h('button.botao', { onclick: () => entradaFotos.click() }, fotosM.length ? 'Enviar mais fotos' : 'Enviar fotos'), entradaFotos,
        m ? bMontar : null, h('small.dica', m ? 'Preenche todos os campos a partir das fotos (Claude Code da sua assinatura). Você revisa antes de salvar.' : 'Ao enviar, um rascunho de mascote é criado para guardar as fotos.')));

    const ficha = h('div.cartao',
      h('div.cartao-titulo', h('h3', m ? `Ficha: ${m.nome}` : 'Novo mascote'), m?.rascunho ? h('span.selo-tipo', 'rascunho') : null, h('span.esp'), m && Object.entries(dados.canais).filter(([, x]) => x.mascote === m.id).map(([c]) => h('span.selo-estado.ok', `mascote de ${nomeCanal(c)}`))),
      h('div.as-alerta', h('b', 'Consistência não garantida. '), 'Geradores que recebem só texto (sem imagem de referência) não desenham sempre o mesmo rosto. Aprove apenas as imagens que ficaram fiéis à ficha; LoRA treinado é opcional e fica fora deste programa.'),
      blocoFotos, faixaIa,
      campo('Nome', t('nome', 'Nome do personagem')), campo('Canal', el.canal),
      campo('Descrição visual (inglês)', t('descricao', 'Prompt fixo do personagem. Ex.: a small orange fox with a round face, big green eyes, blue scarf', 3)),
      h('div.grade-2', h('div', campo('Idade / época', t('idade', 'Ex.: adulto, anos 1920')), campo('Roupa', t('roupa', 'O que sempre veste'))),
        h('div', campo('Paleta', t('paleta', 'Ex.: #E8742A, #2F5D8A, #FFFFFF')), campo('Proporções', t('proporcoes', 'Ex.: 3 cabeças de altura, cabeça grande')))),
      campo('Personalidade', t('personalidade', 'Como age e reage', 2)),
      h('div.grade-2', campo('Expressões', t('expressoes', 'Uma por linha (em inglês para o gerador)', 4)), campo('Poses', t('poses', 'Uma por linha (em inglês para o gerador)', 4))),
      campo('Notas', t('notas', 'Direitos, referências, o que evitar', 2)),
      h('div.linha-botoes',
        m ? h('button.botao.perigo', { onclick: async () => {
          if (!confirm(`Apagar o mascote "${m.nome}" com TODAS as imagens dele na biblioteca?\n\nCópias já usadas em projetos continuam nos projetos.`)) return;
          await api(`/assets/mascotes/${m.id}`, { metodo: 'DELETE' }); mascoteSel = null; aviso('Mascote apagado.'); recarregar();
        } }, 'Apagar mascote') : null,
        h('span.esp'), h('button.botao.primario', { onclick: async () => { try { await salvarFicha(); recarregar(); } catch (e) { aviso(e.message, 'erro'); } } }, 'Salvar ficha')));
    if (ia) { for (const k of ia.campos) el[k]?.classList.add('as-ia'); for (const k of ia.incertos) el[k]?.classList.add('as-incerto'); }

    // Gerar
    let gerar;
    if (m) {
      const gerador = seletorImagem();
      const canalM = listaCanais.canais.find((c) => c.id === (m.canal || listaCanais.ativo));
      const estilo = h('select',
        canalM?.fraseDeEstilo ? h('option', { value: 'canal' }, `Frase de estilo do canal "${canalM.nome}"`) : null,
        dados.estilosImagem.map((e) => h('option', { value: e.id }, e.nome)));
      const pose = h('input', { type: 'text', placeholder: 'Ex.: waving hello, smiling / surprised face close-up', list: 'as-poses' });
      const sugestoes = [...linhas(m.expressoes), ...linhas(m.poses)];
      const verPrompt = h('pre.as-prompt', { hidden: true });
      const rodar = async (tipo, botao) => {
        botao.disabled = true;
        try {
          await salvarFicha(true);
          await gerador.pronto;
          if (!gerador.valor().provedor) throw new Error('Nenhum gerador de imagem pronto. Abra Conexões.');
          const corpo = { tipo, pose: pose.value.trim(), estilo: estilo.value, ...gerador.valor() };
          await tarefa(`/assets/mascotes/${m.id}/gerar`, corpo, null, null, { titulo: tipo === 'folha' ? 'Gerando folha de personagem' : 'Gerando pose do mascote' });
          aviso('Imagem pronta: aguardando a sua aprovação.');
          await recarregar();
        } catch (e) { aviso(e.message, 'erro'); botao.disabled = false; }
      };
      const bFolha = h('button.botao.primario', { onclick: () => rodar('folha', bFolha) }, 'Gerar folha de personagem');
      const bPose = h('button.botao', { onclick: () => { if (!pose.value.trim()) return aviso('Escreva a pose ou a expressão.', 'erro'); rodar('pose', bPose); } }, 'Gerar pose/expressão');
      const refs = h('input', { type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' } });
      refs.addEventListener('change', async () => { if (await enviarVarios(refs.files, { tipo: 'mascote', mascote: m.id, licenca: 'própria' })) recarregar(); });
      gerar = h('div.cartao',
        h('h3', 'Gerar e enviar imagens'),
        campo('Gerador', gerador.el), campo('Estilo', estilo),
        h('div.linha-botoes', bFolha, h('small.dica', 'Frente, três quartos, lado, costas e 4 expressões numa folha só.')),
        campo('Pose ou expressão', pose), h('datalist#as-poses', sugestoes.map((s) => h('option', { value: s }))),
        sugestoes.length ? h('div.as-sugestoes', sugestoes.map((s) => h('button.chip', { onclick: () => { pose.value = s; } }, s))) : h('p.dica', 'Liste expressões e poses na ficha para escolher com um clique.'),
        h('div.linha-botoes', bPose,
          h('button.botao.fantasma', { onclick: async () => {
            try { await salvarFicha(true); const r = await api(`/assets/mascotes/${m.id}/prompt?${new URLSearchParams({ tipo: pose.value.trim() ? 'pose' : 'folha', pose: pose.value.trim(), estilo: estilo.value })}`); verPrompt.textContent = r.prompt; verPrompt.hidden = false; }
            catch (e) { aviso(e.message, 'erro'); }
          } }, 'Ver o prompt'),
          h('span.esp'), h('button.botao', { onclick: () => refs.click() }, 'Enviar referências próprias'), refs),
        verPrompt);
    }

    // Imagens do mascote
    const imgs = m ? dados.itens.filter((x) => x.mascote === m.id).sort((a, b) => b.criado - a.criado) : [];
    const pend = imgs.filter((x) => x.estado !== 'aprovado'), aprov = imgs.filter((x) => x.estado === 'aprovado');
    const galeria = m ? h('div.cartao',
      h('div.cartao-titulo', h('h3', `Aguardando aprovação (${pend.length})`)),
      pend.length ? h('div.as-grade', pend.map((it) => cartaoImagem(it, h('div.as-acoes',
        h('button.botao.pequeno.primario', { onclick: async () => { await api(`/assets/itens/${it.id}/aprovar`, { metodo: 'POST' }); aviso('Aprovada: já pode ser reutilizada.'); recarregar(); } }, 'Aprovar'),
        h('button.botao.pequeno.perigo', { onclick: () => apagarItem(it, `Descartar "${it.nome}"? A imagem é apagada.`) }, 'Descartar'))))) : h('p.dica', 'Nada esperando. Cada imagem gerada aparece aqui até você aprovar ou descartar.'),
      h('h4', `Aprovadas e referências (${aprov.length})`),
      aprov.length ? h('div.as-grade', aprov.map((it) => cartaoImagem(it))) : h('p.dica', 'Nenhuma imagem aprovada ainda.')) : null;

    // Lateral
    const capa = (mm) => dados.itens.find((x) => x.mascote === mm.id && x.estado === 'aprovado');
    const usarCanal = m ? (() => {
      const sel = seletorCanal(m.canal || listaCanais.ativo, '— escolha o canal —');
      return h('div.as-bloco', h('h4', 'Mascote do canal'), sel, h('button.botao.cheio', { disabled: !aprov.length, title: aprov.length ? '' : 'Aprove pelo menos uma imagem antes', onclick: async () => {
        if (!sel.value) return aviso('Escolha o canal.', 'erro');
        try { await api(`/assets/mascotes/${m.id}/canal`, { metodo: 'POST', corpo: { canal: sel.value } }); aviso(`"${m.nome}" agora é o mascote de ${nomeCanal(sel.value)}.`); recarregar(); } catch (e) { aviso(e.message, 'erro'); }
      } }, 'Usar como mascote do canal'), aprov.length ? null : h('small.dica', 'Disponível depois de aprovar uma imagem.'));
    })() : null;
    const lateral = h('aside.lateral', h('h3', 'Mascotes'),
      dados.mascotes.length ? dados.mascotes.map((mm) => h(`div.linha-item.as-mascote-linha${mm.id === m?.id ? '.on' : ''}`, { onclick: () => { mascoteSel = mm.id; novoMascote = false; pintar(); } },
        capa(mm) ? h('img.as-capa', { src: urlDe(capa(mm)), alt: '' }) : h('span.as-capa.vazia', mm.nome.slice(0, 1).toUpperCase()),
        h('div', h('b', mm.nome), h('small.dica', nomeCanal(mm.canal) + (mm.rascunho ? ' · rascunho' : ''))))) : h('p.dica', 'Nenhum mascote ainda.'),
      h('button.botao.cheio', { onclick: () => { novoMascote = true; pintar(); } }, '+ Novo mascote'),
      usarCanal);
    return h('div.colunas', h('div', ficha, gerar, galeria), lateral);
  }

  // ------------------------------------------------ aba Imagens
  const filtroImg = { canal: '', origem: '', etiqueta: '', busca: '' };
  async function abaImagens() {
    // Enviar
    const licenca = h('input', { type: 'text', value: 'própria', placeholder: 'Ex.: própria, CC0, CC BY 4.0 – autor' });
    const credito = h('input', { type: 'text', placeholder: 'Opcional' });
    const canalEnv = seletorCanal(listaCanais.ativo);
    const etiqEnv = h('input', { type: 'text', placeholder: 'Ex.: fundo, logo, cenário' });
    const arqs = h('input', { type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' } });
    arqs.addEventListener('change', async () => {
      if (!licenca.value.trim()) { arqs.value = ''; return aviso('Preencha a licença.', 'erro'); }
      if (await enviarVarios(arqs.files, { tipo: 'imagem', licenca: licenca.value.trim(), credito: credito.value.trim(), canal: canalEnv.value, etiquetas: etiqEnv.value })) recarregar();
    });
    // Gerar
    const gerador = seletorImagem();
    const prompt = h('textarea', { rows: 3, placeholder: 'Descreva a imagem (em inglês funciona melhor)' });
    const formato = h('select', h('option', { value: 'vertical' }, 'Vertical 9:16'), h('option', { value: 'quadrado' }, 'Quadrado 1:1'), h('option', { value: 'paisagem' }, 'Paisagem 16:9'));
    const canalGer = seletorCanal(listaCanais.ativo);
    const etiqGer = h('input', { type: 'text', placeholder: 'Opcional' });
    const bGerar = h('button.botao.primario', { onclick: async () => {
      if (!prompt.value.trim()) return aviso('Escreva o prompt.', 'erro');
      bGerar.disabled = true;
      await gerador.pronto;
      try { await tarefa('/assets/gerar-imagem', { ...gerador.valor(), prompt: prompt.value.trim(), formato: formato.value, canal: canalGer.value, etiquetas: etiqGer.value }, null, null, { titulo: 'Gerando imagem para a biblioteca' }); aviso('Imagem guardada na biblioteca.'); recarregar(); }
      catch (e) { aviso(e.message, 'erro'); bGerar.disabled = false; }
    } }, 'Gerar');

    // Lista e filtros
    const todas = dados.itens.filter((x) => x.tipo === 'imagem');
    const etiquetas = [...new Set(todas.flatMap((x) => x.etiquetas || []))].sort();
    const passa = (x) => (!filtroImg.canal || !x.canal || x.canal === filtroImg.canal) && (!filtroImg.origem || x.origem === filtroImg.origem)
      && (!filtroImg.etiqueta || (x.etiquetas || []).includes(filtroImg.etiqueta)) && (!filtroImg.busca || `${x.nome} ${x.prompt || ''} ${x.licenca}`.toLowerCase().includes(filtroImg.busca));
    const grade = h('div');
    const pintarGrade = () => {
      const vis = todas.filter(passa).sort((a, b) => b.criado - a.criado);
      grade.replaceChildren(vis.length ? h('div.as-grade', vis.map((it) => cartaoImagem(it)))
        : h('div.vazio', h('b', todas.length ? 'Nada com esse filtro' : 'Nenhuma imagem na biblioteca'), todas.length ? 'Troque o filtro.' : 'Envie arquivos seus ou gere por prompt.'));
    };
    const fCanal = seletorCanal(filtroImg.canal, 'Todos os canais');
    fCanal.addEventListener('change', () => { filtroImg.canal = fCanal.value; pintarGrade(); });
    const fBusca = h('input', { type: 'search', placeholder: 'Buscar por nome, prompt ou licença', value: filtroImg.busca });
    fBusca.addEventListener('input', () => { filtroImg.busca = fBusca.value.trim().toLowerCase(); pintarGrade(); });
    const chips = h('div.filtros');
    const pintarChips = () => chips.replaceChildren(
      h('label.chip.as-filtro-canal', 'Canal ', fCanal),
      ...[['', 'Todas'], ['enviado', 'Enviadas'], ['gerado', 'Geradas'], ['acervo', 'Acervo']].map(([o, n]) => h(`button.chip${filtroImg.origem === o ? '.on' : ''}`, { onclick: () => { filtroImg.origem = o; pintarChips(); pintarGrade(); } }, n)),
      ...etiquetas.map((e) => h(`button.chip${filtroImg.etiqueta === e ? '.on' : ''}`, { onclick: () => { filtroImg.etiqueta = filtroImg.etiqueta === e ? '' : e; pintarChips(); pintarGrade(); } }, '#' + e)),
      fBusca);
    pintarChips(); pintarGrade();
    return h('div',
      h('div.grade-2.as-duas',
        h('div.cartao', h('h3', 'Enviar imagens'), campo('Licença', licenca), campo('Crédito', credito), campo('Canal', canalEnv), campo('Etiquetas', etiqEnv),
          h('div.linha-botoes', h('button.botao.primario', { onclick: () => arqs.click() }, 'Escolher arquivos'), arqs, h('small.dica', 'PNG, JPG, WEBP, GIF ou AVIF. Vários de uma vez.'))),
        h('div.cartao', h('h3', 'Gerar por prompt'), campo('Gerador', gerador.el), campo('Prompt', prompt), campo('Formato', formato), campo('Canal', canalGer), campo('Etiquetas', etiqGer),
          h('div.linha-botoes', h('span.esp'), bGerar))),
      h('div.secao-cab', h('h2', `Biblioteca de imagens (${todas.length})`)), chips, grade);
  }

  // ------------------------------------------------ aba Presets
  let presetEditando = null;
  async function abaPresets() {
    const [{ MODELOS_LEGENDA }, { TRANSICOES }, { previaLegenda }] = await Promise.all([import('./editor/modelos.js'), import('./editor/compositor.js'), import('./editor/previas.js')]);
    const nomeLeg = (id) => MODELOS_LEGENDA.find((x) => x.id === id)?.nome || id;
    const nomeTrans = (id) => TRANSICOES.find((x) => x[0] === id)?.[1] || id;
    const nomeEst = (id) => dados.estilosImagem.find((x) => x.id === id)?.nome || id;

    let form = null;
    if (presetEditando) {
      const v = presetEditando;
      const nome = h('input', { type: 'text', value: v.nome || '', placeholder: 'Ex.: Tinta noturna' });
      const canal = seletorCanal(v.canal);
      const frase = h('textarea', { rows: 3, value: v.fraseDeEstilo || '', placeholder: 'Em inglês. Vale para todas as imagens geradas no canal.' });
      const estilo = h('select', h('option', { value: '' }, '—'), dados.estilosImagem.map((e) => h('option', { value: e.id, selected: v.estiloImagem === e.id }, e.nome)));
      const legenda = h('select', h('option', { value: '' }, '—'), MODELOS_LEGENDA.map((m) => h('option', { value: m.id, selected: v.legenda === m.id }, m.nome)));
      const grupos = [...new Set(TRANSICOES.map((x) => x[2]))];
      const transicao = h('select', h('option', { value: '' }, '—'), grupos.map((g) => h('optgroup', { label: g }, TRANSICOES.filter((x) => x[2] === g).map(([id, n]) => h('option', { value: id, selected: v.transicao === id }, n)))));
      const notas = h('textarea', { rows: 2, value: v.notas || '', placeholder: 'Quando usar, o que evitar' });
      const previa = h('div.as-previa-leg');
      const mostrar = () => previa.replaceChildren(legenda.value ? previaLegenda(legenda.value) : '');
      legenda.addEventListener('change', mostrar); mostrar();
      form = h('div.cartao', h('h3', v.id ? `Editar preset: ${v.nome}` : 'Novo preset'),
        campo('Nome', nome), campo('Canal', canal), campo('Frase de estilo', frase),
        campo('Estilo de imagem', h('div.as-linha', estilo, h('button.botao.pequeno', { onclick: () => { const e = dados.estilosImagem.find((x) => x.id === estilo.value); if (e) frase.value = e.prefixo; } }, 'Copiar a frase deste estilo'))),
        campo('Legenda', h('div.as-linha', legenda, previa)), campo('Transição padrão', transicao), campo('Notas', notas),
        h('p.dica', '"Aplicar ao canal" grava a frase de estilo (ou, sem ela, a do estilo de imagem) e a legenda no perfil do canal. A transição fica registrada aqui para você escolher no editor.'),
        h('div.linha-botoes', h('span.esp'), h('button.botao', { onclick: () => { presetEditando = null; pintar(); } }, 'Cancelar'),
          h('button.botao.primario', { onclick: async () => {
            try { await api('/assets/presets', { metodo: 'POST', corpo: { id: v.id, nome: nome.value, canal: canal.value || null, fraseDeEstilo: frase.value, estiloImagem: estilo.value, legenda: legenda.value, transicao: transicao.value, notas: notas.value } }); presetEditando = null; aviso('Preset salvo.'); recarregar(); }
            catch (e) { aviso(e.message, 'erro'); }
          } }, 'Salvar preset')));
    }

    const meus = h('div.cartao', h('div.cartao-titulo', h('h3', `Seus presets (${dados.presets.length})`), h('span.esp'), presetEditando ? null : h('button.botao.pequeno.primario', { onclick: () => { presetEditando = { canal: listaCanais.ativo }; pintar(); } }, '+ Novo preset')),
      dados.presets.length ? dados.presets.map((p) => {
        const alvo = seletorCanal(p.canal || listaCanais.ativo, '— canal —');
        return h('div.linha-item.as-preset',
          h('div.as-preset-info', h('b', p.nome), h('small.dica', [nomeCanal(p.canal), p.estiloImagem && `imagem: ${nomeEst(p.estiloImagem)}`, p.legenda && `legenda: ${nomeLeg(p.legenda)}`, p.transicao && `transição: ${nomeTrans(p.transicao)}`].filter(Boolean).join(' · ')),
            p.fraseDeEstilo ? h('small.as-frase', p.fraseDeEstilo) : null, p.notas ? h('small.dica', p.notas) : null),
          h('div.as-acoes', alvo, h('button.botao.pequeno.primario', { onclick: async () => {
            if (!alvo.value) return aviso('Escolha o canal.', 'erro');
            try { const r = await api(`/assets/presets/${p.id}/aplicar`, { metodo: 'POST', corpo: { canal: alvo.value } }); aviso(`Aplicado em "${r.canal.nome}": ${r.aplicados.join(' e ')}.`); listaCanais = await api('/canais'); } catch (e) { aviso(e.message, 'erro'); }
          } }, 'Aplicar ao canal'),
          h('button.botao.pequeno', { onclick: () => { presetEditando = p; pintar(); } }, 'Editar'),
          h('button.botao.pequeno.fantasma.perigo', { onclick: async () => { if (!confirm(`Apagar o preset "${p.nome}"?`)) return; await api(`/assets/presets/${p.id}`, { metodo: 'DELETE' }); recarregar(); } }, 'Apagar')));
      }) : h('p.dica', 'Nenhum preset seu ainda. Crie um do zero ou a partir de um estilo do catálogo abaixo.'));

    const gruposAgente = [...new Set(dados.estilosAgente.map((e) => e.grupo))];
    const gruposTrans = [...new Set(TRANSICOES.map((x) => x[2]))];
    const catalogo = [
      h('div.secao-cab', h('h2', 'Catálogo do programa'), h('span.selo-tipo', 'somente leitura')),
      h('div.cartao', h('h3', 'Estilos de imagem'), h('p.dica', 'A frase de cada estilo vai no começo de todo prompt de imagem.'),
        dados.estilosImagem.map((e) => h('div.linha-item.as-estilo', h('div', h('b', e.nome), h('small.as-frase', e.prefixo)),
          h('button.botao.pequeno', { onclick: () => { presetEditando = { nome: e.nome, estiloImagem: e.id, fraseDeEstilo: e.prefixo, canal: listaCanais.ativo }; pintar(); tela.scrollTo?.({ top: 0, behavior: 'smooth' }); } }, 'Criar preset deste')))),
      h('div.cartao', h('h3', 'Modelos de legenda'), h('div.as-legendas', MODELOS_LEGENDA.map((m) => h('div.as-legenda', previaLegenda(m.id), h('b', m.nome), h('small.dica', m.dica))))),
      h('div.cartao', h('h3', 'Animação por código'), h('p.dica', 'Estilos feitos pelo Claude Code com as skills instaladas (tinta, papercraft, 2D, 3D, palito…). Escolhidos na etapa Cenas do Criar.'),
        gruposAgente.map((g) => [h('h4', g), h('div.as-codigo', dados.estilosAgente.filter((e) => e.grupo === g).map((e) => h('div.linha-item', h('div', h('b', e.nome), h('small.dica', e.resumo)))))])),
      h('div.cartao', h('h3', 'Transições'), gruposTrans.map((g) => [h('h4', g), h('div.filtros', TRANSICOES.filter((x) => x[2] === g).map(([id, n]) => h('span.chip', { title: id }, n)))])),
    ];
    return h('div', form, meus, catalogo);
  }

  // ------------------------------------------------ aba Áudio
  const filtroAud = { canal: '', etiqueta: '' };
  async function abaAudio() {
    // Enviar
    const licenca = h('input', { type: 'text', placeholder: 'Obrigatória. Ex.: CC0, CC BY 4.0, YouTube Audio Library' });
    const credito = h('input', { type: 'text', placeholder: 'Ex.: Música de Fulano (link)' });
    const canalEnv = seletorCanal(listaCanais.ativo);
    const etiqEnv = h('input', { type: 'text', placeholder: 'Ex.: música, efeito, tensão' });
    const arqs = h('input', { type: 'file', accept: 'audio/*', multiple: true, style: { display: 'none' } });
    const bEscolher = h('button.botao.primario', { disabled: true, onclick: () => arqs.click() }, 'Escolher arquivos');
    licenca.addEventListener('input', () => { bEscolher.disabled = !licenca.value.trim(); });
    arqs.addEventListener('change', async () => {
      if (!licenca.value.trim()) { arqs.value = ''; return aviso('A licença é obrigatória.', 'erro'); }
      if (await enviarVarios(arqs.files, { tipo: 'audio', licenca: licenca.value.trim(), credito: credito.value.trim(), canal: canalEnv.value, etiquetas: etiqEnv.value })) recarregar();
    });

    // Testar voz
    let voz = null;
    const vozEl = h('div', h('small.dica', 'Carregando vozes…'));
    const serv = adiado(async () => {
      const { seletor, seletorDeVoz } = await import('./provedores.js');
      const s = await seletor('tts', { comModelo: false, aoMudar: () => voz?.carregar() });
      voz = await seletorDeVoz(() => s.valor().provedor);
      vozEl.replaceChildren(voz.el);
      voz.carregar();
      return s;
    });
    const frase = h('textarea', { rows: 2, placeholder: 'Digite uma frase para ouvir a voz' });
    const player = h('audio', { controls: true, hidden: true });
    const nomeVoz = h('input', { type: 'text', placeholder: 'Nome na biblioteca (opcional)' });
    const canalVoz = seletorCanal(listaCanais.ativo);
    let teste = null;
    const bGuardar = h('button.botao', { disabled: true, onclick: async () => {
      if (!teste) return;
      bGuardar.disabled = true;
      try { await api('/assets/guardar-voz', { metodo: 'POST', corpo: { ...teste, nome: nomeVoz.value.trim(), canal: canalVoz.value } }); teste = null; aviso('Fala guardada na biblioteca.'); recarregar(); }
      catch (e) { aviso(e.message, 'erro'); bGuardar.disabled = false; }
    } }, 'Guardar na biblioteca');
    const info = h('small.dica');
    const bTestar = h('button.botao.primario', { onclick: async () => {
      if (!frase.value.trim()) return aviso('Digite uma frase.', 'erro');
      bTestar.disabled = true;
      try {
        await serv.pronto;
        const { provedor } = serv.valor();
        if (!provedor || !voz) throw new Error('Nenhum serviço de voz pronto. Abra Conexões.');
        teste = await tarefa('/assets/testar-voz', { provedor, voz: voz.valor(), texto: frase.value.trim() }, null, null, { titulo: 'Testando a voz' });
        player.src = teste.url; player.hidden = false; player.play().catch(() => {});
        info.textContent = `${provedor}${teste.voz ? ' · ' + teste.voz : ''} · ${fmtTempo(teste.duracao)}`;
        bGuardar.disabled = false;
      } catch (e) { aviso(e.message, 'erro'); }
      bTestar.disabled = false;
    } }, 'Gerar e tocar');

    // Lista
    const todos = dados.itens.filter((x) => x.tipo === 'audio');
    const etiquetas = [...new Set(todos.flatMap((x) => x.etiquetas || []))].sort();
    const lista = h('div');
    const pintarLista = () => {
      const vis = todos.filter((x) => (!filtroAud.canal || !x.canal || x.canal === filtroAud.canal) && (!filtroAud.etiqueta || (x.etiquetas || []).includes(filtroAud.etiqueta))).sort((a, b) => b.criado - a.criado);
      lista.replaceChildren(vis.length ? h('div', vis.map((it) => h('div.linha-item.as-audio',
        h('div.as-audio-info', h('b', { title: it.nome }, it.nome), h('div.as-selos', selos(it), h('span.selo-tipo', fmtTempo(it.duracao))),
          h('small.dica', [nomeCanal(it.canal), it.credito && `crédito: ${it.credito}`, it.provedor].filter(Boolean).join(' · ')),
          it.etiquetas?.length ? h('div.as-etiquetas', it.etiquetas.map((e) => h('span', '#' + e))) : null),
        h('audio', { controls: true, preload: 'none', src: urlDe(it) }),
        botoesItem(it))))
        : h('div.vazio', h('b', todos.length ? 'Nada com esse filtro' : 'Nenhum áudio na biblioteca'), todos.length ? 'Troque o filtro.' : 'Envie músicas e efeitos com a licença, ou guarde uma fala de teste.'));
    };
    const fCanal = seletorCanal(filtroAud.canal);
    fCanal.addEventListener('change', () => { filtroAud.canal = fCanal.value; pintarLista(); });
    const chips = h('div.filtros');
    const pintarChips = () => chips.replaceChildren(h('label.chip.as-filtro-canal', 'Canal ', fCanal),
      h(`button.chip${!filtroAud.etiqueta ? '.on' : ''}`, { onclick: () => { filtroAud.etiqueta = ''; pintarChips(); pintarLista(); } }, 'Todos'),
      ...etiquetas.map((e) => h(`button.chip${filtroAud.etiqueta === e ? '.on' : ''}`, { onclick: () => { filtroAud.etiqueta = filtroAud.etiqueta === e ? '' : e; pintarChips(); pintarLista(); } }, '#' + e)));
    pintarChips(); pintarLista();
    return h('div',
      h('div.grade-2.as-duas',
        h('div.cartao', h('h3', 'Enviar música ou efeito'), campo('Licença *', licenca), campo('Crédito', credito), campo('Canal', canalEnv), campo('Etiquetas', etiqEnv),
          h('div.linha-botoes', bEscolher, arqs, h('small.dica', 'MP3, WAV, OGG, M4A, AAC ou FLAC. Sem licença o envio não conclui.'))),
        h('div.cartao', h('h3', 'Testar voz'), campo('Serviço', serv.el), campo('Voz', vozEl), campo('Frase', frase),
          h('div.linha-botoes', bTestar, info), player,
          h('div.as-guardar', nomeVoz, canalVoz, bGuardar))),
      h('div.secao-cab', h('h2', `Biblioteca de áudio (${todos.length})`)), chips, lista);
  }

  // ------------------------------------------------ moldura
  const corpo = h('div');
  const abas = h('div.abas-pagina');
  const TELAS = { mascotes: abaMascotes, imagens: abaImagens, presets: abaPresets, audio: abaAudio };
  let vez = 0;
  async function pintar() {
    const n = ++vez;
    const contagem = { mascotes: dados.mascotes.length, imagens: dados.itens.filter((x) => x.tipo === 'imagem').length, presets: dados.presets.length, audio: dados.itens.filter((x) => x.tipo === 'audio').length };
    abas.replaceChildren(...ABAS.map(([a, nome]) => h(`button${a === aba ? '.on' : ''}`, { onclick: () => { aba = a; history.replaceState(null, '', `#/assets/${a}`); pintar(); } }, nome, contagem[a] ? h('small.as-conta', String(contagem[a])) : null)));
    try {
      const el = await TELAS[aba]();
      if (n === vez) corpo.replaceChildren(el);
    } catch (e) { if (n === vez) corpo.replaceChildren(h('p.erro', e.message)); }
  }
  tela.replaceChildren(h('div.pagina', cab('Assets', 'Biblioteca reutilizável por canal: mascotes, imagens, presets e áudio, cada um com origem, licença e versão.'), abas, corpo));
  await pintar();
}
