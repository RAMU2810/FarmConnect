import { Activity, ArrowUpRight, CreditCard, Package, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const dashboardCards = {
  farmer: [
    { label: 'Total sales', value: '₹2.4L', icon: CreditCard },
    { label: 'Active listings', value: '28', icon: Package },
    { label: 'Buyer bids', value: '14', icon: Users },
    { label: 'Market trend', value: '+9.4%', icon: Activity },
  ],
  buyer: [
    { label: 'Orders placed', value: '12', icon: Package },
    { label: 'Saved items', value: '7', icon: ArrowUpRight },
    { label: 'Favourites', value: '4', icon: Users },
    { label: 'Spend this month', value: '₹84k', icon: CreditCard },
  ],
  worker: [
    { label: 'Jobs applied', value: '9', icon: Users },
    { label: 'Accepted work', value: '3', icon: Activity },
    { label: 'Earnings', value: '₹31k', icon: CreditCard },
    { label: 'Availability', value: 'Open', icon: Package },
  ],
  equipmentProvider: [
    { label: 'Equipment listed', value: '16', icon: Package },
    { label: 'Bookings', value: '6', icon: CreditCard },
    { label: 'Avg. rental', value: '₹1.8k', icon: Activity },
    { label: 'Reputation', value: '4.9/5', icon: Users },
  ],
  admin: [
    { label: 'Registered users', value: '1,240', icon: Users },
    { label: 'Gross order value', value: '₹18.6L', icon: CreditCard },
    { label: 'Product listings', value: '326', icon: Package },
    { label: 'System health', value: 'Healthy', icon: Activity },
  ],
};

export default function DashboardPage() {
  const { user } = useAuth();
  const role = user?.role || 'buyer';
  const cards = dashboardCards[role] || dashboardCards.buyer;

  return (
    <div className="page-shell">
      <div className="section-bar">
        <div>
          <span className="eyebrow">Dashboard</span>
          <h2>{role.charAt(0).toUpperCase() + role.slice(1)} overview</h2>
        </div>
      </div>

      <div className="stats-grid">
        {cards.map(({ label, value, icon: Icon }) => (
          <article key={label} className="stat-card">
            <div className="icon-wrap"><Icon size={18} /></div>
            <span>{label}</span>
            <strong>{value}</strong>
          </article>
        ))}
      </div>

      <div className="dashboard-panels">
        <section className="panel-box">
          <h3>Recent activity</h3>
          <ul className="activity-list">
            <li>Tomato harvest sold to a bulk buyer.</li>
            <li>New bid received for 120 kg of rice.</li>
            <li>Equipment booking approved for tractor rental.</li>
          </ul>
        </section>

        <section className="panel-box">
          <h3>Quick actions</h3>
          <ul className="activity-list">
            <li>Create produce listing</li>
            <li>Review bids</li>
            <li>Manage worker schedule</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
