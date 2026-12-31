import { createFileRoute } from '@tanstack/react-router';
import { redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/website')({
  head: () => ({
    meta: [
      { title: 'Omniqora — One workspace. Every team.' },
      { property: 'og:title', content: 'Omniqora — One workspace. Every team.' },
      { property: 'og:description', content: 'Connected services for conversations, workflows, business performance and complex change.' },
      { name: 'twitter:title', content: 'Omniqora — One workspace. Every team.' },
      { name: 'twitter:description', content: 'Standalone solutions, SaaS add-ons and managed delivery.' },
      { name: 'description', content: 'Connected services for customer conversations, intelligent workflows, business performance and complex change. Standalone solutions, SaaS add-ons and managed delivery.' },
    ],
    links: [{ rel: 'icon', type: 'image/svg+xml', href: '/brand/omniqora-mark.svg' }],
  }),
  beforeLoad: () => {
    throw redirect({ href: '/#services' });
  },
});
