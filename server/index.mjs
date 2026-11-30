// ShortsStudio: servidor local. Só escuta em 127.0.0.1.
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { PASTA_WEB, PASTA_PROJETOS, lerJson, lerCorpo, RESPONDIDO } from './util.mjs';
import * as projetos from './projetos.mjs';
import * as exportar from './exportar.mjs';
import * as gerar from './gerar.mjs';
import * as canais from './canais.mjs';

// Porta: --porta=NNNN na linha de comando, ou a variável PORTA, ou 4830.
const PORTA = Number((process.argv.find((x) => x.startsWith('--porta=')) || '').slice(8) || process.env.PORTA || 4830);

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mkv': 'video/x-matroska',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac',
  '.woff2': 'font/woff2', '.ico': 'image/x-icon',
};

// gzip quando o navegador aceita e vale a pena (catálogos de sons, curtas e prompts passam de 100 KB)
const aceitaGzip = (req) => /\bgzip\b/.test(req?.headers?.['accept-encoding'] || '');
const COMPRIMIVEL = /^(text\/|application\/json|image\/svg)/;

function json(res, obj, status = 200) {
  let b = Buffer.from(JSON.stringify(obj));
  const cab = { 'content-type': TIPOS['.json'], 'cache-control': 'no-store' };
  if (b.length > 2048 && aceitaGzip(res.req)) { b = zlib.gzipSync(b, { level: 5 }); cab['content-encoding'] = 'gzip'; cab.vary = 'accept-encoding'; }
  res.writeHead(status, { ...cab, 'content-length': b.length });
  res.end(b);
}

