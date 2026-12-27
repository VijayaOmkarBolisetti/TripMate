import { Logo } from "@/components/layout/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,34rem)]">
      <section className="relative hidden flex-col justify-between bg-primary p-12 text-primary-foreground lg:flex">
        <Logo className="[&_span:first-child]:bg-primary-foreground [&_span:first-child]:text-primary" />
        <div className="max-w-md">
          <h2 className="text-4xl leading-tight font-semibold">Every trip starts with a plan you can actually follow.</h2>
          <p className="mt-4 text-primary-foreground/75">Real places from the map, arranged day by day, with routes, weather, budget and a checklist in one workspace.</p>
        </div>
        <p className="text-xs text-primary-foreground/60">Map data © OpenStreetMap contributors</p>
      </section>
      <section className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Logo className="mb-10 lg:hidden" />
          {children}
        </div>
      </section>
    </main>
  );
}
