import { lazy, Suspense, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Route,
  Routes,
} from "react-router-dom";
import { Menu } from "lucide-react";
import { canonicalSitePath, isSitePagePublished } from "./cms";
import { useContent, ContentProvider } from "./data/content-context";
import { About, Book, Gallery, Home, Privacy, Reviews, Services, Sewing } from "./pages";
import Form from "./components/Form";
import "./index.css";

const Admin = lazy(() => import("./pages/Admin"));

function PublicSite() {
  const { content } = useContent();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigation = content.navigation.filter((item) =>
    isSitePagePublished(content.pageSettings, canonicalSitePath(item.path)),
  );
  const socialLinks = content.socialLinks.filter((link) => link.published);
  const showFittingLink = isSitePagePublished(content.pageSettings, "/contact-page");

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <Link to="/" className="flex items-center gap-2 font-display text-2xl text-plum">
          <img src={content.site.logo} alt="" className="h-12" />
          {content.site.name}
        </Link>
        <button
          className="md:hidden"
          aria-label="Menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <Menu />
        </button>
        <nav
          className={`${menuOpen ? "flex" : "hidden"} w-full flex-col gap-4 md:flex md:w-auto md:flex-row md:items-center`}
        >
          {navigation.map(({ path, label }) => (
            <NavLink
              key={path}
              to={path}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) => (isActive ? "underline" : "")}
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
        <Route path="*" element={<Home />} />
      </Routes>
      <footer className="grid3 border-t p-6">
        <div>
          <h3>Location</h3>
          <a className="underline" href={content.site.map}>{content.site.address} (directions)</a>
        </div>
        {socialLinks.length > 0 && (
          <div>
            <h3>Connect with us</h3>
            {socialLinks.map(({ id, label, url }) => {
              const external = url.startsWith("https://");
              return (
                <a
                  key={id}
                  className="block underline"
                  href={url}
                  target={external ? "_blank" : undefined}
                  rel={external ? "noreferrer" : undefined}
                >
                  {label}
                </a>
              );
            })}
          </div>
        )}
        <div>
          <h3>Hours</h3>
          {content.site.hours}
          <h3>Contact</h3>
          <a href={`mailto:${content.site.email}`}>{content.site.email}</a>
          <br />
          <a href={`tel:${content.site.phone}`}>{content.site.phone}</a>
        </div>
        <div>
          {navigation.map(({ path, label }) => (
            <Link key={path} className="block" to={path}>{label}</Link>
          ))}
          {isSitePagePublished(content.pageSettings, "/privacy") && (
            <Link className="block" to="/privacy">{content.pages.privacy.title}</Link>
          )}
        </div>
        <Form type="newsletter" />
      </footer>
    </>
  );
}

function App() {
  return (
    <Routes>
      <Route
        path="/admin/*"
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
