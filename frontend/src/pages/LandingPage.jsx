import { ArrowRight, Leaf, ShieldCheck, Tractor, Users } from 'lucide-react';
import { Link } from 'react-router-dom';

const highlights = [
  { title: 'Farmer-first marketplace', text: 'Buy and sell crop produce with transparent pricing and verified listings.', icon: Leaf },
  { title: 'Trusted work network', text: 'Hire skilled workers and manage seasonal crop work with confidence.', icon: Users },
  { title: 'Equipment rentals', text: 'Book tractors, harvesters and irrigation gear with real-time availability.', icon: Tractor },
  { title: 'Secure operations', text: 'Role-based access, OTP verification and protected marketplace workflows.', icon: ShieldCheck },
];

export default function LandingPage() {
  return (
    <div className="page-shell landing-shell">
      <section className="hero-panel">
        <div className="hero-copy">
          <span className="eyebrow">FarmConnect</span>
          <h1>Smart agricultural commerce for every farm.</h1>
          <p>
            Connect farmers, buyers, workers and equipment providers on one secure digital marketplace built for modern agriculture.
          </p>
          <div className="hero-actions">
            <Link to="/register" className="primary-btn">Join FarmConnect <ArrowRight size={16} /></Link>
            <Link to="/marketplace" className="secondary-btn">Browse marketplace</Link>
          </div>
          <ul className="feature-badges">
            <li>Live prices</li>
            <li>Verified sellers</li>
            <li>Equipment booking</li>
          </ul>
        </div>
        <div className="hero-visual">
          <div className="panel-card stats-card">
            <span>Monthly trade</span>
            <strong>₹4.8L</strong>
            <small>Across 128 active listings</small>
          </div>
          <div className="panel-card mini-card green">
            <span>Crop demand</span>
            <strong>+18.2%</strong>
          </div>
          <div className="panel-card mini-card slate">
            <span>Active farmers</span>
            <strong>3,400</strong>
          </div>
        </div>
      </section>

      <section className="info-grid">
        {highlights.map(({ title, text, icon: Icon }) => (
          <article className="info-card" key={title}>
            <div className="icon-wrap"><Icon size={18} /></div>
            <h3>{title}</h3>
            <p>{text}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
