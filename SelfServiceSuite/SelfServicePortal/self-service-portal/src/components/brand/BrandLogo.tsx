import { brand } from '@/config/brand'
import { cn } from '@/lib/utils'

type BrandLogoVariant = 'login' | 'auth' | 'topbar' | 'sidebar' | 'mobile'

const variantClass: Record<BrandLogoVariant, string> = {
  login: 'h-20 w-20 text-3xl shadow-2xl ring-4 ring-white/25 sm:h-24 sm:w-24 sm:text-4xl',
  auth: 'h-14 w-14 text-xl',
  topbar: 'h-9 w-9 text-sm',
  sidebar: 'h-full w-full text-base ring-2 ring-white/25',
  mobile: 'h-10 w-10 text-sm ring-2 ring-white/25',
}

/** Hijra Bank monogram badge (the bank has no image logo in the portal). */
export function BrandLogo({
  variant,
  className,
}: {
  variant: BrandLogoVariant
  className?: string
}) {
  return (
    <span
      role="img"
      aria-label={brand.company}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full bg-gradient-to-br from-[var(--portal-navy)] to-[var(--portal-orange)] font-bold tracking-tight text-white shadow-lg',
        variantClass[variant],
        className,
      )}
    >
      {brand.monogram}
    </span>
  )
}
