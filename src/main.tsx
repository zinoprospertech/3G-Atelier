import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { Menu } from "lucide-react";
import { canonicalSitePath, isSitePagePublished, sitePageDefaults } from "./cms";
import { useContent, ContentProvider } from "./data/content-context";
import { About, Book, Gallery, Home, Privacy, Reviews, Services, Sewing } from "./pages";
import "./index.css";

const Admin = lazy(() => import("./pages/Admin"));

function PublicSite() {
  const { content } = useContent();
  const { pathname } = useLocation();
  const normalizedPathname = pathname.replace(/\/+$/, "") || "/";
  const analyticsPath = canonicalSitePath(normalizedPathname);
  const [menuOpen, setMenuOpen] = useState(false);
  const navigation = content.navigation.filter((item) =>
    isSitePagePublished(content.pageSettings, canonicalSitePath(item.path)),
  );
  const socialLinks = content.socialLinks.filter((link) => link.published);
  const showFittingLink = isSitePagePublished(content.pageSettings, "/contact-page");

  useEffect(() => {
    if (!sitePageDefaults.some((page) => page.path === analyticsPath)) return;
    void fetch("/api/page-view", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: analyticsPath }),
    })
      .then((response) => {
        if (!response.ok) throw new Error(`Page-view request failed with HTTP ${response.status}.`);
      })
      .catch((error: unknown) => {
        console.warn("Could not record anonymous page-view totals.", error);
      });
  }, [analyticsPath]);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  return (
    <>
      <header className="site-header flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
        <Link to="/" className="site-brand" aria-label={`${content.site.name} home`}>
          <img
            src={content.site.logo === "/images/logo.png" ? "/images/atelier-wordmark.svg" : content.site.logo || "/images/atelier-wordmark.svg"}
            alt={content.site.name}
          />
        </Link>
        <button
          className="site-menu-toggle md:hidden"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <Menu />
        </button>
        <nav className={`site-nav ${menuOpen ? "is-open" : ""}`}>
          {navigation.map(({ path, label }) => (
            <NavLink
              key={path}
              to={path}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) => (isActive ? "is-active" : "")}
            >
              {label}
            </NavLink>
          ))}
          {showFittingLink && (
            <Link className="btn" to="/contact-page" onClick={() => setMenuOpen(false)}>
              {content.pages.home.ctaLabel}
            </Link>
          )}
        </nav>
      </header>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/services" element={<Services />} />
        <Route path="/the-sewing-room" element={<Sewing />} />
        <Route path="/galllery" element={<Gallery />} />
        <Route path="/gallery" element={<Gallery />} />
        <Route path="/reviews" element={<Reviews />} />
        <Route path="/contact-page" element={<Book />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <footer className={normalizedPathname === "/contact-page" ? "site-footer site-footer-contact" : "site-footer"}>
        <div>
          <p className="eyebrow">VISIT</p>
          <h3>Location</h3>
          <a className="footer-link" href={content.site.map} target="_blank" rel="noreferrer">{content.site.address} · Open map</a>
        </div>
        <div>
          <p className="eyebrow">FOLLOW</p>
          <h3>Connect with us</h3>
          {socialLinks.length > 0 ? socialLinks.map(({ id, label, url }) => {
            const external = url.startsWith("https://");
            return (
              <a
                key={id}
                className="footer-link"
                href={url}
                target={external ? "_blank" : undefined}
                rel={external ? "noreferrer" : undefined}
              >
                {label}
              </a>
            );
          }) : <p className="social-placeholder">Add Instagram, Facebook, and TikTok profile URLs in the CMS to display them here.</p>}
        </div>
        <div>
          <p className="eyebrow">GET IN TOUCH</p>
          <h3>Hours</h3>
          {content.site.hours}
          <h3>Contact</h3>
          <a href={`mailto:${content.site.email}`}>{content.site.email}</a>
          <br />
          <a href={`tel:${content.site.phone}`}>{content.site.phone}</a>
        </div>
        <div className="footer-pages">
          {navigation.map(({ path, label }) => (
            <Link key={path} className="block" to={path}>{label}</Link>
          ))}
          {isSitePagePublished(content.pageSettings, "/privacy") && (
            <Link className="block" to="/privacy">{content.pages.privacy.title}</Link>
          )}
        </div>
        <div className="footer-newsletter">
          <p className="eyebrow">STAY IN THE LOOP</p>
          <h3>Occasional atelier updates</h3>
          <Link className="footer-link" to="/contact-page?tab=newsletter">Subscribe to our newsletter</Link>
        </div>
        <p className="site-copyright">© {new Date().getFullYear()} {content.site.name}. All rights reserved.</p>
      </footer>
    </>
  );
}

function NotFound() {
  return (
    <main className="not-found">
      <p className="eyebrow">PAGE NOT FOUND</p>
      <h1>This page is not in the collection.</h1>
      <p>The address may have changed, or the page may no longer be available.</p>
      <Link className="btn" to="/">Return to the atelier</Link>
    </main>
  );
}

function App() {
  return (
    <Routes>
      <Route
        path="/admin/*"
        element={<Suspense fallback={<main className="cms-login">Loading CMS…</main>}><Admin /></Suspense>}
      />
      <Route
        path="/cms/*"
        element={<Suspense fallback={<main className="cms-login">Loading CMS…</main>}><Admin /></Suspense>}
      />
      <Route path="*" element={<PublicSite />} />
    </Routes>
  );
}

createRoot(document.getElementById("root")!).render(
  <ContentProvider>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </ContentProvider>,
);
