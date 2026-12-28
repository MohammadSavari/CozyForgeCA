'use client';

import { useEffect } from 'react';

// Someone who is still signed in for one order may open the link of another.
export function NewCode() {
  useEffect(() => {
    if (/^#[A-Za-z0-9-]{10,12}$/.test(window.location.hash)) window.location.replace(`/?new=1${window.location.hash}`);
  }, []);
  return null;
}
