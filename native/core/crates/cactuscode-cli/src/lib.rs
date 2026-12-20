//! The `cactusd` subcommands whose flow is a library of its own: the headless exec and the helper processes a core starts, both of
//! which the terminal program `cactuscode` hands to the `cactusd` beside it.

pub const VERSION: &str = env!("CARGO_PKG_VERSION");

pub mod exec;
pub mod helpers;
