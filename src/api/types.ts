// Shapes returned by the API. Kept in one file so the contract is easy to see.

export type Role = 'admin' | 'auditor' | 'technician'

export interface User {
  id: number
  username: string
  role: Role
  is_active: boolean
  date_joined: string
  last_login: string | null
}

export interface Pallet {
  id: number
  pallet_number: string
  barcode: string
  product_name: string
  quantity: number
  location: string
  in_stock: boolean
  loaded_at: string
  loaded_by: string
  unloaded_at: string | null
  unloaded_by: string | null
}

export interface LocationCell {
  code: string
  column: string
  row: number
  is_transfer_point: boolean
  pallet: Pallet | null
}

export interface Shuttle {
  identifier: string
  status: string
  status_label: string
  battery_percent: number
  updated_at: string
}

export interface HistoryDay {
  date: string
  occupied: number
  free: number
}

export interface ActivityEvent {
  type: 'load' | 'unload'
  at: string
  by: string | null
  pallet_number: string
  product_name: string
  location: string
}

export interface Dashboard {
  generated_at: string
  time_zone: string
  current: {
    capacity: number
    occupied: number
    free: number
    occupancy_percent: number
    total_quantity: number
    distinct_products: number
  }
  history: HistoryDay[]
  pallets: Pallet[]
  recent_activity: ActivityEvent[]
}

export interface LoadPalletInput {
  pallet_number: string
  barcode: string
  product_name: string
  quantity: number
  location: string
}
