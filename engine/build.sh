#!/bin/sh
set -eu
cd "$(dirname "$0")"
clang -O2 clip.c ./libonnxruntime.1.dylib -framework CoreFoundation -framework ImageIO -framework CoreGraphics -Wl,-rpath,@executable_path -o compare
