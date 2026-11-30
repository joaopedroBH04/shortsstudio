// Requisitos de cada estilo/skill: o que o usuário precisa ter antes de usar, como conferir e como resolver passo a passo.
// A tela mostra isso num pop-up com o botão "Me guie", que percorre um requisito por vez e confere junto com o usuário.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { rodar } from './util.mjs';

const existe = async (p) => { try { await fs.access(p); return true; } catch { return false; } };
const PASTA_SKILLS = path.join(os.homedir(), '.claude', 'skills');
const PASTA_NODE = path.dirname(process.execPath);
const NPM_CLI = path.join(PASTA_NODE, 'node_modules', 'npm', 'bin', 'npm-cli.js');
const AVISO_PS = 'Se o PowerShell disser que "a execução de scripts foi desabilitada", use npm.cmd no lugar de npm (ou clique em "Fazer isso por mim").';

// Consertos que o próprio programa sabe fazer. Comandos fixos, nunca montados com texto de fora.
// O npm roda pelo node (npm-cli.js), então a trava de scripts do PowerShell não atrapalha.
const PASTA_HF = path.join(path.dirname(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))), 'ferramentas', 'hyperframes');
const CONSERTOS = {
  hyperframes: { rotulo: 'instalar o HyperFrames (render local, sem telemetria) na pasta ferramentas/hyperframes', passos: [{ args: [NPM_CLI, 'install', 'hyperframes@0.9.107', '--no-fund', '--no-audit'], cwd: PASTA_HF }] },
  stickmanNpm: { rotulo: 'npm ci na pasta da skill de boneco palito', passos: [{ args: [NPM_CLI, 'ci'], cwd: path.join(PASTA_SKILLS, 'directing-stickman-videos') }] },
  kitRicks: { rotulo: 'npm install nas ferramentas do kit', passos: [{ args: [NPM_CLI, 'install'], cwd: 'F:\\pure\\RicksClips\\ricksclips-style\\tools' }] },
  remotionBase: { rotulo: 'npm install no projeto ShortsAnimados', passos: [{ args: [NPM_CLI, 'install'], cwd: 'F:\\pure\\ShortsAnimados' }] },
  playwright: { rotulo: 'instalar o Playwright e o navegador Chromium', passos: [{ args: [NPM_CLI, 'install', '-g', 'playwright'] }, { args: [path.join(PASTA_NODE, 'node_modules', 'playwright', 'cli.js'), 'install', 'chromium'] }] },
};
export const temConserto = (id) => id in CONSERTOS;
export async function consertar(id, log = () => {}) {
  const c = CONSERTOS[id];
  if (!c) throw new Error('Este item não tem conserto automático.');
  for (const p of c.passos) {
    if (p.cwd && !(await existe(p.cwd))) throw new Error('Pasta não encontrada: ' + p.cwd);
    log('> ' + p.args.map((a) => path.basename(a)).join(' ') + (p.cwd ? '   (em ' + p.cwd + ')' : ''));
    const r = await new Promise((resolve, reject) => {
      const filho = spawn(process.execPath, p.args, { cwd: p.cwd, windowsHide: true });
      let fim = '';
      const ouvir = (d) => { const t = String(d); fim = (fim + t).slice(-1500); const l = t.trim().split(/\r?\n/).filter(Boolean).pop(); if (l) log(l.slice(0, 200)); };
      filho.stdout.on('data', ouvir); filho.stderr.on('data', ouvir);
      filho.on('error', reject); filho.on('close', (codigo) => resolve({ codigo, fim }));
    });
    if (r.codigo !== 0) throw new Error('O comando falhou (código ' + r.codigo + '): ' + r.fim.trim().split(/\r?\n/).slice(-3).join(' | '));
  }
  log('✓ ' + c.rotulo + ': concluído.');
  return { ok: true };
}

async function versao(cmd, args = ['--version']) {
  try { const r = await rodar(cmd, args, { limiteMs: 15000 }); return r.codigo === 0 ? (r.saida || r.erro).trim().split('\n')[0] : null; } catch { return null; }
}

/**
 * Cada requisito: { nome, porque, passos[], acao?, conferir(ctx) -> { ok, detalhe } }
 * acao: { tipo: 'entrar', conexao } | { tipo: 'link', url, rotulo } | { tipo: 'rota', hash, rotulo }
 */
