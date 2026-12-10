export const toLatinDigits = (value: unknown): string => String(value ?? '').replace(/[٠-٩۰-۹]/g, digit => {
  const code = digit.charCodeAt(0);
  return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
});

// Display Arabic-Indic digits; normalize both Arabic and Western input to Latin digits internally.
export const toArabicDigits = (value: unknown): string =>
  toLatinDigits(value).replace(/[0-9]/g, digit => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]);

export const normalizeDigitText = (value: unknown): string =>
  toLatinDigits(value).normalize('NFKC').toLocaleLowerCase();
