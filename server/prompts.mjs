// Biblioteca de prompts (tela Prompts): prontos para copiar e colar no Claude Code ou usar no programa.
// Três origens:
//   guia   — os prompts do guia do usuário (mastof.github.io/shorts/prompts.html), copiados como estão;
//   estilo — um prompt curto por estilo de vídeo do programa (ESTILOS_AGENTE + modos de cenas), para colar
//            no Claude Code aberto numa pasta vazia;
//   meu    — os prompts próprios do usuário, em data/prompts-meus.json (com os favoritos).
//   GET    /api/prompts                 { prompts, favoritos, categorias, visuais }
//   POST   /api/prompts                 cria um prompt próprio
//   PUT    /api/prompts/<id>            edita um prompt próprio
//   DELETE /api/prompts/<id>            apaga um prompt próprio
//   POST   /api/prompts/<id>/favorito   { favorito: true|false }
import fsp from 'node:fs/promises';
import path from 'node:path';
import { PASTA_DADOS, novoId } from './util.mjs';
import { ESTILOS_AGENTE, ESTILOS_IMAGEM } from './estilos.mjs';

const ARQ = path.join(PASTA_DADOS, 'prompts-meus.json');
export const CATEGORIAS = ['História', 'Curiosidade', 'Histórias reais', 'Infantil', 'Humor', 'Terror', 'Outros'];
export const VISUAIS = ['3D', '2D', '2D + 3D', 'Pintado e papel', 'Motion', 'Outros'];