// Arquivo estático com suporte a Range (o vídeo precisa disso para pular no tempo).
async function servir(req, res, base, relativo, cache = 'no-cache') {
  const alvo = path.resolve(base, relativo);
  if (alvo !== base && !alvo.startsWith(base + path.sep)) return json(res, { erro: 'Caminho inválido' }, 400);
  let st;
  try { st = await fsp.stat(alvo); } catch { return json(res, { erro: 'Não encontrado' }, 404); }
  if (st.isDirectory()) return servir(req, res, base, path.join(relativo, 'index.html'), cache);
  const tipo = TIPOS[path.extname(alvo).toLowerCase()] || 'application/octet-stream';
  const cab = { 'content-type': tipo, 'accept-ranges': 'bytes', 'cache-control': cache, 'last-modified': st.mtime.toUTCString() };
  const faixa = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (faixa && st.size > 0) {
    let ini = faixa[1] === '' ? Math.max(0, st.size - Number(faixa[2])) : Number(faixa[1]);
    let fim = faixa[1] !== '' && faixa[2] !== '' ? Math.min(Number(faixa[2]), st.size - 1) : st.size - 1;
    if (ini > fim || ini >= st.size) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return res.end(); }
    res.writeHead(206, { ...cab, 'content-range': `bytes ${ini}-${fim}/${st.size}`, 'content-length': fim - ini + 1 });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(alvo, { start: ini, end: fim }).pipe(res);
  }
  // não mudou desde a última vez: o navegador usa a cópia dele (antes baixava tudo de novo a cada tela)
  const etag = `W/"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
  cab.etag = etag;
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, { etag, 'cache-control': cache }); return res.end(); }
  if (COMPRIMIVEL.test(tipo) && st.size > 1024 && aceitaGzip(req)) {
    res.writeHead(200, { ...cab, 'content-encoding': 'gzip', vary: 'accept-encoding' });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(alvo).pipe(zlib.createGzip({ level: 5 })).pipe(res);
  }
  res.writeHead(200, { ...cab, 'content-length': st.size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(alvo).pipe(res);
}

async function api(req, res, url) {
  const p = url.pathname.split('/').filter(Boolean).slice(1).map(decodeURIComponent); // sem o "api"
  const M = req.method;
  const q = url.searchParams;

  // ----- projetos -----
  if (p[0] === 'projetos') {
    if (p.length === 1 && M === 'GET') return json(res, await projetos.listar());
    if (p.length === 1 && M === 'POST') { const b = await lerJson(req); return json(res, await projetos.criar(b.nome, b.formato)); }
    const id = p[1];
    if (p.length === 2 && M === 'GET') return json(res, await projetos.ler(id));
    if (p.length === 2 && M === 'PUT') return json(res, { ok: true, alterado: (await projetos.salvar(id, await lerJson(req))).alterado });
    if (p.length === 2 && M === 'DELETE') { await (await import('./versoes.mjs')).antesDeApagar(id); /* se não der para guardar na lixeira, não apaga */ await projetos.apagar(id); return json(res, { ok: true, lixeira: true }); }
    if (p[2] === 'midia' && M === 'POST') {
      // Envio cru: o corpo é o arquivo, o nome vem na query. A tela inclui a entrada no projeto e salva.
      const destino = await projetos.gravarEnvio(id, q.get('nome') || 'arquivo', req);
      try { return json(res, await projetos.registrarMidia(id, destino, q.get('nome'))); }
      catch (e) { await fsp.rm(destino, { force: true }); throw e; }
    }
    if (p[2] === 'agentes' && M === 'GET') return json(res, await gerar.trabalhosDoProjeto(id));
    if (p[2] === 'duplicar' && M === 'POST') return json(res, await projetos.duplicar(id));
    if (p[2] === 'final' && M === 'POST') return json(res, await gerar.criarFinal(id, (await lerJson(req)).qual));
    if (p[2] === 'exportados' && M === 'GET') { let l = []; try { l = (await fsp.readdir(path.join(projetos.pastaDo(id), 'exportado'))).filter((x) => x.endsWith('.mp4')); } catch { /* nenhum */ } return json(res, l.map((x) => ({ arquivo: x, url: `/projetos/${id}/exportado/${encodeURIComponent(x)}` }))); }
    if (p[2] === 'capa' && M === 'PUT') return json(res, await projetos.gravarCapa(id, await lerCorpo(req, 4 * 1024 * 1024)));
    if (p[2] === 'exportar' && M === 'POST') return json(res, await exportar.iniciar(id, await lerJson(req)));
  }
  if (p[0] === 'exportar') {
    if (p[2] === 'quadro' && M === 'POST') return json(res, await exportar.quadro(p[1], await lerCorpo(req, 64 * 1024 * 1024)));
    if (p[2] === 'v' && M === 'GET') return servir(req, res, path.dirname(path.dirname(exportar.arquivoDeQuadro(p[1], p[3], p[4]))), path.join(String(Number(p[3]) | 0), path.basename(exportar.arquivoDeQuadro(p[1], p[3], p[4]))), 'no-store');
    if (p[2] === 'fim' && M === 'POST') { const r = await exportar.terminar(p[1]); import('./versoes.mjs').then((v) => v.salvarVersao(r.projeto, { tipo: 'exportado', mudanca: 'Vídeo exportado', video: r.arquivo })).catch((e) => console.error('Versão da exportação:', e.message)); return json(res, r); }
    if (p[2] === 'cancelar' && M === 'POST') return json(res, exportar.cancelar(p[1]));
  }

  // ----- conexões -----
  if (p[0] === 'conexoes') {
    if (p.length === 1 && M === 'GET') return json(res, await gerar.listarConexoes());
    if (p[1] === 'padroes' && M === 'PUT') return json(res, await gerar.salvarPadroes(await lerJson(req)));
    if (p.length === 2 && M === 'PUT') return json(res, await gerar.salvarConexao(p[1], await lerJson(req)));
    if (p[2] === 'instalar' && M === 'POST') return json(res, gerar.instalarConexao(p[1]));
    if (p[2] === 'entrar' && M === 'POST') return json(res, await gerar.entrarConexao(p[1]));
    if (p[2] === 'testar' && M === 'POST') return json(res, await gerar.testarConexao(p[1]));
    if (p[2] === 'vozes' && M === 'GET') { const P = await gerar.provedores(); return json(res, await P.vozes(p[1], await gerar.cfgDe(p[1]))); }
    if (p[2] === 'modelos' && M === 'GET') {
      const P = await gerar.provedores();
      const reserva = P.CATALOGO.find((x) => x.id === p[1])?.modelos || [];
      if (!P.modelos) return json(res, reserva);
      try { const l = await P.modelos(p[1], await gerar.cfgDe(p[1])); return json(res, l?.length ? l : reserva); } catch { return json(res, reserva); }
    }
  }

  // ----- geração -----
  if (p[0] === 'gerar' && M === 'POST') {
    const b = await lerJson(req);
    if (p[1] === 'agente') return json(res, await gerar.gerarAgente(b));
    const f = { ideias: gerar.gerarIdeias, roteiro: gerar.gerarRoteiro, cenas: gerar.gerarCenas, voz: gerar.gerarVoz, imagem: gerar.gerarImagem, video: gerar.gerarVideo, agente: gerar.gerarAgente, fala: gerar.gerarFala, legenda: gerar.gerarLegenda, acervo: gerar.baixarAcervo, buscas: gerar.gerarBuscas, publicacao: gerar.gerarPublicacao, edicao: gerar.gerarEdicao, publicar: gerar.publicar, cortes: gerar.gerarCortes, 'cortes-link': gerar.baixarFonteCortes, 'narracao-pronta': gerar.narracaoPronta }[p[1]];
    if (f) return json(res, f(b));
  }
  if (p[0] === 'analisar' && p[1] === 'silencio' && M === 'POST') return json(res, await gerar.analisarSilencio(await lerJson(req)));
  if (p[0] === 'acervo' && p[1] === 'buscar' && M === 'POST') return json(res, await gerar.buscarAcervo(await lerJson(req)));
  // Módulos das telas: cada um responde às próprias rotas (/api/pesquisa/..., /api/assets/...).
  if (['pesquisa', 'assets', 'thumbnails', 'prompts', 'sons', 'clacky', 'motion', 'versoes'].includes(p[0])) {
    const mod = await import(`./${p[0]}.mjs`);
    const v = await mod.api(p, M, q, req, res);
    if (v === RESPONDIDO) return;
    if (v !== undefined) return json(res, v);
  }
  if (p[0] === 'cortes') {
    if (p[1] === 'fonte' && M === 'POST') return json(res, await gerar.receberFonteCortes(q.get('nome') || 'video.mp4', req));
    if (p.length === 1 && M === 'GET') return json(res, await gerar.listarLotesCortes());
    if (p.length === 2 && M === 'GET') return json(res, await gerar.lerLoteCortes(p[1]));
  }
  if (p[0] === 'gerar' && p[1] === 'auto-retomar' && M === 'POST') return json(res, await gerar.autoRetomar(await lerJson(req)));
  // Diagnóstico: inicia o Claude Code do mesmo jeito que a animação, com um pedido mínimo, e conta o que aconteceu.
  if (p[0] === 'diagnostico' && p[1] === 'agente' && M === 'POST') {
    const sa = await import('./agenteSolto.mjs');
    const { PASTA_DADOS } = await import('./util.mjs');
    const pasta = path.join(PASTA_DADOS, 'teste', 'diag-agente-' + Date.now());
    await fsp.mkdir(pasta, { recursive: true });
    const linhas = [];
    try {
      await sa.iniciarAgente({ pasta, prompt: 'Responda só com a palavra: ok', cfg: { modelo: 'haiku' } });
      const r = await sa.acompanharAgente(pasta, (l) => linhas.push(l));
      let erros = ''; try { erros = (await fsp.readFile(path.join(pasta, 'agente-erros.log'), 'utf8')).slice(0, 800); } catch { /* sem erros */ }
      return json(res, { ok: !!r.ok, erro: r.erro || '', linhas, erros, pasta });
    } catch (e) { return json(res, { ok: false, erro: e.message, linhas, pasta }); }
  }
  if (p[0] === 'prompts-estilo') { const v = await (await import('./promptsEstilo.mjs')).api(p, M, q, req, lerJson); if (v !== undefined) return json(res, v); }
  if (p[0] === 'cenas') { const v = await (await import('./cenas.mjs')).api(p, M, q, req); if (v !== undefined) return json(res, v); }
  if (p[0] === 'prompts-mae') { const v = await (await import('./promptsMae.mjs')).api(p, M, q, req, lerJson); if (v !== undefined) return json(res, v); }
  // ShortsStudio no Claude Code: tokens de aparelho, MCP, uso de tokens e instalação (server/claudeCode.mjs).
  if (['aparelhos', 'mcp', 'uso', 'claude-mcp'].includes(p[0])) { const v = await (await import('./claudeCode.mjs')).api(p, M, q, req); if (v !== undefined) return json(res, v); }
  if (p[0] === 'canais') {
    if (p.length === 1 && M === 'GET') return json(res, await canais.listar());
    if (p.length === 1 && M === 'POST') return json(res, await canais.salvar(await lerJson(req)));
    if (p[2] === 'ativar' && M === 'POST') return json(res, await canais.ativar(p[1]));
    if (p.length === 2 && M === 'DELETE') return json(res, await canais.apagar(p[1]));
  }
  if (p[0] === 'skills' && M === 'GET') return json(res, await canais.skills());
  if (p[0] === 'ambiente' && M === 'GET') return json(res, await canais.ambiente());
  if (p[0] === 'postiz') {
    if (p[1] === 'canais' && M === 'GET') return json(res, await gerar.postizCanais());
    if (p[1] === 'publicados' && M === 'GET') return json(res, await gerar.postizPublicados(q.get('dias')));
    if (p[1] === 'importar' && M === 'POST') return json(res, gerar.importarDoPostiz(await lerJson(req)));
  }
  if (p[0] === 'metricas') {
    if (p.length === 1 && M === 'GET') return json(res, await gerar.listarMetricas());
    if (p.length === 1 && M === 'POST') return json(res, await gerar.adicionarMetrica(await lerJson(req)));
    if (p[1] === 'atualizar' && M === 'POST') return json(res, gerar.atualizarMetricas());
    if (p[1] === 'canal' && M === 'POST') return json(res, gerar.importarCanal(await lerJson(req)));
    if (p.length === 2 && M === 'PUT') return json(res, await gerar.anotarMetrica(p[1], await lerJson(req)));
    if (p.length === 2 && M === 'DELETE') return json(res, await gerar.removerMetrica(p[1]));
  }
  if (p[0] === 'requisitos' && p[1] === 'consertar' && M === 'POST') return json(res, gerar.consertarRequisito(await lerJson(req)));
  if (p[0] === 'requisitos' && M === 'POST') return json(res, await gerar.verRequisitos(await lerJson(req)));
  if (p[0] === 'tarefas') {
    if (p.length === 2 && M === 'GET') return json(res, gerar.verTarefa(p[1], Number(q.get('desde') || 0)));
    if (p[2] === 'cancelar' && M === 'POST') return json(res, gerar.cancelarTarefa(p[1]));
  }

  json(res, { erro: 'Rota não encontrada' }, 404);
}

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (url.pathname.startsWith('/projetos/')) {
      // Só as pastas de mídia e de exportados ficam visíveis: /projetos/<id>/(midia|exportado)/<arquivo>
      const partes = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
      if (partes.length !== 4 || !['midia', 'exportado'].includes(partes[2])) return json(res, { erro: 'Não encontrado' }, 404);
      return await servir(req, res, PASTA_PROJETOS, path.join(partes[1], partes[2], partes[3]), 'private, max-age=3600');
    }
    if (url.pathname.startsWith('/versoes/')) {
      // Depósito de versões: /versoes/objetos/<sha><ext> e /versoes/<projeto>/desenhos/<arquivo>.png
      const partes = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
      const ok = (partes.length === 3 && partes[1] === 'objetos' && /^[0-9a-f]{64}.[a-z0-9]{1,5}$/.test(partes[2])) || (partes.length === 4 && partes[2] === 'desenhos' && /^[a-z0-9]{6,16}$/.test(partes[1]) && /^[a-z0-9]{8}.png$/.test(partes[3]));
      if (!ok) return json(res, { erro: 'Não encontrado' }, 404);
      return await servir(req, res, path.join(PASTA_PROJETOS, '..', 'data', 'versoes'), path.join(...partes.slice(1)), 'private, max-age=31536000, immutable');
    }
    return await servir(req, res, PASTA_WEB, decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html');
  } catch (e) {
    if (!res.headersSent) json(res, { erro: e?.message || String(e) }, e?.status || 500);
    else res.destroy();
  }
});

servidor.listen(PORTA, '127.0.0.1', () => {
  console.log(`ShortsStudio em http://localhost:${PORTA}`);
  gerar.aquecerConexoes(); // confere as assinaturas já ao subir
  gerar.religarAgentes().then((n) => { if (n) console.log(`${n} animação(ões) por código continuam rodando: voltei a acompanhar.`); }).catch(() => {});
});

// Ao fechar, encerra o motor Python (Kokoro/Whisper) que os provedores deixam vivo.
for (const sinal of ['SIGINT', 'SIGTERM']) process.on(sinal, async () => {
  try { const P = await gerar.provedores(); P.desligarMotor?.(); } catch { /* nada a encerrar */ }
  process.exit(0);
});
