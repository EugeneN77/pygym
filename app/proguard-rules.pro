# Python (Chaquopy) calls these by name via reflection, so R8 must not rename or remove them.
-keep class com.pygym.app.python.ConsoleBridge { public *; }
