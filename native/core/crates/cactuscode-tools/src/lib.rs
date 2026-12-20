#[cfg(all(test, not(all(feature = "policy-observer", feature = "test-support"))))]
compile_error!(
    "cactuscode-tools' tests need its test features: run them through cargo-gate, or add `--features cactuscode-tools/policy-observer,cactuscode-tools/test-support`"
);

pub mod code_graph;
pub mod connector_instructions;
pub mod desktop;
pub mod env_int;
pub mod exec;
pub mod foreign;
pub mod fs;
pub mod git;
pub mod orch;
pub mod policy;
pub mod state;
pub mod web;
