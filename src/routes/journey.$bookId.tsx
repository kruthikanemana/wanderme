import { createFileRoute } from '@tanstack/react-router';
import { JourneyViewer } from '@/components/journey/JourneyViewer';
export const Route = createFileRoute('/journey/$bookId')({
  head: ({ params }) => ({ meta: [
    { title: `WanderMe Journey Book ${params.bookId} · Travel Diary` },
    { name: 'description', content: 'Return to your personal WanderMe journey book and its saved places.' },
    { property: 'og:title', content: `WanderMe Journey Book ${params.bookId}` },
    { property: 'og:description', content: 'Your own collection of favorite cafes, beaches and discoveries.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'robots', content: 'noindex' },
  ] }), component: BookJourney,
});
function BookJourney() {
  const { bookId } = Route.useParams();
  return <JourneyViewer key={bookId} bookId={bookId} />;
}
