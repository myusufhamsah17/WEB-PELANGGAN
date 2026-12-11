import { PublicSellerMenuPage } from './features/PublicSellerMenuPage.jsx';
import { supabase } from './lib/supabase.js';

const DEFAULT_SELLER_ID = '3c84d089-cdbe-47f7-9043-633d2a9344e3';

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const sellerId = params.get('menu') || DEFAULT_SELLER_ID;
  const driverName = params.get('driver_name')
    || params.get('nama_driver')
    || params.get('driverName')
    || params.get('driver')
    || params.get('rider')
    || params.get('name')
    || '';

  return (
    <PublicSellerMenuPage
      driverName={driverName.trim()}
      sellerId={sellerId}
      supabase={supabase}
    />
  );
}
