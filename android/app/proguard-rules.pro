-keepattributes JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

-keep class app.jixen.media.NodeRuntime { *; }
-keep class androidx.media3.** { *; }
