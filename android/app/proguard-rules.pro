# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Add any project specific keep options here:

# Nitro Geolocation registers Kotlin classes and accesses their members through JNI.
-keep class com.margelo.nitro.nitrogeolocation.** { *; }

# react-native-config reads the app's BuildConfig fields through reflection.
-keep class fi.fmi.mobileweather.BuildConfig { *; }
