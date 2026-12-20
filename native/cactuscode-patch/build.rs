// ProductName matches electron-builder.yml productName.
#[cfg(windows)]
fn main() {
    if std::env::var_os("CARGO_FEATURE_RESOURCE").is_none() {
        return;
    }
    let mut resource = winresource::WindowsResource::new();
    resource
        .set("ProductName", "CactusCode")
        .set("CompanyName", "CactusCode")
        .set("FileDescription", "CactusCode")
        .set("OriginalFilename", "cactuscode-patch.exe")
        .set("LegalCopyright", "Copyright (C) CactusCode")
        .set_icon("../../apps/desktop/build/cactuscode.ico");
    if let Err(error) = resource.compile() {
        println!("cargo:warning=cactuscode-patch version resource skipped: {error}");
    }
}

#[cfg(not(windows))]
fn main() {}
