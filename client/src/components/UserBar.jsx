import { useAuth } from '../AuthContext.jsx';

// Who is signed in, with the role, and the log out button.
export default function UserBar() {
  const { user, logout } = useAuth();
  if (!user) return null;
  return (
    <div className="user-bar">
      <span>
        Signed in as <strong>{user.email}</strong>{' '}
        <span className={user.role === 'admin' ? 'role admin' : 'role'}>{user.role}</span>
      </span>
      <button type="button" onClick={() => logout()}>Log out</button>
    </div>
  );
}
