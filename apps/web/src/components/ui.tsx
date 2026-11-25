/** Small shared form styles so pages stay consistent. */
export const inputCls = "w-full rounded border border-[var(--grid)] bg-transparent px-2 py-1.5 text-sm";
export const btnCls = "rounded border border-[var(--grid)] px-3 py-1.5 text-sm hover:border-[var(--text-secondary)] disabled:opacity-50";
export const primaryBtnCls = "rounded bg-[var(--series-1)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50";
export const cardCls = "rounded-lg border border-[var(--grid)] p-4";

export function FormError({ error }: { error?: string | null }) {
  return error ? <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p> : null;
}
