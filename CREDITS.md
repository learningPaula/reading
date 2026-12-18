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
z pakietu `@fontsource/andika`.

## Obrazki

Od Etapu 4: [OpenMoji](https://openmoji.org/) 17.0.0, CC BY-SA 4.0 – zdanie atrybucji pojawi się
tutaj i w panelu rodzica razem z obrazkami.