// ---------------------------------------------------------------- guia (extraído da página do guia, texto sem alteração)
const GUIA = [
 {
  "id": "mae-historias",
  "titulo": "Histórias \"Nesse mundo\"",
  "categoria": "História",
  "visual": "2D",
  "descricao": "Prompt mãe: uma regra absurda muda o mundo, o narrador sofre com ela e a virada fecha. Cinco etapas com paradas.",
  "texto": "Você vai dirigir comigo um Short animado de história, no formato \"Nesse mundo, [regra absurda]\". Público de 10 a 25 anos, português do Brasil.\nTema ou assunto que eu quero: [TEMA, ou escreva \"livre\"].\nTrabalhe em etapas e pare em cada PARE, esperando a minha resposta.\n\nETAPA 1, ideias. Crie 10 premissas. Cada regra cabe em uma frase de até 15 palavras, tem uma consequência visual fácil de animar (cor, número, objeto, marca no corpo) e permite uma virada emocional. Para cada uma: a regra, o problema do narrador e a virada, uma linha cada.\nPARE e espere eu escolher.\n\nETAPA 2, narração. Escreva em primeira pessoa, para 2:30: gancho de 1 frase → regra e consequência → problema do narrador → escalada com 3 situações → virada → frase final. De 380 a 420 palavras, frases de até 15 palavras, linguagem falada, toda frase com uma ação ou imagem concreta. Uma frase por linha.\nPARE e espere eu aprovar.\n\nETAPA 3, visual. Proponha o elenco e o estilo: personagens 2D de contorno grosso, com as expressões neutro, feliz, triste, assustado e bravo, e de 3 a 5 cenários.\nPARE e espere eu aprovar.\n\nETAPA 4, produção. Meu método é: [FÁCIL: Claude no app com gerador de vídeo | MÉDIO: Claude Code com Remotion].\n- No método fácil: crie uma imagem de referência de cada personagem e cenário, espere eu aprovar e me diga quantos créditos as cenas vão gastar antes de gerar. Depois gere imagem e clipe de cada cena, sempre com movimento de câmera.\n- No método médio: monte o projeto Remotion nesta pasta. Gere a voz, tire o tempo de cada palavra com o Whisper e faça uma cena por frase, com a duração exata da fala.\nPARE e me mostre 6 quadros de momentos diferentes.\n\nETAPA 5, entrega. Depois de eu aprovar os quadros, finalize em 1080x1920, 30 fps, MP4. Confira o arquivo final (fonte, legenda nos cortes e áudio) e me diga o que você não conseguiu verificar.\n\nRegras fixas: legenda palavra por palavra no terço inferior, longe dos botões do Shorts, com a palavra mais forte de cada frase em destaque. Nenhum plano parado por mais de 3 segundos. Não use personagens, marcas, músicas nem trechos de obras que existem.",
  "origem": "guia",
  "mae": true,
  "secao": "Histórias \"Nesse mundo\""
 },
 {
  "id": "mae-terror",
  "titulo": "Terror: arquivo ou regras",
  "categoria": "Terror",
  "visual": "2D",
  "descricao": "Prompt mãe: relatório de anomalia ou regras de sobrevivência ditas para \"você\". O medo vem do que não aparece.",
  "texto": "Você vai dirigir comigo um Short animado de terror, em português do Brasil.\nSabor: [ARQUIVO: relatório sobre uma anomalia | REGRAS: instruções de sobrevivência ditas para \"você\"].\nTema ou criatura: [TEMA, de preferência do folclore ou inventado por nós].\nTrabalhe em etapas e pare em cada PARE, esperando a minha resposta.\n\nETAPA 1, ideias. Crie 8 conceitos originais. Para cada um: o que é, a regra que não pode ser quebrada, o que acontece com quem quebra e a imagem mais forte do vídeo. Nada de personagens ou entidades de obras que existem.\nPARE e espere eu escolher.\n\nETAPA 2, narração. Para 1:30 a 2:00, de 230 a 320 palavras, uma frase por linha.\n- No sabor ARQUIVO: voz fria de registro, com data, local, procedimentos e um incidente que quebra o tom no fim.\n- No sabor REGRAS: segunda pessoa, três regras numeradas, cada uma mais difícil de cumprir, e um final em que quem assiste precisa escolher.\nO medo vem do que não aparece: sugira, não mostre. Sem sangue e sem violência explícita.\nPARE e espere eu aprovar.\n\nETAPA 3, visual. Proponha paleta escura com uma cor de alerta, figuras simples ou em silhueta, e de onde vem a luz em cada cenário. Liste os sons de ambiente e os silêncios.\nPARE e espere eu aprovar.\n\nETAPA 4, produção. Meu método é: [FÁCIL: Claude no app com gerador de vídeo | MÉDIO: Claude Code com Remotion].\n- No método fácil: crie uma imagem de referência de cada personagem e cenário, espere eu aprovar e me diga quantos créditos as cenas vão gastar antes de gerar. Depois gere imagem e clipe de cada cena, sempre com movimento de câmera.\n- No método médio: monte o projeto Remotion nesta pasta. Gere a voz, tire o tempo de cada palavra com o Whisper e faça uma cena por frase, com a duração exata da fala.\nPARE e me mostre 6 quadros de momentos diferentes.\n\nETAPA 5, entrega. Depois de eu aprovar os quadros, finalize em 1080x1920, 30 fps, MP4. Confira o arquivo final (fonte, legenda nos cortes e áudio) e me diga o que você não conseguiu verificar.\n\nRegras fixas: legenda palavra por palavra no terço inferior, longe dos botões do Shorts, com a palavra mais forte de cada frase em destaque. Nenhum plano parado por mais de 3 segundos. Não use personagens, marcas, músicas nem trechos de obras que existem.",
  "origem": "guia",
  "mae": true,
  "secao": "Terror"
 },
 {
  "id": "mae-jogos",
  "titulo": "Resumo de jogos e sagas",
  "categoria": "História",
  "visual": "2D",
  "descricao": "Prompt mãe: a história de um jogo ou saga em um fio só, com fatos conferidos e silhuetas genéricas.",
  "texto": "Você vai dirigir comigo um Short que resume a história de [JOGO OU SAGA], em português do Brasil, com tom [POÉTICO E DE TERROR | ÉPICO | BEM HUMORADO].\nTrabalhe em etapas e pare em cada PARE, esperando a minha resposta.\n\nETAPA 1, fatos. Pesquise e monte a linha do tempo: ordem dos acontecimentos, datas, lugares e quem fez o quê. Liste as fontes e marque o que você não conseguiu confirmar.\nPARE e espere eu conferir.\n\nETAPA 2, fio. Proponha 3 fios condutores: uma imagem ou ideia que abre o vídeo e volta nas últimas frases.\nPARE e espere eu escolher.\n\nETAPA 3, narração. Para 2:30: gancho de 1 frase → origem → um capítulo por jogo ou fase, na ordem da história → fecho que retoma o gancho. De 360 a 400 palavras, frases de até 20 palavras, uma por linha, uma linha em branco entre capítulos. Anos e números por extenso. Não chame os personagens pelo nome: descreva quem são. Não copie falas nem textos do jogo e não conte o final de um lançamento recente.\nPARE e espere eu aprovar.\n\nETAPA 4, visual. Pessoas e criaturas só em silhueta genérica. Nenhum logotipo, rosto, roupa, tela ou trilha do jogo. Um letreiro com lugar e ano quando a história muda de lugar.\n\nETAPA 5, produção. Meu método é: [FÁCIL: Claude no app com gerador de vídeo | MÉDIO: Claude Code com Remotion].\n- No método fácil: crie uma imagem de referência de cada personagem e cenário, espere eu aprovar e me diga quantos créditos as cenas vão gastar antes de gerar. Depois gere imagem e clipe de cada cena, sempre com movimento de câmera.\n- No método médio: monte o projeto Remotion nesta pasta. Gere a voz, tire o tempo de cada palavra com o Whisper e faça uma cena por frase, com a duração exata da fala.\nPARE e me mostre 6 quadros de momentos diferentes.\n\nETAPA 6, entrega. Depois de eu aprovar os quadros, finalize em 1080x1920, 30 fps, MP4. Confira o arquivo final (fonte, legenda nos cortes e áudio) e me diga o que você não conseguiu verificar.\n\nRegras fixas: legenda palavra por palavra no terço inferior, longe dos botões do Shorts, com a palavra mais forte de cada frase em destaque. Nenhum plano parado por mais de 3 segundos. Não use personagens, marcas, músicas nem trechos de obras que existem.",
  "origem": "guia",
  "mae": true,
  "secao": "Resumo de jogos"
 },
 {
  "id": "mae-infantil",
  "titulo": "Infantil sem fala",
  "categoria": "Infantil",
  "visual": "3D",
  "descricao": "Prompt mãe: comédia física em clipes curtos, sem diálogo, para crianças de 2 a 6 anos. Pede gerador de vídeo.",
  "texto": "Você vai dirigir comigo um episódio infantil animado sem fala, de 45 a 60 segundos, para crianças de 2 a 6 anos.\nDupla de personagens: [DOIS PERSONAGENS ORIGINAIS, por exemplo \"um pintinho curioso e uma tartaruga calma\"].\nTrabalhe em etapas e pare em cada PARE, esperando a minha resposta.\n\nETAPA 1, mundo. Descreva os dois personagens (formas simples, cores fortes, um traço que os diferencia) e um cenário único. Nada parecido com personagens que existem.\nPARE e espere eu aprovar.\n\nETAPA 2, episódio. Escreva em pantomima: um desejo simples, três tentativas que dão errado de jeitos diferentes e um final carinhoso. Sem fala e sem texto na tela. Divida em clipes de 4 a 10 segundos e, para cada um, diga a ação, a expressão e o som.\nPARE e espere eu aprovar.\n\nETAPA 3, sons. Liste a paleta de sons do episódio: passos, quedas, surpresas e uma música leve. Nada assustador e nada de violência, mesmo de brincadeira.\n\nETAPA 4, produção. Crie uma imagem de referência de cada personagem e do cenário e espere eu aprovar. Me diga quantos créditos os clipes vão gastar antes de gerar. Depois escreva o prompt de cada clipe para o gerador de vídeo, repetindo a mesma descrição dos personagens, palavra por palavra.\nPARE e me mostre os primeiros 2 clipes antes de gerar o resto.\n\nETAPA 5, entrega. Junte os clipes na ordem, em 1080x1920, e me diga o que você não conseguiu verificar.\n\nRegras fixas: conteúdo seguro para criança pequena, sem sustos, sem perigo imitável e sem marcas.",
  "origem": "guia",
  "mae": true,
  "secao": "Infantil sem fala"
 },
 {
  "id": "mae-curiosidades",
  "titulo": "Curiosidades e explicativos",
  "categoria": "Curiosidade",
  "visual": "Motion",
  "descricao": "Prompt mãe: uma pergunta, a resposta que surpreende e a prova na tela, com fatos e fontes.",
  "texto": "Você vai dirigir comigo um Short animado de curiosidade, em português do Brasil, de 45 a 60 segundos.\nAssunto: [ASSUNTO, por exemplo \"por que o céu é azul\" ou \"como funciona um elevador\"].\nTrabalhe em etapas e pare em cada PARE, esperando a minha resposta.\n\nETAPA 1, fatos. Pesquise o assunto e liste de 5 a 8 fatos com a fonte de cada um. Marque o que é consenso e o que é disputado. Nunca escreva \"o primeiro\" ou \"o maior\" sem fonte.\nPARE e espere eu conferir.\n\nETAPA 2, ângulo. Proponha 5 perguntas de abertura que alguém leria e pensaria \"eu sempre quis saber\". Para cada uma, a resposta em uma frase.\nPARE e espere eu escolher.\n\nETAPA 3, narração. De 130 a 160 palavras, uma frase por linha: a pergunta → o que todo mundo acha → a resposta de verdade → a prova, mostrada com um exemplo do dia a dia → uma frase final que dá vontade de comentar. Sem enrolação no começo.\nPARE e espere eu aprovar.\n\nETAPA 4, visual. Um desenho simples por ideia: esquema, comparação de tamanho, antes e depois ou passo a passo. Um personagem pequeno pode apontar para o que importa. Todo número que aparecer na tela precisa estar na lista de fatos.\n\nETAPA 5, produção. Meu método é: [FÁCIL: Claude no app com gerador de vídeo | MÉDIO: Claude Code com Remotion].\n- No método fácil: crie uma imagem de referência de cada personagem e cenário, espere eu aprovar e me diga quantos créditos as cenas vão gastar antes de gerar. Depois gere imagem e clipe de cada cena, sempre com movimento de câmera.\n- No método médio: monte o projeto Remotion nesta pasta. Gere a voz, tire o tempo de cada palavra com o Whisper e faça uma cena por frase, com a duração exata da fala.\nPARE e me mostre 6 quadros de momentos diferentes.\n\nETAPA 6, entrega. Depois de eu aprovar os quadros, finalize em 1080x1920, 30 fps, MP4. Confira o arquivo final (fonte, legenda nos cortes e áudio) e me diga o que você não conseguiu verificar.\n\nRegras fixas: legenda palavra por palavra no terço inferior, longe dos botões do Shorts, com a palavra mais forte de cada frase em destaque. Nenhum plano parado por mais de 3 segundos. Não use personagens, marcas, músicas nem trechos de obras que existem.",
  "origem": "guia",
  "mae": true,
  "secao": "Curiosidades e explicativos"
 },
 {
  "id": "guia-p1-premissas",
  "titulo": "Prompt 1: 20 premissas",
  "categoria": "História",
  "visual": "Outros",
  "descricao": "Rende 20 ideias \"Nesse mundo\" com problema do narrador e virada.",
  "texto": "Você é roteirista de YouTube Shorts de histórias animadas em português do Brasil, público de 10 a 25 anos.\nCrie 20 premissas no formato \"Nesse mundo, [regra absurda]\". Cada regra precisa:\n- caber numa frase de até 15 palavras;\n- ter uma consequência visual fácil de animar (cor, número, objeto, marca no corpo);\n- permitir uma virada emocional no final.\nPara cada premissa, dê: a regra, o problema do narrador e a virada em uma linha cada.\nNão use personagens, marcas ou nomes de obras existentes.",
  "origem": "guia",
  "secao": "Prompt 1: premissas"
 },
 {
  "id": "guia-p2-narracao",
  "titulo": "Prompt 2: roteiro de narração",
  "categoria": "História",
  "visual": "Outros",
  "descricao": "A narração completa da premissa escolhida, 380 a 420 palavras, uma frase por linha.",
  "texto": "Escreva a narração completa da premissa [NÚMERO], em primeira pessoa, para um Short de 2:30.\nEstrutura: gancho (1 frase) → regra e consequência → problema do narrador → escalada com 3 situações → virada → frase final.\nRegras: 380 a 420 palavras; frases curtas (máximo 15 palavras); linguagem falada do Brasil; nenhuma frase sem ação ou imagem concreta; a primeira frase é a regra do mundo.\nEntregue só o texto da narração, uma frase por linha.",
  "origem": "guia",
  "secao": "Prompt 2: roteiro de narração"
 },
 {
  "id": "guia-p3b-claude-code",
  "titulo": "Prompt 3B: vídeo no Claude Code",
  "categoria": "História",
  "visual": "2D",
  "descricao": "O prompt que produziu o vídeo de exemplo: Kokoro, Whisper, personagens SVG e Remotion.",
  "texto": "Crie o vídeo completo desta narração neste projeto Remotion, seguindo as regras do CLAUDE.md:\n[COLE A NARRAÇÃO OU APONTE O ARQUIVO]\n\n1. Gere o áudio da narração em português do Brasil com Kokoro (https://thomazrb.github.io/posts/python-tts-kokoro/) e transcreva com Whisper para ter o tempo de cada palavra.\n2. Divida em cenas, uma por frase, com a duração da frase narrada.\n3. Crie os personagens em SVG como componentes React: estilo 2D vetorial plano, contorno grosso, paleta. Cada um com as expressões neutro, feliz, triste, assustado e bravo. Crie também os cenários que a história pede.\n4. Monte cada cena: cenário, personagem com a expressão e a pose da frase, ícones de apoio (ex.: coração partido, números) e movimento de câmera lento (zoom ou pan). Nenhum plano parado por mais de 3 segundos.\n5. Legendas palavra por palavra, sincronizadas com o áudio: brancas com contorno, palavra-chave em amarelo, no terço inferior, longe dos botões do Shorts.\n6. Antes do render final, salve 6 quadros de momentos diferentes e me mostre. Depois de eu aprovar, renderize em 1080x1920, 30 fps, MP4.",
  "origem": "guia",
  "secao": "Prompt 3, versão B: criação do vídeo no Claude Code"
 },
 {
  "id": "guia-p3a-conector",
  "titulo": "Prompt 3A: vídeo com conector",
  "categoria": "História",
  "visual": "Outros",
  "descricao": "Para o Claude no app com um gerador de vídeo ligado: referências, cenas animadas e montagem.",
  "texto": "Usando o conector de geração de vídeo ligado a esta conversa, crie o vídeo completo desta narração:\n[COLE A NARRAÇÃO]\n\n1. Divida a narração em cenas, uma por frase. A duração de cada cena é o tempo da frase narrada.\n2. Antes de gerar as cenas, crie uma imagem de referência de cada personagem (de frente, fundo neutro) e de cada cenário, no estilo: \"[COLE SUA FRASE DE ESTILO]\". Mostre e espere minha aprovação.\n3. Para cada cena: gere a imagem usando as referências aprovadas e depois anime em 9:16, sempre com movimento de câmera (push-in lento, órbita, câmera seguindo o personagem). Nenhum plano parado.\n4. Gere a narração em português do Brasil com uma única voz [DESCREVA A VOZ] e uma música de fundo calma, bem abaixo da voz.\n5. Junte tudo num vídeo vertical 1080x1920 com legendas grandes, palavra por palavra, brancas com contorno preto, palavra-chave em amarelo, no terço inferior.\n\nAntes da etapa 3, me diga quantos créditos vão ser gastos e espere meu ok.\nSe o conector não fizer alguma etapa (voz, música ou montagem), diga qual e me entregue os clipes numerados e o roteiro de cortes para eu montar no editor.\nPersonagens — use estas descrições iguais em todas as cenas:\n[COLE A BÍBLIA DE PERSONAGENS]",
  "origem": "guia",
  "secao": "Prompt 3, versão A: criação do vídeo com conector"
 },
 {
  "id": "guia-p4-publicacao",
  "titulo": "Prompt 4: publicação",
  "categoria": "Outros",
  "visual": "Outros",
  "descricao": "Cinco títulos, uma descrição e hashtags para o Short pronto.",
  "texto": "Para este Short, escreva: 5 opções de título com até 50 caracteres (curiosidade, sem entregar a virada), uma descrição de 1 frase que repete a premissa, e 3 a 5 hashtags.",
  "origem": "guia",
  "secao": "Prompt 4: publicação"
 },
 {
  "id": "guia-t1-anomalias",
  "titulo": "Prompt T1: fichas de anomalias",
  "categoria": "Terror",
  "visual": "Outros",
  "descricao": "Vinte itens de contenção originais, cada um com a regra que alguém vai quebrar.",
  "texto": "Você é roteirista de YouTube Shorts de terror de arquivo em português do Brasil, público acima de 16 anos.\nCrie 20 fichas de anomalias ORIGINAIS no formato de relatório de contenção:\n\"Item [código]: [objeto ou lugar comum] que [regra impossível]\".\nCada ficha precisa:\n- de uma regra em até 15 palavras;\n- de um procedimento de contenção simples, que um funcionário cansado quebraria;\n- de uma consequência visual fácil de animar (sombra, contagem, porta, sinal, foto que muda, luz que apaga);\n- de uma virada final que muda quem é a ameaça.\nPara cada ficha, dê em uma linha cada: o item, a regra de contenção, o erro humano e a virada.\nCrie uma organização própria, com nome e sistema de códigos seus.\nNão use o universo, os códigos, os nomes ou os personagens da SCP Foundation nem de outras obras.\nSem gore explícito e sem crianças em perigo.",
  "origem": "guia",
  "secao": "Prompt T1: fichas de anomalias"
 },
 {
  "id": "guia-t2-registro",
  "titulo": "Prompt T2: registro de áudio",
  "categoria": "Terror",
  "visual": "Outros",
  "descricao": "Narração fria em primeira pessoa, como o registro de um funcionário novo.",
  "texto": "Escreva a narração do item [NÚMERO] como o registro de áudio de um funcionário novo, em primeira pessoa, para um Short de 2:00.\nEstrutura: gancho (a regra de contenção, 1 frase) → o que o item faz → o turno do narrador → 3 sinais de que a regra está sendo quebrada, cada um pior que o anterior → virada → última frase fria ou cortada no meio.\nRegras: 300 a 340 palavras; frases curtas (máximo 15 palavras); tom burocrático e calmo, como quem preenche um formulário; o horror vem do detalhe concreto, nunca de adjetivo; nenhuma frase sem ação ou imagem; horários e números exatos; sem gore.\nA primeira frase é a regra de contenção.\nEntregue só o texto da narração, uma frase por linha.",
  "origem": "guia",
  "secao": "Prompt T2: narração em registro de áudio"
 },
 {
  "id": "guia-t3-terror-claude-code",
  "titulo": "Prompt T3: terror no Claude Code",
  "categoria": "Terror",
  "visual": "2D",
  "descricao": "A versão B com direção de arte de arquivo: paleta dessaturada, vermelho de alerta e falhas de imagem.",
  "texto": "Crie o vídeo completo desta narração neste projeto Remotion, seguindo as regras do CLAUDE.md:\n[COLE A NARRAÇÃO]\n\n1. Gere o áudio em português do Brasil com Kokoro, voz grave e velocidade 0.92, e transcreva com Whisper para ter o tempo de cada palavra.\n2. Divida em cenas, uma por frase, com a duração da frase narrada.\n3. Direção de arte: 2D vetorial plano, contorno grosso, paleta dessaturada (preto, cinza esverdeado, branco sujo) com um único vermelho de alerta. Granulação leve e vinheta em todas as cenas.\n4. Crie os personagens em SVG como componentes React, sempre de uniforme e crachá, com as expressões neutro, tenso, assustado e vazio. O item anômalo nunca aparece inteiro: só sombra, recorte, reflexo ou parte.\n5. Elementos de arquivo: cabeçalho de relatório com o código do item, carimbo, tarjas pretas escrito [DADOS APAGADOS], visão de câmera de segurança com horário no canto, contador de dias sem incidente.\n6. Monte cada cena com movimento de câmera lento e contínuo (push-in muito lento, leve tremor). A cada sinal da escalada, um corte seco com falha de imagem de 3 quadros.\n7. Legendas palavra por palavra: brancas com contorno, palavra-chave em vermelho, no terço inferior, longe dos botões do Shorts.\n8. Som: zumbido grave contínuo bem abaixo da voz [ARQUIVO], silêncio total de meio segundo antes da virada.\n9. Antes do render final, salve 6 quadros de momentos diferentes e me mostre. Depois de eu aprovar, renderize em 1080x1920, 30 fps, MP4.",
  "origem": "guia",
  "secao": "Prompt T3: criação do vídeo de terror no Claude Code"
 },
 {
  "id": "guia-r-referencia",
  "titulo": "Prompt R: estudar uma referência",
  "categoria": "Outros",
  "visual": "Outros",
  "descricao": "Analisa um vídeo com agentes em paralelo e propõe três embalagens novas para a mesma fórmula.",
  "texto": "Analise este vídeo de referência e me ajude a criar um formato próprio inspirado nele:\n[COLE O LINK OU APONTE O ARQUIVO BAIXADO]\n\n1. Assista ao vídeo inteiro e leia a transcrição. Use agentes em paralelo, um para cada frente: roteiro, visual, som e título.\n2. Roteiro: o gancho dos 3 primeiros segundos, a estrutura bloco a bloco com os tempos, o tamanho das frases, as palavras por minuto e como o vídeo termina.\n3. Visual: tipo de imagem (parada ou animada, 2D ou 3D), paleta, textura, personagem, movimento de câmera, legendas e quanto tempo dura cada plano.\n4. Som: tipo de voz, ritmo, música, efeitos e silêncios.\n5. Título e capa: o padrão de construção dos títulos em pelo menos 10 vídeos do canal, o que cada título promete e o que esconde.\n6. Separe o que é fórmula, que posso reaproveitar, do que é identidade do canal, que não posso copiar: personagens, frases, roteiros, artes e trilhas.\n7. Proponha 3 embalagens novas para a mesma fórmula, cada uma com outro nicho, outra textura, outro personagem e outro estilo de animação. Exemplos de troca: de psicologia para terror, de filosofia para histórias do esporte, de imagem parada para animação leve.\n8. Para a embalagem que eu escolher, escreva as regras do canal em um CLAUDE.md e 10 títulos no padrão encontrado.\n\nNão reproduza trechos do roteiro original e não recrie personagens nem artes do canal.",
  "origem": "guia",
  "secao": "Prompt R: estudar uma referência e criar um formato próprio"
 }
];

