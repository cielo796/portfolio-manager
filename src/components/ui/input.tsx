import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  className = '',
  id,
  ...props
}) => {
  const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');
  
  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-(color:--pm-text-secondary)"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`
          w-full px-4 py-2.5 
          bg-(--pm-card-bg) border border-(--pm-field-border-soft)
          rounded-lg text-(color:--pm-text-strong) placeholder-(--pm-text-tertiary)
          focus:outline-none focus:ring-2 focus:ring-(--pm-field-focus) focus:border-(--pm-field-focus)
          transition-all duration-200
          disabled:opacity-50 disabled:cursor-not-allowed
          ${error ? 'border-(--pm-control-danger-soft) focus:ring-[var(--pm-control-danger-soft)]' : ''}
          ${className}
        `}
        {...props}
      />
      {error && (
        <p className="text-sm text-(color:--pm-status-error)">{error}</p>
      )}
    </div>
  );
};

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options: { value: string; label: string }[];
}

export const Select: React.FC<SelectProps> = ({
  label,
  error,
  options,
  className = '',
  id,
  ...props
}) => {
  const selectId = id || label?.toLowerCase().replace(/\s+/g, '-');
  
  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={selectId}
          className="block text-sm font-medium text-(color:--pm-text-secondary)"
        >
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`
          w-full px-4 py-2.5 
          bg-(--pm-card-bg) border border-(--pm-field-border-soft)
          rounded-lg text-(color:--pm-text-strong)
          focus:outline-none focus:ring-2 focus:ring-(--pm-field-focus) focus:border-(--pm-field-focus)
          transition-all duration-200
          disabled:opacity-50 disabled:cursor-not-allowed
          ${error ? 'border-(--pm-control-danger-soft) focus:ring-[var(--pm-control-danger-soft)]' : ''}
          ${className}
        `}
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p className="text-sm text-(color:--pm-status-error)">{error}</p>
      )}
    </div>
  );
};
