
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getApi } from "../src/api";

const formatCurrency = (amount) => amount.toLocaleString("en-IN", {
  maximumFractionDigits: 2
});

function FarmerDashboard() {
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState(null);
  const [dashboardError, setDashboardError] = useState("");
  const [dashboardLoading, setDashboardLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let requestInFlight = false;
    const refreshDashboard = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const result = await getApi("/analytics/farmer-dashboard");
        const data = result?.dashboard;
        if (
          !Number.isInteger(data?.totalProducts) ||
          !Number.isInteger(data?.totalOrders) ||
          !Number.isFinite(data?.totalEarnings) ||
          !Number.isInteger(data?.totalCustomers) ||
          !Number.isFinite(data?.weekTotal) ||
          !Array.isArray(data?.weeklySales) ||
          !Array.isArray(data?.productSummary) ||
          !Array.isArray(data?.recentOrders)
        ) {
          throw new Error("The server returned invalid farmer dashboard data.");
        }
        if (active) {
          setDashboard(data);
          setDashboardError("");
        }
      } catch (error) {
        if (active) {
          setDashboard(null);
          setDashboardError(error.message);
        }
      } finally {
        requestInFlight = false;
        if (active) setDashboardLoading(false);
      }
    };

    refreshDashboard();
    const intervalId = window.setInterval(refreshDashboard, 10000);
    window.addEventListener("focus", refreshDashboard);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshDashboard);
    };
  }, []);

  const farmerName = (() => {
    try {
      const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
      return user.name || "Farmer";
    } catch {
      return "Farmer";
    }
  })();

  const dashboardValue = (value) => {
    if (dashboardLoading) return "...";
    if (dashboardError) return "—";
    return value ?? "—";
  };
  const weeklySales = dashboard?.weeklySales || [];
  const productSummary = dashboard?.productSummary || [];
  const maximumDailySales = Math.max(0, ...weeklySales.map((day) => day.amount));
  const maximumProductListings = Math.max(
    0,
    ...productSummary.map((product) => product.listings)
  );

  return (
    <div className="dashboard-content">

      {/* Top Bar */}
      <header className="farmer-topbar">
        <p>Welcome back! Here's what's happening with your farm.</p>
      </header>

      {/* Welcome Banner */}
      <section className="farmer-welcome-banner">
        <div>
          <span className="welcome-label">FARMER OVERVIEW</span>

          <h1>Good day, {farmerName}! 👋</h1>

          <p>
            Manage your products, track your orders and grow your
            agricultural business with Farm Connect.
          </p>

          <button
            onClick={() => navigate("/farmer/add-product")}
            className="welcome-add-button"
          >
            + Add New Product
          </button>
        </div>

        <div className="welcome-illustration">🌾</div>
      </section>

      {dashboardError && (
        <p className="farmer-dashboard-error" role="alert">{dashboardError}</p>
      )}

      {/* Statistics */}
      <section className="dashboard-stat-grid">
        <div className="dashboard-stat-card">
          <div className="dashboard-stat-card-heading">
            <span className="dashboard-stat-label">Total Products</span>
            <span className="dashboard-stat-icon" aria-hidden="true">🌾</span>
          </div>
          <h2 className="dashboard-stat-value">{dashboardValue(dashboard?.totalProducts)}</h2>
          <p className="dashboard-stat-description">Products listed by you</p>
        </div>

        <div className="dashboard-stat-card">
          <div className="dashboard-stat-card-heading">
            <span className="dashboard-stat-label">Total Orders</span>
            <span className="dashboard-stat-icon" aria-hidden="true">📦</span>
          </div>
          <h2 className="dashboard-stat-value">{dashboardValue(dashboard?.totalOrders)}</h2>
          <p className="dashboard-stat-description">Orders for your products</p>
        </div>

        <div className="dashboard-stat-card">
          <div className="dashboard-stat-card-heading">
            <span className="dashboard-stat-label">Total Earnings</span>
            <span className="dashboard-stat-icon" aria-hidden="true">₹</span>
          </div>
          <h2 className="dashboard-stat-value">
            {dashboardValue(
              dashboard ? `₹${formatCurrency(dashboard.totalEarnings)}` : null
            )}
          </h2>
          <p className="dashboard-stat-description">Value of non-cancelled orders</p>
        </div>

        <div className="dashboard-stat-card">
          <div className="dashboard-stat-card-heading">
            <span className="dashboard-stat-label">Total Customers</span>
            <span className="dashboard-stat-icon" aria-hidden="true">👥</span>
          </div>
          <h2 className="dashboard-stat-value">{dashboardValue(dashboard?.totalCustomers)}</h2>
          <p className="dashboard-stat-description">Customers who have ordered</p>
        </div>

      </section>

      {/* Sales and Product Summary */}
      <section className="farmer-dashboard-grid">

        {/* Sales Overview */}
        <div className="farmer-panel sales-panel">

          <div className="panel-heading">
            <div>
              <h3>Sales Overview</h3>
              <p>Non-cancelled order value this week</p>
            </div>

            <span className="period-label">This Week</span>
          </div>

          <div className="sales-total">
            <h2>
              {dashboardValue(
                dashboard ? `₹${formatCurrency(dashboard.weekTotal)}` : null
              )}
            </h2>
          </div>

          <div className="sales-chart">
            {weeklySales.map((day) => (
              <div className="chart-column" key={day.date}>
                <div className="chart-bar-area">
                  {day.amount > 0 && (
                    <div
                      className="chart-bar"
                      style={{
                        height: `${(day.amount / maximumDailySales) * 100}%`
                      }}
                    ></div>
                  )}
                </div>
                <span>{day.day}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Product Summary */}
        <div className="farmer-panel product-panel">

          <div className="panel-heading">
            <div>
              <h3>Product Summary</h3>
              <p>Overview of your listed products</p>
            </div>

            <button
              className="text-link"
              onClick={() => navigate("/farmer/products")}
            >
              View All
            </button>
          </div>

          {dashboardLoading ? (
            <p>Loading products...</p>
          ) : dashboardError ? null : productSummary.length === 0 ? (
            <p>No products listed yet.</p>
          ) : productSummary.map((product) => (
            <div className="product-summary-row" key={product.name}>
              <div className="product-summary-icon">🌱</div>

              <div className="product-summary-info">
                <div>
                  <strong>{product.name}</strong>
                  <span>
                    {product.listings} {product.listings === 1 ? "listing" : "listings"}
                  </span>
                </div>

                <div className="summary-progress">
                  <div
                    style={{
                      width: `${(product.listings / maximumProductListings) * 100}%`
                    }}
                  ></div>
                </div>
              </div>
            </div>
          ))}

        </div>
      </section>

      {/* Recent Orders */}
      <section className="farmer-panel recent-orders">

        <div className="panel-heading">
          <div>
            <h3>Recent Orders</h3>
            <p>Keep track of your latest customer orders</p>
          </div>

          <button
            className="text-link"
            onClick={() => navigate("/farmer/orders")}
          >
            View All Orders →
          </button>
        </div>

        <div className="orders-table-wrapper">
          <table className="farmer-orders-table">

            <thead>
              <tr>
                <th>Order ID</th>
                <th>Product</th>
                <th>Customer</th>
                <th>Order Date</th>
                <th>Amount</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {dashboardLoading ? (
                <tr><td colSpan="6">Loading recent orders...</td></tr>
              ) : dashboardError ? (
                <tr><td colSpan="6">Recent orders are unavailable.</td></tr>
              ) : dashboard.recentOrders.length === 0 ? (
                <tr><td colSpan="6">No orders yet.</td></tr>
              ) : dashboard.recentOrders.map((order) => (
                <tr key={order.id}>
                  <td>#{order.orderNumber || order.id}</td>
                  <td>{order.productName}</td>
                  <td>{order.customerName}</td>
                  <td>{new Date(order.createdAt).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric"
                  })}</td>
                  <td><strong>₹{formatCurrency(order.totalPrice)}</strong></td>

                  <td>
                    <span
                      className={`order-status ${order.status.toLowerCase()}`}
                    >
                      {order.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>

          </table>
        </div>
      </section>

      <footer className="farmer-footer">
        © 2026 Farm Connect. Empowering Farmers, Connecting Markets.
      </footer>

    </div>
  );
}

export default FarmerDashboard;
