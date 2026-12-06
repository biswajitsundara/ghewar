import React from "react";
import {
  ChatAction,
  ChatChip,
  ChatChipsPart,
  ChatConfirmPart,
  ChatMessage,
  ChatPart,
  ChatTextPart,
} from "../../hooks/useChat";
import ChipList from "./ChipList";
import ConfirmCard from "./ConfirmCard";
import Markdown from "./Markdown";

export interface ChatPartRendererProps<P extends ChatPart = ChatPart> {
  part: P;
  /** The message the part belongs to. */
  message: ChatMessage;
  /** True for the latest assistant message. Older chips and cards are inactive. */
  isLatest: boolean;
  /** True while any reply is streaming. */
  isStreaming: boolean;
  /** The single action channel: chips, confirmations and custom parts all report here. */
  onAction: (action: ChatAction) => void;
  /** Whether Chat renders text as Markdown. */
  markdown: boolean;
}

export type ChatPartRenderer = (props: ChatPartRendererProps<any>) => React.ReactNode;

/** Maps a part type ("text", "chips", "confirm" or your own) to the component that draws it. */
export type ChatRenderers = Record<string, ChatPartRenderer>;

/** Converts a chip into the action Chat should run. */
export const chipToAction = (chip: ChatChip, messageId?: string): ChatAction => {
  const type = chip.type || "message";
  if (type === "link")
    return { type: "link", id: chip.id, value: chip.value || chip.label, messageId };
  if (type === "action") {
    return {
      type: "chip",
      id: chip.id,
      value: chip.value || chip.label,
      label: chip.label,
      messageId,
    };
  }
  return {
    type: "message",
    id: chip.id,
    value: chip.value || chip.label,
    label: chip.label,
    messageId,
  };
};

const TextRenderer = ({ part, message, markdown }: ChatPartRendererProps<ChatTextPart>) =>
  markdown && message.role === "assistant" ? (
    <Markdown text={part.text} />
  ) : (
    <div className="chat-plain">{part.text}</div>
  );

const ChipsRenderer = ({
  part,
  message,
  isLatest,
  isStreaming,
  onAction,
}: ChatPartRendererProps<ChatChipsPart>) => (
  <ChipList
    chips={Array.isArray(part.chips) ? part.chips : []}
    inactive={!isLatest}
    disabled={isStreaming}
    onSelect={(chip) => onAction(chipToAction(chip, message.id))}
  />
);

const ConfirmRenderer = ({
  part,
  message,
  isLatest,
  isStreaming,
  onAction,
}: ChatPartRendererProps<ChatConfirmPart>) => (
  <ConfirmCard
    title={part.title}
    details={part.details}
    approveLabel={part.approveLabel}
    rejectLabel={part.rejectLabel}
    danger={part.danger}
    expiresAt={part.expiresAt}
    outcome={part.outcome}
    active={isLatest && !isStreaming}
    autoFocus={isLatest && !isStreaming}
    onDecision={(decision) =>
      onAction({ type: "confirm", id: part.id, value: decision, messageId: message.id })
    }
  />
);

/** The renderers Chat uses unless you override them with the `renderers` prop. */
export const defaultRenderers: ChatRenderers = {
  text: TextRenderer,
  chips: ChipsRenderer,
  confirm: ConfirmRenderer,
};
