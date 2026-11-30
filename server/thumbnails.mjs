// Thumbnails: catálogo próprio de formatos de capa (linguagem visual genérica), montagem de prompts para
// ChatGPT, Gemini, Midjourney e afins, "Melhorar com IA" e "Gerar aqui" com o gerador de imagem conectado.
// Catálogo escrito para o ShortsStudio: nomes, textos e esquemas são nossos (nada copiado de bibliotecas pagas).
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerJson, RESPONDIDO } from './util.mjs';
import * as projetos from './projetos.mjs';
import * as canais from './canais.mjs';
import { criarTarefa, provedores, cfgDe } from './gerar.mjs';

// ---------------------------------------------------------------- vocabulário dos filtros
export const GATILHOS = [
  { id: 'curiosidade', nome: 'Curiosidade', dica: 'Mostra só parte da história: o olho quer saber o resto.' },
  { id: 'emocao', nome: 'Emoção', dica: 'Um sentimento forte e fácil de ler à distância.' },
  { id: 'contraste', nome: 'Contraste', dica: 'Duas coisas opostas lado a lado; a diferença é a mensagem.' },
  { id: 'tensao', nome: 'Tensão', dica: 'Algo está prestes a acontecer, e não parece bom.' },
  { id: 'surpresa', nome: 'Surpresa', dica: 'Uma coisa que não deveria existir ou não deveria estar ali.' },
  { id: 'promessa', nome: 'Promessa', dica: 'Mostra o resultado ou a lista que o vídeo entrega.' },
];
export const ELEMENTOS = ['rosto', 'personagem', 'texto', 'objeto', 'seta', 'número', 'círculo', 'painéis', 'X / erro', 'borrão', 'cenário'];
export const NICHOS = ['histórias', 'histórias reais', 'fatos curiosos', 'curiosidades', 'infantil', 'terror', 'resumos'];

