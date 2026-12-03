Tarefa: produzir o VÍDEO MUDO das cenas de um Short, no estilo "3D cartoon (cel shading)".

Faça nesta pasta um projeto three.js (npm.cmd install three) com uma página HTML local e um relógio determinístico: o tempo da cena vem de uma variável (ex.: window.__t) e não do relógio real. Renderize quadro a quadro em 1080x1920 a 30 fps com o Playwright global (headless) e junte com o ffmpeg. Modelos, texturas e luzes feitos por código (nada baixado da internet), personagens e lugares originais. Uma cena por frase nos tempos de tempos.json, câmera cinematográfica sempre em movimento (dolly, órbita lenta, travelling). Mantenha a cena leve para renderizar rápido (poucas luzes com sombra, geometrias reaproveitadas). Estilo: toon — MeshToonMaterial com 3 tons, contorno por casco invertido (backface) preto, cores saturadas, personagens arredondados e expressivos, efeitos de velocidade (linhas) nos movimentos rápidos.

Arquivos desta pasta:
- roteiro.txt: a narração, uma frase por linha.
- tempos.json: {"frases":[{"n","texto","inicio","fim"}], "palavras":[{"w","s","e"}], "duracao"} em segundos, medidos na narração.
- narracao.wav: a narração (só para referência de ritmo).

Entrega obrigatória:
- Um arquivo saida.mp4 NESTA pasta, 1080x1920, 30 fps, H.264 yuv420p, com exatamente 35.30 s.
- SEM legenda e SEM áudio: a legenda, a narração e a música entram depois no editor do ShortsStudio.
- Uma cena por frase, começando no "inicio" da frase em tempos.json. Câmera sempre em movimento.
- Deixe o terço inferior livre de elementos importantes (a legenda fica ali) e nada importante nos 12% da direita (botões do Shorts).
- Nada de marcas, logotipos ou personagens de ficção de terceiros (desenhos, games, filmes). Fotos e documentos REAIS de acervo (domínio público, CC0, CC BY/BY-SA: Wikimedia Commons, Library of Congress, acervos de museu) são permitidos e devem ser usados quando o estilo ou a referência pedir fotos: anote fonte e licença de cada um em SOURCES.md. Sem foto de gente famosa viva com direito de imagem.
- Antes de terminar, extraia 6 quadros de saida.mp4 com o ffmpeg para a pasta conferencia/ e olhe cada um; corrija o que estiver errado.
- Ao final escreva relatorio.md (curto): o que foi feito, o que foi conferido e o que ficou fraco.
- Rode cada comando em primeiro plano e espere ele terminar: nada em segundo plano e nunca encerre dizendo "vou aguardar". Esta sessão acaba quando você para de responder; só pare quando saida.mp4 existir nesta pasta.
- Não junte comandos com cd (eles são bloqueados sem aprovação): use caminhos absolutos, um comando por vez.
- Se a ferramenta só render em outro formato ou tamanho, converta com o ffmpeg para o tamanho pedido (escala + preenchimento) e entregue mesmo assim; explique no relatório.

Direção de movimento (os 12 princípios da animação; use o que couber em cada cena e cite no relatório quais usou):
- Peso: tudo acelera e desacelera (nada de movimento linear); o que é pesado demora mais; antes de um movimento grande há um pequeno movimento contrário (antecipação).
- Corpo mole amassa ao pousar e estica ao subir, mantendo o volume. Mãos, cabeças e objetos lançados andam em arcos, não em linha reta. Pé que carrega peso fica travado no chão, sem deslizar.
- Um ponto de foco por plano: o resto fica parado, mais escuro ou fora de foco. Se o plano parece poluído, pare dois elementos em vez de acrescentar.
- Nada entra tudo junto: escalone as entradas (40 a 80 ms entre uma e outra) e deixe as partes menores assentarem 4 a 8 quadros depois do corpo.
- Ação secundária pequena sustenta a principal (o pé batendo enquanto digita). Exagere a reação uns 30% além do real para ler na tela do celular.
- Silhueta simples e legível, olhos claros, paleta curta (três cores e meia) e um estilo visual dito em palavras, não "bonito".
- Simule o que é pano, cabelo, água e partículas; faça por poses-chave o que é personagem.
Revisão obrigatória antes de entregar: tire de 8 a 12 quadros de saida.mp4, mais concentrados nos momentos-chave (pousos, entradas, cortes), olhe um por um e corrija pé deslizando, entrada simultânea, plano sem foco e movimento linear.

Ambiente: Linux, Node v22.23.5, ffmpeg no PATH, shell bash. Python: /home/user/shortsstudio/py/.venv/bin/python. Use npm e npx (onde este pedido disser npm.cmd ou npx.cmd, use npm e npx). Playwright global já instalado: se require('playwright') não achar o pacote, rode o script com NODE_PATH igual à saída de "npm root -g". Não peça confirmação: decida e siga.

