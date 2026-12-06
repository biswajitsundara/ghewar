import { useCallback, useEffect, useRef, useState } from "react";

export type ChatRole = "user" | "assistant" | "system";

export type ChatMessageStatus = "streaming" | "done" | "stopped" | "error";

/** A suggested reply or shortcut shown as a chip. */
export interface ChatChip {
  label: string;
  /** Text sent for "message" chips, URL for "link" chips, payload for "action" chips. Defaults to label. */
  value?: string;
  /** "message" (default) sends value as a user message, "link" opens a URL, "action" sends a structured action. */
  type?: "message" | "link" | "action";
  /** Identifier sent with "action" chips. */
  id?: string;
}

export interface ChatTextPart {
  type: "text";
  text: string;
}

export interface ChatChipsPart {
  type: "chips";
  id?: string;
  chips: ChatChip[];
}

export type ChatConfirmDecision = "approved" | "rejected";

export interface ChatConfirmPart {
  type: "confirm";
  id: string;
  title: string;
  /** A sentence, a list of lines, or label/value pairs such as { Amount: "5,000" }. */
  details?: string | string[] | Record<string, string>;
  approveLabel?: string;
  rejectLabel?: string;
  /** Styles the approve button as destructive. */
  danger?: boolean;
  /** Epoch milliseconds or an ISO date. After it, the card shows "Expired". */
  expiresAt?: number | string;
  /** Set once the user decides. */
  outcome?: { decision: ChatConfirmDecision; at: number };
}

/** Any other part type. Chat ignores types it has no renderer for. */
export interface ChatCustomPart {
  type: string;
  [key: string]: unknown;
}

/** A piece of an assistant message: text, chips, a confirmation card, or a custom type. */
export type ChatPart = ChatTextPart | ChatChipsPart | ChatConfirmPart | ChatCustomPart;

/**
 * A structured user interaction, such as tapping an action chip or approving a
 * confirmation. It reaches the server as data on a user message, never as typed text.
 */
export interface ChatAction {
  /** "chip", "confirm", or your own type. */
  type: string;
  /** The chip or confirmation id. */
  id?: string;
  /** For example the chip value, or "approved" / "rejected". */
  value?: unknown;
  /** Text to show as the user's message. Leave empty to show nothing. */
  label?: string;
  /** The assistant message the action came from. */
  messageId?: string;
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  /** Plain text of the message (all text parts joined). */
  content: string;
  /** Structured content of an assistant message. When missing, `content` is shown as text. */
  parts?: ChatPart[];
  /** Set on a user message that carries an action instead of typed text. */
  action?: ChatAction;
  status?: ChatMessageStatus;
  /** When the message was created, in epoch milliseconds. */
  createdAt?: number;
  /** Error text, set on an assistant message whose reply failed. */
  error?: string;
}

/** "idle" when nothing is happening, "streaming" while a reply arrives, "error" after a failed reply. */
export type ChatStatus = "idle" | "streaming" | "error";

/**
 * Everything the <Chat /> UI needs. useChat and useSSEChat return one, and an
 * app can also build its own (for example over WebSocket or a test mock).
 * Only `messages`, `isStreaming` and `send` are required; the UI hides the
 * buttons for any optional action that is missing.
 */
export interface ChatController {
  messages: ChatMessage[];
  isStreaming: boolean;
  /** Sends a user message and starts a reply. */
  send: (text: string) => void | Promise<void>;
  status?: ChatStatus;
  /** Last error message, or null. */
  error?: string | null;
  /** Cancels the reply that is streaming. */
  stop?: () => void;
  /** Replaces the last reply with a new one. */
  regenerate?: () => void | Promise<void>;
  /** Retries after a failed reply. */
  retry?: () => void | Promise<void>;
  /** Clears the conversation. */
  clear?: () => void;
  /** Sends a structured action (chip or confirmation) to the backend. */
  sendAction?: (action: ChatAction) => void | Promise<void>;
}

export interface ChatTransportContext {
  /** Aborted when the user stops the reply or the component unmounts. */
  signal: AbortSignal;
  /** Call with each piece of reply text as it arrives. */
  onToken: (text: string) => void;
  /** Call to add a non-text part, such as chips or a confirmation, to the reply. */
  onPart: (part: ChatPart) => void;
}

/**
 * Sends the conversation to a backend and streams the reply back through
 * `onToken`. Resolve when the reply is complete; reject to show an error.
 * This is the only part that knows about the network, so swapping SSE for
 * WebSocket, gRPC, an SDK or a mock means writing a new transport.
 */
export type ChatTransport = (
  messages: ChatMessage[],
  context: ChatTransportContext,
) => Promise<void>;

export interface ChatCallbacks {
  /** Called when the user sends a message, before the reply starts. */
  onSend?: (message: ChatMessage) => void;
  /** Called for every piece of text appended to the reply. */
  onToken?: (token: string, message: ChatMessage) => void;
  /** Called once a reply has finished (or was stopped). */
  onComplete?: (message: ChatMessage) => void;
  /** Called when a reply fails. */
  onError?: (error: Error) => void;
}

export interface UseChatOptions extends ChatCallbacks {
  /** How messages reach the backend. */
  transport: ChatTransport;
  /** Messages to start the conversation with. */
  initialMessages?: ChatMessage[];
}

export interface UseChatResult extends ChatController {
  status: ChatStatus;
  error: string | null;
  stop: () => void;
  regenerate: () => Promise<void>;
  retry: () => Promise<void>;
  clear: () => void;
  sendAction: (action: ChatAction) => Promise<void>;
  /** Same as clear. Kept for backwards compatibility. */
  reset: () => void;
  send: (text: string) => Promise<void>;
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
}

