import { AutopilotCard } from '@/components/AutopilotCard';
import { InsightsScreen } from '@/components/InsightsScreen';
import { UnderstandingPanel } from '@/components/UnderstandingPanel';

export default function InsightsPage() {
  return (
    <div className="space-y-6">
      <UnderstandingPanel />
      <InsightsScreen />
      <AutopilotCard />
    </div>
  );
}
