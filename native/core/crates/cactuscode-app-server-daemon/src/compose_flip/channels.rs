//! The one channel runtime and admin: the routines, the scheduler, the webhook events and service, and the channels' config follow.

use std::sync::Arc;

use cactuscode_core::run_host::compose_parts::LateDirectory;
use cactuscode_core_config::config::Config;

use super::Built;
use crate::compose::ComposeError;

/// The host's one instance of each part the channel stack reads.
pub(super) struct ChannelInputs<'a> {
    pub config: &'a Config,
    pub agents: &'a Arc<cactuscode_core_agents::agents::AgentDefinitions>,
    pub heartbeats: &'a Arc<cactuscode_services::bots::HeartbeatSessions>,
    pub schedule_store: &'a Arc<cactuscode_services::scheduler::StateScheduleStore>,
    pub schedules: &'a Arc<dyn cactuscode_services::scheduler::ScheduleRecords>,
    pub webhook_store: &'a Arc<cactuscode_services::webhooks::records::StateWebhookStore>,
    pub webhooks: &'a Arc<dyn cactuscode_services::webhooks::EndpointRecords>,
    pub late: &'a Arc<LateDirectory>,
    pub readiness: &'a Arc<cactuscode_ai::catalog::ProviderReadiness>,
    pub now_ms: &'a Arc<dyn Fn() -> i64 + Send + Sync>,
    pub close_requested: &'a tokio_util::sync::CancellationToken,
    pub agent_channels: &'a Arc<crate::late_agent_cells::LateRoutineChannels>,
}

pub(super) struct ChannelParts {
    pub channel_work: cactuscode_services::channels::RunningWork,
    pub channel_clock: Arc<dyn cactuscode_services::scheduler::Clock>,
    pub routine_sessions: Arc<cactuscode_core::run_host::late_routine_sessions::LateRoutineSessions>,
    pub routine_agents: Arc<dyn cactuscode_core::run_host::routine_host::RoutineAgents>,
    pub routine_records: Arc<dyn cactuscode_services::bots::runtime::RoutineRecords>,
    pub routines: Arc<cactuscode_services::bots::runtime::RoutineRuntime>,
    pub event_pipeline: Arc<crate::event_pipeline::EventPipeline>,
    pub channel_runtime: Arc<cactuscode_services::channels::runtime::ChannelRuntime>,
    /// Follows the config for the daemon's life: the caller holds it.
    pub channel_config_follow: cactuscode_core_config::config::ChannelConfigFollow,
    pub channel_admin: Arc<cactuscode_services::channels::ChannelAdmin>,
}

