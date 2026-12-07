import { useCallback, useEffect, useState } from 'react';
import Home from './pages/Home';
import RoomFlow from './pages/RoomFlow';

export type Go = (to: string, opts?: { bye?: boolean }) => void;

export interface ThemeProps {
  dark: boolean;
  toggleDark: () => void;
}

const ROOM_PATH = /^\/r\/([a-z0-9-]{3,48})\/?$/;

export default function App() {
  const [path, setPath] = useState(location.pathname);
  const [bye, setBye] = useState(false);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));

  useEffect(() => {
    const onPop = () => setPath(location.pathname);
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);

  const go = useCallback<Go>((to, opts) => {
    history.pushState(null, '', to);
    setPath(to);
    setBye(Boolean(opts?.bye));
  }, []);

  const toggleDark = useCallback(() => {
    setDark((was) => {
      const next = !was;
      document.documentElement.classList.toggle('dark', next);
      try {
        localStorage.setItem('pod:theme', next ? 'dark' : 'light');
      } catch {
        /* private mode: the toggle still works for this visit */
      }
      return next;
    });
  }, []);

  const room = path.match(ROOM_PATH)?.[1];
  const theme = { dark, toggleDark };
  return room ? <RoomFlow key={room} room={room} go={go} {...theme} /> : <Home go={go} bye={bye} {...theme} />;
}
