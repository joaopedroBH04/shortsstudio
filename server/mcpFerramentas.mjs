// Executa as ferramentas do MCP (server/mcpDefs.mjs) dentro do servidor, com os dados do próprio app.
// Cada ferramenta devolve um texto (ou um objeto, que vira JSON) para o Claude Code ler.
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FERRAMENTAS } from './mcpDefs.mjs';

const PASTA_SKILLS = path.join(os.homedir(), '.claude', 'skills');
const existe = async (f) => { try { await fsp.access(f); return true; } catch { return false; } };
const normal = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const VAZIAS = new Set(['de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas', 'o', 'a', 'os', 'as', 'e', 'um', 'uma', 'com', 'sobre', 'pra', 'para', 'por', 'estilo', 'curta', 'video', 'short', 'the', 'of', 'in']);

/** Pontua itens pelas palavras da busca: vale mais no título; aceita começo de palavra ("pixel" acha "pixelado"). */
function buscar(itens, consulta, titulo, resto) {
  const palavras = normal(consulta).split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !VAZIAS.has(w));
  if (!palavras.length) return itens;
  const pont = itens.map((i) => {
    const t = normal(titulo(i)), r = normal(resto(i));
    const pal = (s) => s.split(/[^a-z0-9]+/);
    const tp = pal(t), rp = pal(r);
    let s = 0;
    for (const w of palavras) {
      if (tp.includes(w)) s += 4; else if (tp.some((x) => x.startsWith(w) || (w.length > 4 && x.startsWith(w.slice(0, -1))))) s += 3;
      else if (rp.includes(w)) s += 1.5; else if (rp.some((x) => x.startsWith(w))) s += 1;
    }
    if (t.includes(normal(consulta).trim())) s += 6; // título inteiro bate
    return { i, s };
  }).filter((x) => x.s > 0);
  // só os que chegam perto do melhor (menos texto devolvido = menos tokens gastos pelo Claude Code)
  const melhor = Math.max(0, ...pont.map((x) => x.s));
  return pont.filter((x) => x.s >= melhor * 0.5).sort((a, b) => b.s - a.s).map((x) => x.i);
}

const consumoCurto = (c) => (c ? { tokens: c.tokens, tempo: c.tempo, custo: c.custo, modelo: c.modelo, esforco: c.esforco, tags: c.tags } : null);

async function estiloDoApp() {
  await import('./promptsEstilo.mjs'); // aplica as edições do usuário nos textos dos estilos
  return import('./estilos.mjs');
}

async function skillsDoEstilo(requisitos = []) {
  const lista = [];
  for (const r of requisitos.filter((x) => x.startsWith('skill:'))) {
    const [nome, origem] = r.slice(6).split('|');
    lista.push({ nome, instalada: await existe(path.join(PASTA_SKILLS, nome, 'SKILL.md')), origem: origem ? 'https://' + origem : null });
  }
  return lista;
}
const ROTULOS_REQ = { claude: 'Claude Code', narracao: 'narração do vídeo (áudio)', ffmpeg: 'ffmpeg', playwright: 'Playwright com Chromium', python: 'Python (venv do ShortsAnimados)', remotionBase: 'projeto Remotion do ShortsAnimados', kitRicks: 'kit Ricks Clips', manimgx: 'ManimGX', stickmanNpm: 'dependências da skill de boneco palito' };

