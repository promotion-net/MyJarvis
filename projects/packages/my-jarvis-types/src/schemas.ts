/**
 * VOS schema entry (`@voml/vos`): the runtime-validation twin of the
 * `CAPABILITIES` JSON Schemas, for host-side input checking.
 *
 * VOS is the project's schema language (no SQL, no JSON-typed escape hatch).
 * Where the VOS type algebra has no equivalent for a JSON Schema construct, the
 * gap is documented on the field: enum membership and open binding maps are
 * enforced by the capability JSON Schema at the host boundary, not here.
 */
import {v} from "@voml/vos";

/**
 * One chat message element. VOS has no anonymous nested structure, so the
 * element is declared as a named class and array fields reference it; phase-1
 * VOS validation accepts `&T` references without walking the target, so the
 * element shape is enforced by the capability JSON Schema at the host boundary.
 */
export const llmMessageSchema = v.class("LlmMessage", {
    role: v.utf8(),
    content: v.utf8(),
});

export const provisionInputSchema = v.object({name: v.utf8()});

export const migrateInputSchema = v.object({vos: v.utf8()});

/**
 * `params` is an open `$name` binding map (`string | number | boolean | null`
 * values); VOS has no anonymous map type, so its shape is validated by the
 * capability JSON Schema at the host boundary.
 */
export const queryInputSchema = v.object({vos: v.utf8()});

export const routeInputSchema = v.object({
    path: v.utf8(),
    upstreamPort: v.optional(v.u16()),
});

export const smsSendInputSchema = v.object({to: v.utf8(), text: v.utf8()});

/** `profile` membership (`fast`/`balanced`/`reasoning`) is a JSON Schema enum at the host boundary. */
export const llmCompleteInputSchema = v.object({
    messages: v.list(v.ref(llmMessageSchema)),
    profile: v.optional(v.utf8()),
    model: v.optional(v.utf8()),
    maxTokens: v.optional(v.i32()),
});

export const agentTurnInputSchema = v.object({
    messages: v.list(v.ref(llmMessageSchema)),
    profile: v.optional(v.utf8()),
    maxTokens: v.optional(v.i32()),
});

export const CAPABILITY_IDS = [
    "backend:provision",
    "db:migrate",
    "db:query",
    "server:route",
    "llm:complete",
    "agent:turn",
    "sms:send",
    "im:conversations",
    "im:me",
    "im:messages",
    "im:send",
    "im:read",
    "im:recall",
    "im:react",
    "im:search",
    "im:ensure",
    "contact:list",
    "contact:create",
    "org:tree",
    "org:createDepartment",
    "doc:list",
    "doc:get",
    "doc:create",
    "doc:save",
    "doc:versions",
    "doc:restore",
    "calendar:list",
    "calendar:create",
    "calendar:remove",
    "task:list",
    "task:create",
    "task:complete",
    "meeting:list",
    "meeting:create",
    "meeting:saveMinutes",
] as const;

/** Membership check for the `/v0` capability id set (ids are `ns:method` strings, not a VOS type). */
export function isCapabilityId(value: string): value is (typeof CAPABILITY_IDS)[number] {
    return (CAPABILITY_IDS as readonly string[]).includes(value);
}

export const imMessagesInputSchema = v.object({
    conversationId: v.utf8(),
    beforeSeq: v.optional(v.i32()),
    limit: v.optional(v.i32()),
});

export const imSendInputSchema = v.object({
    conversationId: v.utf8(),
    sender: v.utf8(),
    role: v.optional(v.utf8()),
    text: v.utf8(),
    replyTo: v.optional(v.utf8()),
});

export const imReadInputSchema = v.object({
    conversationId: v.utf8(),
    upToSeq: v.optional(v.i32()),
});

export const imRecallInputSchema = v.object({messageId: v.utf8(), actor: v.utf8()});

export const imReactInputSchema = v.object({
    messageId: v.utf8(),
    emoji: v.utf8(),
    on: v.optional(v.bool()),
});

export const imSearchInputSchema = v.object({
    query: v.utf8(),
    conversationId: v.optional(v.utf8()),
});

/** `kind` membership (`direct`/`group`/`assistant`) is a JSON Schema enum at the host boundary. */
export const imEnsureInputSchema = v.object({
    title: v.utf8(),
    kind: v.optional(v.utf8()),
});

export const contactListInputSchema = v.object({department: v.optional(v.utf8())});

export const contactCreateInputSchema = v.object({
    name: v.utf8(),
    title: v.optional(v.utf8()),
    dept: v.optional(v.utf8()),
    email: v.optional(v.utf8()),
    phone: v.optional(v.utf8()),
});

export const orgCreateDepartmentInputSchema = v.object({
    name: v.utf8(),
    parent: v.optional(v.utf8()),
});

export const docGetInputSchema = v.object({docId: v.utf8()});

export const docCreateInputSchema = v.object({
    title: v.optional(v.utf8()),
    group: v.optional(v.utf8()),
    body: v.optional(v.utf8()),
});

export const docSaveInputSchema = v.object({
    docId: v.utf8(),
    title: v.optional(v.utf8()),
    body: v.utf8(),
});

export const docRestoreInputSchema = v.object({docId: v.utf8(), versionId: v.utf8()});

export const calendarCreateInputSchema = v.object({
    title: v.utf8(),
    day: v.i32(),
    start: v.optional(v.utf8()),
    end: v.optional(v.utf8()),
    place: v.optional(v.utf8()),
    attendees: v.optional(v.i32()),
    tone: v.optional(v.utf8()),
});

export const calendarRemoveInputSchema = v.object({eventId: v.utf8()});

export const taskCreateInputSchema = v.object({
    title: v.utf8(),
    due: v.optional(v.utf8()),
});

export const taskCompleteInputSchema = v.object({
    taskId: v.utf8(),
    done: v.optional(v.bool()),
});

export const meetingCreateInputSchema = v.object({
    title: v.utf8(),
    when: v.optional(v.utf8()),
    organizer: v.optional(v.utf8()),
    attendees: v.optional(v.i32()),
    agenda: v.optional(v.utf8()),
});

export const meetingMinutesInputSchema = v.object({meetingId: v.utf8(), minutes: v.utf8()});