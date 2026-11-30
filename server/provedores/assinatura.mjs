// Conexões por ASSINATURA: em vez de chave de API, usam o programa oficial de cada empresa com o login da conta do usuário.
//   - ChatGPT  -> Codex CLI (npm @openai/codex), login com a conta ChatGPT.
//   - Google   -> Antigravity CLI (agy), login com a conta Google (gratuita, AI Pro ou Ultra).
//   - Claude   -> Claude Code (ver agente.mjs).
// Comandos conferidos na documentação oficial em 28/11/2026 (learn.chatgpt.com/docs e antigravity.google/docs).
// O Codex e o agy não estavam instalados nesta máquina quando isto foi escrito: nada aqui foi executado de verdade.
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ambienteClaude, caminhoClaude, conferirClaude } from './agente.mjs';
import { arquivoTemp, apagar, existe, rodar } from './comum.mjs';

const NODE = process.execPath;
const PASTA_NODE = path.dirname(NODE);                       // onde o npm global põe os pacotes no Windows
const NPM_CLI = path.join(PASTA_NODE, 'node_modules', 'npm', 'bin', 'npm-cli.js');

// ------------------------------------------------------------------ Codex (ChatGPT)
// O npm cria um codex.cmd, mas .cmd não pode ser iniciado sem shell: rodamos o codex.js direto com o node.
async function codexJs(cfg) {
  const manual = String(cfg?.caminho || '').trim();
  const candidatos = [manual, path.join(PASTA_NODE, 'node_modules', '@openai', 'codex', 'bin', 'codex.js'),
    path.join(process.env.APPDATA || '', 'npm', 'node_modules', '@openai', 'codex', 'bin', 'codex.js')].filter(Boolean);
  for (const c of candidatos) if (await existe(c)) return c;
  return null;
}
// Sem as variáveis de chave: o objetivo é usar o login da conta, nunca uma chave que esteja no ambiente.
function ambienteSemChaves() {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^(OPENAI_API_KEY|CODEX_API_KEY|GEMINI_API_KEY|GOOGLE_API_KEY)$/.test(k)) delete env[k];
  return env;
}
const rodarCodex = (js, args, opcoes = {}) => rodar(NODE, [js, ...args], { env: ambienteSemChaves(), ...opcoes });

async function conferirCodex(cfg) {
  const js = await codexJs(cfg);
  if (!js) return { ok: false, falta: 'instalar', detalhe: 'O Codex (programa oficial da OpenAI) ainda não está instalado. Clique em Instalar.' };
  let versao = '';
  try { versao = (await rodarCodex(js, ['--version'], { timeout: 30000 })).texto.trim(); } catch { /* segue sem a versão */ }
  // "codex login status" responde no stderr: "Logged in using ChatGPT" (0), "API key configured" (0) ou "Not logged in" (1).
  let r;
  try { r = await rodarCodex(js, ['login', 'status'], { timeout: 30000 }); } catch (e) { r = { texto: '', stderr: e.message, codigo: 1 }; }
  const dito = `${r.texto || ''} ${r.stderr || ''}`;
  if (/Logged in using ChatGPT/i.test(dito)) return { ok: true, detalhe: `${versao || 'Codex'}: conectado com a sua conta ChatGPT.` };
  if (/API key configured/i.test(dito)) return { ok: false, falta: 'entrar', detalhe: 'O Codex está usando uma chave de API, não a assinatura. Clique em Entrar com a minha conta para trocar pelo login ChatGPT.' };
  return { ok: false, falta: 'entrar', detalhe: `${versao || 'Codex'} instalado, mas sem login. Clique em Entrar com a minha conta.` };
}

function explicarCodex(msg) {
  const m = String(msg || '').trim();
  if (/not logged in|login|401|unauthorized/i.test(m)) return 'O Codex está sem login. Em Conexões, clique em Entrar com a minha conta no cartão do ChatGPT.';
  if (/usage limit|rate limit|quota|limit reached/i.test(m)) return `Limite de uso da assinatura do ChatGPT atingido. Espere a renovação. Detalhe: ${m.slice(-200)}`;
  if (/model.*(not supported|not found|does not exist)/i.test(m)) return `O seu plano do ChatGPT não libera esse modelo. Escolha "Padrão da conta". Detalhe: ${m.slice(-200)}`;
  return `O Codex falhou: ${m.slice(-400) || 'sem mensagem'}`;
}

