use std::path::PathBuf;

fn main() {
    tauri_build::build();

    println!("cargo:rerun-if-changed=vendor/WebView2Loader.dll");
    println!("cargo:rerun-if-changed=../dist");

    // WebView2LoaderStatic.lib is linked statically on MSVC targets; GNU targets link WebView2Loader.dll dynamically.
    if std::env::var("CARGO_CFG_TARGET_ENV").as_deref() != Ok("msvc")
        && let Ok(out_dir) = std::env::var("OUT_DIR")
    {
        let out_path = PathBuf::from(out_dir);
        if let Some(target_profile_dir) = out_path.ancestors().nth(3) {
            let src = PathBuf::from("vendor/WebView2Loader.dll");
            let dst = target_profile_dir.join("WebView2Loader.dll");
            if src.is_file() {
                let _ = std::fs::copy(&src, &dst);
            }
        }
    }
}
