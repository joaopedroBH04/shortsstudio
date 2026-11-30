// Mantém vivo o motor Python local (server/py/motor.py: Kokoro + faster-whisper).
// O import dessas bibliotecas passa de 1 minuto a frio, então o processo fica aberto e atende
// um pedido por vez; depois de 10 minutos parado ele é encerrado para devolver a memória.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { PADRAO, PASTA_PY, existe, matar } from './comum.mjs';

const OCIOSO_MS = 10 * 60 * 1000;
let motor = null;          // { filho, pronto: Promise, pendentes: Map, python }
let proximoId = 1;
let fila = Promise.resolve();
let relogio = null;

function encerrar() {
  if (!motor) return;
  const m = motor; motor = null;
  clearTimeout(relogio);
  try { m.filho.stdin.end(`${JSON.stringify({ op: 'sair' })}\n`); } catch { /* já fechou */ }
  setTimeout(() => matar(m.filho), 3000).unref();
}

async function ligar(python) {
  if (motor && motor.python === python && motor.filho.exitCode == null) return motor;
  encerrar();
  if (!(await existe(python))) throw new Error(`Python do Kokoro não encontrado em ${python}. Corrija o caminho em Conexões (provedor Kokoro).`);
  const filho = spawn(python, ['-u', path.join(PASTA_PY, 'motor.py')], {
    env: { ...process.env, HF_HOME: PADRAO.hfHome, HF_HUB_DISABLE_SYMLINKS_WARNING: '1', PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
    windowsHide: true,
  });
  const m = { filho, python, pendentes: new Map(), erroTxt: '' };
  let avisarPronto; let falharPronto;
  m.pronto = new Promise((ok, falha) => { avisarPronto = ok; falharPronto = falha; });
  m.pronto.catch(() => {});
  let resto = '';
  filho.stdout.setEncoding('utf8');
  filho.stdout.on('data', (d) => {
    resto += d;
    const linhas = resto.split('\n');
    resto = linhas.pop();
    for (const l of linhas) {
      let j; try { j = JSON.parse(l); } catch { continue; }
      if (j.pronto) { avisarPronto(); continue; }
      const p = m.pendentes.get(j.id);
      if (!p) continue;
      m.pendentes.delete(j.id);
      clearTimeout(p.t);
      if (j.ok) p.ok(j); else p.falha(new Error(j.erro || 'O motor local falhou.'));
    }
  });
  filho.stderr.setEncoding('utf8');
  filho.stderr.on('data', (d) => { m.erroTxt = (m.erroTxt + d).slice(-3000); });
  const morreu = (motivo) => {
    const e = new Error(`O motor local (Kokoro/Whisper) parou: ${motivo}. ${m.erroTxt.trim().split('\n').slice(-3).join(' | ')}`.trim());
    falharPronto(e);
    for (const p of m.pendentes.values()) { clearTimeout(p.t); p.falha(e); }
    m.pendentes.clear();
    if (motor === m) motor = null;
  };
  filho.on('error', (e) => morreu(e.message));
  filho.on('close', (c) => morreu(`saiu com código ${c}`));
  filho.stdin.on('error', () => {});
  // Não segura o processo do Node aberto só por causa do motor.
  filho.unref(); filho.stdout.unref?.(); filho.stderr.unref?.(); filho.stdin.unref?.();
  motor = m;
  // Este relógio também mantém o Node vivo enquanto o motor carrega (o filho está "unref").
  const guarda = setTimeout(() => { falharPronto(new Error('O motor local não iniciou em 10 minutos.')); matar(filho); }, 10 * 60 * 1000);
  try { await m.pronto; } finally { clearTimeout(guarda); }
  return m;
}

/**
 * Manda um pedido ao motor e espera a resposta. Pedidos são atendidos em fila (um por vez).
 * O tempo limite é generoso porque a primeira chamada carrega as bibliotecas.
 */
export function pedir(op, dados, { python = PADRAO.pyKokoro, timeout = 15 * 60 * 1000 } = {}) {
  const tarefa = fila.then(async () => {
    clearTimeout(relogio);
    const m = await ligar(python);
    const id = proximoId++;
    try {
      return await new Promise((ok, falha) => {
        const t = setTimeout(() => {
          m.pendentes.delete(id);
          falha(new Error(`O motor local não respondeu em ${Math.round(timeout / 60000)} min; foi reiniciado. Tente de novo.`));
          if (motor === m) { motor = null; matar(m.filho); }
        }, timeout);
        m.pendentes.set(id, { ok, falha, t });
        m.filho.stdin.write(`${JSON.stringify({ id, op, ...dados })}\n`);
      });
    } finally {
      relogio = setTimeout(encerrar, OCIOSO_MS);
      relogio.unref();
    }
  });
  fila = tarefa.catch(() => {});
  return tarefa;
}

/** Encerra o motor agora (o servidor pode chamar ao desligar). */
export function desligarMotor() { encerrar(); }
