import json, sys
ids = json.load(open(sys.argv[1])) if len(sys.argv) > 1 else {}
P = lambda k: ids.get(k, k)
EXCL = r"(answer[ _-]?key|_AK\.pdf|ans\.pdf|final[ _-]?keys?|syllabus|brochure|poster|notice|sample|mock)"
S = lambda m, sub, pid=None, url=False: {"match": m, "subject": sub, **({"program_id": P(pid)} if pid else {}), **({"on": "url"} if url else {})}
V = lambda m, v=None, year=None, lang=None: {k: x for k, x in {"match": m, "variant": v, "year": year, "language": lang}.items() if x is not None}
bodies = {
 "JEEADV": dict(name="JEE Advanced", short="JEE Advanced", hi="जेईई एडवांस्ड", by="IITs (Joint Admission Board)", web="https://jeeadv.ac.in"),
 "JEEMAIN": dict(name="Joint Entrance Examination (Main)", short="JEE Main", hi="जेईई मेन", by="National Testing Agency", web="https://jeemain.nta.nic.in"),
 "JAM": dict(name="Joint Admission Test for Masters", short="JAM", hi="जैम", by="IITs and IISc", web="https://jam2026.iitb.ac.in"),
 "UCEED": dict(name="Undergraduate Common Entrance Examination for Design", short="UCEED", hi="यूसीड", by="IIT Bombay", web="https://www.uceed.iitb.ac.in"),
 "CEED": dict(name="Common Entrance Examination for Design", short="CEED", hi="सीड", by="IIT Bombay", web="https://www.ceed.iitb.ac.in"),
 "NEST": dict(name="National Entrance Screening Test", short="NEST", hi="नेस्ट", by="NISER Bhubaneswar and UM-DAE CEBS Mumbai", web="https://www.nestexam.in"),
 "IAT": dict(name="IISER Aptitude Test", short="IISER IAT", hi="आइसर एप्टीट्यूड टेस्ट", by="IISERs", web="https://www.iiseradmission.in"),
 "WBJEEB": dict(name="West Bengal Joint Entrance Examinations Board", short="WBJEEB", hi="पश्चिम बंगाल संयुक्त प्रवेश परीक्षा बोर्ड", by="Government of West Bengal", web="https://wbjeeb.nic.in"),
}
# programs: key -> (body, name, sort)
programs = {
 "P_JEEADV": ("JEEADV", "JEE Advanced", 1), "P_JEEMAIN": ("JEEMAIN", "JEE Main", 1), "P_JAM": ("JAM", "JAM", 1),
 "P_UCEED": ("UCEED", "UCEED", 1), "P_CEED": ("CEED", "CEED", 1), "P_NEST": ("NEST", "NEST", 1), "P_IAT": ("IAT", "IISER Aptitude Test (IAT)", 1),
 "W_WBJEE": ("WBJEEB", "WBJEE (Engineering)", 1), "W_JENPAS": ("WBJEEB", "JENPAS (UG) — Nursing, Paramedical & Allied Health", 2),
 "W_JELET": ("WBJEEB", "JELET (Lateral Entry)", 3), "W_JECA": ("WBJEEB", "JECA (MCA)", 4), "W_ANMGNM": ("WBJEEB", "ANM & GNM (Nursing)", 5),
 "W_JEMSCN": ("WBJEEB", "JEMScN (M.Sc. Nursing)", 6), "W_JEPBN": ("WBJEEB", "JEPBN (Post Basic B.Sc. Nursing)", 7),
 "W_PUBDET": ("WBJEEB", "PUBDET (Presidency University UG)", 8), "W_PUMDET": ("WBJEEB", "PUMDET (Presidency University PG)", 9),
}
# subjects to create up front for sources that must not invent subjects (auto_create_subjects = false)
fixed_subjects = {
 "P_JEEMAIN": ["B.E./B.Tech.", "B.Arch.", "B.Planning"],
 "P_JAM": ["Biotechnology", "Chemistry", "Economics", "Geology", "Mathematical Statistics", "Mathematics", "Physics"],
 "P_JEEADV": ["Paper I", "Paper II", "Architecture Aptitude Test (AAT)"],
}
base = dict(mode="file", enabled=True, auto_publish=True, ignore_robots=False, default_variant="Main exam", default_language="English", program_rules=[], variant_rules=[], subject_rules=[], max_pages=1, auto_create_subjects=True)
sources = []
sources.append({**base, "body": "JEEADV", "name": "JEE Advanced past papers (jeeadv.ac.in)", "url": "https://jeeadv.ac.in/archive.html",
  "link_pattern": r"/past_qps/[^/]+\.pdf$", "exclude_pattern": EXCL, "default_program_id": P("P_JEEADV"), "auto_create_subjects": False, "min_year": 2007,
  "variant_rules": [V(r"_Hindi\.pdf\b", lang="Hindi")],
  "subject_rules": [S(r"/past_qps/\d{4}_1(_[A-Za-z]+)?\.pdf$", "Paper I", url=True), S(r"/past_qps/\d{4}_2(_[A-Za-z]+)?\.pdf$", "Paper II", url=True), S(r"/past_qps/AAT-\d{4}\.pdf$", "Architecture Aptitude Test (AAT)", url=True)]})
