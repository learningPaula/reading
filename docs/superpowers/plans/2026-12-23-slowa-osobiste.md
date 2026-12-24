# Słowa osobiste (SPEC §6, G30)

SPEC §6: „rodzic może dopisać słowa (np. imię dziecka); aplikacja dopuszcza je do ćwiczeń dopiero, gdy
wszystkie ich litery są `mastered`, i prosi rodzica o nagranie”. G30: obrazek (zdjęcie zapisane na
tablecie albo wybrane emoji), klucz nagrania, te same reguły grafemów co słowa z programu, a gdy słowa nie
da się jeszcze przeczytać – „dostępne od poziomu X”.

## Decyzje

1. **Słowo rodzica to zwykłe słowo do czytania**: ma pudełko, powtórki i miejsce w raporcie. Dziecko
   układa je z kafelków (E6), tak jak MAMA i TATA. Nie ma kroku, bramki ani naklejki, więc nic na nie nie
   czeka.
2. **Kiedy się pojawi.** Wszystkie litery słowa opanowane (`masteredAt`, więc późniejsza pomyłka niczego
   nie odbiera), a zapis przeczytany w programie co najmniej dzień wcześniej (13.4, G1, G2): miękkie „i”
   (MARIA, ZOSIA) i dwuznaki po swoim kroku. Sylaba, której program nie uczy, czeka na ostatni krok swoich
   liter, zamknięta (DAM, NEK) co najmniej na pierwszy krok sylab zamkniętych (poziom 5), a z dwiema
   spółgłoskami obok siebie – na zbitki (poziom 6). Liczą się sylaby słowa, nie tylko kafelki: TOM z
   kafelków TO + M czeka na poziom 5 tak jak KOT, a WE + R + KA na krok sylaby WER. Panel mówi, na jakie
   litery słowo czeka, a gdy jest z wyższego poziomu niż dziecko, także od którego poziomu będzie dostępne
   i na którym jest dziecko.
3. **Pierwszą głoskę dziecko usłyszy wcześniej**, w zadaniu o pierwszej literze (E3): „To jest Zosia. Na
   jaką literkę zaczyna się to słowo?”. Tam słowo jest tylko słyszane i na obrazku, jak każde słowo `cue`
   (G3). Nie dotyczy to słów, które zaczynają się miękko (Piotr, Nina) albo od Y (Yeti): na początku
   słychać co innego, niż mówi litera. Sesja planuje jedno takie słowo, przed powtórkami: najpierw to,
   którego dziecko jeszcze nie słyszało, a potem każde po 14 dniach, dopóki dziecko go nie przeczyta.
   Losowanie nie wystarczało: imię dodane kilka dni po swojej literze zwykle nie padało w symulacji przez
   miesiąc.
4. **Nowe słowo rodzica idzie przed innymi nowymi słowami** i ponad ich limit: po nim przychodzi tyle
   nowych słów programu, ile bez niego. Drugie słowo rodzica w tej samej sesji dopiero, gdy nie czeka żadne
   słowo programu. Dziecko ma zobaczyć swoje imię następnego dnia, a program nie może zwolnić, gdy rodzic
   dopisze dziesięć słów naraz. W symulacji (dwa miesiące) trzy imiona nie zmieniają tempa, dziesięć
   opóźnia nowe kroki średnio o dzień lub dwa, a osiemnaście w krótkich sesjach dziecka z poziomu 6 o ok.
   5 dni: w krótkiej sesji z wieloma powtórkami słowo programu może poczekać do następnego dnia.
5. **Obrazek: zdjęcie albo rysunek z aplikacji.** Zdjęcie jest zmniejszane do 512 px i zapisywane od nowa
   jako JPEG, więc bez miejsca i daty z aparatu; na ekranie widać je całe. Zadanie „przeczytaj i pokaż
   obrazek” (E7) porównuje tylko zdjęcia ze zdjęciami, od trzech dostępnych słów z różnymi zdjęciami: jedno
   zdjęcie wśród rysunków zdradzałoby odpowiedź. To samo zdjęcie przy dwóch słowach (ZOSIA i NOWAK) nigdy
   nie stoi obok siebie. Dwóch różnych zdjęć tej samej osoby aplikacja nie rozpozna, więc prosi rodzica o
   inną osobę przy każdym słowie. Słowo z rysunkiem dziecko tylko układa, bo rysunek psa pasuje i do AZOR,
   i do PIES.
