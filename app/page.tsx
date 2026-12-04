import { GifExporter } from '@/components/paragon/gif-exporter'
import { ParagonCanvas } from '@/components/paragon/paragon-canvas'

export default function Page() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex items-center justify-between px-6 py-5 md:px-10">
        <div className="size-10">
          <ParagonCanvas samples={140} label="Paragon Tech" />
        </div>
        <span className="font-mono text-xs uppercase tracking-[0.3em] text-muted-foreground">Identity · 2026</span>
      </header>

      <main className="flex flex-1 flex-col">
        <section
          aria-labelledby="wordmark"
          className="flex min-h-[78vh] flex-col items-center justify-center px-6 pb-16"
        >
          <div className="aspect-square w-full max-w-5xl">
            <ParagonCanvas infinityText />
          </div>
          <h1
            id="wordmark"
            className="-mt-4 font-display text-4xl font-extrabold uppercase tracking-[0.12em] text-balance text-center sm:-mt-8 sm:text-6xl lg:-mt-12 lg:text-7xl"
          >
            Paragon Tech
          </h1>
        </section>

        <section
          aria-labelledby="email-avatar"
          className="flex flex-col gap-12 border-t border-border px-6 py-16 md:px-10 lg:flex-row lg:items-center lg:gap-20"
        >
          <div className="aspect-square w-full max-w-md self-center border border-border lg:self-auto">
              <ParagonCanvas variant="lockup" samples={300} infinityText />
          </div>

          <div className="flex max-w-xl flex-col gap-10">
            <div className="flex flex-col gap-4">
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-muted-foreground">Email · 1:1</p>
              <h2 id="email-avatar" className="font-display text-3xl font-bold uppercase tracking-[0.06em] text-balance">
                Animated profile picture
              </h2>
              <p className="leading-relaxed text-muted-foreground text-pretty">
                The full lockup in a square loop. Rendered frame by frame from the same engine you see here, so the
                motion lands exactly where it ends and starts again.
              </p>
            </div>

            <div className="flex items-end gap-6">
              <figure className="flex flex-col gap-3">
                <div className="size-12 overflow-hidden rounded-full border border-border">
                  <ParagonCanvas variant="lockup" samples={140} infinityText />
                </div>
                <figcaption className="font-mono text-xs text-muted-foreground">48</figcaption>
              </figure>
              <figure className="flex flex-col gap-3">
                <div className="size-24 overflow-hidden rounded-full border border-border">
                  <ParagonCanvas variant="lockup" samples={200} infinityText />
                </div>
                <figcaption className="font-mono text-xs text-muted-foreground">96</figcaption>
              </figure>
              <figure className="flex flex-col gap-3">
                <div className="size-24 border border-border">
                  <ParagonCanvas variant="lockup" samples={200} infinityText />
                </div>
                <figcaption className="font-mono text-xs text-muted-foreground">96 square</figcaption>
              </figure>
            </div>

            <GifExporter />
          </div>
        </section>
      </main>
    </div>
  )
}
