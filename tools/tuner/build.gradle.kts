plugins {
    alias(libs.plugins.kotlin.jvm)
    application
}

dependencies {
    implementation(project(":rules"))
    implementation(testFixtures(project(":rules")))
}

application { mainClass = "TuneKt" }

tasks.named<JavaExec>("run") { workingDir = rootDir }
