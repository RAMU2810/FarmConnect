import { MapPin, Search, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import api from '../services/api';

const placeholderProducts = [
  { id: 1, name: 'Fresh Basmati Rice', category: 'Grains', pricePerUnit: 42, unit: 'kg', location: 'Nagpur', rating: 4.8 },
  { id: 2, name: 'Tomato Harvest', category: 'Vegetables', pricePerUnit: 18, unit: 'kg', location: 'Pune', rating: 4.7 },
  { id: 3, name: 'Groundnut', category: 'Oilseeds', pricePerUnit: 58, unit: 'kg', location: 'Anantapur', rating: 4.9 },
];

export default function MarketplacePage() {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.get('/produce')
      .then(({ data }) => {
        const products = data?.data?.items?.length ? data.data.items : placeholderProducts;
        setItems(products);
      })
      .catch(() => setItems(placeholderProducts));
  }, []);

  const filtered = items.filter((item) => {
    const query = search.toLowerCase();
    const name = (item.name || '').toLowerCase();
    const category = (item.category || '').toLowerCase();
    return name.includes(query) || category.includes(query);
  });

  return (
    <div className="page-shell">
      <div className="section-bar">
        <div>
          <span className="eyebrow">Marketplace</span>
          <h2>Buy fresh produce and farm essentials</h2>
        </div>
        <div className="search-wrap">
          <Search size={16} />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search produce" />
        </div>
      </div>

      <div className="product-grid">
        {filtered.map((item) => (
          <article className="product-card" key={item.id || item._id || item.name}>
            <div className="product-image" />
            <div className="product-body">
              <div className="product-header">
                <h3>{item.name}</h3>
                <span className="rating-pill"><Star size={12} /> {item.rating || 4.8}</span>
              </div>
              <p className="muted">{item.category || 'Agriculture'}</p>
              <div className="meta-row">
                <span>₹{item.pricePerUnit || 0} / {item.unit || 'kg'}</span>
                <span className="location"><MapPin size={12} /> {item.location || 'Local market'}</span>
              </div>
              <button className="primary-btn small">View details</button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
