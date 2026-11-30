// Ferramentas que o ShortsStudio oferece ao Claude Code pelo MCP (só as definições, sem dependências).
// Usado pelo server/mcp.mjs (tools/list) e pelo servidor, que executa cada chamada (server/mcpFerramentas.mjs).

export const VERSAO_MCP = '1.0.0';

export const INSTRUCOES = [
  'Biblioteca local do ShortsStudio (gerador de Shorts narrados).',
  'Quando a pessoa pedir um curta "no estilo X", chame buscar_estilos com X e depois pegar_prompt_estilo com o id escolhido; siga a instrução e use as skills listadas.',
  'Quando ela citar um prompt mãe (terror, história real, quiz...), chame listar_prompts_mae e pegar_prompt_mae com o tema.',
  'Quando ela citar um curta da biblioteca pelo título ("o estilo do curta tal"), chame buscar_curtas e pegar_curta: o prompt vem com o crédito do autor, mantenha o crédito.',
  'criar_projeto só cria um rascunho vazio no app; o resto é feito na tela Criar ou por você na conversa.',
].join(' ');

const texto = (descricao) => ({ type: 'string', description: descricao });

export const FERRAMENTAS = [
  {
    name: 'buscar_estilos',
    title: 'Buscar estilos de animação e de imagem',
    description: 'Procura os estilos de vídeo do ShortsStudio (animação por código com o Claude Code e estilos de imagem gerada) pelo nome ou pela descrição. Devolve id, nome, resumo e consumo médio (tokens, tempo, custo). Sem texto, lista todos.',
    inputSchema: { type: 'object', properties: { texto: texto('O que procurar, ex.: "papercraft", "3D de blocos", "boneco palito".'), tipo: { type: 'string', enum: ['codigo', 'imagens'], description: 'Só animação por código ou só imagens geradas.' } } },
  },
  {
    name: 'pegar_prompt_estilo',
    title: 'Pegar o prompt de um estilo',
    description: 'Devolve a instrução completa de um estilo (como o app pede ao Claude Code), as skills que ele precisa (com o link e se já estão instaladas) e o consumo médio. Use o id que veio de buscar_estilos.',
    inputSchema: { type: 'object', properties: { id: texto('Id do estilo, ex.: "papercraft" ou "img-anime".'), completo: { type: 'boolean', description: 'true para incluir também o pedido inteiro que o app monta (regras de entrega e de movimento).' } }, required: ['id'] },
  },
  {
    name: 'listar_prompts_mae',
    title: 'Listar prompts mãe de roteiro',
    description: 'Lista os prompts mãe de roteiro (história, terror, fatos, quiz...), os que vêm com o app e os criados pela pessoa.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'pegar_prompt_mae',
    title: 'Montar um prompt mãe com o tema',
    description: 'Devolve o prompt mãe pronto para escrever a narração, já com o tema, a duração e o perfil do canal ativo. Sem tema, devolve o texto com os marcadores.',
    inputSchema: { type: 'object', properties: { id: texto('Id do prompt mãe, ex.: "terror".'), tema: texto('Tema do vídeo.'), segundos: { type: 'number', description: 'Duração desejada em segundos (10 a 300).' } }, required: ['id'] },
  },
  {
    name: 'buscar_curtas',
    title: 'Buscar curtas da biblioteca',
    description: 'Procura na biblioteca de curtas de referência (Clacky) pelo título, estilo ou resumo. Devolve id, título, estilo, autor e o estilo do app mais parecido.',
    inputSchema: { type: 'object', properties: { texto: texto('Título ou estilo, ex.: "Fábula em mundo de blocos 3D".') } },
  },
  {
    name: 'pegar_curta',
    title: 'Pegar o prompt de um curta',
    description: 'Devolve o prompt original de um curta da biblioteca com o crédito do autor, as ferramentas usadas e as skills sugeridas. Mantenha o crédito do autor ao reaproveitar.',
    inputSchema: { type: 'object', properties: { id: texto('Id do curta, vindo de buscar_curtas.') }, required: ['id'] },
  },
  {
    name: 'listar_skills',
    title: 'Listar skills',
    description: 'Lista as skills do Claude Code instaladas neste computador e as skills da comunidade catalogadas no ShortsStudio (com o link de instalação).',
    inputSchema: { type: 'object', properties: { texto: texto('Filtro opcional pelo nome ou descrição.') } },
  },
  {
    name: 'criar_projeto',
    title: 'Criar rascunho de projeto',
    description: 'Cria um projeto vazio no ShortsStudio (só o rascunho, com o nome e o tema anotado). Não gera roteiro, voz nem vídeo. Use só quando a pessoa pedir para criar o projeto no app.',
    inputSchema: { type: 'object', properties: { nome: texto('Nome do projeto.'), tema: texto('Tema do vídeo (fica anotado no projeto).') }, required: ['nome'] },
  },
];
