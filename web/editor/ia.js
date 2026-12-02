// Edição por IA e ferramentas de um clique: cortar trechos (fechando o buraco), tirar silêncios,
// legendar, corrigir cor, variar transições e movimentos. A IA devolve uma lista de operações e é
// este arquivo que as aplica: o modelo nunca mexe direto no projeto.
import { api, novoId, tarefa, processo } from '../api.js';
import { TRANSICOES } from './compositor.js';
import { MODELOS_LEGENDA, aplicarModeloLegenda } from './modelos.js';
import { aplicarMovimento } from './props.js';
import { novoClip } from './editor.js';
import { ALTURA_LEGENDA } from '../montar.js';

const limpa = (c) => JSON.parse(JSON.stringify(c, (k, v) => (k.startsWith('_') ? undefined : v)));
const vel = (c) => c.velocidade || 1;

// Looks prontos de cor (valores dos filtros do clipe).
export const LOOKS = {
  limpar: { nome: 'Sem correção', filtros: null },
  vivido: { nome: 'Vívido', filtros: { brilho: 1.04, contraste: 1.14, saturacao: 1.3 } },
  cinema: { nome: 'Cinema', filtros: { brilho: 0.96, contraste: 1.2, saturacao: 0.88, sepia: 0.12 } },
  quente: { nome: 'Quente', filtros: { brilho: 1.03, contraste: 1.06, saturacao: 1.12, sepia: 0.22 } },
  frio: { nome: 'Frio', filtros: { brilho: 1.0, contraste: 1.08, saturacao: 0.95, matiz: 348 } },
  sombrio: { nome: 'Sombrio', filtros: { brilho: 0.86, contraste: 1.28, saturacao: 0.75 } },
  pb: { nome: 'Preto e branco', filtros: { brilho: 1.02, contraste: 1.22, saturacao: 0 } },
  retro: { nome: 'Retrô', filtros: { brilho: 1.05, contraste: 0.94, saturacao: 0.8, sepia: 0.4 } },
};

/** Tira o trecho [a, b] da linha do tempo inteira e puxa o resto para trás (corte com fechamento). */
export function recortar(projeto, a, b) {
  a = Math.max(0, a); const d = b - a;
  if (!(d > 0.02)) return 0;
  for (const tr of projeto.trilhas) {
    const novos = [];
    for (const c of tr.clipes) {
      const s = c.inicio, e = c.inicio + c.duracao;
      if (e <= a + 1e-6) { novos.push(c); continue; }                 // antes do corte
      if (s >= b - 1e-6) { c.inicio = s - d; novos.push(c); continue; } // depois: só anda para trás
      if (s >= a && e <= b) continue;                                  // inteiro dentro: some
      if (c.tipo === 'legenda') {
        // Legenda: tira as palavras do trecho e adianta as que vêm depois.
        const la = a - s, lb = b - s;
        if (s < a) { // o corte cai no meio (ou no fim) da legenda
          c.legenda.palavras = c.legenda.palavras.filter((w) => !(w.s >= la - 0.02 && w.s < lb - 0.02))
            .map((w) => (w.s >= lb - 0.02 ? { ...w, s: w.s - d, e: w.e - d } : w));
          c.duracao = Math.max(0.1, c.duracao - (Math.min(e, b) - a));
        } else {     // o corte come o começo da legenda
          const cabeca = b - s;
          c.legenda.palavras = c.legenda.palavras.filter((w) => w.s >= cabeca - 0.02).map((w) => ({ ...w, s: w.s - cabeca, e: w.e - cabeca }));
          c.inicio = a; c.duracao = Math.max(0.1, e - b);
        }
        delete c._g; novos.push(c); continue;
      }
      const temFonte = 'corte' in c;
      if (s < a && e > b) {                                            // corte no meio: vira dois pedaços
        const dir = limpa(c); dir.id = novoId(); dir.inicio = a; dir.duracao = e - b;
        if (temFonte) dir.corte = (c.corte || 0) + (b - s) * vel(c);
        delete dir.kf; dir.entrada = { tipo: 'nenhuma', dur: 0.2 }; dir.fadeIn = 0;
        c.duracao = a - s; c.saida = { tipo: 'nenhuma', dur: 0.2 }; c.fadeOut = 0;
        for (const l of Object.values(c.kf || {})) for (const k of l) k.t = Math.min(k.t, c.duracao);
        novos.push(c, dir);
      } else if (s < a) {                                              // corta o fim
        c.duracao = a - s; c.fadeOut = 0;
        for (const l of Object.values(c.kf || {})) for (const k of l) k.t = Math.min(k.t, c.duracao);
        novos.push(c);
      } else {                                                         // corta o começo
        const cabeca = b - s;
        if (temFonte) c.corte = (c.corte || 0) + cabeca * vel(c);
        c.inicio = a; c.duracao = e - b; c.fadeIn = 0;
        for (const l of Object.values(c.kf || {})) for (const k of l) k.t = Math.max(0, k.t - cabeca);
        novos.push(c);
      }
    }
    tr.clipes = novos;
  }
  return d;
}

