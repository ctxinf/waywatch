#!/bin/sh
set -eu
cd "$(dirname "$0")"
npm run build
zig build-exe main.zig -lc -O ReleaseSmall -fstrip -femit-bin=waywatch
