import { useState } from "react";
import { GripVertical, SendIcon } from "lucide-react";
import { useYArray } from "~/context/YContext";
import { usePresence } from "~/context/PresenceContext";
import { useDraggable } from "~/hooks/useDraggable";
import type { ChatMessage } from "~/engine/schema";

export function ChatPanel() {
  const chat = useYArray<ChatMessage>("chat", "deep");
  const { identity } = usePresence();
  const [text, setText] = useState("");
  const { transform, listeners } = useDraggable("chat");

  const style = { transform: `translate(${transform.x}px, ${transform.y}px)` };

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
    setText("");
  };

  const messages = chat.toArray();

  return (
    <div className="absolute top-16 right-2 w-64 bg-zinc-800 rounded-md p-3 space-y-2" style={style}>
      <div className="flex justify-between">
        <h4>Chat</h4>
        <GripVertical className="cursor-grab text-zinc-400" {...listeners} />
      </div>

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
