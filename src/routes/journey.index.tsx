import { createFileRoute } from '@tanstack/react-router';
import { JourneyViewer } from '@/components/journey/JourneyViewer';
export const Route = createFileRoute('/journey/')({
  head: () => ({ meta: [
    { title: 'WanderMe Sample Journey · India & Thailand' },
    { name: 'description', content: 'Explore four favorite places in India and Thailand on the WanderMe travel globe.' },
    { property: 'og:title', content: 'WanderMe Sample Journey · India & Thailand' },
    { property: 'og:description', content: 'An open journey book of beaches, mountains and little memories.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
  ] }), component: () => <JourneyViewer />,
});