/** Uma pergunta, uma resposta, com a assinatura ChatGPT. Sandbox somente leitura, sem gravar sessão. */
export async function perguntarCodex({ modelo, sistema, mensagem, cfg, timeout = 300000 }) {
  const js = await codexJs(cfg);
  if (!js) throw new Error('O Codex não está instalado. Em Conexões, clique em Instalar no cartão do ChatGPT.');
  const saida = await arquivoTemp('.txt');
  const pasta = path.join(os.tmpdir(), 'shortsstudio', 'codex-vazio');
  await fs.mkdir(pasta, { recursive: true });
  const args = ['exec', '-', '--skip-git-repo-check', '--sandbox', 'read-only', '--ephemeral', '--color', 'never', '-C', pasta, '-o', saida];
  if (modelo) args.push('-m', modelo);
  const entrada = [sistema ? `<instrucoes>\n${sistema}\n</instrucoes>` : '', 'Responda só com o texto pedido. Não rode comandos nem leia arquivos: tudo o que você precisa está nesta mensagem.', mensagem].filter(Boolean).join('\n\n');
  try {
    let r;
    try { r = await rodarCodex(js, args, { entrada, cwd: pasta, timeout }); } catch (e) { throw new Error(explicarCodex(e.message)); }
    let texto = '';
    try { texto = (await fs.readFile(saida, 'utf8')).trim(); } catch { /* sem arquivo: trata abaixo */ }
    if (!texto) throw new Error(explicarCodex(r.stderr || r.texto || `saiu com código ${r.codigo}`));
    return { texto };
  } finally { await apagar(saida); }
}

/**
 * Imagem pela assinatura ChatGPT (gpt-image-2 dentro do Codex). EXPERIMENTAL: a documentação oficial descreve o
 * recurso na sessão interativa; o uso pelo "codex exec" não está documentado e não foi testado aqui.
 */
export async function imagemCodex({ prompt, largura, altura, cfg, referencia, timeout = 600000 }) {
  const js = await codexJs(cfg);
  if (!js) throw new Error('O Codex não está instalado. Em Conexões, clique em Instalar no cartão do ChatGPT.');
  const pasta = path.join(os.tmpdir(), 'shortsstudio', `codex-img-${Date.now()}`);
  await fs.mkdir(pasta, { recursive: true });
  const formato = altura > largura ? 'vertical 9:16 (retrato)' : altura === largura ? 'quadrada 1:1' : 'horizontal 16:9';
  // Referência (prancha do pré-vídeo): copiada para a pasta e anexada com -i, SÓ como estilo visual.
  let anexo = null;
  if (referencia && await existe(referencia)) { anexo = path.join(pasta, 'referencia' + path.extname(referencia)); await fs.copyFile(referencia, anexo).catch(() => { anexo = null; }); }
  const guiaRef = anexo ? '\n\nA imagem anexada são quadros de um vídeo de referência: siga o MESMO estilo visual dela (paleta, texturas, traço/material, luz, enquadramento e tipo de composição) para parecer do mesmo autor. Não copie personagens, rostos, textos nem o assunto dela: o assunto é só o descrito acima.' : '';
  const pedido = `$imagegen Gere UMA imagem ${formato}, sem texto escrito nela: ${prompt}${guiaRef}\n\nDepois de gerar, copie o arquivo da imagem para esta pasta com o nome exato saida.png. Não faça mais nada.`;
  try {
    let r;
    try { r = await rodarCodex(js, ['exec', ...(anexo ? ['-i', anexo] : []), '-', '--skip-git-repo-check', '--sandbox', 'workspace-write', '--ephemeral', '--color', 'never', '-C', pasta], { entrada: pedido, cwd: pasta, timeout }); }
    catch (e) { throw new Error(explicarCodex(e.message)); }
    for (const nome of ['saida.png', 'saida.jpg', 'saida.jpeg', 'saida.webp']) {
      const arq = path.join(pasta, nome);
      if (await existe(arq)) return await fs.readFile(arq);
    }
    const sobra = (await fs.readdir(pasta)).find((x) => /\.(png|jpe?g|webp)$/i.test(x));
    if (sobra) return await fs.readFile(path.join(pasta, sobra));
    throw new Error(`O Codex terminou sem entregar a imagem (este caminho é experimental). Use outro gerador de imagem por enquanto. Detalhe: ${String(r.stderr || r.texto || '').trim().slice(-240)}`);
  } finally { await fs.rm(pasta, { recursive: true, force: true }).catch(() => {}); }
}

