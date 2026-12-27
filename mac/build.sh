#!/bin/sh
# Собирает новую версию Volt в mac/build. Установленное приложение не меняет.
set -e
cd "$(dirname "$0")"
rm -rf build/VOLT.app
mkdir -p build
cp -R "$HOME/Applications/VOLT.app" build/VOLT.app
swiftc -O -module-cache-path build/cache main.swift Uploader.swift -o build/VOLT.app/Contents/MacOS/VOLT
cp index.html build/VOLT.app/Contents/Resources/index.html
plutil -replace CFBundleVersion -string 25 build/VOLT.app/Contents/Info.plist
plutil -replace CFBundleShortVersionString -string 1.0.25 build/VOLT.app/Contents/Info.plist
codesign --force -s - build/VOLT.app
