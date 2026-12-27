#!/bin/sh
# Собирает Volt в mac/build и архив для скачивания в downloads. Установленное приложение не меняет.
set -e
cd "$(dirname "$0")"
APP=build/VOLT.app/Contents
rm -rf build/VOLT.app
mkdir -p $APP/MacOS $APP/Resources ../downloads
swiftc -O -module-cache-path build/cache main.swift Uploader.swift -o $APP/MacOS/VOLT
cp bundle/Info.plist $APP/
cp bundle/AppIcon.icns bundle/AppIcon.png index.html $APP/Resources/
codesign --force -s - build/VOLT.app
VERSION=$(plutil -extract CFBundleVersion raw bundle/Info.plist)
rm -f ../downloads/VOLT-v$VERSION-mac.zip
ditto -c -k --keepParent --norsrc --noextattr build/VOLT.app ../downloads/VOLT-v$VERSION-mac.zip
