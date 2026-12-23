/** Made by the enrollment page, or nothing if it can't be one. */
export const readCheckoutId = (value: unknown): string | undefined =>
    typeof value === 'string' && /^[\w-]{10,60}$/.test(value)
        ? value
        : undefined;
