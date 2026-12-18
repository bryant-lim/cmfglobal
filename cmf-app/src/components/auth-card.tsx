export const inputClass = "mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 outline-none focus:border-[#E63946]";
export const buttonClass = "w-full rounded-lg bg-neutral-900 py-2.5 text-sm font-semibold text-white hover:bg-[#E63946] disabled:opacity-60";
export const labelClass = "block text-sm font-medium text-neutral-700";

export default function AuthCard({ subtitle, children }: { subtitle: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen flex items-center justify-center bg-neutral-50 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm border border-neutral-200">
        <h1 className="text-2xl font-bold text-neutral-900">
          CMF Global<span className="text-[#E63946]">.</span>
        </h1>
        <p className="mt-1 text-sm text-neutral-500">{subtitle}</p>
        {children}
      </div>
    </main>
  );
}
