import json, sys
ids = json.load(open(sys.argv[1])) if len(sys.argv) > 1 else {}
P = lambda k: ids.get(k, k)
progs = [
 ("CCE_PRE","Combined Competitive Exam (Preliminary)","संयुक्त प्रतियोगी परीक्षा (प्रारंभिक)"),
 ("CCE_MAIN","Combined Competitive Exam (Main)","संयुक्त प्रतियोगी परीक्षा (मुख्य)"),
 ("BJS_PRE","Bihar Judicial Service (Preliminary)","बिहार न्यायिक सेवा (प्रारंभिक)"),
 ("BJS_MAIN","Bihar Judicial Service (Main)","बिहार न्यायिक सेवा (मुख्य)"),
 ("AE_CIVIL","Assistant Engineer (Civil)","सहायक अभियंता (असैनिक)"),
 ("AE_MECH","Assistant Engineer (Mechanical)","सहायक अभियंता (यांत्रिक)"),
 ("AE_ELEC","Assistant Engineer (Electrical)","सहायक अभियंता (विद्युत)"),
 ("TRE_1_5","School Teacher (TRE) Class 1–5","विद्यालय अध्यापक (TRE) कक्षा 1–5"),
 ("TRE_6_8","School Teacher (TRE) Class 6–8","विद्यालय अध्यापक (TRE) कक्षा 6–8"),
 ("TRE_9_10","School Teacher (TRE) Class 9–10","विद्यालय अध्यापक (TRE) कक्षा 9–10"),
 ("TRE_11_12","School Teacher (TRE) Class 11–12","विद्यालय अध्यापक (TRE) कक्षा 11–12"),
 ("TRE_6_10","School Teacher (TRE) Class 6–10","विद्यालय अध्यापक (TRE) कक्षा 6–10"),
 ("TRE_COMMON","School Teacher (TRE) — common papers","विद्यालय अध्यापक (TRE) — सामान्य प्रश्नपत्र"),
]
program_rules = [
 {"match": r"Combined \(Preliminary\)", "program_id": P("CCE_PRE")},
 {"match": r"Combined Main|Combined Competitive\s*\(Main\)", "program_id": P("CCE_MAIN")},
 {"match": r"Judicial Services? Main \(Prelims\)|Judicial Services? \(?Prelim", "program_id": P("BJS_PRE")},
 {"match": r"Judicial Services? Main \(Written\)", "program_id": P("BJS_MAIN")},
 {"match": r"ASSISTANT ENGINEER \(CIVIL\)", "program_id": P("AE_CIVIL")},
 {"match": r"ASSISTANT ENGINEER \(MECHANICAL\)", "program_id": P("AE_MECH")},
 {"match": r"ASSISTANT ENGINEER \(ELECTRICAL\)", "program_id": P("AE_ELEC")},
 {"match": r"TRE [123]\.0.*For Class 0?1\s*-\s*0?5\b", "program_id": P("TRE_1_5")},
 {"match": r"TRE [123]\.0.*For Class 0?6\s*-\s*0?8\b", "program_id": P("TRE_6_8")},
 {"match": r"TRE [123]\.0.*For Class 0?9\s*-\s*10\b", "program_id": P("TRE_9_10")},
 {"match": r"TRE [123]\.0.*For Class 11\s*-\s*12\b", "program_id": P("TRE_11_12")},
 {"match": r"TRE [123]\.0.*For Class 0?6\s*-\s*10\b", "program_id": P("TRE_6_10")},
 # TRE 1.0 language and general-studies papers listed by sitting, not by class
 {"match": r"TRE 1\.0.*(Language, Paper-?1|General Studies, Paper-?2)", "program_id": P("TRE_COMMON")},
]
V = lambda m, v, y: {"match": m, "variant": v, "year": y}
variant_rules = [
 # CCE — dates checked: 66th PT 27 Dec 2020 (booklet code "PT-2020"; a re-exam for some centres followed in Feb 2021); 67th PT 8 May 2022 (cancelled) and
 # re-exam 30 Sep 2022; 67th Main GS Dec 2022, optionals Jan 2023; 68th PT 12 Feb 2023, Main 2023; 69th PT 30 Sep 2023,
 # Main 3–21 Jan 2024; 70th PT 13 Dec 2024 + re-exam 4 Jan 2025, Main Apr 2025; 71st PT 13 Sep 2025, Main Apr 2026
 V(r"66th Combined", "66th CCE", 2020),
 V(r"67th Combined \(Preliminary\) Competitive Examination \(Re-?Exam\)", "67th CCE (re-exam)", 2022),
 V(r"67th Combined \(Preliminary\)", "67th CCE", 2022),
 V(r"67th Combined Main", "67th CCE", 2022),
 V(r"67th Combined Competitive\s*\(Main\)", "67th CCE", 2023),
 V(r"68th Combined", "68th CCE", 2023),
 V(r"Integrated 69th Combined", "69th CCE", 2023),
 V(r"69th Combined (Main|Competitive\s*\(Main\))", "69th CCE", 2024),
 V(r"04-01-25", "70th CCE (re-exam)", 2025),
 V(r"13-12-24", "70th CCE", 2024),
 V(r"70th Combined (Main|Competitive\s*\(Main\))", "70th CCE", 2025),
 V(r"Integrated 71st Combined", "71st CCE", 2025),
 V(r"71st Combined (Main|Competitive\s*\(Main\))", "71st CCE", 2026),
 # Judicial: 32nd PT 4 Jun 2023, Main 25–29 Nov 2023
 V(r"32nd Bihar Judicial", "32nd BJS", 2023),
 # Teachers: TRE 1.0 Aug 2023; TRE 2.0 Dec 2023 and TRE 3.0 Jul 2024 (dates in the headings)
 V(r"TRE 1\.0.*1st Sitting", "TRE 1.0 · 1st sitting", 2023), V(r"TRE 1\.0.*2nd Sitting", "TRE 1.0 · 2nd sitting", 2023),
 V(r"TRE 1\.0", "TRE 1.0", 2023),
 {"match": r"TRE 2\.0", "variant": "TRE 2.0"},
 {"match": r"TRE 3\.0", "variant": "TRE 3.0"},
 # Assistant Engineer: 07/2020 written 10–11 Nov 2022; 32–33/2024 18–19 Dec 2024; 29–31/2025 17–19 Jul 2025.
 # 03/2020 written 13–14 Oct 2022; the 2020 advertisements (03, 07–09/2020) were all examined in Oct–Nov 2022
 V(r"Advt\.? No\.?-?\s*07-2020", "Advt. 07/2020", 2022),
 V(r"Advt\.? No\.?-?\s*03-2020", "Advt. 03/2020", 2022),
 V(r"Advt\.? No\.?-?\s*08-2020", "Advt. 08/2020", 2022),
 V(r"Advt\.? No\.?-?\s*09-2020", "Advt. 09/2020", 2022),
 V(r"Advt\.? No\.?-?\s*(32|33)-2024", "Advt. 32–33/2024", 2024),
 V(r"Advt\.? No\.?-?\s*(29|30|31)-2025", "Advt. 29–31/2025", 2025),
]
S = lambda m, sub, pid=None: ({"match": m, "subject": sub, **({"program_id": P(pid)} if pid else {})})
subject_rules = [S(r".", "General Studies", "CCE_PRE")]
for pid in ["CCE_MAIN"]:
  subject_rules += [
    S(r"^(.+?)\W*\(?\b(FAO|CDPO)\)?$", "$1 ($2)", pid),  # "Economics - FAO", "Psychology-CDPO", "Home Science (CDPO)"
    S(r"^Home Science$", "Home Science (CDPO)", pid),   # only CDPO has Home Science (70th lists it twice)
    S(r"^General Studies\W*(Paper)?\W*(II|2)$", "General Studies Paper II", pid),
    S(r"^General Studies\W*(Paper)?\W*(I|1)$", "General Studies Paper I", pid),
    S(r"^Maith[ai]li\b", "Maithili Language and Literature", pid),
    S(r"^(\w+) Language (?:&|and) Literature$", "$1 Language and Literature", pid),
    S(r"^Labou?re? and Social Welfare$", "Labour and Social Welfare", pid),
    S(r"^Pub(?:li|il)c Administration$", "Public Administration", pid),
    S(r"^Political Science and International Relations?$", "Political Science and International Relations", pid),
  ]
