import { ChatMessage, ChatPart, ChatTransport } from "./useChat";
import { createSSEParser, SSEEvent } from "./sseParser";

type MaybePromise<T> = T | Promise<T>;

export interface SSETransportOptions {
  /** URL to call. A function receives the conversation, handy for GET endpoints. */
  endpoint: string | ((messages: ChatMessage[]) => string);
  /** HTTP method. Defaults to "POST". */
  method?: "POST" | "GET" | "PUT";
  /** Extra request headers, or a (possibly async) function that returns them, e.g. to refresh a token. */
  headers?: HeadersInit | (() => MaybePromise<HeadersInit>);
  /**
   * Builds the request body from the conversation (including the new user
   * message). A plain object is sent as JSON. Defaults to
   * `{ messages: [{ role, content }, ...] }`. Ignored for GET.
   */
  buildBody?: (messages: ChatMessage[]) => BodyInit | Record<string, unknown> | null | undefined;
  /**
   * Turns one SSE event into the text to append to the reply. Return
   * null/undefined/"" to skip the event. The default handles plain text,
   * OpenAI style `choices[0].delta.content`, and `{ content | text | delta | token }`.
   */
  parseChunk?: (event: SSEEvent) => string | null | undefined;
  /** Returns true when an event marks the end of the stream. Defaults to `data === "[DONE]"`. */
  isDone?: (event: SSEEvent) => boolean;
  /** Any other fetch options, such as `credentials` or `mode`. */
  fetchOptions?: Omit<RequestInit, "method" | "headers" | "body" | "signal">;
  /**
   * Named SSE events that add a part instead of text. Defaults to
   * ["chips", "confirm", "part"]. The event data is JSON: for "part" it is the
   * whole part ({ "type": ..., ... }); for any other name the name becomes the
   * part type, so `event: chips` with `data: {"chips": [...]}` adds a chips part.
   */
  partEvents?: string[];
  /** Turns a part event into a part. Return null to ignore it. */
  parsePart?: (event: SSEEvent) => ChatPart | null | undefined;
  /** Called for every raw SSE event, including ones parseChunk skips. */
  onEvent?: (event: SSEEvent) => void;
}

export const defaultParseChunk = (event: SSEEvent): string | null => {
  const { data } = event;
  if (!data) return null;
  let json: any;
  try {
    json = JSON.parse(data);
  } catch {
    return data; // plain text event
  }
  if (typeof json === "string") return json;
  if (json && typeof json === "object") {
    const choice = json.choices && json.choices[0];
    if (choice) {
      if (choice.delta && typeof choice.delta.content === "string") return choice.delta.content;
      if (typeof choice.text === "string") return choice.text;
    }
    for (const key of ["content", "text", "delta", "token", "message"]) {
      if (typeof json[key] === "string") return json[key];
    }
  }
  return null;
};

const defaultIsDone = (event: SSEEvent) => event.data.trim() === "[DONE]";

const defaultBuildBody = (messages: ChatMessage[]) => ({
  messages: messages.map(({ role, content, action }) => {
    if (!action) return { role, content };
    // Send actions as data, without the client-only messageId.
    const { messageId: _messageId, ...data } = action;
    return { role, content, action: data };
  }),
});

const DEFAULT_PART_EVENTS = ["chips", "confirm", "part"];

export const defaultParsePart = (event: SSEEvent): ChatPart | null => {
  let data: any;
  try {
    data = JSON.parse(event.data);
  } catch {
    return null;
  }
  if (event.event === "part") {
    return data && typeof data === "object" && typeof data.type === "string" ? data : null;
  }
  if (event.event === "chips" && Array.isArray(data)) return { type: "chips", chips: data };
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  return { ...data, type: event.event };
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Object.prototype.toString.call(value) === "[object Object]";

/**
 * A ChatTransport that streams replies over Server-Sent Events.
 *
 * It uses fetch and reads the response body as a stream instead of
 * EventSource, because EventSource can only make GET requests without custom
 * headers or a body, while a chat usually POSTs the conversation with an auth
 * header.
 */
export const createSSETransport =
  (options: SSETransportOptions): ChatTransport =>
  async (messages, { signal, onToken, onPart }) => {
    const method = options.method || "POST";
    const url =
      typeof options.endpoint === "function" ? options.endpoint(messages) : options.endpoint;
    const extraHeaders =
      typeof options.headers === "function" ? await options.headers() : options.headers;
    const headers = new Headers(extraHeaders);
    if (!headers.has("Accept")) headers.set("Accept", "text/event-stream");

    let body: BodyInit | undefined;
    if (method !== "GET") {
      const built = (options.buildBody || defaultBuildBody)(messages);
      if (isPlainObject(built)) {
        body = JSON.stringify(built);
        if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
      } else if (built != null) {
        body = built as BodyInit;
      }
    }

    const response = await fetch(url, { ...options.fetchOptions, method, headers, body, signal });

    if (!response.ok) {
      let detail = "";
      try {
        detail = await response.text();
      } catch {
        /* ignore */
      }
      throw new Error(
        `Request failed with status ${response.status}${detail ? `: ${detail}` : ""}`,
      );
    }
    if (!response.body) throw new Error("This browser does not support streaming responses.");

    let done = false;
    const parser = createSSEParser((event) => {
      if (done) return;
      if (options.onEvent) options.onEvent(event);
      if ((options.isDone || defaultIsDone)(event)) {
        done = true;
        return;
      }
      if (event.event === "error") throw new Error(event.data || "The server sent an error event.");
      if ((options.partEvents || DEFAULT_PART_EVENTS).indexOf(event.event) !== -1) {
        const part = (options.parsePart || defaultParsePart)(event);
        if (part) onPart(part);
        return;
      }
      const token = (options.parseChunk || defaultParseChunk)(event);
      if (token) onToken(token);
    });

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    try {
      while (!done) {
        const result = await reader.read();
        if (result.done) {
          parser.push(decoder.decode());
          parser.flush();
          break;
        }
        parser.push(decoder.decode(result.value, { stream: true }));
      }
    } finally {
      if (done) reader.cancel().catch(() => undefined);
    }
  };
