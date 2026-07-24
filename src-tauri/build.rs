#[cfg(target_os = "macos")]
fn build_translation_bridge() {
    use std::env;
    use std::path::{Path, PathBuf};
    use std::process::Command;

    fn command_output(program: &str, args: &[&str]) -> String {
        let output = Command::new(program)
            .args(args)
            .output()
            .unwrap_or_else(|error| panic!("failed to run {program}: {error}"));
        if !output.status.success() {
            panic!(
                "{program} failed: {}",
                String::from_utf8_lossy(&output.stderr)
            );
        }
        String::from_utf8(output.stdout)
            .expect("tool output must be UTF-8")
            .trim()
            .to_string()
    }

    let manifest_dir = PathBuf::from(env::var_os("CARGO_MANIFEST_DIR").unwrap());
    let source = manifest_dir.join("native/TranslationBridge.swift");
    let out_dir = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    let object = out_dir.join("BinBotTranslationBridge.o");
    let module_cache = out_dir.join("swift-module-cache");
    std::fs::create_dir_all(&module_cache).expect("failed to create Swift module cache");

    let swiftc = command_output("xcrun", &["--find", "swiftc"]);
    let sdk_path = command_output("xcrun", &["--sdk", "macosx", "--show-sdk-path"]);
    let cargo_target = env::var("TARGET").expect("Cargo TARGET is required");
    let swift_arch = if cargo_target.starts_with("aarch64") {
        "arm64"
    } else if cargo_target.starts_with("x86_64") {
        "x86_64"
    } else {
        panic!("unsupported macOS architecture for Translation bridge: {cargo_target}");
    };
    let swift_target = format!("{swift_arch}-apple-macos10.15");

    let status = Command::new(&swiftc)
        .arg("-swift-version")
        .arg("5")
        .arg("-parse-as-library")
        .arg("-target")
        .arg(&swift_target)
        .arg("-sdk")
        .arg(&sdk_path)
        .arg("-module-cache-path")
        .arg(&module_cache)
        .arg("-emit-object")
        .arg(&source)
        .arg("-o")
        .arg(&object)
        .env("SWIFT_MODULECACHE_PATH", &module_cache)
        .env("CLANG_MODULE_CACHE_PATH", &module_cache)
        .status()
        .expect("failed to invoke Swift compiler");
    assert!(
        status.success(),
        "failed to compile Apple Translation bridge"
    );

    let toolchain_bin = Path::new(&swiftc)
        .parent()
        .expect("swiftc must have a parent directory");
    let swift_macos_lib = toolchain_bin.join("../lib/swift/macosx");
    let sdk_swift_lib = Path::new(&sdk_path).join("usr/lib/swift");

    println!("cargo:rerun-if-changed={}", source.display());
    println!("cargo:rustc-link-arg={}", object.display());
    println!("cargo:rustc-link-arg=-L{}", swift_macos_lib.display());
    println!("cargo:rustc-link-arg=-L{}", sdk_swift_lib.display());
    println!("cargo:rustc-link-arg=-Wl,-rpath,/usr/lib/swift");

    for library in [
        "libswiftCompatibilityConcurrency.a",
        "libswiftCompatibility56.a",
        "libswiftCompatibilityPacks.a",
    ] {
        let path = swift_macos_lib.join(library);
        if path.exists() {
            println!("cargo:rustc-link-arg=-Wl,-force_load,{}", path.display());
        }
    }
}

fn main() {
    #[cfg(target_os = "macos")]
    build_translation_bridge();
    tauri_build::build()
}