const clipesVisuais = (p) => p.trilhas.filter((t) => t.tipo === 'video').flatMap((t) => t.clipes).filter((c) => c.tipo === 'video' || c.tipo === 'imagem').sort((x, y) => x.inicio - y.inicio);
const legendas = (p) => p.trilhas.flatMap((t) => t.clipes).filter((c) => c.tipo === 'legenda');
const trilhaPorNome = (p, re) => p.trilhas.find((t) => t.tipo === 'audio' && re.test(t.nome));

/** O clipe com fala mais longo do projeto (em geral, a narração). */
export function clipeDeFala(projeto) {
  const cands = [];
  for (const tr of projeto.trilhas) for (const c of tr.clipes) {
    const m = projeto.midia.find((x) => x.id === c.midia);
    if (m && (c.tipo === 'audio' || (c.tipo === 'video' && m.temAudio)) && !/m[uú]sica/i.test(tr.nome)) cands.push({ c, m });
  }
  return cands.sort((x, y) => y.c.duracao - x.c.duracao)[0] || null;
}

/** Tira os silêncios da fala principal. Devolve quantos trechos saíram e quantos segundos. */
export async function tirarSilencios(ed, { minimo = 0.55, margem = 0.12 } = {}) {
  const alvo = clipeDeFala(ed.projeto);
  if (!alvo) throw new Error('Não achei um clipe com fala neste projeto.');
  const r = await api('/analisar/silencio', { metodo: 'POST', corpo: { projeto: ed.projeto.id, midia: alvo.m.id, minimo } });
  const { c } = alvo;
  // Tempos da mídia → tempos da linha do tempo, só o que cai dentro do clipe, com uma margem de respiro.
  const trechos = r.silencios.map((s) => ({ a: c.inicio + (s.de - (c.corte || 0)) / vel(c) + margem, b: c.inicio + (s.ate - (c.corte || 0)) / vel(c) - margem }))
    .filter((t) => t.b - t.a > 0.15 && t.a >= c.inicio - 0.01 && t.b <= c.inicio + c.duracao + 0.01);
  if (!trechos.length) return { trechos: 0, segundos: 0 };
  let total = 0;
  ed.mudar((p) => { for (const t of trechos.sort((x, y) => y.a - x.a)) total += recortar(p, t.a, t.b); });
  return { trechos: trechos.length, segundos: total };
}

/** Legenda palavra por palavra a partir da fala principal (Whisper local). */
export async function legendarFala(ed, modelo = 'classico') {
  const alvo = clipeDeFala(ed.projeto);
  if (!alvo) throw new Error('Não achei um clipe com fala neste projeto.');
  const { c, m } = alvo;
  const r = await tarefa('/gerar/legenda', { projeto: ed.projeto.id, midia: m.id });
  const palavras = r.palavras.map((w) => ({ w: w.w, s: (w.s - (c.corte || 0)) / vel(c), e: (w.e - (c.corte || 0)) / vel(c) })).filter((w) => w.e > 0 && w.s < c.duracao);
  if (!palavras.length) throw new Error('Não achei fala nesse áudio.');
  const clip = novoClip('legenda', { inicio: c.inicio, duracao: c.duracao, y: Math.round(ed.projeto.altura * ALTURA_LEGENDA), legenda: { palavras, porVez: 2, corDestaque: '#ffd60a', destaques: [] } });
  aplicarModeloLegenda(clip, modelo, ed.projeto.largura);
  ed.adicionarClip(clip);
  return palavras.length;
}

export function aplicarLook(ed, look, alvos) {
  const def = LOOKS[look]; if (!def) return 0;
  const lista = alvos || clipesVisuais(ed.projeto);
  ed.mudar(() => { for (const c of lista) { if (def.filtros) c.filtros = { ...def.filtros }; else delete c.filtros; } });
  return lista.length;
}

