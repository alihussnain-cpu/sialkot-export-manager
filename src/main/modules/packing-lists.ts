import { getDb } from '../../database/db';
import { nextSequenceNumber } from './sequence';

export interface PackingListPackageInput {
  package_type?: string;
  dimensions?: string;
  net_weight?: number;
  gross_weight?: number;
  notes?: string;
  items: Array<{ shipment_item_id: number; quantity: number }>;
}

export interface PackingListInput {
  shipment_id: number;
  packing_date: string;
  notes?: string;
  packages: PackingListPackageInput[];
}

function nextPackingListNumber(year: number): string {
  return nextSequenceNumber(getDb(), 'packing_lists', 'packing_list_number', `PL-${year}-`);
}

export function listPackingLists(params: { search?: string; customerId?: number; shipmentId?: number; status?: string } = {}) {
  const db = getDb();
  const where: string[] = [];
  const args: any[] = [];
  if (params.customerId) { where.push('pl.customer_id = ?'); args.push(params.customerId); }
  if (params.shipmentId) { where.push('pl.shipment_id = ?'); args.push(params.shipmentId); }
  if (params.status) { where.push('pl.status = ?'); args.push(params.status); }
  if (params.search) {
    where.push('(pl.packing_list_number LIKE ? OR EXISTS (SELECT 1 FROM shipments s WHERE s.id=pl.shipment_id AND s.shipment_number LIKE ?))');
    const l = `%${params.search}%`; args.push(l, l);
  }
  return db.prepare(`
    SELECT pl.*, s.shipment_number, c.company_name as customer_name,
      (SELECT COUNT(*) FROM packing_list_packages WHERE packing_list_id = pl.id) as package_count,
      COALESCE((SELECT SUM(quantity) FROM packing_list_items WHERE packing_list_id = pl.id), 0) as total_quantity
    FROM packing_lists pl
    JOIN shipments s ON s.id = pl.shipment_id
    JOIN customers c ON c.id = pl.customer_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY pl.created_at DESC
  `).all(...args);
}

export function getPackingList(id: number) {
  const db = getDb();
  const pl = db.prepare(`
    SELECT pl.*, s.shipment_number, c.company_name as customer_name
    FROM packing_lists pl JOIN shipments s ON s.id = pl.shipment_id JOIN customers c ON c.id = pl.customer_id
    WHERE pl.id = ?
  `).get(id) as any;
  if (!pl) throw new Error('Packing list not found.');

  const packages = db.prepare('SELECT * FROM packing_list_packages WHERE packing_list_id = ? ORDER BY package_number').all(id) as any[];
  const items = db.prepare('SELECT * FROM packing_list_items WHERE packing_list_id = ? ORDER BY id').all(id) as any[];
  const packagesWithItems = packages.map((pkg) => ({ ...pkg, items: items.filter((it) => it.package_id === pkg.id) }));

  const totals = {
    total_packages: packages.length,
    total_quantity: items.reduce((s, it) => s + it.quantity, 0),
    total_net_weight: packages.reduce((s, p) => s + (p.net_weight ?? 0), 0),
    total_gross_weight: packages.reduce((s, p) => s + (p.gross_weight ?? 0), 0),
  };

  return { ...pl, packages: packagesWithItems, ...totals };
}

/**
 * Creates a packing list with one or more cartons/packages, each carrying
 * its own product breakdown. Every item quantity is validated against the
 * actual shipment_items quantities (summed across all packages for that
 * shipment item) so a packing list can never claim to contain more units
 * of a product than the shipment actually ships.
 */
export function createPackingList(input: PackingListInput) {
  const db = getDb();
  const shipment = db.prepare('SELECT * FROM shipments WHERE id = ?').get(input.shipment_id) as any;
  if (!shipment) throw new Error('Shipment not found.');
  if (!input.packages || input.packages.length === 0) throw new Error('At least one package is required.');

  const shipmentItems = db.prepare(`
    SELECT si.*, p.product_name FROM shipment_items si LEFT JOIN products p ON p.id = si.product_id WHERE si.shipment_id = ?
  `).all(input.shipment_id) as any[];
  const shipmentItemMap = new Map(shipmentItems.map((i) => [i.id, i]));

  const totalsByItem = new Map<number, number>();
  for (const pkg of input.packages) {
    for (const it of pkg.items ?? []) {
      if (!it.quantity || it.quantity <= 0) throw new Error('Each packing item quantity must be greater than zero.');
      if (!shipmentItemMap.has(it.shipment_item_id)) throw new Error('One of the packing items does not belong to this shipment.');
      totalsByItem.set(it.shipment_item_id, (totalsByItem.get(it.shipment_item_id) ?? 0) + it.quantity);
    }
  }
  for (const [shipmentItemId, packedQty] of totalsByItem.entries()) {
    const shipmentItem = shipmentItemMap.get(shipmentItemId)!;
    if (packedQty > shipmentItem.quantity + 1e-9) {
      throw new Error(`Packed quantity (${packedQty}) for ${shipmentItem.product_name ?? 'an item'} exceeds the shipment quantity (${shipmentItem.quantity}).`);
    }
  }

  const year = new Date(input.packing_date).getFullYear();

  const run = db.transaction(() => {
    const number = nextPackingListNumber(year);
    const info = db.prepare(`
      INSERT INTO packing_lists (packing_list_number, shipment_id, order_id, customer_id, packing_date, destination_country, status, notes)
      VALUES (?, ?, NULL, ?, ?, ?, 'draft', ?)
    `).run(number, input.shipment_id, shipment.customer_id, input.packing_date, shipment.destination_country, input.notes ?? null);
    const id = info.lastInsertRowid as number;

    input.packages.forEach((pkg, idx) => {
      const pkgInfo = db.prepare(`
        INSERT INTO packing_list_packages (packing_list_id, package_number, package_type, dimensions, net_weight, gross_weight, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(id, idx + 1, pkg.package_type ?? 'Carton', pkg.dimensions ?? null, pkg.net_weight ?? null, pkg.gross_weight ?? null, pkg.notes ?? null);
      const packageId = pkgInfo.lastInsertRowid as number;

      for (const it of pkg.items ?? []) {
        const shipmentItem = shipmentItemMap.get(it.shipment_item_id)!;
        db.prepare(`
          INSERT INTO packing_list_items (packing_list_id, package_id, shipment_item_id, product_id, sku, description, quantity)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(id, packageId, it.shipment_item_id, shipmentItem.product_id, null, shipmentItem.product_name, it.quantity);
      }
    });

    return id;
  });

  return getPackingList(run());
}

export function updatePackingListStatus(id: number, status: string) {
  const validStatuses = ['draft', 'issued'];
  if (!validStatuses.includes(status)) throw new Error('Invalid packing list status.');
  const db = getDb();
  getPackingList(id);
  db.prepare(`UPDATE packing_lists SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, id);
  return getPackingList(id);
}

export function deletePackingList(id: number) {
  const db = getDb();
  const existing = getPackingList(id) as any;
  if (existing.status !== 'draft') throw new Error('Only draft packing lists can be deleted.');
  db.prepare('DELETE FROM packing_lists WHERE id = ?').run(id);
  return { ok: true };
}
