// Modelos prontos de legenda, no espírito dos editores de celular. Cada um só troca estilo: as palavras e os tempos ficam.
// `texto` vira clip.texto e `legenda` é mesclado em clip.legenda. Tamanhos são frações da largura do vídeo.

export const MODELOS_LEGENDA = [
  { id: 'classico', nome: 'Clássico', dica: 'Branco com contorno, destaque amarelo',
    texto: { fonte: 'Luckiest Guy', tam: 0.096, cor: '#ffffff', contorno: 0.1, corContorno: '#000000', caixaAlta: true },
    legenda: { porVez: 2, corDestaque: '#ffd60a', entrada: 'pop' } },
  { id: 'karaoke', nome: 'Karaokê', dica: 'A palavra falada fica verde',
    texto: { fonte: 'Montserrat', peso: 900, tam: 0.082, cor: '#ffffff', contorno: 0.09, corContorno: '#000000', caixaAlta: true },
    legenda: { porVez: 3, corAtiva: '#39ff7a', corDestaque: '#39ff7a', entrada: 'nenhuma' } },
  { id: 'caixa', nome: 'Caixa', dica: 'Caixa colorida atrás da palavra falada',
    texto: { fonte: 'Montserrat', peso: 900, tam: 0.08, cor: '#ffffff', contorno: 0.07, corContorno: '#000000', caixaAlta: true },
    legenda: { porVez: 3, fundoAtiva: '#7c3aed', corSobreFundo: '#ffffff', semContornoNoFundo: true, corDestaque: '#ffd60a', entrada: 'nenhuma', espaco: 1.25 } },
  { id: 'marca-texto', nome: 'Marca-texto', dica: 'Amarelo atrás, letra preta',
    texto: { fonte: 'Anton', tam: 0.094, cor: '#ffffff', contorno: 0.06, corContorno: '#000000', caixaAlta: true },
    legenda: { porVez: 2, fundoAtiva: '#ffd60a', corSobreFundo: '#111111', semContornoNoFundo: true, corDestaque: '#ffd60a', entrada: 'pop', espaco: 1.3 } },
  { id: 'uma', nome: 'Uma por vez', dica: 'Uma palavra gigante com mola',
    texto: { fonte: 'Anton', tam: 0.15, cor: '#ffffff', contorno: 0.08, corContorno: '#000000', caixaAlta: true },
    legenda: { porVez: 1, corDestaque: '#ff3b4e', entrada: 'mola', inclina: 3 } },
  { id: 'pulo', nome: 'Pulo', dica: 'A palavra falada cresce',
    texto: { fonte: 'Luckiest Guy', tam: 0.086, cor: '#ffffff', contorno: 0.1, corContorno: '#000000', caixaAlta: true },
    legenda: { porVez: 3, escalaAtiva: 1.22, corAtiva: '#ffd60a', corDestaque: '#ff7a1a', entrada: 'nenhuma', espaco: 1.2 } },
  { id: 'neon', nome: 'Neon', dica: 'Brilho colorido, sem contorno',
    texto: { fonte: 'Montserrat', peso: 900, tam: 0.084, cor: '#e8fbff', contorno: 0, brilho: 34, corBrilho: '#22d3ee', caixaAlta: true },
    legenda: { porVez: 2, corAtiva: '#ff4dd8', corDestaque: '#ff4dd8', entrada: 'fade' } },
  { id: 'maquina', nome: 'Máquina de escrever', dica: 'As palavras vão aparecendo',
    texto: { fonte: 'Consolas', peso: 700, tam: 0.062, cor: '#ffffff', contorno: 0.05, corContorno: '#000000', sombra: 10 },
    legenda: { porVez: 5, revela: true, corDestaque: '#7dd3fc', entrada: 'nenhuma', tiraPontuacao: false } },
  { id: 'faixa', nome: 'Faixa', dica: 'Tarja escura atrás do texto',
    texto: { fonte: 'Nunito', peso: 900, tam: 0.066, cor: '#ffffff', contorno: 0 },
    legenda: { porVez: 5, fundoGrupo: '#000000c8', corDestaque: '#ffd60a', apagaFutura: 0.45, entrada: 'sobe', tiraPontuacao: false } },
  { id: 'minimal', nome: 'Minimalista', dica: 'Pequena, minúscula, sombra leve',
    texto: { fonte: 'Montserrat', peso: 700, tam: 0.056, cor: '#ffffff', contorno: 0, sombra: 16, minuscula: true },
    legenda: { porVez: 4, corDestaque: '#ffffff', apagaFutura: 0.5, entrada: 'fade' } },
  { id: 'gradiente', nome: 'Degradê', dica: 'Letra em degradê quente',
    texto: { fonte: 'Anton', tam: 0.11, cor: '#ffffff', gradiente: ['#fff36b', '#ff5a1f'], contorno: 0.09, corContorno: '#1a0b00', caixaAlta: true },
    legenda: { porVez: 2, corDestaque: '#ffffff', entrada: 'pop' } },
  { id: 'cinema', nome: 'Cinema', dica: 'Serifada, elegante, sem pulo',
    texto: { fonte: 'Cinzel', peso: 700, tam: 0.064, cor: '#f6ead2', contorno: 0.035, corContorno: '#0b0b0b', sombra: 12, caixaAlta: true },
    legenda: { porVez: 4, corDestaque: '#e2b24a', entrada: 'fade', tiraPontuacao: false } },
  { id: 'sistema', nome: 'Sistema (jogo)', dica: 'Ciano com brilho, para janelas de status',
    texto: { fonte: 'Consolas', peso: 700, tam: 0.064, cor: '#5ee6ff', contorno: 0.04, corContorno: '#04222b', brilho: 18, corBrilho: '#22d3ee', caixaAlta: true },
    legenda: { porVez: 4, fundoGrupo: '#031a22d0', corDestaque: '#ffffff', revela: true, entrada: 'nenhuma' } },
];

// Campos de estilo que um modelo controla (limpos antes de aplicar outro, para um não vazar no próximo).
const CAMPOS_LEGENDA = ['porVez', 'corDestaque', 'corAtiva', 'entrada', 'pop', 'inclina', 'fundoGrupo', 'raioFundo', 'fundoAtiva', 'corSobreFundo', 'semContornoNoFundo', 'escalaAtiva', 'revela', 'apagaFutura', 'espaco', 'tiraPontuacao'];

export function aplicarModeloLegenda(clip, id, W = 1080) {
  const m = MODELOS_LEGENDA.find((x) => x.id === id);
  if (!m || clip.tipo !== 'legenda') return false;
  const t = m.texto;
  clip.texto = { fonte: t.fonte, peso: t.peso, tamanho: Math.round(W * t.tam), cor: t.cor, contorno: Math.round(W * t.tam * (t.contorno || 0)), corContorno: t.corContorno || '#000000',
    caixaAlta: !!t.caixaAlta, minuscula: !!t.minuscula, sombra: t.sombra || 0, brilho: t.brilho || 0, corBrilho: t.corBrilho, gradiente: t.gradiente };
  for (const k of CAMPOS_LEGENDA) delete clip.legenda[k];
  Object.assign(clip.legenda, m.legenda);
  clip.legenda.modelo = id;
  delete clip._g;
  return true;
}
