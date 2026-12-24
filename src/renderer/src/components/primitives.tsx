import {
  forwardRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes
} from 'react'
import * as SelectPrimitive from '@radix-ui/react-select'
import * as SliderPrimitive from '@radix-ui/react-slider'
import * as SwitchPrimitive from '@radix-ui/react-switch'
import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import { Check, ChevronDown, Loader2, type LucideIcon } from 'lucide-react'
import { cn } from '../lib/cn'

/* ------------------------------------------------------------------ */
/* Tooltip                                                             */
/* ------------------------------------------------------------------ */

export function Tip({
  label,
  children,
  side = 'bottom'
}: {
  label: ReactNode
  children: ReactNode
  side?: 'top' | 'bottom' | 'left' | 'right'
}): JSX.Element {
  if (!label) return <>{children}</>
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={6}
          className="z-[90] rounded-md border border-line/90 bg-raised px-2 py-1 text-[11px] font-medium text-ink shadow-float"
        >
          {label}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  )
}

export function TooltipProvider({ children }: { children: ReactNode }): JSX.Element {
  return (
    <TooltipPrimitive.Provider delayDuration={420} skipDelayDuration={120}>
      {children}
    </TooltipPrimitive.Provider>
  )
}

export function GithubIcon({ className }: { className?: string }): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 .5C5.73.5.5 5.73.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.26 5.68.41.35.78 1.05.78 2.12 0 1.53-.01 2.76-.01 3.14 0 .3.21.67.8.55A11.51 11.51 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5Z" />
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft' | 'success'
type Size = 'xs' | 'sm' | 'md' | 'lg'

const variantClasses: Record<Variant, string> = {
  primary:
    'border border-ink bg-ink text-canvas shadow-[0_10px_26px_-14px_rgb(0_0_0/0.85)] hover:opacity-90',
  secondary:
    'border border-line bg-raised text-ink shadow-sm hover:border-faint/50 hover:bg-stripe',
  ghost: 'border border-transparent bg-transparent text-muted hover:bg-ink/[0.055] hover:text-ink',
  danger: 'border border-neg/30 bg-neg/10 text-neg hover:bg-neg/20',
  soft: 'border border-accent/30 bg-accent/10 text-accent hover:bg-accent/[0.16]',
  success: 'border border-pos/25 bg-pos/10 text-pos hover:bg-pos/[0.16]'
}

const sizeClasses: Record<Size, string> = {
  xs: 'h-7 gap-1.5 rounded-md px-2 text-[11px]',
  sm: 'h-8 gap-1.5 rounded-lg px-2.5 text-[11.5px]',
  md: 'h-9 gap-2 rounded-lg px-3.5 text-[12px]',
  lg: 'h-11 gap-2 rounded-xl px-5 text-[13px]'
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  icon?: ReactNode
  trailing?: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'secondary', size = 'md', loading, icon, trailing, children, disabled, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'btn-press focus-ring inline-flex select-none items-center justify-center whitespace-nowrap font-medium disabled:cursor-not-allowed disabled:opacity-45',
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : icon}
      {children}
      {trailing}
    </button>
  )
})

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  variant?: 'ghost' | 'secondary' | 'danger'
  size?: 'sm' | 'md'
  active?: boolean
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    { label, className, variant = 'ghost', size = 'md', active, children, ...props },
    ref
  ) {
    const button = (
      <button
        ref={ref}
        aria-label={label}
        className={cn(
          'btn-press focus-ring inline-flex shrink-0 items-center justify-center rounded-lg border disabled:opacity-40',
          size === 'sm' ? 'h-7 w-7' : 'h-8 w-8',
          variant === 'ghost' &&
            'border-transparent text-muted hover:bg-ink/[0.06] hover:text-ink',
          variant === 'secondary' &&
            'border-line/80 bg-raised text-muted hover:border-line hover:text-ink',
          variant === 'danger' && 'border-transparent text-muted hover:bg-neg/10 hover:text-neg',
          active && 'border-accent/30 bg-accent/12 text-accent hover:text-accent',
          className
        )}
        {...props}
      >
        {children}
      </button>
    )
    return <Tip label={label}>{button}</Tip>
  }
)

