use std::path::Path;
use std::sync::Arc;

use async_trait::async_trait;
use cactuscode_agent::env::McpCatalog;
use cactuscode_agent::env::NoGuards;
use cactuscode_agent::env::NullObserver;
use cactuscode_agent::env::PolicyGate;
use cactuscode_agent::env::PolicyGateParts;
use cactuscode_agent::env::ToolHooks;
use cactuscode_agent::tools::Pipeline;
use cactuscode_agent::tools::run_nested;
use cactuscode_core_api::domain::approval::ApprovalAsk;
use cactuscode_core_api::domain::approval::ApprovalGate;
use cactuscode_core_api::domain::tool::ToolContext;
use cactuscode_core_api::domain::tool::ToolError;
use cactuscode_core_api::domain::tool::ToolErrorCode;
use cactuscode_core_api::domain::tool::ToolOutcome;
use cactuscode_core_api::ids::ThreadId;
use cactuscode_core_ports::ports::gate::GateEnv;
use cactuscode_core_ports::ports::gate::LiveHeader;
use cactuscode_core_ports::ports::gate::SessionGate;
use cactuscode_core_session::session::SessionDirectory;
use cactuscode_protocol::ApprovalResolution;
use cactuscode_rt::CancellationToken;
use cactuscode_tools::orch::bridge::ToolDispatcher;
use cactuscode_tools::policy::ConnectorPermissions;
use cactuscode_tools::policy::SessionGrants;
use cactuscode_tools::policy::SessionSurface;
use cactuscode_tools::policy::ToolPolicy;
use cactuscode_tools::policy::ToolResolver;
use serde_json::Value;
use tokio::sync::watch;

use crate::run_host::hooks::PostToolDispatch;
use crate::run_host::hooks::SessionToolHooks;
use crate::run_host::session_tools::header_scope;
use crate::run_host::turn_settings::SettingsMcp;
use crate::run_host::turn_settings::TurnSettings;

use super::session_attachments::CallerReads;
use super::session_attachments::session_folders;

/// What the policy reads of a running session.
pub struct LiveSession {
    pub header: Arc<dyn LiveHeader>,
    pub surface: watch::Receiver<Arc<SessionSurface>>,
    pub grants: Arc<SessionGrants>,
}

/// The sessions that are running now.
pub trait LiveSessions: Send + Sync {
    fn session(&self, thread: &ThreadId) -> Option<LiveSession>;
}

impl LiveSessions for SessionDirectory {
    fn session(&self, thread: &ThreadId) -> Option<LiveSession> {
        let handle = self.handle(thread)?;
        Some(LiveSession { header: handle.live_header(), surface: handle.surface(), grants: handle.grants() })
    }
}

/// The process-wide parts of the pipeline: one value, shared by every session's bridged calls.
pub struct PipelineDispatcher {
    sessions: Arc<dyn LiveSessions>,
    policy: Arc<ToolPolicy>,
    connectors: Arc<dyn ConnectorPermissions>,
    tools: Arc<dyn ToolResolver>,
    gate_env: Arc<dyn GateEnv>,
    post_tool: Arc<dyn PostToolDispatch>,
    /// The turn settings whose MCP catalog a bridged MCP call refreshes before it is judged.
    mcp: Option<Arc<dyn TurnSettings>>,
}

impl PipelineDispatcher {
    /// A bridged MCP call refreshes the thread's MCP catalog through `settings`, as a direct call does.
    #[must_use]
    pub fn with_mcp(mut self, settings: Arc<dyn TurnSettings>) -> Self {
        self.mcp = Some(settings);
        self
    }

    /// `policy`, `connectors`, `tools` and `gate_env` are the very values the turn's own gate is
    /// built from (`TurnPath`'s `policy`, `connectors`, `resolver` and `HostGateEnv`).
    pub fn new(
        sessions: Arc<dyn LiveSessions>,
        policy: Arc<ToolPolicy>,
        connectors: Arc<dyn ConnectorPermissions>,
        tools: Arc<dyn ToolResolver>,
        gate_env: Arc<dyn GateEnv>,
        post_tool: Arc<dyn PostToolDispatch>,
    ) -> Self {
        Self { sessions, policy, connectors, tools, gate_env, post_tool, mcp: None }
    }

    /// The gate a call of the running session `live` passes, as its turn's own gate judges it.
    fn gate(&self, live: LiveSession, thread: &ThreadId, cwd: &Path, approvals: Arc<dyn ApprovalGate>, cancel: CancellationToken) -> PolicyGate {
        PolicyGate::new(PolicyGateParts {
            policy: self.policy.clone(),
            connectors: self.connectors.clone(),
            session: Arc::new(SessionGate::new(thread.clone(), live.header, live.surface, self.gate_env.clone())),
            tools: self.tools.clone(),
            grants: live.grants,
            approvals,
            observer: Arc::new(NullObserver),
            guards: Arc::new(NoGuards),
            thread_id: thread.clone(),
            cwd: cwd.to_path_buf(),
            cancel,
        })
    }
}

/// The approval surface of a judgement that never asks.
struct NeverAsked;

#[async_trait]
impl ApprovalGate for NeverAsked {
    async fn request(&self, _ask: ApprovalAsk) -> ApprovalResolution {
        ApprovalResolution::Unavailable { at: 0 }
    }
}

#[async_trait]
impl CallerReads for PipelineDispatcher {
    async fn folders(&self, thread: &ThreadId) -> Vec<String> {
        self.sessions.session(thread).map(|live| session_folders(&live.header.header())).unwrap_or_default()
    }

    async fn read_unasked(&self, thread: &ThreadId, cwd: &Path, path: &str) -> Result<(), String> {
        let Some(live) = self.sessions.session(thread) else {
            return Err(format!("session {} is not running", thread.as_str()));
        };
        let gate = self.gate(live, thread, cwd, Arc::new(NeverAsked), CancellationToken::new());
        gate.runs_unasked(&format!("handoff-read-{}", uuid::Uuid::now_v7()), "read", serde_json::json!({ "file_path": path }), cwd).await
    }
}

#[async_trait]
impl ToolDispatcher for PipelineDispatcher {
    async fn dispatch(&self, ctx: &ToolContext, name: &str, arguments: Value) -> ToolOutcome {
        let Some(live) = self.sessions.session(&ctx.thread_id) else {
            return Err(ToolError::new(
                ToolErrorCode::Unavailable { capability: "session".to_owned(), reason: "closed".to_owned() },
                format!("Error: session {} is not running", ctx.thread_id.as_str()),
            ));
        };
        let observer = Arc::new(NullObserver);
        let guards = Arc::new(NoGuards);
        // The calling session's MCP scope: a nested MCP call resolves against its own servers.
        let scope = header_scope(&live.header.header()).map(str::to_owned);
        let gate = self.gate(live, &ctx.thread_id, ctx.cwd.as_path(), ctx.approvals.clone(), ctx.cancel.clone());
        let hooks = SessionToolHooks::new(ctx.thread_id.as_str(), ctx.cwd.as_path(), self.post_tool.clone(), true);
        let hooks: Arc<dyn ToolHooks> = Arc::new(hooks);
        let mcp = self.mcp.clone().map(|settings| Arc::new(SettingsMcp { settings, thread: ctx.thread_id.clone() }) as Arc<dyn McpCatalog>);
        let pipeline = Pipeline { gate: Arc::new(gate), hooks: Some(hooks), observer, guards, mcp };
        run_nested(&pipeline, self.tools.as_ref(), scope.as_deref(), ctx, name, arguments).await
    }
}
