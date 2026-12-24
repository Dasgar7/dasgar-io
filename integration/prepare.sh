set -e
flutter create --platforms=android,ios --org com.dasgar --project-name dasgar_io . >/dev/null
rm -f test/widget_test.dart
sed -i.bak 's/android:label="[^"]*"/android:label="Dasgar.io"/; s/<activity/<activity android:screenOrientation="sensorLandscape"/' android/app/src/main/AndroidManifest.xml
python3 - <<'P'
import plistlib
p='ios/Runner/Info.plist'
d=plistlib.load(open(p,'rb'))
o=['UIInterfaceOrientationLandscapeLeft','UIInterfaceOrientationLandscapeRight']
d['UISupportedInterfaceOrientations']=o
d['UISupportedInterfaceOrientations~ipad']=o
d['UIRequiresFullScreen']=True
d['CFBundleDisplayName']='Dasgar.io'
plistlib.dump(d,open(p,'wb'))
P
