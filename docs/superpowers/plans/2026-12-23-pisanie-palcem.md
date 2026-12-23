# Pisanie liter palcem (SPEC §11 „Po MVP”)

ANALIZA §2.2, punkt 8: „(opcjonalnie później) Rysuj literkę palcem po śladzie”. SPEC §1 i §11: „rysowanie
liter palcem” po MVP, bez dalszych szczegółów. Po co: ruch ręki utrwala kształt litery, a litery mylone (b, d,
p) różnią się właśnie kierunkiem kresek.

## Decyzje

1. **Nowe zadanie E9 „Napisz literę”, bez oceniania.** Jak E1: nie zmienia pudełka, nie liczy się do
   skuteczności, nie ma błędu.
2. **Kłębek włóczki na literze.** Na karcie stoi ta sama litera co na kafelkach (Andika, pogrubiona), jasna.
   Na początku kreski leży kłębek. Dziecko prowadzi go palcem po literze, a za nim zostaje nitka. Gdy cała
   litera jest gotowa, ciemnieje i słychać jej głoskę.
3. **Najpierw pokazuje łapka kotka** („Popatrz, jak się pisze” + głoska), potem „Teraz ty! Prowadź kłębek
   palcem”. Dziecko może zacząć w każdej chwili; dotknięcie obok kłębka niczego nie przerywa. Po 8 s, w
   których kłębek nie ruszył dalej (także gdy dziecko ciągnie go w złą stronę), łapka pokazuje resztę litery,
   od miejsca, w którym leży kłębek.
4. **Wolno oderwać palec i wolno zjechać z litery.** Kłębek czeka tam, gdzie go zostawiono, i podskakuje,
   gdy dziecko dotknie obok. Palec może być do 110 jednostek od środka kreski (1000 = rozmiar czcionki; na
   tablecie to 54–80 px).
5. **Kreski po kolei i od początku.** Kolejność i kierunek jak w elementarzach: z góry na dół, z lewej na
   prawo, brzuszki od góry, znak nad literą i ogonek na końcu. Kreski nie da się narysować od końca: kłębek
   rusza tylko ze swojego miejsca.
6. **Kiedy.** Zaraz po „Poznaj literkę” każdej nowej litery. Małych liter przychodzi jednego dnia do trzech (w
   krótkiej sesji do dwóch), a „b”, „d” i „p”, które najłatwiej pomylić, są w swoich trójkach ostatnie, więc
   żadnej nie wolno pominąć. Gdy sesja nie ma nowej litery, raz w jej połowie znana litera: najpierw mylona w
   ostatnich dniach, potem będąca w nauce, potem dowolna. Gdy nowa litera przyjdzie dopiero później w sesji,
   dziecko pisze obie.
7. **Które litery.** Wszystkie pojedyncze, wielkie i małe, razem 64 kształty. Dwuznaki nie (SZ to dwie litery,
   które dziecko już pisało). „Ł” i „ł” to jeden element: dziecko pisze ten kształt, w którym czyta (mały, gdy zna
   małą „l”, a rodzic nie wybrał „Tylko wielkie”).
8. **Litery drukowane, nie szkolne pisane.** Zadanie uczy kształtu, który dziecko czyta, a nie kaligrafii. Mówi o
   tym opis w ustawieniach, a kto woli zostawić pisanie szkole, wyłącza zadanie („Pisanie palcem”, domyślnie
   włączone).
9. **Dochodzi do zadań sesji, a nie zabiera im miejsca.** Sesja ma tyle samo zadań z czytaniem co dotąd
   (20 albo 12) i do tego jedno, w dniu małych liter do trzech z pisaniem, po ok. pół minuty. Tylko limit
   czasu (SPEC §5.1) jest ten sam, więc bardzo powolnemu dziecku może zabraknąć zadania. W pierwszej wersji pisanie
   zajmowało miejsce jednego z dwunastu zadań i w krótkich sesjach program zwalniał o kilka dni w miesiącu.

## Technika

- `src/content/strokes.ts` – kreski liter jako ścieżki (M, L, C) w jednostkach czcionki, linia podstawowa 0.
- `src/session/tracing.ts` – czysty stan zadania: `strokeLine()` zamienia ścieżkę na punkty co 4 jednostki,
  `follow()` przesuwa kłębek za palcem. Między dwoma zdarzeniami palca droga jest dzielona na krótkie kroki, więc
  szybki ruch niczego nie gubi. Szukany jest najbliższy punkt najwyżej 240 jednostek przed kłębkiem, więc
  sąsiednia część litery („e”, „a”) nie przejmuje kłębka.
- Litera na karcie to prawdziwy znak czcionki. To, że kreski leżą wewnątrz niej, że żadna jej część nie
  została bez kreski i że cała mieści się na karcie, sprawdza `e2e/strokes.spec.ts` w obu przeglądarkach na
  działającej czcionce.
- Planista: `BlockEntry.trace` po wstępie litery i `traceCandidates()`. Długość sesji podaje `sessionTasks()`:
  tyle zadań, ile było, i te z pisaniem; liczbę kropek u góry, znaną z wyprzedzeniem, `sessionDots()`. Zadanie nie liczy się do limitu wystąpień elementu, więc nie
  zabiera mu powtórek.
- Palce śledzi całe tło zadania, a nie kłębek: pod palcem elementy się zmieniają, a przeglądarka wysyła dotyk do
  tego, na którym się zaczął, także już usuniętego.

## Kolejność prac

- [x] Kreski 64 kształtów i test na czcionce.
- [x] Stan zadania i testy.
- [x] Planista, parametry, ustawienie rodzica, symulacja.
- [x] Dwie frazy z syntezatora.
- [x] Ekran, testy, zrzuty na trzech rozmiarach.
- [x] Dokumentacja, przegląd, publikacja.
