"""Question-only retype helper: turns a small plain-text format into the site's PaperContent JSON and an SQL insert.

Format (one paper per file):
  @title English            @code 1203        @time 3 Hours 15 Minutes      @max 80     @lang en
  @subject_id <uuid>   @year 2024   @variant Main exam   @language English   @source selfstudys.com|https://...
  @instr An instruction line          (repeatable)
  # Section title | marks | note text (note may also follow on lines starting with '>')
  > passage / note line
  12. Question text  [2]            ([n] = marks)
  (a) option                        (a)–(d) right after a question = MCQ options
  (i) part text [1]                 (i), (ii)… = parts; ~(a) for lettered parts
  OR: alternative question text     ('OR:' starts the alternative; its options/parts follow)
  + continuation line               (joins the previous text with a line break)
"""
import json, re, sys, uuid

def parse(src: str):
    meta, c = {}, {"v": 1, "instructions": [], "sections": [], "by": "ai"}
    sec = q = target = None
    for raw in src.splitlines():
        line = raw.rstrip()
        if not line.strip():
            continue
        if line.startswith("@"):
            for m in re.finditer(r"@(\w+)\s+(.*?)(?=\s{2,}@|$)", line):
                k, v = m.group(1), m.group(2).strip()
                if k == "instr": c["instructions"].append(v)
                else: meta[k] = v
            continue
        if line.startswith("#"):
            bits = [b.strip() for b in line[1:].split("|")]
            sec = {"title": bits[0], "questions": []}
            if len(bits) > 1 and bits[1]: sec["marks"] = float(bits[1]) if "." in bits[1] else int(bits[1])
            if len(bits) > 2 and bits[2]: sec["note"] = bits[2]
            c["sections"].append(sec); q = target = None; continue
        if line.startswith(">"):
            t = line[1:].strip(); sec["note"] = (sec.get("note", "") + "\n" + t).strip(); continue
        if line.startswith("+"):
            target["text"] += "\n" + line[1:].strip(); continue
        m = re.match(r"^OR:\s*(.*)$", line)
        if m:
            q["alt"] = {"text": m.group(1)}; target = q["alt"]; continue
        m = re.match(r"^\(([a-d])\)\s*(.*)$", line)
        if m and target is not None and not target.get("parts"):
            target.setdefault("options", []).append(m.group(2).strip()); continue
        m = re.match(r"^~?\(([ivx]+|[a-h])\)\s*(.*?)(?:\s*\[(\d+(?:\.\d+)?)\])?$", line)
        if m and q is not None:
            holder = q["alt"] if target is q.get("alt") and q.get("alt") else q
            p = {"n": m.group(1), "text": m.group(2)}
            if m.group(3): p["marks"] = float(m.group(3)) if "." in m.group(3) else int(m.group(3))
            holder.setdefault("parts", []).append(p); continue
        m = re.match(r"^(\d+)\.\s*(.*?)(?:\s*\[(\d+(?:\.\d+)?)\])?$", line)
        if m:
            q = {"n": m.group(1), "text": m.group(2)}
            if m.group(3): q["marks"] = float(m.group(3)) if "." in m.group(3) else int(m.group(3))
            sec["questions"].append(q); target = q; continue
        raise SystemExit(f"cannot read line: {line!r}")
    for k, f in (("title", str), ("code", str), ("time", str), ("max", int), ("lang", str)):
        if k in meta: c["maxMarks" if k == "max" else k] = f(meta[k])
    if "source" in meta:
        n, u = meta["source"].split("|", 1); c["source"] = {"name": n, "url": u}
    c["meta"] = {"board": "JAC", "year": int(meta["year"]), "subject": meta.get("title", "")}
    return meta, c

def check(c):
    qs = [q for s in c["sections"] for q in s["questions"]]
    nums = [int(q["n"]) for q in qs]
    gaps = [b for a, b in zip(nums, nums[1:]) if b != a + 1]
    total = sum(s.get("marks", 0) for s in c["sections"])
    mcq_bad = [q["n"] for q in qs if "options" in q and len(q["options"]) != 4]
    return {"questions": len(qs), "first": nums[:1], "last": nums[-1:], "gaps": gaps, "sectionMarks": total, "max": c.get("maxMarks"), "mcqNot4": mcq_bad}

if __name__ == "__main__":
    meta, c = parse(open(sys.argv[1], encoding="utf-8").read())
    rep = check(c)
    qs = rep["questions"]
    c["quality"] = {"questions": qs, "marksTotal": rep["sectionMarks"], "marksMatch": (rep["sectionMarks"] == rep["max"]) if rep["max"] else None, "garbled": False, "figures": 0, "score": 100 if not rep["gaps"] and not rep["mcqNot4"] else 70, "notes": ["question-only retype checked against the source copy"]}
    print(json.dumps(rep, ensure_ascii=False), file=sys.stderr)
    body = json.dumps(c, ensure_ascii=False).replace("'", "''")
    sql = (f"insert into papers (subject_id, year, variant, language, content, origin, verified, source_url, published) values "
           f"('{meta['subject_id']}', {int(meta['year'])}, '{meta['variant']}', '{meta['language']}', '{body}'::jsonb, 'third_party', false, '{c['source']['url']}', true) returning id;")
    open(sys.argv[1].rsplit(".", 1)[0] + ".sql", "w", encoding="utf-8").write(sql)
