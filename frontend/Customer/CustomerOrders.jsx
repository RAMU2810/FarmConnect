import { useEffect, useState } from "react";
import { deleteApi, getApi } from "../src/api";

function CustomerOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingOrderId, setDeletingOrderId] = useState("");

  useEffect(() => {
    let active = true;
    getApi("/orders/mine")
      .then(({ orders: result }) => {
        if (!Array.isArray(result)) {
          throw new Error("The server returned an invalid order list.");
        }
        if (active) setOrders(result);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const deleteOrder = async (order) => {
    if (!window.confirm("Delete this pending order? The quantity will be returned to stock.")) {
      return;
    }

    setDeletingOrderId(order.id);
    try {
      await deleteApi(`/orders/${encodeURIComponent(order.id)}`);
      setOrders((current) => current.filter((item) => item.id !== order.id));
    } catch (requestError) {
      alert(requestError.message);
    } finally {
      setDeletingOrderId("");
    }
  };

  return (
    <div className="customer-page">
      <h1>My Orders</h1>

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
            <p>Total: ₹{order.totalPrice}</p>
            <p>Status: {order.status}</p>
            <p>
              {order.produceName || "Produce"} × {order.quantity}
              {order.unit ? ` ${order.unit}` : ""}
            </p>
            {order.status === "Pending" && !order.bidId && (
              <button
                className="delete-order-btn"
                onClick={() => deleteOrder(order)}
                disabled={deletingOrderId === order.id}
              >
                {deletingOrderId === order.id ? "Deleting..." : "Delete Order"}
              </button>
            )}
          </div>
        ))
      )}
    </div>
  );
}

export default CustomerOrders;
