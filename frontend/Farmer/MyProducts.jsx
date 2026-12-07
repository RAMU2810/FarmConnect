
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { deleteApi, getApi, resolveImageUrl } from "../src/api";
import "./farmer.css";

const fromProduce = (item) => ({
  ...item,
  name: item.produceName,
  price: item.expectedPrice,
  image: resolveImageUrl(item.imageUrl)
});

function MyProducts() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getApi("/produce/mine")
      .then(({ produce }) => {
        if (!Array.isArray(produce)) {
          throw new Error("The server returned an invalid product list.");
        }
        if (active) setProducts(produce.map(fromProduce));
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

  const deleteProduct = async (id) => {
    if (!window.confirm("Are you sure you want to delete this product?")) {
      return;
    }

    try {
      await deleteApi(`/produce/${encodeURIComponent(id)}`);
      setProducts((current) => current.filter((item) => item.id !== id));
    } catch (requestError) {
      alert(requestError.message);
    }
  };

  return (
    <div className="farmer-page">
      <div className="page-heading">
        <div>
          <h2>My Products</h2>
          <p className="page-description">Manage your listed crops.</p>
        </div>

        <button
          className="primary-btn"
          onClick={() => navigate("/farmer/add-product")}
        >
          + Add Product
        </button>
      </div>

      {loading ? (
        <p>Loading products...</p>
      ) : error ? (
        <div className="empty-state">
          <h3>Unable to load products</h3>
          <p>{error}</p>
        </div>
      ) : products.length === 0 ? (
        <div className="empty-state">
          <h3>No products added yet</h3>
          <p>Add your first crop to get started.</p>
        </div>
      ) : (
        <div className="product-grid">
          {products.map((item) => (
            <div className="product-card" key={item.id}>
              {item.image ? (
                <img src={item.image} alt={item.name} />
              ) : (
                <div className="product-placeholder">🌾</div>
              )}

              <div className="product-card-content">
                <span className="category-tag">{item.category}</span>
                <h3>{item.name}</h3>
                <p>{item.description}</p>
                <p className="farmer-product-quantity">
                  Available quantity: <strong>{item.quantity} {item.unit}</strong>
                </p>
                <h3 className="product-price">₹{item.price}</h3>

                <div className="product-actions">
                  <button
                    className="edit-btn"
                    onClick={() =>
                      navigate(`/farmer/edit-product/${item.id}`)
                    }
                  >
                    Edit
                  </button>

                  <button
                    className="delete-btn"
                    onClick={() => deleteProduct(item.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default MyProducts;
