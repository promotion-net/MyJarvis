/**
 * Zod schema entry (optional `zod` dependency): the runtime-validation twin of
 * the `CAPABILITIES` JSON Schemas, for host-side input checking.
 */
import {z} from "zod";

const bindParam = z.union([z.string(), z.number(), z.boolean(), z.null()]);

export const provisionInputSchema = z
    .object({name: z.string()})
    .strict();

export const migrateInputSchema = z
    .object({vos: z.string()})
    .strict();

export const queryInputSchema = z
    .object({vos: z.string(), params: z.record(bindParam).optional()})
    .strict();

export const routeInputSchema = z
    .object({
        path: z.string(),
        upstreamPort: z.number().int().min(1).max(65535).optional(),
    })
    .strict();

export const smsSendInputSchema = z
    .object({to: z.string(), text: z.string()})
    .strict();

export const llmCompleteInputSchema = z
    .object({
        messages: z.array(
            z
                .object({
                    role: z.enum(["system", "user", "assistant"]),
                    content: z.string(),
                })
                .strict(),
        ),
        profile: z.enum(["fast", "balanced", "reasoning"]).optional(),
        model: z.string().optional(),
        maxTokens: z.number().int().min(1).optional(),
    })
    .strict();

export const agentTurnInputSchema = z
    .object({
        messages: z
            .array(
                z
                    .object({
                        role: z.enum(["system", "user", "assistant"]),
                        content: z.string(),
                    })
                    .strict(),
            )
            .min(1),
        profile: z.enum(["fast", "balanced", "reasoning"]).optional(),
        maxTokens: z.number().int().min(1).optional(),
    })
    .strict();

export const capabilityIdSchema = z.enum([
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
]);

const conversationKind = z.enum(["direct", "group", "assistant"]);

export const imMessagesInputSchema = z
    .object({
        conversationId: z.string(),
        beforeSeq: z.number().int().optional(),
        limit: z.number().int().min(1).max(200).optional(),
    })
    .strict();

export const imSendInputSchema = z
    .object({
        conversationId: z.string(),
        sender: z.string(),
        role: z.enum(["user", "assistant", "system"]).optional(),
        text: z.string(),
        replyTo: z.string().optional(),
    })
    .strict();

export const imReadInputSchema = z
    .object({conversationId: z.string(), upToSeq: z.number().int().optional()})
    .strict();

export const imRecallInputSchema = z
    .object({messageId: z.string(), actor: z.string()})
    .strict();

export const imReactInputSchema = z
    .object({messageId: z.string(), emoji: z.string(), on: z.boolean().optional()})
    .strict();

export const imSearchInputSchema = z
    .object({query: z.string(), conversationId: z.string().optional()})
    .strict();

export const imEnsureInputSchema = z
    .object({title: z.string(), kind: conversationKind.optional()})
    .strict();

export const contactListInputSchema = z
    .object({department: z.string().optional()})
    .strict();

export const contactCreateInputSchema = z
    .object({
        name: z.string(),
        title: z.string().optional(),
        dept: z.string().optional(),
        email: z.string().optional(),
        phone: z.string().optional(),
    })
    .strict();

export const orgCreateDepartmentInputSchema = z
    .object({name: z.string(), parent: z.string().optional()})
    .strict();

export const docGetInputSchema = z.object({docId: z.string()}).strict();

export const docCreateInputSchema = z
    .object({title: z.string().optional(), group: z.string().optional(), body: z.string().optional()})
    .strict();

export const docSaveInputSchema = z
    .object({docId: z.string(), title: z.string().optional(), body: z.string()})
    .strict();

export const docRestoreInputSchema = z
    .object({docId: z.string(), versionId: z.string()})
    .strict();

export const calendarCreateInputSchema = z
    .object({
        title: z.string(),
        day: z.number().int(),
        start: z.string().optional(),
        end: z.string().optional(),
        place: z.string().optional(),
        attendees: z.number().int().min(0).optional(),
        tone: z.string().optional(),
    })
    .strict();

export const calendarRemoveInputSchema = z.object({eventId: z.string()}).strict();

export const taskCreateInputSchema = z
    .object({title: z.string(), due: z.string().optional()})
    .strict();

export const taskCompleteInputSchema = z
    .object({taskId: z.string(), done: z.boolean().optional()})
    .strict();

export const meetingCreateInputSchema = z
    .object({
        title: z.string(),
        when: z.string().optional(),
        organizer: z.string().optional(),
        attendees: z.number().int().min(0).optional(),
        agenda: z.string().optional(),
    })
    .strict();

export const meetingMinutesInputSchema = z
    .object({meetingId: z.string(), minutes: z.string()})
    .strict();
