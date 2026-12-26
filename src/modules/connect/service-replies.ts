export type Sender = {
  product_key: string;
  scope_kind: string;
  scope_id: string | null;
  external_tenant_id: string | null;
};
export type ServiceReply = { label: string; text: string };

// No customer tokens, amounts, dynamic URLs or provider actions.
export function serviceReplies(tenant: string, sender: Sender, cafeBinding?: string): ServiceReply[] {
  const product = sender.product_key;
  if (!sender.external_tenant_id?.trim()) return [];
  if (product === "epos" && sender.scope_kind === "location" && sender.scope_id?.trim() && cafeBinding) {
    // Same EPOS product is shared across branches. Require an exact operator binding.
    let ids: unknown;
    try { ids = JSON.parse(cafeBinding); } catch { return []; }
    if (Array.isArray(ids) && ids.length === 3 && ids[0] === tenant &&
        ids[1] === sender.external_tenant_id && ids[2] === sender.scope_id) return [
      { label:"St Albans menu", text:"Choose your items and review available times at https://cafe1stalbans.co.uk/menu . Complete checkout on the Café 1 site. This message does not place an order." },
      { label:"Catering enquiry", text:"What date, collection time and approximate group size would you like? Our team will check availability before confirming. Please leave personal and court details out of chat." }
    ];
  }
  if (product === "motoresq" && tenant === "02ea0c9b-e50f-4cef-b59e-13fbdd27027a" &&
      sender.external_tenant_id === "dcrdsarvdlqfcicgwymq") return [
    { label:"Check recovery options", text:"Sign in at https://motoresq.co.uk/booking to check available recovery options and review any quote before payment. No driver has been sent by this message." }
  ];
  if (["unipathways","skillfinch","lessonahead"].includes(product)) return [
    { label:"Course enquiry", text:"Which course and start month are you interested in? Please use the signed-in student portal for documents, fees and personal information." },
    { label:"Class booking", text:"Please tell us your preferred day and whether you want an online or classroom session. Your place is pending until the school confirms availability." }
  ];
  if (["dishbee","dishbee-plus"].includes(product)) return [
    { label:"Order help", text:"Please check the current menu, availability and total in your ordering app. Use its secure checkout and never send card details here." },
    ...(product === "dishbee" ? [{ label:"Table enquiry", text:"Which date, time and party size would you like us to check? The venue must confirm availability before a reservation is made." }] : [])
  ];
  return [];
}

export function hasWrongServiceLink(text: string, allowed: ServiceReply[]) {
  // Private checkout capabilities must stay in the originating product outbox.
  if (/https:\/\/(?:mealdeck\.co\.uk\/whatsapp\/checkout|cafe1stalbans\.co\.uk\/pay\/|motoresq\.co\.uk\/booking\/[^\s/]+\/quotes)/i.test(text)) return true;
  return ["https://cafe1stalbans.co.uk/menu","https://motoresq.co.uk/booking"].some(url =>
    text.includes(url) && !allowed.some(reply => reply.text.includes(url)));
}
