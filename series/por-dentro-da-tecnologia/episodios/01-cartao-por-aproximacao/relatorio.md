# Relatório — "Por Dentro da Tecnologia" ep. 1 (cartão por aproximação)

## O que foi feito
- O projeto é em three.js: `index.html` + `main.js`. O relógio é determinístico: `renderFrame(i)` usa t = i/30 e não lê o relógio real.
- `render.js` abre o Playwright headless (SwiftShader), renderiza 1080x1920 quadro a quadro com 2 navegadores em paralelo (~0,5 s/quadro) e grava JPEG. O ffmpeg junta tudo em H.264 yuv420p a 30 fps, sem áudio e sem legenda.
- Para refazer: `NODE_PATH=$(npm root -g) node render.js --out frames --workers 2` e depois `ffmpeg -framerate 30 -i frames/f_%05d.jpg -c:v libx264 -crf 17 -pix_fmt yuv420p saida.mp4`.
- Estilo:
  - MeshToonMaterial de 3 tons, com luz de recorte injetada no shader.
  - Contorno preto por casco invertido, com largura constante em pixels.
  - Modo raio-X: vidro ciano com fresnel e contorno neon. O contorno usa stencil para não "encher" o vidro por dentro. O cartão vira vidro com uma barra de varredura.
  - Energia em laranja correndo pela antena. Campo e ondas em ciano.
  - Fundo azul-petróleo com grade em perspectiva, poeira brilhante, bloom leve e vinheta.
  - Flash branco de 2 quadros em cada corte (menos no quadro 0).
- 10 cenas, uma por frase, cada uma começando no `inicio` de tempos.json, com câmera sempre em movimento (dolly, órbita, travelling, voo de drone sobre a antena, recuo).
- O chip é o personagem da série: acorda, sorri, faz cara de "pois é", dorme e acorda feliz.
- Loop: a cena 10 dá uma volta completa e termina exatamente no enquadramento do quadro 0. Conferi visualmente que o primeiro e o último quadro coincidem.
- Composição: o foco fica no terço superior e à esquerda (deslocamento de projeção da câmera). O terço inferior mostra só piso e grade, e os 12% da direita ficam sem elementos-chave.

## Princípios de animação usados
- **Antecipação:** a bateria espreme e treme antes de quebrar; a mão recua antes do avanço; o cartão dá um pequeno mergulho antes de subir e antes de descer (cena 9).
- **Desaceleração (ease in/out):** em todo movimento; não há nada linear nos objetos nem na câmera.
- **Snap com exagero (overshoot):** entrada da bateria, do "?", do tracejado, do visto e dos objetos; olhos abrindo além do tamanho final.
- **Estica e amassa com volume:** o chip ao acordar, ao comemorar e ao "respirar" dormindo; o "?" estica ao surgir.
- **Arcos:** a mão faz o trajeto em curva de Bézier e os estilhaços seguem balística.
- **Overlap e escalonamento:** a bateria entra em partes (moldura, janela, pino, barra) com ~2 quadros entre elas; o polegar assenta depois da mão; as camadas do chip se separam com 70 ms de diferença; os objetos entram com 65 ms.
- **Ação secundária:** o cartão recua quando a bateria quebra; o chip pisca, cora e tem bolhas de sono.
- **Exagero:** as reações do chip e o tremor das ondas a cada piscada.
- **Simulação × poses-chave:** estilhaços, faíscas, poeira, anéis e linhas de campo são simulados; o chip e a mão são animados por poses-chave.
- **Linhas de velocidade:** na mão (elas congelam junto com a cena) e no cartão subindo e descendo.
- **Pé travado:** a maquininha e o suporte ficam fixos no piso, com sombra de contato.

## O que foi conferido
- ffprobe: 1080x1920, h264, yuv420p, 30 fps, 1135 quadros, só a faixa de vídeo.
- 16 quadros extraídos de `saida.mp4` em `conferencia/`, concentrados em cortes, entradas e pousos. Olhei um por um.
- Problemas encontrados nas rodadas de revisão e corrigidos:
  - cartão cortado no quadro 0;
  - cartão tapando a maquininha e o "?";
  - bloom estourado nas cenas 5–8;
  - feixe da cena 6 parecendo um rabisco;
  - vista explodida sem mostrar as camadas;
  - borda do piso aparecendo no horizonte;
  - cartão entrando de perfil na cena 2;
  - face do cartão lavada pela luz de recorte em ângulo rasante.

## O que ficou fraco / observações
- **Duração:** 37,833 s, e não 37,82. A 30 fps constantes o mais próximo possível é 1135 quadros (diferença de 13 ms, menos de meio quadro). Tentei encurtar só o último quadro com duração variável, mas a cadência saiu errada, então mantive 30 fps constantes.
- O horizonte do piso ainda aparece como uma transição suave de tom, propositalmente com cara de estúdio.
- Nas cenas 5, 6 e 8 o campo (anéis + linhas) ainda disputa um pouco a atenção com a antena. Reduzi bastante, mas o plano continua mais carregado que os outros.
- O close do chip acordando (cena 5) tem a maquininha clara e bem brilhante logo atrás.
- Na cena 10 os objetos passam rapidamente perto da borda direita durante a órbita. São decorativos e estão em movimento.
- Renderização por SwiftShader (CPU): o MSAA 4x funciona, mas não há DOF real. O foco é feito por luz, vinheta e contenção dos elementos.
