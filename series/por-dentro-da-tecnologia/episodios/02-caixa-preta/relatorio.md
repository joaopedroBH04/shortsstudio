# Relatório — "Por Dentro da Tecnologia" ep. 2 (a caixa-preta)

## O que foi feito
- O projeto é em three.js: `index.html` + `main.js`. O relógio é determinístico: `renderFrame(i)` usa t = i/30. Todo o estado é refeito a cada quadro, então a ordem de renderização não importa.
- `render.js` vem do ep. 1: Playwright headless com SwiftShader, quadro a quadro em 1080x1920, JPEG.
  - Rodei com 3 navegadores em vez de 2, porque havia 4 núcleos (~0,3 s/quadro).
  - O ffmpeg junta tudo em H.264 yuv420p a 30 fps, sem áudio e sem legenda.
- Para refazer: `NODE_PATH=$(npm root -g) node render.js --out frames --workers 3` e depois `ffmpeg -framerate 30 -i frames/f_%05d.jpg -c:v libx264 -crf 17 -pix_fmt yuv420p saida.mp4`.
- **Identidade copiada do ep. 1:**
  - MeshToonMaterial de 3 tons com luz de recorte e contorno por casco invertido.
  - Vidro raio-x ciano com fresnel e contorno neon por stencil, mais a barra de varredura.
  - Fundo azul-petróleo, grade em perspectiva, poeira, bloom, vinheta e flash branco de 2 quadros nos cortes.
  - Mudança no raio-x: a varredura passou a ser um plano em coordenadas de mundo, para funcionar no avião inteiro e no gravador.
- **As 9 cenas, nos tempos de tempos.json:**
  1. Caixa preta com rachaduras laranja gira sob luz dramática. No snap, a tinta estoura em lascas e revela o laranja com faixas refletivas.
  2. Destroços no escuro, com fumaça. A caixa dá um quique, a lanterna varre, passa, volta e trava nela, e as faixas brilham.
  3. Avião genérico em vista 3/4. A varredura o transforma em raio-x e a câmera desliza até a cauda: dois gravadores lado a lado.
  4. Split: à esquerda, microfones da cabine e ondas laranja até o gravador 1; à direita, gráficos de altitude e velocidade, bússola e pacotes ciano até o gravador 2.
  5. O gravador vira vidro e o cofre sai dele. Vista explodida: tampas, casca de aço, isolante grosso e o módulo de memória, onde mora o mascote. Ele acorda e sorri.
  6. O cofre cai com linhas de velocidade e bate no bloco em câmera lenta: onda de choque ciano, poeira, amassa e volta. O chip só pisca e faz "pois é".
  7. Chamas cartoon de 3 camadas, brasas e relógio-ícone girando rápido. O chip fica tranquilo, com uma gotinha de suor.
  8. No mar: o gravador afunda e pousa travado no fundo. O sinalizador emite pulsos ciano (cascas e anéis), e um calendário passa páginas cada vez mais rápido.
  9. A caixa laranja dá uma volta com objetos em raio-x em órbita e termina no enquadramento do quadro 0 (loop).
- Não há texto no vídeo, só ícones. Energia e sinal são laranja; campos, pulsos e raio-x são ciano. O mascote aparece nas cenas 5, 6 e 7.

## Princípios de animação usados
- **Antecipação:**
  - a caixa espreme e treme antes do snap;
  - o cofre sobe um pouco antes de cair e afunda antes de sair do gravador.
- **Snap com exagero (overshoot):** reveal laranja, gravadores na cauda, microfones, painel, bússola, relógio e calendário.
- **Ease in/out:** em todos os movimentos de objeto e de câmera.
- **Estica e amassa com volume:** o cofre estica caindo e amassa no impacto; a caixa no snap e nos quiques; o chip ao acordar. Na cena 4, os gravadores "engolem" cada onda.
- **Escalonamento e overlap:**
  - as peças da vista explodida saem a cada 70 ms, e o miolo assenta depois;
  - os gravadores e os microfones entram com 2 quadros de diferença.
- **Arcos:** as lascas são balísticas, e as ondas e os pacotes seguem curvas de Bézier.
- **Peso:** o gravador desce devagar na água e balança até parar. No fundo, o pé fica travado, com sombra de contato e poeira de areia.
- **Ação secundária e exagero:** o chip pisca no meio do impacto, sua no fogo e cora; as faixas refletem a lanterna.
- **Simulação:** fumaça, poeira, lascas, brasas, bolhas, raios de luz e pulsos. Os personagens e objetos são animados por poses-chave.
- **Foco por plano:** escurecimento e vinheta na câmera lenta; na cena 4, o lado da esquerda perde força quando o da direita entra.

## O que foi conferido
- ffprobe: 1080x1920, h264, yuv420p, 30 fps, 1059 quadros, **35,300 s**, só a faixa de vídeo.
- 15 quadros em `conferencia/`, concentrados em entradas, snap, cortes, impacto, pouso e no último quadro. Olhei um por um, com linhas-guia do terço inferior e dos 12% da direita.
- Problemas encontrados nas rodadas de revisão e corrigidos:
  - bloom estourando a caixa preta e o acerto da lanterna;
  - avião todo branco por excesso de luz de recorte;
  - gravadores sumindo dentro do avião (eram "varridos" junto com ele);
  - os dois gravadores, vistos de lado, ficavam um atrás do outro;
  - cena 4 invadindo o terço inferior;
  - relógio e calendário fora do quadro;
  - cofre amassado "vazando" de um quadro para o seguinte (estado não reiniciado), corrigido no `reset()`;
  - vista explodida perto demais.
- O primeiro e o último quadro têm o mesmo enquadramento. Muda só a cor: a caixa é preta no 0 e laranja no fim.

## O que ficou fraco
- Na cena 4 os elementos ficam pequenos, porque o split precisa caber entre a margem esquerda e os 12% da direita.
- No close da cauda (cena 3), os gravadores aparecem através de duas camadas de vidro e ficam um pouco lavados.
- O snap da cena 1 é propositalmente muito brilhante (anel, faíscas e bloom) por 2 a 3 quadros.
- Na cena 5, a meia-casca de aço que sai para a esquerda passa perto da borda e encosta no topo do terço inferior.
- O bloco das cenas 6 e 7 ocupa o terço inferior. É cenário escuro, sem informação.
- Na cena 9, os objetos em órbita cruzam rapidamente a borda direita. São decorativos e estão em movimento.
- Não há DOF real (SwiftShader). O foco é feito com luz, vinheta e contenção dos elementos.