// ---------------------------------------------------------------- repertório
// Prompts que achamos por aí, reescritos como prompt único que serve para qualquer situação (a técnica, nunca a história alheia).
const REPERTORIO = [
 {
  "id": "rep-livro-popup",
  "titulo": "Livro pop-up de papel (qualquer história)",
  "categoria": "Infantil",
  "visual": "Pintado e papel",
  "descricao": "Página com as peças dobradas que se levantam de uma vez; a história anda em clipes de 10 s emendados pelo último quadro. Serve para qualquer história: é só preencher. Ideia vista em @Ayu_AI_0912 (X).",
  "texto": "Crie um Short no estilo LIVRO POP-UP DE PAPEL: a história acontece em cima de um livro ilustrado aberto, e tudo nela é feito de papel recortado que se levanta da página.\n\nPREENCHA (o resto do prompt se adapta sozinho):\n- História: [SUA HISTÓRIA EM 1 A 3 FRASES — começo, o que acontece, como termina]\n- Personagem principal: [QUEM É + 3 detalhes fixos: cor da roupa, cabelo, um objeto que sempre carrega]\n- Lugar: [ONDE ACONTECE — floresta, cidade, fundo do mar, espaço, cozinha…]\n- Clima: [aconchegante | aventura | mistério | engraçado | emocionante]\n- Duração: [30 s = 3 clipes de 10 s | 20 s = 2 clipes | 40 s = 4 clipes]\n- Formato: [9:16 vertical | 16:9 | 1:1]\n\nESTILO FIXO (vale para todas as imagens e clipes):\nLivro de capa dura aberto sobre uma mesa de madeira, visto de cima num ângulo de três quartos, luz quente e macia vindo de uma janela lateral, leve desfoque nas bordas (efeito de miniatura). Tudo é papel: cartolina recortada com bordas visíveis, dobras e abas de encaixe, sombras suaves entre as camadas, textura de papel impresso com cores chapadas e um pouco de grão. Os personagens são figuras de papel planas, com articulações de colchete, que deslizam por trilhos e abas. Nada de 3D liso, plástico ou foto realista.\n\nPASSO 1 — IMAGEM INICIAL (gerador de imagem):\nO livro aberto na página da história, com TODAS as peças de papel ainda dobradas e achatadas contra a página: [LUGAR] e [PERSONAGEM] aparecem deitados, como um desenho dobrado, só dá para ver as abas e os vincos. Mesmo estilo fixo, formato [FORMATO].\n\nPASSO 2 — CLIPE 1, A ABERTURA (gerador de vídeo, a partir da imagem inicial):\nDe uma vez só, com um \"pá-pá-pá\" rápido, as peças se levantam da página em sequência: primeiro o fundo, depois o cenário do meio, por último o personagem, cada uma batendo no lugar com um pequeno quique. A câmera se aproxima devagar. O personagem começa a primeira ação da história: [AÇÃO DO COMEÇO].\n\nPASSO 3 — CLIPES DO MEIO (cada um começa EXATAMENTE no último quadro do anterior):\nUse o último quadro do clipe anterior como imagem inicial. [O QUE ACONTECE NO MEIO]. Quando o lugar muda, a página vira e o cenário novo se levanta dobrando para cima; o que sai de cena se dobra e se deita de volta no papel. O personagem anda em ritmo vivo por um caminho de papel; a câmera acompanha de lado, como num trilho.\n\nPASSO 4 — ÚLTIMO CLIPE, O FINAL:\nComeça no último quadro do clipe anterior. [COMO TERMINA]. Fecho com um gesto de livro: as peças se dobram de volta e o livro fecha devagar, OU a câmera sobe e mostra a página inteira montada, parada como uma ilustração.\n\nREGRAS PARA FICAR UM VÍDEO SÓ:\n- O personagem tem SEMPRE os mesmos 3 detalhes fixos; repita a descrição dele em todos os pedidos.\n- Mesma luz, mesma mesa, mesmo livro e mesmo ângulo base em todos os clipes.\n- Cada clipe tem uma ação clara e movimento contínuo; nada de cortes secos dentro do clipe.\n- Ritmo dinâmico: peças sempre se mexendo um pouco (abas balançando, papel tremendo de leve), mesmo quando o personagem para.\n- Sem texto escrito nas imagens. Sem personagens, marcas ou ilustrações de terceiros: tudo criado para esta história.\n- Som (se o gerador fizer áudio): papel dobrando, abas batendo, passos leves de papel e uma música de caixinha de música; sem fala.\n\nENTREGA: a imagem inicial, os prompts de cada clipe prontos para colar (um por clipe, já com o personagem descrito) e a ordem para emendar. Se for montar no ShortsStudio: emende os clipes na ordem e coloque a narração por cima, com a legenda.",
  "origem": "repertorio",
  "secao": "Repertório · geradores de vídeo (Muse, Kling, Veo, Sora, Flow)",
  "skills": [
   "papercraft"
  ]
 }
];