subject_rules += [S(r"Evidence and Procedure", "Law of Evidence and Procedure", "BJS_MAIN")]
for pid, disc in [("AE_CIVIL","Civil"),("AE_MECH","Mechanical"),("AE_ELEC","Electrical")]:
  subject_rules += [
    S(r"General English", "Paper I General English", pid),
    S(r"General Hindi", "Paper II General Hindi", pid),
    S(r"General Engineering Science", "Paper IV General Engineering Science", pid),
    S(r"General S\w*dies", "Paper III General Studies", pid),
    S(r"Paper VI\b", f"Paper VI {disc} Engineering", pid),
    S(r"Paper V\b", f"Paper V {disc} Engineering", pid),
  ]
subject_rules += [S(r"^Language", "Language (Paper 1)", "TRE_COMMON"), S(r"^General Studies", "General Studies (Paper 2)", "TRE_COMMON")]
for pid in ["TRE_1_5","TRE_6_8","TRE_9_10","TRE_11_12","TRE_6_10"]:
  subject_rules += [
    S(r"\b(Bangli|Bangla|Bengali)$", "Bengali", pid),
    S(r"\bMusic/Arts?$", "Music/Art", pid),
    S(r"^(?:Language, )?General Studies and (.+)$", "$1", pid),
  ]
source = {
 "name": "BPSC question booklets (CCE, Judicial, AE, Teachers)",
 "url": "https://bpsc.bihar.gov.in/question-booklets/",
 "mode": "file", "adapter": "bpsc", "enabled": True, "max_pages": 1,
 "link_pattern": r"\.pdf$",
 "include_pattern": r"^(Combined Competitive Examinations|Bihar Judicial Service|Teacher Recruitment Examinations|Assistant Engineer Civil)",
 # 70th Main: the compulsory and post-specific (FAO/CDPO) papers are listed again in the optional-subject folder; take them
 # from the compulsory folder only
 "exclude_pattern": r"(answer[ _-]?key|model[ _-]?answer|syllabus|notice)|^(?=.*70th Combined Competitive\s*\(Main\))(?=.*\b(Essay|General Hindi|General studies|FAO|CDPO|Home Science)\b)",
 "default_variant": "Main exam", "default_language": "Hindi + English",
 "auto_publish": True, "auto_create_subjects": True, "ignore_robots": False,
 "program_rules": program_rules, "variant_rules": variant_rules, "subject_rules": subject_rules,
}
json.dump({"programs": progs, "source": source}, open("bpsc.config.json","w"), ensure_ascii=False, indent=1)
print(len(program_rules), len(variant_rules), len(subject_rules))
