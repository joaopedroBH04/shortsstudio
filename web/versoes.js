// Versões de um projeto (#/versoes/<id>) e Lixeira (#/versoes/lixeira).
// Ideia do v2 (agentnativeinc/v2): cada entrega do agente/exportação vira uma versão; dá para assistir, comparar duas
// lado a lado, voltar para qualquer uma e deixar comentários marcados no tempo (com rabisco) que o agente corrige.
import { api, h, aviso, tarefa } from './api.js';

const fmt = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}.${Math.floor(((s || 0) % 1) * 10)}`;
const quando = (t) => new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const ROT = { agente: '🎬 Entrega do agente', corrigido: '🛠 Correção do agente', exportado: '📦 Exportado', manual: '💾 Salva à mão', 'antes-de-voltar': '↩ Antes de voltar', restaurado: '↺ Voltou', apagado: '🗑 Antes de apagar' };

export async function abrir(tela, id) {
  if (!id || id === 'lixeira') return abrirLixeira(tela);
  const proj = await api('/projetos/' + id).catch(() => null);
  let dados = await api('/versoes/' + id);
  let sel = dados.versoes.find((v) => v.video)?.n ?? dados.versoes[0]?.n;
  let modo = 'ver', cmpA = null, cmpB = null;
  const lista = h('div.vs-lista'), palco = h('div.vs-palco');
  let limpar = null; // desliga os eventos do palco anterior

  const recarregar = async (novoSel) => { dados = await api('/versoes/' + id); if (novoSel != null) sel = novoSel; pintar(); };
  const versao = (n) => dados.versoes.find((v) => v.n === n);
  const abertos = (n) => dados.comentarios.filter((c) => c.versao === n && !c.feito).length;

  function pintar() { pintarLista(); pintarPalco(); }

  function pintarLista() {
    lista.replaceChildren(...dados.versoes.map((v) => {
      const nAb = abertos(v.n);
      return h(`div.vs-item${v.n === sel && modo === 'ver' ? '.on' : ''}${modo === 'comparar' && (v.n === cmpA || v.n === cmpB) ? '.cmp' : ''}`, { onclick: () => { sel = v.n; modo = 'ver'; pintar(); } },
        h('div.vs-mini', v.video?.mini ? h('img', { src: v.video.mini, alt: '', loading: 'lazy' }) : h('span', 'sem vídeo')),
        h('div.vs-sobre',
          h('div.vs-linha1', h('b.vs-n', 'v' + v.n), h('span.vs-tipo', ROT[v.tipo] || v.tipo), nAb ? h('span.vs-coment', { title: 'Comentários em aberto' }, `💬 ${nAb}`) : null),
          h('small.vs-mud', v.mudanca || ''),
          h('small.vs-data', quando(v.quando) + (v.herdado ? ' · vídeo da versão anterior' : ''))));
    }));
  }

  function pintarPalco() {
    limpar?.(); limpar = null;
    if (!dados.versoes.length) { palco.replaceChildren(h('div.vazio', h('b', 'Nenhuma versão ainda'), h('p', 'As versões aparecem sozinhas quando o agente entrega um vídeo ou quando você exporta. Ou salve uma agora.'))); return; }
    if (modo === 'comparar') return comparar();
    ver(versao(sel) || dados.versoes[0]);
  }

  // ------------------------------------------------------------ assistir + comentar
  function ver(v) {
    const coments = dados.comentarios.filter((c) => c.versao === v.n).sort((a, b) => a.t - b.t);
    const nAb = coments.filter((c) => !c.feito).length;
    const anterior = dados.versoes.find((x) => x.n < v.n && x.video && x.video.url !== v.video?.url);
    const acoes = h('div.vs-acoes',
      anterior || v.resolve ? h('button.botao', { onclick: () => { modo = 'comparar'; cmpA = v.resolve || anterior.n; cmpB = v.n; pintar(); } }, `⇆ Comparar com a v${v.resolve || anterior.n}`) : null,
      h('button.botao', { onclick: () => voltarPara(v) }, '↺ Voltar para esta versão'),
      v.corrigivel && nAb ? h('button.botao.primario', { onclick: () => corrigir(v, nAb) }, `🤖 Corrigir com o agente (${nAb})`) : null);
    const pedido = v.pedido ? h('details.vs-pedido', h('summary', 'Pedido que gerou esta versão'), h('pre', v.pedido)) : null;
    const topo = h('div.vs-palco-topo', h('div', h('h2', `v${v.n} · ${ROT[v.tipo] || v.tipo}`), h('small', `${v.mudanca || ''} · ${quando(v.quando)}`)), h('span.esp'), acoes);

    if (!v.video) { palco.replaceChildren(topo, h('div.vazio', h('b', 'Esta versão não tem vídeo'), h('p', 'Foi salva antes de existir um vídeo pronto. Dá para voltar para ela mesmo assim.')), pedido); return; }

    const { largura: W = 1080, altura: H = 1920 } = v.video;
    const video = h('video', { src: v.video.url, controls: true, playsInline: true, preload: 'metadata' });
    const tela = h('canvas.vs-rabisco', { width: W, height: H, hidden: true });
    const caixa = h('div.vs-video', { style: { aspectRatio: `${W} / ${H}`, width: `min(100%, calc(66vh * ${W / H}))` } }, video, tela);
    const marcas = h('div.vs-marcas');
    const cabeca = h('i.vs-cabeca');
    const regua = h('div.vs-regua', { title: 'Comentários neste vídeo: clique para ir ao momento' }, marcas, cabeca);
    const dur = () => video.duration || v.video.duracao || 1;
    const pintarMarcas = () => marcas.replaceChildren(...coments.map((c) => h(`button.vs-marca${c.feito ? '.feito' : ''}`, { style: { left: `${(c.t / dur()) * 100}%` }, title: `${fmt(c.t)} · ${c.texto}`, onclick: () => { video.currentTime = c.t; video.pause(); } })));
    regua.addEventListener('click', (e) => { if (e.target !== regua) return; const r = regua.getBoundingClientRect(); video.currentTime = ((e.clientX - r.left) / r.width) * dur(); });

    // formulário de comentário
    const bComentar = h('button.botao.primario', { onclick: () => abrirForm() }, '💬 Comentar neste momento');
    const atualiza = () => { cabeca.style.left = `${(video.currentTime / dur()) * 100}%`; if (!form.isConnected) bComentar.textContent = `💬 Comentar em ${fmt(video.currentTime)}`; };
    video.addEventListener('timeupdate', atualiza); video.addEventListener('seeked', atualiza);
    video.addEventListener('loadedmetadata', () => { pintarMarcas(); atualiza(); });

    const texto = h('textarea', { rows: 3, placeholder: 'O que mudar aqui? Ex.: "o carimbo entra cedo demais", "a cor do fundo devia ser mais escura"' });
    let rabiscou = false, desenhando = false;
    const ctx = tela.getContext('2d');
    const bRabiscar = h('button.botao', { type: 'button', onclick: () => { tela.hidden = !tela.hidden; bRabiscar.classList.toggle('on', !tela.hidden); } }, '✏️ Rabiscar no quadro');
    const bLimparR = h('button.botao', { type: 'button', onclick: () => { ctx.clearRect(0, 0, W, H); rabiscou = false; } }, 'Limpar rabisco');
    const ponto = (e) => { const r = tela.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
    tela.addEventListener('pointerdown', (e) => { desenhando = true; tela.setPointerCapture(e.pointerId); const [x, y] = ponto(e); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.1, y); ctx.stroke(); rabiscou = true; });
    tela.addEventListener('pointermove', (e) => { if (!desenhando) return; const [x, y] = ponto(e); ctx.lineTo(x, y); ctx.stroke(); });
    tela.addEventListener('pointerup', () => { desenhando = false; });
    Object.assign(ctx, { strokeStyle: '#ff3b30', lineWidth: Math.max(4, W / 160), lineCap: 'round', lineJoin: 'round' });
    let tForm = 0;
    const rotT = h('b');
    const form = h('div.vs-form', h('div.vs-form-topo', h('span', 'Comentário em '), rotT), texto, h('div.vs-form-botoes', bRabiscar, bLimparR, h('span.esp'),
      h('button.botao', { type: 'button', onclick: () => fecharForm() }, 'Cancelar'),
      h('button.botao.primario', { type: 'button', onclick: async () => {
        if (!texto.value.trim() && !rabiscou) { aviso('Escreva o que mudar ou rabisque no quadro.', 'erro'); return; }
        await api(`/versoes/${id}/comentarios`, { metodo: 'POST', corpo: { versao: v.n, t: tForm, texto: texto.value, desenho: rabiscou ? tela.toDataURL('image/png') : null } });
        aviso('Comentário guardado.'); await recarregar();
      } }, 'Guardar comentário')));
    function abrirForm() { video.pause(); tForm = video.currentTime; rotT.textContent = fmt(tForm); bComentar.replaceWith(form); setTimeout(() => texto.focus(), 30); }
    function fecharForm() { tela.hidden = true; ctx.clearRect(0, 0, W, H); rabiscou = false; texto.value = ''; form.replaceWith(bComentar); atualiza(); }

    const listaC = coments.length ? h('div.vs-coments', coments.map((c) => h(`div.vs-c${c.feito ? '.feito' : ''}`,
      h('button.vs-c-t', { title: 'Ir para este momento', onclick: () => { video.currentTime = c.t; video.pause(); } }, fmt(c.t)),
      h('div.vs-c-txt', c.texto ? h('span', c.texto) : h('i', '(só o rabisco)'), c.desenho ? h('a', { href: c.desenho, target: '_blank', title: 'Ver o rabisco' }, h('img.vs-c-des', { src: c.desenho, alt: 'rabisco' })) : null,
        c.resolvidoNa ? h('small.vs-ok', `✓ corrigido na v${c.resolvidoNa}`) : null),
      h('label.vs-c-feito', { title: 'Marcar como resolvido' }, h('input', { type: 'checkbox', checked: c.feito, onchange: async (e) => { await api(`/versoes/${id}/comentarios/${c.id}`, { metodo: 'PATCH', corpo: { feito: e.target.checked } }); recarregar(); } }), 'feito'),
      h('button.mini', { title: 'Apagar comentário', onclick: async () => { await api(`/versoes/${id}/comentarios/${c.id}`, { metodo: 'DELETE' }); recarregar(); } }, '×'))))
      : h('p.dica', 'Nenhum comentário nesta versão. Pause no momento que quer mudar e clique em "Comentar".');
    const dicaCorrigir = nAb && !v.corrigivel ? h('p.dica', 'A correção automática só existe para vídeos feitos pelo agente de animação (com a pasta de trabalho ainda no projeto). Aqui os comentários servem de lista para você.') : null;

    palco.replaceChildren(topo, caixa, regua, h('div.vs-comentar', bComentar), h('h3.vs-h3', `Comentários (${coments.length})`), listaC, dicaCorrigir, pedido);
    pintarMarcas();
    limpar = () => { video.pause(); video.removeAttribute('src'); video.load(); };
  }

  // ------------------------------------------------------------ comparar lado a lado
  function comparar() {
    const comVideo = dados.versoes.filter((x) => x.video);
    if (comVideo.length < 2) { modo = 'ver'; aviso('Precisa de pelo menos duas versões com vídeo para comparar.', 'erro'); return pintarPalco(); }
    if (!versao(cmpA)?.video) cmpA = comVideo[1].n;
    if (!versao(cmpB)?.video) cmpB = comVideo[0].n;
    const escolha = (atual, aoMudar) => { const s = h('select', comVideo.map((x) => h('option', { value: x.n, selected: x.n === atual }, `v${x.n} · ${ROT[x.tipo] || x.tipo}`))); s.onchange = () => aoMudar(Number(s.value)); return s; };
    const lado = (n, rot) => {
      const v = versao(n); const { largura: W = 1080, altura: H = 1920 } = v.video;
      const vid = h('video', { src: v.video.url, playsInline: true, preload: 'auto', muted: rot === 'A' });
      return { v, vid, el: h('div.vs-lado', h('div.vs-lado-topo', h('b', rot === 'A' ? 'Antes' : 'Depois'), escolha(n, (x) => { if (rot === 'A') cmpA = x; else cmpB = x; pintar(); })),
        h('div.vs-video', { style: { aspectRatio: `${W} / ${H}`, width: `min(100%, calc(60vh * ${W / H}))` } }, vid), h('small', v.mudanca || '')) };
    };
    const A = lado(cmpA, 'A'), B = lado(cmpB, 'B');
    const total = () => Math.max(A.vid.duration || 0, B.vid.duration || 0) || 1;
    const barra = h('input', { type: 'range', min: 0, max: 1000, value: 0 });
    const tempo = h('small.vs-tempo', '0:00.0');
    const bPlay = h('button.botao.primario', '▶ Tocar os dois');
    const bSom = h('button.botao', 'Som: Depois');
    const tocando = () => !A.vid.paused || !B.vid.paused;
    const ir = (t) => { for (const x of [A.vid, B.vid]) x.currentTime = Math.min(t, (x.duration || t) - 0.05); };
    bPlay.onclick = () => { if (tocando()) { A.vid.pause(); B.vid.pause(); } else { if (A.vid.ended || B.vid.ended) ir(0); A.vid.play(); B.vid.play(); } };
    bSom.onclick = () => { const somA = !A.vid.muted; A.vid.muted = somA; B.vid.muted = !somA; bSom.textContent = somA ? 'Som: Depois' : 'Som: Antes'; };
    barra.oninput = () => ir((barra.value / 1000) * total());
    const mestre = B.vid;
    const sync = () => {
      bPlay.textContent = tocando() ? '❚❚ Pausar' : '▶ Tocar os dois';
      const t = mestre.currentTime; tempo.textContent = `${fmt(t)} / ${fmt(total())}`; barra.value = String(Math.round((t / total()) * 1000));
      if (!A.vid.paused && !A.vid.ended && Math.abs(A.vid.currentTime - t) > 0.15 && t < (A.vid.duration || 0)) A.vid.currentTime = t;
    };
    for (const x of [A.vid, B.vid]) { x.addEventListener('timeupdate', sync); x.addEventListener('play', sync); x.addEventListener('pause', sync); }
    const topo = h('div.vs-palco-topo', h('div', h('h2', `Comparando v${cmpA} e v${cmpB}`), h('small', 'Os dois tocam juntos. A barra move os dois.')), h('span.esp'),
      h('button.botao', { onclick: () => { [cmpA, cmpB] = [cmpB, cmpA]; pintar(); } }, '⇄ Trocar lados'),
      h('button.botao', { onclick: () => { modo = 'ver'; sel = cmpB; pintar(); } }, 'Fechar comparação'));
    palco.replaceChildren(topo, h('div.vs-lados', A.el, B.el), h('div.vs-controle', bPlay, barra, tempo, bSom));
    limpar = () => { for (const x of [A.vid, B.vid]) { x.pause(); x.removeAttribute('src'); x.load(); } };
  }

  // ------------------------------------------------------------ ações
  async function voltarPara(v) {
    if (!confirm(`Voltar o projeto para a v${v.n}?\n\nO jeito que ele está agora fica guardado como uma versão, então dá para desfazer.`)) return;
    const r = await api(`/versoes/${id}/restaurar`, { metodo: 'POST', corpo: { n: v.n } });
    aviso(`Projeto voltou para a v${v.n} (agora é a v${r.n}).`); await recarregar(r.n);
  }
  async function corrigir(v, nAb) {
    try {
      const r = await tarefa(`/versoes/${id}/corrigir`, { n: v.n }, null, { cancelado: false }, { titulo: `Corrigindo ${nAb} ponto(s) da v${v.n}` });
      aviso(r?.versao ? `Correção pronta: v${r.versao}.` : 'Correção pronta.');
      await recarregar(r?.versao ?? null);
      if (r?.versao) { modo = 'comparar'; cmpA = v.n; cmpB = r.versao; pintar(); }
    } catch (e) { aviso(e.message, 'erro'); recarregar(); }
  }

  const bSalvar = h('button.botao', { onclick: async () => {
    const mud = prompt('Descreva esta versão (opcional):', 'Versão salva à mão'); if (mud === null) return;
    const r = await api(`/versoes/${id}/salvar`, { metodo: 'POST', corpo: { mudanca: mud } }); aviso(`Salvo como v${r.n}.`); recarregar(r.n);
  } }, '💾 Salvar versão agora');
  tela.replaceChildren(h('div.pagina.vs-pagina',
    h('div.cab-pagina', h('div', h('h1', 'Versões'), h('p', `${proj?.nome || dados.nome || id} · cada entrega e exportação fica guardada; os arquivos iguais não ocupam espaço de novo.`)), h('span.esp'),
      bSalvar, h('a.botao', { href: `#/editor/${id}` }, 'Abrir no editor'), h('a.botao', { href: '#/versoes/lixeira' }, '🗑 Lixeira')),
    h('div.vs-grade', lista, palco)));
  pintar();
  return () => { limpar?.(); };
}