pub(super) async fn build_channels(b: &Built, inputs: ChannelInputs<'_>) -> Result<ChannelParts, ComposeError> {
    let ChannelInputs {
        config,
        agents,
        heartbeats,
        schedule_store,
        schedules,
        webhook_store,
        webhooks,
        late,
        readiness,
        now_ms,
        close_requested,
        agent_channels,
    } = inputs;
    // flip-ce-misc + flip-gaps-agent: the ONE channel runtime and admin (`AgentEffects`' `ServiceChannels`, the doctor, `SetupSeams.automation`). Nothing here needs the directory
    // except `LateRoutineSessions`, bound after `TurnPath::new`.
    let channel_work = cactuscode_services::channels::RunningWork::default();
    let channel_clock: Arc<dyn cactuscode_services::scheduler::Clock> = Arc::new(cactuscode_services::scheduler::SystemClock);
    let routine_sessions = Arc::new(cactuscode_core::run_host::late_routine_sessions::LateRoutineSessions::default());
    let routine_agents: Arc<dyn cactuscode_core::run_host::routine_host::RoutineAgents> =
        Arc::new(cactuscode_core::run_host::routine_host::DefinitionAgents::new(agents.clone()));
    let routine_host = cactuscode_core::run_host::routine_host::SessionRoutineHost::new(routine_agents.clone(), routine_sessions.clone(), heartbeats.clone());
    let routine_records: Arc<dyn cactuscode_services::bots::runtime::RoutineRecords> =
        Arc::new(cactuscode_services::bots::runtime::StoreRoutineRecords::new(schedules.clone(), webhooks.clone()));
    let local_tz: chrono_tz::Tz = cactuscode_js::time::local_zone(); // the process zone Node's `Date` local fields use (`TZ`, else the OS zone)
    let routines = cactuscode_services::bots::runtime::RoutineRuntime::new(routine_host, routine_records.clone(), channel_clock.clone(), local_tz);
    let scheduler = cactuscode_services::scheduler::Scheduler::new(
        schedule_store.clone(),
        Arc::new(cactuscode_services::bots::runner::HomeScheduleRunner::new(routines.clone())),
        channel_clock.clone(),
        channel_work.clone(),
        local_tz,
        Vec::new(),
    );
    scheduler.set_prompts_dir(b.data_dir.join("prompts"), b.tokens.durability_io); // schedule.prompt (or `<name>.md` when empty) names a file under <DATA_DIR>/prompts, or an absolute path
    let channel_config = crate::domain_seams::channel_stack::ConfigChannelSettings::new(config.clone());
    let relay_url_env = (b.env)("CACTUSCODE_RELAY_URL");
    let public_base: Arc<dyn cactuscode_services::channels::PublicBase> =
        Arc::new(crate::domain_seams::channel_stack::HookIdentityBase::new(b.tokens.durability_io, b.data_dir.clone(), relay_url_env.clone()));
    let channel_agent_runtime: Arc<dyn cactuscode_services::channels::AgentRuntime> =
        Arc::new(crate::domain_seams::channel_stack::RegistryAgentRuntime::new(readiness.clone()));
    // The webhook event rules (`channels.events`): the queue under `<data>/events`, the pipeline, and the sink that hands a fired event to the Lead as a `webhook` channel notification.
    // The Lead `webhook` channel injection (flip-channel-router-1): `injectAndRecord` + the daemon's channel router over the late directory. A webhook has no target session, as in Node's
    // daemon (`getSessionId: () => null`), so the sink is not pinned.
    let event_sink: Arc<dyn crate::event_pipeline::EventSink> = crate::channel_router::ChannelEventSink::over_directory(late.clone());
    let event_pipeline = channel_config.event_pipeline(
        crate::event_pipeline::QueueFiles {
            fs: b.files.clone(),
            read: b.tokens.interactive_io,
            write: b.tokens.durability_io,
            root: cactuscode_core_api::domain::common::AbsPath::new(b.data_dir.join("events")).expect("the data dir is absolute"),
        },
        event_sink,
        webhook_store.clone(),
        now_ms.clone(),
    );
    let channel_settings: Arc<dyn cactuscode_services::channels::ChannelSettings> = Arc::new(channel_config);
    let webhook_events: Option<Arc<dyn cactuscode_services::bots::runner::WebhookEvents>> = Some(event_pipeline.clone());
    let webhook_service = Arc::new(cactuscode_services::webhooks::handler::WebhookService::new(
        webhook_store.clone(),
        Arc::new(cactuscode_services::bots::runner::HomeWebhookDispatch::new(routines.clone(), webhooks.clone(), webhook_events, channel_work.clone())),
        channel_settings.webhook_config().await.map_err(ComposeError::Channels)?,
        channel_work.clone(),
        now_ms.clone(),
    ));
    let tunnels: Arc<dyn cactuscode_services::webhooks::lifecycle::TunnelStarter> =
        Arc::new(cactuscode_services::webhooks::relay::RelayTunnelStarter::new(b.tokens.durability_io, b.data_dir.clone(), relay_url_env));
    let webhook_automation: Arc<dyn cactuscode_services::channels::ports::AutomationServices> = Arc::new(cactuscode_services::channels::ports::WebhookAutomation::new(
        channel_settings.clone(),
        webhook_service.clone(),
        Arc::new(crate::domain_seams::channel_stack::ServerListener::new(webhook_service.clone(), tunnels)),
    ));
    let channel_runtime = cactuscode_services::channels::runtime::ChannelRuntime::new(scheduler, schedules.clone(), webhook_automation, channel_agent_runtime);
    // `<data>/channels/status-snapshot.json` (cron next fire, deferred count, relay hook URL), written while the scheduler is armed.
    channel_runtime.bind_status_snapshot(cactuscode_services::channels::status_snapshot::StatusSnapshot::new(
        channel_runtime.scheduler().clone(),
        public_base.clone(),
        channel_clock.clone(),
        b.data_dir.join("channels").join("status-snapshot.json"),
        b.tokens.durability_io,
    ));
    // The channels' config hot reload (Node's worker `configReloadWatch`): an edit of `channels` or `voice`, from any process, reloads the runtime.
    let channel_config_follow = cactuscode_core_config::config::ChannelConfigFollow::start(config.clone(), channel_runtime.clone());
    let channel_admin = cactuscode_services::channels::ChannelAdmin::new(cactuscode_services::channels::AdminDeps {
        schedules: schedules.clone(),
        webhooks: webhooks.clone(),
        owned: Arc::new(cactuscode_services::channels::routines_db::OwnedRoutines::new(b.core_state.clone())),
        routines: routines.clone(),
        runtime: channel_runtime.clone(),
        settings: channel_settings,
        base: public_base,
        probe: Arc::new(cactuscode_services::channels::ports::ReqwestProbe::new(reqwest::Client::new())),
        clock: channel_clock.clone(),
        local_tz,
        channel_start_disabled: cactuscode_services::memory::cycles::config::env_flag((b.env)("CACTUSCODE_DISABLE_CHANNEL_START").as_deref(), false),
        close_requested: close_requested.clone(),
    });
    // The effects' channel cell: the stack exists now (it was the cycle with `definitions`).
    agent_channels
        .bind(Arc::new(crate::domain_seams::agent_effects::ServiceChannels { admin: channel_admin.clone(), runtime: channel_runtime.clone() }))
        .map_err(|_| ComposeError::AlreadyBound("agent channels"))?;
    Ok(ChannelParts {
        channel_work,
        channel_clock,
        routine_sessions,
        routine_agents,
        routine_records,
        routines,
        event_pipeline,
        channel_runtime,
        channel_config_follow,
        channel_admin,
    })
}
