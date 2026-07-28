fn main() {
    // The Vite build writes hashed frontend assets outside this Cargo package.
    // Without tracking that directory, `tauri build` can embed a stale asset
    // manifest after `beforeBuildCommand` regenerates `../dist`, leaving the
    // packaged macOS WebView blank while development mode still works.
    println!("cargo:rerun-if-changed=../dist");
    tauri_build::build()
}
