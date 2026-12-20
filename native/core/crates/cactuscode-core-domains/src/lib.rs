#[cfg(all(test, not(feature = "count-work")))]
compile_error!("cactuscode-core-domains' tests need its test features: run them through cargo-gate, or add `--features cactuscode-core-domains/count-work`");

mod attachments;
pub mod domains;
pub mod notify;
pub mod pricing;
