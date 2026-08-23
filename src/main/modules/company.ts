import { getDb } from '../../database/db';

export interface CompanyRecord {
  id: 1;
  company_name: string;
  owner_name: string | null;
  address: string | null;
  city: string;
  country: string;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  website: string | null;
  ntn: string | null;
  strn: string | null;
  bank_name: string | null;
  bank_account: string | null;
  default_currency: string;
  logo_path: string | null;
  setup_completed: number;
}

export function getCompany(): CompanyRecord | undefined {
  return getDb().prepare('SELECT * FROM companies WHERE id = 1').get() as CompanyRecord | undefined;
}

export function saveCompany(data: Partial<CompanyRecord>): CompanyRecord {
  const db = getDb();
  const existing = getCompany();

  if (!existing) {
    if (!data.company_name) throw new Error('Company name is required.');
    db.prepare(
      `INSERT INTO companies
       (id, company_name, owner_name, address, city, country, phone, whatsapp, email, website,
        ntn, strn, bank_name, bank_account, default_currency, logo_path, setup_completed)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    ).run(
      data.company_name,
      data.owner_name ?? null,
      data.address ?? null,
      data.city ?? 'Sialkot',
      data.country ?? 'Pakistan',
      data.phone ?? null,
      data.whatsapp ?? null,
      data.email ?? null,
      data.website ?? null,
      data.ntn ?? null,
      data.strn ?? null,
      data.bank_name ?? null,
      data.bank_account ?? null,
      data.default_currency ?? 'USD',
      data.logo_path ?? null
    );
  } else {
    const merged = { ...existing, ...data };
    db.prepare(
      `UPDATE companies SET company_name=?, owner_name=?, address=?, city=?, country=?, phone=?,
       whatsapp=?, email=?, website=?, ntn=?, strn=?, bank_name=?, bank_account=?,
       default_currency=?, logo_path=?, setup_completed=1, updated_at=datetime('now')
       WHERE id = 1`
    ).run(
      merged.company_name, merged.owner_name, merged.address, merged.city, merged.country,
      merged.phone, merged.whatsapp, merged.email, merged.website, merged.ntn, merged.strn,
      merged.bank_name, merged.bank_account, merged.default_currency, merged.logo_path
    );
  }
  return getCompany()!;
}
