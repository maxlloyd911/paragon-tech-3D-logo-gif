import { PrismLogo } from '@/components/prism/prism-logo'

export function HeroLogo() {
  return (
    <div className="flex w-full flex-col items-center gap-10">
      <div className="aspect-square w-full max-w-[520px]">
        <PrismLogo speed={1} />
      </div>
      <h2 className="text-center text-sm font-medium uppercase tracking-[0.6em] pl-[0.6em] text-foreground md:text-base">
        Paragon Tech
      </h2>
    </div>
  )
}
