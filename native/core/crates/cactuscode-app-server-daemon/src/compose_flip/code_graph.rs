//! The code graph helper's one host and the `code_graph` tool over it.

use std::sync::Arc;

use super::Built;

pub(super) struct CodeGraphParts {
    pub code_graph: Arc<cactuscode_tools::code_graph::CodeGraphTool>,
    pub code_graph_dir: std::path::PathBuf,
    pub code_graph_host: Arc<cactuscode_graph_host::GraphHost>,
}

pub(super) fn build_code_graph(
    b: &Built,
    tool_pool: &mut Vec<Arc<dyn cactuscode_core_api::domain::tool::Tool>>,
    project_registry: &Arc<cactuscode_workspace::catalog::Catalog>,
    read_state: &Arc<cactuscode_tools::fs::ReadState>,
) -> CodeGraphParts {
    // The code graph helper (this executable run as `graph-worker`) owns the graphs and their cache; its one host serves the tool, the
    // workspace `project/codeGraph` adapter, the prewarm timer, the write notices, the worktree cleanup and the stop step
    // (`Real::session_shutdown_step`). Nothing but a call starts it.
    let code_graph_dir = b.data_dir.join("code-graph-cache");
    let (code_graph_host, code_graph_driver) = cactuscode_graph_host::GraphHost::new(cactuscode_graph_host::HostConfig::new(
        cactuscode_graph_host::OwnedCommand::new(b.js_runtime.core_program.clone()).arg("graph-worker").arg("--cache-dir").arg(code_graph_dir.clone()),
        super::code_graph_drain_limit(),
    ));
    drop(cactuscode_rt::spawn("code-graph-host", cactuscode_rt::TaskClass::Work, code_graph_driver));
    let code_graph_host = Arc::new(code_graph_host);
    // The files the session's own tools write re-read themselves in a running helper's held graphs at its next query (no walk of the tree).
    read_state.on_invalidated(Arc::new({
        let host = code_graph_host.clone();
        move |paths: &[String]| host.changed(cactuscode_tools::code_graph::changed_files(paths))
    }));
    // The `code_graph` tool: built here (the pool's `Services` does not carry it) so the composition keeps the Arc the prewarm timer and the
    // workspace adapter share.
    let code_graph = Arc::new(
        cactuscode_tools::code_graph::CodeGraphTool::new(
            Arc::new(crate::code_graph_trust::UserTrustedRoots {
                registry: project_registry.clone(),
                user_cwd: cactuscode_core_session::session::UserCwd::new(b.data_dir.clone(), b.tokens.interactive_io),
            }),
            code_graph_host.clone(),
        )
        .with_state(read_state.clone()),
    );
    tool_pool.push(code_graph.clone());
    CodeGraphParts { code_graph, code_graph_dir, code_graph_host }
}
