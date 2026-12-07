import { MapPin, Search, Tractor } from 'lucide-react';
import { useEffect, useState } from 'react';
import api from '../services/api';

const fallbackEquipment = [
  {
    _id: 'equip-1',
    name: 'Mini Tractor',
    category: 'Machinery',
    dailyRate: 2200,
    location: { city: 'Aurangabad', state: 'Maharashtra', country: 'India' },
    availabilityStatus: 'available',
  },
  {
    _id: 'equip-2',
    name: 'Sprayer Unit',
    category: 'Irrigation',
    dailyRate: 950,
    location: { city: 'Coimbatore', state: 'Tamil Nadu', country: 'India' },
    availabilityStatus: 'available',
  },
];

export default function EquipmentPage() {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.get('/equipment')
      .then(({ data }) => setItems(data?.data?.items?.length ? data.data.items : fallbackEquipment))
      .catch(() => setItems(fallbackEquipment));
  }, []);

  const filtered = items.filter((item) => {
    const value = search.toLowerCase();
    const name = (item.name || '').toLowerCase();
    const category = (item.category || '').toLowerCase();
    const city = ((item.location && item.location.city) || '').toLowerCase();
    return name.includes(value) || category.includes(value) || city.includes(value);
  });

  return (
    <div className="page-shell">
      <div className="section-bar">
        <div>
          <span className="eyebrow">Equipment network</span>
          <h2>Rent farm tools and machinery by the day</h2>
        </div>
        <div className="search-wrap">
          <Search size={16} />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search equipment" />
        </div>
      </div>

      <div className="resource-grid">
        {filtered.map((item) => (
          <article className="resource-card" key={item._id || item.id || item.name}>
            <div className="resource-topline">
              <span className="status-pill success">{item.availabilityStatus || 'available'}</span>
              <span className="badge">{item.category}</span>
            </div>
            <div className="resource-body">
              <Tractor size={18} />
              <div>
                <h3>{item.name}</h3>
                <p className="muted">{item.type || 'Farm equipment'}</p>
              </div>
            </div>
            <div className="meta-row">
              <MapPin size={14} />
              <span>{item.location ? `${item.location.city}, ${item.location.state}` : 'Local provider'}</span>
            </div>
            <div className="resource-footer">
              <strong>₹{Number(item.dailyRate || 0).toLocaleString('en-IN')}/day</strong>
              <button type="button" className="primary-btn small">Book now</button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