sources.append({**base, "body": "JEEMAIN", "name": "JEE Main question papers (NTA)", "url": "https://jeemain.nta.nic.in/",
  "link_pattern": r"\.pdf$", "include_pattern": r"\bShift\s*\d", "exclude_pattern": EXCL, "follow_pattern": r"jeemain\.nta\.nic\.in/20\d\d-archive/?$", "max_pages": 4,
  "default_program_id": P("P_JEEMAIN"), "auto_create_subjects": False, "min_year": 2019,
  # "B Tech 2nd Apr 2026 Shift 1": January sitting = Session 1, April = Session 2; the year is the one in the name
  "variant_rules": [V(r"(\d{1,2})(?:st|nd|rd|th)?\s+Jan\w*\s+(20\d\d)\s+Shift\s*(\d)", "Session 1 · $1 Jan, Shift $3", "$2"),
                    V(r"(\d{1,2})(?:st|nd|rd|th)?\s+Apr\w*\s+(20\d\d)\s+Shift\s*(\d)", "Session 2 · $1 Apr, Shift $3", "$2"),
                    V(r"(\d{1,2})(?:st|nd|rd|th)?\s+([A-Z][a-z]{2})\w*\s+(20\d\d)\s+Shift\s*(\d)", "$1 $2, Shift $4", "$3")],
  "subject_rules": [S(r"^B\.?\s?(E|Tech)\b", "B.E./B.Tech."), S(r"^B\.?\s?Arch", "B.Arch."), S(r"^B\.?\s?Plan", "B.Planning")]})
jam_codes = {"BT": "Biotechnology", "CY": "Chemistry", "EN": "Economics", "GG": "Geology", "MA": "Mathematics", "MS": "Mathematical Statistics", "PH": "Physics"}
sources.append({**base, "body": "JAM", "name": "JAM question papers (IIT, organising institute's site)", "url": "https://jam2026.iitb.ac.in/oldQP.html",
  "link_pattern": r"/files/[A-Z]{2}(20\d\d|_QP)\.pdf$", "exclude_pattern": EXCL, "follow_pattern": r"jam20\d\d\.[a-z]+\.ac\.in/qpnkey\d\d\.html$", "max_pages": 2,
  "default_program_id": P("P_JAM"), "auto_create_subjects": False, "min_year": 2012,
  # this year's papers are named "BT_QP.pdf" on the jam2026 site
  "variant_rules": [V(r"jam(20\d\d)\.[a-z]+\.ac\.in/files/[A-Z]{2}_QP\.pdf", year="$1")],
  "subject_rules": [S(rf"/files/{c}(20\d\d|_QP)\.pdf$", n, url=True) for c, n in jam_codes.items()]})
