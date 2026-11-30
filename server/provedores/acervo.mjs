// Acervo: fotos e vídeos prontos e gratuitos (Pexels e Pixabay) para ilustrar as cenas.
// NÃO TESTADO de verdade (sem chave): conforme pexels.com/api/documentation e pixabay.com/api/docs.
import { provedor as acharProvedor } from './catalogo.mjs';
import { baixarPara, exigir, json } from './comum.mjs';

const ALVO = 1080;                                   // lado menor desejado do arquivo
const ladoMenor = (a) => Math.min(a.largura || 0, a.altura || 0);
/** Escolhe a variante com o lado menor mais perto de 1080 (no empate, a maior). */
function maisPerto(variantes) {
  return variantes.filter((v) => v.url).sort((a, b) => Math.abs(ladoMenor(a) - ALVO) - Math.abs(ladoMenor(b) - ALVO) || ladoMenor(b) - ladoMenor(a))[0];
}
function combina(largura, altura, orientacao) {
  if (!orientacao || !largura || !altura) return true;
  const p = largura / altura;
  if (orientacao === 'vertical') return p < 0.9;
  if (orientacao === 'horizontal') return p > 1.1;
  return p >= 0.9 && p <= 1.1;
}

async function pexels({ busca, tipo, orientacao, quantidade, cfg }) {
  const cabecalhos = { Authorization: exigir(cfg, 'chave', 'Pexels') };      // a Pexels usa a chave pura, sem "Bearer"
  const q = new URLSearchParams({ query: busca, per_page: String(Math.min(80, quantidade)), locale: 'pt-BR' });
  const ori = { vertical: 'portrait', horizontal: 'landscape', quadrado: 'square' }[orientacao];
  if (ori) q.set('orientation', ori);
  if (tipo === 'video') {
    const r = await json(`https://api.pexels.com/v1/videos/search?${q}`, { nome: 'Pexels', cabecalhos, timeout: 30000 });
    return (r.videos || []).map((v) => {
      const arq = maisPerto((v.video_files || []).filter((f) => f.file_type === 'video/mp4' && f.quality !== 'hls')
        .map((f) => ({ url: f.link, largura: f.width, altura: f.height })));
      return arq && { id: `pexels-${v.id}`, url: arq.url, previa: v.image, largura: arq.largura, altura: arq.altura, duracao: v.duration, autor: v.user?.name || '', pagina: v.url };
    }).filter(Boolean);
  }
  const r = await json(`https://api.pexels.com/v1/search?${q}`, { nome: 'Pexels', cabecalhos, timeout: 30000 });
  return (r.photos || []).map((f) => ({
    id: `pexels-${f.id}`, url: f.src?.large2x || f.src?.original, previa: f.src?.medium || f.src?.small,
    largura: f.width, altura: f.height, duracao: 0, autor: f.photographer || '', pagina: f.url,
  }));
}

async function pixabay({ busca, tipo, orientacao, quantidade, cfg }) {
  const q = new URLSearchParams({ key: exigir(cfg, 'chave', 'Pixabay'), q: busca.slice(0, 100), lang: 'pt', safesearch: 'true' });
  const dica = (status) => (status === 400 ? 'Chave do Pixabay inválida ou busca recusada. Confira a chave em Conexões.' : undefined);
  if (tipo === 'video') {
    // A busca de vídeo do Pixabay não tem filtro de orientação: pede mais resultados e filtra pelo tamanho.
    q.set('per_page', String(Math.min(200, Math.max(3, orientacao ? quantidade * 5 : quantidade))));
    const r = await json(`https://pixabay.com/api/videos/?${q}`, { nome: 'Pixabay', timeout: 30000, dica });
    return (r.hits || []).map((v) => {
      const vars = Object.values(v.videos || {}).map((x) => ({ url: x.url, largura: x.width, altura: x.height, previa: x.thumbnail }));
      const arq = maisPerto(vars);
      return arq && { id: `pixabay-${v.id}`, url: arq.url, previa: arq.previa || vars.find((x) => x.previa)?.previa || '', largura: arq.largura, altura: arq.altura, duracao: v.duration, autor: v.user || '', pagina: v.pageURL };
    }).filter((a) => a && combina(a.largura, a.altura, orientacao)).slice(0, quantidade);
  }
  q.set('image_type', 'photo');
  if (orientacao === 'vertical' || orientacao === 'horizontal') q.set('orientation', orientacao);
  q.set('per_page', String(Math.min(200, Math.max(3, orientacao === 'quadrado' ? quantidade * 5 : quantidade))));
  const r = await json(`https://pixabay.com/api/?${q}`, { nome: 'Pixabay', timeout: 30000, dica });
  return (r.hits || []).map((f) => ({
    // largeImageURL tem no máximo 1280 px no lado maior (o original só vem com acesso completo da API).
    id: `pixabay-${f.id}`, url: f.fullHDURL || f.largeImageURL, previa: f.webformatURL || f.previewURL,
    largura: f.imageWidth, altura: f.imageHeight, duracao: 0, autor: f.user || '', pagina: f.pageURL,
  })).filter((a) => combina(a.largura, a.altura, orientacao === 'quadrado' ? 'quadrado' : null)).slice(0, quantidade);
}

/**
 * Busca fotos ou vídeos gratuitos.
 * -> [{ id, url, previa, largura, altura, duracao, autor, pagina }]
 */
export async function acervo({ provedor, busca, tipo = 'video', orientacao = 'vertical', quantidade = 10, cfg = {} } = {}) {
  acharProvedor(provedor, 'acervo');
  const termo = String(busca || '').trim();
  if (!termo) throw new Error('Digite o que procurar no acervo.');
  if (tipo !== 'video' && tipo !== 'imagem') throw new Error('Tipo de acervo inválido: use "video" ou "imagem".');
  const n = Math.min(80, Math.max(1, Math.round(Number(quantidade) || 10)));
  const args = { busca: termo, tipo, orientacao, quantidade: n, cfg };
  return provedor === 'pexels' ? pexels(args) : pixabay(args);
}

/** Baixa um arquivo http/https para `saida` (segue redirecionamento, limite de 300 MB). -> { arquivo, bytes, tipo } */
export async function baixar({ url, saida } = {}) {
  if (!url) throw new Error('Faltou o endereço para baixar.');
  if (!saida) throw new Error('Faltou o caminho de saída do download.');
  return baixarPara(String(url), saida, { limiteMB: 300 });
}

/** Confere a chave com uma busca mínima. */
export async function conferirAcervo(id, cfg) {
  const r = await acervo({ provedor: id, busca: 'natureza', tipo: 'imagem', orientacao: null, quantidade: 3, cfg });
  return `chave válida (${r.length} resultados de teste)`;
}
