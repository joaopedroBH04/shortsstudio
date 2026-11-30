// Conexões: primeiro a assinatura do usuário (login da conta, sem chave), depois o que é grátis sem conta,
// e por último as chaves de API, para os serviços que não têm outro jeito.
import { api, h, aviso, tarefa, comProcesso } from './api.js';
import { limparCache } from './provedores.js';

const TIPO = { llm: 'Texto', tts: 'Voz', imagem: 'Imagem', video: 'Vídeo', acervo: 'Acervo', agente: 'Animação por código', metricas: 'Métricas', publicar: 'Publicação' };
// Abas por categoria (plano p. 26); dentro de cada aba, a ordem assinatura → grátis → chave continua.
const CATEGORIAS = [['todas', 'Todas', null], ['texto', 'Texto', ['llm', 'agente']], ['voz', 'Voz', ['tts']], ['imagem', 'Imagem', ['imagem']], ['video', 'Vídeo', ['video', 'acervo']], ['social', 'Social', ['publicar', 'metricas']]];
let categoria = 'todas';
const SECOES = [
  ['assinatura', 'Suas assinaturas', 'Usam o login da sua conta no programa oficial de cada empresa. Nada de chave de API e nada cobrado à parte: o uso sai do seu plano.'],
  ['gratis', 'Gratuitos, sem conta', 'Já funcionam. Rodam neste computador ou em serviços abertos.'],
  ['chave', 'Chave de API', 'Para os serviços que não oferecem login por assinatura. Em alguns a chave gasta os créditos do seu próprio plano; em outros a cobrança é separada.'],
];

