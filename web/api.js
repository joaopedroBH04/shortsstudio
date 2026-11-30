// Conversa com o servidor local e pequenos ajudantes de tela.

export async function api(caminho, { metodo = 'GET', corpo, bruto } = {}) {
  const r = await fetch('/api' + caminho, {
    method: metodo,
    headers: bruto ? {} : (corpo !== undefined ? { 'content-type': 'application/json' } : {}),
    body: bruto ?? (corpo !== undefined ? JSON.stringify(corpo) : undefined),
  });
  let j = null;
  try { j = await r.json(); } catch { /* resposta sem JSON */ }
  if (!r.ok) throw new Error(j?.erro || `Erro ${r.status}`);
  return j;
}

// ---------------------------------------------------------------- painel de processos
// Tudo o que demora aparece num cartão fixo no canto, com barra, etapa atual e tempo decorrido.
// Barra cheia de verdade quando há contagem (3 de 7, 60%); barra "andando" quando não dá para saber.
const ROTULOS = {
  '/gerar/roteiro': 'Escrevendo o roteiro', '/gerar/voz': 'Gerando a narração', '/gerar/fala': 'Gerando a fala', '/gerar/cenas': 'Planejando as cenas',
  '/gerar/buscas': 'Escolhendo os vídeos de acervo', '/gerar/imagem': 'Gerando imagem', '/gerar/video': 'Gerando clipe de vídeo', '/gerar/acervo': 'Baixando do acervo',
  '/gerar/agente': 'Animando as cenas por código', '/gerar/legenda': 'Ouvindo a fala (legenda)', '/gerar/edicao': 'Planejando a edição', '/gerar/publicacao': 'Escrevendo título e descrição',
  '/gerar/narracao-pronta': 'Medindo o seu áudio', '/requisitos/consertar': 'Preparando o que falta',
};
const fmtSeg = (s) => (s < 60 ? `${Math.floor(s)} s` : `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, '0')} s`);

