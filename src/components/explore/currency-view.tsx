"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, Coins } from "lucide-react";
import { useId, useState } from "react";
import { DestinationSearch } from "@/components/common/destination-search";
import { EmptyState, ErrorState, PageHeader, SourceNote } from "@/components/common/states";
import { DateField, Field, Notice, SearchPanel, SuggestionButtons, usePlaceParam } from "@/components/explore/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { CURRENCIES, currencyForCountry, currencySymbol, formatMoney } from "@/constants/currencies";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { api, errorMessage, qs } from "@/lib/client/api";
import { formatDate, localISODate } from "@/lib/dates";
import type { CurrencyQuote } from "@/types";

const QUICK_AMOUNTS = [100, 500, 1000, 5000, 10_000];
const SUGGESTED = ["Goa", "Kyoto", "Lisbon", "Bangkok"];

const formatRate = (rate: number) => new Intl.NumberFormat("en", { maximumSignificantDigits: 6 }).format(rate);
/** Two decimals normally; more for very small converted values so they do not round to zero. */
const money = (amount: number, currency: string) => formatMoney(amount, currency, amount !== 0 && Math.abs(amount) < 1 ? 4 : 2);
const formatTimestamp = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

function CurrencyPicker({ label, value, onChange }: { label: string; value: string; onChange: (code: string) => void }) {
  const id = useId();
  const [other, setOther] = useState("");
  const listed = CURRENCIES.some((currency) => currency.code === value);
  return (
    <Field label={label} htmlFor={id}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full bg-background data-[size=default]:h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {listed ? null : <SelectItem value={value}>{value} · other code</SelectItem>}
          {CURRENCIES.map((currency) => (
            <SelectItem key={currency.code} value={currency.code}>
              {currency.code} · {currency.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        value={other}
        maxLength={3}
        placeholder="Other 3-letter code"
        aria-label={`${label}: type any 3-letter currency code`}
        autoCapitalize="characters"
        className="h-8 text-xs uppercase placeholder:normal-case"
        onChange={(event) => {
          const next = event.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase();
          setOther(next);
          if (next.length === 3) onChange(next);
        }}
        onBlur={() => setOther("")}
      />
    </Field>
  );
}

export function CurrencyView() {
  const selection = usePlaceParam();
  const [today] = useState(() => localISODate(new Date()));
  const [amountText, setAmountText] = useState("1000");
  const [base, setBase] = useState("INR");
  // null = follow the selected destination's currency (or USD when there is none).
  const [chosenQuote, setChosenQuote] = useState<string | null>(null);
  const [date, setDate] = useState<string | undefined>();

  const place = selection.place;
  const placeCurrency = currencyForCountry(place?.countryCode);
  const quote = chosenQuote ?? placeCurrency ?? "USD";
  const amount = Number(amountText);
  const validAmount = amountText.trim() !== "" && Number.isFinite(amount) && amount >= 0;
  const same = base === quote;
  const pair = useDebouncedValue(`${base}:${quote}`, 250);
  const [queryBase, queryQuote] = pair.split(":");

  const query = useQuery({
    queryKey: ["currency", queryBase, queryQuote, date ?? null],
    queryFn: () => api<CurrencyQuote>(`/api/currency?${qs({ base: queryBase, quote: queryQuote, date })}`),
    enabled: queryBase !== queryQuote,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const rate = query.data && query.data.base === base && query.data.quote === quote ? query.data : null;

  const swap = () => {
    setBase(quote);
    setChosenQuote(base);
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Explore" title="Currency converter" description="Convert your budget with real reference rates, and see exactly when and where each rate comes from." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
        <SearchPanel className="space-y-5">
          <Field label="Amount" htmlFor="currency-amount">
            <div className="flex h-14 items-center gap-2 rounded-xl border bg-background px-4 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30">
              <span className="text-lg text-muted-foreground">{currencySymbol(base)}</span>
              <input
                id="currency-amount"
                inputMode="decimal"
                value={amountText}
                onChange={(event) => setAmountText(event.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 14))}
                className="h-full min-w-0 flex-1 bg-transparent text-2xl font-semibold tabular-nums outline-none"
                aria-invalid={!validAmount}
              />
              <span className="text-sm font-medium text-muted-foreground">{base}</span>
            </div>
          </Field>

          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 sm:gap-3">
            <CurrencyPicker label="From" value={base} onChange={setBase} />
            <Button variant="outline" size="icon-lg" className="mt-6 size-10 rounded-full" onClick={swap} aria-label="Swap currencies">
              <ArrowLeftRight />
            </Button>
            <CurrencyPicker label="To" value={quote} onChange={setChosenQuote} />
          </div>

          <div className="grid gap-3 border-t pt-4 sm:grid-cols-2">
            <Field label="Going somewhere? Set the “To” currency from a destination">
              <DestinationSearch
                keepValue
                value={place?.displayName ?? ""}
                onSelect={(next) => {
                  setChosenQuote(null);
                  selection.select(next);
                }}
                onClear={selection.clear}
                placeholder="Search a destination"
              />
            </Field>
            <DateField label="Historical date (optional)" value={date} onChange={setDate} max={today} placeholder="Latest rate" />
          </div>
          {selection.isLoading ? <p className="text-xs text-muted-foreground">Looking up {selection.name}…</p> : null}
          {selection.notFound ? <p className="text-xs text-muted-foreground">We could not find “{selection.name}”. Search for it above.</p> : null}
          {place && !placeCurrency ? <p className="text-xs text-muted-foreground">We do not know the local currency for {place.name}. Choose the “To” currency yourself.</p> : null}
          {place && placeCurrency && chosenQuote === null ? (
            <p className="text-xs text-muted-foreground">
              “To” currency set to {placeCurrency} for {place.name}
              {place.country ? `, ${place.country}` : ""}.
            </p>
          ) : null}
          {!place && !selection.isLoading ? (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">Or try a destination:</p>
              <div className="flex justify-start">
                <SuggestionButtons
                  items={SUGGESTED.map((name) => ({
                    label: name,
                    onPick: () => {
                      setChosenQuote(null);
                      selection.suggest(name);
                    },
                  }))}
                />
              </div>
            </div>
          ) : null}
          {date ? <SourceNote>Historical rates are European Central Bank reference rates and cover major currencies only.</SourceNote> : null}
        </SearchPanel>

        <div className="space-y-4">
          {same ? (
            <EmptyState icon={Coins} title="Both currencies are the same" description={`${base} to ${quote} needs no conversion. Choose a different “From” or “To” currency.`} />
          ) : query.isError && !rate ? (
            <ErrorState title="Rate not available" message={errorMessage(query.error)} onRetry={() => query.refetch()} />
          ) : !rate ? (
            <div className="space-y-4" aria-busy="true" aria-label="Loading">
              <Skeleton className="h-48 rounded-2xl" />
              <Skeleton className="h-56 rounded-2xl" />
            </div>
          ) : (
            <RateResult rate={rate} amount={validAmount ? amount : null} />
          )}
        </div>
      </div>
    </div>
  );
}

function RateResult({ rate, amount }: { rate: CurrencyQuote; amount: number | null }) {
  return (
    <>
      {rate.stale ? (
        <Notice tone="warning" title="Stored rate, not live">
          The rate provider could not be reached, so this is the last rate we saved (for {formatDate(rate.rateDate)}). The current rate may differ.
        </Notice>
      ) : null}

      <section className="rounded-2xl border bg-linear-to-br from-brand-soft to-card p-5 shadow-xs sm:p-7" aria-live="polite">
        {amount != null ? (
          <>
            <p className="text-sm text-muted-foreground tabular-nums">{money(amount, rate.base)} =</p>
            <p className="mt-1 font-heading text-4xl leading-tight font-semibold break-words tabular-nums sm:text-5xl">{money(amount * rate.rate, rate.quote)}</p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Enter a valid amount to convert.</p>
        )}
        <p className="mt-4 text-sm tabular-nums">
          1 {rate.base} = {formatRate(rate.rate)} {rate.quote}
          {rate.rate > 0 ? (
            <span className="text-muted-foreground">
              {" "}
              · 1 {rate.quote} = {formatRate(1 / rate.rate)} {rate.base}
            </span>
          ) : null}
        </p>
        <dl className="mt-4 grid gap-x-6 gap-y-2 border-t pt-4 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-muted-foreground">Rate date</dt>
            <dd className="font-medium">{formatDate(rate.rateDate)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Last updated</dt>
            <dd className="font-medium">{formatTimestamp(rate.fetchedAt)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Source</dt>
            <dd className="font-medium break-words">{rate.source}</dd>
          </div>
        </dl>
        {rate.historical ? <p className="mt-3 text-xs text-muted-foreground">This is the European Central Bank reference rate for {formatDate(rate.rateDate)}, not today’s rate.</p> : null}
      </section>

      <section className="overflow-hidden rounded-2xl border bg-card">
        <h2 className="border-b px-5 py-3 font-sans text-sm font-semibold">Common amounts</h2>
        <table className="w-full text-sm tabular-nums">
          <thead className="sr-only">
            <tr>
              <th scope="col">{rate.base}</th>
              <th scope="col">{rate.quote}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {QUICK_AMOUNTS.map((value) => (
              <tr key={value}>
                <td className="px-5 py-2.5 text-muted-foreground">{formatMoney(value, rate.base)}</td>
                <td className="px-5 py-2.5 text-right font-medium">{money(value * rate.rate, rate.quote)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <SourceNote>Reference rates only. Banks, cards and exchange counters add their own margins and fees, so the rate you actually get will differ.</SourceNote>
    </>
  );
}
