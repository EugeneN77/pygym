plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("com.chaquo.python")
}

android {
    namespace = "com.pygym.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.pygym.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "2.0"
        ndk { abiFilters += listOf("arm64-v8a", "x86_64") }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            // Signed with the debug key so the release APK can be sideloaded.
            signingConfig = signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { compose = true }
    testOptions {
        unitTests.isIncludeAndroidResources = true
        unitTests.all { test ->
            // Robolectric's Android jar comes through Gradle (works behind proxies / offline).
            test.systemProperty("robolectric.offline", "true")
            test.dependsOn(syncRobolectricJars)
            test.systemProperty("robolectric.dependency.dir", robolectricDir.get().asFile.absolutePath)
            System.getProperty("screenshots")?.let { test.systemProperty("screenshots", it) }
        }
    }
}

chaquopy {
    defaultConfig {
        version = "3.13"
    }
}

val robolectricJars: Configuration by configurations.creating
val robolectricDir = layout.buildDirectory.dir("robolectric-jars")
val syncRobolectricJars = tasks.register<Sync>("syncRobolectricJars") {
    from(robolectricJars)
    into(robolectricDir)
}

dependencies {
    robolectricJars("org.robolectric:android-all-instrumented:15-robolectric-12650502-i7")
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-core")
    debugImplementation("androidx.compose.ui:ui-tooling")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
    testImplementation("org.robolectric:robolectric:4.14.1")
    testImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
