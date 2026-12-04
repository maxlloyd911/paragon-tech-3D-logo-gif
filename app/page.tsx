import { AvatarExporter } from '@/components/prism/avatar-exporter'
import { HeroLogo } from '@/components/prism/hero-logo'
import { PrismLogo } from '@/components/prism/prism-logo'

export default function Page() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex items-center justify-between border-b border-border px-6 py-4 md:px-10">
        <div className="flex items-center gap-4">
          <div className="size-10">
            <PrismLogo speed={1} />
          </div>
          <span className="text-xs font-medium uppercase tracking-[0.5em]">Paragon Tech</span>
        </div>
        <span className="hidden text-xs uppercase tracking-[0.3em] text-muted-foreground sm:block">
          Identity system
        </span>
      </header>

      <main className="grid flex-1 lg:grid-cols-2">
        <section
          aria-labelledby="website-version"
          className="flex flex-col gap-10 border-b border-border px-6 py-12 md:px-10 lg:border-r lg:border-b-0"
        >
          <div className="flex flex-col gap-2">
            <h1 id="website-version" className="text-xs uppercase tracking-[0.3em] text-muted-foreground">
              Website · Signature
            </h1>
          </div>
          <div className="flex flex-1 items-center justify-center">
            <HeroLogo />
          </div>
        </section>

        <section aria-labelledby="email-version" className="flex flex-col gap-10 px-6 py-12 md:px-10">
          <h2 id="email-version" className="text-xs uppercase tracking-[0.3em] text-muted-foreground">
            Email · Animated avatar · 1:1
          </h2>
          <div className="flex flex-1 items-center justify-center">
            <div className="w-full">
              <AvatarExporter />
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
