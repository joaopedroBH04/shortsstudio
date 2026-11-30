// Claude Code sem janela (claude -p): usado como LLM (llm.mjs) e como agente que edita uma pasta.
import { spawn } from 'node:child_process';
import os from 'node:os';
import { PADRAO, existe, matar, rodar } from './comum.mjs';

/**
 * Ambiente para o claude.exe: tira as variáveis de uma sessão hospedeira do Claude (quando o
 * servidor foi aberto de dentro do app do Claude, elas apontam para o login daquela sessão e
 * o claude.exe filho falha). Assim ele usa sempre o login próprio do Claude Code.
 */
export function ambienteClaude() {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^(CLAUDE_|CLAUDECODE$|ANTHROPIC_)/.test(k)) delete env[k];
  return env;
}

export function caminhoClaude(cfg) {
  return String(cfg?.caminho || '').trim() || PADRAO.claude;
}

/** Traduz as falhas conhecidas do claude.exe para uma instrução em português. */
export function explicarErroClaude(msg) {
  const m = String(msg || '').trim();
  if (/OAuth session expired|Failed to authenticate|Invalid API key|Please run \/login|not logged in/i.test(m)) {
    return 'O login do Claude Code expirou. Abra um terminal, rode "claude", digite /login, entre na sua conta e tente de novo.';
  }
  if (/usage limit|rate limit|limit reached/i.test(m)) return `Limite de uso da assinatura do Claude atingido. Espere a renovação. Detalhe: ${m.slice(0, 200)}`;
  return `O Claude Code falhou: ${m.slice(0, 400) || 'sem mensagem'}`;
}

export async function versaoClaude(cfg) {
  const exe = caminhoClaude(cfg);
  if (!(await existe(exe))) throw new Error(`Claude Code não encontrado em ${exe}. Instale-o ou corrija o caminho em Conexões.`);
  const r = await rodar(exe, ['--version'], { timeout: 30000, env: ambienteClaude() });
  return r.texto.trim();
}

/** Confere instalação e login (sem gastar a assinatura). Lança erro com instrução se não estiver logado. */
export async function conferirClaude(cfg) {
  const versao = await versaoClaude(cfg);
  const r = await rodar(caminhoClaude(cfg), ['auth', 'status'], { timeout: 30000, env: ambienteClaude() });
  let st = null;
  try { st = JSON.parse(r.texto); } catch { /* versão sem "auth status" em JSON: fica só a versão */ }
  if (st && st.loggedIn === false) {
    throw new Error(`Claude Code ${versao} instalado, mas sem login. Abra um terminal, rode "${caminhoClaude(cfg)}", digite /login e entre na sua conta.`);
  }
  return `Claude Code ${versao}${st?.loggedIn ? ' com login ativo' : ''}.`;
}

/** Uma pergunta, uma resposta (sem ferramentas, sem CLAUDE.md, sem gravar sessão). */
export async function perguntarClaude({ modelo, sistema, mensagem, cfg, timeout = 300000 }) {
  const exe = caminhoClaude(cfg);
  if (!(await existe(exe))) throw new Error(`Claude Code não encontrado em ${exe}. Instale-o ou corrija o caminho em Conexões.`);
  // --safe-mode: ignora CLAUDE.md, plugins, MCP e hooks (resposta limpa e mais rápida); o login continua valendo.
  const args = ['-p', '--safe-mode', '--no-session-persistence', '--output-format', 'json', '--tools', ''];
  if (modelo) args.push('--model', modelo);
  // O texto vai todo pelo stdin (a linha de comando do Windows tem limite de tamanho).
  const entrada = sistema ? `<instrucoes>\n${sistema}\n</instrucoes>\n\n${mensagem}` : mensagem;
  const r = await rodar(exe, args, { entrada, cwd: os.tmpdir(), env: ambienteClaude(), timeout });
  let j;
  try { j = JSON.parse(r.texto.trim().split('\n').filter(Boolean).pop()); } catch { /* abaixo */ }
  if (!j) throw new Error(explicarErroClaude(r.stderr || r.texto));
  // Uso real que o CLI devolve (tokens e custo estimado): vai para a tela de uso em Agentes & API.
  if (j.usage) import('../uso.mjs').then((m) => m.registrarTexto(j.usage, j.total_cost_usd)).catch(() => {});
  if (j.is_error || j.subtype !== 'success') throw new Error(explicarErroClaude(j.result || j.subtype));
  return { texto: String(j.result ?? '').trim(), uso: j.usage || null };
}

