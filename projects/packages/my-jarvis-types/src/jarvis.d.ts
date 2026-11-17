/**
 * Authoring-surface types for the `jarvis:*` host modules.
 * The sandbox injects these at runtime; this package only declares the types —
 * no extra runtime package is required. The registry derives from the capability
 * catalog: any specifier absent from the catalog raises ERR_UNKNOWN_HOST_MODULE.
 */

declare module "jarvis:backend" {
    export function provision(
        input: import("./index.js").ProvisionInput,
    ): Promise<import("./index.js").ProvisionResult>;

    const _default: { provision: typeof provision };
    export default _default;
}

declare module "jarvis:db" {
    export function migrate(
        input: import("./index.js").MigrateInput,
    ): Promise<import("./index.js").MigrateResult>;

    export function query(
        input: import("./index.js").QueryInput,
    ): Promise<import("./index.js").Row[]>;

    const _default: { migrate: typeof migrate; query: typeof query };
    export default _default;
}

declare module "jarvis:agent" {
    export function turn(
        input: import("./index.js").AgentTurnInput,
    ): Promise<import("./index.js").AgentTurnResult>;

    const _default: { turn: typeof turn };
    export default _default;
}

declare module "jarvis:llm" {
    export function complete(
        input: import("./index.js").LlmCompleteInput,
    ): Promise<import("./index.js").LlmCompleteResult>;

    const _default: { complete: typeof complete };
    export default _default;
}

declare module "jarvis:server" {
    export function route(
        input: import("./index.js").RouteInput,
    ): Promise<import("./index.js").RouteResult>;

    const _default: { route: typeof route };
    export default _default;
}

declare module "jarvis:sms" {
    export function send(
        input: import("./index.js").SmsSendInput,
    ): Promise<import("./index.js").SmsReceipt>;

    const _default: { send: typeof send };
    export default _default;
}

declare module "jarvis:im" {
    export function conversations(): Promise<import("./index.js").Conversation[]>;

    export function me(): Promise<import("./index.js").LocalUser>;

    export function messages(
        input: import("./index.js").ImMessagesInput,
    ): Promise<import("./index.js").Message[]>;

    export function send(
        input: import("./index.js").ImSendInput,
    ): Promise<import("./index.js").Message>;

    export function read(
        input: import("./index.js").ImReadInput,
    ): Promise<{conversationId: string; unread: number}>;

    export function recall(
        input: import("./index.js").ImRecallInput,
    ): Promise<{id: string; recalled: true}>;

    export function react(
        input: import("./index.js").ImReactInput,
    ): Promise<{id: string; reactions: string}>;

    export function search(
        input: import("./index.js").ImSearchInput,
    ): Promise<import("./index.js").Message[]>;

    export function ensure(
        input: import("./index.js").ImEnsureInput,
    ): Promise<import("./index.js").Conversation>;

    const _default: {
        conversations: typeof conversations;
        me: typeof me;
        messages: typeof messages;
        send: typeof send;
        read: typeof read;
        recall: typeof recall;
        react: typeof react;
        search: typeof search;
        ensure: typeof ensure;
    };
    export default _default;
}

declare module "jarvis:contact" {
    export function list(
        input?: import("./index.js").ContactListInput,
    ): Promise<import("./index.js").Contact[]>;

    export function create(
        input: import("./index.js").ContactCreateInput,
    ): Promise<import("./index.js").Contact>;

    const _default: { list: typeof list; create: typeof create };
    export default _default;
}

declare module "jarvis:org" {
    export function tree(): Promise<import("./index.js").OrgTree>;

    export function createDepartment(
        input: import("./index.js").OrgCreateDepartmentInput,
    ): Promise<import("./index.js").OrgCreateDepartmentResult>;

    const _default: { tree: typeof tree; createDepartment: typeof createDepartment };
    export default _default;
}

declare module "jarvis:doc" {
    export function list(): Promise<import("./index.js").DocSummary[]>;

    export function get(input: {docId: string}): Promise<import("./index.js").Doc>;

    export function create(input?: import("./index.js").DocCreateInput): Promise<import("./index.js").Doc>;

    export function save(input: import("./index.js").DocSaveInput): Promise<import("./index.js").Doc>;

    export function versions(input: {docId: string}): Promise<import("./index.js").DocVersion[]>;

    export function restore(input: {
        docId: string;
        versionId: string;
    }): Promise<import("./index.js").Doc>;

    const _default: {
        list: typeof list;
        get: typeof get;
        create: typeof create;
        save: typeof save;
        versions: typeof versions;
        restore: typeof restore;
    };
    export default _default;
}

declare module "jarvis:calendar" {
    export function list(): Promise<import("./index.js").CalendarEvent[]>;

    export function create(
        input: import("./index.js").CalendarCreateInput,
    ): Promise<import("./index.js").CalendarEvent>;

    export function remove(input: {eventId: string}): Promise<{id: string; deleted: true}>;

    const _default: { list: typeof list; create: typeof create; remove: typeof remove };
    export default _default;
}

declare module "jarvis:task" {
    export function list(): Promise<import("./index.js").Task[]>;

    export function create(input: import("./index.js").TaskCreateInput): Promise<import("./index.js").Task>;

    export function complete(
        input: import("./index.js").TaskCompleteInput,
    ): Promise<{id: string; done: boolean}>;

    const _default: { list: typeof list; create: typeof create; complete: typeof complete };
    export default _default;
}

declare module "jarvis:meeting" {
    export function list(): Promise<import("./index.js").Meeting[]>;

    export function create(
        input: import("./index.js").MeetingCreateInput,
    ): Promise<import("./index.js").Meeting>;

    export function saveMinutes(
        input: import("./index.js").MeetingMinutesInput,
    ): Promise<{id: string; minutes: string; status: "past"}>;

    const _default: { list: typeof list; create: typeof create; saveMinutes: typeof saveMinutes };
    export default _default;
}

declare module "jarvis" {
    /** A frozen merge of every `jarvis:*` domain namespace; not an independent capability source. */
    export const mj: import("./index.js").MjApi;
    const _default: import("./index.js").MjApi;
    export default _default;
}

declare module "jarvis:global" {
    /** Side-effect import: installs the frozen `mj` on globalThis. Never injected by default. */
    export {};
}
