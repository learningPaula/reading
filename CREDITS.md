# Atrybucje

## Głos (pliki w `public/audio/`)

Polecenia, sylaby i słowa w `public/audio/` wygenerowano programem
[Piper](https://github.com/OHF-Voice/piper1-gpl) (`piper-tts` 1.9.0, GPL-3.0; licencja programu
nie obejmuje wygenerowanych plików) głosem `pl_PL-gosia-medium`
([karta modelu](docs/audio/pl_PL-gosia-medium.MODEL_CARD.md)).

- Dane głosu: [OHF-Voice voice-datasets](https://github.com/OHF-Voice/voice-datasets), CC0.
- Model bazowy: `hifi_tts_92` z [Hi-Fi TTS](https://www.openslr.org/109/) (czytała Cori Samuel),
  licencja [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Pliki przycięto z ciszy i znormalizowano głośność (ffmpeg, `loudnorm`). Głoski (pojedyncze
dźwięki) nie pochodzą z syntezatora: nagrywa je rodzic w aplikacji i zostają tylko na tablecie.

## Czcionka

[Andika](https://software.sil.org/andika/) (SIL International), SIL Open Font License 1.1,
z pakietu `@fontsource/andika`. Z podzbioru latin-ext zostały tylko polskie litery
(`npm run font`); samych kształtów nie zmieniono.

## Biblioteki

React, React DOM i scheduler (MIT), Workbox (MIT) oraz idb (ISC). Po kawałku kodu dodają też
narzędzia budujące: Vite (MIT) i `@trickfilm400/rollup-plugin-off-main-thread` (Apache 2.0). Pełne
teksty licencji bibliotek i czcionki są w pliku `licencje.txt` obok aplikacji: build składa go
z zainstalowanych pakietów (`scripts/licences.ts`), a service worker zapisuje na tablecie.

## Obrazki

Obrazki słów i naklejki w `public/pictures/`: [OpenMoji](https://openmoji.org/) 17.0.0 – projekt
emoji o otwartych źródłach studentów i wykładowców HfG Schwäbisch Gmünd. Licencja
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Plików nie zmieniono (kopiuje je
`npm run pictures`); ramkę naklejki dodaje arkusz stylów aplikacji.

## Maskotka

Długi szary kotek (`src/ui/Mascot.tsx`) i ikona aplikacji to własne rysunki tego projektu.