const REQUISITOS = {
  claude: {
    nome: 'Claude Code com a sua conta',
    porque: 'É ele que escreve e anima as cenas por código, usando o seu plano do Claude.',
    passos: ['Clique em "Entrar com a minha conta": abre uma janela de terminal.', 'O navegador abre: entre com a conta do Claude que tem o plano (Pro ou Max).', 'Volte aqui e clique em Verificar.'],
    acao: { tipo: 'entrar', conexao: 'claude-agente', rotulo: 'Entrar com a minha conta' },
    conferir: async ({ P, cfgDe }) => { const r = await P.testar('claude-agente', await cfgDe('claude-agente')); return { ok: !!r.ok, detalhe: r.detalhe }; },
  },
  narracao: {
    nome: 'Narração gerada neste projeto',
    porque: 'As cenas seguem o tempo da voz: cada frase vira uma cena com a duração da fala.',
    passos: ['Feche este guia.', 'Na etapa 1, escreva ou gere o roteiro.', 'Na etapa 2, clique em "Gerar a narração" (ou envie um áudio seu).', 'Volte à etapa 3 e tente de novo.'],
    conferir: async ({ projeto }) => (projeto?.narracao?.frases?.length ? { ok: true, detalhe: `${projeto.narracao.frases.length} frases medidas.` } : { ok: false, detalhe: 'Este projeto ainda não tem narração.' }),
  },
  ffmpeg: {
    nome: 'FFmpeg',
    porque: 'Junta os quadros em vídeo e trata o áudio.',
    passos: ['Abra um terminal (PowerShell).', 'Rode: winget install Gyan.FFmpeg', 'Feche e abra o ShortsStudio de novo (abrir.cmd) para ele enxergar o programa.', 'Clique em Verificar.'],
    acao: { tipo: 'link', url: 'https://ffmpeg.org/download.html', rotulo: 'Página do FFmpeg ↗' },
    conferir: async () => { const v = await versao('ffmpeg', ['-version']); return v ? { ok: true, detalhe: v.slice(0, 60) } : { ok: false, detalhe: 'O comando ffmpeg não foi encontrado.' }; },
  },
  playwright: {
    nome: 'Playwright (navegador sem janela)',
    porque: 'A skill desenha as cenas numa página e tira os quadros com um navegador invisível.',
    passos: ['Abra um terminal (PowerShell).', 'Rode: npm.cmd install -g playwright', 'Depois rode: npx.cmd playwright install chromium', AVISO_PS, 'Clique em Verificar.'],
    conferir: async () => {
      const locais = [path.join(PASTA_NODE, 'node_modules', 'playwright'), path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'playwright')];
      for (const l of locais) if (await existe(path.join(l, 'package.json'))) return { ok: true, detalhe: 'Instalado em ' + l };
      return { ok: false, detalhe: 'Não achei o Playwright instalado de forma global.' };
    },
  },
  python: {
    nome: 'Python com as bibliotecas de áudio e imagem',
    porque: 'Alguns scripts das skills (tempos, medições, conferência de quadros) são em Python.',
    passos: ['Este computador usa o Python do projeto ShortsAnimados.', 'Confira se a pasta F:\\pure\\ShortsAnimados\\tts\\.venv existe.', 'Se você apagou essa pasta, peça ao Claude para recriar o ambiente de voz.'],
    conferir: async () => { const py = process.env.SHORTS_PY_KOKORO || 'F:\\pure\\ShortsAnimados\\tts\\.venv\\Scripts\\python.exe'; return (await existe(py)) ? { ok: true, detalhe: py } : { ok: false, detalhe: 'Não achei ' + py }; },
  },
  remotionBase: {
    nome: 'Projeto de referência dos bonecos 2D',
    porque: 'O estilo copia os personagens, cenários e a câmera de um projeto Remotion que já funciona neste PC.',
    passos: ['A pasta F:\\pure\\ShortsAnimados precisa existir, com a pasta node_modules dentro.', 'Se node_modules sumiu: abra um terminal nessa pasta e rode npm.cmd install.', AVISO_PS, 'Clique em Verificar.'],
    conferir: async () => ((await existe('F:\\pure\\ShortsAnimados\\src\\components\\Person.tsx')) && (await existe('F:\\pure\\ShortsAnimados\\node_modules\\remotion')) ? { ok: true, detalhe: 'F:\\pure\\ShortsAnimados' } : { ok: false, detalhe: 'Não achei o projeto ShortsAnimados completo (src/components e node_modules/remotion).' }),
  },
  hyperframes: {
    nome: 'HyperFrames (render de HTML para vídeo)',
    porque: 'Os estilos HyperFrames escrevem a cena em HTML com animações GSAP e o HyperFrames transforma em MP4 neste computador (Apache-2.0, sem conta, telemetria desligada).',
    passos: ['Na pasta F:\\pure\\ShortsStudio\\ferramentas\\hyperframes rode: npm.cmd install hyperframes@0.9.107', AVISO_PS, 'Clique em Verificar.'],
    conferir: async () => ((await existe(path.join(PASTA_HF, 'node_modules', 'hyperframes', 'package.json'))) ? { ok: true, detalhe: path.join(PASTA_HF, 'node_modules', '.bin', 'hyperframes.cmd') } : { ok: false, detalhe: 'O HyperFrames não está instalado em ' + PASTA_HF + '.' }),
  },
  kitRicks: {
    nome: 'Kit de mundo 3D com cartões',
    porque: 'É a base do estilo: motor three.js, desenhista de personagens e regras de câmera.',
    passos: ['O kit vem no arquivo ricksclips-style-kit.zip do seu repositório mastof/shorts (pasta assets/kit).', 'Extraia o zip em F:\\pure\\RicksClips, de modo que exista F:\\pure\\RicksClips\\ricksclips-style\\RULEBOOK.md.', 'Dentro de ricksclips-style\\tools rode: npm.cmd install', AVISO_PS, 'Clique em Verificar.'],
    acao: { tipo: 'link', url: 'https://github.com/mastof/shorts/tree/main/assets/kit', rotulo: 'Abrir a pasta do zip ↗' },
    conferir: async () => ((await existe('F:\\pure\\RicksClips\\ricksclips-style\\RULEBOOK.md')) ? ((await existe('F:\\pure\\RicksClips\\ricksclips-style\\tools\\node_modules\\playwright')) ? { ok: true, detalhe: 'F:\\pure\\RicksClips\\ricksclips-style' } : { ok: false, detalhe: 'O kit existe, mas falta rodar npm install em ricksclips-style\\tools.' }) : { ok: false, detalhe: 'Não achei F:\\pure\\RicksClips\\ricksclips-style.' }),
  },
  blender: {
    nome: 'Blender',
    porque: 'Esta skill modela e renderiza em 3D de verdade dentro do Blender.',
    passos: ['Baixe o Blender no site oficial e instale.', 'Clique em Verificar.'],
    acao: { tipo: 'link', url: 'https://www.blender.org/download/', rotulo: 'Baixar o Blender ↗' },
    conferir: async () => {
      const base = 'C:\\Program Files\\Blender Foundation';
      try { const l = await fs.readdir(base); if (l.length) return { ok: true, detalhe: path.join(base, l.sort().at(-1)) }; } catch { /* não instalado */ }
      return { ok: false, detalhe: 'Não achei o Blender em ' + base };
    },
  },
  manimgx: {
    nome: 'Python 3.13 com o pacote manimgx',
    porque: 'O ManimGX é um motor em Python; a skill só ensina a usá-lo.',
    passos: ['Abra um terminal (PowerShell).', 'Instale o Python 3.13: winget install Python.Python.3.13', 'Instale o pacote: py -3.13 -m pip install manimgx', 'Clique em Verificar.'],
    acao: { tipo: 'link', url: 'https://github.com/academa-labs/manimgx', rotulo: 'Página do ManimGX ↗' },
    conferir: async () => { try { const r = await rodar('py', ['-3.13', '-c', 'import manimgx; print(manimgx.__name__)'], { limiteMs: 20000 }); return r.codigo === 0 ? { ok: true, detalhe: 'manimgx encontrado no Python 3.13.' } : { ok: false, detalhe: 'O Python 3.13 com manimgx não respondeu.' }; } catch { return { ok: false, detalhe: 'Não achei o Python 3.13 (comando py).' }; } },
  },
  stickmanNpm: {
    nome: 'Dependências da skill de boneco palito',
    porque: 'O renderizador dela desenha com duas bibliotecas (canvas e sharp) que precisam ser baixadas uma vez.',
    passos: ['Abra um terminal (PowerShell).', 'Entre na pasta: cd "$env:USERPROFILE\\.claude\\skills\\directing-stickman-videos"', 'Rode: npm.cmd ci', AVISO_PS, 'Clique em Verificar.'],
    conferir: async () => { const p = path.join(PASTA_SKILLS, 'directing-stickman-videos', 'node_modules', 'sharp'); return (await existe(p)) ? { ok: true, detalhe: 'Dependências instaladas.' } : { ok: false, detalhe: 'Falta rodar npm ci na pasta da skill.' }; },
  },
  geradorImagem: {
    nome: 'Um gerador de imagem ligado',
    porque: 'Este estilo usa ilustrações geradas por IA como base das cenas.',
    passos: ['Abra Conexões.', 'Ligue um gerador de imagem: o Pollinations já funciona sem conta; os outros pedem login ou chave.', 'Volte e clique em Verificar.'],
    acao: { tipo: 'rota', hash: '#/conexoes', rotulo: 'Abrir Conexões' },
    conferir: async ({ conexoes }) => { const l = conexoes.itens.filter((x) => x.tipo === 'imagem' && x.pronto); return l.length ? { ok: true, detalhe: 'Prontos: ' + l.map((x) => x.nome).join(', ') } : { ok: false, detalhe: 'Nenhum gerador de imagem pronto.' }; },
  },
  acervo: {
    nome: 'Chave gratuita do Pexels ou do Pixabay',
    porque: 'Os vídeos de acervo vêm desses dois sites; eles pedem uma chave gratuita para buscar.',
    passos: ['Crie uma conta gratuita em pexels.com/api (ou pixabay.com/api/docs).', 'Copie a chave que eles mostram.', 'Abra Conexões, cole no cartão do Pexels (ou Pixabay) e clique em Testar.', 'Volte e clique em Verificar.'],
    acao: { tipo: 'link', url: 'https://www.pexels.com/api/', rotulo: 'Pegar a chave do Pexels ↗' },
    conferir: async ({ conexoes }) => { const l = conexoes.itens.filter((x) => x.tipo === 'acervo' && x.pronto); return l.length ? { ok: true, detalhe: 'Pronto: ' + l.map((x) => x.nome).join(', ') } : { ok: false, detalhe: 'Nenhuma chave de acervo cadastrada.' }; },
  },
};

