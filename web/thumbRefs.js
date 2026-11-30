// Thumbnails → Referências: os 70 formatos da pasta de referências do usuário (imagem do formato + exemplos reais),
// cada um com um prompt para recriar no ChatGPT com o tema do vídeo.
import { api, h, aviso } from './api.js';

// 4.6M → 4,6 mi; 954.9K → 954,9 mil
const fmtViews = (v) => String(v || '').replace(/^([\d.]+)([KMB])$/i, (_, n, u) => n.replace('.', ',') + ({ k: ' mil', m: ' mi', b: ' bi' })[u.toLowerCase()]);
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); aviso('Prompt copiado. Cole no ChatGPT ou no Gemini.'); }
  catch { aviso('Não deu para copiar: selecione o texto.', 'info'); }
}

export async function referencias(tela, cabecalho, d) {
  const r = await api('/thumbnails/referencias');
  if (!r.disponivel) {
    tela.replaceChildren(h('div.pagina.th-pagina', cabecalho('formatos', d),
      h('div.vazio', h('b', 'Pasta de referências não encontrada'), h('p', `Coloque a pasta em ${r.pasta} (com o MAPA-PARA-CLAUDE.json) ou defina SHORTS_REFS_THUMBS.`))));
    return;
  }
  const todos = r.formatos;
  const atencoes = [...new Set(todos.flatMap((f) => f.atencao))];
  const tipos = [...new Set(todos.flatMap((f) => f.tipos))].sort();
  let atencao = '', tipo = '', busca = '';
  const chips = h('div.filtros');
  const selTipo = h('select', { onchange: () => { tipo = selTipo.value; pintar(); } }, h('option', { value: '' }, 'todos os elementos'), tipos.map((t) => h('option', { value: t }, t)));
  const campoBusca = h('input', { type: 'search', placeholder: 'Buscar formato' });
  campoBusca.addEventListener('input', () => { busca = semAcento(campoBusca.value.trim()); pintar(); });
  const grade = h('div.tr-grade');
  const contagem = h('small.dica');

  function pintar() {
    chips.replaceChildren(...['', ...atencoes].map((a) => h(`button.chip${a === atencao ? '.on' : ''}`, { onclick: () => { atencao = a; pintar(); } }, a || 'Todos')));
    const vis = todos.filter((f) => (!atencao || f.atencao.includes(atencao)) && (!tipo || f.tipos.includes(tipo)) && (!busca || semAcento(`${f.titulo} ${f.original} ${f.descricao} ${f.tipos.join(' ')} ${f.exemplos.map((e) => e.canal).join(' ')}`).includes(busca)));
    contagem.textContent = `${vis.length} de ${todos.length} formatos`;
    grade.replaceChildren(...vis.map((f) => h('button.tr-cartao', { type: 'button', onclick: () => detalhe(f) },
      h('div.tr-img', f.imagem ? h('img', { src: f.imagem, alt: f.titulo, loading: 'lazy' }) : null, h('span.tr-n', String(f.n))),
      f.exemplos.length ? h('div.tr-strip', f.exemplos.slice(0, 3).map((e) => h('img', { src: e.src, alt: 'Exemplo real', title: [e.canal, e.views && fmtViews(e.views) + ' de views'].filter(Boolean).join(' · '), loading: 'lazy' }))) : null,
      h('div.tr-info', h('b', f.titulo), h('div.tr-tags', f.atencao.map((a) => h('span', a)), f.exemplos.length ? h('span.tr-ex', `${f.exemplos.length} exemplos`) : null)))));
  }

  function detalhe(f) {
    const tema = h('input', { type: 'text', placeholder: 'Tema do seu vídeo (ex.: o polvo mais inteligente do mundo)' });
    try { tema.value = localStorage.getItem('ss.tr-tema') || ''; } catch { /* sem armazenamento */ }
    const pre = h('pre.tr-prompt');
    // escolher um vídeo (projeto): o tema, o título e o gancho dele entram no prompt
    let extra = '';
    const selVideo = h('select', h('option', { value: '' }, 'Escolher um vídeo seu (opcional)…'));
    api('/projetos').then((l) => selVideo.append(...l.map((p) => h('option', { value: p.id }, p.nome || 'Sem nome')))).catch(() => {});
    selVideo.addEventListener('change', async () => {
      extra = '';
      if (!selVideo.value) return atualizar();
      try {
        const p = await api(`/projetos/${selVideo.value}`);
        const titulo = p.publicacao?.titulo || p.nome || '';
        const gancho = String(p.roteiro?.texto || p.narracao?.frases?.map((x) => x.texto).join('\n') || '').split('\n').map((x) => x.trim()).find(Boolean) || '';
        tema.value = p.roteiro?.tema || titulo;
        extra = [titulo && `Título do vídeo: "${titulo}".`, gancho && `Primeira frase da narração (gancho): "${gancho}".`, 'A capa tem que combinar com esse gancho sem entregar o final.'].filter(Boolean).join('\n');
      } catch (e) { aviso(e.message, 'erro'); }
      atualizar();
    });
    const montar = () => { const base = f.prompt.replaceAll('{TEMA}', tema.value.trim() || '[descreva o tema do vídeo]'); return extra ? base.replace('\nComposição:', '\n' + extra + '\nComposição:') : base; };
    const atualizar = () => { pre.textContent = montar(); try { localStorage.setItem('ss.tr-tema', tema.value); } catch { /* segue */ } };
    tema.addEventListener('input', atualizar); atualizar();
    const grande = h('img.tr-grande', { src: f.imagem, alt: f.titulo });
    // legenda da imagem grande: canal, views e título do vídeo (quando é um exemplo real)
    const legenda = h('div.tr-legenda');
    const mostrar = (e) => {
      grande.src = e ? e.src : f.imagem;
      legenda.replaceChildren(...(e ? [h('b', e.canal || 'Canal não informado'), e.views ? h('span.tr-views', fmtViews(e.views) + ' de views') : null, e.titulo ? h('p', e.titulo) : null] : [h('span.dica', 'Imagem do formato. Clique num exemplo para ver o canal e as views.')]));
      for (const b of modal.querySelectorAll('.tr-mini')) b.classList.toggle('on', b._ex === e);
    };
    const modal = h('div.modal.tr-modal'); const fechar = () => modal.remove();
    modal.addEventListener('click', (e) => { if (e.target === modal) fechar(); });
    modal.append(h('div.caixa.tr-caixa',
      h('div.tr-col',
        h('button.tr-grande-bt', { type: 'button', title: 'Próxima imagem', onclick: () => { const i = f.exemplos.findIndex((e) => e.src === grande.getAttribute('src')); mostrar(f.exemplos[i + 1] || (i === -1 ? f.exemplos[0] : null)); } }, grande),
        legenda,
        f.exemplos.length ? h('div', h('h4', 'Exemplos reais'), h('div.tr-exemplos', f.exemplos.map((e) => { const b = h('button.tr-mini', { type: 'button', title: [e.canal, e.views && fmtViews(e.views) + ' de views'].filter(Boolean).join(' · '), onclick: () => mostrar(e) }, h('img', { src: e.src, alt: 'Exemplo', loading: 'lazy' }), h('span.tr-mini-v', fmtViews(e.views))); b._ex = e; return b; }),
          h('button.tr-mini.tr-volta', { type: 'button', title: 'Voltar à imagem do formato', onclick: () => mostrar(null) }, 'Formato'))) : null),
      h('div.tr-col',
        h('small.cn-grupo', `Formato ${f.n} de ${todos.length}`), h('h2', f.titulo), f.original && f.original !== f.titulo ? h('small.dica', 'Nome original: ' + f.original) : null, h('p', f.descricao), f.porque ? h('p.tr-porque', h('b', 'Por que funciona: '), f.porque) : null,
        h('div.tr-tags', [...f.atencao, ...f.tipos, ...f.nichos].map((t) => h('span', t))),
        h('h4', 'Recriar no ChatGPT'), selVideo, tema, pre,
        h('div.linha-botoes', h('button.botao.primario', { onclick: () => copiar(montar()) }, 'Copiar prompt'), h('a.botao', { href: 'https://chatgpt.com/', target: '_blank', rel: 'noopener' }, 'Abrir o ChatGPT'), h('a.botao', { href: 'https://gemini.google.com/', target: '_blank', rel: 'noopener' }, 'Abrir o Gemini'), h('span.esp'), h('button.botao', { onclick: fechar }, 'Fechar')),
        h('small.dica', 'Imagens da sua pasta de referências, só para consulta neste computador.'))));
    document.body.append(modal);
    mostrar(null);
    tema.focus();
  }

  tela.replaceChildren(h('div.pagina.th-pagina', cabecalho('formatos', d),
    h('div.tr-barra', chips, h('span.esp'), selTipo, campoBusca), contagem, grade));
  pintar();
}
