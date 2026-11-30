// Publicar pelo Postiz: escolhe o MP4 exportado, os canais, o texto e a hora. Nada sai sem o clique em "Publicar"/"Agendar".
import { api, h, aviso, tarefa } from './api.js';

/** aoPublicar(resultado) é chamado quando o Postiz aceita a publicação (ex.: Campanhas marca o item como publicado). */
export async function abrirPublicar(projetoId, { aoPublicar } = {}) {
  const [p, exportados] = await Promise.all([api(`/projetos/${projetoId}`), api(`/projetos/${projetoId}/exportados`)]);
  let canais = [], erroCanais = '';
  try { canais = await api('/postiz/canais'); } catch (e) { erroCanais = e.message; }
  const modal = h('div.modal');
  const fechar = () => modal.remove();
  if (erroCanais) {
    modal.append(h('div.caixa', h('h2', 'Publicar'), h('p', 'Para publicar direto daqui, conecte o Postiz (agendador de redes sociais de código aberto) em Conexões.'), h('p.erro', erroCanais),
      h('div.linha-botoes', h('button.botao', { onclick: fechar }, 'Fechar'), h('a.botao.primario', { href: '#/conexoes', onclick: fechar }, 'Abrir Conexões'))));
    document.body.append(modal); return;
  }
  if (!exportados.length) {
    modal.append(h('div.caixa', h('h2', 'Publicar'), h('p', 'Exporte o MP4 deste projeto antes de publicar.'), h('div.linha-botoes', h('button.botao', { onclick: fechar }, 'Fechar'), h('a.botao.primario', { href: `#/editor/${projetoId}`, onclick: fechar }, 'Abrir no editor'))));
    document.body.append(modal); return;
  }
  const arq = h('select', exportados.slice().reverse().map((x) => h('option', { value: x.arquivo }, x.arquivo)));
  const marcados = new Set();
  const lista = h('div', canais.length ? canais.map((c) => {
    const cb = h('input', { type: 'checkbox' }); cb.addEventListener('change', () => (cb.checked ? marcados.add(c.id) : marcados.delete(c.id)));
    return h('label.linha-item', cb, c.foto ? h('img', { src: c.foto, alt: '', style: { width: '26px', height: '26px', borderRadius: '50%' } }) : null, h('b', c.nome), h('small', c.rede));
  }) : h('p.dica', 'Nenhum canal conectado no Postiz. Conecte YouTube, TikTok ou Instagram dentro do Postiz.'));
  const titulo = h('input', { type: 'text', value: p.publicacao?.titulo || p.nome || '', maxlength: 100 });
  const descricao = h('textarea', { rows: 4, value: [p.publicacao?.descricao, (p.publicacao?.hashtags || []).join(' ')].filter(Boolean).join('\n\n') });
  const quando = h('input', { type: 'datetime-local' });
  const bEnviar = h('button.botao.primario', 'Publicar agora');
  quando.addEventListener('input', () => { bEnviar.textContent = quando.value ? 'Agendar' : 'Publicar agora'; });
  bEnviar.addEventListener('click', async () => {
    if (!marcados.size) return aviso('Escolha pelo menos um canal.', 'info');
    const alvo = canais.filter((c) => marcados.has(c.id)).map((c) => c.nome).join(', ');
    if (!confirm(`${quando.value ? 'Agendar' : 'Publicar agora'} "${titulo.value}" em: ${alvo}?\n\nDepois de publicado, o vídeo fica público nessas contas.`)) return;
    bEnviar.disabled = true;
    try {
      const r = await tarefa('/gerar/publicar', { projeto: projetoId, arquivo: arq.value, canais: [...marcados], titulo: titulo.value, descricao: descricao.value, quando: quando.value ? new Date(quando.value).toISOString() : null }, null, null, { titulo: 'Publicando pelo Postiz' });
      aviso(r.agendado ? 'Agendado.' : 'Enviado ao Postiz.'); fechar();
      try { await aoPublicar?.(r); } catch { /* o retorno é extra; a publicação já foi aceita */ }
    } catch (e) { aviso(e.message, 'erro', 9000); bEnviar.disabled = false; }
  });
  const campo = (rot, el) => h('label.campo', h('span', rot), el);
  modal.append(h('div.caixa', h('h2', 'Publicar'),
    campo('Vídeo', arq), h('h4', 'Canais'), lista, campo('Título', titulo), campo('Descrição', descricao), campo('Quando', quando),
    h('small.dica', 'Vazio = agora. O Postiz cuida do envio para cada rede.'),
    h('div.linha-botoes', h('span.esp'), h('button.botao', { onclick: fechar }, 'Cancelar'), bEnviar)));
  document.body.append(modal);
}
