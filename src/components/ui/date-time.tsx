"use client";

import { useRef, useState } from "react";
import {
  isDateValue,
  isoToUk,
  isTimeValue,
  readDateInput,
  readTimeInput,
} from "@/lib/date-input";
import { cn } from "@/lib/utils";
import { inputClass } from "./field";

const selectOnEntry = {
  onFocus: (e: React.FocusEvent<HTMLInputElement>) => e.currentTarget.select(),
  onMouseDown: (e: React.MouseEvent<HTMLInputElement>) => {
    if (document.activeElement === e.currentTarget) return;
    e.preventDefault();
    e.currentTarget.focus();
  },
};

type Props = {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
};

export function DateInput({ value, onChange, required, disabled }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const [touched, setTouched] = useState(false);
  const valid = isDateValue(value);

  return (
    <span className="relative block">
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="дд.мм.рррр"
        className={cn(inputClass, "pr-12 disabled:opacity-60")}
        required={required}
        disabled={disabled}
        aria-invalid={touched && value !== "" && !valid ? true : undefined}
        value={isoToUk(value)}
        onChange={(e) => onChange(readDateInput(e.target.value))}
        onBlur={() => setTouched(true)}
        {...selectOnEntry}
      />
      <input
        ref={picker}
        type="date"
        lang="uk"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        value={valid ? value : ""}
        onChange={(e) => {
          if (e.target.value) onChange(e.target.value);
        }}
        className="pointer-events-none absolute right-0 bottom-0 size-px opacity-0"
      />
      <button
        type="button"
        aria-label="Відкрити календар"
        disabled={disabled}
        onClick={() => picker.current?.showPicker()}
        className="text-ink-muted hover:text-ink absolute top-1/2 right-1 flex size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg disabled:cursor-default disabled:opacity-50"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 5h16v16H4zM4 10h16M8 3v4M16 3v4" />
        </svg>
      </button>
    </span>
  );
}

export function TimeInput({ value, onChange, required, disabled }: Props) {
  const [touched, setTouched] = useState(false);
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="гг:хх"
      className={cn(inputClass, "disabled:opacity-60")}
      required={required}
      disabled={disabled}
      aria-invalid={
        touched && value !== "" && !isTimeValue(value) ? true : undefined
      }
      value={value}
      onChange={(e) => onChange(readTimeInput(e.target.value))}
      onBlur={() => setTouched(true)}
      {...selectOnEntry}
    />
  );
}
