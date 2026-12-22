# libGDX's native code looks up these classes and members by name.
-keep class com.badlogic.gdx.graphics.g2d.Gdx2DPixmap { *; }
-keep class com.badlogic.gdx.utils.BufferUtils { *; }
-keepclassmembers class com.badlogic.gdx.backends.android.AndroidInput* { <init>(...); }

# Parts of libGDX that this game doesn't use mention libraries it doesn't include.
-dontwarn com.badlogic.gdx.backends.android.AndroidFragmentApplication
-dontwarn com.badlogic.gdx.backends.android.keyboardheight.**
