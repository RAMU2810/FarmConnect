
import { useState } from "react";
import { Link } from "react-router-dom";
import { Menu, X } from "lucide-react";
import LanguageSwitcher from "../../localization/LanguageSwitcher";


function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  return (
    <nav className="navbar">

      <Link to="/" className="logo" onClick={closeMenu}>
        <span aria-hidden="true">🌱</span> FarmConnect
      </Link>

      <button
        type="button"
        className="mobile-nav-toggle"
        aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={menuOpen}
        aria-controls="primary-navigation"
        onClick={() => setMenuOpen((isOpen) => !isOpen)}
      >
        {menuOpen ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
      </button>

      <div id="primary-navigation" className={`nav-links${menuOpen ? " is-open" : ""}`}>
        <Link to="/#home" onClick={closeMenu}>Home</Link>
        <Link to="/#about" onClick={closeMenu}>About</Link>
        <Link to="/#services" onClick={closeMenu}>Services</Link>
        <Link to="/#contact" onClick={closeMenu}>Contact</Link>
      </div>

      <div className={`nav-buttons${menuOpen ? " is-open" : ""}`}>
        <LanguageSwitcher />

        <Link to="/login" className="btn-login" onClick={closeMenu}>
          Login
        </Link>

        <Link to="/register" className="btn-register" onClick={closeMenu}>
          Register
        </Link>

      </div>

    </nav>
  );
}

export default Navbar;