/**
 * Pesquisa na web pelo Claude Code (WebSearch + WebFetch) antes do roteiro de história real/curiosidade:
 * devolve fatos concretos (nomes, lugares, datas, números), cada um com a fonte, para o roteiro não ficar genérico.
 */
export async function pesquisarNaWeb({ tema, tipo, cfg, modelo = 'sonnet', timeout = 360000 }) {
  const exe = caminhoClaude(cfg);
  if (!(await existe(exe))) throw new Error(`Claude Code não encontrado em ${exe}.`);
  const args = ['-p', '--safe-mode', '--no-session-persistence', '--output-format', 'json', '--tools', 'WebSearch,WebFetch', '--allowedTools', 'WebSearch,WebFetch'];
  if (modelo) args.push('--model', modelo);
  const foco = tipo === 'curiosidade' ? 'a explicação verdadeira, com quem descobriu, quando e os números'
    : tipo === 'resumo' ? 'os fatos da obra ou do acontecimento, com nomes, datas e lugares'
      : 'o caso real: quem (nome completo), onde (cidade, país), quando (ano e, se der, data), números (valores, quantidades, idades) e o que aconteceu de mais marcante';
  const mensagem = [
    `Pesquise na web sobre: "${String(tema).slice(0, 300)}". Procure ${foco}.`,
    'Use 2 a 4 buscas e abra as melhores fontes (prefira Wikipédia, jornais, museus, órgãos oficiais e artigos de história). Confira nome, data e número em pelo menos duas fontes quando puder.',
    'Não invente nada. Se não achar, diga que não achou. Se houver versões diferentes, diga qual é a mais aceita.',
    'Responda SÓ com JSON, em português do Brasil:',
    '{"resumo":"2 a 3 frases","fatos":[{"fato":"frase curta e concreta, com nome/data/número","fonte":"nome do site","url":"https://..."}],"pessoas":["nome completo — papel"],"lugares":[],"datas":["ano — o que aconteceu"],"numeros":["número — o que é"],"incertezas":["o que não deu para confirmar"]}',
    'Entre 6 e 12 fatos.',
  ].join('\n');
  const r = await rodar(exe, args, { entrada: mensagem, cwd: os.tmpdir(), env: ambienteClaude(), timeout });
  let j; try { j = JSON.parse(r.texto.trim().split('\n').filter(Boolean).pop()); } catch { /* abaixo */ }
  if (!j) throw new Error(explicarErroClaude(r.stderr || r.texto));
  if (j.usage) import('../uso.mjs').then((m) => m.registrarTexto(j.usage, j.total_cost_usd)).catch(() => {});
  if (j.is_error || j.subtype !== 'success') throw new Error(explicarErroClaude(j.result || j.subtype));
  const txt = String(j.result || '');
  const ini = txt.indexOf('{'), fim = txt.lastIndexOf('}');
  let dados; try { dados = JSON.parse(txt.slice(ini, fim + 1)); } catch { throw new Error('A pesquisa voltou num formato que não deu para ler.'); }
  dados.fatos = (dados.fatos || []).filter((f) => f && f.fato).slice(0, 14);
  return dados;
}

function resumir(valor, n = 160) {
  const s = typeof valor === 'string' ? valor : JSON.stringify(valor ?? '');
  const limpo = s.replace(/\s+/g, ' ').trim();
  return limpo.length > n ? `${limpo.slice(0, n)}…` : limpo;
}

/** Transforma um evento do stream-json em uma ou mais linhas curtas de log. */
function linhasDoEvento(ev) {
  const linhas = [];
  if (ev.type === 'system' && ev.subtype === 'init') linhas.push(`[início] modelo ${ev.model || '?'} em ${ev.cwd || '?'}`);
  else if (ev.type === 'assistant') {
    for (const b of ev.message?.content || []) {
      if (b.type === 'text' && b.text?.trim()) linhas.push(b.text.trim());
      else if (b.type === 'tool_use') {
        const i = b.input || {};
        linhas.push(`[${b.name}] ${resumir(i.command || i.file_path || i.pattern || i.path || i.description || i)}`);
      }
    }
  } else if (ev.type === 'user') {
    for (const b of ev.message?.content || []) {
      if (b.type === 'tool_result' && b.is_error) linhas.push(`[erro da ferramenta] ${resumir(Array.isArray(b.content) ? b.content.map((c) => c.text || '').join(' ') : b.content)}`);
    }
  } else if (ev.type === 'result') {
    const seg = ev.duration_ms ? ` em ${Math.round(ev.duration_ms / 1000)}s` : '';
    linhas.push(ev.is_error ? `[falhou] ${explicarErroClaude(ev.result || ev.subtype)}` : `[concluído${seg}] ${resumir(ev.result, 400)}`);
  }
  return linhas;
}

