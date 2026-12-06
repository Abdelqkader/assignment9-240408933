import { Navigate, Route, Routes } from 'react-router';
import LoginPage from './pages/LoginPage.jsx';
import BooksPage from './pages/BooksPage.jsx';
import ProtectedRoute from './ProtectedRoute.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <BooksPage />
          </ProtectedRoute>
        }
      />
      {/* Any other address goes to the books page (and from there to /login without a session). */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
