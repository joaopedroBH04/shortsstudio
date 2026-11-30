# Narração das cenas da propaganda (edge-tts), com o tempo de cada palavra (WordBoundary).
# uso: python narrar.py <job.json> <saida.json>
# job: { "voz": "pt-BR-FranciscaNeural", "rate": "+10%", "trechos": [{ "i": 0, "texto": "...", "arquivo": "C:/.../n0.mp3" }] }
import asyncio, json, subprocess, sys
import edge_tts


async def um(job, t):
    erro = None
    for tentativa in range(3):
        try:
            c = edge_tts.Communicate(t["texto"], job["voz"], rate=job.get("rate", "+0%"), pitch=job.get("pitch", "+0Hz"), boundary="WordBoundary")
            palavras = []
            with open(t["arquivo"], "wb") as f:
                async for ch in c.stream():
                    if ch["type"] == "audio":
                        f.write(ch["data"])
                    elif ch["type"] == "WordBoundary":
                        palavras.append({"w": ch["text"], "t": ch["offset"] / 1e7, "d": ch["duration"] / 1e7})
            dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", t["arquivo"]]).decode().strip())
            return {"i": t["i"], "arquivo": t["arquivo"], "dur": dur, "palavras": palavras}
        except Exception as e:  # rede instável: tenta de novo
            erro = e
            await asyncio.sleep(1.5 * (tentativa + 1))
    raise RuntimeError(f"narração da cena {t['i'] + 1} falhou: {erro}")


async def main():
    job = json.load(open(sys.argv[1], encoding="utf-8"))
    res = await asyncio.gather(*(um(job, t) for t in job["trechos"]))
    json.dump(res, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False)
    print("ok", len(res))


asyncio.run(main())
