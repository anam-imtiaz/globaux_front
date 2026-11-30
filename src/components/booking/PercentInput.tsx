'use client'

import React from 'react'
import { sanitizePercentInput } from '@/lib/percent'

export default function PercentInput({
  value, onChange, className, ...rest
}: {
  value: string
  onChange: (v: string) => void
  className: string
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>) {
  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      className={className}
      value={value}
      onChange={e => onChange(sanitizePercentInput(e.target.value))}
    />
  )
}
