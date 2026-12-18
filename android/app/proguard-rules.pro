# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Preserve WebView JavascriptInterface methods used by Capacitor
-keepattributes *Annotation*,JavascriptInterface,Signature
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Preserve Capacitor Bridge, Plugins, and LocalNotifications receivers
-keep public class com.getcapacitor.** { *; }
-keep public class com.capacitorjs.plugins.** { *; }
-keep public class com.nutriflow.app.** { *; }

# Preserve SocialLogin, Google Credential Manager, Firebase, and MLKit Barcode Scanner
-keep public class ee.forgr.** { *; }
-keep public class io.capawesome.** { *; }
-keep class androidx.credentials.** { *; }
-keep class com.google.android.libraries.identity.googleid.** { *; }
-keep class com.google.mlkit.** { *; }
-dontwarn com.google.errorprone.annotations.**
