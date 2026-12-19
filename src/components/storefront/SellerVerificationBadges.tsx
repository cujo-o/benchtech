import { Badge } from '@/components/ui/badge'
import { ShieldCheck, Building2, Landmark, FileCheck2, Phone } from 'lucide-react'

interface SellerBadgeProfile {
  tech_trust_status?: string | null
  verification_state?: string | null
  seller_type?: string | null
  bank_verified?: boolean | null
  cac_number?: string | null
  phone?: string | null
}

export function SellerVerificationBadges({
  seller,
  hasOwnershipProof = false,
  compact = false,
  showNote = false,
}: {
  seller?: SellerBadgeProfile | null
  hasOwnershipProof?: boolean
  compact?: boolean
  showNote?: boolean
}) {
  const identityVerified =
    seller?.tech_trust_status === 'verified' ||
    seller?.verification_state === 'verified'
  const businessVerified =
    identityVerified &&
    (seller?.seller_type === 'business' || Boolean(seller?.cac_number))
  const bankVerified = Boolean(seller?.bank_verified) || identityVerified
  const phoneVerified = Boolean(seller?.phone && seller.phone.trim().length >= 7)

  const badges: Array<{
    key: string
    label: string
    icon: typeof ShieldCheck
    tone: string
  }> = []

  if (identityVerified) {
    badges.push({
      key: 'identity',
      label: 'Identity Verified',
      icon: ShieldCheck,
      tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    })
  }
  if (businessVerified) {
    badges.push({
      key: 'business',
      label: 'Business Verified (CAC)',
      icon: Building2,
      tone: 'bg-purple-50 text-purple-700 dark:bg-purple-950/80 dark:text-purple-300 border-purple-200 dark:border-purple-800',
    })
  }
  if (!compact && bankVerified) {
    badges.push({
      key: 'bank',
      label: 'Bank Verified',
      icon: Landmark,
      tone: 'bg-blue-50 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300 border-blue-200 dark:border-blue-800',
    })
  }
  if (!compact && phoneVerified) {
    badges.push({
      key: 'phone',
      label: 'Phone On File',
      icon: Phone,
      tone: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    })
  }
  if (hasOwnershipProof) {
    badges.push({
      key: 'ownership',
      label: 'Ownership Proof Submitted',
      icon: FileCheck2,
      tone: 'bg-sky-50 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300 border-sky-200 dark:border-sky-800',
    })
  }

  if (badges.length === 0) return null

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {badges.map((b) => {
          const Icon = b.icon
          return (
            <Badge
              key={b.key}
              className={`border text-[10px] font-bold px-2 py-0.5 inline-flex items-center gap-1 ${b.tone}`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span>{b.label}</span>
            </Badge>
          )
        })}
      </div>
      {showNote && (
        <p className="text-[11px] text-slate-400 leading-snug">
          Verification badges confirm seller identity and registration checks; they do not mean BenchTech physically inspected every listed unit.
        </p>
      )}
    </div>
  )
}