export async function abrirConexoes(tela) {
  let c;
  try { c = await api('/conexoes'); } catch (e) { tela.replaceChildren(h('div.pagina', h('h1', 'Conexões'), h('p.erro', e.message))); return; }
  const recarregar = () => { limparCache(); return abrirConexoes(tela); };

  function cartao(item) {
    const campos = (item.campos || []);
    const entradas = campos.map((f) => [f, h('input', { type: f.segredo ? 'password' : 'text', value: item.valores?.[f.id] || '', placeholder: f.segredo ? 'cole a chave aqui' : (f.padrao || ''), autocomplete: 'off', spellcheck: false })]);
    const estado = h('span.selo-estado', item.acesso === 'assinatura' ? 'conferindo…' : item.pronto ? 'pronto' : 'falta chave');
    estado.classList.toggle('ok', item.acesso !== 'assinatura' && !!item.pronto);
    const saida = h('small.dica');
    const salvar = async () => { await api(`/conexoes/${item.id}`, { metodo: 'PUT', corpo: Object.fromEntries(entradas.map(([f, el]) => [f.id, el.value])) }); limparCache(); };
    const marcar = (r) => {
      saida.textContent = (r.ok ? '✓ ' : '✗ ') + (r.detalhe || '');
      estado.textContent = r.ok ? (item.acesso === 'assinatura' ? 'conectado' : 'funcionando') : (r.falta === 'instalar' ? 'não instalado' : r.falta === 'entrar' ? 'sem login' : 'falhou');
      estado.classList.toggle('ok', !!r.ok); estado.classList.toggle('ruim', !r.ok);
      bInstalar.style.display = r.falta === 'instalar' ? '' : 'none';
      bEntrar.style.display = item.acesso === 'assinatura' && r.falta !== 'instalar' ? '' : 'none';
      bEntrar.textContent = r.ok ? 'Trocar de conta' : 'Entrar com a minha conta';
      bEntrar.classList.toggle('primario', !r.ok);
    };
    const testar = async () => {
      bTestar.disabled = true; saida.textContent = 'Conferindo…';
      try { if (entradas.length && item.acesso !== 'assinatura') await salvar(); marcar(await api(`/conexoes/${item.id}/testar`, { metodo: 'POST' })); }
      catch (e) { saida.textContent = '✗ ' + e.message; }
      bTestar.disabled = false;
    };
    const bTestar = h('button.botao.pequeno', { onclick: testar }, item.acesso === 'assinatura' ? 'Conferir' : 'Testar');
    const bInstalar = h('button.botao.pequeno.primario', { style: { display: 'none' } }, item.instalaSozinho ? 'Instalar' : 'Como instalar ↗');
    bInstalar.addEventListener('click', async () => {
      if (!item.instalaSozinho) { window.open(item.ondePegarChave, '_blank', 'noopener'); saida.textContent = 'Abri a página oficial de instalação. Depois de instalar, volte e clique em Conferir.'; return; }
      if (!confirm(`Instalar o programa oficial "${item.programa || item.nome}" neste computador?\n\nComando: ${item.comandoInstalar || 'npm install -g'}`)) return;
      bInstalar.disabled = true; saida.textContent = 'Instalando… (pode levar um minuto)';
      try { await tarefa(`/conexoes/${item.id}/instalar`, {}, (l) => { saida.textContent = l; }); aviso('Instalado.'); await testar(); }
      catch (e) { saida.textContent = '✗ ' + e.message; }
      bInstalar.disabled = false;
    });
    const bEntrar = h('button.botao.pequeno', { style: { display: 'none' } }, 'Entrar com a minha conta');
    bEntrar.addEventListener('click', async () => {
      try { const r = await api(`/conexoes/${item.id}/entrar`, { metodo: 'POST' }); saida.textContent = r.detalhe || 'Abri uma janela de terminal: siga o login nela (o navegador vai abrir) e depois clique em Conferir.'; }
      catch (e) { saida.textContent = '✗ ' + e.message; }
    });
    const bSalvar = entradas.length ? h('button.botao.pequeno' + (item.acesso === 'chave' ? '.primario' : ''), { onclick: async () => { try { await salvar(); aviso('Salvo.'); recarregar(); } catch (e) { aviso(e.message, 'erro'); } } }, 'Salvar') : null;
    const corpoCampos = entradas.map(([f, el]) => h('label.campo', h('span', f.rotulo), el));
    if (item.acesso === 'assinatura') setTimeout(testar, 50);
    return h('div.conexao',
      h('div.topo-cartao', h('b', item.nome), h('span.selo-tipo', TIPO[item.tipo] || item.tipo), estado),
      item.observacao ? h('p.dica', item.observacao) : null,
      item.usaChaveDe ? h('p.dica', `Usa a mesma conexão de "${c.itens.find((x) => x.id === item.usaChaveDe)?.nome || item.usaChaveDe}".`) : null,
      // Em assinatura e grátis os campos são só ajustes (caminho do programa, pasta): ficam recolhidos.
      item.acesso === 'chave' ? corpoCampos : (corpoCampos.length ? h('details', h('summary', 'Ajustes'), corpoCampos, bSalvar) : null),
      h('div.linha-botoes', item.acesso === 'chave' ? bSalvar : null, bInstalar, bEntrar, bTestar,
        item.ondePegarChave && item.acesso === 'chave' ? h('a.botao.pequeno.fantasma', { href: item.ondePegarChave, target: '_blank', rel: 'noopener' }, 'Onde pegar a chave ↗') : null),
      saida);
  }

  const ordemTipo = Object.keys(TIPO);
  const corpo = h('div');
  const abas = h('div.abas-pagina');
  function pintar() {
    const tipos = CATEGORIAS.find((x) => x[0] === categoria)[2];
    abas.replaceChildren(...CATEGORIAS.map(([id, nome, ts]) => h(`button${id === categoria ? '.on' : ''}`, { onclick: () => { categoria = id; pintar(); } }, nome, h('small', { style: { opacity: 0.55, marginLeft: '5px' } }, String(c.itens.filter((x) => !ts || ts.includes(x.tipo)).length)))));
    corpo.replaceChildren(...SECOES.map(([acesso, titulo, texto]) => {
      const itens = c.itens.filter((x) => x.acesso === acesso && (!tipos || tipos.includes(x.tipo))).sort((a, b) => ordemTipo.indexOf(a.tipo) - ordemTipo.indexOf(b.tipo));
      return itens.length ? h('section', h('h2', titulo), h('p.dica', texto), h('div.conexoes', itens.map(cartao))) : null;
    }).filter(Boolean));
  }
  tela.replaceChildren(h('div.pagina',
    h('div.cab-pagina', h('div', h('h1', 'Conexões'), h('p', 'Assinatura primeiro, gratuitos depois, chave de API só onde não há outro caminho. Tudo fica neste computador.'))),
    abas, corpo));
  pintar();
}
