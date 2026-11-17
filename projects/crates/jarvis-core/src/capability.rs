//! Capability catalog: the single source of truth for the `mj.*` surface,
//! consumed by MCP tool export, out-of-band verification and `@my-jarvis/types`
//! generation.

use serde::{Deserialize, Serialize};
use serde_json::json;

/// Contract namespace: always `/v0` before `1.0.0`; it never tracks the package version.
pub const CONTRACT_VERSION: &str = "/v0";

/// One `mj.*` capability contract entry.
///
/// Serde output is `snake_case` — the language-neutral source of truth shared by
/// every host binding (napi, PyO3, …). camelCase renames happen only at the
/// TypeScript binding boundary, never in the Rust wire shape.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Capability {
    /// Capability id, e.g. `db:query` or `sms:send`.
    pub id: String,
    /// One-line semantic summary.
    pub summary: String,
    /// JSON Schema of the input parameters (authoring surface is JS/TS, hence camelCase property names).
    pub input_schema: serde_json::Value,
    /// Whether this capability emits a metering event.
    pub metered: bool,
}

/// The current `/v0` capability catalog.
pub fn capability_catalog() -> Vec<Capability> {
    vec![
        Capability {
            id: "backend:provision".into(),
            summary: "Provision a loopback port and a dedicated YYDB `.yydx` database for an app".into(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "name": { "type": "string" }
                },
                "required": ["name"],
                "additionalProperties": false
            }),
            metered: true,
        },
        Capability {
            id: "db:migrate".into(),
            summary: "Apply a VOS schema definition to the app's dedicated database".into(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "vos": { "type": "string", "description": "VOS source text (`.vos` grammar); the host compiles it into a DDL transaction — no SQL" }
                },
                "required": ["vos"],
                "additionalProperties": false
            }),
            metered: true,
        },
        Capability {
            id: "db:query".into(),
            summary: "Run a read-only VOS query against the app's dedicated database".into(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "vos": { "type": "string", "description": "VOS query expression source text — no SQL" },
                    "params": {
                        "type": "object",
                        "description": "Named `$name` bindings for the query",
                        "additionalProperties": { "type": ["string", "number", "boolean", "null"] }
                    }
                },
                "required": ["vos"],
                "additionalProperties": false
            }),
            metered: true,
        },
        Capability {
            id: "server:route".into(),
            summary: "Register an app route on the runtime reverse proxy".into(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "path": { "type": "string" },
                    "upstreamPort": { "type": "integer", "minimum": 1, "maximum": 65535 }
                },
                "required": ["path"],
                "additionalProperties": false
            }),
            metered: true,
        },
        Capability {
            id: "llm:complete".into(),
            summary: "Complete one LLM call through the provider proxy; defaults to L0/L1 (tier), L2/L3 (pinned model family/version) require authorization".into(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "messages": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "role": { "type": "string", "enum": ["system", "user", "assistant"] },
                                "content": { "type": "string" }
                            },
                            "required": ["role", "content"],
                            "additionalProperties": false
                        }
                    },
                    "profile": { "type": "string", "enum": ["fast", "balanced", "reasoning"] },
                    "model": {
                        "type": "string",
                        "description": "L2/L3 pin: a closed model family or version id, driven by the runtime capability catalog; calls are rejected without llm:pin authorization"
                    },
                    "maxTokens": { "type": "integer", "minimum": 1 }
                },
                "required": ["messages"],
                "additionalProperties": false
            }),
            metered: true,
        },
        Capability {
            id: "agent:turn".into(),
            summary: "Run one agent turn through the runtime agent channel; the client speaks only this protocol".into(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "messages": {
                        "type": "array",
                        "minItems": 1,
                        "items": {
                            "type": "object",
                            "properties": {
                                "role": { "type": "string", "enum": ["system", "user", "assistant"] },
                                "content": { "type": "string" }
                            },
                            "required": ["role", "content"],
                            "additionalProperties": false
                        }
                    },
                    "profile": { "type": "string", "enum": ["fast", "balanced", "reasoning"] },
                    "maxTokens": { "type": "integer", "minimum": 1 }
                },
                "required": ["messages"],
                "additionalProperties": false
            }),
            metered: true,
        },
        Capability {
            id: "sms:send".into(),
            summary: "Send one SMS message through the provider proxy".into(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "to": { "type": "string" },
                    "text": { "type": "string" }
                },
                "required": ["to", "text"],
                "additionalProperties": false
            }),
            metered: true,
        },
        im_entry("im:conversations", "List chat conversations, pinned first then most recent", json!({ "type": "object", "properties": {}, "additionalProperties": false })),
        im_entry("im:me", "Read the local user identity used as message sender and document author", json!({ "type": "object", "properties": {}, "additionalProperties": false })),
        im_entry("im:messages", "Page one conversation's messages oldest-last, newest-last slice by sequence", json!({
            "type": "object",
            "properties": {
                "conversationId": { "type": "string" },
                "beforeSeq": { "type": "integer", "description": "Exclusive upper sequence bound for older pages" },
                "limit": { "type": "integer", "minimum": 1, "maximum": 200 }
            },
            "required": ["conversationId"],
            "additionalProperties": false
        })),
        im_entry("im:send", "Append one message and update the conversation summary, last sequence and unread count", json!({
            "type": "object",
            "properties": {
                "conversationId": { "type": "string" },
                "sender": { "type": "string" },
                "role": { "type": "string", "enum": ["user", "assistant", "system"] },
                "text": { "type": "string" },
                "replyTo": { "type": "string" }
            },
            "required": ["conversationId", "sender", "text"],
            "additionalProperties": false
        })),
        im_entry("im:read", "Mark a conversation read by clearing its unread counter", json!({
            "type": "object",
            "properties": {
                "conversationId": { "type": "string" },
                "upToSeq": { "type": "integer" }
            },
            "required": ["conversationId"],
            "additionalProperties": false
        })),
        im_entry("im:recall", "Recall a message within the sender's 2-minute window and keep a placeholder", json!({
            "type": "object",
            "properties": {
                "messageId": { "type": "string" },
                "actor": { "type": "string" }
            },
            "required": ["messageId", "actor"],
            "additionalProperties": false
        })),
        im_entry("im:react", "Toggle one emoji reaction on a message", json!({
            "type": "object",
            "properties": {
                "messageId": { "type": "string" },
                "emoji": { "type": "string" },
                "on": { "type": "boolean", "default": false }
            },
            "required": ["messageId", "emoji"],
            "additionalProperties": false
        })),
        im_entry("im:search", "Search message text case-insensitively, newest first", json!({
            "type": "object",
            "properties": {
                "query": { "type": "string" },
                "conversationId": { "type": "string" }
            },
            "required": ["query"],
            "additionalProperties": false
        })),
        im_entry("im:ensure", "Reuse or create a conversation by title", json!({
            "type": "object",
            "properties": {
                "title": { "type": "string" },
                "kind": { "type": "string", "enum": ["direct", "group", "assistant"] }
            },
            "required": ["title"],
            "additionalProperties": false
        })),
        im_entry("contact:list", "List contacts, optionally restricted to one department", json!({
            "type": "object",
            "properties": { "department": { "type": "string" } },
            "additionalProperties": false
        })),
        im_entry("contact:create", "Create or reuse a contact by name", json!({
            "type": "object",
            "properties": {
                "name": { "type": "string" },
                "title": { "type": "string" },
                "dept": { "type": "string" },
                "email": { "type": "string" },
                "phone": { "type": "string" }
            },
            "required": ["name"],
            "additionalProperties": false
        })),
        im_entry("org:tree", "Read the department tree with its members", json!({ "type": "object", "properties": {}, "additionalProperties": false })),
        im_entry("org:createDepartment", "Create or reuse a department under a parent", json!({
            "type": "object",
            "properties": {
                "name": { "type": "string" },
                "parent": { "type": "string" }
            },
            "required": ["name"],
            "additionalProperties": false
        })),
        im_entry("doc:list", "List documents with title, group and revision", json!({ "type": "object", "properties": {}, "additionalProperties": false })),
        im_entry("doc:get", "Read one document body and revision", json!({
            "type": "object",
            "properties": { "docId": { "type": "string" } },
            "required": ["docId"],
            "additionalProperties": false
        })),
        im_entry("doc:create", "Create a document and record its first version", json!({
            "type": "object",
            "properties": {
                "title": { "type": "string" },
                "group": { "type": "string" },
                "body": { "type": "string" }
            },
            "additionalProperties": false
        })),
        im_entry("doc:save", "Save a document body, bump its revision and keep a version snapshot", json!({
            "type": "object",
            "properties": {
                "docId": { "type": "string" },
                "title": { "type": "string" },
                "body": { "type": "string" }
            },
            "required": ["docId", "body"],
            "additionalProperties": false
        })),
        im_entry("doc:versions", "List a document's version history, newest first", json!({
            "type": "object",
            "properties": { "docId": { "type": "string" } },
            "required": ["docId"],
            "additionalProperties": false
        })),
        im_entry("doc:restore", "Restore a document body from one version as a new revision", json!({
            "type": "object",
            "properties": {
                "docId": { "type": "string" },
                "versionId": { "type": "string" }
            },
            "required": ["docId", "versionId"],
            "additionalProperties": false
        })),
        im_entry("calendar:list", "List calendar events", json!({ "type": "object", "properties": {}, "additionalProperties": false })),
        im_entry("calendar:create", "Create a calendar event", json!({
            "type": "object",
            "properties": {
                "title": { "type": "string" },
                "day": { "type": "integer", "description": "Day index in the host calendar grid" },
                "start": { "type": "string" },
                "end": { "type": "string" },
                "place": { "type": "string" },
                "attendees": { "type": "integer", "minimum": 0 },
                "tone": { "type": "string" }
            },
            "required": ["title", "day"],
            "additionalProperties": false
        })),
        im_entry("calendar:remove", "Delete one calendar event", json!({
            "type": "object",
            "properties": { "eventId": { "type": "string" } },
            "required": ["eventId"],
            "additionalProperties": false
        })),
        im_entry("task:list", "List tasks, unfinished first then newest", json!({ "type": "object", "properties": {}, "additionalProperties": false })),
        im_entry("task:create", "Create a task", json!({
            "type": "object",
            "properties": {
                "title": { "type": "string" },
                "due": { "type": "string" }
            },
            "required": ["title"],
            "additionalProperties": false
        })),
        im_entry("task:complete", "Mark a task done or reopen it", json!({
            "type": "object",
            "properties": {
                "taskId": { "type": "string" },
                "done": { "type": "boolean", "default": true }
            },
            "required": ["taskId"],
            "additionalProperties": false
        })),
        im_entry("meeting:list", "List meetings", json!({ "type": "object", "properties": {}, "additionalProperties": false })),
        im_entry("meeting:create", "Create a meeting", json!({
            "type": "object",
            "properties": {
                "title": { "type": "string" },
                "when": { "type": "string" },
                "organizer": { "type": "string" },
                "attendees": { "type": "integer", "minimum": 0 },
                "agenda": { "type": "string" }
            },
            "required": ["title"],
            "additionalProperties": false
        })),
        im_entry("meeting:saveMinutes", "Archive meeting minutes and mark the meeting past", json!({
            "type": "object",
            "properties": {
                "meetingId": { "type": "string" },
                "minutes": { "type": "string" }
            },
            "required": ["meetingId", "minutes"],
            "additionalProperties": false
        })),
    ]
}

/// Metered capability with an explicit input schema.
fn im_entry(id: &str, summary: &str, input_schema: serde_json::Value) -> Capability {
    Capability { id: id.to_owned(), summary: summary.to_owned(), input_schema, metered: true }
}
