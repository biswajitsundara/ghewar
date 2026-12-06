import React, { useEffect, useRef, useState } from "react";
import useSSEChat, { UseSSEChatOptions } from "../../hooks/useSSEChat";
import {
  ChatAction,
  ChatChip,
  ChatConfirmPart,
  ChatController,
  ChatMessage,
  ChatPart,
} from "../../hooks/useChat";
import ChipList from "./ChipList";
import { ChatRenderers, chipToAction, defaultRenderers } from "./renderers";
import { copyToClipboard } from "./clipboard";
import {
  AlertIcon,
  BotIcon,
  ArrowDownIcon,
  ChatBubbleIcon,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  MinimizeIcon,
  RetryIcon,
  SendIcon,
  StopIcon,
  TrashIcon,
  UserIcon,
} from "./icons";
import "./Chat.css";

export type ChatTheme = "light" | "dark" | "auto";
/** small: 380 x 600 widget, medium: 480 x 720, full: fills its container (inline) or the screen (overlay). */
export type ChatSize = "small" | "medium" | "full";
/** inline: sits in the page flow. overlay: floats above the page in a corner. */
export type ChatPosition = "inline" | "overlay";
export type ChatPlacement = "bottom-right" | "bottom-left";
/** conversational: assistant on the left, user on the right. sequential: everything on the left, one after another. */
export type ChatLayout = "conversational" | "sequential";

/** Visual and behavior options for the chat UI. */
export interface ChatUIProps {
  /** Window size. Defaults to "small" for overlays; inline chats fill the width at 560px tall when unset. */
  size?: ChatSize;
  /** "inline" (default) sits in the page; "overlay" floats above the page in a corner. */
  position?: ChatPosition;
  /** Corner for overlays. Defaults to "bottom-right". */
  placement?: ChatPlacement;
  /** Message alignment. Defaults to "conversational". */
  layout?: ChatLayout;
  /** Shows the header (title, minimize, close). Defaults to true for overlays or when a title is set. */
  showHeader?: boolean;
  /** Shows the minimize button. Defaults to true for overlays. */
  allowMinimize?: boolean;
  /** Shows the close button. Defaults to true for overlays, or when onClose is set. */
  allowClose?: boolean;
  /** Controls whether the chat is shown at all. Leave unset to let the close button hide it. */
  open?: boolean;
  /** Starts minimized (overlays show only the launcher button). */
  defaultMinimized?: boolean;
  /** Called when the user minimizes the chat. */
  onMinimize?: () => void;
  /** Called when the user reopens a minimized chat. */
  onRestore?: () => void;
  /** Called when the user closes the chat. */
  onClose?: () => void;
  /** Shows a round launcher button while an overlay is minimized. Defaults to true. */
  showLauncher?: boolean;
  /** Icon inside the launcher button. */
  launcherIcon?: React.ReactNode;
  /** Heading shown at the top. The header is hidden when there is no title. */
  title?: React.ReactNode;
  /** Smaller text under the title, such as "Usually replies instantly". */
  subtitle?: React.ReactNode;
  /** Color theme. "auto" follows the operating system setting. Defaults to "light". */
  theme?: ChatTheme;
  /** Placeholder for the message box. */
  placeholder?: string;
  /** Shown when there are no messages yet. */
  emptyState?: React.ReactNode;
  /** Prompts shown as clickable chips in the empty state. */
  suggestions?: string[];
  /** Chips shown on the welcome screen before the first message. */
  defaultChips?: ChatChip[];
  /**
   * Draws message parts by type. Overrides or extends the built-in "text",
   * "chips" and "confirm" renderers. Parts with no renderer are skipped.
   */
  renderers?: ChatRenderers;
  /**
   * Called for every chip tap and approve/reject. Return false to handle it
   * yourself; otherwise message chips are sent as text, link chips open in a
   * new tab, and other actions go to the backend through the controller.
   */
  onAction?: (action: ChatAction) => void | boolean;
  /** Blocks typing while an approve/reject card is waiting. Defaults to true. */
  confirmBlocksInput?: boolean;
  /**
   * Display name for assistant messages. Defaults to "Assistant". It is shown in the
   * sequential layout or when avatars are off; otherwise only screen readers announce it.
   */
  assistantName?: string;
  /** Display name for user messages. Defaults to "You". */
  userName?: string;
  /** Avatar for assistant messages (an icon, image or text). Defaults to a bot icon. */
  assistantAvatar?: React.ReactNode;
  /** Avatar for user messages (an icon, image or text). Defaults to a user icon. */
  userAvatar?: React.ReactNode;
  /** Shows avatars next to messages. Defaults to true. */
  showAvatars?: boolean;
  /**
   * Shows the avatar next to the user's own messages. Defaults to false, so user
   * bubbles sit flush right. Has no effect when showAvatars is false.
   */
  showUserAvatar?: boolean;
  /** Shows the time under each message. Defaults to true. */
  showTimestamps?: boolean;
  /** Formats message times. Defaults to the user's locale, like "3:42 PM". */
  formatTimestamp?: (date: Date) => string;
  /** Renders assistant replies as Markdown (code blocks, lists, links...). Defaults to true. */
  markdown?: boolean;
  /** Custom rendering for a message's content. Overrides `markdown`. */
  renderMessage?: (message: ChatMessage) => React.ReactNode;
  /** Shows a copy button on assistant replies. Defaults to true. */
  allowCopy?: boolean;
  /** Shows a regenerate button on the last assistant reply. Defaults to true. */
  allowRegenerate?: boolean;
  /** Shows a "clear conversation" button in the header. Defaults to false. */
  allowClear?: boolean;
  /** Focuses the message box on mount. */
  autoFocus?: boolean;
  /** Maximum message length. Shows a counter as the limit gets close. */
  maxLength?: number;
  /** Disables the message box. */
  disabled?: boolean;
  /** Content under the message box, such as a disclaimer. */
  footer?: React.ReactNode;
  /** Extra class for the outer container. */
  className?: string;
  /** Inline styles for the outer container, such as a height or CSS variables. */
  style?: React.CSSProperties;
}

