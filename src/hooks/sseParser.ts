/**
 * A single Server-Sent Event, as defined by the HTML spec.
 * https://html.spec.whatwg.org/multipage/server-sent-events.html
 */
export interface SSEEvent {
  /** Value of the `event:` field, "message" when the server sends none. */
  event: string;
  /** Value of the `data:` field(s), joined with "\n" when there are several. */
  data: string;
  /** Value of the last `id:` field seen, if any. */
  id?: string;
  /** Value of the `retry:` field, in milliseconds, if any. */
  retry?: number;
}

/**
 * Creates an incremental SSE parser. Feed it text chunks as they arrive from a
 * stream; it calls `onEvent` for every complete event (an event ends with a
 * blank line). Handles "\n", "\r\n" and "\r" line endings, comments, multi-line
 * data and chunks that split a line or an event in the middle.
 */
export const createSSEParser = (onEvent: (event: SSEEvent) => void) => {
  let buffer = "";
  let eventType = "";
  let dataLines: string[] = [];
  let lastId: string | undefined;
  let retry: number | undefined;
  let hasData = false;

  const dispatch = () => {
    if (hasData) {
      onEvent({
        event: eventType || "message",
        data: dataLines.join("\n"),
        id: lastId,
        retry,
      });
    }
    eventType = "";
    dataLines = [];
    retry = undefined;
    hasData = false;
  };

  const processLine = (line: string) => {
    if (line === "") {
      dispatch();
      return;
    }
    if (line.charAt(0) === ":") return; // comment / keep-alive

    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.charAt(0) === " ") value = value.slice(1);

    switch (field) {
      case "event":
        eventType = value;
        break;
      case "data":
        dataLines.push(value);
        hasData = true;
        break;
      case "id":
        if (value.indexOf("\0") === -1) lastId = value;
        break;
      case "retry":
        if (/^\d+$/.test(value)) retry = parseInt(value, 10);
        break;
      default:
        break; // unknown fields are ignored per spec
    }
  };

  return {
    /** Feed the next chunk of decoded text. */
    push(chunk: string) {
      buffer += chunk;
      // Split on any line ending. Keep a trailing "\r" in the buffer, since the
      // next chunk may start with the "\n" of a "\r\n" pair.
      let match: RegExpExecArray | null;
      const lineEnd = /\r\n|\n|\r(?!$)/g;
      let start = 0;
      while ((match = lineEnd.exec(buffer)) !== null) {
        processLine(buffer.slice(start, match.index));
        start = match.index + match[0].length;
      }
      buffer = buffer.slice(start);
    },
    /** Call when the stream ends, to flush a final event with no blank line. */
    flush() {
      if (buffer.length > 0) {
        processLine(buffer.replace(/\r$/, ""));
        buffer = "";
      }
      dispatch();
    },
  };
};
