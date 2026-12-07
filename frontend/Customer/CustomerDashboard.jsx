
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getApi } from "../src/api";
import { getWelcomeGreeting, useAuthenticatedUser } from "../authenticatedUser";
import "./customerDashboard.css";

function CustomerDashboard() {
  const navigate = useNavigate();
  const user = useAuthenticatedUser();
  const [orders, setOrders] = useState([]);
  const [ordersError, setOrdersError] = useState("");

  useEffect(() => {
    let active = true;
    let requestInFlight = false;
    const refreshOrders = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const result = await getApi("/orders/mine");
        if (!Array.isArray(result?.orders)) {
          throw new Error("The server returned an invalid order list.");
        }
        if (active) {
          setOrders(result.orders.filter((order) => order.buyerId === user?.id));
          setOrdersError("");
        }
      } catch (error) {
        if (active) setOrdersError(error.message);
      } finally {
        requestInFlight = false;
      }
    };
    Promise.resolve().then(refreshOrders);
    const intervalId = window.setInterval(refreshOrders, 10000);
    window.addEventListener("focus", refreshOrders);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshOrders);
    };
  }, [user?.id]);

  return (
    <div className="customer-dashboard">
      <div className="customer-welcome">
        <h1>{getWelcomeGreeting(user)}</h1>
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
          <h2 className="dashboard-stat-value">{orders.length}</h2>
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

      <section className="customer-section customer-recent-orders">
        <div className="customer-orders-heading">
          <h2>Recent Orders</h2>
          <button type="button" onClick={() => navigate("/customer/orders")}>
            View all orders
          </button>
        </div>
        {ordersError ? (
          <p role="alert">{ordersError}</p>
        ) : orders.length === 0 ? (
          <p>You have not placed any orders yet.</p>
        ) : (
          orders.slice(0, 3).map((order) => (
            <article className="customer-recent-order" key={order.id}>
              <div>
                <strong>{order.produceName || "Produce"}</strong>
                <span> × {order.quantity}{order.unit ? ` ${order.unit}` : ""}</span>
                <p>Order {order.orderNumber || order.id}</p>
                {order.contactRole && (
                  <p className="customer-order-contact">
                    Farmer contact ({order.contactName}): {order.contactNumber || "No phone number registered."}
                  </p>
                )}
              </div>
              <span className={`customer-order-status ${order.status.toLowerCase()}`}>
                {order.status}
              </span>
            </article>
          ))
        )}
      </section>
    </div>
  );
}

export default CustomerDashboard;
