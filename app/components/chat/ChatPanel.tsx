import { useState } from "react";
import { SendIcon } from "lucide-react";
import { useYArray } from "~/context/YContext";
import { usePresence } from "~/context/PresenceContext";
import type { ChatMessage } from "~/engine/schema";

export function ChatPanel() {
  const chat = useYArray<ChatMessage>("chat", "deep");
  const { identity } = usePresence();
  const [text, setText] = useState("");

  const send = () => {
    const trimmed = text.trim();
    const doc = chat.doc;
    if (!trimmed || !doc) return;
    chat.push([
      {
        clientId: doc.clientID,
        name: identity.name,
        color: identity.color,
        text: trimmed,
        ts: Date.now(),
      },
    ]);
    // Cap synced chat so long-lived pieces don't bloat the doc.
    if (chat.length > 500) chat.delete(0, chat.length - 500);
    setText("");
  };

  const messages = chat.toArray();

  return (
    <div className="space-y-2 p-3">
      <div className="max-h-48 overflow-y-auto space-y-1 text-sm">
        {messages.map((message, index) => (
          <div key={index}>
            <span className="font-semibold" style={{ color: message.color }}>
              {message.name}:
            </span>{" "}
            <span className="text-zinc-200">{message.text}</span>
          </div>
        ))}
      </div>

      <form
        className="flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          className="bg-zinc-900 rounded px-2 py-1 text-sm w-full outline-none"
          placeholder="Say something…"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="text-zinc-400 hover:text-white" title="Send" aria-label="Send message">
          <SendIcon size={16} />
        </button>
      </form>
    </div>
  );
}
