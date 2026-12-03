"""Edge TTS para o ShortsStudio (chamado por server/provedores/tts.mjs).

Uso:
  python edge.py vozes
      imprime em JSON: [{"id", "idioma", "genero"}]
  python edge.py falar <voz> <arquivo_texto> <saida.mp3> [rate] [tom]
      lê o texto (UTF-8) e grava o MP3; rate como "+10%", tom como "+0Hz".
"""
import asyncio
import json
import os
import sys

import certifi

# Redes com proxy (empresa, escola): o edge-tts confia só na lista do certifi. Se o sistema
# indicar outra lista de certificados (SSL_CERT_FILE), ela passa a valer também aqui.
if os.environ.get("SSL_CERT_FILE") and os.path.isfile(os.environ["SSL_CERT_FILE"]):
    certifi.where = lambda: os.environ["SSL_CERT_FILE"]

import edge_tts  # noqa: E402  (depois do ajuste acima)

PROXY = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy") or None


async def vozes():
    lista = await edge_tts.list_voices(proxy=PROXY)
    saida = [{"id": v["ShortName"], "idioma": v["Locale"], "genero": v.get("Gender", "")} for v in lista]
    sys.stdout.write(json.dumps(saida, ensure_ascii=False))


async def falar(voz, arq_texto, saida, rate="+0%", tom="+0Hz"):
    with open(arq_texto, encoding="utf-8") as f:
        texto = f.read().strip()
    if not texto:
        raise SystemExit("Texto vazio.")
    await edge_tts.Communicate(texto, voz, rate=rate, pitch=tom, proxy=PROXY).save(saida)


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    if sys.argv[1] == "vozes":
        asyncio.run(vozes())
    elif sys.argv[1] == "falar" and len(sys.argv) >= 5:
        asyncio.run(falar(*sys.argv[2:7]))
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main()
