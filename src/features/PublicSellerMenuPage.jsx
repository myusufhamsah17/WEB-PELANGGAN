import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatRupiah } from '../data.js';
import { demoBranches, demoSellerMenu } from '../demoData.js';
import {
  createCustomerOrderRequestId,
  createCustomerOrder,
  createCustomerQris,
  loadPublicSellerMenu,
  refreshCustomerQrisStatus,
} from '../lib/publicSellerMenuSupabase.js';

function ProductCard({ product, onAdd }) {
  const image = product.image;

  return (
    <article className="group min-w-0 overflow-hidden rounded-3xl border border-[#dce6f4] bg-white shadow-[0_8px_24px_rgba(16,43,82,.07)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_14px_32px_rgba(16,43,82,.12)]">
      <div className="relative">
        {image ? (
          <div className="grid aspect-[4/3] place-items-center overflow-hidden bg-[#eaf2ff] p-3 sm:p-5">
            <img alt={`Foto ${product.name}`} className="h-full w-full object-contain transition duration-300 group-hover:scale-105" loading="lazy" src={image} />
          </div>
        ) : (
          <div aria-hidden="true" className="grid aspect-[4/3] place-items-center bg-gradient-to-br from-[#eaf2ff] to-[#d8e8ff] text-5xl sm:text-6xl">{product.emoji}</div>
        )}
        <div className="absolute right-2 top-2 sm:right-3 sm:top-3">
          <StockBadge stock={product.stock} />
        </div>
      </div>
      <div className="px-3 pb-4 pt-2 sm:px-5 sm:pb-5">
        <p className="m-0 text-[9px] font-bold uppercase tracking-[.14em] text-[#3674cd] sm:text-[11px]">{product.category}</p>
        <h2 className="mb-0 mt-1 break-words font-display text-sm font-extrabold text-[#10213c] sm:text-lg">{product.name}</h2>
        <p className="mb-0 mt-2 font-display text-sm font-extrabold text-[#123f82] sm:text-base">{formatRupiah(product.price)}</p>
        <button
          className="mt-3 min-h-11 w-full rounded-xl bg-[#1D5FD6] px-1.5 py-2.5 text-[10px] font-bold leading-tight text-white transition hover:bg-[#174eb3] disabled:cursor-not-allowed disabled:bg-[#c8d7e9] sm:mt-4 sm:px-4 sm:text-sm"
          disabled={product.stock < 1}
          onClick={() => onAdd(product, '', Number(product.price))}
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
    demo: 'Pesanan demo berhasil disimulasikan',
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

function sortMenuProducts(products = []) {
  return [...products].sort((first, second) => {
    const firstIsAddOn = first.category?.toLowerCase().includes('add-on')
      || first.name?.toLowerCase().includes('add-on');
    const secondIsAddOn = second.category?.toLowerCase().includes('add-on')
      || second.name?.toLowerCase().includes('add-on');

    if (firstIsAddOn !== secondIsAddOn) return firstIsAddOn ? 1 : -1;
    return String(first.category || '').localeCompare(String(second.category || ''), 'id')
      || String(first.name || '').localeCompare(String(second.name || ''), 'id');
  });
}

export function PublicSellerMenuPage({ sellerId, supabase, driverName = '' }) {
  const isDemoMode = !supabase;
  const [menu, setMenu] = useState(isDemoMode
    ? { ...demoSellerMenu, products: sortMenuProducts(demoSellerMenu.products) }
    : null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(!isDemoMode);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [cart, setCart] = useState([]);
  const [currentPage, setCurrentPage] = useState('menu');
  const [activeCategory, setActiveCategory] = useState('Semua menu');
  const [featuredProductId, setFeaturedProductId] = useState(demoSellerMenu.products[0].id);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [pickupNote, setPickupNote] = useState('');
  const [activeOrder, setActiveOrder] = useState(null);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [contactSent, setContactSent] = useState(false);
  const [newsletterJoined, setNewsletterJoined] = useState(false);
  const [showAllBranches, setShowAllBranches] = useState(false);
  const requestId = useRef(null);
  const cartTotal = useMemo(
    () => cart.reduce((total, item) => total + item.price * item.quantity, 0),
    [cart],
  );
  const categories = useMemo(
    () => ['Semua menu', ...new Set((menu?.products || []).map((product) => product.category).filter(Boolean))],
    [menu],
  );
  const visibleProducts = useMemo(
    () => activeCategory === 'Semua menu'
      ? menu?.products || []
      : (menu?.products || []).filter((product) => product.category === activeCategory),
    [activeCategory, menu],
  );
  const featuredProduct = menu?.products.find((product) => product.id === featuredProductId)
    || menu?.products[0];
  const popularProducts = menu?.products.filter((product) => product.isPopular).slice(0, 3)
    || [];
  const storefrontPopularProducts = popularProducts.length > 0
    ? popularProducts
    : (menu?.products || []).slice(0, 3);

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

    if (isDemoMode) {
      setMenu({ ...demoSellerMenu, products: sortMenuProducts(demoSellerMenu.products) });
      setError('');
      setIsLoading(false);
      setLastUpdated(new Date());
      let isActive = true;
      const refreshTimer = window.setInterval(() => {
        if (!isActive) return;
        setIsRefreshing(true);
        window.setTimeout(() => {
          if (!isActive) return;
          setLastUpdated(new Date());
          setIsRefreshing(false);
        }, 350);
      }, 20000);
      return () => {
        isActive = false;
        window.clearInterval(refreshTimer);
      };
    }

    const refreshMenu = async () => {
      if (hasLoaded) setIsRefreshing(true);
      try {
        const nextMenu = await loadPublicSellerMenu(supabase, sellerId);
        if (!isActive) return;
        setMenu({ ...nextMenu, products: sortMenuProducts(nextMenu.products) });
        setCart((current) => current.flatMap((item) => {
          const latestProduct = nextMenu.products.find((product) => product.id === item.product.id);
          const quantity = latestProduct ? Math.min(item.quantity, Number(latestProduct.stock) || 0) : 0;
          if (quantity < 1) return [];
          return [{
            ...item,
            quantity,
            product: latestProduct,
            price: item.variant && latestProduct.priceOptions?.length
              ? Number(latestProduct.priceOptions[0])
              : Number(latestProduct.price),
          }];
        }));
        setError('');
        setLastUpdated(new Date());
      } catch (loadError) {
        console.error('Gagal memuat menu dan stok publik penjual.', loadError);
        if (!isActive) return;
        setMenu(null);
        const invalidMenu = loadError?.code === '22P02'
          || /tidak ditemukan|tidak aktif|tidak valid|invalid/i.test(loadError?.message || '');
        setError(invalidMenu
          ? 'QR Code tidak valid atau menu penjual tidak tersedia. Periksa kembali QR, tautan, atau status penjual.'
          : loadError?.code === 'PGRST202'
            ? 'Menu ini belum disiapkan oleh pengelola. Silakan hubungi penjual.'
            : 'Menu dan stok belum dapat dimuat. Periksa koneksi internet Anda, lalu coba lagi.');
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
  }, [isDemoMode, sellerId, supabase]);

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
    window.history.replaceState(null, '', window.location.href);
    setCurrentPage('menu');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    if (isDemoMode) {
      const receiptNumber = `DEMO-${Date.now().toString().slice(-6)}`;
      setActiveOrder({
        id: receiptNumber,
        receiptNumber,
        total: cartTotal,
        paymentStatus: 'demo',
        orderStatus: 'new',
      });
      setCart([]);
      setIsSubmittingOrder(false);
      return;
    }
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
    <main className={`min-h-screen bg-[#F8FAFC] px-3 text-[#10213c] sm:px-4 ${currentPage === 'menu' && cart.length > 0 ? 'pb-[calc(11rem+env(safe-area-inset-bottom))] sm:pb-32' : 'pb-8 sm:pb-12'}`}>
      <div className="mx-auto max-w-6xl">
        <header className="-mx-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#e4ebf5] bg-[#f8fafc] px-3 py-3 sm:-mx-4 sm:px-4">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-9 place-items-center overflow-hidden rounded-xl bg-[#0F2C59] sm:h-12 sm:w-10">
              <img alt="" className="h-9 w-auto object-contain sm:h-10" src="/suko-logo.png" />
            </span>
            <div>
              <p className="m-0 font-display text-sm font-extrabold uppercase tracking-[.16em] text-[#0B2545]">Suko</p>
              <p className="m-0 mt-0.5 text-[10px] text-[#718096]">{currentPage === 'menu' ? 'Coffee & kitchen' : 'Pembayaran pesanan'}</p>
            </div>
          </div>
          {(driverName || menu?.seller?.driverName) && (
            <div className="order-2 rounded-full border border-[#bcd0ef] bg-[#edf4ff] px-3 py-2 text-[10px] font-bold text-[#285caa] sm:order-none sm:text-xs">
              Driver: <span className="uppercase">{driverName || menu.seller.driverName}</span>
            </div>
          )}
          {currentPage === 'menu' ? (
            <>
              <nav aria-label="Navigasi utama" className="order-3 flex w-full items-center justify-between gap-2 pb-1 text-[11px] font-semibold text-[#53657d] sm:justify-start sm:gap-5 sm:text-xs lg:order-none lg:w-auto lg:pb-0">
                <a className="transition hover:text-[#1D5FD6]" href="#daftar-menu">Menu</a>
                <a className="transition hover:text-[#1D5FD6]" href="#popular">Populer</a>
                <a className="transition hover:text-[#1D5FD6]" href="#branches">Cabang</a>
                <a className="transition hover:text-[#1D5FD6]" href="#contact">Kontak</a>
              </nav>
              <div className="flex items-center gap-2">
                {isDemoMode ? (
                  <span className="hidden rounded-full border border-blue-100 bg-white px-3 py-2 text-[10px] font-semibold text-[#1D5FD6] sm:inline-flex">
                    Data demo · checkout simulasi
                  </span>
                ) : (
                  <span className="hidden rounded-full border border-[#dce6f4] bg-white px-3 py-2 text-[10px] font-semibold text-[#285caa] shadow-sm sm:inline-flex sm:text-[11px]">
                    ● Stok diperbarui otomatis
                  </span>
                )}
                <button
                  aria-label={`Buka keranjang, ${cart.reduce((total, item) => total + item.quantity, 0)} produk`}
                  className="relative grid h-11 w-11 place-items-center rounded-full bg-[#1D5FD6] text-white shadow-md shadow-blue-900/15 transition hover:bg-[#174eb3]"
                  onClick={() => {
                    if (cart.length > 0) openPaymentPage();
                    else document.getElementById('daftar-menu')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  type="button"
                >
                  <svg aria-hidden="true" fill="none" height="20" viewBox="0 0 24 24" width="20">
                    <path d="M3 4h2l2.2 10.1a2 2 0 0 0 2 1.6h8.5a2 2 0 0 0 2-1.6L21 8H6" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
                    <circle cx="10" cy="20" r="1.3" fill="currentColor" />
                    <circle cx="18" cy="20" r="1.3" fill="currentColor" />
                  </svg>
                  {cart.length > 0 && (
                    <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full border-2 border-[#f8fafc] bg-[#0B2545] px-1 text-[9px] font-extrabold text-white">
                      {cart.reduce((total, item) => total + item.quantity, 0)}
                    </span>
                  )}
                </button>
              </div>
            </>
          ) : (
            <button className="min-h-11 rounded-xl border border-[#dce6f4] bg-white px-3 py-2 text-sm font-bold text-[#1D5FD6]" onClick={returnToMenu} type="button">
              ← Kembali ke menu
            </button>
          )}
        </header>

        {currentPage === 'menu' && (
          <>
        <section className="relative isolate overflow-hidden rounded-[2rem] bg-[#0B2545] px-5 py-7 text-white shadow-[0_22px_60px_rgba(11,37,69,.2)] sm:px-10 sm:py-10 lg:px-14 lg:py-12">
          <div aria-hidden="true" className="absolute -right-24 -top-28 -z-10 h-96 w-96 rounded-full bg-[#1D5FD6]/45 blur-3xl" />
          <div aria-hidden="true" className="absolute -bottom-40 right-1/4 -z-10 h-72 w-72 rounded-full bg-[#72a9ff]/20 blur-3xl" />
          <div className="grid items-center gap-5 md:grid-cols-[1.05fr_.95fr] lg:gap-10">
            <div className="max-w-2xl">
              {(driverName || menu?.seller?.driverName) && (
                <div className="mb-4 inline-flex items-center rounded-full border border-[#87b1ef]/40 bg-[#1D5FD6]/20 px-3 py-2 text-xs font-bold text-white">
                  Driver <span className="mx-2 text-[#87b1ef]">•</span>
                  <span className="uppercase">{driverName || menu.seller.driverName}</span>
                </div>
              )}
              <p className="mb-3 text-[10px] font-bold uppercase tracking-[.24em] text-[#a9ccff] sm:text-xs">Where every cup tells a story</p>
              <h1 className="m-0 break-words font-display text-4xl font-extrabold uppercase leading-[.98] tracking-tight sm:text-6xl">
                What&apos;s <span className="text-[#63a0ff]">yours?</span>
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-6 text-blue-100 sm:text-base">
                Temukan racikan favoritmu, dibuat segar dengan bahan pilihan dan penuh cerita.
              </p>
              {featuredProduct && (
                <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                  <span className="font-semibold text-blue-100">★ 4,9 <span className="font-normal text-blue-200">· Favorit pelanggan</span></span>
                  <span className="font-display text-lg font-extrabold">{formatRupiah(featuredProduct.price)}</span>
                </div>
              )}
              <button
                className="mt-5 min-h-11 rounded-full bg-[#1D5FD6] px-6 py-3 text-xs font-extrabold text-white shadow-lg shadow-blue-950/30 transition hover:bg-[#3478ed] sm:text-sm"
                disabled={!featuredProduct || featuredProduct.stock < 1}
                onClick={() => featuredProduct && addToCart(featuredProduct, '', featuredProduct.price)}
                type="button"
              >
                Tambah ke keranjang
              </button>
              <div className="mt-6 flex items-center gap-2">
                {(menu?.products || []).slice(0, 4).map((product) => (
                  <button
                    aria-label={`Lihat ${product.name}`}
                    aria-pressed={featuredProduct?.id === product.id}
                    className={`grid h-12 w-12 place-items-center overflow-hidden rounded-full border-2 bg-white/10 transition sm:h-14 sm:w-14 ${featuredProduct?.id === product.id ? 'border-white ring-2 ring-[#1D5FD6]' : 'border-white/30 hover:border-white/70'}`}
                    key={product.id}
                    onClick={() => setFeaturedProductId(product.id)}
                    type="button"
                  >
                    {product.image ? <img alt="" className="h-full w-full object-contain" src={product.image} /> : <span aria-hidden="true">{product.emoji}</span>}
                  </button>
                ))}
                <span className="ml-1 text-[10px] text-blue-100 sm:text-xs">Pilih favoritmu</span>
              </div>
            </div>
            <div className="relative flex min-h-48 items-center justify-center sm:min-h-64">
              <div aria-hidden="true" className="absolute h-48 w-48 rounded-full border border-white/20 bg-white/10 shadow-[0_0_80px_rgba(109,169,255,.25)] sm:h-64 sm:w-64" />
              {featuredProduct?.image ? (
                <img alt={`Menu unggulan ${featuredProduct.name}`} className="relative z-10 h-48 w-48 rounded-[2rem] object-contain shadow-2xl ring-4 ring-white/15 sm:h-64 sm:w-64" src={featuredProduct.image} />
              ) : (
                <div aria-hidden="true" className="relative z-10 grid h-48 w-48 place-items-center rounded-full bg-white/10 text-7xl sm:h-64 sm:w-64">{featuredProduct?.emoji || '☕'}</div>
              )}
              <span aria-hidden="true" className="absolute right-0 top-1/2 hidden -translate-y-1/2 rotate-180 text-xs font-extrabold uppercase tracking-[.35em] text-white/75 [writing-mode:vertical-rl] lg:block">
                Suko signature · made fresh
              </span>
            </div>
          </div>
        </section>

        <section aria-label="Katalog menu" className="scroll-mt-24 py-8 sm:py-10" id="daftar-menu">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[.2em] text-[#3674cd] sm:text-xs">Pilihan untukmu</p>
              <h2 className="m-0 font-display text-xl font-extrabold text-[#10213c] sm:text-2xl">Jelajahi menu</h2>
            </div>
            {menu?.products?.length > 0 && <span className="text-xs font-medium text-[#61728d]">{menu.products.length} pilihan tersedia</span>}
          </div>
          {categories.length > 1 && (
            <div aria-label="Kategori menu" className="mb-6 flex gap-1 overflow-x-auto rounded-2xl bg-[#0B2545] p-1.5 pb-2 sm:mb-7 sm:gap-2 sm:p-2" role="group">
              {categories.map((category) => (
                <button
                  aria-pressed={activeCategory === category}
                  className={`min-h-10 shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition sm:flex-1 sm:text-sm ${activeCategory === category ? 'bg-[#1D5FD6] text-white shadow-md' : 'text-blue-100 hover:bg-white/10 hover:text-white'}`}
                  key={category}
                  onClick={() => setActiveCategory(category)}
                  type="button"
                >
                  {category}
                </button>
              ))}
            </div>
          )}

        {lastUpdated && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#61728d]" role="status" aria-live="polite">
            <span>
              {isRefreshing
                ? 'Memperbarui stok…'
                : `Pembaruan stok terakhir: ${lastUpdated.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}, pukul ${lastUpdated.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`}
            </span>
            <span>Stok diperiksa otomatis setiap 20 detik</span>
          </div>
        )}

        {isLoading ? (
          <section className="rounded-2xl border border-[#dce6f4] bg-white p-8 text-center text-sm text-[#61728d]" role="status">
            Memuat menu dan stok…
          </section>
        ) : error ? (
          <section className="rounded-2xl border border-[#ead5cc] bg-white p-6 text-sm text-[#8b5545]" role="alert">
            <h2 className="m-0 font-display text-lg font-bold">Menu belum tersedia</h2>
            <p className="mb-0 mt-2 leading-6">{error}</p>
            <p className="mb-0 mt-2 text-xs text-[#61728d]">QR Code tidak valid atau menu penjual sedang tidak tersedia. Periksa QR atau coba pindai kembali.</p>
            <button
              className="mt-4 min-h-11 rounded-lg bg-[#1D5FD6] px-4 py-2 text-sm font-bold text-white hover:bg-[#174eb3] focus:outline-none focus:ring-2 focus:ring-[#1D5FD6] focus:ring-offset-2"
              onClick={() => window.location.reload()}
              type="button"
            >
              Coba lagi
            </button>
          </section>
        ) : menu.products.length === 0 ? (
          <section aria-live="polite" className="rounded-2xl border border-[#dce6f4] bg-white p-8 text-center text-sm text-[#61728d]" role="status">
            <p className="m-0 font-bold text-[#10213c]">Belum ada produk aktif</p>
            <p className="mb-0 mt-2">Belum ada produk aktif pada menu penjual ini. Silakan periksa kembali beberapa saat lagi.</p>
          </section>
        ) : (
          visibleProducts.length === 0 ? (
            <section className="rounded-2xl border border-[#dce6f4] bg-white p-8 text-center text-sm text-[#61728d]">
              Belum ada produk pada kategori ini.
            </section>
          ) : (
          <section aria-label={`Menu ${menu.seller.name}`} className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
            {visibleProducts.map((product) => (
              <ProductCard key={product.id} onAdd={addToCart} product={product} />
            ))}
          </section>
          )
        )}
        </section>

        <section aria-labelledby="quality-title" className="relative my-2 overflow-hidden rounded-[2rem] bg-[#0B2545] px-5 py-9 text-white sm:my-5 sm:px-10 sm:py-12" id="quality">
          <div aria-hidden="true" className="absolute -right-20 top-0 h-72 w-72 rounded-full bg-[#1D5FD6]/30 blur-3xl" />
          <div className="relative grid items-center gap-7 md:grid-cols-[.8fr_1.2fr]">
            <div className="order-2 max-w-md md:order-1">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[.22em] text-[#91bcff]">Dibuat dengan sepenuh hati</p>
              <h2 className="m-0 font-display text-3xl font-extrabold leading-none sm:text-5xl" id="quality-title">UNMATCHED<br />QUALITY</h2>
              <p className="mb-0 mt-4 text-sm leading-6 text-blue-100">
                Dari biji kopi pilihan hingga racikan terakhir, setiap sajian dibuat segar untuk menemani momen terbaikmu.
              </p>
              <a className="mt-5 inline-flex items-center gap-2 text-xs font-bold text-white underline decoration-[#63a0ff] underline-offset-4" href="#daftar-menu">
                Kenali menu kami <span aria-hidden="true">→</span>
              </a>
            </div>
            <div className="order-1 flex min-h-44 items-center justify-center md:order-2">
              {featuredProduct?.image ? (
                <img alt="" className="h-48 w-48 rounded-3xl object-contain shadow-2xl sm:h-60 sm:w-60" loading="lazy" src={featuredProduct.image} />
              ) : (
                <span aria-hidden="true" className="text-8xl">{featuredProduct?.emoji || '☕'}</span>
              )}
            </div>
          </div>
          <div aria-hidden="true" className="relative -mx-5 mt-8 overflow-hidden bg-[#1D5FD6] py-2.5 text-center text-xs font-extrabold tracking-[.18em] text-white sm:-mx-10">
            SUKO COFFEE&nbsp;&nbsp; · &nbsp;&nbsp;SUKO COFFEE&nbsp;&nbsp; · &nbsp;&nbsp;SUKO COFFEE
          </div>
        </section>

        <section aria-labelledby="popular-title" className="scroll-mt-24 py-9 sm:py-12" id="popular">
          <div className="mb-5 flex items-end justify-between gap-3 sm:mb-7">
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[.2em] text-[#1D5FD6]">Pilihan pelanggan</p>
              <h2 className="m-0 font-display text-2xl font-extrabold text-[#0B2545] sm:text-3xl" id="popular-title">Menu populer</h2>
            </div>
            <a className="text-xs font-bold text-[#1D5FD6] hover:underline" href="#daftar-menu">Lihat semua</a>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-5">
            {storefrontPopularProducts.map((product) => (
              <ProductCard key={`popular-${product.id}`} onAdd={addToCart} product={product} />
            ))}
          </div>
        </section>

        <section aria-labelledby="branches-title" className="scroll-mt-24 py-8 sm:py-10" id="branches">
          <div className="grid gap-5 md:grid-cols-[150px_1fr] md:gap-8">
            <div className="flex items-center justify-center rounded-2xl bg-[#eaf2ff] p-5 md:min-h-56 md:[writing-mode:vertical-rl]">
              <h2 className="m-0 font-display text-2xl font-extrabold uppercase tracking-[.12em] text-[#0B2545] md:rotate-180 md:text-3xl" id="branches-title">
                Cabang Suko
              </h2>
            </div>
            <div>
              <p className="mb-4 mt-0 text-sm leading-6 text-[#61728d]">Temukan suasana dan racikan favorit Suko di dekatmu.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {demoBranches.slice(0, showAllBranches ? demoBranches.length : 2).map((branch, index) => (
                  <article className="flex min-w-0 items-center gap-3 rounded-2xl border border-[#dce6f4] bg-white p-3 shadow-sm sm:p-4" key={branch.name}>
                    <div aria-hidden="true" className="relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl bg-[#eaf2ff] text-[#1D5FD6]">
                      <svg fill="none" height="72" viewBox="0 0 72 72" width="72">
                        <path d="M7 20h58M8 36h56M10 52h52M22 7v58M39 7v58M55 8v56" stroke="currentColor" strokeOpacity=".2" strokeWidth="1.5" />
                        <path d="M36 17c-7 0-12 5-12 12 0 9 12 22 12 22s12-13 12-22c0-7-5-12-12-12Z" fill="currentColor" />
                        <circle cx="36" cy="29" r="4" fill="white" />
                      </svg>
                      <span className="absolute bottom-1 left-1 rounded bg-white/90 px-1 text-[8px] font-bold">{String(index + 1).padStart(2, '0')}</span>
                    </div>
                    <div className="min-w-0">
                      <h3 className="m-0 truncate text-sm font-extrabold text-[#0B2545]">{branch.name}</h3>
                      <p className="mb-0 mt-1 line-clamp-2 text-[10px] leading-4 text-[#61728d] sm:text-xs">{branch.address}</p>
                      <p className="mb-0 mt-1 text-[9px] font-semibold text-[#1D5FD6] sm:text-[10px]">{branch.hours}</p>
                    </div>
                  </article>
                ))}
              </div>
              <button
                className="mt-4 min-h-10 rounded-full border border-[#1D5FD6] px-5 py-2 text-xs font-bold text-[#1D5FD6] transition hover:bg-[#1D5FD6] hover:text-white"
                onClick={() => setShowAllBranches((current) => !current)}
                type="button"
              >
                {showAllBranches ? 'Tampilkan lebih sedikit' : 'Lihat cabang lainnya'}
              </button>
            </div>
          </div>
        </section>

        <section aria-label="Kontak dan newsletter" className="scroll-mt-24 grid gap-4 py-9 sm:gap-5 md:grid-cols-2" id="contact">
          <div className="rounded-[2rem] border border-[#dce6f4] bg-white p-5 shadow-[0_12px_36px_rgba(11,37,69,.06)] sm:p-7">
            {contactSent ? (
              <div aria-live="polite" className="flex min-h-64 flex-col justify-center">
                <span aria-hidden="true" className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-[#eaf2ff] text-xl text-[#1D5FD6]">✓</span>
                <p className="mb-1 text-[10px] font-bold uppercase tracking-[.2em] text-[#1D5FD6]">Contact</p>
                <h2 className="m-0 font-display text-2xl font-extrabold text-[#0B2545]">Terima kasih!</h2>
                <p className="mb-0 mt-2 text-sm leading-6 text-[#61728d]">Terima kasih sudah mencoba form kontak Suko. Pratinjau ini belum mengirim pesan ke server.</p>
              </div>
            ) : (
              <>
                <p className="mb-1 text-[10px] font-bold uppercase tracking-[.2em] text-[#1D5FD6]">Contact</p>
                <h2 className="mb-0 mt-1 font-display text-2xl font-extrabold text-[#0B2545]">Ada yang ingin ditanyakan?</h2>
                <form className="mt-5 space-y-3" onSubmit={(event) => { event.preventDefault(); setContactSent(true); }}>
                  <label className="block text-xs font-semibold text-[#53657d]">
                    Nama
                    <input autoComplete="name" className="mt-1 min-h-11 w-full rounded-xl border border-[#dce6f4] px-3 py-2 text-sm outline-none transition focus:border-[#1D5FD6] focus:ring-2 focus:ring-blue-100" maxLength={80} name="contact-name" placeholder="Nama kamu" required />
                  </label>
                  <label className="block text-xs font-semibold text-[#53657d]">
                    Email
                    <input autoComplete="email" className="mt-1 min-h-11 w-full rounded-xl border border-[#dce6f4] px-3 py-2 text-sm outline-none transition focus:border-[#1D5FD6] focus:ring-2 focus:ring-blue-100" name="contact-email" placeholder="nama@email.com" required type="email" />
                  </label>
                  <button className="min-h-11 rounded-full bg-[#1D5FD6] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#174eb3]" type="submit">Kirim pesan</button>
                </form>
              </>
            )}
          </div>

          <div className="flex flex-col justify-between rounded-[2rem] bg-[#0B2545] p-5 text-white shadow-[0_12px_36px_rgba(11,37,69,.12)] sm:p-7">
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[.2em] text-[#91bcff]">Subscribe</p>
              <h2 className="m-0 font-display text-2xl font-extrabold">Cerita baik, langsung ke inbox.</h2>
              <p className="mb-0 mt-2 text-sm leading-6 text-blue-100">Dapatkan kabar menu baru dan promo dari Suko.</p>
            </div>
            {newsletterJoined ? (
              <p aria-live="polite" className="mt-6 rounded-xl bg-white/10 p-4 text-sm font-semibold">Terima kasih sudah mencoba newsletter demo. Email belum dikirim atau disimpan.</p>
            ) : (
              <form className="mt-6 flex flex-col gap-2 sm:flex-row" onSubmit={(event) => { event.preventDefault(); setNewsletterJoined(true); }}>
                <label className="sr-only" htmlFor="newsletter-email">Email untuk newsletter</label>
                <input autoComplete="email" className="min-h-11 min-w-0 flex-1 rounded-full border border-white/20 bg-white px-4 py-2 text-sm text-[#0B2545] outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-[#91bcff]" id="newsletter-email" name="newsletter-email" placeholder="Alamat email kamu" required type="email" />
                <button className="min-h-11 rounded-full bg-[#1D5FD6] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#3478ed]" type="submit">Subscribe</button>
              </form>
            )}
            <div aria-hidden="true" className="mt-7 flex items-center justify-between border-t border-white/15 pt-5 text-[10px] font-extrabold tracking-[.2em] text-white/60">
              <span>SUKO COFFEE</span><span>GOOD DAYS, GOOD SIPS</span>
            </div>
          </div>
        </section>
          </>
        )}

        {currentPage === 'payment' && (
          <section className="mt-7 min-w-0 rounded-2xl border border-[#dce6f4] bg-white p-4 shadow-[0_6px_18px_rgba(73,45,28,.05)] sm:mt-10 sm:rounded-3xl sm:p-7" aria-labelledby="customer-checkout-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="m-0 text-xs font-bold uppercase tracking-[.18em] text-[#3674cd]">Checkout</p>
                <h1 className="mb-0 mt-1 font-display text-xl font-extrabold sm:text-2xl" id="customer-checkout-title">Keranjang & pembayaran</h1>
                <p className="mb-0 mt-2 text-sm text-[#61728d]">
                  {isDemoMode ? 'Periksa pesanan dan simulasikan checkout.' : 'Periksa pesanan, isi data, lalu bayar dengan QRIS.'}
                </p>
              </div>
              <span className="rounded-full bg-[#edf4ff] px-3 py-1.5 text-xs font-bold text-[#1D5FD6]">{cart.length} pilihan</span>
            </div>

            {activeOrder ? (
              <div className="mt-5 min-w-0 rounded-2xl border border-[#dce6f4] bg-[#f4f8fe] p-4 sm:mt-6 sm:p-6">
                <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#3674cd]">Nomor pesanan</p>
                    <p className="mb-0 mt-1 break-all font-display text-lg font-extrabold sm:text-xl">{activeOrder.receiptNumber}</p>
                  </div>
                  <span className={`max-w-full rounded-full px-3 py-1.5 text-[11px] font-bold leading-5 sm:text-xs ${activeOrder.paymentStatus === 'paid' ? 'bg-[#eaf4e8] text-[#426b39]' : 'bg-[#fff1d9] text-[#1D5FD6]'}`}>
                    {getOrderStatusLabel(activeOrder.paymentStatus)}
                  </span>
                </div>
                <p className="mb-0 mt-3 text-sm text-[#61728d]">Total pembayaran <strong className="text-[#10213c]">{formatRupiah(activeOrder.total)}</strong></p>
                {activeOrder.paymentStatus === 'demo' && (
                  <p className="mb-0 mt-2 text-sm leading-6 text-[#61728d]" role="status">
                    Ini pesanan simulasi untuk pratinjau. Tidak ada pembayaran atau pesanan yang dikirim ke penjual.
                  </p>
                )}
                {activeOrder.paymentStatus === 'paid' && (
                  <p className="mb-0 mt-2 text-sm font-semibold text-[#426b39]" role="status">
                    {getPickupStatusLabel(activeOrder.orderStatus)}
                  </p>
                )}
                {activeOrder.paymentStatus === 'pending' && activeOrder.qrisUrl ? (
                  <div className="mt-5 flex w-full flex-col items-center gap-3 rounded-2xl bg-white p-3 sm:p-4">
                    <img alt="Kode pembayaran QRIS" className="aspect-square h-auto w-full max-w-56 rounded-xl border border-[#dce6f4] bg-white object-contain p-2" src={activeOrder.qrisUrl} />
                    <p className="m-0 max-w-sm text-center text-xs leading-5 text-[#61728d]">Pindai kode QRIS di atas melalui aplikasi pembayaran Anda. Halaman ini memeriksa pembayaran secara otomatis.</p>
                  </div>
                ) : activeOrder.paymentStatus === 'pending' ? (
                  <button
                    className="mt-4 min-h-11 rounded-xl bg-[#1D5FD6] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60"
                    disabled={isSubmittingOrder}
                    onClick={() => startQrisPayment(activeOrder)}
                    type="button"
                  >
                    {isSubmittingOrder ? 'Membuat QRIS…' : 'Coba buat QRIS lagi'}
                  </button>
                ) : (
                  <button
                    className="mt-4 min-h-11 rounded-xl bg-[#1D5FD6] px-4 py-2.5 text-sm font-bold text-white"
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
                    <div className="rounded-xl bg-[#f4f8fe] p-4">
                      <p className="m-0 text-sm text-[#61728d]">Tambahkan minuman dari menu untuk mulai memesan.</p>
                      <button className="mt-3 min-h-10 rounded-full bg-[#1D5FD6] px-4 py-2 text-xs font-bold text-white" onClick={returnToMenu} type="button">
                        Kembali ke menu
                      </button>
                    </div>
                  ) : cart.map((item) => (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-[#f4f8fe] p-3" key={item.key}>
                      <div className="min-w-0">
                        <p className="m-0 truncate text-sm font-bold">{item.product.name}{item.variant ? ` (${item.variant})` : ''}</p>
                        <p className="mb-0 mt-1 text-xs text-[#61728d]">{formatRupiah(item.price)} × {item.quantity}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button aria-label={`Kurangi ${item.product.name}`} className="grid h-11 w-11 place-items-center rounded-lg border border-[#dce6f4] bg-white font-bold sm:h-8 sm:w-8" onClick={() => changeCartQuantity(item.key, -1)} type="button">−</button>
                        <span className="min-w-4 text-center text-sm font-bold">{item.quantity}</span>
                        <button aria-label={`Tambah ${item.product.name}`} className="grid h-11 w-11 place-items-center rounded-lg border border-[#dce6f4] bg-white font-bold sm:h-8 sm:w-8" disabled={cart.filter((line) => line.product.id === item.product.id).reduce((total, line) => total + line.quantity, 0) >= item.product.stock} onClick={() => changeCartQuantity(item.key, 1)} type="button">+</button>
                      </div>
                    </div>
                  ))}
                  <div className="flex justify-between border-t border-[#dce6f4] pt-3 font-display text-lg font-extrabold">
                    <span>Total</span><span>{formatRupiah(cartTotal)}</span>
                  </div>
                </div>
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-[#61728d]">
                    Nama pelanggan
                    <input autoComplete="name" className="mt-1 min-h-11 w-full rounded-xl border border-[#dce6f4] bg-white px-3 py-2.5 text-[16px] text-[#10213c] sm:text-sm" maxLength={80} onChange={(event) => setCustomerName(event.target.value)} required value={customerName} />
                  </label>
                  <label className="block text-xs font-semibold text-[#61728d]">
                    Nomor WhatsApp
                    <input autoComplete="tel" className="mt-1 min-h-11 w-full rounded-xl border border-[#dce6f4] bg-white px-3 py-2.5 text-[16px] text-[#10213c] sm:text-sm" inputMode="tel" maxLength={20} onChange={(event) => setCustomerPhone(event.target.value)} placeholder="08xxxxxxxxxx" required value={customerPhone} />
                  </label>
                  <label className="block text-xs font-semibold text-[#61728d]">
                    Catatan untuk penjual <span className="font-normal">(opsional)</span>
                    <textarea className="mt-1 w-full resize-y rounded-xl border border-[#dce6f4] bg-white px-3 py-2.5 text-[16px] text-[#10213c] sm:text-sm" maxLength={300} onChange={(event) => setPickupNote(event.target.value)} rows={2} value={pickupNote} />
                  </label>
                  <button className="min-h-11 w-full rounded-xl bg-[#1D5FD6] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#174eb3] disabled:cursor-not-allowed disabled:bg-[#c8d7e9]" disabled={cart.length === 0 || isSubmittingOrder} type="submit">
                    {isSubmittingOrder ? 'Menyiapkan pesanan…' : isDemoMode ? 'Konfirmasi pesanan demo' : 'Buat pesanan & bayar QRIS'}
                  </button>
                  <p className="m-0 text-center text-[11px] leading-5 text-[#61728d]">
                    {isDemoMode ? 'Mode demo tidak memproses pembayaran atau mengirim data.' : 'Pesanan baru diteruskan ke penjual setelah pembayaran berhasil.'}
                  </p>
                </div>
              </form>
            )}
            {orderError && <p className="mb-0 mt-4 break-words rounded-xl border border-[#ead5cc] bg-[#fff9f6] p-3 text-sm text-[#8b5545]" role="alert">{orderError}</p>}
          </section>
        )}

        <footer className="mt-10 border-t border-[#dce6f4] pt-5 text-center text-xs text-[#61728d]">
          {isDemoMode
            ? '© Suko Coffee & Kitchen · Pratinjau pemesanan interaktif'
            : 'Pembayaran diproses dengan QRIS. Pesanan akan tampil di antrean penjual setelah pembayaran terverifikasi.'}
        </footer>
      </div>
      {currentPage === 'menu' && cart.length > 0 && !isLoading && !error && (
        <div className="fixed inset-x-0 bottom-[4.5rem] z-40 border-t border-[#dce6f4] bg-white/95 p-3 pb-[calc(.75rem+env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(73,45,28,.1)] backdrop-blur sm:bottom-0">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="m-0 truncate text-xs font-semibold text-[#61728d]">
                {cart.reduce((total, item) => total + item.quantity, 0)} produk dipilih
              </p>
              <p className="m-0 mt-0.5 font-display text-base font-extrabold">{formatRupiah(cartTotal)}</p>
            </div>
            <button className="min-h-11 shrink-0 rounded-xl bg-[#1D5FD6] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#174eb3] sm:text-sm" onClick={openPaymentPage} type="button">
              Lanjut ke pembayaran
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
