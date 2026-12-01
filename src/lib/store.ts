import fs from 'fs';
import path from 'path';
import { getSupabaseAdmin, isSupabaseConfigured } from './supabase';
import type {
  AppSettings,
  BootstrapPayload,
  Customer,
  FulfillmentStatus,
  Order,
  OrderSourceType,
  Product,
  ProductStatus,
  ReviewQueueItem,
  Supplier
} from './types';

interface DemoDB {
  settings: AppSettings;
  suppliers: Supplier[];
  products: Product[];
  customers: Customer[];
  orders: Order[];
  review_queue: ReviewQueueItem[];
  webhook_events: string[];
  line_mappings: Array<{
    line_message_id: string;
    product_id: string | null;
    message_type: 'text' | 'image';
    seller_line_user_id: string;
    created_at: number;
  }>;
}

const DEMO_DB_PATH = path.join(process.cwd(), '.demo-db.json');

function createSeedDemoDB(): DemoDB {
  return {
    settings: {
      group_name: '✨ 嘟嘟FUN購 200人好物團購群',
      target_group_id: 'C7f8a91b2c3d4e5f6a7b8c9d0e1f2a3b4',
      seller_line_user_ids: [
        'U9a1b2c3d4e5f60718293a4b5c6d7e8f',
        'U2f3e4d5c6b7a890123456789abcdef0'
      ],
      sellers: [
        { name: '嘟媽（主帳號）', id: 'U9a1b2c3d4e5f60718293a4b5c6d7e8f' },
        { name: '小幫手-阿琪', id: 'U2f3e4d5c6b7a890123456789abcdef0' }
      ],
      binding_detect_mode: false,
      store_name: '嘟嘟FUN購',
      receipt_footer: '嘟嘟FUN購歡迎您再次光臨！',
      receipt_phone: '嘟媽：0922-207-533',
      pickup_note: '每週三、五 14:00-20:00 門市自取（板橋區文化路一段88號）；現場取貨付款。'
    },
    suppliers: [
      { id: 'sup1', name: '健美生技批發社', contact_info: 'LINE: @health_tw' },
      { id: 'sup2', name: '台南美食團購批發', contact_info: '王經理 0912-345-678' },
      { id: 'sup3', name: '青森果物貿易行', contact_info: 'LINE: @aomori_tw' },
      { id: 'sup4', name: '日系烘焙批發社', contact_info: 'LINE: @jp_bake_b2b' }
    ],
    products: [
      {
        id: 'p1', code: 'A01', name: '金盞花萃取物(含葉黃素)複方軟膠囊',
        description: '高單位游離型葉黃素，護眼首選，本批已全數到貨可通知取貨！',
        thumb: 'soap', show_image: true, image_url: null, cost_price: 300, sell_price: 430,
        status: 'arrived', created_via: 'admin', supplier_id: 'sup1', created_at: '2026-11-10 10:00'
      },
      {
        id: 'p2', code: 'A02', name: '台南夜市排隊王！黑輪酥酥－酥炸黑輪片',
        description: '香酥涮嘴停不下來，團購回購率第一名，本批已到貨！',
        thumb: 'shrimp', show_image: true, image_url: null, cost_price: 120, sell_price: 185,
        status: 'arrived', created_via: 'admin', supplier_id: 'sup2', created_at: '2026-11-15 11:30'
      },
      {
        id: 'p3', code: 'A03', name: '兒童莓果葉黃素口含錠(60錠/盒)',
        description: '小朋友最愛的酸甜莓果口味，無人工色素，熱烈預購收單中！',
        thumb: 'mango', show_image: true, image_url: null, cost_price: 400, sell_price: 580,
        status: 'open', created_via: 'admin', supplier_id: 'sup1', created_at: '2026-11-26 09:20'
      },
      {
        id: 'p4', code: 'A04', name: '日本青森蜜蘋果禮盒 5入',
        description: '產地直送高甜度結蜜款，預計下週三到貨，歡迎大家踴躍 +1。',
        thumb: 'apple', show_image: true, image_url: null, cost_price: 320, sell_price: 450,
        status: 'open', created_via: 'admin', supplier_id: 'sup3', created_at: '2026-11-28 14:00'
      },
      {
        id: 'p5', code: 'A05', name: '北海道十勝生乳捲（原味）',
        description: '【AI 群組發文自動偵測】日本直送十勝鮮奶油，一條只要 390 元！',
        thumb: 'cake', show_image: false, image_url: null, cost_price: 0, sell_price: 390,
        status: 'draft', created_via: 'ai_group', ai_confidence: 0.95, supplier_id: 'sup4', created_at: '2026-11-29 10:15'
      }
    ],
    customers: [
      { line_user_id: 'U_peggi', display_name: 'Peggi', note: '常客，門市自取' },
      { line_user_id: 'U_alax',  display_name: 'Alax',  note: '週末取貨' },
      { line_user_id: 'U_mei',   display_name: '小美',   note: '' },
      { line_user_id: 'U_ming',  display_name: '阿明',   note: '現場零賣客' }
    ],
    orders: [
      { id: 't1', product_id: 'p1', customer_line_user_id: 'U_peggi', quantity: 2, unit_price: 430, unit_cost: 300, fulfillment_status: 'ready', seller_note: '幫留提袋', source_type: 'line_chat', raw_message: '葉黃素+2', order_month: '2026-11', created_at: '11/12 10:10' },
      { id: 't2', product_id: 'p2', customer_line_user_id: 'U_peggi', quantity: 2, unit_price: 185, unit_cost: 120, fulfillment_status: 'ready', seller_note: '', source_type: 'liff_order', raw_message: 'LIFF 一鍵 +2', order_month: '2026-11', created_at: '11/16 14:20' },
      { id: 't3', product_id: null, custom_name: '日系矽膠奶瓶刷（現場加購）', customer_line_user_id: 'U_peggi', quantity: 1, unit_price: 200, unit_cost: 120, fulfillment_status: 'ready', seller_note: '', source_type: 'manual', raw_message: '手動新增', order_month: '2026-11', created_at: '11/28 16:00' },
      { id: 't4', product_id: 'p3', customer_line_user_id: 'U_peggi', quantity: 1, unit_price: 580, unit_cost: 400, fulfillment_status: 'pending', seller_note: '到貨通知', source_type: 'line_chat', raw_message: '兒童葉黃素+1', order_month: '2026-11', created_at: '11/27 11:30' },
      { id: 't5', product_id: 'p2', customer_line_user_id: 'U_peggi', quantity: 1, unit_price: 185, unit_cost: 120, fulfillment_status: 'picked_up', seller_note: '', source_type: 'line_chat', raw_message: '黑輪+1', order_month: '2026-11', created_at: '11/16 09:00' },
      { id: 't6', product_id: 'p1', customer_line_user_id: 'U_peggi', quantity: 1, unit_price: 430, unit_cost: 300, fulfillment_status: 'picked_up', seller_note: '', source_type: 'line_chat', raw_message: '+1', order_month: '2026-10', created_at: '10/20 18:15' },
      { id: 't7', product_id: 'p1', customer_line_user_id: 'U_alax', quantity: 1, unit_price: 430, unit_cost: 300, fulfillment_status: 'ready', seller_note: '', source_type: 'note_ai_import', raw_message: 'Alax：+1', order_month: '2026-11', created_at: '11/13 19:00' },
      { id: 't8', product_id: 'p4', customer_line_user_id: 'U_alax', quantity: 2, unit_price: 450, unit_cost: 320, fulfillment_status: 'pending', seller_note: '', source_type: 'line_chat', raw_message: '青森蘋果+2', order_month: '2026-11', created_at: '11/28 15:10' },
      { id: 't9', product_id: 'p2', customer_line_user_id: 'U_alax', quantity: 3, unit_price: 185, unit_cost: 120, fulfillment_status: 'picked_up', seller_note: '', source_type: 'line_chat', raw_message: '黑輪酥酥+3', order_month: '2026-11', created_at: '11/17 12:40' },
      { id: 't10', product_id: 'p3', customer_line_user_id: 'U_mei', quantity: 2, unit_price: 580, unit_cost: 400, fulfillment_status: 'pending', seller_note: '', source_type: 'liff_order', raw_message: 'LIFF 一鍵 +2', order_month: '2026-11', created_at: '11/26 20:05' },
      { id: 't11', product_id: 'p4', customer_line_user_id: 'U_mei', quantity: 1, unit_price: 450, unit_cost: 320, fulfillment_status: 'pending', seller_note: '', source_type: 'line_chat', raw_message: '蘋果+1', order_month: '2026-11', created_at: '11/28 17:30' },
      { id: 't12', product_id: null, custom_name: '有機米餅禮盒（現場購買）', customer_line_user_id: 'U_mei', quantity: 2, unit_price: 300, unit_cost: 200, fulfillment_status: 'picked_up', seller_note: '', source_type: 'manual', raw_message: '手動新增', order_month: '2026-10', created_at: '10/25 13:00' },
      { id: 't13', product_id: null, custom_name: '日系防踢被（現場購買）', customer_line_user_id: 'U_ming', quantity: 1, unit_price: 580, unit_cost: 360, fulfillment_status: 'picked_up', seller_note: '', source_type: 'manual', raw_message: '手動新增', order_month: '2026-11', created_at: '11/24 15:20' },
      { id: 't14', product_id: null, custom_name: '兒童保溫水壺（現場留貨）', customer_line_user_id: 'U_ming', quantity: 1, unit_price: 350, unit_cost: 220, fulfillment_status: 'ready', seller_note: '週五傍晚來拿', source_type: 'manual', raw_message: '手動新增', order_month: '2026-11', created_at: '11/28 18:10' }
    ],
    review_queue: [
      {
        id: 'rq1', line_user_id: 'U_peggi', display_name: 'Peggi',
        raw_message: '我也要一盒謝謝！', suggested_product_id: 'p4', suggested_qty: 1,
        reason: 'low_confidence', reason_label: '未引用貼文且未指明品名（信心度 0.52）',
        resolved: false, created_at: '11/29 11:20'
      },
      {
        id: 'rq2', line_user_id: 'U_alax', display_name: 'Alax',
        raw_message: '葉黃素那款幫我多加2罐', suggested_product_id: 'p3', suggested_qty: 2,
        reason: 'low_confidence', reason_label: '同時有兩款葉黃素商品，請人工確認（信心度 0.68）',
        resolved: false, created_at: '11/29 14:05'
      }
    ],
    webhook_events: [],
    line_mappings: []
  };
}

