import { PublicSellerMenuPage } from './features/PublicSellerMenuPage.jsx';
import { supabase } from './lib/supabase.js';

const DEFAULT_SELLER_ID = '3c84d089-cdbe-47f7-9043-633d2a9344e3';

export default function App() {
  const sellerId = new URLSearchParams(window.location.search).get('menu') || DEFAULT_SELLER_ID;
  return <PublicSellerMenuPage sellerId={sellerId} supabase={supabase} />;
}
