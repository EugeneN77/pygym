plugins {
    alias(libs.plugins.kotlin.jvm)
    application
}

val desktopNatives = "natives-desktop"

dependencies {
    implementation(project(":rules"))
    implementation(testFixtures(project(":rules")))
    implementation(project(":game"))
    implementation(libs.gdx.desktop)
    implementation(variantOf(libs.gdx.platform) { classifier(desktopNatives) })
}

sourceSets.main { resources.srcDir(rootProject.file("assets")) }

application { mainClass = "bridgehold.desktop.DesktopLauncherKt" }

tasks.named<JavaExec>("run") { workingDir = rootDir }

/** Lets a scripted player play a level and saves pictures of it. See Screenshots.kt. */
tasks.register<JavaExec>("screenshots") {
    classpath = sourceSets.main.get().runtimeClasspath
    mainClass = "bridgehold.desktop.ScreenshotsKt"
    workingDir = rootDir
}

/** Walks through the whole app with real touch events and checks what happens. See PlayTest.kt. */
tasks.register<JavaExec>("playTest") {
    classpath = sourceSets.main.get().runtimeClasspath
    mainClass = "bridgehold.desktop.PlayTestKt"
    workingDir = rootDir
}