// ---------------------------------------------------------------- ferramentas citadas nas referências (curtas do Clacky)
const PY_VOZ = () => process.env.SHORTS_PY_KOKORO || 'F:\\pure\\ShortsAnimados\\tts\\.venv\\Scripts\\python.exe';
const SITE_PY = () => path.join(path.dirname(path.dirname(PY_VOZ())), 'Lib', 'site-packages');
Object.assign(REQUISITOS, {
  mpfb: {
    nome: 'MPFB (complemento de personagens do Blender)',
    porque: 'O MPFB cria corpos humanos prontos dentro do Blender; o estilo usa ele para os personagens.',
    passos: ['Instale o Blender primeiro (item "Blender").', 'No Blender: Edit → Preferences → Get Extensions, procure "MPFB" e clique em Install.', 'Clique em Verificar.'],
    acao: { tipo: 'link', url: 'https://extensions.blender.org/add-ons/mpfb/', rotulo: 'Página do MPFB ↗' },
    conferir: async () => {
      const base = path.join(process.env.APPDATA || '', 'Blender Foundation', 'Blender');
      let versoes = []; try { versoes = await fs.readdir(base); } catch { return { ok: false, detalhe: 'Não achei as preferências do Blender em ' + base }; }
      for (const v of versoes) {
        for (const sub of [['extensions', 'blender_org', 'mpfb'], ['extensions', 'user_default', 'mpfb'], ['scripts', 'addons', 'mpfb']]) {
          const p = path.join(base, v, ...sub); if (await existe(p)) return { ok: true, detalhe: p };
        }
      }
      return { ok: false, detalhe: 'Não achei o MPFB nas extensões do Blender.' };
    },
  },
  kokoro: {
    nome: 'Voz Kokoro (local, grátis)',
    porque: 'O estilo narra com o Kokoro, que roda neste computador sem custo.',
    passos: ['O ShortsStudio usa o Kokoro do ambiente de voz de F:\\pure\\ShortsAnimados\\tts\\.venv.', 'Se essa pasta sumiu, peça ao Claude para recriar o ambiente de voz.', 'Clique em Verificar.'],
    conferir: async () => ((await existe(path.join(SITE_PY(), 'kokoro'))) ? { ok: true, detalhe: path.join(SITE_PY(), 'kokoro') } : { ok: false, detalhe: 'Não achei o pacote kokoro em ' + SITE_PY() }),
  },
  whisper: {
    nome: 'Whisper (tempo de cada palavra)',
    porque: 'Mede o tempo de cada palavra da narração para a legenda e os cortes baterem com a voz.',
    passos: ['O ShortsStudio usa o faster-whisper do ambiente de voz de F:\\pure\\ShortsAnimados\\tts\\.venv.', `Se faltar, rode: "${PY_VOZ()}" -m pip install faster-whisper`, 'Clique em Verificar.'],
    conferir: async () => { for (const n of ['faster_whisper', 'whisper']) { const p = path.join(SITE_PY(), n); if (await existe(p)) return { ok: true, detalhe: p }; } return { ok: false, detalhe: 'Não achei faster_whisper em ' + SITE_PY() }; },
  },
});

