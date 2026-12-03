// Montagem automática: transforma narração + visuais em uma linha do tempo pronta para editar.
import { novoId } from './api.js';
import { aplicarMovimento } from './editor/props.js';
import { aplicarModeloLegenda } from './editor/modelos.js';

const MOVS = ['aprox', 'esqdir', 'afasta', 'diresq', 'sobe', 'aprox', 'desce', 'soco'];
const ENTRADAS = ['nenhuma', 'nenhuma', 'chicote', 'nenhuma', 'fade', 'nenhuma', 'giro', 'zoom'];

const trilha = (tipo, nome) => ({ id: novoId(), tipo, nome, clipes: [] });

/**
 * opcoes.visuais: lista por frase de ids de mídia (ou null), OU opcoes.videoInteiro: id de um vídeo com todas as cenas.
 * opcoes.fundo: { cor, cor2 } para o modo sem imagens. opcoes.legenda: { porVez, fonte, tamanho, posicao: 'baixo'|'meio' }.
 * opcoes.musica: id de mídia de áudio (opcional).
 */
// Legenda "baixo": centro a ~65% da altura. Mais abaixo, o @, a descrição do post e a barra de som
// do TikTok/Shorts/Reels cobrem o texto (cerca dos 20% de baixo da tela).
export const ALTURA_LEGENDA = 0.15;

export function montar(projeto, opcoes = {}) {
  const nar = projeto.narracao;
  const midiaNar = nar && projeto.midia.find((m) => m.id === nar.midia);
  if (!nar || !midiaNar) throw new Error('Gere a narração primeiro.');
  const total = midiaNar.duracao;
  const W = projeto.largura, H = projeto.altura;
  const leg = { porVez: 2, fonte: 'Luckiest Guy', tamanho: Math.round(W * 0.096), posicao: 'baixo', ...(opcoes.legenda || {}) };

  const tLeg = trilha('legenda', 'Legenda'), tTxt = trilha('texto', 'Texto'), tVid = trilha('video', 'Cenas'), tFundo = trilha('video', 'Fundo');
  const tNar = trilha('audio', 'Narração'), tMus = trilha('audio', 'Música');

  // Narração
  tNar.clipes.push({ id: novoId(), tipo: 'audio', midia: midiaNar.id, nome: 'Narração', inicio: 0, duracao: total, corte: 0, velocidade: 1, volume: 1, fadeIn: 0, fadeOut: 0 });

  // Legenda palavra por palavra. As falas do Sistema ganham cor própria.
  const palavras = nar.palavras.map((w) => ({ w: w.w, s: w.s, e: w.e }));
  for (const f of nar.frases) if (f.sistema) for (let i = f.de; i <= f.ate && i < palavras.length; i++) palavras[i].cor = '#5ee6ff';
  tLeg.clipes.push({
    id: novoId(), tipo: 'legenda', inicio: 0, duracao: total, x: 0, y: leg.posicao === 'meio' ? 0 : Math.round(H * ALTURA_LEGENDA), escala: 1, rot: 0, opacidade: 1,
    texto: { fonte: leg.fonte, tamanho: leg.tamanho, cor: '#ffffff', contorno: Math.round(leg.tamanho * 0.1), corContorno: '#000000', caixaAlta: true, sombra: 0 },
    legenda: { palavras, porVez: leg.porVez, corDestaque: '#ffd60a', destaques: (opcoes.destaques || []).filter(Boolean) },
  });

  if (leg.modelo) { const porVez = leg.porVez; aplicarModeloLegenda(tLeg.clipes[0], leg.modelo, W); if (opcoes.legenda?.porVez) tLeg.clipes[0].legenda.porVez = porVez; }

  // Visuais
  if (opcoes.videoInteiro) {
    const m = projeto.midia.find((x) => x.id === opcoes.videoInteiro);
    tVid.clipes.push({ id: novoId(), tipo: 'video', midia: m.id, nome: m.nome, inicio: 0, duracao: Math.min(total, m.duracao || total), corte: 0, velocidade: 1, volume: 0, fadeIn: 0, fadeOut: 0, x: 0, y: 0, escala: 1, rot: 0, opacidade: 1, ajuste: 'cobrir' });
  } else if (opcoes.visuais?.some(Boolean)) {
    // Cena que falhou repete a anterior; se a primeira falhar, o gancho usa a primeira que deu certo (nunca abre só com o fundo).
    let ultimo = opcoes.visuais.find(Boolean);
    nar.frases.forEach((f, i) => {
      const id = opcoes.visuais[i] ?? ultimo; if (!id) return; ultimo = id;
      const m = projeto.midia.find((x) => x.id === id); if (!m) return;
      const dur = Math.max(0.3, f.fim - f.inicio);
      const clip = { id: novoId(), tipo: m.tipo === 'imagem' ? 'imagem' : 'video', midia: m.id, nome: m.nome, inicio: f.inicio, duracao: dur, x: 0, y: 0, escala: 1, rot: 0, opacidade: 1, ajuste: 'cobrir', entrada: { tipo: i === 0 ? 'nenhuma' : ENTRADAS[i % ENTRADAS.length], dur: 0.22 } };
      if (clip.tipo === 'video') {
        // Vídeo de acervo mais curto que a frase: desacelera um pouco para cobrir; mais longo: usa o começo.
        const fonte = Math.max(0.5, m.duracao || dur);
        Object.assign(clip, { corte: 0, velocidade: fonte >= dur ? 1 : Math.max(0.5, fonte / dur), volume: 0, fadeIn: 0, fadeOut: 0 });
        if (fonte / clip.velocidade < dur) clip.duracao = fonte / clip.velocidade; // não dá para cobrir: a cena seguinte entra antes
        aplicarMovimento(clip, i % 2 ? 'afasta' : 'aprox', W);
      } else aplicarMovimento(clip, MOVS[i % MOVS.length], W);
      tVid.clipes.push(clip);
    });
    // fecha buracos: estica cada cena até a próxima começar
    tVid.clipes.forEach((c, i) => { const prox = tVid.clipes[i + 1]; const fim = prox ? prox.inicio : total; if (c.tipo === 'imagem' && fim > c.inicio + c.duracao) { c.duracao = fim - c.inicio; for (const l of Object.values(c.kf || {})) l.at(-1).t = c.duracao; } });
  }
  // Fundo: sempre existe, para nunca aparecer preto atrás de uma cena que falta.
  const f = opcoes.fundo || { cor: '#101426', cor2: '#3a1c5c' };
  tFundo.clipes.push({ id: novoId(), tipo: 'cor', inicio: 0, duracao: total, cor: f.cor, cor2: f.cor2, x: 0, y: 0, escala: 1, rot: 0, opacidade: 1 });

  if (opcoes.musica) {
    const m = projeto.midia.find((x) => x.id === opcoes.musica);
    if (m) tMus.clipes.push({ id: novoId(), tipo: 'audio', midia: m.id, nome: m.nome, inicio: 0, duracao: Math.min(total, m.duracao || total), corte: 0, velocidade: 1, volume: 0.16, fadeIn: 0.6, fadeOut: 1.5 });
  }
  if (opcoes.semLegenda) tLeg.oculto = true;
  projeto.trilhas = [tLeg, tTxt, tVid, tFundo, tNar, tMus];
  return projeto;
}
