// Tarefas de geração (roteiro, voz, imagem, vídeo, agente) e as conexões salvas.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { PASTA_DADOS, novoId, rodar } from './util.mjs';
import * as projetos from './projetos.mjs';
import { PASTA_PROJETOS } from './util.mjs';
import * as metricas from './metricas.mjs';
import * as canais from './canais.mjs';
import * as postiz from './postiz.mjs';
import * as cortes from './cortes.mjs';
import * as promptsMae from './promptsMae.mjs';
import './promptsEstilo.mjs'; // aplica os prompts de estilo editados em Configurações
import { iniciarAgente, acompanharAgente, pararAgente, trabalhosPendentes, lerEstado } from './agenteSolto.mjs';
import { conferirRequisitos, consertar } from './requisitos.mjs';
import { blindarInstrucao, REGRA_HISTORIA } from './clacky.mjs';
import { linhaChamada, CONSUMO_ESTILO, CONSUMO_PADRAO, CONSUMO_MODOS, requisitosDe, pedidoRoteiro, pedidoCenas, pedidoAgente, pedidoFolhaDePersonagem, ESTILOS_AGENTE, ESTILOS_IMAGEM, TIPOS_CONTEUDO } from './estilos.mjs';

// ---------- provedores (carregados sob demanda para o servidor subir mesmo se faltar algo) ----------
let _prov = null;
export async function provedores() {
  if (_prov) return _prov;
  try { _prov = await import('./provedores/index.mjs'); }
  catch (e) { throw new Error('A camada de provedores não carregou: ' + e.message); }
  return _prov;
}

// ---------- conexões ----------
const ARQ = path.join(PASTA_DADOS, 'conexoes.json');
async function lerConexoes() {
  try { return JSON.parse(await fsp.readFile(ARQ, 'utf8')); } catch { return { cfg: {}, padroes: {} }; }
}
async function gravarConexoes(c) {
  await fsp.mkdir(PASTA_DADOS, { recursive: true });
  await fsp.writeFile(ARQ, JSON.stringify(c, null, 1));
}
export async function cfgDe(id) {
  const P = await provedores();
  const c = await lerConexoes();
  const item = P.CATALOGO.find((x) => x.id === id);
  if (!item) throw new Error('Provedor desconhecido: ' + id);
  const base = item.usaChaveDe ? (c.cfg[item.usaChaveDe] || {}) : {};
  const padrao = Object.fromEntries((item.campos || []).filter((f) => f.padrao != null).map((f) => [f.id, f.padrao]));
  return { ...padrao, ...base, ...(c.cfg[id] || {}) };
}
export function acessoDe(item) {
  if (item.acesso) return item.acesso;
  if (item.semChave) return /(^|-)cli$|agente/.test(item.id) ? 'assinatura' : 'gratis';
  return 'chave';
}
function pronto(item, cfg) {
  if (item.semChave) return true;
  return (item.campos || []).filter((f) => f.segredo).every((f) => !!cfg[f.id]);
}
const cacheAssinatura = new Map();
// Conferir uma assinatura abre o programa (Claude Code, Codex…) e leva ~1 s cada. A tela não espera:
// devolve o último resultado na hora e confere de novo em segundo plano quando passa de 45 s.
const conferindo = new Map();
function conferirAssinatura(P, id, cfg) {
  if (!conferindo.has(id)) {
    conferindo.set(id, (async () => {
      let estado; try { estado = await P.testar(id, cfg); } catch (e) { estado = { ok: false, detalhe: e.message }; }
      cacheAssinatura.set(id, { quando: Date.now(), estado });
      conferindo.delete(id);
      return estado;
    })());
  }
  return conferindo.get(id);
}
async function estadoAssinatura(P, id, cfg) {
  const c = cacheAssinatura.get(id);
  if (c) { if (Date.now() - c.quando > 45000) conferirAssinatura(P, id, cfg); return c.estado; }
  return conferirAssinatura(P, id, cfg); // primeira vez: espera (as várias rodam juntas)
}
/** Chamado ao subir o servidor: deixa as assinaturas conferidas antes da primeira tela. */
export async function aquecerConexoes() { try { await listarConexoes(); } catch { /* segue */ } }
export async function listarConexoes() {
  const P = await provedores();
  const c = await lerConexoes();
  // confere as assinaturas todas de uma vez (antes era uma depois da outra)
  const estados = new Map(await Promise.all(P.CATALOGO.filter((i) => acessoDe(i) === 'assinatura').map(async (i) => [i.id, await estadoAssinatura(P, i.id, await cfgDe(i.id))])));
  const itens = [];
  for (const item of P.CATALOGO) {
    const cfg = await cfgDe(item.id);
    const acesso = acessoDe(item);
    // Assinatura só conta como pronta com o programa instalado e o login feito (conferido de verdade, com cache).
    const estado = acesso === 'assinatura' ? estados.get(item.id) : null;
    itens.push({
      ...item,
      acesso,
      falta: estado?.falta || null,
      pronto: estado ? !!estado.ok : pronto(item, cfg),
      // Segredo nunca volta para a tela: só a informação de que está preenchido.
      valores: Object.fromEntries((item.campos || []).map((f) => [f.id, f.segredo ? (cfg[f.id] ? '••••' + String(cfg[f.id]).slice(-4) : '') : (cfg[f.id] ?? '')])),
    });
  }
  return { itens, padroes: c.padroes || {}, tiposConteudo: TIPOS_CONTEUDO, estilosImagem: ESTILOS_IMAGEM, estilosAgente: ESTILOS_AGENTE.map(({ id, nome, resumo, grupo }) => ({ id, nome, resumo, grupo: grupo || 'Estilos da casa', consumo: CONSUMO_ESTILO[id] || CONSUMO_PADRAO })), consumoModos: CONSUMO_MODOS };
}
export async function salvarConexao(id, valores) {
  const P = await provedores();
  const item = P.CATALOGO.find((x) => x.id === id);
  if (!item) throw new Error('Provedor desconhecido: ' + id);
  const c = await lerConexoes();
  const dono = item.usaChaveDe || id;
  for (const f of item.campos || []) {
    if (!(f.id in valores)) continue;
    const v = String(valores[f.id] ?? '').trim();
    if (f.segredo && v.startsWith('••••')) continue; // tela devolveu a máscara: não mexe
    const alvo = f.segredo ? dono : id;
    c.cfg[alvo] = c.cfg[alvo] || {};
    if (v) c.cfg[alvo][f.id] = v; else delete c.cfg[alvo][f.id];
  }
  await gravarConexoes(c);
  return { ok: true };
}
export async function salvarPadroes(padroes) {
  const c = await lerConexoes();
  c.padroes = { ...(c.padroes || {}), ...padroes };
  await gravarConexoes(c);
  return c.padroes;
}
export async function testarConexao(id) {
  const P = await provedores();
  cacheAssinatura.clear();
  try { return await P.testar(id, await cfgDe(id)); }
  catch (e) { return { ok: false, detalhe: e.message }; }
}

// ---------- tarefas ----------
const tarefas = new Map();
export function criarTarefa(titulo, fn, idFixo) {
  const t = { id: idFixo || novoId(10), titulo, estado: 'rodando', log: [], resultado: null, erro: null, inicio: Date.now(), cancelar: null };
  tarefas.set(t.id, t);
  const log = (m) => { t.log.push(String(m).slice(0, 600)); if (t.log.length > 400) t.log.splice(0, t.log.length - 400); };
  const progresso = (fracao, etapa) => { t.progresso = Math.max(0, Math.min(1, Number(fracao) || 0)); if (etapa) t.etapa = String(etapa).slice(0, 160); };
  Promise.resolve().then(() => fn({ log, tarefa: t, progresso }))
    .then((r) => { if (t.estado === 'rodando') { t.estado = 'pronto'; t.resultado = r ?? null; } })
    .catch((e) => { if (t.estado === 'rodando') { t.estado = 'erro'; t.erro = e?.message || String(e); } })
    .finally(() => { t.fim = Date.now(); setTimeout(() => tarefas.delete(t.id), 30 * 60 * 1000).unref?.(); });
  return { tarefa: t.id };
}
export function verTarefa(id, desde = 0) {
  const t = tarefas.get(id);
  if (!t) throw new Error('Tarefa não encontrada (o servidor pode ter reiniciado)');
  return { id: t.id, titulo: t.titulo, estado: t.estado, log: t.log.slice(desde), total: t.log.length, progresso: t.progresso ?? null, etapa: t.etapa || null, resultado: t.resultado, erro: t.erro, uso: t.uso || null, segundos: ((t.fim || Date.now()) - t.inicio) / 1000 };
}
export function cancelarTarefa(id) {
  const t = tarefas.get(id);
  if (t && t.estado === 'rodando') { t.estado = 'erro'; t.erro = 'Cancelada'; try { t.cancelar?.(); } catch { /* já terminou */ } }
  return { ok: true };
}

// ---------- roteiro e cenas ----------
export const frasesDe = (texto) => String(texto || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

function extrairJson(texto) {
  const s = String(texto);
  const cerca = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  const bruto = cerca ? cerca[1] : s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1);
  try { return JSON.parse(bruto); } catch { throw new Error('O modelo não devolveu JSON válido. Tente de novo ou troque de modelo.'); }
}

