function WorkerRoleProfileFields({ value, onChange, disabled = false }) {
  const handleChange = (event) => {
    onChange(event.target.name, event.target.value);
  };

  return (
    <fieldset className="worker-role-fields">
      <legend>Worker profile details</legend>

      <div className="form-group">
        <label htmlFor="worker-role-location">Work location</label>
        <input
          id="worker-role-location"
          name="location"
          value={value.location}
          onChange={handleChange}
          maxLength={200}
          required
          disabled={disabled}
        />
      </div>

      <div className="form-group">
        <label htmlFor="worker-role-skills">Skills (separate with commas)</label>
        <input
          id="worker-role-skills"
          name="skills"
          value={value.skills}
          onChange={handleChange}
          placeholder="For example: harvesting, irrigation"
          maxLength={500}
          required
          disabled={disabled}
        />
      </div>

      <div className="worker-role-grid">
        <div className="form-group">
          <label htmlFor="worker-role-experience">Years of experience</label>
          <input
            id="worker-role-experience"
            name="experienceYears"
            type="number"
            min="0"
            max="80"
            value={value.experienceYears}
            onChange={handleChange}
            required
            disabled={disabled}
          />
        </div>

        <div className="form-group">
          <label htmlFor="worker-role-wage-type">Wage type</label>
          <select
            id="worker-role-wage-type"
            name="wageType"
            value={value.wageType}
            onChange={handleChange}
            disabled={disabled}
          >
            <option value="daily">Daily</option>
            <option value="hourly">Hourly</option>
          </select>
        </div>

        <div className="form-group">
          <label htmlFor="worker-role-wage-amount">Wage amount (₹)</label>
          <input
            id="worker-role-wage-amount"
            name="wageAmount"
            type="number"
            min="1"
            step="0.01"
            value={value.wageAmount}
            onChange={handleChange}
            required
            disabled={disabled}
          />
        </div>

        <div className="form-group">
          <label htmlFor="worker-role-available-date">Available from</label>
          <input
            id="worker-role-available-date"
            name="availableDate"
            type="date"
            min={new Date().toISOString().slice(0, 10)}
            value={value.availableDate}
            onChange={handleChange}
            required
            disabled={disabled}
          />
        </div>
      </div>
    </fieldset>
  );
}

export default WorkerRoleProfileFields;
