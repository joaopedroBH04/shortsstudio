"""Motor local do ShortsStudio: Kokoro (voz) e faster-whisper (tempo de cada palavra).

Fica aberto e conversa por linhas JSON (server/provedores/motor.mjs):
  entrada: {"id": 1, "op": "tempos", "audio": "x.wav", "texto": "...", "idioma": "pt", "modelo": "small"}
           {"id": 2, "op": "kokoro", "texto": "...", "voz": "pm_alex", "saida": "y.wav", "velocidade": 1}
           {"op": "sair"}
  saída:   {"pronto": true} ao subir; depois {"id", "ok": true, ...} ou {"id", "ok": false, "erro"}.
As bibliotecas só são carregadas no primeiro pedido que precisa delas.
"""
import json
import re
import sys
import unicodedata
import wave

_whisper = {}
_kokoro = {}


def responder(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def ler_wav(caminho):
    import numpy as np

    with wave.open(caminho, "rb") as w:
        taxa, canais, largura = w.getframerate(), w.getnchannels(), w.getsampwidth()
        dados = w.readframes(w.getnframes())
    if largura != 2:
        raise ValueError("WAV precisa ser PCM 16 bits.")
    a = np.frombuffer(dados, dtype=np.int16).astype(np.float32) / 32768.0
    if canais > 1:
        a = a.reshape(-1, canais).mean(axis=1)
    return a, taxa


def chave(p):
    p = unicodedata.normalize("NFKD", p.lower())
    return re.sub(r"[^a-z0-9]", "", "".join(c for c in p if not unicodedata.combining(c)))


def alinhar(originais, ouvidas):
    """Casa as palavras do texto com as ouvidas (difflib) e interpola as que faltarem."""
    from difflib import SequenceMatcher

    a = [chave(w) for w in originais]
    b = [chave(o["w"]) for o in ouvidas]
    tempos = [None] * len(originais)
    casadas = 0
    for bloco in SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        for k in range(bloco.size):
            o = ouvidas[bloco.b + k]
            tempos[bloco.a + k] = (o["s"], o["e"])
            casadas += 1
    # trechos sem par: divide o intervalo entre as vizinhas casadas
    fim_total = ouvidas[-1]["e"] if ouvidas else 0.0
    i = 0
    while i < len(tempos):
        if tempos[i] is not None:
            i += 1
            continue
        j = i
        while j < len(tempos) and tempos[j] is None:
            j += 1
        ini = tempos[i - 1][1] if i > 0 else 0.0
        fim = tempos[j][0] if j < len(tempos) else fim_total
        passo = max(0.0, fim - ini) / (j - i)
        for k in range(i, j):
            tempos[k] = (ini + passo * (k - i), ini + passo * (k - i + 1))
        i = j
    return [{"w": w, "s": round(s, 3), "e": round(e, 3)} for w, (s, e) in zip(originais, tempos)], casadas


def op_tempos(p):
    from faster_whisper import WhisperModel

    nome = p.get("modelo") or "small"
    if nome not in _whisper:
        _whisper[nome] = WhisperModel(nome, device="cpu", compute_type="int8")
    audio, taxa = ler_wav(p["audio"])
    duracao = len(audio) / float(taxa)
    texto = (p.get("texto") or "").strip()
    # Sem initial_prompt: com o roteiro como dica o Whisper passa a "alucinar" trechos e perde os tempos.
    # O texto original entra depois, no alinhamento.
    segs, _ = _whisper[nome].transcribe(audio, language=p.get("idioma") or "pt", word_timestamps=True, vad_filter=False)
    ouvidas = [{"w": w.word.strip(), "s": float(w.start), "e": float(w.end)} for s in segs for w in (s.words or []) if w.word.strip()]
    if texto:
        palavras, casadas = alinhar(texto.split(), ouvidas)
        total = len(palavras)
    else:
        palavras = [{"w": o["w"], "s": round(o["s"], 3), "e": round(o["e"], 3)} for o in ouvidas]
        casadas = total = len(palavras)
    return {"palavras": palavras, "duracao": duracao, "casadas": casadas, "total": total}


def op_kokoro(p):
    import numpy as np
    import soundfile as sf
    from kokoro import KPipeline

    voz = p.get("voz") or "pm_alex"
    lang = voz[0]  # a primeira letra da voz é o idioma (p = português, a = inglês americano...)
    if lang not in _kokoro:
        _kokoro[lang] = KPipeline(lang_code=lang)
    taxa = 24000
    pausa = float(p.get("pausa", 0.25))
    pausa_par = float(p.get("pausa_paragrafo", pausa))
    partes = [np.zeros(int(taxa * float(p.get("inicio", 0.1))), dtype=np.float32)]
    frases = []
    t = len(partes[0]) / taxa
    linhas = [l.strip() for l in str(p.get("texto") or "").split("\n") if l.strip()]
    for n, linha in enumerate(linhas):
        ini = t
        for _, _, audio in _kokoro[lang](linha, voice=voz, speed=float(p.get("velocidade", 1))):
            a = np.asarray(audio, dtype=np.float32)
            partes.append(a)
            t += len(a) / taxa
        frases.append({"n": n + 1, "texto": linha, "inicio": round(ini, 3), "fim": round(t, 3)})
        respiro = pausa_par if n < len(linhas) - 1 else float(p.get("fim", 0.3))
        partes.append(np.zeros(int(taxa * respiro), dtype=np.float32))
        t += respiro
    sf.write(p["saida"], np.concatenate(partes), taxa, subtype="PCM_16")
    return {"duracao": t, "frases": frases}


OPS = {"tempos": op_tempos, "kokoro": op_kokoro}


def main():
    responder({"pronto": True})
    for linha in sys.stdin:
        linha = linha.strip()
        if not linha:
            continue
        try:
            p = json.loads(linha)
        except ValueError:
            continue
        if p.get("op") == "sair":
            break
        try:
            f = OPS.get(p.get("op"))
            if not f:
                raise ValueError("Operação desconhecida: %s" % p.get("op"))
            responder({"id": p.get("id"), "ok": True, **f(p)})
        except Exception as e:  # o erro volta para a tela em vez de derrubar o motor
            responder({"id": p.get("id"), "ok": False, "erro": "%s: %s" % (type(e).__name__, e)})


if __name__ == "__main__":
    main()
