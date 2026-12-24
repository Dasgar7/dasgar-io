set -e
adb install build/app/outputs/flutter-apk/app-release.apk
adb logcat -c
adb shell monkey -p com.dasgar.dasgar_io -c android.intent.category.LAUNCHER 1
sleep 25
adb shell input swipe 250 500 450 450 2500
adb exec-out screencap -p > screen.png
adb shell pidof com.dasgar.dasgar_io
