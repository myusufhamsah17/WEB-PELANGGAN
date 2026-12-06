import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatRupiah } from '../data.js';
import {
  createCustomerOrderRequestId,
  createCustomerOrder,
  createCustomerQris,
  loadPublicSellerMenu,
  refreshCustomerQrisStatus,
} from '../lib/publicSellerMenuSupabase.js';

function ProductCard({ product, onAdd }) {
  const [selectedVariant, setSelectedVariant] = useState('');
  const [selectedPrice, setSelectedPrice] = useState(product.price);
  const priceOptions = product.priceOptions.length ? product.priceOptions : [product.price];
  const image = product.variantImages?.[selectedVariant] || product.image;

  return (
    <article className="min-w-0 overflow-hidden rounded-2xl border border-[#e8dfd3] bg-white shadow-[0_6px_18px_rgba(73,45,28,.05)]">
      {image ? (
        <img alt={`Foto ${product.name}`} className="aspect-[4/3] w-full object-cover" loading="lazy" src={image} />
      ) : (
        <div aria-hidden="true" className="grid aspect-[4/3] place-items-center bg-[#f1e7db] text-4xl sm:text-5xl">{product.emoji}</div>
      )}
      <div className="flex justify-end px-2 pt-2 sm:px-4 sm:pt-3">
        <StockBadge stock={product.stock} />
      </div>
      <div className="p-3 sm:p-4">
        <p className="m-0 text-[9px] font-semibold uppercase tracking-wide text-[#98714e] sm:text-[11px]">{product.category}</p>
        <h2 className="mb-0 mt-1 break-words font-display text-sm font-extrabold sm:text-lg">{product.name}</h2>
        <p className="mb-0 mt-2 font-display text-sm font-extrabold sm:text-base">{formatRupiah(selectedPrice)}</p>
        {product.variants.length > 0 && (
          <label className="mt-3 block text-[11px] font-semibold text-[#806b5b] sm:text-xs">
            Pilih varian
            <select
              className="mt-1 w-full min-w-0 rounded-lg border border-[#e8dfd3] bg-white px-2 py-2 text-xs text-[#35241b] sm:px-3 sm:text-sm"
              onChange={(event) => setSelectedVariant(event.target.value)}
              value={selectedVariant}
            >
              <option value="">Original</option>
              {product.variants.map((variant) => <option key={variant} value={variant}>{variant}</option>)}
            </select>
          </label>
        )}
        {priceOptions.length > 1 && (
          <label className="mt-3 block text-[11px] font-semibold text-[#806b5b] sm:text-xs">
            Pilih harga
            <select
              className="mt-1 w-full min-w-0 rounded-lg border border-[#e8dfd3] bg-white px-2 py-2 text-xs text-[#35241b] sm:px-3 sm:text-sm"
              onChange={(event) => setSelectedPrice(Number(event.target.value))}
              value={selectedPrice}
            >
              {priceOptions.map((price) => <option key={price} value={price}>{formatRupiah(price)}</option>)}
            </select>
          </label>
        )}
        <button
        className="mt-3 min-h-11 w-full rounded-xl bg-[#805137] px-1.5 py-2.5 text-[10px] font-bold leading-tight text-white transition hover:bg-[#603b28] disabled:cursor-not-allowed disabled:bg-[#c8b7a7] sm:mt-4 sm:px-4 sm:text-sm"
          disabled={product.stock < 1}
          onClick={() => onAdd(product, selectedVariant, Number(selectedPrice))}
          type="button"
        >
          {product.stock > 0 ? 'Tambah ke keranjang' : 'Stok habis'}
        </button>
      </div>
    </article>
  );
}

function getOrderStatusLabel(status) {
  return {
    pending: 'Menunggu pembayaran QRIS',
    paid: 'Pembayaran berhasil — pesanan masuk ke penjual',
    expired: 'Waktu pembayaran habis. Silakan buat pesanan baru.',
    failed: 'Pembayaran gagal. Silakan buat pesanan baru.',
  }[status] || 'Memeriksa status pembayaran';
}

