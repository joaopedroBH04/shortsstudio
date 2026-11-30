// Higgsfield: API oficial (https://docs.higgsfield.ai). Geração assíncrona:
//   POST https://api.higgsfield.ai/<endpoint-id>   ->  { request_id, status_url, cancel_url }
//   GET  status_url até completed | failed | nsfw | canceled
// Autenticação: cabeçalho  Authorization: Key <id>:<segredo>
// NÃO TESTADO de verdade (sem credenciais): escrito conforme a documentação de 28/11/2026.
import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { buscar, dormir, erroHttp, existe, json, mimeDe } from './comum.mjs';

const BASE = 'https://api.higgsfield.ai';

export function autorizacao(cfg) {
  let id = String(cfg?.chaveId || '').trim();
  let seg = String(cfg?.chaveSegredo || '').trim();
  const junta = String(cfg?.chave || '').trim();          // também aceita "id:segredo" num campo só
  if ((!id || !seg) && junta.includes(':')) [id, seg] = [junta.slice(0, junta.indexOf(':')), junta.slice(junta.indexOf(':') + 1)];
  if (!id || !seg) throw new Error('Credenciais do Higgsfield ausentes. Crie uma API Key em console.higgsfield.ai e cole o Key ID e o Secret em Conexões.');
  return { Authorization: `Key ${id}:${seg}` };
}

function dica(status, corpo) {
  if (status === 401) return 'Credenciais do Higgsfield recusadas. Confira o Key ID e o Secret em Conexões.';
  if (status === 402 || /insufficient|balance|credit/i.test(corpo)) return 'Saldo insuficiente no Higgsfield. Recarregue em console.higgsfield.ai (mínimo de US$ 5).';
  if (status === 404) return 'Modelo (Endpoint ID) não encontrado ou não liberado para a sua conta. Confira em console.higgsfield.ai.';
  if (status === 422 || status === 400) return 'O Higgsfield recusou os parâmetros para este modelo.';
  return undefined;
}

/** Confere as credenciais sem gastar nada: consulta um pedido inexistente (401 = chave ruim, 404 = chave boa). */
export async function conferir(cfg) {
  const r = await buscar(`${BASE}/requests/${randomUUID()}/status`, { nome: 'Higgsfield', timeout: 30000, headers: autorizacao(cfg) });
  if (r.status === 401 || r.status === 403) throw erroHttp('Higgsfield', r.status, await r.text(), dica(r.status, ''));
  return 'credenciais aceitas';
}

/** Sobe um arquivo local para o armazenamento do Higgsfield e devolve a URL pública. */
export async function subirArquivo(cfg, arquivo) {
  if (/^https?:\/\//i.test(arquivo)) return arquivo;
  if (!(await existe(arquivo))) throw new Error(`Imagem de entrada não encontrada: ${arquivo}`);
  const tipo = mimeDe(arquivo);
  if (!/^image\/(jpeg|png|webp|gif)$/.test(tipo)) throw new Error('O Higgsfield aceita imagem JPG, PNG, WEBP ou GIF como entrada.');
  const up = await json(`${BASE}/files/generate-upload-url`, { nome: 'Higgsfield', cabecalhos: autorizacao(cfg), corpo: { content_type: tipo }, timeout: 60000, dica });
  // O envio vai direto ao armazenamento, com os cabeçalhos devolvidos e SEM as credenciais do Higgsfield.
  const r = await buscar(up.upload_url, { nome: 'o armazenamento do Higgsfield', timeout: 300000, method: 'PUT', headers: up.upload_headers || { 'Content-Type': tipo }, body: await fs.readFile(arquivo) });
  if (!r.ok) throw erroHttp('O armazenamento do Higgsfield', r.status, await r.text());
  return up.public_url;
}

/**
 * Envia o pedido e acompanha até terminar. -> resposta final (com images[] ou video).
 * onProgresso({ estado, mensagem, segundos })
 */
export async function gerar(cfg, endpointId, corpo, { onProgresso, limiteMin = 20 } = {}) {
  const cab = autorizacao(cfg);
  const caminho = String(endpointId || '').trim().replace(/^https?:\/\/api\.higgsfield\.ai/i, '').replace(/^\/+/, '');
  if (!caminho) throw new Error('Escolha um modelo do Higgsfield.');
  const ini = await json(`${BASE}/${caminho}`, { nome: 'Higgsfield', cabecalhos: { ...cab, 'Idempotency-Key': randomUUID() }, corpo, timeout: 120000, dica });
  if (!ini.status_url) throw new Error(`O Higgsfield não devolveu o endereço de acompanhamento. Resposta: ${JSON.stringify(ini).slice(0, 200)}`);
  const t0 = Date.now();
  let espera = 2000; let falhas = 0; let ultimo = '';
  for (;;) {
    const seg = Math.round((Date.now() - t0) / 1000);
    if (seg > limiteMin * 60) throw new Error(`O Higgsfield não terminou em ${limiteMin} minutos (pedido ${ini.request_id}). Veja o resultado depois em console.higgsfield.ai.`);
    await dormir(espera + Math.random() * 500);
    espera = Math.min(espera * 1.5, 10000);
    let st;
    try {
      st = await json(ini.status_url, { nome: 'Higgsfield', cabecalhos: cab, timeout: 30000, dica });
      falhas = 0;
    } catch (e) {
      // 5xx e queda de rede: tenta de novo; 401/404: para.
      if ((e.status && e.status < 500) || ++falhas > 6) throw e;
      continue;
    }
    if (st.status !== ultimo) {
      ultimo = st.status;
      const nomes = { queued: 'na fila', in_progress: 'gerando', completed: 'pronto' };
      onProgresso?.({ estado: st.status, mensagem: `Higgsfield: ${nomes[st.status] || st.status}`, segundos: seg });
    }
    if (st.status === 'completed') return st;
    if (st.status === 'nsfw') throw new Error('O Higgsfield bloqueou o pedido pela moderação de conteúdo. Mude o texto ou a imagem.');
    if (st.status === 'canceled') throw new Error('O pedido ao Higgsfield foi cancelado.');
    if (st.status === 'failed') throw new Error(`A geração no Higgsfield falhou. ${typeof st.error === 'string' ? st.error : st.error?.message || JSON.stringify(st.error || '')}`.trim());
  }
}
