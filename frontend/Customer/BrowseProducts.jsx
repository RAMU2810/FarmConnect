
import { useEffect, useState } from "react";
import { getApi, postApi, resolveImageUrl } from "../src/api";
import "./customer.css";

const fromProduce = (item) => ({
  ...item,
  name: item.produceName,
  price: item.expectedPrice,
  image: resolveImageUrl(item.imageUrl)
});

function BrowseProducts() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [addingProductId, setAddingProductId] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const data = await getApi("/produce");
        if (!Array.isArray(data.produce)) {
          throw new Error("The server returned an invalid product list.");
        }
        setProducts(data.produce.map(fromProduce));
      } catch (requestError) {
        setError(requestError.message);
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();
  }, []);

  const addToCart = async (product) => {
    setAddingProductId(product.id);
    try {
      await postApi("/cart", { productId: product.id, quantity: 1 });
      alert("Product added to cart successfully!");
    } catch (requestError) {
      alert(requestError.message);
    } finally {
      setAddingProductId("");
    }
  };

  const categories = [
    "All",
    ...new Set(products.map(product => product.category).filter(Boolean))
  ];

  const filteredProducts = products.filter(product => {
    const matchesSearch = product.name
      ?.toLowerCase()
      .includes(search.toLowerCase());

    const matchesCategory =
      category === "All" || product.category === category;

    return matchesSearch && matchesCategory;
  });

  return (
    <div className="browse-container">

      <div className="browse-header">
        <div>
          <h1>Browse Products</h1>
          <p>Fresh products directly from farmers 🌱</p>
        </div>

        <span className="product-count">
          {filteredProducts.length} Products
        </span>
      </div>

      <div className="browse-filters">
        <input
          type="text"
          placeholder="Search crops..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />

        <select
          value={category}
          onChange={e => setCategory(e.target.value)}
        >
          {categories.map(item => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className="browse-message">Loading products...</p>
      ) : error ? (
        <div className="no-products">
          <h2>Unable to load products</h2>
          <p>{error}</p>
        </div>
      ) : (
        <div className="browse-product-grid">

          {filteredProducts.length === 0 ? (
            <div className="no-products">
              <span>🌾</span>
              <h2>No Products Found</h2>
              <p>Products will appear here when farmers add them.</p>
            </div>
          ) : (
            filteredProducts.map(product => (
              <div className="browse-product-card" key={product.id}>

                <div className="browse-image">
                  {product.image ? (
                    <img src={product.image} alt={product.name} />
                  ) : (
                    <div className="no-image">🌱</div>
                  )}
                </div>

                <div className="browse-product-info">

                  <span className="product-category">
                    {product.category}
                  </span>

                  <h3>{product.name}</h3>

                  <p className="product-description">
                    {product.description}
                  </p>

                  <p className="product-quantity">
                    Available Quantity: {product.quantity} {product.unit}
                  </p>

                  <div className="browse-product-bottom">
                    <h3>₹{product.price}</h3>

                    <button
                      onClick={() => addToCart(product)}
                      disabled={Number(product.quantity) <= 0 || addingProductId === product.id}
                    >
                      {addingProductId === product.id
                        ? "Adding..."
                        : Number(product.quantity) <= 0
                        ? "Out of Stock"
                        : "Add to Cart"}
                    </button>
                  </div>

                </div>
              </div>
            ))
          )}

        </div>
      )}
    </div>
  );
}

export default BrowseProducts;