function getPickupStatusLabel(status) {
  return {
    new: 'Menunggu penjual menerima pesanan',
    preparing: 'Pesanan sedang disiapkan',
    ready: 'Pesanan siap diambil',
    completed: 'Pesanan selesai. Terima kasih!',
  }[status] || '';
}

function StockBadge({ stock }) {
  const available = stock > 0;
  return (
    <span className={`inline-flex max-w-full items-center gap-1 rounded-full px-2 py-1 text-[9px] font-bold sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs ${available ? 'bg-[#eaf4e8] text-[#426b39]' : 'bg-[#f4ece8] text-[#8b5545]'}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${available ? 'bg-[#5c8c4a]' : 'bg-[#a76a55]'}`} />
      {available ? `Tersisa ${stock} porsi` : 'Habis'}
    </span>
  );
}

export function PublicSellerMenuPage({ sellerId, supabase }) {
  const [menu, setMenu] = useState(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [cart, setCart] = useState([]);
  const [currentPage, setCurrentPage] = useState('menu');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [pickupNote, setPickupNote] = useState('');
  const [activeOrder, setActiveOrder] = useState(null);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState('');
  const requestId = useRef(null);
  const cartTotal = useMemo(
    () => cart.reduce((total, item) => total + item.price * item.quantity, 0),
    [cart],
  );

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Menu Suko';
    return () => {
      document.title = previousTitle;
    };
  }, []);

  useEffect(() => {
    const handlePageHistory = (event) => {
      setCurrentPage(event.state?.customerOrderPage === 'payment' ? 'payment' : 'menu');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('popstate', handlePageHistory);
    return () => window.removeEventListener('popstate', handlePageHistory);
  }, []);

  useEffect(() => {
    let isActive = true;
    let hasLoaded = false;

    if (!supabase) {
      setError('Menu pelanggan belum dapat diakses karena koneksi Supabase belum dikonfigurasi.');
      setMenu(null);
      setIsLoading(false);
      return undefined;
    }

    const refreshMenu = async () => {
      if (hasLoaded) setIsRefreshing(true);
      try {
        const nextMenu = await loadPublicSellerMenu(supabase, sellerId);
        if (!isActive) return;
        setMenu(nextMenu);
        setError('');
        setLastUpdated(new Date());
      } catch (loadError) {
        console.error('Gagal memuat menu dan stok publik penjual.', loadError);
        if (!isActive) return;
        setMenu(null);
        setError(loadError?.code === 'PGRST202'
          ? 'Menu ini belum disiapkan oleh pengelola. Silakan hubungi penjual.'
          : loadError?.message || 'Menu dan stok belum dapat dimuat.');
      } finally {
        if (isActive) {
          hasLoaded = true;
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    };

    refreshMenu();
    const refreshTimer = window.setInterval(refreshMenu, 20000);
    return () => {
      isActive = false;
      window.clearInterval(refreshTimer);
    };
  }, [sellerId, supabase]);

  useEffect(() => {
    if (!activeOrder?.qrisUrl
      || !['pending', 'paid'].includes(activeOrder.paymentStatus)
      || (activeOrder.paymentStatus === 'paid' && activeOrder.orderStatus === 'completed')
      || !supabase) return undefined;
    let isActive = true;
    let timeout;
    const pollStatus = async () => {
      try {
        const status = await refreshCustomerQrisStatus(
          supabase,
          activeOrder.id,
          activeOrder.customerPhone,
        );
        if (!isActive) return;
        setActiveOrder((current) => current?.id === activeOrder.id
          ? { ...current, ...status }
          : current);
        setOrderError('');
        if (status.paymentStatus === 'expired' || status.paymentStatus === 'failed'
          || (status.paymentStatus === 'paid' && status.orderStatus === 'completed')) return;
      } catch (statusError) {
        if (isActive) {
          setOrderError(statusError?.message || 'Status pembayaran belum dapat diperiksa.');
        }
      }
      if (isActive) timeout = window.setTimeout(pollStatus, 5000);
    };
    timeout = window.setTimeout(pollStatus, 3000);
    return () => {
      isActive = false;
      window.clearTimeout(timeout);
    };
  }, [activeOrder?.id, activeOrder?.qrisUrl, activeOrder?.paymentStatus, activeOrder?.orderStatus, activeOrder?.customerPhone, supabase]);

  const addToCart = (product, variant, price) => {
    setCart((current) => {
      const currentQuantity = current
        .filter((item) => item.product.id === product.id)
        .reduce((total, item) => total + item.quantity, 0);
      if (currentQuantity >= product.stock) return current;
      const key = `${product.id}|${variant}|${price}`;
      const existing = current.find((item) => item.key === key);
      if (existing) {
        return current.map((item) => item.key === key
          ? { ...item, quantity: item.quantity + 1 }
          : item);
      }
      return [...current, {
        key,
        product,
        quantity: 1,
        variant,
        price,
      }];
    });
  };

  const changeCartQuantity = (key, change) => {
    setCart((current) => current
      .map((item) => item.key === key
        ? { ...item, quantity: item.quantity + change }
        : item)
      .filter((item) => item.quantity > 0));
  };

  const openPaymentPage = () => {
    if (cart.length === 0) return;
    window.history.pushState({ customerOrderPage: 'payment' }, '', window.location.href);
    setCurrentPage('payment');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const returnToMenu = () => {
    window.history.back();
  };

  const startQrisPayment = async (order) => {
    setIsSubmittingOrder(true);
    setOrderError('');
    try {
      const payment = await createCustomerQris(supabase, order.id);
      setActiveOrder((current) => current?.id === order.id
        ? { ...current, qrisUrl: payment.qrUrl, expiresAt: payment.expiresAt || current.expiresAt }
        : current);
    } catch (paymentError) {
      setOrderError(paymentError?.message || 'Kode QRIS gagal dibuat. Coba lagi.');
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const submitOrder = async (event) => {
    event.preventDefault();
    if (!menu?.seller?.id || cart.length === 0 || isSubmittingOrder) return;
    setIsSubmittingOrder(true);
    setOrderError('');
    try {
      requestId.current ||= createCustomerOrderRequestId(window.crypto);
      const order = await createCustomerOrder(supabase, {
        requestId: requestId.current,
        sellerId: menu.seller.id,
        customerName,
        customerPhone,
        pickupNote,
        items: cart.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
          variant: item.variant,
          unitPrice: item.price,
        })),
      });
      requestId.current = null;
      const pendingOrder = {
        ...order,
        customerPhone,
        orderStatus: 'new',
      };
      setActiveOrder(pendingOrder);
      setCart([]);
      await startQrisPayment(pendingOrder);
    } catch (submitError) {
      setOrderError(submitError?.message || 'Pesanan gagal dibuat. Periksa stok dan coba lagi.');
      setIsSubmittingOrder(false);
    }
  };

  return (
    <main className={`min-h-screen bg-[#f7f3ed] px-3 text-[#35241b] sm:px-4 ${currentPage === 'menu' && cart.length > 0 ? 'pb-28 sm:pb-32' : 'pb-8 sm:pb-12'}`}>
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e8dfd3] py-4 sm:py-5">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#805137] font-display text-lg font-extrabold text-white">S</span>
            <div>
              <p className="m-0 text-xs font-bold uppercase tracking-[.18em] text-[#806b5b]">Suko</p>
              <p className="m-0 mt-0.5 text-xs text-[#806b5b]">{currentPage === 'menu' ? 'Menu penjual' : 'Pembayaran pesanan'}</p>
            </div>
          </div>
          {currentPage === 'menu' ? (
            <span className="rounded-full border border-[#d8e6d3] bg-white px-3 py-1.5 text-[10px] font-semibold text-[#426b39] sm:text-[11px]">Stok diperbarui otomatis</span>
          ) : (
            <button className="min-h-11 rounded-xl border border-[#e8dfd3] bg-white px-3 py-2 text-sm font-bold text-[#805137]" onClick={returnToMenu} type="button">
              ← Kembali ke menu
            </button>
          )}
        </header>

        {currentPage === 'menu' && (
          <>
        <section className="py-7 sm:py-12">
          <p className="mb-2 text-xs font-bold uppercase tracking-[.2em] text-[#98714e]">Menu hari ini</p>
          <h1 className="m-0 break-words font-display text-2xl font-extrabold tracking-tight sm:text-4xl">
            {menu?.seller.name || 'Lihat menu dan ketersediaan'}
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[#806b5b]">
            Pilih menu, bayar dengan QRIS, lalu ambil pesanan di penjual ini. Stok diperbarui otomatis.
          </p>
        </section>

        {lastUpdated && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#806b5b]" role="status" aria-live="polite">
            <span>
              {isRefreshing ? 'Memperbarui stok…' : `Terakhir diperbarui pukul ${lastUpdated.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`}
            </span>
            <span>Stok diperiksa otomatis setiap 20 detik</span>
          </div>
        )}

        {isLoading ? (
          <section className="rounded-2xl border border-[#e8dfd3] bg-white p-8 text-center text-sm text-[#806b5b]" role="status">
            Memuat menu dan stok…
          </section>
        ) : error ? (
          <section className="rounded-2xl border border-[#ead5cc] bg-white p-6 text-sm text-[#8b5545]" role="alert">
            <h2 className="m-0 font-display text-lg font-bold">Menu belum tersedia</h2>
            <p className="mb-0 mt-2 leading-6">{error}</p>
            <p className="mb-0 mt-2 text-xs text-[#806b5b]">Periksa QR atau coba pindai kembali beberapa saat lagi.</p>
            <button className="mt-4 rounded-lg bg-[#805137] px-4 py-2 text-xs font-bold text-white hover:bg-[#603b28]" onClick={() => window.location.reload()} type="button">
              Coba lagi
            </button>
          </section>
        ) : menu.products.length === 0 ? (
          <section className="rounded-2xl border border-[#e8dfd3] bg-white p-8 text-center text-sm text-[#806b5b]">
            Belum ada produk aktif pada menu penjual ini.
          </section>
        ) : (
          <section aria-label={`Menu ${menu.seller.name}`} className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3">
            {menu.products.map((product) => (
              <ProductCard key={product.id} onAdd={addToCart} product={product} />
            ))}
          </section>
        )}
          </>
        )}

        {currentPage === 'payment' && (cart.length > 0 || activeOrder) && (
          <section className="mt-7 min-w-0 rounded-2xl border border-[#e8dfd3] bg-white p-4 shadow-[0_6px_18px_rgba(73,45,28,.05)] sm:mt-10 sm:rounded-3xl sm:p-7" aria-labelledby="customer-checkout-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="m-0 text-xs font-bold uppercase tracking-[.18em] text-[#98714e]">Checkout</p>
                <h1 className="mb-0 mt-1 font-display text-xl font-extrabold sm:text-2xl" id="customer-checkout-title">Keranjang & pembayaran</h1>
                <p className="mb-0 mt-2 text-sm text-[#806b5b]">Periksa pesanan, isi data, lalu bayar dengan QRIS.</p>
              </div>
              <span className="rounded-full bg-[#f5efe8] px-3 py-1.5 text-xs font-bold text-[#805137]">{cart.length} pilihan</span>
            </div>

            {activeOrder ? (
              <div className="mt-5 min-w-0 rounded-2xl border border-[#e8dfd3] bg-[#fbf8f4] p-4 sm:mt-6 sm:p-6">
                <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#98714e]">Nomor pesanan</p>
                    <p className="mb-0 mt-1 break-all font-display text-lg font-extrabold sm:text-xl">{activeOrder.receiptNumber}</p>
                  </div>
                  <span className={`max-w-full rounded-full px-3 py-1.5 text-[11px] font-bold leading-5 sm:text-xs ${activeOrder.paymentStatus === 'paid' ? 'bg-[#eaf4e8] text-[#426b39]' : 'bg-[#fff1d9] text-[#805137]'}`}>
                    {getOrderStatusLabel(activeOrder.paymentStatus)}
                  </span>
                </div>
                <p className="mb-0 mt-3 text-sm text-[#806b5b]">Total pembayaran <strong className="text-[#35241b]">{formatRupiah(activeOrder.total)}</strong></p>
                {activeOrder.paymentStatus === 'paid' && (
                  <p className="mb-0 mt-2 text-sm font-semibold text-[#426b39]" role="status">
                    {getPickupStatusLabel(activeOrder.orderStatus)}
                  </p>
                )}
                {activeOrder.paymentStatus === 'pending' && activeOrder.qrisUrl ? (
                  <div className="mt-5 flex w-full flex-col items-center gap-3 rounded-2xl bg-white p-3 sm:p-4">
                    <img alt="Kode pembayaran QRIS" className="aspect-square h-auto w-full max-w-56 rounded-xl border border-[#e8dfd3] bg-white object-contain p-2" src={activeOrder.qrisUrl} />
                    <p className="m-0 max-w-sm text-center text-xs leading-5 text-[#806b5b]">Pindai kode QRIS di atas melalui aplikasi pembayaran Anda. Halaman ini memeriksa pembayaran secara otomatis.</p>
                  </div>
                ) : activeOrder.paymentStatus === 'pending' ? (
                  <button
                    className="mt-4 min-h-11 rounded-xl bg-[#805137] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60"
                    disabled={isSubmittingOrder}
                    onClick={() => startQrisPayment(activeOrder)}
                    type="button"
                  >
                    {isSubmittingOrder ? 'Membuat QRIS…' : 'Coba buat QRIS lagi'}
                  </button>
                ) : (
                  <button
                    className="mt-4 min-h-11 rounded-xl bg-[#805137] px-4 py-2.5 text-sm font-bold text-white"
                    onClick={() => {
                      setActiveOrder(null);
                      setOrderError('');
                      returnToMenu();
                    }}
                    type="button"
                  >
                    Buat pesanan baru
                  </button>
                )}
              </div>
            ) : (
              <form className="mt-5 grid min-w-0 gap-5 sm:mt-6 lg:grid-cols-[1.1fr_.9fr]" onSubmit={submitOrder}>
                <div className="space-y-3">
                  {cart.length === 0 ? (
                    <p className="m-0 rounded-xl bg-[#fbf8f4] p-4 text-sm text-[#806b5b]">Tambahkan minuman dari menu untuk mulai memesan.</p>
                  ) : cart.map((item) => (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-[#fbf8f4] p-3" key={item.key}>
                      <div className="min-w-0">
                        <p className="m-0 truncate text-sm font-bold">{item.product.name}{item.variant ? ` (${item.variant})` : ''}</p>
                        <p className="mb-0 mt-1 text-xs text-[#806b5b]">{formatRupiah(item.price)} × {item.quantity}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button aria-label={`Kurangi ${item.product.name}`} className="grid h-11 w-11 place-items-center rounded-lg border border-[#e8dfd3] bg-white font-bold sm:h-8 sm:w-8" onClick={() => changeCartQuantity(item.key, -1)} type="button">−</button>
                        <span className="min-w-4 text-center text-sm font-bold">{item.quantity}</span>
                        <button aria-label={`Tambah ${item.product.name}`} className="grid h-11 w-11 place-items-center rounded-lg border border-[#e8dfd3] bg-white font-bold sm:h-8 sm:w-8" disabled={cart.filter((line) => line.product.id === item.product.id).reduce((total, line) => total + line.quantity, 0) >= item.product.stock} onClick={() => changeCartQuantity(item.key, 1)} type="button">+</button>
                      </div>
                    </div>
                  ))}
                  <div className="flex justify-between border-t border-[#e8dfd3] pt-3 font-display text-lg font-extrabold">
                    <span>Total</span><span>{formatRupiah(cartTotal)}</span>
                  </div>
                </div>
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-[#806b5b]">
                    Nama pelanggan
                    <input autoComplete="name" className="mt-1 min-h-11 w-full rounded-xl border border-[#e8dfd3] bg-white px-3 py-2.5 text-[16px] text-[#35241b] sm:text-sm" maxLength={80} onChange={(event) => setCustomerName(event.target.value)} required value={customerName} />
                  </label>
                  <label className="block text-xs font-semibold text-[#806b5b]">
                    Nomor WhatsApp
                    <input autoComplete="tel" className="mt-1 min-h-11 w-full rounded-xl border border-[#e8dfd3] bg-white px-3 py-2.5 text-[16px] text-[#35241b] sm:text-sm" inputMode="tel" maxLength={20} onChange={(event) => setCustomerPhone(event.target.value)} placeholder="08xxxxxxxxxx" required value={customerPhone} />
                  </label>
                  <label className="block text-xs font-semibold text-[#806b5b]">
                    Catatan untuk penjual <span className="font-normal">(opsional)</span>
                    <textarea className="mt-1 w-full resize-y rounded-xl border border-[#e8dfd3] bg-white px-3 py-2.5 text-[16px] text-[#35241b] sm:text-sm" maxLength={300} onChange={(event) => setPickupNote(event.target.value)} rows={2} value={pickupNote} />
                  </label>
                  <button className="min-h-11 w-full rounded-xl bg-[#805137] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#603b28] disabled:cursor-not-allowed disabled:bg-[#c8b7a7]" disabled={cart.length === 0 || isSubmittingOrder} type="submit">
                    {isSubmittingOrder ? 'Menyiapkan pesanan…' : 'Buat pesanan & bayar QRIS'}
                  </button>
                  <p className="m-0 text-center text-[11px] leading-5 text-[#806b5b]">Pesanan baru diteruskan ke penjual setelah pembayaran berhasil.</p>
                </div>
              </form>
            )}
            {orderError && <p className="mb-0 mt-4 break-words rounded-xl border border-[#ead5cc] bg-[#fff9f6] p-3 text-sm text-[#8b5545]" role="alert">{orderError}</p>}
          </section>
        )}

        <footer className="mt-10 border-t border-[#e8dfd3] pt-5 text-center text-xs text-[#806b5b]">
          Pembayaran diproses dengan QRIS. Pesanan akan tampil di antrean penjual setelah pembayaran terverifikasi.
        </footer>
      </div>
      {currentPage === 'menu' && cart.length > 0 && !isLoading && !error && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e8dfd3] bg-white/95 p-3 pb-[calc(.75rem+env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(73,45,28,.1)] backdrop-blur">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="m-0 truncate text-xs font-semibold text-[#806b5b]">
                {cart.reduce((total, item) => total + item.quantity, 0)} produk dipilih
              </p>
              <p className="m-0 mt-0.5 font-display text-base font-extrabold">{formatRupiah(cartTotal)}</p>
            </div>
            <button className="min-h-11 shrink-0 rounded-xl bg-[#805137] px-4 py-2.5 text-xs font-bold text-white sm:text-sm" onClick={openPaymentPage} type="button">
              Lanjut ke pembayaran
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