// Lê o texto de uma página (só http/https, até 3 MB) e tira o HTML, para servir de fonte do roteiro.
const ENTIDADES = { '&nbsp;': ' ', '&amp;': '&', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&lt;': '<', '&gt;': '>' };
export async function lerLink(link) {
  let u;
  try { u = new URL(String(link).trim()); } catch { throw new Error('Link inválido: ' + String(link).slice(0, 80)); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('O link precisa começar com http ou https.');
  let r;
  try { r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'Mozilla/5.0 (leitor de texto)', accept: 'text/html,text/plain;q=0.9' } }); }
  catch { throw new Error('Não consegui abrir ' + u.hostname + '. Cole o texto no campo do tema em vez do link.'); }
  if (!r.ok) throw new Error('A página ' + u.hostname + ' respondeu ' + r.status + '. Cole o texto no campo do tema em vez do link.');
  const bruto = (await r.text()).slice(0, 3000000);
  const corpo = /<article[\s\S]*<\/article>/i.exec(bruto)?.[0] || /<main[\s\S]*<\/main>/i.exec(bruto)?.[0] || bruto;
  const texto = corpo
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|aside)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(nbsp|amp|quot|#39|apos|lt|gt);/g, (m) => ENTIDADES[m] || ' ')
    .replace(/\s+/g, ' ').trim();
  if (texto.length < 300) throw new Error('Não achei texto suficiente em ' + u.hostname + ' (a página pode exigir login ou montar o texto por script). Cole o texto no campo do tema.');
  return { origem: u.hostname, texto: texto.slice(0, 9000) };
}

// Ritmo real da voz (palavras por minuto), medido nas narrações já feitas; sem nenhuma ainda, 155.
let ritmoCache = null;
export async function ritmoDaVoz() {
  if (ritmoCache && ritmoCache.t > Date.now() - 10 * 60_000) return ritmoCache.ppm;
  const medidas = [];
  try {
    for (const d of await fsp.readdir(PASTA_PROJETOS)) {
      try {
        const p = JSON.parse(await fsp.readFile(path.join(PASTA_PROJETOS, d, 'projeto.json'), 'utf8'));
        const frases = p.narracao?.frases; const nar = frases?.length && p.midia?.find((m) => m.id === p.narracao.midia);
        if (!nar?.duracao || nar.duracao < 10) continue;
        const pal = frases.map((f) => f.texto).join(' ').split(/\s+/).filter(Boolean).length;
        const ppm = pal / (nar.duracao / 60); if (ppm > 90 && ppm < 260) medidas.push(ppm);
      } catch { /* projeto sem narração */ }
    }
  } catch { /* sem projetos */ }
  medidas.sort((a, b) => a - b);
  const ppm = medidas.length >= 2 ? Math.round(medidas[Math.floor(medidas.length / 2)]) : 155;
  ritmoCache = { t: Date.now(), ppm };
  return ppm;
}

export function gerarRoteiro({ provedor, modelo, tema, tipo, segundos, minimo, cta, comSistema, links, promptMae, promptMaeTexto, preRoteiro, pesquisar, finalAberto }) {
  minimo = Math.max(0, Math.min(600, Number(minimo) || 0));
  segundos = Math.max(Number(segundos) || 60, minimo); // o alvo nunca fica abaixo do mínimo
  const lista = String(links || '').split(/\s+/).map((l) => l.trim()).filter(Boolean).slice(0, 4);
  if (!String(tema || '').trim() && !lista.length) throw new Error('Escreva o tema ou cole um link.');
  return criarTarefa('Roteiro', async ({ log, progresso }) => {
    const P = await provedores();
    const fontes = [];
    for (const [i, l] of lista.entries()) { progresso(0.1 * (i / lista.length), 'Lendo as fontes'); log('Lendo ' + l.slice(0, 70) + '…'); const t = await lerLink(l); fontes.push(t); log(`  ${t.texto.length} caracteres de ${t.origem}`); }
    if (tipo === 'real' && fontes.length === 1) log('Dica: histórias reais pedem pelo menos duas fontes para conferir nomes, datas e números.');
    // História real, curiosidade e resumo: pesquisa na web os nomes, lugares, datas e números antes de escrever.
    let pesquisa = null;
    if (pesquisar !== false && ['real', 'curiosidade', 'resumo'].includes(tipo) && !fontes.length && String(tema || '').trim()) {
      progresso(0.05, 'Pesquisando os fatos na web'); log('Pesquisando nomes, lugares, datas e números na web (uns 30 a 90 s)…');
      try {
        const { pesquisarNaWeb } = await import('./provedores/agente.mjs');
        pesquisa = await pesquisarNaWeb({ tema: String(tema).trim(), tipo, cfg: await cfgDe('claude-cli') });
        log(`✓ ${pesquisa.fatos.length} fatos com fonte.`);
        for (const f of pesquisa.fatos.slice(0, 12)) log(`  • ${f.fato}${f.fonte ? ' (' + f.fonte + ')' : ''}`);
        for (const i of (pesquisa.incertezas || []).slice(0, 3)) log('  ⚠ ' + i);
        const texto = [pesquisa.resumo ? 'Resumo: ' + pesquisa.resumo : '', 'Fatos (com fonte):', ...pesquisa.fatos.map((f) => `- ${f.fato} [${f.fonte || 'fonte'}${f.url ? ' ' + f.url : ''}]`),
          pesquisa.pessoas?.length ? 'Pessoas: ' + pesquisa.pessoas.join('; ') : '', pesquisa.lugares?.length ? 'Lugares: ' + pesquisa.lugares.join('; ') : '',
          pesquisa.datas?.length ? 'Datas: ' + pesquisa.datas.join('; ') : '', pesquisa.numeros?.length ? 'Números: ' + pesquisa.numeros.join('; ') : '',
          pesquisa.incertezas?.length ? 'Incertezas (não afirme como certo; use a versão mais aceita ou diga "por volta de"): ' + pesquisa.incertezas.join('; ') : ''].filter(Boolean).join('\n');
        fontes.push({ origem: 'pesquisa na web', texto });
      } catch (e) { log('⚠ Não deu para pesquisar na web (' + e.message + '). Sigo só com o tema.'); }
    }
    const perfil = canais.resumoParaRoteiro(await canais.ativo().catch(() => null), tipo);
    // Chamada final: a escrita na tela, senão a do tipo. Com final em aberto, quem fecha é a pergunta A/B.
    const chamada = finalAberto ? '' : (cta != null ? String(cta) : (TIPOS_CONTEUDO.find((x) => x.id === tipo)?.cta || ''));
    // Prompt mãe (curto, gasta menos): vale quando não há fontes para ler; com fontes, o pedido completo cuida delas.
    let pedido = (promptMae || promptMaeTexto) && !fontes.length && !comSistema ? await promptsMae.montar(promptMae, { tema: String(tema).trim(), segundos, canal: perfil, texto: promptMaeTexto }) : null;
    if (pedido) { log('Usando o prompt mãe "' + promptMae + '".'); if (chamada) pedido.mensagem += '\n' + linhaChamada(chamada); }
    else {
      pedido = pedidoRoteiro({ tema: String(tema || '').trim() || 'o assunto das fontes', tipo, segundos, comSistema, fontes, cta: chamada });
      if (perfil) { pedido.mensagem += '\n\n' + perfil; log('Usando o perfil do canal ativo.'); }
    }
    const pre = String(preRoteiro || '').trim();
    // Pré-roteiro vindo de um curta de referência: é só a ESTRUTURA; o assunto continua sendo o tema do usuário.
    if (pre && /^Formato do curta de refer[êe]ncia/i.test(pre)) { pedido.mensagem += '\n\nUse esta ESTRUTURA de roteiro (vem de um curta de referência; o assunto, os personagens e as falas são os do tema acima, nunca os da referência). Se ela brigar com o formato do tipo pedido acima, vale esta estrutura; a duração e as regras de linha continuam as de cima:\n' + pre.slice(0, 1500); log('Seguindo a estrutura do curta de referência.'); }
    else if (pre) { pedido.mensagem += '\n\nSiga esta linha da história (pré-roteiro escolhido pelo usuário), sem mudar a premissa nem o final:\n' + pre.slice(0, 1500); log('Seguindo o pré-roteiro da história escolhida.'); }
    if (finalAberto) {
      pedido.mensagem += '\n\nFINAL EM ABERTO (os comentários decidem): NÃO resolva a história. Leve até o momento da escolha e termine com UMA frase que pergunta ao público, no formato "Comenta A se [opção A] ou B se [opção B]". As duas opções têm que ser fortes e diferentes.'
        + '\nDepois do roteiro, escreva uma linha só com "FINAL A:" e embaixo de 3 a 6 frases (uma por linha) que contam o final A; depois uma linha só com "FINAL B:" e de 3 a 6 frases do final B.'
        + '\nCada final começa com uma frase curta que lembra a escolha (ex.: "Vocês escolheram A: ..."), continua a MESMA história com os MESMOS personagens e lugar, e fecha com uma virada própria. Mesmas regras de linha do roteiro.';
      log('Final em aberto: escrevendo o Final A e o Final B.');
    }
    const ppm = await ritmoDaVoz();
    const palavrasMin = Math.ceil((minimo / 60) * ppm);
    if (minimo) {
      pedido.mensagem += `\n\nTEMPO MÍNIMO: narrado, o vídeo tem que durar PELO MENOS ${minimo} s, ou seja, o roteiro precisa de PELO MENOS ${palavrasMin} palavras${finalAberto ? ' (sem contar o Final A e o Final B)' : ''}. Se a história parecer curta, desenvolva: detalhes concretos, uma complicação a mais, reações e consequências. Nada de enrolação, repetição ou frase vazia para encher.`;
      log(`Tempo mínimo: ${minimo} s (pelo menos ${palavrasMin} palavras no ritmo da sua voz, ${ppm} palavras por minuto).`);
    }
    log(`Pedindo o roteiro a ${provedor}${modelo ? ' / ' + modelo : ''}…`);
    const r = await P.llm({ provedor, modelo, ...pedido, cfg: await cfgDe(provedor) });
    // Final em aberto: separa "FINAL A:" e "FINAL B:" do corpo do roteiro
    let finais = null, corpo = r.texto;
    if (finalAberto) {
      const mA = /^\s*\**\s*FINAL\s*A\s*:?\s*\**\s*$/im.exec(corpo), mB = /^\s*\**\s*FINAL\s*B\s*:?\s*\**\s*$/im.exec(corpo);
      if (mA && mB && mB.index > mA.index) {
        const limpa = (t) => frasesDe(t).map((l) => l.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, '').trim()).filter((l) => l && !/^AVISO\s*:/i.test(l));
        finais = { A: limpa(corpo.slice(mA.index + mA[0].length, mB.index)), B: limpa(corpo.slice(mB.index + mB[0].length)) };
        corpo = corpo.slice(0, mA.index);
        log(`✓ Final A (${finais.A.length} frases) e Final B (${finais.B.length} frases) prontos.`);
      } else log('⚠ O modelo não separou o Final A e o Final B; o roteiro saiu sem eles.');
    }
    const limparLinhas = (t) => frasesDe(t).map((l) => l.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, '').replace(/^["“](.*)["”]$/, '$1'));
    let linhas = limparLinhas(corpo);
    // Tempo mínimo: se saiu curto, pede para esticar (até 2 vezes) mantendo gancho, premissa e final.
    const contaPal = (ls) => ls.filter((l) => !/^AVISO\s*:/i.test(l)).join(' ').split(/\s+/).filter(Boolean).length;
    for (let volta = 1; minimo && volta <= 2 && contaPal(linhas) < palavrasMin * 0.97; volta++) {
      const tem = contaPal(linhas);
      log(`O roteiro deu ${tem} palavras (≈ ${Math.round(tem / ppm * 60)} s), abaixo do mínimo de ${minimo} s. Esticando a história (${volta}ª vez)…`);
      progresso(0.6 + volta * 0.15, 'Esticando o roteiro até o tempo mínimo');
      const atual = linhas.filter((l) => !/^AVISO\s*:/i.test(l)).join('\n');
      const esticar = await P.llm({ provedor, modelo, sistema: pedido.sistema, cfg: await cfgDe(provedor),
        mensagem: `${pedido.mensagem}\n\n---\nVocê já escreveu este roteiro, mas ele ficou CURTO: tem ${tem} palavras e precisa de PELO MENOS ${palavrasMin} (≈ ${minimo} s narrado).\n\n${atual}\n\n---\nReescreva o roteiro COMPLETO com pelo menos ${palavrasMin} palavras. Mantenha o mesmo gancho (primeira frase), a mesma premissa, os mesmos personagens e o mesmo final${finalAberto ? ' (a última frase continua sendo a pergunta "Comenta A ... ou B ...")' : ''}. Estique pelo MEIO: acrescente acontecimentos, detalhes concretos, uma complicação, reações e consequências que façam sentido na história. Sem repetir ideias e sem frases de enchimento. Mesmas regras de linha. Responda só com o roteiro${finalAberto ? ', sem o Final A e o Final B' : ''}.` });
      let novo = esticar.texto;
      const corte = /^\s*\**\s*FINAL\s*A\s*:?/im.exec(novo); if (corte) novo = novo.slice(0, corte.index);
      const novas = limparLinhas(novo);
      if (contaPal(novas) > tem) linhas = novas; else break;
    }
    if (chamada) log('Final para interagir: "' + chamada + '"');
    if (minimo) { const tem = contaPal(linhas); log(`${tem >= palavrasMin * 0.97 ? '✓' : '⚠'} Roteiro com ${tem} palavras: ≈ ${Math.round(tem / ppm * 60)} s narrado (mínimo ${minimo} s).`); }
    const avisos = linhas.filter((l) => /^AVISO\s*:/i.test(l)).map((l) => l.replace(/^AVISO\s*:\s*/i, ''));
    for (const a of avisos) log('⚠ ' + a);
    return { texto: linhas.filter((l) => !/^AVISO\s*:/i.test(l)).join('\n'), avisos, fontes: fontes.map((x) => x.origem), pesquisa, finais, ritmo: ppm, minimo };
  });
}

