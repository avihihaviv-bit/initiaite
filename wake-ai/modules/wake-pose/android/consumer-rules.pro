# Release builds only. Each rule fixes a failure seen on a device, after which pose detection never starts.
# MediaPipe is called by name from native code.
-keep class com.google.mediapipe.** { *; }
# Protobuf finds message fields by name ("Field platform_ not found").
-keep class com.google.protobuf.** { *; }
-keepclassmembers class * extends com.google.protobuf.GeneratedMessageLite { <fields>; }
# Flogger finds its caller by walking the stack ("no caller found on the stack"), so it must not be inlined.
-keep class com.google.common.flogger.** { *; }
-dontwarn com.google.mediapipe.**
-dontwarn com.google.protobuf.**
-dontwarn com.google.common.flogger.**
