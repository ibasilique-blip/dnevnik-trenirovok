#!/bin/sh
# Export the header mark for installed apps from the same SVG used in tabs.
# Requires Inkscape 1.x only when updating icons. PNGs are checked in.
set -eu
cd "$(dirname "$0")/../public"

export_icon() {
  inkscape favicon.svg --export-area-page --export-width="$1" --export-height="$1" \
    --export-png-color-mode=RGB_8 --export-filename="$2"
}

export_icon 180 apple-touch-icon.png
export_icon 192 icon-192.png
export_icon 512 icon-512.png