// "Gerar 20 histórias": a IA propõe ideias de um tema e o usuário só escolhe uma (prompt curto, modelo barato).
const PEDIDO_IDEIAS = {
  historia: 'Crie {n} premissas no formato "Nesse mundo, [regra absurda]". Cada regra cabe numa frase de até 15 palavras, tem uma consequência visual fácil de animar (cor, número, objeto, marca no corpo) e permite uma virada emocional no final.',
  real: 'Liste {n} casos REAIS e verificáveis que dão um Short narrado. Só casos que você tem certeza que aconteceram; nada inventado.',
  curiosidade: 'Liste {n} curiosidades verdadeiras, cada uma como uma pergunta que dá vontade de saber a resposta.',
  terror: 'Crie {n} premissas de terror leve (sem violência explícita), cada uma com uma regra de sobrevivência estranha.',
  infantil: 'Crie {n} historinhas para crianças de 3 a 8 anos, com um bichinho ou criança protagonista e uma pequena lição sem sermão.',
  resumo: 'Liste {n} obras (mitos, livros em domínio público, fatos históricos) que rendem um resumo narrado emocionante.',
};
/**
 * Cria um projeto novo com o Final A ou B de um vídeo de final em aberto: mesmo estilo de cenas, mesmas preferências
 * (tipo, legenda, voz) e um ponteiro para o trabalho de animação do original, para o agente reaproveitar personagens e código.
 */
export async function criarFinal(id, qual) {
  qual = String(qual || '').toUpperCase() === 'B' ? 'B' : 'A';
  const orig = await projetos.ler(id);
  const frases = orig.roteiro?.finais?.[qual];
  if (!frases?.length) throw new Error(`Este projeto não tem o Final ${qual}. Gere o roteiro com "Final em aberto" ligado.`);
  const novo = await projetos.duplicar(id);
  const base = String(orig.nome || 'Vídeo').replace(/\s+—\s+Final [AB]$/, '');
  // último trabalho de animação do original que entregou vídeo
  let pastaAgente = null;
  try {
    const raiz = path.join(projetos.pastaDo(id), 'agente');
    const itens = await Promise.all((await fsp.readdir(raiz)).map(async (n) => { const p = path.join(raiz, n); const st = await fsp.stat(path.join(p, 'saida.mp4')).catch(() => null); return st ? { p, t: st.mtimeMs } : null; }));
    pastaAgente = itens.filter(Boolean).sort((a, b) => b.t - a.t)[0]?.p || null;
  } catch { /* o original não foi animado por código */ }
  const p = await projetos.ler(novo.id);
  Object.assign(p, {
    nome: `${base} — Final ${qual}`, nomeado: true,
    roteiro: { tema: orig.roteiro?.tema || '', links: '', texto: frases.join('\n'), preRoteiro: '', finalDe: { projeto: id, qual } },
    continuacao: { projeto: id, nome: orig.nome, qual, pastaAgente },
  });
  delete p.narracao; p.trilhas = projetos.projetoVazio('x').trilhas;
  await projetos.salvar(novo.id, p);
  return { id: novo.id, nome: p.nome, pastaAgente };
}

export function gerarIdeias({ provedor, modelo, tema, tipo = 'historia', quantidade = 20 }) {
  return criarTarefa('20 histórias', async ({ log }) => {
    const n = Math.min(30, Math.max(5, Number(quantidade) || 20));
    const P = await provedores();
    const pedido = (PEDIDO_IDEIAS[tipo] || PEDIDO_IDEIAS.historia).replace('{n}', String(n));
    const mensagem = ['Você é roteirista de YouTube Shorts em português do Brasil, público de 10 a 25 anos.', 'Tema: ' + (String(tema || '').trim() || 'livre (escolha temas variados)') + '.', pedido,
      'Para cada uma dê: "titulo" (até 8 palavras), "ideia" (a premissa em 1 frase, pronta para virar o tema do vídeo), "problema" (o conflito, 1 linha) e "virada" (o final, 1 linha).',
      'Não use personagens, marcas ou nomes de obras protegidas.',
      'Responda só com JSON: {"ideias":[{"titulo":"","ideia":"","problema":"","virada":""}]} com ' + n + ' itens.'].join('\n');
    log('Pedindo ' + n + ' ideias a ' + provedor + '…');
    const r = await P.llm({ provedor, modelo, sistema: 'Responda só com JSON válido.', mensagem, json: true, cfg: await cfgDe(provedor) });
    const j = extrairJson(r.texto);
    const ideias = (j.ideias || []).map((x) => ({ titulo: String(x.titulo || '').slice(0, 90), ideia: String(x.ideia || '').slice(0, 300), problema: String(x.problema || '').slice(0, 200), virada: String(x.virada || '').slice(0, 200) })).filter((x) => x.ideia);
    if (!ideias.length) throw new Error('O modelo não devolveu ideias. Tente de novo ou troque o modelo.');
    log('✓ ' + ideias.length + ' ideias.');
    return { ideias };
  });
}

