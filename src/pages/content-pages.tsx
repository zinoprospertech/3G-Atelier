import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Clock3, MapPin, Pause, Phone, Play } from "lucide-react";
import { canonicalSitePath, isSitePagePublished, type FormKey } from "../cms";
import { useContent } from "../data/content-context";
import { serviceWaLink, waLink } from "../data/site";
import Form from "../components/Form";
import OptimizedImage from "../components/OptimizedImage";
import RichText from "../components/RichText";

const SITE_ORIGIN = "https://3g-atelier.pages.dev";

type JsonLd = Record<string, unknown>;

function ensureMeta(attribute: "name" | "property", key: string, value: string) {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.content = value;
}

function Page({ children, eyebrow, title }: { children: ReactNode; eyebrow?: string; title?: string }) {
  const { content } = useContent();
  const { pathname } = useLocation();
  const route = canonicalSitePath(pathname);
  const seo = content.seo[route] ?? content.seo["/"];
  const published = isSitePagePublished(content.pageSettings, pathname);
  const image = new URL(seo.image, SITE_ORIGIN).href;
  const canonical = new URL(route, SITE_ORIGIN).href;

  useEffect(() => {
    document.title = seo.title;
    ensureMeta("name", "description", seo.description);
    ensureMeta("property", "og:type", "website");
    ensureMeta("property", "og:site_name", content.site.name);
    ensureMeta("property", "og:title", seo.title);
    ensureMeta("property", "og:description", seo.description);
    ensureMeta("property", "og:image", image);
    ensureMeta("property", "og:url", canonical);
    ensureMeta("name", "twitter:card", "summary_large_image");
    ensureMeta("name", "twitter:title", seo.title);
    ensureMeta("name", "twitter:description", seo.description);
    ensureMeta("name", "twitter:image", image);

    let canonicalLink = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement("link");
      canonicalLink.rel = "canonical";
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.href = canonical;

    const business: JsonLd = {
      "@context": "https://schema.org",
      "@type": "LocalBusiness",
      "@id": `${SITE_ORIGIN}/#atelier`,
      name: content.site.name,
      url: SITE_ORIGIN,
      image,
      telephone: content.site.phone,
      email: content.site.email,
      address: {
        "@type": "PostalAddress",
        streetAddress: content.site.address,
        addressCountry: "NG",
      },
      openingHours: content.site.hours,
    };
    const products = route === "/gallery"
      ? content.catalog.products.filter((product) => product.published).map((product) => ({
          "@type": "Product",
          name: product.name,
          description: product.desc,
          image: new URL(product.img, SITE_ORIGIN).href,
          offers: {
            "@type": "Offer",
            priceCurrency: "NGN",
            price: product.price.replace(/[^\d.]/g, ""),
            url: canonical,
          },
        }))
      : [];
    const structuredData: JsonLd = {
      "@context": "https://schema.org",
      "@graph": [
        business,
        ...(products.length ? [{
          "@type": "ItemList",
          itemListElement: products.map((item, index) => ({ "@type": "ListItem", position: index + 1, item })),
        }] : []),
      ],
    };
    const script = document.createElement("script");
    script.id = "route-json-ld";
    script.type = "application/ld+json";
    script.textContent = JSON.stringify(structuredData);
    const previousScript = document.getElementById("route-json-ld");
    if (previousScript?.parentNode) previousScript.parentNode.removeChild(previousScript);
    document.head.appendChild(script);
    return () => {
      if (script.parentNode) script.parentNode.removeChild(script);
    };
  }, [canonical, content.site, image, route, seo.description, seo.title, content.catalog.products]);

  if (!published) {
    return (
      <main className="not-found" role="status">
        <p className="eyebrow">NOT CURRENTLY PUBLISHED</p>
        <h1>This page is not currently published.</h1>
        <Link className="btn mt-5 inline-block" to="/">Return to the atelier</Link>
      </main>
    );
  }

  return (
    <main className="page-shell">
      {title && (
        <header className="page-banner">
          <div className="page-banner-inner">
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h1>{title}</h1>
            <p>{seo.description}</p>
          </div>
        </header>
      )}
      <div className="page-content">{children}</div>
    </main>
  );
}

