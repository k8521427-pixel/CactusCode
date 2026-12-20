//! A folder going away (a managed worktree removed, a project deleted) first disposes the terminals started inside it, so no
//! PTY keeps the folder locked (Node `registerWorktreeTerminalReleaser`, which called the `termDisposeUnder` operation; the
//! operation is core-internal now, desktop-services.md §4.1). The terminals are one hook of the shared set
//! (`cactuscode_workspace::release::FolderReleases`) that `project/delete` and worktree removal both run.
use std::path::Path;
use std::sync::Arc;

use async_trait::async_trait;
use cactuscode_spawn::TerminalTabs;
use cactuscode_workspace::release::FolderRelease;

/// Disposes the tabs whose cwd is at or under the folder.
pub struct TerminalFolderRelease {
    tabs: Arc<TerminalTabs>,
}

impl TerminalFolderRelease {
    pub fn new(tabs: Arc<TerminalTabs>) -> Self {
        Self { tabs }
    }
}

#[async_trait]
impl FolderRelease for TerminalFolderRelease {
    fn name(&self) -> &str {
        "terminals"
    }

    async fn release_under(&self, root: &Path) -> Result<(), String> {
        self.tabs.dispose_under(&root.to_string_lossy());
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use cactuscode_core_api::call::CallContext;
    use cactuscode_core_api::call::CoreRequest;
    use cactuscode_core_api::call::Reply;
    use cactuscode_core_api::ids::ConnectionId;
    use cactuscode_core_api::ids::Method;
    use cactuscode_core_api::mock::MockLimits;
    use cactuscode_core_api::mock::MockScopedFeeds;
    use cactuscode_core_api::mock::MockStatePublisher;
    use cactuscode_core_api::service::DomainService;
    use cactuscode_protocol::Origin;
    use cactuscode_spawn::LocalProcessManager;
    use cactuscode_spawn::ProcessConfig;
    use cactuscode_spawn::service::ProcessFeeds;
    use cactuscode_spawn::service::TerminalService;
    use cactuscode_spawn::service::TerminalServiceConfig;
    use cactuscode_workspace::release::FolderReleases;
    use serde_json::json;
    use tokio_util::sync::CancellationToken;

    use super::*;

    async fn ensure(terminal: &TerminalService, tab: &str, cwd: &Path) -> String {
        let params = json!({ "opId": "op-ensure", "tabId": tab, "options": { "cwd": cwd.to_string_lossy() } });
        let request = CoreRequest {
            method: Method("terminal/ensure"),
            params,
            op: None,
            ctx: CallContext::connection(ConnectionId(1), Origin::Local, CancellationToken::new()),
        };
        let Reply::Value(ensured) = terminal.call(request).await.unwrap() else {
            panic!("terminal/ensure answers with a value");
        };
        ensured["id"].as_str().expect("the ensured tab has an id").to_owned()
    }

    #[tokio::test(flavor = "multi_thread")]
    #[allow(
        clippy::disallowed_methods,
        reason = "Test-only fixture setup, source inspection or owned-file/process assertions; preserve the recorded filesystem case."
    )]
    async fn a_folder_going_away_disposes_the_terminals_inside_it_and_no_other() {
        let tokens = cactuscode_rt::testing::tokens();
        let manager = LocalProcessManager::new(tokens.spawn_io, ProcessConfig::default());
        let feeds = ProcessFeeds::new(manager.clone(), Arc::new(MockScopedFeeds::new(MockLimits::default())));
        let terminal = TerminalService::new(manager, feeds, Arc::new(MockStatePublisher::default()), TerminalServiceConfig::default());
        let dir = tempfile::tempdir().unwrap();
        let worktree = dir.path().join("wt");
        let sibling = dir.path().join("wt-other");
        std::fs::create_dir_all(worktree.join("sub")).unwrap();
        std::fs::create_dir_all(&sibling).unwrap();
        let inside = ensure(&terminal, "term_inside", &worktree.join("sub")).await;
        let outside = ensure(&terminal, "term_outside", &sibling).await;

        let releases = FolderReleases::new();
        releases.add(Arc::new(TerminalFolderRelease::new(terminal.tabs().clone())));
        let failures = releases.release_under(&worktree).await;
        assert!(failures.is_empty(), "{failures:?}");

        assert!(terminal.tabs().snapshot(&inside, None).is_none(), "the tab started in the worktree is disposed");
        assert!(terminal.tabs().snapshot(&outside, None).is_some(), "a tab in a folder that only shares the name prefix stays");
        terminal.tabs().dispose_all();
    }
}