// Pacote Python opcional ("pypkg:rembg"): o Claude Code costuma instalar sozinho quando precisa.
function requisitoPyPkg(mod) {
  return {
    nome: `Pacote Python "${mod}"`, opcional: true,
    porque: 'Usado por uma parte do estilo. Se faltar, o Claude Code pode instalar durante o trabalho.',
    passos: [`Abra um terminal (PowerShell) e rode: "${PY_VOZ()}" -m pip install ${mod === 'cv2' ? 'opencv-python' : mod}`, 'Clique em Verificar.'],
    conferir: async () => ((await existe(path.join(SITE_PY(), mod))) ? { ok: true, detalhe: path.join(SITE_PY(), mod) } : { ok: false, detalhe: `Não achei ${mod} em ${SITE_PY()}` }),
  };
}
// Ferramenta paga/externa ("opc:elevenlabs", "opc:externo:CapCut"): opcional; quando o programa tem o provedor, confere em Conexões.
const NOMES_OPC = { elevenlabs: 'ElevenLabs (voz paga)', higgsfield: 'Higgsfield (imagem e vídeo pagos)', 'codex-imagem': 'ChatGPT Imagem (sua assinatura)' };
function requisitoOpcional(resto) {
  if (resto.startsWith('externo:')) {
    const nome = resto.slice(8);
    return { nome, opcional: true, porque: 'Ferramenta externa citada no original. Opcional: o ShortsStudio faz o vídeo sem ela.', passos: ['Se quiser usar, abra a ferramenta no site dela e traga o resultado para o projeto em Meus arquivos.'], conferir: async () => ({ ok: false, detalhe: 'Opcional, externo ao programa.' }) };
  }
  return {
    nome: NOMES_OPC[resto] || resto, opcional: true,
    porque: 'Opcional: o original usa este serviço, mas dá para trocar por um grátis. Se quiser o mesmo, conecte em Conexões.',
    passos: ['Abra Conexões.', `Conecte "${NOMES_OPC[resto] || resto}" (login ou chave).`, 'Volte e clique em Verificar.'],
    acao: { tipo: 'rota', hash: '#/conexoes', rotulo: 'Abrir Conexões' },
    conferir: async ({ conexoes }) => { const it = conexoes?.itens?.find((x) => x.id === resto); return it?.pronto ? { ok: true, detalhe: it.nome + ' conectado.' } : { ok: false, detalhe: 'Opcional, conecte em Conexões.' }; },
  };
}

