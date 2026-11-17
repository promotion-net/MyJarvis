// Runtime data adapters: map `jarvis:*` capability responses onto the shell view
// models. Nothing here invents content — every list comes from the app's own
// YYDB file through `mj.*` dispatch, and failures surface as thrown errors so
// panes can render an honest error state instead of fake rows.

import { mj } from "@my-jarvis/sdk";
import type { Contact, Conversation, Message } from "@my-jarvis/types";

import type {
    CalendarEvent,
    ChatMessage,
    ContactItem,
    ConversationDef,
    DocItem,
    MeetingItem,
} from "./shell.js";

const TONES = ["blue", "violet", "green", "amber", "slate"] as const;

function toneFor(seed: string): string {
    let sum = 0;
    for (const ch of seed) sum += ch.codePointAt(0) ?? 0;
    return TONES[sum % TONES.length] || "blue";
}

function initialsFor(name: string): string {
    const trimmed = name.trim();
    const first = Array.from(trimmed)[0];
    return first ? first.toUpperCase() : "?";
}

function clock(at: number): string {
    if (!at) return "";
    const date = new Date(at);
    return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function dayLabel(at: number): string {
    if (!at) return "Earlier";
    const now = new Date();
    const date = new Date(at);
    const sameDay =
        now.getFullYear() === date.getFullYear() &&
        now.getMonth() === date.getMonth() &&
        now.getDate() === date.getDate();
    return sameDay ? "Today" : "Earlier";
}

export function toConversationDef(row: Conversation): ConversationDef {
    return {
        id: row.id,
        title: row.title,
        kind: row.kind,
        preview: row.lastText,
        time: clock(row.lastAt),
        group: row.pinned ? "Pinned" : dayLabel(row.lastAt),
        unread: row.unread,
        pinned: row.pinned,
        initials: initialsFor(row.title),
        tone: toneFor(row.id),
    };
}

export function toChatMessage(row: Message): ChatMessage {
    const role = row.role === "assistant" ? "agent" : row.role;
    const text = row.recalled ? "Message recalled" : row.text;
    return { id: row.id, role, text, time: clock(row.at) };
}

export function toContactItem(row: Contact): ContactItem {
    return {
        id: row.id,
        name: row.name,
        title: row.title,
        dept: row.dept,
        email: row.email,
        phone: row.phone,
        initials: row.initials || initialsFor(row.name),
        tone: row.tone || toneFor(row.id),
    };
}

export function toDocItem(row: {
    id: string;
    title: string;
    group: string;
    body: string;
    revision: number;
    updatedAt: number;
}, versions: DocItem["versions"] = []): DocItem {
    return {
        id: row.id,
        title: row.title,
        group: row.group || "Recent",
        updated: clock(row.updatedAt),
        body: row.body,
        versions,
    };
}

export function toCalendarEvent(row: {
    id: string;
    title: string;
    day: number;
    start: string;
    end: string;
    where: string;
    attendees: number;
    tone: string;
}): CalendarEvent {
    return {
        id: row.id,
        day: row.day,
        start: row.start,
        end: row.end,
        title: row.title,
        where: row.where,
        attendees: row.attendees,
        tone: row.tone || toneFor(row.id),
    };
}

export function toMeetingItem(row: {
    id: string;
    title: string;
    when: string;
    organizer: string;
    attendees: number;
    agenda: string;
    minutes: string;
    status: "scheduled" | "past";
}): MeetingItem {
    return {
        id: row.id,
        title: row.title,
        when: row.when,
        organizer: row.organizer,
        attendees: row.attendees,
        agenda: row.agenda
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean),
        minutes: row.minutes,
        status: row.status,
    };
}

// ---------------------------------------------------------------- loaders

export async function loadConversations(): Promise<ConversationDef[]> {
    const rows = await mj.im.conversations();
    return rows.map(toConversationDef);
}

export async function loadMessages(conversationId: string): Promise<ChatMessage[]> {
    const rows = await mj.im.messages({ conversationId, limit: 100 });
    return rows.map(toChatMessage);
}

export async function loadContacts(): Promise<ContactItem[]> {
    const rows = await mj.contact.list({});
    return rows.map(toContactItem);
}

export async function loadDocs(): Promise<DocItem[]> {
    const rows = await mj.doc.list();
    const items: DocItem[] = [];
    for (const row of rows) {
        const detail = await mj.doc.get({ docId: row.id });
        const versions = await mj.doc.versions({ docId: row.id });
        items.push(
            toDocItem(detail, versions.map((v) => ({ id: v.id, label: v.label, time: clock(v.at), author: v.author }))),
        );
    }
    return items;
}

export async function loadCalendar(): Promise<CalendarEvent[]> {
    const rows = await mj.calendar.list();
    return rows.map(toCalendarEvent);
}

export async function loadMeetings(): Promise<MeetingItem[]> {
    const rows = await mj.meeting.list();
    return rows.map(toMeetingItem);
}
