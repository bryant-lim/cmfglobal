import { inputClass, labelClass } from "./auth-card";

export default function NewPasswordFields() {
  return (
    <>
      <label className={labelClass}>
        New password
        <input name="password" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
      </label>
      <label className={labelClass}>
        Repeat new password
        <input name="confirm" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
      </label>
    </>
  );
}
