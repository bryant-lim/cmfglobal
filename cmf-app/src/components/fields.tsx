import { COUNTRIES } from "@/lib/countries";
import { inputClass, labelClass } from "./auth-card";

type Props = React.InputHTMLAttributes<HTMLInputElement> & { label: string };

export function Field({ label, className = "", required = true, ...props }: Props) {
  return (
    <label className={`${labelClass} ${className}`}>
      {label}{required && " *"}
      <input {...props} required={required} className={`${inputClass} bg-white read-only:bg-neutral-100`} />
    </label>
  );
}

export function Select({ label, options, className = "", ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; options: [string, string][] }) {
  return (
    <label className={`${labelClass} ${className}`}>
      {label} *
      <select required {...props} className={`${inputClass} bg-white`}>
        <option value="">—</option>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );
}

export const countryOptions: [string, string][] = COUNTRIES.map((c) => [c.name, c.name]);
export const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <fieldset className="rounded-xl border border-neutral-200 bg-white p-5">
    <legend className="px-1 font-semibold">{title}</legend>
    <div className="grid gap-4 sm:grid-cols-2">{children}</div>
  </fieldset>
);
