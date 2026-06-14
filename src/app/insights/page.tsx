import { AutopilotCard } from '@/components/AutopilotCard';
import { InsightsScreen } from '@/components/InsightsScreen';

export default function InsightsPage() {
  return (
    <div className="space-y-6">
      <InsightsScreen />
      <AutopilotCard />
    </div>
  );
}
