import { useCallback, useRef } from "react";
import useChat, { ChatCallbacks, ChatMessage, ChatTransport, UseChatResult } from "./useChat";
import { createSSETransport, SSETransportOptions } from "./sseTransport";

// Re-exported for backwards compatibility with earlier imports from this file.
export type { ChatMessage, ChatMessageStatus, ChatRole } from "./useChat";
export { createMessageId } from "./useChat";
export { defaultParseChunk } from "./sseTransport";

export interface UseSSEChatOptions extends SSETransportOptions, ChatCallbacks {
  /** Messages to start the conversation with. */
  initialMessages?: ChatMessage[];
}

export type UseSSEChatResult = UseChatResult;

/**
 * Chat state that streams replies over Server-Sent Events: useChat with the
 * SSE transport. Pass the result to <Chat chat={...} />.
 *
 * @example
 * const chat = useSSEChat({ endpoint: "/api/chat", headers: { Authorization: token } });
 * return <Chat chat={chat} title="Support" />;
 */
const useSSEChat = (options: UseSSEChatOptions): UseSSEChatResult => {
  // Read the latest options on every request, so changing headers or the
  // endpoint between renders takes effect without re-creating anything.
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const transport = useCallback<ChatTransport>(
    (messages, context) => createSSETransport(optionsRef.current)(messages, context),
    []
  );

  return useChat({
    transport,
    initialMessages: options.initialMessages,
    onSend: options.onSend,
    onToken: options.onToken,
    onComplete: options.onComplete,
    onError: options.onError,
  });
};

export default useSSEChat;
