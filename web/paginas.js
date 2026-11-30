// Telas da barra lateral: Biblioteca, Canais, Publicação, Agentes & API e Configurações.
import { api, h, aviso, tarefa, fmtTempo } from './api.js';
import { cartaoProjeto } from './cartoes.js';
import { MODELOS_CANAL } from './modelosCanal.js';

const consulta = () => new URLSearchParams(location.hash.split('?')[1] || '');
const cab = (titulo, sub, ...direita) => h('div.cab-pagina', h('div', h('h1', titulo), sub ? h('p', sub) : null), h('span.esp'), ...direita);
const campo = (rot, el) => h('label.campo', h('span', rot), el);

// ---------------------------------------------------------------- Biblioteca (p. 16)
export async function biblioteca(tela) {
  let lista = await api('/projetos');
  let filtro = 'todos', busca = consulta().get('q') || '';
  const FILTROS = [['todos', 'Todos'], ['rascunho', 'Rascunhos'], ['exportado', 'Exportados'], ['corte', 'Cortes'], ['longo', 'Vídeos longos']];
  const passa = (p) => (filtro === 'todos' || (filtro === 'rascunho' && !p.exportados && (!p.origem || p.origem === 'pesquisa' || p.origem === 'campanha')) || (filtro === 'exportado' && p.exportados) || (filtro === 'corte' && p.origem === 'corte') || (filtro === 'longo' && p.origem === 'longo') || (filtro === 'campanha' && p.origem === 'campanha'))
    && (!busca || p.nome.toLowerCase().includes(busca.toLowerCase()));
  const grade = h('div');
  const campoBusca = h('input', { type: 'search', placeholder: 'Buscar por nome', value: busca });
  campoBusca.addEventListener('input', () => { busca = campoBusca.value.trim(); pintar(); });
  const barra = h('div.filtros');
  const recarregar = async () => { lista = await api('/projetos'); pintar(); };
  function pintar() {
    barra.replaceChildren(...FILTROS.map(([f, t]) => h(`button.chip${f === filtro ? '.on' : ''}`, { onclick: () => { filtro = f; pintar(); } }, t, h('small', { style: { opacity: 0.6, marginLeft: '4px' } }, String(lista.filter((p) => { const o = filtro; filtro = f; const r = passa(p); filtro = o; return r; }).length)))), campoBusca);
    const vis = lista.filter(passa);
    grade.replaceChildren(vis.length ? h('div.projetos', vis.map((p) => {
      const c = cartaoProjeto(p, { aoMudar: recarregar });
      // ações extras da biblioteca
      c.querySelector('.acoes')?.append(
        h('button.botao.pequeno', { title: 'Duplicar', onclick: async () => { await api(`/projetos/${p.id}/duplicar`, { metodo: 'POST' }); aviso('Cópia criada.'); recarregar(); } }, 'Duplicar'),
        h('button.botao.pequeno', { title: 'Renomear', onclick: async () => { const n = prompt('Novo nome do projeto:', p.nome); if (!n?.trim()) return; const pr = await api(`/projetos/${p.id}`); pr.nome = n.trim(); pr.nomeado = true; await api(`/projetos/${p.id}`, { metodo: 'PUT', corpo: pr }); recarregar(); } }, 'Renomear'));
      return c;
    })) : h('div.vazio', h('b', lista.length ? 'Nada com esse filtro' : 'Biblioteca vazia'), lista.length ? 'Troque o filtro ou a busca.' : 'Crie um vídeo na tela Criar.'));
  }
  tela.replaceChildren(h('div.pagina', cab('Biblioteca', 'Todos os projetos deste computador.', h('a.botao', { href: '#/versoes/lixeira' }, '🗑 Lixeira'), h('a.botao.primario', { href: '#/' }, '+ Nova criação')), (await import('./cenas.js')).abasBiblioteca('projetos'), barra, grade));
  pintar();
}

