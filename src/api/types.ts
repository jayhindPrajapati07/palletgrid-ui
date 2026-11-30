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
  /** True when the battery is under 10% and the shuttle should be charged. */
  low_battery: boolean
  /** True at 0%: load and unload are refused until the shuttle is charged. */
  battery_empty: boolean
  updated_at: string
}

/** One line of the shuttle log: a load trip, an unload trip or a charge. */
export interface ShuttleActivity {
  id: number
  kind: 'load' | 'unload' | 'charge'
  kind_label: string
  at: string
  by: string
  /** Null for a charge. */
  pallet_number: string | null
  location: string | null
  /** Cells in travel order; empty for a charge. */
  route: string[]
  steps: number
  /** True when no free route existed and the direct route was used. */
  through_occupied: boolean
  battery_before: number
  battery_after: number
}

/** Load and unload return the pallet together with the shuttle trip that carried it. */
export type PalletWithTrip = Pallet & { trip: ShuttleActivity | null }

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
