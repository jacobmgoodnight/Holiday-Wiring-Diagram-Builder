import { useEffect, useState } from 'react';
import { isPhone } from '../browser/uiPrefs';

/** Phone layout (bottom selection bar, details in a sheet) vs. side inspector; follows the window. */
export function usePhone(): boolean {
  const [phone, setPhone] = useState(isPhone);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 720px)');
    const on = () => setPhone(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return phone;
}
