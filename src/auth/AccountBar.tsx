import { Button } from '../app/ui/Button';
import { Icon } from '../app/ui/Icon';
import { Link, useLocation, useNavigate } from 'react-router';
import { createPortal } from 'react-dom';
import type { Messages } from '../i18n/en';
import { useAuth } from './AuthProvider';
import { loginPath } from './RequireRole';
import { isStudentCodingView } from '../app/AccountControlsTarget';

/** Who is signed in, with a clearly visible sign-out button for shared classroom computers. */
export function AccountBar({ messages: t, target }: { messages: Messages; target: HTMLElement | null }) {
  const { state, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  if (state.status === 'signed-out') return <HeaderSignIn target={target} label={t.signIn} />;
  if (state.status !== 'signed-in' || !target) return null;
  const { profile } = state;

  const handleSignOut = async () => {
    await signOut();
    void navigate(loginPath(profile.role), { replace: true });
  };

  if (profile.role === 'student' && isStudentCodingView(pathname)) return createPortal(<div className="coding-account-actions">
    <span className="sr-only">{profile.displayName} (uczeń)</span>
    <Link to="/student/help" className="coding-rail-button" aria-label="Pomoc" title="Pomoc"><Icon kind="help" /></Link>
    <Button unstyled type="button" className="coding-rail-button" aria-label={t.signOut} title={`${profile.displayName} · ${t.signOut}`} onClick={() => void handleSignOut()}><Icon kind="logout" /></Button>
  </div>, target);

  return createPortal(<>
      <p className="header-account-summary">
        {profile.role === 'admin' && <span className="account-muted">{t.signedInAs} </span>}
        <strong>{profile.displayName}</strong>
        <span className="account-muted">{profile.role === 'teacher' ? ` (${t.roleTeacher})` : profile.role === 'student' ? ' (uczeń)' : ' · Administrator'}</span>
      </p>
      {profile.role === 'student' && <Link to="/student/help" className="button button-quiet header-help" aria-label="Pomoc" title="Pomoc"><Icon kind="help" /></Link>}
      <Button type="button" variant="secondary" size="compact" onClick={() => void handleSignOut()}>{t.signOut}</Button>
  </>, target);
}

export function HeaderSignIn({ target, label }: { target: HTMLElement | null; label: string }) {
  const { pathname } = useLocation();
  if (['/join', '/login'].includes(pathname.replace(/\/$/, ''))) return null;
  return target ? createPortal(<Link to="/" className="header-link">{label}</Link>, target) : null;
}
