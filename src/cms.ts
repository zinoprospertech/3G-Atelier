export const cmsPermissions = [
  { id: "site_info", group: "Website content", label: "Business details", description: "Edit public contact information and social links." },
  { id: "pages_navigation", group: "Website content", label: "Pages and publishing", description: "Edit page copy and navigation; submit changes for approval." },
  { id: "content_approval", group: "Website content", label: "Approve and publish content", description: "Review another team member's content and publish approved changes." },
  { id: "catalog", group: "Products and media", label: "Products and prices", description: "Manage product details, prices, and publication." },
  { id: "gallery", group: "Products and media", label: "Gallery and media", description: "Manage images, videos, and publication." },
  { id: "site_analytics", group: "Website insights", label: "Site analytics", description: "View anonymous page-view totals and popular pages." },
  { id: "forms", group: "Customer care", label: "Form copy", description: "Edit public form labels and introductions." },
  { id: "submissions", group: "Customer care", label: "View form submissions", description: "Read customer orders, inquiries, and feedback." },
  { id: "delete_submissions", group: "Customer care", label: "Delete form submissions", description: "Permanently remove customer submissions." },
  { id: "review_moderation", group: "Customer care", label: "Publish customer reviews", description: "Approve or reject reviews submitted for publication." },
  { id: "seo", group: "Website insights", label: "SEO", description: "Edit search titles, descriptions, and preview images." },
  { id: "team_workspace", group: "Team collaboration", label: "Team tasks and discussion", description: "Create tasks, assign owners, and discuss shared work." },
  { id: "team_meetings", group: "Team collaboration", label: "Team meeting notes", description: "Create shared meeting notes and convert action points into tasks." },
  { id: "admins", group: "Administration", label: "Admins and roles", description: "Manage team accounts and roles within your own access." },
] as const;

export type CmsPermission = (typeof cmsPermissions)[number]["id"];
export const sitePageDefaults = [
  { path: "/", label: "Atelier", published: true, showInNavigation: true },
  { path: "/about", label: "Behind the Seams", published: true, showInNavigation: true },
  { path: "/services", label: "Services", published: true, showInNavigation: true },
  { path: "/the-sewing-room", label: "The Sewing Room", published: true, showInNavigation: true },
  { path: "/gallery", label: "Gallery", published: true, showInNavigation: true },
  { path: "/reviews", label: "Reviews", published: true, showInNavigation: true },
  { path: "/contact-page", label: "Book A Fitting", published: true, showInNavigation: false },
  { path: "/privacy", label: "Privacy", published: true, showInNavigation: false },
] as const;

export type SitePageSetting = {
  path: (typeof sitePageDefaults)[number]["path"];
  label: string;
  published: boolean;
  showInNavigation: boolean;
};

export function canonicalSitePath(path: string) {
  return path === "/galllery" ? "/gallery" : path;
}

export function isSitePagePublished(settings: SitePageSetting[], path: string) {
  return settings.find((page) => page.path === canonicalSitePath(path))?.published ?? true;
}

export function navigationFromPageSettings(settings: SitePageSetting[]) {
  return settings
    .filter((page) => page.published && page.showInNavigation)
    .map(({ path, label }) => ({ path, label }));
}

export type CmsSection =
  | "site"
  | "socialLinks"
  | "navigation"
  | "pageSettings"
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
  socialLinks: Array<{ id: string; label: string; url: string; published: boolean }>;
  navigation: Array<{ path: string; label: string }>;
  pageSettings: SitePageSetting[];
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
      offers: Array<{ title: string; body: string; published: boolean }>;
      reasonsTitle: string;
      reasons: Array<{ title: string; body: string }>;
      trustItems: string[];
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
      published: boolean;
    }>;
  };
  gallery: {
    items: Array<{ id: string; img: string; caption: string; published: boolean }>;
  };
  videos: Array<{ id: string; title: string; url: string; published: boolean }>;
  forms: Record<FormKey, FormCopy>;
  seo: Record<string, { title: string; description: string; image: string }>;
};

export type CmsSession = {
  email: string;
  roleName: string;
  isSuperAdmin: boolean;
  permissions: CmsPermission[];
  displayName?: string;
  jobTitle?: string;
  avatarUrl?: string;
};

export type CmsRole = {
  id: string;
  name: string;
  description: string;
  color: string;
  permissions: CmsPermission[];
  createdAt?: string;
  updatedAt?: string;
};

export type CmsAdmin = {
  email: string;
  roleId: string;
  roleName: string;
  isSuperAdmin: boolean;
  displayName: string;
  jobTitle: string;
  bio: string;
  avatarUrl: string;
};

export const contentPermission: Record<CmsSection, CmsPermission> = {
  site: "site_info",
  socialLinks: "site_info",
  navigation: "pages_navigation",
  pageSettings: "pages_navigation",
  pages: "pages_navigation",
  catalog: "catalog",
  gallery: "gallery",
  videos: "gallery",
  forms: "forms",
  seo: "seo",
};