Pedido do usuário para este vídeo: CANAL "Por Dentro da Tecnologia" — este episódio faz parte de uma SÉRIE. Tudo tem que parecer feito pelo mesmo estúdio do episódio 1.
O episódio 1 está pronto em /home/user/shortsstudio/projetos/39dd4909fe/agente/tresToon-9fe3 (main.js, index.html, render.js, relatorio.md). ANTES de começar, leia relatorio.md e main.js de lá e COPIE para esta pasta o que for da identidade visual: MeshToonMaterial de 3 tons com luz de recorte, contorno por casco invertido, o material de vidro raio-x ciano com fresnel e contorno neon com stencil, a barra de varredura, o fundo azul-petróleo com grade em perspectiva e poeira, o bloom, a vinheta, o flash branco de 2 quadros nos cortes e o render.js com 2 navegadores. Mude só os objetos e as cenas.
O MASCOTE da série é o chip dourado com olhinhos do episódio 1: ele aparece em pelo menos uma cena deste episódio reagindo ao fato (espantado, rindo ou fazendo "pois é").
Regras da série: o primeiro quadro (0 s) é forte e bem iluminado, porque vira a miniatura; energia e sinal são brilho LARANJA; campos, ondas e raio-x são CIANO; nada de texto escrito no vídeo, só ícones; terço inferior livre para a legenda; câmera sempre andando; movimentos com antecipação e snap; a última cena termina no mesmo enquadramento do quadro 0 para o vídeo rodar em loop; sem marcas nem logotipos. Prefira menos objetos bem feitos a muitos simples, e confira de verdade os quadros antes de entregar.

CENAS (uma por frase, nos tempos de tempos.json):
1. "não é preta": uma caixa PRETA genérica gira no ar sob luz dramática… e num "snap" a tinta preta estoura em partículas e revela que ela é LARANJA vivo, com faixas refletivas brancas. É o quadro mais chamativo do vídeo; o quadro 0 já mostra a caixa grande e bem iluminada.
2. "laranja vivo, para ser achada nos destroços": cena de destroços estilizados (peças de avião cartoon, fumaça leve) num terreno escuro; a caixa laranja brilha e salta aos olhos no meio deles, e um feixe de lanterna a encontra.
3. "são dois gravadores, geralmente na cauda": um avião cartoon (genérico, sem companhia) em vista de raio-x; a câmera desliza até a cauda e mostra DOIS gravadores laranja lado a lado.
4. "um grava as vozes da cabine, o outro os dados do voo": split: à esquerda, ondas sonoras laranja saindo de dois microfones na cabine e viajando até o gravador 1; à direita, linhas de dados ciano (gráficos de altitude e velocidade, ícones de bússola) indo até o gravador 2.
5. "a memória fica num cofre blindado e isolado do calor": MODO RAIO-X no gravador: vista explodida mostrando as camadas (casca de aço, camada isolante grossa, e no centro um pequeno módulo de memória). O mascote chip pode morar ali dentro, protegido.
6. "impacto de 3.400 vezes a gravidade": o cofre cai e bate num bloco com impacto em câmera lenta (onda de choque ciano, poeira, linhas de velocidade); amassa e volta sem quebrar (squash and stretch). O chip lá dentro só pisca.
7. "fogo de mil e cem graus por meia hora": chamas cartoon laranja e vermelhas envolvem o cofre; um relógio-ícone gira rápido; dentro, o chip está tranquilo, com uma gotinha de suor.
8. "no mar, um sinalizador emite pulsos debaixo d'água por 30 dias": o gravador afunda em água azul profunda; um pequeno sinalizador cilíndrico preso nele emite anéis de pulso ciano que se espalham; um ícone de calendário passa páginas rápido.
9. "Qual objeto eu abro no próximo vídeo?": volta à caixa laranja girando, com outros objetos em raio-x em órbita, terminando no enquadramento do quadro 0.


Frases (9):
1. [0.00–2.44] A caixa-preta do avião não é preta.
2. [2.44–6.58] Ela é laranja vivo, para ser achada rápido no meio dos destroços.
3. [6.58–10.88] E nem é uma caixa: são dois gravadores, geralmente na cauda.
4. [10.88–15.44] Um grava as vozes da cabine. O outro, os dados do voo.
5. [15.44–19.52] Por dentro, a memória fica num cofre blindado e isolado do calor.
6. [19.52–23.30] Ele aguenta um impacto de três mil e quatrocentas vezes a gravidade.
7. [23.30–26.12] E fogo de mil e cem graus por meia hora.
8. [26.12–31.34] Se o avião cai no mar, um sinalizador emite pulsos debaixo d'água por trinta dias.
9. [31.34–35.30] Qual objeto eu abro no próximo vídeo? Comenta.