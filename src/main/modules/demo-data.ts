import { getDb } from '../../database/db';
import { createCustomer } from './customers';
import { createSupplier } from './suppliers';
import { createCategory, createProduct, listCategories } from './products';
import { createOrder, addOrderCost } from './orders';
import { createExpense } from './expenses';
import { createPayment } from './payments';
import { recordMovement } from './inventory';
import { createProductionOrder, recordProductionCompletion } from './production';
import { createShipment, updateShipmentStatus } from './shipments';
import { createQuotation, updateQuotationStatus, convertQuotationToOrder } from './quotations';
import { createProforma } from './proforma';
import { createCommercialInvoice } from './commercial-invoices';
import { createPackingList } from './packing-lists';

// All demo records are tagged is_demo=1 where the table supports it (orders),
// or are identifiable by name for tables (customers/suppliers/products) that
// don't yet have an is_demo column, so they can be reviewed/deleted deliberately.
export function seedDemoData() {
  const db = getDb();

  const already = db.prepare(`SELECT COUNT(*) as c FROM customers WHERE company_name = 'ABC Sports USA'`).get() as any;
  if (already.c > 0) {
    return { ok: true, skipped: true, message: 'Demo data already present.' };
  }

  const demoCustomers = [
    { company_name: 'ABC Sports USA', contact_person: 'John Miller', country: 'United States', city: 'Chicago', email: 'john@abcsportsusa.com', phone: '+1-312-555-0142', currency: 'USD', payment_terms: '30% advance, 70% on shipment' },
    { company_name: 'Elite Martial Arts UK', contact_person: 'James Whitfield', country: 'United Kingdom', city: 'Manchester', email: 'james@elitemartialarts.co.uk', phone: '+44-161-555-0198', currency: 'GBP', payment_terms: 'LC at sight' },
    { company_name: 'Dubai Sports Trading', contact_person: 'Ahmed Al Mansoori', country: 'United Arab Emirates', city: 'Dubai', email: 'ahmed@dubaisportstrading.ae', phone: '+971-4-555-0176', currency: 'AED', payment_terms: '50% advance, 50% on delivery' },
  ];
  const custIds = demoCustomers.map((c) => (createCustomer(c) as any).id);

  const demoSuppliers = [
    { company_name: 'Sialkot Leather Supplier', contact_person: 'Tariq Mahmood', city: 'Sialkot', country: 'Pakistan', material_type: 'Leather', phone: '+92-52-555-0111', currency: 'PKR' },
    { company_name: 'Pakistan Textile Mills', contact_person: 'Faisal Rasheed', city: 'Faisalabad', country: 'Pakistan', material_type: 'Textile / Fabric', phone: '+92-41-555-0122', currency: 'PKR' },
    { company_name: 'Sports Packaging Supplier', contact_person: 'Usman Iqbal', city: 'Sialkot', country: 'Pakistan', material_type: 'Packaging', phone: '+92-52-555-0133', currency: 'PKR' },
  ];
  const suppIds = demoSuppliers.map((s) => (createSupplier(s) as any).id);

  const cats = listCategories() as any[];
  const catByName = (n: string) => cats.find((c) => c.name === n)?.id ?? (createCategory(n) as any).id;

  const demoProducts = [
    { product_name: 'Pro Boxing Gloves 12oz', sku: 'BOX-GLV-012', category_id: catByName('Boxing'), unit: 'Pair', cost_price_cents: 850, selling_price_cents: 1600, minimum_stock: 50, supplier_id: suppIds[0] },
    { product_name: 'Football Jersey - Home Kit', sku: 'FBL-JSY-001', category_id: catByName('Football'), unit: 'Piece', cost_price_cents: 400, selling_price_cents: 900, minimum_stock: 100, supplier_id: suppIds[1] },
    { product_name: 'Martial Arts Uniform (Gi)', sku: 'MA-UNI-010', category_id: catByName('Martial Arts'), unit: 'Set', cost_price_cents: 1200, selling_price_cents: 2400, minimum_stock: 40, supplier_id: suppIds[1] },
    { product_name: 'Sports Tracksuit', sku: 'SPW-TRK-005', category_id: catByName('Sportswear'), unit: 'Set', cost_price_cents: 700, selling_price_cents: 1500, minimum_stock: 60, supplier_id: suppIds[1] },
    { product_name: 'Goalkeeper Gloves', sku: 'FBL-GLV-002', category_id: catByName('Gloves'), unit: 'Pair', cost_price_cents: 600, selling_price_cents: 1300, minimum_stock: 30, supplier_id: suppIds[0] },
  ];
  const prodIds = demoProducts.map((p) => (createProduct(p as any) as any).id);

  // --- Demo Orders (flagged is_demo=1) with real items + costing ---
  const order1 = createOrder({
    customer_id: custIds[0],
    order_date: new Date().toISOString().slice(0, 10),
    delivery_date: addDays(30),
    currency: 'USD',
    payment_terms: '30% advance, 70% on shipment',
    shipping_terms: 'FOB Karachi',
    status: 'confirmed',
    shipping_charges_cents: 15000,
    other_charges_cents: 0,
    notes: 'Demo order — Fall boxing gear restock.',
    items: [
      { product_id: prodIds[0], sku: 'BOX-GLV-012', description: 'Pro Boxing Gloves 12oz', quantity: 500, unit_price_cents: 1600 },
      { product_id: prodIds[4], sku: 'FBL-GLV-002', description: 'Goalkeeper Gloves', quantity: 200, unit_price_cents: 1300 },
    ],
  }) as any;
  db.prepare(`UPDATE orders SET is_demo = 1 WHERE id = ?`).run(order1.id);
  addOrderCost(order1.id, { cost_type: 'raw_material', amount_cents: 220000, description: 'Leather + padding materials' });
  addOrderCost(order1.id, { cost_type: 'labour', amount_cents: 95000, description: 'Cutting & stitching labour' });
  addOrderCost(order1.id, { cost_type: 'packaging', amount_cents: 18000, description: 'Export cartons' });
  addOrderCost(order1.id, { cost_type: 'shipping', amount_cents: 42000, description: 'Freight to Chicago' });

  const order2 = createOrder({
    customer_id: custIds[1],
    order_date: addDays(-10),
    delivery_date: addDays(20),
    currency: 'GBP',
    payment_terms: 'LC at sight',
    shipping_terms: 'CIF Manchester',
    status: 'production',
    notes: 'Demo order — martial arts uniforms.',
    items: [
      { product_id: prodIds[2], sku: 'MA-UNI-010', description: 'Martial Arts Uniform (Gi)', quantity: 800, unit_price_cents: 2400 },
    ],
  }) as any;
  db.prepare(`UPDATE orders SET is_demo = 1 WHERE id = ?`).run(order2.id);
  addOrderCost(order2.id, { cost_type: 'raw_material', amount_cents: 480000, description: 'Cotton twill fabric' });
  addOrderCost(order2.id, { cost_type: 'labour', amount_cents: 210000, description: 'Stitching & embroidery labour' });

  const order3 = createOrder({
    customer_id: custIds[2],
    order_date: addDays(-45),
    delivery_date: addDays(-5),
    currency: 'AED',
    payment_terms: '50% advance, 50% on delivery',
    shipping_terms: 'FOB Karachi',
    status: 'completed',
    notes: 'Demo order — completed tracksuit shipment.',
    items: [
      { product_id: prodIds[3], sku: 'SPW-TRK-005', description: 'Sports Tracksuit', quantity: 1000, unit_price_cents: 1500 },
    ],
  }) as any;
  db.prepare(`UPDATE orders SET is_demo = 1 WHERE id = ?`).run(order3.id);
  addOrderCost(order3.id, { cost_type: 'raw_material', amount_cents: 350000, description: 'Polyester fabric' });
  addOrderCost(order3.id, { cost_type: 'labour', amount_cents: 180000, description: 'Cutting & stitching' });
  addOrderCost(order3.id, { cost_type: 'shipping', amount_cents: 60000, description: 'Freight to Dubai' });
  addOrderCost(order3.id, { cost_type: 'customs', amount_cents: 25000, description: 'Export customs clearance' });

  // Fourth demo order with a delivery date already in the past and a
  // non-terminal status, so the Overdue Orders detection has something real
  // to show immediately (Dashboard + Orders list "Overdue" badge).
  const order4 = createOrder({
    customer_id: custIds[2],
    order_date: addDays(-20),
    delivery_date: addDays(-3),
    currency: 'AED',
    payment_terms: '50% advance, 50% on delivery',
    shipping_terms: 'FOB Karachi',
    status: 'production',
    notes: 'Demo order — football kits, running behind schedule.',
    items: [
      { product_id: prodIds[1], sku: 'FBL-JSY-001', description: 'Football Jersey - Home Kit', quantity: 3000, unit_price_cents: 900 },
    ],
  }) as any;
  db.prepare(`UPDATE orders SET is_demo = 1 WHERE id = ?`).run(order4.id);
  addOrderCost(order4.id, { cost_type: 'fabric', amount_cents: 400000, description: 'Polyester jersey fabric' });
  addOrderCost(order4.id, { cost_type: 'printing', amount_cents: 90000, description: 'Team crest printing' });
  addOrderCost(order4.id, { cost_type: 'labour', amount_cents: 150000, description: 'Cutting & stitching' });

  // --- Phase 4: Customer payment against order1 (partial — demonstrates
  // Accounts Receivable's "Partially Paid" status) ---
  createPayment({
    direction: 'incoming',
    customer_id: custIds[0],
    payment_date: addDays(-2),
    amount_cents: 750000, // $7,500.00
    currency: 'USD',
    payment_method: 'bank_transfer',
    reference: 'WIRE-DEMO-0001',
    notes: 'Demo payment — partial advance against boxing gear order.',
    allocations: [{ order_id: order1.id, amount_cents: 750000 }],
  });

  // --- Phase 4: Supplier expenses (payable, linked via supplier_id) ---
  const leatherExpense = createExpense({
    expense_date: addDays(-15), category: 'Leather', description: 'Leather hides for Q3 boxing glove run',
    amount_cents: 50000000, currency: 'PKR', supplier_id: suppIds[0], due_date: addDays(15),
    payment_method: 'bank_transfer', notes: 'Demo expense.',
  }) as any;
  createExpense({
    expense_date: addDays(-14), category: 'Packaging', description: 'Export cartons and poly bags',
    amount_cents: 10000000, currency: 'PKR', supplier_id: suppIds[2], due_date: addDays(-1), // already overdue, demonstrates payables overdue status
    payment_method: 'bank_transfer', notes: 'Demo expense.',
  });
  createExpense({
    expense_date: addDays(-14), category: 'Transport', description: 'Local freight from mill to factory',
    amount_cents: 5000000, currency: 'PKR', supplier_id: suppIds[1], due_date: addDays(20),
    payment_method: 'cash', notes: 'Demo expense.',
  });

  // Partial supplier payment against the leather expense.
  createPayment({
    direction: 'outgoing',
    supplier_id: suppIds[0],
    payment_date: addDays(-5),
    amount_cents: 20000000, // PKR 200,000
    currency: 'PKR',
    payment_method: 'bank_transfer',
    reference: 'DEMO-SUPP-PAY-0001',
    notes: 'Demo payment — partial settlement on leather expense.',
    allocations: [{ expense_id: leatherExpense.id, amount_cents: 20000000 }],
  });

  // --- Phase 4: Inventory movements for Boxing Gloves ---
  // Opening 2,000 + Stock In 1,000 - Stock Out 300 = 2,700 current stock.
  recordMovement({ product_id: prodIds[0], movement_type: 'opening', quantity: 2000, movement_date: addDays(-60), reference: 'Opening balance', notes: 'Demo movement.' });
  recordMovement({ product_id: prodIds[0], movement_type: 'purchase', quantity: 1000, movement_date: addDays(-30), reference: 'GRN-DEMO-001', notes: 'Demo movement — new stock from supplier.' });
  recordMovement({ product_id: prodIds[0], movement_type: 'stock_out', quantity: 300, movement_date: addDays(-3), reference: 'Sample shipment', notes: 'Demo movement.' });

  // --- Phase 5: Production + Shipment example (spec section 37) ---
  // A fifth order specifically for the production/shipment walkthrough:
  // Boxing Gloves 2,000 + MMA Gloves (reusing an existing product as a
  // stand-in since a dedicated "MMA Gloves" catalog entry doesn't exist yet).
  const order5 = createOrder({
    customer_id: custIds[0],
    order_date: addDays(-25),
    delivery_date: addDays(15),
    currency: 'USD',
    payment_terms: '30% advance, 70% on shipment',
    shipping_terms: 'FOB Karachi',
    status: 'production',
    notes: 'Demo order — production & shipment walkthrough.',
    items: [
      { product_id: prodIds[0], sku: 'BOX-GLV-012', description: 'Pro Boxing Gloves 12oz', quantity: 2000, unit_price_cents: 1600 },
      { product_id: prodIds[4], sku: 'FBL-GLV-002', description: 'Goalkeeper Gloves', quantity: 1000, unit_price_cents: 1300 },
    ],
  }) as any;
  db.prepare(`UPDATE orders SET is_demo = 1 WHERE id = ?`).run(order5.id);
  addOrderCost(order5.id, { cost_type: 'raw_material', amount_cents: 500000, description: 'Leather + padding' });
  addOrderCost(order5.id, { cost_type: 'labour', amount_cents: 220000, description: 'Cutting & stitching' });

  const po = createProductionOrder({
    order_id: order5.id, start_date: addDays(-20), expected_completion_date: addDays(5), priority: 'high',
    notes: 'Demo production order.',
  }) as any;
  const gloveItem = po.items.find((it: any) => it.sku === 'BOX-GLV-012');
  const mmaItem = po.items.find((it: any) => it.sku === 'FBL-GLV-002');
  if (gloveItem) {
    recordProductionCompletion(gloveItem.id, { completed_quantity: 1800, rejected_quantity: 50, rejection_reason: 'quality_issue', completion_date: addDays(-5), notes: 'Demo completion.' });
  }
  if (mmaItem) {
    recordProductionCompletion(mmaItem.id, { completed_quantity: 1000, completion_date: addDays(-4), notes: 'Demo completion — fully completed.' });
  }

  // Partial shipment: 1,000 boxing gloves + 500 of the second product.
  const orderFull = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order5.id) as any[];
  const gloveOrderItem = orderFull.find((it) => it.sku === 'BOX-GLV-012');
  const mmaOrderItem = orderFull.find((it) => it.sku === 'FBL-GLV-002');
  const shipment = createShipment({
    customer_id: custIds[0],
    shipment_date: addDays(-2),
    expected_arrival_date: addDays(20),
    shipping_method: 'sea',
    carrier: 'Maersk',
    tracking_number: 'DEMO-TRACK-0001',
    container_number: 'MSCU1234567',
    destination_country: 'United States',
    port_of_loading: 'Karachi',
    port_of_discharge: 'Los Angeles',
    notes: 'Demo shipment — partial, in transit.',
    items: [
      { order_item_id: gloveOrderItem.id, quantity: 1000 },
      { order_item_id: mmaOrderItem.id, quantity: 500 },
    ],
  }) as any;
  updateShipmentStatus(shipment.id, 'in_transit');

  // --- Phase 6: Full document-chain walkthrough (Quotation -> Proforma ->
  // Order -> Production -> Shipment -> Commercial Invoice -> Packing List)
  // for Dubai Sports Trading, demonstrating the complete export workflow
  // end to end on a single order.
  const quotation = createQuotation({
    customer_id: custIds[2],
    quotation_date: addDays(-30),
    valid_until: addDays(0),
    currency: 'AED',
    payment_terms: '50% advance, 50% on delivery',
    delivery_terms: '30 days from order confirmation',
    shipping_terms: 'FOB Karachi',
    notes: 'Demo quotation — full document-chain walkthrough.',
    items: [
      { product_id: prodIds[0], sku: 'BOX-GLV-012', description: 'Pro Boxing Gloves 12oz', quantity: 500, unit_price_cents: 1700 },
    ],
  }) as any;
  updateQuotationStatus(quotation.id, 'sent');
  updateQuotationStatus(quotation.id, 'accepted');
  const converted = convertQuotationToOrder(quotation.id) as any;
  db.prepare(`UPDATE orders SET is_demo = 1 WHERE id = ?`).run(converted.order_id);
  addOrderCost(converted.order_id, { cost_type: 'raw_material', amount_cents: 130000, description: 'Leather + padding' });
  addOrderCost(converted.order_id, { cost_type: 'labour', amount_cents: 55000, description: 'Cutting & stitching' });

  createProforma({ quotation_id: quotation.id, proforma_date: addDays(-28), incoterm: 'FOB', bank_name: 'Demo Bank Ltd', bank_account: 'PK00DEMO0000000000000000' });

  const orderItemsForDoc = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(converted.order_id) as any[];
  const docPO = createProductionOrder({ order_id: converted.order_id, start_date: addDays(-25), expected_completion_date: addDays(-10), priority: 'normal' }) as any;
  const docItem = docPO.items[0];
  recordProductionCompletion(docItem.id, { completed_quantity: 500, completion_date: addDays(-12), notes: 'Demo completion.' });

  const docShipment = createShipment({
    customer_id: custIds[2],
    shipment_date: addDays(-8),
    expected_arrival_date: addDays(12),
    shipping_method: 'air',
    carrier: 'Emirates SkyCargo',
    tracking_number: 'DEMO-TRACK-0002',
    destination_country: 'United Arab Emirates',
    port_of_loading: 'Karachi',
    port_of_discharge: 'Dubai',
    notes: 'Demo shipment — full document-chain walkthrough.',
    items: [{ order_item_id: orderItemsForDoc[0].id, quantity: 500 }],
  }) as any;
  updateShipmentStatus(docShipment.id, 'in_transit');

  const ci = createCommercialInvoice({ shipment_id: docShipment.id, invoice_date: addDays(-7), incoterm: 'FOB', freight_cents: 25000 }) as any;
  const shipmentItemsForDoc = db.prepare('SELECT * FROM shipment_items WHERE shipment_id = ?').all(docShipment.id) as any[];
  createPackingList({
    shipment_id: docShipment.id,
    packing_date: addDays(-7),
    packages: [
      { package_type: 'Carton', dimensions: '50x40x30cm', net_weight: 90, gross_weight: 100, items: [{ shipment_item_id: shipmentItemsForDoc[0].id, quantity: 250 }] },
      { package_type: 'Carton', dimensions: '50x40x30cm', net_weight: 90, gross_weight: 100, items: [{ shipment_item_id: shipmentItemsForDoc[0].id, quantity: 250 }] },
    ],
  });

  return {
    ok: true,
    skipped: false,
    customers: custIds.length,
    suppliers: suppIds.length,
    products: demoProducts.length,
    orders: 6,
    documents: { quotation: quotation.quotation_number, commercial_invoice: ci.invoice_number },
  };
}

function addDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
