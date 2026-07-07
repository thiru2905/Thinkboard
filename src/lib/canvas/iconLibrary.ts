import {
  siPostgresql,
  siMysql,
  siMongodb,
  siRedis,
  siSqlite,
  siMariadb,
  siElasticsearch,
  siSnowflake,
  siApachecassandra,
  siGooglecloud,
  siCloudflare,
  siDocker,
  siKubernetes,
  siNginx,
  siVercel,
  siSupabase,
  siFirebase,
  siNodedotjs,
  siGraphql,
  siApachekafka,
  siRabbitmq,
  siPython,
  siGo,
  siClerk,
  siStripe,
  siReact,
  siNextdotjs,
  siTypescript,
  siTailwindcss,
  type SimpleIcon,
} from "simple-icons";

export type IconCategory = "Architecture" | "Databases" | "Cloud & Infra" | "Backend" | "Frontend";

export interface CanvasIcon {
  id: string;
  label: string;
  category: IconCategory;
  /** Full, self-contained SVG string (white chip background + glyph). */
  svg: string;
  keywords: string;
}

/**
 * Wrap glyph markup on a white rounded "chip" so a logo stays legible on any
 * canvas background (light or dark) and looks like a polished node.
 * The inner coordinate space is 0..24; the chip adds 4px of padding.
 */
function chip(inner: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 32 32">` +
    `<rect x="-4" y="-4" width="32" height="32" rx="6" fill="#ffffff"/>` +
    inner +
    `</svg>`
  );
}

/** Brand logo from simple-icons, drawn in its official brand color. */
function brand(icon: SimpleIcon, label: string, category: IconCategory): CanvasIcon {
  return {
    id: `si-${icon.slug}`,
    label,
    category,
    svg: chip(`<path d="${icon.path}" fill="#${icon.hex}"/>`),
    keywords: `${label} ${icon.title} ${icon.slug}`.toLowerCase(),
  };
}

/** Line-art glyph for a generic architecture concept (no brand). */
function glyph(id: string, label: string, inner: string, keywords = ""): CanvasIcon {
  return {
    id: `arch-${id}`,
    label,
    category: "Architecture",
    svg: chip(
      `<g fill="none" stroke="#334155" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`,
    ),
    keywords: `${label} ${keywords}`.toLowerCase(),
  };
}

const ARCHITECTURE: CanvasIcon[] = [
  glyph(
    "client",
    "Client",
    `<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>`,
    "browser desktop monitor frontend web",
  ),
  glyph(
    "mobile",
    "Mobile",
    `<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>`,
    "phone app device ios android",
  ),
  glyph(
    "server",
    "Server",
    `<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/>`,
    "backend host vm compute",
  ),
  glyph(
    "database",
    "Database",
    `<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/><path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3"/>`,
    "db store sql storage data",
  ),
  glyph(
    "api",
    "API / Service",
    `<path d="M8 4c-2 0-3 1-3 3v2c0 1-1 2-2 2 1 0 2 1 2 2v2c0 2 1 3 3 3M16 4c2 0 3 1 3 3v2c0 1 1 2 2 2-1 0-2 1-2 2v2c0 2-1 3-3 3"/>`,
    "endpoint microservice rest graphql gateway",
  ),
  glyph(
    "gateway",
    "Gateway / Auth",
    `<path d="M12 3 5 6v5c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"/><path d="M9.5 12l1.8 1.8L15 10"/>`,
    "auth security firewall proxy shield",
  ),
  glyph(
    "loadbalancer",
    "Load Balancer",
    `<circle cx="12" cy="4" r="2"/><circle cx="5" cy="20" r="2"/><circle cx="19" cy="20" r="2"/><path d="M12 6v3M12 9l-6 9M12 9l6 9"/>`,
    "network distribute traffic router",
  ),
  glyph("cache", "Cache", `<path d="M13 3 5 13h6l-1 8 8-10h-6z"/>`, "redis memory fast bolt"),
  glyph(
    "queue",
    "Queue",
    `<rect x="3" y="6" width="4" height="12" rx="1"/><rect x="10" y="6" width="4" height="12" rx="1"/><rect x="17" y="6" width="4" height="12" rx="1"/>`,
    "message broker events stream kafka",
  ),
  glyph(
    "cloud",
    "Cloud",
    `<path d="M6.5 18A4.5 4.5 0 0 1 6 9a6 6 0 0 1 11.5 1.5A3.75 3.75 0 0 1 17.5 18z"/>`,
    "hosting saas infrastructure",
  ),
  glyph(
    "internet",
    "Internet",
    `<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 2.5 15 0 18M12 3c-2.5 2.5-2.5 15 0 18"/>`,
    "web globe world cdn dns",
  ),
  glyph(
    "user",
    "User",
    `<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>`,
    "person actor account customer",
  ),
  glyph(
    "team",
    "Team",
    `<circle cx="9" cy="8" r="3.2"/><path d="M2.5 20c0-3.4 3-5 6.5-5s6.5 1.6 6.5 5"/><path d="M16 5.2a3.2 3.2 0 0 1 0 6M17.5 15c2.6.4 4 2 4 5"/>`,
    "users group people org",
  ),
];