function Section({
  children,
  eyebrow,
  title,
  tone = "cream",
}: {
  children: ReactNode;
  eyebrow?: string;
  title?: string;
  tone?: "cream" | "stone" | "plain";
}) {
  return (
    <section className={`content-section section-${tone}`}>
      {(eyebrow || title) && (
        <header className="section-heading">
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          {title && <h2>{title}</h2>}
        </header>
      )}
      {children}
    </section>
  );
}

function Items({ list }: { list: Array<{ title: string; body: string }> }) {
  return (
    <div className="value-grid">
      {list.map(({ title, body }, index) => (
        <article className="value-card" key={`${title}-${index}`}>
          <span className="value-number">{String(index + 1).padStart(2, "0")}</span>
          <h3>{title}</h3>
          <RichText value={body} />
        </article>
      ))}
    </div>
  );
}

function ProcessBand() {
  const stages = ["Consultation", "Measurement", "Fitting", "Delivery"];
  return (
    <ol className="process-band">
      {stages.map((stage, index) => (
        <li key={stage}><span>{String(index + 1).padStart(2, "0")}</span><strong>{stage}</strong></li>
      ))}
    </ol>
  );
}

function TrustStrip({ items }: { items: string[] }) {
  return (
    <div className="trust-strip" aria-label="Our standards">
      {items.filter(Boolean).map((item, index) => (
        <span key={`${item}-${index}`}><Check size={17} aria-hidden="true" />{item}</span>
      ))}
    </div>
  );
}

