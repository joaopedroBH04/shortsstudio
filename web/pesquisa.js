// Tela Pesquisa (plano p. 19): tendências e virais → hipóteses editoriais, sem prometer viralização.
// Abas: Tendências, Concorrentes, Salvos (com análise por IA) e Testes. Nada fictício: sem dado = "—", com fonte e data.
import { api, h, aviso, tarefa } from './api.js';

const ABAS = [['tendencias', 'Tendências'], ['concorrentes', 'Concorrentes'], ['salvos', 'Salvos'], ['testes', 'Testes']];
const REDES = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', facebook: 'Facebook', kwai: 'Kwai', outra: 'Outra' };
const ESTADOS = [['proposta', 'Proposta'], ['em teste', 'Em teste'], ['concluida', 'Concluída']];

// ---------------------------------------------------------------- formatação (nulo = "—", nunca zero)
const n = (v) => (v == null ? '—' : v >= 1e9 ? (v / 1e9).toFixed(1).replace('.', ',') + ' bi' : v >= 1e6 ? (v / 1e6).toFixed(1).replace('.', ',') + ' mi' : v >= 1e3 ? (v / 1e3).toFixed(v >= 1e4 ? 0 : 1).replace('.', ',') + ' mil' : String(Math.round(v)));
const cheio = (v) => (v == null ? 'sem dado' : Number(v).toLocaleString('pt-BR'));
const data = (ms) => (ms ? new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '—');
const dataHora = (ms) => (ms ? new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const dur = (s) => (s == null ? '—' : s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
// Interações por mil views: só quando curtidas, comentários e views existem.
const interacao = (r) => (r.views && r.likes != null && r.comentarios != null ? ((r.likes + r.comentarios) / r.views) * 1000 : null);
const fmtInter = (v) => (v == null ? '—' : v.toFixed(1).replace('.', ','));
const NUMERICAS = new Set(['Duração', 'Views', 'Curtidas', 'Coment.', 'Inter./mil', 'Views/dia', '× mediana', '× med. rede']);
const numCel = (v, fmt = n) => h('td.pq-num', { title: cheio(v) }, fmt(v));
function mediana(vs) { const v = vs.filter((x) => x != null).sort((a, b) => a - b); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; }

const cab = (titulo, sub, ...direita) => h('div.cab-pagina', h('div', h('h1', titulo), sub ? h('p', sub) : null), h('span.esp'), ...direita);
const campo = (rot, el) => h('label.campo', h('span', rot), el);
const sel = (opcoes, valor) => h('select', opcoes.map(([v, t]) => h('option', { value: v, selected: String(v) === String(valor) }, t)));
const link = (url, texto) => h('a', { href: url, target: '_blank', rel: 'noopener' }, texto);
const fonteLinha = (fonte, quando, extra) => h('p.pq-fonte', 'Fonte: ', h('b', fonte || 'sem fonte'), ' · coletado em ', h('b', dataHora(quando)), extra ? ' · ' + extra : '');

function semChave(oque) {
  return h('div.cartao.pq-semchave', h('div.cartao-titulo', h('h3', 'Falta a chave gratuita do YouTube'), h('span.selo-estado.ruim', 'sem chave')),
    h('p', `${oque} usa a YouTube Data API v3, que é grátis (10 mil unidades de cota por dia). Sem a chave não há números de verdade, e esta tela não mostra dado inventado.`),
    h('ol.passos',
      h('li', 'Abra o ', link('https://console.cloud.google.com/apis/library/youtube.googleapis.com', 'Google Cloud Console ↗'), ' com a sua conta Google e crie um projeto (pode ter qualquer nome).'),
      h('li', 'Clique em "Ativar" na "YouTube Data API v3".'),
      h('li', 'Vá em "Credenciais" → "Criar credenciais" → "Chave de API" e copie a chave.'),
      h('li', 'Cole em Conexões, no cartão "YouTube (números públicos)", e clique em Testar.')),
    h('div.linha-botoes', h('a.botao.primario', { href: '#/conexoes' }, 'Abrir Conexões')),
    h('p.dica', 'Enquanto isso, a aba Salvos aceita referências coladas à mão (de qualquer rede), e a análise por IA funciona com elas.'));
}

// ---------------------------------------------------------------- tela
export async function abrir(tela, id) {
  let aba = ABAS.some(([a]) => a === id) ? id : 'tendencias';
  let d = await api('/pesquisa');
  const corpo = h('div');
  const abasEl = h('div.abas-pagina');
  const recarregar = async () => { d = await api('/pesquisa'); pintar(); };
  // Estado de cada aba (sobrevive à troca de aba enquanto a tela está aberta)
  const st = { q: '', dias: 30, duracao: 'curto', regiao: 'BR', idioma: 'pt', ordem: 'views', marcados: new Set(), filtroRede: '', filtroEtiq: '', busca: '', soAcima: true, estado: '', abertos: new Set(), notaAberta: null, novoTeste: false, quantos: 30 };

  function trocar(a) { aba = a; history.replaceState(null, '', `#/pesquisa/${a}`); pintar(); }
  function pintar() {
    abasEl.replaceChildren(...ABAS.map(([a, t]) => h(`button${a === aba ? '.on' : ''}`, { onclick: () => trocar(a) }, t,
      a === 'salvos' && d.salvos.length ? h('small.pq-conta', String(d.salvos.length)) : null,
      a === 'testes' && d.testes.length ? h('small.pq-conta', String(d.testes.length)) : null,
      a === 'concorrentes' && d.concorrentes.length ? h('small.pq-conta', String(d.concorrentes.length)) : null)));
    corpo.replaceChildren(({ tendencias, concorrentes, salvos, testes })[aba]());
  }

  const salvosPorYt = () => new Set(d.salvos.map((r) => r.ytId).filter(Boolean));
  async function salvarRef(item, origem, botao) {
    botao.disabled = true;
    try {
      const { ytId, rede, url, titulo, canal, canalId, publicado, duracao, capa, idioma, views, likes, comentarios, viewsPorDia, coletado, fonte } = item;
      await api('/pesquisa/salvos', { metodo: 'POST', corpo: { ytId, rede, url, titulo, canal, canalId, publicado, duracao, capa, idioma, views, likes, comentarios, viewsPorDia, coletado, fonte, origem } });
      d = await api('/pesquisa'); botao.textContent = 'Salvo ✓'; aviso('Guardado em Salvos, com os números e a data desta coleta.');
      abasEl.querySelector('button:nth-child(3)')?.replaceChildren('Salvos', h('small.pq-conta', String(d.salvos.length)));
    } catch (e) { botao.disabled = false; aviso(e.message, 'erro'); }
  }
  async function usarIdeia(ideia, botao) {
    if (botao) botao.disabled = true;
    try { const { id: pid } = await api('/pesquisa/usar', { metodo: 'POST', corpo: { ideia } }); aviso('Projeto criado. Escrevendo o roteiro…'); location.hash = `#/criar/${pid}?etapa=roteiro&auto=1`; }
    catch (e) { if (botao) botao.disabled = false; aviso(e.message, 'erro'); }
  }

  // Tabela de vídeos do YouTube (Tendências e Concorrentes): mesma rede, mesmas colunas.
  function tabelaVideos(itens, origem, { comRazao = false } = {}) {
    const ja = salvosPorYt();
    return h('div.pq-rolagem', h('table.met-tabela.pq-tabela',
      h('thead', h('tr', ['', 'Vídeo', 'Publicado', 'Duração', 'Views', 'Curtidas', 'Coment.', 'Inter./mil', 'Views/dia', comRazao ? '× mediana' : null, ''].filter((x) => x !== null).map((t) => h(NUMERICAS.has(t) ? 'th.pq-num' : 'th', { title: t === 'Inter./mil' ? '(curtidas + comentários) por mil views' : t === 'Views/dia' ? 'views ÷ dias desde a publicação (mínimo 1 dia)' : '' }, t)))),
      h('tbody', itens.map((v) => h(`tr${v.acima ? '.pq-acima' : ''}`,
        h('td.pq-capa', v.capa ? h('img', { src: v.capa, alt: '', loading: 'lazy', width: 96, height: 54 }) : null),
        h('td.pq-video', link(v.url, h('b.pq-titulo', v.titulo || '(sem título)')), h('small', v.canal || '—', v.acima ? h('span.selo-estado.ok.pq-selo', 'acima do normal') : null)),
        h('td', data(v.publicado)), h('td.pq-num', dur(v.duracao)), numCel(v.views), numCel(v.likes), numCel(v.comentarios), numCel(interacao(v), fmtInter), numCel(v.viewsPorDia),
        comRazao ? h('td.pq-num', v.razao == null ? '—' : v.razao.toFixed(1).replace('.', ',') + '×') : null,
        h('td', (() => { const b = h('button.botao.pequeno', ja.has(v.ytId) ? 'Salvo ✓' : 'Salvar'); b.disabled = ja.has(v.ytId); b.onclick = () => salvarRef(v, origem, b); return b; })()))))));
  }

  // ---------------------------------------------------------------- Tendências
  function tendencias() {
    if (!d.temChave) return semChave('A busca de tendências');
    const q = h('input', { type: 'search', placeholder: 'Palavra-chave (ex.: curiosidades históricas)', value: st.q });
    q.addEventListener('input', () => { st.q = q.value; });
    const periodo = h('div.filtros.pq-inline', [7, 30, 90].map((x) => h(`button.chip${st.dias === x ? '.on' : ''}`, { onclick: () => { st.dias = x; pintar(); } }, `${x} dias`)));
    const duracao = sel([['curto', 'Curtos (até 4 min)'], ['medio', 'Médios (4 a 20 min)'], ['longo', 'Longos (mais de 20 min)'], ['qualquer', 'Qualquer duração']], st.duracao);
    duracao.onchange = () => { st.duracao = duracao.value; };
    const regiao = sel([['BR', 'Brasil'], ['PT', 'Portugal'], ['US', 'Estados Unidos'], ['MX', 'México'], ['AR', 'Argentina'], ['ES', 'Espanha'], ['GB', 'Reino Unido']], st.regiao);
    regiao.onchange = () => { st.regiao = regiao.value; };
    const idioma = sel([['pt', 'Português'], ['es', 'Espanhol'], ['en', 'Inglês']], st.idioma);
    idioma.onchange = () => { st.idioma = idioma.value; };
    const redes = h('div.filtros.pq-inline', h('button.chip.on', 'YouTube'),
      ...['TikTok', 'Instagram'].map((r) => h('button.chip.pq-off', { disabled: true, title: `Sem fonte automática para ${r}: cole o link à mão na aba Salvos.` }, r)));
    const bBuscar = h('button.botao.primario', 'Buscar');
    const bAlta = h('button.botao', `Em alta no ${regiao.selectedOptions[0]?.textContent || 'Brasil'}`);
    regiao.addEventListener('change', () => { bAlta.textContent = `Em alta no ${regiao.selectedOptions[0].textContent}`; });
    const rodar = async (caminho, corpo, b) => {
      b.disabled = true; const t = b.textContent; b.textContent = 'Buscando…';
      try { d.ultimaBusca = await api(caminho, { metodo: 'POST', corpo }); pintar(); }
      catch (e) { aviso(e.message, 'erro'); b.disabled = false; b.textContent = t; }
    };
    bBuscar.onclick = () => { if (!st.q.trim()) { aviso('Escreva a palavra-chave.', 'erro'); q.focus(); return; } rodar('/pesquisa/buscar', { q: st.q, dias: st.dias, duracao: st.duracao, regiao: st.regiao, idioma: st.idioma }, bBuscar); };
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') bBuscar.click(); });
    bAlta.onclick = () => rodar('/pesquisa/emalta', { regiao: st.regiao }, bAlta);

    const form = h('div.cartao',
      h('div.pq-busca', q, bBuscar, bAlta),
      h('div.pq-filtros',
        h('div', h('span.pq-rot', 'Rede'), redes), h('div', h('span.pq-rot', 'Período'), periodo),
        h('label', h('span.pq-rot', 'Duração'), duracao), h('label', h('span.pq-rot', 'Região'), regiao), h('label', h('span.pq-rot', 'Idioma'), idioma)),
      h('p.dica.pq-cota', h('b', 'Cota: '), 'cada busca gasta 100 unidades da cota diária gratuita do YouTube (10 mil por dia, cerca de 100 buscas). "Em alta" gasta 1. A cota volta à meia-noite do horário do Pacífico.'));

    const b = d.ultimaBusca;
    let resultado;
    if (!b) resultado = h('div.vazio', h('b', 'Nenhuma busca ainda'), 'Busque uma palavra-chave ou veja o que está em alta. Os números são os públicos do YouTube no momento da busca.');
    else {
      const ORD = { views: (x) => x.views, dia: (x) => x.viewsPorDia, likes: (x) => x.likes, inter: interacao, data: (x) => x.publicado };
      const itens = [...b.itens].sort((x, y) => (ORD[st.ordem](y) ?? -1) - (ORD[st.ordem](x) ?? -1));
      const titulo = b.tipo === 'emalta' ? `Em alta (${b.params.regiao})` : `"${b.params.q}" · ${b.params.dias} dias · ${({ curto: 'curtos', medio: 'médios', longo: 'longos', qualquer: 'qualquer duração' })[b.params.duracao]} · ${b.params.regiao}/${b.params.idioma}`;
      resultado = h('div.cartao',
        h('div.cartao-titulo', h('h3', titulo), h('span.esp'), h('div.filtros.pq-inline', h('span.pq-rot', 'Ordenar'),
          [['views', 'Views'], ['dia', 'Views/dia'], ['likes', 'Curtidas'], ['inter', 'Interação'], ['data', 'Mais novos']].map(([o, t]) => h(`button.chip${st.ordem === o ? '.on' : ''}`, { onclick: () => { st.ordem = o; pintar(); } }, t)))),
        fonteLinha(b.fonte, b.coletado, `${b.itens.length} vídeo(s) · custo ≈ ${b.custo} unidade(s)`),
        h('p.dica', 'Comparação só dentro do YouTube. Views altas num canal enorme dizem pouco: olhe views/dia e interação, e salve o que vale estudar.'),
        itens.length ? tabelaVideos(itens, b.tipo === 'emalta' ? 'emalta' : 'tendencias') : h('div.vazio', h('b', 'O YouTube não devolveu vídeos'), 'Tente outra palavra-chave, um período maior ou "qualquer duração".'));
    }
    return h('div', form, resultado);
  }

  // ---------------------------------------------------------------- Concorrentes
  function concorrentes() {
    const entrada = h('input', { type: 'text', placeholder: '@nome do canal, link do canal ou id UC…' });
    const quantos = sel([[25, 'últimos 25 vídeos'], [30, 'últimos 30 vídeos'], [50, 'últimos 50 vídeos']], st.quantos);
    quantos.onchange = () => { st.quantos = Number(quantos.value); };
    const atualizar = async (idCanal, b) => {
      if (b) b.disabled = true;
      try { const r = await tarefa('/pesquisa/concorrentes/atualizar', { id: idCanal, quantos: st.quantos }, null, null, { titulo: idCanal ? 'Lendo os vídeos do canal' : 'Atualizando concorrentes' }); aviso(`Pronto. Custo ≈ ${r.custo} unidade(s) da cota.`); await recarregar(); }
      catch (e) { aviso(e.message, 'erro'); if (b) b.disabled = false; }
    };
    const bAdd = h('button.botao.primario', 'Adicionar');
    bAdd.onclick = async () => {
      if (!entrada.value.trim()) { entrada.focus(); return; }
      bAdd.disabled = true;
      try { const k = await api('/pesquisa/concorrentes', { metodo: 'POST', corpo: { canal: entrada.value } }); d = await api('/pesquisa'); pintar(); await atualizar(k.id); }
      catch (e) { aviso(e.message, 'erro'); bAdd.disabled = false; }
    };
    entrada.addEventListener('keydown', (e) => { if (e.key === 'Enter') bAdd.click(); });
    const topo = d.temChave
      ? h('div.cartao', h('div.pq-busca', entrada, quantos, bAdd, d.concorrentes.length ? h('button.botao', { onclick: (e) => atualizar(null, e.currentTarget) }, 'Atualizar todos') : null),
        h('p.dica', 'Cada canal é comparado consigo mesmo: mediana de views dos últimos vídeos, e "acima do normal" para quem passou de 2× essa mediana. Custo ≈ 3 unidades da cota por canal a cada atualização.'))
      : semChave('Acompanhar concorrentes');
    const lista = d.concorrentes.length ? d.concorrentes.map((k) => {
      const aberto = st.abertos.has(k.id);
      const vids = (k.videos || []).filter((v) => !st.soAcima || v.acima || !k.acima);
      return h('div.cartao.pq-canal',
        h('div.cartao-titulo', k.capa ? h('img.pq-avatar', { src: k.capa, alt: '', width: 36, height: 36 }) : null,
          h('div', h('h3', link(k.url, k.nome || k.id)), h('small.dica', k.handle || k.id)), h('span.esp'),
          d.temChave ? h('button.botao.pequeno', { onclick: (e) => atualizar(k.id, e.currentTarget) }, 'Atualizar') : null,
          h('button.botao.pequeno.perigo', { onclick: async () => { if (!confirm(`Tirar "${k.nome}" dos concorrentes?`)) return; await api(`/pesquisa/concorrentes/${encodeURIComponent(k.id)}`, { metodo: 'DELETE' }); recarregar(); } }, 'Remover')),
        h('div.grade-3.pq-numeros',
          h('div', h('small', 'Inscritos'), h('b', { title: cheio(k.inscritos) }, k.inscritos == null ? 'oculto' : n(k.inscritos))),
          h('div', h('small', `Mediana de views (${(k.videos || []).filter((v) => v.views != null).length} vídeos)`), h('b', { title: cheio(k.mediana) }, n(k.mediana))),
          h('div', h('small', 'Acima de 2× a mediana'), h('b', k.coletado ? String(k.acima ?? 0) : '—'))),
        k.coletado ? fonteLinha('YouTube Data API v3 · playlistItems.list + videos.list', k.coletado) : h('p.dica', `Inscritos lidos em ${dataHora(k.lidoEm)} (channels.list). Clique em Atualizar para ler os vídeos.`),
        (k.videos || []).length ? h('div',
          h('div.linha-botoes', h('button.botao.pequeno', { onclick: () => { aberto ? st.abertos.delete(k.id) : st.abertos.add(k.id); pintar(); } }, aberto ? 'Esconder vídeos' : `Ver vídeos (${k.videos.length})`),
            aberto && k.acima ? h('label.pq-check', h('input', { type: 'checkbox', checked: st.soAcima, onchange: (e) => { st.soAcima = e.target.checked; pintar(); } }), 'só os acima do normal') : null),
          aberto ? tabelaVideos(vids, 'concorrentes', { comRazao: true }) : null) : null);
    }) : h('div.vazio', h('b', 'Nenhum concorrente ainda'), 'Adicione canais do seu nicho para ver o que sai do normal em cada um.');
    return h('div', topo, h('div.pq-lista', lista));
  }

  // ---------------------------------------------------------------- Salvos
  function salvos() {
    const redesPresentes = [...new Set(d.salvos.map((r) => r.rede))];
    const etiqPresentes = [...new Set(d.salvos.flatMap((r) => r.etiquetas || []))].sort();
    const busca = h('input', { type: 'search', placeholder: 'Filtrar por título, canal ou nota', value: st.busca });
    busca.addEventListener('input', () => { st.busca = busca.value; const pos = busca.selectionStart; pintar(); const nb = corpo.querySelector('input[type=search]'); nb?.focus(); nb?.setSelectionRange(pos, pos); });
    const vis = d.salvos.filter((r) => (!st.filtroRede || r.rede === st.filtroRede) && (!st.filtroEtiq || (r.etiquetas || []).includes(st.filtroEtiq))
      && (!st.busca || `${r.titulo} ${r.canal} ${r.nota}`.toLowerCase().includes(st.busca.toLowerCase())));
    // Mediana de views por rede, para comparar só dentro da mesma rede.
    const medRede = Object.fromEntries(redesPresentes.map((rd) => [rd, (() => { const v = d.salvos.filter((r) => r.rede === rd && r.views != null).map((r) => r.views); return v.length >= 2 ? mediana(v) : null; })()]));
    for (const id of [...st.marcados]) if (!d.salvos.some((r) => r.id === id)) st.marcados.delete(id);

    const filtros = h('div.filtros',
      h('button' + (st.filtroRede ? '.chip' : '.chip.on'), { onclick: () => { st.filtroRede = ''; pintar(); } }, 'Todas as redes'),
      redesPresentes.map((rd) => h(`button.chip${st.filtroRede === rd ? '.on' : ''}`, { onclick: () => { st.filtroRede = rd; pintar(); } }, REDES[rd] || rd)),
      etiqPresentes.length ? h('span.pq-rot', 'Etiqueta') : null,
      etiqPresentes.map((t) => h(`button.chip${st.filtroEtiq === t ? '.on' : ''}`, { onclick: () => { st.filtroEtiq = st.filtroEtiq === t ? '' : t; pintar(); } }, '#' + t)),
      busca);

    // adicionar à mão (qualquer rede)
    const f = { url: h('input', { type: 'text', placeholder: 'https://… (YouTube, TikTok, Instagram…)' }), titulo: h('input', { type: 'text', placeholder: 'Título ou descrição curta' }), canal: h('input', { type: 'text', placeholder: 'Canal / perfil' }),
      views: h('input', { type: 'number', min: 0, placeholder: 'sem dado' }), likes: h('input', { type: 'number', min: 0, placeholder: 'sem dado' }), comentarios: h('input', { type: 'number', min: 0, placeholder: 'sem dado' }),
      duracao: h('input', { type: 'number', min: 0, placeholder: 'segundos' }), publicado: h('input', { type: 'date' }), nota: h('textarea', { rows: 2, placeholder: 'Por que isso chamou atenção?' }), etiquetas: h('input', { type: 'text', placeholder: 'ex.: gancho, lista, história real' }) };
    const bAdd = h('button.botao.primario', 'Guardar referência');
    bAdd.onclick = async () => {
      bAdd.disabled = true;
      try {
        await api('/pesquisa/salvos', { metodo: 'POST', corpo: { origem: 'manual', url: f.url.value, titulo: f.titulo.value, canal: f.canal.value, views: f.views.value, likes: f.likes.value, comentarios: f.comentarios.value, duracao: f.duracao.value, publicado: f.publicado.value ? Date.parse(f.publicado.value + 'T12:00:00') : null, nota: f.nota.value, etiquetas: f.etiquetas.value } });
        aviso('Referência guardada.'); await recarregar();
      } catch (e) { aviso(e.message, 'erro'); bAdd.disabled = false; }
    };
    const manual = h('details.cartao.pq-manual', h('summary', h('b', '+ Colar uma referência à mão'), h('small.dica', ' para TikTok, Instagram ou qualquer link: os números que você anotar ficam com a data de hoje e a fonte "anotado à mão"')),
      h('div.grade-2', h('div', campo('Link', f.url), campo('Título', f.titulo), campo('Canal', f.canal), campo('Publicado em', f.publicado), campo('Etiquetas', f.etiquetas)),
        h('div', campo('Views', f.views), campo('Curtidas', f.likes), campo('Comentários', f.comentarios), campo('Duração (s)', f.duracao), campo('Nota', f.nota))),
      h('div.linha-botoes', h('span.esp'), bAdd));

    const todosMarcados = vis.length && vis.every((r) => st.marcados.has(r.id));
    const marcarTodos = h('input', { type: 'checkbox', checked: !!todosMarcados, title: 'Marcar todos os visíveis', onchange: (e) => { for (const r of vis) e.target.checked ? st.marcados.add(r.id) : st.marcados.delete(r.id); pintar(); } });
    const tabela = vis.length ? h('div.pq-rolagem', h('table.met-tabela.pq-tabela',
      h('thead', h('tr', h('th', marcarTodos), ...['', 'Referência', 'Views', 'Curtidas', 'Coment.', 'Duração', 'Views/dia', '× med. rede', 'Coleta', ''].map((t) => h(NUMERICAS.has(t) ? 'th.pq-num' : 'th', { title: t === '× med. rede' ? 'views ÷ mediana das views salvas da mesma rede (precisa de 2 ou mais)' : '' }, t)))),
      h('tbody', vis.flatMap((r) => {
        const med = medRede[r.rede];
        const linha = h('tr',
          h('td', h('input', { type: 'checkbox', checked: st.marcados.has(r.id), onchange: (e) => { e.target.checked ? st.marcados.add(r.id) : st.marcados.delete(r.id); pintar(); } })),
          h('td.pq-capa', r.capa ? h('img', { src: r.capa, alt: '', loading: 'lazy', width: 96, height: 54 }) : h('span.pq-semcapa', REDES[r.rede] || r.rede)),
          h('td.pq-video', link(r.url, h('b.pq-titulo', r.titulo)), h('small', h('b.pq-rede', REDES[r.rede] || r.rede), ' · ', r.canal || '—', r.publicado ? ` · publicado ${data(r.publicado)}` : ''),
            r.nota ? h('small.pq-nota', r.nota) : null, (r.etiquetas || []).length ? h('small.pq-etiq', r.etiquetas.map((t) => '#' + t).join(' ')) : null),
          numCel(r.views), numCel(r.likes), numCel(r.comentarios), h('td.pq-num', dur(r.duracao)), numCel(r.viewsPorDia),
          h('td.pq-num', med && r.views != null ? (r.views / med).toFixed(1).replace('.', ',') + '×' : '—'),
          h('td.pq-coleta', h('small', r.coletado ? dataHora(r.coletado) : 'sem números'), h('small.dica', r.fonte || '—')),
          h('td.pq-acoes', h('button.botao.pequeno', { onclick: () => { st.notaAberta = st.notaAberta === r.id ? null : r.id; pintar(); } }, 'Nota'),
            h('button.botao.pequeno.perigo', { title: 'Remover dos Salvos', onclick: async () => { if (!confirm(`Remover "${r.titulo}" dos Salvos?`)) return; await api(`/pesquisa/salvos/${r.id}`, { metodo: 'DELETE' }); st.marcados.delete(r.id); recarregar(); } }, '×')));
        if (st.notaAberta !== r.id) return [linha];
        const nota = h('textarea', { rows: 2, value: r.nota || '', placeholder: 'Nota livre' });
        const etiq = h('input', { type: 'text', value: (r.etiquetas || []).join(', '), placeholder: 'etiquetas separadas por vírgula' });
        return [linha, h('tr.pq-editar', h('td', { colSpan: 11 }, h('div.pq-editor', nota, etiq,
          h('button.botao.pequeno.primario', { onclick: async () => { try { await api(`/pesquisa/salvos/${r.id}`, { metodo: 'PUT', corpo: { nota: nota.value, etiquetas: etiq.value } }); st.notaAberta = null; recarregar(); } catch (e) { aviso(e.message, 'erro'); } } }, 'Salvar nota'))))];
      }))))
      : h('div.vazio', h('b', d.salvos.length ? 'Nada com esse filtro' : 'Nenhuma referência salva'), d.salvos.length ? 'Troque o filtro.' : 'Salve vídeos em Tendências ou Concorrentes, ou cole um link à mão acima.');

    // análise por IA
    const caixaIA = h('div.pq-ia', h('p.dica', 'Carregando modelos…'));
    import('./provedores.js').then(({ seletor }) => seletor('llm')).then((s) => {
      const bIA = h('button.botao.primario', `Analisar com IA (${st.marcados.size} marcada${st.marcados.size === 1 ? '' : 's'})`);
      bIA.disabled = !st.marcados.size;
      bIA.onclick = async () => {
        bIA.disabled = true;
        try { const { provedor, modelo } = s.valor(); await tarefa('/pesquisa/analisar', { ids: [...st.marcados], provedor, modelo }, null, null, { titulo: 'Analisando as referências' }); aviso('Hipóteses prontas. Veja abaixo.'); await recarregar(); }
        catch (e) { aviso(e.message, 'erro'); bIA.disabled = false; }
      };
      caixaIA.replaceChildren(h('div.pq-ia-linha', s.el, bIA),
        h('p.dica', 'Vai para o modelo: título, canal, rede, números, duração, datas, fonte e a sua nota de cada referência marcada, mais o perfil do canal ativo. Nenhum vídeo é baixado ou transcrito. O pedido proíbe copiar títulos de terceiros.'));
    }).catch((e) => caixaIA.replaceChildren(h('p.erro', e.message)));

    return h('div', manual, h('div.cartao', filtros, tabela, h('div.cartao-titulo.pq-ia-cab', h('h3', 'Hipóteses a partir das marcadas')), caixaIA), analises());
  }

  function analises() {
    if (!d.analises.length) return null;
    const porUrl = Object.fromEntries(d.salvos.map((r) => [r.url, r]));
    return h('div.pq-analises', h('h2', 'Análises'), d.analises.map((a, i) => h('details.cartao.pq-analise', { open: i === 0 },
      h('summary', h('b', `Análise de ${dataHora(a.quando)}`), h('small.dica', ` · ${a.provedor}${a.modelo ? ' / ' + a.modelo : ''} · ${a.refs.length} referência(s)${a.comPerfil ? ' · com o perfil do canal' : ''}`)),
      h('h4', 'Hipóteses'),
      a.hipoteses.length ? a.hipoteses.map((x) => hipoteseEl(x, porUrl, h('button.botao.pequeno', { onclick: async (e) => {
        e.currentTarget.disabled = true;
        try { await api('/pesquisa/testes', { metodo: 'POST', corpo: { ...x, analise: a.id } }); aviso('Guardada em Testes como proposta.'); d = await api('/pesquisa'); pintar(); } catch (er) { aviso(er.message, 'erro'); }
      } }, d.testes.some((t) => t.analise === a.id && t.padrao === x.padrao) ? 'Já em Testes ✓' : 'Guardar em Testes'))) : h('p.dica', 'Sem hipóteses nesta análise.'),
      h('h4', 'Ideias originais'),
      a.ideias.length ? h('div.grade-2', a.ideias.map((x) => h('div.pq-ideia', h('b', x.tema), x.gancho ? h('p', h('small', 'Gancho: '), '“' + x.gancho + '”') : null, x.formato ? h('small.dica', 'Formato: ' + x.formato) : null,
        h('div.linha-botoes', h('button.botao.pequeno.primario', { onclick: (e) => usarIdeia({ ...x, de: a.id }, e.currentTarget) }, 'Usar ideia'))))) : h('p.dica', 'Sem ideias nesta análise.'),
      h('div.linha-botoes', h('span.esp'), h('button.botao.pequeno.fantasma', { onclick: async () => { if (!confirm('Apagar esta análise?')) return; await api(`/pesquisa/analises/${a.id}`, { metodo: 'DELETE' }); recarregar(); } }, 'Apagar análise')))));
  }

  function hipoteseEl(x, porUrl, ...acoes) {
    return h('div.pq-hipotese',
      h('div.pq-hip-topo', h('b', x.padrao), h('span.esp'), ...acoes),
      x.evidencia?.length ? h('div.pq-evid', h('small', 'Evidência: '), x.evidencia.map((l) => link(l, (porUrl[l]?.titulo || l).slice(0, 60)))) : h('small.dica', 'Sem evidência ligada.'),
      x.ressalva ? h('p.pq-ressalva', h('small', 'Ressalva: '), x.ressalva) : null,
      (x.teste?.a || x.teste?.b) ? h('div.pq-ab', h('div', h('small', 'A'), x.teste.a || '—'), h('div', h('small', 'B'), x.teste.b || '—'), h('div', h('small', 'Métrica'), x.teste.metrica || '—')) : null);
  }

  // ---------------------------------------------------------------- Testes
  function testes() {
    const porUrl = Object.fromEntries(d.salvos.map((r) => [r.url, r]));
    const filtros = h('div.filtros',
      h(`button.chip${!st.estado ? '.on' : ''}`, { onclick: () => { st.estado = ''; pintar(); } }, 'Todos', h('small.pq-conta', String(d.testes.length))),
      ESTADOS.map(([e, t]) => h(`button.chip${st.estado === e ? '.on' : ''}`, { onclick: () => { st.estado = e; pintar(); } }, t, h('small.pq-conta', String(d.testes.filter((x) => x.estado === e).length)))),
      h('span.esp'), h('button.botao.primario', { onclick: () => { st.novoTeste = !st.novoTeste; pintar(); } }, st.novoTeste ? 'Fechar' : '+ Nova hipótese'));
    const form = (t, aoSalvar) => {
      const el = { padrao: h('textarea', { rows: 2, value: t.padrao || '', placeholder: 'Ex.: ganchos com número no primeiro segundo seguram mais' }), evidencia: h('textarea', { rows: 2, value: (t.evidencia || []).join('\n'), placeholder: 'Links, um por linha' }),
        ressalva: h('textarea', { rows: 2, value: t.ressalva || '', placeholder: 'Por que pode estar errado?' }), a: h('input', { type: 'text', value: t.teste?.a || '', placeholder: 'Versão A' }), b: h('input', { type: 'text', value: t.teste?.b || '', placeholder: 'Versão B' }),
        metrica: h('input', { type: 'text', value: t.teste?.metrica || '', placeholder: 'retenção | views em 24 h | …', list: 'pq-metricas' }) };
      return h('div.pq-form', campo('Padrão', el.padrao), campo('Evidência', el.evidencia), campo('Ressalva', el.ressalva), campo('Teste A', el.a), campo('Teste B', el.b), campo('Métrica', el.metrica),
        h('datalist#pq-metricas', ['retenção', 'views em 24 h', 'views em 7 dias', 'curtidas por mil views', 'comentários por mil views', 'inscritos ganhos'].map((m) => h('option', { value: m }))),
        h('div.linha-botoes', h('span.esp'), h('button.botao.primario', { onclick: async (e) => {
          e.currentTarget.disabled = true;
          try { await aoSalvar({ padrao: el.padrao.value, evidencia: el.evidencia.value.split(/\s+/).filter(Boolean), ressalva: el.ressalva.value, teste: { a: el.a.value, b: el.b.value, metrica: el.metrica.value } }); } catch (er) { aviso(er.message, 'erro'); e.target.disabled = false; }
        } }, 'Salvar hipótese')));
    };
    const novo = st.novoTeste ? h('div.cartao', h('h3', 'Nova hipótese'), form({}, async (c) => { await api('/pesquisa/testes', { metodo: 'POST', corpo: c }); st.novoTeste = false; aviso('Hipótese guardada.'); recarregar(); })) : null;
    const vis = d.testes.filter((t) => !st.estado || t.estado === st.estado);
    const lista = vis.length ? vis.map((t) => {
      const editando = st.abertos.has('t:' + t.id);
      const estado = sel(ESTADOS, t.estado);
      estado.onchange = async () => { try { await api(`/pesquisa/testes/${t.id}`, { metodo: 'PUT', corpo: { estado: estado.value } }); recarregar(); } catch (e) { aviso(e.message, 'erro'); } };
      const resultado = h('textarea', { rows: 2, value: t.resultado || '', placeholder: 'Resultado: o que aconteceu com A e com B (números e data)' });
      return h(`div.cartao.pq-teste.pq-estado-${t.estado.replace(' ', '-')}`,
        h('div.cartao-titulo', h('span.selo-estado' + (t.estado === 'concluida' ? '.ok' : ''), ESTADOS.find(([e]) => e === t.estado)?.[1] || t.estado), h('small.dica', `${t.origem === 'ia' ? 'veio da análise por IA' : 'criada à mão'} · ${data(t.criado)}`), h('span.esp'), estado),
        editando ? form(t, async (c) => { await api(`/pesquisa/testes/${t.id}`, { metodo: 'PUT', corpo: c }); st.abertos.delete('t:' + t.id); recarregar(); }) : hipoteseEl(t, porUrl),
        h('div.pq-resultado', resultado),
        h('div.linha-botoes',
          h('button.botao.pequeno', { onclick: async (e) => { e.currentTarget.disabled = true; try { await api(`/pesquisa/testes/${t.id}`, { metodo: 'PUT', corpo: { resultado: resultado.value } }); aviso('Resultado salvo.'); recarregar(); } catch (er) { aviso(er.message, 'erro'); } } }, 'Salvar resultado'),
          h('button.botao.pequeno', { onclick: () => { editando ? st.abertos.delete('t:' + t.id) : st.abertos.add('t:' + t.id); pintar(); } }, editando ? 'Cancelar edição' : 'Editar'),
          h('button.botao.pequeno.perigo', { onclick: async () => { if (!confirm('Apagar esta hipótese?')) return; await api(`/pesquisa/testes/${t.id}`, { metodo: 'DELETE' }); recarregar(); } }, 'Apagar'),
          h('span.esp'),
          h('button.botao.pequeno.primario', { title: 'Cria um projeto com a versão A como tema e abre o roteiro', onclick: (e) => usarIdeia({ tema: t.teste?.a || t.padrao, gancho: '', formato: '', teste: `${t.padrao} — A: ${t.teste?.a || '—'} × B: ${t.teste?.b || '—'} (métrica: ${t.teste?.metrica || '—'})`, de: t.id }, e.currentTarget) }, 'Enviar para roteiro')));
    }) : h('div.vazio', h('b', d.testes.length ? 'Nada nesse estado' : 'Nenhuma hipótese ainda'), d.testes.length ? 'Troque o filtro.' : 'Guarde hipóteses da análise por IA (aba Salvos) ou crie uma à mão.');
    return h('div', filtros, novo, h('div.pq-lista', lista));
  }

  tela.replaceChildren(h('div.pagina.pq',
    cab('Pesquisa', 'Tendências e virais viram hipóteses para testar no seu canal. Sem promessa de viralização: cada número mostra a fonte e a data da coleta.',
      h('a.botao', { href: '/api/pesquisa/exportar', download: 'research.json', title: 'Fontes, datas, referências e hipóteses' }, 'Exportar research.json')),
    abasEl, corpo));
  pintar();
}