// ------------------------------------------------------------------ Antigravity (conta Google)
async function agyExe(cfg) {
  const manual = String(cfg?.caminho || '').trim();
  const candidatos = [manual, path.join(process.env.LOCALAPPDATA || '', 'agy', 'bin', 'agy.exe')].filter(Boolean);
  for (const c of candidatos) if (await existe(c)) return c;
  return null;
}
const semLoginAgy = (t) => /authentication required|not (logged|signed) in|sign in/i.test(String(t || ''));

export async function modelosAgy(cfg) {
  const exe = await agyExe(cfg);
  if (!exe) return [];
  const r = await rodar(exe, ['models'], { env: ambienteSemChaves(), timeout: 40000 });
  if (semLoginAgy(`${r.texto} ${r.stderr}`)) throw new Error('sem login');
  // O formato da listagem não está documentado: aproveita qualquer coisa com cara de identificador de modelo.
  const ids = [...new Set((r.texto.match(/\b(?:gemini|claude|gpt)[a-z0-9.\-]*\b/gi) || []).map((s) => s.toLowerCase()))];
  return ids.map((id) => ({ id, nome: id }));
}

async function conferirAgy(cfg) {
  const exe = await agyExe(cfg);
  if (!exe) return { ok: false, falta: 'instalar', detalhe: 'O Antigravity CLI (programa oficial do Google) não está instalado. Clique em Instalar para ver como.' };
  let versao = '';
  try { versao = (await rodar(exe, ['--version'], { timeout: 30000 })).texto.trim(); } catch { /* segue */ }
  try {
    const m = await modelosAgy(cfg);
    return { ok: true, detalhe: `${versao || 'Antigravity'}: conectado com a sua conta Google${m.length ? ` (${m.length} modelos)` : ''}.` };
  } catch (e) {
    if (e.message === 'sem login' || semLoginAgy(e.message)) return { ok: false, falta: 'entrar', detalhe: `${versao || 'Antigravity'} instalado, mas sem login. Clique em Entrar com a minha conta.` };
    return { ok: false, falta: 'entrar', detalhe: `Não consegui confirmar o login do Antigravity (${e.message.slice(0, 160)}). Clique em Entrar com a minha conta e tente de novo.` };
  }
}

/** Uma pergunta, uma resposta, com a conta Google. No modo sem janela o agy nega toda ação não liberada, então sai só texto. */
export async function perguntarAgy({ modelo, sistema, mensagem, cfg, timeout = 300000 }) {
  const exe = await agyExe(cfg);
  if (!exe) throw new Error('O Antigravity CLI não está instalado. Veja como em Conexões, no cartão do Google.');
  const pedido = [sistema ? `<instrucoes>\n${sistema}\n</instrucoes>` : '', mensagem].filter(Boolean).join('\n\n');
  // O prompt vai como argumento (a documentação não garante stdin em texto puro); a linha de comando do Windows tem limite.
  if (pedido.length > 28000) throw new Error('Texto longo demais para o Antigravity por linha de comando. Encurte o roteiro ou use outro modelo de texto.');
  const args = ['-p', pedido, '--output-format', 'json'];
  if (modelo) args.push('--model', modelo);
  let r;
  try { r = await rodar(exe, args, { env: ambienteSemChaves(), cwd: os.tmpdir(), timeout }); }
  catch (e) { throw new Error(semLoginAgy(e.message) ? 'O Antigravity está sem login. Em Conexões, clique em Entrar com a minha conta no cartão do Google.' : `O Antigravity falhou: ${e.message.slice(-300)}`); }
  if (semLoginAgy(`${r.texto} ${r.stderr}`)) throw new Error('O Antigravity está sem login. Em Conexões, clique em Entrar com a minha conta no cartão do Google.');
  let j = null;
  try { j = JSON.parse(r.texto.trim()); } catch { /* pode ter vindo texto puro */ }
  const texto = String(j?.response ?? (j ? '' : r.texto)).trim();
  if (!texto) throw new Error(`O Antigravity devolveu resposta vazia. ${String(j?.status || r.stderr || '').slice(0, 200)}`);
  return { texto };
}

// ------------------------------------------------------------------ comum: conferir, instalar, entrar
export const ASSINATURAS = {
  'claude-cli': 'claude', 'claude-agente': 'claude',
  'codex-cli': 'codex', 'codex-imagem': 'codex',
  'agy-cli': 'agy',
};

