import { forwardRef, InputHTMLAttributes, TextareaHTMLAttributes, SelectHTMLAttributes } from "react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

const cn = (...inputs: any[]) => twMerge(clsx(inputs));

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, helperText, id, ...props }, ref) => {
    const inputId = id || label?.toLowerCase().replace(/\s+/g, "-");
    
    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-[#a0a0b0] mb-1.5">
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cn("w-full px-4 py-3 rounded-lg transition-all duration-200 bg-[#1a1a2e] border text-white placeholder-[#6b6b80]", error ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : "border-[#2a2a4a] hover:border-[#3a3a5a] focus:border-[#e94560] focus:ring-[#e94560]/20", className)}
          aria-invalid={error ? "true" : "false"}
          aria-describedby={error ? inputId + "-error" : helperText ? inputId + "-helper" : undefined}
          {...props}
        />
        {error && (
          <p id={inputId + "-error"} className="mt-1.5 text-sm text-red-400" role="alert">{error}</p>
        )}
        {helperText && !error && (
          <p id={inputId + "-helper"} className="mt-1.5 text-sm text-[#6b6b80]">{helperText}</p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, helperText, id, ...props }, ref) => {
    const inputId = id || label?.toLowerCase().replace(/\s+/g, "-");
    
    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-[#a0a0b0] mb-1.5">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={inputId}
          className={cn("w-full px-4 py-3 rounded-lg transition-all duration-200 bg-[#1a1a2e] border text-white placeholder-[#6b6b80] resize-y min-h-[100px]", error ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : "border-[#2a2a4a] hover:border-[#3a3a5a] focus:border-[#e94560] focus:ring-[#e94560]/20", className)}
          aria-invalid={error ? "true" : "false"}
          aria-describedby={error ? inputId + "-error" : helperText ? inputId + "-helper" : undefined}
          {...props}
        />
        {error && (
          <p id={inputId + "-error"} className="mt-1.5 text-sm text-red-400" role="alert">{error}</p>
        )}
        {helperText && !error && (
          <p id={inputId + "-helper"} className="mt-1.5 text-sm text-[#6b6b80]">{helperText}</p>
        )}
      </div>
    );
  }
);

Textarea.displayName = "Textarea";

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helperText?: string;
  options: Array<{ value: string; label: string }>;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, error, helperText, id, options, ...props }, ref) => {
    const selectId = id || label?.toLowerCase().replace(/\s+/g, "-");
    
    return (
      <div className="w-full">
        {label && (
          <label htmlFor={selectId} className="block text-sm font-medium text-[#a0a0b0] mb-1.5">
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={selectId}
          className={cn("w-full px-4 py-3 rounded-lg transition-all duration-200 bg-[#1a1a2e] border text-white appearance-none bg-no-repeat bg-right pr-10", "bg-[url(data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3E%3Cpath stroke='%23a0a0b0' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3E%3C/svg%3E)]", "bg-[length:16px_16px] bg-[right_0.75rem_center]", error ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : "border-[#2a2a4a] hover:border-[#3a3a5a] focus:border-[#e94560] focus:ring-[#e94560]/20", className)}
          aria-invalid={error ? "true" : "false"}
          aria-describedby={error ? selectId + "-error" : helperText ? selectId + "-helper" : undefined}
          {...props}
        >
          {options.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        {error && (
          <p id={selectId + "-error"} className="mt-1.5 text-sm text-red-400" role="alert">{error}</p>
        )}
        {helperText && !error && (
          <p id={selectId + "-helper"} className="mt-1.5 text-sm text-[#6b6b80]">{helperText}</p>
        )}
      </div>
    );
  }
);

Select.displayName = "Select";
