import { AutopilotCard } from '@/components/AutopilotCard';
import { InsightsScreen } from '@/components/InsightsScreen';
import { MindShowcase } from '@/components/MindShowcase';

export default function InsightsPage() {
  return (
    <div className="space-y-6">
      <MindShowcase />
      <InsightsScreen />
      <AutopilotCard />
    </div>
  );
}
