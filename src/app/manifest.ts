import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'BenchTech | Verified Electronics Marketplace Abuja',
    short_name: 'BenchTech',
    description:
      'Buy and sell verified smartphones, laptops, and hardware in Abuja with protected payments, 72-hour inspection protection, and verified courier delivery.',
    start_url: '/',
    display: 'standalone',
    background_color: '#020617',
    theme_color: '#2563eb',
    orientation: 'portrait-primary',
    categories: ['shopping', 'electronics'],
    icons: [
      {
        src: '/favicon.ico',
        sizes: 'any',
        type: 'image/x-icon',
      },
    ],
  }
}
