# MediaPipe finds these by name, from native code and from protobuf's reflection.
# Without the rules a release build strips them and pose detection fails on every device.
-keep class com.google.mediapipe.** { *; }
-keepclassmembers class * extends com.google.protobuf.GeneratedMessageLite { <fields>; }
-dontwarn com.google.mediapipe.**
