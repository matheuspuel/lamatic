import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react"

const cx = (...classes: Array<string | false | null | undefined>) => classes.filter(Boolean).join(" ")

export const Button = ({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" }) => (
  <button
    {...props}
    className={cx(
      "inline-flex items-center justify-center rounded-md px-3 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
      variant === "primary" && "bg-indigo-600 text-white hover:bg-indigo-500",
      variant === "secondary" && "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
      variant === "danger" && "border border-red-200 bg-white text-red-600 hover:bg-red-50",
      className
    )}
  />
)

export const Input = ({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) => (
  <input
    {...props}
    className={cx(
      "block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500",
      className
    )}
  />
)

export const Select = ({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select
    {...props}
    className={cx(
      "block rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none",
      className
    )}
  />
)

export const Label = ({ children, htmlFor }: { children: ReactNode; htmlFor: string }) => (
  <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-slate-700">
    {children}
  </label>
)

export const Card = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cx("rounded-lg border border-slate-200 bg-white p-6 shadow-sm", className)}>{children}</div>
)

export const ErrorText = ({ error }: { error: string | null | undefined }) =>
  error ? (
    <p role="alert" className="text-sm text-red-600">
      {error}
    </p>
  ) : null

export const CodeBlock = ({ children, testId }: { children: string; testId?: string }) => (
  <pre
    data-testid={testId}
    className="overflow-x-auto rounded-md bg-slate-900 p-4 text-xs leading-relaxed text-slate-100"
  >
    <code>{children}</code>
  </pre>
)
