import { PublicSellerMenuPage } from './features/PublicSellerMenuPage.jsx';
import { supabase } from './lib/supabase.js';

export default function App() {
  const sellerId = new URLSearchParams(window.location.search).get('menu');

  if (!sellerId) {
    return (
      <main className="grid min-h-screen place-items-center px-5 text-center">
        <section>
          <h1 className="font-display text-2xl font-extrabold">Menu Suko</h1>
          <p className="mt-2 text-sm text-[#806b5b]">
            Silakan buka halaman ini melalui QR menu dari penjual.
          </p>
        </section>
      </main>
    );
  }

  return <PublicSellerMenuPage sellerId={sellerId} supabase={supabase} />;
}