// ---------------------------------------------------------------- estilos do programa
// Como fazer cada estilo fora do programa, em poucas linhas (a instrução interna do programa supõe voz e tempos prontos).
const TRES = 'Projeto three.js nesta pasta (npm.cmd install three) com relógio determinístico (o tempo vem de window.__t, não do relógio real); renderize quadro a quadro com o Playwright headless e junte com o ffmpeg.';
const ESTILO = {
  papercraft: ['Infantil', 'Pintado e papel', 'Use a skill "papercraft" (caminho de filme: three.js, template popup-3d, capture.py). Mundo de papel pop-up com lente macro; siga a skill inteira: ficha de papel, cartão de teste e peças próprias do tema.'],
  bonecos2d: ['História', '2D', 'Projeto Remotion novo. Personagens SVG 2D planos de contorno grosso com cinco expressões (neutro, feliz, triste, assustado, bravo), 3 a 5 cenários, câmera sempre em movimento.'],
  mundo3d: ['Humor', '2D + 3D', 'Bonecos 2D em cartões de contorno preto dentro de um mundo 3D pintado (three.js), câmera deslizando entre os planos. Elenco próprio, sem imitar personagens de canal nenhum.'],
  canvas: ['Curiosidade', 'Pintado e papel', 'Use a skill "animate" e escolha o estilo que melhor serve ao tema (papel cortado, nanquim, riso, caderno, pixel, isométrico). Animação em canvas num arquivo só.'],
  tracado: ['Histórias reais', '2D', 'Use a skill "line-art-animation": linhas finas de nanquim sobre papel, pessoas e bichos que andam e reagem, vento e dia/noite. No Windows, aponte a variável CHROME para o Chrome ou Edge na captura.'],
  cartoon3d: ['Histórias reais', '2D + 3D', 'Use a skill "cartoon-3d-short": personagens de cartão com contorno de nanquim num mundo 3D pintado, three.js dentro do Remotion. Em português e em 1080x1920.'],
  remotion: ['Curiosidade', 'Motion', 'Use as skills do Remotion ("remotion-best-practices", "remotion-create", "remotion-render"): tipografia, formas e gráficos animados, uma <Sequence> por frase.'],
  explicativo: ['Curiosidade', 'Motion', 'Use a skill "html-explainer-video" com shape 9:16 e só o caminho local (sem serviços pagos): cenas em HTML desenhadas a partir de um relógio só, renderizadas quadro a quadro.'],
  matematica: ['Curiosidade', 'Motion', 'Use a skill "manimgx": gráficos, fórmulas, geometria e 3D no espírito dos vídeos de matemática; cada frase vira um self.play com o tempo da fala.'],
  palitoLinha: ['Outros', '2D', 'Use a skill "directing-stickman-videos", motor de código (B), estilo B1: traço feito à mão em fundo quase branco, metáforas visuais simples.'],
  palitoRetro: ['Terror', '2D', 'Use a skill "directing-stickman-videos", motor de código (B), estilo B3: tela escura, figuras que brilham e linhas de varredura de TV antiga.'],
  palitoPixel: ['Humor', '2D', 'Use a skill "directing-stickman-videos", motor de código (B), estilo B7: pixel art encenada como um palco, personagens pequenos e cenário em blocos.'],
  anidoodle: ['História', 'Pintado e papel', 'Use a skill "anidoodle" e escolha um dos 32 estilos (giz, aquarela, recorte, tinta, isométrico...). Diga qual escolheu e por quê.'],
  zach3d: ['Curiosidade', '3D', 'Use a skill "zach-d-films": pessoas e objetos de cartoon em 3D, impactos em câmera lenta e cortes rápidos, tudo em three.js. Bom para "o que aconteceria se".'],
  palitoCartoon: ['Humor', '2D', 'Use a skill "stick-figure": mundo de cartoon colorido com contorno grosso, bonecos de cabeça branca, câmera sempre andando e transições em chicote.'],
  tresRealista: ['Histórias reais', '3D', `${TRES} Visual de cinema: luz física, materiais PBR, sombras suaves, névoa e profundidade de campo.`],
  tresLowpoly: ['Curiosidade', '3D', `${TRES} Mundo low-poly de polígonos facetados, cores chapadas e luz suave.`],
  tresPixel: ['Humor', '3D', `${TRES} Câmera isométrica e personagens em sprite 2D pixelado, como os MMORPGs 2.5D clássicos.`],
  tresPalito: ['Humor', '3D', `${TRES} Bonecos palito em 3D, cabeça redonda e membros em tubos, num mundo simples.`],
  tresVoxel: ['Infantil', '3D', `${TRES} Mundo e personagens de cubos (voxel), construção bloco a bloco e luz de fim de tarde.`],
  tresToon: ['Infantil', '3D', `${TRES} Sombreado de desenho animado (cel shading) com contorno preto e cores fortes.`],
};
const IMAGEM = { cartoon: ['Histórias reais', '2D'], pintura: ['História', 'Pintado e papel'], anime: ['História', '2D'], hq: ['Humor', '2D'], palito: ['Terror', '2D'], '3d': ['Infantil', '3D'], foto: ['Histórias reais', 'Outros'] };