export function gerarCenas({ provedor, modelo, frases, estilo, tema, fraseDeEstilo }) {
  return criarTarefa('Prompts de imagem', async ({ log }) => {
    const P = await provedores();
    const pedido = pedidoCenas({ frases, estilo, tema, fraseDeEstilo });
    log(`Pedindo os prompts de ${frases.length} cenas a ${provedor}…`);
    const r = await P.llm({ provedor, modelo, sistema: pedido.sistema, mensagem: pedido.mensagem, json: true, cfg: await cfgDe(provedor) });
    const j = extrairJson(r.texto);
    const cenas = frases.map((f, i) => {
      const c = (j.cenas || []).find((x) => Number(x.n) === i + 1) || (j.cenas || [])[i] || {};
      return { n: i + 1, frase: f, prompt: `${pedido.prefixo}. ${c.prompt || f}${j.personagem ? `. Main character: ${j.personagem}` : ''}`, destaque: c.destaque || '' };
    });
    return { cenas, personagem: j.personagem || '', folha: j.personagem ? pedidoFolhaDePersonagem({ personagem: j.personagem, prefixo: pedido.prefixo }) : '' };
  });
}

// ---------- voz ----------
// Distribui as palavras medidas entre as frases do roteiro, na ordem.
export function temposPorFrase(frases, palavras, duracao) {
  const contagens = frases.map((f) => f.split(/\s+/).filter(Boolean).length);
  const total = contagens.reduce((a, b) => a + b, 0) || 1;
  const fator = palavras.length / total;
  let acumulado = 0;
  return frases.map((texto, i) => {
    const de = Math.min(palavras.length - 1, Math.round(acumulado * fator));
    acumulado += contagens[i];
    const ate = Math.min(palavras.length - 1, Math.max(de, Math.round(acumulado * fator) - 1));
    const inicio = palavras.length ? palavras[de].s : (duracao * i) / frases.length;
    const fim = palavras.length ? palavras[ate].e : (duracao * (i + 1)) / frases.length;
    return { n: i + 1, texto, inicio, fim, de, ate };
  }).map((f, i, todas) => ({ ...f, inicio: i === 0 ? 0 : f.inicio, fim: i === todas.length - 1 ? duracao : Math.max(f.fim, todas[i + 1].inicio) }));
}

async function juntarAudios(arquivos, saida, pausa = 0.18) {
  const args = ['-y', '-v', 'error'];
  for (const a of arquivos) args.push('-i', a);
  const filtros = arquivos.map((_, i) => `[${i}:a]aformat=sample_rates=48000:channel_layouts=mono,apad=pad_dur=${pausa}[p${i}]`);
  filtros.push(`${arquivos.map((_, i) => `[p${i}]`).join('')}concat=n=${arquivos.length}:v=0:a=1[o]`);
  args.push('-filter_complex', filtros.join(';'), '-map', '[o]', saida);
  const r = await rodar('ffmpeg', args);
  if (r.codigo !== 0) throw new Error('Não consegui juntar as falas: ' + r.erro.trim());
}

export function gerarVoz({ projeto: id, provedor, voz, texto, opcoes, sistema }) {
  const linhas = frasesDe(texto);
  if (!linhas.length) throw new Error('O roteiro está vazio.');
  return criarTarefa('Narração', async ({ log, progresso }) => {
    progresso(0.05, 'Gerando a voz');
    const P = await provedores();
    const cfg = await cfgDe(provedor);
    const ehSistema = (l) => /^SISTEMA\s*:/i.test(l);
    const limpa = (l) => l.replace(/^SISTEMA\s*:\s*/i, '');
    const bruto = await projetos.novoArquivoMidia(id, 'narracao-bruta', 'wav');
    const temSistema = sistema?.voz && linhas.some(ehSistema);
    if (!temSistema) {
      log(`Gerando a narração com ${provedor} (${voz || 'voz padrão'})…`);
      await P.tts({ provedor, voz, texto: linhas.map(limpa).join('\n'), saida: bruto, cfg, opcoes });
    } else {
      // Duas vozes: uma fala por linha, depois junta. O Sistema fala com a voz dele.
      const partes = [];
      for (const [i, l] of linhas.entries()) {
        const s = ehSistema(l);
        const arq = await projetos.novoArquivoMidia(id, `fala-${i + 1}`, 'wav');
        progresso(0.05 + 0.5 * (i / linhas.length), `Fala ${i + 1} de ${linhas.length}`);
        log(`Fala ${i + 1}/${linhas.length}${s ? ' (Sistema)' : ''}…`);
        await P.tts({ provedor: s ? (sistema.provedor || provedor) : provedor, voz: s ? sistema.voz : voz, texto: limpa(l), saida: arq, cfg: s && sistema.provedor ? await cfgDe(sistema.provedor) : cfg, opcoes });
        partes.push(arq);
      }
      await juntarAudios(partes, bruto);
      await Promise.all(partes.map((p) => fsp.rm(p, { force: true })));
    }
    // Narração de TTS costuma sair baixa: normaliza sempre em -16 LUFS.
    const final = await projetos.novoArquivoMidia(id, 'narracao', 'wav');
    progresso(0.6, 'Normalizando o volume');
    log('Normalizando o volume…');
    const n = await rodar('ffmpeg', ['-y', '-v', 'error', '-i', bruto, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '48000', final]);
    if (n.codigo !== 0) throw new Error('Falha ao normalizar a narração: ' + n.erro.trim());
    await fsp.rm(bruto, { force: true });
    progresso(0.72, 'Medindo o tempo de cada palavra');
    log('Medindo o tempo de cada palavra (Whisper)…');
    const falado = linhas.map(limpa);
    let t;
    try { t = await P.tempos({ audio: final, texto: falado.join('\n'), idioma: 'pt' }); }
    catch (e) { log('Aviso: não consegui medir as palavras (' + e.message + '). A legenda sairá por estimativa.'); t = null; }
    const midia = await projetos.registrarMidia(id, final, 'Narração', { origem: 'tts' });
    let palavras = t?.palavras || [];
    if (!palavras.length) {
      // Estimativa: divide a duração pelo número de letras de cada palavra.
      const todas = falado.join(' ').split(/\s+/).filter(Boolean);
      const peso = todas.map((w) => w.length + 2); const soma = peso.reduce((a, b) => a + b, 0);
      let c = 0; palavras = todas.map((w, i) => { const s = (c / soma) * midia.duracao; c += peso[i]; return { w, s, e: (c / soma) * midia.duracao }; });
    }
    const frases = temposPorFrase(falado, palavras, midia.duracao).map((f, i) => ({ ...f, sistema: ehSistema(linhas[i]) }));
    const p = await projetos.ler(id);
    p.midia.push(midia);
    p.narracao = { midia: midia.id, palavras, frases, medido: !!t };
    await projetos.salvar(id, p);
    return { midia, palavras, frases, medido: !!t };
  });
}

// ---------- imagem e vídeo ----------
export function gerarImagem({ projeto: id, provedor, modelo, prompt, nome }) {
  return criarTarefa('Imagem', async ({ log }) => {
    const P = await provedores();
    const p = await projetos.ler(id);
    const saida = await projetos.novoArquivoMidia(id, nome || 'imagem', 'jpg');
    log(`Gerando imagem com ${provedor}…`);
    // Fidelidade ao pré-vídeo também nas imagens: a prancha da referência vai anexada (hoje só o ChatGPT pela assinatura aceita).
    let referencia = null;
    const refId = p.preferencias?.refClacky?.refId;
    if (refId && provedor === 'codex-imagem') {
      const pastaRef = path.join(projetos.pastaDo(id), 'referencia-estilo');
      const prancha = path.join(pastaRef, 'referencia', 'prancha.jpg');
      try { await fsp.access(prancha); } catch { await (await import('./clacky.mjs')).prepararReferencia(refId, pastaRef).catch(() => null); }
      try { await fsp.access(prancha); referencia = prancha; } catch { try { const pos = (await fsp.readdir(path.join(pastaRef, 'referencia'))).find((x) => /^poster\./.test(x)); if (pos) referencia = path.join(pastaRef, 'referencia', pos); } catch { /* sem referência */ } }
      if (referencia) log('Usando o pré-vídeo da referência como guia de estilo.');
    }
    const r = await P.imagem({ provedor, modelo, prompt, largura: p.largura, altura: p.altura, saida, cfg: await cfgDe(provedor), referencia });
    const midia = await projetos.registrarMidia(id, r.arquivo || saida, nome || 'Imagem gerada', { origem: provedor, prompt });
    const atual = await projetos.ler(id); atual.midia.push(midia); await projetos.salvar(id, atual);
    return { midia };
  });
}

