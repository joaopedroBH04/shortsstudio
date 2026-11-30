<p align="center">
  <img src="docs/claquinho.png" width="160" alt="Claquinho, o mascote do ShortsStudio: uma claquete de cinema sorridente">
</p>

<h1 align="center">ShortsStudio</h1>

<p align="center">
  <b>Do tema ao Short pronto, no seu computador.</b><br>
  Roteiro, narração, cenas animadas por IA, legenda palavra por palavra e um editor de vídeo completo, tudo num app local que abre no navegador.
</p>

<p align="center">
  <img src="docs/tutorial-claquinho.gif" width="270" alt="Começo do tutorial: o Claquinho se apresenta">
</p>

## Conheça o Claquinho 🎬

O **Claquinho** é o mascote do ShortsStudio: uma claquete que bate a tampa quando fala, pisca, comemora quando um vídeo fica pronto e fica tristinho quando você vai apagar alguma coisa. Ele aparece pelo app inteiro: na marca, nas esperas, nas listas vazias e no painel de processos.

### Tutorial: o Claquinho ensina a usar o app

▶ **[Assistir o tutorial (1 min)](docs/tutorial-claquinho.mp4)**

Em 59 segundos ele mostra o caminho inteiro: escrever o tema, escolher o tipo e o tempo mínimo, gerar o roteiro e a narração, escolher o estilo das cenas, deixar o agente animar, comentar no tempo do vídeo para corrigir e exportar o MP4.

O próprio tutorial foi feito com o ShortsStudio: roteiro e narração saíram do app, e as cenas são uma animação em [Remotion](https://www.remotion.dev/) no estilo de colagem editorial. O código está em [`docs/tutorial-claquinho/`](docs/tutorial-claquinho/), e o Claquinho fala batendo a claquete no ritmo de cada palavra da voz.

## O que ele faz

| | |
|---|---|
| **Criar** | Tema, link de notícia ou **o seu próprio roteiro** → roteiro → narração → cenas → linha do tempo montada. Nada é gerado sem você pedir, e cada etapa pode ser feita à mão. |
| **Roteiro** | Tipos prontos (história, terror, curiosidade, história real, resumo, infantil), **tempo mínimo** (se sair curto, a IA estica a história), pesquisa de fatos na web para histórias reais, **final em aberto** (Final A e Final B para o público escolher nos comentários) e uma chamada final de interação diferente para cada tipo. |
| **Voz** | Kokoro e Piper (locais), Edge TTS (grátis), Gemini, ElevenLabs e OpenAI. Cada palavra sai com o seu tempo medido pelo Whisper. |
| **Cenas** | Acervo gratuito (Pexels e Pixabay), imagens geradas, **animação por código** com o Claude Code (papercraft, bonecos 2D, mundo 3D, Three.js, Remotion, Blender, HyperFrames…), seus arquivos ou só fundo e legenda. Cada estilo mostra quanto tempo leva e quantos tokens gasta. |
| **Editor** | Várias trilhas, arrastar, aparar, dividir, quadros-chave, transições, filtros, legenda palavra por palavra, painéis que você redimensiona arrastando e **área segura por plataforma** (TikTok, YouTube Shorts e Instagram Reels, com o esqueleto da interface de cada app por cima). |
| **Versões** | Cada entrega e exportação vira uma versão. Assista, **compare duas lado a lado**, volte para qualquer uma e **deixe comentários marcados no tempo** (com rabisco por cima do quadro): o agente corrige só o que você apontou. Projeto apagado vai para a **lixeira** por 30 dias. |
| **Recursos** | Biblioteca de prompts prontos e repertório, thumbnails, skills e efeitos sonoros. |
| **Publicar** | Título, descrição e hashtags sugeridos e publicação pelo Postiz. |

<p align="center">
  <img src="docs/tela-criar.jpg" width="49%" alt="Tela Criar">
  <img src="docs/tela-versoes.jpg" width="49%" alt="Tela Versões">
</p>

## Assinatura primeiro, chave de API só se precisar

O app usa as assinaturas que você já tem, pelo login da conta: **Claude** pelo Claude Code, **ChatGPT** pelo Codex CLI e **Google** pelo Antigravity CLI. Depois vêm os serviços gratuitos sem conta (Pollinations, Edge TTS), e só no fim os que pedem chave de API. As chaves ficam em `data/conexoes.json`, só no seu computador.

## Como abrir

Precisa de **Node 24** e **ffmpeg** no PATH. Não há dependências npm.

```
node server/index.mjs
```

Ou dois cliques em `abrir.cmd` no Windows. Depois abra http://localhost:4830.

Opcional, para recursos extras:
- **Python** com Kokoro, Whisper, Edge TTS e Piper (voz local e tempo de cada palavra). O app mostra o que falta em Conexões e ajuda a instalar.
- **Claude Code** logado, para a animação por código e para editar com IA.
- **Blender**, para os estilos 3D.

## Pastas

- `server/`: servidor HTTP sem dependências (`index.mjs`), projetos, versões, exportação, tarefas de geração (`gerar.mjs`), textos dos pedidos (`estilos.mjs`) e `provedores/` (um arquivo por tipo de serviço).
- `web/`: a tela em JavaScript puro. `criar.js` (criador), `versoes.js`, `editor/` (editor, linha do tempo, compositor, área segura, exportação) e `mascote/` (as camadas do Claquinho).
- `docs/`: imagens do README e o código do tutorial do Claquinho.

Ficam só no seu computador e fora do Git: `projetos/`, `data/` (conexões e chaves), `brands/`, os ambientes Python, as ferramentas instaladas e as bibliotecas de referência que você baixar.

## Como a exportação funciona

A prévia e a exportação usam o mesmo desenhista (`web/editor/compositor.js`). Na exportação, o navegador desenha cada quadro e manda em JPEG para o servidor, que entrega ao ffmpeg e mixa o áudio da linha do tempo. A aba precisa ficar aberta até o fim.

## Referências

- Guia e métodos: https://mastof.github.io/shorts/
- Skill papercraft (MIT): https://github.com/xikhar/papercraft
- Versões com comentários no tempo: ideia do [v2](https://github.com/agentnativeinc/v2) (MIT). Nenhum código foi copiado.
- Fluxo "tema → vídeo com acervo e legenda" inspirado no [MoneyPrinterTurbo](https://github.com/harry0703/MoneyPrinterTurbo) (MIT). Nenhum código foi copiado.

## Sons

A biblioteca em `sons/` vem pronta: efeitos CC0 (Kenney.nl e Freesound CC0), sons gerados pelo próprio app e uma trilha composta por código. A licença e o crédito de cada som ficam em `sons/indice.json`.

Crédito obrigatório: "Classic Horror 1" Kevin MacLeod (incompetech.com), Licensed under Creative Commons: By Attribution 4.0 License, http://creativecommons.org/licenses/by/4.0/

## Cuidados

Vídeos de acervo têm licença própria (Pexels e Pixabay permitem uso sem atribuição, mas confira os termos). Use só personagens, músicas e imagens que você pode publicar.
