// Tela Motion Design: "Monte uma propaganda". Descrição do produto → roteiro cena a cena (IA barata, editável)
// → vídeo em motion design (server/motion.mjs). Prévia ao vivo sem som no palco (o mesmo HTML que renderiza).
import { api, h, aviso, processo, acompanhar } from './api.js';

const PALETAS = {
  animado: [['#FF5A36', '#FFC145', '#2EC4B6'], ['#7B5CFF', '#22D3EE', '#FACC15'], ['#58CC02', '#1CB0F6', '#FFC800'], ['#FF3D7F', '#FFB800', '#3A86FF']],
  serio: [['#2563EB', '#0EA5E9', '#94A3B8'], ['#0F766E', '#14B8A6', '#CBD5E1'], ['#1E3A8A', '#3B82F6', '#F59E0B'], ['#334155', '#22C55E', '#E2E8F0']],
  divertido: [['#FF6B6B', '#FFD93D', '#6BCB77'], ['#FF8FAB', '#7AD7F0', '#FFE66D'], ['#F97316', '#A855F7', '#22C55E'], ['#06D6A0', '#FFD166', '#EF476F']],
  luxo: [['#C9A227', '#8C6D1F', '#E8D9A8'], ['#B76E79', '#D4AF37', '#F3E5D8'], ['#9C8A5B', '#3E3A2F', '#E7DCC0'], ['#D4AF37', '#6B4F1D', '#F5F0E1']],
};
const hashTxt = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

// Cores dominantes do logo (canvas): três tons saturados e diferentes entre si.
async function coresDoLogo(url) {
  const im = new Image(); im.src = url; await im.decode();
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d'); c.drawImage(im, 0, 0, 64, 64);
  const px = c.getImageData(0, 0, 64, 64).data; const caixas = new Map();
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b, a] = [px[i], px[i + 1], px[i + 2], px[i + 3]]; if (a < 200) continue;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx - mn < 40 || mx < 50 || mn > 235) continue;
    const k = `${r >> 5},${g >> 5},${b >> 5}`; const x = caixas.get(k) || { n: 0, r: 0, g: 0, b: 0 }; x.n++; x.r += r; x.g += g; x.b += b; caixas.set(k, x);
  }
  const l = [...caixas.values()].sort((a, b) => b.n - a.n).map((x) => [x.r / x.n, x.g / x.n, x.b / x.n]);
  const esc = [];
  for (const c1 of l) { if (esc.every((c2) => Math.hypot(c1[0] - c2[0], c1[1] - c2[1], c1[2] - c2[2]) > 90)) esc.push(c1); if (esc.length === 3) break; }
  return esc.map((c1) => '#' + c1.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''));
}