export function gerarVideo({ projeto: id, provedor, modelo, prompt, imagemMidia, duracao, nome }) {
  return criarTarefa('Clipe de vídeo', async ({ log }) => {
    const P = await provedores();
    const p = await projetos.ler(id);
    const m = imagemMidia ? p.midia.find((x) => x.id === imagemMidia) : null;
    const saida = await projetos.novoArquivoMidia(id, nome || 'clipe', 'mp4');
    log(`Gerando clipe com ${provedor}… isso pode levar alguns minutos.`);
    const r = await P.video({ provedor, modelo, prompt, imagem: m ? projetos.caminhoMidia(id, m.arquivo) : null, duracao, saida, cfg: await cfgDe(provedor), onProgresso: (t) => log(t) });
    const midia = await projetos.registrarMidia(id, r.arquivo || saida, nome || 'Clipe gerado', { origem: provedor, prompt });
    const atual = await projetos.ler(id); atual.midia.push(midia); await projetos.salvar(id, atual);
    return { midia };
  });
}

// ---------- agente (Claude Code escreve as cenas por código) ----------
// O agente roda solto: fechar ou reiniciar este servidor não interrompe o trabalho.
async function cfgAgente(estilo, escolha = {}) {
  const c = CONSUMO_ESTILO[estilo] || CONSUMO_PADRAO;
  const base = Object.fromEntries(Object.entries(await cfgDe('claude-agente')).filter(([k, v]) => v !== '' && v != null && k !== 'modelo'));
  return { ...base, modelo: escolha.modelo || c.modelo, esforco: escolha.esforco || c.esforco };
}

async function existeArq(f) { try { const st = await fsp.stat(f); return st.size > 0; } catch { return false; } }
/** Vídeo "vazio": quase todos os quadros de uma cor só (o agente às vezes entrega só um fundo liso). */
async function videoVazio(mp4) {
  const r = await rodar('ffmpeg', ['-v', 'info', '-i', mp4, '-vf', 'fps=1/2,signalstats,metadata=mode=print', '-an', '-f', 'null', '-']).catch(() => null);
  const txt = (r?.erro || '') + (r?.saida || '');
  const min = [...txt.matchAll(/YMIN=([\d.]+)/g)].map((m) => +m[1]), max = [...txt.matchAll(/YMAX=([\d.]+)/g)].map((m) => +m[1]);
  if (!min.length || min.length !== max.length) return false;
  const lisos = min.filter((v, i) => max[i] - v < 12).length;
  return lisos / min.length >= 0.9;
}
/** Tem saida.mp4 de verdade? Se veio um fundo liso, guarda como saida-vazia.mp4 e conta como não entregue. */
async function temVideoBom(mp4, log) {
  if (!(await existeArq(mp4))) return false;
  if (await videoVazio(mp4)) { log?.('O saida.mp4 entregue é só um fundo liso, sem cenas: não vou usar (guardei como saida-vazia.mp4).'); await fsp.rename(mp4, mp4.replace(/saida\.mp4$/, 'saida-vazia.mp4')).catch(() => {}); return false; }
  return true;
}
/** Procura o mp4 mais novo nas subpastas do trabalho (menos a conferência) e grava como saida.mp4 no tamanho do projeto. */
async function aproveitarVideoPerdido(id, pasta, mp4, log) {
  const achados = [];
  async function varrer(dir, nivel) {
    if (nivel > 3) return;
    let itens = []; try { itens = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const it of itens) {
      const p = path.join(dir, it.name);
      if (it.isDirectory()) { if (!/^(node_modules|conferencia|\.git)$/i.test(it.name)) await varrer(p, nivel + 1); }
      else if (/\.(mp4|mov|webm)$/i.test(it.name) && p !== mp4) { const st = await fsp.stat(p).catch(() => null); if (st?.size > 50_000) achados.push({ p, t: st.mtimeMs }); }
    }
  }
  await varrer(pasta, 0);
  if (!achados.length) return false;
  achados.sort((a, b) => b.t - a.t);
  const proj = await projetos.ler(id);
  const W = proj.largura || 1080, H = proj.altura || 1920, fps = proj.fps || 30;
  log(`Achei um vídeo fora do lugar (${path.relative(pasta, achados[0].p)}): ajustando para ${W}x${H} como saida.mp4…`);
  const r = await rodar('ffmpeg', ['-y', '-v', 'error', '-i', achados[0].p, '-an', '-vf', `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black,fps=${fps},format=yuv420p`, '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', mp4]).catch((e) => ({ codigo: 1, erro: e.message }));
  return r?.codigo === 0 && temVideoBom(mp4, log);
}

// Acompanha o trabalho até o fim e, se saiu saida.mp4, registra na mídia do projeto.
function tarefaDoAgente({ id, pasta, estilo, idTarefa, retomando }) {
  return criarTarefa('Cenas por código', async ({ log, tarefa }) => {
    const sinal = { cancelado: false, retomando, aoUso: (u) => { tarefa.uso = u; } };
    tarefa.cancelar = () => { sinal.cancelado = true; };
    const r = await acompanharAgente(pasta, log, sinal);
    if (r.cancelado) throw new Error('Cancelada');
    const mp4 = path.join(pasta, 'saida.mp4');
    let temVideo = await temVideoBom(mp4, log);
    // 1º: o vídeo pode ter ficado em outra subpasta (ex.: output/) ou em outro tamanho: aproveita e ajusta.
    if (!temVideo && !r.cancelado) temVideo = await aproveitarVideoPerdido(id, pasta, mp4, log);
    // 2º: o agente parou "contente" mas sem o arquivo: pede uma vez para terminar a entrega.
    if (!temVideo && r.ok && !(await lerEstado(pasta))?.cobrado) {
      log('O agente parou sem entregar saida.mp4. Pedindo para ele terminar a entrega…');
      const est = await lerEstado(pasta);
      await iniciarAgente({ pasta, cfg: await cfgAgente(est?.estilo || estilo), continuar: true, extra: { tarefa: idTarefa, cobrado: true },
        prompt: 'Você encerrou sem criar saida.mp4 nesta pasta. Termine a entrega agora: rode o render em primeiro plano e espere acabar, converta para o tamanho pedido no PEDIDO.md com o ffmpeg se precisar, confira 6 quadros e escreva relatorio.md. Só pare quando saida.mp4 existir.' });
      const r2 = await acompanharAgente(pasta, log, sinal);
      if (r2.cancelado) throw new Error('Cancelada');
      temVideo = (await temVideoBom(mp4, log)) || (await aproveitarVideoPerdido(id, pasta, mp4, log));
      if (!temVideo) r.erro = r2.erro;
    }
    if (!temVideo) {
      await fsp.writeFile(path.join(pasta, 'estado.json'), JSON.stringify({ ...(await lerEstado(pasta)), estado: 'sem-video', fim: Date.now() }, null, 1)).catch(() => {});
      throw new Error((r.erro || 'O agente terminou sem entregar o vídeo (saida.mp4).') + ' Você pode pedir para ele tentar de novo ou enviar um vídeo pronto pelo botão "Enviar o vídeo" na etapa Cenas.' + ` Pasta do trabalho: ${pasta}`);
    }
    const destino = await projetos.novoArquivoMidia(id, `cenas-${estilo}`, 'mp4');
    await fsp.copyFile(mp4, destino);
    const midia = await projetos.registrarMidia(id, destino, `Cenas (${estilo})`, { origem: 'agente', pasta });
    const atual = await projetos.ler(id); atual.midia.push(midia); await projetos.salvar(id, atual);
    let relatorio = ''; try { relatorio = await fsp.readFile(path.join(pasta, 'relatorio.md'), 'utf8'); } catch { /* sem relatório */ }
    // Cada entrega vira uma versão do projeto (histórico, comparar e comentar no tempo).
    let versao = null;
    try { versao = (await (await import('./versoes.mjs')).aoEntregarAgente(id, { video: destino, pasta, estilo, est: await lerEstado(pasta) })).n; log(`Guardado como versão v${versao}.`); }
    catch (e) { log('Não consegui guardar a versão: ' + e.message); }
    return { midia, relatorio, pasta, versao };
  }, idTarefa);
}

/** Correção pedida por comentários (server/versoes.mjs): continua a conversa do agente naquela pasta. */
export async function corrigirAgente({ id, pasta, prompt, extra }) {
  const est = await lerEstado(pasta);
  if (est?.estado === 'rodando' && est.vivo !== false && est.pid) {
    try { process.kill(est.pid, 0); throw new Error('O agente ainda está trabalhando nesta animação. Espere terminar.'); } catch (e) { if (/trabalhando/.test(e.message)) throw e; }
  }
  let pedidoAnt = ''; try { pedidoAnt = await fsp.readFile(path.join(pasta, 'PEDIDO.md'), 'utf8'); } catch { /* sem pedido */ }
  const idTarefa = novoId(10);
  await iniciarAgente({ pasta, cfg: comWeb(await cfgAgente(est?.estilo || 'codigo'), pedidoAnt), continuar: true, prompt, extra: { ...extra, tarefa: idTarefa, cobrado: false } });
  return tarefaDoAgente({ id, pasta, estilo: est?.estilo || 'codigo', idTarefa });
}

// Pedido com referência (curtas com prompt): o agente pode buscar e baixar fotos de acervo e instalar o que ela pede.
function comWeb(cfg, pedido) {
  if (!/\nREFER[ÊE]NCIA(?: DE ESTILO[^\n]*)?:\n/.test(String(pedido || ''))) return cfg;
  const base = String(cfg?.ferramentas || 'Read,Edit,Write,Glob,Grep,Bash');
  return { ...cfg, ferramentas: [...new Set([...base.split(','), 'WebSearch', 'WebFetch'].map((x) => x.trim()).filter(Boolean))].join(',') };
}