/**
 * Roda o Claude Code como agente dentro de `pasta`. Devolve uma Promise<{ ok, codigo, resultado, erro }>
 * que nunca rejeita; a promise tem `.cancelar()` para interromper.
 *   cfg.caminho      caminho do claude.exe
 *   cfg.ferramentas  ferramentas liberadas sem perguntar (padrão: Read,Edit,Write,Glob,Grep,Bash)
 *   cfg.modelo       modelo (opcional)
 */
export function agente({ pasta, prompt, onLog, cfg } = {}) {
  let filho = null;
  let cancelado = false;
  const log = (t) => { try { onLog?.(t); } catch { /* o log não pode derrubar o agente */ } };

  const promessa = (async () => {
    if (!pasta || !(await existe(pasta))) return { ok: false, codigo: -1, erro: `Pasta do agente não existe: ${pasta}` };
    if (!String(prompt || '').trim()) return { ok: false, codigo: -1, erro: 'Pedido vazio para o agente.' };
    const exe = caminhoClaude(cfg);
    if (!(await existe(exe))) return { ok: false, codigo: -1, erro: `Claude Code não encontrado em ${exe}. Corrija o caminho em Conexões.` };
    if (cancelado) return { ok: false, codigo: -1, erro: 'Cancelado.', cancelado: true };

    const ferramentas = String(cfg?.ferramentas || 'Read,Edit,Write,Glob,Grep,Bash').trim();
    // acceptEdits: edita arquivos da pasta sem perguntar; --allowedTools libera os comandos (Bash) também.
    const args = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits', '--allowedTools', ferramentas];
    if (cfg?.modelo) args.push('--model', cfg.modelo);
    if (cfg?.esforco) args.push('--effort', cfg.esforco);

    return new Promise((resolve) => {
      let resultado = null; let erro = ''; let resto = ''; let errTxt = '';
      try {
        filho = spawn(exe, args, { cwd: pasta, env: ambienteClaude(), windowsHide: true });
      } catch (e) { resolve({ ok: false, codigo: -1, erro: `Não consegui iniciar o Claude Code: ${e.message}` }); return; }

      const tratar = (linha) => {
        if (!linha.trim()) return;
        let ev;
        try { ev = JSON.parse(linha); } catch { log(linha.trim()); return; }
        if (ev.type === 'result') {
          resultado = ev;
          if (ev.is_error) erro = explicarErroClaude(ev.result || ev.subtype);
        }
        for (const l of linhasDoEvento(ev)) log(l);
      };
      filho.stdout.setEncoding('utf8');
      filho.stdout.on('data', (d) => {
        resto += d;
        const partes = resto.split('\n');
        resto = partes.pop();
        partes.forEach(tratar);
      });
      filho.stderr.setEncoding('utf8');
      filho.stderr.on('data', (d) => { errTxt += d; });
      filho.on('error', (e) => resolve({ ok: false, codigo: -1, erro: `Falha ao rodar o Claude Code: ${e.message}` }));
      filho.on('close', (codigo) => {
        if (resto) tratar(resto);
        if (cancelado) { log('[cancelado]'); resolve({ ok: false, codigo: codigo ?? -1, erro: 'Cancelado.', cancelado: true }); return; }
        const ok = codigo === 0 && !!resultado && !resultado.is_error;
        if (!ok && !erro) erro = explicarErroClaude(errTxt || `saiu com código ${codigo}`);
        if (!ok && !resultado) log(`[falhou] ${erro}`);
        resolve({ ok, codigo: codigo ?? -1, resultado: resultado?.result ?? '', ...(ok ? {} : { erro }) });
      });
      filho.stdin.on('error', () => {});
      filho.stdin.end(prompt);
    });
  })();

  promessa.cancelar = () => { cancelado = true; matar(filho); };
  return promessa;
}
