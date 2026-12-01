echo "Building Plugin"
node tools/obsidian/build.mjs
echo "Remoing Old Plugin"
rm -rf ~/git/PersonalNotebook/.obsidan/plugins/heron-enter 
cp -r  ./tools/obsidian/dist/heron-enter ~/git/PersonalNotebook/.obsidian/plugins
echo "New Plugin Installed"
ls -altr ~/git/PersonalNotebook/.obsidian/plugins

