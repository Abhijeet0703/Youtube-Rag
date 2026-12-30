import { Suspense } from 'react';
import ChatInterface from '@/components/ChatInterface';
import { Loader2 } from 'lucide-react';

const LoadingFallback = () => (
  <div className="flex items-center justify-center h-full">
    <Loader2 className="animate-spin h-8 w-8 text-purple-500" />
  </div>
);

const DashboardPage = () => {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <ChatInterface />
    </Suspense>
  );
};

export default DashboardPage;
