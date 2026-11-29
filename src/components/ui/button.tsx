import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  children: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  children,
  className = '',
  disabled,
  ...props
}) => {
  const baseStyles = 'inline-flex shrink-0 items-center justify-center whitespace-nowrap [&>svg]:shrink-0 font-medium rounded-lg transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-(--pm-recessed-bg) disabled:opacity-50 disabled:cursor-not-allowed';
  
  const variants = {
    primary: 'bg-(--pm-primary-button-bg) hover:bg-(--pm-primary-button-hover) text-(color:--pm-solid-button-text) focus:ring-(--pm-control-blue)',
    secondary: 'bg-(--pm-secondary-button-bg) hover:bg-(--pm-secondary-button-hover) text-(color:--pm-text-strong) focus:ring-(--pm-control-neutral)',
    ghost: 'bg-transparent hover:bg-(--pm-neutral-tint) text-(color:--pm-text-secondary) focus:ring-(--pm-control-neutral)',
    danger: 'bg-(--pm-danger-button-bg) hover:bg-(--pm-danger-button-hover) text-(color:--pm-solid-button-text) focus:ring-(--pm-control-danger)',
  };
  
  const sizes = {
    sm: 'px-3 py-1.5 text-sm gap-1.5',
    md: 'px-4 py-2 text-sm gap-2',
    lg: 'px-6 py-3 text-base gap-2',
  };
  
  return (
    <button
      className={`${baseStyles} ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
};