// ---------------------------------------------------------------- Canais (p. 18)
export async function canais(tela) {
  let dados = await api('/canais');
  const [conex, { MODELOS_LEGENDA }] = await Promise.all([api('/conexoes').catch(() => ({ estilosImagem: [] })), import('./editor/modelos.js')]);
  let editando = dados.canais.find((c) => c.id === dados.ativo) || null;
  let aba = 'perfil';
  const recarregar = async () => { dados = await api('/canais'); editando = dados.canais.find((c) => c.id === editando?.id) || dados.canais.find((c) => c.id === dados.ativo) || null; pintar(); };
  const corpo = h('div');
  function formulario() {
    const v = editando || {};
    const el = {};
    const t = (k, ph, linhas) => (el[k] = linhas ? h('textarea', { rows: linhas, placeholder: ph, value: v[k] || '' }) : h('input', { type: 'text', placeholder: ph, value: v[k] || '' }));
    const abas = h('div.abas-pagina', [['perfil', 'Perfil'], ['identidade', 'Identidade'], ['estrategia', 'Estratégia']].map(([a, n]) => h(`button${a === aba ? '.on' : ''}`, { onclick: () => { aba = a; pintar(); } }, n)));
    const sel = (k, opcoes) => (el[k] = h('select', h('option', { value: '' }, '—'), opcoes.map(([id, n]) => h('option', { value: id, selected: v[k] === id }, n))));
    const telas = {
      perfil: [campo('Nome do canal', t('nome', 'Ex.: Curiosidades em 60 s')), campo('Descrição', t('descricao', 'Do que o canal trata, em uma frase', 2)),
        campo('Público', t('publico', 'Quem assiste: idade, interesses')), campo('Nicho', t('nicho', 'Ex.: histórias reais, ciência, games')), campo('Idioma', t('idioma', 'Português do Brasil')),
        campo('Tom de voz', t('tom', 'Ex.: curioso, direto, bem-humorado, sem gírias pesadas')), campo('Objetivo', t('objetivo', 'Ex.: crescer inscritos, vender um curso')),
        campo('Nunca fazer', t('restricoes', 'Ex.: política, palavrões, prometer resultados', 2)), campo('Chamada para ação', t('cta', 'Ex.: "Siga para a parte 2"'))],
      identidade: [campo('Paleta', t('paleta', 'Ex.: #171717, #F8F7F5, #386A56')), campo('Frase de estilo', t('fraseDeEstilo', 'Em inglês, vale para todas as imagens do canal', 2)),
        campo('Legenda padrão', sel('legenda', MODELOS_LEGENDA.map((m) => [m.id, m.nome]))), campo('Voz padrão', t('voz', 'Ex.: Edge · pt-BR-AntonioNeural')),
        h('p.dica', 'Mascote, logos e referências visuais ficam na tela ', h('a', { href: '#/assets' }, 'Assets'), '. Lá dá para definir o mascote deste canal.')],
      estrategia: [campo('Tipo de vídeo padrão', sel('tipo', (conex.tiposConteudo || []).map((t) => [t.id, t.nome]))), campo('Pilares', t('pilares', 'Temas que se repetem, um por linha', 3)), campo('Frequência', t('frequencia', 'Ex.: 1 Short por dia, 1 longo por semana')),
        campo('Duração alvo', t('duracao', 'Ex.: 45 a 60 s')), campo('Formatos', t('formatos', 'Ex.: história real, quiz, top 3'))],
    };
    const bSalvar = h('button.botao.primario', 'Salvar canal');
    bSalvar.addEventListener('click', async () => {
      const corpoReq = { ...(editando || {}) }; for (const [k, e] of Object.entries(el)) corpoReq[k] = e.value.trim();
      try { const c = await api('/canais', { metodo: 'POST', corpo: corpoReq }); editando = c; if (!dados.ativo) await api(`/canais/${c.id}/ativar`, { metodo: 'POST' }); aviso('Canal salvo.'); recarregar(); } catch (e) { aviso(e.message, 'erro'); }
    });
    // mantém os valores das outras abas ao trocar de aba
    const todos = Object.values(telas).flat();
    return h('div.cartao', abas, h('div', telas[aba]), h('div', { style: { display: 'none' } }, todos.filter((x) => !telas[aba].includes(x))),
      h('div.linha-botoes', editando ? h('button.botao.perigo', { onclick: async () => { if (confirm(`Apagar o canal "${editando.nome}"?`)) { await api(`/canais/${editando.id}`, { metodo: 'DELETE' }); editando = null; recarregar(); } } }, 'Apagar') : null, h('span.esp'), bSalvar));
  }
  function pintar() {
    corpo.replaceChildren(h('div.colunas',
      formulario(),
      h('aside.lateral', h('h3', 'Seus canais'),
        dados.canais.length ? dados.canais.map((c) => h('div.linha-item', { style: { cursor: 'pointer' }, onclick: () => { editando = c; aba = 'perfil'; pintar(); } },
          h('b', c.nome), c.id === dados.ativo ? h('span.selo-estado.ok', 'ativo') : h('button.botao.pequeno', { onclick: async (e) => { e.stopPropagation(); await api(`/canais/${c.id}/ativar`, { metodo: 'POST' }); recarregar(); } }, 'Ativar'))) : h('p.dica', 'Nenhum canal ainda.'),
        h('button.botao.cheio', { onclick: () => { editando = null; aba = 'perfil'; pintar(); } }, '+ Novo canal'),
        h('p.dica', 'O canal ativo entra em todo roteiro gerado: público, tom, restrições e chamada para ação. Senhas e chaves nunca ficam aqui.'))));
  }
  // Modelos prontos de canal dark: preenchem o formulário de um canal novo; nada é salvo até "Salvar canal".
  const modelos = h('div.modelos-canal', MODELOS_CANAL.map((m) => h('button.modelo-canal', { title: m.descricao, onclick: () => {
    const { chave, icone, rotulo, ...valores } = m;
    editando = { ...valores, modelo: chave }; aba = 'perfil'; pintar();
    aviso(`Modelo "${rotulo}" carregado. Ajuste o que quiser e clique em Salvar canal.`, 'info');
  } }, h('span.icone-modelo', m.icone), h('b', m.rotulo), h('small', m.nicho))));
  tela.replaceChildren(h('div.pagina', cab('Canais', 'Perfil editorial: quem o canal é, para quem fala e o que evita.'),
    h('h4', { style: { marginTop: 0 } }, 'Começar de um modelo de canal dark'), modelos, corpo));
  pintar();
}

