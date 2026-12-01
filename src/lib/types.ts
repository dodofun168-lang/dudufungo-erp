export type ProductStatus = 'draft' | 'open' | 'closed' | 'arrived' | 'completed';
export type FulfillmentStatus = 'pending' | 'ready' | 'picked_up';
export type OrderSourceType = 'line_chat' | 'liff_order' | 'note_ai_import' | 'manual';

export interface Supplier {
  id: string;
  name: string;
  contact_info: string;
}

export interface Product {
  id: string;
  code: string;
  name: string;
  description: string;
  thumb: string;
  show_image: boolean;
  image_url: string | null;
  cost_price: number;
  sell_price: number;
  status: ProductStatus;
  created_via: 'admin' | 'ai_group';
  ai_confidence?: number | null;
  supplier_id: string | null;
  created_at: string;
}

export interface Customer {
  line_user_id: string;
  display_name: string;
  picture_url?: string | null;
  note: string;
  updated_at?: string;
}

export interface Order {
  id: string;
  product_id: string | null;
  custom_name?: string | null;
  customer_line_user_id: string;
  quantity: number;
  unit_price: number;
  unit_cost: number;
  fulfillment_status: FulfillmentStatus;
  seller_note: string;
  source_type: OrderSourceType;
  source_message_id?: string | null;
  raw_message: string;
  ai_confidence?: number | null;
  order_month: string; // YYYY-MM
  created_at: string;
}

export interface ReviewQueueItem {
  id: string;
  line_message_id?: string | null;
  line_user_id: string;
  display_name: string;
  raw_message: string;
  quoted_message_id?: string | null;
  suggested_product_id: string | null;
  suggested_qty: number;
  reason: string;
  reason_label: string;
  resolved: boolean;
  created_at: string;
}

export interface SellerInfo {
  name: string;
  id: string;
}

export interface AppSettings {
  group_name: string;
  target_group_id: string;
  seller_line_user_ids: string[];
  sellers: SellerInfo[];
  binding_detect_mode: boolean;
  store_name: string;
  receipt_footer: string;
  receipt_phone: string;
  pickup_note: string;
}

export interface BootstrapPayload {
  mode: 'supabase' | 'demo';
  settings: AppSettings;
  suppliers: Supplier[];
  products: Product[];
  customers: Customer[];
  orders: Order[];
  review_queue: ReviewQueueItem[];
}

export interface NoteImportEntry {
  display_name: string;
  action: 'add' | 'update' | 'cancel';
  quantity: number;
  raw_snippet: string;
  confidence: number;
  matched_customer_id?: string | null;
}
