import { HTMLAttributes, ReactNode } from 'react'

interface Props extends HTMLAttributes<HTMLDivElement> {
  variant?: 'solid' | 'glass' | 'ai'
  hover?: boolean
  children: ReactNode
}

export function Card({
  variant = 'solid',
  hover = false,
  className = '',
  children,
  ...rest
}: Props) {
  const base = variant === 'glass' ? 'card-glass' : 'card'
  const ai = variant === 'ai' ? 'ai-border' : ''
  const h = hover ? 'card-hover' : ''
  return (
    <div className={`${base} ${ai} ${h} ${className}`} {...rest}>
      {children}
    </div>
  )
}
