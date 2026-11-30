// Ajustes → Agentes & API: "ShortsStudio no Claude Code".
// Liga a biblioteca do app ao Claude Code pelo MCP (server/mcp.mjs), gera os tokens de aparelho
// e mostra o uso de tokens enquanto as coisas rodam.
import { api, h, aviso, fmtTokens } from './api.js';

if (!document.querySelector('link[href="/css/claudecode.css"]')) document.head.append(h('link', { rel: 'stylesheet', href: '/css/claudecode.css' }));

const quando = (t) => (t ? new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
const campo = (rot, el) => h('label.campo', h('span', rot), el);

async function copiar(texto, botao) {
  try { await navigator.clipboard.writeText(texto); } catch {
    const t = h('textarea', { value: texto, style: { position: 'fixed', opacity: '0' } }); document.body.append(t); t.select();
    try { document.execCommand('copy'); } catch { /* sem área de transferência */ } t.remove();
  }
  if (botao) { const antes = botao.textContent; botao.textContent = 'Copiado'; setTimeout(() => { botao.textContent = antes; }, 1400); }
}
const blocoCmd = (texto, rotulo = 'Copiar') => { const b = h('button.botao.pequeno', { type: 'button' }, rotulo); b.addEventListener('click', () => copiar(texto, b)); return h('div.cc-cmd', h('code', texto), b); };

function janela(titulo, ...conteudo) {
  const fundo = h('div.modal');
  const fechar = () => { fundo.remove(); document.removeEventListener('keydown', esc); };
  const esc = (e) => { if (e.key === 'Escape') fechar(); };
  fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(); });
  document.addEventListener('keydown', esc);
  fundo.append(h('div.caixa.cc-caixa', { role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo }, h('h2', titulo), ...conteudo));
  document.body.append(fundo);
  return fechar;
}

