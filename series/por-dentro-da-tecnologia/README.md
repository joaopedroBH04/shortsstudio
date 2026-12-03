# Por Dentro da Tecnologia

Uma série de Shorts sobre objetos do dia a dia "abertos" em 3D cartoon com modo raio-x: o objeto fica translúcido, ganha um contorno ciano neon e mostra como funciona por dentro. Cada episódio tem de 30 a 40 s, e a ideia é postar um por dia.

Esta pasta guarda o que define a série e não pode se perder quando o ambiente é recriado. A pasta `projetos/` do ShortsStudio fica fora do git.

| Caminho | O que é |
|---|---|
| `perfil-do-canal.json` | Perfil do canal no app (tom, público, restrições, CTA, frase de estilo). Para recriá-lo, use **Canais → Novo** e cole os campos. |
| `kit/` | Base visual da série em three.js: toon de 3 tons, contorno, vidro raio-x, fundo azul-petróleo, bloom, mascote chip, câmera e flash. Inclui também `render.js`, que renderiza quadro a quadro com o Playwright. |
| `episodios/NN-*/` | Por episódio: `roteiro.txt`, `tempos.json`, o `PEDIDO.md` dado ao agente, o `relatorio.md` dele, as fontes e o código das cenas. O ep. 3 já tem só as cenas (`cenas.js`); os eps. 1 e 2 têm o `main.js` inteiro. |
| `avatar/`, `avatar.png` | Foto de perfil: um chip meio dourado, meio raio-x. Para renderizar de novo: `node avatar/render.cjs`, com o three.js em `avatar/node_modules`. |

## Como produzir um episódio

1. **Roteiro.** Cria-se um projeto novo com o canal "Por Dentro da Tecnologia" ativo. O roteiro deve ter no máximo 95 palavras, frases curtas e um gancho de 2 s. A última frase é o CTA do perfil. É bom ter uma "virada" (um número ou fato que surpreende) por volta de 60% do vídeo.
2. **Voz.** Edge `pt-BR-AntonioNeural` a 1,15× de velocidade. A sincronia por palavra vem do faster-whisper.
3. **Cenas.** Animação por código no estilo **tresToon**, modelo Opus, esforço alto. No pedido ao agente, inclui-se:
   - a orientação de reaproveitar o `kit/`: rodar `kit/montar.sh` numa pasta nova e escrever só `cenas.js`, sem reinventar a identidade;
   - a zona segura: o assunto fica entre y=170 e y=1130 px; abaixo disso só ficam a legenda e a interface do app;
   - o mascote chip reagindo nos momentos fortes;
   - um flash de 2 quadros em cada corte;
   - um loop: o último quadro igual ao primeiro.

   Os `PEDIDO.md` dos episódios servem de modelo. Rode **um agente por vez**: dois em paralelo estouram o limite de 5 h da assinatura.
4. **Montagem, acabamento e exportação.** Com o app aberto (`npm start`):

   ```bash
   node bin/episodio.mjs tudo <projeto> <mídia das cenas> "<TÍTULO L1|L2>" <nº da frase da virada> saida.mp4
   ```

   O comando faz o seguinte:
   - monta a linha do tempo com a legenda karaokê na altura segura;
   - compõe a trilha eletrônica na batida dos cortes, com volume em 0,13;
   - põe os efeitos: boom na abertura, whoosh em cada corte, riser e brilho na virada, swoosh no CTA;
   - põe o título laranja no topo até ~4 s;
   - exporta em alta qualidade.

   Com `CAPA_SEG=<segundo> EP=<nº>` antes do comando, ele também gera a capa (`saida-capa.png`). Os subcomandos `montar`, `acabamento`, `legenda`, `exportar` e `capa` rodam cada etapa separada.

   Não use o glitch na virada. O ruído dele, somado ao prato da trilha e ao fim do riser numa pausa da fala, soava como um estouro ou uma falha (ep. 2, 15 s).
5. **Capa.**

   ```bash
   node bin/episodio.mjs capa <projeto> "<TÍTULO L1|L2>" <segundo> <nº> capa.png
   ```

   A capa é feita assim:
   - **Quadro:** um quadro do vídeo das cenas, sem legenda, levemente afastado e com o próprio quadro desfocado de fundo.
   - **Título:** o mesmo título do gancho. A linha 1 sai em branco; a linha 2 sai na tarja laranja.
   - **Selo:** ciano neon, com o número e o nome da série.

   Tudo fica entre y=300 e y=1620, dentro do recorte 3:4 que a grade do perfil do TikTok mostra. Escolha um quadro de raio-x ou de revelação, com o assunto no centro.
   **Primeiro segundo.** No ep. 1, metade das pessoas saiu antes de 1,5 s, porque a animação ficava parada até ~1,6 s. Por isso, o pedido ao agente agora exige ação desde o quadro 0. Se um vídeo já renderizado começar parado, rode `node bin/episodio.mjs abertura <projeto> <segundo em que a ação começa>` antes de exportar. O comando faz o seguinte:
   - passa o trecho parado em 2x;
   - aplica um zoom de impacto;
   - estica de leve o resto da 1ª cena, para não perder a sincronia com a narração.

   O gancho também precisa contradizer o que a pessoa acha ou abrir uma pergunta. "Seu cartão não tem bateria" soa óbvio. "A caixa-preta não é preta" contradiz.
6. **Conferência.** Antes de postar, veja os quadros de cada cena com a área segura do TikTok ligada no editor. O áudio deve ficar perto de −19 dB de média, com pico abaixo de −1 dB.

## Episódios

| # | Tema | Projeto | Título | Virada | Quadro da capa |
|---|---|---|---|---|---|
| 1 | O cartão por aproximação não tem bateria | `39dd4909fe` | SEU CARTÃO NÃO\|TEM BATERIA | 7 | 16 s |
| 2 | A caixa-preta é laranja | `954baf7a0b` | A CAIXA-PRETA\|NÃO É PRETA | 5 | 22 s |
| 3 | Sem Einstein, o GPS erraria 11 km por dia | `862acb77e5` | SEM EINSTEIN\|SEU GPS ERRARIA | 6 | 7,5 s |

Próximos da lista:
- o peso que faz o celular vibrar;
- a tela que não sente o dedo de luva;
- o fone que cancela barulho;
- os cabos submarinos da internet;
- o micro-ondas;
- o estabilizador da câmera do celular;
- o que tem dentro de um chip.
