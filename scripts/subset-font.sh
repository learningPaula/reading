#!/bin/sh
# `npm run font`: cuts the Polish letters out of Andika's latin-ext files (2 × 80 KB, over 1000
# characters) into src/app/fonts/ (2 × 4 KB, committed). Needed only after an update of
# @fontsource/andika. Needs fonttools and brotli:
#   python3 -m venv .font.local && .font.local/bin/pip install fonttools==4.63.0 brotli==1.2.1
# Andika is under the SIL Open Font License without a reserved font name, so a cut version may keep
# the name (CREDITS.md says that it was cut).
set -eu
cd "$(dirname "$0")/.."
for weight in 400 700; do
  "${PYFTSUBSET:-.font.local/bin/pyftsubset}" \
    "node_modules/@fontsource/andika/files/andika-latin-ext-$weight-normal.woff2" \
    --unicodes="U+0104-0107,U+0118-0119,U+0141-0144,U+015A-015B,U+0179-017C" \
    --layout-features='*' --flavor=woff2 \
    --output-file="src/app/fonts/andika-polish-$weight.woff2"
done