sources.append({**base, "body": "UCEED", "name": "UCEED question papers (IIT Bombay)", "url": "https://www.uceed.iitb.ac.in/2027/downloads.html",
  "link_pattern": r"/qps/UCEED_?20\d\d_Question_Paper\.pdf$", "exclude_pattern": EXCL, "default_program_id": P("P_UCEED"), "min_year": 2015,
  "variant_rules": [V(r"UCEED_?(20\d\d)_Question_Paper", year="$1")], "subject_rules": [S(r".", "Question Paper", url=True)]})
sources.append({**base, "body": "CEED", "name": "CEED question papers (IIT Bombay)", "url": "https://www.ceed.iitb.ac.in/2027/",
  "link_pattern": r"/downloads/CEED_?20\d\d(_Q[a-z]*_Paper|qp\d?)\.pdf$", "exclude_pattern": EXCL, "default_program_id": P("P_CEED"), "min_year": 2010,
  "variant_rules": [V(r"CEED2016qp1\.pdf", "Rest of India"), V(r"CEED2016qp2\.pdf", "Chennai region"), V(r"CEED_?(20\d\d)", year="$1")],
  "subject_rules": [S(r".", "Question Paper", url=True)]})
sources.append({**base, "body": "NEST", "name": "NEST question papers (nestexam.in)", "url": "https://www.nestexam.in/",
  "link_pattern": r"/qnsans/NEST-[^/]+\.pdf$", "exclude_pattern": EXCL, "default_program_id": P("P_NEST"), "min_year": 2007,
  "variant_rules": [V(r"NEST-(20\d\d)-Session-(\d)\.pdf", "Session $2", "$1"), V(r"NEST-(\d\d)\.pdf", year="20$1")],
  "subject_rules": [S(r".", "Question Paper", url=True)]})
sources.append({**base, "body": "IAT", "name": "IISER Aptitude Test papers (iiseradmission.in)", "url": "https://www.iiseradmission.in/pages/admission/download.html",
  # the list is a page fragment shown inside the site's home page: its links are relative to the home page
  "rewrite_from": r"^(https://www\.iiseradmission\.in)/pages/admission/(assets/pdfs/.+)$", "rewrite_to": "$1/$2",
  "link_pattern": r"^/assets/pdfs/((20\d\d[_-](eng|hindi)[_-]IAT)|((English|Hindi)-Key_IAT-20\d\d))\.pdf$",
  "exclude_pattern": r"(syllabus|brochure|form)", "default_program_id": P("P_IAT"), "min_year": 2017,
  "variant_rules": [V(r"hindi[^/]*IAT", lang="Hindi")], "subject_rules": [S(r".", "Question Paper", url=True)]})
W = lambda k: P(k)
wb_pages = "old-question-paper-wbjee|old-question-papers-jenpas-ug|jelet-old-question-papers|jeca-old-question-papers|anm-gnm-old-question-papers|jemscn-old-question-papers|jepbn-old-question-papers|pubdet-old-question-papers|pumdet-old-question-papers"
UDET = [  # PUBDET / PUMDET names, most specific first
  (r"Life\s*Sc", "Life Sciences"), (r"Phil\w*\W+Socio\w*\W+Perf\w*\W*Arts?|\bPSPA\b", "Philosophy, Sociology and Performing Arts"),
  (r"Phil\w*\W+Socio\w*\s*$", "Philosophy and Sociology"), (r"\bPol\w*\W+Sc", "Political Science"), (r"Applied\s+Eco", "Applied Economics"),
  (r"Health\s+Sciences?", "Health Sciences"), (r"Chemistry\W+Physics\W+Geology", "Chemistry, Physics and Geology"),
  (r"Economics\W+Statistics\W+Mathematics", "Economics, Statistics and Mathematics"), (r"Physics\s*/\s*Astrophysics", "Physics/Astrophysics"),
  (r"^P?U[BM]DET\W*20\d\d\W*(?:Paper\s+[IVX]+\s*)?\(?\s*([A-Za-z][A-Za-z ]*?)\s*\)?$", "$1")]
