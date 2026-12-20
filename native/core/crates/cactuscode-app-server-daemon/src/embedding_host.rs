//! Headless embedding model process.

use cactuscode_rt::Backend;
use cactuscode_services::memory::embed::engine::EmbedConfig;
use std::path::PathBuf;

pub fn run(cache_dir: PathBuf, model_id: String, ort_library: PathBuf, dtype: Option<String>) -> i32 {
    let (executors, tokens) = match crate::boot_executors() {
        Ok(booted) => booted,
        Err(error) => {
            eprintln!("embedding host executors: {error}");
            return 1;
        }
    };
    let config = EmbedConfig { cache_dir, model_id, ort_library, dtype, sessions: 1, lane: tokens.cpu_bulk };
    cactuscode_services::memory::embed::host::serve(config, &executors.handle(cactuscode_rt::TaskClass::Work), std::io::stdin().lock(), std::io::stdout().lock())
}
