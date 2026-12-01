// Animação por código que SOBREVIVE a um reinício do servidor.
// O Claude Code roda solto (processo próprio), escrevendo tudo em agente.log dentro da pasta do trabalho.
// O servidor só acompanha esse arquivo; se reiniciar, lê estado.json e volta a acompanhar de onde parou.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { ambienteClaude, caminhoClaude, explicarErroClaude } from './provedores/agente.mjs';
import { deUsage, somar } from './uso.mjs';

// Ambiente do agente: sem tarefas em segundo plano e com tempo de sobra para comandos longos (render de milhares de quadros).
const ambienteAgente = () => ({ ...ambienteClaude(), CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1', BASH_DEFAULT_TIMEOUT_MS: '1800000', BASH_MAX_TIMEOUT_MS: '3600000' });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const resumir = (v, n = 160) => { const s = (typeof v === 'string' ? v : JSON.stringify(v ?? '')).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };

// Um evento do stream-json vira linhas curtas e legíveis.
function linhas(ev) {
  const out = [];
  if (ev.type === 'system' && ev.subtype === 'init') out.push(`[início] modelo ${ev.model || '?'}`);
  else if (ev.type === 'assistant') {
    for (const b of ev.message?.content || []) {
      if (b.type === 'text' && b.text?.trim()) out.push(resumir(b.text, 300));
      else if (b.type === 'tool_use') { const i = b.input || {}; out.push(`[${b.name}] ${resumir(i.description || i.command || i.file_path || i.pattern || i.path || i)}`); }
    }
  } else if (ev.type === 'user') {
    for (const b of ev.message?.content || []) if (b.type === 'tool_result' && b.is_error) out.push(`[erro da ferramenta] ${resumir(Array.isArray(b.content) ? b.content.map((c) => c.text || '').join(' ') : b.content)}`);
  } else if (ev.type === 'result') out.push(ev.is_error ? `[falhou] ${explicarErroClaude(ev.result || ev.subtype)}` : `[concluído em ${Math.round((ev.duration_ms || 0) / 1000)} s]`);
  return out;
}

export const arquivoEstado = (pasta) => path.join(pasta, 'estado.json');
export async function lerEstado(pasta) { try { return JSON.parse(await fsp.readFile(arquivoEstado(pasta), 'utf8')); } catch { return null; } }
async function gravarEstado(pasta, dados) { const atual = (await lerEstado(pasta)) || {}; await fsp.writeFile(arquivoEstado(pasta), JSON.stringify({ ...atual, ...dados }, null, 1)); }

/** Inicia o Claude Code solto na pasta. `continuar` retoma a conversa anterior daquela pasta. */
export async function iniciarAgente({ pasta, prompt, cfg, extra = {}, continuar = false }) {
  const exe = caminhoClaude(cfg);
  try { await fsp.access(exe); } catch { throw new Error(`Claude Code não encontrado em ${exe}. Corrija o caminho em Conexões.`); }
  const ferramentas = String(cfg?.ferramentas || 'Read,Edit,Write,Glob,Grep,Bash').trim();
  // Sem tarefas em segundo plano: no modo -p a sessão ACABA quando o agente para de responder; se ele deixa o render
  // rodando "em segundo plano" e diz "vou esperar", nunca volta para montar o saida.mp4 (era a falha mais comum).
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits', '--allowedTools', ferramentas, '--disallowedTools', 'Monitor'];
  if (continuar) args.push('--continue');
  if (cfg?.modelo) args.push('--model', cfg.modelo);
  if (cfg?.esforco) args.push('--effort', cfg.esforco);
  const log = path.join(pasta, 'agente.log');
  // Tokens: cada rodada conta do ponto do log em que começou; as rodadas anteriores (retomadas) ficam somadas em usoAnterior.
  const ant = (await lerEstado(pasta)) || {};
  const usoAnterior = continuar ? somar(ant.usoAnterior, ant.usoRodada) : null;
  let logInicio = 0; if (process.platform !== 'win32') { try { logInicio = (await fsp.stat(log)).size; } catch { /* log novo */ } }
  let pid;
  if (process.platform === 'win32') pid = await iniciarNoWindows({ exe, args, pasta, prompt, log });
  else {
    const saida = fs.openSync(log, 'a');
    // detached: o processo não morre junto com o servidor.
    const filho = spawn(exe, args, { cwd: pasta, env: ambienteAgente(), windowsHide: true, detached: true, stdio: ['pipe', saida, saida] });
    filho.stdin.on('error', () => {});
    filho.stdin.end(prompt);
    filho.unref();
    fs.closeSync(saida);
    pid = filho.pid;
  }
  await gravarEstado(pasta, { ...extra, pid, estado: 'rodando', usoAnterior, usoRodada: null, uso: usoAnterior, logInicio, inicio: Date.now(), retomadas: continuar ? ((await lerEstado(pasta))?.retomadas || 0) + 1 : 0 });
  return pid;
}

/**
 * Windows: o Claude Code precisa de um console próprio (escondido). Solto sem console (detached), cada comando que
 * ele abre (hooks, REG.exe…) faz o Windows tentar abrir uma janela nova do Terminal, que falha com
 * "erro 2147942632 (0x800700e8) ao iniciar cmd.exe…" e o trabalho morre no começo.
 * O PowerShell Start-Process -WindowStyle Hidden cria um console novo e invisível, e o processo continua
 * vivo mesmo se o servidor reiniciar (o PowerShell termina logo depois de iniciar).
 */
async function iniciarNoWindows({ exe, args, pasta, prompt, log }) {
  const entrada = path.join(pasta, 'agente-pedido.txt');
  await fsp.writeFile(entrada, prompt);
  // o Start-Process sobrescreve a saída: guarda o log anterior (retomadas) no histórico antes
  try { const ant = await fsp.readFile(log); if (ant.length) await fsp.appendFile(path.join(pasta, 'agente-historico.log'), ant); } catch { /* primeiro início */ }
  await fsp.writeFile(log, '');
  const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
  const ps = `$p = Start-Process -FilePath ${q(exe)} -ArgumentList @(${args.map((a) => q(/\s/.test(a) ? `"${a}"` : a)).join(',')}) -WorkingDirectory ${q(pasta)} -WindowStyle Hidden -RedirectStandardInput ${q(entrada)} -RedirectStandardOutput ${q(log)} -RedirectStandardError ${q(path.join(pasta, 'agente-erros.log'))} -PassThru; $p.Id`;
  return new Promise((resolve, reject) => {
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], { cwd: pasta, env: ambienteAgente(), windowsHide: true });
    // O Claude Code herda os canais do PowerShell; por isso o "close" só chegaria quando o agente terminasse
    // (a tela ficava em "começando" e o estado.json só era gravado no fim). Resolve assim que o número do processo
    // aparece na saída, ou quando o PowerShell sai ("exit" não espera os canais herdados).
    let out = '', err = '', feito = false;
    const fim = (porSaida) => {
      if (feito) return; const pid = Number((out.match(/(\d+)\s*$/) || [])[1]);
      if (pid) { feito = true; resolve(pid); return; }
      if (porSaida) { feito = true; reject(new Error('Não consegui iniciar o Claude Code: ' + (err.trim() || out.trim() || 'sem resposta do PowerShell'))); }
    };
    p.stdout.on('data', (b) => { out += b; if (/\d+\s*[\r\n]/.test(out)) fim(false); }); p.stderr.on('data', (b) => { err += b; });
    p.on('error', (e) => { if (!feito) { feito = true; reject(e); } });
    p.on('exit', () => setTimeout(() => fim(true), 300));
  });
}