/* ------------------------------------------------------------------ */
/* Surfaces                                                            */
/* ------------------------------------------------------------------ */

export function Panel({
  children,
  className,
  flat
}: {
  children: ReactNode
  className?: string
  flat?: boolean
}): JSX.Element {
  return (
    <div className={cn(flat ? 'rounded-2xl border border-line/70 bg-surface' : 'panel', className)}>
      {children}
    </div>
  )
}

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }): JSX.Element {
  return (
    <div className="mb-2.5 flex items-center justify-between">
      <span className="eyebrow">{children}</span>
      {right}
    </div>
  )
}

export function Badge({
  children,
  tone = 'neutral',
  className
}: {
  children: ReactNode
  tone?: 'neutral' | 'accent' | 'pos' | 'neg' | 'warn' | 'image' | 'audio'
  className?: string
}): JSX.Element {
  const tones = {
    neutral: 'border-line/80 bg-raised text-muted',
    accent: 'border-accent/25 bg-accent/10 text-accent',
    pos: 'border-pos/25 bg-pos/10 text-pos',
    neg: 'border-neg/25 bg-neg/10 text-neg',
    warn: 'border-warn/25 bg-warn/10 text-warn',
    image: 'border-imageaccent/25 bg-imageaccent/10 text-imageaccent',
    audio: 'border-audioaccent/25 bg-audioaccent/10 text-audioaccent'
  }
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center gap-1 rounded-md border px-1.5 text-[10px] font-semibold tracking-wide',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  )
}

export function Kbd({ children }: { children: ReactNode }): JSX.Element {
  return <span className="kbd">{children}</span>
}

export function Spinner({ className }: { className?: string }): JSX.Element {
  return <Loader2 className={cn('h-4 w-4 animate-spin text-muted', className)} />
}

export function ProgressBar({
  value,
  className,
  tone = 'accent',
  indeterminate
}: {
  value: number
  className?: string
  tone?: 'accent' | 'audio' | 'pos'
  indeterminate?: boolean
}): JSX.Element {
  const colors = {
    accent: 'from-accent to-accent/70',
    audio: 'from-audioaccent to-audioaccent/70',
    pos: 'from-pos to-pos/70'
  }
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-stripe/80', className)}>
      {indeterminate ? (
        <div className={cn('h-full w-1/3 animate-[shimmer_1.4s_ease-in-out_infinite] rounded-full bg-gradient-to-r', colors[tone])} />
      ) : (
        <div
          className={cn('h-full rounded-full bg-gradient-to-r transition-[width] duration-300 ease-out', colors[tone])}
          style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }}
        />
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Headers & empty states                                              */
/* ------------------------------------------------------------------ */

export function PageHeader({
  eyebrow,
  title,
  description,
  actions
}: {
  eyebrow?: ReactNode
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
}): JSX.Element {
  return (
    <div className="mb-7 flex items-start justify-between gap-6">
      <div className="min-w-0">
        {eyebrow ? <div className="eyebrow mb-2">{eyebrow}</div> : null}
        <h1 className="title-display text-[28px] font-semibold leading-tight text-ink">{title}</h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-[12.5px] leading-relaxed text-muted">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact
}: {
  icon: LucideIcon
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  compact?: boolean
}): JSX.Element {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center', compact ? 'py-10' : 'py-16')}>
      <div className="relative mb-5">
        <div className="absolute inset-0 scale-[1.8] rounded-full bg-accent/10 blur-2xl" />
        <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-line/80 bg-raised shadow-card">
          <Icon className="h-6 w-6 text-muted" strokeWidth={1.6} />
        </div>
      </div>
      <h3 className="text-[14px] font-semibold text-ink">{title}</h3>
      {description ? (
        <p className="mt-1.5 max-w-sm text-[12px] leading-relaxed text-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}

export function Field({
  label,
  hint,
  children,
  className,
  right
}: {
  label?: ReactNode
  hint?: ReactNode
  children: ReactNode
  className?: string
  right?: ReactNode
}): JSX.Element {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label || right ? (
        <div className="flex items-center justify-between gap-2">
          <label className="text-[11.5px] font-medium text-muted">{label}</label>
          {right}
        </div>
      ) : null}
      {children}
      {hint ? <p className="text-[10.5px] leading-relaxed text-faint">{hint}</p> : null}
    </div>
  )
}

export const inputClass =
  'h-9 w-full rounded-lg border border-line/80 bg-sunken/55 px-3 text-[12.5px] text-ink outline-none transition placeholder:text-faint/65 hover:border-line focus:border-accent/60 focus:ring-2 focus:ring-accent/10 disabled:cursor-not-allowed disabled:opacity-50'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return <input ref={ref} className={cn(inputClass, className)} {...props} />
  }
)

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        className={cn(inputClass, 'h-auto min-h-[72px] resize-none py-2.5 leading-relaxed', className)}
        {...props}
      />
    )
  }
)

