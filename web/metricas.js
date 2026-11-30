// Aba Métricas: os vídeos publicados, seus números ao longo do tempo e uma leitura do que mudar.
// Gráficos em uma cor só (uma série por gráfico), texto sempre na cor de texto, valor no hover e tabela como visão de dados.
import { api, h, aviso, tarefa } from './api.js';

const COR = '#d83150'; // validada para fundo escuro (faixa de luminosidade, croma e contraste)
const n = (v) => (v == null ? '—' : v >= 1e6 ? (v / 1e6).toFixed(1).replace('.', ',') + ' mi' : v >= 1e3 ? (v / 1e3).toFixed(v >= 1e4 ? 0 : 1).replace('.', ',') + ' mil' : String(Math.round(v)));
const pct = (v) => (v == null ? '—' : String(Math.round(v * 10) / 10).replace('.', ',') + '%');
const ult = (v) => v.medidas.at(-1) || {};
const dias = (ms) => Math.max(0, (Date.now() - ms) / 864e5);
const svg = (tag, attrs, ...filhos) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v); el.append(...filhos); return el; };

// Leitura simples dos números, no espírito do guia (o que olhar e o que mudar).
function diagnostico(v, mediana) {
  const m = ult(v); const dicas = [];
  if (m.views == null) return ['Ainda sem números. Clique em "Atualizar números" ou anote à mão.'];
  if (m.retencao != null) {
    if (m.retencao < 45) dicas.push('Retenção baixa: a maioria sai cedo. Troque a primeira frase por uma pergunta mais forte e mostre o momento mais marcante já no primeiro quadro.');
    else if (m.retencao < 70) dicas.push('Retenção média: há queda no meio. Corte frases que repetem a ideia anterior e encurte as cenas paradas.');
    else dicas.push('Retenção alta: o formato segurou. Repita a mesma estrutura com outra história.');
  } else dicas.push('Falta a retenção. Copie do YouTube Studio (Análises → Engajamento → "Porcentagem média visualizada") e anote aqui: é o número que mais explica o resultado.');
  if (mediana > 0 && v.medidas.length) {
    if (m.views >= mediana * 2) dicas.push(`Está com ${(m.views / mediana).toFixed(1).replace('.', ',')}x a sua mediana de views. Vale fazer mais dois vídeos no mesmo molde.`);
    else if (m.views < mediana * 0.4 && v.publicado && dias(v.publicado) > 3) dicas.push('Bem abaixo da sua mediana depois de três dias. Compare o gancho e a capa com os do seu melhor vídeo.');
  }
  if (m.views > 200 && m.likes != null) { const tx = (m.likes / m.views) * 100; if (tx < 1.5) dicas.push(`Curtidas em ${pct(tx)} das views: pouco envolvimento. Termine com uma pergunta ou uma escolha para quem assiste.`); else if (tx > 5) dicas.push(`Curtidas em ${pct(tx)} das views: o público gostou do conteúdo; o limite agora é alcance (título e primeiros segundos).`); }
  return dicas;
}

