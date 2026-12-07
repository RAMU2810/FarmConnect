
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getApi, patchApi, postApi, resolveImageUrl } from "../src/api";
import "./farmer.css";

const fromProduce = (item) => ({
  name: item.produceName,
  category: item.category,
  quantity: item.quantity,
  unit: item.unit,
  price: item.expectedPrice,
  description: item.description || "",
  image: resolveImageUrl(item.imageUrl)
});

function AddProduct() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [imageFile, setImageFile] = useState(null);

  const [product, setProduct] = useState({
    name: "",
    category: "",
    quantity: "",
    unit: "Kg",
    price: "",
    description: "",
    image: ""
  });

  useEffect(() => {
    if (!id) return undefined;

    let active = true;
    getApi(`/produce/${encodeURIComponent(id)}`)
      .then(({ produce }) => {
        if (active) {
          setProduct(fromProduce(produce));
          setImageFile(null);
        }
      })
      .catch((error) => {
        if (active) {
          alert(error.message);
          navigate("/farmer/products");
        }
      });

    return () => {
      active = false;
    };
  }, [id, navigate]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setProduct({ ...product, [name]: value });
  };

  const handleImage = (e) => {
    const file = e.target.files[0];

    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      alert("Please select a JPG, PNG, or WEBP image.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      alert("Image size should be less than 2 MB.");
      return;
    }

    const reader = new FileReader();

    reader.onloadend = () => {
      setProduct({ ...product, image: reader.result });
      setImageFile(file);
    };

    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (
      !product.name.trim() ||
      !product.category ||
      !product.quantity ||
      !product.price ||
      !product.description.trim()
    ) {
      alert("Please fill all required fields.");
      return;
    }

    if (Number(product.quantity) <= 0 || Number(product.price) <= 0) {
      alert("Quantity and price must be greater than zero.");
      return;
    }

    const savedUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    const savedProfile = JSON.parse(localStorage.getItem("farmerProfile") || "{}");
    const location = [
      savedUser.location,
      savedProfile.city,
      savedProfile.state,
      savedProfile.address
    ].filter((part) => typeof part === "string" && part.trim()).join(", ");
    const fields = {
      produceName: product.name.trim(),
      category: product.category,
      quantity: Number(product.quantity),
      unit: product.unit,
      expectedPrice: Number(product.price),
      description: product.description.trim(),
      location
    };
    const body = imageFile ? new FormData() : fields;
    if (imageFile) {
      Object.entries(fields).forEach(([key, value]) => body.append(key, value));
      body.append("image", imageFile);
    }

    try {
      if (id) {
        await patchApi(`/produce/${encodeURIComponent(id)}`, body);
        alert("Product updated successfully!");
      } else {
        await postApi("/produce", body);
        alert("Product added successfully!");
      }
      navigate("/farmer/products");
    } catch (error) {
      alert(error.message);
    }
  };

  return (
    <div className="farmer-page">
      <h2>{id ? "Edit Product" : "Add New Product"}</h2>
      <p className="page-description">
        Enter your crop details below.
      </p>

      <form className="farmer-form compact-form" onSubmit={handleSubmit}>
        <div className="form-field">
          <label htmlFor="produce-name">Crop Name</label>
          <input
            id="produce-name"
            name="name"
            value={product.name}
            onChange={handleChange}
            placeholder="Enter crop name"
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="produce-category">Category</label>
          <select
            id="produce-category"
            name="category"
            value={product.category}
            onChange={handleChange}
            required
          >
            <option value="">Select category</option>
            <option value="Vegetables">Vegetables</option>
            <option value="Fruits">Fruits</option>
            <option value="Grains">Grains</option>
            <option value="Pulses">Pulses</option>
            <option value="Other">Other</option>
          </select>
        </div>

        <div className="form-field">
          <label htmlFor="produce-quantity">Quantity</label>
          <div className="quantity-row">
            <input
              id="produce-quantity"
              type="number"
              name="quantity"
              value={product.quantity}
              onChange={handleChange}
              placeholder="Enter quantity"
              min="0.01"
              step="any"
              required
            />

            <select aria-label="Quantity unit" name="unit" value={product.unit} onChange={handleChange}>
              <option>Kg</option>
              <option>Quintal</option>
              <option>Ton</option>
              <option>Piece</option>
              <option>Dozen</option>
            </select>
          </div>
        </div>

        <div className="form-field">
          <label htmlFor="produce-price">Price (₹)</label>
          <input
            id="produce-price"
            type="number"
            name="price"
            value={product.price}
            onChange={handleChange}
            placeholder="Enter price"
            min="0.01"
            step="any"
            required
          />
        </div>

        <div className="form-field form-field-wide">
          <label htmlFor="produce-description">Description</label>
          <textarea
            id="produce-description"
            name="description"
            value={product.description}
            onChange={handleChange}
            placeholder="Describe your crop"
            rows="4"
            required
          />
        </div>

        <div className="form-field form-field-wide">
          <label htmlFor="produce-image">Upload Crop Image</label>
          <input id="produce-image" type="file" accept="image/*" onChange={handleImage} />
          {product.image && (
            <img
              src={product.image}
              alt="Crop preview"
              className="product-preview"
            />
          )}
        </div>

        <div className="form-actions">
          <button type="submit" className="primary-btn">
            {id ? "Update Product" : "Add Product"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default AddProduct;
