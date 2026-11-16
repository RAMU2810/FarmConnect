import { useEffect, useState } from "react";
import {
  deleteApi,
  getApi,
  patchApi,
  postApi,
  resolveImageUrl
} from "../src/api";
import "./customer.css";

function MyCart() {
  const [cart, setCart] = useState([]);
  const [quantityDrafts, setQuantityDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [checkingOut, setCheckingOut] = useState(false);

  useEffect(() => {
    let active = true;
    getApi("/cart")
      .then(({ items }) => {
        if (!Array.isArray(items)) {
          throw new Error("The server returned an invalid cart.");
        }
        if (active) {
          setCart(items);
          setQuantityDrafts(Object.fromEntries(
            items.map((item) => [item.id, String(item.quantity)])
          ));
        }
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

  const replaceCart = (items) => {
    setCart(items);
    setQuantityDrafts(Object.fromEntries(
      items.map((item) => [item.id, String(item.quantity)])
    ));
  };

  const removeItem = async (id) => {
    try {
      await deleteApi(`/cart/${encodeURIComponent(id)}`);
      replaceCart(cart.filter((item) => item.id !== id));
    } catch (requestError) {
      alert(requestError.message);
    }
  };

  const updateQuantity = async (id) => {
    const quantity = Number(quantityDrafts[id]);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      alert("Enter a quantity greater than zero.");
      return;
    }

    try {
      const { items } = await patchApi(`/cart/${encodeURIComponent(id)}`, { quantity });
      if (!Array.isArray(items)) {
        throw new Error("The server returned an invalid cart.");
      }
      replaceCart(items);
    } catch (requestError) {
      alert(requestError.message);
    }
  };

  const total = cart.reduce(
    (sum, item) => sum + Number(item.price) * Number(item.quantity),
    0
  );
  const hasUnavailableItems = cart.some((item) => !item.available);

  const placeOrder = async () => {
    if (cart.length === 0) {
      alert("Your cart is empty!");
      return;
    }
    if (hasUnavailableItems) {
      alert("Update or remove unavailable products before checkout.");
      return;
    }

    setCheckingOut(true);
    try {
      const { orders } = await postApi("/cart/checkout", {});
      replaceCart([]);
      alert(`Order placed successfully! ${orders.length} item(s) ordered.`);
    } catch (requestError) {
      alert(requestError.message);
    } finally {
      setCheckingOut(false);
    }
  };

  return (
    <div className="customer-page">
      <h1>My Cart</h1>

      {loading ? (
        <p>Loading cart...</p>
      ) : error ? (
        <p>{error}</p>
      ) : cart.length === 0 ? (
        <p>Your cart is empty.</p>
      ) : (
        <>
          {cart.map((item) => (
            <div className="cart-item" key={item.id}>
              {item.image ? (
                <img
                  className="cart-item-image"
                  src={resolveImageUrl(item.image)}
                  alt={item.name}
                />
              ) : (
                <div className="cart-item-image cart-item-placeholder" aria-hidden="true">
                  🌱
                </div>
              )}
              <div>
                <h3>{item.name}</h3>
                <p>
                  ₹{item.price} × {item.quantity}
                  {item.unit ? ` ${item.unit}` : ""} = ₹
                  {(Number(item.price) * Number(item.quantity)).toFixed(2)}
                </p>
                {!item.available && (
                  <p>
                    Unavailable or only {item.availableQuantity} {item.unit} available.
                  </p>
                )}
              </div>

              <div className="cart-actions">
                <label>
                  Quantity
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={quantityDrafts[item.id] ?? item.quantity}
                    onChange={(event) => setQuantityDrafts((current) => ({
                      ...current,
                      [item.id]: event.target.value
                    }))}
                    aria-label={`Quantity for ${item.name}`}
                  />
                </label>
                <button
                  className="update-quantity-btn"
                  onClick={() => updateQuantity(item.id)}
                >
                  Update
                </button>
                <button onClick={() => removeItem(item.id)}>
                  Remove
                </button>
              </div>
            </div>
          ))}

          <h2>Total: ₹{total.toFixed(2)}</h2>
          {hasUnavailableItems && (
            <p>Update or remove unavailable products before checkout.</p>
          )}
          <button
            onClick={placeOrder}
            disabled={checkingOut || hasUnavailableItems}
          >
            {checkingOut ? "Checking out..." : "Place Order"}
          </button>
        </>
      )}
    </div>
  );
}

export default MyCart;
