import type { AppSettings, Customer, Order, Product } from './types';

export interface ReadyReceiptItem {
  name: string;
  qty: number;
  unit_price: number;
  subtotal: number;
}

export interface ReadyReceiptData {
  customer: Customer;
  items: ReadyReceiptItem[];
  totalQty: number;
  totalAmt: number;
  dateStr: string;
  slipNo: string;
}

export function fmtMoney(n: number): string {
  return 'NT$ ' + Number(n || 0).toLocaleString('zh-TW');
}

export function getOrderItemLabel(o: Order, products: Product[], withCode = true): string {
  if (o.custom_name) return o.custom_name;
  const p = products.find(x => x.id === o.product_id);
  if (!p) return '未知商品';
  return withCode ? `[#${p.code}] ${p.name}` : p.name;
}

export function formatListingDate(createdAt: string): string {
  if (!createdAt) return '';
  const m = String(createdAt).match(/^\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : createdAt;
}

export function buildReadyReceiptData(
  customer: Customer,
  orders: Order[],
  products: Product[]
): ReadyReceiptData {
  const items: ReadyReceiptItem[] = orders
    .filter(o => o.customer_line_user_id === customer.line_user_id && o.fulfillment_status === 'ready')
    .map(o => ({
      name: getOrderItemLabel(o, products, false),
      qty: o.quantity,
      unit_price: o.unit_price,
      subtotal: o.quantity * o.unit_price
    }));

  const totalQty = items.reduce((s, it) => s + it.qty, 0);
  const totalAmt = items.reduce((s, it) => s + it.subtotal, 0);
  const now = new Date();
  const dateStr = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}`;
  const slipNo = String(79600 + (customer.line_user_id.charCodeAt(customer.line_user_id.length - 1) || 51));
  return { customer, items, totalQty, totalAmt, dateStr, slipNo };
}

/**
 * 繪製 902.jpg 風格高解析度明細表圖片（供剪刀一鍵複製貼給 LINE 客人）
 */
export function renderCustomerTableCanvas(
  canvas: HTMLCanvasElement,
  data: ReadyReceiptData,
  storeName: string
) {
  const dpr = 2;
  const W = 740;
  const pad = 12;
  const headerH = 38;
  const thH = 32;
  const rowH = 32;
  const minRows = Math.max(data.items.length + 2, 6);
  const tableH = thH + minRows * rowH;
  const footerH = 38;
  const H = pad + headerH + tableH + 8 + footerH + pad;

  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = '100%';
  canvas.style.maxWidth = W + 'px';
  canvas.style.height = 'auto';

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  ctx.fillStyle = '#f3f4f6';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#1f2937';
  ctx.font = '600 16px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(`單號: ${data.slipNo}    客戶: ${data.customer.display_name}    日期: ${data.dateStr}`, pad, pad + headerH / 2);

  ctx.fillStyle = '#4b5563';
  ctx.font = '600 14px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(storeName || '嘟嘟FUN購', W - pad, pad + headerH / 2);

  const tableX = pad;
  const tableY = pad + headerH;
  const tableW = W - pad * 2;
  const cols: Array<{ label: string; w: number; align: CanvasTextAlign }> = [
    { label: '序號', w: 62, align: 'center' },
    { label: '名稱', w: 384, align: 'left' },
    { label: '數量', w: 80, align: 'right' },
    { label: '單價', w: 90, align: 'right' },
    { label: '金額', w: 100, align: 'right' }
  ];

  ctx.fillStyle = '#f5f5f5';
  ctx.fillRect(tableX, tableY, tableW, thH);

  ctx.fillStyle = '#739be0';
  ctx.fillRect(tableX, tableY + thH, tableW, minRows * rowH);

  let cx = tableX;
  ctx.font = '600 15px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  cols.forEach((col, ci) => {
    ctx.fillStyle = '#111827';
    ctx.textAlign = col.align;
    const tx = col.align === 'center' ? cx + col.w / 2 : col.align === 'right' ? cx + col.w - 10 : cx + 10;
    ctx.fillText(col.label, tx, tableY + thH / 2);

    if (ci > 0) {
      ctx.strokeStyle = '#9ca3af';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, tableY);
      ctx.lineTo(cx, tableY + thH);
      ctx.stroke();

      ctx.strokeStyle = '#dbeafe';
      ctx.beginPath();
      ctx.moveTo(cx, tableY + thH);
      ctx.lineTo(cx, tableY + tableH);
      ctx.stroke();
    }
    cx += col.w;
  });

  for (let r = 0; r < minRows; r++) {
    const ry = tableY + thH + r * rowH;
    ctx.strokeStyle = '#e5eefc';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tableX, ry);
    ctx.lineTo(tableX + tableW, ry);
    ctx.stroke();

    const item = data.items[r];
    if (item) {
      let rx = tableX;
      ctx.fillStyle = '#111827';
      ctx.font = '500 15px "Noto Sans TC", "Microsoft JhengHei", sans-serif';

      let displayName = item.name;
      while (ctx.measureText(displayName).width > cols[1].w - 22 && displayName.length > 4) {
        displayName = displayName.slice(0, -1);
      }
      if (displayName !== item.name) displayName += '...';

      const vals = [String(r + 1), displayName, String(item.qty), String(item.unit_price), String(item.subtotal)];
      cols.forEach((col, ci) => {
        ctx.textAlign = col.align;
        const tx = col.align === 'center' ? rx + col.w / 2 : col.align === 'right' ? rx + col.w - 10 : rx + 10;
        ctx.fillText(vals[ci], tx, ry + rowH / 2);
        rx += col.w;
      });
    }
  }

  ctx.strokeStyle = '#4b5563';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(tableX, tableY, tableW, tableH);
  ctx.beginPath();
  ctx.moveTo(tableX, tableY + thH);
  ctx.lineTo(tableX + tableW, tableY + thH);
  ctx.stroke();

  const sumW = 360;
  const sumX = tableX + tableW - sumW;
  const sumY = tableY + tableH + 8;
  ctx.fillStyle = '#739be0';
  ctx.fillRect(sumX, sumY, sumW, footerH);
  ctx.strokeStyle = '#4b5563';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(sumX, sumY, sumW, footerH);

  ctx.fillStyle = '#fef08a';
  ctx.font = '700 18px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`合計數量: ${data.totalQty}`, sumX + 26, sumY + footerH / 2);
  ctx.textAlign = 'right';
  ctx.fillText(`總金額: ${data.totalAmt}`, sumX + sumW - 18, sumY + footerH / 2);
}

/**
 * 58mm 熱感應小票 HTML（抬頭嘟嘟FUN購、日期無時分秒、不印備註、最後二行置中）
 */
export function buildReceiptPaperHTML(data: ReadyReceiptData, settings: AppSettings): string {
  const store = settings.store_name || '嘟嘟FUN購';
  return `
    <div class="receipt-paper mx-auto text-[12px]">
      <div style="text-align:center;font-size:16px;font-weight:700;letter-spacing:1px;">${store}</div>
      <div class="receipt-solid"></div>
      <div style="text-align:center;font-size:20px;font-weight:700;margin-top:4px;letter-spacing:2px;">${data.customer.display_name}</div>
      <div style="text-align:center;font-size:20px;font-weight:700;margin:2px 0 6px;">$${data.totalAmt}</div>
      <div style="display:flex;justify-content:space-between;font-size:11px;color:#333;margin-bottom:6px;">
        <span>${data.dateStr}</span>
        <span>單號:${data.slipNo}</span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 30px 38px 44px;font-size:11px;font-weight:600;padding-bottom:3px;border-bottom:1px dashed #333;">
        <span>名稱</span>
        <span style="text-align:right;">數量</span>
        <span style="text-align:right;">單價</span>
        <span style="text-align:right;">金額</span>
      </div>
      <div style="padding:4px 0;">
        ${data.items.map(it => `
          <div style="display:grid;grid-template-columns:1fr 30px 38px 44px;font-size:11px;padding:4px 0;align-items:start;">
            <span style="padding-right:4px;word-break:break-all;">${it.name}</span>
            <span style="text-align:right;">${it.qty}</span>
            <span style="text-align:right;">${it.unit_price}</span>
            <span style="text-align:right;">${it.subtotal}</span>
          </div>
        `).join('')}
      </div>
      <div class="receipt-dash"></div>
      <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;padding:4px 0;">
        <span>合計數量 ${data.totalQty}</span>
        <span>總金額 ${data.totalAmt}</span>
      </div>
      <div style="margin-top:10px;font-size:11px;line-height:1.6;text-align:center;">
        <div>${settings.receipt_footer || '嘟嘟FUN購歡迎您再次光臨！'}</div>
        <div>${settings.receipt_phone || ''}</div>
      </div>
    </div>
  `;
}