/** Estado da assinatura. Nunca lança. -> { ok, detalhe, falta?: 'instalar' | 'entrar' } */
export async function conferirAssinatura(id, cfg = {}) {
  try {
    const qual = ASSINATURAS[id];
    if (qual === 'codex') return await conferirCodex(cfg);
    if (qual === 'agy') return await conferirAgy(cfg);
    try { return { ok: true, detalhe: await conferirClaude(cfg) }; }
    catch (e) {
      if (/não encontrado/i.test(e.message)) return { ok: false, falta: 'instalar', detalhe: 'O Claude Code não está instalado neste computador (ou o caminho em Ajustes está errado).' };
      if (/sem login|login/i.test(e.message)) return { ok: false, falta: 'entrar', detalhe: 'Claude Code instalado, mas sem login. Clique em Entrar com a minha conta.' };
      return { ok: false, detalhe: e.message };
    }
  } catch (e) { return { ok: false, detalhe: e.message }; }
}

/** Instala o programa oficial. Só o Codex é instalado daqui (pacote npm da OpenAI); os outros mostram o caminho oficial. */
export async function instalar(id, cfg, log = () => {}) {
  const qual = ASSINATURAS[id];
  if (qual === 'codex') {
    if (!(await existe(NPM_CLI))) throw new Error('Não achei o npm deste Node. Instale à mão em um terminal: npm install -g @openai/codex');
    log('Instalando @openai/codex pelo npm…');
    const r = await rodar(NODE, [NPM_CLI, 'install', '-g', '@openai/codex'], { timeout: 600000, onStdout: (t) => log(String(t).trim().split('\n').pop()), onStderr: () => {} });
    if (r.codigo !== 0 && !(await codexJs(cfg))) throw new Error('A instalação falhou: ' + String(r.stderr || r.texto).trim().slice(-300));
    if (!(await codexJs(cfg))) throw new Error('O npm terminou, mas não encontrei o Codex. Informe o caminho do codex.js em Ajustes.');
    return { ok: true, detalhe: 'Codex instalado. Agora clique em Entrar com a minha conta.' };
  }
  if (qual === 'agy') throw new Error('Instale o Antigravity CLI pelo site oficial do Google (antigravity.google/docs/getting-started, aba CLI). Depois volte aqui e clique em Conferir.');
  throw new Error('Instale o Claude Code pelo site oficial (claude.com/claude-code). Depois volte aqui e clique em Conferir.');
}

/** Abre uma janela de terminal com o login oficial (o navegador abre para o usuário entrar com a conta dele). */
export async function entrar(id, cfg) {
  const qual = ASSINATURAS[id];
  let programa; let args;
  if (qual === 'codex') {
    const js = await codexJs(cfg);
    if (!js) throw new Error('Instale o Codex primeiro (botão Instalar).');
    programa = NODE; args = [js, 'login'];
  } else if (qual === 'agy') {
    const exe = await agyExe(cfg);
    if (!exe) throw new Error('Instale o Antigravity CLI primeiro.');
    programa = exe; args = [];
  } else {
    programa = caminhoClaude(cfg);
    if (!(await existe(programa))) throw new Error(`Claude Code não encontrado em ${programa}.`);
    args = ['auth', 'login'];
  }
  // Um .cmd temporário evita problemas de aspas no "start"; a janela fica aberta para o usuário ler o resultado.
  const cmd = await arquivoTemp('-login.cmd');
  const aspas = (s) => `"${String(s).replace(/"/g, '')}"`;
  await fs.writeFile(cmd, `@echo off\r\ntitle ShortsStudio - entrar com a sua conta\r\necho Entrando... o navegador vai abrir para voce fazer o login.\r\necho.\r\n${[programa, ...args].map(aspas).join(' ')}\r\necho.\r\necho Pronto. Pode fechar esta janela e clicar em Conferir no ShortsStudio.\r\npause\r\n`);
  const env = qual === 'claude' ? ambienteClaude() : ambienteSemChaves();
  const filho = spawn('cmd.exe', ['/c', 'start', '', cmd], { env, detached: true, stdio: 'ignore', windowsHide: false });
  filho.unref();
  return { ok: true, detalhe: qual === 'agy' ? 'Abri o Antigravity em uma janela de terminal: na primeira vez ele abre o navegador para o login do Google. Depois feche a janela e clique em Conferir.' : 'Abri uma janela de terminal com o login oficial. Entre com a sua conta no navegador, feche a janela e clique em Conferir.' };
}
