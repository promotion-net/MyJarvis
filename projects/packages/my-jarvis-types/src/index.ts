/**
 * `@my-jarvis/types` — the single type source of the MyJarvis capability contract.
 *
 * The main entry has zero runtime dependencies: agent-generated code reads only
 * from here; `mj schema`, verification reports and MCP tool definitions all
 * derive from this contract. The contract namespace is fixed at `/v0`.
 * Ambient `jarvis:*` host-module types for the sandbox authoring surface live in `jarvis.d.ts`.
 */
/// <reference path="./jarvis.d.ts" />

export const CONTRACT_VERSION = "/v0";

export type CapabilityId =
    | "backend:provision"
    | "db:migrate"
    | "db:query"
    | "server:route"
    | "llm:complete"
    | "agent:turn"
    | "sms:send"
    | "im:conversations"
    | "im:me"
    | "im:messages"
    | "im:send"
    | "im:read"
    | "im:recall"
    | "im:react"
    | "im:search"
    | "im:ensure"
    | "contact:list"
    | "contact:create"
    | "org:tree"
    | "org:createDepartment"
    | "doc:list"
    | "doc:get"
    | "doc:create"
    | "doc:save"
    | "doc:versions"
    | "doc:restore"
    | "calendar:list"
    | "calendar:create"
    | "calendar:remove"
    | "task:list"
    | "task:create"
    | "task:complete"
    | "meeting:list"
    | "meeting:create"
    | "meeting:saveMinutes";

/** L1 capability tier: visible to users, the backing vendor is not. */
export type LlmProfile = "fast" | "balanced" | "reasoning";

/**
 * Disclosure levels: L0 fully opaque (default; SMS/CDN are always L0), L1 tier,
 * L2 model family, L3 exact version. No level ever exposes vendor identity,
 * credentials or unit prices.
 */
export type DisclosureLevel = "l0" | "l1" | "l2" | "l3";

export interface Capability {
    id: CapabilityId;
    summary: string;
    inputSchema: unknown;
    metered: boolean;
}

