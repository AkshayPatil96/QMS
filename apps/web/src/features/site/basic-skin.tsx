import type { ReactNode } from 'react';
import './site.css';
import './sunrise.css';
import './pulse.css';
import './arch.css';

/** The styles of the basic designs. A custom site brings its own instead. */
export default function BasicSkin({ children }: { children: ReactNode }) {
  return children;
}
