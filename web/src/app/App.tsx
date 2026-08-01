import { useQuery } from '@tanstack/react-query';
import { Route, Routes } from 'react-router-dom';
import { getSystemStatus } from '../shared/api/client';

function HomePage() {
  const status = useQuery({ queryKey: ['system-status'], queryFn: getSystemStatus });

  if (status.isPending) {
    return <main><p>Loading system status...</p></main>;
  }

  if (status.isError) {
    return <main><p>System status is unavailable.</p></main>;
  }

  return (
    <main>
      <h1>PulseFrame</h1>
      <p>Application: available</p>
      <p>Database: available</p>
    </main>
  );
}

function NotFoundPage() {
  return <main><h1>Page not found</h1></main>;
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
