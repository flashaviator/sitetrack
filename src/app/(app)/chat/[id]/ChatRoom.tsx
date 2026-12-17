"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { sendMessage, markRead } from "../actions";

export type Msg = { id: string; sender_id: string; body: string; created_at: string };

export function ChatRoom({ conversationId, me, initial, names }: { conversationId: string; me: string; initial: Msg[]; names: Record<string, string> }) {
  const [messages, setMessages] = useState<Msg[]>(initial);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);

  // Live updates over Supabase Realtime (row level security still applies).
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`conv-${conversationId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` }, (payload) => {
        const m = payload.new as Msg;
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        if (m.sender_id !== me) markRead(conversationId);
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, me]);

  useEffect(() => endRef.current?.scrollIntoView({ block: "end" }), [messages.length]);

  const send = () => {
    const body = text.trim();
    if (!body) return;
    setText("");
    setError(null);
    start(async () => {
      const res = await sendMessage(conversationId, body);
      if (res.error) {
        setError(res.error);
        setText(body);
      }
    });
  };

  let lastDay = "";
  return (
    <div className="card flex h-[70vh] min-h-[420px] flex-col">
      <div className="flex-1 space-y-3 overflow-y-auto p-5">
        {!messages.length && <p className="py-10 text-center text-sm text-stone-500">No messages yet. Say hello to the team.</p>}
        {messages.map((m) => {
          const d = new Date(m.created_at);
          const day = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Dubai" });
          const showDay = day !== lastDay;
          lastDay = day;
          const mine = m.sender_id === me;
          return (
            <div key={m.id}>
              {showDay && <div className="my-4 text-center text-xs uppercase tracking-wider text-stone-500">{day}</div>}
              <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[80%] rounded-md px-4 py-2.5 ${mine ? "bg-accent text-on-accent" : "bg-sand-100 text-ink"}`}>
                  {!mine && <div className="mb-0.5 text-xs font-semibold text-bronze">{names[m.sender_id] ?? "Former member"}</div>}
                  <div className="whitespace-pre-wrap break-words text-sm">{m.body}</div>
                  <div className={`mt-1 text-[11px] ${mine ? "text-on-accent/60" : "text-stone-500"}`}>{d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" })}</div>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      <form
        className="flex items-end gap-2 border-t border-sand-300 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          rows={1}
          className="input max-h-40 resize-none"
          placeholder="Write a message. Enter to send, Shift+Enter for a new line."
        />
        <button className="btn-primary shrink-0" disabled={pending || !text.trim()}>Send</button>
      </form>
      {error && <p className="px-4 pb-3 text-sm text-alert">{error}</p>}
    </div>
  );
}
