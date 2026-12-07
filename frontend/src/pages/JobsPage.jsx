import { BriefcaseBusiness, CalendarDays, MapPin, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import api from '../services/api';

const fallbackJobs = [
  {
    _id: 'job-1',
    title: 'Tomato Harvest Crew',
    category: 'Harvesting',
    budget: 18000,
    location: { city: 'Nashik', state: 'Maharashtra', country: 'India' },
    jobType: 'daily',
    startDate: '2026-11-20T00:00:00.000Z',
    status: 'open',
  },
  {
    _id: 'job-2',
    title: 'Rice Field Sorting Lead',
    category: 'Sorting',
    budget: 24000,
    location: { city: 'Kharagpur', state: 'West Bengal', country: 'India' },
    jobType: 'weekly',
    startDate: '2026-11-22T00:00:00.000Z',
    status: 'open',
  },
];

export default function JobsPage() {
  const [jobs, setJobs] = useState([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.get('/jobs')
      .then(({ data }) => setJobs(data?.data?.items?.length ? data.data.items : fallbackJobs))
      .catch(() => setJobs(fallbackJobs));
  }, []);

  const filtered = jobs.filter((job) => {
    const value = search.toLowerCase();
    const title = (job.title || '').toLowerCase();
    const category = (job.category || '').toLowerCase();
    const city = ((job.location && job.location.city) || '').toLowerCase();
    return title.includes(value) || category.includes(value) || city.includes(value);
  });

  return (
    <div className="page-shell">
      <div className="section-bar">
        <div>
          <span className="eyebrow">Work opportunities</span>
          <h2>Find seasonal and farm operations roles</h2>
        </div>
        <div className="search-wrap">
          <Search size={16} />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search jobs" />
        </div>
      </div>

      <div className="resource-grid">
        {filtered.map((job) => (
          <article className="resource-card" key={job._id || job.id || job.title}>
            <div className="resource-topline">
              <span className="status-pill">{job.status || 'open'}</span>
              <span className="badge">{job.jobType || 'daily'}</span>
            </div>
            <div className="resource-body">
              <BriefcaseBusiness size={18} />
              <div>
                <h3>{job.title}</h3>
                <p className="muted">{job.category}</p>
              </div>
            </div>
            <div className="meta-row">
              <CalendarDays size={14} />
              <span>{new Date(job.startDate).toLocaleDateString()}</span>
            </div>
            <div className="meta-row">
              <MapPin size={14} />
              <span>{job.location ? `${job.location.city}, ${job.location.state}` : 'Remote fieldwork'}</span>
            </div>
            <div className="resource-footer">
              <strong>₹{Number(job.budget || 0).toLocaleString('en-IN')}</strong>
              <button type="button" className="primary-btn small">Apply now</button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
