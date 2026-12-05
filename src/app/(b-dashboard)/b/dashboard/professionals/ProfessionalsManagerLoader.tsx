'use client'

import dynamic from 'next/dynamic'
import { CardGridSkeleton } from '@/components/skeletons'

const ProfessionalsManager = dynamic(
  () => import('./ProfessionalsManager').then((mod) => ({ default: mod.ProfessionalsManager })),
  {
    loading: () => <CardGridSkeleton count={3} columns="1-2-3" />,
  },
)

export { ProfessionalsManager }
