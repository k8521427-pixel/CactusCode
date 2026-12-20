// The UAC prompt, Explorer properties and process lists take the program name from the
// VERSIONINFO `FileDescription`; a Rust binary ships none. winresource compiles it with
// the MSVC toolchain's `rc.exe` (UTF-8 via code_page 65001); FileVersion/ProductVersion
// come from Cargo.toml's `package.version`.
#[cfg(windows)]
fn main() {
    let mut resource = winresource::WindowsResource::new();
    resource
        .set("FileDescription", "CactusCode 원격 접근")
        .set("ProductName", "CactusCode")
        .set("CompanyName", "CactusCode")
        .set("OriginalFilename", "cactuscode-secure-desktop.exe")
        .set("LegalCopyright", "Copyright (C) CactusCode");
    if let Err(error) = resource.compile() {
        panic!("cactuscode-secure-desktop version resource: {error}");
    }
}

#[cfg(not(windows))]
fn main() {}