/** Abre um cartão de processo. Devolve { progresso(f, texto), etapa(i, texto), texto(t), ok(msg), erro(msg), fechar() }. */
export function processo(titulo, { etapas = null, aoCancelar = null } = {}) {
  let painel = document.getElementById('processos');
  if (!painel) { painel = h('div#processos', { 'aria-live': 'polite' }); document.body.append(painel); }
  const t0 = performance.now();
  const barra = h('div.barra', h('i'));
  const linha = h('small.proc-texto', 'Começando…');
  const tempo = h('small.proc-tempo', '0 s');
  const pct = h('b.proc-pct', '');
  const passos = etapas ? h('ol.proc-etapas', etapas.map((e) => h('li', e))) : null;
  const bCancelar = aoCancelar ? h('button.mini', { title: 'Cancelar', onclick: () => { aoCancelar(); linha.textContent = 'Cancelando…'; } }, '×') : null;
  const usoEl = h('small.proc-uso', { hidden: true });
  const el = h('div.proc.indeterminado', h('div.proc-topo', h('b', titulo), pct, tempo, bCancelar), passos, barra, linha, usoEl);
  painel.append(el);
  const relogio = setInterval(() => { tempo.textContent = fmtSeg((performance.now() - t0) / 1000); }, 500);
  let fechado = false;
  const api_ = {
    progresso(fracao, texto) {
      if (fechado) return;
      if (fracao == null || !isFinite(fracao)) { el.classList.add('indeterminado'); pct.textContent = ''; }
      else { const v = Math.max(0, Math.min(1, fracao)); el.classList.remove('indeterminado'); barra.firstChild.style.width = (v * 100).toFixed(1) + '%'; pct.textContent = Math.round(v * 100) + '%'; }
      if (texto) linha.textContent = texto;
    },
    etapa(i, texto) {
      if (fechado || !passos) return;
      [...passos.children].forEach((li, n) => { li.classList.toggle('feita', n < i); li.classList.toggle('atual', n === i); });
      api_.progresso(i / etapas.length, texto || etapas[i]);
    },
    texto(t) { if (!fechado && t) linha.textContent = String(t).slice(0, 140); },
    /** Tokens gastos até agora (animações por código: o servidor lê do Claude Code). */
    uso(u) { if (fechado || !u?.total) return; usoEl.hidden = false; usoEl.textContent = `🔤 ${fmtTokens(u.total)} tokens` + (u.custoUsd ? ` · ≈ US$ ${u.custoUsd.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ''); },
    fechar(depois = 0) { if (fechado) return; fechado = true; clearInterval(relogio); setTimeout(() => el.remove(), depois); },
    ok(msg) { el.classList.remove('indeterminado'); el.classList.add('ok'); barra.firstChild.style.width = '100%'; pct.textContent = '✓'; linha.textContent = msg || 'Pronto.'; if (passos) [...passos.children].forEach((li) => { li.classList.add('feita'); li.classList.remove('atual'); }); api_.fechar(2600); },
    erro(msg) { el.classList.remove('indeterminado'); el.classList.add('falhou'); pct.textContent = '!'; linha.textContent = msg || 'Falhou.'; api_.fechar(7000); },
  };
  return api_;
}

// Tira uma fração de textos como "Imagem 3/7" ou "Fala 2 de 9".
function fracaoDoTexto(l) {
  const m = /(\d+)\s*(?:\/|de)\s*(\d+)/.exec(String(l));
  if (!m) return null;
  const a = Number(m[1]), b = Number(m[2]);
  return b > 0 && a <= b ? (a - 1) / b : null;
}

// Acompanha uma tarefa do servidor até terminar. aoLog recebe cada linha nova; proc (opcional) é o cartão a atualizar.
export async function acompanhar(tarefaId, aoLog, sinal, proc) {
  let desde = 0, falhas = 0;
  for (;;) {
    if (sinal?.cancelado) { await api(`/tarefas/${tarefaId}/cancelar`, { metodo: 'POST' }); throw new Error('Cancelada'); }
    // O programa pode reiniciar no meio (atualização, queda): tenta de novo por até 1 minuto antes de desistir.
    let t;
    try { t = await api(`/tarefas/${tarefaId}?desde=${desde}`); falhas = 0; }
    catch (e) {
      const semRede = e instanceof TypeError || /Failed to fetch|NetworkError|não encontrada/i.test(e.message);
      if (!semRede || ++falhas > 40) throw new Error(/não encontrada/i.test(e.message) ? 'O programa reiniciou e esta tarefa se perdeu. Rode de novo (animações por código podem ser retomadas).' : (semRede ? 'Perdi o contato com o programa (ele foi fechado?). Abra o ShortsStudio de novo.' : e.message));
      proc?.texto('Sem contato com o programa, tentando de novo…');
      await new Promise((r) => setTimeout(r, 1500));
      continue;
    }
    for (const l of t.log) aoLog?.(l);
    if (proc && t.uso) proc.uso?.(t.uso);
    if (proc) {
      const ultima = t.log.at(-1);
      if (t.progresso != null) proc.progresso(t.progresso, t.etapa || ultima);
      else if (ultima) { const f = fracaoDoTexto(ultima); if (f != null) proc.progresso(f, ultima); else proc.texto(ultima); }
    }
    desde = t.total;
    if (t.estado === 'pronto') return t.resultado;
    if (t.estado === 'erro') throw new Error(t.erro || 'A tarefa falhou');
    await new Promise((r) => setTimeout(r, 700));
  }
}

/** Roda uma tarefa do servidor mostrando o cartão de progresso. opcoes: { quieto, titulo }. */
export async function tarefa(caminho, corpo, aoLog, sinal, opcoes = {}) {
  const proc = opcoes.quieto ? null : processo(opcoes.titulo || ROTULOS[caminho] || (caminho.includes('/instalar') ? 'Instalando' : 'Trabalhando'),
    { aoCancelar: sinal ? () => { sinal.cancelado = true; setTimeout(() => { sinal.cancelado = false; }, 2500); } : null });
  try {
    const { tarefa: id } = await api(caminho, { metodo: 'POST', corpo });
    const r = await acompanhar(id, aoLog, sinal, proc);
    proc?.ok();
    return r;
  } catch (e) { proc?.erro(e.message); throw e; }
}

/** Embrulha qualquer promessa demorada num cartão de processo sem contagem. */
export async function comProcesso(titulo, fn) {
  const proc = processo(titulo);
  try { const r = await fn(proc); proc.ok(); return r; } catch (e) { proc.erro(e.message); throw e; }
}

// Cria elemento: h('div.classe#id', { onclick, ... }, filhos...)
export function h(seletor, attrs, ...filhos) {
  const [tagClasse, id] = seletor.split('#');
  const [tag, ...classes] = tagClasse.split('.');
  const el = document.createElement(tag || 'div');
  if (id) el.id = id;
  if (classes.length) el.className = classes.join(' ');
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { filhos.unshift(attrs); attrs = null; }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k in el && k !== 'list') { try { el[k] = v; } catch { el.setAttribute(k, v); } }
    else el.setAttribute(k, v === true ? '' : v);
  }
  const por = (f) => { if (f == null || f === false) return; if (Array.isArray(f)) f.forEach(por); else el.append(f instanceof Node ? f : document.createTextNode(String(f))); };
  filhos.forEach(por);
  return el;
}

export function aviso(texto, tipo = 'ok', ms = 4200) {
  const el = h(`div.aviso.${tipo}`, texto);
  document.getElementById('avisos').append(el);
  setTimeout(() => el.remove(), ms);
}

export const fmtTempo = (s) => {
  s = Math.max(0, s || 0);
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, '0')}`;
};
/** 950 → "950", 123456 → "123 mil", 1234567 → "1,2 mi". */
export function fmtTokens(n) {
  n = Math.max(0, Math.round(Number(n) || 0));
  if (n < 1000) return String(n);
  if (n < 1e6) return `${Math.round(n / 1000)} mil`;
  return `${(n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: n < 1e7 ? 1 : 0 })} mi`;
}
export const novoId = () => Math.random().toString(36).slice(2, 10);

export function enviarArquivo(projetoId, arquivo, aoProgresso) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', `/api/projetos/${projetoId}/midia?nome=${encodeURIComponent(arquivo.name)}`);
    x.upload.onprogress = (e) => aoProgresso?.(e.loaded / Math.max(1, e.total));
    x.onload = () => { try { const j = JSON.parse(x.responseText); x.status < 300 ? resolve(j) : reject(new Error(j.erro || 'Falha no envio')); } catch { reject(new Error('Falha no envio')); } };
    x.onerror = () => reject(new Error('Falha no envio'));
    x.send(arquivo);
  });
}

/** Roteiro colado -> uma frase por linha. Linhas longas (parágrafos) são quebradas no fim de cada frase. */
export function separarFrases(texto) {
  return String(texto || '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean)
    .flatMap((l) => (l.split(/\s+/).length > 18 ? l.split(/(?<=[.!?…])\s+(?=["“'(\p{Lu}0-9])/u).map((x) => x.trim()).filter(Boolean) : [l]))
    .join('\n');
}

/** Abre o seletor de arquivo e devolve o texto de um .txt/.md (ou null se cancelar). */
export function lerArquivoTexto() {
  return new Promise((resolve) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.txt,.md,.srt,text/plain';
    inp.onchange = async () => { const f = inp.files?.[0]; if (!f) return resolve(null); if (f.size > 2e6) { aviso('Arquivo grande demais para um roteiro.', 'erro'); return resolve(null); } resolve(await f.text()); };
    inp.click();
  });
}
