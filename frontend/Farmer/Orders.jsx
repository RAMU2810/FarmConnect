import { useEffect, useState } from "react";
import { getApi, patchApi } from "../src/api";
import "./farmer.css";

const farmerStatusTransitions = {
  Pending: ["Accepted", "Rejected"],
  Accepted: ["Preparing"],
  Confirmed: ["Preparing", "Processing"],
  Preparing: ["Dispatched"],
  Processing: ["Dispatched", "Shipped"],
  Shipped: ["Dispatched"],
  Dispatched: ["Delivered"],
  Rejected: [],
  Delivered: [],
  Cancelled: []
};

const formatCurrency = (amount) => amount.toLocaleString("en-IN", {
  maximumFractionDigits: 2
});

function Orders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [updatingOrderId, setUpdatingOrderId] = useState("");

  useEffect(() => {
    let active = true;
    let requestInFlight = false;

    const refreshOrders = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const result = await getApi("/orders/farmer");
        if (
          !Array.isArray(result?.orders) ||
          !result.orders.every((order) =>
            typeof order?.id === "string" &&
            typeof order.status === "string" &&
            typeof order.produceName === "string" &&
            typeof order.customerName === "string" &&
            typeof order.createdAt === "string" &&
            Number.isFinite(order.quantity) &&
            Number.isFinite(order.totalPrice)
          )
        ) {
          throw new Error("The server returned an invalid order list.");
        }
        if (active) {
          setOrders(result.orders);
          setError("");
        }
      } catch (requestError) {
        if (active) {
          setOrders([]);
          setError(requestError.message);
        }
      } finally {
        requestInFlight = false;
        if (active) setLoading(false);
      }
    };

    refreshOrders();
    const intervalId = window.setInterval(refreshOrders, 5000);
    window.addEventListener("focus", refreshOrders);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshOrders);
    };
  }, []);

  const updateStatus = async (order, status) => {
    setUpdatingOrderId(order.id);
    setNotice(null);
    try {
      const result = await patchApi(`/orders/${encodeURIComponent(order.id)}/status`, {
        status
      });
      if (result?.order?.id !== order.id || typeof result.order.status !== "string") {
        throw new Error("The server returned an invalid updated order.");
      }
      setOrders((currentOrders) => currentOrders.map((currentOrder) =>
        currentOrder.id === order.id
          ? { ...currentOrder, ...result.order }
          : currentOrder
      ));
      setNotice({
        type: "success",
        message: status === "Delivered"
          ? "Order marked as delivered."
          : "Order status updated successfully."
      });
    } catch (requestError) {
      setNotice({ type: "error", message: requestError.message });
    } finally {
      setUpdatingOrderId("");
    }
  };

  const pending = orders.filter((order) => order.status === "Pending").length;
  const processing = orders.filter((order) =>
    ["Accepted", "Confirmed", "Preparing", "Processing", "Dispatched", "Shipped"]
      .includes(order.status)
  ).length;
  const delivered = orders.filter((order) => order.status === "Delivered").length;

  const displayCount = (count) => {
    if (loading) return "...";
    if (error) return "—";
    return count;
  };

  return (
    <div className="farmer-page">
      <h2>Customer Orders</h2>
      <p className="page-description">View and manage customer orders.</p>

      {error && <p className="orders-error" role="alert">{error}</p>}
      {notice && (
        <p
          className={notice.type === "error" ? "orders-error" : "profile-message"}
          role={notice.type === "error" ? "alert" : "status"}
        >
          {notice.message}
        </p>
      )}

      <div className="order-stats">
        <div className="order-stat">
          <h3>{displayCount(orders.length)}</h3>
          <p>Total Orders</p>
        </div>
        <div className="order-stat">
          <h3>{displayCount(pending)}</h3>
          <p>Pending</p>
        </div>
        <div className="order-stat">
          <h3>{displayCount(processing)}</h3>
          <p>In progress</p>
        </div>
        <div className="order-stat">
          <h3>{displayCount(delivered)}</h3>
          <p>Delivered</p>
        </div>
      </div>

      <div className="table-wrapper">
        <table className="orders-table">
          <thead>
            <tr>
              <th>Order ID</th>
              <th>Customer</th>
              <th>Product</th>
              <th>Quantity</th>
              <th>Amount</th>
              <th>Date</th>
              <th>Status</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr><td colSpan="7">Loading orders...</td></tr>
            ) : error ? (
              <tr><td colSpan="7">Orders are unavailable.</td></tr>
            ) : orders.length === 0 ? (
              <tr><td colSpan="7">No customer orders yet.</td></tr>
            ) : orders.map((order) => {
              const nextStatuses = farmerStatusTransitions[order.status] || [];
              return (
                <tr key={order.id}>
                  <td>{order.orderNumber || order.id}</td>
                  <td>
                    {order.customerName}
                    {order.contactRole && (
                      <small className="order-contact-details">
                        Customer phone: {order.contactNumber || "No phone number registered."}
                      </small>
                    )}
                  </td>
                  <td>{order.produceName}</td>
                  <td>{order.quantity}{order.unit ? ` ${order.unit}` : ""}</td>
                  <td>₹{formatCurrency(order.totalPrice)}</td>
                  <td>
                    {new Date(order.createdAt).toLocaleDateString("en-IN")}
                    {order.deliveredAt && (
                      <small className="orders-delivered-at">
                        Delivered {new Date(order.deliveredAt).toLocaleString("en-IN")}
                      </small>
                    )}
                  </td>
                  <td>
                    <select
                      className="status-select"
                      value={order.status}
                      disabled={updatingOrderId === order.id || nextStatuses.length === 0}
                      onChange={(event) => updateStatus(order, event.target.value)}
                    >
                      <option value={order.status}>{order.status}</option>
                      {nextStatuses.map((status) => (
                        <option key={status} value={status}>{status}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default Orders;
