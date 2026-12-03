import { GoogleGenAI, Type } from '@google/genai';
import type { NoteImportEntry, Product } from './types';

function getAI() {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  return new GoogleGenAI({ apiKey: key });
}

export interface SellerPostParseResult {
  is_product_post: boolean;
  name: string;
  sell_price: number;
  description: string;
  confidence: number;
}

export interface CustomerOrderItem {
  action: 'add' | 'update' | 'cancel';
  product_id: string;
  quantity: number;
  confidence: number;
}

export interface CustomerOrderParseResult {
  is_order_related: boolean;
  items: CustomerOrderItem[];
  reason: string;
}

function normalizeText(s: string): string {
  return s
    .replace(/[＋]/g, '+')
    .replace(/[－]/g, '-')
    .replace(/\s+/g, '')
    .toLowerCase();
}

function fallbackParseSellerPost(text: string): SellerPostParseResult {
  const priceMatch = text.match(/(\d{2,5})\s*(元|\$|塊)/);
  const firstLine = text.split('\n').map(l => l.trim()).find(Boolean) || '群組新商品';
  return {
    is_product_post: Boolean(priceMatch),
    name: firstLine.slice(0, 40),
    sell_price: priceMatch ? Number(priceMatch[1]) : 0,
    description: text,
    confidence: priceMatch ? 0.88 : 0.3
  };
}

function fallbackParseCustomerOrder(params: {
  rawMessage: string;
  lockedProduct?: Product | null;
  openProducts: Product[];
}): CustomerOrderParseResult {
  const msg = params.rawMessage.trim();
  const normMsg = normalizeText(msg);

  const isCancel = /取消|不要了|不要/.test(msg);
  const isUpdate = /改/.test(msg);
  const qtyMatch = msg.match(/[+＋]\s*(\d+)/) || msg.match(/(\d+)\s*(盒|包|罐|組|個|瓶|份|袋|條|箱|顆|支|件)?/);
  const qty = qtyMatch ? Math.max(1, Number(qtyMatch[1])) : 1;

  if (params.lockedProduct) {
    return {
      is_order_related: true,
      items: [
        {
          action: isCancel ? 'cancel' : isUpdate ? 'update' : 'add',
          product_id: params.lockedProduct.id,
          quantity: isCancel ? 0 : qty,
          confidence: 0.95
        }
      ],
      reason: '客戶回覆商品貼文喊單'
    };
  }

  const matchedProducts = params.openProducts.filter(p => {
    const codeNorm = normalizeText(p.code);
    const nameNorm = normalizeText(p.name);
    if (codeNorm && normMsg.includes(codeNorm)) return true;
    if (nameNorm && normMsg.includes(nameNorm)) return true;
    const prefix = nameNorm.slice(0, Math.min(nameNorm.length, 2));
    if (prefix.length >= 2 && normMsg.includes(prefix)) return true;
    return false;
  });

  if (matchedProducts.length === 1) {
    return {
      is_order_related: true,
      items: [
        {
          action: isCancel ? 'cancel' : isUpdate ? 'update' : 'add',
          product_id: matchedProducts[0].id,
          quantity: isCancel ? 0 : qty,
          confidence: 0.9
        }
      ],
      reason: `關鍵字匹配商品「${matchedProducts[0].name}」`
    };
  }

  if (matchedProducts.length === 0 && params.openProducts.length === 1) {
    return {
      is_order_related: true,
      items: [
        {
          action: isCancel ? 'cancel' : isUpdate ? 'update' : 'add',
          product_id: params.openProducts[0].id,
          quantity: isCancel ? 0 : qty,
          confidence: 0.88
        }
      ],
      reason: `目前僅 1 項開團商品，自動對應「${params.openProducts[0].name}」`
    };
  }

  return {
    is_order_related: true,
    items: [],
    reason:
      matchedProducts.length > 1
        ? `同時符合 ${matchedProducts.length} 項商品，請人工確認`
        : '未引用貼文且無法比對單一商品，請人工確認'
  };
}

function fallbackParseNoteComments(rawText?: string): NoteImportEntry[] {
  const lines = (rawText || '').split('\n').map(l => l.trim()).filter(Boolean);
  return lines.map((line, idx) => {
    const parts = line.split(/[：:]/);
    const name = (parts[0] || `客戶${idx + 1}`).trim();
    const m = line.match(/[+＋]\s*(\d+)/) || line.match(/(\d+)/);
    const qty = m ? Math.max(1, Number(m[1])) : 1;
    return {
      display_name: name,
      action: 'add',
      quantity: qty,
      raw_snippet: line,
      confidence: 0.92
    };
  });
}

