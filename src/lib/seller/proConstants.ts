export type TeamPermissionKey =
  | 'manage_products'
  | 'delete_products'
  | 'manage_inventory'
  | 'manage_orders'
  | 'manage_enquiries'
  | 'manage_promotions'
  | 'view_analytics'
  | 'view_wallet_payouts'

export const PERMISSION_OPTIONS: Array<{
  key: TeamPermissionKey
  label: string
  sensitive?: boolean
}> = [
  { key: 'manage_products', label: 'Add & edit product listings' },
  { key: 'delete_products', label: 'Delete product listings' },
  { key: 'manage_inventory', label: 'Update stock & branch transfers' },
  { key: 'manage_orders', label: 'Fulfill & dispatch orders' },
  { key: 'manage_enquiries', label: 'Reply to buyer enquiries & reviews' },
  { key: 'manage_promotions', label: 'Schedule promotions & promo codes' },
  { key: 'view_analytics', label: 'View analytics & intelligence reports' },
  {
    key: 'view_wallet_payouts',
    label: 'View wallet balances & payout history (Restricted)',
    sensitive: true,
  },
]

export const PREDEFINED_ROLES: Record<
  string,
  { label: string; description: string; defaultPermissions: TeamPermissionKey[] }
> = {
  store_administrator: {
    label: 'Store Administrator',
    description:
      'Full catalog, orders, inventory, enquiries, and promotions (wallet restricted by default).',
    defaultPermissions: [
      'manage_products',
      'delete_products',
      'manage_inventory',
      'manage_orders',
      'manage_enquiries',
      'manage_promotions',
      'view_analytics',
    ],
  },
  inventory_manager: {
    label: 'Inventory Manager',
    description:
      'Add/edit listings, update stock levels, and execute branch stock transfers.',
    defaultPermissions: ['manage_products', 'manage_inventory'],
  },
  order_manager: {
    label: 'Order Manager',
    description:
      'Prepare paid orders, submit pre-dispatch evidence, and coordinate Abuja deliveries.',
    defaultPermissions: ['manage_orders'],
  },
  customer_support: {
    label: 'Customer Support Representative',
    description: 'Respond to buyer enquiries, questions, and product reviews.',
    defaultPermissions: ['manage_enquiries'],
  },
  marketing_manager: {
    label: 'Marketing Manager',
    description: 'Schedule promotions, create promo codes, and review store analytics.',
    defaultPermissions: ['manage_promotions', 'view_analytics'],
  },
}
