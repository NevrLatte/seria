import { Logo } from "@/components/ui/icon";

/** Ekrany publiczne: po lewej hasło marki (desktop), po prawej formularz (makieta str. 3 / 12). */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh grid lg:grid-cols-[minmax(0,672px)_1fr] bg-surface">
      <aside className="hidden lg:flex flex-col justify-between px-14 py-14 border-r border-line">
        <Logo size={26} />
        <div>
          <p className="h-display text-[76px] leading-[0.92]">
            Każda seria
            <br />
            się <span className="text-lime">liczy.</span>
          </p>
          <p className="mt-5 text-[17px] text-ink/85 max-w-[440px] leading-relaxed">
            Zapisuj treningi siłowe, korzystaj z gotowych planów i patrz, jak rosną Twoje ciężary.
          </p>
        </div>
        <ul className="grid grid-cols-3 gap-4">
          {[
            ["Baza ćwiczeń", "z opisem techniki"],
            ["Gotowe plany", "od FBW po PPL"],
            ["Wykresy postępu", "1RM, objętość, rekordy"],
          ].map(([a, b], i) => (
            <li key={a} className={`border-t-2 pt-4 ${i === 0 ? "border-lime" : "border-line-strong"}`}>
              <p className="font-semibold text-[15px]">{a}</p>
              <p className="text-muted text-[14px] mt-1">{b}</p>
            </li>
          ))}
        </ul>
      </aside>
      <main
        id="tresc"
        className="flex flex-col px-5 py-8 sm:px-10 lg:items-center lg:justify-center safe-top safe-bottom"
      >
        <div className="w-full max-w-[400px] mx-auto flex flex-col flex-1 lg:flex-none">{children}</div>
      </main>
    </div>
  );
}