function readDemoDB(): DemoDB {
  try {
    if (fs.existsSync(DEMO_DB_PATH)) {
      return JSON.parse(fs.readFileSync(DEMO_DB_PATH, 'utf8')) as DemoDB;
    }
  } catch {
    // re-seed on corrupted file
  }
  const seed = createSeedDemoDB();
  writeDemoDB(seed);
  return seed;
}

function writeDemoDB(db: DemoDB) {
  fs.writeFileSync(DEMO_DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

export function resetDemoDB(): BootstrapPayload {
  const seed = createSeedDemoDB();
  writeDemoDB(seed);
  return {
    mode: 'demo',
    settings: seed.settings,
    suppliers: seed.suppliers,
    products: seed.products,
    customers: seed.customers,
    orders: seed.orders,
    review_queue: seed.review_queue.filter(r => !r.resolved)
  };
}

function normName(s: string): string {
  return s.replace(/\s+/g, '').toLowerCase();
}

function nowMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function nowShortStamp(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}

function nowIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// ==================== UNIFIED READ / WRITE OPERATIONS ====================

export async function getBootstrapData(): Promise<BootstrapPayload> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const db = readDemoDB();
    return {
      mode: 'demo',
      settings: db.settings,
      suppliers: db.suppliers,
      products: db.products,
      customers: db.customers,
      orders: db.orders,
      review_queue: db.review_queue.filter(r => !r.resolved)
    };
  }

  const [supRes, prodRes, custRes, ordRes, rqRes, setRes] = await Promise.all([
    sb.from('suppliers').select('*').order('created_at', { ascending: true }),
    sb.from('products').select('*').order('created_at', { ascending: false }),
    sb.from('customers').select('*').order('updated_at', { ascending: false }),
    sb.from('orders').select('*').order('created_at', { ascending: true }),
    sb.from('ai_review_queue').select('*').eq('resolved', false).order('created_at', { ascending: false }),
    sb.from('settings').select('*').eq('id', 1).maybeSingle()
  ]);

  const rawSet = setRes.data;
  const sellerIds: string[] = rawSet?.seller_line_user_ids || [];
  const settings: AppSettings = {
    group_name: rawSet?.group_name || '✨ 嘟嘟FUN購 200人好物團購群',
    target_group_id: rawSet?.target_group_id || '',
    seller_line_user_ids: sellerIds,
    sellers: sellerIds.map((id, i) => ({ name: i === 0 ? '賣家主帳號' : `小幫手 ${i}`, id })),
    binding_detect_mode: Boolean(rawSet?.binding_detect_mode),
    store_name: rawSet?.store_name || '嘟嘟FUN購',
    receipt_footer: rawSet?.receipt_footer || '嘟嘟FUN購歡迎您再次光臨！',
    receipt_phone: rawSet?.receipt_phone || '嘟媽：0922-207-533',
    pickup_note: rawSet?.pickup_note || '現場取貨付款。'
  };

  return {
    mode: 'supabase',
    settings,
    suppliers: (supRes.data || []) as Supplier[],
    products: (prodRes.data || []) as Product[],
    customers: (custRes.data || []) as Customer[],
    orders: (ordRes.data || []) as Order[],
    review_queue: (rqRes.data || []) as ReviewQueueItem[]
  };
}