/**
 * Monta o PEDIDO.md. Com referência de curta, a história é SEMPRE a do usuário: regra no topo e no fim,
 * história da referência tirada do bloco citado e os pacotes que ela pede numa linha.
 */
export async function montarPedidoAgente({ estilo, projeto: p, frases, duracao, extra, instrucao, refId }) {
  const blind = instrucao ? await blindarInstrucao(instrucao, refId || p.preferencias?.refClacky?.refId) : { instrucao, comRef: false };
  let prompt = pedidoAgente({ estilo, projeto: p, frases, duracao, extra, instrucao: blind.instrucao });
  if (blind.comRef) prompt += '\n\nLEMBRETE FINAL: ' + REGRA_HISTORIA + ' As frases acima (roteiro.txt) são a história deste vídeo.';
  return prompt;
}

export async function gerarAgente({ projeto: id, estilo, extra, retomar, modelo, esforco, instrucao, refId }) {
  const p = await projetos.ler(id);
  const base = path.join(projetos.pastaDo(id), 'agente');
  if (retomar) {
    // Retoma um trabalho que parou no meio: mesma pasta, mesma conversa do Claude Code.
    const pasta = path.resolve(base, String(retomar));
    if (!pasta.startsWith(base + path.sep)) throw new Error('Pasta de trabalho inválida.');
    const est = await lerEstado(pasta);
    if (!est) throw new Error('Não achei esse trabalho para retomar.');
    const idTarefa = novoId(10);
    let pedidoAnt = ''; try { pedidoAnt = await fsp.readFile(path.join(pasta, 'PEDIDO.md'), 'utf8'); } catch { /* sem pedido */ }
    await iniciarAgente({ pasta, cfg: comWeb(await cfgAgente(est.estilo || estilo, { modelo, esforco }), pedidoAnt), continuar: true, extra: { tarefa: idTarefa },
      prompt: 'O trabalho foi interrompido no meio (o programa fechou). Releia PEDIDO.md, veja o que já existe nesta pasta e continue de onde parou até entregar saida.mp4 e relatorio.md. Não recomece do zero o que já está pronto.' });
    return tarefaDoAgente({ id, pasta, estilo: est.estilo || estilo || 'codigo', idTarefa });
  }
  if (!p.narracao?.frases?.length) throw new Error('Gere a narração antes: as cenas seguem o tempo da voz.');
  const pasta = path.join(base, `${estilo}-${novoId(4)}`);
  await fsp.mkdir(pasta, { recursive: true });
  const nar = p.midia.find((m) => m.id === p.narracao.midia);
  const duracao = nar.duracao;
  await fsp.writeFile(path.join(pasta, 'roteiro.txt'), p.narracao.frases.map((x) => x.texto).join('\n'));
  await fsp.writeFile(path.join(pasta, 'tempos.json'), JSON.stringify({ frases: p.narracao.frases, palavras: p.narracao.palavras, duracao }, null, 1));
  await fsp.copyFile(projetos.caminhoMidia(id, nar.arquivo), path.join(pasta, 'narracao.wav'));
  // Continuação (Final A/B): o agente reaproveita personagens, cenário e código do trabalho do vídeo original.
  if (p.continuacao?.pastaAgente) {
    extra = [extra, `ESTE VÍDEO CONTINUA OUTRO (Final ${p.continuacao.qual} de "${p.continuacao.nome}"). Tudo tem que parecer o MESMO vídeo: mesmos personagens (mesmo desenho, cores, roupas, proporções), mesmo cenário, paleta, luz, câmera e ritmo. O trabalho do vídeo original está em ${p.continuacao.pastaAgente}: leia o código e os arquivos de lá (personagens, cenas, componentes, texturas, relatorio.md) e COPIE para esta pasta o que precisar, mudando só o que a história nova pede. Não redesenhe os personagens do zero.`].filter(Boolean).join('\n\n');
  }
  // Fidelidade ao pré-vídeo: o agente recebe quadros, prancha e ritmo de cortes do vídeo de referência e compara no fim.
  const refUsada = refId || p.preferencias?.refClacky?.refId;
  if (refUsada && instrucao) {
    const ref = await (await import('./clacky.mjs')).prepararReferencia(refUsada, pasta).catch(() => null);
    if (ref?.quadros) {
      extra = [extra, `FIDELIDADE AO PRÉ-VÍDEO (o mais importante depois da história): o vídeo de referência está em ${ref.video} (${ref.duracao.toFixed(1)} s) e nesta pasta, em referencia/, há 12 quadros dele (ref_NN_<segundo>.jpg), uma prancha (prancha.jpg) e o ritmo de cortes (ritmo.json: um corte a cada ~${ref.ritmo || '?'} s).
1. ANTES de escrever código, abra e olhe TODOS os quadros e a prancha. Escreva referencia/analise.md com: paleta (cores em hex), fundo e texturas (grão, retícula, papel…), tipografia (peso, caixa, tamanho relativo, posição), composição de cada tipo de cena, materiais (foto, recorte, desenho, 3D), câmera e movimento, transições e o ritmo de cortes.
2. Faça o vídeo para parecer FEITO PELO MESMO AUTOR do pré-vídeo: mesma paleta, mesmas texturas, mesma tipografia, mesmos tipos de cena e enquadramento, mesmo ritmo de cortes (adapte ao tempo das frases). Só a história muda.
3. ANTES de entregar: tire quadros do seu saida.mp4 nos mesmos pontos relativos (5%, 15%, … 95%) e monte conferencia/comparacao.jpg com cada quadro seu ao lado do quadro da referência. Olhe e corrija o que estiver diferente (cor, textura, tamanho de texto, composição, movimento) até ficar o mais parecido possível. Repita a comparação depois de corrigir.
4. No relatorio.md, dê uma nota de 0 a 10 de fidelidade em paleta, textura, tipografia, composição, movimento e ritmo, e explique o que não deu para igualar e por quê.`].filter(Boolean).join('\n\n');
    } else if (ref?.poster) {
      extra = [extra, 'FIDELIDADE: o pôster do curta de referência está em referencia/ (poster.*). Olhe antes de começar e siga a mesma paleta, tipografia, textura e composição.'].filter(Boolean).join('\n\n');
    }
    if (!esforco) esforco = 'high'; // referência pede capricho: esforço alto (o modelo continua o escolhido)
  }
  const prompt = await montarPedidoAgente({ estilo, projeto: p, frases: p.narracao.frases, duracao, extra, instrucao, refId });
  await fsp.writeFile(path.join(pasta, 'PEDIDO.md'), prompt);
  const idTarefa = novoId(10);
  const cfgA = comWeb(await cfgAgente(estilo, { modelo, esforco }), prompt);
  await iniciarAgente({ pasta, prompt, cfg: cfgA, extra: { tarefa: idTarefa, projeto: id, estilo, modelo: cfgA.modelo, esforco: cfgA.esforco } });
  const t = tarefaDoAgente({ id, pasta, estilo, idTarefa });
  return t;
}

/** Ao subir o servidor: volta a acompanhar os agentes que continuam vivos e marca os que morreram. */
/** De minuto em minuto: os trabalhos parados por falta de limite voltam sozinhos quando o limite volta. */
let relogioRetomar = null;
async function retomarSemLimite() {
  for (const t of await trabalhosPendentes(PASTA_PROJETOS)) {
    if (t.estado !== 'sem-limite' || t.autoRetomar === false || !(t.retomarEm <= Date.now())) continue;
    try {
      await fsp.writeFile(path.join(t.pasta, 'estado.json'), JSON.stringify({ ...t, vivo: undefined, pasta: undefined, estado: 'parou', autoRetomar: false }, null, 1));
      await gerarAgente({ projeto: t.projeto, estilo: t.estilo, retomar: path.basename(t.pasta) });
      console.log(`Limite voltou: continuei a animação ${t.estilo} do projeto ${t.projeto}.`);
    } catch (e) { console.error('Não consegui continuar a animação sozinho:', e.message); }
  }
}
export function ligarRetomadaAutomatica() { if (!relogioRetomar) { relogioRetomar = setInterval(() => retomarSemLimite().catch(() => {}), 60_000); relogioRetomar.unref?.(); } }
/** Liga/desliga a continuação automática de um trabalho parado por limite. */
export async function autoRetomar({ projeto: id, pasta: nome, ligar }) {
  const base = path.join(projetos.pastaDo(id), 'agente'); const pasta = path.resolve(base, String(nome));
  if (!pasta.startsWith(base + path.sep)) throw new Error('Pasta de trabalho inválida.');
  const est = await lerEstado(pasta); if (!est) throw new Error('Trabalho não encontrado.');
  await fsp.writeFile(path.join(pasta, 'estado.json'), JSON.stringify({ ...est, autoRetomar: !!ligar }, null, 1));
  return { ok: true };
}

export async function religarAgentes() {
  if (!process.argv.some((a) => a.startsWith('--porta='))) ligarRetomadaAutomatica(); // só o servidor principal continua sozinho (cópias de teste não)
  let religados = 0;
  for (const t of await trabalhosPendentes(PASTA_PROJETOS)) {
    if (t.estado !== 'rodando') continue;
    if (t.vivo && t.tarefa) { tarefaDoAgente({ id: t.projeto, pasta: t.pasta, estilo: t.estilo || 'codigo', idTarefa: t.tarefa, retomando: true }); religados++; }
    else await pararAgente(t.pasta).then(() => fsp.writeFile(path.join(t.pasta, 'estado.json'), JSON.stringify({ ...t, vivo: undefined, pasta: undefined, estado: 'parou', fim: Date.now() }, null, 1))).catch(() => {});
  }
  return religados;
}