/** Acompanha agente.log até o agente terminar. Devolve { ok, erro?, cancelado? }. */
export async function acompanharAgente(pasta, aoLog, sinal = {}) {
  const log = path.join(pasta, 'agente.log');
  let pos = 0, resto = '', resultado = null, paradoDesde = 0, voltaEm = 0, ultimoTam = -1, ultimoCrescimento = Date.now();
  const est0 = await lerEstado(pasta);
  // Tokens desta rodada: o "usage" de cada mensagem do assistente (uma por id) e, no fim, o total do "result".
  const porMsg = new Map(); let usoResult = null, cursor = 0, mudou = false, gravadoEm = 0;
  const logInicio = est0?.logInicio || 0;
  const contarUso = (ev, inicioLinha) => {
    if (inicioLinha < logInicio) return;
    if (ev.type === 'assistant' && ev.message?.usage) {
      const u = deUsage(ev.message.usage); const k = ev.message.id || 'm' + porMsg.size;
      const velho = porMsg.get(k); if (!velho || u.total >= velho.total) { porMsg.set(k, u); mudou = true; }
    } else if (ev.type === 'result' && (ev.usage || ev.total_cost_usd != null)) {
      usoResult = { ...(deUsage(ev.usage) || { entrada: 0, saida: 0, cache: 0, total: 0 }), ...(ev.total_cost_usd != null ? { custoUsd: Number(ev.total_cost_usd) || 0 } : {}) }; mudou = true;
    }
  };
  const usoAgora = () => {
    let r = null; for (const u of porMsg.values()) r = somar(r, u);
    if (usoResult && (!r || usoResult.total >= r.total)) r = usoResult;
    else if (usoResult?.custoUsd && r) r.custoUsd = usoResult.custoUsd;
    return r;
  };
  const gravarUso = async (forcar) => {
    if (!mudou || (!forcar && Date.now() - gravadoEm < 2500)) return;
    mudou = false; gravadoEm = Date.now();
    const rodada = usoAgora(); const uso = somar(est0?.usoAnterior, rodada);
    try { sinal.aoUso?.(uso); } catch { /* a tela não pode derrubar o acompanhamento */ }
    await gravarEstado(pasta, { usoRodada: rodada, uso }).catch(() => {});
  };
  // Depois de um reinício do servidor: não repete o log inteiro, só avisa e segue do fim.
  if (sinal.retomando) {
    try {
      const tudo = await fsp.readFile(log); pos = tudo.length;
      // só para recontar os tokens desta rodada (as linhas não são repetidas na tela)
      const partes = tudo.toString('utf8').split('\n'); resto = partes.pop(); let c = 0;
      for (const l of partes) { const ini = c; c += Buffer.byteLength(l) + 1; if (!l.trim()) continue; try { const ev = JSON.parse(l); contarUso(ev, ini); if (ev.type === 'result' && ini >= logInicio) resultado = ev; } catch { /* linha solta */ } }
      cursor = c;
      aoLog('[o programa reiniciou; continuo acompanhando o mesmo trabalho]');
    } catch { /* sem log ainda */ }
  } else {
    // Trabalho retomado (--continue): o log já traz a rodada anterior, inclusive o "result" dela.
    // Lê só o que veio depois do início desta rodada; senão o resultado velho encerra a tarefa na hora.
    pos = cursor = logInicio;
  }
  for (;;) {
    if (sinal.cancelado) { await pararAgente(pasta); return { ok: false, cancelado: true, erro: 'Cancelado.' }; }
    let tam = 0; try { tam = (await fsp.stat(log)).size; } catch { /* ainda não criou */ }
    if (tam > pos) {
      const fd = await fsp.open(log, 'r'); const buf = Buffer.alloc(tam - pos);
      await fd.read(buf, 0, buf.length, pos); await fd.close(); pos = tam;
      const partes = (resto + buf.toString('utf8')).split('\n'); resto = partes.pop();
      for (const l of partes) {
        const inicioLinha = cursor; cursor += Buffer.byteLength(l) + 1;
        if (!l.trim()) continue;
        let ev; try { ev = JSON.parse(l); } catch { aoLog(resumir(l, 240)); continue; }
        contarUso(ev, inicioLinha);
        if (ev.type === 'result' && inicioLinha >= logInicio) resultado = ev;
        if (ev.type === 'rate_limit_event' && ev.rate_limit_info?.resetsAt) voltaEm = ev.rate_limit_info.resetsAt * 1000;
        for (const x of linhas(ev)) aoLog(x);
      }
    }
    await gravarUso(false);
    const est = await lerEstado(pasta);
    const pid = est?.pid ?? est0?.pid;
    // O PID não basta: com --continue o Claude Code se reabre em outro processo e o PID guardado some em segundos
    // enquanto o trabalho segue escrevendo no log. Só conta como parado se o log também ficou 90 s sem crescer.
    if (tam !== ultimoTam) { ultimoTam = tam; ultimoCrescimento = Date.now(); }
    const logParado = Date.now() - ultimoCrescimento > 90_000;
    if (resultado || !pid || (!vivo(pid) && logParado)) {
      // dá um instante para as últimas linhas chegarem ao arquivo
      if (!paradoDesde) { paradoDesde = Date.now(); await dormir(800); continue; }
      await gravarUso(true);
      const ok = !!resultado && !resultado.is_error;
      if (!ok && resultado && semLimite(resultado)) {
        // Acabou o limite da assinatura: espera voltar (+2 min de folga) e o servidor continua sozinho.
        const retomarEm = Math.max(voltaEm || 0, Date.now() + 60_000) + 120_000;
        await gravarEstado(pasta, { estado: 'sem-limite', fim: Date.now(), retomarEm, autoRetomar: true });
        const hora = new Date(retomarEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        aoLog(`[acabou o limite de uso do Claude; continuo sozinho às ${hora}]`);
        return { ok: false, semLimite: true, retomarEm, erro: `Acabou o limite de uso da sua assinatura do Claude. O trabalho está guardado e continua sozinho às ${hora} (ou clique em "Continuar agora" depois disso).` };
      }
      await gravarEstado(pasta, { estado: ok ? 'pronto' : 'parou', fim: Date.now() });
      if (ok) return { ok: true };
      return { ok: false, erro: resultado ? explicarErroClaude(resultado.result || resultado.subtype) : 'O Claude Code parou antes de terminar (o computador ou o programa pode ter sido fechado). Dá para retomar de onde parou.' };
    }
    await dormir(1000);
  }
}

export async function pararAgente(pasta) {
  const est = await lerEstado(pasta);
  if (est?.pid && vivo(est.pid)) {
    try { spawn('taskkill', ['/PID', String(est.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); } catch { try { process.kill(est.pid); } catch { /* já morreu */ } }
  }
  await gravarEstado(pasta, { estado: 'cancelado', fim: Date.now() });
}

/** Trabalhos de agente que ainda constam como "rodando" (para religar depois de um reinício). */
export async function trabalhosPendentes(pastaProjetos) {
  const achados = [];
  let projetos = []; try { projetos = await fsp.readdir(pastaProjetos, { withFileTypes: true }); } catch { return achados; }
  for (const p of projetos) {
    if (!p.isDirectory()) continue;
    const base = path.join(pastaProjetos, p.name, 'agente');
    let pastas = []; try { pastas = await fsp.readdir(base, { withFileTypes: true }); } catch { continue; }
    for (const d of pastas) {
      if (!d.isDirectory()) continue;
      const pasta = path.join(base, d.name);
      const est = await lerEstado(pasta);
      if (est) achados.push({ pasta, projeto: p.name, ...est, vivo: !!est.pid && vivo(est.pid) });
    }
  }
  return achados;
}

/** O resultado do Claude Code diz que o limite de uso acabou (429, "session limit", "usage limit"). */
export function semLimite(r) {
  return r?.api_error_status === 429 || /session limit|usage limit|rate limit|limite de uso|hit your .*limit/i.test(String(r?.result || ''));
}
