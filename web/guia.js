// Pop-up de requisitos: mostra tudo o que o estilo pede e, com "Me guie", resolve um item por vez conferindo junto.
import { api, h, aviso, tarefa } from './api.js';

/**
 * Confere os requisitos de um modo/estilo. Se estiver tudo certo, resolve true sem abrir nada (a não ser com sempre: true).
 * Se faltar algo, abre o pop-up; resolve true quando tudo ficar pronto e o usuário clicar em continuar, false se ele fechar.
 */
export async function garantirRequisitos({ projeto, modo, estilo, titulo, sempre = false, extras }) {
  const pedido = { projeto, modo, estilo, ...(extras?.length ? { extras } : {}) };
  let estado = await api('/requisitos', { metodo: 'POST', corpo: pedido });
  if (estado.pronto && !sempre) return true;

  return new Promise((resolve) => {
    const corpo = h('div');
    const fechar = (ok) => { modal.remove(); resolve(ok); };
    const modal = h('div.modal', h('div.caixa.guia', corpo));
    document.body.append(modal);

    const linha = (it) => h(`li.req${it.ok ? '.ok' : it.opcional ? '.opcional' : '.falta'}`, h('span.marca-req', it.ok ? '✓' : it.opcional ? '○' : '!'), h('div', h('b', it.nome, it.opcional && !it.ok ? h('span.req-opc', ' · opcional') : null), h('small', it.ok ? it.detalhe : it.opcional ? it.detalhe || it.porque : it.porque)));

    function lista() {
      const faltam = estado.itens.filter((x) => !x.ok && !x.opcional);
      corpo.replaceChildren(
        h('h2', titulo ? `O que "${titulo}" precisa` : 'O que este modo precisa'),
        h('p.dica', faltam.length ? `Faltam ${faltam.length} de ${estado.itens.length} itens. Posso te levar por cada um, conferindo junto.` : 'Está tudo pronto neste computador.'),
        h('ul.reqs', estado.itens.map(linha)),
        h('div.linha-botoes',
          h('button.botao', { onclick: () => fechar(false) }, 'Fechar'),
          faltam.length ? h('button.botao.primario', { onclick: () => guiar(0) }, 'Me guie') : h('button.botao.primario', { onclick: () => fechar(true) }, 'Continuar')));
    }

    function guiar(n) {
      const faltam = estado.itens.filter((x) => !x.ok && !x.opcional);
      if (!faltam.length) return pronto();
      const it = faltam[Math.min(n, faltam.length - 1)];
      const total = estado.itens.length, feitos = total - faltam.length;
      const saida = h('p.dica');
      const bVerificar = h('button.botao.primario', 'Verificar');
      bVerificar.addEventListener('click', async () => {
        bVerificar.disabled = true; saida.textContent = 'Conferindo…';
        try {
          const r = await api('/requisitos', { metodo: 'POST', corpo: { ...pedido, so: it.id } });
          const novo = r.itens[0];
          if (novo) Object.assign(estado.itens.find((x) => x.id === it.id), novo);
          if (novo?.ok) { aviso('✓ ' + it.nome); guiar(0); return; }
          saida.textContent = 'Ainda não: ' + (novo?.detalhe || 'não consegui confirmar.');
        } catch (e) { saida.textContent = 'Erro ao conferir: ' + e.message; }
        bVerificar.disabled = false;
      });
      let bAcao = null;
      if (it.acao?.tipo === 'entrar') bAcao = h('button.botao', { onclick: async () => { try { const r = await api(`/conexoes/${it.acao.conexao}/entrar`, { metodo: 'POST' }); saida.textContent = r.detalhe || 'Abri a janela de login.'; } catch (e) { saida.textContent = e.message; } } }, it.acao.rotulo);
      else if (it.acao?.tipo === 'link') bAcao = h('a.botao', { href: it.acao.url, target: '_blank', rel: 'noopener' }, it.acao.rotulo);
      else if (it.acao?.tipo === 'rota') bAcao = h('a.botao', { href: it.acao.hash, target: '_blank' }, it.acao.rotulo);
      // Quando o programa sabe resolver sozinho, oferece: roda, mostra o andamento e confere em seguida.
      let bConserto = null;
      if (it.conserto) {
        bConserto = h('button.botao.primario', 'Fazer isso por mim');
        bConserto.addEventListener('click', async () => {
          if (!confirm('Vou rodar neste computador: ' + it.conserto + '.\n\nIsso baixa pacotes da internet (npm) e pode levar alguns minutos. Continuar?')) return;
          bConserto.disabled = true; bVerificar.disabled = true; saida.textContent = 'Começando…';
          try { await tarefa('/requisitos/consertar', { id: it.id }, (l) => { saida.textContent = l; }); bVerificar.disabled = false; bVerificar.click(); }
          catch (e) { saida.textContent = 'Não deu certo: ' + e.message; bConserto.disabled = false; bVerificar.disabled = false; }
        });
        bVerificar.classList.remove('primario');
      }
      corpo.replaceChildren(
        h('div.passo-topo', h('span', `Passo ${feitos + 1} de ${total}`), h('progress', { max: total, value: feitos })),
        h('h2', it.nome),
        h('p', it.porque),
        h('p.erro', it.detalhe),
        h('ol.passos', it.passos.map((p) => h('li', p))),
        saida,
        h('div.linha-botoes',
          h('button.botao.fantasma', { onclick: lista }, '← Ver a lista'),
          bAcao, bConserto, bVerificar,
          faltam.length > 1 ? h('button.botao.fantasma', { title: 'Deixar este para depois', onclick: () => guiar((n + 1) % faltam.length) }, 'Pular') : null));
    }

    function pronto() {
      corpo.replaceChildren(h('h2', 'Tudo pronto'), h('ul.reqs', estado.itens.map(linha)),
        h('div.linha-botoes', h('button.botao', { onclick: () => fechar(false) }, 'Fechar'), h('button.botao.primario', { onclick: () => fechar(true) }, 'Continuar')));
    }
    lista();
  });
}
