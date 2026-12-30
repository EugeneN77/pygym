# Methods called from JavaScript are reached by name.
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
