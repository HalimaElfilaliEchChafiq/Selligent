/** @jsxImportSource preact */
import { h } from 'preact';
import { useRef, useCallback } from 'preact/hooks';

interface Props {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onTyping: () => void;
  disabled: boolean;
  placeholder: string;
}

export function InputBar({ value, onChange, onSend, onTyping, disabled, placeholder }: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const autoResize = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  }, []);

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!disabled && value.trim()) onSend();
    }
  };

  const handleInput = (e: Event) => {
    const val = (e.target as HTMLTextAreaElement).value;
    onChange(val);
    autoResize();
    onTyping();
  };

  return (
    <div class="slg-input-bar">
      <textarea
        ref={textareaRef}
        class="slg-textarea"
        rows={1}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onInput={handleInput}
        onKeyDown={handleKeyDown}
      />
      <button
        class="slg-send-btn"
        disabled={disabled || !value.trim()}
        onClick={onSend}
        aria-label="Send message"
      >
        <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
        </svg>
      </button>
    </div>
  );
}
