import { getDb } from '../../database/db';

export interface ExchangeRateInput {
  currency: string;
  rate_to_pkr: number;
  effective_date?: string;
  notes?: string;
}

function validate(input: ExchangeRateInput) {
  const errors: string[] = [];
  if (!input.currency || !input.currency.trim()) errors.push('Currency is required.');
  if (!input.rate_to_pkr || input.rate_to_pkr <= 0) errors.push('Rate must be greater than zero.');
  if (errors.length) throw new Error(errors.join(' '));
}

export function listExchangeRates(currency?: string) {
  const db = getDb();
  if (currency) {
    return db.prepare(`SELECT * FROM exchange_rates WHERE currency = ? ORDER BY effective_date DESC, id DESC`).all(currency);
  }
  return db.prepare(`SELECT * FROM exchange_rates ORDER BY currency, effective_date DESC, id DESC`).all();
}

/** Most recent rate on or before today for a currency, or null if none has ever been recorded. */
export function getLatestRate(currency: string): number | null {
  const db = getDb();
  const row = db.prepare(`
    SELECT rate_to_pkr FROM exchange_rates
    WHERE currency = ? AND effective_date <= date('now')
    ORDER BY effective_date DESC, id DESC LIMIT 1
  `).get(currency) as any;
  return row ? row.rate_to_pkr : null;
}

// Adding a new rate NEVER edits or removes an existing row — historical
// transactions that already stored their own exchange_rate at the time of
// entry are completely unaffected by future rate changes (see the "never
// silently recalculate historical transactions" requirement).
export function addExchangeRate(input: ExchangeRateInput) {
  validate(input);
  const db = getDb();
  const info = db.prepare(`
    INSERT INTO exchange_rates (currency, rate_to_pkr, effective_date, notes)
    VALUES (?, ?, ?, ?)
  `).run(input.currency.trim().toUpperCase(), input.rate_to_pkr, input.effective_date ?? new Date().toISOString().slice(0, 10), input.notes ?? null);
  return db.prepare('SELECT * FROM exchange_rates WHERE id = ?').get(info.lastInsertRowid);
}
