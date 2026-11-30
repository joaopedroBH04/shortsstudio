// Cartão de projeto (Recentes, Biblioteca): capa grande, selos e ações embaixo.
import { api, h, fmtTempo } from './api.js';

export function cartaoProjeto(p, { acoes = true, aoMudar } = {}) {
  const formato = p.largura > p.altura ? '16:9' : p.largura === p.altura ? '1:1' : '9:16';
  const status = p.origem === 'corte' ? 'Corte' : p.origem === 'longo' ? 'Vídeo longo' : p.exportados ? 'Exportado' : p.duracao ? 'Rascunho' : 'Vazio';
  return h('article.projeto',
    h(`a.capa${p.capa ? '.com-imagem' : ''}`, { href: `#/editor/${p.id}`, title: 'Abrir no editor', style: p.capa ? { backgroundImage: `url("${p.capa}")` } : {} },
      p.capa ? null : h('span.sem-capa', formato),
      h('span.selo-status', status),
      p.pontuacao != null ? h('span.selo-pontos', String(p.pontuacao)) : null,
      h('span.selo-formato', formato),
      p.duracao ? h('span.selo-duracao', fmtTempo(p.duracao).replace(/\.\d$/, '')) : null),
    h('div.sobre', h('b.nome', p.nome), h('small', `${p.duracao ? `${p.cenas || 0} cena(s)` : 'vazio'} · ${new Date(p.alterado).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`)),
    acoes ? h('div.acoes',
      h('a.botao.pequeno.primario', { href: `#/editor/${p.id}` }, 'Editar'),
      h('a.botao.pequeno', { href: `#/criar/${p.id}` }, 'Criar com IA'),
      h('a.botao.pequeno', { href: `#/versoes/${p.id}`, title: 'Histórico: assistir, comparar, comentar e voltar versões' }, 'Versões'),
      h('button.botao.pequeno.perigo', { title: 'Apagar', onclick: async () => {
        const { confirmarTriste } = await import('./mascote.js');
        const sim = await confirmarTriste({ titulo: 'Apagar este vídeo?', nome: p.nome, texto: 'Ele vai para a Lixeira (Biblioteca → Lixeira) e dá para recuperar por 30 dias, com todas as versões.', botao: 'Sim, apagar', cancelar: 'Não, deixa' });
        if (!sim) return;
        await api(`/projetos/${p.id}`, { metodo: 'DELETE' }); aoMudar?.(); (await import('./api.js')).aviso('Foi para a Lixeira: dá para recuperar por 30 dias.');
      } }, 'Apagar')) : null);
}
