import React, { ChangeEvent, FocusEvent, useId, useState } from "react";
import "./Input.css";

interface Validator {
  minLength?: number;
  maxLength?: number;
  email?: boolean;
  numeric?: boolean;
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  placeholder?: string;
  required?: boolean;
  label?: string;
  validator?: Validator;
  floatinglabel?: boolean;
  onValidityChange?: (isValid: boolean) => void;
}

const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

const getValidationError = (
  value: string,
  validator: Validator,
  required?: boolean
): string => {
  if (required && value.trim() === "") return "This field is required.";
  if (value === "") return "";
  if (validator.minLength && value.length < validator.minLength) {
    return `Minimum ${validator.minLength} characters required`;
  }
  if (validator.maxLength && value.length > validator.maxLength) {
    return `Maximum ${validator.maxLength} characters allowed`;
  }
  if (validator.email && !emailRegex.test(value)) {
    return "Invalid email address";
  }
  if (validator.numeric && !/^\d+$/.test(value)) {
    return "Only numeric values are allowed";
  }
  return "";
};

const Input = ({
  label,
  onChange,
  onBlur,
  onFocus,
  placeholder,
  validator = {},
  floatinglabel,
  onValidityChange,
  value: valueProp,
  defaultValue,
  className,
  id: idProp,
  ...props
}: InputProps) => {
  const generatedId = useId();
  const id = idProp ?? generatedId;
  const errorId = `${id}-error`;

  const isControlled = valueProp !== undefined;
  const [internalValue, setInternalValue] = useState<string>(
    defaultValue !== undefined ? String(defaultValue) : ""
  );
  const value = isControlled ? String(valueProp ?? "") : internalValue;

  const [error, setError] = useState<string>("");
  const [isFocused, setIsFocused] = useState(false);
  const isValid = error === "";

  const shouldValidate = Object.keys(validator).length > 0 || props.required;

  const validateField = (currentValue: string) => {
    if (!shouldValidate) return;
    const message = getValidationError(currentValue, validator, props.required);
    setError(message);
    onValidityChange?.(message === "");
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    if (!isControlled) setInternalValue(newValue);
    onChange?.(e);
    validateField(newValue);
  };

  const handleFocus = (e: FocusEvent<HTMLInputElement>) => {
    setIsFocused(true);
    onFocus?.(e);
  };

  const handleBlur = (e: FocusEvent<HTMLInputElement>) => {
    validateField(value);
    setIsFocused(false);
    onBlur?.(e);
  };

  const inputClassName = ["input-field", !isValid ? "invalid" : "", className]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="input-wrapper">
      <div className={`input-wrapper ${isFocused || value ? "focused" : ""}`}>
        {label && !floatinglabel && <label htmlFor={id}>{label}</label>}
        <input
          name={label}
          type="text"
          {...props}
          id={id}
          placeholder={floatinglabel ? "" : placeholder}
          value={value}
          onChange={handleChange}
          onBlur={handleBlur}
          onFocus={handleFocus}
          aria-invalid={!isValid || undefined}
          aria-describedby={error ? errorId : props["aria-describedby"]}
          className={inputClassName}
        />
        {floatinglabel && (
          <label
            htmlFor={id}
            className={`floating-label ${!isValid ? "invalid" : ""}`}
          >
            {label} {props.required && <sup>*</sup>}
          </label>
        )}
        {error && (
          <div id={errorId} className="error-text" role="alert">
            {error}
          </div>
        )}
      </div>
    </div>
  );
};

export default Input;