// ---------------------------------------------------------------- desenho dos esquemas (SVG 160×90)
const COR = { fundo: '#ECEAE4', painel: '#D7D4CC', escuro: '#3A3935', medio: '#8C8A84', claro: '#FFFFFF', verm: '#E0483D', amar: '#F2C14E', verde: '#3E8E5E', azul: '#4D7CC2' };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const R = (x, y, w, h, f = COR.painel, rx = 3, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" ${extra}/>`;
const T = (x, y, t, { s = 7, f = COR.escuro, p = 700, a = 'middle', c = '' } = {}) =>
  `<text x="${x}" y="${y}" font-size="${s}" font-weight="${p}" fill="${f}" text-anchor="${a}" font-family="Inter,Segoe UI,sans-serif"${c ? ` stroke="${c}" stroke-width="2.2" paint-order="stroke"` : ''}>${esc(t)}</text>`;
const C = (cx, cy, r, f = COR.painel, extra = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${f}" ${extra}/>`;
const anel = (cx, cy, r, cor = COR.verm, w = 2.4) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${cor}" stroke-width="${w}"/>`;
const L = (x1, y1, x2, y2, cor = COR.escuro, w = 1.5, extra = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${cor}" stroke-width="${w}" stroke-linecap="round" ${extra}/>`;
// Rótulo pequeno em "etiqueta" branca, para explicar a parte do esquema.
const rot = (x, y, t) => { const w = t.length * 3.6 + 6; return `${R(x - w / 2, y - 5.5, w, 8, 'rgba(255,255,255,.92)', 2)}${T(x, y + 0.6, t, { s: 5.6, p: 600, f: COR.escuro })}`; };
function seta(x1, y1, x2, y2, cor = COR.verm, w = 3.2) {
  const ang = Math.atan2(y2 - y1, x2 - x1), k = 7;
  const p1 = [x2 - k * Math.cos(ang - 0.5), y2 - k * Math.sin(ang - 0.5)], p2 = [x2 - k * Math.cos(ang + 0.5), y2 - k * Math.sin(ang + 0.5)];
  const bx = x2 - k * 0.8 * Math.cos(ang), by = y2 - k * 0.8 * Math.sin(ang);
  return `${L(x1, y1, bx, by, cor, w)}<polygon points="${x2},${y2} ${p1.join(',')} ${p2.join(',')}" fill="${cor}"/>`;
}
const xis = (cx, cy, s = 7, cor = COR.verm) => `${L(cx - s, cy - s, cx + s, cy + s, cor, 3)}${L(cx + s, cy - s, cx - s, cy + s, cor, 3)}`;
const certo = (cx, cy, s = 7, cor = COR.verde) => `<polyline points="${cx - s},${cy} ${cx - s / 3},${cy + s * 0.7} ${cx + s},${cy - s * 0.7}" fill="none" stroke="${cor}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
// Rosto esquemático com expressão.
function rosto(cx, cy, r, humor = 'choque', pele = COR.amar) {
  const o = r * 0.33, oy = cy - r * 0.15;
  let olhos = `${C(cx - o, oy, r * 0.1, COR.escuro)}${C(cx + o, oy, r * 0.1, COR.escuro)}`;
  let boca = '';
  if (humor === 'choque') { olhos = `${C(cx - o, oy, r * 0.16, COR.claro, `stroke="${COR.escuro}" stroke-width="1"`)}${C(cx + o, oy, r * 0.16, COR.claro, `stroke="${COR.escuro}" stroke-width="1"`)}${C(cx - o, oy, r * 0.07, COR.escuro)}${C(cx + o, oy, r * 0.07, COR.escuro)}`; boca = `<ellipse cx="${cx}" cy="${cy + r * 0.42}" rx="${r * 0.18}" ry="${r * 0.24}" fill="${COR.escuro}"/>`; }
  else if (humor === 'alegre') boca = `<path d="M${cx - r * 0.38} ${cy + r * 0.25} Q${cx} ${cy + r * 0.75} ${cx + r * 0.38} ${cy + r * 0.25} Z" fill="${COR.escuro}"/>`;
  else if (humor === 'medo') boca = `<path d="M${cx - r * 0.3} ${cy + r * 0.5} q${r * 0.15} -${r * 0.2} ${r * 0.3} 0 t${r * 0.3} 0" fill="none" stroke="${COR.escuro}" stroke-width="1.4"/>`;
  else if (humor === 'triste') boca = `<path d="M${cx - r * 0.3} ${cy + r * 0.55} Q${cx} ${cy + r * 0.25} ${cx + r * 0.3} ${cy + r * 0.55}" fill="none" stroke="${COR.escuro}" stroke-width="1.6"/>`;
  else boca = L(cx - r * 0.28, cy + r * 0.45, cx + r * 0.28, cy + r * 0.45, COR.escuro, 1.6);
  return `${C(cx, cy, r, pele, `stroke="${COR.escuro}" stroke-width="1.2"`)}${olhos}${boca}`;
}
// Pessoa simples (cabeça + tronco); s = altura total.
const pessoa = (x, y, s, cor = COR.escuro) => `${C(x, y + s * 0.16, s * 0.16, cor)}<path d="M${x - s * 0.3} ${y + s} Q${x - s * 0.3} ${y + s * 0.36} ${x} ${y + s * 0.36} Q${x + s * 0.3} ${y + s * 0.36} ${x + s * 0.3} ${y + s} Z" fill="${cor}"/>`;
const caixaTexto = (x, y, t, s = 11, f = COR.claro) => T(x, y, t, { s, f, p: 800, c: COR.escuro });
const svg = (corpo, fundo = COR.fundo) => `<svg viewBox="0 0 160 90" xmlns="http://www.w3.org/2000/svg" role="img">${R(0, 0, 160, 90, fundo, 0)}${corpo}</svg>`;

// ---------------------------------------------------------------- catálogo
// cena: composição em português; cenaEn: a mesma ideia em inglês (para Midjourney e geradores em inglês). {tema} é trocado pelo assunto.
// texto: 'central' (o texto é parte do formato), 'opcional' ou 'nenhum'. exemploTexto: só uma ideia, o usuário escreve o dele.
export const FORMATOS = [
  { id: 'antes-depois', nome: 'Antes e depois', gatilho: 'contraste', elementos: ['painéis', 'objeto', 'texto'], nichos: ['histórias reais', 'resumos', 'fatos curiosos'], texto: 'opcional', exemploTexto: 'ANOS DEPOIS',
    descricao: 'A tela é dividida ao meio e mostra o mesmo sujeito em dois momentos. A diferença entre os lados conta a história sozinha.',
    cena: 'tela dividida ao meio por uma linha vertical; à esquerda {tema} no estado inicial, à direita o mesmo sujeito transformado; mesma posição e enquadramento nos dois lados para a diferença saltar',
    cenaEn: 'split screen divided vertically down the middle; left side shows {tema} in its original state, right side shows the same subject dramatically transformed; identical framing on both sides so the change pops',
    svg: svg(`${R(6, 8, 72, 74)}${R(82, 8, 72, 74, '#C9C5BB')}${L(80, 4, 80, 86, COR.claro, 3)}${C(42, 44, 14, COR.medio)}${C(118, 44, 18, COR.verde)}${rot(42, 74, 'ANTES')}${rot(118, 74, 'DEPOIS')}${seta(66, 22, 94, 22, COR.verm, 2.4)}`) },

  { id: 'duelo', nome: 'Duelo frente a frente', gatilho: 'tensao', elementos: ['painéis', 'personagem', 'texto'], nichos: ['histórias', 'resumos', 'curiosidades'], texto: 'central', exemploTexto: 'VS',
    descricao: 'Dois lados se encaram com um "VS" no meio. Funciona quando o vídeo compara, coloca rivais ou mostra quem vence.',
    cena: 'dois personagens ou forças opostas de {tema}, um de cada lado, virados um para o outro; cores opostas (quente × fria) em cada metade; um "VS" grande e grosso no centro',
    cenaEn: 'two opposing characters or forces from {tema}, one on each side facing each other; opposite color temperatures on each half (warm vs cold); a huge bold "VS" in the center',
    svg: svg(`${R(0, 0, 80, 90, '#F3C9C4', 0)}${R(80, 0, 80, 90, '#C6D5EE', 0)}${pessoa(36, 22, 62, COR.verm)}${pessoa(124, 22, 62, COR.azul)}${caixaTexto(80, 54, 'VS', 20)}${rot(36, 12, 'LADO A')}${rot(124, 12, 'LADO B')}`) },

  { id: 'numero-gigante', nome: 'Número que grita', gatilho: 'surpresa', elementos: ['número', 'objeto'], nichos: ['fatos curiosos', 'curiosidades', 'histórias reais'], texto: 'central', exemploTexto: '9.000 KM',
    descricao: 'Um número enorme ocupa quase metade da tela, ao lado da coisa a que ele se refere. O tamanho do número vende o espanto.',
    cena: 'um número enorme em fonte grossa ocupando quase metade da imagem, ao lado do objeto principal de {tema}; fundo liso de cor forte para o número dominar',
    cenaEn: 'a gigantic bold number filling almost half of the frame, next to the main object of {tema}; flat strong-colored background so the number dominates',
    svg: svg(`${T(52, 62, '1.000', { s: 34, p: 900, f: COR.verm })}${R(110, 22, 40, 46, COR.medio, 6)}${rot(130, 76, 'OBJETO')}${rot(52, 14, 'NÚMERO GIGANTE')}`, '#FFF4D6') },

  { id: 'reacao-limite', nome: 'Reação no limite', gatilho: 'emocao', elementos: ['rosto', 'objeto'], nichos: ['histórias', 'terror', 'infantil'], texto: 'opcional', exemploTexto: 'NÃO PODE SER',
    descricao: 'Um rosto em close, com emoção exagerada, olhando para o assunto. O espectador sente antes de entender.',
    cena: 'close de um personagem fictício com expressão exagerada (espanto, medo ou alegria) num lado da imagem, olhando para {tema} do outro lado; olhos e boca bem visíveis',
    cenaEn: 'close-up of a fictional character with an exaggerated expression (shock, fear or joy) on one side, looking at {tema} on the other side; eyes and mouth clearly readable',
    svg: svg(`${rosto(46, 48, 30, 'choque')}${R(100, 28, 44, 40, COR.medio, 6)}${seta(80, 46, 96, 46, COR.verm, 2)}${rot(46, 86, 'ROSTO EM CHOQUE')}${rot(122, 78, 'O ASSUNTO')}`) },

  { id: 'pergunta-tela', nome: 'Pergunta sem resposta', gatilho: 'curiosidade', elementos: ['texto', 'cenário'], nichos: ['curiosidades', 'fatos curiosos', 'terror', 'histórias reais'], texto: 'central', exemploTexto: 'QUEM FEZ ISSO?',
    descricao: 'Uma pergunta curta em letras grandes sobre uma imagem que sugere, mas não responde. A resposta fica para o vídeo.',
    cena: 'uma cena de {tema} que levanta dúvida sem explicar nada; uma pergunta curta em letras grandes e grossas ocupando o terço superior; um detalhe estranho visível na cena',
    cenaEn: 'a scene from {tema} that raises a question without explaining anything; a short question in huge bold letters across the top third; one odd detail visible in the scene',
    svg: svg(`${R(6, 34, 148, 50, COR.painel, 4)}${caixaTexto(80, 24, 'POR QUÊ?', 17, COR.amar)}${C(116, 60, 8, COR.escuro)}${rot(116, 78, 'DETALHE ESTRANHO')}${rot(40, 58, 'CENA')}`) },

  { id: 'seta-desfecho', nome: 'Seta para o que falta', gatilho: 'curiosidade', elementos: ['seta', 'objeto'], nichos: ['curiosidades', 'histórias', 'fatos curiosos'], texto: 'opcional', exemploTexto: 'OLHA ISSO',
    descricao: 'Uma seta grossa aponta para algo cortado pela borda ou escondido. O olho segue a seta e não encontra o fim.',
    cena: 'uma seta vermelha grossa atravessa a imagem e aponta para algo de {tema} que está parcialmente fora do quadro ou coberto; o desfecho não aparece',
    cenaEn: 'a thick red arrow crosses the image pointing at something from {tema} that is partly cut off by the frame edge or covered; the payoff is not shown',
    svg: svg(`${R(18, 30, 44, 40, COR.medio, 6)}${R(124, 24, 50, 52, COR.escuro, 6)}${seta(66, 50, 118, 50, COR.verm, 4)}${rot(40, 80, 'COMEÇO')}${rot(136, 84, 'CORTADO')}`) },

  { id: 'tres-quadros', nome: 'Três quadros em sequência', gatilho: 'tensao', elementos: ['painéis', 'personagem'], nichos: ['histórias', 'infantil', 'resumos'], texto: 'nenhum', exemploTexto: '',
    descricao: 'Como uma tirinha: começo, meio e o momento da virada, com o último quadro em suspenso. Conta que há uma história com final.',
    cena: 'três quadros lado a lado como uma tirinha sobre {tema}: o começo, a complicação e o instante da virada; o terceiro quadro mais claro e em destaque, sem mostrar o final',
    cenaEn: 'three side-by-side comic-style panels about {tema}: the beginning, the complication and the moment of the twist; the third panel brighter and highlighted, without showing the ending',
    svg: svg(`${R(5, 12, 46, 66)}${R(57, 12, 46, 66)}${R(109, 12, 46, 66, COR.amar)}${pessoa(28, 34, 34, COR.medio)}${pessoa(80, 34, 34, COR.escuro)}${T(132, 58, '?', { s: 34, p: 900 })}${rot(28, 86, '1')}${rot(80, 86, '2')}${rot(132, 86, '3 · VIRADA')}`) },

  { id: 'detalhe-circulado', nome: 'Detalhe circulado', gatilho: 'curiosidade', elementos: ['círculo', 'seta', 'cenário'], nichos: ['fatos curiosos', 'terror', 'histórias reais', 'curiosidades'], texto: 'nenhum', exemploTexto: '',
    descricao: 'Uma imagem comum com um círculo vermelho num detalhe pequeno. Quem olha procura o que o círculo esconde.',
    cena: 'cena comum de {tema} com um círculo vermelho desenhado à mão em volta de um detalhe pequeno e intrigante, e uma seta curta vermelha apontando para ele',
    cenaEn: 'an ordinary scene of {tema} with a hand-drawn red circle around a small intriguing detail and a short red arrow pointing at it',
    svg: svg(`${R(6, 8, 148, 74, COR.painel, 4)}${R(18, 46, 40, 30, COR.medio, 3)}${R(70, 30, 26, 46, COR.medio, 3)}${C(124, 34, 4, COR.escuro)}${anel(124, 34, 12)}${seta(98, 64, 114, 44, COR.verm, 2.4)}${rot(124, 56, 'DETALHE')}`) },

  { id: 'objeto-impossivel', nome: 'Objeto impossível', gatilho: 'surpresa', elementos: ['objeto'], nichos: ['curiosidades', 'fatos curiosos', 'infantil', 'histórias'], texto: 'opcional', exemploTexto: 'ISSO EXISTE?',
    descricao: 'Um objeto conhecido com uma característica absurda: gigante, derretendo, transparente, no lugar errado. O cérebro para para conferir.',
    cena: 'um objeto conhecido ligado a {tema}, mas com uma característica impossível (gigante, derretendo, transparente ou no lugar errado), centralizado e bem iluminado sobre fundo simples',
    cenaEn: 'a familiar object related to {tema} with an impossible property (giant, melting, transparent or in the wrong place), centered and well lit on a simple background',
    svg: svg(`<path d="M58 18 h44 v34 q0 16 -8 24 q-4 -10 -6 -2 q-4 10 -8 0 q-4 -8 -8 4 q-6 -6 -6 -18 v-8 Z" fill="${COR.azul}" stroke="${COR.escuro}" stroke-width="1.2"/>${T(80, 40, '!', { s: 18, f: COR.claro, p: 900 })}${rot(80, 86, 'OBJETO COM REGRA QUEBRADA')}`, '#E7EEF7') },

  { id: 'certo-errado', nome: 'Certo e errado', gatilho: 'contraste', elementos: ['X / erro', 'painéis'], nichos: ['curiosidades', 'fatos curiosos', 'infantil'], texto: 'opcional', exemploTexto: '',
    descricao: 'Dois exemplos lado a lado: um marcado com X vermelho, outro com sinal verde. Promete ensinar a diferença.',
    cena: 'duas versões de {tema} lado a lado: a da esquerda marcada com um X vermelho grande, a da direita com um sinal de certo verde grande; fundos levemente vermelho e verde',
    cenaEn: 'two versions of {tema} side by side: the left one marked with a huge red X, the right one with a huge green check mark; faint red and green tinted backgrounds',
    svg: svg(`${R(6, 8, 72, 74, '#F6D9D6')}${R(82, 8, 72, 74, '#D6EBDD')}${R(26, 30, 32, 32, COR.medio, 4)}${R(102, 30, 32, 32, COR.medio, 4)}${xis(42, 46, 14)}${certo(118, 46, 14)}${rot(42, 74, 'ERRADO')}${rot(118, 74, 'CERTO')}`) },

  { id: 'podio', nome: 'Pódio do top', gatilho: 'promessa', elementos: ['número', 'objeto'], nichos: ['curiosidades', 'fatos curiosos', 'resumos'], texto: 'opcional', exemploTexto: 'TOP 5',
    descricao: 'Itens em degraus com números, o primeiro lugar destacado ou escondido. Diz de cara que é uma lista e que o topo vale a espera.',
    cena: 'itens de {tema} em degraus de pódio numerados; o primeiro lugar no alto, coberto por um pano ou com um brilho forte que esconde o que é',
    cenaEn: 'items from {tema} standing on numbered podium steps; first place on top, covered by a cloth or hidden by a strong glow',
    svg: svg(`${R(56, 46, 48, 40, COR.amar, 2)}${R(8, 58, 48, 28, COR.painel, 2)}${R(104, 64, 48, 22, COR.painel, 2)}${T(80, 74, '1', { s: 20, p: 900 })}${T(32, 78, '2', { s: 15 })}${T(128, 81, '3', { s: 13 })}${R(64, 16, 32, 28, COR.escuro, 5)}${T(80, 35, '?', { s: 16, f: COR.amar, p: 900 })}${R(18, 34, 28, 22, COR.medio, 4)}${R(114, 42, 28, 20, COR.medio, 4)}`) },

  { id: 'so-resultado', nome: 'Só o resultado', gatilho: 'promessa', elementos: ['objeto', 'cenário'], nichos: ['resumos', 'histórias reais', 'curiosidades'], texto: 'opcional', exemploTexto: 'COMO?',
    descricao: 'Mostra o final impressionante sem mostrar o caminho. A pergunta "como chegou nisso?" é o clique.',
    cena: 'o resultado final mais impressionante de {tema} em destaque, grande e nítido, sem mostrar o processo; fundo limpo que valoriza o resultado',
    cenaEn: 'the most impressive final result of {tema} shown big and sharp, without showing the process; clean background that makes the result shine',
    svg: svg(`${C(80, 46, 30, '#FFF1C2')}${R(56, 24, 48, 44, COR.verde, 6)}<polygon points="80,30 85,42 98,42 87,50 91,62 80,55 69,62 73,50 62,42 75,42" fill="${COR.amar}"/>${rot(80, 82, 'RESULTADO FINAL, SEM O PROCESSO')}`) },

  { id: 'borrao', nome: 'Borrão que esconde', gatilho: 'curiosidade', elementos: ['borrão', 'objeto'], nichos: ['curiosidades', 'terror', 'fatos curiosos', 'histórias reais'], texto: 'opcional', exemploTexto: 'CENSURADO',
    descricao: 'A parte principal aparece borrada ou pixelada, mas o contorno dá uma pista. Esconder é a forma mais direta de provocar.',
    cena: 'a parte principal de {tema} borrada ou pixelada no centro da imagem, com o contorno ainda reconhecível; o resto da cena nítido',
    cenaEn: 'the key part of {tema} heavily blurred or pixelated in the center of the frame, outline still recognizable; the rest of the scene sharp',
    svg: svg(`<defs><filter id="bz"><feGaussianBlur stdDeviation="3"/></filter></defs>${R(6, 8, 148, 74, COR.painel, 4)}<g filter="url(#bz)">${C(80, 44, 22, COR.escuro)}${R(66, 30, 12, 12, COR.verm, 2)}${R(84, 48, 14, 10, COR.azul, 2)}</g>${rot(80, 80, 'PARTE BORRADA')}`) },

  { id: 'escala', nome: 'Pequeno diante do enorme', gatilho: 'surpresa', elementos: ['personagem', 'objeto'], nichos: ['fatos curiosos', 'curiosidades', 'histórias'], texto: 'opcional', exemploTexto: '',
    descricao: 'Uma pessoa minúscula ao lado de algo gigantesco. A comparação de tamanho faz o assunto parecer maior do que a vida.',
    cena: 'uma figura humana minúscula ao pé de algo gigantesco de {tema}, vista de baixo para cima para exagerar o tamanho; céu ou fundo amplo',
    cenaEn: 'a tiny human figure at the foot of something gigantic from {tema}, low-angle view to exaggerate the scale; wide sky or background',
    svg: svg(`${R(70, 4, 70, 82, COR.escuro, 6)}${pessoa(46, 66, 18, COR.verm)}${L(10, 85, 150, 85, COR.medio, 2)}${rot(46, 60, 'PESSOA')}${rot(105, 46, 'GIGANTE')}`, '#DCE6F2') },

  { id: 'silhueta-porta', nome: 'Silhueta na porta', gatilho: 'tensao', elementos: ['personagem', 'cenário'], nichos: ['terror', 'histórias', 'histórias reais'], texto: 'opcional', exemploTexto: 'ELE VOLTOU',
    descricao: 'Um vulto escuro contra a luz de uma porta ou janela, sem rosto. O medo vem do que não dá para ver.',
    cena: 'um vulto escuro e sem rosto parado numa porta ou janela iluminada por trás, num ambiente de {tema} quase todo escuro; luz fria e uma única cor de destaque',
    cenaEn: 'a dark faceless silhouette standing in a backlit doorway or window, in an almost completely dark {tema} setting; cold light and a single accent color',
    svg: svg(`${R(58, 10, 44, 76, '#F4E9C8', 2)}${pessoa(80, 30, 56, '#141414')}${rot(80, 8, 'LUZ POR TRÁS')}${rot(30, 50, 'ESCURO')}`, '#2B2A28') },

  { id: 'olhar-fixo', nome: 'Olhar fixo', gatilho: 'tensao', elementos: ['rosto'], nichos: ['terror', 'histórias'], texto: 'nenhum', exemploTexto: '',
    descricao: 'Um personagem encara a câmera de muito perto, com fundo escuro e um único detalhe errado. Desconforto que prende.',
    cena: 'um personagem fictício de {tema} encarando a câmera bem de perto, metade do rosto na sombra, fundo escuro; um único detalhe fora do lugar (olho de outra cor, sorriso estranho)',
    cenaEn: 'a fictional character from {tema} staring straight into the camera at very close range, half the face in shadow, dark background; one single wrong detail (odd eye color, unsettling smile)',
    svg: svg(`${rosto(80, 46, 34, 'serio', '#C9C2B3')}<path d="M80 12 a34 34 0 0 1 0 68 Z" fill="rgba(0,0,0,.45)"/>${C(91, 41, 4, COR.verm)}${rot(126, 40, 'DETALHE ERRADO')}`, '#1E1E1E') },

  { id: 'lupa', nome: 'Lupa no detalhe', gatilho: 'curiosidade', elementos: ['objeto', 'círculo'], nichos: ['fatos curiosos', 'curiosidades', 'infantil'], texto: 'opcional', exemploTexto: '',
    descricao: 'Uma lupa amplia algo minúsculo e mostra o que ninguém repara. Bom para "você nunca percebeu isso".',
    cena: 'uma lupa grande sobre {tema}, ampliando um detalhe minúsculo que fica enorme e nítido dentro da lente; o resto da imagem pequeno e comum',
    cenaEn: 'a big magnifying glass over {tema}, enlarging a tiny detail that appears huge and sharp inside the lens; the rest of the image small and ordinary',
    svg: svg(`${R(10, 40, 60, 40, COR.painel, 3)}${C(98, 40, 26, '#FFFFFF', `stroke="${COR.escuro}" stroke-width="4"`)}${L(116, 58, 136, 80, COR.escuro, 7)}${C(98, 40, 10, COR.verm)}${C(34, 62, 2, COR.verm)}${L(36, 61, 76, 46, COR.medio, 0.8, 'stroke-dasharray="2 2"')}${rot(34, 76, 'MINÚSCULO')}${rot(98, 76, 'AMPLIADO')}`) },

  { id: 'linha-tempo', nome: 'Linha do tempo', gatilho: 'tensao', elementos: ['número', 'seta'], nichos: ['resumos', 'histórias reais', 'fatos curiosos'], texto: 'opcional', exemploTexto: '',
    descricao: 'Três ou quatro marcos numa linha, com o último em aberto. Mostra que existe uma sequência e que o fim surpreende.',
    cena: 'uma linha do tempo horizontal sobre {tema} com 3 ou 4 marcos ilustrados; o último marco destacado com um ponto de interrogação grande em vez da imagem',
    cenaEn: 'a horizontal timeline about {tema} with 3 or 4 illustrated milestones; the last milestone highlighted with a big question mark instead of a picture',
    svg: svg(`${L(10, 54, 150, 54, COR.escuro, 2.4)}${[24, 62, 100].map((x) => `${C(x, 54, 4, COR.escuro)}${R(x - 14, 22, 28, 22, COR.medio, 3)}`).join('')}${C(138, 54, 5, COR.verm)}${R(124, 18, 28, 28, COR.amar, 3)}${T(138, 39, '?', { s: 18, p: 900 })}${rot(24, 68, 'ANO 1')}${rot(62, 68, 'ANO 2')}${rot(100, 68, 'ANO 3')}${rot(138, 68, 'E AGORA?')}`) },

  { id: 'mapa-alfinete', nome: 'Mapa com alfinete', gatilho: 'curiosidade', elementos: ['objeto', 'texto'], nichos: ['fatos curiosos', 'histórias reais', 'curiosidades'], texto: 'opcional', exemploTexto: 'AQUI',
    descricao: 'Um mapa simples com um alfinete num lugar específico. Dá endereço ao mistério e faz o assunto parecer real.',
    cena: 'um mapa estilizado e simples com um alfinete vermelho grande cravado num ponto ligado a {tema}; pequeno recorte ilustrado do lugar saindo do alfinete',
    cenaEn: 'a simple stylized map with a big red pin stuck on a spot related to {tema}; a small illustrated inset of the place popping out from the pin',
    svg: svg(`<path d="M10 20 q30 -14 50 4 t46 -4 q24 10 44 0 v56 q-20 8 -44 0 t-46 4 q-24 -12 -50 0 Z" fill="#CFE0C8" stroke="${COR.medio}"/>${C(74, 42, 8, COR.verm)}<polygon points="68,46 80,46 74,60" fill="${COR.verm}"/>${C(74, 42, 3, COR.claro)}${R(96, 14, 44, 30, COR.claro, 4, `stroke="${COR.escuro}"`)}${L(80, 38, 96, 30, COR.escuro, 1)}${rot(118, 52, 'O LUGAR')}`) },

  { id: 'relogio', nome: 'Relógio correndo', gatilho: 'tensao', elementos: ['número', 'personagem'], nichos: ['histórias', 'histórias reais', 'terror'], texto: 'central', exemploTexto: '00:59',
    descricao: 'Um relógio ou cronômetro grande com pouco tempo e alguém em apuros. A urgência puxa o clique.',
    cena: 'um cronômetro ou relógio grande mostrando pouquíssimo tempo restante, em vermelho, ao lado de um personagem fictício em apuros em {tema}',
    cenaEn: 'a big countdown timer or clock showing very little time left in red, next to a fictional character in trouble in {tema}',
    svg: svg(`${C(56, 46, 30, COR.claro, `stroke="${COR.escuro}" stroke-width="4"`)}${L(56, 46, 56, 24, COR.escuro, 3)}${L(56, 46, 72, 52, COR.verm, 3)}${T(56, 86, '00:59', { s: 9, f: COR.verm, p: 800 })}${pessoa(122, 26, 54, COR.escuro)}${rot(122, 18, 'EM APUROS')}`) },

  { id: 'caixa-fechada', nome: 'Caixa fechada', gatilho: 'curiosidade', elementos: ['objeto'], nichos: ['curiosidades', 'histórias', 'infantil', 'terror'], texto: 'opcional', exemploTexto: 'O QUE TEM?',
    descricao: 'Uma caixa, porta ou baú entreaberto com luz saindo de dentro. O conteúdo nunca aparece na capa.',
    cena: 'um baú, caixa ou porta entreaberta ligada a {tema}, com uma luz forte saindo pela fresta; o conteúdo não aparece; ambiente mais escuro em volta',
    cenaEn: 'a chest, box or door slightly ajar related to {tema}, with strong light spilling out of the gap; the contents are not visible; darker surroundings',
    svg: svg(`<polygon points="62,40 98,40 140,10 20,10" fill="rgba(255,226,140,.55)"/>${R(46, 44, 68, 38, '#8A5A32', 3)}<polygon points="44,44 116,44 108,34 52,34" fill="#A46C3E"/>${R(76, 52, 8, 10, COR.amar, 1)}${rot(80, 8, 'LUZ SAINDO')}`, '#2E2C2A') },

  { id: 'dedo-aponta', nome: 'Dedo que aponta', gatilho: 'curiosidade', elementos: ['personagem', 'objeto', 'texto'], nichos: ['curiosidades', 'infantil', 'resumos'], texto: 'opcional', exemploTexto: 'ESSE AQUI',
    descricao: 'Um personagem aponta para o assunto e guia o olhar de quem rola a tela. Simples, direto e fácil de ler.',
    cena: 'um personagem fictício num lado da imagem apontando com o braço esticado para {tema} do outro lado; expressão de surpresa; fundo limpo',
    cenaEn: 'a fictional character on one side of the frame pointing with an outstretched arm at {tema} on the other side; surprised expression; clean background',
    svg: svg(`${rosto(36, 34, 18, 'choque')}<path d="M26 54 h20 v32 h-20 Z" fill="${COR.escuro}"/>${L(46, 58, 88, 46, COR.escuro, 5)}${R(100, 26, 46, 42, COR.medio, 6)}${rot(123, 78, 'ALVO DO DEDO')}`) },

  { id: 'corte-diagonal', nome: 'Corte em diagonal', gatilho: 'contraste', elementos: ['painéis', 'cenário'], nichos: ['histórias', 'histórias reais', 'resumos'], texto: 'opcional', exemploTexto: '',
    descricao: 'Dois mundos separados por uma diagonal: dia e noite, rico e pobre, antes e agora. Mais dinâmico que a divisão reta.',
    cena: 'imagem cortada por uma diagonal forte; de um lado um lado de {tema} (claro, quente), do outro o oposto (escuro, frio); um personagem fictício na linha do corte',
    cenaEn: 'frame split by a strong diagonal; one side shows one face of {tema} (bright, warm), the other its opposite (dark, cold); a fictional character standing on the cut line',
    svg: svg(`<polygon points="0,0 110,0 50,90 0,90" fill="#F6E3B4"/><polygon points="110,0 160,0 160,90 50,90" fill="#33415C"/>${pessoa(80, 30, 52, COR.verm)}${rot(26, 14, 'MUNDO A')}${rot(136, 80, 'MUNDO B')}`) },

  { id: 'esperado-real', nome: 'Esperado × real', gatilho: 'contraste', elementos: ['painéis', 'texto'], nichos: ['curiosidades', 'fatos curiosos', 'histórias'], texto: 'central', exemploTexto: 'ESPERADO / REAL',
    descricao: 'Dois quadros com rótulos: o que todo mundo imagina e o que acontece de verdade. Humor e quebra de expectativa.',
    cena: 'dois quadros lado a lado sobre {tema}; à esquerda a versão idealizada, bonita e arrumada; à direita a versão real, inesperada; rótulos curtos no topo de cada quadro',
    cenaEn: 'two side-by-side panels about {tema}; left shows the idealized, pretty version; right shows the unexpected real version; short labels at the top of each panel',
    svg: svg(`${R(6, 18, 72, 66, '#DDEAF5')}${R(82, 18, 72, 66, '#F3DED0')}${caixaTexto(42, 14, 'ESPERADO', 8)}${caixaTexto(118, 14, 'REAL', 8)}<polygon points="42,32 50,50 70,50 54,62 60,80 42,68 24,80 30,62 14,50 34,50" fill="${COR.amar}"/><path d="M100 70 q8 -30 18 -10 t18 -6" fill="none" stroke="${COR.escuro}" stroke-width="3"/>${C(106, 40, 6, COR.medio)}`) },

  { id: 'revelacao', nome: 'Pano caindo', gatilho: 'curiosidade', elementos: ['objeto', 'personagem'], nichos: ['histórias', 'curiosidades', 'resumos'], texto: 'nenhum', exemploTexto: '',
    descricao: 'Um pano ou cortina sendo puxado, com metade do assunto à mostra. Congela o instante antes da revelação.',
    cena: 'um pano ou cortina sendo puxado de cima de algo ligado a {tema}; só metade aparece; mão puxando o pano e luz de holofote no centro',
    cenaEn: 'a cloth or curtain being pulled off something related to {tema}; only half is revealed; a hand pulling the cloth and a spotlight in the center',
    svg: svg(`<polygon points="40,0 120,0 104,90 56,90" fill="rgba(255,240,190,.4)"/>${R(56, 34, 48, 50, COR.verde, 4)}<path d="M54 30 q20 -10 52 0 q-6 30 -26 56 q-16 -20 -26 -56 Z" fill="#A23B3B"/>${L(106, 30, 128, 18, COR.escuro, 4)}${C(130, 16, 5, COR.amar)}${rot(80, 8, 'HOLOFOTE')}${rot(136, 56, 'PUXANDO')}`, '#262524') },

  { id: 'um-diferente', nome: 'Um no meio de todos', gatilho: 'surpresa', elementos: ['personagem', 'círculo'], nichos: ['curiosidades', 'fatos curiosos', 'histórias', 'infantil'], texto: 'opcional', exemploTexto: '',
    descricao: 'Muitos iguais e um diferente, destacado pela cor. O olho acha o diferente em meio segundo e quer entender por quê.',
    cena: 'uma multidão de figuras iguais e sem cor ligadas a {tema}, e uma única figura diferente em cor forte, com um anel de luz em volta',
    cenaEn: 'a crowd of identical colorless figures related to {tema}, and a single different figure in a bold color with a ring of light around it',
    svg: svg(`${[0, 1, 2, 3, 4, 5, 6].flatMap((c) => [0, 1].map((l) => (c === 4 && l === 0 ? '' : pessoa(16 + c * 21, 10 + l * 38, 30, COR.medio)))).join('')}${pessoa(100, 10, 30, COR.verm)}${anel(100, 25, 17, COR.amar, 2)}`) },

  { id: 'faixa-alerta', nome: 'Faixa de alerta', gatilho: 'tensao', elementos: ['texto', 'cenário'], nichos: ['terror', 'histórias reais', 'fatos curiosos'], texto: 'central', exemploTexto: 'NÃO ENTRE',
    descricao: 'Uma faixa listrada de perigo cruzando a imagem com uma palavra curta. Avisa que ali tem coisa séria.',
    cena: 'um lugar de {tema} ao fundo, meio escuro, cruzado por uma faixa listrada amarela e preta de perigo em diagonal com uma palavra curta em letras grossas',
    cenaEn: 'a dim {tema} location in the background crossed diagonally by yellow-and-black hazard tape with a short word in bold letters',
    svg: svg(`${R(6, 8, 148, 74, '#55524C', 4)}<g transform="rotate(-12 80 46)">${R(-10, 36, 180, 18, COR.amar, 0)}${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<polygon points="${-6 + i * 22},36 ${4 + i * 22},36 ${-4 + i * 22},54 ${-14 + i * 22},54" fill="${COR.escuro}"/>`).join('')}${caixaTexto(80, 49, 'PERIGO', 11, COR.amar)}</g>`) },

  { id: 'mascote-surpresa', nome: 'Mascote e surpresa', gatilho: 'emocao', elementos: ['personagem', 'objeto'], nichos: ['infantil', 'histórias'], texto: 'nenhum', exemploTexto: '',
    descricao: 'Um personagem fofo e grande, de olhos arregalados, diante de algo colorido. Cores alegres e leitura instantânea para o público infantil.',
    cena: 'um personagem fictício fofo e arredondado em tamanho grande, olhos enormes e boca aberta de alegria, segurando ou vendo algo colorido de {tema}; cores vivas e fundo claro',
    cenaEn: 'a cute rounded fictional character, large in frame, huge eyes and open happy mouth, holding or seeing something colorful from {tema}; vivid colors, bright background',
    svg: svg(`${rosto(54, 48, 32, 'alegre', '#F7B6C8')}${C(30, 20, 9, '#F7B6C8', `stroke="${COR.escuro}"`)}${C(78, 20, 9, '#F7B6C8', `stroke="${COR.escuro}"`)}${C(122, 42, 16, COR.azul)}${C(130, 62, 10, COR.amar)}${C(110, 66, 8, COR.verde)}${rot(54, 86, 'MASCOTE')}${rot(122, 82, 'ALGO COLORIDO')}`, '#FFF6E8') },

  { id: 'cartaz', nome: 'Cartaz de cinema', gatilho: 'promessa', elementos: ['personagem', 'texto', 'cenário'], nichos: ['resumos', 'histórias'], texto: 'central', exemploTexto: 'O FIM DE TUDO',
    descricao: 'Cara de pôster de filme: personagem central de costas, cenário épico e um título curto. Promete uma história grande.',
    cena: 'composição de pôster de cinema sobre {tema}: um personagem fictício de costas no centro, olhando para um cenário épico e grandioso; título curto e grosso na parte de baixo; luz dramática',
    cenaEn: 'movie-poster composition about {tema}: a fictional character seen from behind in the center, facing an epic grand landscape; short bold title at the bottom; dramatic lighting',
    svg: svg(`<polygon points="0,60 30,30 52,48 84,14 118,46 140,32 160,52 160,90 0,90" fill="#4A5A78"/>${C(84, 20, 10, '#FFE7A8')}${pessoa(80, 44, 32, '#141414')}${caixaTexto(80, 86, 'TÍTULO CURTO', 9, COR.amar)}`, '#7D8FB3') },

  { id: 'peca-faltando', nome: 'Peça faltando', gatilho: 'curiosidade', elementos: ['objeto', 'cenário'], nichos: ['curiosidades', 'histórias reais', 'resumos'], texto: 'nenhum', exemploTexto: '',
    descricao: 'Uma imagem montada como quebra-cabeça com a peça mais importante faltando. A lacuna é exatamente o que o vídeo explica.',
    cena: 'uma imagem de {tema} montada como quebra-cabeça, com a peça do ponto mais importante faltando e mostrando um buraco escuro; a peça solta flutuando ao lado',
    cenaEn: 'an image of {tema} assembled as a jigsaw puzzle, with the piece at the most important spot missing and showing a dark hole; the loose piece floating beside it',
    svg: svg(`${R(10, 10, 104, 72, '#B9C9A6', 3)}${L(44, 10, 44, 82, COR.claro, 1)}${L(78, 10, 78, 82, COR.claro, 1)}${L(10, 46, 114, 46, COR.claro, 1)}${R(48, 14, 26, 28, '#1E1E1E', 2)}<g transform="rotate(14 136 40)">${R(122, 26, 28, 28, '#B9C9A6', 2, `stroke="${COR.escuro}"`)}</g>${rot(61, 52, 'BURACO')}${rot(136, 70, 'A PEÇA')}`) },

  { id: 'barra-progresso', nome: 'Barra quase cheia', gatilho: 'promessa', elementos: ['número', 'objeto'], nichos: ['curiosidades', 'resumos', 'histórias reais'], texto: 'central', exemploTexto: '99%',
    descricao: 'Uma barra de progresso ou medidor quase no fim, ao lado do sujeito. Promete o último passo e a conclusão.',
    cena: 'uma barra de progresso grande ou medidor quase no máximo, com a porcentagem em destaque, ao lado do elemento principal de {tema}',
    cenaEn: 'a big progress bar or gauge almost at maximum, with the percentage prominent, next to the main element of {tema}',
    svg: svg(`${R(10, 50, 100, 18, COR.claro, 9, `stroke="${COR.escuro}" stroke-width="1.5"`)}${R(12, 52, 92, 14, COR.verde, 7)}${T(60, 40, '99%', { s: 22, p: 900, f: COR.verde })}${R(120, 26, 32, 46, COR.medio, 5)}${rot(136, 80, 'SUJEITO')}`) },

  { id: 'ponto-de-vista', nome: 'Ponto de vista', gatilho: 'tensao', elementos: ['cenário', 'objeto'], nichos: ['terror', 'histórias'], texto: 'nenhum', exemploTexto: '',
    descricao: 'Vista em primeira pessoa, com as mãos de quem olha na frente, diante de algo inesperado. Põe o espectador dentro da cena.',
    cena: 'vista em primeira pessoa com as mãos do observador visíveis na parte de baixo, segurando uma lanterna, diante de algo inesperado de {tema} no fim de um corredor ou caminho',
    cenaEn: 'first-person point of view with the viewer\'s hands visible at the bottom holding a flashlight, facing something unexpected from {tema} at the end of a corridor or path',
    svg: svg(`<polygon points="40,0 120,0 100,40 60,40" fill="#3D3B38"/><polygon points="0,90 60,40 100,40 160,90" fill="#4A4744"/><polygon points="70,86 76,52 92,52 100,86" fill="rgba(255,236,170,.35)"/>${pessoa(80, 30, 16, COR.verm)}${R(54, 74, 18, 16, '#D9A98A', 6)}${R(88, 74, 18, 16, '#D9A98A', 6)}${rot(80, 26, 'ALGO NO FIM')}${rot(80, 70, 'SUAS MÃOS')}`, '#2A2826') },

  { id: 'dossie', nome: 'Ficha de arquivo', gatilho: 'curiosidade', elementos: ['texto', 'personagem'], nichos: ['histórias reais', 'terror', 'resumos'], texto: 'central', exemploTexto: 'CASO ABERTO',
    descricao: 'Uma ficha de papel com retrato desenhado preso por clipe e um carimbo. Cara de investigação, de caso que ninguém resolveu.',
    cena: 'uma ficha de arquivo antiga sobre uma mesa, com um retrato desenhado de um personagem fictício preso por clipe e um carimbo vermelho torto com uma palavra curta; tema: {tema}',
    cenaEn: 'an old case file on a desk with a drawn portrait of a fictional character held by a paper clip and a crooked red rubber stamp with a short word; theme: {tema}',
    svg: svg(`${R(26, 8, 108, 78, '#F1E6CC', 2, `stroke="${COR.medio}"`)}${R(36, 18, 34, 42, COR.painel, 1)}${pessoa(53, 24, 34, COR.medio)}${[0, 1, 2, 3].map((i) => L(80, 24 + i * 9, 124, 24 + i * 9, COR.medio, 1.5)).join('')}<g transform="rotate(-14 96 68)">${R(70, 60, 54, 16, 'none', 2, `stroke="${COR.verm}" stroke-width="2"`)}${T(97, 71, 'CARIMBO', { s: 8, f: COR.verm, p: 800 })}</g>`, '#6B5A45') },

  { id: 'duas-reacoes', nome: 'Dois rostos, duas reações', gatilho: 'emocao', elementos: ['rosto', 'objeto'], nichos: ['histórias', 'curiosidades', 'infantil'], texto: 'opcional', exemploTexto: '',
    descricao: 'Dois personagens reagem de forma oposta à mesma coisa: um ri, o outro se apavora. A diferença de reação gera a dúvida.',
    cena: 'dois personagens fictícios lado a lado olhando para o mesmo elemento de {tema} no centro; um com expressão de alegria, o outro de pavor',
    cenaEn: 'two fictional characters side by side looking at the same element of {tema} in the center; one with a joyful expression, the other terrified',
    svg: svg(`${rosto(30, 44, 22, 'alegre')}${rosto(130, 44, 22, 'medo', '#C8D9EE')}${R(66, 30, 28, 28, COR.verm, 5)}${rot(30, 80, 'ALEGRIA')}${rot(130, 80, 'PAVOR')}${rot(80, 70, 'MESMA COISA')}`) },

  { id: 'escolha', nome: 'Qual você escolhe?', gatilho: 'curiosidade', elementos: ['painéis', 'texto'], nichos: ['infantil', 'curiosidades', 'histórias'], texto: 'central', exemploTexto: 'A OU B?',
    descricao: 'Dois caminhos, portas ou opções com letras grandes. Convida a pessoa a escolher antes de assistir.',
    cena: 'duas portas, caminhos ou opções ligadas a {tema}, lado a lado, com uma letra grande "A" e "B" acima de cada uma; cores diferentes para cada opção',
    cenaEn: 'two doors, paths or options related to {tema}, side by side, with a big letter "A" and "B" above each one; different colors for each option',
    svg: svg(`${R(24, 26, 40, 58, COR.azul, 4)}${R(96, 26, 40, 58, COR.verm, 4)}${caixaTexto(44, 22, 'A', 16)}${caixaTexto(116, 22, 'B', 16)}${C(56, 58, 2.5, COR.claro)}${C(128, 58, 2.5, COR.claro)}${T(80, 60, '?', { s: 18, p: 900 })}`) },

  { id: 'objeto-no-vazio', nome: 'Objeto único no vazio', gatilho: 'contraste', elementos: ['objeto'], nichos: ['fatos curiosos', 'curiosidades', 'resumos'], texto: 'opcional', exemploTexto: '',
    descricao: 'Um só objeto, centralizado, sobre fundo liso de cor forte e com sombra dura. Nada compete com o assunto.',
    cena: 'um único objeto que representa {tema}, centralizado, sobre um fundo liso de cor forte e saturada, com sombra dura e luz de estúdio; nada mais na cena',
    cenaEn: 'a single object representing {tema}, centered on a flat strongly saturated background, hard shadow and studio lighting; nothing else in the scene',
    svg: svg(`<ellipse cx="86" cy="78" rx="30" ry="5" fill="rgba(0,0,0,.25)"/>${R(62, 20, 40, 54, COR.escuro, 8)}${rot(82, 12, 'UM SÓ OBJETO')}${rot(132, 46, 'FUNDO LISO')}`, '#F2C14E') },

  { id: 'texto-sobre-rosto', nome: 'Frase colada no rosto', gatilho: 'emocao', elementos: ['rosto', 'texto'], nichos: ['histórias', 'histórias reais', 'terror'], texto: 'central', exemploTexto: 'EU VI TUDO',
    descricao: 'Meio rosto grande de um lado e uma frase curta em primeira pessoa do outro. Soa como confissão.',
    cena: 'metade do rosto de um personagem fictício em close ocupando um lado da imagem, expressão intensa; do outro lado uma frase curta em primeira pessoa em letras grossas; tema: {tema}',
    cenaEn: 'half of a fictional character\'s face in extreme close-up filling one side of the frame, intense expression; on the other side a short first-person phrase in bold letters; theme: {tema}',
    svg: svg(`<clipPath id="mr"><rect x="0" y="0" width="70" height="90"/></clipPath><g clip-path="url(#mr)">${rosto(70, 46, 44, 'triste')}</g>${caixaTexto(116, 40, 'EU VI', 15)}${caixaTexto(116, 60, 'TUDO', 15, COR.amar)}${rot(116, 80, 'FRASE CURTA')}`, '#CFC9BE') },
];

const formatoPorId = (id) => { const f = FORMATOS.find((x) => x.id === id); if (!f) throw new Error('Formato de thumbnail não encontrado.'); return f; };

// ---------------------------------------------------------------- checklist
export const CHECKLIST = [
  { titulo: 'Leia no tamanho de celular', texto: 'Diminua a imagem para uns 160 px de largura (o tamanho dela na lista do app). Se você ainda entende o assunto em 1 segundo, passou.' },
  { titulo: 'Um ponto de foco só', texto: 'Aponte com o dedo para o que a pessoa deve ver primeiro. Se você hesitou entre duas coisas, tire uma.' },
  { titulo: 'Figura e fundo se separam', texto: 'Converta para preto e branco: o assunto precisa continuar se destacando do fundo. Se tudo virou cinza médio, aumente o contraste.' },
  { titulo: 'O texto não repete o título', texto: 'Título e imagem trabalham juntos: o título conta, a imagem provoca. Se as palavras forem as mesmas, troque o texto da capa.' },
  { titulo: 'No máximo 4 palavras', texto: 'Fonte grossa, sem serifa, com contorno. Nada de frase longa ou letra miúda que some na tela pequena.' },
  { titulo: 'Os cantos estão livres', texto: 'No vídeo longo, a duração cobre o canto inferior direito. Na capa de Shorts, o topo e o terço de baixo ficam sob botões e legenda.' },
  { titulo: 'Promete só o que o vídeo entrega', texto: 'A capa cria a pergunta; os primeiros segundos do vídeo precisam começar a responder. Capa enganosa derruba a retenção.' },
  { titulo: 'Nada de marcas nem rostos reais', texto: 'Sem logos de terceiros e sem rostos de pessoas reais ou famosas. Use personagens fictícios e objetos genéricos.' },
  { titulo: 'Combina com o canal', texto: 'Mesma paleta e mesmo traço do canal ativo: quem já conhece reconhece o canal antes de ler o nome.' },
  { titulo: 'Teste duas versões (A/B)', texto: 'Faça duas capas com uma diferença clara (rosto × objeto, com texto × sem texto) e use o teste de miniaturas do YouTube ou troque depois de 48 h comparando a taxa de cliques.' },
];

// ---------------------------------------------------------------- montagem do prompt
const PROPORCOES = {
  '16:9': { largura: 1280, altura: 720, nomePt: '16:9 horizontal (thumbnail de vídeo longo, 1280×720)', nomeEn: '16:9 landscape YouTube thumbnail, 1280x720', mj: '16:9',
    cantoPt: 'deixe o canto inferior direito livre (a duração do vídeo cobre essa área)', cantoEn: 'keep the bottom-right corner clear (the video duration badge covers it)' },
  '9:16': { largura: 1080, altura: 1920, nomePt: '9:16 vertical (capa de Shorts, 1080×1920)', nomeEn: '9:16 vertical Shorts cover, 1080x1920', mj: '9:16',
    cantoPt: 'mantenha o assunto no centro; o topo e o terço de baixo ficam cobertos pelos botões e pela legenda do app', cantoEn: 'keep the subject in the middle; the top and bottom third are covered by app buttons and captions' },
};

const limpar = (s, n = 300) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
function tituloDo(p) {
  const pub = p?.publicacao;
  if (!pub) return '';
  if (typeof pub === 'string') return pub;
  return pub.titulo || (Array.isArray(pub.titulos) ? pub.titulos[0] : '') || '';
}

async function contexto(b) {
  let projeto = null;
  if (b.projeto) { try { projeto = await projetos.ler(b.projeto); } catch { throw new Error('Projeto não encontrado. Escolha outro na lista.'); } }
  const titulo = limpar(b.titulo || tituloDo(projeto), 120);
  const tema = limpar(b.tema || projeto?.roteiro?.tema || titulo || projeto?.nome || '', 300);
  if (!tema) throw new Error('Escolha um projeto ou escreva o tema da thumbnail.');
  const canal = b.usarCanal === false ? null : await canais.ativo().catch(() => null);
  return { projeto, tema, titulo, canal };
}

/** Monta as versões do prompt. Puro (sem rede): o mesmo formato + tema sempre dá o mesmo texto. */
export function montarPrompts({ formato: f, tema, titulo, canal, proporcao = '16:9', texto = '' }) {
  const pr = PROPORCOES[proporcao] || PROPORCOES['16:9'];
  const txt = limpar(texto, 40).toUpperCase();
  const palavras = txt ? txt.split(/\s+/).length : 0;
  const estilo = limpar(canal?.fraseDeEstilo, 300);
  const paleta = limpar(canal?.paleta, 120);
  const cenaPt = f.cena.replaceAll('{tema}', `"${tema}"`);
  const cenaEn = f.cenaEn.replaceAll('{tema}', `"${tema}"`);

  // Texto na imagem
  let textoPt, textoEn;
  if (txt) { textoPt = `escreva exatamente "${txt}" em letras enormes e grossas, sem serifa, com contorno escuro${palavras > 4 ? ' (ATENÇÃO: passou de 4 palavras; encurte se puder)' : ''}`; textoEn = `the only text in the image is "${txt}", huge bold sans-serif letters with a thick dark outline`; }
  else if (f.texto === 'central') { textoPt = 'inclua um texto curtíssimo (2 a 4 palavras) sobre o tema, em letras enormes e grossas, sem serifa, com contorno escuro'; textoEn = 'leave a clear empty area for a short 2-4 word headline to be added later; do not render any other text'; }
  else { textoPt = 'sem texto na imagem (o título vai à parte); se precisar, no máximo 3 palavras grandes'; textoEn = 'no text in the image'; }

  const regrasPt = [
    `Proporção ${pr.nomePt}; ${pr.cantoPt}.`,
    'Um único ponto focal, grande, ocupando cerca de um terço da imagem.',
    'Alto contraste entre o assunto e o fundo, cores saturadas, iluminação forte.',
    'Texto: no máximo 4 palavras, fonte grossa; nada de texto pequeno, legendas ou parágrafos.',
    'Sem marcas, logos ou marcas d\'água; sem rostos de pessoas reais ou famosas (use personagens fictícios).',
    'Tem que ser legível como miniatura pequena na tela de um celular.',
  ];
  const estiloPt = [estilo && `Estilo visual do canal: ${estilo}.`, paleta && `Paleta do canal: ${paleta}.`].filter(Boolean).join(' ');
  const contextoPt = `Assunto do vídeo: "${tema}"${titulo && titulo !== tema ? ` (título: "${titulo}")` : ''}.`;

  const chatgpt = [
    `Crie uma thumbnail para YouTube no formato "${f.nome}".`,
    contextoPt,
    `Composição: ${cenaPt}.`,
    `Texto: ${textoPt}.`,
    estiloPt,
    'Regras:', ...regrasPt.map((r) => `- ${r}`),
  ].filter(Boolean).join('\n');

  const gemini = [
    `Gere uma imagem ${pr.nomePt} para ser a capa de um vídeo. Formato da capa: "${f.nome}" — ${f.descricao}`,
    '',
    `Cena: ${cenaPt}.`,
    contextoPt,
    `Texto na imagem: ${textoPt}.`,
    estiloPt ? `Estilo: ${estiloPt}` : 'Estilo: ilustração digital limpa e chamativa, luz dramática.',
    `Evite: texto pequeno, mais de um ponto de foco, fundo poluído, logos, marcas d'água e rostos de pessoas reais ou famosas.`,
    `Lembre: ${pr.cantoPt}; precisa funcionar como miniatura pequena no celular.`,
  ].join('\n');

  const estiloEn = [estilo, paleta && `color palette ${paleta}`].filter(Boolean).join(', ');
  const midjourney = [
    cenaEn,
    estiloEn || 'bold clean digital illustration, dramatic lighting',
    'eye-catching YouTube thumbnail, single focal point, high contrast, saturated colors, readable at small size',
    txt ? `bold text "${txt}"` : '',
  ].filter(Boolean).join(', ') + ` --ar ${pr.mj} --v 7 --no watermark, logo, small text, real people, celebrities`;

  const ingles = [
    `${pr.nomeEn}. Thumbnail layout: "${f.cenaEn.split(';')[0].replaceAll('{tema}', 'the subject')}".`,
    `Subject: "${tema}" (the theme is written in Brazilian Portuguese; depict it visually).`,
    `Composition: ${cenaEn}.`,
    `Text: ${textoEn}.`,
    estiloEn ? `Style: ${estiloEn}.` : 'Style: bold clean digital illustration, dramatic lighting.',
    `Rules: one single focal point filling about a third of the frame; strong contrast between subject and background; saturated colors; ${pr.cantoEn}; no small text, no logos, no brands, no watermarks; no real or famous people's faces, fictional characters only; must read clearly as a tiny mobile thumbnail.`,
  ].join('\n');

  return { chatgpt, gemini, midjourney, ingles, largura: pr.largura, altura: pr.altura, proporcao: PROPORCOES[proporcao] ? proporcao : '16:9' };
}

// ---------------------------------------------------------------- Melhorar com IA
function melhorar({ provedor, modelo, formato: fid, prompt, tema, titulo, proporcao, texto, usarCanal, projeto }) {
  return criarTarefa('Melhorar prompt de thumbnail', async ({ log }) => {
    if (!provedor) throw new Error('Escolha um modelo de texto (seletor "Melhorar com IA").');
    const f = formatoPorId(fid);
    const ctx = await contexto({ projeto, tema, titulo, usarCanal });
    const base = String(prompt || '').trim() || montarPrompts({ formato: f, ...ctx, proporcao, texto }).ingles;
    const P = await provedores();
    log(`Pedindo a ${provedor}${modelo ? ' (' + modelo + ')' : ''} um prompt melhor e 3 textos curtos…`);
    const r = await P.llm({
      provedor, modelo, json: true, cfg: await cfgDe(provedor),
      sistema: 'Você é diretor de arte de thumbnails de YouTube para canais dark brasileiros. Escreve prompts de imagem precisos e visuais. Nunca usa marcas, logos ou rostos de pessoas reais ou famosas. Responde somente com JSON válido.',
      mensagem: [
        `Formato escolhido: "${f.nome}" — ${f.descricao}`,
        `Assunto do vídeo: "${ctx.tema}"${ctx.titulo ? ` · título: "${ctx.titulo}"` : ''}`,
        ctx.canal ? `Canal: ${ctx.canal.nome || ''}${ctx.canal.nicho ? ' · nicho: ' + ctx.canal.nicho : ''}${ctx.canal.fraseDeEstilo ? ' · estilo: ' + ctx.canal.fraseDeEstilo : ''}${ctx.canal.paleta ? ' · paleta: ' + ctx.canal.paleta : ''}${ctx.canal.restricoes ? ' · nunca: ' + ctx.canal.restricoes : ''}` : '',
        `Proporção: ${proporcao === '9:16' ? '9:16 (capa de Shorts)' : '16:9 (vídeo longo)'}`,
        '',
        'Prompt atual:', base,
        '',
        'Tarefa:',
        '1. Reescreva o prompt em inglês, mais concreto e visual: diga exatamente o que aparece, onde fica, cores, luz e expressão. Mantenha o formato, as regras (um foco, alto contraste, sem texto pequeno, sem marcas, sem pessoas reais) e o estilo do canal. Até 120 palavras.',
        '2. Escreva a mesma versão em português do Brasil (para ChatGPT/Gemini).',
        '3. Sugira 3 textos curtos para a capa, em português, com no máximo 4 palavras cada, que provoquem sem repetir o título.',
        'Formato: {"prompt_en":"...","prompt_pt":"...","textos":["...","...","..."]}',
      ].filter(Boolean).join('\n'),
    });
    let j; try { j = typeof r.texto === 'string' ? JSON.parse(r.texto) : r.texto; } catch { throw new Error('O modelo não devolveu JSON válido. Tente de novo.'); }
    const textos = (Array.isArray(j.textos) ? j.textos : []).map((t) => limpar(t, 40)).filter(Boolean).slice(0, 3);
    if (!j.prompt_en && !j.prompt_pt) throw new Error('O modelo respondeu sem prompt. Tente de novo ou troque de modelo.');
    log('Pronto.');
    return { prompt_en: limpar(j.prompt_en, 2000), prompt_pt: limpar(j.prompt_pt, 2000), textos };
  });
}

// ---------------------------------------------------------------- Gerar aqui
function gerarAqui({ projeto: id, provedor, modelo, prompt, proporcao = '16:9', formato }) {
  return criarTarefa('Gerar thumbnail', async ({ log }) => {
    if (!id) throw new Error('Escolha um projeto para guardar a thumbnail.');
    if (!provedor) throw new Error('Escolha um gerador de imagem.');
    const texto = String(prompt || '').trim();
    if (!texto) throw new Error('O prompt está vazio.');
    await projetos.ler(id).catch(() => { throw new Error('Projeto não encontrado.'); });
    const pr = PROPORCOES[proporcao] || PROPORCOES['16:9'];
    const P = await provedores();
    const saida = await projetos.novoArquivoMidia(id, 'thumb', 'jpg');
    log(`Gerando a thumbnail ${proporcao} com ${provedor}…`);
    const r = await P.imagem({ provedor, modelo, prompt: texto.slice(0, 1800), largura: pr.largura, altura: pr.altura, saida, cfg: await cfgDe(provedor) });
    const f = FORMATOS.find((x) => x.id === formato);
    const midia = await projetos.registrarMidia(id, r.arquivo || saida, `Thumbnail${f ? ' · ' + f.nome : ''}`, { origem: provedor, prompt: texto, thumbnail: true, formato: f?.id || null, proporcao });
    const atual = await projetos.ler(id); atual.midia.push(midia); await projetos.salvar(id, atual);
    return { midia };
  });
}

async function thumbsDoProjeto(id) {
  const p = await projetos.ler(id);
  return (p.midia || []).filter((m) => m.thumbnail || /^thumb-/i.test(m.arquivo || '')).reverse();
}

// ---------------------------------------------------------------- exemplos próprios (uma imagem por formato)
// Geradas aqui (gerador grátis) com um tema de exemplo; cada uma vem com o prompt pronto para recriar no ChatGPT.
const PASTA_EX = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'thumb-exemplos');
const TEMAS_EX = ['a cidade perdida na selva', 'o polvo gigante do fundo do mar', 'o primeiro avião da história', 'a ilha que sumiu do mapa', 'o robô que aprendeu a pintar', 'o castelo abandonado na montanha', 'o meteoro que quase atingiu a Terra', 'o gato que voltou para casa depois de 10 anos'];
const temaEx = (i) => TEMAS_EX[i % TEMAS_EX.length];
async function existeEx(id) { try { await fsp.access(path.join(PASTA_EX, id + '.jpg')); return true; } catch { return false; } }
function exemploDe(f, i) { const pr = montarPrompts({ formato: f, tema: temaEx(i), proporcao: '16:9', texto: f.texto === 'opcional' || f.texto === 'central' ? (f.exemploTexto || '') : '' }); return { tema: temaEx(i), chatgpt: pr.chatgpt, ingles: pr.ingles }; }
async function formatosComExemplo() {
  return Promise.all(FORMATOS.map(async (f, i) => ({ ...f, exemplo: (await existeEx(f.id)) ? `/thumb-exemplos/${f.id}.jpg` : null, exemploPrompt: exemploDe(f, i) })));
}
function gerarExemplos({ ids, provedor = 'pollinations', modelo, refazer = false } = {}) {
  return criarTarefa('Gerar exemplos de thumbnail', async ({ log, progresso, tarefa }) => {
    await fsp.mkdir(PASTA_EX, { recursive: true });
    const P = await provedores(); const cfg = await cfgDe(provedor);
    const alvo = [];
    for (const [i, f] of FORMATOS.entries()) if ((!ids?.length || ids.includes(f.id)) && (refazer || !(await existeEx(f.id)))) alvo.push([i, f]);
    let feitas = 0;
    for (const [n, [i, f]] of alvo.entries()) {
      if (tarefa?.cancelada) break;
      progresso(n / alvo.length, `${n + 1}/${alvo.length} · ${f.nome}`);
      const saida = path.join(PASTA_EX, f.id + '.jpg');
      try { const r = await P.imagem({ provedor, modelo, prompt: `YouTube thumbnail, 16:9, ${f.cenaEn.replaceAll("{tema}", "\"" + exemploDe(f, i).tema + "\"")}, bold saturated colors, high contrast, one big focal point, dramatic lighting, no logos`.slice(0, 700), largura: 1280, altura: 720, saida, cfg }); if (r?.arquivo && r.arquivo !== saida) await fsp.copyFile(r.arquivo, saida); feitas++; log('✓ ' + f.nome); }
      catch (e) { log(`✗ ${f.nome}: ${e.message}`); }
    }
    progresso(1, 'Pronto'); return { feitas, total: alvo.length };
  });
}