/** Resumo curto do projeto para o modelo de texto decidir as operações. */
export function resumoDoProjeto(ed) {
  const p = ed.projeto;
  const linhas = [`Vídeo ${p.largura}x${p.altura}, ${ed.fim().toFixed(1)} s.`];
  p.trilhas.forEach((tr) => {
    if (!tr.clipes.length) return;
    linhas.push(`Trilha "${tr.nome}" (${tr.tipo}): ` + tr.clipes.slice().sort((a, b) => a.inicio - b.inicio).slice(0, 40)
      .map((c) => `${c.tipo} ${c.inicio.toFixed(1)}–${(c.inicio + c.duracao).toFixed(1)}${c.tipo === 'texto' ? ` "${(c.texto?.conteudo || '').slice(0, 30)}"` : ''}`).join('; '));
  });
  const leg = legendas(p)[0];
  if (leg) {
    // A fala com o tempo de cada frase, para a IA poder cortar por conteúdo.
    const ws = leg.legenda.palavras; const frases = []; let atual = null;
    for (const w of ws) { if (!atual) atual = { s: leg.inicio + w.s, t: [] }; atual.t.push(w.w); if (/[.!?…]$/.test(w.w) || atual.t.length >= 14) { frases.push({ ...atual, e: leg.inicio + w.e }); atual = null; } }
    if (atual) frases.push({ ...atual, e: leg.inicio + ws.at(-1).e });
    linhas.push('Fala (com tempos em segundos):', ...frases.slice(0, 60).map((f) => `[${f.s.toFixed(1)}–${f.e.toFixed(1)}] ${f.t.join(' ')}`));
  } else linhas.push('O projeto ainda não tem legenda.');
  return linhas.join('\n');
}

