import { useEffect, useState } from "react";
import { getApi, patchApi } from "../src/api";

function CustomerOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingOrderId, setUpdatingOrderId] = useState("");
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    let active = true;
    let requestInFlight = false;
    const refreshOrders = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const { orders: result } = await getApi("/orders/mine");
        if (!Array.isArray(result)) {
          throw new Error("The server returned an invalid order list.");
        }
        if (active) setOrders(result);
        if (active) setError("");
      } catch (requestError) {
        if (active) setError(requestError.message);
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

  const cancelOrder = async (order) => {
    if (!window.confirm("Cancel this order? The reserved quantity will be returned to stock.")) {
      return;
    }

    setUpdatingOrderId(order.id);
    setNotice(null);
    try {
      const result = await patchApi(`/orders/${encodeURIComponent(order.id)}/status`, {
        status: "Cancelled"
      });
      if (result?.order?.id !== order.id || result.order.status !== "Cancelled") {
        throw new Error("The server did not confirm order cancellation.");
      }
      setOrders((current) => current.map((item) =>
        item.id === order.id ? { ...item, ...result.order } : item
      ));
      setNotice({ type: "success", message: "Order cancelled. Reserved stock was restored." });
    } catch (requestError) {
      setNotice({ type: "error", message: requestError.message });
    } finally {
      setUpdatingOrderId("");
    }
  };

  return (
    <div className="customer-page">
      <h1>My Orders</h1>
      {notice && (
        <p role={notice.type === "error" ? "alert" : "status"}>
          {notice.message}
        </p>
      )}

      {loading ? (
        <p>Loading orders...</p>
      ) : error ? (
        <p>{error}</p>
      ) : orders.length === 0 ? (
        <p>You have not placed any orders yet.</p>
      ) : (
        orders.map((order) => (
          <div className="order-card" key={order.id}>
            <h3>Order ID: {order.orderNumber || order.id}</h3>
            <p>Date: {new Date(order.createdAt).toLocaleDateString()}</p>
            {order.status === "Delivered" && order.deliveredAt && (
              <p>
                Delivered on: {new Date(order.deliveredAt).toLocaleString("en-IN")}
              </p>
            )}
            <p>Total: ₹{order.totalPrice}</p>
            <p>Status: {order.status}</p>
            <p>
              {order.produceName || "Produce"} × {order.quantity}
              {order.unit ? ` ${order.unit}` : ""}
            </p>
            {order.contactRole && (
              <p className="order-contact-details">
                Farmer contact ({order.contactName}): {order.contactNumber || "No phone number registered."}
              </p>
            )}
            {["Pending", "Accepted", "Preparing", "Confirmed"].includes(order.status) && (
              <button
                className="delete-order-btn"
                onClick={() => cancelOrder(order)}
                disabled={updatingOrderId === order.id}
              >
                {updatingOrderId === order.id ? "Cancelling..." : "Cancel Order"}
              </button>
            )}
          </div>
        ))
      )}
    </div>
  );
}

export default CustomerOrders;