// Requisito "a skill X está instalada".
function requisitoSkill(nome, origem) {
  return {
    nome: `Skill "${nome}" instalada`,
    porque: 'É o manual que ensina o Claude a fazer este estilo do começo ao fim.',
    passos: [`A skill fica na pasta ${path.join(PASTA_SKILLS, nome)}.`, origem ? `Origem: ${origem}. Abra o Claude Code e peça: "instale a skill ${nome} de ${origem}".` : `Abra o Claude Code e peça para instalar a skill ${nome}.`, 'Clique em Verificar.'],
    acao: origem ? { tipo: 'link', url: origem.startsWith('http') ? origem : 'https://' + origem, rotulo: 'Abrir a página da skill ↗' } : null,
    conferir: async () => ((await existe(path.join(PASTA_SKILLS, nome, 'SKILL.md'))) ? { ok: true, detalhe: path.join(PASTA_SKILLS, nome) } : { ok: false, detalhe: 'Não achei ' + path.join(PASTA_SKILLS, nome, 'SKILL.md') }),
  };
}

/** Confere a lista de requisitos (ids como 'claude', 'ffmpeg', 'skill:papercraft|github.com/xikhar/papercraft'). */
export async function conferirRequisitos(ids, ctx) {
  const saida = [];
  for (const id of ids) {
    let def = REQUISITOS[id];
    if (!def && id.startsWith('skill:')) { const [nome, origem] = id.slice(6).split('|'); def = requisitoSkill(nome, origem); }
    if (!def && id.startsWith('pypkg:')) def = requisitoPyPkg(id.slice(6).replace(/[^\w.-]/g, ''));
    if (!def && id.startsWith('opc:')) def = requisitoOpcional(id.slice(4));
    if (!def) continue;
    let estado;
    try { estado = await def.conferir(ctx); } catch (e) { estado = { ok: false, detalhe: e.message }; }
    saida.push({ id, nome: def.nome, porque: def.porque, passos: def.passos, acao: def.acao || null, conserto: temConserto(id) ? CONSERTOS[id].rotulo : null, ok: !!estado.ok, detalhe: estado.detalhe || '', opcional: !!def.opcional });
  }
  return saida;
}