export function Home() {
  const { content } = useContent();
  const page = content.pages.home;
  const products = content.catalog.products.filter((product) => product.published);
  const [index, setIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const selected = products.length ? products[index % products.length] : undefined;

  useEffect(() => {
    if (products.length < 2 || isPaused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % products.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isPaused, products.length]);

  return (
    <Page>
      <section className="home-hero">
        <div className="home-hero-copy">
          <p className="eyebrow">{page.tagline.replace(/^\s*\.{2,}|\.{2,}\s*$/g, "").trim()}</p>
          <h1>Elegance, thoughtfully made for you.</h1>
          <RichText value={page.signatureBody} />
          <div className="hero-actions">
            <Link className="btn" to="/gallery">{page.collectionCta}</Link>
            <Link className="text-action" to="/contact-page">Book a fitting <ArrowRight size={17} /></Link>
          </div>
        </div>
        {selected && (
          <div className="hero-product" role="region" aria-label="Featured atelier designs" aria-roledescription="carousel">
            <OptimizedImage
              key={selected.id}
              src={selected.img}
              alt={`${selected.name} from the atelier collection`}
              className="hero-product-image"
              sizes="(max-width: 760px) 100vw, 48vw"
              fetchPriority="high"
            />
            <div className="hero-product-caption" role="group" aria-roledescription="slide" aria-label={`Slide ${index % products.length + 1} of ${products.length}`}>
              <span>{selected.name}</span>
              <div>
                <span className="hero-slide-count" aria-hidden="true">{index % products.length + 1} / {products.length}</span>
                <button type="button" aria-label="Previous featured design" onClick={() => setIndex((index + products.length - 1) % products.length)}><ChevronLeft /></button>
                <button type="button" aria-label="Next featured design" onClick={() => setIndex((index + 1) % products.length)}><ChevronRight /></button>
                {products.length > 1 && (
                  <button type="button" aria-label={isPaused ? "Resume slideshow" : "Pause slideshow"} aria-pressed={isPaused} onClick={() => setIsPaused((paused) => !paused)}>
                    {isPaused ? <Play /> : <Pause />}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>
      <ProcessBand />
      <Section eyebrow="THE ATELIER" title={page.signatureTitle} tone="cream">
        <div className="section-narrow"><RichText value={page.signatureBody} /></div>
      </Section>
      <Section eyebrow="OUR STORY" title={page.whoTitle} tone="stone">
        <div className="section-narrow"><RichText value={page.whoBody} /></div>
      </Section>
      <Section eyebrow="MADE FOR YOUR MOMENTS" title={page.offersTitle} tone="cream">
        <Items list={page.offers.filter((offer) => offer.published)} />
      </Section>
      <Section eyebrow="THE 3G DIFFERENCE" title={page.reasonsTitle} tone="stone">
        <Items list={page.reasons} />
      </Section>
      <TrustStrip items={page.trustItems} />
      <section className="cta-band">
        <p className="eyebrow">YOUR NEXT LOOK STARTS HERE</p>
        <h2>{page.ctaTitle}</h2>
        <RichText value={page.ctaBody} />
        <Link className="btn btn-light" to="/contact-page">{page.ctaLabel}</Link>
      </section>
    </Page>
  );
}

export function About() {
  const { content } = useContent();
  const page = content.pages.about;
  return (
    <Page eyebrow="BEHIND THE SEAMS" title={page.heading}>
      <Section eyebrow="OUR STORY" title="Made with care, from first sketch to final stitch." tone="cream">
        <div className="about-layout">
          <OptimizedImage src={page.image} alt={`${content.site.name} atelier`} className="about-photo" sizes="(max-width: 760px) 100vw, 45vw" loading="lazy" />
          <div className="about-copy">
            {page.paragraphs.map((paragraph, index) => <RichText key={index} value={paragraph} />)}
            <h3>{page.missionTitle}</h3>
            <RichText value={page.mission} />
          </div>
        </div>
      </Section>
      <Section eyebrow="OUR PROMISE" title="Individuality in every detail." tone="stone">
        <div className="section-narrow"><RichText value={content.pages.home.whoBody} /></div>
      </Section>
    </Page>
  );
}

export function Sewing() {
  const { content } = useContent();
  const page = content.pages.sewing;
  return (
    <Page eyebrow="CARE & CRAFT" title={page.heading}>
      {page.sections.map((section, index) => (
        <Section key={section.title} eyebrow={`ATELIER NOTES · ${String(index + 1).padStart(2, "0")}`} title={section.title} tone={index % 2 ? "stone" : "cream"}>
          <Items list={section.items} />
        </Section>
      ))}
      <Section eyebrow="WATCH AND LEARN" title="Tutorials" tone="plain">
        <iframe className="tutorial-frame" src={page.tutorialUrl} title="Tailoring tutorial" loading="lazy" allowFullScreen />
      </Section>
    </Page>
  );
}

export function Services() {
  const { content } = useContent();
  const services = content.pages.home.offers.filter((service) => service.published);
  const products = content.catalog.products.filter((product) => product.published);
  return (
    <Page eyebrow="PERSONAL, BY DESIGN" title="Services">
      <Section eyebrow="WHAT WE OFFER" title="Crafted around your style." tone="cream">
        <div className="service-grid">
          {services.map((service, index) => {
            const photo = products[index % Math.max(products.length, 1)];
            return (
              <article key={service.title} className="service-card">
                {photo && <OptimizedImage src={photo.img} alt={`${service.title} example`} className="service-card-image" sizes="(max-width: 760px) 100vw, 33vw" loading="lazy" />}
                <div className="service-card-copy">
                  <p className="eyebrow">SERVICE {String(index + 1).padStart(2, "0")}</p>
                  <h2>{service.title}</h2>
                  <RichText value={service.body} />
                  <p className="service-price">Pricing is confirmed after design, fabric, and fitting details are discussed.</p>
                  <a className="text-action" href={serviceWaLink(service, content.site.wa)} target="_blank" rel="noreferrer">Ask about this service <ArrowRight size={17} /></a>
                  <Link className="text-action" to={`/contact-page?item=${encodeURIComponent(service.title)}`}>Request a fitting <ArrowRight size={17} /></Link>
                </div>
              </article>
            );
          })}
        </div>
      </Section>
      <Section eyebrow="HOW IT COMES TOGETHER" title="A considered process." tone="stone">
        <ProcessBand />
      </Section>
    </Page>
  );
}

type PublicReview = {
  id: number;
  name: string;
  review: string;
  rating: number;
  createdAt: string;
};

export function Reviews() {
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/reviews", { headers: { accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Reviews request failed with HTTP ${response.status}`);
        const result = await response.json() as { reviews?: PublicReview[] };
        if (!Array.isArray(result.reviews)) throw new Error("Reviews response is invalid.");
        if (active) setReviews(result.reviews);
      })
      .catch((reason: unknown) => {
        console.error("Could not load published reviews.", reason);
        if (active) setError("Reviews are temporarily unavailable. Please try again later.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <Page eyebrow="KIND WORDS" title="Client reviews">
      <Section eyebrow="SHARED WITH PERMISSION" title="Experiences from our clients." tone="cream">
        <p className="review-approval-note">Reviews are public only after approval.</p>
        {loading ? <p role="status">Loading reviews…</p> : error ? <p role="alert">{error}</p> : reviews.length ? (
          <div className="review-grid">
            {reviews.map((review) => (
              <article key={review.id} className="review-card">
                <p aria-label={`${review.rating} out of 5 stars`} className="review-stars">{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</p>
                <RichText value={review.review} />
                <p><strong>{review.name}</strong></p>
                <time dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString()}</time>
              </article>
            ))}
          </div>
        ) : <p className="section-narrow">There are no published reviews yet. You can share your experience through the feedback form.</p>}
        <Link className="btn mt-6 inline-block" to="/contact-page?tab=feedback">Share feedback</Link>
      </Section>
    </Page>
  );
}

type LightboxItem = { img: string; title: string; price?: string };

export function Gallery() {
  const { content } = useContent();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const products = content.catalog.products.filter((product) => product.published);
  const galleryItems = content.gallery.items.filter((item) => item.published);
  const lightboxItems = useMemo<LightboxItem[]>(() => [
    ...products.map((product) => ({ img: product.img, title: product.name, price: product.price })),
    ...galleryItems.map((item) => ({ img: item.img, title: item.caption })),
  ], [products, galleryItems]);

  function showImage(index: number, element: HTMLElement) {
    opener.current = element;
    setActiveIndex(index);
    dialog.current?.showModal();
  }

  function moveLightbox(direction: number) {
    if (!lightboxItems.length) return;
    setActiveIndex((index) => ((index ?? 0) + direction + lightboxItems.length) % lightboxItems.length);
  }

  const current = activeIndex === null ? undefined : lightboxItems[activeIndex];
  const price = current?.price ? ` · ${current.price}` : "";
  const closeDialog = () => {
    setActiveIndex(null);
    opener.current?.focus();
  };

  return (
    <Page eyebrow="DESIGNS & DETAILS" title={content.pages.gallery.heading}>
      <Section eyebrow="READY TO WEAR" title="Explore the collection." tone="cream">
        <div className="catalog-grid">
          {products.map((product, index) => (
            <article key={product.id} className="catalog-card">
              <button className="catalog-photo-button" onClick={(event) => showImage(index, event.currentTarget)} aria-label={`View ${product.name} larger`}>
                <OptimizedImage src={product.img} alt={product.name} className="catalog-photo" loading="lazy" sizes="(max-width: 600px) 100vw, (max-width: 1000px) 50vw, 25vw" />
                <span className="photo-open-label">View design</span>
              </button>
              <div className="catalog-copy">
                <h3>{product.name}</h3>
                <RichText value={product.desc} />
                <p className="catalog-price">{product.price}</p>
                <div className="catalog-actions">
                  <a className="btn" href={waLink(product, content.site.wa)} target="_blank" rel="noreferrer">Order on WhatsApp</a>
                  <Link className="text-action" to={`/contact-page?item=${encodeURIComponent(product.name)}`}>Request a fitting</Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </Section>
      {galleryItems.length > 0 && (
        <Section eyebrow="IN THE ATELIER" title={content.pages.gallery.mediaHeading} tone="stone">
          <div className="catalog-grid">
            {galleryItems.map((item, index) => {
              const lightboxIndex = products.length + index;
              return (
                <figure key={item.id} className="catalog-card">
                  <button className="catalog-photo-button" onClick={(event) => showImage(lightboxIndex, event.currentTarget)} aria-label={`View ${item.caption} larger`}>
                    <OptimizedImage src={item.img} alt={item.caption} className="catalog-photo" loading="lazy" sizes="(max-width: 600px) 100vw, 33vw" />
                  </button>
                  <figcaption className="catalog-copy">{item.caption}</figcaption>
                </figure>
              );
            })}
          </div>
        </Section>
      )}
      {content.videos.some((video) => video.published) && (
        <Section eyebrow="MOVING DETAILS" title="Watch the atelier." tone="plain">
          <div className="video-grid">
            {content.videos.filter((video) => video.published).map((video) => (
              <figure key={video.id}>
                <iframe className="aspect-video w-full" src={video.url} title={video.title} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen />
                <figcaption>{video.title}</figcaption>
              </figure>
            ))}
          </div>
        </Section>
      )}
      <dialog
        ref={dialog}
        className="catalog-lightbox"
        aria-label="Design image viewer"
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") { event.preventDefault(); moveLightbox(-1); }
          if (event.key === "ArrowRight") { event.preventDefault(); moveLightbox(1); }
        }}
        onClose={closeDialog}
      >
        {current && (
          <>
            <button className="lightbox-close" onClick={() => dialog.current?.close()} aria-label="Close image viewer">×</button>
            <button className="lightbox-arrow lightbox-prev" onClick={() => moveLightbox(-1)} aria-label="Previous image"><ArrowLeft /></button>
            <OptimizedImage src={current.img} alt={current.title} className="lightbox-image" sizes="90vw" />
            <button className="lightbox-arrow lightbox-next" onClick={() => moveLightbox(1)} aria-label="Next image"><ArrowRight /></button>
            <p className="lightbox-caption">{current.title}{price}</p>
          </>
        )}
      </dialog>
    </Page>
  );
}

const contactTabs: Array<{ key: FormKey; label: string }> = [
  { key: "orders", label: "Order & fitting" },
  { key: "feedback", label: "Feedback" },
  { key: "registrations", label: "Vendor registration" },
  { key: "newsletter", label: "Newsletter" },
];

export function Book() {
  const { content } = useContent();
  const [query, setQuery] = useSearchParams();
  const requestedTab = query.get("tab");
  const initialTab = contactTabs.some((tab) => tab.key === requestedTab) ? requestedTab as FormKey : "orders";
  const [activeTab, setActiveTab] = useState<FormKey>(initialTab);
  const [searchParams] = useSearchParams();
  const initialItem = searchParams.get("item") ?? "";

  function selectTab(key: FormKey) {
    setActiveTab(key);
    const next = new URLSearchParams(query);
    next.set("tab", key);
    setQuery(next, { replace: true });
  }

  return (
    <Page eyebrow="WE'D LOVE TO HEAR FROM YOU" title={content.pages.contact.heading}>
      <div className="contact-layout">
        <section className="contact-form-card" aria-label="Contact forms">
          <div className="contact-tabs" role="tablist" aria-label="Choose a contact form">
            {contactTabs.map(({ key, label }) => (
              <button
                key={key}
                id={`contact-tab-${key}`}
                role="tab"
                aria-selected={activeTab === key}
                aria-controls="contact-tab-panel"
                tabIndex={activeTab === key ? 0 : -1}
                className={activeTab === key ? "contact-tab is-active" : "contact-tab"}
                onClick={() => selectTab(key)}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
                  event.preventDefault();
                  const direction = event.key === "ArrowRight" ? 1 : -1;
                  const currentIndex = contactTabs.findIndex((tab) => tab.key === activeTab);
                  const nextTab = contactTabs[(currentIndex + direction + contactTabs.length) % contactTabs.length];
                  selectTab(nextTab.key);
                  document.getElementById(`contact-tab-${nextTab.key}`)?.focus();
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div id="contact-tab-panel" role="tabpanel" aria-labelledby={`contact-tab-${activeTab}`} className="contact-tab-panel">
            <Form key={`${activeTab}-${initialItem}`} type={activeTab} initial={activeTab === "orders" ? { item: initialItem } : {}} />
          </div>
        </section>
        <aside className="talk-panel">
          <p className="eyebrow">PERSONAL SERVICE, ONE MESSAGE AWAY</p>
          <h2>Talk to us</h2>
          <a className="btn talk-whatsapp" href={`https://wa.me/${content.site.wa}`} target="_blank" rel="noreferrer">Chat on WhatsApp</a>
          <div className="talk-detail"><Phone size={18} /><a href={`tel:${content.site.phone}`}>{content.site.phone}</a></div>
          <div className="talk-detail"><Clock3 size={18} /><span>{content.site.hours}</span></div>
          <div className="talk-detail"><MapPin size={18} /><span>{content.site.address}</span></div>
          <a className="text-action" href={content.site.map} target="_blank" rel="noreferrer">Open map <ArrowRight size={17} /></a>
          <div className="talk-detail"><span aria-hidden="true">@</span><a href={`mailto:${content.site.email}`}>{content.site.email}</a></div>
        </aside>
      </div>
    </Page>
  );
}

export function Privacy() {
  const { content } = useContent();
  return (
    <Page eyebrow="YOUR INFORMATION" title={content.pages.privacy.title}>
      <Section eyebrow="OUR APPROACH" title="Privacy matters." tone="cream">
        <div className="section-narrow">
          <RichText value={content.pages.privacy.body} />
          <p>Page-view analytics are stored as daily totals by page; this site does not store visitor identifiers for analytics.</p>
        </div>
      </Section>
    </Page>
  );
}