wsub = []
wsub += [S(r"Physics\W*(and)?\W*Chemistry", "Physics and Chemistry", "W_WBJEE"), S(r"\b(Mathematics|Physics|Chemistry)$", "$1", "W_WBJEE")]
# JENPAS(UG): Paper II is the BHA paper (the 2025 booklet: "Paper-II (For BHA Only)"); earlier, as JENPAUH: Physics & Chemistry, Biology
wsub += [S(r"Physics\W*(and)?\W*Chemistry", "Physics and Chemistry", "W_JENPAS"), S(r"Paper\s+II\b", "Paper II (BHA only)", "W_JENPAS"), S(r"Paper\s+I\b", "Paper I (all courses except BHA)", "W_JENPAS"), S(r"Biology$", "Biology", "W_JENPAS")]
wsub += [S(r"Pharmacy", "Pharmacy", "W_JELET"), S(r"Paper\s+II\b", "Pharmacy", "W_JELET"), S(r"Paper\s+I\b", "Paper I (Engineering & Technology, BSc)", "W_JELET"),
         S(r"(Engg?\.?|Engineering)\s*(&|and)\s*Tech", "Engineering and Technology", "W_JELET"), S(r"\bB\.?\s?Sc(ience)?\b", "BSc", "W_JELET"), S(r"Agriculture$", "Agriculture", "W_JELET"), S(r"Printing$", "Printing", "W_JELET")]
wsub += [S(r"Mathematics$", "Mathematics", "W_JECA"), S(r"Aptitude$", "Aptitude", "W_JECA"), S(r"^JECA\W*20\d\d$", "Question Paper", "W_JECA")]
wsub += [S(r".", "Question Paper", k, url=True) for k in ("W_ANMGNM", "W_JEMSCN", "W_JEPBN")]
for k in ("W_PUBDET", "W_PUMDET"): wsub += [S(m, s, k) for m, s in UDET]
sources.append({**base, "body": "WBJEEB", "name": "WBJEEB old question papers (wbjeeb.nic.in)", "url": "https://wbjeeb.nic.in/old-question-paper-wbjee/",
  "link_pattern": r"\.pdf$", "follow_pattern": rf"wbjeeb\.nic\.in/({wb_pages})/(page/\d+/)?$", "max_pages": 26,
  # a paper row: name | year | file (row text "name · year"); links elsewhere on the page (notices) are not papers
  "row_selector": "tr", "label_selector": "td:first-of-type", "heading_selector": "td:nth-of-type(2)",
  "include_pattern": r"\.pdf\s+(WBJEE|JENPA(S|UH)|J?ELET|JECA|ANM|JEMS[Cc]N|JEPBN|U?BDET|PUBDET|PUMDET)\b.*·\s*(20\d\d)\s+\3$", "exclude_pattern": EXCL, "min_year": 2014,
  "program_rules": [{"match": m, "program_id": W(k)} for m, k in [(r"\bWBJEE\b", "W_WBJEE"), (r"\bJENPA(S|UH)\b", "W_JENPAS"), (r"\bJ?ELET\b", "W_JELET"), (r"\bJECA\b", "W_JECA"),
     (r"\bANM\b", "W_ANMGNM"), (r"\bJEMS[Cc]N\b", "W_JEMSCN"), (r"\bJEPBN\b", "W_JEPBN"), (r"\bP?UBDET\b", "W_PUBDET"), (r"\bPUMDET\b", "W_PUMDET")]],
  # booklets checked: WBJEE, JENPAS(UG), ANM & GNM are printed in English and Bengali; JECA, JELET in English
  "variant_rules": [V(r"Session\W*II\b", "Session II"), V(r"Session\W*I\b", "Session I"),
                    V(r"\b(WBJEE|JENPA(S|UH)|ANM)\b", lang="English + Bengali"), V(r"U[BM]DET\W+20\d\d\W+(Paper\s+[IVX]+\W*)?Bengali\b", lang="Bengali"), V(r"U[BM]DET\W+20\d\d\W+(Paper\s+[IVX]+\W*)?Hindi\b", lang="Hindi")],
  "subject_rules": wsub})
json.dump({"bodies": bodies, "programs": programs, "fixed_subjects": fixed_subjects, "sources": sources}, open("entrance.config.json", "w"), ensure_ascii=False, indent=1)
print(len(sources), sum(len(s["subject_rules"]) for s in sources))
