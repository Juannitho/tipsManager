// TypeScript types matching the Supabase database schema

export type EmploymentType = 'full_time' | 'part_time' | 'casual'
export type PayPeriodStatus = 'open' | 'closed'
export type AuditAction = 'create' | 'update' | 'delete'
export type UserRole = 'admin' | 'manager'

export interface Profile {
  id: string
  role: UserRole
  full_name: string | null
  email: string | null
  created_at: string
}

export interface Restaurant {
  id: string
  name: string
  created_at: string
}

export interface Area {
  id: string
  restaurant_id: string
  name: string
  percentage: number
  created_at: string
  updated_at: string
}

export interface RateConfig {
  id: string
  restaurant_id: string
  employment_type: EmploymentType
  base_multiplier: number
  leader_bonus_multiplier: number
  updated_at: string
}

export interface Employee {
  id: string
  restaurant_id: string
  full_name: string
  email: string | null
  phone: string | null
  employment_type: EmploymentType
  area_id: string
  is_leader: boolean
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface PayPeriod {
  id: string
  restaurant_id: string
  label: string
  start_date: string
  end_date: string
  status: PayPeriodStatus
  created_at: string
}

export interface ShiftLog {
  id: string
  employee_id: string
  pay_period_id: string
  hours_worked: number
  created_at: string
  updated_at: string
}

export interface TipPool {
  id: string
  pay_period_id: string
  total_amount: number
  currency: string
  notes: string | null
  created_at: string
  updated_at: string
}

export interface Distribution {
  id: string
  pay_period_id: string
  employee_id: string
  area_share: number
  hours_share: number
  rate_multiplier: number
  gross_amount: number
  final_amount: number
  confirmed_at: string | null
  created_at: string
}

export interface AuditLog {
  id: string
  actor_id: string
  action: AuditAction
  table_name: string
  record_id: string
  payload: {
    before: Record<string, unknown> | null
    after: Record<string, unknown> | null
  }
  created_at: string
}

type TableDef<Row, Insert, Update> = {
  Row: Row & Record<string, unknown>
  Insert: Insert & Record<string, unknown>
  Update: Update & Record<string, unknown>
  Relationships: []
}

// Supabase Database type for typed client
export interface Database {
  public: {
    Tables: {
      profiles: TableDef<Profile, Omit<Profile, 'created_at'>, Partial<Omit<Profile, 'id' | 'created_at'>>>
      restaurants: TableDef<Restaurant, Omit<Restaurant, 'id' | 'created_at'>, Partial<Omit<Restaurant, 'id' | 'created_at'>>>
      areas: TableDef<Area, Omit<Area, 'id' | 'created_at' | 'updated_at'>, Partial<Omit<Area, 'id' | 'created_at'>>>
      rate_config: TableDef<RateConfig, Omit<RateConfig, 'id' | 'updated_at'>, Partial<Omit<RateConfig, 'id'>>>
      employees: TableDef<Employee, Omit<Employee, 'id' | 'created_at' | 'updated_at'>, Partial<Omit<Employee, 'id' | 'created_at'>>>
      pay_periods: TableDef<PayPeriod, Omit<PayPeriod, 'id' | 'created_at'>, Partial<Omit<PayPeriod, 'id' | 'created_at'>>>
      shift_logs: TableDef<ShiftLog, Omit<ShiftLog, 'id' | 'created_at' | 'updated_at'>, Partial<Omit<ShiftLog, 'id' | 'created_at'>>>
      tip_pools: TableDef<TipPool, Omit<TipPool, 'id' | 'created_at' | 'updated_at'>, Partial<Omit<TipPool, 'id' | 'created_at'>>>
      distributions: TableDef<Distribution, Omit<Distribution, 'id' | 'created_at'>, Partial<Omit<Distribution, 'id' | 'created_at'>>>
      audit_logs: TableDef<AuditLog, Omit<AuditLog, 'id' | 'created_at'>, Partial<Omit<AuditLog, 'id' | 'created_at'>>>
    }
    Views: {}
    Functions: {
      confirm_distribution: {
        Args: {
          p_pay_period_id: string
          p_rows: Array<{
            employee_id: string
            area_share: number
            hours_share: number
            rate_multiplier: number
            gross_amount: number
            final_amount: number
          }>
        }
        Returns: void
      }
      delete_pay_period: {
        Args: {
          p_pay_period_id: string
        }
        Returns: void
      }
      create_restaurant: {
        Args: {
          p_name: string
        }
        Returns: Restaurant
      }
      set_user_role: {
        Args: {
          target_user_id: string
          new_role: UserRole
        }
        Returns: Profile
      }
    }
    Enums: {}
  }
}
