#!/bin/sh
set -eu

plugin_repo="$(cd "$(dirname "$0")/../heron-obsidian" && pwd)"
plugin_dir="$HOME/git/PersonalNotebook/.obsidian/plugins/heron-enter"

node "$plugin_repo/build.mjs"
mkdir -p "$plugin_dir"
cp "$plugin_repo/dist/heron-enter/main.js" "$plugin_repo/dist/heron-enter/manifest.json" "$plugin_dir/"
echo "Heron Enter installed in $plugin_dir"
