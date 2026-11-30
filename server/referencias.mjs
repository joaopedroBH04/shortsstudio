// Referências de thumbnail do usuário: a pasta que ele mesmo baixou (padrão F:\pure\RetentionLab-Thumbnails,
// ou SHORTS_REFS_THUMBS). Lida no lugar, sem copiar nada para o programa: é material de terceiros para consulta
// pessoal e não vai junto se o programa for compartilhado. Cada formato ganha um prompt nosso para recriar no ChatGPT.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

const BASE = path.resolve(process.env.SHORTS_REFS_THUMBS || 'F:/pure/RetentionLab-Thumbnails');
const PT = {
  tipos: { Face: 'rosto', Text: 'texto', Person: 'pessoa', Object: 'objeto', Animal: 'animal', Arrow: 'seta', Icon: 'ícone', Number: 'número', Background: 'cenário', Chart: 'gráfico', Food: 'comida', Building: 'construção', Puzzle: 'quebra-cabeça', Logo: 'logo', Circle: 'círculo', Screenshot: 'captura de tela' },
  atencao: { Clarity: 'Clareza', Emotion: 'Emoção', Intrigue: 'Curiosidade', Anticipation: 'Expectativa', Progression: 'Progressão', Conflict: 'Conflito' },
  nichos: { Education: 'Educação', Entertainment: 'Entretenimento' },
};

let cache = null;
const lerJsonLocal = (nome) => { try { return JSON.parse(fs.readFileSync(new URL('./' + nome, import.meta.url), 'utf8')); } catch { return null; } };
const TRAD = lerJsonLocal('referencias-pt.json') || {};      // nome e descrição em português
const EXTRA = lerJsonLocal('referencias-extra.json') || {};  // canal, views e título de cada exemplo + por que funciona
async function mapa() {
  if (cache) return cache;
  const m = JSON.parse(await fsp.readFile(path.join(BASE, 'MAPA-PARA-CLAUDE.json'), 'utf8'));
  cache = m; return m;
}

/** Prompt (nosso) para recriar a composição com o tema do usuário; {TEMA} é trocado na tela. */
function promptDe(f) {
  const pt = TRAD[f.n];
  const tipos = (f.tags?.tipos || []).map((t) => PT.tipos[t] || t).join(', ');
  const at = (f.tags?.atencao || []).map((a) => PT.atencao[a] || a).join(' e ');
  const temRosto = (f.tags?.tipos || []).some((t) => t === 'Face' || t === 'Person');
  return [
    `Crie uma thumbnail para YouTube (16:9, 1280x720) no formato "${pt?.[0] || f.title}".`,
    'Assunto do vídeo: {TEMA}.',
    `Composição: ${pt?.[1] || f.composicao?.descricao || ''}`,
    tipos ? `Elementos principais: ${tipos}.` : '',
    at ? `O que ela tem que provocar: ${at}.` : '',
    'Regras:',
    '- Um único ponto focal grande, alto contraste, cores saturadas, luz forte.',
    '- Texto com no máximo 4 palavras, fonte grossa e legível no celular (se o formato pedir texto).',
    temRosto ? '- Use uma pessoa fictícia (nada de rosto de gente real ou famosa), com expressão bem marcada.' : '',
    '- Sem logos, marcas d\'água ou marcas reais; deixe o canto inferior direito livre (duração do vídeo).',
  ].filter(Boolean).join('\n');
}

export async function listar() {
  let m;
  try { m = await mapa(); } catch { return { disponivel: false, pasta: BASE, formatos: [] }; }
  const url = (arq) => '/api/thumbnails/ref-img/' + arq.split('/').map(encodeURIComponent).join('/');
  return {
    disponivel: true, pasta: BASE, fonte: m.fonte,
    formatos: m.formatos.map((f) => ({
      n: f.n, id: 'ref-' + f.n, titulo: TRAD[f.n]?.[0] || f.title, original: f.title, descricao: TRAD[f.n]?.[1] || f.composicao?.descricao || '',
      porque: (() => { const e = (EXTRA.formatos || []).find((x) => x.n === f.n); return e ? (EXTRA.porque?.[e.porque] || e.porque) : ''; })(),
      imagem: f.composicao?.file ? url(f.composicao.file) : null,
      exemplos: (f.live_examples || []).map((e, i) => { const x = (EXTRA.formatos || []).find((y) => y.n === f.n)?.ex?.[i] || []; return { src: url(e.file), canal: x[0] || '', views: x[1] || '', titulo: x[2] || '' }; }),
      tipos: (f.tags?.tipos || []).map((t) => PT.tipos[t] || t), atencao: (f.tags?.atencao || []).map((a) => PT.atencao[a] || a),
      nichos: (f.tags?.nichos || []).map((x) => PT.nichos[x] || x), elementos: f.tags?.elementos || null,
      prompt: promptDe(f),
    })),
  };
}

/** Serve uma imagem da pasta (só .jpg/.png/.webp, só dentro da pasta). */
export async function imagem(rel, res) {
  const alvo = path.resolve(BASE, rel);
  if (!alvo.startsWith(BASE + path.sep) || !/\.(jpe?g|png|webp)$/i.test(alvo)) { res.writeHead(400); return res.end(); }
  let buf; try { buf = await fsp.readFile(alvo); } catch { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': /\.png$/i.test(alvo) ? 'image/png' : /\.webp$/i.test(alvo) ? 'image/webp' : 'image/jpeg', 'cache-control': 'private, max-age=86400', 'content-length': buf.length });
  res.end(buf);
}
