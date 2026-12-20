//! The MCP, skill, plugin and connector setup actions (`cactuscode-mcp::setup_actions`): the
//! dispatcher of this crate has already checked the caller scope and wraps the answer in the
//! receipt, so this only carries the call to the runtime and a failure's message back.

use std::sync::Arc;

use async_trait::async_trait;
use cactuscode_mcp::setup_actions::SETUP_ACTIONS;
use cactuscode_mcp::setup_actions::SetupRuntime;
use cactuscode_mcp::setup_actions::run;
use cactuscode_mcp::setup_runtime::as_caller;
use cactuscode_tools::orch::util::PortError;
use serde_json::Value;

use cactuscode_core_ports::ports::setup_actions::SetupActions;
use cactuscode_core_ports::ports::setup_actions::SetupCall;

pub struct McpSetup {
    runtime: Arc<dyn SetupRuntime>,
}

impl McpSetup {
    pub fn new(runtime: Arc<dyn SetupRuntime>) -> Self {
        Self { runtime }
    }
}

#[async_trait]
impl SetupActions for McpSetup {
    fn actions(&self) -> &'static [&'static str] {
        SETUP_ACTIONS
    }

    async fn run(&self, call: &SetupCall<'_>) -> Result<Value, PortError> {
        as_caller(call.thread.as_str(), run(call.action, call.args, self.runtime.as_ref()))
            .await
            .map_err(|message| PortError::Failed { capability: "setup".into(), message })
    }
}
