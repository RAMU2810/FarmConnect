
import { useNavigate } from "react-router-dom";

function CustomerDashboard() {
  const navigate = useNavigate();

  let customerName = "Customer";

  try {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    customerName = user.name || "Customer";
  } catch {
    customerName = "Customer";
  }

  return (
    <div className="customer-dashboard">
      <div className="customer-welcome">
        <h1>Welcome, {customerName}! 👋</h1>
        <p>Discover fresh products directly from farmers.</p>

        <button onClick={() => navigate("/customer/products")}>
          Explore Products
        </button>
      </div>

      <div className="dashboard-stat-grid">
        <div className="dashboard-stat-card">
          <div className="dashboard-stat-card-heading">
            <span className="dashboard-stat-label">Cart Items</span>
            <span className="dashboard-stat-icon" aria-hidden="true">🛒</span>
          </div>
          <h2 className="dashboard-stat-value">0</h2>
        </div>

        <div className="dashboard-stat-card">
          <div className="dashboard-stat-card-heading">
            <span className="dashboard-stat-label">Total Orders</span>
            <span className="dashboard-stat-icon" aria-hidden="true">📦</span>
          </div>
          <h2 className="dashboard-stat-value">0</h2>
        </div>

        <div className="dashboard-stat-card">
          <div className="dashboard-stat-card-heading">
            <span className="dashboard-stat-label">Favorite Products</span>
            <span className="dashboard-stat-icon" aria-hidden="true">❤️</span>
          </div>
          <h2 className="dashboard-stat-value">0</h2>
        </div>
      </div>

      <div className="customer-section">
        <h2>Why Choose Farm Connect?</h2>
        <p>Buy fresh agricultural products directly from farmers.</p>
        <p>Support local farmers and enjoy quality products.</p>
      </div>
    </div>
  );
}

export default CustomerDashboard;