6. **Nagranie jest konieczne**, bo słowo rodzica nie ma pliku. Oprócz słowa rodzic nagrywa tylko te sylaby,
   których nie ma ani w plikach, ani wśród jego nagrań. Sylaby dwóch jego słów, które brzmią tak samo, a
   piszą się inaczej (RZYN w KATARZYNKA i ŻYN w GRAŻYNKA), mają osobne nagrania: usunięcie jednego słowa
   nie może zabrać dźwięku drugiemu.
7. **Podział na kafelki robi aplikacja**, a rodzic poprawia go dotknięciem miejsca między literami. Dwuznaku
   nie da się przeciąć. Reguły: 2–4 części, każda z samogłoską albo jednoliterowa (JA + N, jak KO + T). Na
   252 słowach programu algorytm myli się tylko tam, gdzie dopuszczalne są oba podziały.
8. **Imię od wielkiej litery.** Gdy dziecko czyta już małe litery, imię to „Zosia”, a pierwszy kafelek „Zo”.
   Zwykłe słowo zostaje małe („rower”). Imię, którego pierwsza sylaba się powtarza (MIMI), dziecko układa
   wielkimi literami, bo „Mi” i „mi” to ten sam kafelek.
9. **Czego nie da się dopisać:** liter spoza polskiego alfabetu (Q, V, X), dwóch wyrazów, słów krótszych niż
   2 i dłuższych niż 12 liter oraz słów, które już są w programie. Wyjątkiem są MIKOŁAJ i RÓŻA, bo to też
   imiona: program ma przy nich Świętego Mikołaja i kwiat, a dziecko o tym imieniu dostaje własne słowo ze
   swoim zdjęciem. Słów, które czyta się inaczej, niż się pisze (Charlie), aplikacja nie rozpozna; mówi o
   tym formularz. Napisu nie da się potem zmienić (trzeba usunąć i dodać), reszta jest do poprawienia w
   każdej chwili.
10. **Prywatność.** Słowa, zdjęcia i nagrania zostają na tablecie i w kopii zapasowej. Usunięcie słowa kasuje
    jego zdjęcie i nagranie; postęp zostaje, więc po ponownym dodaniu nauka idzie dalej. Reset postępu słów
    nie usuwa, a kopia je dołącza.

## Technika

- `src/content/syllables.ts` – podział na sylaby; `src/content/personalWords.ts` – reguły i
  `withPersonalWords(content, words)`: słowa i brakujące sylaby luźne dopisane za programem. Reszta
  aplikacji dostaje zwykły `ContentIndex`. Słowo, które łamie reguły (uszkodzona kopia, przyszła zmiana
  programu), jest pomijane: sesja nigdy przez nie nie staje.
- `word:my-<małe litery>`: polskie znaki zostają, więc dwa słowa nigdy nie mają jednego klucza.
- Baza w wersji 2: magazyn `personalWords`. Kopia w formacie 5, zdjęcia w base64.
- Indeks treści przestaje być stałą: `createWordStore()` trzyma słowa i gotowy indeks, a runner czeka na ich
  wczytanie, zanim ruszy sesja. Bez tego szybkie ▶ odrzuciłoby przerwaną sesję ze słowem rodzica.
- Zdjęcia na ekranie jako adresy `data:` (WebKit gubi `blob:` po powrocie z tła).
- Szerokość kafelka z dowolną sylabą liczy się z szerokości liter pogrubionej Andiki, nie z ich liczby.

## Kolejność prac

- [x] Podział na sylaby i reguły słów, test na słowach programu.
- [x] Silnik: dostępność, kolejność nowych słów, E3, E6, E7, imiona małymi literami; test 13.4 z losowymi
      słowami rodzica, symulacja.
- [x] Baza w wersji 2, repozytorium, kopia zapasowa.
- [x] Słowa w aplikacji: magazyn słów, runner, obrazki.
- [x] Panel: zakładka „Słowa” z formularzem, zdjęciem, nagrywaniem i stanem każdego słowa.
- [x] E2e na obu urządzeniach, układ, aktualizacja z poprzedniej wersji (baza 1 → 2).
- [x] Dokumentacja, przegląd, publikacja.
