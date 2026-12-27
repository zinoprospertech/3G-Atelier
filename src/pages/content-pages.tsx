import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useContent } from "../data/content-context";
import { serviceWaLink, waLink } from "../data/site";
import { isSitePagePublished } from "../cms";
import Form from "../components/Form";
import RichText from "../components/RichText";

function Page({ children }: { children: ReactNode }) {
  const { content } = useContent();
  const { pathname } = useLocation();
  const seoPath = pathname === "/galllery" ? "/gallery" : pathname;
  const seo = content.seo[seoPath] ?? content.seo["/"];
  const published = isSitePagePublished(content.pageSettings, pathname);

  useEffect(() => {
    document.title = seo.title;
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (description) description.content = seo.description;
    const image = document.querySelector<HTMLMetaElement>('meta[property="og:image"]');
    if (image) image.content = seo.image;
  }, [seo.title, seo.description, seo.image]);

  if (!published) {
    return (
      <main className="mx-auto max-w-6xl px-5 py-16" role="status">
        <h1>This page is not currently published.</h1>
        <Link className="btn mt-5 inline-block" to="/">Return to the atelier</Link>
      </main>
    );
  }
  return <main className="mx-auto max-w-6xl px-5 py-10">{children}</main>;
}

function Items({ list }: { list: Array<{ title: string; body: string }> }) {
  return (
    <div className="grid3">
      {list.map(({ title, body }) => (
        <div key={title}>
          <h3>{title}</h3>
          <RichText value={body} />
        </div>
      ))}
    </div>
  );
}

