'use client';

import { useEffect } from 'react';
import { keepOwnDesign } from '@/features/studios/own-design';

// The design is part of the order now, so the next order starts empty.
export function ForgetDesign() {
  useEffect(() => keepOwnDesign(null), []);
  return null;
}