// ---------------------------------------------------------------- rotas (/api/thumbnails/...)
export async function api(p, M, q, req, res) {
  if (p[0] !== 'thumbnails') return undefined;
  const r = p[1];
  if (r === 'referencias' && M === 'GET') return (await import('./referencias.mjs')).listar();
  if (r === 'ref-img' && M === 'GET') { await (await import('./referencias.mjs')).imagem(p.slice(2).map(decodeURIComponent).join('/'), res); return RESPONDIDO; }
  if (r === 'exemplos' && M === 'POST') return gerarExemplos(await lerJson(req));
  if (r === 'formatos' && !p[2] && M === 'GET') return { formatos: await formatosComExemplo(), gatilhos: GATILHOS, elementos: ELEMENTOS, nichos: NICHOS, checklist: CHECKLIST };
  if (r === 'formatos' && p[2] && M === 'GET') return formatoPorId(p[2]);
  if (r === 'checklist' && M === 'GET') return CHECKLIST;
  if (r === 'canal' && M === 'GET') { const c = await canais.ativo().catch(() => null); return c ? { nome: c.nome, paleta: c.paleta || '', fraseDeEstilo: c.fraseDeEstilo || '', nicho: c.nicho || '' } : null; }
  if (r === 'prompt' && M === 'POST') {
    const b = await lerJson(req);
    const f = formatoPorId(b.formato);
    const ctx = await contexto(b);
    return { ...montarPrompts({ formato: f, ...ctx, proporcao: b.proporcao, texto: b.texto }), tema: ctx.tema, titulo: ctx.titulo, canal: ctx.canal ? { nome: ctx.canal.nome, paleta: ctx.canal.paleta || '', fraseDeEstilo: ctx.canal.fraseDeEstilo || '' } : null };
  }
  if (r === 'melhorar' && M === 'POST') return melhorar(await lerJson(req));
  if (r === 'gerar' && M === 'POST') return gerarAqui(await lerJson(req));
  if (r === 'projeto' && p[2] && M === 'GET') return thumbsDoProjeto(p[2]);
  return undefined;
}
