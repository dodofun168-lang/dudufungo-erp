import { after, NextResponse } from 'next/server';
import { getGroupMemberProfile, shouldInvokeOrderAI, verifyLineSignature } from '@/lib/line';
import { parseCustomerOrder, parseSellerPost } from '@/lib/gemini';
import {
  addReviewQueueItem,
  bindRecentSellerImagesToProduct,
  createOrder,
  createProduct,
  ensureCustomer,
  findProductByQuotedMessageId,
  getBootstrapData,
  recordLineMapping,
  recordWebhookEventOnce,
  updateOrder,
  updateSettings
} from '@/lib/store';

interface LineWebhookEvent {
  webhookEventId?: string;
  type: string;
  source?: {
    type?: string;
    groupId?: string;
    userId?: string;
  };
  message?: {
    id: string;
    type: string;
    text?: string;
    quotedMessageId?: string;
  };
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get('x-line-signature');

  // 正式環境有設定 LINE_CHANNEL_SECRET 時強制驗證 HMAC-SHA256 簽章
  if (process.env.LINE_CHANNEL_SECRET && !verifyLineSignature(rawBody, signature)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let body: { events?: LineWebhookEvent[] };
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const events = body.events || [];

  // 立即回傳 HTTP 200，將 AI 解析與資料庫寫入交由 Next.js after() 非同步處理（防 LINE 逾時重送）
  after(async () => {
    for (const ev of events) {
      try {
        await handleLineEvent(ev);
      } catch (err) {
        console.error('[LINE Webhook Error]', err);
      }
    }
  });

  return NextResponse.json({ ok: true });
}

async function handleLineEvent(ev: LineWebhookEvent) {
  if (ev.type !== 'message' || !ev.message || !ev.source?.userId) return;

  // 1. 冪等去重
  const eventId = ev.webhookEventId || ev.message.id;
  const isNew = await recordWebhookEventOnce(eventId);
  if (!isNew) return;

  const data = await getBootstrapData();
  const { settings, products, orders } = data;
  const userId = ev.source.userId;
  const groupId = ev.source.groupId || '';
  const msg = ev.message;

  // 2. 賣家初始化指令：/綁定賣家
  if (msg.type === 'text' && msg.text?.trim() === '/綁定賣家' && groupId) {
    if (settings.binding_detect_mode || settings.seller_line_user_ids.length === 0) {
      const nextSellers = Array.from(new Set([...settings.seller_line_user_ids, userId]));
      await updateSettings({
        target_group_id: groupId,
        seller_line_user_ids: nextSellers,
        binding_detect_mode: false
      });
    }
    return;
  }

  // 若已綁定特定群組，忽略非目標群組訊息
  if (settings.target_group_id && groupId && groupId !== settings.target_group_id) {
    return;
  }

  const isSeller = settings.seller_line_user_ids.includes(userId);

  // 3. 賣家發文處理（軌道 A + 軌道 C + 60 秒圖文聚合）
  if (isSeller) {
    if (msg.type === 'image') {
      await recordLineMapping({
        line_message_id: msg.id,
        product_id: null,
        message_type: 'image',
        seller_line_user_id: userId
      });
      return;
    }

    if (msg.type === 'text' && msg.text) {
      // 軌道 A：偵測 [#A01] 短代碼
      const codeMatch = msg.text.match(/\[#([A-Za-z0-9]+)\]/);
      if (codeMatch) {
        const prod = products.find(p => p.code.toUpperCase() === codeMatch[1].toUpperCase());
        if (prod) {
          await recordLineMapping({
            line_message_id: msg.id,
            product_id: prod.id,
            message_type: 'text',
            seller_line_user_id: userId
          });
          await bindRecentSellerImagesToProduct(userId, prod.id);
        }
        return;
      }

      // 軌道 C：群組直接發文 → Gemini 判斷是否為商品上架文並建立 draft 草稿
      const parsed = await parseSellerPost(msg.text);
      if (parsed.is_product_post && parsed.confidence >= 0.75) {
        const nextCode = 'A' + String(products.length + 1).padStart(2, '0');
        const created = await createProduct({
          code: nextCode,
          name: parsed.name || '群組自動偵測商品',
          description: parsed.description || msg.text,
          cost_price: 0,
          sell_price: parsed.sell_price || 0,
          supplier_id: null,
          show_image: false,
          image_url: null,
          thumb: 'box',
          status: 'draft',
          created_via: 'ai_group',
          ai_confidence: parsed.confidence
        });
        await recordLineMapping({
          line_message_id: msg.id,
          product_id: created.id,
          message_type: 'text',
          seller_line_user_id: userId
        });
        await bindRecentSellerImagesToProduct(userId, created.id);
      }
    }
    return;
  }

  // 4. 客戶靜默喊單解析
  if (msg.type !== 'text' || !msg.text) return;
  if (!shouldInvokeOrderAI(msg.text)) return;

  const profile = groupId ? await getGroupMemberProfile(groupId, userId) : null;
  const customer = await ensureCustomer({
    line_user_id: userId,
    display_name: profile?.displayName || `LINE用戶_${userId.slice(-4)}`,
    picture_url: profile?.pictureUrl || null
  });

  const lockedProduct = msg.quotedMessageId
    ? await findProductByQuotedMessageId(msg.quotedMessageId)
    : null;
  const openProducts = products.filter(p => p.status === 'open');

  const existingQtyByProductId: Record<string, number> = {};
  orders
    .filter(o => o.customer_line_user_id === customer.line_user_id && o.product_id)
    .forEach(o => {
      existingQtyByProductId[o.product_id!] = (existingQtyByProductId[o.product_id!] || 0) + o.quantity;
    });

  const aiResult = await parseCustomerOrder({
    rawMessage: msg.text,
    lockedProduct,
    openProducts,
    existingQtyByProductId
  });

  if (!aiResult.is_order_related) return;

  if (!aiResult.items.length || aiResult.items.some(i => i.confidence < 0.85)) {
    await addReviewQueueItem({
      line_message_id: msg.id,
      line_user_id: customer.line_user_id,
      display_name: customer.display_name,
      raw_message: msg.text,
      quoted_message_id: msg.quotedMessageId || null,
      suggested_product_id: aiResult.items[0]?.product_id || lockedProduct?.id || openProducts[0]?.id || null,
      suggested_qty: aiResult.items[0]?.quantity || 1,
      reason: 'low_confidence',
      reason_label: aiResult.reason || 'AI 信心度不足，請人工確認'
    });
    return;
  }

  for (const item of aiResult.items) {
    const prod = products.find(p => p.id === item.product_id);
    if (!prod || prod.status !== 'open') {
      await addReviewQueueItem({
        line_message_id: msg.id,
        line_user_id: customer.line_user_id,
        display_name: customer.display_name,
        raw_message: msg.text,
        quoted_message_id: msg.quotedMessageId || null,
        suggested_product_id: prod?.id || null,
        suggested_qty: item.quantity || 1,
        reason: 'closed_product',
        reason_label: prod ? `目標商品 #${prod.code} 目前非收單中狀態` : '找不到對應商品'
      });
      continue;
    }

    if (item.action === 'add' && item.quantity > 0) {
      await createOrder({
        product_id: prod.id,
        customer_line_user_id: customer.line_user_id,
        quantity: item.quantity,
        unit_price: prod.sell_price,
        unit_cost: prod.cost_price,
        fulfillment_status: 'pending',
        source_type: 'line_chat',
        source_message_id: msg.id,
        raw_message: msg.text,
        ai_confidence: item.confidence
      });
    } else if (item.action === 'update' && item.quantity > 0) {
      const existing = orders.find(
        o => o.product_id === prod.id && o.customer_line_user_id === customer.line_user_id && o.fulfillment_status === 'pending'
      );
      if (existing) {
        await updateOrder(existing.id, { quantity: item.quantity });
      } else {
        await createOrder({
          product_id: prod.id,
          customer_line_user_id: customer.line_user_id,
          quantity: item.quantity,
          unit_price: prod.sell_price,
          unit_cost: prod.cost_price,
          fulfillment_status: 'pending',
          source_type: 'line_chat',
          source_message_id: msg.id,
          raw_message: msg.text,
          ai_confidence: item.confidence
        });
      }
    }
  }
}
