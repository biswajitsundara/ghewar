import React, { useEffect, useRef, useState } from "react";
import { ChatConfirmDecision } from "../../hooks/useChat";
import { AlertIcon, CheckIcon, CloseIcon } from "./icons";

export interface ConfirmCardProps {
  title: string;
  /** A sentence, a list of lines, or label/value pairs. */
  details?: string | string[] | Record<string, string>;
  approveLabel?: string;
  rejectLabel?: string;
  /** Styles the approve button as destructive. */
  danger?: boolean;
  /** Epoch milliseconds or an ISO date. */
  expiresAt?: number | string;
  /** The decision, once made. Locks the card. */
  outcome?: { decision: ChatConfirmDecision; at: number };
  /** False when the card belongs to an older message or a reply is streaming. */
  active?: boolean;
  /** Moves keyboard focus to the card when it appears. */
  autoFocus?: boolean;
  /** Called once, when the user approves or rejects. */
  onDecision: (decision: ChatConfirmDecision) => void;
  /** Formats the decision time. */
  formatTime?: (date: Date) => string;
  className?: string;
}

const toTime = (value?: number | string) =>
  value === undefined ? undefined : typeof value === "number" ? value : Date.parse(value);

const defaultFormatTime = (date: Date) =>
  date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

const formatRemaining = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m}:${s < 10 ? "0" : ""}${s}` : `${s}s`;
};

let cardCounter = 0;

/**
 * An approve / reject card. It locks after one tap, shows the decision with
 * its time, and turns to "Expired" once expiresAt passes.
 */
const ConfirmCard = ({
  title,
  details,
  approveLabel = "Approve",
  rejectLabel = "Reject",
  danger = false,
  expiresAt,
  outcome,
  active = true,
  autoFocus = false,
  onDecision,
  formatTime = defaultFormatTime,
  className,
}: ConfirmCardProps) => {
  const [localOutcome, setLocalOutcome] = useState<ConfirmCardProps["outcome"]>(undefined);
  const [now, setNow] = useState(() => Date.now());
  const cardRef = useRef<HTMLDivElement>(null);
  const titleId = useRef(`chat-confirm-${++cardCounter}`).current;

  const decided = outcome || localOutcome;
  const expiry = toTime(expiresAt);
  const expired = !decided && expiry !== undefined && !isNaN(expiry) && now >= expiry;
  const pending = !decided && !expired;

  // Tick once a second while a deadline is running.
  useEffect(() => {
    if (!pending || expiry === undefined || isNaN(expiry)) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [pending, expiry]);

  useEffect(() => {
    if (autoFocus && pending && active && cardRef.current) {
      cardRef.current.focus({ preventScroll: true });
    }
  }, [autoFocus, pending, active]);

  const decide = (decision: ChatConfirmDecision) => {
    if (!pending || !active) return;
    setLocalOutcome({ decision, at: Date.now() });
    onDecision(decision);
  };

  const renderDetails = () => {
    if (!details) return null;
    if (typeof details === "string") return <p className="chat-confirm-text">{details}</p>;
    if (Array.isArray(details)) {
      return (
        <ul className="chat-confirm-list">
          {details.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      );
    }
    return (
      <dl className="chat-confirm-table">
        {Object.keys(details).map((key) => (
          <div key={key} className="chat-confirm-row">
            <dt>{key}</dt>
            <dd>{details[key]}</dd>
          </div>
        ))}
      </dl>
    );
  };

  const classes = ["chat-confirm"];
  if (danger) classes.push("chat-confirm-danger");
  if (decided) classes.push(`chat-confirm-${decided.decision}`);
  if (expired) classes.push("chat-confirm-expired");
  if (className) classes.push(className);

  return (
    <div
      ref={cardRef}
      className={classes.join(" ")}
      role="group"
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <div className="chat-confirm-title" id={titleId}>
        {title}
      </div>
      {renderDetails()}

      {pending && active && (
        <>
          <div className="chat-confirm-buttons">
            <button
              type="button"
              className="chat-confirm-button chat-confirm-reject"
              onClick={() => decide("rejected")}
            >
              {rejectLabel}
            </button>
            <button
              type="button"
              className="chat-confirm-button chat-confirm-approve"
              onClick={() => decide("approved")}
            >
              {approveLabel}
            </button>
          </div>
          {expiry !== undefined && !isNaN(expiry) && (
            <div className="chat-confirm-expiry">Expires in {formatRemaining(expiry - now)}</div>
          )}
        </>
      )}

      {pending && !active && (
        <div className="chat-confirm-status chat-confirm-status-muted">
          This request is no longer active.
        </div>
      )}

      {decided && (
        <div className="chat-confirm-status" role="status">
          {decided.decision === "approved" ? <CheckIcon /> : <CloseIcon />}
          <span>
            {decided.decision === "approved" ? "Approved" : "Rejected"}
            {" \u00B7 "}
            <time dateTime={new Date(decided.at).toISOString()}>
              {formatTime(new Date(decided.at))}
            </time>
          </span>
        </div>
      )}

      {expired && (
        <div className="chat-confirm-status chat-confirm-status-muted" role="status">
          <AlertIcon />
          <span>Expired</span>
        </div>
      )}
    </div>
  );
};

export default ConfirmCard;
