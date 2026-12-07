
import { Link } from "react-router-dom";

function Home() {
  const services = [
    {
      icon: "👨‍🌾",
      title: "Farmers",
      description:
        "Sell crops directly to customers and get better market opportunities."
    },
    {
      icon: "🛒",
      title: "Customers",
      description:
        "Purchase fresh agricultural products directly from farmers."
    },
    {
      icon: "👷",
      title: "Workers",
      description:
        "Discover agricultural jobs and connect with local farmers."
    },
    {
      icon: "🚜",
      title: "Equipment Owners",
      description:
        "Rent agricultural machinery and earn additional income."
    }
  ];

  return (
    <div className="home-page">

      {/* HERO SECTION */}
      <section id="home" className="hero">

        <div className="hero-content">

          <h1>
            Connecting Farmers, Customers, Workers and Equipment Owners
          </h1>

          <p>
            Farm Connect is a digital agricultural marketplace that brings farmers, customers,
            agricultural workers and equipment owners together on one platform.
          </p>

          <div className="hero-buttons">

            <Link to="/register" className="primary-btn">
              Get Started
            </Link>

            <Link to="/login" className="secondary-btn">
              Login
            </Link>

          </div>

        </div>

        {/* FARM VIDEO */}
        <div className="hero-image" aria-hidden="true">

          <video
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            className="hero-background-video"
          >
            <source
              src="/videos/bg.mp4.mp4"
              type="video/mp4"
            />

            Your browser does not support HTML video.
          </video>

        </div>

      </section>

      {/* ABOUT SECTION */}
      <section id="about" className="about-section">
        <div className="about-content">
          <span className="about-eyebrow">Our mission</span>
          <h2 className="section-title">
            About FarmConnect
          </h2>

          <p className="about-lead">
            One platform for fresh produce, meaningful work and useful agricultural services.
          </p>

          <p className="about-description">
            FarmConnect brings the agricultural community together.
            It helps farmers sell crops, customers purchase fresh
            products, workers find agricultural jobs and equipment
            owners rent their machinery. Our goal is to make
            agricultural services easily accessible through one
            simple digital platform.
          </p>

          <div className="about-highlights">
            <article className="about-highlight">
              <span className="about-highlight-icon" aria-hidden="true">🌾</span>
              <h3>Fairer market access</h3>
              <p>
                Farmers can connect their harvest with customers directly and reach more local markets.
              </p>
            </article>

            <article className="about-highlight">
              <span className="about-highlight-icon" aria-hidden="true">🤝</span>
              <h3>Local jobs and services</h3>
              <p>
                Workers can find agricultural jobs while equipment owners make useful machinery easier to access.
              </p>
            </article>

            <article className="about-highlight">
              <span className="about-highlight-icon" aria-hidden="true">🌱</span>
              <h3>A stronger community</h3>
              <p>
                Customers, farmers and service providers connect through simple digital services.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* SERVICES SECTION */}
      <section id="services" className="services-section">

        <h2 className="section-title">
          Our Services
        </h2>

        <p>
          One platform, multiple opportunities for the agricultural community.
        </p>

        <div className="services-grid">

          {services.map((service, index) => (

            <div className="service-card" key={index}>

              <div className="service-icon">
                {service.icon}
              </div>

              <h3>{service.title}</h3>

              <p>{service.description}</p>

            </div>

          ))}

        </div>

      </section>

    </div>
  );
}

export default Home;
