import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const origin = "https://3g-atelier.pages.dev";
const routes = [
  {
    path: "/",
    title: "3G Fashion Atelier",
    description: "Bespoke tailoring and haute couture in Ogwashi-uku, Delta State.",
    image: "/images/p1.png",
    heading: "Elegance, thoughtfully made for you.",
    text: "Discover bespoke tailoring and haute couture designed to make every moment unforgettable. Explore the collection, learn about our services, or book a personal fitting.",
  },
  {
    path: "/about",
    title: "Behind the Seams | 3G Fashion Atelier",
    description: "Learn about the craft and mission of 3G Fashion Atelier.",
    image: "/images/about.jpg",
    heading: "About 3G Fashion Atelier",
    text: "We create bespoke, high-quality garments tailored to your style and personality, from concept to the final stitch.",
  },
  {
    path: "/services",
    title: "Services | 3G Fashion Atelier",
    description: "Explore tailoring, couture, ready-to-wear, and styling services.",
    image: "/images/p1.png",
    heading: "Personal, by design",
    text: "Explore bespoke tailoring, haute couture and evening wear, ready-to-wear luxury, and personal style consultation.",
  },
  {
    path: "/the-sewing-room",
    title: "The Sewing Room | 3G Fashion Atelier",
    description: "Fabric care and custom styling tips from 3G Fashion Atelier.",
    image: "/images/m1.jpg",
    heading: "3G Atelier Style Notes",
    text: "Practical notes on fabric care and custom styling, from caring for Ankara and lace to planning your fitting timeline.",
  },
  {
    path: "/gallery",
    title: "Gallery | 3G Fashion Atelier",
    description: "Explore designs and work from 3G Fashion Atelier.",
    image: "/images/p1.png",
    heading: "Explore the collection",
    text: "Browse the 3G Fashion Atelier catalog, view product details and prices, and ask about an order or fitting on WhatsApp.",
  },
  {
    path: "/reviews",
    title: "Client Reviews | 3G Fashion Atelier",
    description: "Read approved client reviews and share your experience.",
    image: "/images/p1.png",
    heading: "Client reviews",
    text: "Read client feedback shared with permission. Reviews are displayed publicly only after approval.",
  },
  {
    path: "/contact-page",
    title: "Book A Fitting | 3G Fashion Atelier",
    description: "Contact 3G Fashion Atelier to arrange a fitting.",
    image: "/images/p1.png",
    heading: "Talk to the atelier",
    text: "Request an order or fitting, send feedback, register as a service provider, or subscribe for atelier updates.",
  },
  {
    path: "/privacy",
    title: "Privacy | 3G Fashion Atelier",
    description: "How 3G Fashion Atelier handles form submissions.",
    image: "/images/p1.png",
    heading: "Privacy matters",
    text: "Details sent through forms are used to respond to requests. Reviews remain private unless a customer chooses public sharing and an administrator approves them.",
  },
];

const esc = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const rootHtml = await readFile(path.resolve("dist/index.html"), "utf8");
const products = [
  ["Green & Grey Leaf-Print Boubou/Kaftan", 25000, "p1.png"],
  ["White & Royal Blue Ankara Flare Dress", 28000, "p2.png"],
  ["Floral Palazzo Romper", 30000, "p3.png"],
  ["Orange Eyelet/Lace Midi Dress", 25000, "p4.png"],
  ["Leopard Print ¾-Sleeve Shift Dress", 18000, "p5.png"],
  ["White Long Kaftan/Gown with Decorative Front Buttons", 25000, "p6.png"],
  ["Orange & Brown Abstract-Print Boubou/Kaftan", 25000, "p7.png"],
  ["Women's Navy Blue 2-Piece Corporate Suit", 45000, "p8.png"],
];
const localBusiness = {
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  "@id": `${origin}/#atelier`,
  name: "3G Fashion Atelier",
  url: origin,
  telephone: "+2347033390918",
  email: "megibatere1@gmail.com",
  image: `${origin}/images/p1.png`,
  address: {
    "@type": "PostalAddress",
    streetAddress: "Plot 5, Ofuani Close, Nshiaagwu College Road",
    addressLocality: "Ogwashi-uku",
    addressRegion: "Delta State",
    addressCountry: "NG",
  },
};