export async function createProduct(input: {
  code: string;
  name: string;
  description: string;
  cost_price: number;
  sell_price: number;
  supplier_id: string | null;
  show_image: boolean;
  image_url: string | null;
  thumb: string;
  status?: ProductStatus;
  created_via?: 'admin' | 'ai_group';
  ai_confidence?: number | null;
}): Promise<Product> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const db = readDemoDB();
    const product: Product = {
      id: 'p_' + Date.now(),
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      description: input.description.trim(),
      cost_price: Number(input.cost_price) || 0,
      sell_price: Number(input.sell_price) || 0,
      supplier_id: input.supplier_id || null,
      show_image: input.show_image,
      image_url: input.image_url,
      thumb: input.thumb || 'box',
      status: input.status || 'open',
      created_via: input.created_via || 'admin',
      ai_confidence: input.ai_confidence ?? null,
      created_at: nowIsoDate()
    };
    db.products.unshift(product);
    writeDemoDB(db);
    return product;
  }

  const { data, error } = await sb
    .from('products')
    .insert({
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      description: input.description.trim(),
      cost_price: Number(input.cost_price) || 0,
      sell_price: Number(input.sell_price) || 0,
      supplier_id: input.supplier_id || null,
      show_image: input.show_image,
      image_url: input.image_url,
      thumb: input.thumb || 'box',
      status: input.status || 'open',
      created_via: input.created_via || 'admin',
      ai_confidence: input.ai_confidence ?? null
    })
    .select()
    .single();
  if (error) throw error;
  return data as Product;
}