export async function abrir(tela, idRota) {
  const [opc, lista] = await Promise.all([api('/motion/opcoes'), api('/motion')]);
  let m = null;
  if (idRota) m = await api('/motion/' + idRota).catch(() => null);
  else if (lista.length) m = await api('/motion/' + lista[0].id);
  const vazio = () => ({ marca: '', oque: '', publico: '', beneficios: [], cta: '', site: '', tom: 'animado', duracao: 15, formato: 'v', voz: opc.vozes[0].id, paleta: [], claquetinha: false, prova: '', depoimento: '', url: '' });
  const b = m ? m.briefing : vazio();
  let cenas = m?.roteiro?.cenas ? structuredClone(m.roteiro.cenas) : [];
  let ocupado = false;
  let vivo = true;

  // ---------------------------------------------------------------- gravação (automática, com atraso)
  let relSalvar = null;
  async function garantir() { if (!m) { m = await api('/motion', { metodo: 'POST', corpo: { briefing: b } }); history.replaceState(null, '', '#/motion/' + m.id); } return m; }
  function salvar(comRoteiro = false) {
    clearTimeout(relSalvar);
    return new Promise((ok) => {
      relSalvar = setTimeout(async () => {
        try { await garantir(); m = await api('/motion/' + m.id, { metodo: 'PUT', corpo: { briefing: b, ...(comRoteiro ? { roteiro: cenas.length ? { cenas } : null } : {}) } }); if (comRoteiro && m.roteiro) cenas = structuredClone(m.roteiro.cenas); previa.recarregar(); } catch (e) { aviso(e.message, 'erro'); }
        ok();
      }, 500);
    });
  }

  // ---------------------------------------------------------------- briefing
  const inp = (k, ph, tipo = 'input', extra = {}) => { const e = h(tipo, { ...(tipo === 'input' ? { type: 'text' } : {}), placeholder: ph, value: b[k] || '', ...extra }); e.addEventListener('input', () => { b[k] = e.value; salvar(); }); return e; };
  const campo = (rot, el, dica) => h('label.mo-campo', h('span', rot), el, dica ? h('small', dica) : null);
  const bens = h('textarea', { rows: 4, placeholder: 'Um por linha (3 a 5)\nEx.: Torra fresca toda semana', value: (b.beneficios || []).join('\n') });
  bens.addEventListener('input', () => { b.beneficios = bens.value.split('\n').map((x) => x.trim()).filter(Boolean); salvar(); });
  const grupoChips = (k, ops, aoMudar) => {
    const g = h('div.mo-chips');
    const pintar = () => g.replaceChildren(...ops.map(([v, t]) => h(`button.chip${String(b[k]) === String(v) ? '.on' : ''}`, { type: 'button', onclick: () => { b[k] = v; pintar(); aoMudar?.(); salvar(); } }, t)));
    pintar(); return g;
  };
  const voz = h('select', opc.vozes.map((v) => h('option', { value: v.id, selected: v.id === b.voz }, v.nome)));
  voz.addEventListener('change', () => { b.voz = voz.value; salvar(); });

  // paleta
  const cores = h('div.mo-cores');
  function pintarCores() {
    const p = b.paleta.length ? b.paleta : sugerida();
    cores.replaceChildren(...[0, 1, 2].map((i) => { const c = h('input', { type: 'color', value: p[i] || '#888888', title: ['Cor principal', 'Segunda cor', 'Destaque'][i] }); c.addEventListener('input', () => { b.paleta = [0, 1, 2].map((j) => (j === i ? c.value : (b.paleta[j] || p[j]))); salvar(); previa.recarregar(); }); return c; }),
      h('button.botao.mini', { type: 'button', title: 'Sugerir outra paleta', onclick: sugerir }, '✦ Sugerir'));
  }
  const sugerida = () => { const l = PALETAS[b.tom] || PALETAS.animado; return l[hashTxt(b.marca) % l.length]; };
  let giro = 0;
  async function sugerir() {
    if (m?.logo && giro % 2 === 0) { try { const c = await coresDoLogo(`/api/motion/${m.id}/f/arquivos/${encodeURIComponent(m.logo)}`); if (c.length >= 2) { b.paleta = [...c, ...sugerida()].slice(0, 3); giro++; pintarCores(); salvar(); previa.recarregar(); aviso('Paleta tirada do seu logo.'); return; } } catch { /* sem cor no logo */ } }
    const l = PALETAS[b.tom] || PALETAS.animado; b.paleta = l[(hashTxt(b.marca) + ++giro) % l.length].slice(); pintarCores(); salvar(); previa.recarregar();
  }

  // arquivos
  const arquivosEl = h('div.mo-arquivos');
  const enviar = (papel) => { const f = h('input', { type: 'file', accept: 'image/*', multiple: papel === 'imagem' }); f.addEventListener('change', async () => {
    await garantir();
    for (const a of f.files) { try { m = await api(`/motion/${m.id}/arquivo?papel=${papel}&nome=${encodeURIComponent(a.name)}`, { metodo: 'POST', bruto: a }); } catch (e) { aviso(e.message, 'erro'); } }
    pintarArquivos(); pintarCenas(); previa.recarregar();
    if (papel === 'logo' && !b.paleta.length) sugerir();
  }); f.click(); };
  function pintarArquivos() {
    const mini = (nome, rot) => h('div.mo-arq', h('img', { src: `/api/motion/${m.id}/f/arquivos/${encodeURIComponent(nome)}`, alt: rot }), h('small', rot),
      h('button.mini', { title: 'Tirar', onclick: async () => { m = await api(`/motion/${m.id}/arquivo/${encodeURIComponent(nome)}`, { metodo: 'DELETE' }); pintarArquivos(); pintarCenas(); previa.recarregar(); } }, '×'));
    arquivosEl.replaceChildren(
      m?.logo ? mini(m.logo, 'Logo') : h('button.mo-add', { type: 'button', onclick: () => enviar('logo') }, '+ Logo'),
      ...(m?.imagens || []).map((n, i) => mini(n, 'Imagem ' + (i + 1))),
      h('button.mo-add', { type: 'button', onclick: () => enviar('imagem') }, '+ Imagem / print'));
  }
  // prints do site do produto (só o endereço digitado aqui)
  const url = inp('url', 'https://seusite.com.br', 'input', { inputMode: 'url', autocomplete: 'url', spellcheck: false });
  const bCap = h('button.botao', { type: 'button', title: 'Abre o site e tira prints das telas para usar nas cenas "tela"', onclick: async () => {
    const u = url.value.trim();
    if (!/^https?:\/\/\S+$/i.test(u)) { aviso('Cole o endereço completo, começando com https://', 'erro'); return; }
    await salvar(); await garantir(); bCap.disabled = true;
    const proc = processo('Tirando prints do site');
    try {
      const { tarefa } = await api(`/motion/${m.id}/capturar`, { metodo: 'POST', corpo: { url: u } });
      const r = await acompanhar(tarefa, null, null, proc);
      m = await api('/motion/' + m.id); proc.ok(`${r.imagens.length} print(s)`);
      if (r.cores?.length >= 2 && !b.paleta.length) { b.paleta = r.cores.slice(0, 3); pintarCores(); salvar(); }
      pintarArquivos(); pintarCenas(); previa.recarregar();
    } catch (e) { proc.erro(e.message); aviso(e.message, 'erro', 8000); } finally { bCap.disabled = false; }
  } }, '📷 Pegar prints');
  const cq = h('input', { type: 'checkbox', checked: !!b.claquetinha });
  cq.addEventListener('change', () => { b.claquetinha = cq.checked; salvar(); previa.recarregar(); });

  const briefing = h('section.cartao.mo-bloco',
    h('div.mo-passo', h('b', '1'), h('h2', 'O que vamos anunciar')),
    h('div.mo-grade',
      campo('Marca ou produto', inp('marca', 'Ex.: Café Aurora')),
      campo('O que é (1 frase)', inp('oque', 'Ex.: café especial torrado na semana, entregue em casa')),
      campo('Público', inp('publico', 'Ex.: quem ama café de verdade')),
      campo('Chamada final (CTA)', inp('cta', 'Ex.: Assine o Café Aurora')),
      campo('Site ou @', inp('site', 'Ex.: cafeaurora.com.br')),
      campo('Voz', voz)),
    campo('Benefícios / recursos', bens),
    h('details.mo-mais', h('summary', 'Provas reais (opcional): números e depoimento'),
      campo('Números/fatos reais', inp('prova', 'Ex.: 12 mil assinantes, nota 4,9 no app'), 'A IA só usa números daqui. Nada é inventado.'),
      campo('Depoimento real', inp('depoimento', 'Ex.: "Melhor café que já recebi em casa" — Ana, cliente', 'textarea', { rows: 2 }))),
    h('div.mo-grade',
      campo('Tom', grupoChips('tom', opc.tons, () => { if (!b.paleta.length) pintarCores(); previa.recarregar(); })),
      campo('Duração', grupoChips('duracao', opc.duracoes.map((d) => [d, d + ' s']))),
      campo('Formato', grupoChips('formato', opc.formatos, () => previa.recarregar())),
      campo('Paleta', cores)),
    campo('Site do produto (opcional)', h('div.mo-linha', url, bCap), 'Abre só este endereço e tira prints das telas (e sugere as cores do site).'),
    campo('Logo e imagens (opcional)', arquivosEl, 'Só material seu. Prints do app/site viram a cena "tela" com zoom e cursor.'),
    h('label.mo-check', cq, h('span', 'Usar a Claquetinha como apresentadora')));

  // ---------------------------------------------------------------- roteiro
  const { seletor } = await import('./provedores.js');
  const sel = await seletor('llm');
  const listaCenas = h('div.mo-cenas');
  const contagem = h('small.mo-conta');
  const bRoteiro = h('button.botao.primario', { type: 'button', onclick: () => escrever(false) }, '✎ Escrever o roteiro');
  const MOD = Object.fromEntries(opc.modelos.map((x) => [x.id, x]));

  async function escrever(semIA) {
    if (!b.marca.trim() && !b.oque.trim()) { aviso('Diga a marca e o que é o produto primeiro.', 'erro'); return; }
    if (cenas.length && !semIA && !(await confirmar('Trocar o roteiro atual pelo novo?'))) return;
    await salvar(); await garantir();
    bRoteiro.disabled = true;
    const proc = processo(semIA ? 'Montando o roteiro' : 'Escrevendo o roteiro');
    try {
      const { tarefa } = await api(`/motion/${m.id}/roteiro`, { metodo: 'POST', corpo: semIA ? { semIA: true } : sel.valor() });
      const r = await acompanhar(tarefa, null, null, proc);
      cenas = r.cenas; m.roteiro = r; proc.ok(`${cenas.length} cenas`); pintarCenas(); previa.recarregar();
    } catch (e) { proc.erro(e.message); aviso(e.message, 'erro'); } finally { bRoteiro.disabled = false; }
  }
  function confirmar(pergunta) {
    return new Promise((ok) => {
      const fundo = h('div.modal'); const fechar = (v) => { fundo.remove(); ok(v); };
      fundo.append(h('div.caixa.mo-confirma', h('p', pergunta), h('div.linha-botoes', h('button.botao.primario', { onclick: () => fechar(true) }, 'Sim, trocar'), h('button.botao', { onclick: () => fechar(false) }, 'Cancelar'))));
      document.body.append(fundo);
    });
  }

  const nPal = (s) => String(s || '').split(/\s+/).filter(Boolean).length;
  function pintarCenas() {
    const total = cenas.reduce((s, c) => s + nPal(c.fala), 0);
    const seg = total / 2.9 + cenas.length * 0.75 + 1;
    contagem.textContent = cenas.length ? `${cenas.length} cenas · ${total} palavras · ≈ ${Math.round(seg)} s de ${b.duracao} s` : '';
    contagem.classList.toggle('longo', seg > b.duracao * 1.2);
    if (!cenas.length) { listaCenas.replaceChildren(h('div.vazio', h('b', 'Sem roteiro ainda'), 'A IA propõe as falas cena a cena (gancho, benefícios, prova, chamada). Você edita o que quiser.')); return; }
    const feitas = m?.ultimo?.cenas || [];
    listaCenas.replaceChildren(...cenas.map((c, i) => {
      const mod = MOD[c.modelo] || MOD.gancho;
      const mudar = () => { salvar(true); };
      const selM = h('select', opc.modelos.map((x) => h('option', { value: x.id, selected: x.id === c.modelo }, x.nome)));
      selM.addEventListener('change', () => { c.modelo = selM.value; c.dados = c.dados || {}; pintarCenas(); mudar(); });
      const fala = h('textarea', { rows: 2, value: c.fala });
      const nF = h('small.mo-n', nPal(c.fala) + ' palavras');
      fala.addEventListener('input', () => { c.fala = fala.value; nF.textContent = nPal(c.fala) + ' palavras'; mudar(); pintarConta(); });
      const campos = mod.campos.map(([k, rot, tipo]) => {
        const d = c.dados || (c.dados = {});
        let el;
        if (tipo === 'icone') { el = h('select', [h('option', { value: '' }, 'sem ícone'), ...opc.icones.map((x) => h('option', { value: x, selected: d[k] === x }, x))]); el.addEventListener('change', () => { d[k] = el.value; mudar(); }); }
        else if (tipo === 'imagem') { el = h('select', [h('option', { value: '' }, m?.imagens?.length ? 'interface desenhada' : 'interface desenhada (envie um print acima)'), ...(m?.imagens || []).map((x, j) => h('option', { value: x, selected: d[k] === x }, 'Imagem ' + (j + 1)))]); el.addEventListener('change', () => { d[k] = el.value; mudar(); }); }
        else if (tipo === 'itens') { el = h('textarea', { rows: 3, value: (d.itens || []).map((x) => `${x.icone}: ${x.texto}`).join('\n') }); el.addEventListener('input', () => { d.itens = el.value.split('\n').map((l) => { const mm = /^\s*([a-z]+)\s*:\s*(.+)$/.exec(l); return mm && opc.icones.includes(mm[1]) ? { icone: mm[1], texto: mm[2].trim() } : { icone: '', texto: l.trim() }; }).filter((x) => x.texto); mudar(); }); }
        else if (tipo === 'linhas' || k === 'antes' || k === 'depois') {
          const alvo = k === 'antes' ? (d.antes = d.antes || { titulo: 'Antes', itens: [] }) : (d.depois = d.depois || { titulo: 'Depois', itens: [] });
          el = h('textarea', { rows: 2, value: (alvo.itens || []).join('\n') }); el.addEventListener('input', () => { alvo.itens = el.value.split('\n').map((x) => x.trim()).filter(Boolean); mudar(); });
        } else if (k === 'antesTitulo' || k === 'depoisTitulo') {
          const alvo = k === 'antesTitulo' ? (d.antes = d.antes || { titulo: 'Antes', itens: [] }) : (d.depois = d.depois || { titulo: 'Depois', itens: [] });
          el = h('input', { type: 'text', value: alvo.titulo || '' }); el.addEventListener('input', () => { alvo.titulo = el.value; mudar(); });
        } else if (tipo === 'area') { el = h('textarea', { rows: 2, value: d[k] || '' }); el.addEventListener('input', () => { d[k] = el.value; mudar(); }); }
        else { el = h('input', { type: 'text', value: d[k] ?? '' }); el.addEventListener('input', () => { d[k] = el.value; mudar(); }); }
        return h('label.mo-campo.pequeno', h('span', rot), el);
      });
      const mexer = (j) => { if (j < 0 || j >= cenas.length) return; [cenas[i], cenas[j]] = [cenas[j], cenas[i]]; pintarCenas(); mudar(); };
      const jaFeita = feitas[i];
      const aviso2 = c.modelo === 'numero' && !b.prova ? h('small.mo-alerta', 'Use só um número real (preencha "Provas reais").') : c.modelo === 'depoimento' && !b.depoimento ? h('small.mo-alerta', 'Depoimento precisa ser real (preencha "Depoimento real").') : null;
      return h('article.mo-cena',
        h('div.mo-cena-topo', h('b.mo-num', String(i + 1)), selM, h('span.esp'),
          jaFeita ? h('button.mini', { title: 'Ver na prévia', onclick: () => previa.irPara(i) }, '▶') : null,
          h('button.mini', { title: 'Subir', onclick: () => mexer(i - 1) }, '↑'), h('button.mini', { title: 'Descer', onclick: () => mexer(i + 1) }, '↓'),
          h('button.mini', { title: 'Tirar a cena', onclick: () => { cenas.splice(i, 1); pintarCenas(); mudar(); } }, '×')),
        h('label.mo-campo.pequeno', h('span', 'Fala (narração)'), fala, nF),
        h('div.mo-dados', campos), aviso2,
        m?.ultimo ? h('button.botao.mini.mo-refazer', { type: 'button', onclick: () => gerar(i) }, `↻ Refazer cena ${i + 1}`) : null);
    }), h('button.botao.mo-mais-cena', { type: 'button', onclick: () => { cenas.splice(Math.max(0, cenas.length - 1), 0, { modelo: 'beneficios', fala: '', dados: { titulo: '', itens: [] } }); pintarCenas(); salvar(true); } }, '+ Cena'));
  }
  const pintarConta = () => { const total = cenas.reduce((s, c) => s + nPal(c.fala), 0); const seg = total / 2.9 + cenas.length * 0.75 + 1; contagem.textContent = `${cenas.length} cenas · ${total} palavras · ≈ ${Math.round(seg)} s de ${b.duracao} s`; contagem.classList.toggle('longo', seg > b.duracao * 1.2); };

  const roteiro = h('section.cartao.mo-bloco',
    h('div.mo-passo', h('b', '2'), h('h2', 'Roteiro cena a cena'), h('span.esp'), contagem),
    h('div.mo-ia', sel.el, bRoteiro, h('button.botao', { type: 'button', title: 'Roteiro pronto a partir da descrição, sem gastar IA', onclick: () => escrever(true) }, 'Montar sem IA')),
    listaCenas);

  // ---------------------------------------------------------------- gerar + resultado
  const barra = h('div.mo-barra', h('i'));
  const etapa = h('small.mo-etapa', '');
  const progressoEl = h('div.mo-progresso', { hidden: true }, barra, etapa);
  const bGerar = h('button.botao.primario.mo-gerar', { type: 'button', onclick: () => gerar(null) }, '▶ Gerar propaganda');
  const resultado = h('div.mo-resultado');
  async function gerar(cena) {
    if (ocupado) return;
    if (!cenas.length) { aviso('Escreva o roteiro primeiro.', 'erro'); return; }
    await salvar(true);
    ocupado = true; bGerar.disabled = true; progressoEl.hidden = false;
    const proc = processo(cena == null ? 'Gerando a propaganda' : `Refazendo a cena ${cena + 1}`);
    const espelho = { ...proc, progresso(f, t) { proc.progresso(f, t); if (f != null) barra.firstChild.style.width = (f * 100).toFixed(1) + '%'; if (t) etapa.textContent = t; }, texto(t) { proc.texto(t); etapa.textContent = t; }, uso() {} };
    try {
      const { tarefa } = await api(`/motion/${m.id}/gerar`, { metodo: 'POST', corpo: cena == null ? {} : { cena } });
      const r = await acompanhar(tarefa, (l) => { if (/^⚠/.test(l)) aviso(l.replace(/^⚠\s*/, ''), 'erro', 7000); }, null, espelho);
      proc.ok(`${r.duracao.toFixed(1)} s · ${r.lufs} LUFS`);
      m = await api('/motion/' + m.id);
      pintarResultado(); pintarCenas();
    } catch (e) { proc.erro(e.message); aviso(e.message, 'erro'); } finally { ocupado = false; bGerar.disabled = false; progressoEl.hidden = true; }
  }
  function pintarResultado() {
    const u = m?.ultimo;
    if (!u) { resultado.replaceChildren(); return; }
    const src = `/api/motion/${m.id}/f/propaganda.mp4?v=${u.quando}`;
    const bEd = h('button.botao', { type: 'button', onclick: async () => { bEd.disabled = true; try { const p = await api(`/motion/${m.id}/editor`, { metodo: 'POST', corpo: {} }); location.hash = '#/editor/' + p.id; } catch (e) { aviso(e.message, 'erro'); bEd.disabled = false; } } }, '✂ Abrir no editor');
    resultado.replaceChildren(
      h('video.mo-video', { src: src + '#t=1.2', controls: true, playsInline: true, preload: 'metadata', className: 'mo-video f-' + m.briefing.formato }),
      h('div.mo-info', h('b', `${u.duracao.toFixed(1)} s`), h('span', `${u.lufs ?? '?'} LUFS`), h('span', `${u.cenas.length} cenas`), u.motor ? h('span', u.motor) : null),
      h('div.linha-botoes', h('a.botao.primario', { href: src.replace('?v=', '?baixar=1&v='), download: `propaganda-${(m.briefing.marca || 'motion').replace(/[^\w-]+/g, '-').toLowerCase()}.mp4` }, '⇩ Baixar MP4'), bEd),
      u.conferencia?.length ? h('details.mo-conf', h('summary', 'Quadros conferidos'), h('div.mo-conf-grade', u.conferencia.map((q) => h('figure', h('img', { src: `/api/motion/${m.id}/f/${q.arquivo}?v=${u.quando}`, alt: `Cena ${q.cena}`, loading: 'lazy' }), h('figcaption', `${q.t.toFixed(1)} s · cena ${q.cena}`))))) : null);
  }

  // ---------------------------------------------------------------- prévia ao vivo (o mesmo palco do render, sem som)
  const previa = (() => {
    const quadro = h('iframe.mo-palco', { title: 'Prévia da propaganda', src: '/api/motion/palco/palco.html', tabIndex: -1 });
    const moldura = h('div.mo-moldura', quadro);
    const tempo = h('small.mo-tempo', '');
    const trilha = h('div.mo-trilha');
    let dados = null, t0 = performance.now(), off = 0, pausa = false, rel = null, pronto = false, gen = 0;
    const bPlay = h('button.mini', { title: 'Pausar/tocar', onclick: () => { pausa = !pausa; if (!pausa) t0 = performance.now() - off * 1000; bPlay.textContent = pausa ? '▶' : '❚❚'; } }, '❚❚');
    quadro.addEventListener('load', () => { pronto = true; carregar(); });
    function escala() {
      if (!dados) return;
      const larg = moldura.clientWidth || 300; const k = larg / dados.W;
      moldura.style.height = dados.H * k + 'px';
      Object.assign(quadro.style, { width: dados.W + 'px', height: dados.H + 'px', transform: `scale(${k})` });
    }
    async function carregar() {
      if (!pronto || !m?.roteiro?.cenas?.length) { moldura.classList.add('sem'); return; }
      const g = ++gen;
      try {
        const d = await api(`/motion/${m.id}/dados?mascote=${b.claquetinha ? 1 : 0}`);
        if (g !== gen) return;
        await quadro.contentWindow.montar(d);
        dados = d; moldura.classList.remove('sem'); escala();
        const total = d.cenas.at(-1).ini + d.cenas.at(-1).dur;
        trilha.replaceChildren(...d.cenas.map((c, i) => h('button', { style: { flex: c.dur }, title: `Cena ${i + 1}: ${MOD[c.modelo]?.nome || c.modelo}`, onclick: () => irPara(i) }, String(i + 1))));
        dados.total = total;
      } catch (e) { console.warn(e); }
    }
    function irPara(i) { if (!dados) return; off = dados.cenas[i].ini; t0 = performance.now() - off * 1000; if (pausa) quadro.contentWindow.render(off); }
    function laco() {
      if (!vivo) return;
      if (dados && !pausa) {
        off = ((performance.now() - t0) / 1000) % dados.total;
        try { quadro.contentWindow.render(off); } catch { /* palco recarregando */ }
        tempo.textContent = `${off.toFixed(1)} / ${dados.total.toFixed(1)} s`;
        const k = dados.cenas.findIndex((c) => off >= c.ini && off < c.ini + c.dur);
        [...trilha.children].forEach((b2, i) => b2.classList.toggle('on', i === k));
      }
      requestAnimationFrame(laco);
    }
    requestAnimationFrame(laco);
    const ro = new ResizeObserver(escala); ro.observe(moldura);
    return {
      el: h('div.mo-previa', h('div.mo-previa-cab', h('b', 'Prévia ao vivo'), h('small', 'sem som · tempos estimados'), h('span.esp'), tempo, bPlay), moldura, trilha),
      recarregar() { clearTimeout(rel); rel = setTimeout(carregar, 350); },
      irPara, parar() { ro.disconnect(); },
    };
  })();

  // ---------------------------------------------------------------- montagem da tela
  const outras = lista.filter((x) => x.id !== m?.id);
  const bNova = h('button.botao', { type: 'button', onclick: async () => { const n = await api('/motion', { metodo: 'POST', corpo: { briefing: vazio() } }); location.hash = '#/motion/' + n.id; } }, '+ Nova propaganda');
  const selOutras = outras.length ? h('select.mo-outras', { title: 'Abrir outra propaganda', onchange: (e) => { if (e.target.value) location.hash = '#/motion/' + e.target.value; } }, [h('option', { value: '' }, `Outras (${outras.length})`), ...outras.map((x) => h('option', { value: x.id }, x.nome || 'Sem nome'))]) : null;

  tela.replaceChildren(h('div.pagina.mo',
    h('div.cab-pagina', h('div', h('h1', 'Monte uma ', h('em', 'propaganda')), h('p', 'Descreva o produto. A IA escreve as cenas e o app anima em motion design, com narração, legenda, música e efeitos.')), h('span.esp'), selOutras, bNova),
    h('div.mo-colunas',
      h('div.mo-esq', briefing, roteiro,
        h('section.cartao.mo-bloco', h('div.mo-passo', h('b', '3'), h('h2', 'Gerar o vídeo')),
          h('p.dica', 'Renderiza quadro a quadro (1080 px, 30 fps). Leva cerca de 1 a 3 minutos; cenas sem mudança não são refeitas.'),
          h('div.linha-botoes', bGerar), progressoEl)),
      h('aside.mo-dir', previa.el, resultado))));
  pintarCores(); if (m) pintarArquivos(); else arquivosEl.replaceChildren(h('button.mo-add', { type: 'button', onclick: () => enviar('logo') }, '+ Logo'), h('button.mo-add', { type: 'button', onclick: () => enviar('imagem') }, '+ Imagem / print'));
  pintarCenas(); pintarResultado();
  import('./mascote.js').then(({ mascote }) => { const lugar = tela.querySelector('.mo-passo b'); if (lugar && !tela.querySelector('.mo .claquetinha')) tela.querySelector('.cab-pagina').prepend(mascote({ tamanho: 54, humor: 'feliz' })); }).catch(() => {});

  return () => { vivo = false; previa.parar(); clearTimeout(relSalvar); };
}
