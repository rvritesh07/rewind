# Reads articles aloud with Kokoro (hexgrad/Kokoro-82M, an open model, Apache 2.0): free, and it runs on GitHub's own computers.
#   python scripts/voice.py in.json out.wav [voice]     in.json: [{"text": …, "gap": seconds}, …] from lib/blogSay
import json, re, sys
import numpy as np, soundfile as sf
from kokoro import KPipeline

# names the voice would spell out or get wrong, as it should say them (misaki's own letters for sounds)
SAY = {"JEE": "ʤˌA ˌi ˈi", "SHRESHTA": "ʃɹˈAʃtə", "NIFT": "nˈɪft", "VS": "vˌiˈɛs", "Hinglish": "hˈɪŋɡlɪʃ", "Sainik": "sˈInɪk", "Rewind": "ɹiwˈInd"}
said = lambda t: re.sub(r"\b(" + "|".join(SAY) + r")\b", lambda m: f"[{m[1]}](/{SAY[m[1]]}/)", t)

src, out, voice = sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else "af_heart"
pipe = KPipeline(lang_code="b" if voice[0] == "b" else "a", repo_id="hexgrad/Kokoro-82M")
sound = []
for s in json.load(open(src)):
    for r in pipe(said(s["text"]), voice=voice, speed=0.97): sound.append(r.audio.numpy())
    sound.append(np.zeros(int(24000 * s["gap"]), dtype=np.float32))
sf.write(out, np.concatenate(sound), 24000)
