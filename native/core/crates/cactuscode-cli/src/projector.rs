//! The production `IndexProjector` of `cactusd migrate`: the one the daemon's own startup migration runs
//! (`cactuscode_app_server_daemon::boot`), the store's `project_index`.

pub use cactuscode_app_server_daemon::boot::StoreProjector;
