import type { Product } from "../../../src/modules/connect/service/policy";
// Supply the verified display number from the site's approved public configuration.
// Nothing customer-specific belongs in a click-to-chat URL.
export function siteLink(
  site: Product,
  config: {
    product: Product;
    enabled: boolean;
    verified: boolean;
    displayNumber: string;
    eligible?: boolean;
  },
) {
  const greetings: Record<Product, string> = {
    mealdeck: "MENU",
    epos: "MENU",
    motoresq: "Recovery enquiry",
    unipathways: "Course enquiry",
    fastremit: "SUPPORT",
  };
  if (
    !Object.hasOwn(greetings, site) ||
    config.product !== site ||
    config.enabled !== true ||
    config.verified !== true ||
    !/^\+[1-9]\d{7,14}$/.test(config.displayNumber) ||
    (site === "fastremit" && config.eligible !== true)
  )
    return null;
  return (
    "https://wa.me/" +
    config.displayNumber.slice(1) +
    "?text=" +
    encodeURIComponent(greetings[site])
  );
}