/** Monta a seção. Devolve { el, parar } (parar desliga a atualização automática ao sair da tela). */
export function secaoClaudeCode() {
  let estado = null, tokens = [], novoToken = null, relogio = null, parado = false;

  // ---------------------------------------------------------------- esquerda
  const linhaEstado = h('div.cc-estado');
  const saida = h('pre.cc-saida', { hidden: true });
  const esq = h('div.cc-esq',
    h('span.cc-selo', 'MCP · Claude Code'),
    h('h2.cc-titulo', 'ShortsStudio no ', h('em', 'Claude Code')),
    h('p', 'Ligue a biblioteca do ShortsStudio ao seu Claude Code e peça em português. Ele procura aqui o estilo, o prompt mãe ou o curta de referência certo, com as skills que cada um precisa, e o app conta os tokens gastos.'),
    h('ul.cc-exemplos',
      h('li', 'faz um curta no estilo papercraft sobre o primeiro dia de aula'),
      h('li', 'usa o prompt mãe de terror com o tema "o elevador do 13º andar"'),
      h('li', 'quero o estilo do curta "Fábula em mundo de blocos 3D"')),
    linhaEstado, saida);

  // ---------------------------------------------------------------- direita
  const cmdNpx = h('div');
  const cmdAlt = h('p.cc-alt');
  const nome = h('input', { type: 'text', placeholder: 'Ex.: Notebook', maxLength: 60 });
  const bGerar = h('button.botao.primario', { type: 'button' }, 'Gerar token');
  const caixaNovo = h('div.cc-novo', { hidden: true });
  const tabela = h('div.cc-tabela-envolve');
  nome.addEventListener('keydown', (e) => { if (e.key === 'Enter') bGerar.click(); });
  bGerar.addEventListener('click', async () => {
    bGerar.disabled = true;
    try {
      const r = await api('/aparelhos', { metodo: 'POST', corpo: { nome: nome.value.trim() || 'Meu computador' } });
      novoToken = r; nome.value = '';
      caixaNovo.hidden = false;
      caixaNovo.replaceChildren(h('b', `Token de "${r.aparelho.nome}". Copie agora: ele não aparece de novo.`), blocoCmd(r.token, 'Copiar token'),
        h('p.dica', 'Cole quando o "init" pedir, ou clique em "Instalar no Claude Code" para usar este token.'));
      await pintarTokens();
    } catch (e) { aviso(e.message, 'erro'); }
    bGerar.disabled = false;
  });
  const dir = h('div.cc-dir',
    cmdNpx, cmdAlt,
    h('ol.cc-passos',
      h('li', h('div', 'Rode o comando no terminal ou clique em "Instalar no Claude Code".', h('small', 'Instala só para você (escopo do usuário), em todos os seus projetos.'))),
      h('li', h('div', 'Gere um token abaixo e cole quando pedir.', h('small', 'Um token por aparelho. Dá para revogar a qualquer hora.'))),
      h('li', h('div', 'Abra o Claude Code e peça o curta.', h('small', 'Deixe o ShortsStudio aberto: o Claude Code conversa com ele neste computador.')))),
    h('div.cc-gerar', campo('Nome do aparelho (ex.: Notebook)', nome), bGerar),
    caixaNovo,
    h('div.cc-tokens', h('h4', 'Seus tokens'), tabela));

  // ---------------------------------------------------------------- uso
  const vivo = h('span.cc-vivo');
  const totais = h('div.cc-totais');
  const grafico = h('div.cc-grafico', { role: 'img' });
  const dias = h('div.cc-dias');
  const porAparelho = h('div');
  const porTrabalho = h('div');
  const hook = h('div.cc-hook');
  const uso = h('div.cartao.cc-uso',
    h('h3', 'Uso de tokens', vivo),
    h('p.dica', 'Animações e textos pelo Claude Code: uso real informado por ele. Chamadas do MCP: estimativa (bytes devolvidos ÷ 4). Sessões do Claude Code: uso real, só com o hook ligado.'),
    totais, grafico, dias,
    h('div.cc-colunas', h('div', h('h4', 'Por aparelho'), porAparelho), h('div', h('h4', 'Por trabalho de animação'), porTrabalho)),
    hook);

  const el = h('div', h('section.cc', { 'aria-label': 'ShortsStudio no Claude Code' }, esq, dir), uso);

  // ---------------------------------------------------------------- ações
  function mostrarSaida(r) { saida.hidden = false; saida.textContent = [r.comando ? '> ' + r.comando : '', r.saida || '', r.dica || ''].filter(Boolean).join('\n'); }

  function abrirInstalar() {
    const comToken = novoToken?.token;
    const cmd = estado.comandos.adicionar.replace('<seu token>', comToken || '<token novo, criado ao confirmar>');
    const bOk = h('button.botao.primario', { type: 'button' }, 'Instalar');
    const fechar = janela('Instalar no Claude Code',
      h('p', 'O ShortsStudio vai rodar exatamente este comando neste computador:'),
      h('pre.cc-json', cmd),
      h('p.dica', comToken ? `Usa o token "${novoToken.aparelho.nome}" que você acabou de gerar.` : 'Como nenhum token foi gerado agora, crio um chamado "Claude Code neste computador" só para esta instalação (se der errado, ele é apagado).'),
      h('p.dica', 'Depois, feche e abra o Claude Code para ele ver as ferramentas novas.'),
      h('div.cc-acoes', h('button.botao', { type: 'button', onclick: () => fechar() }, 'Cancelar'), bOk));
    bOk.addEventListener('click', async () => {
      bOk.disabled = true; bOk.textContent = 'Instalando…';
      try {
        const r = await api('/claude-mcp/instalar', { metodo: 'POST', corpo: comToken ? { token: comToken } : {} });
        fechar(); mostrarSaida(r);
        aviso(r.ok ? 'Instalado no Claude Code.' : 'Não instalou: veja a mensagem.', r.ok ? 'ok' : 'erro', 6000);
        if (r.ok && comToken) { novoToken = null; caixaNovo.hidden = true; }
        await carregar();
      } catch (e) { fechar(); aviso(e.message, 'erro', 8000); }
    });
  }

  function abrirRemover() {
    const bOk = h('button.botao.perigo', { type: 'button' }, 'Remover');
    const fechar = janela('Remover do Claude Code',
      h('p', 'Vou rodar este comando:'), h('pre.cc-json', estado.comandos.remover),
      h('p.dica', 'Os tokens continuam aqui; revogue na lista se não for mais usar.'),
      h('div.cc-acoes', h('button.botao', { type: 'button', onclick: () => fechar() }, 'Cancelar'), bOk));
    bOk.addEventListener('click', async () => {
      bOk.disabled = true;
      try { const r = await api('/claude-mcp/remover', { metodo: 'POST', corpo: {} }); fechar(); mostrarSaida(r); await carregar(); }
      catch (e) { fechar(); aviso(e.message, 'erro', 8000); }
    });
  }

  function abrirHook(ligar) {
    const hk = estado.hook;
    const bOk = h(ligar ? 'button.botao.primario' : 'button.botao', { type: 'button' }, ligar ? 'Acrescentar' : 'Desfazer');
    const fechar = janela(ligar ? 'Medir o uso real das sessões' : 'Tirar o hook do Claude Code',
      h('p', ligar ? 'Isto acrescenta um hook "Stop" ao arquivo:' : 'Isto tira do arquivo só o hook que o ShortsStudio acrescentou:'),
      h('pre.cc-json', hk.arquivo),
      ligar ? h('p', 'Trecho acrescentado (o que já existe no arquivo continua igual):') : null,
      ligar ? h('pre.cc-json', JSON.stringify(hk.acrescenta, null, 2)) : null,
      h('p.dica', ligar ? 'Ao fim de cada resposta, o script lê o total de tokens da sessão e manda ao ShortsStudio só se a sessão usou o MCP. O texto da conversa não sai do arquivo. Uma cópia do settings.json fica em data/backup-settings.' : 'Uma cópia do arquivo antes da mudança fica em data/backup-settings.'),
      h('div.cc-acoes', h('button.botao', { type: 'button', onclick: () => fechar() }, 'Cancelar'), bOk));
    bOk.addEventListener('click', async () => {
      bOk.disabled = true;
      try {
        await api(`/claude-mcp/hook/${ligar ? 'ligar' : 'desligar'}`, { metodo: 'POST', corpo: ligar ? { confirmado: true } : {} });
        fechar(); aviso(ligar ? 'Hook acrescentado. Vale nas próximas sessões do Claude Code.' : 'Hook retirado.'); await carregar();
      } catch (e) { fechar(); aviso(e.message, 'erro', 8000); }
    });
  }

  // ---------------------------------------------------------------- pintar
  function pintarEstado() {
    const inst = estado.instalados.find((x) => x.nome === 'shortsstudio');
    const bInst = h('button.botao.primario', { type: 'button', onclick: abrirInstalar }, inst ? 'Instalar de novo' : 'Instalar no Claude Code');
    const bRem = inst ? h('button.botao.perigo', { type: 'button', onclick: abrirRemover }, 'Remover') : null;
    linhaEstado.replaceChildren(...[inst ? null : bInst,
      h(`span.selo-estado${inst ? '.on' : ''}`, inst ? (inst.temToken ? '✓ Instalado no Claude Code' : 'Instalado, mas sem token') : 'Ainda não instalado'),
      bRem].filter(Boolean));
    if (inst) linhaEstado.append(h('small.dica', { style: { flexBasis: '100%' } }, inst.apontaParaEste ? 'Aponta para esta pasta do ShortsStudio.' : `Aponta para outro lugar: ${inst.comando}`));
    cmdNpx.replaceChildren(blocoCmd(estado.comandos.npx));
    cmdAlt.replaceChildren('Ou direto pelo Claude Code: ', h('code', estado.comandos.adicionar));
    const ligado = estado.hook.ligado;
    hook.replaceChildren(...[
      h('label.chave', h('input', { type: 'checkbox', checked: ligado, onchange: (e) => { e.target.checked = ligado; abrirHook(!ligado); } }), h('span', 'Medir o uso real das sessões do Claude Code (hook Stop)')),
      ligado ? h('button.botao.pequeno', { type: 'button', onclick: () => abrirHook(false) }, 'Desfazer') : null,
      h('p.dica', ligado ? 'Ligado: as sessões que usam o MCP mandam o total real de tokens ao fim de cada resposta.' : 'Desligado: as sessões contam só a estimativa das chamadas do MCP. Ligar mexe no ~/.claude/settings.json, e só depois de você confirmar.')].filter(Boolean));
  }

  async function pintarTokens() {
    try { tokens = await api('/aparelhos'); } catch { return; }
    if (!tokens.length) { tabela.replaceChildren(h('p.dica', 'Nenhum token ainda. Gere um acima.')); return; }
    tabela.replaceChildren(h('table.cc-tabela',
      h('thead', h('tr', h('th', 'Aparelho'), h('th', 'Criado'), h('th', 'Último uso'), h('th.num', 'Chamadas'), h('th.num', { title: 'Estimativa: bytes devolvidos ÷ 4' }, 'Tokens (est.)'), h('th', ''))),
      h('tbody', tokens.map((t) => {
        const b = h('button.botao.pequeno.perigo', { type: 'button' }, 'Revogar');
        let armado = false;
        b.addEventListener('click', async () => {
          if (!armado) { armado = true; b.textContent = 'Confirmar?'; setTimeout(() => { armado = false; b.textContent = 'Revogar'; }, 4000); return; }
          b.disabled = true;
          try { await api(`/aparelhos/${encodeURIComponent(t.id)}`, { metodo: 'DELETE', corpo: {} }); aviso(`Token "${t.nome}" revogado.`); if (novoToken?.aparelho.id === t.id) { novoToken = null; caixaNovo.hidden = true; } await pintarTokens(); }
          catch (e) { aviso(e.message, 'erro'); b.disabled = false; }
        });
        return h('tr', h('td', t.nome), h('td', quando(t.criado)), h('td', quando(t.ultimoUso)), h('td.num', String(t.usos || 0)), h('td.num', '≈ ' + fmtTokens(t.tokensEstimados)), h('td', b));
      }))));
  }

  const tot = (u) => (u?.total || 0);
  function pintarUso(r) {
    vivo.className = 'cc-vivo' + (r.rodando ? ' on' : '');
    vivo.textContent = r.rodando ? 'animação rodando · atualiza a cada 3 s' : `atualizado ${new Date(r.atualizado).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
    const t = r.totais;
    const caixa = (rot, v, nota) => h('div.cc-total', h('small', rot), h('b', fmtTokens(v)), h('i', nota));
    totais.replaceChildren(
      caixa('Animações por código', tot(t.agente), t.agente?.custoUsd ? `real · ≈ US$ ${t.agente.custoUsd.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'real'),
      caixa('Textos (roteiro, ideias…)', tot(t.texto), t.texto?.custoUsd ? `real · ≈ US$ ${t.texto.custoUsd.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'real'),
      caixa('Claude Code pelo MCP', t.mcp.tokensEst, `estimativa · ${t.mcp.chamadas} chamada${t.mcp.chamadas === 1 ? '' : 's'}`),
      caixa('Sessões medidas (hook)', tot(t.sessoes), estado?.hook?.ligado ? 'real' : tot(t.sessoes) ? 'real · hook desligado agora' : 'hook desligado'));
    // um valor por dia: a soma das quatro fontes (o detalhe aparece ao passar o mouse)
    const soma = (d) => tot(d.agente) + tot(d.texto) + d.mcp.tokensEst + tot(d.sessoes);
    const max = Math.max(1, ...r.dias.map(soma));
    const dica = h('div.cc-dica', { hidden: true });
    grafico.setAttribute('aria-label', `Tokens por dia nos últimos ${r.dias.length} dias`);
    grafico.replaceChildren(dica, ...r.dias.map((d, i) => {
      const v = soma(d);
      const b = h(`div.cc-barra${v ? '' : '.zero'}`, { tabIndex: 0 }, h('i', { style: { height: (v / max * 100).toFixed(1) + '%' } }));
      const mostrar = () => {
        dica.hidden = false;
        dica.replaceChildren(h('b', `${new Date(d.dia + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })} · ${fmtTokens(v)}`),
          `Animações ${fmtTokens(tot(d.agente))} · Textos ${fmtTokens(tot(d.texto))}`, h('br'), `MCP ≈ ${fmtTokens(d.mcp.tokensEst)} (${d.mcp.chamadas}) · Sessões ${fmtTokens(tot(d.sessoes))}`);
        dica.style.left = Math.min(Math.max(((i + 0.5) / r.dias.length) * 100, 18), 82) + '%';
      };
      b.addEventListener('mouseenter', mostrar); b.addEventListener('focus', mostrar);
      b.addEventListener('mouseleave', () => { dica.hidden = true; }); b.addEventListener('blur', () => { dica.hidden = true; });
      return b;
    }));
    dias.replaceChildren(...r.dias.map((d, i) => h('span', i % 2 === (r.dias.length - 1) % 2 ? d.dia.slice(8) : '')));

    const aps = r.aparelhos.filter((a) => a.chamadas || a.real);
    porAparelho.replaceChildren(aps.length ? h('div.cc-tabela-envolve', h('table.cc-tabela',
      h('thead', h('tr', h('th', 'Aparelho'), h('th.num', 'Chamadas'), h('th.num', 'MCP (est.)'), h('th.num', 'Sessões (real)'))),
      h('tbody', aps.map((a) => h('tr', { title: Object.entries(a.ferramentas).map(([f, n]) => `${f}: ${n}`).join('\n') }, h('td', a.nome), h('td.num', String(a.chamadas)), h('td.num', '≈ ' + fmtTokens(a.tokensEst)), h('td.num', a.real ? `${fmtTokens(a.real.total)} (${a.sessoes})` : '—'))))))
      : h('p.dica', 'Nenhuma chamada do Claude Code nestes dias.'));
    porTrabalho.replaceChildren(r.trabalhos.length ? h('div.cc-tabela-envolve', h('table.cc-tabela',
      h('thead', h('tr', h('th', 'Projeto'), h('th', 'Estilo'), h('th', 'Início'), h('th.num', 'Tokens'))),
      h('tbody', r.trabalhos.slice(0, 12).map((x) => h('tr', h('td', x.nomeProjeto, x.estado === 'rodando' ? h('span.selo-tipo', { style: { marginLeft: '6px' } }, 'rodando') : null), h('td', x.estilo), h('td', quando(x.inicio)), h('td.num', x.uso ? fmtTokens(x.uso.total) + (x.uso.custoUsd ? ` · US$ ${x.uso.custoUsd.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '') : '—'))))))
      : h('p.dica', 'Nenhuma animação por código com uso medido ainda.'));
    return r.rodando;
  }

  async function atualizarUso() {
    if (parado) return;
    let rodando = false;
    if (!document.hidden) {
      try { rodando = pintarUso(await api('/uso?dias=14')); } catch { /* tenta na próxima */ }
      await pintarTokens();
    }
    if (!parado) relogio = setTimeout(atualizarUso, rodando ? 3000 : 15000);
  }

  async function carregar() {
    try { estado = await api('/claude-mcp'); pintarEstado(); } catch (e) { linhaEstado.replaceChildren(h('p.erro', e.message)); }
  }

  carregar().then(() => { clearTimeout(relogio); atualizarUso(); });
  return { el, parar() { parado = true; clearTimeout(relogio); } };
}
