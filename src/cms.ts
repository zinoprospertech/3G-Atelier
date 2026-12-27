export const cmsPermissions = [
  { id: "site_info", label: "Business details" },
  { id: "pages_navigation", label: "Pages and navigation" },
  { id: "catalog", label: "Products and prices" },
  { id: "gallery", label: "Gallery and media" },
  { id: "forms", label: "Form copy" },
  { id: "seo", label: "SEO" },
  { id: "submissions", label: "View form submissions" },
  { id: "delete_submissions", label: "Delete form submissions" },
  { id: "review_moderation", label: "Publish customer reviews" },
  { id: "admins", label: "Admins and roles" },
] as const;

export type CmsPermission = (typeof cmsPermissions)[number]["id"];
export type CmsSection =
  | "site"
  | "socialLinks"
  | "navigation"
  | "pages"
  | "catalog"
  | "gallery"
  | "videos"
  | "forms"
  | "seo";
export type FormKey = "orders" | "feedback" | "registrations" | "newsletter";

export type FormCopy = {
  title: string;
  intro: string;
  button: string;
  labels: Record<string, string>;
};

export type SiteContent = {
  site: {
    name: string;
    logo: string;
    email: string;
    phone: string;
    wa: string;
    hours: string;
    address: string;
    map: string;
  };
  socialLinks: Array<{ id: string; label: string; url: string }>;
  navigation: Array<{ path: string; label: string }>;
  pages: {
    home: {
      title: string;
      welcome: string;
      tagline: string;
      collectionCta: string;
      signatureTitle: string;
      signatureBody: string;
      whoTitle: string;
      whoBody: string;
      offersTitle: string;
      offers: Array<{ title: string; body: string }>;
      reasonsTitle: string;
      reasons: Array<{ title: string; body: string }>;
      ctaTitle: string;
      ctaBody: string;
      ctaLabel: string;
    };
    about: {
      title: string;
      heading: string;
      image: string;
      paragraphs: string[];
      missionTitle: string;
      mission: string;
    };
    sewing: {
      title: string;
      heading: string;
      sections: Array<{
        title: string;
        items: Array<{ title: string; body: string }>;
      }>;
      tutorialUrl: string;
    };
    gallery: { title: string; heading: string; mediaHeading: string };
    contact: { title: string; heading: string };
    privacy: { title: string; body: string };
  };
  catalog: {
    products: Array<{
      id: string;
      name: string;
      desc: string;
      price: string;
      img: string;
    }>;
  };
  gallery: {
    items: Array<{ id: string; img: string; caption: string }>;
  };
  videos: Array<{ id: string; title: string; url: string }>;
  forms: Record<FormKey, FormCopy>;
  seo: Record<string, { title: string; description: string; image: string }>;
};

export type CmsSession = {
  email: string;
  isSuperAdmin: boolean;
  permissions: CmsPermission[];
};

export type CmsRole = {
  id: string;
  name: string;
  permissions: CmsPermission[];
};

export type CmsAdmin = {
  email: string;
  roleId: string;
  roleName: string;
  isSuperAdmin: boolean;
};

export const contentPermission: Record<CmsSection, CmsPermission> = {
  site: "site_info",
  socialLinks: "site_info",
  navigation: "pages_navigation",
  pages: "pages_navigation",
  catalog: "catalog",
  gallery: "gallery",
  videos: "gallery",
  forms: "forms",
  seo: "seo",
};
