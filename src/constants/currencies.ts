export interface CurrencyInfo {
  code: string;
  name: string;
}

/** Common travel currencies, shown first in pickers. The converter accepts any code the provider supports. */
export const CURRENCIES: CurrencyInfo[] = [
  { code: "INR", name: "Indian Rupee" },
  { code: "USD", name: "US Dollar" },
  { code: "EUR", name: "Euro" },
  { code: "GBP", name: "British Pound" },
  { code: "AED", name: "UAE Dirham" },
  { code: "THB", name: "Thai Baht" },
  { code: "SGD", name: "Singapore Dollar" },
  { code: "JPY", name: "Japanese Yen" },
  { code: "AUD", name: "Australian Dollar" },
  { code: "CAD", name: "Canadian Dollar" },
  { code: "CHF", name: "Swiss Franc" },
  { code: "CNY", name: "Chinese Yuan" },
  { code: "HKD", name: "Hong Kong Dollar" },
  { code: "IDR", name: "Indonesian Rupiah" },
  { code: "MYR", name: "Malaysian Ringgit" },
  { code: "VND", name: "Vietnamese Dong" },
  { code: "LKR", name: "Sri Lankan Rupee" },
  { code: "NPR", name: "Nepalese Rupee" },
  { code: "BTN", name: "Bhutanese Ngultrum" },
  { code: "MVR", name: "Maldivian Rufiyaa" },
  { code: "KRW", name: "South Korean Won" },
  { code: "NZD", name: "New Zealand Dollar" },
  { code: "ZAR", name: "South African Rand" },
  { code: "TRY", name: "Turkish Lira" },
  { code: "EGP", name: "Egyptian Pound" },
  { code: "SAR", name: "Saudi Riyal" },
  { code: "QAR", name: "Qatari Riyal" },
  { code: "MXN", name: "Mexican Peso" },
  { code: "BRL", name: "Brazilian Real" },
  { code: "SEK", name: "Swedish Krona" },
  { code: "NOK", name: "Norwegian Krone" },
  { code: "DKK", name: "Danish Krone" },
  { code: "PLN", name: "Polish Zloty" },
  { code: "CZK", name: "Czech Koruna" },
  { code: "HUF", name: "Hungarian Forint" },
  { code: "ISK", name: "Icelandic Króna" },
  { code: "PHP", name: "Philippine Peso" },
  { code: "KHR", name: "Cambodian Riel" },
  { code: "MAD", name: "Moroccan Dirham" },
  { code: "KES", name: "Kenyan Shilling" },
  { code: "TZS", name: "Tanzanian Shilling" },
  { code: "MUR", name: "Mauritian Rupee" },
  { code: "GEL", name: "Georgian Lari" },
  { code: "BDT", name: "Bangladeshi Taka" },
  { code: "PKR", name: "Pakistani Rupee" },
];

const EUROZONE = ["AT", "BE", "BG", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES", "MC", "SM", "VA", "AD", "ME", "XK"];

const COUNTRY_CURRENCY: Record<string, string> = {
  IN: "INR", US: "USD", GB: "GBP", AE: "AED", TH: "THB", SG: "SGD", JP: "JPY", AU: "AUD", CA: "CAD", CH: "CHF",
  LI: "CHF", CN: "CNY", HK: "HKD", MO: "MOP", TW: "TWD", ID: "IDR", MY: "MYR", VN: "VND", LK: "LKR", NP: "NPR",
  BT: "BTN", MV: "MVR", KR: "KRW", NZ: "NZD", ZA: "ZAR", TR: "TRY", EG: "EGP", SA: "SAR", QA: "QAR", OM: "OMR",
  BH: "BHD", KW: "KWD", JO: "JOD", IL: "ILS", MX: "MXN", BR: "BRL", AR: "ARS", CL: "CLP", CO: "COP", PE: "PEN",
  SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN", CZ: "CZK", HU: "HUF", RO: "RON", IS: "ISK", RS: "RSD", UA: "UAH",
  RU: "RUB", PH: "PHP", KH: "KHR", LA: "LAK", MM: "MMK", BD: "BDT", PK: "PKR", MA: "MAD", TN: "TND", KE: "KES",
  TZ: "TZS", UG: "UGX", RW: "RWF", ET: "ETB", NG: "NGN", GH: "GHS", MU: "MUR", SC: "SCR", GE: "GEL", AM: "AMD",
  AZ: "AZN", KZ: "KZT", UZ: "UZS", MN: "MNT", FJ: "FJD", CR: "CRC", PA: "PAB", CU: "CUP", DO: "DOP", JM: "JMD",
  BS: "BSD", BB: "BBD", EC: "USD", PR: "USD", GU: "USD", AL: "ALL", MK: "MKD", BA: "BAM", MD: "MDL", BY: "BYN",
  NA: "NAD", BW: "BWP", ZM: "ZMW", ZW: "ZWL", MZ: "MZN", MG: "MGA", SN: "XOF", CI: "XOF", CM: "XAF", DZ: "DZD",
  LB: "LBP", IQ: "IQD", IR: "IRR", AF: "AFN", BN: "BND", PG: "PGK", UY: "UYU", PY: "PYG", BO: "BOB", GT: "GTQ",
};

/** ISO 4217 currency for an ISO 3166-1 alpha-2 country code, or undefined when unknown. */
export function currencyForCountry(countryCode?: string | null): string | undefined {
  if (!countryCode) return undefined;
  const code = countryCode.toUpperCase();
  if (EUROZONE.includes(code)) return "EUR";
  return COUNTRY_CURRENCY[code];
}

export function currencySymbol(code: string): string {
  try {
    const parts = new Intl.NumberFormat("en", { style: "currency", currency: code, currencyDisplay: "narrowSymbol" }).formatToParts(0);
    return parts.find((part) => part.type === "currency")?.value ?? code;
  } catch {
    return code;
  }
}

export function formatMoney(amount: number, currency: string, maximumFractionDigits = 0): string {
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      maximumFractionDigits,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(maximumFractionDigits)}`;
  }
}
