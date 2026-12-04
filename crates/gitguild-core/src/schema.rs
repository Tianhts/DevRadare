use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
pub struct AgentEvent<T> {
    pub schema_version: String,
    pub run_id: String,
    pub repo: String,
    pub event_id: String,
    pub ts: i64,
    pub duration_ms: u64,
    pub agent_id: String,
    pub desk_id: u8,
    pub stage: String,
    pub status: String,
    pub bubble_text: String,
    pub payload: T,
}