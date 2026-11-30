// Ponte com o Postiz (agendador de redes sociais, github.com/gitroomhq/postiz-app) pela API pública dele.
// Este programa só CHAMA a API por HTTP: nenhum código do Postiz foi copiado.
// Escrito pela documentação (docs.postiz.com/public-api, 28/11/2026); NÃO testado contra um Postiz de verdade.
import fs from 'node:fs';
import path from 'node:path';

function base(cfg) {
  const url = String(cfg?.url || '').trim().replace(/\/+$/, '') || 'https://api.postiz.com/public/v1';
  const chave = String(cfg?.chave || '').trim();
  if (!chave) throw new Error('Falta a chave do Postiz. Em Conexões, cole a chave (Settings → Developers → Public API) no cartão do Postiz.');
  if (!/^https?:\/\//.test(url)) throw new Error('O endereço do Postiz precisa começar com http ou https.');
  return { url: /\/public\/v1$/.test(url) ? url : url + '/public/v1', chave };
}

async function chamar(cfg, caminho, { metodo = 'GET', corpo, form, limite = 60000 } = {}) {
  const { url, chave } = base(cfg);
  let r;
  try {
    r = await fetch(url + caminho, { method: metodo, signal: AbortSignal.timeout(limite),
      headers: { Authorization: chave, ...(corpo ? { 'content-type': 'application/json' } : {}) }, body: form || (corpo ? JSON.stringify(corpo) : undefined) });
  } catch { throw new Error('Não consegui falar com o Postiz em ' + url + '. Ele está aberto?'); }
  const texto = await r.text(); let j = null; try { j = JSON.parse(texto); } catch { /* não é JSON */ }
  if (!r.ok) {
    if (r.status === 401 || r.status === 403) throw new Error('O Postiz recusou a chave. Gere outra em Settings → Developers → Public API.');
    if (r.status === 429) throw new Error('Limite de publicações por hora do Postiz atingido. Tente mais tarde.');
    throw new Error(`O Postiz respondeu ${r.status}: ${String(j?.message || j?.error || texto).slice(0, 200)}`);
  }
  return j;
}

export async function testar(cfg) {
  const l = await chamar(cfg, '/integrations');
  return { ok: true, detalhe: `Conectado. ${l.length} canal(is): ${l.map((c) => `${c.name} (${c.identifier})`).join(', ') || 'nenhum ainda; conecte as redes dentro do Postiz'}.` };
}

export async function canais(cfg) {
  return (await chamar(cfg, '/integrations')).filter((c) => !c.disabled).map((c) => ({ id: c.id, nome: c.name, rede: c.identifier, foto: c.picture }));
}

// Configuração mínima que cada rede exige para um vídeo vertical curto.
function ajustes(rede, { titulo, feitoComIA }) {
  if (rede === 'youtube') return { __type: 'youtube', title: String(titulo).slice(0, 100) || 'Short', type: 'public', selfDeclaredMadeForKids: 'no', tags: [], made_with_ai: !!feitoComIA };
  if (rede === 'tiktok') return { __type: 'tiktok', title: String(titulo).slice(0, 90), privacy_level: 'PUBLIC_TO_EVERYONE', duet: true, stitch: true, comment: true, autoAddMusic: 'no', brand_content_toggle: false, brand_organic_toggle: false, video_made_with_ai: !!feitoComIA, content_posting_method: 'DIRECT_POST' };
  if (rede === 'instagram' || rede === 'instagram-standalone') return { __type: rede, post_type: 'post', collaborators: [], made_with_ai: !!feitoComIA };
  return { __type: rede };
}

/** Envia o MP4 e cria o post (agora ou agendado) nos canais escolhidos. */
export async function publicar(cfg, { arquivo, canais: escolhidos, titulo, descricao, quando, feitoComIA = true }, log = () => {}, progresso = () => {}) {
  if (!escolhidos?.length) throw new Error('Escolha pelo menos um canal.');
  if (!fs.existsSync(arquivo)) throw new Error('Não achei o MP4 exportado.');
  progresso(0.1, 'Enviando o vídeo ao Postiz');
  log('Enviando o vídeo ao Postiz…');
  const form = new FormData();
  form.append('file', await fs.openAsBlob(arquivo, { type: 'video/mp4' }), path.basename(arquivo));
  let midia = await chamar(cfg, '/upload', { metodo: 'POST', form, limite: 600000 });
  // Vídeo pode ficar "processing": espera ficar pronto (até 5 min).
  for (let i = 0; midia.status === 'processing' && i < 60; i++) {
    progresso(0.4, 'O Postiz está processando o vídeo'); await new Promise((r) => setTimeout(r, 5000));
    const st = await chamar(cfg, `/media/${midia.id}/status`); midia = { ...midia, ...st };
    if (st.status === 'failed') throw new Error('O Postiz não conseguiu processar o vídeo: ' + (st.error || 'sem detalhe'));
  }
  progresso(0.75, 'Criando a publicação');
  const todos = await canais(cfg);
  const data = quando ? new Date(quando) : new Date();
  if (isNaN(data)) throw new Error('Data de agendamento inválida.');
  const corpo = {
    type: quando ? 'schedule' : 'now', date: data.toISOString(), shortLink: false, tags: [],
    posts: escolhidos.map((id) => { const c = todos.find((x) => x.id === id); if (!c) throw new Error('Canal não encontrado no Postiz: ' + id);
      return { integration: { id }, value: [{ content: String(descricao || titulo || ''), image: [{ id: midia.id, path: midia.path }] }], settings: ajustes(c.rede, { titulo, feitoComIA }) }; }),
  };
  const r = await chamar(cfg, '/posts', { metodo: 'POST', corpo });
  log(`${r.length} publicação(ões) ${quando ? 'agendada(s) para ' + data.toLocaleString('pt-BR') : 'enviada(s)'}.`);
  return { posts: r, quando: data.getTime(), agendado: !!quando };
}

/** Posts publicados nos últimos dias, com os números de cada um. */
export async function publicados(cfg, dias = 30, log = () => {}, progresso = () => {}) {
  const fim = new Date(), ini = new Date(Date.now() - dias * 864e5);
  const r = await chamar(cfg, `/posts?startDate=${encodeURIComponent(ini.toISOString())}&endDate=${encodeURIComponent(fim.toISOString())}`);
  const lista = (r.posts || []).filter((p) => p.state === 'PUBLISHED' && p.releaseURL);
  const saida = [];
  for (const [i, p] of lista.entries()) {
    progresso(i / Math.max(1, lista.length), `Lendo ${i + 1} de ${lista.length} publicações`);
    let nums = {};
    try {
      const a = await chamar(cfg, `/analytics/post/${p.id}?date=${dias <= 7 ? 7 : 30}`);
      for (const serie of a || []) { const v = Number(serie.data?.at(-1)?.total); if (isFinite(v)) nums[String(serie.label).toLowerCase()] = v; }
    } catch (e) { log(`Sem números para "${String(p.content).slice(0, 30)}": ${e.message}`); }
    saida.push({ postId: p.id, url: p.releaseURL, rede: p.integration?.providerIdentifier, canal: p.integration?.name, titulo: p.settings?.title || String(p.content || '').replace(/<[^>]+>/g, '').slice(0, 80), publicado: Date.parse(p.publishDate) || null,
      views: nums.views ?? null, likes: nums.likes ?? null, comentarios: nums.comments ?? null, compartilhamentos: nums.shares ?? null });
  }
  return saida;
}
