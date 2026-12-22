import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
}

/** Reads a signing setting. The key itself never belongs in this repository. */
fun signing(name: String): String? = providers.environmentVariable("BRIDGEHOLD_$name").orNull

android {
    namespace = "com.bridgehold.game"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.bridgehold.game"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
    }

    signingConfigs {
        create("release") {
            signing("KEYSTORE")?.let { storeFile = file(it) }
            storePassword = signing("KEYSTORE_PASSWORD")
            keyAlias = signing("KEY_ALIAS")
            keyPassword = signing("KEY_PASSWORD")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            // Without a key the build still works, but the result can't be installed.
            if (signing("KEYSTORE") != null) signingConfig = signingConfigs["release"]
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    sourceSets["main"].assets.srcDir(rootProject.file("assets"))

    // One download with every phone type in it is still small, so there's nothing to split by language.
    bundle { language { enableSplit = false } }

    lint {
        abortOnError = true
        warningsAsErrors = true
        // Versions are pinned on purpose, and the game only has a portrait layout.
        disable += setOf("GradleDependency", "AndroidGradlePluginVersion", "NewerVersionAvailable", "OldTargetApi", "DiscouragedApi", "LockedOrientationActivity")
    }
}

kotlin {
    compilerOptions { jvmTarget = JvmTarget.JVM_17 }
}

val natives = configurations.create("natives") { isTransitive = false }

dependencies {
    implementation(project(":game"))
    implementation(libs.gdx.android)
    for (type in listOf("armeabi-v7a", "arm64-v8a", "x86", "x86_64")) {
        natives(variantOf(libs.gdx.platform) { classifier("natives-$type") })
    }
}

/** Unpacks libGDX's native libraries to where the Android build looks for them: a folder for each phone type. */
abstract class UnpackNatives : DefaultTask() {
    @get:InputFiles
    abstract val jars: ConfigurableFileCollection

    @get:OutputDirectory
    abstract val output: DirectoryProperty

    @get:Inject
    abstract val files: FileSystemOperations

    @get:Inject
    abstract val archives: ArchiveOperations

    @TaskAction
    fun unpack() {
        files.sync {
            into(output)
            for (jar in jars) from(archives.zipTree(jar)) {
                include("*.so")
                into(jar.nameWithoutExtension.substringAfter("natives-"))
            }
        }
    }
}

val unpackNatives = tasks.register<UnpackNatives>("unpackNatives") { jars.from(natives) }

androidComponents {
    onVariants { variant -> variant.sources.jniLibs?.addGeneratedSourceDirectory(unpackNatives, UnpackNatives::output) }
}