/** Trabalhos de animação deste projeto: em andamento (com a tarefa para acompanhar) e parados (para retomar). */
export async function trabalhosDoProjeto(id) {
  const todos = (await trabalhosPendentes(PASTA_PROJETOS)).filter((t) => t.projeto === id);
  const saida = [];
  for (const t of todos) {
    const temVideo = await existeArq(path.join(t.pasta, 'saida.mp4'));
    if (t.estado === 'rodando' && t.vivo) saida.push({ pasta: path.basename(t.pasta), estilo: t.estilo, estado: 'rodando', tarefa: t.tarefa, inicio: t.inicio, uso: t.uso || null });
    else if (!temVideo && t.estado === 'sem-limite') saida.push({ pasta: path.basename(t.pasta), estilo: t.estilo, estado: 'sem-limite', inicio: t.inicio, uso: t.uso || null, retomarEm: t.retomarEm, autoRetomar: t.autoRetomar !== false });
    else if (!temVideo && (t.estado === 'sem-video' || (t.estado === 'pronto' && t.inicio > Date.now() - 7 * 864e5))) saida.push({ pasta: path.basename(t.pasta), estilo: t.estilo, estado: 'sem-video', inicio: t.inicio, uso: t.uso || null });
    else if (!temVideo && (t.estado === 'parou' || t.estado === 'rodando')) saida.push({ pasta: path.basename(t.pasta), estilo: t.estilo, estado: 'parou', inicio: t.inicio, uso: t.uso || null });
  }
  return saida.sort((a, b) => (b.inicio || 0) - (a.inicio || 0));
}

// ---------- fala avulsa, legenda de um áudio, acervo e texto de publicação ----------
export function gerarFala({ projeto: id, provedor, voz, texto }) {
  return criarTarefa('Fala', async ({ log }) => {
    const P = await provedores();
    const bruto = await projetos.novoArquivoMidia(id, 'fala-bruta', 'wav');
    log(`Gerando fala com ${provedor}…`);
    await P.tts({ provedor, voz, texto, saida: bruto, cfg: await cfgDe(provedor) });
    const final = await projetos.novoArquivoMidia(id, 'fala', 'wav');
    const n = await rodar('ffmpeg', ['-y', '-v', 'error', '-i', bruto, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '48000', final]);
    if (n.codigo !== 0) throw new Error('Falha ao normalizar a fala: ' + n.erro.trim());
    await fsp.rm(bruto, { force: true });
    const midia = await projetos.registrarMidia(id, final, texto.slice(0, 40), { origem: 'tts' });
    const p = await projetos.ler(id); p.midia.push(midia); await projetos.salvar(id, p);
    return { midia };
  });
}

export function gerarLegenda({ projeto: id, midia: midiaId }) {
  return criarTarefa('Legenda', async ({ log }) => {
    const P = await provedores();
    const p = await projetos.ler(id);
    const m = p.midia.find((x) => x.id === midiaId);
    if (!m) throw new Error('Mídia não encontrada no projeto.');
    log('Ouvindo o áudio com o Whisper…');
    const t = await P.tempos({ audio: projetos.caminhoMidia(id, m.arquivo), idioma: 'pt' });
    return { palavras: t.palavras, duracao: t.duracao };
  });
}

export async function buscarAcervo({ provedor, busca, tipo, orientacao, quantidade }) {
  const P = await provedores();
  if (!P.acervo) throw new Error('A busca em acervo ainda não está disponível.');
  return P.acervo({ provedor, busca, tipo: tipo || 'video', orientacao: orientacao || 'vertical', quantidade: quantidade || 12, cfg: await cfgDe(provedor) });
}