// ---------------------------------------------------------------- Lixeira
async function abrirLixeira(tela) {
  const grade = h('div');
  async function pintar() {
    const itens = await api('/versoes/lixeira');
    grade.replaceChildren(itens.length ? h('div.vs-lixeira', itens.map((p) => {
      const dias = Math.max(0, Math.ceil((p.expira - Date.now()) / 864e5));
      return h('article.vs-lx',
        h('div.vs-mini', p.mini ? h('img', { src: p.mini, alt: '' }) : h('span', 'sem capa')),
        h('div.vs-sobre', h('b', p.nome || p.id), h('small', `Apagado em ${quando(p.apagado)} · ${p.versoes} versão(ões)`), h('small.vs-expira', `Some de vez em ${dias} dia(s)`)),
        h('div.vs-lx-acoes',
          h('button.botao.primario', { onclick: async () => { const r = await api(`/versoes/lixeira/${p.id}/restaurar`, { metodo: 'POST' }); aviso('Projeto recuperado. ' + (r.aviso || ''), 'ok', 8000); location.hash = `#/editor/${p.id}`; } }, 'Recuperar'),
          h('button.botao.perigo', { onclick: async () => { if (!confirm(`Apagar "${p.nome}" de vez?\n\nIsso não tem volta: o projeto e todas as versões dele somem.`)) return; await api(`/versoes/lixeira/${p.id}`, { metodo: 'DELETE' }); aviso('Apagado de vez.'); pintar(); } }, 'Apagar de vez')));
    })) : h('div.vazio', h('b', 'Lixeira vazia'), h('p', 'Projetos apagados ficam aqui por 30 dias, com todas as versões.')));
  }
  tela.replaceChildren(h('div.pagina', h('div.cab-pagina', h('div', h('h1', 'Lixeira'), h('p', 'Projetos apagados nos últimos 30 dias. Depois disso somem sozinhos.')), h('span.esp'), h('a.botao', { href: '#/biblioteca' }, '← Biblioteca')), grade));
  await pintar();
}