/**
 * Props for <Chat />. Pass a `chat` controller from useSSEChat, useChat or your
 * own adapter (recommended), or pass SSE options such as `endpoint` directly as
 * a shortcut, in which case Chat calls useSSEChat for you.
 */
export type ChatProps = ChatUIProps &
  (
    | ({ chat: ChatController } & { [K in keyof UseSSEChatOptions]?: never })
    | ({ chat?: undefined } & UseSSEChatOptions)
  );

const SCROLL_THRESHOLD = 48;
const GROUP_WINDOW_MS = 2 * 60 * 1000;

const defaultFormatTimestamp = (date: Date) =>
  date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

interface MessageActionsProps {
  message: ChatMessage;
  allowCopy: boolean;
  canRegenerate: boolean;
  onRegenerate: () => void;
}

const MessageActions = ({
  message,
  allowCopy,
  canRegenerate,
  onRegenerate,
}: MessageActionsProps) => {
  const [copied, setCopied] = useState(false);
  if (message.status === "streaming" || !message.content) return null;
  if (!allowCopy && !canRegenerate) return null;

  const handleCopy = async () => {
    if (await copyToClipboard(message.content)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <div className="chat-actions">
      {allowCopy && (
        <button
          type="button"
          className="chat-icon-button"
          onClick={handleCopy}
          aria-label={copied ? "Copied" : "Copy message"}
          title={copied ? "Copied" : "Copy"}
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
        </button>
      )}
      {canRegenerate && (
        <button
          type="button"
          className="chat-icon-button"
          onClick={onRegenerate}
          aria-label="Regenerate reply"
          title="Regenerate"
        >
          <RetryIcon />
        </button>
      )}
    </div>
  );
};

const ChatView = ({
  chat,
  size,
  position = "inline",
  placement = "bottom-right",
  layout = "conversational",
  showHeader,
  allowMinimize,
  allowClose,
  open,
  defaultMinimized = false,
  onMinimize,
  onRestore,
  onClose,
  showLauncher = true,
  launcherIcon,
  title,
  subtitle,
  theme = "light",
  placeholder = "Type a message...",
  emptyState,
  suggestions,
  defaultChips,
  renderers,
  onAction,
  confirmBlocksInput = true,
  assistantName = "Assistant",
  userName = "You",
  assistantAvatar,
  userAvatar,
  showAvatars = true,
  showUserAvatar = false,
  showTimestamps = true,
  formatTimestamp = defaultFormatTimestamp,
  markdown = true,
  renderMessage,
  allowCopy = true,
  allowRegenerate = true,
  allowClear = false,
  autoFocus = false,
  maxLength,
  disabled = false,
  footer,
  className,
  style,
}: ChatUIProps & { chat: ChatController }) => {
  const { messages, send, stop, regenerate, clear, isStreaming } = chat;
  const retry = chat.retry || chat.regenerate;
  const [input, setInput] = useState("");
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [announcement, setAnnouncement] = useState("");
  const [minimized, setMinimized] = useState(defaultMinimized);
  const [closed, setClosed] = useState(false);
  const [unread, setUnread] = useState(0);
  const lastSeenCountRef = useRef(messages.length);
  const minimizedOnceRef = useRef(false);
  const [decidedConfirms, setDecidedConfirms] = useState<Record<string, true>>({});
  const [, forceTick] = useState(0);

  const isOverlay = position === "overlay";
  const effectiveSize: ChatSize | undefined = size || (isOverlay ? "small" : undefined);
  const canMinimize = allowMinimize !== undefined ? allowMinimize : isOverlay;
  const canClose = allowClose !== undefined ? allowClose : isOverlay || !!onClose;
  const headerVisible =
    showHeader !== undefined ? showHeader : isOverlay || !!title || (allowClear && !!clear);
  const isVisible = open !== undefined ? open : !closed;
  const panelVisible = isVisible && !minimized;

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stickToBottomRef = useRef(true);
  const wasStreamingRef = useRef(false);

  const scrollToBottom = (smooth = false) => {
    const el = scrollRef.current;
    if (!el) return;
    if (smooth && typeof el.scrollTo === "function") {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  };

  // Follow new content only while the user is at the bottom, so scrolling up
  // to read earlier messages is not interrupted by a streaming reply.
  useEffect(() => {
    if (stickToBottomRef.current) scrollToBottom();
  }, [messages]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < SCROLL_THRESHOLD;
    stickToBottomRef.current = atBottom;
    if (atBottom !== isAtBottom) setIsAtBottom(atBottom);
  };

  // Screen readers hear one announcement per reply instead of every streamed token.
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (isStreaming && !wasStreamingRef.current) {
      setAnnouncement(`${assistantName} is typing`);
    } else if (!isStreaming && wasStreamingRef.current && last && last.role === "assistant") {
      const confirm = last.parts
        ? (last.parts.find((p) => p.type === "confirm") as ChatConfirmPart | undefined)
        : undefined;
      const chips = last.parts ? last.parts.some((p) => p.type === "chips") : false;
      setAnnouncement(
        last.status === "error"
          ? `${assistantName} could not reply. ${last.error || ""}`
          : `${assistantName}: ${last.content}` +
              (confirm ? ` Action required: ${confirm.title}. Approve or reject.` : "") +
              (chips ? " Suggested replies are available." : ""),
      );
    }
    wasStreamingRef.current = isStreaming;
  }, [isStreaming, messages, assistantName]);

  // Re-render when a pending card expires, so the input unlocks.
  const pendingExpiry = (() => {
    const last = messages[messages.length - 1];
    if (!last || !last.parts) return undefined;
    const confirm = last.parts.find(
      (p) => p.type === "confirm" && !(p as ChatConfirmPart).outcome,
    ) as ChatConfirmPart | undefined;
    if (!confirm || confirm.expiresAt === undefined) return undefined;
    const t =
      typeof confirm.expiresAt === "number" ? confirm.expiresAt : Date.parse(confirm.expiresAt);
    return isNaN(t) ? undefined : t;
  })();
  useEffect(() => {
    if (pendingExpiry === undefined) return;
    const wait = pendingExpiry - Date.now();
    if (wait <= 0) return;
    const timer = setTimeout(() => forceTick((n) => n + 1), wait + 50);
    return () => clearTimeout(timer);
  }, [pendingExpiry]);

  // Count replies that arrive while minimized, and jump to the latest on reopen.
  useEffect(() => {
    if (panelVisible) {
      lastSeenCountRef.current = messages.length;
      setUnread(0);
    } else {
      const fresh = messages
        .slice(lastSeenCountRef.current)
        .filter((m) => m.role === "assistant" && m.status === "done").length;
      setUnread(fresh);
    }
  }, [messages, panelVisible]);

  useEffect(() => {
    if (panelVisible) {
      stickToBottomRef.current = true;
      setIsAtBottom(true);
      scrollToBottom();
      if (minimizedOnceRef.current) focusInput();
    }
  }, [panelVisible]);
  // Grow the message box with its content, up to the CSS max-height.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [input]);

  useEffect(() => {
    if (autoFocus && inputRef.current) inputRef.current.focus();
  }, [autoFocus]);

  const focusInput = () => {
    if (inputRef.current) inputRef.current.focus();
  };

  const sendText = (text: string) => {
    if (!text.trim() || isStreaming || disabled || inputBlocked) return;
    stickToBottomRef.current = true;
    setIsAtBottom(true);
    send(text);
    setInput("");
    focusInput();
  };

  const allRenderers: ChatRenderers = { ...defaultRenderers, ...renderers };

  /** The single action channel for chips, confirmations and custom parts. */
  const handleAction = (action: ChatAction) => {
    if (onAction && onAction(action) === false) return;
    if (action.type === "message") {
      sendText(String(action.value === undefined ? action.label || "" : action.value));
      return;
    }
    if (action.type === "link") {
      if (typeof window !== "undefined" && action.value) {
        window.open(String(action.value), "_blank", "noopener,noreferrer");
      }
      return;
    }
    if (action.type === "confirm" && action.messageId && action.id) {
      const key = `${action.messageId}:${action.id}`;
      setDecidedConfirms((prev) => ({ ...prev, [key]: true }));
      setAnnouncement(action.value === "approved" ? "Approved." : "Rejected.");
    }
    if (chat.sendAction) {
      stickToBottomRef.current = true;
      setIsAtBottom(true);
      chat.sendAction(action);
      focusInput();
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    sendText(input);
  };

  // Enter sends, Shift+Enter adds a new line, Escape stops a streaming reply.
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      sendText(input);
    } else if (e.key === "Escape" && isStreaming && stop) {
      e.preventDefault();
      stop();
    }
  };

  const handleStop = () => {
    if (stop) stop();
    focusInput();
  };

  const runAgain = (action?: () => void | Promise<void>) => {
    if (!action) return;
    stickToBottomRef.current = true;
    setIsAtBottom(true);
    action();
  };

  const handleMinimize = () => {
    minimizedOnceRef.current = true;
    setMinimized(true);
    if (onMinimize) onMinimize();
  };

  const handleRestore = () => {
    setMinimized(false);
    if (onRestore) onRestore();
  };

  const handleClose = () => {
    if (stop && isStreaming) stop();
    if (open === undefined) setClosed(true);
    setMinimized(false);
    if (onClose) onClose();
  };

  const handleClear = () => {
    if (clear) clear();
    setInput("");
    focusInput();
  };

  let lastAssistantIndex = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "assistant") {
      lastAssistantIndex = i;
      break;
    }
  }

  // An approve/reject card on the latest reply that still needs an answer.
  let pendingConfirm: ChatConfirmPart | undefined;
  const latestAssistant = lastAssistantIndex >= 0 ? messages[lastAssistantIndex] : undefined;
  if (
    latestAssistant &&
    latestAssistant.parts &&
    !isStreaming &&
    lastAssistantIndex === messages.length - 1
  ) {
    for (const part of latestAssistant.parts) {
      if (part.type !== "confirm") continue;
      const confirm = part as ChatConfirmPart;
      const expiry =
        confirm.expiresAt === undefined
          ? undefined
          : typeof confirm.expiresAt === "number"
            ? confirm.expiresAt
            : Date.parse(confirm.expiresAt);
      const expired = expiry !== undefined && !isNaN(expiry) && Date.now() >= expiry;
      if (!confirm.outcome && !decidedConfirms[`${latestAssistant.id}:${confirm.id}`] && !expired) {
        pendingConfirm = confirm;
        break;
      }
    }
  }
  const inputBlocked = !!pendingConfirm && confirmBlocksInput;

  const remaining = maxLength !== undefined ? maxLength - input.length : undefined;
  const showCounter =
    remaining !== undefined &&
    maxLength !== undefined &&
    remaining <= Math.max(20, maxLength * 0.1);

  const assistantInitial = assistantAvatar !== undefined ? assistantAvatar : <BotIcon />;

  const renderAvatar = (message: ChatMessage) => {
    const isUser = message.role === "user";
    return (
      <div className="chat-avatar" aria-hidden="true">
        {isUser ? userAvatar !== undefined ? userAvatar : <UserIcon /> : assistantInitial}
      </div>
    );
  };

  const typingDots = (
    <span className="chat-typing" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );

  /** Renders a message's parts in order: text in bubbles, everything else as blocks. */
  const renderParts = (message: ChatMessage, isLatest: boolean) => {
    const isStreamingMessage = message.status === "streaming";
    const parts: ChatPart[] =
      message.parts && message.parts.length > 0
        ? message.parts
        : message.content
          ? [{ type: "text", text: message.content }]
          : [];

    if (parts.length === 0) {
      return isStreamingMessage ? <div className="chat-bubble">{typingDots}</div> : null;
    }

    let customTextDone = false;
    return parts.map((part, i) => {
      const isLastPart = i === parts.length - 1;
      if (part.type === "text") {
        let content: React.ReactNode;
        if (renderMessage) {
          // renderMessage draws the whole text once, at the first text part.
          if (customTextDone) return null;
          customTextDone = true;
          content = renderMessage(message);
        } else {
          const renderText = allRenderers.text;
          content = renderText({
            part,
            message,
            isLatest,
            isStreaming,
            onAction: handleAction,
            markdown,
          });
        }
        return (
          <div className="chat-bubble" key={`p${i}`}>
            {content}
            {isStreamingMessage && isLastPart && <span className="chat-caret" aria-hidden="true" />}
          </div>
        );
      }
      const renderer = allRenderers[part.type];
      if (!renderer) return null; // unknown part types are skipped safely
      return (
        <div className={`chat-part chat-part-${part.type}`} key={`p${i}`}>
          {renderer({ part, message, isLatest, isStreaming, onAction: handleAction, markdown })}
        </div>
      );
    });
  };

  const classes = ["chat", `chat-theme-${theme}`, `chat-layout-${layout}`];
  if (effectiveSize) classes.push(`chat-size-${effectiveSize}`);
  if (isOverlay) classes.push("chat-overlay", `chat-placement-${placement}`);
  if (!showAvatars) classes.push("chat-no-avatars");
  if (className) classes.push(className);

  if (!isVisible) return null;

  if (minimized) {
    if (isOverlay) {
      return showLauncher ? (
        <button
          type="button"
          className={`chat-launcher chat-theme-${theme} chat-placement-${placement}`}
          onClick={handleRestore}
          aria-label={
            unread > 0 ? `Open chat, ${unread} new message${unread > 1 ? "s" : ""}` : "Open chat"
          }
        >
          {launcherIcon !== undefined ? launcherIcon : <ChatBubbleIcon />}
          {unread > 0 && <span className="chat-launcher-badge">{unread}</span>}
        </button>
      ) : null;
    }
  }

  return (
    <div
      className={classes.join(" ") + (minimized ? " chat-minimized" : "")}
      style={style}
      role={isOverlay ? "dialog" : undefined}
      aria-label={isOverlay ? (typeof title === "string" ? title : "Chat") : undefined}
    >
      {headerVisible && (
        <div className="chat-header">
          {title && showAvatars && (
            <div className="chat-avatar chat-header-avatar" aria-hidden="true">
              {assistantInitial}
            </div>
          )}
          <div className="chat-header-text">
            {title && <div className="chat-title">{title}</div>}
            {isStreaming ? (
              <div className="chat-subtitle chat-subtitle-active">
                <span className="chat-status-dot" aria-hidden="true" />
                Typing...
              </div>
            ) : (
              subtitle && <div className="chat-subtitle">{subtitle}</div>
            )}
          </div>
          <div className="chat-header-actions">
            {allowClear && clear && messages.length > 0 && !minimized && (
              <button
                type="button"
                className="chat-icon-button"
                onClick={handleClear}
                aria-label="Clear conversation"
                title="Clear conversation"
              >
                <TrashIcon />
              </button>
            )}
            {canMinimize && (
              <button
                type="button"
                className="chat-icon-button"
                onClick={minimized ? handleRestore : handleMinimize}
                aria-label={minimized ? "Expand chat" : "Minimize chat"}
                aria-expanded={!minimized}
                title={minimized ? "Expand" : "Minimize"}
              >
                <MinimizeIcon />
              </button>
            )}
            {canClose && (
              <button
                type="button"
                className="chat-icon-button"
                onClick={handleClose}
                aria-label="Close chat"
                title="Close"
              >
                <CloseIcon />
              </button>
            )}
          </div>
        </div>
      )}

      {!minimized && (
        <>
          <div className="chat-body">
            <div
              className="chat-messages"
              ref={scrollRef}
              onScroll={handleScroll}
              role="log"
              aria-live="off"
              aria-busy={isStreaming}
              aria-label="Conversation"
              tabIndex={0}
            >
              {messages.length === 0 ? (
                <div className="chat-empty">
                  <div className="chat-avatar chat-empty-avatar" aria-hidden="true">
                    {assistantInitial}
                  </div>
                  <div className="chat-empty-text">{emptyState || "How can I help you today?"}</div>
                  {(() => {
                    const welcomeChips: ChatChip[] = (defaultChips || []).concat(
                      (suggestions || []).map((label) => ({ label })),
                    );
                    return welcomeChips.length > 0 ? (
                      <ChipList
                        className="chat-welcome-chips"
                        chips={welcomeChips}
                        maxRows={3}
                        disabled={disabled}
                        onSelect={(chip) => handleAction(chipToAction(chip))}
                      />
                    ) : null;
                  })()}
                </div>
              ) : (
                messages.map((message, index) => {
                  // Actions such as approve/reject are data for the server; the card shows them.
                  if (message.role === "user" && message.action && !message.content) return null;
                  const prev = messages[index - 1];
                  const grouped =
                    !!prev &&
                    prev.role === message.role &&
                    prev.status !== "error" &&
                    message.createdAt !== undefined &&
                    prev.createdAt !== undefined &&
                    message.createdAt - prev.createdAt < GROUP_WINDOW_MS;
                  const isUser = message.role === "user";
                  const isSystem = message.role === "system";
                  const name = isUser ? userName : assistantName;
                  const time =
                    showTimestamps && message.createdAt ? new Date(message.createdAt) : undefined;
                  const isError = message.status === "error";

                  return (
                    <div
                      key={message.id}
                      className={[
                        "chat-message",
                        `chat-message-${message.role}`,
                        message.status ? `chat-message-${message.status}` : "",
                        grouped ? "chat-message-grouped" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {showAvatars &&
                        !isSystem &&
                        (!isUser || showUserAvatar || layout === "sequential") && (
                          // In the sequential layout an empty slot keeps user text aligned with replies.
                          <div className="chat-avatar-slot">
                            {!grouped && (!isUser || showUserAvatar) && renderAvatar(message)}
                          </div>
                        )}
                      <div className="chat-message-body">
                        {!grouped && !isSystem && (
                          // With the bot avatar beside it, the assistant's name is only read by screen readers.
                          <div
                            className={
                              !isUser && showAvatars && layout === "conversational"
                                ? "chat-sr-only"
                                : "chat-name"
                            }
                          >
                            {name}
                          </div>
                        )}
                        {renderParts(message, index === lastAssistantIndex)}
                        {isError && (
                          <div className="chat-error" role="alert">
                            <AlertIcon />
                            <span>{message.error || "Something went wrong."}</span>
                            {retry && index === lastAssistantIndex && (
                              <button
                                type="button"
                                className="chat-retry"
                                onClick={() => runAgain(retry)}
                                disabled={isStreaming}
                              >
                                <RetryIcon /> Retry
                              </button>
                            )}
                          </div>
                        )}
                        {!isSystem && (
                          <div className="chat-meta">
                            {time && (
                              <time
                                className="chat-time"
                                dateTime={time.toISOString()}
                                title={time.toLocaleString()}
                              >
                                {formatTimestamp(time)}
                              </time>
                            )}
                            {message.status === "stopped" && (
                              <span className="chat-time">Stopped</span>
                            )}
                            {message.role === "assistant" && !isError && (
                              <MessageActions
                                message={message}
                                allowCopy={allowCopy}
                                canRegenerate={
                                  !!regenerate &&
                                  allowRegenerate &&
                                  index === lastAssistantIndex &&
                                  !isStreaming
                                }
                                onRegenerate={() => runAgain(regenerate)}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {!isAtBottom && (
              <button
                type="button"
                className="chat-jump"
                onClick={() => {
                  stickToBottomRef.current = true;
                  setIsAtBottom(true);
                  scrollToBottom(true);
                }}
                aria-label="Scroll to latest message"
              >
                <ArrowDownIcon />
              </button>
            )}
          </div>

          <div className="chat-sr-only" role="status" aria-live="polite">
            {announcement}
          </div>

          <form className="chat-composer" onSubmit={handleSubmit}>
            {pendingConfirm && (
              <div className="chat-pending-hint" role="note">
                Please approve or reject the request above
                {confirmBlocksInput ? " to continue." : "."}
              </div>
            )}
            <div
              className={`chat-input-wrap${disabled || inputBlocked ? " chat-input-wrap-disabled" : ""}`}
            >
              <textarea
                ref={inputRef}
                className="chat-input"
                value={input}
                placeholder={inputBlocked ? "Waiting for your decision..." : placeholder}
                rows={1}
                disabled={disabled || inputBlocked}
                maxLength={maxLength}
                aria-label="Message"
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
              />
              {isStreaming && stop ? (
                <button
                  type="button"
                  className="chat-send chat-send-stop"
                  onClick={handleStop}
                  aria-label="Stop generating"
                  title="Stop (Esc)"
                >
                  <StopIcon />
                </button>
              ) : (
                <button
                  type="submit"
                  className="chat-send"
                  disabled={disabled || inputBlocked || isStreaming || !input.trim()}
                  aria-label="Send message"
                  title="Send (Enter)"
                >
                  <SendIcon />
                </button>
              )}
            </div>
            <div className="chat-hint">
              <span>
                <kbd>Enter</kbd> to send, <kbd>Shift</kbd> + <kbd>Enter</kbd> for a new line
              </span>
              {showCounter && (
                <span className={`chat-counter${remaining <= 0 ? " chat-counter-limit" : ""}`}>
                  {remaining}
                </span>
              )}
            </div>
            {footer && <div className="chat-disclaimer">{footer}</div>}
          </form>
        </>
      )}
    </div>
  );
};

/** Shortcut mode: Chat owns an SSE connection built from props such as `endpoint`. */
const SSEChat = (props: ChatUIProps & UseSSEChatOptions) => {
  const chat = useSSEChat(props);
  return <ChatView {...props} chat={chat} />;
};

/**
 * A chat UI. It does not talk to the network itself: give it a `chat`
 * controller from useSSEChat (or useChat with any transport), or pass
 * `endpoint` and friends to have it create an SSE connection for you.
 */
const Chat = (props: ChatProps) =>
  props.chat ? (
    <ChatView {...props} chat={props.chat} />
  ) : (
    <SSEChat {...(props as ChatUIProps & UseSSEChatOptions)} />
  );

export default Chat;