export function Home() {
  const { content } = useContent();
  const page = content.pages.home;
  const products = content.catalog.products.filter((product) => product.published);
  const [index, setIndex] = useState(0);
  const selected = products.length ? products[index % products.length] : undefined;

  return (
    <Page>
      <div className="grid items-center gap-8 md:grid-cols-2">
        <div>
          <h1>{page.welcome}</h1>
          <p className="my-5 text-xl text-brass">{page.tagline}</p>
          <Link className="btn" to="/gallery">{page.collectionCta}</Link>
        </div>
        {selected && (
          <div>
            <img
              src={selected.img}
              alt={selected.name}
              className="h-[32rem] w-full object-contain"
            />
            <div className="flex justify-center gap-6">
              <button
                aria-label="Previous photo"
                onClick={() => setIndex((index + products.length - 1) % products.length)}
              >
                <ChevronLeft />
              </button>
              <button
                aria-label="Next photo"
                onClick={() => setIndex((index + 1) % products.length)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
        )}
      </div>
      <h2>{page.signatureTitle}</h2>
      <RichText value={page.signatureBody} />
      <h2>{page.whoTitle}</h2>
      <RichText value={page.whoBody} />
      <h2>{page.offersTitle}</h2>
      <Items list={page.offers.filter((offer) => offer.published)} />
      <h2>{page.reasonsTitle}</h2>
      <Items list={page.reasons} />
      <h2>{page.ctaTitle}</h2>
      <RichText value={page.ctaBody} className="mb-4" />
      <Link className="btn" to="/contact-page">{page.ctaLabel}</Link>
    </Page>
  );
}

export function About() {
  const { content } = useContent();
  const page = content.pages.about;
  return (
    <Page>
      <h1>{page.heading}</h1>
      <img
        src={page.image}
        alt={content.site.name}
        className="my-6 max-h-[30rem] w-full object-cover"
      />
      <div className="max-w-2xl space-y-4">
        {page.paragraphs.map((paragraph, index) => <RichText key={index} value={paragraph} />)}
        <p><strong>{page.missionTitle}</strong></p>
        <RichText value={page.mission} />
      </div>
    </Page>
  );
}

export function Sewing() {
  const { content } = useContent();
  const page = content.pages.sewing;
  return (
    <Page>
      <h1>{page.heading}</h1>
      {page.sections.map((section) => (
        <section key={section.title}>
          <h2>{section.title}</h2>
          <Items list={section.items} />
        </section>
      ))}
      <h2>Tutorials</h2>
      <iframe
        className="aspect-video w-full max-w-3xl"
        src={page.tutorialUrl}
        title="Tailoring tutorial"
        loading="lazy"
        allowFullScreen
      />
    </Page>
  );
}

export function Services() {
  const { content } = useContent();
  const services = content.pages.home.offers.filter((service) => service.published);
  return (
    <Page>
      <h1>Services</h1>
      <p>Thoughtful design, expert tailoring, and personal styling for every occasion.</p>
      <div className="grid3 mt-6">
        {services.map((service) => (
          <article key={service.title}>
            <h2>{service.title}</h2>
            <RichText value={service.body} />
            <div className="mt-4 flex flex-wrap gap-3">
              <Link className="btn" to={`/contact-page?item=${encodeURIComponent(service.title)}`}>
                Request a fitting
              </Link>
              <a className="underline" href={serviceWaLink(service, content.site.wa)} target="_blank" rel="noreferrer">
                Ask on WhatsApp
              </a>
            </div>
          </article>
        ))}
      </div>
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
        const result = (await response.json()) as { reviews?: PublicReview[] };
        if (!Array.isArray(result.reviews)) throw new Error("Reviews response is invalid.");
        if (active) setReviews(result.reviews);
      })
      .catch((reason: unknown) => {
        console.error("Could not load published reviews.", reason);
        if (active) setError("Reviews are temporarily unavailable. Please try again later.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <Page>
      <h1>Client reviews</h1>
      <p>Read feedback shared by clients who chose to publish their experience.</p>
      {loading ? (
        <p role="status">Loading reviews…</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : reviews.length ? (
        <div className="grid3 mt-6">
          {reviews.map((review) => (
            <article key={review.id}>
              <p aria-label={`${review.rating} out of 5 stars`} className="text-brass">
                {"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}
              </p>
              <RichText value={review.review} />
              <p><strong>{review.name}</strong></p>
              <time dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString()}</time>
            </article>
          ))}
        </div>
      ) : (
        <p className="mt-6">There are no published reviews yet. Be the first to share your experience.</p>
      )}
      <section className="mt-10">
        <Form type="feedback" />
      </section>
    </Page>
  );
}

export function Gallery() {
  const { content } = useContent();
  const dialog = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState({ img: "", name: "" });
  const showImage = (img: string, name: string) => {
    setZoom({ img, name });
    dialog.current?.showModal();
  };

  return (
    <Page>
      <h1>{content.pages.gallery.heading}</h1>
      <div className="grid3 mt-6">
        {content.catalog.products.filter((product) => product.published).map((product) => (
          <article key={product.id}>
            <button className="block w-full" onClick={() => showImage(product.img, product.name)}>
              <img
                loading="lazy"
                src={product.img}
                alt={product.name}
                className="aspect-[3/4] w-full bg-stone-100 object-contain"
              />
            </button>
            <h3>{product.name}</h3>
            <RichText value={product.desc} />
            <p className="my-2 font-bold">{product.price}</p>
            <a
              className="btn"
              href={waLink(product, content.site.wa)}
              target="_blank"
              rel="noreferrer"
            >
              Order
            </a>{" "}
            <Link
              className="ml-3 underline"
              to={`/contact-page?item=${encodeURIComponent(product.name)}`}
            >
              Request a fitting
            </Link>
          </article>
        ))}
      </div>
      <h2>{content.pages.gallery.mediaHeading}</h2>
      <div className="grid3">
        {content.gallery.items.filter((item) => item.published).map((item) => (
          <figure key={item.id}>
            <button className="block w-full" onClick={() => showImage(item.img, item.caption)}>
              <img
                loading="lazy"
                src={item.img}
                alt={item.caption}
                className="aspect-[3/4] w-full bg-stone-100 object-contain"
              />
            </button>
            <figcaption>{item.caption}</figcaption>
          </figure>
        ))}
      </div>
      {content.videos.some((video) => video.published) && (
        <div className="grid3 mt-6">
          {content.videos.filter((video) => video.published).map((video) => (
            <figure key={video.id}>
              <iframe
                className="aspect-video w-full"
                src={video.url}
                title={video.title}
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
              <figcaption>{video.title}</figcaption>
            </figure>
          ))}
        </div>
      )}
      <dialog ref={dialog} className="m-auto p-3 backdrop:bg-black/80">
        <img src={zoom.img} alt={zoom.name} className="max-h-[80vh] max-w-[90vw]" />
        <form method="dialog"><button className="btn mt-2">Close</button></form>
      </dialog>
    </Page>
  );
}

export function Book() {
  const { content } = useContent();
  const [query] = useSearchParams();
  return (
    <Page>
      <h1>{content.pages.contact.heading}</h1>
      <Form type="orders" initial={{ item: query.get("item") ?? "" }} />
      <Form type="feedback" />
      <Form type="registrations" />
    </Page>
  );
}

export function Privacy() {
  const { content } = useContent();
  return (
    <Page>
      <h1>{content.pages.privacy.title}</h1>
      <RichText value={content.pages.privacy.body} />
    </Page>
  );
}
