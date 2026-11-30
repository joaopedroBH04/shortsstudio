// Guia Shorts com IA: resumo do guia do usuário (mastof.github.io/shorts), um capítulo por página do site, na mesma ordem.
// Para atualizar: edite os textos abaixo. Cada capítulo tem uma frase, os tópicos e, quando o app já faz aquilo, os atalhos "No ShortsStudio".
// Fonte das páginas: F:\pure\ShortsAnimados\site\*.html

export const SITE_GUIA = 'https://mastof.github.io/shorts/';

export const CAPITULOS = [
  {
    id: 'comecar', titulo: 'Começar', pagina: '',
    frase: 'Guia gratuito para criar Shorts animados com IA sem saber editar: você escreve o tema e o Claude dirige o vídeo.',
    topicos: [
      'Três decisões, nesta ordem: escolher o método, copiar o prompt mãe do seu tipo de vídeo e aprovar, publicar e medir.',
      'Fácil: tudo no navegador, paga créditos por clipe. O ponto fraco é manter o personagem igual entre cenas.',
      'Médio: o Claude Code faz o vídeo por código (Node.js, Python e FFmpeg). Custa quase zero além da assinatura.',
      'Avançado: visual próprio (3D pintado, ilustrações com cortes rápidos ou kit de mundo 3D), para depois do primeiro vídeo.',
      'O Claude é diretor e roteirista. Ele não gera os pixels sozinho e não ouve o áudio: voz e resultado final quem confere é você.',
      'Fórmula dos canais sem rosto: 9:16, de 2 a 3 min, a primeira frase é a regra do mundo, uma voz só, legenda de 1 a 3 palavras no terço inferior e um plano novo a cada frase.',
      'Antes de publicar: nenhum plano parado por mais de 3 s, o personagem com a mesma cara do início ao fim, a voz acima da música, a virada fora do título e da capa, e o MP4 assistido inteiro no celular.',
      'Cuidados: nada de personagens ou marcas de terceiros, declare conteúdo sintético quando parecer real, varie as histórias (vídeos em massa quase iguais podem perder a monetização) e confira as licenças de voz e música.',
    ],
    noApp: [['#/', 'Criar: tema, tipo e formato 9:16']],
  },
  {
    id: 'facil', titulo: 'Método fácil', pagina: 'metodo-facil.html',
    frase: 'O primeiro Short sem instalar nada: o Claude escreve e divide em cenas, um gerador de vídeo cria os clipes e você monta num editor simples.',
    topicos: [
      'Você precisa de uma conta no Claude, um gerador de vídeo com créditos, uma voz em português e um editor com legenda automática, como o CapCut.',
      '7 passos: conversa nova → prompt mãe → aprovar a narração → aprovar as imagens de referência → gerar as cenas → gerar a voz → montar.',
      'Bíblia visual antes de tudo: uma ficha e uma imagem de referência de cada personagem (de frente, fundo neutro) e dos 2 ou 3 cenários principais.',
      'Gere sempre a imagem parada primeiro e depois o clipe animado a partir dela. Gerar direto do texto quebra a consistência.',
      'Um vídeo de 2:30 dá de 20 a 35 cenas. Repita a mesma frase de estilo palavra por palavra e peça movimento de câmera em todo clipe.',
      'Com o conector MCP do gerador, as cenas saem dentro da conversa. Sem conector, o Claude escreve o prompt de cada cena e você cola.',
      'Infantil sem fala (Seedance): clipes de 4 a 15 s, até 9 imagens de referência, episódio de 40 a 60 s em 5 a 8 clipes, e o prompt proíbe fala com todas as letras.',
      'No primeiro teste gere poucas cenas e confira o gasto de créditos. Vídeo infantil é marcado como feito para crianças e não usa trilhas de desenhos famosos.',
    ],
    noApp: [['#/', 'Criar → Cenas: modo de imagens geradas'], ['#/sons', 'Sons com licença']],
  },
  {
    id: 'medio', titulo: 'Método médio', pagina: 'metodo-medio.html',
    frase: 'O Claude Code escreve um projeto que desenha, narra, legenda e renderiza o MP4 no seu computador. O personagem nunca muda, porque é código.',
    topicos: [
      'Instale uma vez: Claude Code (plano pago), Node.js, Python de 3.10 a 3.12 e FFmpeg. No Windows: winget install Python.Python.3.12, OpenJS.NodeJS.LTS e Gyan.FFmpeg.',
      '6 passos: pasta vazia com o Claude Code → prompt mãe → aprovar a narração, uma frase por linha → o Claude monta voz, tempos, cenas e legenda → revisar 6 quadros → conferir o MP4 inteiro.',
      'Regras do canal num CLAUDE.md: 1080x1920, 30 fps, paleta, fonte, estilo da legenda e ritmo de cortes. Todo episódio parte delas.',
      'Voz local com o Kokoro (pf_dora, pm_alex e pm_santa), tempo de cada palavra com o Whisper e cenas em SVG e React com o Remotion.',
      'Exemplo real: 47 cenas em 2:23, 31 min até os quadros, render em 144 s, o equivalente a US$ 12 a 13 na API.',
      'ElevenLabs grátis: 10 mil créditos por mês, 1 por caractere, cerca de 4 vídeos de 2:23 e sem uso comercial. O Starter (US$ 6) dá 30 mil, uns 13 vídeos. Gere o texto inteiro numa chamada só.',
      'Regra de bolso: 1 min de narração rápida em português gasta perto de 950 caracteres, ou 174 palavras.',
      'Teste de 14 dias: 6 vídeos (3 de cada caminho) com a mesma voz e no mesmo horário, análise 72 h depois do último. Uma variável por rodada.',
    ],
    noApp: [['#/', 'Criar → Cenas: animação por código'], ['#/configuracoes', 'Configurações: ambiente local']],
  },
  {
    id: 'avancado', titulo: 'Método avançado', pagina: 'metodo-avancado.html',
    frase: 'Três rotas para dar ao canal um visual só seu, todas a partir do método médio. Mude uma coisa por vez: imagem, depois voz, depois ritmo.',
    topicos: [
      '3D pintado por código: cenários em three.js com acabamento de pintura, sem nenhum arquivo de imagem. Foi o resumo de jogos.',
      'Ilustrações com cortes rápidos: imagens de IA animadas com câmera e trocadas a cada poucos segundos. Foi o terror do boneco palito.',
      'Kit de mundo 3D (Ricks Clips, licença MIT): bonecos 2D num mundo 3D com voo contínuo de câmera. Pede Python 3.10+, Node 18+, ffmpeg, Blender 4.2+ e uma chave da ElevenLabs ou a sua voz.',
      'Exemplo do kit: 76 s, 25 planos (composição nova a cada 1,08 s), 1.402 créditos de voz e 4 min de render na placa de vídeo.',
      'Teste de movimento do kit: 95% ou mais dos quadros em movimento, até 4,5% parados, troca de composição em até 2,2 s e no máximo 2 cortes secos.',
      'Use o método, não o personagem: elenco, paleta e histórias novos a cada vídeo. A chave fica num .env, nunca no chat.',
      'Produção em série: depois de um vídeo aprovado, o Prompt X transforma o formato numa skill, com as etapas, as paradas para aprovação e os erros já cometidos.',
    ],
    noApp: [['#/', 'Criar → Cenas: estilos "3D com Three.js"'], ['#/biblioteca/skills', 'Biblioteca → Skills']],
  },
  {
    id: 'palito', titulo: 'Boneco palito', pagina: 'boneco-palito.html',
    frase: 'O método do Stickman Video Director (licença MIT): um skill que ensina à IA o ofício do vídeo de boneco palito, com dois motores.',
    topicos: [
      'Motor A, de modelo: um gerador de vídeo filma cada cena. Gasta créditos e só mantém o personagem com imagem de referência.',
      'Motor B, de código: o computador desenha e anima. Pode sair de graça, e você aprova o roteiro e uma amostra de 20 s com áudio.',
      'Cada estilo tem um código para pôr no pedido: A1 a A8 (motor A) e B1 a B8 (motor B), como B1 traço mínimo, B3 TV antiga, B4 suspense de sobrevivência e B7 teatro em pixel.',
      '5 passos: instalar o skill → criar a voz → pedir com motor, tema, formato, duração e código → aprovar o plano → consertar só o trecho que não agradou.',
      'Regras do B4: nenhum plano passa de 3 s, o medo precisa estar na imagem, o monstro é revelado aos poucos e a legenda quebra por grupo de sentido.',
      'Roteiro de regras de sobrevivência: 200 a 240 palavras, frases de até 14, em segunda pessoa, três regras e uma escolha final para os comentários.',
      'Do exemplo da Cuca: o Google Flow fez 30 imagens sem custo, mas recusa nome de pessoa real; a chave grátis do Gemini não gera imagem; a narração gastou 1.168 créditos.',
      'Som: música uns 15 dB abaixo da voz, voz em -16 LUFS, só efeitos CC0 ou CC BY com crédito. Folclore é de todos, a versão da TV tem dono.',
    ],
    noApp: [['#/', 'Criar → Cenas: estilos "Boneco palito (stickman)"']],
  },
  {
    id: 'jogos', titulo: 'Resumo de jogos', pagina: 'resumo-de-jogos.html',
    frase: 'A história de um jogo ou de uma saga contada num fio só, com os fatos conferidos, narrador de fora e cenários 3D pintados por código.',
    topicos: [
      'É a linha de produção do método médio. Muda a matéria-prima (fatos de uma obra que existe) e a imagem (3D com figuras só em silhueta).',
      'Escolha um fio: uma imagem que abre o vídeo e volta no fim. Sem fio, o resumo vira uma lista de jogos.',
      'Confira datas, lugares e a ordem dos fatos. Peça as fontes ao Claude e confira você também: quem conhece o jogo nota o erro na hora.',
      'Roteiro: 360 a 400 palavras, frases de até 20, uma linha em branco entre capítulos, anos por extenso e personagens descritos, não nomeados.',
      'Voz numa tomada só (o exemplo gastou 2.103 créditos da ElevenLabs) e o Whisper para o tempo de cada palavra.',
      'Monte cenários, não cenas: 14 cenários renderam 34 cenas. Tudo que se move sai do número do quadro, sem sorteio, para o render não piscar.',
      'Na tela em pé a câmera vê só uns 12° para cada lado: mantenha o assunto perto do centro. O 3D renderiza com --gl=angle.',
      'Nada tirado do jogo (capturas, trilha, logos, rostos), avise na descrição que é vídeo de fã e não conte o final de um lançamento recente.',
    ],
    noApp: [['#/', 'Criar: tipo "Resumo (jogo, livro, saga)"']],
  },
  {
    id: 'skills', titulo: 'Skills', pagina: 'skills.html',
    frase: 'Uma skill é uma pasta com um SKILL.md (e às vezes scripts) que ensina um formato inteiro ao Claude Code.',
    topicos: [
      'Fica em .claude/skills do projeto ou do seu usuário. Não há botão: o Claude usa a skill quando o pedido combina com ela.',
      'Funciona só no Claude Code, então combina com os métodos médio e avançado. No fácil, use os prompts mãe.',
      'Avalie antes de instalar (Prompt S): o Claude lê o README, o SKILL.md, os scripts e a licença, e só instala com o seu sim.',
      'Depois de instalar, abra uma conversa nova: a lista de skills é lida no começo.',
      'Testadas: animate (7 estilos e 3 paradas: história, visual e storyboard), pixelfx (244 efeitos em pixel art) e motion-prompt (catálogo de 240 movimentos).',
      'Outras abertas: huashu-motion (vídeo de produto), vibe-knowledge-film (educativo), story-studio, video-editor-skills (DaVinci) e mg-styles-15 (só consulta).',
      'Atenção: story-studio e video-editor-skills são de uso não comercial.',
      'Instalação: /plugin marketplace add e /plugin install, npx skills add, ou copiar a pasta para .claude/skills.',
    ],
    noApp: [['#/biblioteca/skills', 'Biblioteca → Skills'], ['#/skills', 'Recursos → Skills']],
  },
  {
    id: 'prompts', titulo: 'Prompts mãe', pagina: 'prompts.html',
    frase: 'O prompt mãe é a primeira mensagem da conversa: diz o tipo de vídeo, as regras e onde o Claude para para você aprovar.',
    topicos: [
      'Cinco tipos: Histórias "Nesse mundo", Terror, Resumo de jogos, Infantil sem fala e Curiosidades. Na dúvida, comece por Histórias.',
      'Troque o que está entre colchetes, deixe só uma opção onde houver barra e responda em cada PARE.',
      'O ritual é sempre ideias → narração → visual → produção → entrega em 1080x1920, 30 fps, com 6 quadros para aprovar antes do render.',
      'Fórmula de 2:30: gancho (0 a 3 s), regra e consequência (até 20 s), problema do narrador (até 50 s), escalada com 3 situações (até 110 s), virada (até 140 s) e fecho curto.',
      'Narração rápida fica entre 150 e 170 palavras por minuto. Para 2:30, peça de 380 a 420 palavras, frases de até 15.',
      'Terror: arquivo de anomalia ou regras ditas para "você", 230 a 320 palavras, sugira em vez de mostrar. Crie uma organização própria em vez de usar a SCP (CC BY-SA).',
      'Curiosidades: 130 a 160 palavras, 5 a 8 fatos com fonte, e todo número na tela precisa estar na lista de fatos.',
      'Prompt R: estuda um vídeo de referência, separa a fórmula da identidade do canal e propõe 3 embalagens novas.',
    ],
    noApp: [['#/configuracoes', 'Configurações → Prompts mãe'], ['#/prompts/prontos', 'Recursos → Prompts prontos']],
  },
  {
    id: 'viralizar', titulo: 'Viralizar e monetizar', pagina: 'viralizar.html',
    frase: 'Fazer o vídeo é metade do trabalho. A outra metade é escolher o que postar e saber ler o resultado.',
    topicos: [
      'Meta do YouTube: 1.000 inscritos e mais 4.000 h em vídeos longos (em 12 meses) ou 10 milhões de views em Shorts (em 90 dias). Horas de Shorts não entram nas 4.000.',
      'Nicho pelo que as pessoas assistem: formato sem rosto, 5 perfis grandes, views dos 10 vídeos mais recentes, o assunto estourando em mais de um perfil e rendendo 100 temas.',
      'Copie o molde, nunca o vídeo: procure vídeos que fazem de 5 a 15 vezes a média do próprio canal. A história, a voz e os personagens são seus.',
      'Vários vídeos parando no mesmo número de views: troque o formato, não o canal.',
      'Shorts trazem inscritos e testam temas. O tema que funcionou vira vídeo longo de 8 a 9 min no mesmo molde, que é o que traz as horas.',
      'Rosto do personagem no primeiro quadro, imagem nova o tempo todo e temas da vida de quem assiste (a cidade, a escola, a família).',
      'Meça as horas em YouTube Studio → Insights → Modo avançado, filtrando por Vídeos. A página de monetização atrasa alguns dias.',
      'Automático não é sem revisão: revise todo vídeo, mesmo que rápido. Um caso que deu certo não é garantia.',
    ],
    noApp: [['#/pesquisa', 'Pesquisa'], ['#/thumbnails', 'Thumbnails'], ['#/publicacao', 'Publicação'], ['#/analytics', 'Analytics']],
  },
];

export const urlCapitulo = (c) => SITE_GUIA + (c.pagina || '');
