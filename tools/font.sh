#!/bin/sh
# 字体子集化：只保留游戏里出现过的字（改文案后重跑；需 pip install fonttools brotli）
cd "$(dirname "$0")/.." && cat index.html src/*.js src/gfx/*.js > /tmp/pt-chars.txt && pyftsubset tools/font/full.ttf --text-file=/tmp/pt-chars.txt --unicodes=U+0020-007E --flavor=woff2 --output-file=src/font.woff2 && rm /tmp/pt-chars.txt && ls -la src/font.woff2
