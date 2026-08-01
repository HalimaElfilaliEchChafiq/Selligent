'use client';

import { useState, useEffect } from 'react';

/**
 * Debounces a value by the given delay in milliseconds.
 * Useful for deferring search API calls while the user is still typing.
 */
export function useDebounce<T>(value: T, delay: number = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}
