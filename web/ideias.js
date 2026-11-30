// "Gerar 20 histórias": a IA propõe ideias de um tema e o usuário só clica na que quer usar.
// As últimas histórias ficam guardadas (neste navegador) até gerar novas; dá para fechar a janela
// enquanto gera: elas aparecem quando abrir de novo.
import { h, aviso, tarefa } from './api.js';
import { seletor } from './provedores.js';

const TIPOS = [['historia', 'Histórias "Nesse mundo"'], ['real', 'Histórias reais'], ['curiosidade', 'Curiosidades'], ['terror', 'Terror'], ['infantil', 'Infantil'], ['resumo', 'Resumos']];
const CHAVE = 'ss.ideias';
const lerSalvas = () => { try { return JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch { return null; } };
const salvar = (d) => { try { localStorage.setItem(CHAVE, JSON.stringify(d)); } catch { /* sem armazenamento: fica só na memória */ } };

// geração em andamento (continua mesmo com a janela fechada)
let emAndamento = null; // { promessa, tema, tipo }
let memoria = null;     // cópia em memória, se o navegador não guardar

/** Abre a janela; aoEscolher(texto) recebe a ideia escolhida. */
export async function abrirIdeias({ tema = '', tipo = 'historia', aoEscolher }) {
  const salvas = lerSalvas() || memoria;
  const sLlm = await seletor('llm');
  const campoTema = h('input', { type: 'text', value: tema || salvas?.tema || '', placeholder: 'Tema (opcional). Ex.: animais, escola, espaço, família' });
  const tipoIni = tema ? tipo : (salvas?.tipo || tipo);
  const selTipo = h('select', TIPOS.map(([v, t]) => h('option', { value: v, selected: v === tipoIni }, t)));
  const lista = h('div.ideias-lista');
  const info = h('small.dica');
  const bGerar = h('button.botao.primario', salvas?.ideias?.length ? 'Gerar novas 20' : 'Gerar 20 histórias');
  const modal = h('div.modal'); const fechar = () => modal.remove();
  modal.addEventListener('click', (e) => { if (e.target === modal) fechar(); });

  function pintar(d) {
    if (!d?.ideias?.length) { lista.replaceChildren(); info.textContent = ''; return; }
    const quando = d.quando ? new Date(d.quando).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    info.textContent = `Últimas histórias geradas${d.tema ? ` sobre "${d.tema}"` : ''}${quando ? ` (${quando})` : ''}. Ficam guardadas até você gerar novas.`;
    lista.replaceChildren(...d.ideias.map((x, i) => h('button.ideia', { type: 'button', onclick: () => { aoEscolher(x.ideia, x); fechar(); aviso('História escolhida.'); } },
      h('span.ideia-n', String(i + 1)), h('div', h('b', x.titulo || x.ideia), h('p', x.ideia), x.problema ? h('small', '⚡ ' + x.problema) : null, x.virada ? h('small', '↺ ' + x.virada) : null))));
  }
  function esperando() {
    bGerar.disabled = true;
    lista.replaceChildren(h('div.carregando', h('b', { style: { color: 'var(--texto)', fontSize: '16px' } }, 'Pensando em 20 histórias…'), h('span', 'Leva uns 20 a 40 segundos. Pode fechar esta janela: elas ficam guardadas aqui.')));
    info.textContent = '';
  }
  async function acompanhar() {
    esperando();
    try { const d = await emAndamento.promessa; if (modal.isConnected) pintar(d); }
    catch (e) { if (modal.isConnected) lista.replaceChildren(h('p.erro', e.message)); }
    finally { bGerar.disabled = false; bGerar.textContent = 'Gerar novas 20'; }
  }

  bGerar.addEventListener('click', () => {
    if (emAndamento) return acompanhar();
    const pedido = { ...sLlm.valor(), tema: campoTema.value, tipo: selTipo.value, quantidade: 20 };
    const promessa = tarefa('/gerar/ideias', pedido, null, null, { titulo: 'Gerando 20 histórias' })
      .then((r) => { const d = { ideias: r.ideias, tema: pedido.tema.trim(), tipo: pedido.tipo, quando: Date.now() }; salvar(d); memoria = d; if (!document.querySelector('.ideias-caixa')) aviso('As 20 histórias estão prontas. Abra "Gerar 20 histórias" para escolher.', 'info', 8000); return d; })
      .finally(() => { emAndamento = null; });
    emAndamento = { promessa };
    acompanhar();
  });

  modal.append(h('div.caixa.ideias-caixa', h('h2', 'Gerar 20 histórias'), h('p.dica', 'A IA propõe 20 ideias; clique na que quiser usar. Usa o modelo de texto escolhido abaixo (o mais barato já vem marcado).'),
    h('div.ideias-form', campoTema, selTipo), h('div.ideias-form', sLlm.el), h('div.linha-botoes', h('button.botao', { onclick: fechar }, 'Fechar'), h('span.esp'), bGerar), info, lista));
  document.body.append(modal);
  if (emAndamento) acompanhar(); else pintar(salvas);
  campoTema.focus();
}
