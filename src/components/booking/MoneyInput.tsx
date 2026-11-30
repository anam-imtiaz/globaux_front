'use client'

import React, { useState } from 'react'
import { sanitizeMoneyInput, formatMoneyDisplay } from '@/lib/money'

export default function MoneyInput({
  value, onChange, className, ...rest
}: {
  value: string
  onChange: (v: string) => void
  className: string
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>) {
  const [focused, setFocused] = useState(false)
  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      className={className}
      value={focused ? value : formatMoneyDisplay(value)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onChange={e => onChange(sanitizeMoneyInput(e.target.value))}
    />
  )
}
