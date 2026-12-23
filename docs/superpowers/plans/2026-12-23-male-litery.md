# Małe litery (Z5, G12)

SPEC §11: „przełączenie na małe litery jako domyślne po etapie 5”. SPEC §3.5: ustawienie „wielkie / małe /
obie”. ANALIZA §2.1: po poziomie 5 pary „A a”, potem stopniowe przejście na małe.

## Decyzje

1. **Osobny element na kształt (G12).** `small:<litera>` dla 23 liter poziomów 1–5: własne pudełko,
   bramka i powtórki, ta sama głoska (`ph:a`), więc rodzic nic nowego nie nagrywa.
2. **Litery poziomów 6–7 nie mają osobnego elementu.** „ł”, „ż”, „sz” składają się z małej litery, którą
   dziecko już zna, i znaku, który zna z wielkiej. Mała „ł” jest znana, gdy poznane są Ł i mała „l”.
   Karta „Poznaj literkę” pokazuje od razu parę „Ł ł”.
3. **Cztery krótkie poziomy między 5 a 6** (`5b`–`5e`), osiem kroków, po trzy litery (ostatni dwie).
   Najpierw kształty takie same jak wielkie (o, k, s, w, y, p), potem nowe. Kolejność dobrana tak, by jak
   najwcześniej dało się czytać małymi całe słowa: po 3 krokach 10, po 5 krokach 31 z 72 słów poziomów 1–5.
4. **Litery łatwe do pomylenia** (a/o/d/g, b/d/p/h, n/u/h, i/j, i/l, t/l, t/f, c/e/o, u/y, m/w) nigdy
   nie są w sąsiednich krokach ani na jednym poziomie. Wyjątki: m, u i r są razem na 5d (n, u, h, m i r
   to za dużo na cztery poziomy), a j i l w sąsiednich krokach. Żadnych podobnych liter, także tych,
   zadanie nie stawia obok siebie, dopóki dziecko nie opanuje obu. Dotyczy to też sylab: MA i MO tak,
   „ma” i „mo” jeszcze nie. Słowo z dwiema takimi sylabami (JAJO) układa się do tego czasu z wielkich.
5. **Jedno zadanie – jedna wielkość liter.** Małymi, gdy dziecko zna wszystkie małe litery napisu i są
   inne odpowiedzi, które też da się tak zapisać; inaczej wielkimi. Przejście jest więc stopniowe, słowo
   po słowie, a zasada 13.4 obowiązuje osobno dla obu kształtów.
6. **Ustawienie rodzica** `letterCase`: „Najpierw wielkie, potem małe” (domyślnie), „Najpierw wielkie, potem
   na zmianę”, „Tylko wielkie” (kroki z małymi literami znikają z programu i mapy; to, czego dziecko się
   nauczyło, czeka w bazie).
7. **Wielkie litery zostają**: element `letter:m` to zawsze wielka M i wraca w swoich powtórkach.
8. **Nagroda.** Naklejka litery w albumie dostaje małą literę („A a”), bez drugiej strony albumu.
   Kotek mówi „Znasz już małą literkę” + głoska.
9. **Dziecko, które jest już na poziomie 6 lub 7**, dostaje małe litery jako najbliższe kroki.

## Kroki

| Krok | Poziom | Litery |
|---|---|---|
| `small-1`, `small-2` | 5b | o k s, w y p |
| `small-3`, `small-4` | 5c | a t n, e j b |
| `small-5`, `small-6` | 5d | m l u, z r d |
| `small-7`, `small-8` | 5e | c i f, h g |

## Tempo

Symulacja dziecka, które opanowało poziomy 1–5 (12 przebiegów, dzień rozpoczęcia poziomu 6):

| Sesje | 90% dobrych odpowiedzi | 80% dobrych odpowiedzi |
|---|---|---|
| normalne | 19 dni | 25 dni |
| krótkie | 31 dni | 40 dni |

Pilnuje tego `tests/simulation/smallLetters.test.ts`: przy 90% wszystkie osiem kroków zaczyna się w ciągu
21 dni (sesje krótkie: 30).
