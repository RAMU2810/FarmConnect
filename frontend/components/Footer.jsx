import { Link } from "react-router-dom";

function Footer() {
  return (
    <footer id="contact" className="site-footer">
      <div className="site-footer-main">
        <section className="site-footer-brand" aria-label="FarmConnect">
          <Link to="/" className="site-footer-logo">
            <span aria-hidden="true">🌱</span> FarmConnect
          </Link>
          <p>
            Connecting farmers, customers and agricultural services for a better
            farming future.
          </p>
          <p className="site-footer-tagline">Grow Together, Prosper Together.</p>
        </section>

        <nav className="site-footer-links" aria-label="Quick links">
          <h2>Quick Links</h2>
          <Link to="/#home">Home</Link>
          <Link to="/#about">About Us</Link>
          <Link to="/#services">Services</Link>
          <Link to="/#contact">Contact</Link>
        </nav>

        <section className="site-footer-social" aria-label="Social media">
          <h2>Follow Us</h2>
          <div className="site-footer-social-links">
            <a
              href="https://www.instagram.com/"
              target="_blank"
              rel="noreferrer"
              aria-label="Instagram"
            >
              <span className="social-icon instagram-mark" aria-hidden="true">◎</span>
            </a>
            <a
              href="https://www.facebook.com/"
              target="_blank"
              rel="noreferrer"
              aria-label="Facebook"
            >
              <span className="social-icon facebook-mark" aria-hidden="true">f</span>
            </a>
          </div>
          <p>Stay connected with FarmConnect.</p>
        </section>
      </div>

      <div className="site-footer-bottom">
        © 2026 FarmConnect. All Rights Reserved.
      </div>
    </footer>
  );
}

export default Footer;