const DATABASES: CanvasIcon[] = [
  brand(siPostgresql, "PostgreSQL", "Databases"),
  brand(siMysql, "MySQL", "Databases"),
  brand(siMongodb, "MongoDB", "Databases"),
  brand(siRedis, "Redis", "Databases"),
  brand(siSqlite, "SQLite", "Databases"),
  brand(siMariadb, "MariaDB", "Databases"),
  brand(siElasticsearch, "Elasticsearch", "Databases"),
  brand(siSnowflake, "Snowflake", "Databases"),
  brand(siApachecassandra, "Cassandra", "Databases"),
  brand(siSupabase, "Supabase", "Databases"),
  brand(siFirebase, "Firebase", "Databases"),
];

const CLOUD: CanvasIcon[] = [
  brand(siGooglecloud, "Google Cloud", "Cloud & Infra"),
  brand(siCloudflare, "Cloudflare", "Cloud & Infra"),
  brand(siVercel, "Vercel", "Cloud & Infra"),
  brand(siDocker, "Docker", "Cloud & Infra"),
  brand(siKubernetes, "Kubernetes", "Cloud & Infra"),
  brand(siNginx, "NGINX", "Cloud & Infra"),
];

const BACKEND: CanvasIcon[] = [
  brand(siNodedotjs, "Node.js", "Backend"),
  brand(siPython, "Python", "Backend"),
  brand(siGo, "Go", "Backend"),
  brand(siGraphql, "GraphQL", "Backend"),
  brand(siApachekafka, "Kafka", "Backend"),
  brand(siRabbitmq, "RabbitMQ", "Backend"),
  brand(siClerk, "Clerk", "Backend"),
  brand(siStripe, "Stripe", "Backend"),
];

const FRONTEND: CanvasIcon[] = [
  brand(siReact, "React", "Frontend"),
  brand(siNextdotjs, "Next.js", "Frontend"),
  brand(siTypescript, "TypeScript", "Frontend"),
  brand(siTailwindcss, "Tailwind CSS", "Frontend"),
];

export const CANVAS_ICONS: CanvasIcon[] = [
  ...ARCHITECTURE,
  ...DATABASES,
  ...CLOUD,
  ...BACKEND,
  ...FRONTEND,
];

export const ICON_CATEGORIES: IconCategory[] = [
  "Architecture",
  "Databases",
  "Cloud & Infra",
  "Backend",
  "Frontend",
];

/** Encode an SVG string as a base64 data URL for use as an Excalidraw image. */
export function iconToDataUrl(svg: string): string {
  const base64 =
    typeof btoa === "function"
      ? btoa(unescape(encodeURIComponent(svg)))
      : Buffer.from(svg, "utf-8").toString("base64");
  return `data:image/svg+xml;base64,${base64}`;
}
