//! Test support: the real `ProcessManager` (WP-PROC's `LocalProcessManager`) on the test lane
//! tokens, so the engine is exercised against the real `git` and a recorded `gh` shim.

use std::sync::Arc;

use cactuscode_core_api::domain::process::ProcessManager;
use cactuscode_spawn::LocalProcessManager;
use cactuscode_spawn::ProcessConfig;

pub struct TestProcesses;

impl TestProcesses {
    pub fn shared() -> Arc<dyn ProcessManager> {
        Arc::new(LocalProcessManager::new(cactuscode_rt::testing::tokens().spawn_io, ProcessConfig::default()))
    }
}
