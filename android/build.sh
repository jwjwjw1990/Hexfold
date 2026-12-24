#!/bin/bash
# Builds hexfold.apk from the game in the folder above. Needs Linux with:
#   apt install aapt apksigner dalvik-exchange zipalign android-sdk-platform-23 default-jdk-headless
# Raise android:versionCode in AndroidManifest.xml for every new version, and keep
# hexfold.keystore: Android only installs an update signed with the same key.
set -e
cd "$(dirname "$0")"
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
T=$(mktemp -d); mkdir -p "$T/assets/www" "$T/classes"
cp -r ../index.html ../css ../src ../fonts "$T/assets/www/"
javac --release 8 -Xlint:-options -cp "$JAR" -d "$T/classes" $(find src -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output="$T/classes.dex" "$T/classes"
aapt package -f -M AndroidManifest.xml -S res -A "$T/assets" -I "$JAR" -0 arsc -F "$T/raw.apk"
(cd "$T" && aapt add raw.apk classes.dex >/dev/null)
zipalign -f -p 4 "$T/raw.apk" "$T/aligned.apk"
apksigner sign --ks hexfold.keystore --ks-pass file:keystore-password.txt --min-sdk-version 24 --out hexfold.apk "$T/aligned.apk"
rm -rf "$T" hexfold.apk.idsig
echo "Built $(pwd)/hexfold.apk"