export function baixarAcervo({ projeto: id, url, nome, autor, pagina }) {
  return criarTarefa('Acervo', async ({ log }) => {
    const P = await provedores();
    if (!/^https:\/\//i.test(String(url))) throw new Error('Endereço de acervo inválido.');
    const ext = /\.(jpe?g|png|webp)(\?|$)/i.test(url) ? 'jpg' : 'mp4';
    const saida = await projetos.novoArquivoMidia(id, 'acervo-' + (nome || 'clipe'), ext);
    log('Baixando do acervo…');
    await P.baixar({ url, saida });
    const midia = await projetos.registrarMidia(id, saida, nome || 'Acervo', { origem: 'acervo', autor, pagina });
    const p = await projetos.ler(id); p.midia.push(midia); await projetos.salvar(id, p);
    return { midia };
  });
}

// Palavras de busca (em inglês) para achar no acervo um vídeo que combine com cada frase.
export function gerarBuscas({ provedor, modelo, frases, tema }) {
  return criarTarefa('Buscas de acervo', async ({ log }) => {
    const P = await provedores();
    log(`Pedindo os termos de busca de ${frases.length} cenas a ${provedor}…`);
    const r = await P.llm({
      provedor, modelo, json: true, cfg: await cfgDe(provedor),
      sistema: 'Você escolhe imagens de banco de vídeo. Responde somente com JSON válido.',
      mensagem: [
        'Para cada frase abaixo, dê um termo de busca em inglês (2 a 4 palavras, coisas concretas e filmáveis, sem nomes próprios) para achar um vídeo de acervo que combine, e a palavra da frase que merece destaque na legenda.',
        tema ? `Tema geral: ${tema}` : '',
        'Formato: {"cenas":[{"n":1,"busca":"...","destaque":"palavra"}]}',
        ...frases.map((f, i) => `${i + 1}. ${f}`),
      ].filter(Boolean).join('\n'),
    });
    const j = extrairJson(r.texto);
    return { cenas: frases.map((f, i) => { const c = (j.cenas || []).find((x) => Number(x.n) === i + 1) || (j.cenas || [])[i] || {}; return { n: i + 1, frase: f, busca: c.busca || '', destaque: c.destaque || '' }; }) };
  });
}

export function gerarPublicacao({ provedor, modelo, roteiro }) {
  return criarTarefa('Texto de publicação', async ({ log }) => {
    const P = await provedores();
    log(`Pedindo título, descrição e hashtags a ${provedor}…`);
    const r = await P.llm({
      provedor, modelo, json: true, cfg: await cfgDe(provedor),
      sistema: 'Você escreve títulos de Shorts em português do Brasil. Responde somente com JSON válido.',
      mensagem: `Com base na narração abaixo, escreva 3 opções de título (até 60 caracteres, sem clickbait mentiroso), uma descrição de 2 frases e 6 hashtags.\nFormato: {"titulos":["..."],"descricao":"...","hashtags":["#..."]}\n\nNarração:\n${roteiro}`,
    });
    return extrairJson(r.texto);
  });
}

// Narração enviada pelo usuário: mede as palavras e, se não houver roteiro, tira o texto do próprio áudio.
export function narracaoPronta({ projeto: id, midia: midiaId, texto }) {
  return criarTarefa('Medir narração', async ({ log }) => {
    const P = await provedores();
    const p = await projetos.ler(id);
    const m = p.midia.find((x) => x.id === midiaId);
    if (!m) throw new Error('Mídia não encontrada no projeto.');
    const linhas = frasesDe(texto).map((l) => l.replace(/^SISTEMA\s*:\s*/i, ''));
    log('Medindo o tempo de cada palavra (Whisper)…');
    const t = await P.tempos({ audio: projetos.caminhoMidia(id, m.arquivo), texto: linhas.length ? linhas.join('\n') : undefined, idioma: 'pt' });
    let frases;
    if (linhas.length) frases = temposPorFrase(linhas, t.palavras, m.duracao);
    else {
      // Sem roteiro: cada frase termina em ponto, exclamação ou interrogação.
      const grupos = []; let g = [];
      t.palavras.forEach((w, i) => { g.push(i); if (/[.!?…]$/.test(w.w) || g.length >= 16) { grupos.push(g); g = []; } });
      if (g.length) grupos.push(g);
      frases = grupos.map((ix, n) => ({ n: n + 1, texto: ix.map((i) => t.palavras[i].w).join(' '), inicio: n === 0 ? 0 : t.palavras[ix[0]].s, fim: t.palavras[ix.at(-1)].e, de: ix[0], ate: ix.at(-1) }));
      frases.forEach((f, i) => { f.fim = i === frases.length - 1 ? m.duracao : frases[i + 1].inicio; });
    }
    p.narracao = { midia: m.id, palavras: t.palavras, frases, medido: true };
    if (!linhas.length) p.roteiro = { ...(p.roteiro || {}), texto: frases.map((f) => f.texto).join('\n') };
    await projetos.salvar(id, p);
    return { frases, texto: frases.map((f) => f.texto).join('\n') };
  });
}

// ---------- assinaturas: instalar o programa oficial e entrar com a conta ----------
export function instalarConexao(id) {
  return criarTarefa('Instalar', async ({ log }) => {
    const P = await provedores();
    if (!P.instalar) throw new Error('Instalação automática indisponível.');
    return P.instalar(id, await cfgDe(id), log);
  });
}
export async function entrarConexao(id) {
  const P = await provedores();
  if (!P.entrar) throw new Error('Login automático indisponível.');
  return P.entrar(id, await cfgDe(id));
}

// ---------- requisitos de um modo/estilo (pop-up "Me guie") ----------
export async function verRequisitos({ projeto: id, modo, estilo, so, extras }) {
  const P = await provedores();
  // extras: requisitos a mais (ex.: as ferramentas de um curta de referência), com os mesmos ids de requisitos.mjs.
  let ids = [...new Set([...(modo ? requisitosDe({ modo, estilo }) : []), ...(Array.isArray(extras) ? extras.map(String).slice(0, 40) : [])])];
  if (so) ids = ids.filter((x) => x === so);
  let projeto = null; try { if (id) projeto = await projetos.ler(id); } catch { /* sem projeto */ }
  const conexoes = ids.some((x) => x === 'geradorImagem' || x === 'acervo' || x.startsWith('opc:')) ? await listarConexoes() : { itens: [] };
  if (so) cacheAssinatura.clear();
  const itens = await conferirRequisitos(ids, { P, cfgDe, projeto, conexoes });
  return { itens, pronto: itens.every((x) => x.ok || x.opcional) };
}

export function consertarRequisito({ id }) {
  return criarTarefa('Preparar', async ({ log }) => { cacheAssinatura.clear(); return consertar(String(id), log); });
}

// ---------- análise de silêncio (ffmpeg silencedetect) ----------
export async function analisarSilencio({ projeto: id, midia: midiaId, minimo = 0.55, limiar = -34 }) {
  const p = await projetos.ler(id);
  const m = p.midia.find((x) => x.id === midiaId);
  if (!m) throw new Error('Mídia não encontrada no projeto.');
  const d = Math.min(3, Math.max(0.2, Number(minimo) || 0.55));
  const r = await rodar('ffmpeg', ['-hide_banner', '-nostats', '-i', projetos.caminhoMidia(id, m.arquivo), '-vn', '-af', `silencedetect=noise=${Number(limiar) || -34}dB:d=${d}`, '-f', 'null', '-'], { limiteMs: 180000 });
  const silencios = []; let ini = null;
  for (const linha of r.erro.split(/\r?\n/)) {
    const a = /silence_start:\s*(-?[\d.]+)/.exec(linha); if (a) ini = Math.max(0, Number(a[1]));
    const b = /silence_end:\s*([\d.]+)/.exec(linha); if (b && ini != null) { silencios.push({ de: ini, ate: Number(b[1]) }); ini = null; }
  }
  if (ini != null) silencios.push({ de: ini, ate: m.duracao });
  return { silencios, duracao: m.duracao };
}

// ---------- edição por IA: o modelo devolve operações; quem aplica é o editor ----------
export function gerarEdicao({ provedor, modelo, pedido, resumo, looks = [], modelosLegenda = [], transicoes = [] }) {
  if (!String(pedido || '').trim()) throw new Error('Escreva o que você quer que a IA faça no vídeo.');
  return criarTarefa('Edição por IA', async ({ log }) => {
    const P = await provedores();
    log(`Pedindo o plano de edição a ${provedor}…`);
    const r = await P.llm({
      provedor, modelo, json: true, cfg: await cfgDe(provedor),
      sistema: 'Você é um editor de vídeo de Shorts. Você não edita nada diretamente: responde somente com JSON válido contendo operações que o programa aplica. Use só as operações listadas. Tempos em segundos.',
      mensagem: [
        'Pedido do usuário: ' + String(pedido).slice(0, 1500),
        '',
        'Estado atual do projeto:', String(resumo || '').slice(0, 9000),
        '',
        'Operações permitidas (campo "tipo"):',
        '- cortar: {"tipo":"cortar","trechos":[{"de":1.2,"ate":3.4}]}  remove esses trechos de TODAS as trilhas e fecha o buraco. Use os tempos da fala para cortar por conteúdo (frase repetida, enrolação, erro).',
        '- tirar_silencios: {"tipo":"tirar_silencios","minimo":0.5}  tira as pausas da fala.',
        '- gerar_legenda: {"tipo":"gerar_legenda","modelo":"<modelo>"}  só se o projeto não tiver legenda.',
        '- legenda_modelo: {"tipo":"legenda_modelo","modelo":"<modelo>","posicao":"baixo|meio|topo"}  modelos: ' + modelosLegenda.join(', '),
        '- legenda_destaques: {"tipo":"legenda_destaques","palavras":["..."]}  palavras da fala que merecem cor de destaque (5 a 12, as mais fortes).',
        '- cor: {"tipo":"cor","look":"<look>"} ou valores {"tipo":"cor","brilho":1.05,"contraste":1.15,"saturacao":1.2,"matiz":0,"sepia":0}  looks: ' + looks.join(', '),
        '- transicoes: {"tipo":"transicoes","transicao":"<id ou variar>","duracao":0.3}  ids: ' + transicoes.join(', '),
        '- movimento: {"tipo":"movimento","movimento":"variar|aprox|afasta|esqdir|diresq|sobe|desce|soco"}  câmera sobre as imagens.',
        '- texto: {"tipo":"texto","conteudo":"...","inicio":0,"duracao":3,"posicao":"topo|meio|baixo","faixa":false}  título ou chamada na tela.',
        '- volume: {"tipo":"volume","trilha":"musica|narracao|video","valor":0.2}  de 0 a 1.',
        '- velocidade: {"tipo":"velocidade","fator":1.1}  acelera ou desacelera o vídeo inteiro (0.5 a 2).',
        '',
        'Regras: faça só o que o pedido pede; se pedirem "deixe pronto" ou "edite tudo", combine tirar_silencios, legenda (gerar ou modelo), destaques, cor, transicoes e movimento. Ponha os cortes ANTES das outras operações. Não corte mais de 40% do vídeo.',
        'Formato: {"explicacao":"uma frase em português do que você decidiu","operacoes":[...]}',
      ].join('\n'),
    });
    const j = extrairJson(r.texto);
    const operacoes = Array.isArray(j.operacoes) ? j.operacoes.filter((o) => o && typeof o.tipo === 'string').slice(0, 20) : [];
    log(`${operacoes.length} operação(ões): ${operacoes.map((o) => o.tipo).join(', ') || 'nenhuma'}`);
    return { explicacao: String(j.explicacao || ''), operacoes };
  });
}

// ---------- métricas ----------
export const listarMetricas = () => metricas.listar();
export const adicionarMetrica = (b) => metricas.adicionar(b);
export const anotarMetrica = (id, b) => metricas.anotar(id, b);
export const removerMetrica = (id) => metricas.remover(id);
export function atualizarMetricas() {
  return criarTarefa('Métricas', async ({ log, progresso }) => metricas.atualizar(String((await cfgDe('youtube-dados')).chave || '').trim(), log, progresso));
}
export function importarCanal(b) {
  return criarTarefa('Importar canal', async ({ log, progresso }) => metricas.importarCanal(b, String((await cfgDe('youtube-dados')).chave || '').trim(), log, progresso));
}

// ---------- Postiz (publicação) ----------
export async function postizCanais() { return postiz.canais(await cfgDe('postiz')); }
export async function postizPublicados(dias) { return postiz.publicados(await cfgDe('postiz'), Number(dias) || 30); }
export function publicar({ projeto: id, arquivo, canais: escolhidos, titulo, descricao, quando }) {
  return criarTarefa('Publicação', async ({ log, progresso }) => {
    const pasta = path.join(projetos.pastaDo(id), 'exportado');
    const nome = path.basename(String(arquivo || ''));
    if (!nome || !nome.endsWith('.mp4')) throw new Error('Escolha um MP4 exportado deste projeto.');
    const r = await postiz.publicar(await cfgDe('postiz'), { arquivo: path.join(pasta, nome), canais: escolhidos, titulo, descricao, quando }, log, progresso);
    // registro local da publicação (plano p. 9): id remoto, data, canais
    const p = await projetos.ler(id);
    p.publicacoes = [...(p.publicacoes || []), { quando: Date.now(), agendadoPara: r.quando, agendado: r.agendado, arquivo: nome, posts: r.posts, titulo }];
    await projetos.salvar(id, p);
    return r;
  });
}
/** Traz para Analytics os números dos posts publicados pelo Postiz. */
export function importarDoPostiz({ dias = 30 } = {}) {
  return criarTarefa('Métricas do Postiz', async ({ log, progresso }) => {
    const lista = await postiz.publicados(await cfgDe('postiz'), dias, log, progresso);
    return metricas.importarExternos(lista, 'postiz');
  });
}

// ---------- cortes automáticos (vídeo longo → Shorts + versão longa) ----------
export const receberFonteCortes = (nome, req) => cortes.receberFonte(nome, req);
export function baixarFonteCortes({ url }) {
  return criarTarefa('Baixar vídeo', ({ log, progresso, tarefa }) => cortes.baixarFonte({ url }, { log, progresso, tarefa }));
}
export function gerarCortes(corpo) {
  if (!corpo?.fonte) throw new Error('Envie o vídeo ou cole o link primeiro.');
  return criarTarefa('Cortes automáticos', (ctx) => cortes.gerarCortes(corpo, { ...ctx, cfgDe, provedores }));
}
export const listarLotesCortes = () => cortes.listarLotes();
export const lerLoteCortes = (id) => cortes.lerLote(id);