export async function updateProduct(id: string, patch: Partial<Product>): Promise<Product | null> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const db = readDemoDB();
    const p = db.products.find(x => x.id === id);
    if (!p) return null;
    Object.assign(p, patch);
    if (patch.status === 'arrived') {
      db.orders
        .filter(o => o.product_id === id && o.fulfillment_status === 'pending')
        .forEach(o => { o.fulfillment_status = 'ready'; });
    }
    writeDemoDB(db);
    return p;
  }

  const { data, error } = await sb.from('products').update(patch).eq('id', id).select().single();
  if (error) throw error;
  if (patch.status === 'arrived') {
    await sb
      .from('orders')
      .update({ fulfillment_status: 'ready' })
      .eq('product_id', id)
      .eq('fulfillment_status', 'pending');
  }
  return data as Product;
}

export async function ensureCustomer(params: {
  line_user_id?: string;
  display_name: string;
  picture_url?: string | null;
  note?: string;
}): Promise<Customer> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const db = readDemoDB();
    let cust = params.line_user_id
      ? db.customers.find(c => c.line_user_id === params.line_user_id)
      : undefined;
    if (!cust) {
      cust = db.customers.find(c => normName(c.display_name) === normName(params.display_name));
    }
    if (!cust) {
      cust = {
        line_user_id: params.line_user_id || 'manual_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        display_name: params.display_name.trim(),
        picture_url: params.picture_url || null,
        note: params.note || ''
      };
      db.customers.push(cust);
      writeDemoDB(db);
    } else if (params.display_name && params.line_user_id) {
      cust.display_name = params.display_name;
      if (params.picture_url) cust.picture_url = params.picture_url;
      writeDemoDB(db);
    }
    return cust;
  }

  if (params.line_user_id) {
    const { data } = await sb
      .from('customers')
      .upsert({
        line_user_id: params.line_user_id,
        display_name: params.display_name.trim(),
        picture_url: params.picture_url || null,
        updated_at: new Date().toISOString()
      })
      .select()
      .single();
    return data as Customer;
  }

  const { data: existingList } = await sb.from('customers').select('*');
  const matched = (existingList || []).find(
    (c: Customer) => normName(c.display_name) === normName(params.display_name)
  );
  if (matched) return matched as Customer;

  const newId = 'manual_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
  const { data, error } = await sb
    .from('customers')
    .insert({
      line_user_id: newId,
      display_name: params.display_name.trim(),
      note: params.note || '手動建單'
    })
    .select()
    .single();
  if (error) throw error;
  return data as Customer;
}

