"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { UiMessage } from "@/lib/chat";

const MAX_LENGTH = 4000; // matches the backend's limit per message

type Props = {
  messages: UiMessage[];
  /** True while waiting for the assistant's answer. */
  pending: boolean;
  /** Message to show when the last send failed, or null. */
  error: string | null;
  /** Locks the input, e.g. while the page is still loading. */
  disabled?: boolean;
  onSend: (text: string) => void;
  onRetry: () => void;
};

/** The conversation with the assistant: message list, status, and the message box. */
export default function NdaChat({ messages, pending, error, disabled = false, onSend, onRetry }: Props) {
  const [text, setText] = useState("");
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const locked = disabled || pending;

  // Keep the newest message in view.
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages.length, pending, error]);

  // Put the cursor back in the box once the assistant has answered.
  useEffect(() => {
    if (!pending && !disabled) inputRef.current?.focus({ preventScroll: true });
  }, [pending, disabled]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = text.trim();
    if (!message || locked) return;
    onSend(message);
    setText("");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends; Shift+Enter adds a new line. Ignore Enter while an input method is composing text.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label="Conversation"
        className="max-h-96 min-h-48 flex-1 space-y-3 overflow-y-auto pr-1 lg:max-h-none"
      >
        {messages.map((message) => (
          <div key={message.id} className={message.role === "user" ? "flex justify-end" : "flex justify-start"}>
            {/* Plain text only: never render the assistant's or user's words as HTML or Markdown. */}
            <p
              className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2 text-sm ${
                message.role === "user"
                  ? "rounded-br-sm bg-primary text-white"
                  : "rounded-bl-sm bg-slate-100 text-slate-800"
              }`}
            >
              <span className="sr-only">{message.role === "user" ? "You: " : "Assistant: "}</span>
              {message.content}
            </p>
          </div>
        ))}
        {pending && (
          <p role="status" className="text-sm text-muted">
            Assistant is thinking…
          </p>
        )}
      </div>

      {error && (
        <div role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <p>{error}</p>
          <button
            type="button"
            onClick={onRetry}
            disabled={locked}
            className="mt-2 font-semibold underline hover:no-underline disabled:opacity-60"
          >
            Try again
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-4 border-t border-slate-200 pt-4">
        <label htmlFor="chat-input" className="block text-sm font-medium text-slate-700">
          Your message
        </label>
        <textarea
          id="chat-input"
          ref={inputRef}
          rows={3}
          maxLength={MAX_LENGTH}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={locked}
          placeholder="e.g. Acme and Globex want to share product plans…"
          aria-describedby="chat-input-hint"
          className="mt-1 block w-full resize-none rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:cursor-wait disabled:bg-slate-50"
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <span id="chat-input-hint" className="text-xs text-muted">
            Enter to send, Shift+Enter for a new line
          </span>
          <button
            type="submit"
            disabled={locked || !text.trim()}
            className="rounded-md bg-secondary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  );
}