// ---------------------------------------------------------------- Publicação (p. 22)
export async function publicacao(tela) {
  const corpo = h('div', h('p.carregando', 'Conferindo o Postiz…'));
  tela.replaceChildren(h('div.pagina', cab('Publicação', 'Agende e publique os vídeos exportados nas suas redes, pelo Postiz.'), corpo));
  let canaisPz = [], erro = '';
  try { canaisPz = await api('/postiz/canais'); } catch (e) { erro = e.message; }
  const projetos = (await api('/projetos')).filter((p) => p.exportados);
  const { abrirPublicar } = await import('./publicar.js');
  if (erro) {
    corpo.replaceChildren(h('div.cartao', h('div.cartao-titulo', h('h3', 'Conectar o Postiz'), h('span.selo-estado.ruim', 'desconectado')),
      h('p', 'O Postiz é um agendador de redes sociais de código aberto. Ele cuida do login no YouTube, TikTok e Instagram; o ShortsStudio só manda o vídeo e o texto.'),
      h('ol.passos', h('li', 'Rode o Postiz (Docker) ou crie uma conta na nuvem dele.'), h('li', 'Conecte os seus canais dentro do Postiz.'), h('li', 'Em Settings → Developers → Public API, copie a chave.'), h('li', 'Cole em Conexões, no cartão "Postiz", e clique em Testar.')),
      h('p.dica', 'Detalhe: ' + erro), h('div.linha-botoes', h('a.botao.primario', { href: '#/conexoes' }, 'Abrir Conexões'), h('a.botao', { href: 'https://docs.postiz.com', target: '_blank', rel: 'noopener' }, 'Documentação do Postiz ↗'))));
    return;
  }
  const historico = h('div', h('p.dica', 'Carregando…'));
  corpo.replaceChildren(
    h('div.grade-2',
      h('div.cartao', h('div.cartao-titulo', h('h3', 'Contas conectadas'), h('span.selo-estado.ok', 'Postiz')),
        canaisPz.length ? canaisPz.map((c) => h('div.linha-item', h('b', c.nome), h('small', c.rede))) : h('p.dica', 'Nenhuma conta conectada dentro do Postiz.')),
      h('div.cartao', h('h3', 'Prontos para publicar'),
        projetos.length ? projetos.slice(0, 8).map((p) => h('div.linha-item', h('b', p.nome), h('small', `${p.exportados} MP4`), h('button.botao.pequeno.primario', { onclick: () => abrirPublicar(p.id) }, 'Publicar'))) : h('p.dica', 'Nenhum projeto exportado ainda.'))),
    h('div.cartao', { style: { marginTop: '14px' } }, h('div.cartao-titulo', h('h3', 'Histórico (30 dias)'), h('span.esp'),
      h('button.botao.pequeno', { onclick: async (e) => { e.target.disabled = true; try { const r = await tarefa('/postiz/importar', { dias: 30 }, null, null, { titulo: 'Trazendo números do Postiz' }); aviso(`${r.novos} novo(s), ${r.medidos} medido(s) em Analytics.`); } catch (er) { aviso(er.message, 'erro'); } e.target.disabled = false; } }, 'Levar números para Analytics')), historico));
  try {
    const l = await api('/postiz/publicados?dias=30');
    historico.replaceChildren(l.length ? h('table.met-tabela', h('thead', h('tr', ['Quando', 'Rede', 'Título', 'Views', 'Curtidas', ''].map((t) => h('th', t)))),
      h('tbody', l.map((x) => h('tr', [x.publicado ? new Date(x.publicado).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—', x.rede || '—', x.titulo, x.views ?? '—', x.likes ?? '—'].map((t) => h('td', String(t))), h('td', h('a', { href: x.url, target: '_blank', rel: 'noopener' }, 'abrir ↗'))))))
      : h('p.dica', 'Nada publicado nos últimos 30 dias.'));
  } catch (e) { historico.replaceChildren(h('p.erro', e.message)); }
}

// ---------------------------------------------------------------- Agentes & API (p. 25)
export async function agentes(tela) {
  const [skills, conex, { secaoClaudeCode }] = await Promise.all([api('/skills'), api('/conexoes'), import('./claudeCode.js')]);
  const cc = secaoClaudeCode(); // ShortsStudio no Claude Code (MCP, tokens de aparelho e uso)
  const usadas = new Set((conex.estilosAgente || []).map((e) => e.id));
  let filtro = '';
  const lista = h('div.conexoes');
  const busca = h('input', { type: 'search', placeholder: 'Filtrar skills' });
  busca.addEventListener('input', () => { filtro = busca.value.trim().toLowerCase(); pintar(); });
  function pintar() {
    const vis = skills.filter((s) => !filtro || `${s.nome} ${s.descricao}`.toLowerCase().includes(filtro));
    lista.replaceChildren(...vis.map((s) => h('div.conexao', h('div.topo-cartao', h('b', s.nome), s.licenca ? h('span.selo-tipo', s.licenca.replace(/\s+License.*$/i, '').slice(0, 24)) : null),
      h('p.dica', s.descricao.slice(0, 220) + (s.descricao.length > 220 ? '…' : '')), h('small.dica', `~/.claude/skills/${s.pasta}`))));
  }
  tela.replaceChildren(h('div.pagina',
    cab('Agentes & API', 'As skills instaladas que o Claude Code usa para animar por código, e os estilos que o programa oferece.', busca),
    cc.el,
    h('div.cartao', h('h3', 'Estilos por código disponíveis no Criar'), h('p.dica', `${usadas.size} estilos, cada um com a lista do que precisa ("O que precisa?" na etapa Cenas).`),
      h('div.filtros', (conex.estilosAgente || []).map((e) => h('span.chip', { title: e.resumo }, e.nome)))),
    h('div.secao-cab', h('h2', `Skills instaladas (${skills.length})`)), lista,
    h('div.cartao', { style: { marginTop: '18px' } }, h('h3', 'API local'), h('p.dica', 'O servidor só escuta em 127.0.0.1 (este computador). Rotas principais: /api/projetos, /api/gerar/<etapa>, /api/tarefas/<id>, /api/metricas, /api/conexoes. O Claude Code entra por /api/mcp/chamar/<ferramenta> com o token do aparelho. Não exponha a porta na rede.'))));
  pintar();
  return () => cc.parar(); // ao sair da tela, para a atualização do uso
}

// ---------------------------------------------------------------- Configurações (p. 27)
export async function configuracoes(tela) {
  const amb = h('div', h('p.carregando', 'Conferindo…'));
  const temaAtual = document.documentElement.dataset.tema || 'escuro';
  const tema = h('select', { onchange: () => {
    document.documentElement.dataset.tema = tema.value;
    try { localStorage.setItem('ss.tema', tema.value); } catch { /* sem armazenamento: vale só nesta sessão */ }
  } }, [['escuro', 'Escuro (padrão)'], ['claro', 'Claro']].map(([v, t]) => h('option', { value: v, selected: v === temaAtual }, t)));
  // Prompts mãe: pedido curto e pronto por situação (gasta poucos tokens no roteiro).
  const maes = h('div.cartao');
  const TIPOS_MAE = [['historia', 'História'], ['real', 'História real'], ['curiosidade', 'Curiosidade'], ['terror', 'Terror'], ['infantil', 'Infantil'], ['resumo', 'Resumo'], ['livre', 'Livre']];
  const estilosCartao = h('div.cartao');
  async function pintarEstilos() {
    let l = []; try { l = await api('/prompts-estilo'); } catch (e) { estilosCartao.replaceChildren(h('h3', 'Prompts de estilo'), h('p.erro', e.message)); return; }
    estilosCartao.replaceChildren(h('h3', `Prompts de estilo (${l.length})`),
      h('p.dica', 'O texto que cada estilo manda para o Claude Code (animação) ou que vai antes de cada imagem (imagens geradas). Edite para mudar de vez; no Criar dá para mudar só para um vídeo.'),
      ...l.map((p) => h('div.linha-item', h('b', p.nome), h('small', `${p.grupo}${p.editado ? ' · editado' : ''}`), h('span.esp'),
        h('button.botao.pequeno', { onclick: () => editarEstilo(p) }, 'Editar'),
        p.editado ? h('button.botao.pequeno', { onclick: async () => { if (!confirm('Voltar este prompt ao texto original?')) return; await api('/prompts-estilo/restaurar', { metodo: 'POST', corpo: { tipo: p.tipo, id: p.id } }); aviso('Restaurado.'); pintarEstilos(); } }, 'Restaurar') : null)));
  }
  function editarEstilo(p) {
    const texto = h('textarea', { rows: 16, value: p.texto });
    const modal = h('div.modal'); const fechar = () => modal.remove();
    modal.append(h('div.caixa', h('h2', p.nome), h('p.dica', p.tipo === 'agente' ? 'Instrução para o Claude Code (o programa acrescenta os arquivos, os tempos e as regras de entrega).' : 'Frase de estilo em inglês, posta antes do pedido de cada imagem.'), texto,
      h('div.linha-botoes', h('button.botao.pequeno', { onclick: () => { texto.value = p.original; } }, 'Pôr o original no campo'), h('span.esp'), h('button.botao', { onclick: fechar }, 'Cancelar'),
        h('button.botao.primario', { onclick: async () => { try { await api('/prompts-estilo', { metodo: 'POST', corpo: { tipo: p.tipo, id: p.id, texto: texto.value } }); fechar(); aviso('Prompt salvo.'); pintarEstilos(); } catch (e) { aviso(e.message, 'erro', 7000); } } }, 'Salvar'))));
    document.body.append(modal);
  }
  async function pintarMaes() {
    let lista = [];
    try { lista = await api('/prompts-mae'); } catch (e) { maes.replaceChildren(h('h3', 'Prompts mãe'), h('p.erro', e.message)); return; }
    maes.replaceChildren(h('div.cartao-titulo', h('h3', `Prompts mãe (${lista.length})`), h('span.esp'), h('button.botao.pequeno', { onclick: () => editarMae({ nome: '', situacao: '', tipo: 'livre', segundos: 60, texto: 'Escreva a narração de um Short de {segundos} s (~{palavras} palavras) em português do Brasil.\nTema: {tema}\n\n{canal}\nUma frase por linha, a primeira é o gancho. Só as frases.' }) }, '+ Novo')),
      h('p.dica', 'Escolhidos no passo Brief do Criar. Marcadores: {tema} {segundos} {palavras} {canal}. Curtos de propósito: o roteiro sai com poucos tokens. Os padrões podem ser editados e restaurados.'),
      ...lista.map((p) => h('div.linha-item', h('b', p.nome), h('small', `${p.situacao || ''} · ${p.segundos} s${p.editado ? ' · editado' : ''}`), h('span.esp'),
        h('button.botao.pequeno', { onclick: () => editarMae(p) }, 'Editar'),
        p.padrao && !p.editado ? null : h('button.botao.pequeno', { onclick: async () => { if (!confirm(p.padrao ? 'Voltar este prompt ao texto original?' : `Apagar "${p.nome}"?`)) return; await api('/prompts-mae/' + p.id, { metodo: 'DELETE' }); pintarMaes(); } }, p.padrao ? 'Restaurar' : 'Apagar'))));
  }
  function editarMae(p) {
    const nome = h('input', { type: 'text', value: p.nome, maxlength: 80 }), situacao = h('input', { type: 'text', value: p.situacao || '', maxlength: 160 });
    const tipo = h('select', TIPOS_MAE.map(([v, t]) => h('option', { value: v, selected: v === p.tipo }, t)));
    const segundos = h('input', { type: 'number', min: 10, max: 300, value: p.segundos || 60 });
    const texto = h('textarea', { rows: 12, value: p.texto || '' });
    const modal = h('div.modal'); const fechar = () => modal.remove();
    modal.append(h('div.caixa', h('h2', p.id ? 'Editar prompt mãe' : 'Novo prompt mãe'), campo('Nome', nome), campo('Situação', situacao), campo('Tipo', tipo), campo('Segundos', segundos), campo('Texto', texto),
      h('small.dica', `≈ ${Math.round((p.texto || '').length / 4)} tokens de pedido. Quanto mais curto, menos gasta.`),
      h('div.linha-botoes', h('span.esp'), h('button.botao', { onclick: fechar }, 'Cancelar'), h('button.botao.primario', { onclick: async () => {
        try { await api('/prompts-mae', { metodo: 'POST', corpo: { id: p.id, nome: nome.value, situacao: situacao.value, tipo: tipo.value, segundos: +segundos.value, texto: texto.value } }); fechar(); aviso('Prompt mãe salvo.'); pintarMaes(); } catch (e) { aviso(e.message, 'erro', 7000); }
      } }, 'Salvar'))));
    document.body.append(modal);
  }
  tela.replaceChildren(h('div.pagina.estreita', cab('Configurações', 'Ambiente deste computador e preferências.'),
    h('div.cartao', h('div.cartao-titulo', h('h3', 'Ambiente local'), h('span.esp'), h('button.botao.pequeno', { onclick: () => conferir() }, 'Verificar de novo')), amb),
    h('div.cartao', h('h3', 'Exportação'), h('p.dica', 'Padrão: 1080 × 1920, 30 quadros por segundo, H.264. Qualidade escolhida na hora de exportar. A exportação roda nesta aba: deixe-a aberta até terminar.')),
    h('div.cartao', h('h3', 'Preferências'), campo('Tema', tema), h('p.dica', 'Atalhos: "/" busca, Espaço toca no editor, S divide, Ctrl+Z desfaz.')),
    maes,
    estilosCartao,
    h('div.cartao', h('h3', 'Dados e segurança'), h('p.dica', 'Projetos em projetos/<id>/, biblioteca de assets em assets/, chaves em data/conexoes.json (nunca voltam para a tela), canais em brands/, pesquisa, campanhas e prompts mãe em data/. Faça cópia dessas pastas para guardar tudo.'))));
  pintarMaes(); pintarEstilos();
  async function conferir() {
    amb.replaceChildren(h('p.carregando', 'Conferindo…'));
    try {
      const l = await api('/ambiente');
      amb.replaceChildren(...l.map((x) => h('div.linha-item', h('span', { class: x.ok ? 'status-ok' : 'status-ruim' }, x.ok ? '✓' : '✗'), h('b', x.nome), h('small', { title: x.detalhe }, x.detalhe.length > 60 ? '…' + x.detalhe.slice(-58) : x.detalhe))));
    } catch (e) { amb.replaceChildren(h('p.erro', e.message)); }
  }
  conferir();
}