for (const route of routes) {
  const canonical = new URL(route.path, origin).href;
  const image = new URL(route.image, origin).href;
  const metadata = [
    `<title>${esc(route.title)}</title>`,
    `<meta name="description" content="${esc(route.description)}">`,
    `<link rel="canonical" href="${canonical}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="3G Fashion Atelier">`,
    `<meta property="og:title" content="${esc(route.title)}">`,
    `<meta property="og:description" content="${esc(route.description)}">`,
    `<meta property="og:image" content="${image}">`,
    `<meta property="og:url" content="${canonical}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(route.title)}">`,
    `<meta name="twitter:description" content="${esc(route.description)}">`,
    `<meta name="twitter:image" content="${image}">`,
  ].join("");
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      localBusiness,
      ...(route.path === "/gallery" ? [{
        "@type": "ItemList",
        itemListElement: products.map(([name, price, photo], index) => ({
          "@type": "ListItem",
          position: index + 1,
          item: {
            "@type": "Product",
            name,
            image: `${origin}/images/${photo}`,
            offers: {
              "@type": "Offer",
              priceCurrency: "NGN",
              price,
              url: canonical,
            },
          },
        })),
      }] : []),
    ],
  };
  const staticContent = `<main class="seo-fallback"><h1>${esc(route.heading)}</h1><p>${esc(route.text)}</p><a href="${route.path === "/" ? "/gallery" : "/contact-page"}">${route.path === "/" ? "Explore the collection" : "Contact the atelier"}</a></main>`;
  const html = rootHtml
    .replace(/<title>.*?<\/title>/, "")
    .replace(/<meta name="description"[^>]*>/, "")
    .replace(/<meta property="og:title"[^>]*>/, "")
    .replace(/<meta property="og:image"[^>]*>/, "")
    .replace("</head>", `${metadata}<script type="application/ld+json">${JSON.stringify(structuredData)}</script></head>`)
    .replace('<div id="root"></div>', `<div id="root">${staticContent}</div>`);
  const directory = route.path === "/" ? "dist" : path.join("dist", route.path.slice(1));
  if (route.path !== "/") await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, "index.html"), html);
}

for (const appRoute of ["admin", "cms"]) {
  const directory = path.resolve(`dist/${appRoute}`);
  await mkdir(directory, { recursive: true });
  const cmsHtml = rootHtml
    .replace("<title>3G Fashion Atelier</title>", "<title>3G Atelier CMS</title>")
    .replace("</head>", '<meta name="robots" content="noindex,nofollow"></head>');
  await writeFile(path.join(directory, "index.html"), cmsHtml);
}
await mkdir(path.resolve("dist/galllery"), { recursive: true });
await writeFile(path.resolve("dist/galllery/index.html"), await readFile(path.resolve("dist/gallery/index.html"), "utf8"));

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${routes.map(({ path: route }) => `<url><loc>${new URL(route, origin).href}</loc></url>`).join("")}</urlset>`;
await writeFile(path.resolve("dist/sitemap.xml"), sitemap);
await writeFile(path.resolve("dist/robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
await writeFile(path.resolve("dist/404.html"), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found | 3G Fashion Atelier</title><style>body{margin:0;background:#faf8f6;color:#332d32;font:16px/1.6 Arial,sans-serif}main{display:grid;min-height:80vh;align-content:center;justify-items:start;gap:12px;padding:8vw}h1{margin:0;color:#3b1f3a;font-size:clamp(2rem,5vw,3.5rem)}a{background:#3b1f3a;padding:12px 18px;color:#fff;text-decoration:none}</style></head><body><main><p>PAGE NOT FOUND</p><h1>This page is not in the collection.</h1><p>The address may have changed, or the page may no longer be available.</p><a href="/">Return to the atelier</a></main></body></html>`);
console.log(`Generated SEO metadata and prerendered content for ${routes.length} routes.`);
