import { DraftBasket } from '@/components/DraftBasket';
import { UnderstandingTeaser } from '@/components/UnderstandingTeaser';

export default function HomePage() {
  return (
    <div className="space-y-4">
      <UnderstandingTeaser />
      <DraftBasket />
    </div>
  );
}
