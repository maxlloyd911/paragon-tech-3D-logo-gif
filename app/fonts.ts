import { Geist, Montserrat } from 'next/font/google'

export const display = Montserrat({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  variable: '--font-montserrat',
})

export const sans = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
})