export async function createOrder(input: {
  product_id: string | null;
  custom_name?: string | null;
  customer_line_user_id: string;
  quantity: number;
  unit_price: number;
  unit_cost: number;
  fulfillment_status?: FulfillmentStatus;
  seller_note?: string;
  source_type: OrderSourceType;
  source_message_id?: string | null;
  raw_message?: string;
  ai_confidence?: number | null;
  order_month?: string;
}): Promise<Order> {
  const sb = getSupabaseAdmin();
  const orderMonth = input.order_month || nowMonth();
  if (!sb) {
    const db = readDemoDB();
    const order: Order = {
      id: 'ord_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      product_id: input.product_id,
      custom_name: input.custom_name || null,
      customer_line_user_id: input.customer_line_user_id,
      quantity: Math.max(1, Number(input.quantity) || 1),
      unit_price: Math.max(0, Number(input.unit_price) || 0),
      unit_cost: Math.max(0, Number(input.unit_cost) || 0),
      fulfillment_status: input.fulfillment_status || 'pending',
      seller_note: input.seller_note || '',
      source_type: input.source_type,
      source_message_id: input.source_message_id || null,
      raw_message: input.raw_message || '',
      ai_confidence: input.ai_confidence ?? null,
      order_month: orderMonth,
      created_at: nowShortStamp()
    };
    db.orders.push(order);
    writeDemoDB(db);
    return order;
  }

  const { data, error } = await sb
    .from('orders')
    .insert({
      product_id: input.product_id,
      custom_name: input.custom_name || null,
      customer_line_user_id: input.customer_line_user_id,
      quantity: Math.max(1, Number(input.quantity) || 1),
      unit_price: Math.max(0, Number(input.unit_price) || 0),
      unit_cost: Math.max(0, Number(input.unit_cost) || 0),
      fulfillment_status: input.fulfillment_status || 'pending',
      seller_note: input.seller_note || '',
      source_type: input.source_type,
      source_message_id: input.source_message_id || null,
      raw_message: input.raw_message || '',
      ai_confidence: input.ai_confidence ?? null,
      order_month: orderMonth
    })
    .select()
    .single();
  if (error) throw error;
  return data as Order;
}