const REGRAS = 'Regras: 1080x1920 (9:16), 30 fps. Gere a narração com uma voz local (Kokoro, se houver) e tire o tempo de cada palavra com o Whisper; cada cena dura o tempo da sua frase. Nenhum plano parado por mais de 3 s. Legenda palavra por palavra no terço inferior, longe dos botões do Shorts, com a palavra forte em destaque. Sem personagens, marcas ou músicas de terceiros.';
function montarTexto(nome, como) {
  return [
    `Cole no Claude Code aberto numa pasta vazia. Faça um Short narrado no estilo "${nome}".`,
    'Objetivo: vídeo vertical de [30 A 60] segundos, em português do Brasil, para YouTube Shorts.',
    'Roteiro (uma frase por linha; cada frase vira uma cena):',
    '[COLE O ROTEIRO AQUI]',
    `Estilo: ${como}`,
    REGRAS,
    'PARE 1: mostre o plano de cenas (uma linha por frase) e espere o meu ok.',
    'PARE 2: mostre 4 quadros de momentos diferentes antes do render final.',
    'Entrega: MP4 (H.264 + AAC) nesta pasta. Diga o que você não conseguiu conferir.',
  ].join('\n');
}
const skillsDe = (e) => {
  const s = new Set();
  for (const r of e.requisitos || []) if (r.startsWith('skill:')) s.add(r.slice(6).split('|')[0]);
  for (const m of String(e.instrucao || '').matchAll(/"([a-z0-9][a-z0-9-]+)"/g)) { const raiz = m[1].split('-')[0]; if ([...s].some((x) => x.split('-')[0] === raiz)) s.add(m[1]); }
  return [...s];
};

