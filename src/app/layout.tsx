import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { ThemeProvider } from '@/components/theme-provider'
import { MobileBottomNav } from '@/components/storefront/MobileBottomNav'
import { FloatingAiHelper } from '@/components/storefront/FloatingAiHelper'

const inter = Inter({ subsets: ['latin'], display: 'swap' })

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#020617' },
  ],
}

export const metadata: Metadata = {
  metadataBase: new URL('https://shopbenchtech.com'),
  title: {
    default: 'BenchTech | Verified Tech Marketplace in Abuja',
    template: '%s | BenchTech Abuja',
  },
  description:
    'Buy and sell verified smartphones, laptops, gaming rigs, and electronics in Abuja. Physical store inspection at Banex Plaza, Emab Plaza, and Wuse 2.',
  keywords: [
    'Tech marketplace Abuja',
    'Buy phones in Banex',
    'Laptops in Abuja',
    'Emab plaza phones',
    'UK used laptops Abuja',
    'iPhone prices Abuja',
    'Fairly used gadgets Abuja',
    'BenchTech',
  ],
  authors: [{ name: 'BenchTech Technologies' }],
  creator: 'BenchTech',
  publisher: 'BenchTech',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'BenchTech',
  },
  formatDetection: {
    email: false,
    address: true,
    telephone: true,
  },
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'BenchTech | Verified Tech Marketplace in Abuja',
    description:
      'Buy and sell verified gadgets in Abuja with safe in-person inspection at Banex & Wuse plazas.',
    url: 'https://shopbenchtech.com',
    siteName: 'BenchTech Abuja',
    locale: 'en_NG',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'BenchTech | Verified Tech Marketplace in Abuja',
    description:
      'Inspect physical laptops, phones, and hardware in Abuja before paying.',
  },
  other: {
    'geo.region': 'NG-FC',
    'geo.placename': 'Abuja',
    'geo.position': '9.0765;7.3986',
    ICBM: '9.0765, 7.3986',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${inter.className} bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased transition-colors duration-200 overflow-x-hidden`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          <FloatingAiHelper />
          <MobileBottomNav />
        </ThemeProvider>
      </body>
    </html>
  )
}
