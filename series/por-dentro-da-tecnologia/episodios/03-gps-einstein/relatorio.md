# Relatório — "Por Dentro da Tecnologia" ep. 2 (GPS e relatividade)

## O que foi feito
- O projeto é em three.js: `index.html` + `main.js`. O `main.js` é gerado por `build.sh`, que junta:
  - `src/base.js`: a identidade visual copiada do ep. 1 (MeshToon 3 tons com luz de recorte, contorno por casco invertido, vidro raio-x ciano com fresnel e contorno neon com stencil, fundo azul-petróleo, grade, poeira, bloom, vinheta, linhas de velocidade e faíscas);
  - `src/ep2.js`: os objetos e as cenas novas.
- O relógio é determinístico: `renderFrame(i)` usa t = i/30. `render.js` é o do ep. 1 (Playwright headless, 2+ navegadores; aqui rodei com 3, ~0,5 s/quadro). O ffmpeg gera H.264 yuv420p a 30 fps, sem áudio.
- Para refazer: `./build.sh && NODE_PATH=$(npm root -g) node render.js --out frames --workers 3` e depois `ffmpeg -framerate 30 -i frames/f_%05d.jpg -t 36.72 -c:v libx264 -crf 17 -pix_fmt yuv420p -an saida.mp4`.
- Objetos novos:
  - celular genérico com mapa procedural (o mapa estica como borracha e dá zoom);
  - pino laranja;
  - casinha e alvo ciano;
  - régua ciano;
  - satélite com corpo dourado, painéis e modo raio-x com barra de varredura;
  - relógio atômico: mostrador com núcleo laranja e elétrons ciano;
  - Terra estilizada;
  - grade de espaço-tempo em funil;
  - balança de pratos;
  - foguete com fumaça;
  - mão cartoon;
  - pulso de luz laranja.
- Mascote: o chip do ep. 1 mora no canto da tela do celular. Ele leva um susto na cena 1, arregala os olhos na cena 7 (exagero de ~60%) e ri (olhos fechados e bochechas) nas cenas 8 e 9.
- Nove cenas, uma por frase, começando no `inicio` de tempos.json. A câmera está sempre em movimento (dolly, órbita, perseguição na órbita, travelling vertical no lançamento). Há flash branco de 2 quadros em cada corte, exceto no quadro 0.
- Loop: a cena 9 dá uma volta completa e termina no enquadramento do quadro 0. Conferi que o primeiro e o último quadro coincidem.
- A cena 8 tem 4 planos internos sem flash: botão girado, lançamento, sincronia em órbita e pino voltando.

## Princípios de animação usados
- **Antecipação + snap:**
  - o pino recua e amassa antes de escorregar e antes de voar;
  - a Terra sobe um pouco antes de afundar a grade;
  - o satélite recua antes de acelerar;
  - a mão gira o botão para o lado contrário antes do giro;
  - o foguete agacha antes de subir;
  - o pino recua antes de voltar para a casa.
- **Desaceleração (ease):** em todos os movimentos e na câmera. O que é pesado (Terra, pesos caindo em queda acelerada) demora mais.
- **Estica e amassa com volume:**
  - pino;
  - chip (pulos);
  - pesos ao pousar;
  - foguete;
  - Terra ao pousar no funil;
  - relógios no tranco da freada e na sincronia.
- **Arcos:** o pino voa em curva de Bézier, a mão entra em arco e o pino volta em arco.
- **Escalonamento e overlap:**
  - os relógios entram com 70 ms de diferença;
  - os pesos caem em sequência;
  - os dedos fecham 4–6 quadros depois de a mão chegar;
  - os pratos balançam depois do braço da balança;
  - o mapa volta tremendo depois que o pino sai.
- **Ação secundária:** o chip acompanha o pino com os olhos, o satélite recua a cada disparo, os pratos afundam a cada peso e o relógio rápido dá pulinhos.
- **Simulação × poses-chave:** fumaça, faíscas, poeira, rastros, elétrons e grade são simulados; chip, mão e pino são animados por poses-chave.
- **Linhas de velocidade:** no pino, no satélite em órbita, na mão, no foguete, nos pesos caindo e no pulso de luz.
- **Pé travado:** a casinha e o pino em repouso têm sombra de contato. Balança, plataforma e celular ficam fixos sobre a sombra no piso.

## O que foi conferido
- ffprobe:
  - 1080x1920, h264, yuv420p, 30 fps;
  - 1102 quadros;
  - só faixa de vídeo, sem áudio.
- 15 quadros de `saida.mp4` em `conferencia/`, concentrados em cortes, pousos, entradas, disparo do pulso, sincronia e snap. Olhei um por um.
- Problemas encontrados nas rodadas de teste e corrigidos:
  - pino visto de frente cobrindo a casa: inclinei o ícone e afastei a casa;
  - polo da Terra gigante virando uma mancha branca: girei a Terra;
  - satélite e relógio da Terra fora do quadro na cena 3: refiz o layout em pilha vertical;
  - balança cortada nas laterais e pratos estourados no bloom: reduzi o tamanho e escureci os pratos;
  - celular no terço inferior na cena 6: subi e reduzi;
  - flash do celular estourando a tela;
  - anéis de elétrons lavando o mostrador;
  - fumaça cobrindo o foguete;
  - relógios cortados na cena 8C: passei a posicioná-los em coordenadas de tela;
  - régua ciano invisível sobre o mapa claro: troquei o material aditivo por um material sólido.

## O que ficou fraco / observações
- **Duração:** 36,733 s, e não 36,72. A 30 fps constantes, 36,72 s dariam 1101,6 quadros, então usei 1102 (diferença de 13 ms).
- Na cena 6 o celular ainda encosta no terço inferior (a parte de baixo da tela). O pino e o impacto ficam acima.
- Na cena 3 a parte de baixo da Terra entra no terço inferior.
- Na cena 4 as linhas de velocidade descem até lá.
- No fim da cena 5 o prato esquerdo fica perto da borda esquerda.
- A cena 8 tem 4 planos em 4,5 s; cada um dura ~1 s, o que deixa o ritmo bem rápido.
- O pulso de luz (cena 6) dura só 5 quadros por disparo, o que é proposital ("um instante"). O rastro aparece mais como um traço brilhante do que como um feixe largo.
- O bloom ainda gera brilho forte perto do pino nos momentos de impacto e de snap.
- Renderização por SwiftShader (CPU): sem DOF real. O foco é feito por composição, luz e vinheta.
