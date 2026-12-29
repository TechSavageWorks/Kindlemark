// Embeds the game scripts (listed in ../src/scripts.txt) and the Windows resources (icon, manifest, version).
use std::{env, fs, path::PathBuf};

fn main() {
    let manifest = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());
    let src = manifest.parent().unwrap().join("src");
    let list_file = src.join("scripts.txt");
    println!("cargo:rerun-if-changed={}", list_file.display());
    let default = "data.js\nlore.js\nengine.js\nai.js\nart.js\nfog.js\nboard.js\n".to_string();
    let list = fs::read_to_string(&list_file).unwrap_or(default);
    let mut out = String::from("pub static SCRIPTS: &[(&str, &str)] = &[\n");
    for name in list.lines().map(|l| l.trim()).filter(|l| !l.is_empty() && !l.starts_with('#')) {
        let p = src.join(name);
        println!("cargo:rerun-if-changed={}", p.display());
        if !p.exists() {
            panic!("scripts.txt lists {name}, which is not in {}", src.display());
        }
        out.push_str(&format!("    ({:?}, include_str!({:?})),\n", name, p.to_str().unwrap()));
    }
    out.push_str("];\n");
    let out_dir = PathBuf::from(env::var("OUT_DIR").unwrap());
    fs::write(out_dir.join("scripts.rs"), out).unwrap();

    println!("cargo:rerun-if-changed=js/shim.js");
    println!("cargo:rerun-if-changed=icon.ico");
    println!("cargo:rerun-if-changed=app.manifest");
    if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        // On a PC with two graphics cards, these two exported values ask the drivers for the fast one.
        println!("cargo:rustc-link-arg-bins=/EXPORT:NvOptimusEnablement,DATA");
        println!("cargo:rustc-link-arg-bins=/EXPORT:AmdPowerXpressRequestHighPerformance,DATA");
        let mut res = winresource::WindowsResource::new();
        let icon = manifest.join("icon.ico");
        if icon.exists() {
            res.set_icon(icon.to_str().unwrap());
        }
        res.set_manifest_file(manifest.join("app.manifest").to_str().unwrap());
        res.set("ProductName", "Kindlemark");
        res.set("FileDescription", "Kindlemark");
        res.set("OriginalFilename", "Kindlemark.exe");
        res.set("InternalName", "Kindlemark");
        if let Err(e) = res.compile() {
            println!("cargo:warning=Windows resources were not embedded: {e}");
        }
    }
}