/** The current `/v0` capability catalog (kept in lockstep with `jarvis-core`). */
export const CAPABILITIES: readonly Capability[] = [
    {
        id: "backend:provision",
        summary: "Provision a loopback port and a dedicated YYDB `.yydx` database for an app",
        inputSchema: {
            type: "object",
            properties: {name: {type: "string"}},
            required: ["name"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "db:migrate",
        summary: "Apply a VOS schema definition to the app's dedicated database",
        inputSchema: {
            type: "object",
            properties: {
                vos: {
                    type: "string",
                    description:
                        "VOS source text (`.vos` grammar); the host compiles it into a DDL transaction — no SQL",
                },
            },
            required: ["vos"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "db:query",
        summary: "Run a read-only VOS query against the app's dedicated database",
        inputSchema: {
            type: "object",
            properties: {
                vos: {type: "string", description: "VOS query expression source text — no SQL"},
                params: {
                    type: "object",
                    description: "Named `$name` bindings for the query",
                    additionalProperties: {type: ["string", "number", "boolean", "null"]},
                },
            },
            required: ["vos"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "server:route",
        summary: "Register an app route on the runtime reverse proxy",
        inputSchema: {
            type: "object",
            properties: {
                path: {type: "string"},
                upstreamPort: {type: "integer", minimum: 1, maximum: 65535},
            },
            required: ["path"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "llm:complete",
        summary:
            "Complete one LLM call through the provider proxy; defaults to L0/L1 (tier), L2/L3 (pinned model family/version) require authorization",
        inputSchema: {
            type: "object",
            properties: {
                messages: {
                    type: "array",
                    items: {
                        type: "object",
                        properties: {
                            role: {type: "string", enum: ["system", "user", "assistant"]},
                            content: {type: "string"},
                        },
                        required: ["role", "content"],
                        additionalProperties: false,
                    },
                },
                profile: {type: "string", enum: ["fast", "balanced", "reasoning"]},
                model: {
                    type: "string",
                    description:
                        "L2/L3 pin: a closed model family or version id, driven by the runtime capability catalog; calls are rejected without llm:pin authorization",
                },
                maxTokens: {type: "integer", minimum: 1},
            },
            required: ["messages"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "agent:turn",
        summary:
            "Run one agent turn through the runtime agent channel; the client speaks only this protocol",
        inputSchema: {
            type: "object",
            properties: {
                messages: {
                    type: "array",
                    minItems: 1,
                    items: {
                        type: "object",
                        properties: {
                            role: {type: "string", enum: ["system", "user", "assistant"]},
                            content: {type: "string"},
                        },
                        required: ["role", "content"],
                        additionalProperties: false,
                    },
                },
                profile: {type: "string", enum: ["fast", "balanced", "reasoning"]},
                maxTokens: {type: "integer", minimum: 1},
            },
            required: ["messages"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "sms:send",
        summary: "Send one SMS message through the provider proxy",
        inputSchema: {
            type: "object",
            properties: {to: {type: "string"}, text: {type: "string"}},
            required: ["to", "text"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "im:conversations",
        summary: "List chat conversations, pinned first then most recent",
        inputSchema: {type: "object", properties: {}, additionalProperties: false},
        metered: true,
    },
    {
        id: "im:me",
        summary: "Read the local user identity used as message sender and document author",
        inputSchema: {type: "object", properties: {}, additionalProperties: false},
        metered: true,
    },
    {
        id: "im:messages",
        summary: "Page one conversation's messages oldest-last, newest-last slice by sequence",
        inputSchema: {
            type: "object",
            properties: {
                conversationId: {type: "string"},
                beforeSeq: {type: "integer", description: "Exclusive upper sequence bound for older pages"},
                limit: {type: "integer", minimum: 1, maximum: 200},
            },
            required: ["conversationId"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "im:send",
        summary:
            "Append one message and update the conversation summary, last sequence and unread count",
        inputSchema: {
            type: "object",
            properties: {
                conversationId: {type: "string"},
                sender: {type: "string"},
                role: {type: "string", enum: ["user", "assistant", "system"]},
                text: {type: "string"},
                replyTo: {type: "string"},
            },
            required: ["conversationId", "sender", "text"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "im:read",
        summary: "Mark a conversation read by clearing its unread counter",
        inputSchema: {
            type: "object",
            properties: {conversationId: {type: "string"}, upToSeq: {type: "integer"}},
            required: ["conversationId"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "im:recall",
        summary: "Recall a message within the sender's 2-minute window and keep a placeholder",
        inputSchema: {
            type: "object",
            properties: {messageId: {type: "string"}, actor: {type: "string"}},
            required: ["messageId", "actor"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "im:react",
        summary: "Toggle one emoji reaction on a message",
        inputSchema: {
            type: "object",
            properties: {messageId: {type: "string"}, emoji: {type: "string"}, on: {type: "boolean", default: false}},
            required: ["messageId", "emoji"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "im:search",
        summary: "Search message text case-insensitively, newest first",
        inputSchema: {
            type: "object",
            properties: {query: {type: "string"}, conversationId: {type: "string"}},
            required: ["query"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "im:ensure",
        summary: "Reuse or create a conversation by title",
        inputSchema: {
            type: "object",
            properties: {
                title: {type: "string"},
                kind: {type: "string", enum: ["direct", "group", "assistant"]},
            },
            required: ["title"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "contact:list",
        summary: "List contacts, optionally restricted to one department",
        inputSchema: {
            type: "object",
            properties: {department: {type: "string"}},
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "contact:create",
        summary: "Create or reuse a contact by name",
        inputSchema: {
            type: "object",
            properties: {
                name: {type: "string"},
                title: {type: "string"},
                dept: {type: "string"},
                email: {type: "string"},
                phone: {type: "string"},
            },
            required: ["name"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "org:tree",
        summary: "Read the department tree with its members",
        inputSchema: {type: "object", properties: {}, additionalProperties: false},
        metered: true,
    },
    {
        id: "org:createDepartment",
        summary: "Create or reuse a department under a parent",
        inputSchema: {
            type: "object",
            properties: {name: {type: "string"}, parent: {type: "string"}},
            required: ["name"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "doc:list",
        summary: "List documents with title, group and revision",
        inputSchema: {type: "object", properties: {}, additionalProperties: false},
        metered: true,
    },
    {
        id: "doc:get",
        summary: "Read one document body and revision",
        inputSchema: {
            type: "object",
            properties: {docId: {type: "string"}},
            required: ["docId"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "doc:create",
        summary: "Create a document and record its first version",
        inputSchema: {
            type: "object",
            properties: {title: {type: "string"}, group: {type: "string"}, body: {type: "string"}},
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "doc:save",
        summary: "Save a document body, bump its revision and keep a version snapshot",
        inputSchema: {
            type: "object",
            properties: {docId: {type: "string"}, title: {type: "string"}, body: {type: "string"}},
            required: ["docId", "body"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "doc:versions",
        summary: "List a document's version history, newest first",
        inputSchema: {
            type: "object",
            properties: {docId: {type: "string"}},
            required: ["docId"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "doc:restore",
        summary: "Restore a document body from one version as a new revision",
        inputSchema: {
            type: "object",
            properties: {docId: {type: "string"}, versionId: {type: "string"}},
            required: ["docId", "versionId"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "calendar:list",
        summary: "List calendar events",
        inputSchema: {type: "object", properties: {}, additionalProperties: false},
        metered: true,
    },
    {
        id: "calendar:create",
        summary: "Create a calendar event",
        inputSchema: {
            type: "object",
            properties: {
                title: {type: "string"},
                day: {type: "integer", description: "Day index in the host calendar grid"},
                start: {type: "string"},
                end: {type: "string"},
                place: {type: "string"},
                attendees: {type: "integer", minimum: 0},
                tone: {type: "string"},
            },
            required: ["title", "day"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "calendar:remove",
        summary: "Delete one calendar event",
        inputSchema: {
            type: "object",
            properties: {eventId: {type: "string"}},
            required: ["eventId"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "task:list",
        summary: "List tasks, unfinished first then newest",
        inputSchema: {type: "object", properties: {}, additionalProperties: false},
        metered: true,
    },
    {
        id: "task:create",
        summary: "Create a task",
        inputSchema: {
            type: "object",
            properties: {title: {type: "string"}, due: {type: "string"}},
            required: ["title"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "task:complete",
        summary: "Mark a task done or reopen it",
        inputSchema: {
            type: "object",
            properties: {taskId: {type: "string"}, done: {type: "boolean", default: true}},
            required: ["taskId"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "meeting:list",
        summary: "List meetings",
        inputSchema: {type: "object", properties: {}, additionalProperties: false},
        metered: true,
    },
    {
        id: "meeting:create",
        summary: "Create a meeting",
        inputSchema: {
            type: "object",
            properties: {
                title: {type: "string"},
                when: {type: "string"},
                organizer: {type: "string"},
                attendees: {type: "integer", minimum: 0},
                agenda: {type: "string"},
            },
            required: ["title"],
            additionalProperties: false,
        },
        metered: true,
    },
    {
        id: "meeting:saveMinutes",
        summary: "Archive meeting minutes and mark the meeting past",
        inputSchema: {
            type: "object",
            properties: {meetingId: {type: "string"}, minutes: {type: "string"}},
            required: ["meetingId", "minutes"],
            additionalProperties: false,
        },
        metered: true,
    },
] as const;

export type BindParam = string | number | boolean | null;
export type Row = Record<string, BindParam>;

export interface ProvisionInput {
    name: string;
}

export interface ProvisionResult {
    name: string;
    port: number;
}

export interface MigrateInput {
    vos: string;
}

export interface MigrateResult {
    applied: true;
}

export interface QueryInput {
    vos: string;
    params?: Record<string, BindParam>;
}

export interface RouteInput {
    path: string;
    upstreamPort?: number;
}

export interface RouteResult {
    path: string;
    port: number;
}

export interface SmsSendInput {
    to: string;
    text: string;
}

export interface SmsReceipt {
    provider: string;
    messageId: string;
}

export interface LlmMessage {
    role: "system" | "user" | "assistant";
    content: string;
}

/**
 * `mj.llm.complete` input: L0/L1 use `profile` (defaults to balanced); L2/L3 use
 * `model` to pin a model family/version (a closed enum driven by the runtime
 * capability catalog, requiring `llm:pin` authorization). The two are mutually
 * exclusive and no vendor vocabulary ever appears in any shape.
 */
export interface LlmCompleteInput {
    messages: LlmMessage[];
    profile?: LlmProfile;
    model?: string;
    maxTokens?: number;
}

export interface LlmCompleteResult {
    text: string;
    usage: { input: number; output: number };
}

/**
 * `mj.agent.turn` input: one agent turn in the Jarvis protocol. The upstream
 * encoding (vendor paths, model ids, key handling) is a server-side concern and
 * never appears on this surface.
 */
export interface AgentTurnInput {
    messages: LlmMessage[];
    profile?: LlmProfile;
    maxTokens?: number;
}

export interface AgentTurnResult {
    /** Runtime-issued turn identifier for log correlation only, not a conversation key. */
    turnId: string;
    message: { role: "assistant"; content: string };
    usage: { input: number; output: number };
}

// ---------------------------------------------------------------- IM

export type ConversationKind = "direct" | "group" | "assistant";

export interface Conversation {
    id: string;
    title: string;
    kind: ConversationKind;
    pinned: boolean;
    muted: boolean;
    lastText: string;
    lastAt: number;
    lastSeq: number;
    unread: number;
}

export interface LocalUser {
    id: string;
    name: string;
    initials: string;
    tone: string;
}

export interface Message {
    id: string;
    conversationId: string;
    seq: number;
    sender: string;
    role: "user" | "assistant" | "system";
    text: string;
    at: number;
    recalled: boolean;
    replyTo: string;
    reactions: string;
}

export interface ImMessagesInput {
    conversationId: string;
    beforeSeq?: number;
    limit?: number;
}

export interface ImSendInput {
    conversationId: string;
    sender: string;
    role?: Message["role"];
    text: string;
    replyTo?: string;
}

export interface ImReadInput {
    conversationId: string;
    upToSeq?: number;
}

export interface ImRecallInput {
    messageId: string;
    actor: string;
}

export interface ImReactInput {
    messageId: string;
    emoji: string;
    on?: boolean;
}

export interface ImSearchInput {
    query: string;
    conversationId?: string;
}

export interface ImEnsureInput {
    title: string;
    kind?: ConversationKind;
}

// ---------------------------------------------------------------- Contacts and org

export interface Contact {
    id: string;
    name: string;
    title: string;
    dept: string;
    email: string;
    phone: string;
    initials: string;
    tone: string;
}

export interface ContactListInput {
    department?: string;
}

export interface ContactCreateInput {
    name: string;
    title?: string;
    dept?: string;
    email?: string;
    phone?: string;
}

export interface DepartmentNode {
    id: string;
    name: string;
    parent: string;
    sort: number;
    members: number;
}

export interface OrgTree {
    departments: DepartmentNode[];
    total: number;
    unassigned: number;
}

export interface OrgCreateDepartmentInput {
    name: string;
    parent?: string;
}

export interface OrgCreateDepartmentResult {
    id: string;
    name: string;
    parent?: string;
    sort?: number;
}

// ---------------------------------------------------------------- Documents

export interface DocSummary {
    id: string;
    title: string;
    group: string;
    revision: number;
    updatedAt: number;
}

export interface Doc extends DocSummary {
    body: string;
}

export interface DocCreateInput {
    title?: string;
    group?: string;
    body?: string;
}

export interface DocSaveInput {
    docId: string;
    title?: string;
    body: string;
}

export interface DocVersion {
    id: string;
    label: string;
    author: string;
    at: number;
    bytes: number;
}

// ---------------------------------------------------------------- Calendar, tasks and meetings

export interface CalendarEvent {
    id: string;
    title: string;
    day: number;
    start: string;
    end: string;
    where: string;
    attendees: number;
    tone: string;
}

export interface CalendarCreateInput {
    title: string;
    day: number;
    start?: string;
    end?: string;
    place?: string;
    attendees?: number;
    tone?: string;
}

export interface Task {
    id: string;
    title: string;
    due: string;
    done: boolean;
    createdAt: number;
}

export interface TaskCreateInput {
    title: string;
    due?: string;
}

export interface TaskCompleteInput {
    taskId: string;
    done?: boolean;
}

export interface Meeting {
    id: string;
    title: string;
    when: string;
    organizer: string;
    attendees: number;
    agenda: string;
    minutes: string;
    status: "scheduled" | "past";
}

export interface MeetingCreateInput {
    title: string;
    when?: string;
    organizer?: string;
    attendees?: number;
    agenda?: string;
}

export interface MeetingMinutesInput {
    meetingId: string;
    minutes: string;
}

/** The full `mj.*` surface visible inside the sandbox. */
export interface MjApi {
    agent: {
        turn(input: AgentTurnInput): Promise<AgentTurnResult>;
    };
    backend: {
        provision(input: ProvisionInput): Promise<ProvisionResult>;
    };
    db: {
        migrate(input: MigrateInput): Promise<MigrateResult>;
        query(input: QueryInput): Promise<Row[]>;
    };
    server: {
        route(input: RouteInput): Promise<RouteResult>;
    };
    llm: {
        complete(input: LlmCompleteInput): Promise<LlmCompleteResult>;
    };
    sms: {
        send(input: SmsSendInput): Promise<SmsReceipt>;
    };
    im: {
        conversations(): Promise<Conversation[]>;
        me(): Promise<LocalUser>;
        messages(input: ImMessagesInput): Promise<Message[]>;
        send(input: ImSendInput): Promise<Message>;
        read(input: ImReadInput): Promise<{ conversationId: string; unread: number }>;
        recall(input: ImRecallInput): Promise<{ id: string; recalled: true }>;
        react(input: ImReactInput): Promise<{ id: string; reactions: string }>;
        search(input: ImSearchInput): Promise<Message[]>;
        ensure(input: ImEnsureInput): Promise<Conversation>;
    };
    contact: {
        list(input?: ContactListInput): Promise<Contact[]>;
        create(input: ContactCreateInput): Promise<Contact>;
    };
    org: {
        tree(): Promise<OrgTree>;
        createDepartment(input: OrgCreateDepartmentInput): Promise<OrgCreateDepartmentResult>;
    };
    doc: {
        list(): Promise<DocSummary[]>;
        get(input: { docId: string }): Promise<Doc>;
        create(input?: DocCreateInput): Promise<Doc>;
        save(input: DocSaveInput): Promise<Doc>;
        versions(input: { docId: string }): Promise<DocVersion[]>;
        restore(input: { docId: string; versionId: string }): Promise<Doc>;
    };
    calendar: {
        list(): Promise<CalendarEvent[]>;
        create(input: CalendarCreateInput): Promise<CalendarEvent>;
        remove(input: { eventId: string }): Promise<{ id: string; deleted: true }>;
    };
    task: {
        list(): Promise<Task[]>;
        create(input: TaskCreateInput): Promise<Task>;
        complete(input: TaskCompleteInput): Promise<{ id: string; done: boolean }>;
    };
    meeting: {
        list(): Promise<Meeting[]>;
        create(input: MeetingCreateInput): Promise<Meeting>;
        saveMinutes(input: MeetingMinutesInput): Promise<{ id: string; minutes: string; status: "past" }>;
    };
}

/** A metering event for one controlled operation (schema only; pricing lives in the host). */
export interface MeterEvent {
    appId: string;
    capability: CapabilityId;
    quantity: number;
    disclosureLevel: DisclosureLevel;
    unit:
        | "cpu-seconds"
        | "memory-peak-bytes"
        | "disk-bytes"
        | "requests"
        | "db-queries"
        | "sms-messages"
        | "cdn-bytes"
        | "llm-tokens"
        | "delivery";
    timestampMs: number;
}
