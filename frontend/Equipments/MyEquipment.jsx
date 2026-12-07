import { useEffect, useState } from "react";
import { deleteApi, getApi, requestApi, resolveImageUrl } from "../src/api";
import {
  addCalendarDays,
  EQUIPMENT_TIME_OPTIONS,
  formatEquipmentAvailability,
  timeToHour
} from "./equipmentAvailability";
import "./equipment.css";

const rentalUnit = (rateType) =>
  rateType === "perAcre" ? "Acre" : rateType === "hourly" ? "Hour" : "Day";

function MyEquipment() {
  const [equipment, setEquipment] = useState([]);
  const [editItem, setEditItem] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [removeImage, setRemoveImage] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let requestInFlight = false;
    const refreshEquipment = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const { data } = await getApi("/equipment/my-listings");
        if (!Array.isArray(data?.equipment)) {
          throw new Error("The server returned an invalid equipment list.");
        }
        if (active) setEquipment(data.equipment);
      } catch (error) {
        if (active) {
          setMessage(error.message);
          setMessageType("error");
        }
      } finally {
        requestInFlight = false;
        if (active) setLoading(false);
      }
    };

    refreshEquipment();
    const intervalId = window.setInterval(refreshEquipment, 10000);
    window.addEventListener("focus", refreshEquipment);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshEquipment);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (imagePreview.startsWith("blob:")) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  const handleEditChange = (e) => {
    const { name, value } = e.target;
    setEditItem((previous) => {
      const next = { ...previous, [name]: value };
      if (name === "availableStartDate" && value) {
        if (next.availableEndDate < value) next.availableEndDate = value;
        if (next.availableEndDate > addCalendarDays(value, 364)) {
          next.availableEndDate = addCalendarDays(value, 364);
        }
      }
      if (
        name === "availableStartTime" &&
        timeToHour(next.availableEndTime) <= timeToHour(value)
      ) {
        next.availableEndTime = EQUIPMENT_TIME_OPTIONS.find((time) =>
          timeToHour(time) > timeToHour(value)
        );
      }
      return next;
    });
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMessage("Please select a JPG, PNG, or WEBP image.");
      setMessageType("error");
      e.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setMessage("Image must be 5 MB or smaller.");
      setMessageType("error");
      e.target.value = "";
      return;
    }

    setMessage("");
    setMessageType("success");
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setRemoveImage(false);
  };

  const updateEquipment = async (e) => {
    e.preventDefault();
    const body = new FormData();
    body.append("equipmentName", editItem.equipmentName.trim());
    body.append("category", editItem.category);
    body.append("description", editItem.description || "");
    body.append("rentalRateType", editItem.rentalRateType);
    body.append("rentalPrice", String(Number(editItem.rentalPrice)));
    body.append("location", editItem.location.trim());
    body.append("availableStartDate", editItem.availableStartDate);
    body.append("availableEndDate", editItem.availableEndDate);
    body.append("availableStartTime", editItem.availableStartTime);
    body.append("availableEndTime", editItem.availableEndTime);
    if (imageFile) body.append("image", imageFile);
    if (removeImage) body.append("removeImage", "true");

    try {
      const { data } = await requestApi(
        `/equipment/${encodeURIComponent(editItem.id)}`,
        { method: "PUT", body }
      );
      setEquipment((previous) =>
        previous.map((item) =>
          item.id === editItem.id ? data.equipment : item
        )
      );
      setEditItem(null);
      setImageFile(null);
      setImagePreview("");
      setRemoveImage(false);
      setMessage("Equipment updated successfully!");
      setMessageType("success");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  };

  const deleteEquipment = async (id) => {
    if (!window.confirm("Are you sure you want to delete this equipment?")) {
      return;
    }

    setMessage("");
    try {
      await deleteApi(`/equipment/${encodeURIComponent(id)}`);
      setEquipment((previous) => previous.filter((item) => item.id !== id));
      setMessage("Equipment deleted successfully!");
      setMessageType("success");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  };

  const startEditing = (item) => {
    setEditItem({ ...item });
    setImageFile(null);
    setImagePreview(resolveImageUrl(item.imageUrl));
    setRemoveImage(false);
    setMessage("");
    setMessageType("success");
  };

  return (
    <div className="equipment-page">
      <h1>My Equipment Listings</h1>
      <p className="equipment-subtitle">
        Find and manage equipment you have listed.
      </p>

      {message && (
        <p
          className={`equipment-message ${messageType === "error" ? "equipment-action-error" : ""}`}
          role={messageType === "error" ? "alert" : "status"}
        >
          {message}
        </p>
      )}

      {editItem && (
        <form className="equipment-form compact-form" onSubmit={updateEquipment}>
          <h2 className="form-section-title">Edit Equipment</h2>

          <div className="form-field">
            <label htmlFor="edit-equipment-name">Equipment Name</label>
            <input
              id="edit-equipment-name"
              name="equipmentName"
              value={editItem.equipmentName || ""}
              onChange={handleEditChange}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="edit-equipment-category">Category</label>
            <select
              id="edit-equipment-category"
              name="category"
              value={editItem.category || ""}
              onChange={handleEditChange}
              required
            >
              <option value="">Select Category</option>
              <option value="Tractor">Tractor</option>
              <option value="Harvester">Harvester</option>
              <option value="Sprayer">Sprayer</option>
              <option value="Plough">Plough</option>
              <option value="Seeder">Seeder</option>
              <option value="Water Pump">Water Pump</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="form-field form-field-wide">
            <label htmlFor="edit-equipment-description">Description</label>
            <textarea
              id="edit-equipment-description"
              name="description"
              value={editItem.description || ""}
              onChange={handleEditChange}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="edit-equipment-rate">Rental Rate</label>
            <select
              id="edit-equipment-rate"
              name="rentalRateType"
              value={editItem.rentalRateType || "daily"}
              onChange={handleEditChange}
              required
            >
              <option value="perAcre">Per Acre</option>
              <option value="daily">Per Day</option>
              <option value="hourly">Per Hour</option>
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="edit-equipment-price">{`Price Per ${rentalUnit(editItem.rentalRateType)} (₹)`}</label>
            <input
              id="edit-equipment-price"
              type="number"
              min="0.01"
              step="any"
              name="rentalPrice"
              value={editItem.rentalPrice ?? ""}
              onChange={handleEditChange}
              required
            />
          </div>

          <div className="form-field form-field-wide">
            <label htmlFor="edit-equipment-location">Location</label>
            <input
              id="edit-equipment-location"
              name="location"
              value={editItem.location || ""}
              onChange={handleEditChange}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="edit-equipment-start-date">Available Start Date</label>
            <input
              id="edit-equipment-start-date"
              type="date"
              name="availableStartDate"
              min={new Date().toISOString().slice(0, 10)}
              value={editItem.availableStartDate || editItem.availableDates?.[0] || ""}
              onChange={handleEditChange}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="edit-equipment-end-date">Available End Date</label>
            <input
              id="edit-equipment-end-date"
              type="date"
              name="availableEndDate"
              min={editItem.availableStartDate || editItem.availableDates?.[0] || ""}
              max={addCalendarDays(
                editItem.availableStartDate || editItem.availableDates?.[0] || "",
                364
              )}
              value={editItem.availableEndDate || editItem.availableDates?.at(-1) || ""}
              onChange={handleEditChange}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="edit-equipment-start-time">Available Start Time</label>
            <select
              id="edit-equipment-start-time"
              name="availableStartTime"
              value={editItem.availableStartTime || "00:00"}
              onChange={handleEditChange}
              required
            >
              {EQUIPMENT_TIME_OPTIONS.slice(0, -1).map((time) => (
                <option key={time} value={time}>{time}</option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="edit-equipment-end-time">Available End Time</label>
            <select
              id="edit-equipment-end-time"
              name="availableEndTime"
              value={editItem.availableEndTime || "24:00"}
              onChange={handleEditChange}
              required
            >
              {EQUIPMENT_TIME_OPTIONS.slice(1).map((time) => (
                <option
                  key={time}
                  value={time}
                  disabled={timeToHour(time) <= timeToHour(editItem.availableStartTime || "00:00")}
                >
                  {time}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field form-field-wide">
            <label htmlFor="edit-equipment-image">Upload Equipment Image</label>
            <input
              id="edit-equipment-image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageChange}
            />
            {imagePreview && (
              <img
                className="equipment-image-preview"
                src={imagePreview}
                alt="Equipment preview"
              />
            )}
            {editItem.imageUrl && !imageFile && (
              <label className="equipment-image-remove-label">
                <input
                  type="checkbox"
                  className="equipment-image-remove"
                  checked={removeImage}
                  onChange={(e) => setRemoveImage(e.target.checked)}
                />
                Remove current image
              </label>
            )}
          </div>

          <div className="form-actions">
            <button type="submit">Save Changes</button>
            <button
              type="button"
              className="equipment-secondary-button"
              onClick={() => {
                setEditItem(null);
                setImageFile(null);
                setImagePreview("");
                setRemoveImage(false);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p>Loading equipment...</p>
      ) : equipment.length === 0 ? (
        <p className="equipment-empty">No equipment listings found.</p>
      ) : (
        <div className="equipment-grid">
          {equipment.map((item) => (
            <div className="equipment-card" key={item.id}>
              {item.imageUrl ? (
                <img src={resolveImageUrl(item.imageUrl)} alt={item.equipmentName} />
              ) : (
                <div className="equipment-no-image">🚜</div>
              )}

              <div className="equipment-card-info">
                <h3>{item.equipmentName}</h3>
                <p>
                  <strong>{`Price Per ${rentalUnit(item.rentalRateType)}:`}</strong>{" "}
                  {`₹${item.rentalPrice} / ${rentalUnit(item.rentalRateType).toLowerCase()}`}
                </p>
                <p>
                  <strong>Availability window:</strong> {formatEquipmentAvailability(item)}
                </p>
                <p>
                  <strong>Availability:</strong>{" "}
                  <span className={`equipment-availability-status ${item.availabilityStatus === "Available" ? "available" : "booked"}`}>
                    {item.availabilityStatus}
                  </span>
                </p>
                <p><strong>Location:</strong> {item.location}</p>

                <div className="equipment-card-actions">
                  <button type="button" onClick={() => startEditing(item)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="equipment-delete"
                    onClick={() => deleteEquipment(item.id)}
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

export default MyEquipment;