export async function updateOrder(
  id: string,
  patch: Partial<Pick<Order, 'fulfillment_status' | 'seller_note' | 'quantity'>>
): Promise<Order | null> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const db = readDemoDB();
    const o = db.orders.find(x => x.id === id);
    if (!o) return null;
    Object.assign(o, patch);
    writeDemoDB(db);
    return o;
  }
  const { data, error } = await sb.from('orders').update(patch).eq('id', id).select().single();
  if (error) throw error;
  return data as Order;
}

export async function toggleProductCustomerOrdersPickup(productId: string, customerId: string): Promise<FulfillmentStatus> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const db = readDemoDB();
    const list = db.orders.filter(o => o.product_id === productId && o.customer_line_user_id === customerId);
    const allPicked = list.length > 0 && list.every(o => o.fulfillment_status === 'picked_up');
    const next: FulfillmentStatus = allPicked ? 'ready' : 'picked_up';
    list.forEach(o => { o.fulfillment_status = next; });
    writeDemoDB(db);
    return next;
  }
  const { data } = await sb
    .from('orders')
    .select('id, fulfillment_status')
    .eq('product_id', productId)
    .eq('customer_line_user_id', customerId);
  const allPicked = (data || []).length > 0 && (data || []).every(o => o.fulfillment_status === 'picked_up');
  const next: FulfillmentStatus = allPicked ? 'ready' : 'picked_up';
  await sb
    .from('orders')
    .update({ fulfillment_status: next })
    .eq('product_id', productId)
    .eq('customer_line_user_id', customerId);
  return next;
}

export async function deleteOrder(id: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const db = readDemoDB();
    db.orders = db.orders.filter(o => o.id !== id);
    writeDemoDB(db);
    return;
  }
  await sb.from('orders').delete().eq('id', id);
}

export async function addReviewQueueItem(item: Omit<ReviewQueueItem, 'id' | 'resolved' | 'created_at'>): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const db = readDemoDB();
    db.review_queue.unshift({
      ...item,
      id: 'rq_' + Date.now(),
      resolved: false,
      created_at: nowShortStamp()
    });
    writeDemoDB(db);
    return;
  }
  await sb.from('ai_review_queue').insert({ ...item, resolved: false });
}

