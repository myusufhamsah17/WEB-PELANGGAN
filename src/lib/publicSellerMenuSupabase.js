const menuImageFilesByProduct = {
  'Coffee Latte': 'suko_menu_01.png',
  'Aren Latte': 'suko_menu_02.png',
  'Regal Latte': 'suko_menu_03.png',
  'Butterscotch Latte': 'suko_menu_04.png',
  'Tiramisu Latte': 'suko_menu_05.png',
  'Caramel Latte': 'suko_menu_06.png',
  'Almond Latte': 'suko_menu_07.png',
  'Hazelnut Latte': 'suko_menu_08.png',
  'Avocado Latte': 'suko_menu_09.png',
  'Mocca Latte': 'suko_menu_10.png',
  'Dirty Matcha': 'suko_menu_13.png',
  Americano: 'suko_menu_14.png',
  'One Peach Berries': 'suko_menu_15.png',
  "Kiwi's Memories": 'suko_menu_16.png',
  'Lemon Black Squash': 'suko_menu_17.png',
  'BB Americano': 'suko_menu_18.png',
  'BB Americano / Black & Blue Berries': 'suko_menu_18.png',
  'Honey Bee': 'suko_menu_19.png',
  'Creamy Milk': 'suko_menu_20.png',
  'Susu Karamel': 'suko_menu_21.png',
  'Susu Karamel / Susu Caramel': 'suko_menu_21.png',
  'Susu Butter': 'suko_menu_22.png',
  'Susu Matcha': 'suko_menu_23.png',
  'Susu Matcha / Matcha Latte': 'suko_menu_23.png',
  'Susu Coklat': 'suko_menu_24.png',
  'Susu Coklat / Chocolate': 'suko_menu_24.png',
  'Susu Tiramisu': 'suko_menu_25.png',
  'Susu Blueberry': 'suko_menu_26.png',
  'Susu Peach': 'suko_menu_28.png',
  'Susu Kiwi': 'suko_menu_29.png',
};

const menuVariantImageFilesByProduct = {
  'Coffee Latte': { 'Latte Strong': 'suko_menu_11.png' },
  'Aren Latte': { 'Aren Strong': 'suko_menu_12.png' },
  'Tiramisu Latte': { Buttercream: 'suko_menu_27.png' },
};

function getMenuImagePath(filename) {
  return filename ? `/menu-images/${filename}` : '';
}

export function createCustomerOrderRequestId(cryptoApi = globalThis.crypto) {
  if (typeof cryptoApi?.randomUUID === 'function') return cryptoApi.randomUUID();
  if (typeof cryptoApi?.getRandomValues !== 'function') {
    throw new Error('Browser ini tidak mendukung pembuatan ID pesanan yang aman.');
  }

  const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function loadPublicSellerMenu(supabase, sellerId) {
  const { data, error } = await supabase.rpc('get_public_seller_stock_menu', {
    p_seller_id: sellerId,
  });
  if (error) throw error;
  if (!data) throw new Error('QR penjual tidak ditemukan atau penjual sedang tidak aktif.');
  if (!data.seller || !Array.isArray(data.products)) {
    throw new Error('Format data menu publik dari Supabase tidak valid.');
  }

  const bestSellerValues = [
    data.best_seller_ids,
    data.best_sellers,
    data.weekly_best_sellers,
    data.seller?.best_seller_ids,
    data.seller?.best_sellers,
  ].find((value) => Array.isArray(value));
  const bestSellerIds = (bestSellerValues || [])
    .map((value) => typeof value === 'object' && value !== null
      ? (value.product_id || value.id)
      : value)
    .filter(Boolean)
    .map(String)
    .slice(0, 6);

  return {
    seller: {
      id: data.seller.id,
      name: data.seller.name,
      driverName: data.seller.driver_name || data.seller.driverName || '',
    },
    bestSellerIds,
    products: data.products.map((product) => ({
      id: product.id,
      name: product.name,
      category: product.category,
      price: Number(product.price),
      stock: Number(product.stock),
      emoji: product.emoji || '☕',
      image: product.image || getMenuImagePath(menuImageFilesByProduct[product.name]),
      isPopular: Boolean(
        product.is_popular
        || product.isPopular
        || product.is_best_seller
        || product.best_seller
      ),
      bestSellerRank: Number(
        product.best_seller_rank
        || product.weekly_rank
        || product.popularity_rank
        || 0,
      ),
      weeklySalesCount: Number(
        product.weekly_sales_count
        || product.weekly_sales
        || product.best_seller_sales
        || 0,
      ),
      variantImages: Object.fromEntries(
        Object.entries(menuVariantImageFilesByProduct[product.name] || {})
          .map(([variant, filename]) => [variant, getMenuImagePath(filename)]),
      ),
      variants: Array.isArray(product.variants) ? product.variants : [],
      priceOptions: Array.isArray(product.price_options)
        ? product.price_options.map(Number)
        : [],
    })),
  };
}

export async function createCustomerOrder(supabase, order) {
  const { data, error } = await supabase.rpc('create_customer_order', {
    p_request_id: order.requestId,
    p_seller_id: order.sellerId,
    p_customer_name: order.customerName,
    p_customer_phone: order.customerPhone,
    p_pickup_note: order.pickupNote,
    p_items: order.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      variant: item.variant,
      unit_price_rupiah: item.unitPrice,
    })),
  });
  if (error) throw error;
  if (!data?.id || !data?.receipt_number || !Number.isFinite(Number(data.total_rupiah))) {
    throw new Error('Data pesanan dari server tidak valid.');
  }
  return {
    id: data.id,
    receiptNumber: data.receipt_number,
    total: Number(data.total_rupiah),
    expiresAt: data.expires_at,
    paymentStatus: data.payment_status,
  };
}

export async function createCustomerQris(supabase, orderId) {
  const { data, error } = await supabase.functions.invoke('customer-create-qris', {
    body: { order_id: orderId },
  });
  if (error) throw error;
  if (!data?.qr_url || !data?.order_id) {
    throw new Error(data?.error || 'Kode QRIS tidak dapat dibuat.');
  }
  return {
    qrUrl: data.qr_url,
    expiresAt: data.expires_at || null,
  };
}

export async function refreshCustomerQrisStatus(supabase, orderId, customerPhone) {
  const { data: payment, error: paymentError } = await supabase.functions.invoke(
    'customer-qris-status',
    { body: { order_id: orderId } },
  );
  if (paymentError) throw paymentError;
  if (payment?.error) throw new Error(payment.error);

  const { data, error } = await supabase.rpc('get_public_customer_order_status', {
    p_order_id: orderId,
    p_customer_phone: customerPhone,
  });
  if (error) throw error;
  if (!data) throw new Error('Pesanan tidak ditemukan. Periksa kembali nomor WhatsApp Anda.');
  return {
    receiptNumber: data.receipt_number,
    paymentStatus: data.payment_status,
    orderStatus: data.order_status,
    total: Number(data.total_rupiah),
    expiresAt: data.expires_at,
  };
}