function promptsDeEstilo() {
  const l = [];
  for (const e of ESTILOS_AGENTE) {
    const [categoria, visual, como] = ESTILO[e.id] || ['Outros', /3D/i.test(`${e.grupo} ${e.nome}`) ? '3D' : 'Outros',
      `${e.resumo} ${String(e.instrucao || '').replace(/tempos\.json( desta pasta)?/g, 'os tempos de cada frase').replace(/narracao\.wav( desta pasta)?/g, 'a narração').slice(0, 420)}`];
    l.push({ id: `estilo-${e.id}`, titulo: e.nome, categoria, visual, descricao: e.resumo, texto: montarTexto(e.nome, como), origem: 'estilo', estilo: e.id, modo: 'codigo', grupo: e.grupo || 'Estilos da casa', skills: skillsDe(e) });
  }
  l.push({ id: 'modo-acervo', titulo: 'Vídeos de acervo', categoria: 'Curiosidade', visual: 'Outros', descricao: 'Um clipe gratuito do Pexels ou Pixabay por frase, cortado no tempo da fala. Rápido e sem custo.', origem: 'estilo', modo: 'acervo', grupo: 'Modos de cenas',
    texto: montarTexto('vídeos de acervo', 'Para cada frase, escreva 2 termos de busca em inglês e baixe um clipe vertical ou recortável do Pexels ou do Pixabay (licença livre; use a chave da API que estiver em PEXELS_API_KEY ou PIXABAY_API_KEY). Corte no tempo da frase, recorte para 9:16 e dê um zoom lento. Liste o link e a licença de cada clipe.') });
  for (const e of ESTILOS_IMAGEM) {
    const [categoria, visual] = IMAGEM[e.id] || ['Outros', 'Outros'];
    l.push({ id: `modo-imagens-${e.id}`, titulo: `Imagens geradas: ${e.nome}`, categoria, visual, descricao: `Uma imagem gerada por frase no estilo ${e.nome.toLowerCase()}, com a câmera passeando sobre cada uma.`, origem: 'estilo', modo: 'imagens', estiloImagem: e.id, grupo: 'Modos de cenas',
      texto: montarTexto(`imagens geradas: ${e.nome}`, `Gere uma imagem 9:16 por frase com o gerador de imagem que você tiver, sempre com este começo de prompt: "${e.prefixo}". Descreva o personagem principal uma vez e repita a mesma descrição, palavra por palavra, em todas as cenas. Câmera passeando sobre cada imagem (zoom ou pan lento).`) });
  }
  l.push({ id: 'modo-meus', titulo: 'Meus arquivos', categoria: 'Outros', visual: 'Outros', descricao: 'Usa as suas imagens e vídeos, na ordem, um por frase.', origem: 'estilo', modo: 'meus', grupo: 'Modos de cenas',
    texto: montarTexto('meus arquivos', 'Use as imagens e vídeos da pasta ./midia, em ordem alfabética, um por frase. Recorte para 9:16 sem esticar; em imagem parada, zoom ou pan lento. Se faltar arquivo, repita o último com outro enquadramento e me avise.') });
  l.push({ id: 'modo-fundo', titulo: 'Só fundo e legenda', categoria: 'Outros', visual: 'Motion', descricao: 'Sem cenas: fundo em degradê animado com a legenda grande. Serve de rascunho para testar o ritmo.', origem: 'estilo', modo: 'fundo', grupo: 'Modos de cenas',
    texto: montarTexto('só fundo e legenda', 'Sem cenas: um fundo em degradê que muda devagar de cor a cada frase e a legenda grande no meio da tela, palavra por palavra. É um rascunho para conferir o ritmo da narração.') });
  return l;
}