export async function resolveReviewQueueItem(
  id: string,
  action: 'approve' | 'ignore',
  productId?: string,
  quantity?: number
): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const db = readDemoDB();
    const q = db.review_queue.find(x => x.id === id);
    if (!q) return;
    q.resolved = true;
    if (action === 'approve' && productId) {
      const p = db.products.find(x => x.id === productId);
      if (p) {
        if (!db.customers.find(c => c.line_user_id === q.line_user_id)) {
          db.customers.push({ line_user_id: q.line_user_id, display_name: q.display_name, note: '' });
        }
        db.orders.push({
          id: 'ord_' + Date.now(),
          product_id: p.id,
          custom_name: null,
          customer_line_user_id: q.line_user_id,
          quantity: Math.max(1, Number(quantity) || q.suggested_qty || 1),
          unit_price: p.sell_price,
          unit_cost: p.cost_price,
          fulfillment_status: p.status === 'arrived' ? 'ready' : 'pending',
          seller_note: '',
          source_type: 'line_chat',
          raw_message: q.raw_message + '（人工確認）',
          order_month: nowMonth(),
          created_at: nowShortStamp()
        });
      }
    }
    writeDemoDB(db);
    return;
  }

  const { data: q } = await sb.from('ai_review_queue').select('*').eq('id', id).single();
  if (!q) return;
  await sb.from('ai_review_queue').update({ resolved: true }).eq('id', id);
  if (action === 'approve' && productId) {
    const { data: p } = await sb.from('products').select('*').eq('id', productId).single();
    if (p) {
      await ensureCustomer({ line_user_id: q.line_user_id, display_name: q.display_name });
      await createOrder({
        product_id: p.id,
        customer_line_user_id: q.line_user_id,
        quantity: Math.max(1, Number(quantity) || q.suggested_qty || 1),
        unit_price: p.sell_price,
        unit_cost: p.cost_price,
        fulfillment_status: p.status === 'arrived' ? 'ready' : 'pending',
        source_type: 'line_chat',
        raw_message: q.raw_message + '（人工確認）'
      });
    }
  }
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const db = readDemoDB();
    Object.assign(db.settings, patch);
    writeDemoDB(db);
    return db.settings;
  }
  const { data, error } = await sb
    .from('settings')
    .update({
      group_name: patch.group_name,
      target_group_id: patch.target_group_id,
      seller_line_user_ids: patch.seller_line_user_ids,
      binding_detect_mode: patch.binding_detect_mode,
      store_name: patch.store_name,
      receipt_footer: patch.receipt_footer,
      receipt_phone: patch.receipt_phone,
      pickup_note: patch.pickup_note,
      updated_at: new Date().toISOString()
    })
    .eq('id', 1)
    .select()
    .single();
  if (error) throw error;
  return {
    ...(await getBootstrapData()).settings,
    ...data
  };
}

// ==================== WEBHOOK IDEMPOTENCY & 60s MESSAGE MAPPING ====================

export async function recordWebhookEventOnce(webhookEventId: string): Promise<boolean> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const db = readDemoDB();
    if (db.webhook_events.includes(webhookEventId)) return false;
    db.webhook_events.push(webhookEventId);
    if (db.webhook_events.length > 500) db.webhook_events = db.webhook_events.slice(-500);
    writeDemoDB(db);
    return true;
  }
  const { error } = await sb.from('webhook_events_log').insert({ webhook_event_id: webhookEventId });
  return !error;
}

export async function recordLineMapping(params: {
  line_message_id: string;
  product_id: string | null;
  message_type: 'text' | 'image';
  seller_line_user_id: string;
}) {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const db = readDemoDB();
    db.line_mappings.push({ ...params, created_at: Date.now() });
    writeDemoDB(db);
    return;
  }
  await sb.from('line_message_mappings').upsert(params);
}

export async function bindRecentSellerImagesToProduct(sellerLineUserId: string, productId: string) {
  const sb = getSupabaseAdmin();
  const cutoffMs = Date.now() - 60_000;
  if (!sb) {
    const db = readDemoDB();
    db.line_mappings
      .filter(m => m.seller_line_user_id === sellerLineUserId && !m.product_id && m.created_at >= cutoffMs)
      .forEach(m => { m.product_id = productId; });
    writeDemoDB(db);
    return;
  }
  const cutoffIso = new Date(cutoffMs).toISOString();
  await sb
    .from('line_message_mappings')
    .update({ product_id: productId })
    .eq('seller_line_user_id', sellerLineUserId)
    .is('product_id', null)
    .gte('created_at', cutoffIso);
}

export async function findProductByQuotedMessageId(quotedMessageId: string): Promise<Product | null> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const db = readDemoDB();
    const map = db.line_mappings.find(m => m.line_message_id === quotedMessageId && m.product_id);
    if (!map) return null;
    return db.products.find(p => p.id === map.product_id) || null;
  }
  const { data: map } = await sb
    .from('line_message_mappings')
    .select('product_id')
    .eq('line_message_id', quotedMessageId)
    .maybeSingle();
  if (!map?.product_id) return null;
  const { data: p } = await sb.from('products').select('*').eq('id', map.product_id).maybeSingle();
  return (p as Product) || null;
}

export function isSupabaseLive(): boolean {
  return isSupabaseConfigured();
}
