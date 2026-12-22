import { ClipboardList, LayoutList, Settings } from 'lucide-react';
import { ProjectLinks } from '../../ui/components/ProjectLinks';
import { useHashRoute } from '../../ui/hooks/useHashRoute';
import { RING } from './components/styles';
import { Tour } from './components/Tour';
import { CycleEditorScreen } from './screens/CycleEditorScreen';
import { CyclesScreen } from './screens/CyclesScreen';
import { SettingsScreen } from './screens/SettingsScreen';

function NavLink({
  href,
  current,
  children,
}: {
  href: string;
  current: boolean;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      aria-current={current ? 'page' : undefined}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${RING} ${
        current
          ? 'bg-[var(--run-accent-bg)] text-[var(--run-accent)]'
          : 'text-[var(--run-muted)] hover:bg-[var(--run-card-2)] hover:text-[var(--run-text)]'
      }`}
    >
      {children}
    </a>
  );
}

export default function App() {
  const { route, navigate } = useHashRoute();
  return (
    <div className="app-light min-h-screen bg-[var(--run-bg)] text-[var(--run-text)]">
      <header className="border-b border-[var(--run-line)] bg-[var(--run-card)]">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-6 py-3">
          <a
            href="#/"
            className={`flex items-center gap-2 rounded-lg font-[family-name:var(--font-heading)] text-base font-semibold ${RING}`}
          >
            <ClipboardList
              aria-hidden="true"
              className="h-5 w-5 text-[var(--run-accent)]"
            />
            Registration Copilot
          </a>
          <nav aria-label="Main" className="ml-auto flex items-center gap-1">
            <NavLink href="#/" current={route.name !== 'settings'}>
              <LayoutList aria-hidden="true" className="h-4 w-4" />
              Cycles
            </NavLink>
            <NavLink href="#/settings" current={route.name === 'settings'}>
              <Settings aria-hidden="true" className="h-4 w-4" />
              Settings
            </NavLink>
          </nav>
          <ProjectLinks />
        </div>
      </header>
      {route.name === 'settings' ? (
        <SettingsScreen />
      ) : route.name === 'cycle' ? (
        <CycleEditorScreen key={route.id} id={route.id} />
      ) : (
        <CyclesScreen navigate={navigate} />
      )}
      <Tour route={route} navigate={navigate} />
    </div>
  );
}