// ---------------------------------------------------------------- prompts próprios
async function ler() { try { const d = JSON.parse(await fsp.readFile(ARQ, 'utf8')); return { meus: [], favoritos: [], ...d }; } catch { return { meus: [], favoritos: [] }; } }
async function gravar(d) { await fsp.mkdir(PASTA_DADOS, { recursive: true }); const tmp = ARQ + '.tmp'; await fsp.writeFile(tmp, JSON.stringify(d, null, 1)); await fsp.rename(tmp, ARQ); }

function limpar(b) {
  const p = {
    titulo: String(b.titulo || '').trim().slice(0, 90),
    categoria: CATEGORIAS.includes(b.categoria) ? b.categoria : 'Outros',
    visual: VISUAIS.includes(b.visual) ? b.visual : 'Outros',
    descricao: String(b.descricao || '').trim().slice(0, 300),
    texto: String(b.texto || '').replace(/\r\n/g, '\n').trim().slice(0, 20000),
  };
  if (!p.titulo) throw new Error('Dê um título ao prompt.');
  if (!p.texto) throw new Error('O prompt está vazio.');
  return p;
}

export async function listar() {
  const d = await ler();
  const meus = d.meus.map((p) => ({ ...p, origem: 'meu' }));
  return { prompts: [...REPERTORIO, ...GUIA, ...promptsDeEstilo(), ...meus], favoritos: d.favoritos, categorias: CATEGORIAS, visuais: VISUAIS };
}

