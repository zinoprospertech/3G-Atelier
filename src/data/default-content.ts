import { cmsPermissions, sitePageDefaults, type FormKey, type SiteContent } from "../cms";
import { forms } from "../schema";
import { media, products, site } from "./site";

const formCopy = (key: FormKey) => ({
  title: forms[key].title,
  intro: forms[key].intro ?? "",
  button: forms[key].button,
  labels: Object.fromEntries(forms[key].fields.map(([name, label]) => [name, label])),
});

export const defaultContent: SiteContent = {
  site: {
    name: "3G Fashion Atelier",
    logo: "/images/atelier-wordmark.svg",
    ...site,
  },
  socialLinks: [],
  pageSettings: sitePageDefaults.map((page) => ({ ...page })),
  navigation: [
    { path: "/", label: "Atelier" },
    { path: "/about", label: "Behind the Seams" },
    { path: "/services", label: "Services" },
    { path: "/the-sewing-room", label: "The Sewing Room" },
    { path: "/galllery", label: "Gallery" },
    { path: "/reviews", label: "Reviews" },
  ],
  pages: {
    home: {
      title: "Atelier",
      welcome: "Welcome to 3G Fashion Atelier.",
      tagline: "Elegance Crafted to Perfection",
      collectionCta: "Explore Our Collection",
      signatureTitle: "Unveil Your Signature Style.",
      signatureBody:
        "Discover bespoke tailoring and haute couture designed to make every moment unforgettable. Where luxury craftsmanship meets your unique vision.",
      whoTitle: "Who We Are",
      whoBody:
        "At 3G Fashion Atelier, fashion is an art form. We blend timeless techniques with modern aesthetics to craft garments that empower and inspire. Every stitch, fold, and fabric choice is curated to reflect your individuality and sophistication.",
      offersTitle: "What We Offer",
      offers: [
        {
          title: "Bespoke Tailoring",
          body: "Custom-made garments designed strictly to your measurements and personal aesthetic.",
          published: true,
        },
        {
          title: "Haute Couture & Evening Wear",
          body: "Show-stopping gowns and statement pieces crafted for your most memorable occasions.",
          published: true,
        },
        {
          title: "Ready-to-Wear Luxury",
          body: "Effortlessly chic collections designed for everyday elegance.",
          published: true,
        },
        {
          title: "Style Consultation",
          body: "Personalized guidance from expert stylists to curate your dream wardrobe.",
          published: true,
        },
      ],
      reasonsTitle: "Why Choose 3G Fashion Atelier?",
      reasons: [
        { title: "Master Craftsmanship", body: "Meticulous attention to detail and flawless finishings." },
        { title: "Premium Fabrics", body: "Sourced from the finest mills to ensure ultimate comfort and longevity." },
        { title: "Tailored Fit", body: "Garments engineered to celebrate your natural silhouette." },
        { title: "Personal Attention", body: "Each garment is shaped around your preferences, measurements, and occasion." },
      ],
      trustItems: [
        "Made to your measurements",
        "Thoughtful fabric selection",
        "Careful finishing",
      ],
      ctaTitle: "Ready to transform your wardrobe?",
      ctaBody: "Let's bring your dream outfit to life.",
      ctaLabel: "Book A Fitting",
    },
    about: {
      title: "Behind the Seams",
      heading: "ABOUT 3G FASHION ATELIER.",
      image: "/images/about.jpg",
      paragraphs: [
        "At 3G Fashion Atelier, we believe that clothing is more than just fabric—it is an expression of individuality, confidence, and timeless elegance. Rooted in exceptional craftsmanship and modern design, our atelier specializes in creating bespoke, high-quality garments tailored to fit your unique style and personality.",
        "From concept to the final stitch, every piece is carefully crafted with meticulous attention to detail, premium fabrics, and a commitment to perfection. Whether you are looking for custom evening wear, tailored everyday luxury, or a statement piece for a special occasion, 3G Fashion Atelier brings your fashion vision to life.",
      ],
      missionTitle: "Our Mission:",
      mission:
        "To empower our clients through personalized design, superior tailoring, and effortless style that leaves a lasting impression.",
    },
    sewing: {
      title: "The Sewing Room",
      heading: "3G Atelier Style Notes.",
      sections: [
        {
          title: "Fabric care & maintenance tips",
          items: [
            {
              title: "Ankara & Vibrant Prints",
              body: "Always wash in cool or lukewarm water with a gentle, mild detergent. Avoid harsh bleaching agents or aggressive scrubbing to preserve color contrast and prevent fading over time.",
            },
            {
              title: "Lace & Embellished Outfits",
              body: "For delicate Aso-Ebi gowns or beaded lace garments, avoid machine washing. Hand wash gently or take them for professional dry cleaning to keep intricate beadwork, stones, and embroidery intact.",
            },
            {
              title: "Senators & Kaftans",
              body: "Store structured male native wear on wide wooden hangers rather than thin wire ones. This preserves the clean shoulder lines, prevents creasing, and maintains the crisp silhouette.",
            },
            {
              title: "Silk & Satin Fabrics",
              body: "Iron silk garments on low heat using a protective press cloth or iron them inside out to avoid scorching or leaving shiny press marks.",
            },
          ],
        },
        {
          title: "Custom styling & fitting tips",
          items: [
            {
              title: "Selecting the Right Silhouette",
              body: "Custom tailoring allows garments to be cut specifically to your proportions. A cinched waist or tailored corset line works wonders for accentuating curves in female gowns, while sharp, clean-cut shoulder seams give male Senators and kaftans a commanding structure.",
            },
            {
              title: "Event Planning Timeline",
              body: "Bespoke outfits require precise measurement, hand-cutting, and detailed finishing touches. Schedule your fitting session at least 2 to 3 weeks prior to major events to ensure a completely stress-free experience.",
            },
            {
              title: "Accessorizing Bespoke Wear",
              body: "When wearing rich fabrics like heavily textured lace or detailed Ankara, keep jewelry sleek and minimal so the garment remains the focal point. For clean, monochromatic Senator suits, a subtle wrist watch or pocket square adds a refined polish.",
            },
          ],
        },
      ],
      tutorialUrl: "https://www.youtube.com/embed/rhZ9of6AHU8",
    },
    gallery: {
      title: "Gallery",
      heading: "Catalog",
      mediaHeading: "Media",
    },
    contact: { title: "Book A Fitting", heading: "Book A Fitting" },
    privacy: {
      title: "Privacy",
      body: "Details you send through our forms are stored to respond to your request. Reviews stay private unless you choose to share them publicly and an administrator approves them. Cloudflare Turnstile checks for spam. Contact us to have your details removed.",
    },
  },
  catalog: {
    products: products.map((product, index) => ({
      id: `product-${index + 1}`,
      ...product,
      published: true,
    })),
  },
  gallery: {
    items: media.map(([id, caption]) => ({
      id,
      img: `/images/${id}.jpg`,
      caption,
      published: true,
    })),
  },
  videos: [],
  forms: {
    orders: formCopy("orders"),
    feedback: formCopy("feedback"),
    registrations: formCopy("registrations"),
    newsletter: formCopy("newsletter"),
  },
  seo: {
    "/": {
      title: "3G Fashion Atelier",
      description: "Bespoke tailoring and haute couture in Ogwashi-uku, Delta State.",
      image: "/images/p1.png",
    },
    "/about": {
      title: "Behind the Seams | 3G Fashion Atelier",
      description: "Learn about the craft and mission of 3G Fashion Atelier.",
      image: "/images/about.jpg",
    },
    "/services": {
      title: "Services | 3G Fashion Atelier",
      description: "Explore tailoring, couture, ready-to-wear, and styling services.",
      image: "/images/p1.png",
    },
    "/the-sewing-room": {
      title: "The Sewing Room | 3G Fashion Atelier",
      description: "Fabric care and custom styling tips from 3G Fashion Atelier.",
      image: "/images/m1.jpg",
    },
    "/gallery": {
      title: "Gallery | 3G Fashion Atelier",
      description: "Explore designs and work from 3G Fashion Atelier.",
      image: "/images/p1.png",
    },
    "/contact-page": {
      title: "Book A Fitting | 3G Fashion Atelier",
      description: "Contact 3G Fashion Atelier to arrange a fitting.",
      image: "/images/p1.png",
    },
    "/reviews": {
      title: "Client Reviews | 3G Fashion Atelier",
      description: "Read approved client reviews and share your experience.",
      image: "/images/p1.png",
    },
    "/privacy": {
      title: "Privacy | 3G Fashion Atelier",
      description: "How 3G Fashion Atelier handles form submissions.",
      image: "/images/p1.png",
    },
  },
};

export { cmsPermissions };