// Linha do tempo de uma medida (uma série): linha de 2px, ponto final, valor ao passar o mouse.
function grafico(medidas, campo, rotulo) {
  const pontos = medidas.filter((m) => m[campo] != null).map((m) => ({ x: m.quando, y: m[campo] }));
  if (pontos.length < 2) return h('p.dica', 'O gráfico aparece a partir da segunda medição. Atualize os números em dias diferentes.');
  const W = 560, H = 170, m = { e: 46, d: 14, c: 12, b: 24 };
  const x0 = pontos[0].x, x1 = pontos.at(-1).x, yMax = Math.max(...pontos.map((p) => p.y)) || 1;
  const X = (x) => m.e + ((x - x0) / Math.max(1, x1 - x0)) * (W - m.e - m.d), Y = (y) => H - m.b - (y / yMax) * (H - m.c - m.b);
  const caminho = pontos.map((p, i) => (i ? 'L' : 'M') + X(p.x).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join(' ');
  const dica = h('div.dica-grafico', { style: { display: 'none' } });
  const guia = svg('line', { y1: m.c, y2: H - m.b, stroke: '#3a3a3a', 'stroke-width': 1, visibility: 'hidden' });
  const ponto = svg('circle', { r: 5, fill: COR, stroke: '#0c0c0c', 'stroke-width': 2, visibility: 'hidden' });
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${rotulo} ao longo do tempo` },
    ...[0, 0.5, 1].map((f) => svg('line', { x1: m.e, x2: W - m.d, y1: Y(yMax * f), y2: Y(yMax * f), stroke: '#222', 'stroke-width': 1 })),
    ...[0, 0.5, 1].map((f) => { const t = svg('text', { x: m.e - 8, y: Y(yMax * f) + 4, 'text-anchor': 'end', fill: '#8b8b8b', 'font-size': 11 }); t.textContent = n(yMax * f); return t; }),
    ...[pontos[0], pontos.at(-1)].map((p, i) => { const t = svg('text', { x: X(p.x), y: H - 6, 'text-anchor': i ? 'end' : 'start', fill: '#8b8b8b', 'font-size': 11 }); t.textContent = new Date(p.x).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); return t; }),
    svg('path', { d: `${caminho} L${X(x1).toFixed(1)} ${Y(0)} L${X(x0).toFixed(1)} ${Y(0)} Z`, fill: COR, opacity: 0.1 }),
    svg('path', { d: caminho, fill: 'none', stroke: COR, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
    svg('circle', { cx: X(x1), cy: Y(pontos.at(-1).y), r: 4, fill: COR, stroke: '#0c0c0c', 'stroke-width': 2 }),
    guia, ponto);
  const caixa = h('div.grafico', s, dica);
  s.addEventListener('pointermove', (e) => {
    const r = s.getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * W;
    const p = pontos.reduce((a, b) => (Math.abs(X(b.x) - px) < Math.abs(X(a.x) - px) ? b : a));
    guia.setAttribute('x1', X(p.x)); guia.setAttribute('x2', X(p.x)); guia.setAttribute('visibility', 'visible');
    ponto.setAttribute('cx', X(p.x)); ponto.setAttribute('cy', Y(p.y)); ponto.setAttribute('visibility', 'visible');
    dica.style.display = ''; dica.style.left = Math.min(r.width - 150, Math.max(0, (X(p.x) / W) * r.width + 10)) + 'px';
    dica.replaceChildren(h('b', n(p.y) + ' ' + rotulo.toLowerCase()), h('small', new Date(p.x).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })));
  });
  s.addEventListener('pointerleave', () => { dica.style.display = 'none'; guia.setAttribute('visibility', 'hidden'); ponto.setAttribute('visibility', 'hidden'); });
  return caixa;
}

export async function abrirMetricas(tela) {
  let dados = await api('/metricas');
  let ordem = 'views', aberto = null;
  const recarregar = async () => { dados = await api('/metricas'); pintar(); };

  function pintar() {
    const vs = dados.videos;
    const comViews = vs.filter((v) => ult(v).views != null);
    const total = comViews.reduce((a, v) => a + ult(v).views, 0);
    const ordenados = comViews.map((v) => ult(v).views).sort((a, b) => a - b);
    const mediana = ordenados.length ? ordenados[Math.floor(ordenados.length / 2)] : 0;
    const comRet = vs.filter((v) => ult(v).retencao != null);
    const retMedia = comRet.length ? comRet.reduce((a, v) => a + ult(v).retencao, 0) / comRet.length : null;
    const melhor = comViews.slice().sort((a, b) => ult(b).views - ult(a).views)[0];
    const maior = Math.max(1, ...comViews.map((v) => ult(v).views));

    const link = h('input', { type: 'text', placeholder: 'Link do vídeo publicado (YouTube, TikTok, Instagram)' });
    const bAdd = h('button.botao.primario', 'Adicionar');
    bAdd.addEventListener('click', async () => { try { await api('/metricas', { metodo: 'POST', corpo: { url: link.value } }); link.value = ''; aviso('Vídeo adicionado. Clique em "Atualizar números".'); recarregar(); } catch (e) { aviso(e.message, 'erro'); } });
    const canal = h('input', { type: 'text', placeholder: 'Ou o canal inteiro: @seucanal' });
    const bCanal = h('button.botao', 'Importar o canal');
    bCanal.addEventListener('click', async () => { bCanal.disabled = true; try { const r = await tarefa('/metricas/canal', { canal: canal.value }, null, null, { titulo: 'Importando o canal' }); aviso(`${r.novos} vídeo(s) novo(s) de "${r.canal}".`); canal.value = ''; await recarregar(); } catch (e) { aviso(e.message, 'erro', 8000); } bCanal.disabled = false; });
    const bAtualizar = h('button.botao.primario', '↻ Atualizar números');
    bAtualizar.addEventListener('click', async () => { bAtualizar.disabled = true; try { const r = await tarefa('/metricas/atualizar', {}, null, null, { titulo: 'Atualizando os números' }); aviso(`${r.atualizados} vídeo(s) atualizado(s).`); await recarregar(); } catch (e) { aviso(e.message, 'erro', 8000); } bAtualizar.disabled = false; });

    const campos = { views: 'Views', retencao: 'Retenção', likes: 'Curtidas', recente: 'Mais recente' };
    const valorDe = (v) => (ordem === 'recente' ? (v.publicado || v.criado || 0) : (ult(v)[ordem] ?? -1));
    const lista = vs.slice().sort((a, b) => valorDe(b) - valorDe(a));

    const linhaVideo = (v) => {
      const m = ult(v);
      const tr = h(`div.met-linha${aberto === v.id ? '.aberta' : ''}`, { title: `${v.titulo}\n${n(m.views)} views · ${n(m.likes)} curtidas · ${n(m.comentarios)} comentários · retenção ${pct(m.retencao)}` },
        v.capa ? h('img.met-capa', { src: v.capa, loading: 'lazy', alt: '' }) : h('div.met-capa.vazia', '▶'),
        h('div.met-titulo', h('b', v.titulo), h('small', `${v.plataforma}${v.publicado ? ' · ' + new Date(v.publicado).toLocaleDateString('pt-BR') : ''}${v.duracao ? ' · ' + v.duracao + ' s' : ''}`)),
        h('div.met-barra', h('i', { style: { width: (m.views != null ? Math.max(1.5, (m.views / maior) * 100) : 0) + '%' } })),
        h('div.met-num', h('b', n(m.views)), h('small', 'views')),
        h('div.met-num', h('b', pct(m.retencao)), h('small', 'retenção')),
        h('div.met-num', h('b', n(m.likes)), h('small', 'curtidas')));
      tr.addEventListener('click', () => { aberto = aberto === v.id ? null : v.id; pintar(); });
      if (aberto !== v.id) return tr;
      // detalhe: histórico, anotação manual e leitura
      const f = { views: h('input', { type: 'number', placeholder: 'views' }), likes: h('input', { type: 'number', placeholder: 'curtidas' }), comentarios: h('input', { type: 'number', placeholder: 'comentários' }), retencao: h('input', { type: 'number', placeholder: 'retenção %', step: 0.1, min: 0, max: 200 }), tempoMedio: h('input', { type: 'number', placeholder: 'tempo médio (s)', step: 0.1 }) };
      const bAnotar = h('button.botao.pequeno.primario', 'Anotar');
      bAnotar.addEventListener('click', async () => { try { await api(`/metricas/${v.id}`, { metodo: 'PUT', corpo: Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])) }); aviso('Anotado.'); recarregar(); } catch (e) { aviso(e.message, 'erro'); } });
      const tabela = h('table.met-tabela', h('thead', h('tr', ['Quando', 'Views', 'Curtidas', 'Comentários', 'Retenção', 'Origem'].map((c) => h('th', c)))),
        h('tbody', v.medidas.slice(-8).reverse().map((x) => h('tr', [new Date(x.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), n(x.views), n(x.likes), n(x.comentarios), pct(x.retencao), x.origem === 'youtube' ? 'YouTube' : 'manual'].map((c) => h('td', c))))));
      return h('div.met-bloco', tr, h('div.met-detalhe',
        h('div.met-col', h('h4', 'Views ao longo do tempo'), grafico(v.medidas, 'views', 'Views'),
          h('h4', 'Leitura'), h('ul.met-dicas', diagnostico(v, mediana).map((d) => h('li', d)))),
        h('div.met-col', h('h4', 'Anotar à mão (YouTube Studio, TikTok, Instagram)'), h('div.met-form', Object.values(f), bAnotar),
          h('small.dica', 'Deixe em branco o que não mudou. A retenção só existe no painel da plataforma: copie de lá.'),
          h('h4', 'Últimas medições'), v.medidas.length ? tabela : h('p.dica', 'Nenhuma medição ainda.'),
          h('div.linha-botoes', h('a.botao.pequeno', { href: v.url, target: '_blank', rel: 'noopener' }, 'Abrir o vídeo ↗'),
            h('button.botao.pequeno.perigo', { onclick: async (e) => { e.stopPropagation(); if (confirm(`Tirar "${v.titulo}" das métricas? O histórico de medições dele será apagado.`)) { await api(`/metricas/${v.id}`, { metodo: 'DELETE' }); aberto = null; recarregar(); } } }, 'Tirar da lista')))));
    };

    const bloco = (rot, valor, sub) => h('div.met-cartao', h('small', rot), h('b', valor), sub ? h('span', sub) : null);
    tela.replaceChildren(h('div.pagina.metricas',
      h('div.cab-pagina', h('div', h('h1', 'Analytics'), h('p', 'Desempenho dos vídeos publicados: o que repetir e o que mudar.')), h('span.esp'), bAtualizar),
      h('p', 'Acompanhe os vídeos publicados e veja o que repetir e o que mudar. Os números públicos do YouTube vêm sozinhos com uma chave gratuita; retenção e outras plataformas você anota.'),
      h('div.met-cartoes',
        bloco('Views somadas', n(total), `${comViews.length} vídeo(s) medidos`),
        bloco('Mediana por vídeo', n(mediana), 'o seu "normal"'),
        bloco('Retenção média', pct(retMedia), comRet.length ? `${comRet.length} vídeo(s) anotados` : 'anote no detalhe do vídeo'),
        bloco('Melhor vídeo', melhor ? n(ult(melhor).views) : '—', melhor ? melhor.titulo.slice(0, 40) : 'sem dados'),
        dados.canais?.length ? bloco('Inscritos', n(dados.canais.at(-1).inscritos), dados.canais.at(-1).nome) : null),
      h('div.met-entrada', link, bAdd, canal, bCanal),
      vs.length ? h('div.met-ordem', h('span', 'Ordenar por'), Object.entries(campos).map(([k, t]) => h(`button.botao.pequeno${ordem === k ? '.primario' : ''}`, { onclick: () => { ordem = k; pintar(); } }, t))) : null,
      vs.length ? h('div.met-lista', lista.map(linhaVideo)) : h('p.dica', 'Nenhum vídeo ainda. Cole o link de um Short publicado ou importe o seu canal.')));
  }
  pintar();
}
