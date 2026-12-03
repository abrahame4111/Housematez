# Archived: Blinkit auto-add (not part of the app)

`OrderService.java` is the Android AccessibilityService that tapped ADD in Blinkit and opened its cart. It is **not compiled**
and **not shipped**: iOS cannot do this at all, Google Play restricts accessibility automation, and automating another
company's app may break its terms. It is kept only as a reference for a private, side-loaded build.

To use it privately you would restore it to `android/app/src/main/java/com/myhome/app/`, `accessibility_config.xml` to
`res/xml/`, add the `<service>` and the Blinkit `<queries>` back to the manifest, and re-add the `order`/`pay` bridge
methods. Do not ship such a build to a store.