let idCounter = 0;
export const createMessageId = () => `msg-${Date.now().toString(36)}-${(idCounter++).toString(36)}`;

/**
 * Transport-agnostic chat state: the message list, streaming status, errors,
 * and the send / stop / retry / regenerate / clear actions.
 */
const useChat = (options: UseChatOptions): UseChatResult => {
  const [messages, setMessages] = useState<ChatMessage[]>(options.initialMessages || []);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Keep the latest options and messages in refs so actions never see stale values.
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const updateMessage = (id: string, patch: Partial<ChatMessage>) => {
    if (!mountedRef.current) return;
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const stop = useCallback(() => {
    if (abortRef.current) abortRef.current.abort();
  }, []);

  /** Streams an assistant reply to `conversation` (which ends with a user message). */
  const runReply = useCallback(async (conversation: ChatMessage[]) => {
    const assistant: ChatMessage = {
      id: createMessageId(),
      role: "assistant",
      content: "",
      status: "streaming",
      createdAt: Date.now(),
    };

    // Update the ref right away so a second call before React re-renders stays consistent.
    messagesRef.current = conversation.concat(assistant);
    setMessages(messagesRef.current);
    setError(null);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;
    let reply = "";
    let parts: ChatPart[] = [];
    let finished = false;

    const finish = (status: ChatMessageStatus, errorText?: string) => {
      if (finished) return;
      finished = true;
      updateMessage(assistant.id, { content: reply, parts, status, error: errorText });
      const final: ChatMessage = { ...assistant, content: reply, parts, status, error: errorText };
      if (status !== "error" && optionsRef.current.onComplete) optionsRef.current.onComplete(final);
    };

    try {
      await optionsRef.current.transport(conversation, {
        signal: controller.signal,
        onToken: (token: string) => {
          if (finished || controller.signal.aborted || !token) return;
          reply += token;
          const last = parts[parts.length - 1];
          parts =
            last && last.type === "text"
              ? parts
                  .slice(0, -1)
                  .concat({ type: "text", text: (last as ChatTextPart).text + token })
              : parts.concat({ type: "text", text: token });
          updateMessage(assistant.id, { content: reply, parts });
          const { onToken } = optionsRef.current;
          if (onToken) onToken(token, { ...assistant, content: reply, parts });
        },
        onPart: (part: ChatPart) => {
          if (finished || controller.signal.aborted) return;
          if (!part || typeof part !== "object" || typeof part.type !== "string") return;
          parts = parts.concat(part);
          updateMessage(assistant.id, { parts });
        },
      });
      finish(controller.signal.aborted ? "stopped" : "done");
    } catch (e: any) {
      if (controller.signal.aborted || (e && e.name === "AbortError")) {
        finish("stopped");
      } else {
        const err = e instanceof Error ? e : new Error(String(e));
        finish("error", err.message);
        if (mountedRef.current) setError(err.message);
        if (optionsRef.current.onError) optionsRef.current.onError(err);
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      if (mountedRef.current) setIsStreaming(false);
    }
  }, []);

  const send = useCallback(
    async (text: string) => {
      const content = text.trim();
      if (!content || abortRef.current) return;
      const userMessage: ChatMessage = {
        id: createMessageId(),
        role: "user",
        content,
        status: "done",
        createdAt: Date.now(),
      };
      const conversation = messagesRef.current.concat(userMessage);
      messagesRef.current = conversation;
      if (optionsRef.current.onSend) optionsRef.current.onSend(userMessage);
      await runReply(conversation);
    },
    [runReply],
  );

  const sendAction = useCallback(
    async (action: ChatAction) => {
      if (abortRef.current) return;
      let current = messagesRef.current;
      // Lock the confirmation card by recording the decision on its part.
      if (action.type === "confirm" && action.messageId && action.id) {
        const decision = action.value as ChatConfirmDecision;
        current = current.map((m) =>
          m.id === action.messageId && m.parts
            ? {
                ...m,
                parts: m.parts.map((p) =>
                  p.type === "confirm" && (p as ChatConfirmPart).id === action.id
                    ? { ...p, outcome: { decision, at: Date.now() } }
                    : p,
                ),
              }
            : m,
        );
      }
      const userMessage: ChatMessage = {
        id: createMessageId(),
        role: "user",
        content: action.label || "",
        action,
        status: "done",
        createdAt: Date.now(),
      };
      const conversation = current.concat(userMessage);
      messagesRef.current = conversation;
      if (optionsRef.current.onSend) optionsRef.current.onSend(userMessage);
      await runReply(conversation);
    },
    [runReply],
  );

  const regenerate = useCallback(async () => {
    if (abortRef.current) return;
    const current = messagesRef.current;
    let lastUser = -1;
    for (let i = current.length - 1; i >= 0; i--) {
      if (current[i].role === "user") {
        lastUser = i;
        break;
      }
    }
    if (lastUser === -1) return;
    await runReply(current.slice(0, lastUser + 1));
  }, [runReply]);

  const clear = useCallback(() => {
    stop();
    const initial = optionsRef.current.initialMessages || [];
    messagesRef.current = initial;
    setMessages(initial);
    setError(null);
  }, [stop]);

  const status: ChatStatus = isStreaming ? "streaming" : error ? "error" : "idle";

  return {
    messages,
    status,
    isStreaming,
    error,
    send,
    stop,
    regenerate,
    retry: regenerate,
    clear,
    sendAction,
    reset: clear,
    setMessages,
  };
};

export default useChat;
