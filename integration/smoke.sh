fail() { echo "::error::$1 | $(adb logcat -d | grep -iE 'FATAL|AndroidRuntime|Exception|dasgar|monkey' | grep -v '^$' | tail -15 | cut -c1-200 | tr '\n' '|')"; exit 1; }
adb install build/app/outputs/flutter-apk/app-release.apk || fail install
adb logcat -c
adb shell am start -W -n com.dasgar.dasgar_io/.MainActivity || fail start
sleep 25
adb shell input swipe 250 500 450 450 2500 || echo swipe-failed
adb exec-out screencap -p > screen.png || fail screencap
adb shell pidof com.dasgar.dasgar_io || fail crashed
