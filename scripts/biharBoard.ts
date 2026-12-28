// Bihar Board papers on bsebstudy.com (PYQ Online), checked one by one on 28 Dec 2026: every cover was read, and the page count
// printed on it was compared with the pages in the file. The site's own names are wrong in places (a 2020 "Set 112 C" is Set 212 C).
// Left out: papers the site typed itself (some say "Missing Question"), sent-up, model and practical papers, second copies,
// and papers with question pages missing.
const LIST = `
9-english-113-2026 Class 9 | English | Main exam | 2026 | English
9-hindi-mt-101-2026 Class 9 | Hindi | Main exam | 2026 | Hindi
9-mathematics-110-2026 Class 9 | Mathematics | Main exam | 2026 | Hindi + English
9-sanskrit-sil-105-2026 Class 9 | Sanskrit | Main exam | 2026 | Sanskrit
9-science-112-2026 Class 9 | Science | Main exam | 2026 | Hindi + English
9-social-science-111-2026 Class 9 | Social Science | Main exam | 2026 | Hindi + English
10-english-compulsory-1010-2015 Class 10 | English | Main exam · Code 1010 | 2015 | English
10-english-810-2016 Class 10 | English | Main exam · Code 810 | 2016 | English
10-english-201-2017 Class 10 | English | Main exam · Code 201 | 2017 | English
10-english-213-2018 Class 10 | English | Main exam · Code 213 | 2018 | English
10-english-213-f-2019 Class 10 | English | Main exam · Set 213 F | 2019 | English
10-english-213-g-2019 Class 10 | English | Main exam · Set 213 G | 2019 | English
10-english-113-set-h-2020 Class 10 | English | Main exam · Set 113 H | 2020 | English
10-english-213-d-2020 Class 10 | English | Main exam · Set 213 D | 2020 | English
10-english-113-set-a-2021 Class 10 | English | Main exam · Set 113 A | 2021 | English
10-english-113-set-h-2022 Class 10 | English | Main exam · Set 113 H | 2022 | English
10-english-compulsory-213-c-2022 Class 10 | English | Main exam · Set 213 C | 2022 | English
10-english-113-set-b-2024 Class 10 | English | Main exam · Set 113 B | 2024 | English
10-english-213-set-e-2024 Class 10 | English | Main exam · Set 213 E | 2024 | English
10-english-supplementary-113-set-c-2024 Class 10 | English | Supplementary (Compartment) exam · Set 113 C | 2024 | English
10-english-113-set-e-2025 Class 10 | English | Main exam · Set 113 E | 2025 | English
10-english-113-set-j-2025 Class 10 | English | Main exam · Set 113 J | 2025 | English
10-english-113-set-a-2026 Class 10 | English | Main exam · Set 113 A | 2026 | English
10-english-113-set-d-2026 Class 10 | English | Main exam · Set 113 D | 2026 | English
10-english-113-set-e-2026 Class 10 | English | Main exam · Set 113 E | 2026 | English
10-english-113-set-j-2026 Class 10 | English | Main exam · Set 113 J | 2026 | English
10-english-213-set-d-2026 Class 10 | English | Main exam · Set 213 D | 2026 | English
10-english-213-set-g-2026 Class 10 | English | Main exam · Set 213 G | 2026 | English
10-hindi-801-2016 Class 10 | Hindi | Main exam · Code 801 | 2016 | Hindi
10-hindi-211-2017 Class 10 | Hindi | Main exam · Code 211 | 2017 | Hindi
10-hindi-101-b-2019 Class 10 | Hindi | Main exam · Set 101 B | 2019 | Hindi
10-hindi-101-f-2020 Class 10 | Hindi | Main exam · Set 101 F | 2020 | Hindi
10-hindi-201-d-2020 Class 10 | Hindi | Main exam · Set 201 D | 2020 | Hindi
10-hindi-mt-101-set-b-2022 Class 10 | Hindi | Main exam · Set 101 B | 2022 | Hindi
10-hindi-mt-201-c-2022 Class 10 | Hindi | Main exam · Set 201 C | 2022 | Hindi
10-hindi-mt-101-set-e-2024 Class 10 | Hindi | Main exam · Set 101 E | 2024 | Hindi
10-hindi-mt-supplementary-101-set-h-2024 Class 10 | Hindi | Supplementary (Compartment) exam · Set 101 H | 2024 | Hindi
10-hindi-mt-101-set-c-2025 Class 10 | Hindi | Main exam · Set 101 C | 2025 | Hindi
10-hindi-mt-101-set-f-2025 Class 10 | Hindi | Main exam · Set 101 F | 2025 | Hindi
10-hindi-mt-101-set-h-2025 Class 10 | Hindi | Main exam · Set 101 H | 2025 | Hindi
10-hindi-mt-101-set-i-2025 Class 10 | Hindi | Main exam · Set 101 I | 2025 | Hindi
10-hindi-mt-201-set-a-2025 Class 10 | Hindi | Main exam · Set 201 A | 2025 | Hindi
10-hindi-mt-201-set-c-2025 Class 10 | Hindi | Main exam · Set 201 C | 2025 | Hindi
10-hindi-mt-201-set-f-2025 Class 10 | Hindi | Main exam · Set 201 F | 2025 | Hindi
10-hindi-mt-101-set-a-2026 Class 10 | Hindi | Main exam · Set 101 A | 2026 | Hindi
10-hindi-mt-101-set-d-2026 Class 10 | Hindi | Main exam · Set 101 D | 2026 | Hindi
10-hindi-mt-201-set-d-2026 Class 10 | Hindi | Main exam · Set 201 D | 2026 | Hindi
10-hindi-mt-201-set-h-2026 Class 10 | Hindi | Main exam · Set 201 H | 2026 | Hindi
10-hindi-nlh-sil-1007-2015 Class 10 | Hindi (Second Language) | Main exam · Code 1007 | 2015 | Hindi
10-hindi-nlh-206-2018 Class 10 | Hindi (Second Language) | Main exam · Code 206 | 2018 | Hindi
10-nlh-hindi-sil-106-set-a-2019 Class 10 | Hindi (Second Language) | Main exam · Set 106 A | 2019 | Hindi
10-sil-hindi-nlh-206-2024 Class 10 | Hindi (Second Language) | Main exam · Set 206 B | 2024 | Hindi
10-sil-hindi-nlh-106-set-f-2026 Class 10 | Hindi (Second Language) | Main exam · Set 106 F | 2026 | Hindi
10-hindi-sil-nlh-206-set-c-2026 Class 10 | Hindi (Second Language) | Main exam · Set 206 C | 2026 | Hindi
10-hindi-sil-nlh-206-set-d-2026 Class 10 | Hindi (Second Language) | Main exam · Set 206 D | 2026 | Hindi
10-hindi-sil-nlh-206-set-e-2026 Class 10 | Hindi (Second Language) | Main exam · Set 206 E | 2026 | Hindi
10-hindi-sil-nlh-206-set-h-2026 Class 10 | Hindi (Second Language) | Main exam · Set 206 H | 2026 | Hindi
10-hindi-sil-nlh-206-seti-2026 Class 10 | Hindi (Second Language) | Main exam · Set 206 I | 2026 | Hindi
10-maithili-mt-104-set-h-2025 Class 10 | Maithili | Main exam · Set 104 H | 2025 | Maithili
10-mathematics-1013-2015 Class 10 | Mathematics | Main exam · Code 1013 | 2015 | Hindi + English
10-mathematics-202-2017 Class 10 | Mathematics | Main exam · Code 202 | 2017 | Hindi + English
10-mathematics-210-2018 Class 10 | Mathematics | Main exam · Code 210 | 2018 | Hindi + English
10-mathematics-110-b-2019 Class 10 | Mathematics | Main exam · Set 110 B | 2019 | Hindi + English
10-mathematics-110-set-c-2019 Class 10 | Mathematics | Main exam · Set 110 C | 2019 | Hindi + English
10-mathematics-110-g-2020 Class 10 | Mathematics | Main exam · Set 110 G | 2020 | Hindi + English
10-mathematics-210-g-2020 Class 10 | Mathematics | Main exam · Set 210 G | 2020 | Hindi + English
10-mathematics-110-set-1-2022 Class 10 | Mathematics | Main exam · Set 110 I | 2022 | Hindi + English
10-mathematics-110-set-j-2024 Class 10 | Mathematics | Main exam · Set 110 J | 2024 | Hindi + English
10-mathematics-210-set-e-2024 Class 10 | Mathematics | Main exam · Set 210 E | 2024 | Hindi + English
10-mathematics-supplementary-110-set-c-2024 Class 10 | Mathematics | Supplementary (Compartment) exam · Set 110 C | 2024 | Hindi + English
10-mathematics-110-set-b-2025 Class 10 | Mathematics | Main exam · Set 110 B | 2025 | Hindi + English
10-mathematics-110-set-f-2025 Class 10 | Mathematics | Main exam · Set 110 F | 2025 | Hindi + English
10-mathematics-110-set-h-2025 Class 10 | Mathematics | Main exam · Set 110 H | 2025 | Hindi + English
10-mathematics-110-set-1-2025 Class 10 | Mathematics | Main exam · Set 110 I | 2025 | Hindi + English
10-mathematics-110-set-j-2025 Class 10 | Mathematics | Main exam · Set 110 J | 2025 | Hindi + English
10-mathematics-210-set-a-2025 Class 10 | Mathematics | Main exam · Set 210 A | 2025 | Hindi + English
10-mathematics-110-set-d-2026 Class 10 | Mathematics | Main exam · Set 110 D | 2026 | Hindi + English
10-mathematics-110-set-e-2026 Class 10 | Mathematics | Main exam · Set 110 E | 2026 | Hindi + English
10-mathematics-110-seti-2026 Class 10 | Mathematics | Main exam · Set 110 I | 2026 | Hindi + English
10-mathematics-210-set-f-2026 Class 10 | Mathematics | Main exam · Set 210 F | 2026 | Hindi + English
10-mathematics-210-set-h-2026 Class 10 | Mathematics | Main exam · Set 210 H | 2026 | Hindi + English
10-mathematics-210-seti-2026 Class 10 | Mathematics | Main exam · Set 210 I | 2026 | Hindi + English
10-sanskrit-805-2016 Class 10 | Sanskrit | Main exam · Code 805 | 2016 | Sanskrit
10-sanskrit-222-2017 Class 10 | Sanskrit | Main exam · Code 222 | 2017 | Sanskrit
10-sanskrit-sil-105-c-2019 Class 10 | Sanskrit | Main exam · Set 105 C | 2019 | Sanskrit
10-sanskrit-105-1-2020 Class 10 | Sanskrit | Main exam · Code 105 | 2020 | Sanskrit
10-sanskrit-205-b-2020 Class 10 | Sanskrit | Main exam · Set 205 B | 2020 | Sanskrit
10-sanskrit-sil-205-j-2022 Class 10 | Sanskrit | Main exam · Set 205 J | 2022 | Sanskrit
10-sanskrit-sil-105-set-d-2024 Class 10 | Sanskrit | Main exam · Set 105 D | 2024 | Sanskrit
10-sanskrit-sil-205-set-e-2024 Class 10 | Sanskrit | Main exam · Set 205 E | 2024 | Sanskrit
10-sanskrit-sil-supplementary-105-set-h-2024 Class 10 | Sanskrit | Supplementary (Compartment) exam · Set 105 H | 2024 | Sanskrit
10-sanskrit-sil-105-set-b-2025 Class 10 | Sanskrit | Main exam · Set 105 B | 2025 | Sanskrit
10-sanskrit-sil-105-set-e-2025 Class 10 | Sanskrit | Main exam · Set 105 E | 2025 | Sanskrit
10-sanskrit-sil-105-set-h-2025 Class 10 | Sanskrit | Main exam · Set 105 H | 2025 | Sanskrit
10-sanskrit-sil-205-set-a-2025 Class 10 | Sanskrit | Main exam · Set 205 A | 2025 | Sanskrit
10-sanskrit-sil-105-set-a-2026 Class 10 | Sanskrit | Main exam · Set 105 A | 2026 | Sanskrit
10-sanskrit-sil-105-set-d-2026 Class 10 | Sanskrit | Main exam · Set 105 D | 2026 | Sanskrit
10-sanskrit-sil-105-set-e-2026 Class 10 | Sanskrit | Main exam · Set 105 E | 2026 | Sanskrit
10-sanskrit-sil-205-set-h-2026 Class 10 | Sanskrit | Main exam · Set 205 H | 2026 | Sanskrit
10-science-1011-2015 Class 10 | Science | Main exam · Code 1011 | 2015 | Hindi + English
10-science-204-2017 Class 10 | Science | Main exam · Code 204 | 2017 | Hindi + English
10-science-112-2018 Class 10 | Science | Main exam · Code 112 | 2018 | Hindi + English
10-science-212-2018 Class 10 | Science | Main exam · Code 212 | 2018 | Hindi + English
10-science-112-set-1-2019 Class 10 | Science | Main exam · Set 112 I | 2019 | Hindi + English
10-science-212-d-2019 Class 10 | Science | Main exam · Set 212 D | 2019 | Hindi + English
10-science-112-j-2020 Class 10 | Science | Main exam · Set 112 J | 2020 | Hindi + English
10-science-212-set-b-2020 Class 10 | Science | Main exam · Set 212 B | 2020 | Hindi + English
10-science-112-c-2020 Class 10 | Science | Main exam · Set 212 C | 2020 | Hindi + English
10-science-212-set-g-2023 Class 10 | Science | Main exam · Set 212 G | 2023 | Hindi + English
10-science-112-seti-2024 Class 10 | Science | Main exam · Set 112 I | 2024 | Hindi + English
10-science-212-set-g-2024 Class 10 | Science | Main exam · Set 212 G | 2024 | Hindi + English
10-science-supplementary-112-set-c-2024 Class 10 | Science | Supplementary (Compartment) exam · Set 112 C | 2024 | Hindi + English
10-science-112-set-d-2025 Class 10 | Science | Main exam · Set 112 D | 2025 | Hindi + English
10-science-112-set-e-2025 Class 10 | Science | Main exam · Set 112 E | 2025 | Hindi + English
10-science-112-set-g-2025 Class 10 | Science | Main exam · Set 112 G | 2025 | Hindi + English
10-science-212-set-a-2025 Class 10 | Science | Main exam · Set 212 A | 2025 | Hindi + English
10-science-212-set-f-2025 Class 10 | Science | Main exam · Set 212 F | 2025 | Hindi + English
10-science-112-set-a-2026 Class 10 | Science | Main exam · Set 112 A | 2026 | Hindi + English
10-science-112-set-d-2026 Class 10 | Science | Main exam · Set 112 D | 2026 | Hindi + English
10-science-112-set-e-2026 Class 10 | Science | Main exam · Set 112 E | 2026 | Hindi + English
10-science-212-set-a-2026 Class 10 | Science | Main exam · Set 212 A | 2026 | Hindi + English
10-science-212-set-c-2026 Class 10 | Science | Main exam · Set 212 C | 2026 | Hindi + English
10-science-212-set-d-2026 Class 10 | Science | Main exam · Set 212 D | 2026 | Hindi + English
10-science-212-set-e-2026 Class 10 | Science | Main exam · Set 212 E | 2026 | Hindi + English
10-science-212-set-g-2026 Class 10 | Science | Main exam · Set 212 G | 2026 | Hindi + English
10-science-212-set-h-2026 Class 10 | Science | Main exam · Set 212 H | 2026 | Hindi + English
10-social-science-1012-2015 Class 10 | Social Science | Main exam · Code 1012 | 2015 | Hindi + English
10-social-science-203-2017 Class 10 | Social Science | Main exam · Code 203 | 2017 | Hindi + English
10-social-science-211-2018 Class 10 | Social Science | Main exam · Code 211 | 2018 | Hindi + English
10-social-science-111-set-h-2019 Class 10 | Social Science | Main exam · Set 111 H | 2019 | Hindi + English
10-social-science-211-a-2019 Class 10 | Social Science | Main exam · Set 211 A | 2019 | Hindi + English
10-social-science-111-h-2020 Class 10 | Social Science | Main exam · Set 111 H | 2020 | Hindi + English
10-social-science-111-set-d-2022 Class 10 | Social Science | Main exam · Set 111 D | 2022 | Hindi + English
10-social-science-111-set-a-2024 Class 10 | Social Science | Main exam · Set 111 A | 2024 | Hindi + English
10-social-science-211-set-g-2024 Class 10 | Social Science | Main exam · Set 211 G | 2024 | Hindi + English
10-social-science-supplementary-111-set-c-2024 Class 10 | Social Science | Supplementary (Compartment) exam · Set 111 C | 2024 | Hindi + English
10-social-science-111-set-b-2025 Class 10 | Social Science | Main exam · Set 111 B | 2025 | Hindi + English
10-social-science-111-set-f-2025 Class 10 | Social Science | Main exam · Set 111 F | 2025 | Hindi + English
10-social-science-111-set-g-2025 Class 10 | Social Science | Main exam · Set 111 G | 2025 | Hindi + English
10-social-science-111-seti-2025 Class 10 | Social Science | Main exam · Set 111 I | 2025 | Hindi + English
10-social-science-211-set-a-2025 Class 10 | Social Science | Main exam · Set 211 A | 2025 | Hindi + English
10-social-science-111-set-a-2026 Class 10 | Social Science | Main exam · Set 111 A | 2026 | Hindi + English
10-social-science-111-set-d-2026 Class 10 | Social Science | Main exam · Set 111 D | 2026 | Hindi + English
10-social-science-111-set-e-2026 Class 10 | Social Science | Main exam · Set 111 E | 2026 | Hindi + English
10-social-science-211-set-a-2026 Class 10 | Social Science | Main exam · Set 211 A | 2026 | Hindi + English
10-social-science-211-set-d-2026 Class 10 | Social Science | Main exam · Set 211 D | 2026 | Hindi + English
10-social-science-211-set-e-2026 Class 10 | Social Science | Main exam · Set 211 E | 2026 | Hindi + English
10-social-science-211-set-g-2026 Class 10 | Social Science | Main exam · Set 211 G | 2026 | Hindi + English
10-social-science-211-set-h-2026 Class 10 | Social Science | Main exam · Set 211 H | 2026 | Hindi + English
10-urdu-mt-1002-2015 Class 10 | Urdu | Main exam · Code 1002 | 2015 | Urdu
10-urdu-mt-103-2018 Class 10 | Urdu | Main exam · Code 103 | 2018 | Urdu
10-urdu-203-2018 Class 10 | Urdu | Main exam · Code 203 | 2018 | Urdu
10-urdu-mt-103-set-b-2023 Class 10 | Urdu | Main exam · Set 103 B | 2023 | Urdu
10-urdu-mt-103-set-j-2024 Class 10 | Urdu | Main exam · Set 103 J | 2024 | Urdu
10-urdu-mt-103-set-f-2026 Class 10 | Urdu | Main exam · Set 103 F | 2026 | Urdu
10-urdu-mt-203-set-d-2026 Class 10 | Urdu | Main exam · Set 203 D | 2026 | Urdu
10-urdu-mt-203-set-h-2026 Class 10 | Urdu | Main exam · Set 203 H | 2026 | Urdu
10-urdu-mt-203-set-j-2026 Class 10 | Urdu | Main exam · Set 203 J | 2026 | Urdu
11-biology-119-2026 Class 11 | Biology | Main exam | 2026 | Hindi + English
11-chemistry-118-2024 Class 11 | Chemistry | Main exam | 2024 | Hindi + English
11-chemistry-118-2025 Class 11 | Chemistry | Main exam | 2025 | Hindi + English
11-chemistry-118-2026 Class 11 | Chemistry | Main exam | 2026 | Hindi + English
11-english-105-124-205-223-305-330-2024 Class 11 | English | Main exam | 2024 | English
11-english-105-124-205-223-305-330-2025 Class 11 | English | Main exam | 2025 | English
11-english-105-124-205-223-305-330-2026 Class 11 | English | Main exam | 2026 | English
11-geography-323-2024 Class 11 | Geography | Main exam | 2024 | Hindi + English
11-geography-323-2026 Class 11 | Geography | Main exam | 2026 | Hindi + English
11-hindi-106-206-306-2024 Class 11 | Hindi | Main exam | 2024 | Hindi
11-hindi-106-206-306-2025 Class 11 | Hindi | Main exam | 2025 | Hindi
11-hindi-106-206-306-2026 Class 11 | Hindi | Main exam | 2026 | Hindi
11-history-321-2024 Class 11 | History | Main exam | 2024 | Hindi + English
11-mathematics-121-327-2025 Class 11 | Mathematics | Main exam | 2025 | Hindi + English
11-physics-117-2025 Class 11 | Physics | Main exam | 2025 | Hindi + English
11-physics-117-2026 Class 11 | Physics | Main exam | 2026 | Hindi + English
11-political-science-322-2024 Class 11 | Political Science | Main exam | 2024 | Hindi + English
11-political-science-322-2026 Class 11 | Political Science | Main exam | 2026 | Hindi + English
11-urdu-107-207-307-503-2026 Class 11 | Urdu | Main exam | 2026 | Urdu
12-accountancy-220-set-j-2024 Class 12 | Accountancy | Main exam · Set 220 J | 2024 | Hindi + English
12-accountancy-220-set-j-2025 Class 12 | Accountancy | Main exam · Set 220 J | 2025 | Hindi + English
12-english-102-202-2018 Class 12 | Alternative English | Main exam · Science and Commerce · Code 102 | 2018 | English
12-english-102-202-1-2019 Class 12 | Alternative English | Main exam · Science and Commerce · Code 102 | 2019 | English
12-english-102-202-c-2019 Class 12 | Alternative English | Main exam · Science and Commerce · Set 102 C | 2019 | English
12-english-102-202-f-2019 Class 12 | Alternative English | Main exam · Science and Commerce · Set 102 F | 2019 | English
12-mb-alternative-english-102-202-set-b-2020 Class 12 | Alternative English | Main exam · Science and Commerce · Set 102 B | 2020 | English
12-biology-119-2018 Class 12 | Biology | Main exam · Code 119 | 2018 | Hindi + English
12-biology-119-set-b-2019 Class 12 | Biology | Main exam · Set 119 B | 2019 | Hindi + English
12-biology-119-set-d-2021 Class 12 | Biology | Main exam · Set 119 D | 2021 | Hindi + English
12-biology-119-e-2021 Class 12 | Biology | Main exam · Set 119 E | 2021 | Hindi + English
12-biology-119-g-2021 Class 12 | Biology | Main exam · Set 119 G | 2021 | Hindi + English
12-biology-119-h-2021 Class 12 | Biology | Main exam · Set 119 H | 2021 | Hindi + English
12-biology-119-set-e-2024 Class 12 | Biology | Main exam · Set 119 E | 2024 | Hindi + English
12-biology-118-set-f-2024 Class 12 | Biology | Main exam · Set 119 F | 2024 | Hindi + English
12-biology-119-set-b-2025 Class 12 | Biology | Main exam · Set 119 B | 2025 | Hindi + English
12-biology-119-set-f-2025 Class 12 | Biology | Main exam · Set 119 F | 2025 | Hindi + English
12-biology-119-set-b-2026 Class 12 | Biology | Main exam · Set 119 B | 2026 | Hindi + English
12-biology-119-set-d-2026 Class 12 | Biology | Main exam · Set 119 D | 2026 | Hindi + English
12-biology-119-set-g-2026 Class 12 | Biology | Main exam · Set 119 G | 2026 | Hindi + English
12-biology-119-set-h-2026 Class 12 | Biology | Main exam · Set 119 H | 2026 | Hindi + English
12-biology-119-seti-2026 Class 12 | Biology | Main exam · Set 119 I | 2026 | Hindi + English
12-business-studies-217-1-2021 Class 12 | Business Studies | Main exam · Code 217 | 2021 | Hindi + English
12-business-studies-217-set-b-2024 Class 12 | Business Studies | Main exam · Set 217 B | 2024 | Hindi + English
12-business-studies-217-set-e-2024 Class 12 | Business Studies | Main exam · Set 217 E | 2024 | Hindi + English
12-business-studies-217-set-1-2025 Class 12 | Business Studies | Main exam · Set 217 I | 2025 | Hindi + English
12-business-studies-217-set-j-2026 Class 12 | Business Studies | Main exam · Set 217 J | 2026 | Hindi + English
12-chemistry-118-2018 Class 12 | Chemistry | Main exam · Code 118 | 2018 | Hindi + English
12-chemistry-118-set-b-2019 Class 12 | Chemistry | Main exam · Set 118 B | 2019 | Hindi + English
12-chemistry-118-d-2019 Class 12 | Chemistry | Main exam · Set 118 D | 2019 | Hindi + English
12-chemistry-118-f-2019 Class 12 | Chemistry | Main exam · Set 118 F | 2019 | Hindi + English
12-chemistry-118-h-2019 Class 12 | Chemistry | Main exam · Set 118 H | 2019 | Hindi + English
12-chemistry-118-set-g-2020 Class 12 | Chemistry | Main exam · Set 118 G | 2020 | Hindi + English
12-chemistry-118-set-b-2021 Class 12 | Chemistry | Main exam · Set 118 B | 2021 | Hindi + English
12-chemistry-118-seti-2021 Class 12 | Chemistry | Main exam · Set 118 I | 2021 | Hindi + English
12-chemistry-118-e-2022 Class 12 | Chemistry | Main exam · Set 118 E | 2022 | Hindi + English
12-chemistry-118-f-2023 Class 12 | Chemistry | Main exam · Set 118 F | 2023 | Hindi + English
12-chemistry-118-set-d-2024 Class 12 | Chemistry | Main exam · Set 118 D | 2024 | Hindi + English
12-chemistry-118-set-g-2024 Class 12 | Chemistry | Main exam · Set 118 G | 2024 | Hindi + English
12-chemistry-118-set-d-2025 Class 12 | Chemistry | Main exam · Set 118 D | 2025 | Hindi + English
12-chemistry-118-set-h-2025 Class 12 | Chemistry | Main exam · Set 118 H | 2025 | Hindi + English
12-chemistry-118-set-a-2026 Class 12 | Chemistry | Main exam · Set 118 A | 2026 | Hindi + English
12-chemistry-118-set-c-2026 Class 12 | Chemistry | Main exam · Set 118 C | 2026 | Hindi + English
12-chemistry-118-set-d-2026 Class 12 | Chemistry | Main exam · Set 118 D | 2026 | Hindi + English
12-chemistry-118-set-e-2026 Class 12 | Chemistry | Main exam · Set 118 E | 2026 | Hindi + English
12-chemistry-118-set-f-2026 Class 12 | Chemistry | Main exam · Set 118 F | 2026 | Hindi + English
12-chemistry-118-set-h-2026 Class 12 | Chemistry | Main exam · Set 118 H | 2026 | Hindi + English
12-chemistry-118-seti-2026 Class 12 | Chemistry | Main exam · Set 118 I | 2026 | Hindi + English
12-chemistry-118-set-j-2026 Class 12 | Chemistry | Main exam · Set 118 J | 2026 | Hindi + English
12-computer-science-122-221-328-set-b-2025 Class 12 | Computer Science | Main exam · Set 122 B | 2025 | Hindi + English
12-economics-326-set-b-2021 Class 12 | Economics | Main exam · Arts · Set 326 B | 2021 | Hindi + English
12-economics-326-set-g-2024 Class 12 | Economics | Main exam · Arts · Set 326 G | 2024 | Hindi + English
12-economics-326-set-d-2025 Class 12 | Economics | Main exam · Arts · Set 326 D | 2025 | Hindi + English
12-economics-219-set-j-2025 Class 12 | Economics | Main exam · Commerce · Set 219 J | 2025 | Hindi + English
12-english-105-205-2018 Class 12 | English | Main exam · Science and Commerce · Code 105 | 2018 | English
12-english-105-205-e-2019 Class 12 | English | Main exam · Science and Commerce · Set 105 E | 2019 | English
12-english-105-205-h-2019 Class 12 | English | Main exam · Science and Commerce · Set 105 H | 2019 | English
12-english-105-205-set-j-2020 Class 12 | English | Main exam · Science and Commerce · Set 105 J | 2020 | English
12-english-305-set-b-2021 Class 12 | English | Main exam · Arts · Set 305 B | 2021 | English
12-english-compulsory-305-f-2021 Class 12 | English | Main exam · Arts · Set 305 F | 2021 | English
12-english-compulsory-105-205-b-2021 Class 12 | English | Main exam · Science and Commerce · Set 105 B | 2021 | English
12-english-105-205-set-e-2021 Class 12 | English | Main exam · Science and Commerce · Set 105 E | 2021 | English
12-english-compulsory-105-205-j-2021 Class 12 | English | Main exam · Science and Commerce · Set 105 J | 2021 | English
12-english-compulsory-105-124-205-223-e-2022 Class 12 | English | Main exam · Science and Commerce · Set 105 E | 2022 | English
12-english-305-330-set-e-2024 Class 12 | English | Main exam · Arts · Set 305 E | 2024 | English
12-english-105-124-205-223-set-b-2024 Class 12 | English | Main exam · Science and Commerce · Set 105 B | 2024 | English
12-english-105-set-e-2024 Class 12 | English | Main exam · Science and Commerce · Set 105 E | 2024 | English
12-english-305-330-set-f-2025 Class 12 | English | Main exam · Arts · Set 305 F | 2025 | English
12-english-305-330-set-h-2025 Class 12 | English | Main exam · Arts · Set 305 H | 2025 | English
12-english-305-330-seti-2025 Class 12 | English | Main exam · Arts · Set 305 I | 2025 | English
12-english-105-124-205-223-set-a-2025 Class 12 | English | Main exam · Science and Commerce · Set 105 A | 2025 | English
12-english-105-124-205-223-set-d-2025 Class 12 | English | Main exam · Science and Commerce · Set 105 D | 2025 | English
12-english-105-124-205-223-set-1-2025 Class 12 | English | Main exam · Science and Commerce · Set 105 I | 2025 | English
12-english-305-330-set-a-2026 Class 12 | English | Main exam · Arts · Set 305 A | 2026 | English
12-english-305-330-set-c-2026 Class 12 | English | Main exam · Arts · Set 305 C | 2026 | English
12-english-305-330-set-e-2026 Class 12 | English | Main exam · Arts · Set 305 E | 2026 | English
12-english-105-124-205-223-set-a-2026 Class 12 | English | Main exam · Science and Commerce · Set 105 A | 2026 | English
12-english-105-124-205-223-set-b-2026 Class 12 | English | Main exam · Science and Commerce · Set 105 B | 2026 | English
12-english-105-124-205-223-set-c-2026 Class 12 | English | Main exam · Science and Commerce · Set 105 C | 2026 | English
12-english-105-124-205-223-set-d-2026 Class 12 | English | Main exam · Science and Commerce · Set 105 D | 2026 | English
12-english-105-124-205-223-set-g-2026 Class 12 | English | Main exam · Science and Commerce · Set 105 G | 2026 | English
12-english-105-124-205-223-set-h-2026 Class 12 | English | Main exam · Science and Commerce · Set 105 H | 2026 | English
12-english-105-124-205-223-seti-2026 Class 12 | English | Main exam · Science and Commerce · Set 105 I | 2026 | English
12-english-105-124-205-223-set-j-2026 Class 12 | English | Main exam · Science and Commerce · Set 105 J | 2026 | English
12-entrepreneurship-218-j-2021 Class 12 | Entrepreneurship | Main exam · Set 218 J | 2021 | Hindi + English
12-entrepreneurship-elective-218-f-2023 Class 12 | Entrepreneurship | Main exam · Set 218 I | 2023 | Hindi + English
12-entrepreneurship-218-set-g-2024 Class 12 | Entrepreneurship | Main exam · Set 218 G | 2024 | Hindi + English
12-entrepreneurship-218-set-f-2025 Class 12 | Entrepreneurship | Main exam · Set 218 F | 2025 | Hindi + English
12-entrepreneurship-218-set-c-2026 Class 12 | Entrepreneurship | Main exam · Set 218 C | 2026 | Hindi + English
12-geography-323-set-c-2024 Class 12 | Geography | Main exam · Set 323 C | 2024 | Hindi + English
12-geography-323-set-f-2025 Class 12 | Geography | Main exam · Set 323 F | 2025 | Hindi + English
12-geography-323-set-g-2025 Class 12 | Geography | Main exam · Set 323 G | 2025 | Hindi + English
12-geography-323-set-h-2025 Class 12 | Geography | Main exam · Set 323 H | 2025 | Hindi + English
12-geography-323-set-a-2026 Class 12 | Geography | Main exam · Set 323 A | 2026 | Hindi + English
12-geography-323-set-e-2026 Class 12 | Geography | Main exam · Set 323 E | 2026 | Hindi + English
12-geography-323-seti-2026 Class 12 | Geography | Main exam · Set 323 I | 2026 | Hindi + English
12-hindi-compulsory-306-c-2021 Class 12 | Hindi | Main exam · Arts · Set 306 C | 2021 | Hindi
12-hindi-compulsory-306-f-2021 Class 12 | Hindi | Main exam · Arts · Set 306 F | 2021 | Hindi
12-hindi-306-set-j-2021 Class 12 | Hindi | Main exam · Arts · Set 306 J | 2021 | Hindi
12-hindi-compulsory-106-206-b-2021 Class 12 | Hindi | Main exam · Science and Commerce · Set 106 B | 2021 | Hindi
12-hindi-106-206-set-d-2021 Class 12 | Hindi | Main exam · Science and Commerce · Set 106 D | 2021 | Hindi
12-hindi-106-206-set-f-2021 Class 12 | Hindi | Main exam · Science and Commerce · Set 106 F | 2021 | Hindi
12-hindi-compulsory-106-206-h-2021 Class 12 | Hindi | Main exam · Science and Commerce · Set 106 H | 2021 | Hindi
12-hindi-306-set-b-2024 Class 12 | Hindi | Main exam · Arts · Set 306 B | 2024 | Hindi
12-hindi-106-125-206-224-set-d-2024 Class 12 | Hindi | Main exam · Science and Commerce · Set 106 D | 2024 | Hindi
12-hindi-306-331-set-c-2025 Class 12 | Hindi | Main exam · Arts · Set 306 C | 2025 | Hindi
12-hindi-306-331-set-d-2025 Class 12 | Hindi | Main exam · Arts · Set 306 D | 2025 | Hindi
12-hindi-306-331-set-j-2025 Class 12 | Hindi | Main exam · Arts · Set 306 J | 2025 | Hindi
12-hindi-106-125-206-224-set-b-2025 Class 12 | Hindi | Main exam · Science and Commerce · Set 106 B | 2025 | Hindi
12-hindi-106-125-206-224-set-c-2025 Class 12 | Hindi | Main exam · Science and Commerce · Set 106 C | 2025 | Hindi
12-hindi-306-331-set-a-2026 Class 12 | Hindi | Main exam · Arts · Set 306 A | 2026 | Hindi
12-hindi-306-331-set-d-2026 Class 12 | Hindi | Main exam · Arts · Set 306 D | 2026 | Hindi
12-hindi-306-331-set-f-2026 Class 12 | Hindi | Main exam · Arts · Set 306 F | 2026 | Hindi
12-hindi-306-331-set-g-2026 Class 12 | Hindi | Main exam · Arts · Set 306 G | 2026 | Hindi
12-hindi-306-331-seti-2026 Class 12 | Hindi | Main exam · Arts · Set 306 I | 2026 | Hindi
12-hindi-106-125-206-224-set-a-2026 Class 12 | Hindi | Main exam · Science and Commerce · Set 106 A | 2026 | Hindi
12-hindi-106-125-206-224-set-c-2026 Class 12 | Hindi | Main exam · Science and Commerce · Set 106 C | 2026 | Hindi
12-hindi-106-125-206-224-set-d-2026 Class 12 | Hindi | Main exam · Science and Commerce · Set 106 D | 2026 | Hindi
12-hindi-106-125-206-224-set-e-2026 Class 12 | Hindi | Main exam · Science and Commerce · Set 106 E | 2026 | Hindi
12-hindi-106-125-206-224-set-f-2026 Class 12 | Hindi | Main exam · Science and Commerce · Set 106 F | 2026 | Hindi
12-hindi-106-125-206-224-set-g-2026 Class 12 | Hindi | Main exam · Science and Commerce · Set 106 G | 2026 | Hindi
12-hindi-106-125-206-224-set-h-2026 Class 12 | Hindi | Main exam · Science and Commerce · Set 106 H | 2026 | Hindi
12-hindi-106-125-206-224-seti-2026 Class 12 | Hindi | Main exam · Science and Commerce · Set 106 I | 2026 | Hindi
12-hindi-106-125-206-224-set-j-2026 Class 12 | Hindi | Main exam · Science and Commerce · Set 106 J | 2026 | Hindi
12-hindi-101-201-2018 Class 12 | Hindi (NRB, 50 marks) | Main exam · Science and Commerce · Code 101 | 2018 | Hindi
12-hindi-101-201-set-b-2019 Class 12 | Hindi (NRB, 50 marks) | Main exam · Science and Commerce · Set 101 B | 2019 | Hindi
12-hindi-101-201-j-2019 Class 12 | Hindi (NRB, 50 marks) | Main exam · Science and Commerce · Set 101 J | 2019 | Hindi
12-hindi-101-201-set-j-2020 Class 12 | Hindi (NRB, 50 marks) | Main exam · Science and Commerce · Set 101 J | 2020 | Hindi
12-history-321-set-d-2021 Class 12 | History | Main exam · Set 321 D | 2021 | Hindi + English
12-history-321-set-b-2024 Class 12 | History | Main exam · Set 321 B | 2024 | Hindi + English
12-history-321-set-a-2025 Class 12 | History | Main exam · Set 321 A | 2025 | Hindi + English
12-history-321-set-c-2025 Class 12 | History | Main exam · Set 321 C | 2025 | Hindi + English
12-history-321-set-j-2025 Class 12 | History | Main exam · Set 321 J | 2025 | Hindi + English
12-history-321-set-b-2026 Class 12 | History | Main exam · Set 321 B | 2026 | Hindi + English
12-history-321-set-d-2026 Class 12 | History | Main exam · Set 321 D | 2026 | Hindi + English
12-history-321-set-e-2026 Class 12 | History | Main exam · Set 321 E | 2026 | Hindi + English
12-history-321-seti-2026 Class 12 | History | Main exam · Set 321 I | 2026 | Hindi + English
12-history-321-set-j-2026 Class 12 | History | Main exam · Set 321 J | 2026 | Hindi + English
12-home-science-319-set-h-2024 Class 12 | Home Science | Main exam · Set 319 H | 2024 | Hindi + English
12-home-science-319-set-b-2025 Class 12 | Home Science | Main exam · Set 319 B | 2025 | Hindi + English
12-home-science-319-set-e-2025 Class 12 | Home Science | Main exam · Set 319 E | 2025 | Hindi + English
12-home-science-319-set-a-2026 Class 12 | Home Science | Main exam · Set 319 A | 2026 | Hindi + English
12-mathematics-121-327-2018 Class 12 | Mathematics | Main exam · Code 121 | 2018 | Hindi + English
12-mathematics-121-327-f-2019 Class 12 | Mathematics | Main exam · Set 121 F | 2019 | Hindi + English
12-mathematics-121-327-set-a-2020 Class 12 | Mathematics | Main exam · Set 121 A | 2020 | Hindi + English
12-mathematics-121-327-set-b-2020 Class 12 | Mathematics | Main exam · Set 121 B | 2020 | Hindi + English
12-mathematics-121-327-set-f-2021 Class 12 | Mathematics | Main exam · Set 121 F | 2021 | Hindi + English
12-mathematics-121-327-2021 Class 12 | Mathematics | Main exam · Set 121 I | 2021 | Hindi + English
12-mathematics-121-327-j-2021 Class 12 | Mathematics | Main exam · Set 121 J | 2021 | Hindi + English
12-mathematics-121-327-set-d-2024 Class 12 | Mathematics | Main exam · Set 121 D | 2024 | Hindi + English
12-mathematics-elective-121-327-set-j-2024 Class 12 | Mathematics | Main exam · Set 121 J | 2024 | Hindi + English
12-mathematics-121-327-set-e-2025 Class 12 | Mathematics | Main exam · Set 121 E | 2025 | Hindi + English
12-mathematics-121-327-set-a-2026 Class 12 | Mathematics | Main exam · Set 121 A | 2026 | Hindi + English
12-mathematics-121-327-set-b-2026 Class 12 | Mathematics | Main exam · Set 121 B | 2026 | Hindi + English
12-mathematics-121-327-set-c-2026 Class 12 | Mathematics | Main exam · Set 121 C | 2026 | Hindi + English
12-mathematics-121-327-set-d-2026 Class 12 | Mathematics | Main exam · Set 121 D | 2026 | Hindi + English
12-mathematics-121-327-set-e-2026 Class 12 | Mathematics | Main exam · Set 121 E | 2026 | Hindi + English
12-mathematics-121-327-set-f-2026 Class 12 | Mathematics | Main exam · Set 121 F | 2026 | Hindi + English
12-mathematics-121-327-set-h-2026 Class 12 | Mathematics | Main exam · Set 121 H | 2026 | Hindi + English
12-mathematics-121-327-set-j-2026 Class 12 | Mathematics | Main exam · Set 121 J | 2026 | Hindi + English
12-philosophy-320-set-a-2026 Class 12 | Philosophy | Main exam · Set 320 A | 2026 | Hindi + English
12-physics-117-2018 Class 12 | Physics | Main exam · Code 117 | 2018 | Hindi + English
12-physics-117-a-2019 Class 12 | Physics | Main exam · Set 117 A | 2019 | Hindi + English
12-physics-117-h-2019 Class 12 | Physics | Main exam · Set 117 H | 2019 | Hindi + English
12-physics-117-j-2019 Class 12 | Physics | Main exam · Set 117 J | 2019 | Hindi + English
12-physics-117-set-1-2020 Class 12 | Physics | Main exam · Set 117 I | 2020 | Hindi + English
12-physics-117-set-j-2020 Class 12 | Physics | Main exam · Set 117 J | 2020 | Hindi + English
12-physics-117-a-2021 Class 12 | Physics | Main exam · Set 117 A | 2021 | Hindi + English
12-physics-117-c-2021 Class 12 | Physics | Main exam · Set 117 C | 2021 | Hindi + English
12-physics-117-set-e-2021 Class 12 | Physics | Main exam · Set 117 E | 2021 | Hindi + English
12-physics-117-1-2022 Class 12 | Physics | Main exam · Code 117 | 2022 | Hindi + English
12-physics-117-set-a-2024 Class 12 | Physics | Main exam · Set 117 A | 2024 | Hindi + English
12-physics-117-set-g-2024 Class 12 | Physics | Main exam · Set 117 G | 2024 | Hindi + English
12-physics-117-set-d-2025 Class 12 | Physics | Main exam · Set 117 D | 2025 | Hindi + English
12-physics-117-set-h-2025 Class 12 | Physics | Main exam · Set 117 H | 2025 | Hindi + English
12-physics-117-set-a-2026 Class 12 | Physics | Main exam · Set 117 A | 2026 | Hindi + English
12-physics-117-set-c-2026 Class 12 | Physics | Main exam · Set 117 C | 2026 | Hindi + English
12-physics-117-set-d-2026 Class 12 | Physics | Main exam · Set 117 D | 2026 | Hindi + English
12-physics-117-set-e-2026 Class 12 | Physics | Main exam · Set 117 E | 2026 | Hindi + English
12-physics-117-set-f-2026 Class 12 | Physics | Main exam · Set 117 F | 2026 | Hindi + English
12-physics-117-set-g-2026 Class 12 | Physics | Main exam · Set 117 G | 2026 | Hindi + English
12-physics-117-set-h-2026 Class 12 | Physics | Main exam · Set 117 H | 2026 | Hindi + English
12-physics-117-seti-2026 Class 12 | Physics | Main exam · Set 117 I | 2026 | Hindi + English
12-political-science-322-set-d-2024 Class 12 | Political Science | Main exam · Set 322 D | 2024 | Hindi + English
12-political-science-322-set-g-2025 Class 12 | Political Science | Main exam · Set 322 G | 2025 | Hindi + English
12-political-science-322-set-b-2026 Class 12 | Political Science | Main exam · Set 322 B | 2026 | Hindi + English
12-political-science-322-set-h-2026 Class 12 | Political Science | Main exam · Set 322 H | 2026 | Hindi + English
12-psychology-324-set-d-2025 Class 12 | Psychology | Main exam · Set 324 D | 2025 | Hindi + English
12-psychology-324-set-1-2025 Class 12 | Psychology | Main exam · Set 324 I | 2025 | Hindi + English
12-psychology-324-set-b-2026 Class 12 | Psychology | Main exam · Set 324 B | 2026 | Hindi + English
12-sociology-325-set-1-2024 Class 12 | Sociology | Main exam · Set 325 I | 2024 | Hindi + English
12-sociology-325-set-b-2025 Class 12 | Sociology | Main exam · Set 325 B | 2025 | Hindi + English
12-urdu-307-set-a-2020 Class 12 | Urdu | Main exam · Set 307 A | 2020 | Urdu
12-urdu-107-207-307-set-f-2021 Class 12 | Urdu | Main exam · Set 107 F | 2021 | Urdu
12-urdu-107-207-307-503-set-f-2024 Class 12 | Urdu | Main exam · Set 107 F | 2024 | Urdu
12-urdu-107-207-307-503-set-g-2025 Class 12 | Urdu | Main exam · Set 107 G | 2025 | Urdu
12-urdu-107-207-307-503-set-c-2026 Class 12 | Urdu | Main exam · Set 107 C | 2026 | Urdu
12-urdu-107-207-307-503-set-j-2026 Class 12 | Urdu | Main exam · Set 107 J | 2026 | Urdu
deled-1-year-art-integrated-education-f-11-2019 D.El.Ed. | Art Integrated Education (F-11) | First Year exam | 2019 | Hindi + English
deled-1-year-art-integrated-education-f-11-2020 D.El.Ed. | Art Integrated Education (F-11) | First Year exam | 2020 | Hindi + English
deled-1-year-art-integrated-education-f-11-2021 D.El.Ed. | Art Integrated Education (F-11) | First Year exam | 2021 | Hindi + English
deled-1-year-art-integrated-education-f-11-2022 D.El.Ed. | Art Integrated Education (F-11) | First Year exam | 2022 | Hindi + English
deled-1-year-art-integrated-education-f-11-2023 D.El.Ed. | Art Integrated Education (F-11) | First Year exam | 2023 | Hindi + English
deled-1-year-art-integrated-education-f-11-2024 D.El.Ed. | Art Integrated Education (F-11) | First Year exam | 2024 | Hindi + English
deled-1-year-art-integrated-education-f-11-2025 D.El.Ed. | Art Integrated Education (F-11) | First Year exam | 2025 | Hindi + English
deled-1-year-art-integrated-education-f-11-2026 D.El.Ed. | Art Integrated Education (F-11) | First Year exam | 2026 | Hindi + English
deled-2-year-baal-vikas-va-manovigyan-2-s-2-2018 D.El.Ed. | Child Development and Psychology 2 (S-2) | Second Year exam | 2018 | Hindi + English
deled-2-year-child-development-and-child-psychology-2-s-2-2019 D.El.Ed. | Child Development and Psychology 2 (S-2) | Second Year exam | 2019 | Hindi + English
deled-1-year-childhood-and-the-development-of-children-f-2-2019 D.El.Ed. | Childhood and the Development of Children (F-2) | First Year exam | 2019 | Hindi + English
deled-1-year-childhood-and-the-development-of-children-f-2-2020 D.El.Ed. | Childhood and the Development of Children (F-2) | First Year exam | 2020 | Hindi + English
deled-1-year-childhood-and-the-development-of-children-f-2-2021 D.El.Ed. | Childhood and the Development of Children (F-2) | First Year exam | 2021 | Hindi + English
deled-1-year-childhood-and-the-development-of-children-f-2-2022 D.El.Ed. | Childhood and the Development of Children (F-2) | First Year exam | 2022 | Hindi + English
deled-1-year-childhood-and-the-development-of-children-f-2-2023 D.El.Ed. | Childhood and the Development of Children (F-2) | First Year exam | 2023 | Hindi + English
deled-1-year-childhood-and-the-development-of-children-f-2-2024 D.El.Ed. | Childhood and the Development of Children (F-2) | First Year exam | 2024 | Hindi + English
deled-1-year-childhood-and-the-development-of-children-f-2-2025 D.El.Ed. | Childhood and the Development of Children (F-2) | First Year exam | 2025 | Hindi + English
deled-1-year-childhood-and-the-development-of-children-f-2-2026 D.El.Ed. | Childhood and the Development of Children (F-2) | First Year exam | 2026 | Hindi + English
deled-2-year-cognition-learning-and-the-development-of-children-s-2-2020 D.El.Ed. | Cognition, Learning and the Development of Children (S-2) | Second Year exam | 2020 | Hindi + English
deled-2-year-cognition-learning-and-the-development-of-children-s-2-2021 D.El.Ed. | Cognition, Learning and the Development of Children (S-2) | Second Year exam | 2021 | Hindi + English
deled-2-year-cognition-learning-and-the-development-of-children-s-2-2024 D.El.Ed. | Cognition, Learning and the Development of Children (S-2) | Second Year exam | 2024 | Hindi + English
deled-2-year-cognition-learning-and-the-development-of-children-s-2-2025 D.El.Ed. | Cognition, Learning and the Development of Children (S-2) | Second Year exam | 2025 | Hindi + English
deled-2-year-cognition-learning-and-the-development-of-children-s-2-2026 D.El.Ed. | Cognition, Learning and the Development of Children (S-2) | Second Year exam | 2026 | Hindi + English
deled-1-year-early-childhood-care-and-education-f-3-2019 D.El.Ed. | Early Childhood Care and Education (F-3) | First Year exam | 2019 | Hindi + English
deled-1-year-early-childhood-care-and-education-f-3-2020 D.El.Ed. | Early Childhood Care and Education (F-3) | First Year exam | 2020 | Hindi + English
deled-1-year-early-childhood-care-and-education-f-3-2021 D.El.Ed. | Early Childhood Care and Education (F-3) | First Year exam | 2021 | Hindi + English
deled-1-year-early-childhood-care-and-education-f-3-2022 D.El.Ed. | Early Childhood Care and Education (F-3) | First Year exam | 2022 | Hindi + English
deled-1-year-early-childhood-care-and-education-f-3-2023 D.El.Ed. | Early Childhood Care and Education (F-3) | First Year exam | 2023 | Hindi + English
deled-1-year-early-childhood-care-and-education-f-3-2024 D.El.Ed. | Early Childhood Care and Education (F-3) | First Year exam | 2024 | Hindi + English
deled-1-year-early-childhood-care-and-education-f-3-2025 D.El.Ed. | Early Childhood Care and Education (F-3) | First Year exam | 2025 | Hindi + English
deled-1-year-early-childhood-care-and-education-f-3-2026 D.El.Ed. | Early Childhood Care and Education (F-3) | First Year exam | 2026 | Hindi + English
deled-2-year-education-in-contemporary-indian-society-s-1-2020 D.El.Ed. | Education in Contemporary Indian Society (S-1) | Second Year exam | 2020 | Hindi + English
deled-2-year-education-in-contemporary-indian-society-s-1-2021 D.El.Ed. | Education in Contemporary Indian Society (S-1) | Second Year exam | 2021 | Hindi + English
deled-2-year-education-in-contemporary-indian-society-s-1-2024 D.El.Ed. | Education in Contemporary Indian Society (S-1) | Second Year exam | 2024 | Hindi + English
deled-2-year-education-in-contemporary-indian-society-s-1-2025 D.El.Ed. | Education in Contemporary Indian Society (S-1) | Second Year exam | 2025 | Hindi + English
deled-2-year-education-in-contemporary-indian-society-s-1-2026 D.El.Ed. | Education in Contemporary Indian Society (S-1) | Second Year exam | 2026 | Hindi + English
deled-1-year-gender-and-inclusive-perspectives-in-education-f-6-2019 D.El.Ed. | Gender and Inclusive Perspectives in Education (F-6) | First Year exam | 2019 | Hindi + English
deled-1-year-gender-and-inclusive-perspectives-in-education-f-6-2020 D.El.Ed. | Gender and Inclusive Perspectives in Education (F-6) | First Year exam | 2020 | Hindi + English
deled-1-year-gender-and-inclusive-perspectives-in-education-f-6-2021 D.El.Ed. | Gender and Inclusive Perspectives in Education (F-6) | First Year exam | 2021 | Hindi + English
deled-1-year-gender-and-inclusive-perspectives-in-education-f-6-2022 D.El.Ed. | Gender and Inclusive Perspectives in Education (F-6) | First Year exam | 2022 | Hindi + English
deled-1-year-gender-and-inclusive-perspectives-in-education-f-6-2023 D.El.Ed. | Gender and Inclusive Perspectives in Education (F-6) | First Year exam | 2023 | Hindi + English
deled-1-year-gender-and-inclusive-perspectives-in-education-f-6-2024 D.El.Ed. | Gender and Inclusive Perspectives in Education (F-6) | First Year exam | 2024 | Hindi + English
deled-1-year-gender-and-inclusive-perspectives-in-education-f-6-2025 D.El.Ed. | Gender and Inclusive Perspectives in Education (F-6) | First Year exam | 2025 | Hindi + English
deled-1-year-gender-and-inclusive-perspectives-in-education-f-6-2026 D.El.Ed. | Gender and Inclusive Perspectives in Education (F-6) | First Year exam | 2026 | Hindi + English
deled-2-year-health-yoga-and-physical-education-in-school-s-5-2020 D.El.Ed. | Health, Yoga and Physical Education in School (S-5) | Second Year exam | 2020 | Hindi + English
deled-2-year-health-yoga-and-physical-education-in-school-s-5-2021 D.El.Ed. | Health, Yoga and Physical Education in School (S-5) | Second Year exam | 2021 | Hindi + English
deled-2-year-health-yoga-and-physical-education-in-school-s-5-2024 D.El.Ed. | Health, Yoga and Physical Education in School (S-5) | Second Year exam | 2024 | Hindi + English
deled-2-year-health-yoga-and-physical-education-in-school-s-5-2025 D.El.Ed. | Health, Yoga and Physical Education in School (S-5) | Second Year exam | 2025 | Hindi + English
deled-2-year-health-yoga-and-physical-education-in-school-s-5-2026 D.El.Ed. | Health, Yoga and Physical Education in School (S-5) | Second Year exam | 2026 | Hindi + English
deled-1-year-information-and-communication-technology-in-education-f-12-2019 D.El.Ed. | Information and Communication Technology in Education (F-12) | First Year exam | 2019 | Hindi + English
deled-1-year-information-and-communication-technology-in-education-f-12-2020 D.El.Ed. | Information and Communication Technology in Education (F-12) | First Year exam | 2020 | Hindi + English
deled-1-year-information-and-communication-technology-in-education-f-12-2021 D.El.Ed. | Information and Communication Technology in Education (F-12) | First Year exam | 2021 | Hindi + English
deled-1-year-information-and-communication-technology-in-education-f-12-2022 D.El.Ed. | Information and Communication Technology in Education (F-12) | First Year exam | 2022 | Hindi + English
deled-1-year-information-and-communication-technology-in-education-f-12-2023 D.El.Ed. | Information and Communication Technology in Education (F-12) | First Year exam | 2023 | Hindi + English
deled-1-year-information-and-communication-technology-in-education-f-12-2024 D.El.Ed. | Information and Communication Technology in Education (F-12) | First Year exam | 2024 | Hindi + English
deled-1-year-information-and-communication-technology-in-education-f-12-2025 D.El.Ed. | Information and Communication Technology in Education (F-12) | First Year exam | 2025 | Hindi + English
deled-1-year-information-and-communication-technology-in-education-f-12-2026 D.El.Ed. | Information and Communication Technology in Education (F-12) | First Year exam | 2026 | Hindi + English
deled-2-year-shiksha-ka-sahitya-s-4-2018 D.El.Ed. | Literature of Education (S-4) | Second Year exam | 2018 | Hindi + English
deled-2-year-literature-of-education-s-4-2019 D.El.Ed. | Literature of Education (S-4) | Second Year exam | 2019 | Hindi + English
deled-2-year-pedagogy-of-english-s-9-d-2020 D.El.Ed. | Pedagogy of English (Classes 6 to 8, S-9D) | Second Year exam | 2020 | Hindi + English
deled-2-year-pedagogy-of-english-upper-primary-level-class-6-to-8-s-9-d-2026 D.El.Ed. | Pedagogy of English (Classes 6 to 8, S-9D) | Second Year exam | 2026 | Hindi + English
deled-2-year-pedagogy-of-english-primary-level-s-6-2020 D.El.Ed. | Pedagogy of English (Primary Level, S-6) | Second Year exam | 2020 | Hindi + English
deled-2-year-pedagogy-of-english-primary-level-s-6-2021 D.El.Ed. | Pedagogy of English (Primary Level, S-6) | Second Year exam | 2021 | Hindi + English
deled-2-year-pedagogy-of-english-1-primary-level-s-6-2024 D.El.Ed. | Pedagogy of English (Primary Level, S-6) | Second Year exam | 2024 | Hindi + English
deled-2-year-pedagogy-of-english-1-primary-level-s-6-2025 D.El.Ed. | Pedagogy of English (Primary Level, S-6) | Second Year exam | 2025 | Hindi + English
deled-2-year-pedagogy-of-english-1-primary-level-s-6-2026 D.El.Ed. | Pedagogy of English (Primary Level, S-6) | Second Year exam | 2026 | Hindi + English
deled-2-year-pedagogy-of-english-2-s-6-2018 D.El.Ed. | Pedagogy of English 2 (S-6) | Second Year exam | 2018 | Hindi + English
deled-2-year-pedagogy-of-english-2-s-6-2019 D.El.Ed. | Pedagogy of English 2 (S-6) | Second Year exam | 2019 | Hindi + English
deled-1-year-pedagogy-of-environmental-studies-f-10-2019 D.El.Ed. | Pedagogy of Environmental Studies (F-10) | First Year exam | 2019 | Hindi + English
deled-1-year-pedagogy-of-environmental-studies-f-10-2020 D.El.Ed. | Pedagogy of Environmental Studies (F-10) | First Year exam | 2020 | Hindi + English
deled-1-year-pedagogy-of-environmental-studies-f-10-2021 D.El.Ed. | Pedagogy of Environmental Studies (F-10) | First Year exam | 2021 | Hindi + English
deled-1-year-pedagogy-of-environmental-studies-f-10-2022 D.El.Ed. | Pedagogy of Environmental Studies (F-10) | First Year exam | 2022 | Hindi + English
deled-1-year-pedagogy-of-environmental-studies-f-10-2023 D.El.Ed. | Pedagogy of Environmental Studies (F-10) | First Year exam | 2023 | Hindi + English
deled-1-year-pedagogy-of-environmental-studies-f-10-2024 D.El.Ed. | Pedagogy of Environmental Studies (F-10) | First Year exam | 2024 | Hindi + English
deled-1-year-pedagogy-of-environmental-studies-f-10-2025 D.El.Ed. | Pedagogy of Environmental Studies (F-10) | First Year exam | 2025 | Hindi + English
deled-1-year-pedagogy-of-environmental-studies-f-10-2026 D.El.Ed. | Pedagogy of Environmental Studies (F-10) | First Year exam | 2026 | Hindi + English
deled-1-year-pedagogy-of-hindi-1-primary-level-f-8-2019 D.El.Ed. | Pedagogy of Hindi 1 (Primary Level, F-8) | First Year exam | 2019 | Hindi + English
deled-1-year-pedagogy-of-hindi-1-primary-level-f-8-2020 D.El.Ed. | Pedagogy of Hindi 1 (Primary Level, F-8) | First Year exam | 2020 | Hindi + English
deled-1-year-pedagogy-of-hindi-1-primary-level-f-8-2021 D.El.Ed. | Pedagogy of Hindi 1 (Primary Level, F-8) | First Year exam | 2021 | Hindi + English
deled-1-year-pedagogy-of-hindi-1-primary-level-f-8-2022 D.El.Ed. | Pedagogy of Hindi 1 (Primary Level, F-8) | First Year exam | 2022 | Hindi + English
deled-1-year-pedagogy-of-hindi-1-primary-level-f-8-2023 D.El.Ed. | Pedagogy of Hindi 1 (Primary Level, F-8) | First Year exam | 2023 | Hindi + English
deled-1-year-pedagogy-of-hindi-1-primary-level-f-8-2024 D.El.Ed. | Pedagogy of Hindi 1 (Primary Level, F-8) | First Year exam | 2024 | Hindi + English
deled-1-year-pedagogy-of-hindi-1-primary-level-f-8-2025 D.El.Ed. | Pedagogy of Hindi 1 (Primary Level, F-8) | First Year exam | 2025 | Hindi + English
deled-1-year-pedagogy-of-hindi-1-primary-level-f-8-2026 D.El.Ed. | Pedagogy of Hindi 1 (Primary Level, F-8) | First Year exam | 2026 | Hindi + English
deled-2-year-pedagogy-of-hindi-2-s-9-e-2025 D.El.Ed. | Pedagogy of Hindi 2 (Classes 6 to 8, S-9E) | Second Year exam | 2025 | Hindi + English
deled-2-year-pedagogy-of-hindi-2-primary-level-s-8-2020 D.El.Ed. | Pedagogy of Hindi 2 (Primary Level, S-8) | Second Year exam | 2020 | Hindi + English
deled-2-year-pedagogy-of-hindi-2-primary-level-s-8-2021 D.El.Ed. | Pedagogy of Hindi 2 (Primary Level, S-8) | Second Year exam | 2021 | Hindi + English
deled-2-year-pedagogy-of-hindi-2-primary-level-s-8-2024 D.El.Ed. | Pedagogy of Hindi 2 (Primary Level, S-8) | Second Year exam | 2024 | Hindi + English
deled-2-year-pedagogy-of-hindi-2-primary-level-s-8-2025 D.El.Ed. | Pedagogy of Hindi 2 (Primary Level, S-8) | Second Year exam | 2025 | Hindi + English
deled-2-year-pedagogy-of-hindi-2-primary-level-s-8-2026 D.El.Ed. | Pedagogy of Hindi 2 (Primary Level, S-8) | Second Year exam | 2026 | Hindi + English
deled-2-year-bhasha-ka-shikshanshastra-hindi-2-s-9a-2018 D.El.Ed. | Pedagogy of Hindi 2 (S-9A) | Second Year exam | 2018 | Hindi + English
deled-2-year-pedagogy-of-hindi-2-s-9-a-2019 D.El.Ed. | Pedagogy of Hindi 2 (S-9A) | Second Year exam | 2019 | Hindi + English
deled-2-year-pedagogy-of-mathematics-s-9-a-2021 D.El.Ed. | Pedagogy of Mathematics (Classes 6 to 8, S-9A) | Second Year exam | 2021 | Hindi + English
deled-2-year-pedagogy-of-mathematics-s-9-a-2025 D.El.Ed. | Pedagogy of Mathematics (Classes 6 to 8, S-9A) | Second Year exam | 2025 | Hindi + English
deled-1-year-pedagogy-of-mathematics-1-primary-level-f-7-2019 D.El.Ed. | Pedagogy of Mathematics 1 (Primary Level, F-7) | First Year exam | 2019 | Hindi + English
deled-1-year-pedagogy-of-mathematics-1-primary-level-f-7-2020 D.El.Ed. | Pedagogy of Mathematics 1 (Primary Level, F-7) | First Year exam | 2020 | Hindi + English
deled-1-year-pedagogy-of-mathematics-1-primary-level-f-7-2021 D.El.Ed. | Pedagogy of Mathematics 1 (Primary Level, F-7) | First Year exam | 2021 | Hindi + English
deled-1-year-pedagogy-of-mathematics-1-primary-level-f-7-2022 D.El.Ed. | Pedagogy of Mathematics 1 (Primary Level, F-7) | First Year exam | 2022 | Hindi + English
deled-1-year-pedagogy-of-mathematics-1-primary-level-f-7-2023 D.El.Ed. | Pedagogy of Mathematics 1 (Primary Level, F-7) | First Year exam | 2023 | Hindi + English
deled-1-year-pedagogy-of-mathematics-1-primary-level-f-7-2024 D.El.Ed. | Pedagogy of Mathematics 1 (Primary Level, F-7) | First Year exam | 2024 | Hindi + English
deled-1-year-pedagogy-of-mathematics-1-primary-level-f-7-2025 D.El.Ed. | Pedagogy of Mathematics 1 (Primary Level, F-7) | First Year exam | 2025 | Hindi + English
deled-1-year-pedagogy-of-mathematics-1-primary-level-f-7-2026 D.El.Ed. | Pedagogy of Mathematics 1 (Primary Level, F-7) | First Year exam | 2026 | Hindi + English
deled-2-year-pedagogy-of-mathematics-2-primary-level-s-7-2020 D.El.Ed. | Pedagogy of Mathematics 2 (Primary Level, S-7) | Second Year exam | 2020 | Hindi + English
deled-2-year-pedagogy-of-mathematics-2-primary-level-s-7-2021 D.El.Ed. | Pedagogy of Mathematics 2 (Primary Level, S-7) | Second Year exam | 2021 | Hindi + English
deled-2-year-pedagogy-of-mathematics-2-primary-level-s-7-2024 D.El.Ed. | Pedagogy of Mathematics 2 (Primary Level, S-7) | Second Year exam | 2024 | Hindi + English
deled-2-year-pedagogy-of-mathematics-2-primary-level-s-7-2025 D.El.Ed. | Pedagogy of Mathematics 2 (Primary Level, S-7) | Second Year exam | 2025 | Hindi + English
deled-2-year-pedagogy-of-mathematics-2-primary-level-s-7-2026 D.El.Ed. | Pedagogy of Mathematics 2 (Primary Level, S-7) | Second Year exam | 2026 | Hindi + English
deled-2-year-ganit-ka-shikashan-shastra-2-s-7-2018 D.El.Ed. | Pedagogy of Mathematics 2 (S-7) | Second Year exam | 2018 | Hindi + English
deled-2-year-pedagogy-of-mathematics-2-s-7-2019 D.El.Ed. | Pedagogy of Mathematics 2 (S-7) | Second Year exam | 2019 | Hindi + English
deled-2-year-pedagogy-of-social-science-upper-primary-level-class-6-to-8-s-9-b-2026 D.El.Ed. | Pedagogy of Science (Classes 6 to 8, S-9B) | Second Year exam | 2026 | Hindi + English
deled-2-year-pedagogy-of-science-s-8-a-2019 D.El.Ed. | Pedagogy of Science (S-8A) | Second Year exam | 2019 | Hindi + English
deled-2-year-pedagogy-of-social-science-s-9-c-2025 D.El.Ed. | Pedagogy of Social Science (Classes 6 to 8, S-9C) | Second Year exam | 2025 | Hindi + English
deled-2-year-pedagogy-of-social-science-upper-primary-level-class-6-to-8-s-9-c-2026 D.El.Ed. | Pedagogy of Social Science (Classes 6 to 8, S-9C) | Second Year exam | 2026 | Hindi + English
deled-2-year-samajik-adhyyan-ka-shikshan-shastra-s-8b-2018 D.El.Ed. | Pedagogy of Social Studies (S-8B) | Second Year exam | 2018 | Hindi + English
deled-2-year-pedagogy-of-urdu-upper-primary-level-class-6-to-8-s-9i-2025 D.El.Ed. | Pedagogy of Urdu (Classes 6 to 8, S-9I) | Second Year exam | 2025 | Hindi + English
deled-2-year-pedagogy-of-urdu-upper-primary-level-class-6-to-8-s-9i-2026 D.El.Ed. | Pedagogy of Urdu (Classes 6 to 8, S-9I) | Second Year exam | 2026 | Hindi + English
deled-2-year-shiksha-paripreshya-2-s-1-2018 D.El.Ed. | Perspectives of Education 2 (S-1) | Second Year exam | 2018 | Hindi + English
deled-2-year-prospective-of-education-2-s-1-2019 D.El.Ed. | Perspectives of Education 2 (S-1) | Second Year exam | 2019 | Hindi + English
deled-1-year-proficiency-in-english-f-9-2019 D.El.Ed. | Proficiency in English (F-9) | First Year exam | 2019 | English
deled-1-year-proficiency-in-english-f-9-2020 D.El.Ed. | Proficiency in English (F-9) | First Year exam | 2020 | English
deled-1-year-proficiency-in-english-f-9-2021 D.El.Ed. | Proficiency in English (F-9) | First Year exam | 2021 | English
deled-1-year-froficiency-in-english-f-9-2022 D.El.Ed. | Proficiency in English (F-9) | First Year exam | 2022 | English
deled-1-year-proficiency-in-english-f-9-2023 D.El.Ed. | Proficiency in English (F-9) | First Year exam | 2023 | English
deled-1-year-proficiency-in-english-f-9-2024 D.El.Ed. | Proficiency in English (F-9) | First Year exam | 2024 | English
deled-1-year-proficiency-in-english-f-9-2025 D.El.Ed. | Proficiency in English (F-9) | First Year exam | 2025 | English
deled-1-year-proficiency-in-english-f-9-2026 D.El.Ed. | Proficiency in English (F-9) | First Year exam | 2026 | English
deled-1-year-school-culture-change-and-teacher-development-f-4-2019 D.El.Ed. | School Culture, Change and Teacher Development (F-4) | First Year exam | 2019 | Hindi + English
deled-1-year-school-culture-change-and-teacher-development-f-4-2020 D.El.Ed. | School Culture, Change and Teacher Development (F-4) | First Year exam | 2020 | Hindi + English
deled-1-year-school-culture-change-and-teacher-development-f-4-2021 D.El.Ed. | School Culture, Change and Teacher Development (F-4) | First Year exam | 2021 | Hindi + English
deled-1-year-school-culture-change-and-teacher-development-f-4-2022 D.El.Ed. | School Culture, Change and Teacher Development (F-4) | First Year exam | 2022 | Hindi + English
deled-1-year-school-culture-change-and-teacher-development-f-4-2023 D.El.Ed. | School Culture, Change and Teacher Development (F-4) | First Year exam | 2023 | Hindi + English
deled-1-year-school-culture-change-and-teacher-development-f-4-2024 D.El.Ed. | School Culture, Change and Teacher Development (F-4) | First Year exam | 2024 | Hindi + English
deled-1-year-school-culture-change-and-teacher-development-f-4-2025 D.El.Ed. | School Culture, Change and Teacher Development (F-4) | First Year exam | 2025 | Hindi + English
deled-1-year-school-culture-change-and-teacher-development-f-4-2026 D.El.Ed. | School Culture, Change and Teacher Development (F-4) | First Year exam | 2026 | Hindi + English
deled-2-year-sampreshan-ke-tarike-s-5-2018 D.El.Ed. | Techniques of Communication (S-5) | Second Year exam | 2018 | Hindi + English
deled-2-year-techniques-of-communication-s-5-2019 D.El.Ed. | Techniques of Communication (S-5) | Second Year exam | 2019 | Hindi + English
deled-2-year-towards-self-understanding-s-4-2020 D.El.Ed. | Towards Self-Understanding (S-4) | Second Year exam | 2020 | Hindi + English
deled-2-year-towards-self-understanding-s-4-2021 D.El.Ed. | Towards Self-Understanding (S-4) | Second Year exam | 2021 | Hindi + English
deled-2-year-towards-self-understanding-s-4-2024 D.El.Ed. | Towards Self-Understanding (S-4) | Second Year exam | 2024 | Hindi + English
deled-2-year-towards-self-understanding-s-4-2025 D.El.Ed. | Towards Self-Understanding (S-4) | Second Year exam | 2025 | Hindi + English
deled-2-year-towards-self-understanding-s-4-2026 D.El.Ed. | Towards Self-Understanding (S-4) | Second Year exam | 2026 | Hindi + English
deled-1-year-understanding-language-and-early-language-development-f-5-2019 D.El.Ed. | Understanding of Language and Early Language Development (F-5) | First Year exam | 2019 | Hindi + English
deled-1-year-understanding-language-and-early-language-development-f-5-2020 D.El.Ed. | Understanding of Language and Early Language Development (F-5) | First Year exam | 2020 | Hindi + English
deled-1-year-understanding-of-language-and-early-language-development-f-5-2021 D.El.Ed. | Understanding of Language and Early Language Development (F-5) | First Year exam | 2021 | Hindi + English
deled-1-year-understanding-of-language-and-early-language-development-f-5-2022 D.El.Ed. | Understanding of Language and Early Language Development (F-5) | First Year exam | 2022 | Hindi + English
deled-1-year-understanding-of-language-and-early-language-development-f-5-2023 D.El.Ed. | Understanding of Language and Early Language Development (F-5) | First Year exam | 2023 | Hindi + English
deled-1-year-understanding-of-language-and-early-language-development-f-5-2024 D.El.Ed. | Understanding of Language and Early Language Development (F-5) | First Year exam | 2024 | Hindi + English
deled-1-year-understanding-of-language-and-early-language-development-f-5-2025 D.El.Ed. | Understanding of Language and Early Language Development (F-5) | First Year exam | 2025 | Hindi + English
deled-1-year-understanding-of-language-and-early-language-development-f-5-2026 D.El.Ed. | Understanding of Language and Early Language Development (F-5) | First Year exam | 2026 | Hindi + English
deled-2-year-vidyalay-ki-samajh-aur-kaksha-ka-prabandhan-2-s-3-2018 D.El.Ed. | Understanding of School and Class Management 2 (S-3) | Second Year exam | 2018 | Hindi + English
deled-2-year-understanding-of-school-and-class-management-2-s-3-2019 D.El.Ed. | Understanding of School and Class Management 2 (S-3) | Second Year exam | 2019 | Hindi + English
deled-1-year-understanding-society-education-and-curriculum-f-1-2019 D.El.Ed. | Understanding of Society, Education and Curriculum (F-1) | First Year exam | 2019 | Hindi + English
deled-1-year-understanding-society-education-and-curriculum-f-1-2020 D.El.Ed. | Understanding of Society, Education and Curriculum (F-1) | First Year exam | 2020 | Hindi + English
deled-1-year-understanding-of-society-education-and-curriculum-f-1-2021 D.El.Ed. | Understanding of Society, Education and Curriculum (F-1) | First Year exam | 2021 | Hindi + English
deled-1-year-understanding-of-society-education-and-curriculum-f-1-2022 D.El.Ed. | Understanding of Society, Education and Curriculum (F-1) | First Year exam | 2022 | Hindi + English
deled-1-year-understanding-of-society-education-and-curriculum-f-1-2023 D.El.Ed. | Understanding of Society, Education and Curriculum (F-1) | First Year exam | 2023 | Hindi + English
deled-1-year-understanding-of-society-education-and-curriculum-f-1-2024 D.El.Ed. | Understanding of Society, Education and Curriculum (F-1) | First Year exam | 2024 | Hindi + English
deled-1-year-understanding-of-society-education-and-curriculum-f-1-2025 D.El.Ed. | Understanding of Society, Education and Curriculum (F-1) | First Year exam | 2025 | Hindi + English`;
/** [address, "class | subject | exam · set | year | language"] */
export const BIHAR = LIST.trim().split("\n").map((l): [string, string] => { const i = l.indexOf(" "), f = l.slice(0, i); return [`https://www.bsebstudy.com/papers/${f.startsWith("deled") ? "" : "bihar-board-class-"}${f}.pdf`, l.slice(i + 1)]; });
const col = (i: number) => [...new Set(BIHAR.map(([, n]) => n.split(" | ")[i]))];
export const BIHAR_CLASSES = col(0), BIHAR_SUBJECTS = col(1), BIHAR_LANGS = col(4);