export async function parseSellerPost(text: string): Promise<SellerPostParseResult> {
  const ai = getAI();
  if (!ai) {
    return fallbackParseSellerPost(text);
  }

  try {
    const res = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `請判斷以下賣家在團購 LINE 群組發送的訊息是否為「新商品開團上架文」，並以 JSON 回傳：\n\n${text}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            is_product_post: { type: Type.BOOLEAN },
            name: { type: Type.STRING },
            sell_price: { type: Type.INTEGER },
            description: { type: Type.STRING },
            confidence: { type: Type.NUMBER }
          },
          required: ['is_product_post', 'name', 'sell_price', 'description', 'confidence']
        }
      }
    });
    return JSON.parse(res.text || '{}') as SellerPostParseResult;
  } catch (err) {
    console.error('[Gemini parseSellerPost fallback]', err);
    return fallbackParseSellerPost(text);
  }
}

export async function parseCustomerOrder(params: {
  rawMessage: string;
  lockedProduct?: Product | null;
  openProducts: Product[];
  existingQtyByProductId: Record<string, number>;
}): Promise<CustomerOrderParseResult> {
  const ai = getAI();
  if (!ai) {
    return fallbackParseCustomerOrder(params);
  }

  const productContext = params.lockedProduct
    ? `【已鎖定目標商品（客戶直接回覆此商品貼文）】\nID: ${params.lockedProduct.id} | 代碼: #${params.lockedProduct.code} | 品名: ${params.lockedProduct.name} | 售價: $${params.lockedProduct.sell_price}`
    : `【目前收單中商品清單】\n${params.openProducts.map(p => `- ID: ${p.id} | 代碼: #${p.code} | 品名: ${p.name} | 售價: $${p.sell_price}`).join('\n')}`;

  const prompt = `你是台灣 LINE 團購 AI 記帳助理。請解析以下客戶訊息的喊單意圖（add 新增、update 修改數量、cancel 取消）。
若訊息為純閒聊請回傳 is_order_related: false。若無法明確判斷對應哪一項商品，請將 confidence 設低於 0.7。

${productContext}

【此客戶目前既有訂單數量】
${JSON.stringify(params.existingQtyByProductId)}

【客戶原始訊息】
${params.rawMessage}`;

  try {
    const res = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            is_order_related: { type: Type.BOOLEAN },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  action: { type: Type.STRING, enum: ['add', 'update', 'cancel'] },
                  product_id: { type: Type.STRING },
                  quantity: { type: Type.INTEGER },
                  confidence: { type: Type.NUMBER }
                },
                required: ['action', 'product_id', 'quantity', 'confidence']
              }
            },
            reason: { type: Type.STRING }
          },
          required: ['is_order_related', 'items', 'reason']
        }
      }
    });

    return JSON.parse(res.text || '{"is_order_related":false,"items":[],"reason":""}') as CustomerOrderParseResult;
  } catch (err) {
    console.error('[Gemini parseCustomerOrder fallback]', err);
    return fallbackParseCustomerOrder(params);
  }
}

export async function parseNoteComments(params: {
  rawText?: string;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<NoteImportEntry[]> {
  const ai = getAI();
  if (!ai) {
    return fallbackParseNoteComments(params.rawText);
  }

  const contents: Array<string | { inlineData: { data: string; mimeType: string } }> = [
    '請從以下 LINE 記事本留言文字或截圖中，解析出每一位客戶的暱稱與喊單數量，輸出 JSON：'
  ];
  if (params.rawText) contents.push(params.rawText);
  if (params.imageBase64 && params.imageMimeType) {
    contents.push({
      inlineData: { data: params.imageBase64, mimeType: params.imageMimeType }
    });
  }

  try {
    const res = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            entries: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  display_name: { type: Type.STRING },
                  action: { type: Type.STRING, enum: ['add', 'update', 'cancel'] },
                  quantity: { type: Type.INTEGER },
                  raw_snippet: { type: Type.STRING },
                  confidence: { type: Type.NUMBER }
                },
                required: ['display_name', 'action', 'quantity', 'raw_snippet', 'confidence']
              }
            }
          },
          required: ['entries']
        }
      }
    });

    const parsed = JSON.parse(res.text || '{"entries":[]}') as { entries: NoteImportEntry[] };
    return parsed.entries || [];
  } catch (err) {
    console.error('[Gemini parseNoteComments fallback]', err);
    return fallbackParseNoteComments(params.rawText);
  }
}
