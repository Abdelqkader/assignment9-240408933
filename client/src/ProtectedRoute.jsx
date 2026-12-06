import { Navigate, useLocation } from 'react-router';
import { useAuth } from './AuthContext.jsx';

// Shows its children only with a session. Visitors without one go to the login page,
// which gets the page they asked for in "from" and returns them there after logging in.
export default function ProtectedRoute({ children }) {
  const { token } = useAuth();
  const location = useLocation();

  if (!token) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return children;
}
