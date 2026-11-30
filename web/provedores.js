// Seletor de provedor e modelo, usado no criador e no editor.
import { api, h } from './api.js';

let cache = null;
export async function conexoes(forcar) {
  if (!cache || forcar) cache = await api('/conexoes');
  return cache;
}
export const limparCache = () => { cache = null; };

/** Devolve { el, valor: () => ({ provedor, modelo }) } para um tipo ('llm', 'tts', 'imagem', 'video', 'acervo'). */
export async function seletor(tipo, { comModelo = true, aoMudar } = {}) {
  const c = await conexoes();
  // Ordem: assinatura do usuário primeiro, depois o que é grátis sem conta, por último chave de API.
  const ORDEM = { assinatura: 0, gratis: 1, chave: 2 };
  const itens = c.itens.filter((x) => x.tipo === tipo).sort((a, b) => (ORDEM[a.acesso] ?? 3) - (ORDEM[b.acesso] ?? 3));
  const padrao = c.padroes?.[tipo];
  // A última escolha vale, menos quando ela não é assinatura e já existe uma assinatura conectada: aí a assinatura ganha.
  const salvo = itens.find((x) => x.id === padrao && x.pronto);
  const assinada = itens.find((x) => x.acesso === 'assinatura' && x.pronto);
  const escolhido = (salvo && (salvo.acesso === 'assinatura' || !assinada) ? salvo : null) || assinada || itens.find((x) => x.pronto) || itens[0];
  const prov = h('select', itens.map((x) => h('option', { value: x.id, disabled: !x.pronto, selected: x === escolhido }, `${x.nome}${x.acesso === 'assinatura' ? ' · assinatura' : x.acesso === 'gratis' ? ' · grátis' : ' · chave de API'}${x.pronto ? '' : x.acesso === 'assinatura' ? (x.falta === 'instalar' ? ' (instale em Conexões)' : ' (entre em Conexões)') : ' (falta chave)'}`)));
  const modelo = h('select');
  const obs = h('small.dica');
  async function trocar() {
    const item = itens.find((x) => x.id === prov.value);
    obs.textContent = item?.observacao || '';
    modelo.replaceChildren(...(item?.modelos || []).map((m) => h('option', { value: m.id }, m.nome || m.id)));
    modelo.style.display = comModelo && item?.modelos?.length ? '' : 'none';
    const salvo = c.padroes?.[`modelo:${prov.value}`]; if (salvo && [...modelo.options].some((o) => o.value === salvo)) modelo.value = salvo;
    aoMudar?.(prov.value);
  }
  prov.addEventListener('change', () => { trocar(); api('/conexoes/padroes', { metodo: 'PUT', corpo: { [tipo]: prov.value } }).then((p) => { c.padroes = p; }).catch(() => {}); });
  modelo.addEventListener('change', () => { api('/conexoes/padroes', { metodo: 'PUT', corpo: { [`modelo:${prov.value}`]: modelo.value } }).then((p) => { c.padroes = p; }).catch(() => {}); });
  await trocar();
  const vazio = !itens.some((x) => x.pronto);
  const el = h('div.seletor', prov, modelo, obs, vazio ? h('small.dica', 'Nenhum provedor pronto. Abra ', h('a', { href: '#/conexoes' }, 'Conexões'), '.') : null);
  return { el, valor: () => ({ provedor: prov.value, modelo: modelo.style.display === 'none' ? undefined : modelo.value || undefined }), item: () => itens.find((x) => x.id === prov.value) };
}

/** Seletor de voz de um provedor de TTS. */
export async function seletorDeVoz(pegarProvedor) {
  const voz = h('select');
  async function carregar() {
    voz.replaceChildren(h('option', { value: '' }, 'Carregando vozes…'));
    try {
      const l = await api(`/conexoes/${pegarProvedor()}/vozes`);
      const pt = l.filter((v) => /pt|br|portug/i.test(`${v.idioma || ''} ${v.id}`));
      const resto = l.filter((v) => !pt.includes(v));
      voz.replaceChildren(...[...pt, ...resto].map((v) => h('option', { value: v.id }, `${v.nome || v.id}${v.idioma ? ' · ' + v.idioma : ''}`)));
      if (!l.length) voz.replaceChildren(h('option', { value: '' }, 'Voz padrão'));
    } catch (e) { voz.replaceChildren(h('option', { value: '' }, 'Voz padrão (' + e.message + ')')); }
  }
  return { el: voz, carregar, valor: () => voz.value || undefined };
}
