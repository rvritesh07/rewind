// JEE Main papers 2020-2025 from NTA's own archive (https://nta.ac.in/Downloads → Previous Years Exam Papers), checked by
// us on 26 Dec 2026: exam, shift, year and language are read from each file, because NTA's list has many of them wrong.
// Left out: exact copies, 13 files damaged on NTA's server (Jan 2025, B.Arch. Apr 2025) and the 8 of Jan 2020, which print answers.
const LIST = `
20201105052840 B.E./B.Tech. | Session 2 · 2 Sep, Shift 1 | 2020 | Hindi + English
20201105053318 B.E./B.Tech. | Session 2 · 2 Sep, Shift 2 | 2020 | Hindi + English
20201105053528 B.E./B.Tech. | Session 2 · 3 Sep, Shift 1 | 2020 | Hindi + English
20201105053648 B.E./B.Tech. | Session 2 · 3 Sep, Shift 2 | 2020 | Hindi + English
20201105053734 B.E./B.Tech. | Session 2 · 4 Sep, Shift 1 | 2020 | Hindi + English
20201105053904 B.E./B.Tech. | Session 2 · 4 Sep, Shift 2 | 2020 | Hindi + English
20201105053943 B.E./B.Tech. | Session 2 · 5 Sep, Shift 1 | 2020 | Hindi + English
20201105054030 B.E./B.Tech. | Session 2 · 5 Sep, Shift 2 | 2020 | Hindi + English
20201105054105 B.E./B.Tech. | Session 2 · 6 Sep, Shift 1 | 2020 | Hindi + English
20201105054135 B.E./B.Tech. | Session 2 · 6 Sep, Shift 2 | 2020 | Hindi + English
20201107051615 B.Arch. | Session 2 · 1 Sep, Shift 1 | 2020 | English + Hindi + Gujarati
20201107051828 B.Arch. | Session 2 · 1 Sep, Shift 2 | 2020 | English + Hindi + Gujarati
20201107051927 B.Arch. | Session 2 · 1 Sep, Shift 1 | 2020 | Hindi + English
20201107052038 B.Arch. | Session 2 · 1 Sep, Shift 2 | 2020 | Hindi + English
20201107052136 B.Planning | Session 2 · 1 Sep, Shift 2 | 2020 | English + Hindi + Gujarati
20201107052228 B.Planning | Session 2 · 1 Sep, Shift 2 | 2020 | Hindi + English
20201107052324 B.Arch & B.Planning | Session 2 · 1 Sep, Shift 2 | 2020 | English + Hindi + Gujarati
20201107052400 B.Arch & B.Planning | Session 2 · 1 Sep, Shift 2 | 2020 | Hindi + English
20210322103029 B.Arch & B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | Hindi + English
20210322103615 B.Arch & B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Assamese
20210322103701 B.Arch & B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Bengali
20210322103811 B.Arch & B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English
20210322104018 B.Arch & B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Gujarati
20210322104059 B.Arch & B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Kannada
20210322104140 B.Arch & B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Malayalam
20210322104218 B.Arch & B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Marathi
20210322104305 B.Arch & B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Odia
20210322104344 B.Arch & B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Punjabi
20210322104426 B.Arch & B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Tamil
20210322104516 B.Arch & B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Telugu
20210322104614 B.Arch & B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Urdu
20210322104927 B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Assamese
20210322105026 B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Bengali
20210322105115 B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English
20210322105200 B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Gujarati
20210322105323 B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | Hindi + English
20210322110303 B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Kannada
20210322110425 B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Malayalam
20210322110532 B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Marathi
20210322110831 B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Punjabi
20210322110922 B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Tamil
20210322111049 B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Telugu
20210322111139 B.Planning | Session 1 · 23 Feb, Shift 2 | 2021 | English + Urdu
20210322111405 B.Arch. | Session 1 · 23 Feb, Shift 2 | 2021 | English + Assamese
20210322111503 B.Arch. | Session 1 · 23 Feb, Shift 2 | 2021 | English + Bengali
20210322111541 B.Arch. | Session 1 · 23 Feb, Shift 2 | 2021 | English + Gujarati
20210322111914 B.Arch. | Session 1 · 23 Feb, Shift 2 | 2021 | Hindi + English
20210322112217 B.Arch. | Session 1 · 23 Feb, Shift 2 | 2021 | English + Kannada
20210322112306 B.Arch. | Session 1 · 23 Feb, Shift 2 | 2021 | English + Malayalam
20210322112351 B.Arch. | Session 1 · 23 Feb, Shift 2 | 2021 | English + Marathi
20210322112429 B.Arch. | Session 1 · 23 Feb, Shift 2 | 2021 | English + Odia
20210322112505 B.Arch. | Session 1 · 23 Feb, Shift 2 | 2021 | English + Punjabi
20210322112540 B.Arch. | Session 1 · 23 Feb, Shift 2 | 2021 | English + Tamil
20210322112628 B.Arch. | Session 1 · 23 Feb, Shift 2 | 2021 | English + Telugu
20210322112709 B.Arch. | Session 1 · 23 Feb, Shift 2 | 2021 | English + Urdu
20210322113905 B.E./B.Tech. | Session 1 · 24 Feb, Shift 1 | 2021 | English + Assamese
20210322113944 B.E./B.Tech. | Session 1 · 24 Feb, Shift 1 | 2021 | English + Bengali
20210322114016 B.E./B.Tech. | Session 1 · 24 Feb, Shift 1 | 2021 | English
20210322114056 B.E./B.Tech. | Session 1 · 24 Feb, Shift 1 | 2021 | English + Gujarati
20210322114128 B.E./B.Tech. | Session 1 · 24 Feb, Shift 1 | 2021 | Hindi + English
20210322114208 B.E./B.Tech. | Session 1 · 24 Feb, Shift 1 | 2021 | English + Kannada
20210322114249 B.E./B.Tech. | Session 1 · 24 Feb, Shift 1 | 2021 | English + Malayalam
20210322114341 B.E./B.Tech. | Session 1 · 24 Feb, Shift 1 | 2021 | English + Marathi
20210322114431 B.E./B.Tech. | Session 1 · 24 Feb, Shift 1 | 2021 | English + Odia
20210322114513 B.E./B.Tech. | Session 1 · 24 Feb, Shift 1 | 2021 | English + Punjabi
20210322114548 B.E./B.Tech. | Session 1 · 24 Feb, Shift 1 | 2021 | English + Tamil
20210322114629 B.E./B.Tech. | Session 1 · 24 Feb, Shift 1 | 2021 | English + Telugu
20210322114713 B.E./B.Tech. | Session 1 · 24 Feb, Shift 1 | 2021 | English + Urdu
20210322114836 B.E./B.Tech. | Session 1 · 24 Feb, Shift 2 | 2021 | English
20210322115549 B.E./B.Tech. | Session 1 · 24 Feb, Shift 2 | 2021 | Hindi + English
20210322115703 B.E./B.Tech. | Session 1 · 26 Feb, Shift 1 | 2021 | English + Assamese
20210322115909 B.E./B.Tech. | Session 1 · 24 Feb, Shift 2 | 2021 | English + Assamese
20210322120030 B.E./B.Tech. | Session 1 · 24 Feb, Shift 2 | 2021 | English + Bengali
20210322120034 B.E./B.Tech. | Session 1 · 26 Feb, Shift 1 | 2021 | English + Bengali
20210322120115 B.E./B.Tech. | Session 1 · 24 Feb, Shift 2 | 2021 | English + Gujarati
20210322120205 B.E./B.Tech. | Session 1 · 24 Feb, Shift 2 | 2021 | English + Kannada
20210322120235 B.E./B.Tech. | Session 1 · 24 Feb, Shift 2 | 2021 | English + Marathi
20210322120452 B.E./B.Tech. | Session 1 · 26 Feb, Shift 1 | 2021 | English
20210322120544 B.E./B.Tech. | Session 1 · 26 Feb, Shift 1 | 2021 | English + Gujarati
20210322120644 B.E./B.Tech. | Session 1 · 26 Feb, Shift 1 | 2021 | Hindi + English
20210322120704 B.E./B.Tech. | Session 1 · 24 Feb, Shift 2 | 2021 | English + Malayalam
20210322120725 B.E./B.Tech. | Session 1 · 26 Feb, Shift 1 | 2021 | English + Kannada
20210322120757 B.E./B.Tech. | Session 1 · 24 Feb, Shift 2 | 2021 | English + Odia
20210322120916 B.E./B.Tech. | Session 1 · 24 Feb, Shift 2 | 2021 | English + Punjabi
20210322121001 B.E./B.Tech. | Session 1 · 24 Feb, Shift 2 | 2021 | English + Tamil
20210322121122 B.E./B.Tech. | Session 1 · 24 Feb, Shift 2 | 2021 | English + Telugu
20210322121308 B.E./B.Tech. | Session 1 · 24 Feb, Shift 2 | 2021 | English + Urdu
20210322121446 B.E./B.Tech. | Session 1 · 25 Feb, Shift 1 | 2021 | English + Assamese
20210322121527 B.E./B.Tech. | Session 1 · 25 Feb, Shift 1 | 2021 | English + Bengali
20210322121558 B.E./B.Tech. | Session 1 · 26 Feb, Shift 1 | 2021 | English + Malayalam
20210322121605 B.E./B.Tech. | Session 1 · 25 Feb, Shift 1 | 2021 | English
20210322121640 B.E./B.Tech. | Session 1 · 25 Feb, Shift 1 | 2021 | English + Gujarati
20210322121657 B.E./B.Tech. | Session 1 · 26 Feb, Shift 1 | 2021 | English + Marathi
20210322121819 B.E./B.Tech. | Session 1 · 26 Feb, Shift 1 | 2021 | English + Odia
20210322121928 B.E./B.Tech. | Session 1 · 26 Feb, Shift 1 | 2021 | English + Punjabi
20210322122035 B.E./B.Tech. | Session 1 · 26 Feb, Shift 1 | 2021 | English + Tamil
20210322122141 B.E./B.Tech. | Session 1 · 26 Feb, Shift 1 | 2021 | English + Telugu
20210322122236 B.E./B.Tech. | Session 1 · 26 Feb, Shift 1 | 2021 | English + Urdu
20210322122343 B.E./B.Tech. | Session 1 · 26 Feb, Shift 2 | 2021 | English + Assamese
20210322122437 B.E./B.Tech. | Session 1 · 26 Feb, Shift 2 | 2021 | English + Bengali
20210322122525 B.E./B.Tech. | Session 1 · 26 Feb, Shift 2 | 2021 | English
20210322122652 B.E./B.Tech. | Session 1 · 26 Feb, Shift 2 | 2021 | English + Gujarati
20210322122806 B.E./B.Tech. | Session 1 · 25 Feb, Shift 1 | 2021 | Hindi + English
20210322122823 B.E./B.Tech. | Session 1 · 26 Feb, Shift 2 | 2021 | Hindi + English
20210322122920 B.E./B.Tech. | Session 1 · 25 Feb, Shift 1 | 2021 | English + Kannada
20210322122947 B.E./B.Tech. | Session 1 · 26 Feb, Shift 2 | 2021 | English + Kannada
20210322123000 B.E./B.Tech. | Session 1 · 25 Feb, Shift 1 | 2021 | English + Malayalam
20210322123032 B.E./B.Tech. | Session 1 · 25 Feb, Shift 1 | 2021 | English + Marathi
20210322123103 B.E./B.Tech. | Session 1 · 25 Feb, Shift 1 | 2021 | English + Odia
20210322123134 B.E./B.Tech. | Session 1 · 25 Feb, Shift 1 | 2021 | English + Punjabi
20210322123202 B.E./B.Tech. | Session 1 · 26 Feb, Shift 2 | 2021 | English + Marathi
20210322123301 B.E./B.Tech. | Session 1 · 26 Feb, Shift 2 | 2021 | English + Odia
20210322123332 B.E./B.Tech. | Session 1 · 25 Feb, Shift 1 | 2021 | English + Tamil
20210322123404 B.E./B.Tech. | Session 1 · 26 Feb, Shift 2 | 2021 | English + Punjabi
20210322123419 B.E./B.Tech. | Session 1 · 25 Feb, Shift 1 | 2021 | English + Telugu
20210322123437 B.E./B.Tech. | Session 1 · 26 Feb, Shift 2 | 2021 | English + Tamil
20210322123458 B.E./B.Tech. | Session 1 · 25 Feb, Shift 1 | 2021 | English + Urdu
20210322123555 B.E./B.Tech. | Session 1 · 25 Feb, Shift 2 | 2021 | English + Assamese
20210322123606 B.E./B.Tech. | Session 1 · 26 Feb, Shift 2 | 2021 | English + Telugu
20210322123630 B.E./B.Tech. | Session 1 · 25 Feb, Shift 2 | 2021 | English + Bengali
20210322123724 B.E./B.Tech. | Session 1 · 25 Feb, Shift 2 | 2021 | English
20210322123734 B.E./B.Tech. | Session 1 · 26 Feb, Shift 2 | 2021 | English + Urdu
20210322123802 B.E./B.Tech. | Session 1 · 25 Feb, Shift 2 | 2021 | English + Gujarati
20210322123841 B.E./B.Tech. | Session 1 · 25 Feb, Shift 2 | 2021 | Hindi + English
20210322123920 B.E./B.Tech. | Session 1 · 25 Feb, Shift 2 | 2021 | English + Kannada
20210322123956 B.E./B.Tech. | Session 1 · 25 Feb, Shift 2 | 2021 | English + Malayalam
20210322124026 B.E./B.Tech. | Session 1 · 25 Feb, Shift 2 | 2021 | English + Odia
20210322124810 B.E./B.Tech. | Session 1 · 25 Feb, Shift 2 | 2021 | English + Punjabi
20210322124843 B.E./B.Tech. | Session 1 · 25 Feb, Shift 2 | 2021 | English + Tamil
20210322125000 B.E./B.Tech. | Session 1 · 25 Feb, Shift 2 | 2021 | English + Telugu
20210322125216 B.E./B.Tech. | Session 1 · 25 Feb, Shift 2 | 2021 | English + Urdu
20211018171447 B.E./B.Tech. | Session 2 · 16 Mar, Shift 1 | 2021 | English
20211018171615 B.E./B.Tech. | Session 2 · 16 Mar, Shift 2 | 2021 | English
20211018171717 B.E./B.Tech. | Session 2 · 17 Mar, Shift 1 | 2021 | English
20211018171831 B.E./B.Tech. | Session 2 · 17 Mar, Shift 2 | 2021 | English
20211018172015 B.E./B.Tech. | Session 2 · 18 Mar, Shift 1 | 2021 | English
20211018172234 B.E./B.Tech. | Session 2 · 18 Mar, Shift 2 | 2021 | English
20211018173516 B.E./B.Tech. | Session 3 · 22 Jul, Shift 2 | 2021 | English
20211018173736 B.E./B.Tech. | Session 3 · 25 Jul, Shift 1 | 2021 | English
20211018173826 B.E./B.Tech. | Session 3 · 25 Jul, Shift 2 | 2021 | English
20211018174157 B.E./B.Tech. | Session 3 · 27 Jul, Shift 1 | 2021 | English
20211018174240 B.E./B.Tech. | Session 3 · 27 Jul, Shift 2 | 2021 | English
20211018174429 B.E./B.Tech. | Session 3 · 3 Aug, Shift 1 | 2021 | English
20211018174504 B.E./B.Tech. | Session 3 · 3 Aug, Shift 2 | 2021 | English
20211018174542 B.E./B.Tech. | Session 3 · 4 Aug, Shift 1 | 2021 | English
20211018174617 B.E./B.Tech. | Session 3 · 4 Aug, Shift 2 | 2021 | English
20211018174726 B.E./B.Tech. | Session 4 · 26 Aug, Shift 1 | 2021 | English
20211018174753 B.E./B.Tech. | Session 4 · 26 Aug, Shift 2 | 2021 | English
20211018174845 B.E./B.Tech. | Session 4 · 27 Aug, Shift 1 | 2021 | English
20211018174926 B.E./B.Tech. | Session 4 · 27 Aug, Shift 2 | 2021 | English
20211018175009 B.E./B.Tech. | Session 4 · 31 Aug, Shift 1 | 2021 | English
20211018175055 B.E./B.Tech. | Session 4 · 31 Aug, Shift 2 | 2021 | English
20211018175207 B.E./B.Tech. | Session 4 · 1 Sep, Shift 2 | 2021 | English
20211018175252 B.Arch. | Session 4 · 2 Sep, Shift 1 | 2021 | English
20211018181802 B.E./B.Tech. | Session 2 · 16 Mar, Shift 1 | 2021 | English + Assamese
20211018181849 B.E./B.Tech. | Session 2 · 16 Mar, Shift 1 | 2021 | English + Bengali
20211018181939 B.E./B.Tech. | Session 2 · 16 Mar, Shift 1 | 2021 | English + Gujarati
20211018182059 B.E./B.Tech. | Session 2 · 16 Mar, Shift 1 | 2021 | English + Kannada
20211018182153 B.E./B.Tech. | Session 2 · 16 Mar, Shift 1 | 2021 | English + Marathi
20211018182248 B.E./B.Tech. | Session 2 · 16 Mar, Shift 1 | 2021 | English + Malayalam
20211018182402 B.E./B.Tech. | Session 2 · 16 Mar, Shift 1 | 2021 | English + Odia
20211018182438 B.E./B.Tech. | Session 2 · 16 Mar, Shift 1 | 2021 | English + Punjabi
20211018182526 B.E./B.Tech. | Session 2 · 16 Mar, Shift 1 | 2021 | English + Tamil
20211018182601 B.E./B.Tech. | Session 2 · 16 Mar, Shift 1 | 2021 | English + Telugu
20211018182641 B.E./B.Tech. | Session 2 · 16 Mar, Shift 1 | 2021 | English + Urdu
20211018182721 B.E./B.Tech. | Session 2 · 16 Mar, Shift 1 | 2021 | Hindi + English
20211018182925 B.E./B.Tech. | Session 2 · 16 Mar, Shift 2 | 2021 | English + Assamese
20211018183009 B.E./B.Tech. | Session 2 · 16 Mar, Shift 2 | 2021 | English + Bengali
20211018183431 B.E./B.Tech. | Session 2 · 16 Mar, Shift 2 | 2021 | English + Gujarati
20211018183500 B.E./B.Tech. | Session 2 · 16 Mar, Shift 2 | 2021 | English + Kannada
20211018183600 B.E./B.Tech. | Session 2 · 16 Mar, Shift 2 | 2021 | English + Marathi
20211018183630 B.E./B.Tech. | Session 2 · 16 Mar, Shift 2 | 2021 | English + Malayalam
20211018183728 B.E./B.Tech. | Session 2 · 16 Mar, Shift 2 | 2021 | English + Odia
20211018183756 B.E./B.Tech. | Session 2 · 16 Mar, Shift 2 | 2021 | English + Punjabi
20211018183850 B.E./B.Tech. | Session 2 · 16 Mar, Shift 2 | 2021 | English + Tamil
20211018183923 B.E./B.Tech. | Session 2 · 16 Mar, Shift 2 | 2021 | English + Telugu
20211018183954 B.E./B.Tech. | Session 2 · 16 Mar, Shift 2 | 2021 | English + Urdu
20211018184027 B.E./B.Tech. | Session 2 · 16 Mar, Shift 2 | 2021 | Hindi + English
20211018184324 B.E./B.Tech. | Session 2 · 17 Mar, Shift 1 | 2021 | English + Assamese
20211018184354 B.E./B.Tech. | Session 2 · 17 Mar, Shift 1 | 2021 | English + Bengali
20211018184422 B.E./B.Tech. | Session 2 · 17 Mar, Shift 1 | 2021 | English + Gujarati
20211018184505 B.E./B.Tech. | Session 2 · 17 Mar, Shift 1 | 2021 | English + Kannada
20211018184613 B.E./B.Tech. | Session 2 · 17 Mar, Shift 1 | 2021 | English + Marathi
20211018184642 B.E./B.Tech. | Session 2 · 17 Mar, Shift 1 | 2021 | English + Malayalam
20211018184711 B.E./B.Tech. | Session 2 · 17 Mar, Shift 1 | 2021 | English + Odia
20211018184744 B.E./B.Tech. | Session 2 · 17 Mar, Shift 1 | 2021 | English + Punjabi
20211018184809 B.E./B.Tech. | Session 2 · 17 Mar, Shift 1 | 2021 | English + Tamil
20211018184838 B.E./B.Tech. | Session 2 · 17 Mar, Shift 1 | 2021 | English + Telugu
20211018184906 B.E./B.Tech. | Session 2 · 17 Mar, Shift 1 | 2021 | English + Urdu
20211018184943 B.E./B.Tech. | Session 2 · 17 Mar, Shift 1 | 2021 | Hindi + English
20211019100009 B.E./B.Tech. | Session 2 · 17 Mar, Shift 2 | 2021 | English + Assamese
20211019100050 B.E./B.Tech. | Session 2 · 17 Mar, Shift 2 | 2021 | English + Bengali
20211019100127 B.E./B.Tech. | Session 2 · 17 Mar, Shift 2 | 2021 | English + Gujarati
20211019100236 B.E./B.Tech. | Session 2 · 17 Mar, Shift 2 | 2021 | English + Kannada
20211019100322 B.E./B.Tech. | Session 2 · 17 Mar, Shift 2 | 2021 | English + Marathi
20211019100358 B.E./B.Tech. | Session 2 · 17 Mar, Shift 2 | 2021 | English + Malayalam
20211019100450 B.E./B.Tech. | Session 2 · 17 Mar, Shift 2 | 2021 | English + Odia
20211019100530 B.E./B.Tech. | Session 2 · 17 Mar, Shift 2 | 2021 | English + Punjabi
20211019100606 B.E./B.Tech. | Session 2 · 17 Mar, Shift 2 | 2021 | English + Tamil
20211019100701 B.E./B.Tech. | Session 2 · 17 Mar, Shift 2 | 2021 | English + Telugu
20211019100740 B.E./B.Tech. | Session 2 · 17 Mar, Shift 2 | 2021 | English + Urdu
20211019100824 B.E./B.Tech. | Session 2 · 17 Mar, Shift 2 | 2021 | Hindi + English
20211019100921 B.E./B.Tech. | Session 2 · 18 Mar, Shift 1 | 2021 | English + Assamese
20211019100958 B.E./B.Tech. | Session 2 · 18 Mar, Shift 1 | 2021 | English + Bengali
20211019101052 B.E./B.Tech. | Session 2 · 18 Mar, Shift 1 | 2021 | English + Gujarati
20211019101209 B.E./B.Tech. | Session 2 · 18 Mar, Shift 1 | 2021 | English + Kannada
20211019101322 B.E./B.Tech. | Session 2 · 18 Mar, Shift 1 | 2021 | English + Marathi
20211019101403 B.E./B.Tech. | Session 2 · 18 Mar, Shift 1 | 2021 | English + Malayalam
20211019101613 B.E./B.Tech. | Session 2 · 18 Mar, Shift 1 | 2021 | English + Odia
20211019101659 B.E./B.Tech. | Session 2 · 18 Mar, Shift 1 | 2021 | English + Punjabi
20211019101756 B.E./B.Tech. | Session 2 · 18 Mar, Shift 1 | 2021 | English + Tamil
20211019101939 B.E./B.Tech. | Session 2 · 18 Mar, Shift 1 | 2021 | English + Telugu
20211019102012 B.E./B.Tech. | Session 2 · 18 Mar, Shift 1 | 2021 | English + Urdu
20211019102155 B.E./B.Tech. | Session 2 · 18 Mar, Shift 1 | 2021 | Hindi + English
20211019102352 B.E./B.Tech. | Session 2 · 18 Mar, Shift 2 | 2021 | English + Assamese
20211019102426 B.E./B.Tech. | Session 2 · 18 Mar, Shift 2 | 2021 | English + Bengali
20211019102516 B.E./B.Tech. | Session 2 · 18 Mar, Shift 2 | 2021 | English + Gujarati
20211019102558 B.E./B.Tech. | Session 2 · 18 Mar, Shift 2 | 2021 | English + Kannada
20211019102749 B.E./B.Tech. | Session 2 · 18 Mar, Shift 2 | 2021 | English + Marathi
20211019102858 B.E./B.Tech. | Session 2 · 18 Mar, Shift 2 | 2021 | English + Malayalam
20211019103009 B.E./B.Tech. | Session 2 · 18 Mar, Shift 2 | 2021 | English + Odia
20211019103152 B.E./B.Tech. | Session 2 · 18 Mar, Shift 2 | 2021 | English + Punjabi
20211019103434 B.E./B.Tech. | Session 2 · 18 Mar, Shift 2 | 2021 | English + Tamil
20211019103715 B.E./B.Tech. | Session 2 · 18 Mar, Shift 2 | 2021 | English + Telugu
20211019103756 B.E./B.Tech. | Session 2 · 18 Mar, Shift 2 | 2021 | English + Urdu
20211019103916 B.E./B.Tech. | Session 2 · 18 Mar, Shift 2 | 2021 | Hindi + English
20211019104720 B.E./B.Tech. | Session 3 · 27 Jul, Shift 1 | 2021 | English + Assamese
20211019104815 B.E./B.Tech. | Session 3 · 27 Jul, Shift 1 | 2021 | English + Bengali
20211019104905 B.E./B.Tech. | Session 3 · 27 Jul, Shift 1 | 2021 | English + Gujarati
20211019105002 B.E./B.Tech. | Session 3 · 27 Jul, Shift 1 | 2021 | Hindi + English
20211019105045 B.E./B.Tech. | Session 3 · 27 Jul, Shift 1 | 2021 | English + Kannada
20211019105121 B.E./B.Tech. | Session 3 · 27 Jul, Shift 1 | 2021 | English + Malayalam
20211019105305 B.E./B.Tech. | Session 3 · 27 Jul, Shift 1 | 2021 | English + Marathi
20211019105418 B.E./B.Tech. | Session 3 · 27 Jul, Shift 1 | 2021 | English + Odia
20211019105515 B.E./B.Tech. | Session 3 · 27 Jul, Shift 1 | 2021 | English + Punjabi
20211019105917 B.E./B.Tech. | Session 3 · 27 Jul, Shift 1 | 2021 | English + Tamil
20211019110157 B.E./B.Tech. | Session 3 · 27 Jul, Shift 1 | 2021 | English + Telugu
20211019110232 B.E./B.Tech. | Session 3 · 27 Jul, Shift 1 | 2021 | English + Urdu
20211019112529 B.E./B.Tech. | Session 3 · 27 Jul, Shift 2 | 2021 | English + Assamese
20211019112641 B.E./B.Tech. | Session 3 · 27 Jul, Shift 2 | 2021 | English + Bengali
20211019112754 B.E./B.Tech. | Session 3 · 27 Jul, Shift 2 | 2021 | English + Gujarati
20211019112845 B.E./B.Tech. | Session 3 · 27 Jul, Shift 2 | 2021 | Hindi + English
20211019113204 B.E./B.Tech. | Session 3 · 27 Jul, Shift 2 | 2021 | English + Kannada
20211019113240 B.E./B.Tech. | Session 3 · 27 Jul, Shift 2 | 2021 | English + Malayalam
20211019113415 B.E./B.Tech. | Session 3 · 27 Jul, Shift 2 | 2021 | English + Marathi
20211019113501 B.E./B.Tech. | Session 3 · 27 Jul, Shift 2 | 2021 | English + Odia
20211019113557 B.E./B.Tech. | Session 3 · 27 Jul, Shift 2 | 2021 | English + Punjabi
20211019113627 B.E./B.Tech. | Session 3 · 27 Jul, Shift 2 | 2021 | English + Tamil
20211019113907 B.E./B.Tech. | Session 3 · 27 Jul, Shift 2 | 2021 | English + Telugu
20211019114029 B.E./B.Tech. | Session 3 · 27 Jul, Shift 2 | 2021 | English + Urdu
20211019114309 B.Arch. | Session 3 · 5 Aug, Shift 2 | 2021 | English
20211019114345 B.Planning | Session 3 · 5 Aug, Shift 2 | 2021 | English
20211019114503 B.Arch & B.Planning | Session 3 · 5 Aug, Shift 2 | 2021 | English
20211019114715 B.Arch. | Session 4 · 2 Sep, Shift 2 | 2021 | English
20211019114804 B.Planning | Session 4 · 2 Sep, Shift 2 | 2021 | English
20211019114934 B.Arch & B.Planning | Session 4 · 2 Sep, Shift 2 | 2021 | English
20211019115055 B.Arch. | Session 4 · 9 Sep, Shift 2 | 2021 | English + Hindi + Urdu
20211019115234 B.Arch & B.Planning | Session 4 · 9 Sep, Shift 2 | 2021 | English + Hindi + Urdu
20211019115323 B.Planning | Session 4 · 9 Sep, Shift 2 | 2021 | English + Hindi + Urdu
20230320103050 B.Arch. | Session 1 · 23 Jun, Shift 1 | 2022 | Assamese
20230320103150 B.Arch. | Session 1 · 23 Jun, Shift 1 | 2022 | Bengali
20230320103234 B.Arch. | Session 1 · 23 Jun, Shift 1 | 2022 | English
20230320103355 B.Arch. | Session 1 · 23 Jun, Shift 1 | 2022 | Gujarati
20230320103444 B.Arch. | Session 1 · 23 Jun, Shift 1 | 2022 | Hindi
20230320103523 B.Arch. | Session 1 · 23 Jun, Shift 1 | 2022 | Kannada
20230320103618 B.Arch. | Session 1 · 23 Jun, Shift 1 | 2022 | Malayalam
20230320103657 B.Arch. | Session 1 · 23 Jun, Shift 1 | 2022 | Marathi
20230320103735 B.Arch. | Session 1 · 23 Jun, Shift 1 | 2022 | Odia
20230320103805 B.Arch. | Session 1 · 23 Jun, Shift 1 | 2022 | Punjabi
20230320103830 B.Arch. | Session 1 · 23 Jun, Shift 1 | 2022 | Tamil
20230320103904 B.Arch. | Session 1 · 23 Jun, Shift 1 | 2022 | Telugu
20230320103936 B.Arch. | Session 1 · 23 Jun, Shift 1 | 2022 | Urdu
20230320104054 B.Arch. | Session 1 · 23 Jun, Shift 2 | 2022 | Assamese
20230320104131 B.Arch. | Session 1 · 23 Jun, Shift 2 | 2022 | Bengali
20230320104550 B.Arch. | Session 1 · 23 Jun, Shift 2 | 2022 | English
20230320104700 B.Arch. | Session 1 · 23 Jun, Shift 2 | 2022 | Gujarati
20230320104747 B.Arch. | Session 1 · 23 Jun, Shift 2 | 2022 | Hindi
20230320104823 B.Arch. | Session 1 · 23 Jun, Shift 2 | 2022 | Kannada
20230320104912 B.Arch. | Session 1 · 23 Jun, Shift 2 | 2022 | Malayalam
20230320105029 B.Arch. | Session 1 · 23 Jun, Shift 2 | 2022 | Marathi
20230320105056 B.Arch. | Session 1 · 23 Jun, Shift 2 | 2022 | Odia
20230320105125 B.Arch. | Session 1 · 23 Jun, Shift 2 | 2022 | Punjabi
20230320105154 B.Arch. | Session 1 · 23 Jun, Shift 2 | 2022 | Tamil
20230320105223 B.Arch. | Session 1 · 23 Jun, Shift 2 | 2022 | Telugu
20230320105249 B.Arch. | Session 1 · 23 Jun, Shift 2 | 2022 | Urdu
20230320105436 B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Assamese
20230320105527 B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Bengali
20230320105558 B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | English
20230320105659 B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Gujarati
20230320105757 B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Hindi
20230320105829 B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Kannada
20230320105919 B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Malayalam
20230320105953 B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Marathi
20230320110031 B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Punjabi
20230320110149 B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Odia
20230320110240 B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Tamil
20230320110318 B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Telugu
20230320110437 B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Urdu
20230320110542 B.Arch & B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Assamese
20230320110613 B.Arch & B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Bengali
20230320110645 B.Arch & B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | English
20230320110711 B.Arch & B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Gujarati
20230320110736 B.Arch & B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Hindi
20230320110800 B.Arch & B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Kannada
20230320110832 B.Arch & B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Malayalam
20230320110905 B.Arch & B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Marathi
20230320110944 B.Arch & B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Odia
20230320111326 B.Arch & B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Punjabi
20230320111354 B.Arch & B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Tamil
20230320111427 B.Arch & B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Telugu
20230320111459 B.Arch & B.Planning | Session 1 · 23 Jun, Shift 2 | 2022 | Urdu
20230320112008 B.E./B.Tech. | Session 1 · 24 Jun, Shift 1 | 2022 | Assamese
20230320112044 B.E./B.Tech. | Session 1 · 24 Jun, Shift 1 | 2022 | Bengali
20230320112124 B.E./B.Tech. | Session 1 · 24 Jun, Shift 1 | 2022 | English
20230320112157 B.E./B.Tech. | Session 1 · 24 Jun, Shift 1 | 2022 | Gujarati
20230320112230 B.E./B.Tech. | Session 1 · 24 Jun, Shift 1 | 2022 | Hindi
20230320112303 B.E./B.Tech. | Session 1 · 24 Jun, Shift 1 | 2022 | Kannada
20230320112406 B.E./B.Tech. | Session 1 · 24 Jun, Shift 1 | 2022 | Malayalam
20230320112443 B.E./B.Tech. | Session 1 · 24 Jun, Shift 1 | 2022 | Marathi
20230320112527 B.E./B.Tech. | Session 1 · 24 Jun, Shift 1 | 2022 | Odia
20230320112607 B.E./B.Tech. | Session 1 · 24 Jun, Shift 1 | 2022 | Punjabi
20230320112646 B.E./B.Tech. | Session 1 · 24 Jun, Shift 1 | 2022 | Tamil
20230320112725 B.E./B.Tech. | Session 1 · 24 Jun, Shift 1 | 2022 | Telugu
20230320112838 B.E./B.Tech. | Session 1 · 24 Jun, Shift 1 | 2022 | Urdu
20230320112930 B.E./B.Tech. | Session 1 · 24 Jun, Shift 2 | 2022 | Assamese
20230320113009 B.E./B.Tech. | Session 1 · 24 Jun, Shift 2 | 2022 | Bengali
20230320113108 B.E./B.Tech. | Session 1 · 24 Jun, Shift 2 | 2022 | English
20230320113358 B.E./B.Tech. | Session 1 · 24 Jun, Shift 2 | 2022 | Hindi
20230320113433 B.E./B.Tech. | Session 1 · 24 Jun, Shift 2 | 2022 | Kannada
20230320113509 B.E./B.Tech. | Session 1 · 24 Jun, Shift 2 | 2022 | Malayalam
20230320113546 B.E./B.Tech. | Session 1 · 24 Jun, Shift 2 | 2022 | Marathi
20230320113619 B.E./B.Tech. | Session 1 · 24 Jun, Shift 2 | 2022 | Odia
20230320113654 B.E./B.Tech. | Session 1 · 24 Jun, Shift 2 | 2022 | Punjabi
20230320113756 B.E./B.Tech. | Session 1 · 24 Jun, Shift 2 | 2022 | Tamil
20230320113900 B.E./B.Tech. | Session 1 · 24 Jun, Shift 2 | 2022 | Telugu
20230320113928 B.E./B.Tech. | Session 1 · 24 Jun, Shift 2 | 2022 | Urdu
20230320120145 B.E./B.Tech. | Session 1 · 25 Jun, Shift 1 | 2022 | Assamese
20230320120220 B.E./B.Tech. | Session 1 · 25 Jun, Shift 1 | 2022 | Bengali
20230320120251 B.E./B.Tech. | Session 1 · 25 Jun, Shift 1 | 2022 | English
20230320120323 B.E./B.Tech. | Session 1 · 25 Jun, Shift 1 | 2022 | Gujarati
20230320120456 B.E./B.Tech. | Session 1 · 25 Jun, Shift 1 | 2022 | Hindi
20230320120535 B.E./B.Tech. | Session 1 · 25 Jun, Shift 1 | 2022 | Kannada
20230320120613 B.E./B.Tech. | Session 1 · 25 Jun, Shift 1 | 2022 | Malayalam
20230320120657 B.E./B.Tech. | Session 1 · 25 Jun, Shift 1 | 2022 | Marathi
20230320120748 B.E./B.Tech. | Session 1 · 25 Jun, Shift 1 | 2022 | Odia
20230320120828 B.E./B.Tech. | Session 1 · 25 Jun, Shift 1 | 2022 | Punjabi
20230320120908 B.E./B.Tech. | Session 1 · 25 Jun, Shift 1 | 2022 | Tamil
20230320120950 B.E./B.Tech. | Session 1 · 25 Jun, Shift 1 | 2022 | Telugu
20230320121022 B.E./B.Tech. | Session 1 · 25 Jun, Shift 1 | 2022 | Urdu
20230320121622 B.E./B.Tech. | Session 1 · 25 Jun, Shift 2 | 2022 | Assamese
20230320121736 B.E./B.Tech. | Session 1 · 25 Jun, Shift 2 | 2022 | Bengali
20230320124553 B.E./B.Tech. | Session 1 · 25 Jun, Shift 2 | 2022 | English
20230320124620 B.E./B.Tech. | Session 1 · 25 Jun, Shift 2 | 2022 | Gujarati
20230320124650 B.E./B.Tech. | Session 1 · 25 Jun, Shift 2 | 2022 | Hindi
20230320124728 B.E./B.Tech. | Session 1 · 25 Jun, Shift 2 | 2022 | Kannada
20230320124755 B.E./B.Tech. | Session 1 · 25 Jun, Shift 2 | 2022 | Malayalam
20230320124824 B.E./B.Tech. | Session 1 · 25 Jun, Shift 2 | 2022 | Marathi
20230320125057 B.E./B.Tech. | Session 1 · 25 Jun, Shift 2 | 2022 | Odia
20230320125127 B.E./B.Tech. | Session 1 · 25 Jun, Shift 2 | 2022 | Punjabi
20230320125157 B.E./B.Tech. | Session 1 · 25 Jun, Shift 2 | 2022 | Tamil
20230320125223 B.E./B.Tech. | Session 1 · 25 Jun, Shift 2 | 2022 | Telugu
20230320125309 B.E./B.Tech. | Session 1 · 25 Jun, Shift 2 | 2022 | Urdu
20230320130637 B.E./B.Tech. | Session 1 · 26 Jun, Shift 1 | 2022 | Assamese
20230320130713 B.E./B.Tech. | Session 1 · 26 Jun, Shift 1 | 2022 | Bengali
20230320130740 B.E./B.Tech. | Session 1 · 26 Jun, Shift 1 | 2022 | English
20230320130814 B.E./B.Tech. | Session 1 · 26 Jun, Shift 1 | 2022 | Gujarati
20230320130923 B.E./B.Tech. | Session 1 · 26 Jun, Shift 1 | 2022 | Hindi
20230320130951 B.E./B.Tech. | Session 1 · 26 Jun, Shift 1 | 2022 | Kannada
20230320131101 B.E./B.Tech. | Session 1 · 26 Jun, Shift 1 | 2022 | Malayalam
20230320131129 B.E./B.Tech. | Session 1 · 26 Jun, Shift 1 | 2022 | Marathi
20230320131157 B.E./B.Tech. | Session 1 · 26 Jun, Shift 1 | 2022 | Odia
20230320131228 B.E./B.Tech. | Session 1 · 26 Jun, Shift 1 | 2022 | Punjabi
20230320131256 B.E./B.Tech. | Session 1 · 26 Jun, Shift 1 | 2022 | Tamil
20230320131330 B.E./B.Tech. | Session 1 · 26 Jun, Shift 1 | 2022 | Telugu
20230320131356 B.E./B.Tech. | Session 1 · 26 Jun, Shift 1 | 2022 | Urdu
20230320131436 B.E./B.Tech. | Session 1 · 26 Jun, Shift 2 | 2022 | Assamese
20230320131505 B.E./B.Tech. | Session 1 · 26 Jun, Shift 2 | 2022 | Bengali
20230320131539 B.E./B.Tech. | Session 1 · 26 Jun, Shift 2 | 2022 | English
20230320131612 B.E./B.Tech. | Session 1 · 26 Jun, Shift 2 | 2022 | Gujarati
20230320131736 B.E./B.Tech. | Session 1 · 26 Jun, Shift 2 | 2022 | Hindi
20230320131802 B.E./B.Tech. | Session 1 · 26 Jun, Shift 2 | 2022 | Kannada
20230320131828 B.E./B.Tech. | Session 1 · 26 Jun, Shift 2 | 2022 | Malayalam
20230320131853 B.E./B.Tech. | Session 1 · 26 Jun, Shift 2 | 2022 | Marathi
20230320132000 B.E./B.Tech. | Session 1 · 26 Jun, Shift 2 | 2022 | Odia
20230320132039 B.E./B.Tech. | Session 1 · 26 Jun, Shift 2 | 2022 | Punjabi
20230320132124 B.E./B.Tech. | Session 1 · 26 Jun, Shift 2 | 2022 | Tamil
20230320132153 B.E./B.Tech. | Session 1 · 26 Jun, Shift 2 | 2022 | Telugu
20230320132230 B.E./B.Tech. | Session 1 · 26 Jun, Shift 2 | 2022 | Urdu
20230320133354 B.E./B.Tech. | Session 1 · 27 Jun, Shift 1 | 2022 | Assamese
20230320133424 B.E./B.Tech. | Session 1 · 27 Jun, Shift 1 | 2022 | Bengali
20230320133453 B.E./B.Tech. | Session 1 · 27 Jun, Shift 1 | 2022 | English
20230320133556 B.E./B.Tech. | Session 1 · 27 Jun, Shift 1 | 2022 | Gujarati
20230320133623 B.E./B.Tech. | Session 1 · 27 Jun, Shift 1 | 2022 | Hindi
20230320133652 B.E./B.Tech. | Session 1 · 27 Jun, Shift 1 | 2022 | Kannada
20230320133724 B.E./B.Tech. | Session 1 · 27 Jun, Shift 1 | 2022 | Malayalam
20230320133756 B.E./B.Tech. | Session 1 · 27 Jun, Shift 1 | 2022 | Marathi
20230320133837 B.E./B.Tech. | Session 1 · 27 Jun, Shift 1 | 2022 | Odia
20230320133908 B.E./B.Tech. | Session 1 · 27 Jun, Shift 1 | 2022 | Punjabi
20230320133947 B.E./B.Tech. | Session 1 · 27 Jun, Shift 1 | 2022 | Tamil
20230320134017 B.E./B.Tech. | Session 1 · 27 Jun, Shift 1 | 2022 | Telugu
20230320134046 B.E./B.Tech. | Session 1 · 27 Jun, Shift 1 | 2022 | Urdu
20230320144559 B.E./B.Tech. | Session 1 · 27 Jun, Shift 2 | 2022 | Assamese
20230320144631 B.E./B.Tech. | Session 1 · 27 Jun, Shift 2 | 2022 | Bengali
20230320144939 B.E./B.Tech. | Session 1 · 27 Jun, Shift 2 | 2022 | English
20230320145007 B.E./B.Tech. | Session 1 · 27 Jun, Shift 2 | 2022 | Gujarati
20230320145036 B.E./B.Tech. | Session 1 · 27 Jun, Shift 2 | 2022 | Hindi
20230320145114 B.E./B.Tech. | Session 1 · 27 Jun, Shift 2 | 2022 | Kannada
20230320145141 B.E./B.Tech. | Session 1 · 27 Jun, Shift 2 | 2022 | Malayalam
20230320145212 B.E./B.Tech. | Session 1 · 27 Jun, Shift 2 | 2022 | Marathi
20230320145237 B.E./B.Tech. | Session 1 · 27 Jun, Shift 2 | 2022 | Odia
20230320171949 B.E./B.Tech. | Session 1 · 27 Jun, Shift 2 | 2022 | Punjabi
20230320172019 B.E./B.Tech. | Session 1 · 27 Jun, Shift 2 | 2022 | Tamil
20230320172048 B.E./B.Tech. | Session 1 · 27 Jun, Shift 2 | 2022 | Telugu
20230320172131 B.E./B.Tech. | Session 1 · 27 Jun, Shift 2 | 2022 | Urdu
20230321125029 B.E./B.Tech. | Session 1 · 28 Jun, Shift 1 | 2022 | Assamese
20230321125414 B.E./B.Tech. | Session 1 · 28 Jun, Shift 1 | 2022 | Bengali
20230321125442 B.E./B.Tech. | Session 1 · 28 Jun, Shift 1 | 2022 | English
20230321125508 B.E./B.Tech. | Session 1 · 28 Jun, Shift 1 | 2022 | Gujarati
20230321125542 B.E./B.Tech. | Session 1 · 28 Jun, Shift 1 | 2022 | Hindi
20230321125612 B.E./B.Tech. | Session 1 · 28 Jun, Shift 1 | 2022 | Kannada
20230321125640 B.E./B.Tech. | Session 1 · 28 Jun, Shift 1 | 2022 | Malayalam
20230321125707 B.E./B.Tech. | Session 1 · 28 Jun, Shift 1 | 2022 | Marathi
20230321125735 B.E./B.Tech. | Session 1 · 28 Jun, Shift 1 | 2022 | Odia
20230321125804 B.E./B.Tech. | Session 1 · 28 Jun, Shift 1 | 2022 | Punjabi
20230321125837 B.E./B.Tech. | Session 1 · 28 Jun, Shift 1 | 2022 | Tamil
20230321125904 B.E./B.Tech. | Session 1 · 28 Jun, Shift 1 | 2022 | Telugu
20230321125929 B.E./B.Tech. | Session 1 · 28 Jun, Shift 1 | 2022 | Urdu
20230321130001 B.E./B.Tech. | Session 1 · 28 Jun, Shift 2 | 2022 | Assamese
20230321130028 B.E./B.Tech. | Session 1 · 28 Jun, Shift 2 | 2022 | Bengali
20230322124511 B.E./B.Tech. | Session 1 · 28 Jun, Shift 2 | 2022 | English
20230322124549 B.E./B.Tech. | Session 1 · 28 Jun, Shift 2 | 2022 | Gujarati
20230322124613 B.E./B.Tech. | Session 1 · 28 Jun, Shift 2 | 2022 | Hindi
20230322124645 B.E./B.Tech. | Session 1 · 28 Jun, Shift 2 | 2022 | Kannada
20230322124713 B.E./B.Tech. | Session 1 · 28 Jun, Shift 2 | 2022 | Malayalam
20230322124739 B.E./B.Tech. | Session 1 · 28 Jun, Shift 2 | 2022 | Marathi
20230322124806 B.E./B.Tech. | Session 1 · 28 Jun, Shift 2 | 2022 | Odia
20230322124833 B.E./B.Tech. | Session 1 · 28 Jun, Shift 2 | 2022 | Punjabi
20230322124856 B.E./B.Tech. | Session 1 · 28 Jun, Shift 2 | 2022 | Tamil
20230322124922 B.E./B.Tech. | Session 1 · 28 Jun, Shift 2 | 2022 | Telugu
20230322124949 B.E./B.Tech. | Session 1 · 28 Jun, Shift 2 | 2022 | Urdu
20230322125038 B.Arch. | Session 1 · 29 Jun, Shift 2 | 2022 | Assamese
20230322125137 B.Arch. | Session 1 · 29 Jun, Shift 2 | 2022 | Bengali
20230322125204 B.Arch. | Session 1 · 29 Jun, Shift 2 | 2022 | English
20230322125239 B.Arch. | Session 1 · 29 Jun, Shift 2 | 2022 | Gujarati
20230322125310 B.Arch. | Session 1 · 29 Jun, Shift 2 | 2022 | Hindi
20230322125357 B.Arch. | Session 1 · 29 Jun, Shift 2 | 2022 | Kannada
20230322125426 B.Arch. | Session 1 · 29 Jun, Shift 2 | 2022 | Malayalam
20230322125453 B.Arch. | Session 1 · 29 Jun, Shift 2 | 2022 | Marathi
20230322125519 B.Arch. | Session 1 · 29 Jun, Shift 2 | 2022 | Odia
20230322125608 B.Arch. | Session 1 · 29 Jun, Shift 2 | 2022 | Punjabi
20230322125642 B.Arch. | Session 1 · 29 Jun, Shift 2 | 2022 | Tamil
20230322125912 B.Arch. | Session 1 · 29 Jun, Shift 2 | 2022 | Telugu
20230322125938 B.Arch. | Session 1 · 29 Jun, Shift 2 | 2022 | Urdu
20230322130038 B.Arch & B.Planning | Session 1 · 29 Jun, Shift 2 | 2022 | Assamese
20230322130100 B.Arch & B.Planning | Session 1 · 29 Jun, Shift 2 | 2022 | Bengali
20230322130125 B.Arch & B.Planning | Session 1 · 29 Jun, Shift 2 | 2022 | English
20230322130152 B.Arch & B.Planning | Session 1 · 29 Jun, Shift 2 | 2022 | Hindi
20230322130221 B.Arch & B.Planning | Session 1 · 29 Jun, Shift 2 | 2022 | Kannada
20230322130249 B.Arch & B.Planning | Session 1 · 29 Jun, Shift 2 | 2022 | Malayalam
20230322130319 B.Arch & B.Planning | Session 1 · 29 Jun, Shift 2 | 2022 | Marathi
20230322130349 B.Arch & B.Planning | Session 1 · 29 Jun, Shift 2 | 2022 | Odia
20230322130415 B.Arch & B.Planning | Session 1 · 29 Jun, Shift 2 | 2022 | Punjabi
20230322130454 B.Arch & B.Planning | Session 1 · 29 Jun, Shift 2 | 2022 | Tamil
20230322130524 B.Arch & B.Planning | Session 1 · 29 Jun, Shift 2 | 2022 | Telugu
20230322130557 B.Arch & B.Planning | Session 1 · 29 Jun, Shift 2 | 2022 | Urdu
20230322130631 B.E./B.Tech. | Session 1 · 29 Jun, Shift 1 | 2022 | Assamese
20230322130656 B.E./B.Tech. | Session 1 · 29 Jun, Shift 1 | 2022 | Bengali
20230322130815 B.E./B.Tech. | Session 1 · 29 Jun, Shift 1 | 2022 | English
20230322130857 B.E./B.Tech. | Session 1 · 29 Jun, Shift 1 | 2022 | Gujarati
20230322130928 B.E./B.Tech. | Session 1 · 29 Jun, Shift 1 | 2022 | Hindi
20230322130959 B.E./B.Tech. | Session 1 · 29 Jun, Shift 1 | 2022 | Kannada
20230322131023 B.E./B.Tech. | Session 1 · 29 Jun, Shift 1 | 2022 | Malayalam
20230322131048 B.E./B.Tech. | Session 1 · 29 Jun, Shift 1 | 2022 | Marathi
20230322131152 B.E./B.Tech. | Session 1 · 29 Jun, Shift 1 | 2022 | Odia
20230322131217 B.E./B.Tech. | Session 1 · 29 Jun, Shift 1 | 2022 | Punjabi
20230322131247 B.E./B.Tech. | Session 1 · 29 Jun, Shift 1 | 2022 | Tamil
20230322131327 B.E./B.Tech. | Session 1 · 29 Jun, Shift 1 | 2022 | Telugu
20230322131403 B.E./B.Tech. | Session 1 · 29 Jun, Shift 1 | 2022 | Urdu
20230322131438 B.E./B.Tech. | Session 1 · 29 Jun, Shift 2 | 2022 | Assamese
20230322131724 B.E./B.Tech. | Session 1 · 29 Jun, Shift 2 | 2022 | Bengali
20230322131758 B.E./B.Tech. | Session 1 · 29 Jun, Shift 2 | 2022 | English
20230322131913 B.E./B.Tech. | Session 1 · 29 Jun, Shift 2 | 2022 | Gujarati
20230322131946 B.E./B.Tech. | Session 1 · 29 Jun, Shift 2 | 2022 | Hindi
20230322132021 B.E./B.Tech. | Session 1 · 29 Jun, Shift 2 | 2022 | Kannada
20230322132136 B.E./B.Tech. | Session 1 · 29 Jun, Shift 2 | 2022 | Malayalam
20230322132210 B.E./B.Tech. | Session 1 · 29 Jun, Shift 2 | 2022 | Marathi
20230322132238 B.E./B.Tech. | Session 1 · 29 Jun, Shift 2 | 2022 | Odia
20230322132306 B.E./B.Tech. | Session 1 · 29 Jun, Shift 2 | 2022 | Punjabi
20230322132336 B.E./B.Tech. | Session 1 · 29 Jun, Shift 2 | 2022 | Tamil
20230322132359 B.E./B.Tech. | Session 1 · 29 Jun, Shift 2 | 2022 | Telugu
20230322132505 B.E./B.Tech. | Session 1 · 29 Jun, Shift 2 | 2022 | Urdu
20230322132625 B.E./B.Tech. | Session 1 · 30 Jun, Shift 1 | 2022 | Assamese
20230322132650 B.E./B.Tech. | Session 1 · 30 Jun, Shift 1 | 2022 | Bengali
20230322132723 B.E./B.Tech. | Session 1 · 30 Jun, Shift 1 | 2022 | English
20230322132755 B.E./B.Tech. | Session 1 · 30 Jun, Shift 1 | 2022 | Gujarati
20230322132825 B.E./B.Tech. | Session 1 · 30 Jun, Shift 1 | 2022 | Hindi
20230322132904 B.E./B.Tech. | Session 1 · 30 Jun, Shift 1 | 2022 | Kannada
20230322133002 B.E./B.Tech. | Session 1 · 30 Jun, Shift 1 | 2022 | Malayalam
20230322133053 B.E./B.Tech. | Session 1 · 30 Jun, Shift 1 | 2022 | Marathi
20230322133127 B.E./B.Tech. | Session 1 · 30 Jun, Shift 1 | 2022 | Odia
20230322133153 B.E./B.Tech. | Session 1 · 30 Jun, Shift 1 | 2022 | Punjabi
20230322133230 B.E./B.Tech. | Session 1 · 30 Jun, Shift 1 | 2022 | Tamil
20230322133256 B.E./B.Tech. | Session 1 · 30 Jun, Shift 1 | 2022 | Telugu
20230322133355 B.E./B.Tech. | Session 1 · 30 Jun, Shift 1 | 2022 | Urdu
20230323102447 B.E./B.Tech. | Session 2 · 25 Jul, Shift 1 | 2022 | Assamese
20230323102611 B.E./B.Tech. | Session 2 · 25 Jul, Shift 1 | 2022 | Bengali
20230323110141 B.E./B.Tech. | Session 2 · 25 Jul, Shift 1 | 2022 | English
20230323110209 B.E./B.Tech. | Session 2 · 25 Jul, Shift 1 | 2022 | Gujarati
20230323110240 B.E./B.Tech. | Session 2 · 25 Jul, Shift 1 | 2022 | Hindi
20230323110311 B.E./B.Tech. | Session 2 · 25 Jul, Shift 1 | 2022 | Kannada
20230323110413 B.E./B.Tech. | Session 2 · 25 Jul, Shift 1 | 2022 | Malayalam
20230323110440 B.E./B.Tech. | Session 2 · 25 Jul, Shift 1 | 2022 | Marathi
20230323110519 B.E./B.Tech. | Session 2 · 25 Jul, Shift 1 | 2022 | Odia
20230323110549 B.E./B.Tech. | Session 2 · 25 Jul, Shift 1 | 2022 | Punjabi
20230323110812 B.E./B.Tech. | Session 2 · 25 Jul, Shift 1 | 2022 | Tamil
20230323110857 B.E./B.Tech. | Session 2 · 25 Jul, Shift 1 | 2022 | Telugu
20230323110930 B.E./B.Tech. | Session 2 · 25 Jul, Shift 1 | 2022 | Urdu
20230323111021 B.E./B.Tech. | Session 2 · 25 Jul, Shift 2 | 2022 | Assamese
20230323111102 B.E./B.Tech. | Session 2 · 25 Jul, Shift 2 | 2022 | Bengali
20230323111139 B.E./B.Tech. | Session 2 · 25 Jul, Shift 2 | 2022 | English
20230323111209 B.E./B.Tech. | Session 2 · 25 Jul, Shift 2 | 2022 | Gujarati
20230323111245 B.E./B.Tech. | Session 2 · 25 Jul, Shift 2 | 2022 | Hindi
20230323111347 B.E./B.Tech. | Session 2 · 25 Jul, Shift 2 | 2022 | Kannada
20230323111424 B.E./B.Tech. | Session 2 · 25 Jul, Shift 2 | 2022 | Malayalam
20230323111502 B.E./B.Tech. | Session 2 · 25 Jul, Shift 2 | 2022 | Marathi
20230323111540 B.E./B.Tech. | Session 2 · 25 Jul, Shift 2 | 2022 | Odia
20230323111607 B.E./B.Tech. | Session 2 · 25 Jul, Shift 2 | 2022 | Punjabi
20230323111640 B.E./B.Tech. | Session 2 · 25 Jul, Shift 2 | 2022 | Tamil
20230323111714 B.E./B.Tech. | Session 2 · 25 Jul, Shift 2 | 2022 | Telugu
20230323111743 B.E./B.Tech. | Session 2 · 25 Jul, Shift 2 | 2022 | Urdu
20230323113214 B.E./B.Tech. | Session 2 · 26 Jul, Shift 1 | 2022 | Assamese
20230323113404 B.E./B.Tech. | Session 2 · 26 Jul, Shift 1 | 2022 | Bengali
20230323113530 B.E./B.Tech. | Session 2 · 26 Jul, Shift 1 | 2022 | English
20230323113613 B.E./B.Tech. | Session 2 · 26 Jul, Shift 1 | 2022 | Gujarati
20230323113641 B.E./B.Tech. | Session 2 · 26 Jul, Shift 1 | 2022 | Hindi
20230323113715 B.E./B.Tech. | Session 2 · 26 Jul, Shift 1 | 2022 | Kannada
20230323115001 B.E./B.Tech. | Session 2 · 26 Jul, Shift 1 | 2022 | Marathi
20230323115038 B.E./B.Tech. | Session 2 · 26 Jul, Shift 1 | 2022 | Odia
20230323115114 B.E./B.Tech. | Session 2 · 26 Jul, Shift 1 | 2022 | Punjabi
20230323115216 B.E./B.Tech. | Session 2 · 26 Jul, Shift 1 | 2022 | Tamil
20230323115302 B.E./B.Tech. | Session 2 · 26 Jul, Shift 1 | 2022 | Telugu
20230323115332 B.E./B.Tech. | Session 2 · 26 Jul, Shift 1 | 2022 | Urdu
20230323115416 B.E./B.Tech. | Session 2 · 26 Jul, Shift 2 | 2022 | Assamese
20230323115440 B.E./B.Tech. | Session 2 · 26 Jul, Shift 2 | 2022 | Bengali
20230323115506 B.E./B.Tech. | Session 2 · 26 Jul, Shift 2 | 2022 | English
20230323115529 B.E./B.Tech. | Session 2 · 26 Jul, Shift 2 | 2022 | Gujarati
20230323115648 B.E./B.Tech. | Session 2 · 26 Jul, Shift 2 | 2022 | Hindi
20230323115720 B.E./B.Tech. | Session 2 · 26 Jul, Shift 2 | 2022 | Kannada
20230323115800 B.E./B.Tech. | Session 2 · 26 Jul, Shift 2 | 2022 | Malayalam
20230323115841 B.E./B.Tech. | Session 2 · 26 Jul, Shift 2 | 2022 | Odia
20230323120146 B.E./B.Tech. | Session 2 · 26 Jul, Shift 2 | 2022 | Punjabi
20230323120214 B.E./B.Tech. | Session 2 · 26 Jul, Shift 2 | 2022 | Tamil
20230323120258 B.E./B.Tech. | Session 2 · 26 Jul, Shift 2 | 2022 | Telugu
20230323120323 B.E./B.Tech. | Session 2 · 26 Jul, Shift 2 | 2022 | Urdu
20230323120404 B.E./B.Tech. | Session 2 · 27 Jul, Shift 1 | 2022 | Assamese
20230323120435 B.E./B.Tech. | Session 2 · 27 Jul, Shift 1 | 2022 | Bengali
20230323120502 B.E./B.Tech. | Session 2 · 27 Jul, Shift 1 | 2022 | English
20230323120527 B.E./B.Tech. | Session 2 · 27 Jul, Shift 1 | 2022 | Gujarati
20230323120604 B.E./B.Tech. | Session 2 · 27 Jul, Shift 1 | 2022 | Hindi
20230323120654 B.E./B.Tech. | Session 2 · 27 Jul, Shift 1 | 2022 | Kannada
20230323120725 B.E./B.Tech. | Session 2 · 27 Jul, Shift 1 | 2022 | Malayalam
20230323120752 B.E./B.Tech. | Session 2 · 27 Jul, Shift 1 | 2022 | Marathi
20230323120820 B.E./B.Tech. | Session 2 · 27 Jul, Shift 1 | 2022 | Odia
20230323121035 B.E./B.Tech. | Session 2 · 27 Jul, Shift 1 | 2022 | Punjabi
20230323121149 B.E./B.Tech. | Session 2 · 27 Jul, Shift 1 | 2022 | Tamil
20230323121220 B.E./B.Tech. | Session 2 · 27 Jul, Shift 1 | 2022 | Telugu
20230323121324 B.E./B.Tech. | Session 2 · 27 Jul, Shift 1 | 2022 | Urdu
20230323121400 B.E./B.Tech. | Session 2 · 27 Jul, Shift 2 | 2022 | Assamese
20230323121431 B.E./B.Tech. | Session 2 · 27 Jul, Shift 2 | 2022 | Bengali
20230323121459 B.E./B.Tech. | Session 2 · 27 Jul, Shift 2 | 2022 | English
20230323121530 B.E./B.Tech. | Session 2 · 27 Jul, Shift 2 | 2022 | Gujarati
20230323121605 B.E./B.Tech. | Session 2 · 27 Jul, Shift 2 | 2022 | Hindi
20230323121634 B.E./B.Tech. | Session 2 · 27 Jul, Shift 2 | 2022 | Kannada
20230323121703 B.E./B.Tech. | Session 2 · 27 Jul, Shift 2 | 2022 | Malayalam
20230323121735 B.E./B.Tech. | Session 2 · 27 Jul, Shift 2 | 2022 | Marathi
20230323121804 B.E./B.Tech. | Session 2 · 27 Jul, Shift 2 | 2022 | Odia
20230323121832 B.E./B.Tech. | Session 2 · 27 Jul, Shift 2 | 2022 | Punjabi
20230323121934 B.E./B.Tech. | Session 2 · 27 Jul, Shift 2 | 2022 | Tamil
20230323122034 B.E./B.Tech. | Session 2 · 27 Jul, Shift 2 | 2022 | Telugu
20230323122101 B.E./B.Tech. | Session 2 · 27 Jul, Shift 2 | 2022 | Urdu
20230323122133 B.E./B.Tech. | Session 2 · 28 Jul, Shift 1 | 2022 | Assamese
20230323122210 B.E./B.Tech. | Session 2 · 28 Jul, Shift 1 | 2022 | Bengali
20230323122245 B.E./B.Tech. | Session 2 · 28 Jul, Shift 1 | 2022 | English
20230323122311 B.E./B.Tech. | Session 2 · 28 Jul, Shift 1 | 2022 | Gujarati
20230323122343 B.E./B.Tech. | Session 2 · 28 Jul, Shift 1 | 2022 | Hindi
20230323122423 B.E./B.Tech. | Session 2 · 28 Jul, Shift 1 | 2022 | Kannada
20230323122453 B.E./B.Tech. | Session 2 · 28 Jul, Shift 1 | 2022 | Malayalam
20230323122522 B.E./B.Tech. | Session 2 · 28 Jul, Shift 1 | 2022 | Marathi
20230323122555 B.E./B.Tech. | Session 2 · 28 Jul, Shift 1 | 2022 | Odia
20230323122845 B.E./B.Tech. | Session 2 · 28 Jul, Shift 1 | 2022 | Punjabi
20230323122924 B.E./B.Tech. | Session 2 · 28 Jul, Shift 1 | 2022 | Tamil
20230323122950 B.E./B.Tech. | Session 2 · 28 Jul, Shift 1 | 2022 | Telugu
20230323123020 B.E./B.Tech. | Session 2 · 28 Jul, Shift 1 | 2022 | Urdu
20230323123156 B.E./B.Tech. | Session 2 · 28 Jul, Shift 2 | 2022 | Assamese
20230323123230 B.E./B.Tech. | Session 2 · 28 Jul, Shift 2 | 2022 | Bengali
20230323123259 B.E./B.Tech. | Session 2 · 28 Jul, Shift 2 | 2022 | English
20230323123414 B.E./B.Tech. | Session 2 · 28 Jul, Shift 2 | 2022 | Gujarati
20230323123449 B.E./B.Tech. | Session 2 · 28 Jul, Shift 2 | 2022 | Hindi
20230323123517 B.E./B.Tech. | Session 2 · 28 Jul, Shift 2 | 2022 | Kannada
20230323131641 B.E./B.Tech. | Session 2 · 28 Jul, Shift 2 | 2022 | Malayalam
20230323131713 B.E./B.Tech. | Session 2 · 28 Jul, Shift 2 | 2022 | Marathi
20230323131739 B.E./B.Tech. | Session 2 · 28 Jul, Shift 2 | 2022 | Odia
20230323131837 B.E./B.Tech. | Session 2 · 28 Jul, Shift 2 | 2022 | Tamil
20230323131910 B.E./B.Tech. | Session 2 · 28 Jul, Shift 2 | 2022 | Telugu
20230323131937 B.E./B.Tech. | Session 2 · 28 Jul, Shift 2 | 2022 | Urdu
20230323132014 B.E./B.Tech. | Session 2 · 29 Jul, Shift 1 | 2022 | Assamese
20230323132042 B.E./B.Tech. | Session 2 · 29 Jul, Shift 1 | 2022 | Bengali
20230323132111 B.E./B.Tech. | Session 2 · 29 Jul, Shift 1 | 2022 | English
20230323132204 B.E./B.Tech. | Session 2 · 29 Jul, Shift 1 | 2022 | Gujarati
20230323132241 B.E./B.Tech. | Session 2 · 29 Jul, Shift 1 | 2022 | Hindi
20230323132312 B.E./B.Tech. | Session 2 · 29 Jul, Shift 1 | 2022 | Kannada
20230323132359 B.E./B.Tech. | Session 2 · 29 Jul, Shift 1 | 2022 | Malayalam
20230323134057 B.E./B.Tech. | Session 2 · 29 Jul, Shift 1 | 2022 | Marathi
20230323134143 B.E./B.Tech. | Session 2 · 29 Jul, Shift 1 | 2022 | Odia
20230323134234 B.E./B.Tech. | Session 2 · 29 Jul, Shift 1 | 2022 | Punjabi
20230323134320 B.E./B.Tech. | Session 2 · 29 Jul, Shift 1 | 2022 | Tamil
20230323134409 B.E./B.Tech. | Session 2 · 29 Jul, Shift 1 | 2022 | Telugu
20230323134447 B.E./B.Tech. | Session 2 · 29 Jul, Shift 1 | 2022 | Urdu
20230323134605 B.E./B.Tech. | Session 2 · 29 Jul, Shift 2 | 2022 | Assamese
20230323134748 B.E./B.Tech. | Session 2 · 29 Jul, Shift 2 | 2022 | Bengali
20230323134838 B.E./B.Tech. | Session 2 · 29 Jul, Shift 2 | 2022 | English
20230323140804 B.E./B.Tech. | Session 2 · 29 Jul, Shift 2 | 2022 | Gujarati
20230323140834 B.E./B.Tech. | Session 2 · 29 Jul, Shift 2 | 2022 | Hindi
20230323140901 B.E./B.Tech. | Session 2 · 29 Jul, Shift 2 | 2022 | Kannada
20230323140927 B.E./B.Tech. | Session 2 · 29 Jul, Shift 2 | 2022 | Malayalam
20230323141006 B.E./B.Tech. | Session 2 · 29 Jul, Shift 2 | 2022 | Marathi
20230323141117 B.E./B.Tech. | Session 2 · 29 Jul, Shift 2 | 2022 | Punjabi
20230323141154 B.E./B.Tech. | Session 2 · 29 Jul, Shift 2 | 2022 | Tamil
20230323141221 B.E./B.Tech. | Session 2 · 29 Jul, Shift 2 | 2022 | Telugu
20230323141825 B.E./B.Tech. | Session 2 · 29 Jul, Shift 2 | 2022 | Odia
20230323142025 B.E./B.Tech. | Session 2 · 29 Jul, Shift 2 | 2022 | Urdu
20230323142110 B.E./B.Tech. | Session 2 · 30 Jul, Shift 2 | 2022 | Assamese
20230323142146 B.E./B.Tech. | Session 2 · 30 Jul, Shift 2 | 2022 | Bengali
20230323142211 B.E./B.Tech. | Session 2 · 30 Jul, Shift 2 | 2022 | English
20230323144839 B.E./B.Tech. | Session 2 · 30 Jul, Shift 2 | 2022 | Hindi
20230323144912 B.E./B.Tech. | Session 2 · 30 Jul, Shift 2 | 2022 | Kannada
20230323144952 B.E./B.Tech. | Session 2 · 30 Jul, Shift 2 | 2022 | Malayalam
20230323145040 B.E./B.Tech. | Session 2 · 30 Jul, Shift 2 | 2022 | Marathi
20230323145110 B.E./B.Tech. | Session 2 · 30 Jul, Shift 2 | 2022 | Odia
20230323145141 B.E./B.Tech. | Session 2 · 30 Jul, Shift 2 | 2022 | Punjabi
20230323145205 B.E./B.Tech. | Session 2 · 30 Jul, Shift 2 | 2022 | Tamil
20230323145231 B.E./B.Tech. | Session 2 · 30 Jul, Shift 2 | 2022 | Telugu
20230323145259 B.E./B.Tech. | Session 2 · 30 Jul, Shift 2 | 2022 | Urdu
20230323154834 B.Arch. | Session 2 · 30 Jul, Shift 1 | 2022 | Assamese
20230323154909 B.Arch. | Session 2 · 30 Jul, Shift 1 | 2022 | Bengali
20230323154942 B.Arch. | Session 2 · 30 Jul, Shift 1 | 2022 | English
20230323155008 B.Arch. | Session 2 · 30 Jul, Shift 1 | 2022 | Gujarati
20230323155041 B.Arch. | Session 2 · 30 Jul, Shift 1 | 2022 | Kannada
20230323155108 B.Arch. | Session 2 · 30 Jul, Shift 1 | 2022 | Hindi
20230323155134 B.Arch. | Session 2 · 30 Jul, Shift 1 | 2022 | Malayalam
20230323155205 B.Arch. | Session 2 · 30 Jul, Shift 1 | 2022 | Marathi
20230323155319 B.Arch. | Session 2 · 30 Jul, Shift 1 | 2022 | Odia
20230323155343 B.Arch. | Session 2 · 30 Jul, Shift 1 | 2022 | Punjabi
20230323155408 B.Arch. | Session 2 · 30 Jul, Shift 1 | 2022 | Tamil
20230323155435 B.Arch. | Session 2 · 30 Jul, Shift 1 | 2022 | Telugu
20230323155511 B.Arch. | Session 2 · 30 Jul, Shift 1 | 2022 | Urdu
20230323155540 B.Arch & B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Assamese
20230323155608 B.Arch & B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Bengali
20230323155634 B.Arch & B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | English
20230323155702 B.Arch & B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Gujarati
20230323155800 B.Arch & B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Hindi
20230323155831 B.Arch & B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Kannada
20230323155857 B.Arch & B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Malayalam
20230323155929 B.Arch & B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Marathi
20230323160000 B.Arch & B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Odia
20230323160025 B.Arch & B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Punjabi
20230323160054 B.Arch & B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Tamil
20230323160120 B.Arch & B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Telugu
20230323160154 B.Arch & B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Urdu
20230323160223 B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Assamese
20230323160248 B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Bengali
20230323160314 B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | English
20230323160434 B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Gujarati
20230323160502 B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Hindi
20230323160541 B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Kannada
20230323160649 B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Malayalam
20230323160734 B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Odia
20230323160805 B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Punjabi
20230323160915 B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Tamil
20230323160946 B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Telugu
20230323161018 B.Planning | Session 2 · 30 Jul, Shift 1 | 2022 | Urdu
20230926122347 B.E./B.Tech. | Session 2 · 10 Apr, Shift 1 | 2023 | Hindi + English
20230926122409 B.E./B.Tech. | Session 2 · 10 Apr, Shift 2 | 2023 | Hindi + English
20230926122544 B.E./B.Tech. | Session 2 · 11 Apr, Shift 2 | 2023 | Hindi + English
20230926122615 B.E./B.Tech. | Session 2 · 11 Apr, Shift 1 | 2023 | Hindi + English
20230926122740 B.Planning | Session 2 · 12 Apr, Shift 2 | 2023 | Hindi + English
20230926122848 B.Arch. | Session 2 · 12 Apr, Shift 2 | 2023 | Hindi + English
20230926122935 B.Arch & B.Planning | Session 2 · 12 Apr, Shift 2 | 2023 | Hindi + English
20230926123104 B.E./B.Tech. | Session 2 · 12 Apr, Shift 1 | 2023 | Hindi + English
20230926123157 B.E./B.Tech. | Session 2 · 13 Apr, Shift 1 | 2023 | Hindi + English
20230926123348 B.E./B.Tech. | Session 2 · 13 Apr, Shift 2 | 2023 | Hindi + English
20230926123456 B.E./B.Tech. | Session 2 · 8 Apr, Shift 1 | 2023 | Hindi + English
20230926123626 B.E./B.Tech. | Session 2 · 8 Apr, Shift 2 | 2023 | Hindi + English
20230926123659 B.E./B.Tech. | Session 2 · 6 Apr, Shift 1 | 2023 | Hindi + English
20230926123934 B.E./B.Tech. | Session 2 · 6 Apr, Shift 2 | 2023 | Hindi + English
20230926124011 B.E./B.Tech. | Session 2 · 15 Apr, Shift 1 | 2023 | Hindi + English
20231107224206 B.Arch. | Session 1 · 28 Jan, Shift 2 | 2023 | English + Assamese
20231107224447 B.Arch. | Session 1 · 28 Jan, Shift 2 | 2023 | English + Bengali
20231107224629 B.Arch. | Session 1 · 28 Jan, Shift 2 | 2023 | English + Gujarati
20231107225126 B.Arch. | Session 1 · 28 Jan, Shift 2 | 2023 | Hindi + English
20231107225833 B.Arch. | Session 1 · 28 Jan, Shift 2 | 2023 | English + Kannada
20231107225952 B.Arch. | Session 1 · 28 Jan, Shift 2 | 2023 | English + Malayalam
20231107230318 B.Arch. | Session 1 · 28 Jan, Shift 2 | 2023 | English + Marathi
20231107230515 B.Arch. | Session 1 · 28 Jan, Shift 2 | 2023 | English + Odia
20231107233100 B.Arch. | Session 1 · 28 Jan, Shift 2 | 2023 | English + Punjabi
20231107233151 B.Arch. | Session 1 · 28 Jan, Shift 2 | 2023 | English + Tamil
20231107233302 B.Arch. | Session 1 · 28 Jan, Shift 2 | 2023 | English + Telugu
20231107233547 B.Arch. | Session 1 · 28 Jan, Shift 2 | 2023 | English + Urdu
20231107233810 B.Arch & B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | Hindi + English
20231107234019 B.Arch & B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Kannada
20231107234113 B.Arch & B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Malayalam
20231107234220 B.Arch & B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Marathi
20231107234446 B.Arch & B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Odia
20231107234548 B.Arch & B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Punjabi
20231107234752 B.Arch & B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Tamil
20231107234848 B.Arch & B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Telugu
20231107234957 B.Arch & B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Urdu
20231107235240 B.Arch & B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Assamese
20231107235441 B.Arch & B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Bengali
20231107235648 B.Arch & B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Gujarati
20231108000004 B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | Hindi + English
20231108000143 B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Kannada
20231108000240 B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Malayalam
20231108001206 B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Marathi
20231108001317 B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Odia
20231108001425 B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Punjabi
20231108001620 B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Tamil
20231108001843 B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Telugu
20231108001926 B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Urdu
20231108002258 B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Assamese
20231108002356 B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Bengali
20231108002434 B.Planning | Session 1 · 28 Jan, Shift 2 | 2023 | English + Gujarati
20250306190223 B.E./B.Tech. | Session 2 · 8 Apr, Shift 2 | 2024 | Hindi + English
20250306190254 B.E./B.Tech. | Session 2 · 8 Apr, Shift 1 | 2024 | Hindi + English
20250306190349 B.E./B.Tech. | Session 2 · 6 Apr, Shift 2 | 2024 | Hindi + English
20250306190456 B.E./B.Tech. | Session 2 · 6 Apr, Shift 1 | 2024 | Hindi + English
20250306190558 B.Planning | Session 2 · 12 Apr, Shift 1 | 2024 | Hindi + English
20250306190659 B.Arch & B.Planning | Session 2 · 12 Apr, Shift 1 | 2024 | Hindi + English
20250306190804 B.Arch. | Session 2 · 12 Apr, Shift 1 | 2024 | Hindi + English
20250306191139 B.E./B.Tech. | Session 2 · 9 Apr, Shift 2 | 2024 | Hindi + English
20250306191312 B.E./B.Tech. | Session 2 · 5 Apr, Shift 2 | 2024 | Hindi + English
20250306191403 B.E./B.Tech. | Session 2 · 5 Apr, Shift 1 | 2024 | Hindi + English
20250306191500 B.E./B.Tech. | Session 2 · 4 Apr, Shift 1 | 2024 | Hindi + English
20250306191610 B.E./B.Tech. | Session 2 · 4 Apr, Shift 2 | 2024 | Hindi + English
20250306191640 B.E./B.Tech. | Session 2 · 9 Apr, Shift 1 | 2024 | Hindi + English
20250715180818 B.E./B.Tech. | Session 2 · 2 Apr, Shift 2 | 2025 | Hindi + English
20250715181154 B.Planning | Session 2 · 9 Apr, Shift 1 | 2025 | Hindi + English
20250715181556 B.E./B.Tech. | Session 2 · 8 Apr, Shift 2 | 2025 | Hindi + English
20250715181705 B.E./B.Tech. | Session 2 · 7 Apr, Shift 2 | 2025 | Hindi + English
20250715181804 B.E./B.Tech. | Session 2 · 7 Apr, Shift 1 | 2025 | Hindi + English
20250715181844 B.E./B.Tech. | Session 2 · 4 Apr, Shift 2 | 2025 | Hindi + English
20250715182000 B.E./B.Tech. | Session 2 · 4 Apr, Shift 1 | 2025 | Hindi + English
20250715182051 B.E./B.Tech. | Session 2 · 3 Apr, Shift 2 | 2025 | Hindi + English
20250715182146 B.E./B.Tech. | Session 2 · 3 Apr, Shift 1 | 2025 | Hindi + English
20250715182237 B.E./B.Tech. | Session 2 · 2 Apr, Shift 1 | 2025 | Hindi + English
20250910115325 B.Arch. | Session 1 · 24 Jan, Shift 2 | 2024 | Hindi + English
20250910115416 B.Arch & B.Planning | Session 1 · 24 Jan, Shift 2 | 2024 | Hindi + English
20250910115514 B.Planning | Session 1 · 24 Jan, Shift 2 | 2024 | Hindi + English
20250910115616 B.E./B.Tech. | Session 1 · 1 Feb, Shift 1 | 2024 | Hindi + English
20250910115723 B.E./B.Tech. | Session 1 · 1 Feb, Shift 2 | 2024 | Hindi + English
20250910115805 B.E./B.Tech. | Session 1 · 27 Jan, Shift 1 | 2024 | Hindi + English
20250910115932 B.E./B.Tech. | Session 1 · 29 Jan, Shift 1 | 2024 | Hindi + English
20250910120036 B.E./B.Tech. | Session 1 · 30 Jan, Shift 1 | 2024 | Hindi + English
20250910120131 B.E./B.Tech. | Session 1 · 30 Jan, Shift 2 | 2024 | Hindi + English
20250910120211 B.E./B.Tech. | Session 1 · 31 Jan, Shift 1 | 2024 | Hindi + English
20250910120321 B.E./B.Tech. | Session 1 · 31 Jan, Shift 2 | 2024 | Hindi + English`;
/** [address, "subject | session · date, shift | year | language"] */
export const JEE_MAIN = LIST.trim().split("\n").map((l): [string, string] => [`https://nta.ac.in/Download/ExamPaper/Paper_${l.slice(0, 14)}.pdf`, l.slice(15)]);
export const JEE_LANGS = [...new Set(JEE_MAIN.map(([, n]) => n.split(" | ")[3]))];