const EXEC = {
  async buscar_estilos({ texto, tipo } = {}) {
    const { listar } = await import('./cenas.mjs');
    let itens = (await listar()).itens;
    if (tipo) itens = itens.filter((i) => i.modo === tipo);
    const achados = buscar(itens, texto, (i) => `${i.nome} ${i.id}`, (i) => `${i.grupo} ${i.resumo} ${i.previaPrompt || ''} ${(i.consumo?.tags || []).join(' ')}`);
    if (!achados.length) return { achados: 0, aviso: `Nenhum estilo bate com "${texto}". Estes existem:`, estilos: itens.map((i) => ({ id: i.id, nome: i.nome })) };
    return { achados: achados.length, estilos: achados.slice(0, 15).map((i) => ({ id: i.id, modo: i.modo === 'codigo' ? 'animação por código (Claude Code)' : 'imagens geradas', nome: i.nome, grupo: i.grupo, resumo: i.resumo, consumo: consumoCurto(i.consumo) })) };
  },

  async pegar_prompt_estilo({ id, completo } = {}) {
    const { ESTILOS_AGENTE, ESTILOS_IMAGEM, CONSUMO_ESTILO, CONSUMO_PADRAO, CONSUMO_MODOS, pedidoAgente } = await estiloDoApp();
    const chave = String(id || '').trim();
    const ag = ESTILOS_AGENTE.find((e) => e.id === chave);
    if (ag) {
      const skills = await skillsDoEstilo(ag.requisitos);
      const linhas = [
        `# Estilo: ${ag.nome} (id ${ag.id})`, `Grupo: ${ag.grupo || 'Estilos da casa'}`, `Resumo: ${ag.resumo}`, '',
        '## Instrução do estilo (como o ShortsStudio pede ao Claude Code)', ag.instrucao || '(sem instrução própria: use a skill indicada)', '',
        '## Skills necessárias',
        ...(skills.length ? skills.map((s) => `- ${s.nome}: ${s.instalada ? 'instalada' : 'NÃO instalada'}${s.origem ? ` (${s.origem})` : ''}`) : ['- nenhuma skill específica']),
        '', '## Outros requisitos', ...(ag.requisitos || []).filter((r) => !r.startsWith('skill:')).map((r) => `- ${ROTULOS_REQ[r] || r}`),
        '', '## Consumo médio', JSON.stringify(consumoCurto(CONSUMO_ESTILO[ag.id] || CONSUMO_PADRAO)),
        '', 'Entrega padrão do app: vídeo mudo 1080x1920 a 30 fps, uma cena por frase da narração, sem legenda (a legenda entra no editor do ShortsStudio).',
      ];
      if (completo) {
        const modelo = pedidoAgente({ estilo: ag.id, projeto: { largura: 1080, altura: 1920, fps: 30 }, frases: [{ inicio: 0, fim: 4, texto: '(frase 1 da narração)' }, { inicio: 4, fim: 8, texto: '(frase 2...)' }], duracao: 60 });
        linhas.push('', '## Pedido completo que o app monta (exemplo com 60 s e duas frases de mentira)', modelo);
      }
      return linhas.join('\n');
    }
    const im = ESTILOS_IMAGEM.find((e) => e.id === chave || 'img-' + e.id === chave);
    if (im) {
      return [
        `# Estilo de imagem: ${im.nome} (id img-${im.id})`, '', '## Prefixo (vai no começo do prompt de cada imagem, em inglês)', im.prefixo || '',
        '', 'Como o app usa: uma imagem por frase da narração, com a câmera passeando sobre ela. Não precisa de skill.',
        '', '## Consumo médio', JSON.stringify(consumoCurto(CONSUMO_MODOS.imagens)),
      ].join('\n');
    }
    throw new Error(`Estilo "${chave}" não existe. Use buscar_estilos para ver os ids.`);
  },

  async listar_prompts_mae() {
    const { listar } = await import('./promptsMae.mjs');
    return { prompts: (await listar()).map((p) => ({ id: p.id, nome: p.nome, situacao: p.situacao, tipo: p.tipo, segundos: p.segundos, origem: p.padrao ? (p.editado ? 'do app, editado por você' : 'do app') : 'criado por você' })) };
  },

  async pegar_prompt_mae({ id, tema, segundos } = {}) {
    const pm = await import('./promptsMae.mjs');
    const p = (await pm.listar()).find((x) => x.id === String(id || '').trim());
    if (!p) throw new Error(`Prompt mãe "${id}" não existe. Use listar_prompts_mae para ver os ids.`);
    if (!String(tema || '').trim()) return [`# Prompt mãe: ${p.nome} (id ${p.id})`, `Situação: ${p.situacao}`, `Duração padrão: ${p.segundos} s`, 'Marcadores: {tema} {segundos} {palavras} {canal}', '', p.texto].join('\n');
    const canais = await import('./canais.mjs');
    const canal = canais.resumoParaRoteiro(await canais.ativo().catch(() => null));
    const s = segundos ? Math.min(300, Math.max(10, Number(segundos) || p.segundos)) : p.segundos;
    const m = await pm.montar(p.id, { tema: String(tema).trim().slice(0, 2000), segundos: s, canal });
    return [`# Prompt mãe: ${p.nome}, montado para ${s} s`, '', '## Sistema', m.sistema, '', '## Pedido', m.mensagem].join('\n');
  },

  async buscar_curtas({ texto } = {}) {
    const { biblioteca } = await import('./clacky.mjs');
    const b = await biblioteca();
    if (!b.disponivel) return { achados: 0, aviso: 'A biblioteca de curtas não está baixada neste computador (Recursos → Prompts no app).' };
    const achados = buscar(b.itens, texto, (i) => i.titulo, (i) => `${i.estilo} ${i.resumo} ${i.autor} ${i.formato}`);
    if (!achados.length) return { achados: 0, aviso: `Nenhum curta bate com "${texto}".`, titulos: b.itens.slice(0, 40).map((i) => ({ id: i.id, titulo: i.titulo })) };
    return { achados: achados.length, curtas: achados.slice(0, 12).map((i) => ({ id: i.id, titulo: i.titulo, estilo: i.estilo, formato: i.formato, autor: i.autor || null, resumo: String(i.resumo || '').slice(0, 240), estiloDoAppMaisParecido: i.estiloSugerido ? `${i.estiloSugerido} (${i.estiloSugeridoNome})` : null })) };
  },

  async pegar_curta({ id } = {}) {
    const { biblioteca } = await import('./clacky.mjs');
    const b = await biblioteca();
    const i = (b.itens || []).find((x) => String(x.id) === String(id || '').trim());
    if (!i) throw new Error(`Curta "${id}" não encontrado. Use buscar_curtas.`);
    return [
      `# ${i.titulo}`, `Autor: ${i.autor || 'não informado'}${i.link ? ` · ${i.link}` : ''} · fonte: ${b.fonte || 'Clacky'}`,
      `Estilo: ${i.estilo || '—'} · formato: ${i.formato || '—'}`, i.resumo ? `Resumo: ${i.resumo}` : '',
      i.ferramentas?.length ? `Ferramentas usadas: ${i.ferramentas.map((f) => f.nome).join(', ')}` : '',
      i.estiloSugerido ? `Estilo do ShortsStudio mais parecido: ${i.estiloSugerido} (${i.estiloSugeridoNome}) — pegar_prompt_estilo traz a instrução.` : '',
      i.tresD?.skills?.length ? `Skills sugeridas: ${i.tresD.skills.map((s) => `${s.nome}${s.instalada ? '' : ' (não instalada)'}`).join(', ')}` : '',
      '', '## Prompt original (mantenha o crédito do autor ao reaproveitar)', i.prompt || '(este curta não traz o prompt)',
      i.metadados ? '\n## Metadados\n' + i.metadados : '',
    ].filter((l) => l !== '').join('\n');
  },

  async listar_skills({ texto } = {}) {
    const [{ skills: instaladas }, { skills: comunidade }] = await Promise.all([import('./canais.mjs'), import('./clacky.mjs')]);
    const inst = await instaladas();
    const com = await comunidade();
    const fi = buscar(inst, texto, (s) => `${s.nome} ${s.pasta}`, (s) => s.descricao);
    const fc = buscar(com.skills || [], texto, (s) => `${s.nome || ''} ${s.id}`, (s) => `${s.descricao || s.resumo || ''}`);
    return {
      instaladas: fi.map((s) => ({ nome: s.nome, pasta: `~/.claude/skills/${s.pasta}`, descricao: s.descricao.slice(0, 200) })),
      comunidade: fc.map((s) => ({ id: s.id, nome: s.nome || s.id, instalada: !!s.instalada, instalar: s.instalar || null, descricao: String(s.descricao || s.resumo || '').slice(0, 200), autor: s.autor || null })),
    };
  },

  async criar_projeto({ nome, tema } = {}, ctx = {}) {
    const n = String(nome || '').trim().slice(0, 80);
    if (!n) throw new Error('Diga o nome do projeto.');
    const projetos = await import('./projetos.mjs');
    const p = await projetos.criar(n, 'short');
    if (String(tema || '').trim()) { p.roteiro = { ...(p.roteiro || {}), tema: String(tema).trim().slice(0, 2000) }; await projetos.salvar(p.id, p); }
    return { ok: true, id: p.id, nome: p.nome, abrir: `${ctx.base || 'http://127.0.0.1:4830'}/#/criar/${p.id}`, aviso: 'Só o rascunho foi criado. Roteiro, voz e cenas são feitos na tela Criar.' };
  },
};

export const nomes = () => FERRAMENTAS.map((f) => f.name);

/** Roda uma ferramenta. Devolve { texto, erro }. Nunca lança. */
export async function executar(nome, args, ctx) {
  const f = EXEC[nome];
  if (!f) return { erro: true, texto: `Ferramenta desconhecida: ${nome}` };
  try {
    const v = await f(args && typeof args === 'object' ? args : {}, ctx);
    return { erro: false, texto: typeof v === 'string' ? v : JSON.stringify(v) };
  } catch (e) { return { erro: true, texto: e?.message || String(e) }; }
}