export async function criar(b) {
  const d = await ler();
  const p = { id: 'meu-' + novoId(8), ...limpar(b), criado: Date.now(), alterado: Date.now() };
  d.meus.push(p); await gravar(d);
  return { ...p, origem: 'meu' };
}

export async function editar(id, b) {
  const d = await ler();
  const i = d.meus.findIndex((p) => p.id === id);
  if (i < 0) throw new Error(id.startsWith('meu-') ? 'Prompt não encontrado' : 'Só os seus prompts podem ser editados. Use "Duplicar" para fazer uma versão sua.');
  d.meus[i] = { ...d.meus[i], ...limpar(b), alterado: Date.now() };
  await gravar(d);
  return { ...d.meus[i], origem: 'meu' };
}

export async function apagar(id) {
  const d = await ler();
  if (!d.meus.some((p) => p.id === id)) throw new Error('Só os seus prompts podem ser apagados.');
  d.meus = d.meus.filter((p) => p.id !== id);
  d.favoritos = d.favoritos.filter((x) => x !== id);
  await gravar(d);
  return { ok: true };
}

export async function favoritar(id, sim) {
  const d = await ler();
  const existe = GUIA.some((p) => p.id === id) || promptsDeEstilo().some((p) => p.id === id) || d.meus.some((p) => p.id === id);
  if (!existe) throw new Error('Prompt não encontrado');
  d.favoritos = d.favoritos.filter((x) => x !== id);
  if (sim) d.favoritos.unshift(id);
  await gravar(d);
  return { favoritos: d.favoritos };
}

async function corpoJson(req) {
  const partes = []; let total = 0;
  for await (const b of req) { total += b.length; if (total > 1024 * 1024) throw new Error('Pedido grande demais'); partes.push(b); }
  const t = Buffer.concat(partes).toString('utf8');
  if (!t) return {};
  try { return JSON.parse(t); } catch { throw new Error('JSON inválido no pedido'); }
}

export async function api(p, M, q, req) {
  if (p.length === 1 && M === 'GET') return listar();
  if (p.length === 1 && M === 'POST') return criar(await corpoJson(req));
  if (p.length === 2 && M === 'PUT') return editar(p[1], await corpoJson(req));
  if (p.length === 2 && M === 'DELETE') return apagar(p[1]);
  if (p.length === 3 && p[2] === 'favorito' && M === 'POST') { const b = await corpoJson(req); return favoritar(p[1], b.favorito !== false); }
  return undefined;
}