/* ------------------------------------------------------------------ */
/* Select                                                              */
/* ------------------------------------------------------------------ */

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export function Select({
  value,
  onValueChange,
  options,
  placeholder,
  disabled,
  className,
  id
}: {
  value: string
  onValueChange: (value: string) => void
  options: SelectOption[]
  placeholder?: string
  disabled?: boolean
  className?: string
  id?: string
}): JSX.Element {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectPrimitive.Trigger
        id={id}
        className={cn(
          inputClass,
          'focus-ring flex items-center justify-between gap-2 text-left data-[placeholder]:text-faint',
          className
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon>
          <ChevronDown className="h-3.5 w-3.5 text-faint" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className="ps-select-content max-h-[300px] min-w-[var(--radix-select-trigger-width)] overflow-hidden"
        >
          <SelectPrimitive.Viewport>
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                className="relative flex h-8 cursor-default select-none items-center rounded-lg px-2 pr-7 text-[12px] text-muted outline-none data-[disabled]:opacity-40 data-[highlighted]:bg-ink/[0.055] data-[highlighted]:text-ink"
              >
                <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="absolute right-2">
                  <Check className="h-3.5 w-3.5 text-accent" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  )
}

/* ------------------------------------------------------------------ */
/* Slider                                                              */
/* ------------------------------------------------------------------ */

export function SliderField({
  label,
  value,
  min,
  max,
  step = 1,
  defaultValue,
  onChange,
  onCommit,
  formatValue,
  disabled,
  hint,
  resetHint
}: {
  label: ReactNode
  value: number
  min: number
  max: number
  step?: number
  defaultValue?: number
  onChange: (value: number) => void
  onCommit?: () => void
  formatValue?: (value: number) => string
  disabled?: boolean
  hint?: ReactNode
  resetHint?: string
}): JSX.Element {
  const canReset = defaultValue !== undefined && !disabled
  return (
    <div className={cn('space-y-2', disabled && 'opacity-50')}>
      <div className="flex items-center justify-between">
        <span
          title={canReset ? resetHint ?? 'Double-click to reset' : undefined}
          onDoubleClick={() => {
            if (!canReset || defaultValue === undefined) return
            onChange(defaultValue)
            onCommit?.()
          }}
          className={cn(
            'text-[11.5px] font-medium text-muted select-none',
            canReset && 'cursor-default hover:text-ink'
          )}
        >
          {label}
        </span>
        <span className="font-mono text-[11px] tabular-nums text-muted">
          {formatValue ? formatValue(value) : value > 0 ? `+${value}` : value}
        </span>
      </div>
      <SliderPrimitive.Root
        className="relative flex h-4 w-full touch-none select-none items-center"
        value={[value]}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onValueChange={([next]) => onChange(next)}
        onValueCommit={() => onCommit?.()}
      >
        <SliderPrimitive.Track className="relative h-[3px] w-full grow overflow-hidden rounded-full bg-stripe">
          <SliderPrimitive.Range className="absolute h-full rounded-full bg-accent" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb className="focus-ring block h-3.5 w-3.5 rounded-full border border-black/25 bg-ink shadow-[0_0_0_2px_rgb(var(--c-surface)),0_1px_5px_rgb(0_0_0/0.5)] transition hover:scale-110" />
      </SliderPrimitive.Root>
      {hint ? <p className="text-[10.5px] leading-relaxed text-faint">{hint}</p> : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Switch & segmented control                                          */
/* ------------------------------------------------------------------ */

export function Switch({
  checked,
  onCheckedChange,
  disabled,
  id
}: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
  id?: string
}): JSX.Element {
  return (
    <SwitchPrimitive.Root
      id={id}
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      className={cn(
        'focus-ring relative h-[18px] w-[32px] shrink-0 rounded-full border transition-colors data-[state=checked]:border-accent/50 data-[state=checked]:bg-accent data-[state=unchecked]:border-line data-[state=unchecked]:bg-stripe disabled:opacity-40'
      )}
    >
      <SwitchPrimitive.Thumb className="block h-3 w-3 translate-x-[2px] rounded-full bg-ink shadow-sm transition-transform data-[state=checked]:translate-x-[16px] data-[state=checked]:bg-canvas" />
    </SwitchPrimitive.Root>
  )
}

export function SwitchRow({
  label,
  description,
  checked,
  onCheckedChange,
  disabled
}: {
  label: ReactNode
  description?: ReactNode
  checked: boolean
  onCheckedChange: (value: boolean) => void
  disabled?: boolean
}): JSX.Element {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div className="min-w-0">
        <div className="text-[12px] font-medium text-ink">{label}</div>
        {description ? (
          <div className="mt-0.5 text-[10.5px] leading-relaxed text-faint">{description}</div>
        ) : null}
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} />
    </div>
  )
}

export interface SegmentOption<T extends string> {
  value: T
  label: ReactNode
  icon?: ReactNode
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  className,
  fullWidth,
  size = 'md'
}: {
  value: T
  onChange: (value: T) => void
  options: SegmentOption<T>[]
  className?: string
  fullWidth?: boolean
  size?: 'sm' | 'md'
}): JSX.Element {
  return (
    <div
      className={cn(
        'inline-flex rounded-lg border border-line/70 bg-sunken p-0.5',
        fullWidth && 'flex w-full',
        className
      )}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={cn(
              'btn-press focus-ring inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium [&>svg]:shrink-0',
              size === 'sm' ? 'h-7 px-2 text-[10.5px]' : 'h-7 px-2.5 text-[11px]',
              fullWidth && 'flex-1',
              active
                ? 'bg-raised text-ink shadow-sm ring-1 ring-line'
                : 'text-muted hover:text-ink'
            )}
          >
            {option.icon}
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function Tabs<T extends string>({
  value,
  onChange,
  tabs,
  className
}: {
  value: T
  onChange: (value: T) => void
  tabs: { value: T; label: ReactNode; icon?: ReactNode; count?: number }[]
  className?: string
}): JSX.Element {
  return (
    <div
      className={cn(
        'flex items-center gap-0.5 overflow-x-auto border-b border-line/60 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className
      )}
    >
      {tabs.map((tab) => {
        const active = tab.value === value
        return (
          <button
            key={tab.value}
            type="button"
            onClick={() => onChange(tab.value)}
            className={cn(
              'relative flex h-9 shrink-0 items-center gap-1 whitespace-nowrap px-2 text-[11px] font-medium transition-colors [&>svg]:shrink-0',
              active ? 'text-ink' : 'text-muted hover:text-ink'
            )}
          >
            {tab.icon}
            {tab.label}
            {typeof tab.count === 'number' ? (
              <span className="rounded bg-ink/5 px-1 font-mono text-[10px] text-faint">{tab.count}</span>
            ) : null}
            {active ? (
              <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent" />
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
