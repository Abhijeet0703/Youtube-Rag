import Provider from '@/components/Provider';
import { ToastProvider } from '@/components/ToastProvider';
import ErrorBoundary from '@/components/ErrorBoundary';
import '@/assets/styles/globals.css';

export const metadata = {
  title: 'RewindAI',
  description: 'Ask questions and get answers from any YouTube video.',
};

const RootLayout = ({ children }) => {
  return (
    <html lang="en" className="dark">
      <body className="bg-black text-white">
        <Provider>
          <ToastProvider>
            <ErrorBoundary>{children}</ErrorBoundary>
          </ToastProvider>
        </Provider>
      </body>
    </html>
  );
};

export default RootLayout;
