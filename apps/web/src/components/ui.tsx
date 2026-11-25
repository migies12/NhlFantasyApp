/** Small shared styles so pages stay consistent. The real rules live in globals.css. */
export const inputCls = "ctl w-full";
export const btnCls = "btn";
export const primaryBtnCls = "btn btn-primary";
export const dangerBtnCls = "btn btn-danger";
export const smallBtnCls = "btn btn-sm";
export const cardCls = "panel";

export function FormError({ error }: { error?: string | null }) {
  return error ? <p role="alert" className="text-sm text-[var(--red)]">{error}</p> : null;
}
