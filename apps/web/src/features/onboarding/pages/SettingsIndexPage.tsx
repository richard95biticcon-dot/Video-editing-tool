import { Navigate } from 'react-router-dom';

/** /settings opens the first section. */
export default function SettingsIndexPage() {
  return <Navigate to="/settings/profile" replace />;
}
