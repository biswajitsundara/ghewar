import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChatChip } from "../../hooks/useChat";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export interface ChipListProps {
  chips: ChatChip[];
  /** Called when a chip is chosen. */
  onSelect: (chip: ChatChip) => void;
  /** Disables every chip, for example while a reply is streaming. */
  disabled?: boolean;
  /** Dims the chips, used for chips on older messages. */
  inactive?: boolean;
  /** Rows shown before a "More" button. Defaults to 2. */
  maxRows?: number;
  /** Accessible name of the group. Defaults to "Suggested replies". */
  ariaLabel?: string;
  className?: string;
}

/**
 * A wrapping list of chip buttons. Arrow keys move between chips, and rows
 * beyond `maxRows` are tucked behind a "More" button.
 */
const ChipList = ({
  chips,
  onSelect,
  disabled = false,
  inactive = false,
  maxRows = 2,
  ariaLabel = "Suggested replies",
  className,
}: ChipListProps) => {
  const listRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);

  // Measure whether the chips need more than maxRows rows.
  useIsomorphicLayoutEffect(() => {
    const el = listRef.current;
    if (!el || expanded) return;
    const measure = () => setOverflowing(el.scrollHeight > el.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [chips, expanded, maxRows]);

  if (!chips || chips.length === 0) return null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"];
    if (keys.indexOf(e.key) === -1 || !listRef.current) return;
    const buttons = Array.prototype.slice.call(
      listRef.current.querySelectorAll("button:not(:disabled)"),
    ) as HTMLButtonElement[];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index === -1) return;
    e.preventDefault();
    let next = index;
    if (e.key === "Home") next = 0;
    else if (e.key === "End") next = buttons.length - 1;
    else if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (index + 1) % buttons.length;
    else next = (index - 1 + buttons.length) % buttons.length;
    buttons[next].focus();
  };

  const classes = ["chat-chips"];
  if (inactive) classes.push("chat-chips-inactive");
  if (className) classes.push(className);

  return (
    <div className={classes.join(" ")}>
      <div
        ref={listRef}
        className={`chat-chips-list${expanded ? " chat-chips-expanded" : ""}`}
        style={expanded ? undefined : ({ "--chat-chip-rows": maxRows } as React.CSSProperties)}
        role="group"
        aria-label={ariaLabel}
        onKeyDown={handleKeyDown}
      >
        {chips.map((chip, i) => (
          <button
            key={`${chip.id || chip.label}-${i}`}
            type="button"
            className={`chat-chip chat-chip-${chip.type || "message"}`}
            onClick={() => onSelect(chip)}
            disabled={disabled || inactive}
          >
            {chip.label}
            {chip.type === "link" && (
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M7 17L17 7" />
                <path d="M8 7h9v9" />
              </svg>
            )}
            {chip.type === "link" && <span className="chat-sr-only"> (opens in a new tab)</span>}
          </button>
        ))}
      </div>
      {overflowing && !expanded && !inactive && (
        <button type="button" className="chat-chips-more" onClick={() => setExpanded(true)}>
          More options
        </button>
      )}
    </div>
  );
};

export default ChipList;