/** Aplica as operações devolvidas pela IA. Devolve um texto por operação dizendo o que foi feito. */
export async function aplicarOperacoes(ed, operacoes) {
  const feito = [];
  const W = ed.projeto.largura, H = ed.projeto.altura;
  const variaveis = TRANSICOES.filter((t) => !['nenhuma', 'pisca', 'vira', 'persiana'].includes(t[0])).map((t) => t[0]);
  const lista = operacoes || [];
  const proc = lista.length > 1 ? processo('Aplicando a edição') : null;
  for (const [n, op] of lista.entries()) {
    proc?.progresso(n / lista.length, `Passo ${n + 1} de ${lista.length}: ${String(op.tipo).replace(/_/g, ' ')}`);
    try {
      switch (op.tipo) {
        case 'cortar': {
          const cortes = (op.trechos || [{ de: op.de, ate: op.ate }]).filter((t) => Number(t.ate) > Number(t.de)).sort((x, y) => y.de - x.de);
          let s = 0; ed.mudar((p) => { for (const t of cortes) s += recortar(p, Number(t.de), Number(t.ate)); });
          feito.push(`Cortei ${cortes.length} trecho(s), ${s.toFixed(1)} s no total.`); break;
        }
        case 'tirar_silencios': { const r = await tirarSilencios(ed, { minimo: Number(op.minimo) || 0.55 }); feito.push(r.trechos ? `Tirei ${r.trechos} silêncio(s), ${r.segundos.toFixed(1)} s.` : 'Não achei silêncios longos.'); break; }
        case 'gerar_legenda': { if (legendas(ed.projeto).length) { feito.push('O projeto já tem legenda.'); break; } const n = await legendarFala(ed, op.modelo || 'classico'); feito.push(`Legenda criada com ${n} palavras.`); break; }
        case 'legenda_modelo': {
          const m = MODELOS_LEGENDA.find((x) => x.id === op.modelo); const l = legendas(ed.projeto);
          if (!m || !l.length) { feito.push('Sem legenda (ou modelo desconhecido) para trocar o estilo.'); break; }
          ed.mudar(() => { for (const c of l) { aplicarModeloLegenda(c, m.id, W); if (op.posicao) c.y = op.posicao === 'meio' ? 0 : op.posicao === 'topo' ? -Math.round(H * 0.3) : Math.round(H * ALTURA_LEGENDA); } });
          feito.push(`Legenda no modelo "${m.nome}".`); break;
        }
        case 'legenda_destaques': { const l = legendas(ed.projeto); ed.mudar(() => { for (const c of l) c.legenda.destaques = [...new Set([...(c.legenda.destaques || []), ...(op.palavras || [])])]; }); feito.push(`${(op.palavras || []).length} palavra(s) em destaque.`); break; }
        case 'cor': {
          if (op.look && LOOKS[op.look]) { feito.push(`Cor: look "${LOOKS[op.look].nome}" em ${aplicarLook(ed, op.look)} clipe(s).`); break; }
          const f = {}; for (const k of ['brilho', 'contraste', 'saturacao', 'matiz', 'sepia', 'desfoque']) if (op[k] != null && isFinite(op[k])) f[k] = Number(op[k]);
          const l = clipesVisuais(ed.projeto); ed.mudar(() => { for (const c of l) c.filtros = { ...(c.filtros || {}), ...f }; });
          feito.push(`Cor ajustada em ${l.length} clipe(s).`); break;
        }
        case 'transicoes': {
          const l = clipesVisuais(ed.projeto); const dur = Math.min(1.2, Math.max(0.08, Number(op.duracao) || 0.3));
          const fixo = TRANSICOES.find((t) => t[0] === op.transicao)?.[0];
          ed.mudar(() => l.forEach((c, i) => { if (i === 0) return; c.entrada = { tipo: fixo || variaveis[(i * 7 + 3) % variaveis.length], dur }; }));
          feito.push(fixo ? `Transição "${fixo}" entre as cenas.` : 'Transições variadas entre as cenas.'); break;
        }
        case 'movimento': {
          const l = clipesVisuais(ed.projeto).filter((c) => c.tipo === 'imagem'); const tipos = ['aprox', 'esqdir', 'afasta', 'diresq', 'sobe', 'desce', 'soco'];
          ed.mudar(() => l.forEach((c, i) => aplicarMovimento(c, tipos.includes(op.movimento) ? op.movimento : tipos[i % tipos.length], W)));
          feito.push(`Movimento de câmera em ${l.length} imagem(ns).`); break;
        }
        case 'texto': {
          const y = op.posicao === 'baixo' ? Math.round(H * 0.3) : op.posicao === 'meio' ? 0 : -Math.round(H * 0.3);
          ed.adicionarClip(novoClip('texto', { inicio: Math.max(0, Number(op.inicio) || 0), duracao: Math.max(0.5, Number(op.duracao) || 3), y, entrada: { tipo: 'pulo', dur: 0.3 },
            texto: { conteudo: String(op.conteudo || '').slice(0, 120), fonte: 'Anton', tamanho: Math.round(W * 0.1), cor: '#ffffff', contorno: Math.round(W * 0.008), corContorno: '#000000', fundo: op.faixa ? '#ffd60a' : '', caixaAlta: true, sombra: 0, alinhamento: 'centro' } }));
          feito.push(`Texto "${String(op.conteudo || '').slice(0, 30)}" adicionado.`); break;
        }
        case 'volume': {
          const tr = op.trilha === 'musica' ? trilhaPorNome(ed.projeto, /m[uú]sica/i) : op.trilha === 'narracao' ? trilhaPorNome(ed.projeto, /narra|voz|fala/i) : null;
          const l = tr ? tr.clipes : ed.projeto.trilhas.flatMap((t) => t.clipes).filter((c) => c.tipo === 'video');
          ed.mudar(() => { for (const c of l) c.volume = Math.min(1, Math.max(0, Number(op.valor))); });
          feito.push(`Volume de ${op.trilha || 'vídeo'} em ${Math.round(Number(op.valor) * 100)}%.`); break;
        }
        case 'velocidade': {
          const k = Math.min(2, Math.max(0.5, Number(op.fator) || 1));
          ed.mudar((p) => { for (const tr of p.trilhas) for (const c of tr.clipes) { c.inicio /= k; c.duracao /= k; if ('velocidade' in c) c.velocidade = vel(c) * k; if (c.legenda) c.legenda.palavras = c.legenda.palavras.map((w) => ({ ...w, s: w.s / k, e: w.e / k })); for (const l of Object.values(c.kf || {})) for (const q of l) q.t /= k; delete c._g; } });
          feito.push(`Velocidade geral ${k}x.`); break;
        }
        default: feito.push(`Não sei fazer "${op.tipo}".`);
      }
    } catch (e) { feito.push(`✗ ${op.tipo}: ${e.message}`); }
  }
  proc?.ok(`${lista.length} passo(s) aplicados.`);
  return feito;
}

/** Pede à IA as operações para um pedido em linguagem comum e aplica. */
export async function editarComIA(ed, { pedido, provedor, modelo }, log) {
  const r = await tarefa('/gerar/edicao', { provedor, modelo, pedido, resumo: resumoDoProjeto(ed), looks: Object.keys(LOOKS), modelosLegenda: MODELOS_LEGENDA.map((m) => m.id), transicoes: TRANSICOES.map((t) => t[0]) }, log);
  const feito = await aplicarOperacoes(ed, r.operacoes);
  return { explicacao: r.explicacao || '', feito, operacoes: r.operacoes || [] };
}
