Tarefa: produzir o VÍDEO MUDO das cenas de um Short, no estilo "3D cartoon (cel shading)".

Faça nesta pasta um projeto three.js (npm.cmd install three) com uma página HTML local e um relógio determinístico: o tempo da cena vem de uma variável (ex.: window.__t) e não do relógio real. Renderize quadro a quadro em 1080x1920 a 30 fps com o Playwright global (headless) e junte com o ffmpeg. Modelos, texturas e luzes feitos por código (nada baixado da internet), personagens e lugares originais. Uma cena por frase nos tempos de tempos.json, câmera cinematográfica sempre em movimento (dolly, órbita lenta, travelling). Mantenha a cena leve para renderizar rápido (poucas luzes com sombra, geometrias reaproveitadas). Estilo: toon — MeshToonMaterial com 3 tons, contorno por casco invertido (backface) preto, cores saturadas, personagens arredondados e expressivos, efeitos de velocidade (linhas) nos movimentos rápidos.

Arquivos desta pasta:
- roteiro.txt: a narração, uma frase por linha.
- tempos.json: {"frases":[{"n","texto","inicio","fim"}], "palavras":[{"w","s","e"}], "duracao"} em segundos, medidos na narração.
- narracao.wav: a narração (só para referência de ritmo).

Entrega obrigatória:
- Um arquivo saida.mp4 NESTA pasta, 1080x1920, 30 fps, H.264 yuv420p, com exatamente 37.82 s.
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

Pedido do usuário para este vídeo: CANAL "Por Dentro da Tecnologia" — este é o episódio 1 e vai definir a identidade visual da série. Capriche: o vídeo precisa ser chamativo, bonito e com acabamento de estúdio, porque vai competir no TikTok e no YouTube Shorts.

IDENTIDADE VISUAL (vale para toda a série):
- 3D cartoon com cel shading (3 tons) e contorno preto, cores fortes, objetos arredondados e "fofos", sem marcas nem logotipos.
- MODO RAIO-X: no momento da explicação o objeto fica translúcido (vidro azul-ciano), com contorno ciano neon brilhante, e as peças de dentro aparecem nítidas e coloridas. Peças podem se separar em vista explodida.
- Energia e sinal são sempre brilho LARANJA andando pelas peças; campos e ondas são CIANO.
- Fundo: azul-petróleo escuro (#0b2230 a #12374a) com uma grade fina sutil em perspectiva e partículas de poeira brilhando; um leve bloom (brilho) nos neons.
- O primeiro quadro (0 s) já precisa ser forte, porque vira a miniatura: cartão grande, de frente, bem iluminado.
- Movimentos com antecipação e "snap" (entram rápido e assentam com um leve exagero); câmera sempre andando; corte seco no início de cada frase, com um quadro de flash branco suave (2 quadros) no corte.
- Nada de texto escrito no vídeo (só ícones simples), porque a legenda entra depois no terço inferior.

CENAS (uma por frase, nos tempos de tempos.json):
1. "não tem bateria nenhuma": close dramático de um cartão de crédito genérico (azul-petróleo, chip dourado, sem marca) girando devagar no ar com luz de recorte. Um ícone de bateria aparece ao lado, pisca vermelho e se quebra em pedacinhos.
2. "como ele paga só encostando?": uma mão cartoon aproxima o cartão de uma maquininha de pagamento estilizada (sem marca). Um pouco antes de tocar, tudo congela no ar e um ponto de interrogação laranja brilhante surge entre os dois.
3. "antena finíssima, dando voltas": entra o MODO RAIO-X: o cartão fica translúcido com contorno ciano e revela uma antena de cobre em espiral (4 voltas) que acompanha a borda do cartão até o chip. A câmera desliza rente à antena, como um drone voando por um circuito.
4. "a maquininha cria um campo magnético invisível": da maquininha saem anéis e linhas de campo em laço, ciano, pulsando para cima em ondas.
5. "gera eletricidade na antena, e o chip acorda": as linhas do campo atravessam a espiral; um brilho laranja corre pela antena volta por volta até o chip. O chip acende e abre dois olhinhos cartoon (o chip é o "personagem" da série: fofo e expressivo).
6. "quem liga o seu cartão é a maquininha": plano aberto. Um feixe de energia ciano/laranja liga a maquininha ao cartão; a câmera recua mostrando os dois juntos, o chip sorrindo.
7. "o chip não tem transmissor": zoom no chip em vista explodida (camadas se separando). Onde "deveria" haver uma antena transmissora aparece só um espaço vazio com contorno tracejado; o chip faz cara de "pois é".
8. "liga e desliga a própria antena... piscadas no campo": a espiral pisca acesa/apagada em ritmo rápido (laranja/escuro); a cada piscada as ondas ciano da maquininha tremem em resposta; na tela da maquininha acende um ícone de visto verde.
9. "precisa chegar perto: longe, a energia não alcança": o cartão se afasta; as linhas do campo enfraquecem e se apagam antes de chegar; o chip fecha os olhos e "dorme". O cartão volta para perto, tudo acende de novo e o chip acorda feliz.
10. "Qual objeto eu abro no próximo vídeo?": vários objetos genéricos em MODO RAIO-X (celular, fone de ouvido, controle, chave de carro, lâmpada) giram em órbita em volta do cartão; a câmera faz uma volta e termina de novo no cartão de frente, igual ao primeiro quadro, para o vídeo fazer loop.

Qualidade: use antialiasing, sombras suaves de contato, bloom leve nos neons, e confira de verdade os quadros antes de entregar. Prefira menos objetos bem feitos a muitos objetos simples.


Frases (10):
1. [0.00–3.12] Seu cartão de aproximação não tem bateria nenhuma.
2. [3.12–5.78] Então como ele paga só encostando?
3. [5.78–10.30] Dentro do plástico tem uma antena finíssima, dando voltas pelo cartão inteiro.
4. [10.30–14.46] Quando você aproxima, a maquininha cria um campo magnético invisível.
5. [14.46–18.36] Esse campo gera eletricidade na antena, e o chip acorda.
6. [18.36–21.52] Ou seja: quem liga o seu cartão é a maquininha.
7. [21.52–24.54] E o mais louco: o chip não tem transmissor.
8. [24.54–29.04] Ele liga e desliga a própria antena, muito rápido, e a maquininha lê essas piscadas no campo.
9. [29.04–33.94] Por isso precisa chegar perto: longe, a energia não alcança.
10. [33.94–37.82] Qual objeto eu abro no próximo vídeo? Comenta.