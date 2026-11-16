import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { postApi } from "../src/api";
import {
  addCalendarDays,
  EQUIPMENT_TIME_OPTIONS,
  timeToHour
} from "./equipmentAvailability";
import "./equipment.css";

const rentalUnit = (rateType) =>
  rateType === "perAcre" ? "Acre" : rateType === "hourly" ? "Hour" : "Day";

const today = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60 * 1000).toISOString().slice(0, 10);
};

function AddEquipment() {
  const navigate = useNavigate();

  const [formData, setFormData] = useState(() => {
    const availableStartDate = today();
    return {
      ownerName: "",
      ownerPhone: "",
      ownerEmail: "",
      name: "",
      category: "",
      description: "",
      rentalPrice: "",
      rentalRateType: "daily",
      location: "",
      availableStartDate,
      availableEndDate: addCalendarDays(availableStartDate, 364),
      availableStartTime: "00:00",
      availableEndTime: "24:00"
    };
  });

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((previous) => {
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
      e.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setMessage("Image must be 5 MB or smaller.");
      e.target.value = "";
      return;
    }

    setMessage("");
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const body = new FormData();
      body.append("equipmentName", formData.name.trim());
      body.append("category", formData.category);
      body.append("description", formData.description.trim());
      body.append("rentalRateType", formData.rentalRateType);
      body.append("rentalPrice", String(Number(formData.rentalPrice)));
      body.append("location", formData.location.trim());
      body.append("availableStartDate", formData.availableStartDate);
      body.append("availableEndDate", formData.availableEndDate);
      body.append("availableStartTime", formData.availableStartTime);
      body.append("availableEndTime", formData.availableEndTime);
      if (imageFile) body.append("image", imageFile);

      await postApi("/equipment", body);

      setMessage("Equipment added successfully!");
      setTimeout(() => {
        navigate("/equipment/available");
      }, 1000);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="equipment-page">
      <h1>Add Equipment</h1>
      <p className="equipment-subtitle">
        Anyone can list their farming equipment here.
      </p>

      {message && <p className="equipment-message">{message}</p>}

      <form className="equipment-form" onSubmit={handleSubmit}>
        <h3>Owner Details</h3>

        <label>Your Name</label>
        <input
          name="ownerName"
          value={formData.ownerName}
          onChange={handleChange}
          placeholder="Enter your name"
          required
        />

        <label>Contact Number</label>
        <input
          type="tel"
          name="ownerPhone"
          value={formData.ownerPhone}
          onChange={handleChange}
          placeholder="Enter contact number"
          required
        />

        <label>Email Address</label>
        <input
          type="email"
          name="ownerEmail"
          value={formData.ownerEmail}
          onChange={handleChange}
          placeholder="Enter email address"
        />

        <h3>Equipment Details</h3>

        <label>Equipment Name</label>
        <input
          name="name"
          value={formData.name}
          onChange={handleChange}
          placeholder="Example: Tractor"
          required
        />

        <label>Category</label>
        <select
          name="category"
          value={formData.category}
          onChange={handleChange}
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

        <label>Description</label>
        <textarea
          name="description"
          value={formData.description}
          onChange={handleChange}
          placeholder="Describe your equipment"
          required
        />

        <label>Rental Rate</label>
        <select
          name="rentalRateType"
          value={formData.rentalRateType}
          onChange={handleChange}
          required
        >
          <option value="perAcre">Per Acre</option>
          <option value="daily">Per Day</option>
          <option value="hourly">Per Hour</option>
        </select>

        <label>
          Price Per {rentalUnit(formData.rentalRateType)} (₹)
        </label>
        <input
          type="number"
          name="rentalPrice"
          min="0.01"
          step="any"
          value={formData.rentalPrice}
          onChange={handleChange}
          placeholder="Enter price"
          required
        />

        <label>Location</label>
        <input
          name="location"
          value={formData.location}
          onChange={handleChange}
          placeholder="Enter equipment location"
          required
        />

        <label>Available Start Date</label>
        <input
          type="date"
          name="availableStartDate"
          min={today()}
          value={formData.availableStartDate}
          onChange={handleChange}
          required
        />

        <label>Available End Date</label>
        <input
          type="date"
          name="availableEndDate"
          min={formData.availableStartDate}
          max={addCalendarDays(formData.availableStartDate, 364)}
          value={formData.availableEndDate}
          onChange={handleChange}
          required
        />

        <label>Available Start Time</label>
        <select
          name="availableStartTime"
          value={formData.availableStartTime}
          onChange={handleChange}
          required
        >
          {EQUIPMENT_TIME_OPTIONS.slice(0, -1).map((time) => (
            <option key={time} value={time}>{time}</option>
          ))}
        </select>

        <label>Available End Time</label>
        <select
          name="availableEndTime"
          value={formData.availableEndTime}
          onChange={handleChange}
          required
        >
          {EQUIPMENT_TIME_OPTIONS.slice(1).map((time) => (
            <option
              key={time}
              value={time}
              disabled={timeToHour(time) <= timeToHour(formData.availableStartTime)}
            >
              {time}
            </option>
          ))}
        </select>

        <label>Upload Equipment Image</label>
        <input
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

        <button type="submit" disabled={loading}>
          {loading ? "Adding..." : "Add Equipment"}
        </button>
      </form>
    </div>
  );
}

export default AddEquipment;