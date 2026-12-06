import React, { useState, useEffect, useRef } from "react";
import "./DatePicker.css";

type DatePickerProps = {
  /** Called with the chosen date formatted as DD-MM-YYYY. */
  onDateSelect: (selectedDate: string) => void;
};

type CalendarDay = number | null;

const pad = (n: number) => String(n).padStart(2, "0");

const formatDate = (date: Date): string =>
  `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()}`;

/** Parses DD-MM-YYYY (or D-M-YYYY). Returns null when the date is not real. */
const parseDate = (text: string): Date | null => {
  const match = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const [day, month, year] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
};

const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const DatePicker = ({ onDateSelect }: DatePickerProps) => {
  const [inputValue, setInputValue] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [isCalendarOpen, setIsCalendarOpen] = useState<boolean>(false);
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const calendarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        calendarRef.current &&
        !calendarRef.current.contains(event.target as Node)
      ) {
        setIsCalendarOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Show the month of the selected date when it changes.
  useEffect(() => {
    if (selectedDate) {
      setCurrentMonth(
        new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
      );
    }
  }, [selectedDate]);

  // Typed input: only report a date once it is a complete, valid DD-MM-YYYY.
  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const text = e.target.value;
    setInputValue(text);
    const parsed = parseDate(text);
    if (parsed) {
      setSelectedDate(parsed);
      onDateSelect(formatDate(parsed));
    }
  };

  const handleDateSelect = (date: Date): void => {
    const formatted = formatDate(date);
    setSelectedDate(date);
    setInputValue(formatted);
    onDateSelect(formatted);
    setIsCalendarOpen(false);
  };

  const goToPreviousMonth = (): void => {
    setCurrentMonth(
      new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1)
    );
  };

  const goToNextMonth = (): void => {
    setCurrentMonth(
      new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1)
    );
  };

  const renderCalendar = (): React.JSX.Element => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const today = new Date();

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayOfMonth = new Date(year, month, 1).getDay();

    const calendarDays: CalendarDay[][] = [];
    let day = 1;

    for (let i = 0; i < 6; i++) {
      const week: CalendarDay[] = [];
      for (let j = 0; j < 7; j++) {
        if (i === 0 && j < firstDayOfMonth) {
          week.push(null); // Empty day slots before the 1st day of the month
        } else if (day <= daysInMonth) {
          week.push(day);
          day++;
        } else {
          week.push(null);
        }
      }
      calendarDays.push(week);
      if (day > daysInMonth) break;
    }

    const dayClassName = (d: CalendarDay): string => {
      if (!d) return "empty";
      const date = new Date(year, month, d);
      const classes: string[] = [];
      if (isSameDay(date, today)) classes.push("today");
      if (selectedDate && isSameDay(date, selectedDate)) classes.push("selected");
      return classes.join(" ");
    };

    return (
      <div className="calendar-popup">
        <div className="calendar-header">
          <button
            type="button"
            onClick={goToPreviousMonth}
            aria-label="Previous month"
          >
            <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
              <path d="M14 18l1.41-1.41L10.83 12l4.58-4.59L14 6l-6 6z"></path>
            </svg>
          </button>

          <span>{`${currentMonth.toLocaleString("default", {
            month: "long",
          })} ${year}`}</span>
          <button type="button" onClick={goToNextMonth} aria-label="Next month">
            <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
              <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"></path>
            </svg>
          </button>
        </div>
        <table>
          <thead>
            <tr>
              <th>Sun</th>
              <th>Mon</th>
              <th>Tue</th>
              <th>Wed</th>
              <th>Thu</th>
              <th>Fri</th>
              <th>Sat</th>
            </tr>
          </thead>
          <tbody>
            {calendarDays.map((week, index) => (
              <tr key={index}>
                {week.map((d, dayIndex) => (
                  <td
                    key={dayIndex}
                    className={dayClassName(d)}
                    onClick={() =>
                      d && handleDateSelect(new Date(year, month, d))
                    }
                  >
                    {d}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="date-picker" ref={calendarRef}>
      <input
        type="text"
        value={inputValue}
        onChange={handleDateChange}
        onClick={() => setIsCalendarOpen(!isCalendarOpen)}
        className="calendar-input"
        placeholder="DD-MM-YYYY"
      />
      <button
        type="button"
        className="calendar-icon"
        aria-label="Open calendar"
        onClick={() => setIsCalendarOpen(!isCalendarOpen)}
      >
        <svg
          viewBox="0 0 24 24"
          width="24px"
          height="24px"
          fill="currentColor"
          focusable="false"
          aria-hidden="true"
        >
          <path d="M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z"></path>
        </svg>
      </button>
      {isCalendarOpen && renderCalendar()}
    </div>
  );
};

export default DatePicker;
