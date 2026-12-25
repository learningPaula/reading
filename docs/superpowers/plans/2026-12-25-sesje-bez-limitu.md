# Sesje bez limitu dziennego

Życzenie właściciela (2026-12-25): „brak limitu sesji uczenia by default”. Dotąd: jedna sesja dziennie, po
niej ▶ otwiera album, a rodzic może odblokować jedną dodatkową, z samymi powtórkami (SPEC §3.1, §3.5, §11).

Samo zdjęcie limitu nie wystarcza. Pomiar przy czterech sesjach dziennie (85% dobrych odpowiedzi): pierwszego
dnia miały 4, 2, 2 i 0 zadań (czwarta z komunikatem „Brakuje nagrań”), drugiego 3, 1, 1 i 1. Silnik zakładał
jedną sesję dziennie: co przyszło dziś, było „nowe” do północy, więc późniejsze sesje tego nie ćwiczyły, a
następny krok i tak czekał do jutra.

## Decyzje

1. **Ustawienie „Sesje w ciągu dnia”:** „Bez limitu” (domyślne, także na tabletach po aktualizacji) albo „Jedna
   dziennie”, czyli wszystko tak jak dotąd: album pod ▶, „Do jutra!” i przycisk dodatkowej sesji.
   W zapisie `oneSessionADay`, brak pola znaczy „bez limitu”.
2. **Bez limitu ▶ zawsze zaczyna sesję** (albo wraca do przerwanej). Sesja nadal kończy się sama i nic nie
   zachęca do następnej: po nagrodzie jest ekran startowy. Na koniec głos mówi „Do zobaczenia!”, a nie „Do
   jutra!”.
3. **„Nowe” jest to, co przyszło w tej sesji, a nie tego dnia.** Następna sesja ćwiczy literę z poprzedniej jak
   każdą inną. Od dnia nadal zależą: pudełko (G5, punkt 9), słowa i zdania (dzień po ostatniej nowej części
   pisowni) i E7 (nie w dniu, w którym słowo przyszło).
4. **Tempo programu pilnuje się samo.** Najwyżej jeden nowy krok dziennie, tak jak dotąd (D5), i bramka z
   odpowiedziami z dwóch dni. Dwa wyjątki: rozpoczęta rodzina sylab idzie dalej w następnej sesji tego samego
   dnia, a pierwsze trzy litery (do nich bramka i tak nie liczy) mogą przyjść jednego dnia. Z samym A nie
   byłoby czego ćwiczyć. Słaby początek sesji zatrzymuje nowy materiał w tej sesji, nie do końca dnia.
5. **Naklejka za każdą ukończoną sesję.** Sesja zastąpiona nową (zmiana treści albo wielkości liter w jej
   trakcie) dostaje `endReason: 'replaced'` i nie liczy się w albumie, kalendarzu ani raporcie. Stare wersje
   tego nie zapisywały, więc dzień z taką sesją może po aktualizacji mieć o jedną naklejkę więcej, nigdy mniej.
6. **Album ma własny przycisk na ekranie startowym**, bo ▶ już do niego nie prowadzi: książeczka z ostatnią
   naklejką w lewym dolnym rogu, od pierwszej ukończonej sesji, w obu ustawieniach. Z prawej strony opiera się
   dłoń, która naciska ▶: dwa przyciski pod jedną ręką odbierały sobie dotknięcia.
7. **Szybkie stukanie** po nagrodzie albo po albumie nie zaczyna sesji: ekran startowy pomija dotknięcia, które
   zaczęły się w ciągu 400 ms od powrotu. Każde takie dotknięcie liczy ten czas od nowa, najwyżej do 1,5 s.
8. **Rozmiar danych.** Stan sesji zapisuje się po każdej odpowiedzi, więc niesie tylko błędne odpowiedzi z
   ostatnich dni (dobrych silnik z niego nie czyta), a rekord sesji tylko te elementy bramki, które jej nie
   przeszły.
9. **Pudełko zmienia pierwsza sesja dnia, która pytała o element (G5).** Następne sesje tego dnia tylko go
   ćwiczą; pomyłka skraca w nich najwyżej długą przerwę ostatniego pudełka, znów do 14 dni. Wcześniej każda
   późniejsza pomyłka cofała poranny awans, więc dziecko z gorszymi wynikami umiało tym mniej, im więcej grało.
   Opanowane litery po 60 dniach, średnia z ośmiu przebiegów (dawna reguła → nowa):

   | Dobre odpowiedzi | 1 dziennie | 2 dziennie | 3 dziennie | 5 dziennie |
   | --- | --- | --- | --- | --- |
   | 60% | 3,5 | 3,3 → 5,0 | 1,3 → 5,3 | 0,1 → 5,9 |
   | 75% | 10,1 | 16,5 → 16,8 | 19,5 → 21,1 | 21,6 → 24,1 |
   | 85% | 16,1 | 22,3 → 23,0 | 25,4 → 25,3 | 33,4 → 34,0 |

10. **Sesja ma się zaczynać i kończyć sukcesem:** to, na czym dziecko pomyliło się ostatnio we wcześniejszej
    sesji dnia, idzie w rozgrzewce i w łatwych zadaniach na koniec kolejki. Przychodzi wtedy tylko, gdy nic
    innego nie ma albo nie mieści się już w limitach powtórzeń (G15).
11. **„Nagraj najpierw” patrzy sześć kroków naprzód**, a nie cztery, bo przy kilku sesjach dziennie program
    doganiał nagrania. Gdy rodzic zagląda tam raz w tygodniu, przez 45 dni program czeka na nagranie 0, 2 albo
    5 razy przy jednej, dwóch albo trzech sesjach dziennie (przy czterech krokach 1, 6 albo 15 razy). Na
    początku to 11 nagrań zamiast 9: dochodzą E i Y.

## Sprawdzenie

- Symulacja kilku sesji dziennie (2–8, obie długości, 85% i 60%): żadnego naruszenia reguł, żadnej sesji bez
  zadań ani z „Brakuje nagrań”, a tempo nie wolniejsze niż przy jednej dziennie. Zmierzone przy 85%, sesje
  normalne, średnia z czterech przebiegów, dzień programu:

  | Sesje dziennie | małe litery | poziom 6 | poziom 7 | ostatni krok |
  | --- | --- | --- | --- | --- |
  | 1 | 108 | 129 | 182 | 217 |
  | 2 | 58 | 68 | 97 | 117 |
  | 3 | 42 | 50 | 71 | 86 |
  | 5 | 31 | 40 | 53 | 64 |

- Symulacja 30 dni z jedną sesją dziennie: wyniki takie jak przed zmianą.
- Przegląd kodu przed publikacją: punkty 9–11, album po lewej stronie i szybkie stukanie to jego wyniki.
- E2e: druga sesja zaraz po pierwszej, album z przycisku, ustawienie „Jedna dziennie” ze starym zachowaniem.
