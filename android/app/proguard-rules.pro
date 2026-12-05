# The web app calls these methods through window.Android; R8 must not rename or remove them.
-keepattributes JavascriptInterface
-keepclassmembers class com.housematez.app.MainActivity$Bridge {
    @android.webkit.JavascriptInterface <methods>;
}
