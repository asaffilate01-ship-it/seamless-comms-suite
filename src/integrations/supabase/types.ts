export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      addon_entitlements: {
        Row: {
          addon: string
          billing_reference: string
          status: string
          tenant_id: string
          updated_at: string
          valid_until: string
        }
        ComputedFields: never
        Insert: {
          addon: string
          billing_reference: string
          status: string
          tenant_id: string
          updated_at?: string
          valid_until: string
        }
        Update: {
          addon?: string
          billing_reference?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          valid_until?: string
        }
        Relationships: [
          {
            foreignKeyName: "addon_entitlements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      aegis_checkpoints: {
        Row: {
          created_by: string
          id: string
          label: string
          site_id: string
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string
          id?: string
          label: string
          site_id: string
          status?: string
          tenant_id: string
        }
        Update: {
          created_by?: string
          id?: string
          label?: string
          site_id?: string
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aegis_checkpoints_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aegis_checkpoints_tenant_id_site_id_fkey"
            columns: ["tenant_id", "site_id"]
            isOneToOne: false
            referencedRelation: "aegis_operations"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      aegis_corrective_actions: {
        Row: {
          assignee_id: string
          check_index: number
          created_by: string
          due_on: string
          evidence: string
          id: string
          priority: string
          report_id: string
          request_id: string
          review_note: string
          reviewed_by: string | null
          revision: number
          stage: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_id: string
          check_index: number
          created_by?: string
          due_on: string
          evidence?: string
          id?: string
          priority: string
          report_id: string
          request_id: string
          review_note?: string
          reviewed_by?: string | null
          revision?: number
          stage?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string
          check_index?: number
          created_by?: string
          due_on?: string
          evidence?: string
          id?: string
          priority?: string
          report_id?: string
          request_id?: string
          review_note?: string
          reviewed_by?: string | null
          revision?: number
          stage?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "aegis_corrective_actions_tenant_id_assignee_id_fkey"
            columns: ["tenant_id", "assignee_id"]
            isOneToOne: false
            referencedRelation: "tenant_members"
            referencedColumns: ["tenant_id", "user_id"]
          },
          {
            foreignKeyName: "aegis_corrective_actions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aegis_corrective_actions_tenant_id_report_id_fkey"
            columns: ["tenant_id", "report_id"]
            isOneToOne: false
            referencedRelation: "aegis_reports"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      aegis_corrective_events: {
        Row: {
          action_id: string
          actor: string
          id: string
          recorded_at: string
          revision: number
          snapshot: NonNullable<Json>
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action_id: string
          actor: string
          id?: string
          recorded_at?: string
          revision: number
          snapshot: NonNullable<Json>
          tenant_id: string
        }
        Update: {
          action_id?: string
          actor?: string
          id?: string
          recorded_at?: string
          revision?: number
          snapshot?: NonNullable<Json>
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aegis_corrective_events_tenant_id_action_id_fkey"
            columns: ["tenant_id", "action_id"]
            isOneToOne: false
            referencedRelation: "aegis_corrective_actions"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      aegis_field_events: {
        Row: {
          actor: string
          checkpoint_id: string | null
          evidence_class: string
          id: string
          kind: string
          note: string
          operation_id: string
          recorded_at: string
          request_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor?: string
          checkpoint_id?: string | null
          evidence_class?: string
          id?: string
          kind: string
          note?: string
          operation_id: string
          recorded_at?: string
          request_id: string
          tenant_id: string
        }
        Update: {
          actor?: string
          checkpoint_id?: string | null
          evidence_class?: string
          id?: string
          kind?: string
          note?: string
          operation_id?: string
          recorded_at?: string
          request_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aegis_field_events_tenant_id_checkpoint_id_fkey"
            columns: ["tenant_id", "checkpoint_id"]
            isOneToOne: false
            referencedRelation: "aegis_checkpoints"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "aegis_field_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aegis_field_events_tenant_id_operation_id_fkey"
            columns: ["tenant_id", "operation_id"]
            isOneToOne: false
            referencedRelation: "aegis_operations"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      aegis_handover_events: {
        Row: {
          actor: string
          handover_id: string
          id: string
          recorded_at: string
          revision: number
          snapshot: NonNullable<Json>
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor: string
          handover_id: string
          id?: string
          recorded_at?: string
          revision: number
          snapshot: NonNullable<Json>
          tenant_id: string
        }
        Update: {
          actor?: string
          handover_id?: string
          id?: string
          recorded_at?: string
          revision?: number
          snapshot?: NonNullable<Json>
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aegis_handover_events_tenant_id_handover_id_fkey"
            columns: ["tenant_id", "handover_id"]
            isOneToOne: false
            referencedRelation: "aegis_handovers"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      aegis_handovers: {
        Row: {
          created_by: string
          id: string
          incoming_id: string
          outstanding: string
          request_id: string
          response: string
          revision: number
          site_id: string
          stage: string
          summary: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string
          id?: string
          incoming_id: string
          outstanding?: string
          request_id: string
          response?: string
          revision?: number
          site_id: string
          stage?: string
          summary: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_by?: string
          id?: string
          incoming_id?: string
          outstanding?: string
          request_id?: string
          response?: string
          revision?: number
          site_id?: string
          stage?: string
          summary?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "aegis_handovers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aegis_handovers_tenant_id_incoming_id_fkey"
            columns: ["tenant_id", "incoming_id"]
            isOneToOne: false
            referencedRelation: "tenant_members"
            referencedColumns: ["tenant_id", "user_id"]
          },
          {
            foreignKeyName: "aegis_handovers_tenant_id_site_id_fkey"
            columns: ["tenant_id", "site_id"]
            isOneToOne: false
            referencedRelation: "aegis_operations"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      aegis_operation_events: {
        Row: {
          action: string
          actor: string
          created_at: string
          id: string
          operation_id: string
          revision: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor: string
          created_at?: string
          id?: string
          operation_id: string
          revision: number
          tenant_id: string
        }
        Update: {
          action?: string
          actor?: string
          created_at?: string
          id?: string
          operation_id?: string
          revision?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aegis_operation_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aegis_operation_events_tenant_id_operation_id_fkey"
            columns: ["tenant_id", "operation_id"]
            isOneToOne: false
            referencedRelation: "aegis_operations"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      aegis_operations: {
        Row: {
          area: string
          assigned_user_id: string | null
          created_by: string
          details: string
          id: string
          kind: string
          parent_id: string | null
          request_id: string
          revision: number
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area: string
          assigned_user_id?: string | null
          created_by?: string
          details?: string
          id?: string
          kind: string
          parent_id?: string | null
          request_id: string
          revision?: number
          status: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          area?: string
          assigned_user_id?: string | null
          created_by?: string
          details?: string
          id?: string
          kind?: string
          parent_id?: string | null
          request_id?: string
          revision?: number
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "aegis_operations_tenant_id_assigned_user_id_fkey"
            columns: ["tenant_id", "assigned_user_id"]
            isOneToOne: false
            referencedRelation: "tenant_members"
            referencedColumns: ["tenant_id", "user_id"]
          },
          {
            foreignKeyName: "aegis_operations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aegis_operations_tenant_id_parent_id_fkey"
            columns: ["tenant_id", "parent_id"]
            isOneToOne: false
            referencedRelation: "aegis_operations"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      aegis_post_order_receipts: {
        Row: {
          actor: string
          id: string
          order_id: string
          recorded_at: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor?: string
          id?: string
          order_id: string
          recorded_at?: string
          tenant_id: string
        }
        Update: {
          actor?: string
          id?: string
          order_id?: string
          recorded_at?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aegis_post_order_receipts_tenant_id_order_id_fkey"
            columns: ["tenant_id", "order_id"]
            isOneToOne: false
            referencedRelation: "aegis_post_orders"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "aegis_post_order_receipts_tenant_id_order_id_fkey"
            columns: ["tenant_id", "order_id"]
            isOneToOne: false
            referencedRelation: "aegis_post_orders_status"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      aegis_post_orders: {
        Row: {
          content: string
          created_at: string
          created_by: string
          id: string
          request_id: string
          site_id: string
          tenant_id: string
          title: string
          version: number
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          created_by?: string
          id?: string
          request_id: string
          site_id: string
          tenant_id: string
          title: string
          version?: number
        }
        Update: {
          content?: string
          created_at?: string
          created_by?: string
          id?: string
          request_id?: string
          site_id?: string
          tenant_id?: string
          title?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "aegis_post_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aegis_post_orders_tenant_id_site_id_fkey"
            columns: ["tenant_id", "site_id"]
            isOneToOne: false
            referencedRelation: "aegis_operations"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      aegis_report_events: {
        Row: {
          actor: string
          id: string
          recorded_at: string
          report_id: string
          revision: number
          snapshot: NonNullable<Json>
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor: string
          id?: string
          recorded_at?: string
          report_id: string
          revision: number
          snapshot: NonNullable<Json>
          tenant_id: string
        }
        Update: {
          actor?: string
          id?: string
          recorded_at?: string
          report_id?: string
          revision?: number
          snapshot?: NonNullable<Json>
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aegis_report_events_tenant_id_report_id_fkey"
            columns: ["tenant_id", "report_id"]
            isOneToOne: false
            referencedRelation: "aegis_reports"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      aegis_reports: {
        Row: {
          body: string
          checks: NonNullable<Json>
          created_by: string
          id: string
          kind: string
          request_id: string
          review_note: string
          reviewed_by: string | null
          revision: number
          site_id: string
          stage: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          checks?: NonNullable<Json>
          created_by?: string
          id?: string
          kind: string
          request_id: string
          review_note?: string
          reviewed_by?: string | null
          revision?: number
          site_id: string
          stage?: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          checks?: NonNullable<Json>
          created_by?: string
          id?: string
          kind?: string
          request_id?: string
          review_note?: string
          reviewed_by?: string | null
          revision?: number
          site_id?: string
          stage?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "aegis_reports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aegis_reports_tenant_id_site_id_fkey"
            columns: ["tenant_id", "site_id"]
            isOneToOne: false
            referencedRelation: "aegis_operations"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      aegis_resource_events: {
        Row: {
          actor: string
          custodian_id: string | null
          from_stage: string | null
          id: string
          note: string
          previous_custodian_id: string | null
          recorded_at: string
          resource_id: string
          revision: number
          tenant_id: string
          to_stage: string
        }
        ComputedFields: never
        Insert: {
          actor: string
          custodian_id?: string | null
          from_stage?: string | null
          id?: string
          note?: string
          previous_custodian_id?: string | null
          recorded_at?: string
          resource_id: string
          revision: number
          tenant_id: string
          to_stage: string
        }
        Update: {
          actor?: string
          custodian_id?: string | null
          from_stage?: string | null
          id?: string
          note?: string
          previous_custodian_id?: string | null
          recorded_at?: string
          resource_id?: string
          revision?: number
          tenant_id?: string
          to_stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "aegis_resource_events_tenant_id_resource_id_fkey"
            columns: ["tenant_id", "resource_id"]
            isOneToOne: false
            referencedRelation: "aegis_resources"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      aegis_resources: {
        Row: {
          created_by: string
          custodian_id: string | null
          host_ref: string
          id: string
          kind: string
          label: string
          note: string
          request_id: string
          revision: number
          site_id: string
          stage: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string
          custodian_id?: string | null
          host_ref?: string
          id?: string
          kind: string
          label: string
          note?: string
          request_id: string
          revision?: number
          site_id: string
          stage: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_by?: string
          custodian_id?: string | null
          host_ref?: string
          id?: string
          kind?: string
          label?: string
          note?: string
          request_id?: string
          revision?: number
          site_id?: string
          stage?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "aegis_resources_tenant_id_custodian_id_fkey"
            columns: ["tenant_id", "custodian_id"]
            isOneToOne: false
            referencedRelation: "tenant_members"
            referencedColumns: ["tenant_id", "user_id"]
          },
          {
            foreignKeyName: "aegis_resources_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aegis_resources_tenant_id_site_id_fkey"
            columns: ["tenant_id", "site_id"]
            isOneToOne: false
            referencedRelation: "aegis_operations"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      ai_action_proposals: {
        Row: {
          action_key: string
          created_at: string
          executed_at: string | null
          execution_result: NonNullable<Json>
          id: string
          payload: NonNullable<Json>
          product_key: string
          proposed_by: string
          rationale: string
          reviewed_at: string | null
          reviewed_by: string | null
          run_id: string | null
          status: string
          target_id: string | null
          target_type: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action_key: string
          created_at?: string
          executed_at?: string | null
          execution_result?: NonNullable<Json>
          id?: string
          payload?: NonNullable<Json>
          product_key: string
          proposed_by?: string
          rationale: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          run_id?: string | null
          status?: string
          target_id?: string | null
          target_type: string
          tenant_id: string
        }
        Update: {
          action_key?: string
          created_at?: string
          executed_at?: string | null
          execution_result?: NonNullable<Json>
          id?: string
          payload?: NonNullable<Json>
          product_key?: string
          proposed_by?: string
          rationale?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          run_id?: string | null
          status?: string
          target_id?: string | null
          target_type?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_action_proposals_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "ai_action_proposals_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "ai_agent_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_action_proposals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_agent_runs: {
        Row: {
          ai_employee_id: string | null
          completed_at: string | null
          created_at: string
          current_step: number
          goal: string
          id: string
          initiated_by: string | null
          input_version: string | null
          max_steps: number
          model: string | null
          product_key: string
          profile: string
          provider_key: string | null
          result: NonNullable<Json>
          status: string
          tenant_id: string
          token_usage: NonNullable<Json>
          updated_at: string
          use_case_id: string | null
        }
        ComputedFields: never
        Insert: {
          ai_employee_id?: string | null
          completed_at?: string | null
          created_at?: string
          current_step?: number
          goal: string
          id?: string
          initiated_by?: string | null
          input_version?: string | null
          max_steps?: number
          model?: string | null
          product_key: string
          profile: string
          provider_key?: string | null
          result?: NonNullable<Json>
          status?: string
          tenant_id: string
          token_usage?: NonNullable<Json>
          updated_at?: string
          use_case_id?: string | null
        }
        Update: {
          ai_employee_id?: string | null
          completed_at?: string | null
          created_at?: string
          current_step?: number
          goal?: string
          id?: string
          initiated_by?: string | null
          input_version?: string | null
          max_steps?: number
          model?: string | null
          product_key?: string
          profile?: string
          provider_key?: string | null
          result?: NonNullable<Json>
          status?: string
          tenant_id?: string
          token_usage?: NonNullable<Json>
          updated_at?: string
          use_case_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_agent_runs_employee_scope_fk"
            columns: ["ai_employee_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "ai_employees"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "ai_agent_runs_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "ai_agent_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_agent_runs_use_case_id_fkey"
            columns: ["use_case_id"]
            isOneToOne: false
            referencedRelation: "ai_use_cases"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_agent_steps: {
        Row: {
          created_at: string
          id: string
          request: NonNullable<Json>
          response: NonNullable<Json>
          run_id: string
          source_refs: string[]
          status: string
          step_no: number
          step_type: string
          tenant_id: string
          tool_key: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          request?: NonNullable<Json>
          response?: NonNullable<Json>
          run_id: string
          source_refs?: string[]
          status?: string
          step_no: number
          step_type: string
          tenant_id: string
          tool_key?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          request?: NonNullable<Json>
          response?: NonNullable<Json>
          run_id?: string
          source_refs?: string[]
          status?: string
          step_no?: number
          step_type?: string
          tenant_id?: string
          tool_key?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_agent_steps_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "ai_agent_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_agent_steps_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_budgeted_run_reservations: {
        Row: {
          actual_minor: number | null
          created_at: string
          currency: string
          id: string
          idempotency_key: string
          model_key: string
          period_month: string
          product_key: string
          provider_key: string
          provider_receipt_ref: string | null
          rate_version: string
          request_hash: string
          reserved_minor: number
          run_id: string
          settled_at: string | null
          status: string
          tenant_id: string
          use_case_id: string
        }
        ComputedFields: never
        Insert: {
          actual_minor?: number | null
          created_at?: string
          currency: string
          id?: string
          idempotency_key: string
          model_key: string
          period_month: string
          product_key: string
          provider_key: string
          provider_receipt_ref?: string | null
          rate_version: string
          request_hash: string
          reserved_minor: number
          run_id: string
          settled_at?: string | null
          status?: string
          tenant_id: string
          use_case_id: string
        }
        Update: {
          actual_minor?: number | null
          created_at?: string
          currency?: string
          id?: string
          idempotency_key?: string
          model_key?: string
          period_month?: string
          product_key?: string
          provider_key?: string
          provider_receipt_ref?: string | null
          rate_version?: string
          request_hash?: string
          reserved_minor?: number
          run_id?: string
          settled_at?: string | null
          status?: string
          tenant_id?: string
          use_case_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_budgeted_run_reservations_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "ai_budgeted_run_reservations_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: true
            referencedRelation: "ai_agent_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_budgeted_run_reservations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_budgeted_run_reservations_tenant_id_product_key_period__fkey"
            columns: ["tenant_id", "product_key", "period_month", "currency"]
            isOneToOne: false
            referencedRelation: "ai_spend_budgets"
            referencedColumns: [
              "tenant_id",
              "product_key",
              "period_month",
              "currency",
            ]
          },
          {
            foreignKeyName: "ai_budgeted_run_reservations_use_case_id_fkey"
            columns: ["use_case_id"]
            isOneToOne: false
            referencedRelation: "ai_use_cases"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_employee_access_proposals: {
        Row: {
          capability_key: string
          created_at: string
          employee_id: string
          id: string
          product_key: string
          provider_key: string
          rationale: string
          requested_by: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          capability_key: string
          created_at?: string
          employee_id: string
          id?: string
          product_key: string
          provider_key: string
          rationale: string
          requested_by: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          tenant_id: string
        }
        Update: {
          capability_key?: string
          created_at?: string
          employee_id?: string
          id?: string
          product_key?: string
          provider_key?: string
          rationale?: string
          requested_by?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_employee_access_proposals_employee_id_tenant_id_product_fkey"
            columns: ["employee_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "ai_employees"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
        ]
      }
      ai_employee_audit_events: {
        Row: {
          actor_id: string
          created_at: string
          employee_id: string
          event_key: string
          id: string
          note: string | null
          product_key: string
          revision: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          employee_id: string
          event_key: string
          id?: string
          note?: string | null
          product_key: string
          revision?: number
          tenant_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          employee_id?: string
          event_key?: string
          id?: string
          note?: string | null
          product_key?: string
          revision?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_employee_audit_events_employee_id_tenant_id_product_key_fkey"
            columns: ["employee_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "ai_employees"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
        ]
      }
      ai_employee_previews: {
        Row: {
          created_at: string
          created_by: string
          employee_id: string
          id: string
          product_key: string
          result: NonNullable<Json>
          revision: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          employee_id: string
          id?: string
          product_key: string
          result: NonNullable<Json>
          revision: number
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          employee_id?: string
          id?: string
          product_key?: string
          result?: NonNullable<Json>
          revision?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_employee_previews_employee_id_tenant_id_product_key_fkey"
            columns: ["employee_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "ai_employees"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
        ]
      }
      ai_employee_revisions: {
        Row: {
          created_at: string
          created_by: string
          employee_id: string
          product_key: string
          profile: NonNullable<Json>
          revision: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          employee_id: string
          product_key: string
          profile: NonNullable<Json>
          revision: number
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          employee_id?: string
          product_key?: string
          profile?: NonNullable<Json>
          revision?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_employee_revisions_employee_id_tenant_id_product_key_fkey"
            columns: ["employee_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "ai_employees"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
        ]
      }
      ai_employee_task_events: {
        Row: {
          actor_id: string
          created_at: string
          detail: NonNullable<Json>
          employee_id: string
          event_type: string
          id: string
          product_key: string
          task_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          detail?: NonNullable<Json>
          employee_id: string
          event_type: string
          id?: string
          product_key: string
          task_id: string
          tenant_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          detail?: NonNullable<Json>
          employee_id?: string
          event_type?: string
          id?: string
          product_key?: string
          task_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_employee_task_events_employee_id_tenant_id_product_key_fkey"
            columns: ["employee_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "ai_employees"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "ai_employee_task_events_task_id_tenant_id_product_key_fkey"
            columns: ["task_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "ai_employee_tasks"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
        ]
      }
      ai_employee_tasks: {
        Row: {
          acceptance_criteria: string
          created_at: string
          created_by: string
          employee_id: string
          employee_revision: number
          id: string
          last_edited_by: string
          objective: string
          output_spec: string
          product_key: string
          proposed_trigger: NonNullable<Json>
          request_key: string
          requested_capabilities: string[]
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acceptance_criteria: string
          created_at?: string
          created_by: string
          employee_id: string
          employee_revision?: number
          id?: string
          last_edited_by: string
          objective: string
          output_spec: string
          product_key: string
          proposed_trigger?: NonNullable<Json>
          request_key: string
          requested_capabilities?: string[]
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          acceptance_criteria?: string
          created_at?: string
          created_by?: string
          employee_id?: string
          employee_revision?: number
          id?: string
          last_edited_by?: string
          objective?: string
          output_spec?: string
          product_key?: string
          proposed_trigger?: NonNullable<Json>
          request_key?: string
          requested_capabilities?: string[]
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_employee_tasks_employee_id_tenant_id_product_key_fkey"
            columns: ["employee_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "ai_employees"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
        ]
      }
      ai_employees: {
        Row: {
          blueprint_key: string
          created_at: string
          created_by: string
          display_name: string
          id: string
          last_edited_by: string
          product_key: string
          profile: NonNullable<Json>
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          role_title: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          blueprint_key: string
          created_at?: string
          created_by: string
          display_name: string
          id?: string
          last_edited_by: string
          product_key: string
          profile?: NonNullable<Json>
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          role_title: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          blueprint_key?: string
          created_at?: string
          created_by?: string
          display_name?: string
          id?: string
          last_edited_by?: string
          product_key?: string
          profile?: NonNullable<Json>
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          role_title?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_employees_tenant_id_product_key_fkey"
            columns: ["tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "tenant_products"
            referencedColumns: ["tenant_id", "product_key"]
          },
        ]
      }
      ai_reviewed_model_rates: {
        Row: {
          cached_input_minor_per_million: number | null
          currency: string
          evaluation_passed: boolean
          evidence_url: string
          input_minor_per_million: number
          metadata: NonNullable<Json>
          minimum_risk_grade: string
          model_key: string
          output_minor_per_million: number
          provider_key: string
          rate_version: string
          status: string
          supported_regions: string[]
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          cached_input_minor_per_million?: number | null
          currency: string
          evaluation_passed?: boolean
          evidence_url: string
          input_minor_per_million: number
          metadata?: NonNullable<Json>
          minimum_risk_grade: string
          model_key: string
          output_minor_per_million: number
          provider_key: string
          rate_version: string
          status?: string
          supported_regions?: string[]
          verified_at: string
        }
        Update: {
          cached_input_minor_per_million?: number | null
          currency?: string
          evaluation_passed?: boolean
          evidence_url?: string
          input_minor_per_million?: number
          metadata?: NonNullable<Json>
          minimum_risk_grade?: string
          model_key?: string
          output_minor_per_million?: number
          provider_key?: string
          rate_version?: string
          status?: string
          supported_regions?: string[]
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_reviewed_model_rates_provider_key_fkey"
            columns: ["provider_key"]
            isOneToOne: false
            referencedRelation: "provider_catalogue"
            referencedColumns: ["provider_key"]
          },
        ]
      }
      ai_spend_budgets: {
        Row: {
          currency: string
          limit_minor: number
          period_month: string
          product_key: string
          reserved_minor: number
          spent_minor: number
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          currency: string
          limit_minor: number
          period_month: string
          product_key: string
          reserved_minor?: number
          spent_minor?: number
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          currency?: string
          limit_minor?: number
          period_month?: string
          product_key?: string
          reserved_minor?: number
          spent_minor?: number
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_spend_budgets_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "ai_spend_budgets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_use_cases: {
        Row: {
          allowed_tools: string[]
          approved_at: string | null
          approved_by: string | null
          assessment: NonNullable<Json>
          budget_currency: string | null
          created_at: string
          data_classes: string[]
          evidence_refs: string[]
          id: string
          monthly_budget_minor: number | null
          name: string
          owner_user_id: string | null
          product_key: string
          provider_route: NonNullable<Json>
          purpose: string
          revision: number
          risk_level: string
          status: string
          tenant_id: string
          updated_at: string
          use_case_key: string
        }
        ComputedFields: never
        Insert: {
          allowed_tools?: string[]
          approved_at?: string | null
          approved_by?: string | null
          assessment?: NonNullable<Json>
          budget_currency?: string | null
          created_at?: string
          data_classes?: string[]
          evidence_refs?: string[]
          id?: string
          monthly_budget_minor?: number | null
          name: string
          owner_user_id?: string | null
          product_key: string
          provider_route?: NonNullable<Json>
          purpose: string
          revision?: number
          risk_level?: string
          status?: string
          tenant_id: string
          updated_at?: string
          use_case_key: string
        }
        Update: {
          allowed_tools?: string[]
          approved_at?: string | null
          approved_by?: string | null
          assessment?: NonNullable<Json>
          budget_currency?: string | null
          created_at?: string
          data_classes?: string[]
          evidence_refs?: string[]
          id?: string
          monthly_budget_minor?: number | null
          name?: string
          owner_user_id?: string | null
          product_key?: string
          provider_route?: NonNullable<Json>
          purpose?: string
          revision?: number
          risk_level?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          use_case_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_use_cases_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "ai_use_cases_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_workforce_shadow_events: {
        Row: {
          actor_id: string
          created_at: string
          event_key: string
          id: string
          note: string | null
          product_key: string
          revision: number
          team_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          event_key: string
          id?: string
          note?: string | null
          product_key: string
          revision: number
          team_id: string
          tenant_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          event_key?: string
          id?: string
          note?: string | null
          product_key?: string
          revision?: number
          team_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_workforce_shadow_events_team_id_tenant_id_product_key_fkey"
            columns: ["team_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "ai_workforce_shadow_teams"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
        ]
      }
      ai_workforce_shadow_steps: {
        Row: {
          created_at: string
          employee_id: string
          execution_mode: string
          expected_output: string
          instructions: string
          position: number
          product_key: string
          step_role: string
          team_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          execution_mode?: string
          expected_output: string
          instructions: string
          position: number
          product_key: string
          step_role: string
          team_id: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          execution_mode?: string
          expected_output?: string
          instructions?: string
          position?: number
          product_key?: string
          step_role?: string
          team_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_workforce_shadow_steps_employee_id_tenant_id_product_ke_fkey"
            columns: ["employee_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "ai_employees"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "ai_workforce_shadow_steps_team_id_tenant_id_product_key_fkey"
            columns: ["team_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "ai_workforce_shadow_teams"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
        ]
      }
      ai_workforce_shadow_teams: {
        Row: {
          created_at: string
          created_by: string
          id: string
          last_edited_by: string
          mission_purpose: string
          product_key: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          status: string
          team_name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          last_edited_by: string
          mission_purpose: string
          product_key: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          status?: string
          team_name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          last_edited_by?: string
          mission_purpose?: string
          product_key?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          status?: string
          team_name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_workforce_shadow_teams_tenant_id_product_key_fkey"
            columns: ["tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "tenant_products"
            referencedColumns: ["tenant_id", "product_key"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor: string | null
          created_at: string
          entity: string | null
          entity_id: string | null
          id: string
          payload: Json | null
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          created_at?: string
          entity?: string | null
          entity_id?: string | null
          id?: string
          payload?: Json | null
          tenant_id?: string | null
        }
        Update: {
          action?: string
          actor?: string | null
          created_at?: string
          entity?: string | null
          entity_id?: string | null
          id?: string
          payload?: Json | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_approvals: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          expires_at: string | null
          id: string
          node_id: string
          requested_from_role: string | null
          run_id: string
          status: string
          tenant_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          expires_at?: string | null
          id?: string
          node_id: string
          requested_from_role?: string | null
          run_id: string
          status?: string
          tenant_id: string
          title: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          expires_at?: string | null
          id?: string
          node_id?: string
          requested_from_role?: string | null
          run_id?: string
          status?: string
          tenant_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_approvals_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "automation_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_approvals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_runs: {
        Row: {
          completed_at: string | null
          context: NonNullable<Json>
          created_at: string
          current_node_id: string | null
          error: string | null
          event_id: string | null
          id: string
          started_at: string | null
          status: string
          tenant_id: string
          updated_at: string
          workflow_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          context?: NonNullable<Json>
          created_at?: string
          current_node_id?: string | null
          error?: string | null
          event_id?: string | null
          id?: string
          started_at?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
          workflow_id: string
        }
        Update: {
          completed_at?: string | null
          context?: NonNullable<Json>
          created_at?: string
          current_node_id?: string | null
          error?: string | null
          event_id?: string | null
          id?: string
          started_at?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
          workflow_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_runs_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "platform_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_runs_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "automation_workflows"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_workflows: {
        Row: {
          active_version: number
          created_at: string
          created_by: string | null
          definition: NonNullable<Json>
          description: string | null
          id: string
          name: string
          product_key: string | null
          status: string
          tenant_id: string
          trigger_event: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_version?: number
          created_at?: string
          created_by?: string | null
          definition?: NonNullable<Json>
          description?: string | null
          id?: string
          name: string
          product_key?: string | null
          status?: string
          tenant_id: string
          trigger_event: string
          updated_at?: string
        }
        Update: {
          active_version?: number
          created_at?: string
          created_by?: string | null
          definition?: NonNullable<Json>
          description?: string | null
          id?: string
          name?: string
          product_key?: string | null
          status?: string
          tenant_id?: string
          trigger_event?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_workflows_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "automation_workflows_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      bi_powerbi_connections: {
        Row: {
          config_revision: string
          expires_at: string | null
          generation: string
          tenant_id: string
          token_encrypted: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          config_revision: string
          expires_at?: string | null
          generation: string
          tenant_id: string
          token_encrypted?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          config_revision?: string
          expires_at?: string | null
          generation?: string
          tenant_id?: string
          token_encrypted?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bi_powerbi_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      bi_powerbi_oauth_states: {
        Row: {
          config_revision: string
          created_at: string
          expires_at: string
          generation: string
          run_id: string
          state_hash: string
          tenant_id: string
          user_id: string
          verifier_encrypted: string
        }
        ComputedFields: never
        Insert: {
          config_revision: string
          created_at?: string
          expires_at: string
          generation: string
          run_id: string
          state_hash: string
          tenant_id: string
          user_id: string
          verifier_encrypted: string
        }
        Update: {
          config_revision?: string
          created_at?: string
          expires_at?: string
          generation?: string
          run_id?: string
          state_hash?: string
          tenant_id?: string
          user_id?: string
          verifier_encrypted?: string
        }
        Relationships: [
          {
            foreignKeyName: "bi_powerbi_oauth_run_fk"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "bi_powerbi_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bi_powerbi_oauth_states_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      bi_powerbi_runs: {
        Row: {
          action: string
          completed_at: string | null
          created_at: string
          error_code: string | null
          id: string
          model_key: string | null
          provider_request_id: string | null
          query_hash: string | null
          request_hash: string | null
          status: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          id?: string
          model_key?: string | null
          provider_request_id?: string | null
          query_hash?: string | null
          request_hash?: string | null
          status?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          action?: string
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          id?: string
          model_key?: string | null
          provider_request_id?: string | null
          query_hash?: string | null
          request_hash?: string | null
          status?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bi_powerbi_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      blueprint_products: {
        Row: {
          blueprint_key: string
          config: NonNullable<Json>
          product_key: string
          required: boolean
        }
        ComputedFields: never
        Insert: {
          blueprint_key: string
          config?: NonNullable<Json>
          product_key: string
          required?: boolean
        }
        Update: {
          blueprint_key?: string
          config?: NonNullable<Json>
          product_key?: string
          required?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "blueprint_products_blueprint_key_fkey"
            columns: ["blueprint_key"]
            isOneToOne: false
            referencedRelation: "tenant_blueprints"
            referencedColumns: ["blueprint_key"]
          },
          {
            foreignKeyName: "blueprint_products_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
        ]
      }
      blueprint_services: {
        Row: {
          blueprint_key: string
          config: NonNullable<Json>
          required: boolean
          service_key: string
        }
        ComputedFields: never
        Insert: {
          blueprint_key: string
          config?: NonNullable<Json>
          required?: boolean
          service_key: string
        }
        Update: {
          blueprint_key?: string
          config?: NonNullable<Json>
          required?: boolean
          service_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "blueprint_services_blueprint_key_fkey"
            columns: ["blueprint_key"]
            isOneToOne: false
            referencedRelation: "tenant_blueprints"
            referencedColumns: ["blueprint_key"]
          },
          {
            foreignKeyName: "blueprint_services_service_key_fkey"
            columns: ["service_key"]
            isOneToOne: false
            referencedRelation: "service_catalogue"
            referencedColumns: ["service_key"]
          },
        ]
      }
      cases: {
        Row: {
          assignee: string | null
          conversation_id: string | null
          created_at: string
          id: string
          priority: string
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee?: string | null
          conversation_id?: string | null
          created_at?: string
          id?: string
          priority?: string
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          assignee?: string | null
          conversation_id?: string | null
          created_at?: string
          id?: string
          priority?: string
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cases_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cases_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      communication_events: {
        Row: {
          attempts: number
          created_at: string
          direction: string
          event_type: string
          external_tenant_id: string
          id: string
          last_error: string | null
          message: Json | null
          metadata: NonNullable<Json>
          product_key: string
          recipient: Json | null
          scope_id: string
          source_event_id: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          direction: string
          event_type: string
          external_tenant_id: string
          id?: string
          last_error?: string | null
          message?: Json | null
          metadata?: NonNullable<Json>
          product_key: string
          recipient?: Json | null
          scope_id: string
          source_event_id: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          direction?: string
          event_type?: string
          external_tenant_id?: string
          id?: string
          last_error?: string | null
          message?: Json | null
          metadata?: NonNullable<Json>
          product_key?: string
          recipient?: Json | null
          scope_id?: string
          source_event_id?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "communication_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      connect_claims: {
        Row: {
          consumer: string
          event_id: string
          expires_at: string
          token: string
        }
        ComputedFields: never
        Insert: {
          consumer: string
          event_id: string
          expires_at: string
          token?: string
        }
        Update: {
          consumer?: string
          event_id?: string
          expires_at?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "connect_claims_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "communication_events"
            referencedColumns: ["id"]
          },
        ]
      }
      connect_daily_usage: {
        Row: {
          attempts: number
          external_tenant_id: string
          product_key: string
          tenant_id: string
          usage_day: string
        }
        ComputedFields: never
        Insert: {
          attempts: number
          external_tenant_id: string
          product_key: string
          tenant_id: string
          usage_day: string
        }
        Update: {
          attempts?: number
          external_tenant_id?: string
          product_key?: string
          tenant_id?: string
          usage_day?: string
        }
        Relationships: [
          {
            foreignKeyName: "connect_daily_usage_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      connect_permissions: {
        Row: {
          channel_id: string
          command_at: string | null
          contact_id: string
          last_inbound: string
          stopped: boolean
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          command_at?: string | null
          contact_id: string
          last_inbound: string
          stopped?: boolean
        }
        Update: {
          channel_id?: string
          command_at?: string | null
          contact_id?: string
          last_inbound?: string
          stopped?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "connect_permissions_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_channel_status"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connect_permissions_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connect_permissions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      connect_receipts: {
        Row: {
          channel_id: string
          delivery: string
          provider_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          delivery: string
          provider_id: string
          updated_at?: string
        }
        Update: {
          channel_id?: string
          delivery?: string
          provider_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "connect_receipts_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_channel_status"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connect_receipts_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_channels"
            referencedColumns: ["id"]
          },
        ]
      }
      connect_service_journal: {
        Row: {
          binding_id: string
          digest: string
          event_id: string
          external_id: string
          kind: string
          product: string
          recorded_at: string
          revision: number
          scope_id: string
          sender_hash: string
          session_id: string
          snapshot: NonNullable<Json>
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          binding_id: string
          digest: string
          event_id: string
          external_id: string
          kind: string
          product: string
          recorded_at?: string
          revision: number
          scope_id: string
          sender_hash: string
          session_id: string
          snapshot: NonNullable<Json>
          tenant_id: string
        }
        Update: {
          binding_id?: string
          digest?: string
          event_id?: string
          external_id?: string
          kind?: string
          product?: string
          recorded_at?: string
          revision?: number
          scope_id?: string
          sender_hash?: string
          session_id?: string
          snapshot?: NonNullable<Json>
          tenant_id?: string
        }
        Relationships: []
      }
      connect_staff_access: {
        Row: {
          channel_id: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          tenant_id: string
          user_id: string
        }
        Update: {
          channel_id?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "connect_staff_access_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_channel_status"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connect_staff_access_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connect_staff_access_tenant_id_user_id_fkey"
            columns: ["tenant_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tenant_members"
            referencedColumns: ["tenant_id", "user_id"]
          },
        ]
      }
      connect_template_grants: {
        Row: {
          channel_id: string
          contact_id: string
          evidence_ref: string
          expires_at: string
          language: string
          purpose: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          contact_id: string
          evidence_ref: string
          expires_at: string
          language: string
          purpose: string
          template_name: string
        }
        Update: {
          channel_id?: string
          contact_id?: string
          evidence_ref?: string
          expires_at?: string
          language?: string
          purpose?: string
          template_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "connect_template_grants_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_channel_status"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connect_template_grants_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connect_template_grants_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          consent_marketing: boolean | null
          created_at: string
          display_name: string | null
          id: string
          locale: string | null
          tenant_id: string
          updated_at: string
          wa_id: string
        }
        ComputedFields: never
        Insert: {
          consent_marketing?: boolean | null
          created_at?: string
          display_name?: string | null
          id?: string
          locale?: string | null
          tenant_id: string
          updated_at?: string
          wa_id: string
        }
        Update: {
          consent_marketing?: boolean | null
          created_at?: string
          display_name?: string | null
          id?: string
          locale?: string | null
          tenant_id?: string
          updated_at?: string
          wa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          assignee: string | null
          channel_id: string | null
          contact_id: string
          created_at: string
          id: string
          last_inbound_at: string | null
          last_message_at: string
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          assignee?: string | null
          channel_id?: string | null
          contact_id: string
          created_at?: string
          id?: string
          last_inbound_at?: string | null
          last_message_at?: string
          status?: string
          tenant_id: string
        }
        Update: {
          assignee?: string | null
          channel_id?: string | null
          contact_id?: string
          created_at?: string
          id?: string
          last_inbound_at?: string | null
          last_message_at?: string
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_channel_status"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      creative_assets: {
        Row: {
          asset_type: string
          brief_id: string
          channel: string
          created_at: string
          evidence_refs: NonNullable<Json>
          id: string
          locale: string
          model_run_id: string | null
          product_key: string | null
          published_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          source_asset_refs: string[]
          status: string
          tenant_id: string
          updated_at: string
          uri: string
          variant_key: string | null
        }
        ComputedFields: never
        Insert: {
          asset_type: string
          brief_id: string
          channel: string
          created_at?: string
          evidence_refs?: NonNullable<Json>
          id?: string
          locale: string
          model_run_id?: string | null
          product_key?: string | null
          published_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          source_asset_refs?: string[]
          status?: string
          tenant_id: string
          updated_at?: string
          uri: string
          variant_key?: string | null
        }
        Update: {
          asset_type?: string
          brief_id?: string
          channel?: string
          created_at?: string
          evidence_refs?: NonNullable<Json>
          id?: string
          locale?: string
          model_run_id?: string | null
          product_key?: string | null
          published_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          source_asset_refs?: string[]
          status?: string
          tenant_id?: string
          updated_at?: string
          uri?: string
          variant_key?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "creative_assets_brief_id_fkey"
            columns: ["brief_id"]
            isOneToOne: false
            referencedRelation: "creative_briefs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creative_assets_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "creative_assets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      creative_brand_kits: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          asset_refs: string[]
          banned_terms: string[]
          brand_key: string
          colours: string[]
          created_at: string
          fonts: string[]
          id: string
          locale: string | null
          logos: string[]
          name: string
          product_key: string | null
          region_key: string | null
          required_disclaimers: string[]
          revision: number
          status: string
          tenant_id: string
          tone: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          asset_refs?: string[]
          banned_terms?: string[]
          brand_key?: string
          colours?: string[]
          created_at?: string
          fonts?: string[]
          id?: string
          locale?: string | null
          logos?: string[]
          name: string
          product_key?: string | null
          region_key?: string | null
          required_disclaimers?: string[]
          revision?: number
          status?: string
          tenant_id: string
          tone?: string[]
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          asset_refs?: string[]
          banned_terms?: string[]
          brand_key?: string
          colours?: string[]
          created_at?: string
          fonts?: string[]
          id?: string
          locale?: string | null
          logos?: string[]
          name?: string
          product_key?: string | null
          region_key?: string | null
          required_disclaimers?: string[]
          revision?: number
          status?: string
          tenant_id?: string
          tone?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "creative_brand_kits_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "creative_brand_kits_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      creative_briefs: {
        Row: {
          asset_types: string[]
          audience: string
          brand_kit_id: string | null
          call_to_action: string | null
          campaign_id: string | null
          campaign_ref: string | null
          channels: string[]
          created_at: string
          created_by: string | null
          due_at: string | null
          id: string
          message: string
          objective: string
          offer: string | null
          product_key: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_types?: string[]
          audience: string
          brand_kit_id?: string | null
          call_to_action?: string | null
          campaign_id?: string | null
          campaign_ref?: string | null
          channels?: string[]
          created_at?: string
          created_by?: string | null
          due_at?: string | null
          id?: string
          message: string
          objective: string
          offer?: string | null
          product_key?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          asset_types?: string[]
          audience?: string
          brand_kit_id?: string | null
          call_to_action?: string | null
          campaign_id?: string | null
          campaign_ref?: string | null
          channels?: string[]
          created_at?: string
          created_by?: string | null
          due_at?: string | null
          id?: string
          message?: string
          objective?: string
          offer?: string | null
          product_key?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "creative_briefs_brand_kit_id_fkey"
            columns: ["brand_kit_id"]
            isOneToOne: false
            referencedRelation: "creative_brand_kits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creative_briefs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creative_briefs_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "creative_briefs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      creative_localisation_jobs: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          output_asset_id: string | null
          product_key: string | null
          requirements: NonNullable<Json>
          reviewed_by: string | null
          source_asset_id: string
          status: string
          target_channel: string | null
          target_locale: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          output_asset_id?: string | null
          product_key?: string | null
          requirements?: NonNullable<Json>
          reviewed_by?: string | null
          source_asset_id: string
          status?: string
          target_channel?: string | null
          target_locale: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          output_asset_id?: string | null
          product_key?: string | null
          requirements?: NonNullable<Json>
          reviewed_by?: string | null
          source_asset_id?: string
          status?: string
          target_channel?: string | null
          target_locale?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "creative_localisation_jobs_output_asset_id_fkey"
            columns: ["output_asset_id"]
            isOneToOne: false
            referencedRelation: "creative_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creative_localisation_jobs_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "creative_localisation_jobs_source_asset_id_fkey"
            columns: ["source_asset_id"]
            isOneToOne: false
            referencedRelation: "creative_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creative_localisation_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      creative_social_review: {
        Row: {
          author: string
          brief: string
          caption: string
          channel: string
          cover: string | null
          created_at: string
          day: string
          id: string
          kind: string
          kit: string
          reason: string | null
          reviewed_at: string | null
          reviewer: string | null
          snapshot: NonNullable<Json>
          state: string
          tenant_id: string
          thread_ref: string
          video: string | null
        }
        ComputedFields: never
        Insert: {
          author: string
          brief: string
          caption: string
          channel: string
          cover?: string | null
          created_at?: string
          day: string
          id?: string
          kind: string
          kit: string
          reason?: string | null
          reviewed_at?: string | null
          reviewer?: string | null
          snapshot: NonNullable<Json>
          state?: string
          tenant_id: string
          thread_ref?: string
          video?: string | null
        }
        Update: {
          author?: string
          brief?: string
          caption?: string
          channel?: string
          cover?: string | null
          created_at?: string
          day?: string
          id?: string
          kind?: string
          kit?: string
          reason?: string | null
          reviewed_at?: string | null
          reviewer?: string | null
          snapshot?: NonNullable<Json>
          state?: string
          tenant_id?: string
          thread_ref?: string
          video?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "creative_social_review_brief_fkey"
            columns: ["brief"]
            isOneToOne: false
            referencedRelation: "creative_briefs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creative_social_review_kit_fkey"
            columns: ["kit"]
            isOneToOne: false
            referencedRelation: "creative_brand_kits"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_activities: {
        Row: {
          activity_type: string
          actor_user_id: string | null
          case_id: string | null
          company_id: string | null
          conversation_id: string | null
          created_at: string
          external_ref: string | null
          id: string
          lead_id: string | null
          metadata: NonNullable<Json>
          occurred_at: string
          opportunity_id: string | null
          person_id: string | null
          source_product_key: string | null
          summary: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          activity_type: string
          actor_user_id?: string | null
          case_id?: string | null
          company_id?: string | null
          conversation_id?: string | null
          created_at?: string
          external_ref?: string | null
          id?: string
          lead_id?: string | null
          metadata?: NonNullable<Json>
          occurred_at?: string
          opportunity_id?: string | null
          person_id?: string | null
          source_product_key?: string | null
          summary: string
          tenant_id: string
        }
        Update: {
          activity_type?: string
          actor_user_id?: string | null
          case_id?: string | null
          company_id?: string | null
          conversation_id?: string | null
          created_at?: string
          external_ref?: string | null
          id?: string
          lead_id?: string | null
          metadata?: NonNullable<Json>
          occurred_at?: string
          opportunity_id?: string | null
          person_id?: string | null
          source_product_key?: string | null
          summary?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_activities_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_activities_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_activities_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "crm_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_activities_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "crm_opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_activities_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "crm_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_activities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_companies: {
        Row: {
          created_at: string
          external_ref: string | null
          id: string
          industry: string | null
          legal_name: string | null
          metadata: NonNullable<Json>
          name: string
          owner_user_id: string | null
          source_product_key: string | null
          status: string
          tenant_id: string
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_ref?: string | null
          id?: string
          industry?: string | null
          legal_name?: string | null
          metadata?: NonNullable<Json>
          name: string
          owner_user_id?: string | null
          source_product_key?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
          website?: string | null
        }
        Update: {
          created_at?: string
          external_ref?: string | null
          id?: string
          industry?: string | null
          legal_name?: string | null
          metadata?: NonNullable<Json>
          name?: string
          owner_user_id?: string | null
          source_product_key?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_companies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_leads: {
        Row: {
          company_id: string | null
          converted_opportunity_id: string | null
          created_at: string
          external_ref: string | null
          id: string
          metadata: NonNullable<Json>
          owner_user_id: string | null
          person_id: string | null
          score: number | null
          source: string | null
          source_product_key: string | null
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          converted_opportunity_id?: string | null
          created_at?: string
          external_ref?: string | null
          id?: string
          metadata?: NonNullable<Json>
          owner_user_id?: string | null
          person_id?: string | null
          score?: number | null
          source?: string | null
          source_product_key?: string | null
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          converted_opportunity_id?: string | null
          created_at?: string
          external_ref?: string | null
          id?: string
          metadata?: NonNullable<Json>
          owner_user_id?: string | null
          person_id?: string | null
          score?: number | null
          source?: string | null
          source_product_key?: string | null
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_leads_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_leads_converted_opportunity_id_fkey"
            columns: ["converted_opportunity_id"]
            isOneToOne: false
            referencedRelation: "crm_opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_leads_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "crm_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_leads_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_opportunities: {
        Row: {
          amount: number | null
          company_id: string | null
          created_at: string
          currency: string | null
          expected_close_at: string | null
          external_ref: string | null
          id: string
          metadata: NonNullable<Json>
          owner_user_id: string | null
          person_id: string | null
          pipeline_id: string
          probability_percent: number | null
          source_product_key: string | null
          stage_id: string
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          company_id?: string | null
          created_at?: string
          currency?: string | null
          expected_close_at?: string | null
          external_ref?: string | null
          id?: string
          metadata?: NonNullable<Json>
          owner_user_id?: string | null
          person_id?: string | null
          pipeline_id: string
          probability_percent?: number | null
          source_product_key?: string | null
          stage_id: string
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          amount?: number | null
          company_id?: string | null
          created_at?: string
          currency?: string | null
          expected_close_at?: string | null
          external_ref?: string | null
          id?: string
          metadata?: NonNullable<Json>
          owner_user_id?: string | null
          person_id?: string | null
          pipeline_id?: string
          probability_percent?: number | null
          source_product_key?: string | null
          stage_id?: string
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_opportunities_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_opportunities_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "crm_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_opportunities_pipeline_id_fkey"
            columns: ["pipeline_id"]
            isOneToOne: false
            referencedRelation: "crm_pipelines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_opportunities_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "crm_pipeline_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_opportunities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_people: {
        Row: {
          channel_preferences: NonNullable<Json>
          company_id: string | null
          created_at: string
          display_name: string
          email: string | null
          external_ref: string | null
          first_name: string | null
          id: string
          last_name: string | null
          lifecycle_stage: string
          locale: string | null
          marketing_consent: boolean
          metadata: NonNullable<Json>
          owner_user_id: string | null
          phone_e164: string | null
          source_product_key: string | null
          tags: string[]
          tenant_id: string
          updated_at: string
          whatsapp_contact_id: string | null
        }
        ComputedFields: never
        Insert: {
          channel_preferences?: NonNullable<Json>
          company_id?: string | null
          created_at?: string
          display_name: string
          email?: string | null
          external_ref?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          lifecycle_stage?: string
          locale?: string | null
          marketing_consent?: boolean
          metadata?: NonNullable<Json>
          owner_user_id?: string | null
          phone_e164?: string | null
          source_product_key?: string | null
          tags?: string[]
          tenant_id: string
          updated_at?: string
          whatsapp_contact_id?: string | null
        }
        Update: {
          channel_preferences?: NonNullable<Json>
          company_id?: string | null
          created_at?: string
          display_name?: string
          email?: string | null
          external_ref?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          lifecycle_stage?: string
          locale?: string | null
          marketing_consent?: boolean
          metadata?: NonNullable<Json>
          owner_user_id?: string | null
          phone_e164?: string | null
          source_product_key?: string | null
          tags?: string[]
          tenant_id?: string
          updated_at?: string
          whatsapp_contact_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_people_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_people_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_people_whatsapp_contact_id_fkey"
            columns: ["whatsapp_contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_pipeline_stages: {
        Row: {
          created_at: string
          id: string
          is_closed_lost: boolean
          is_closed_won: boolean
          name: string
          pipeline_id: string
          position: number
          probability_percent: number
          stage_key: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_closed_lost?: boolean
          is_closed_won?: boolean
          name: string
          pipeline_id: string
          position?: number
          probability_percent?: number
          stage_key: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_closed_lost?: boolean
          is_closed_won?: boolean
          name?: string
          pipeline_id?: string
          position?: number
          probability_percent?: number
          stage_key?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_pipeline_stages_pipeline_id_fkey"
            columns: ["pipeline_id"]
            isOneToOne: false
            referencedRelation: "crm_pipelines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_pipeline_stages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_pipelines: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          is_default: boolean
          kind: string
          name: string
          pipeline_key: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          is_default?: boolean
          kind?: string
          name: string
          pipeline_key: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          is_default?: boolean
          kind?: string
          name?: string
          pipeline_key?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_pipelines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_tasks: {
        Row: {
          assignee_user_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_at: string | null
          external_ref: string | null
          id: string
          metadata: NonNullable<Json>
          priority: string
          related_id: string | null
          related_type: string | null
          source_product_key: string | null
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_user_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          external_ref?: string | null
          id?: string
          metadata?: NonNullable<Json>
          priority?: string
          related_id?: string | null
          related_type?: string | null
          source_product_key?: string | null
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          assignee_user_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          external_ref?: string | null
          id?: string
          metadata?: NonNullable<Json>
          priority?: string
          related_id?: string | null
          related_type?: string | null
          source_product_key?: string | null
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_tasks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_journeys: {
        Row: {
          created_at: string
          definition: NonNullable<Json>
          id: string
          name: string
          product_key: string | null
          status: string
          tenant_id: string
          trigger_event: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          definition?: NonNullable<Json>
          id?: string
          name: string
          product_key?: string | null
          status?: string
          tenant_id: string
          trigger_event: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          definition?: NonNullable<Json>
          id?: string
          name?: string
          product_key?: string | null
          status?: string
          tenant_id?: string
          trigger_event?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_journeys_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "customer_journeys_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_portal_users: {
        Row: {
          created_at: string
          permissions: string[]
          person_id: string | null
          product_key: string
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          permissions?: string[]
          person_id?: string | null
          product_key: string
          status?: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          permissions?: string[]
          person_id?: string | null
          product_key?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_portal_users_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "crm_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_portal_users_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "customer_portal_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      dishbee_factory_binding_attempts: {
        Row: {
          accepted_at: string | null
          connection_id: string
          control_plane_hash: string
          control_plane_suffix: string
          created_at: string
          external_tenant_id: string
          location_mappings: NonNullable<Json>
          provisioning_job_id: string
          receipt: Json | null
          runtime_credential_id: string
          runtime_key_id: string
          state: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          connection_id: string
          control_plane_hash: string
          control_plane_suffix: string
          created_at?: string
          external_tenant_id: string
          location_mappings: NonNullable<Json>
          provisioning_job_id: string
          receipt?: Json | null
          runtime_credential_id: string
          runtime_key_id: string
          state?: string
          tenant_id: string
        }
        Update: {
          accepted_at?: string | null
          connection_id?: string
          control_plane_hash?: string
          control_plane_suffix?: string
          created_at?: string
          external_tenant_id?: string
          location_mappings?: NonNullable<Json>
          provisioning_job_id?: string
          receipt?: Json | null
          runtime_credential_id?: string
          runtime_key_id?: string
          state?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dishbee_factory_binding_attempts_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: true
            referencedRelation: "product_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dishbee_factory_binding_attempts_provisioning_job_id_fkey"
            columns: ["provisioning_job_id"]
            isOneToOne: false
            referencedRelation: "provisioning_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dishbee_factory_binding_attempts_runtime_credential_id_fkey"
            columns: ["runtime_credential_id"]
            isOneToOne: false
            referencedRelation: "platform_service_credentials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dishbee_factory_binding_attempts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      dispatch_agents: {
        Row: {
          agent_role: string
          capacity: number | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          name: string
          phone: string | null
          product_key: string
          skills: string[]
          status: string
          tenant_id: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          agent_role?: string
          capacity?: number | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          name: string
          phone?: string | null
          product_key: string
          skills?: string[]
          status?: string
          tenant_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          agent_role?: string
          capacity?: number | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          name?: string
          phone?: string | null
          product_key?: string
          skills?: string[]
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dispatch_agents_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "dispatch_agents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      dispatch_exceptions: {
        Row: {
          assigned_to: string | null
          breach_key: string | null
          created_at: string
          detail: NonNullable<Json>
          exception_type: string
          external_job_id: string | null
          id: string
          job_id: string | null
          opened_at: string
          product_key: string | null
          resolved_at: string | null
          review_note: string | null
          reviewed_by: string | null
          severity: string
          sla_policy_id: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          breach_key?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          exception_type: string
          external_job_id?: string | null
          id?: string
          job_id?: string | null
          opened_at?: string
          product_key?: string | null
          resolved_at?: string | null
          review_note?: string | null
          reviewed_by?: string | null
          severity?: string
          sla_policy_id?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          breach_key?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          exception_type?: string
          external_job_id?: string | null
          id?: string
          job_id?: string | null
          opened_at?: string
          product_key?: string | null
          resolved_at?: string | null
          review_note?: string | null
          reviewed_by?: string | null
          severity?: string
          sla_policy_id?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dispatch_exceptions_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "dispatch_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispatch_exceptions_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "dispatch_exceptions_sla_policy_id_fkey"
            columns: ["sla_policy_id"]
            isOneToOne: false
            referencedRelation: "dispatch_sla_policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispatch_exceptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      dispatch_jobs: {
        Row: {
          assigned_agent_id: string | null
          assigned_vehicle_id: string | null
          capacity_demand: number | null
          created_at: string
          external_ref: string | null
          id: string
          job_type: string
          location_id: string | null
          metadata: NonNullable<Json>
          priority: string
          product_key: string
          required_skills: string[]
          required_vehicle_types: string[]
          scheduled_at: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_agent_id?: string | null
          assigned_vehicle_id?: string | null
          capacity_demand?: number | null
          created_at?: string
          external_ref?: string | null
          id?: string
          job_type: string
          location_id?: string | null
          metadata?: NonNullable<Json>
          priority?: string
          product_key: string
          required_skills?: string[]
          required_vehicle_types?: string[]
          scheduled_at?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          assigned_agent_id?: string | null
          assigned_vehicle_id?: string | null
          capacity_demand?: number | null
          created_at?: string
          external_ref?: string | null
          id?: string
          job_type?: string
          location_id?: string | null
          metadata?: NonNullable<Json>
          priority?: string
          product_key?: string
          required_skills?: string[]
          required_vehicle_types?: string[]
          scheduled_at?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dispatch_jobs_assigned_agent_id_fkey"
            columns: ["assigned_agent_id"]
            isOneToOne: false
            referencedRelation: "dispatch_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispatch_jobs_assigned_vehicle_id_fkey"
            columns: ["assigned_vehicle_id"]
            isOneToOne: false
            referencedRelation: "dispatch_vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispatch_jobs_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "tenant_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispatch_jobs_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "dispatch_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      dispatch_sla_policies: {
        Row: {
          accept_within_seconds: number | null
          active: boolean
          arrive_within_seconds: number | null
          complete_within_seconds: number | null
          created_at: string
          escalation: NonNullable<Json>
          id: string
          job_type: string | null
          name: string
          priority: string | null
          product_key: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accept_within_seconds?: number | null
          active?: boolean
          arrive_within_seconds?: number | null
          complete_within_seconds?: number | null
          created_at?: string
          escalation?: NonNullable<Json>
          id?: string
          job_type?: string | null
          name: string
          priority?: string | null
          product_key: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          accept_within_seconds?: number | null
          active?: boolean
          arrive_within_seconds?: number | null
          complete_within_seconds?: number | null
          created_at?: string
          escalation?: NonNullable<Json>
          id?: string
          job_type?: string | null
          name?: string
          priority?: string | null
          product_key?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dispatch_sla_policies_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "dispatch_sla_policies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      dispatch_vehicles: {
        Row: {
          capacity: number | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          product_key: string
          registration: string | null
          status: string
          tenant_id: string
          updated_at: string
          vehicle_type: string
        }
        ComputedFields: never
        Insert: {
          capacity?: number | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          product_key: string
          registration?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
          vehicle_type: string
        }
        Update: {
          capacity?: number | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          product_key?: string
          registration?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
          vehicle_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "dispatch_vehicles_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "dispatch_vehicles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      document_records: {
        Row: {
          created_at: string
          created_by: string | null
          current_version: number
          document_type: string
          id: string
          metadata: NonNullable<Json>
          product_key: string | null
          status: string
          subject_id: string | null
          subject_type: string | null
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          current_version?: number
          document_type: string
          id?: string
          metadata?: NonNullable<Json>
          product_key?: string | null
          status?: string
          subject_id?: string | null
          subject_type?: string | null
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          current_version?: number
          document_type?: string
          id?: string
          metadata?: NonNullable<Json>
          product_key?: string | null
          status?: string
          subject_id?: string | null
          subject_type?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_records_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "document_records_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      document_versions: {
        Row: {
          checksum_sha256: string | null
          created_at: string
          created_by: string | null
          document_id: string
          extracted_text: string | null
          metadata: NonNullable<Json>
          mime_type: string | null
          size_bytes: number | null
          storage_ref: string
          tenant_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          checksum_sha256?: string | null
          created_at?: string
          created_by?: string | null
          document_id: string
          extracted_text?: string | null
          metadata?: NonNullable<Json>
          mime_type?: string | null
          size_bytes?: number | null
          storage_ref: string
          tenant_id: string
          version: number
        }
        Update: {
          checksum_sha256?: string | null
          created_at?: string
          created_by?: string | null
          document_id?: string
          extracted_text?: string | null
          metadata?: NonNullable<Json>
          mime_type?: string | null
          size_bytes?: number | null
          storage_ref?: string
          tenant_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "document_versions_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "document_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      factory_reviews: {
        Row: {
          case_id: string
          created_at: string
          product_key: string
          requested_by: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          case_id: string
          created_at?: string
          product_key: string
          requested_by?: string | null
          tenant_id: string
        }
        Update: {
          case_id?: string
          created_at?: string
          product_key?: string
          requested_by?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "factory_reviews_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: true
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factory_reviews_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "factory_reviews_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_responses: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          person_id: string | null
          recovery_status: string
          score: number
          sentiment: string | null
          subject_id: string | null
          subject_type: string | null
          survey_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          person_id?: string | null
          recovery_status?: string
          score: number
          sentiment?: string | null
          subject_id?: string | null
          subject_type?: string | null
          survey_id: string
          tenant_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          person_id?: string | null
          recovery_status?: string
          score?: number
          sentiment?: string | null
          subject_id?: string | null
          subject_type?: string | null
          survey_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_responses_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "crm_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_responses_survey_id_fkey"
            columns: ["survey_id"]
            isOneToOne: false
            referencedRelation: "feedback_surveys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_responses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_surveys: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          id: string
          name: string
          product_key: string | null
          status: string
          survey_type: string
          tenant_id: string
          trigger_event: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          name: string
          product_key?: string | null
          status?: string
          survey_type: string
          tenant_id: string
          trigger_event?: string | null
          updated_at?: string
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          name?: string
          product_key?: string | null
          status?: string
          survey_type?: string
          tenant_id?: string
          trigger_event?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_surveys_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "feedback_surveys_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      fleetora_cutover_approvals: {
        Row: {
          consumed_at: string | null
          created_at: string
          evidence_snapshot: NonNullable<Json>
          id: string
          product_key: string
          reason: string
          requested_at: string
          requested_by: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          target_mode: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          evidence_snapshot?: NonNullable<Json>
          id?: string
          product_key: string
          reason: string
          requested_at?: string
          requested_by?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          target_mode: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          evidence_snapshot?: NonNullable<Json>
          id?: string
          product_key?: string
          reason?: string
          requested_at?: string
          requested_by?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          target_mode?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fleetora_cutover_approvals_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "fleetora_cutover_approvals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      form_definitions: {
        Row: {
          active_version: number
          created_at: string
          form_key: string
          id: string
          name: string
          product_key: string | null
          schema: NonNullable<Json>
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_version?: number
          created_at?: string
          form_key: string
          id?: string
          name: string
          product_key?: string | null
          schema?: NonNullable<Json>
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          active_version?: number
          created_at?: string
          form_key?: string
          id?: string
          name?: string
          product_key?: string | null
          schema?: NonNullable<Json>
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_definitions_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "form_definitions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      form_submissions: {
        Row: {
          answers: NonNullable<Json>
          created_at: string
          definition_id: string
          form_version: number
          id: string
          product_key: string | null
          revision: number
          status: string
          subject_id: string | null
          subject_type: string | null
          submitted_at: string | null
          submitted_by: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          created_at?: string
          definition_id: string
          form_version: number
          id?: string
          product_key?: string | null
          revision?: number
          status?: string
          subject_id?: string | null
          subject_type?: string | null
          submitted_at?: string | null
          submitted_by?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          answers?: NonNullable<Json>
          created_at?: string
          definition_id?: string
          form_version?: number
          id?: string
          product_key?: string | null
          revision?: number
          status?: string
          subject_id?: string | null
          subject_type?: string | null
          submitted_at?: string | null
          submitted_by?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_submissions_definition_id_fkey"
            columns: ["definition_id"]
            isOneToOne: false
            referencedRelation: "form_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_submissions_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "form_submissions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_candidates: {
        Row: {
          company: string
          found: string
          reason: string
          ref: string
          score: number
          search_id: string
          stage: string
        }
        ComputedFields: never
        Insert: {
          company: string
          found?: string
          reason: string
          ref: string
          score: number
          search_id: string
          stage?: string
        }
        Update: {
          company?: string
          found?: string
          reason?: string
          ref?: string
          score?: number
          search_id?: string
          stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "growth_candidates_search_id_fkey"
            columns: ["search_id"]
            isOneToOne: false
            referencedRelation: "growth_searches"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_customer_metrics: {
        Row: {
          churn_risk: number | null
          frequency_score: number | null
          last_order_at: string | null
          ltv_minor: number
          monetary_score: number | null
          orders_count: number
          person_id: string
          recency_days: number | null
          revenue_minor: number
          rfm_segment: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          churn_risk?: number | null
          frequency_score?: number | null
          last_order_at?: string | null
          ltv_minor?: number
          monetary_score?: number | null
          orders_count?: number
          person_id: string
          recency_days?: number | null
          revenue_minor?: number
          rfm_segment?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          churn_risk?: number | null
          frequency_score?: number | null
          last_order_at?: string | null
          ltv_minor?: number
          monetary_score?: number | null
          orders_count?: number
          person_id?: string
          recency_days?: number | null
          revenue_minor?: number
          rfm_segment?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "growth_customer_metrics_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "crm_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "growth_customer_metrics_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_research_log: {
        Row: {
          action: string
          actor: string | null
          at_time: string | null
          ref: string | null
          search_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          at_time?: string | null
          ref?: string | null
          search_id?: string | null
        }
        Update: {
          action?: string
          actor?: string | null
          at_time?: string | null
          ref?: string | null
          search_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "growth_research_log_search_id_fkey"
            columns: ["search_id"]
            isOneToOne: false
            referencedRelation: "growth_searches"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_searches: {
        Row: {
          approved: string | null
          area: string
          author: string
          brand: string
          brand_rev: number
          campaign: string
          campaign_rev: number
          created: string
          due: string | null
          fault: string | null
          id: string
          last_run: string | null
          page: number
          reviewer: string | null
          segment: string
          sic: string
          site: string
          source: string
          state: string
          tenant: string
          ticket: string | null
        }
        ComputedFields: never
        Insert: {
          approved?: string | null
          area: string
          author: string
          brand: string
          brand_rev: number
          campaign: string
          campaign_rev: number
          created?: string
          due?: string | null
          fault?: string | null
          id?: string
          last_run?: string | null
          page?: number
          reviewer?: string | null
          segment: string
          sic: string
          site: string
          source: string
          state?: string
          tenant: string
          ticket?: string | null
        }
        Update: {
          approved?: string | null
          area?: string
          author?: string
          brand?: string
          brand_rev?: number
          campaign?: string
          campaign_rev?: number
          created?: string
          due?: string | null
          fault?: string | null
          id?: string
          last_run?: string | null
          page?: number
          reviewer?: string | null
          segment?: string
          sic?: string
          site?: string
          source?: string
          state?: string
          tenant?: string
          ticket?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "growth_searches_brand_fkey"
            columns: ["brand"]
            isOneToOne: false
            referencedRelation: "growth_studio_brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "growth_searches_campaign_fkey"
            columns: ["campaign"]
            isOneToOne: false
            referencedRelation: "growth_studio_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_segment_members: {
        Row: {
          person_id: string
          reason: NonNullable<Json>
          segment_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          person_id: string
          reason?: NonNullable<Json>
          segment_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          person_id?: string
          reason?: NonNullable<Json>
          segment_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "growth_segment_members_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "crm_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "growth_segment_members_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "growth_segments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "growth_segment_members_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_segments: {
        Row: {
          created_at: string
          id: string
          name: string
          product_key: string | null
          rules: NonNullable<Json>
          segment_key: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          product_key?: string | null
          rules?: NonNullable<Json>
          segment_key: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          product_key?: string | null
          rules?: NonNullable<Json>
          segment_key?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "growth_segments_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "growth_segments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_setup_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          id: string
          include_creative: boolean
          note: string
          product_key: string
          receipt: Json | null
          request_key: string
          requested_by: string
          revision: number
          service_keys: string[]
          status: string
          tenant_id: string
          updated_at: string
          growth_setup_request_doc: Json | null
        }
        ComputedFields: "growth_setup_request_doc"
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          include_creative: boolean
          note?: string
          product_key: string
          receipt?: Json | null
          request_key: string
          requested_by: string
          revision?: number
          service_keys: string[]
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          include_creative?: boolean
          note?: string
          product_key?: string
          receipt?: Json | null
          request_key?: string
          requested_by?: string
          revision?: number
          service_keys?: string[]
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "growth_setup_requests_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "growth_setup_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_studio_brands: {
        Row: {
          audience: string
          created_at: string
          created_by: string
          disclosure: string
          id: string
          locale: string
          name: string
          offer: string
          product_key: string
          revision: number
          rules: string[]
          tenant_id: string
          updated_at: string
          voice: string
          growth_studio_brand_doc: Json | null
        }
        ComputedFields: "growth_studio_brand_doc"
        Insert: {
          audience?: string
          created_at?: string
          created_by: string
          disclosure?: string
          id?: string
          locale?: string
          name: string
          offer?: string
          product_key: string
          revision?: number
          rules?: string[]
          tenant_id: string
          updated_at?: string
          voice?: string
        }
        Update: {
          audience?: string
          created_at?: string
          created_by?: string
          disclosure?: string
          id?: string
          locale?: string
          name?: string
          offer?: string
          product_key?: string
          revision?: number
          rules?: string[]
          tenant_id?: string
          updated_at?: string
          voice?: string
        }
        Relationships: [
          {
            foreignKeyName: "growth_studio_brands_tenant_id_product_key_fkey"
            columns: ["tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "tenant_products"
            referencedColumns: ["tenant_id", "product_key"]
          },
        ]
      }
      growth_studio_campaign_evidence: {
        Row: {
          brand_id: string
          campaign_id: string
          evidence_id: string
          product_key: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          brand_id: string
          campaign_id: string
          evidence_id: string
          product_key: string
          tenant_id: string
        }
        Update: {
          brand_id?: string
          campaign_id?: string
          evidence_id?: string
          product_key?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "growth_studio_campaign_eviden_campaign_id_brand_id_tenant__fkey"
            columns: ["campaign_id", "brand_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "growth_studio_campaigns"
            referencedColumns: ["id", "brand_id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "growth_studio_campaign_eviden_evidence_id_brand_id_tenant__fkey"
            columns: ["evidence_id", "brand_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "growth_studio_evidence"
            referencedColumns: ["id", "brand_id", "tenant_id", "product_key"]
          },
        ]
      }
      growth_studio_campaigns: {
        Row: {
          brand_id: string
          channel: string
          created_at: string
          created_by: string
          id: string
          locale: string
          objective: string
          product_key: string
          revision: number
          tenant_id: string
          title: string
          updated_at: string
          growth_studio_campaign_doc: Json | null
        }
        ComputedFields: "growth_studio_campaign_doc"
        Insert: {
          brand_id: string
          channel: string
          created_at?: string
          created_by: string
          id?: string
          locale: string
          objective: string
          product_key: string
          revision?: number
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          channel?: string
          created_at?: string
          created_by?: string
          id?: string
          locale?: string
          objective?: string
          product_key?: string
          revision?: number
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "growth_studio_campaigns_brand_id_tenant_id_product_key_fkey"
            columns: ["brand_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "growth_studio_brands"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
        ]
      }
      growth_studio_evidence: {
        Row: {
          brand_id: string
          content: string
          created_at: string
          created_by: string | null
          external_ref: string | null
          id: string
          kind: string
          product_key: string
          revision: number
          source_credential_id: string | null
          source_url: string | null
          tenant_id: string
          title: string
          updated_at: string
          valid_until: string | null
          growth_studio_evidence_doc: Json | null
        }
        ComputedFields: "growth_studio_evidence_doc"
        Insert: {
          brand_id: string
          content: string
          created_at?: string
          created_by?: string | null
          external_ref?: string | null
          id?: string
          kind: string
          product_key: string
          revision?: number
          source_credential_id?: string | null
          source_url?: string | null
          tenant_id: string
          title: string
          updated_at?: string
          valid_until?: string | null
        }
        Update: {
          brand_id?: string
          content?: string
          created_at?: string
          created_by?: string | null
          external_ref?: string | null
          id?: string
          kind?: string
          product_key?: string
          revision?: number
          source_credential_id?: string | null
          source_url?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "growth_studio_evidence_brand_id_tenant_id_product_key_fkey"
            columns: ["brand_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "growth_studio_brands"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "growth_studio_evidence_source_credential_id_fkey"
            columns: ["source_credential_id"]
            isOneToOne: false
            referencedRelation: "platform_service_credentials"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_studio_runs: {
        Row: {
          brand_id: string
          campaign_id: string
          classifier_binding_id: string | null
          created_at: string
          created_by: string
          creative_brief_id: string | null
          error: string | null
          execution_token: string
          finished_at: string | null
          id: string
          input_snapshot: NonNullable<Json>
          lease_expires_at: string
          marketing_campaign_id: string | null
          model: string
          note: string | null
          product_key: string
          provider_key: string
          request_key: string
          result: Json | null
          review_status: string
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          status: string
          tenant_id: string
          updated_at: string
          writer_binding_id: string | null
          growth_studio_assert_reviewable: undefined | null
          growth_studio_run_current: boolean | null
          growth_studio_run_doc: Json | null
        }
        ComputedFields:
          | "growth_studio_assert_reviewable"
          | "growth_studio_run_current"
          | "growth_studio_run_doc"
        Insert: {
          brand_id: string
          campaign_id: string
          classifier_binding_id?: string | null
          created_at?: string
          created_by: string
          creative_brief_id?: string | null
          error?: string | null
          execution_token?: string
          finished_at?: string | null
          id?: string
          input_snapshot: NonNullable<Json>
          lease_expires_at?: string
          marketing_campaign_id?: string | null
          model: string
          note?: string | null
          product_key: string
          provider_key: string
          request_key: string
          result?: Json | null
          review_status?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          status?: string
          tenant_id: string
          updated_at?: string
          writer_binding_id?: string | null
        }
        Update: {
          brand_id?: string
          campaign_id?: string
          classifier_binding_id?: string | null
          created_at?: string
          created_by?: string
          creative_brief_id?: string | null
          error?: string | null
          execution_token?: string
          finished_at?: string | null
          id?: string
          input_snapshot?: NonNullable<Json>
          lease_expires_at?: string
          marketing_campaign_id?: string | null
          model?: string
          note?: string | null
          product_key?: string
          provider_key?: string
          request_key?: string
          result?: Json | null
          review_status?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          status?: string
          tenant_id?: string
          updated_at?: string
          writer_binding_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "growth_studio_runs_campaign_id_brand_id_tenant_id_product__fkey"
            columns: ["campaign_id", "brand_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "growth_studio_campaigns"
            referencedColumns: ["id", "brand_id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "growth_studio_runs_creative_brief_id_tenant_id_product_key_fkey"
            columns: ["creative_brief_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "creative_briefs"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "growth_studio_runs_marketing_campaign_id_tenant_id_product_fkey"
            columns: ["marketing_campaign_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
        ]
      }
      growth_syndriva_sources: {
        Row: {
          brand_id: string
          evidence_id: string
          evidence_revision: number
          imported_at: string
          imported_by: string
          listing_id: string
          product_key: string
          source_fingerprint: string
          source_snapshot: NonNullable<Json>
          tenant_id: string
          growth_syndriva_source_current: boolean | null
        }
        ComputedFields: "growth_syndriva_source_current"
        Insert: {
          brand_id: string
          evidence_id: string
          evidence_revision: number
          imported_at?: string
          imported_by: string
          listing_id: string
          product_key?: string
          source_fingerprint: string
          source_snapshot: NonNullable<Json>
          tenant_id: string
        }
        Update: {
          brand_id?: string
          evidence_id?: string
          evidence_revision?: number
          imported_at?: string
          imported_by?: string
          listing_id?: string
          product_key?: string
          source_fingerprint?: string
          source_snapshot?: NonNullable<Json>
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "growth_syndriva_sources_evidence_id_brand_id_tenant_id_pro_fkey"
            columns: ["evidence_id", "brand_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "growth_studio_evidence"
            referencedColumns: ["id", "brand_id", "tenant_id", "product_key"]
          },
        ]
      }
      integration_provider_catalogue: {
        Row: {
          capabilities: string[]
          countries: string[]
          created_at: string
          display_name: string
          documentation_url: string | null
          integration_mode: string
          metadata: NonNullable<Json>
          provider_family: string
          provider_key: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capabilities?: string[]
          countries?: string[]
          created_at?: string
          display_name: string
          documentation_url?: string | null
          integration_mode?: string
          metadata?: NonNullable<Json>
          provider_family: string
          provider_key: string
          status?: string
          updated_at?: string
        }
        Update: {
          capabilities?: string[]
          countries?: string[]
          created_at?: string
          display_name?: string
          documentation_url?: string | null
          integration_mode?: string
          metadata?: NonNullable<Json>
          provider_family?: string
          provider_key?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      intelligence_jobs: {
        Row: {
          attempts: number
          completed_at: string | null
          created_at: string
          id: string
          input: NonNullable<Json>
          job_type: string
          last_error: string | null
          locked_at: string | null
          model: string | null
          next_attempt_at: string
          priority: string
          product_key: string
          provider_key: string | null
          requirements: NonNullable<Json>
          result: NonNullable<Json>
          source_event_id: string | null
          started_at: string | null
          status: string
          subject_id: string
          subject_type: string
          tenant_id: string
          updated_at: string
          worker_key_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          id?: string
          input?: NonNullable<Json>
          job_type: string
          last_error?: string | null
          locked_at?: string | null
          model?: string | null
          next_attempt_at?: string
          priority?: string
          product_key: string
          provider_key?: string | null
          requirements?: NonNullable<Json>
          result?: NonNullable<Json>
          source_event_id?: string | null
          started_at?: string | null
          status?: string
          subject_id: string
          subject_type: string
          tenant_id: string
          updated_at?: string
          worker_key_id?: string | null
        }
        Update: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          id?: string
          input?: NonNullable<Json>
          job_type?: string
          last_error?: string | null
          locked_at?: string | null
          model?: string | null
          next_attempt_at?: string
          priority?: string
          product_key?: string
          provider_key?: string | null
          requirements?: NonNullable<Json>
          result?: NonNullable<Json>
          source_event_id?: string | null
          started_at?: string | null
          status?: string
          subject_id?: string
          subject_type?: string
          tenant_id?: string
          updated_at?: string
          worker_key_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "intelligence_jobs_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "intelligence_jobs_source_event_id_fkey"
            columns: ["source_event_id"]
            isOneToOne: false
            referencedRelation: "platform_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intelligence_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      journey_enrolments: {
        Row: {
          context: NonNullable<Json>
          current_node: string | null
          id: string
          journey_id: string
          person_id: string | null
          started_at: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          context?: NonNullable<Json>
          current_node?: string | null
          id?: string
          journey_id: string
          person_id?: string | null
          started_at?: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          context?: NonNullable<Json>
          current_node?: string | null
          id?: string
          journey_id?: string
          person_id?: string | null
          started_at?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journey_enrolments_journey_id_fkey"
            columns: ["journey_id"]
            isOneToOne: false
            referencedRelation: "customer_journeys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journey_enrolments_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "crm_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journey_enrolments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      landlord_instance_tenants: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          landlord_instance_id: string
          migration_mode: string
          status: string
          tenant_id: string
          updated_at: string
          variant_product_key: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          created_at?: string
          landlord_instance_id: string
          migration_mode?: string
          status?: string
          tenant_id: string
          updated_at?: string
          variant_product_key: string
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          landlord_instance_id?: string
          migration_mode?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          variant_product_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "landlord_instance_tenants_landlord_instance_id_fkey"
            columns: ["landlord_instance_id"]
            isOneToOne: false
            referencedRelation: "landlord_instances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "landlord_instance_tenants_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "landlord_instance_tenants_variant_product_key_fkey"
            columns: ["variant_product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
        ]
      }
      landlord_instances: {
        Row: {
          branding: NonNullable<Json>
          created_at: string
          id: string
          instance_key: string
          name: string
          owner_organisation_id: string
          policy: NonNullable<Json>
          product_key: string
          region_key: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branding?: NonNullable<Json>
          created_at?: string
          id?: string
          instance_key: string
          name: string
          owner_organisation_id: string
          policy?: NonNullable<Json>
          product_key: string
          region_key: string
          status?: string
          updated_at?: string
        }
        Update: {
          branding?: NonNullable<Json>
          created_at?: string
          id?: string
          instance_key?: string
          name?: string
          owner_organisation_id?: string
          policy?: NonNullable<Json>
          product_key?: string
          region_key?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "landlord_instances_owner_organisation_id_fkey"
            columns: ["owner_organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "landlord_instances_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "landlord_instances_region_key_fkey"
            columns: ["region_key"]
            isOneToOne: false
            referencedRelation: "region_packs"
            referencedColumns: ["region_key"]
          },
        ]
      }
      locale_packs: {
        Row: {
          country_code: string | null
          created_at: string
          date_format: string | null
          language_code: string
          locale: string
          number_format: string | null
          rtl: boolean
          status: string
          terminology: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country_code?: string | null
          created_at?: string
          date_format?: string | null
          language_code: string
          locale: string
          number_format?: string | null
          rtl?: boolean
          status?: string
          terminology?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          country_code?: string | null
          created_at?: string
          date_format?: string | null
          language_code?: string
          locale?: string
          number_format?: string | null
          rtl?: boolean
          status?: string
          terminology?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      marketing_campaigns: {
        Row: {
          channel: string
          clicked_count: number
          completed_at: string | null
          content: NonNullable<Json>
          created_at: string
          delivered_count: number
          id: string
          name: string
          opened_count: number
          product_key: string | null
          scheduled_at: string | null
          segment_id: string | null
          sent_count: number
          started_at: string | null
          status: string
          subject: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          clicked_count?: number
          completed_at?: string | null
          content?: NonNullable<Json>
          created_at?: string
          delivered_count?: number
          id?: string
          name: string
          opened_count?: number
          product_key?: string | null
          scheduled_at?: string | null
          segment_id?: string | null
          sent_count?: number
          started_at?: string | null
          status?: string
          subject?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          channel?: string
          clicked_count?: number
          completed_at?: string | null
          content?: NonNullable<Json>
          created_at?: string
          delivered_count?: number
          id?: string
          name?: string
          opened_count?: number
          product_key?: string | null
          scheduled_at?: string | null
          segment_id?: string | null
          sent_count?: number
          started_at?: string | null
          status?: string
          subject?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_campaigns_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "marketing_campaigns_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "growth_segments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_campaigns_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      masked_voice_call_receipts: {
        Row: {
          first_seen_at: string
          id: string
          provider_account_sid: string
          provider_call_sid: string
          session_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          first_seen_at?: string
          id?: string
          provider_account_sid: string
          provider_call_sid: string
          session_id: string
          tenant_id: string
        }
        Update: {
          first_seen_at?: string
          id?: string
          provider_account_sid?: string
          provider_call_sid?: string
          session_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "masked_voice_call_receipts_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "masked_voice_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "masked_voice_call_receipts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      masked_voice_sessions: {
        Row: {
          channel_id: string
          consent_attested_at: string
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          mask_number: string
          participant_a: string
          participant_b: string
          product_key: string
          provider_account_sid: string
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          consent_attested_at?: string
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          mask_number: string
          participant_a: string
          participant_b: string
          product_key: string
          provider_account_sid: string
          status?: string
          tenant_id: string
        }
        Update: {
          channel_id?: string
          consent_attested_at?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          mask_number?: string
          participant_a?: string
          participant_b?: string
          product_key?: string
          provider_account_sid?: string
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "masked_voice_sessions_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "order_intake_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "masked_voice_sessions_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "masked_voice_sessions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      mcp_setup_requests: {
        Row: {
          created_at: string
          id: string
          product_key: string
          reason: string
          registry_name: string
          registry_version: string
          requested_by: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_key: string
          reason: string
          registry_name: string
          registry_version: string
          requested_by: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          product_key?: string
          reason?: string
          registry_name?: string
          registry_version?: string
          requested_by?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mcp_setup_requests_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "mcp_setup_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string | null
          connect_attempt: string | null
          connect_event_id: string | null
          connect_sender: string | null
          conversation_id: string
          created_at: string
          direction: string
          id: string
          media_url: string | null
          msg_type: string
          sent_by: string | null
          status: string | null
          tenant_id: string
          wa_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          connect_attempt?: string | null
          connect_event_id?: string | null
          connect_sender?: string | null
          conversation_id: string
          created_at?: string
          direction: string
          id?: string
          media_url?: string | null
          msg_type?: string
          sent_by?: string | null
          status?: string | null
          tenant_id: string
          wa_message_id?: string | null
        }
        Update: {
          body?: string | null
          connect_attempt?: string | null
          connect_event_id?: string | null
          connect_sender?: string | null
          conversation_id?: string
          created_at?: string
          direction?: string
          id?: string
          media_url?: string | null
          msg_type?: string
          sent_by?: string | null
          status?: string | null
          tenant_id?: string
          wa_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_connect_event_id_fkey"
            columns: ["connect_event_id"]
            isOneToOne: false
            referencedRelation: "communication_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_outbox: {
        Row: {
          attempts: number
          available_at: string
          channel: string
          created_at: string
          id: string
          idempotency_key: string
          last_error: string | null
          payload: NonNullable<Json>
          person_id: string | null
          product_key: string | null
          purpose: string
          recipient: NonNullable<Json>
          sent_at: string | null
          status: string
          template_key: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          available_at?: string
          channel: string
          created_at?: string
          id?: string
          idempotency_key: string
          last_error?: string | null
          payload?: NonNullable<Json>
          person_id?: string | null
          product_key?: string | null
          purpose: string
          recipient?: NonNullable<Json>
          sent_at?: string | null
          status?: string
          template_key?: string | null
          tenant_id: string
        }
        Update: {
          attempts?: number
          available_at?: string
          channel?: string
          created_at?: string
          id?: string
          idempotency_key?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          person_id?: string | null
          product_key?: string | null
          purpose?: string
          recipient?: NonNullable<Json>
          sent_at?: string | null
          status?: string
          template_key?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_outbox_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "crm_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_outbox_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "notification_outbox_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          channel: string
          enabled: boolean
          person_id: string
          purpose: string
          quiet_hours: NonNullable<Json>
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          enabled?: boolean
          person_id: string
          purpose: string
          quiet_hours?: NonNullable<Json>
          tenant_id: string
          updated_at?: string
        }
        Update: {
          channel?: string
          enabled?: boolean
          person_id?: string
          purpose?: string
          quiet_hours?: NonNullable<Json>
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "crm_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_preferences_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_intake_channels: {
        Row: {
          address: string
          ai_reception_enabled: boolean
          brand_id: string | null
          channel: string
          created_at: string
          enabled: boolean
          greeting: string | null
          human_handoff_enabled: boolean
          id: string
          location_id: string | null
          metadata: NonNullable<Json>
          product_key: string
          provider: string
          routing: NonNullable<Json>
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address: string
          ai_reception_enabled?: boolean
          brand_id?: string | null
          channel: string
          created_at?: string
          enabled?: boolean
          greeting?: string | null
          human_handoff_enabled?: boolean
          id?: string
          location_id?: string | null
          metadata?: NonNullable<Json>
          product_key: string
          provider?: string
          routing?: NonNullable<Json>
          tenant_id: string
          updated_at?: string
        }
        Update: {
          address?: string
          ai_reception_enabled?: boolean
          brand_id?: string | null
          channel?: string
          created_at?: string
          enabled?: boolean
          greeting?: string | null
          human_handoff_enabled?: boolean
          id?: string
          location_id?: string | null
          metadata?: NonNullable<Json>
          product_key?: string
          provider?: string
          routing?: NonNullable<Json>
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_intake_channels_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "tenant_brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_intake_channels_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "tenant_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_intake_channels_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "order_intake_channels_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_intake_events: {
        Row: {
          created_at: string
          detail: NonNullable<Json>
          event_type: string
          id: number
          session_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: NonNullable<Json>
          event_type: string
          id?: never
          session_id: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          detail?: NonNullable<Json>
          event_type?: string
          id?: never
          session_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_intake_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "order_intake_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_intake_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_intake_sessions: {
        Row: {
          brand_id: string | null
          channel: string
          channel_id: string | null
          claimed_at: string | null
          claimed_by_key_id: string | null
          contact_id: string | null
          conversation_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          customer_name: string | null
          customer_phone: string | null
          expires_at: string
          id: string
          idempotency_key: string
          location_id: string | null
          metadata: NonNullable<Json>
          order_draft: NonNullable<Json>
          product_key: string
          provider: string
          provider_session_id: string | null
          reception_session_id: string | null
          status: string
          submitted_at: string | null
          target_order_id: string | null
          tenant_id: string
          total_minor: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_id?: string | null
          channel: string
          channel_id?: string | null
          claimed_at?: string | null
          claimed_by_key_id?: string | null
          contact_id?: string | null
          conversation_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_name?: string | null
          customer_phone?: string | null
          expires_at?: string
          id?: string
          idempotency_key: string
          location_id?: string | null
          metadata?: NonNullable<Json>
          order_draft?: NonNullable<Json>
          product_key: string
          provider?: string
          provider_session_id?: string | null
          reception_session_id?: string | null
          status?: string
          submitted_at?: string | null
          target_order_id?: string | null
          tenant_id: string
          total_minor?: number | null
          updated_at?: string
        }
        Update: {
          brand_id?: string | null
          channel?: string
          channel_id?: string | null
          claimed_at?: string | null
          claimed_by_key_id?: string | null
          contact_id?: string | null
          conversation_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_name?: string | null
          customer_phone?: string | null
          expires_at?: string
          id?: string
          idempotency_key?: string
          location_id?: string | null
          metadata?: NonNullable<Json>
          order_draft?: NonNullable<Json>
          product_key?: string
          provider?: string
          provider_session_id?: string | null
          reception_session_id?: string | null
          status?: string
          submitted_at?: string | null
          target_order_id?: string | null
          tenant_id?: string
          total_minor?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_intake_sessions_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "tenant_brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_intake_sessions_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "order_intake_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_intake_sessions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_intake_sessions_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_intake_sessions_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "tenant_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_intake_sessions_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "order_intake_sessions_reception_session_id_fkey"
            columns: ["reception_session_id"]
            isOneToOne: false
            referencedRelation: "reception_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_intake_sessions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_payment_requests: {
        Row: {
          amount_minor: number
          created_at: string
          currency: string
          expires_at: string | null
          id: string
          idempotency_key: string
          metadata: NonNullable<Json>
          paid_at: string | null
          payment_url: string | null
          product_key: string
          provider_key: string | null
          provider_reference: string | null
          session_id: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          created_at?: string
          currency?: string
          expires_at?: string | null
          id?: string
          idempotency_key: string
          metadata?: NonNullable<Json>
          paid_at?: string | null
          payment_url?: string | null
          product_key: string
          provider_key?: string | null
          provider_reference?: string | null
          session_id: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          amount_minor?: number
          created_at?: string
          currency?: string
          expires_at?: string | null
          id?: string
          idempotency_key?: string
          metadata?: NonNullable<Json>
          paid_at?: string | null
          payment_url?: string | null
          product_key?: string
          provider_key?: string | null
          provider_reference?: string | null
          session_id?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_payment_requests_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "order_payment_requests_provider_key_fkey"
            columns: ["provider_key"]
            isOneToOne: false
            referencedRelation: "provider_catalogue"
            referencedColumns: ["provider_key"]
          },
          {
            foreignKeyName: "order_payment_requests_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "order_intake_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_payment_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      organisation_members: {
        Row: {
          created_at: string
          organisation_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          organisation_id: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          organisation_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organisation_members_organisation_id_fkey"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      organisations: {
        Row: {
          billing_currency: string
          billing_email: string | null
          country_code: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_currency?: string
          billing_email?: string | null
          country_code?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          billing_currency?: string
          billing_email?: string | null
          country_code?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      platform_admins: {
        Row: {
          created_at: string
          created_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      platform_event_deliveries: {
        Row: {
          attempts: number
          available_at: string
          completed_at: string | null
          created_at: string
          event_id: string
          id: string
          last_error: string | null
          status: string
          subscription_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          available_at?: string
          completed_at?: string | null
          created_at?: string
          event_id: string
          id?: string
          last_error?: string | null
          status?: string
          subscription_id: string
          tenant_id: string
        }
        Update: {
          attempts?: number
          available_at?: string
          completed_at?: string | null
          created_at?: string
          event_id?: string
          id?: string
          last_error?: string | null
          status?: string
          subscription_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_event_deliveries_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "platform_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_event_deliveries_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "platform_event_subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_event_deliveries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_event_subscriptions: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          destination_kind: string
          destination_ref: string
          event_patterns: string[]
          id: string
          name: string
          product_key: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          created_at?: string
          destination_kind: string
          destination_ref: string
          event_patterns?: string[]
          id?: string
          name: string
          product_key?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          destination_kind?: string
          destination_ref?: string
          event_patterns?: string[]
          id?: string
          name?: string
          product_key?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_event_subscriptions_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "platform_event_subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_events: {
        Row: {
          brand_id: string | null
          causation_id: string | null
          correlation_id: string | null
          created_at: string
          data_classification: string
          event_type: string
          event_version: number
          id: string
          idempotency_key: string
          location_id: string | null
          occurred_at: string
          payload: NonNullable<Json>
          product_key: string
          source_service: string | null
          subject_id: string | null
          subject_type: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          brand_id?: string | null
          causation_id?: string | null
          correlation_id?: string | null
          created_at?: string
          data_classification?: string
          event_type: string
          event_version?: number
          id?: string
          idempotency_key: string
          location_id?: string | null
          occurred_at?: string
          payload?: NonNullable<Json>
          product_key: string
          source_service?: string | null
          subject_id?: string | null
          subject_type?: string | null
          tenant_id: string
        }
        Update: {
          brand_id?: string | null
          causation_id?: string | null
          correlation_id?: string | null
          created_at?: string
          data_classification?: string
          event_type?: string
          event_version?: number
          id?: string
          idempotency_key?: string
          location_id?: string | null
          occurred_at?: string
          payload?: NonNullable<Json>
          product_key?: string
          source_service?: string | null
          subject_id?: string | null
          subject_type?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_events_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "tenant_brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_events_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "tenant_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_events_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "platform_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_service_credentials: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          key_id: string
          last_used_at: string | null
          scopes: NonNullable<Json>
          secret_hash: string
          secret_suffix: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          key_id: string
          last_used_at?: string | null
          scopes?: NonNullable<Json>
          secret_hash: string
          secret_suffix: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          key_id?: string
          last_used_at?: string | null
          scopes?: NonNullable<Json>
          secret_hash?: string
          secret_suffix?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      portfolio_assets: {
        Row: {
          architecture_role: string
          audit_status: string | null
          canonical_product_key: string | null
          canonical_repository_url: string | null
          common_services: string[]
          created_at: string
          id: string
          links_to: string | null
          live_url: string | null
          migration_stage: string
          migration_structure: string | null
          name: string
          owner_notes: string | null
          parent_landlord: string | null
          proposed_role: string
          repository_url: string | null
          source_row: number
          stage_progress: number
          target_mode: string
          tenant_id: string
          traits: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          architecture_role: string
          audit_status?: string | null
          canonical_product_key?: string | null
          canonical_repository_url?: string | null
          common_services?: string[]
          created_at?: string
          id?: string
          links_to?: string | null
          live_url?: string | null
          migration_stage?: string
          migration_structure?: string | null
          name: string
          owner_notes?: string | null
          parent_landlord?: string | null
          proposed_role: string
          repository_url?: string | null
          source_row: number
          stage_progress?: number
          target_mode?: string
          tenant_id: string
          traits?: string[]
          updated_at?: string
        }
        Update: {
          architecture_role?: string
          audit_status?: string | null
          canonical_product_key?: string | null
          canonical_repository_url?: string | null
          common_services?: string[]
          created_at?: string
          id?: string
          links_to?: string | null
          live_url?: string | null
          migration_stage?: string
          migration_structure?: string | null
          name?: string
          owner_notes?: string | null
          parent_landlord?: string | null
          proposed_role?: string
          repository_url?: string | null
          source_row?: number
          stage_progress?: number
          target_mode?: string
          tenant_id?: string
          traits?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portfolio_assets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      portfolio_migration_events: {
        Row: {
          actor_user_id: string | null
          asset_id: string
          created_at: string
          details: NonNullable<Json>
          event_type: string
          from_stage: string | null
          id: string
          tenant_id: string
          to_stage: string | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          asset_id: string
          created_at?: string
          details?: NonNullable<Json>
          event_type: string
          from_stage?: string | null
          id?: string
          tenant_id: string
          to_stage?: string | null
        }
        Update: {
          actor_user_id?: string | null
          asset_id?: string
          created_at?: string
          details?: NonNullable<Json>
          event_type?: string
          from_stage?: string | null
          id?: string
          tenant_id?: string
          to_stage?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "portfolio_migration_events_tenant_id_asset_id_fkey"
            columns: ["tenant_id", "asset_id"]
            isOneToOne: false
            referencedRelation: "portfolio_assets"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "portfolio_migration_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_client_portal_access: {
        Row: {
          client_id: string
          created_at: string
          permissions: string[]
          portal_role: string
          product_key: string
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          permissions?: string[]
          portal_role?: string
          product_key: string
          status?: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          permissions?: string[]
          portal_role?: string
          product_key?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_client_portal_access_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "practice_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_client_portal_access_client_id_tenant_id_product__fkey"
            columns: ["client_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "practice_clients"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "practice_client_portal_access_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "practice_client_portal_access_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_client_portal_access_tenant_id_product_key_user_i_fkey"
            columns: ["tenant_id", "product_key", "user_id"]
            isOneToOne: false
            referencedRelation: "customer_portal_users"
            referencedColumns: ["tenant_id", "product_key", "user_id"]
          },
        ]
      }
      practice_clients: {
        Row: {
          client_ref: string
          company_id: string | null
          created_at: string
          display_name: string
          id: string
          jurisdiction: string | null
          metadata: NonNullable<Json>
          person_id: string | null
          product_key: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_ref: string
          company_id?: string | null
          created_at?: string
          display_name: string
          id?: string
          jurisdiction?: string | null
          metadata?: NonNullable<Json>
          person_id?: string | null
          product_key: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          client_ref?: string
          company_id?: string | null
          created_at?: string
          display_name?: string
          id?: string
          jurisdiction?: string | null
          metadata?: NonNullable<Json>
          person_id?: string | null
          product_key?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_clients_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_clients_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "crm_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_clients_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "practice_clients_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_deadlines: {
        Row: {
          authority_ref: string | null
          client_id: string
          created_at: string
          deadline_type: string
          due_at: string
          engagement_id: string | null
          evidence_document_id: string | null
          id: string
          metadata: NonNullable<Json>
          product_key: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          authority_ref?: string | null
          client_id: string
          created_at?: string
          deadline_type: string
          due_at: string
          engagement_id?: string | null
          evidence_document_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          product_key: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          authority_ref?: string | null
          client_id?: string
          created_at?: string
          deadline_type?: string
          due_at?: string
          engagement_id?: string | null
          evidence_document_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          product_key?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_deadlines_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "practice_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_deadlines_client_id_tenant_id_product_key_fkey"
            columns: ["client_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "practice_clients"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "practice_deadlines_engagement_id_fkey"
            columns: ["engagement_id"]
            isOneToOne: false
            referencedRelation: "practice_engagements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_deadlines_engagement_id_tenant_id_product_key_cli_fkey"
            columns: ["engagement_id", "tenant_id", "product_key", "client_id"]
            isOneToOne: false
            referencedRelation: "practice_engagements"
            referencedColumns: ["id", "tenant_id", "product_key", "client_id"]
          },
          {
            foreignKeyName: "practice_deadlines_evidence_document_id_fkey"
            columns: ["evidence_document_id"]
            isOneToOne: false
            referencedRelation: "document_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_deadlines_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "practice_deadlines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_document_requests: {
        Row: {
          client_id: string
          created_at: string
          description: string | null
          due_at: string | null
          engagement_id: string | null
          id: string
          last_reminder_at: string | null
          metadata: NonNullable<Json>
          product_key: string
          reminder_count: number
          request_key: string
          response_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_at: string | null
          submitted_by: string | null
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          description?: string | null
          due_at?: string | null
          engagement_id?: string | null
          id?: string
          last_reminder_at?: string | null
          metadata?: NonNullable<Json>
          product_key: string
          reminder_count?: number
          request_key: string
          response_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          description?: string | null
          due_at?: string | null
          engagement_id?: string | null
          id?: string
          last_reminder_at?: string | null
          metadata?: NonNullable<Json>
          product_key?: string
          reminder_count?: number
          request_key?: string
          response_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_document_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "practice_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_document_requests_client_id_tenant_id_product_key_fkey"
            columns: ["client_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "practice_clients"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "practice_document_requests_engagement_id_fkey"
            columns: ["engagement_id"]
            isOneToOne: false
            referencedRelation: "practice_engagements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_document_requests_engagement_id_tenant_id_product_fkey"
            columns: ["engagement_id", "tenant_id", "product_key", "client_id"]
            isOneToOne: false
            referencedRelation: "practice_engagements"
            referencedColumns: ["id", "tenant_id", "product_key", "client_id"]
          },
          {
            foreignKeyName: "practice_document_requests_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "practice_document_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_document_upload_receipts: {
        Row: {
          actor_id: string
          batch_id: string
          created_at: string
          manifest: NonNullable<Json>
          product_key: string
          request_id: string
          response_sha256: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          batch_id: string
          created_at?: string
          manifest: NonNullable<Json>
          product_key: string
          request_id: string
          response_sha256: string
          tenant_id: string
        }
        Update: {
          actor_id?: string
          batch_id?: string
          created_at?: string
          manifest?: NonNullable<Json>
          product_key?: string
          request_id?: string
          response_sha256?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_document_upload_receipts_request_id_tenant_id_fkey"
            columns: ["request_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "practice_document_requests"
            referencedColumns: ["id", "tenant_id"]
          },
        ]
      }
      practice_engagements: {
        Row: {
          client_id: string
          created_at: string
          currency: string | null
          engagement_type: string
          external_due_at: string | null
          id: string
          internal_due_at: string | null
          metadata: NonNullable<Json>
          owner_user_id: string | null
          period_end: string | null
          period_key: string | null
          period_start: string | null
          product_key: string
          quoted_fee_minor: number | null
          scope: NonNullable<Json>
          status: string
          template_id: string | null
          tenant_id: string
          updated_at: string
          work_version: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          currency?: string | null
          engagement_type: string
          external_due_at?: string | null
          id?: string
          internal_due_at?: string | null
          metadata?: NonNullable<Json>
          owner_user_id?: string | null
          period_end?: string | null
          period_key?: string | null
          period_start?: string | null
          product_key: string
          quoted_fee_minor?: number | null
          scope?: NonNullable<Json>
          status?: string
          template_id?: string | null
          tenant_id: string
          updated_at?: string
          work_version?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          currency?: string | null
          engagement_type?: string
          external_due_at?: string | null
          id?: string
          internal_due_at?: string | null
          metadata?: NonNullable<Json>
          owner_user_id?: string | null
          period_end?: string | null
          period_key?: string | null
          period_start?: string | null
          product_key?: string
          quoted_fee_minor?: number | null
          scope?: NonNullable<Json>
          status?: string
          template_id?: string | null
          tenant_id?: string
          updated_at?: string
          work_version?: number
        }
        Relationships: [
          {
            foreignKeyName: "practice_engagements_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "practice_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_engagements_client_id_tenant_id_product_key_fkey"
            columns: ["client_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "practice_clients"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "practice_engagements_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "practice_engagements_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "practice_service_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_engagements_template_id_tenant_id_product_key_fkey"
            columns: ["template_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "practice_service_templates"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "practice_engagements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_fee_items: {
        Row: {
          amount_minor: number
          approved_at: string | null
          approved_by: string | null
          created_at: string
          currency: string
          description: string
          engagement_id: string
          fee_type: string
          id: string
          metadata: NonNullable<Json>
          product_key: string
          quantity: number
          source_ref: string | null
          status: string
          tenant_id: string
          unit_minor: number
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          currency: string
          description: string
          engagement_id: string
          fee_type: string
          id?: string
          metadata?: NonNullable<Json>
          product_key: string
          quantity?: number
          source_ref?: string | null
          status?: string
          tenant_id: string
          unit_minor?: number
        }
        Update: {
          amount_minor?: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          currency?: string
          description?: string
          engagement_id?: string
          fee_type?: string
          id?: string
          metadata?: NonNullable<Json>
          product_key?: string
          quantity?: number
          source_ref?: string | null
          status?: string
          tenant_id?: string
          unit_minor?: number
        }
        Relationships: [
          {
            foreignKeyName: "practice_fee_items_engagement_id_fkey"
            columns: ["engagement_id"]
            isOneToOne: false
            referencedRelation: "practice_engagements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_fee_items_engagement_id_tenant_id_product_key_fkey"
            columns: ["engagement_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "practice_engagements"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "practice_fee_items_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "practice_fee_items_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_job_phases: {
        Row: {
          budget_minutes: number
          completed_at: string | null
          completed_by: string | null
          engagement_id: string
          id: string
          metadata: NonNullable<Json>
          position: number
          product_key: string
          status: string
          tenant_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          budget_minutes?: number
          completed_at?: string | null
          completed_by?: string | null
          engagement_id: string
          id?: string
          metadata?: NonNullable<Json>
          position: number
          product_key: string
          status?: string
          tenant_id: string
          title: string
        }
        Update: {
          budget_minutes?: number
          completed_at?: string | null
          completed_by?: string | null
          engagement_id?: string
          id?: string
          metadata?: NonNullable<Json>
          position?: number
          product_key?: string
          status?: string
          tenant_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_job_phases_engagement_id_fkey"
            columns: ["engagement_id"]
            isOneToOne: false
            referencedRelation: "practice_engagements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_job_phases_engagement_id_tenant_id_product_key_fkey"
            columns: ["engagement_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "practice_engagements"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "practice_job_phases_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "practice_job_phases_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_proposals: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          approved_at: string | null
          approved_by: string | null
          client_id: string
          created_at: string
          created_by: string | null
          currency: string
          engagement_id: string | null
          fee_snapshot: NonNullable<Json>
          id: string
          issued_at: string | null
          product_key: string
          proposal_ref: string
          service_snapshot: NonNullable<Json>
          status: string
          template_id: string | null
          tenant_id: string
          terms: string
          total_minor: number
          updated_at: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          approved_at?: string | null
          approved_by?: string | null
          client_id: string
          created_at?: string
          created_by?: string | null
          currency: string
          engagement_id?: string | null
          fee_snapshot?: NonNullable<Json>
          id?: string
          issued_at?: string | null
          product_key: string
          proposal_ref: string
          service_snapshot: NonNullable<Json>
          status?: string
          template_id?: string | null
          tenant_id: string
          terms: string
          total_minor: number
          updated_at?: string
          valid_until?: string | null
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          approved_at?: string | null
          approved_by?: string | null
          client_id?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          engagement_id?: string | null
          fee_snapshot?: NonNullable<Json>
          id?: string
          issued_at?: string | null
          product_key?: string
          proposal_ref?: string
          service_snapshot?: NonNullable<Json>
          status?: string
          template_id?: string | null
          tenant_id?: string
          terms?: string
          total_minor?: number
          updated_at?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "practice_proposals_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "practice_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_proposals_client_id_tenant_id_product_key_fkey"
            columns: ["client_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "practice_clients"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "practice_proposals_engagement_id_fkey"
            columns: ["engagement_id"]
            isOneToOne: false
            referencedRelation: "practice_engagements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_proposals_engagement_id_tenant_id_product_key_cli_fkey"
            columns: ["engagement_id", "tenant_id", "product_key", "client_id"]
            isOneToOne: false
            referencedRelation: "practice_engagements"
            referencedColumns: ["id", "tenant_id", "product_key", "client_id"]
          },
          {
            foreignKeyName: "practice_proposals_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "practice_proposals_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "practice_service_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_proposals_template_id_tenant_id_product_key_fkey"
            columns: ["template_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "practice_service_templates"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "practice_proposals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_recurring_work: {
        Row: {
          client_id: string
          created_at: string
          external_due_offset_days: number
          id: string
          internal_due_offset_days: number
          last_generated_period_key: string | null
          metadata: NonNullable<Json>
          next_period_start: string
          product_key: string
          recurrence: string
          status: string
          template_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          external_due_offset_days?: number
          id?: string
          internal_due_offset_days?: number
          last_generated_period_key?: string | null
          metadata?: NonNullable<Json>
          next_period_start: string
          product_key: string
          recurrence: string
          status?: string
          template_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          external_due_offset_days?: number
          id?: string
          internal_due_offset_days?: number
          last_generated_period_key?: string | null
          metadata?: NonNullable<Json>
          next_period_start?: string
          product_key?: string
          recurrence?: string
          status?: string
          template_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_recurring_work_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "practice_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_recurring_work_client_id_tenant_id_product_key_fkey"
            columns: ["client_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "practice_clients"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "practice_recurring_work_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "practice_recurring_work_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "practice_service_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_recurring_work_template_id_tenant_id_product_key_fkey"
            columns: ["template_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "practice_service_templates"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "practice_recurring_work_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_request_documents: {
        Row: {
          created_at: string
          document_id: string
          id: string
          request_id: string
          status: string
          submitted_by: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_id: string
          id?: string
          request_id: string
          status?: string
          submitted_by?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          document_id?: string
          id?: string
          request_id?: string
          status?: string
          submitted_by?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_request_documents_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "document_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_request_documents_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "practice_document_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_request_documents_request_id_tenant_id_fkey"
            columns: ["request_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "practice_document_requests"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "practice_request_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_service_templates: {
        Row: {
          base_fee_minor: number
          created_at: string
          created_by: string | null
          currency: string
          id: string
          name: string
          phases: NonNullable<Json>
          product_key: string
          recurrence: string
          service_family: string
          status: string
          template_key: string
          tenant_id: string
          terms: string | null
          unit_fee_minor: number
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          base_fee_minor?: number
          created_at?: string
          created_by?: string | null
          currency: string
          id?: string
          name: string
          phases?: NonNullable<Json>
          product_key: string
          recurrence?: string
          service_family?: string
          status?: string
          template_key: string
          tenant_id: string
          terms?: string | null
          unit_fee_minor?: number
          updated_at?: string
          version?: number
        }
        Update: {
          base_fee_minor?: number
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          name?: string
          phases?: NonNullable<Json>
          product_key?: string
          recurrence?: string
          service_family?: string
          status?: string
          template_key?: string
          tenant_id?: string
          terms?: string | null
          unit_fee_minor?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "practice_service_templates_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "practice_service_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_signature_requests: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          client_id: string
          created_at: string
          document_id: string | null
          evidence_document_id: string | null
          id: string
          metadata: NonNullable<Json>
          product_key: string
          proposal_id: string | null
          provider_key: string | null
          provider_request_ref: string | null
          signed_at: string | null
          signer_email: string | null
          signer_name: string | null
          signer_ref: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          client_id: string
          created_at?: string
          document_id?: string | null
          evidence_document_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          product_key: string
          proposal_id?: string | null
          provider_key?: string | null
          provider_request_ref?: string | null
          signed_at?: string | null
          signer_email?: string | null
          signer_name?: string | null
          signer_ref: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          client_id?: string
          created_at?: string
          document_id?: string | null
          evidence_document_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          product_key?: string
          proposal_id?: string | null
          provider_key?: string | null
          provider_request_ref?: string | null
          signed_at?: string | null
          signer_email?: string | null
          signer_name?: string | null
          signer_ref?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_signature_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "practice_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_signature_requests_client_id_tenant_id_product_ke_fkey"
            columns: ["client_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "practice_clients"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "practice_signature_requests_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "document_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_signature_requests_evidence_document_id_fkey"
            columns: ["evidence_document_id"]
            isOneToOne: false
            referencedRelation: "document_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_signature_requests_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "practice_signature_requests_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "practice_proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_signature_requests_proposal_id_tenant_id_product__fkey"
            columns: ["proposal_id", "tenant_id", "product_key", "client_id"]
            isOneToOne: false
            referencedRelation: "practice_proposals"
            referencedColumns: ["id", "tenant_id", "product_key", "client_id"]
          },
          {
            foreignKeyName: "practice_signature_requests_provider_key_fkey"
            columns: ["provider_key"]
            isOneToOne: false
            referencedRelation: "provider_catalogue"
            referencedColumns: ["provider_key"]
          },
          {
            foreignKeyName: "practice_signature_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_submissions: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          authority: string
          client_id: string
          completed_at: string | null
          created_at: string
          deadline_id: string | null
          engagement_id: string | null
          evidence_document_id: string | null
          id: string
          payload_ref: string | null
          product_key: string
          provider_key: string | null
          provider_submission_ref: string | null
          response: NonNullable<Json>
          status: string
          submission_type: string
          submitted_at: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          authority: string
          client_id: string
          completed_at?: string | null
          created_at?: string
          deadline_id?: string | null
          engagement_id?: string | null
          evidence_document_id?: string | null
          id?: string
          payload_ref?: string | null
          product_key: string
          provider_key?: string | null
          provider_submission_ref?: string | null
          response?: NonNullable<Json>
          status?: string
          submission_type: string
          submitted_at?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          authority?: string
          client_id?: string
          completed_at?: string | null
          created_at?: string
          deadline_id?: string | null
          engagement_id?: string | null
          evidence_document_id?: string | null
          id?: string
          payload_ref?: string | null
          product_key?: string
          provider_key?: string | null
          provider_submission_ref?: string | null
          response?: NonNullable<Json>
          status?: string
          submission_type?: string
          submitted_at?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_submissions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "practice_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_submissions_client_id_tenant_id_product_key_fkey"
            columns: ["client_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "practice_clients"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "practice_submissions_deadline_id_fkey"
            columns: ["deadline_id"]
            isOneToOne: false
            referencedRelation: "practice_deadlines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_submissions_deadline_id_tenant_id_product_key_cli_fkey"
            columns: ["deadline_id", "tenant_id", "product_key", "client_id"]
            isOneToOne: false
            referencedRelation: "practice_deadlines"
            referencedColumns: ["id", "tenant_id", "product_key", "client_id"]
          },
          {
            foreignKeyName: "practice_submissions_engagement_id_fkey"
            columns: ["engagement_id"]
            isOneToOne: false
            referencedRelation: "practice_engagements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_submissions_engagement_id_tenant_id_product_key_c_fkey"
            columns: ["engagement_id", "tenant_id", "product_key", "client_id"]
            isOneToOne: false
            referencedRelation: "practice_engagements"
            referencedColumns: ["id", "tenant_id", "product_key", "client_id"]
          },
          {
            foreignKeyName: "practice_submissions_evidence_document_id_fkey"
            columns: ["evidence_document_id"]
            isOneToOne: false
            referencedRelation: "document_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_submissions_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "practice_submissions_provider_key_fkey"
            columns: ["provider_key"]
            isOneToOne: false
            referencedRelation: "provider_catalogue"
            referencedColumns: ["provider_key"]
          },
          {
            foreignKeyName: "practice_submissions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_time_entries: {
        Row: {
          billable: boolean
          charge_rate_minor: number
          cost_rate_minor: number
          created_at: string
          description: string
          engagement_id: string
          id: string
          minutes: number
          product_key: string
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
          work_date: string
        }
        ComputedFields: never
        Insert: {
          billable?: boolean
          charge_rate_minor?: number
          cost_rate_minor?: number
          created_at?: string
          description: string
          engagement_id: string
          id?: string
          minutes: number
          product_key: string
          status?: string
          tenant_id: string
          updated_at?: string
          user_id: string
          work_date?: string
        }
        Update: {
          billable?: boolean
          charge_rate_minor?: number
          cost_rate_minor?: number
          created_at?: string
          description?: string
          engagement_id?: string
          id?: string
          minutes?: number
          product_key?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_time_entries_engagement_id_fkey"
            columns: ["engagement_id"]
            isOneToOne: false
            referencedRelation: "practice_engagements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_time_entries_engagement_id_tenant_id_product_key_fkey"
            columns: ["engagement_id", "tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "practice_engagements"
            referencedColumns: ["id", "tenant_id", "product_key"]
          },
          {
            foreignKeyName: "practice_time_entries_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "practice_time_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_work_audit: {
        Row: {
          actor_kind: string
          actor_user_id: string | null
          created_at: string
          detail: NonNullable<Json>
          entity_id: string
          entity_type: string
          id: number
          operation: string
          product_key: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_kind?: string
          actor_user_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          entity_id: string
          entity_type: string
          id?: never
          operation: string
          product_key: string
          tenant_id: string
        }
        Update: {
          actor_kind?: string
          actor_user_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          entity_id?: string
          entity_type?: string
          id?: never
          operation?: string
          product_key?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_work_audit_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "practice_work_audit_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_worker_receipts: {
        Row: {
          batch_limit: number
          created_at: string
          generated: number
          product_key: string
          reminders: number
          request_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          batch_limit: number
          created_at?: string
          generated?: number
          product_key: string
          reminders?: number
          request_id: string
          tenant_id: string
        }
        Update: {
          batch_limit?: number
          created_at?: string
          generated?: number
          product_key?: string
          reminders?: number
          request_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_worker_receipts_tenant_id_product_key_fkey"
            columns: ["tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "tenant_products"
            referencedColumns: ["tenant_id", "product_key"]
          },
        ]
      }
      procurement_assessments: {
        Row: {
          buyer: string
          country: string
          created_at: string
          created_by: string
          id: string
          legal_entity: string
          name: string
          pack_id: string
          pack_version: string
          scope: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          buyer: string
          country: string
          created_at?: string
          created_by: string
          id?: string
          legal_entity: string
          name: string
          pack_id: string
          pack_version: string
          scope: string
          workspace_id: string
        }
        Update: {
          buyer?: string
          country?: string
          created_at?: string
          created_by?: string
          id?: string
          legal_entity?: string
          name?: string
          pack_id?: string
          pack_version?: string
          scope?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "procurement_assessments_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "procurement_packs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procurement_assessments_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "rrci_workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      procurement_audit: {
        Row: {
          action: string
          actor: string
          assessment_id: string
          created_at: string
          detail: NonNullable<Json>
          id: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor: string
          assessment_id: string
          created_at?: string
          detail: NonNullable<Json>
          id?: never
          workspace_id: string
        }
        Update: {
          action?: string
          actor?: string
          assessment_id?: string
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "procurement_audit_assessment_id_workspace_id_fkey"
            columns: ["assessment_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "procurement_assessments"
            referencedColumns: ["id", "workspace_id"]
          },
        ]
      }
      procurement_packs: {
        Row: {
          caution: string
          description: string
          id: string
          requirements: NonNullable<Json>
          source_checked_on: string
          title: string
          version: string
        }
        ComputedFields: never
        Insert: {
          caution: string
          description: string
          id: string
          requirements: NonNullable<Json>
          source_checked_on: string
          title: string
          version: string
        }
        Update: {
          caution?: string
          description?: string
          id?: string
          requirements?: NonNullable<Json>
          source_checked_on?: string
          title?: string
          version?: string
        }
        Relationships: []
      }
      procurement_requirements: {
        Row: {
          assessment_id: string
          due_date: string | null
          evidence_title: string
          evidence_url: string
          id: string
          issuer: string
          notes: string
          owner_name: string
          reference: string
          review_reason: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          template: NonNullable<Json>
          valid_until: string | null
          version: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          assessment_id: string
          due_date?: string | null
          evidence_title?: string
          evidence_url?: string
          id?: string
          issuer?: string
          notes?: string
          owner_name?: string
          reference?: string
          review_reason?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          template: NonNullable<Json>
          valid_until?: string | null
          version?: number
          workspace_id: string
        }
        Update: {
          assessment_id?: string
          due_date?: string | null
          evidence_title?: string
          evidence_url?: string
          id?: string
          issuer?: string
          notes?: string
          owner_name?: string
          reference?: string
          review_reason?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          template?: NonNullable<Json>
          valid_until?: string | null
          version?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "procurement_requirements_assessment_id_workspace_id_fkey"
            columns: ["assessment_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "procurement_assessments"
            referencedColumns: ["id", "workspace_id"]
          },
        ]
      }
      product_catalogue: {
        Row: {
          category: string
          created_at: string
          default_base_url: string | null
          deployment_mode: string
          description: string | null
          implementation_status: string
          metadata: NonNullable<Json>
          name: string
          parent_product_key: string | null
          product_key: string
          product_role: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          default_base_url?: string | null
          deployment_mode?: string
          description?: string | null
          implementation_status?: string
          metadata?: NonNullable<Json>
          name: string
          parent_product_key?: string | null
          product_key: string
          product_role?: string
          status?: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          default_base_url?: string | null
          deployment_mode?: string
          description?: string | null
          implementation_status?: string
          metadata?: NonNullable<Json>
          name?: string
          parent_product_key?: string | null
          product_key?: string
          product_role?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_catalogue_parent_product_key_fkey"
            columns: ["parent_product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
        ]
      }
      product_connections: {
        Row: {
          base_url: string | null
          capabilities: string[]
          created_at: string
          credential_expires_at: string | null
          credential_hash: string | null
          credential_suffix: string | null
          external_tenant_id: string
          id: string
          last_verified_at: string | null
          metadata: NonNullable<Json>
          product_key: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_url?: string | null
          capabilities?: string[]
          created_at?: string
          credential_expires_at?: string | null
          credential_hash?: string | null
          credential_suffix?: string | null
          external_tenant_id: string
          id?: string
          last_verified_at?: string | null
          metadata?: NonNullable<Json>
          product_key: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          base_url?: string | null
          capabilities?: string[]
          created_at?: string
          credential_expires_at?: string | null
          credential_hash?: string | null
          credential_suffix?: string | null
          external_tenant_id?: string
          id?: string
          last_verified_at?: string | null
          metadata?: NonNullable<Json>
          product_key?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_connections_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "product_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_location_links: {
        Row: {
          created_at: string
          external_location_id: string
          id: string
          last_verified_at: string | null
          metadata: NonNullable<Json>
          product_connection_id: string
          product_key: string
          status: string
          tenant_id: string
          tenant_location_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_location_id: string
          id?: string
          last_verified_at?: string | null
          metadata?: NonNullable<Json>
          product_connection_id: string
          product_key: string
          status?: string
          tenant_id: string
          tenant_location_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          external_location_id?: string
          id?: string
          last_verified_at?: string | null
          metadata?: NonNullable<Json>
          product_connection_id?: string
          product_key?: string
          status?: string
          tenant_id?: string
          tenant_location_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_location_links_product_connection_id_fkey"
            columns: ["product_connection_id"]
            isOneToOne: false
            referencedRelation: "product_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_location_links_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "product_location_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_location_links_tenant_location_id_fkey"
            columns: ["tenant_location_id"]
            isOneToOne: false
            referencedRelation: "tenant_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      product_provider_requirements: {
        Row: {
          config: NonNullable<Json>
          product_key: string
          provider_key: string
          purpose: string
          required: boolean
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          product_key: string
          provider_key: string
          purpose: string
          required?: boolean
        }
        Update: {
          config?: NonNullable<Json>
          product_key?: string
          provider_key?: string
          purpose?: string
          required?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "product_provider_requirements_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "product_provider_requirements_provider_key_fkey"
            columns: ["provider_key"]
            isOneToOne: false
            referencedRelation: "provider_catalogue"
            referencedColumns: ["provider_key"]
          },
        ]
      }
      product_research_projects: {
        Row: {
          dossier: NonNullable<Json>
          id: string
          name: string
          revision: number
          tenant_id: string
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          dossier: NonNullable<Json>
          id: string
          name: string
          revision: number
          tenant_id: string
          updated_at?: string
          updated_by: string
        }
        Update: {
          dossier?: NonNullable<Json>
          id?: string
          name?: string
          revision?: number
          tenant_id?: string
          updated_at?: string
          updated_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_research_projects_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_research_reviews: {
        Row: {
          decision: string
          note: string
          project_id: string
          reviewed_at: string
          reviewer_id: string
          revision: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          decision: string
          note: string
          project_id: string
          reviewed_at?: string
          reviewer_id: string
          revision: number
          tenant_id: string
        }
        Update: {
          decision?: string
          note?: string
          project_id?: string
          reviewed_at?: string
          reviewer_id?: string
          revision?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_research_reviews_project_id_revision_fkey"
            columns: ["project_id", "revision"]
            isOneToOne: false
            referencedRelation: "product_research_revisions"
            referencedColumns: ["project_id", "revision"]
          },
          {
            foreignKeyName: "product_research_reviews_project_id_tenant_id_fkey"
            columns: ["project_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "product_research_projects"
            referencedColumns: ["id", "tenant_id"]
          },
        ]
      }
      product_research_revisions: {
        Row: {
          dossier: NonNullable<Json>
          name: string
          project_id: string
          request_id: string
          revision: number
          saved_at: string
          saved_by: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          dossier: NonNullable<Json>
          name: string
          project_id: string
          request_id: string
          revision: number
          saved_at?: string
          saved_by: string
          tenant_id: string
        }
        Update: {
          dossier?: NonNullable<Json>
          name?: string
          project_id?: string
          request_id?: string
          revision?: number
          saved_at?: string
          saved_by?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_research_revisions_project_id_tenant_id_fkey"
            columns: ["project_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "product_research_projects"
            referencedColumns: ["id", "tenant_id"]
          },
        ]
      }
      product_services: {
        Row: {
          default_enabled: boolean
          metadata: NonNullable<Json>
          product_key: string
          required: boolean
          service_key: string
        }
        ComputedFields: never
        Insert: {
          default_enabled?: boolean
          metadata?: NonNullable<Json>
          product_key: string
          required?: boolean
          service_key: string
        }
        Update: {
          default_enabled?: boolean
          metadata?: NonNullable<Json>
          product_key?: string
          required?: boolean
          service_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_services_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "product_services_service_key_fkey"
            columns: ["service_key"]
            isOneToOne: false
            referencedRelation: "service_catalogue"
            referencedColumns: ["service_key"]
          },
        ]
      }
      product_workspace_types: {
        Row: {
          allow_multiple: boolean
          created_at: string
          default_services: string[]
          description: string | null
          metadata: NonNullable<Json>
          name: string
          product_key: string
          system_workspace: boolean
          updated_at: string
          workspace_type: string
        }
        ComputedFields: never
        Insert: {
          allow_multiple?: boolean
          created_at?: string
          default_services?: string[]
          description?: string | null
          metadata?: NonNullable<Json>
          name: string
          product_key: string
          system_workspace?: boolean
          updated_at?: string
          workspace_type: string
        }
        Update: {
          allow_multiple?: boolean
          created_at?: string
          default_services?: string[]
          description?: string | null
          metadata?: NonNullable<Json>
          name?: string
          product_key?: string
          system_workspace?: boolean
          updated_at?: string
          workspace_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_workspace_types_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      provider_bindings: {
        Row: {
          brand_id: string | null
          config: NonNullable<Json>
          created_at: string
          environment: string
          health: NonNullable<Json>
          id: string
          last_verified_at: string | null
          location_id: string | null
          product_key: string
          provider_key: string
          secret_refs: NonNullable<Json>
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_id?: string | null
          config?: NonNullable<Json>
          created_at?: string
          environment?: string
          health?: NonNullable<Json>
          id?: string
          last_verified_at?: string | null
          location_id?: string | null
          product_key: string
          provider_key: string
          secret_refs?: NonNullable<Json>
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          brand_id?: string | null
          config?: NonNullable<Json>
          created_at?: string
          environment?: string
          health?: NonNullable<Json>
          id?: string
          last_verified_at?: string | null
          location_id?: string | null
          product_key?: string
          provider_key?: string
          secret_refs?: NonNullable<Json>
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_bindings_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "tenant_brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_bindings_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "tenant_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_bindings_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "provider_bindings_provider_key_fkey"
            columns: ["provider_key"]
            isOneToOne: false
            referencedRelation: "provider_catalogue"
            referencedColumns: ["provider_key"]
          },
          {
            foreignKeyName: "provider_bindings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_catalogue: {
        Row: {
          capabilities: string[]
          created_at: string
          implementation_status: string
          metadata: NonNullable<Json>
          name: string
          provider_key: string
          provider_kind: string
          public_config_names: string[]
          required_secret_names: string[]
          status: string
          supported_countries: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capabilities?: string[]
          created_at?: string
          implementation_status?: string
          metadata?: NonNullable<Json>
          name: string
          provider_key: string
          provider_kind: string
          public_config_names?: string[]
          required_secret_names?: string[]
          status?: string
          supported_countries?: string[]
          updated_at?: string
        }
        Update: {
          capabilities?: string[]
          created_at?: string
          implementation_status?: string
          metadata?: NonNullable<Json>
          name?: string
          provider_key?: string
          provider_kind?: string
          public_config_names?: string[]
          required_secret_names?: string[]
          status?: string
          supported_countries?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      provisioning_events: {
        Row: {
          created_at: string
          detail: NonNullable<Json>
          event: string
          id: number
          job_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: NonNullable<Json>
          event: string
          id?: never
          job_id: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          detail?: NonNullable<Json>
          event?: string
          id?: never
          job_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "provisioning_events_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "provisioning_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provisioning_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      provisioning_jobs: {
        Row: {
          action: string
          attempts: number
          created_at: string
          finished_at: string | null
          id: string
          idempotency_key: string
          last_error: string | null
          payload: NonNullable<Json>
          requested_by: string | null
          started_at: string | null
          status: string
          target_key: string
          target_kind: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action?: string
          attempts?: number
          created_at?: string
          finished_at?: string | null
          id?: string
          idempotency_key: string
          last_error?: string | null
          payload?: NonNullable<Json>
          requested_by?: string | null
          started_at?: string | null
          status?: string
          target_key: string
          target_kind: string
          tenant_id: string
        }
        Update: {
          action?: string
          attempts?: number
          created_at?: string
          finished_at?: string | null
          id?: string
          idempotency_key?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          requested_by?: string | null
          started_at?: string | null
          status?: string
          target_key?: string
          target_kind?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "provisioning_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      reception_sessions: {
        Row: {
          brand_id: string | null
          channel: string
          channel_id: string | null
          completed_at: string | null
          contact_id: string | null
          conversation_id: string | null
          customer_phone: string | null
          id: string
          intent: string | null
          location_id: string | null
          metadata: NonNullable<Json>
          mode: string
          product_key: string
          provider: string
          provider_session_id: string | null
          started_at: string
          status: string
          summary: string | null
          tenant_id: string
          transcript: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_id?: string | null
          channel: string
          channel_id?: string | null
          completed_at?: string | null
          contact_id?: string | null
          conversation_id?: string | null
          customer_phone?: string | null
          id?: string
          intent?: string | null
          location_id?: string | null
          metadata?: NonNullable<Json>
          mode?: string
          product_key: string
          provider: string
          provider_session_id?: string | null
          started_at?: string
          status?: string
          summary?: string | null
          tenant_id: string
          transcript?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          brand_id?: string | null
          channel?: string
          channel_id?: string | null
          completed_at?: string | null
          contact_id?: string | null
          conversation_id?: string | null
          customer_phone?: string | null
          id?: string
          intent?: string | null
          location_id?: string | null
          metadata?: NonNullable<Json>
          mode?: string
          product_key?: string
          provider?: string
          provider_session_id?: string | null
          started_at?: string
          status?: string
          summary?: string | null
          tenant_id?: string
          transcript?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reception_sessions_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "tenant_brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reception_sessions_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "order_intake_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reception_sessions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reception_sessions_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reception_sessions_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "tenant_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reception_sessions_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "reception_sessions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      region_packs: {
        Row: {
          country_code: string
          created_at: string
          currency: string
          data_region: string
          legal_config: NonNullable<Json>
          name: string
          provider_preferences: NonNullable<Json>
          region_key: string
          status: string
          supported_locales: string[]
          tax_config: NonNullable<Json>
          timezones: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country_code: string
          created_at?: string
          currency: string
          data_region?: string
          legal_config?: NonNullable<Json>
          name: string
          provider_preferences?: NonNullable<Json>
          region_key: string
          status?: string
          supported_locales?: string[]
          tax_config?: NonNullable<Json>
          timezones?: string[]
          updated_at?: string
        }
        Update: {
          country_code?: string
          created_at?: string
          currency?: string
          data_region?: string
          legal_config?: NonNullable<Json>
          name?: string
          provider_preferences?: NonNullable<Json>
          region_key?: string
          status?: string
          supported_locales?: string[]
          tax_config?: NonNullable<Json>
          timezones?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      routing_shadow_evaluations: {
        Row: {
          candidate_distance_km: number | null
          candidate_engine: string
          evaluated_at: string
          evidence: NonNullable<Json>
          id: string
          passed: boolean
          product_key: string
          sequence_match_ratio: number | null
          source_distance_km: number | null
          source_route_id: string
          stop_count: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          candidate_distance_km?: number | null
          candidate_engine?: string
          evaluated_at?: string
          evidence?: NonNullable<Json>
          id?: string
          passed: boolean
          product_key: string
          sequence_match_ratio?: number | null
          source_distance_km?: number | null
          source_route_id: string
          stop_count: number
          tenant_id: string
        }
        Update: {
          candidate_distance_km?: number | null
          candidate_engine?: string
          evaluated_at?: string
          evidence?: NonNullable<Json>
          id?: string
          passed?: boolean
          product_key?: string
          sequence_match_ratio?: number | null
          source_distance_km?: number | null
          source_route_id?: string
          stop_count?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "routing_shadow_evaluations_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "routing_shadow_evaluations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      rrci_members: {
        Row: {
          role: string
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          role: string
          user_id: string
          workspace_id: string
        }
        Update: {
          role?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rrci_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "rrci_workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      rrci_workspaces: {
        Row: {
          created_at: string
          environment: string
          id: string
          name: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          environment: string
          id?: string
          name: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          environment?: string
          id?: string
          name?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rrci_workspaces_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_contact_suppressions: {
        Row: {
          created_at: string
          created_by: string | null
          person_id: string
          reason: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          person_id: string
          reason: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          person_id?: string
          reason?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_contact_suppressions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_contact_suppressions_tenant_id_person_id_fkey"
            columns: ["tenant_id", "person_id"]
            isOneToOne: true
            referencedRelation: "crm_people"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      sales_meetings: {
        Row: {
          attendees: NonNullable<Json>
          company_id: string | null
          created_at: string
          ends_at: string
          id: string
          lead_id: string | null
          location_ref: string | null
          meeting_type: string
          notes: string | null
          opportunity_id: string | null
          owner_user_id: string | null
          person_id: string | null
          product_key: string | null
          starts_at: string
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attendees?: NonNullable<Json>
          company_id?: string | null
          created_at?: string
          ends_at: string
          id?: string
          lead_id?: string | null
          location_ref?: string | null
          meeting_type?: string
          notes?: string | null
          opportunity_id?: string | null
          owner_user_id?: string | null
          person_id?: string | null
          product_key?: string | null
          starts_at: string
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          attendees?: NonNullable<Json>
          company_id?: string | null
          created_at?: string
          ends_at?: string
          id?: string
          lead_id?: string | null
          location_ref?: string | null
          meeting_type?: string
          notes?: string | null
          opportunity_id?: string | null
          owner_user_id?: string | null
          person_id?: string | null
          product_key?: string | null
          starts_at?: string
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_meetings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_meetings_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "crm_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_meetings_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "crm_opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_meetings_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "crm_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_meetings_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "sales_meetings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_prospect_lists: {
        Row: {
          created_at: string
          criteria: NonNullable<Json>
          description: string | null
          id: string
          name: string
          owner_user_id: string | null
          product_key: string | null
          source_type: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criteria?: NonNullable<Json>
          description?: string | null
          id?: string
          name: string
          owner_user_id?: string | null
          product_key?: string | null
          source_type?: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          criteria?: NonNullable<Json>
          description?: string | null
          id?: string
          name?: string
          owner_user_id?: string | null
          product_key?: string | null
          source_type?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_prospect_lists_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "sales_prospect_lists_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_prospect_members: {
        Row: {
          company_id: string | null
          created_at: string
          engagement_score: number | null
          fit_score: number | null
          id: string
          intent_score: number | null
          lead_id: string | null
          list_id: string
          next_action_at: string | null
          person_id: string | null
          score_reasons: NonNullable<Json>
          status: string
          tenant_id: string
          total_score: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string
          engagement_score?: number | null
          fit_score?: number | null
          id?: string
          intent_score?: number | null
          lead_id?: string | null
          list_id: string
          next_action_at?: string | null
          person_id?: string | null
          score_reasons?: NonNullable<Json>
          status?: string
          tenant_id: string
          total_score?: number | null
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          engagement_score?: number | null
          fit_score?: number | null
          id?: string
          intent_score?: number | null
          lead_id?: string | null
          list_id?: string
          next_action_at?: string | null
          person_id?: string | null
          score_reasons?: NonNullable<Json>
          status?: string
          tenant_id?: string
          total_score?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_prospect_members_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_prospect_members_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "crm_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_prospect_members_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "sales_prospect_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_prospect_members_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "crm_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_prospect_members_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_runtime_events: {
        Row: {
          actor_user_id: string | null
          created_at: string
          event_type: string
          id: string
          note: string
          person_id: string
          source_key: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          note?: string
          person_id: string
          source_key: string
          tenant_id: string
        }
        Update: {
          actor_user_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          note?: string
          person_id?: string
          source_key?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_runtime_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_runtime_events_tenant_id_person_id_fkey"
            columns: ["tenant_id", "person_id"]
            isOneToOne: false
            referencedRelation: "crm_people"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      sales_sequence_actions: {
        Row: {
          body: string
          completed_at: string | null
          completion_note: string | null
          created_at: string
          created_by: string | null
          enrolment_id: string
          id: string
          kind: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          step_index: number
          subject: string | null
          task_id: string | null
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          completed_at?: string | null
          completion_note?: string | null
          created_at?: string
          created_by?: string | null
          enrolment_id: string
          id?: string
          kind: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status: string
          step_index: number
          subject?: string | null
          task_id?: string | null
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          completed_at?: string | null
          completion_note?: string | null
          created_at?: string
          created_by?: string | null
          enrolment_id?: string
          id?: string
          kind?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          step_index?: number
          subject?: string | null
          task_id?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_sequence_actions_tenant_id_enrolment_id_fkey"
            columns: ["tenant_id", "enrolment_id"]
            isOneToOne: false
            referencedRelation: "sales_sequence_enrolments"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "sales_sequence_actions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_sequence_actions_tenant_id_task_id_fkey"
            columns: ["tenant_id", "task_id"]
            isOneToOne: false
            referencedRelation: "crm_tasks"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      sales_sequence_enrolments: {
        Row: {
          created_at: string
          current_step: number
          id: string
          lead_id: string | null
          metadata: NonNullable<Json>
          next_action_at: string | null
          owner_user_id: string | null
          person_id: string | null
          runtime_version: number
          sequence_id: string
          status: string
          steps_snapshot: Json | null
          stop_reason: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_step?: number
          id?: string
          lead_id?: string | null
          metadata?: NonNullable<Json>
          next_action_at?: string | null
          owner_user_id?: string | null
          person_id?: string | null
          runtime_version?: number
          sequence_id: string
          status?: string
          steps_snapshot?: Json | null
          stop_reason?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_step?: number
          id?: string
          lead_id?: string | null
          metadata?: NonNullable<Json>
          next_action_at?: string | null
          owner_user_id?: string | null
          person_id?: string | null
          runtime_version?: number
          sequence_id?: string
          status?: string
          steps_snapshot?: Json | null
          stop_reason?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_sequence_enrolments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "crm_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_sequence_enrolments_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "crm_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_sequence_enrolments_sequence_id_fkey"
            columns: ["sequence_id"]
            isOneToOne: false
            referencedRelation: "sales_sequences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_sequence_enrolments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_sequences: {
        Row: {
          created_at: string
          id: string
          name: string
          product_key: string | null
          runtime_version: number
          status: string
          steps: NonNullable<Json>
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          product_key?: string | null
          runtime_version?: number
          status?: string
          steps?: NonNullable<Json>
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          product_key?: string | null
          runtime_version?: number
          status?: string
          steps?: NonNullable<Json>
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_sequences_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "sales_sequences_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      search_documents: {
        Row: {
          body: string
          entity_id: string
          entity_type: string
          id: string
          keywords: string[]
          metadata: NonNullable<Json>
          product_key: string | null
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          entity_id: string
          entity_type: string
          id?: string
          keywords?: string[]
          metadata?: NonNullable<Json>
          product_key?: string | null
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          entity_id?: string
          entity_type?: string
          id?: string
          keywords?: string[]
          metadata?: NonNullable<Json>
          product_key?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "search_documents_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "search_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      service_catalogue: {
        Row: {
          billable: boolean
          created_at: string
          description: string | null
          family: string
          implementation_status: string
          metadata: NonNullable<Json>
          name: string
          owner_product_key: string | null
          provisioning_mode: string
          service_key: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billable?: boolean
          created_at?: string
          description?: string | null
          family: string
          implementation_status?: string
          metadata?: NonNullable<Json>
          name: string
          owner_product_key?: string | null
          provisioning_mode?: string
          service_key: string
          status?: string
          updated_at?: string
        }
        Update: {
          billable?: boolean
          created_at?: string
          description?: string | null
          family?: string
          implementation_status?: string
          metadata?: NonNullable<Json>
          name?: string
          owner_product_key?: string | null
          provisioning_mode?: string
          service_key?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_catalogue_owner_product_key_fkey"
            columns: ["owner_product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
        ]
      }
      service_dependencies: {
        Row: {
          depends_on_service_key: string
          required: boolean
          service_key: string
        }
        ComputedFields: never
        Insert: {
          depends_on_service_key: string
          required?: boolean
          service_key: string
        }
        Update: {
          depends_on_service_key?: string
          required?: boolean
          service_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_dependencies_depends_on_service_key_fkey"
            columns: ["depends_on_service_key"]
            isOneToOne: false
            referencedRelation: "service_catalogue"
            referencedColumns: ["service_key"]
          },
          {
            foreignKeyName: "service_dependencies_service_key_fkey"
            columns: ["service_key"]
            isOneToOne: false
            referencedRelation: "service_catalogue"
            referencedColumns: ["service_key"]
          },
        ]
      }
      support_tickets: {
        Row: {
          assigned_user_id: string | null
          channel: string
          created_at: string
          description: string | null
          id: string
          metadata: NonNullable<Json>
          person_id: string | null
          priority: string
          product_key: string | null
          resolved_at: string | null
          sla_due_at: string | null
          source_ref: string | null
          status: string
          subject: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_user_id?: string | null
          channel?: string
          created_at?: string
          description?: string | null
          id?: string
          metadata?: NonNullable<Json>
          person_id?: string | null
          priority?: string
          product_key?: string | null
          resolved_at?: string | null
          sla_due_at?: string | null
          source_ref?: string | null
          status?: string
          subject: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          assigned_user_id?: string | null
          channel?: string
          created_at?: string
          description?: string | null
          id?: string
          metadata?: NonNullable<Json>
          person_id?: string | null
          priority?: string
          product_key?: string | null
          resolved_at?: string | null
          sla_due_at?: string | null
          source_ref?: string | null
          status?: string
          subject?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "crm_people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "support_tickets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_blueprints: {
        Row: {
          blueprint_key: string
          category: string
          country_code: string | null
          created_at: string
          description: string | null
          metadata: NonNullable<Json>
          name: string
          status: string
        }
        ComputedFields: never
        Insert: {
          blueprint_key: string
          category: string
          country_code?: string | null
          created_at?: string
          description?: string | null
          metadata?: NonNullable<Json>
          name: string
          status?: string
        }
        Update: {
          blueprint_key?: string
          category?: string
          country_code?: string | null
          created_at?: string
          description?: string | null
          metadata?: NonNullable<Json>
          name?: string
          status?: string
        }
        Relationships: []
      }
      tenant_branding: {
        Row: {
          brand_name: string | null
          dark_logo_url: string | null
          email_from_address: string | null
          email_from_name: string | null
          favicon_url: string | null
          font_family: string | null
          logo_url: string | null
          metadata: NonNullable<Json>
          primary_colour: string | null
          privacy_url: string | null
          secondary_colour: string | null
          sms_sender: string | null
          socials: NonNullable<Json>
          support_email: string | null
          support_phone: string | null
          tenant_id: string
          terms_url: string | null
          updated_at: string
          whatsapp_sender: string | null
        }
        ComputedFields: never
        Insert: {
          brand_name?: string | null
          dark_logo_url?: string | null
          email_from_address?: string | null
          email_from_name?: string | null
          favicon_url?: string | null
          font_family?: string | null
          logo_url?: string | null
          metadata?: NonNullable<Json>
          primary_colour?: string | null
          privacy_url?: string | null
          secondary_colour?: string | null
          sms_sender?: string | null
          socials?: NonNullable<Json>
          support_email?: string | null
          support_phone?: string | null
          tenant_id: string
          terms_url?: string | null
          updated_at?: string
          whatsapp_sender?: string | null
        }
        Update: {
          brand_name?: string | null
          dark_logo_url?: string | null
          email_from_address?: string | null
          email_from_name?: string | null
          favicon_url?: string | null
          font_family?: string | null
          logo_url?: string | null
          metadata?: NonNullable<Json>
          primary_colour?: string | null
          privacy_url?: string | null
          secondary_colour?: string | null
          sms_sender?: string | null
          socials?: NonNullable<Json>
          support_email?: string | null
          support_phone?: string | null
          tenant_id?: string
          terms_url?: string | null
          updated_at?: string
          whatsapp_sender?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_branding_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_brands: {
        Row: {
          created_at: string
          id: string
          is_primary: boolean
          logo_url: string | null
          name: string
          product_key: string | null
          slug: string
          tenant_id: string
          theme: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_primary?: boolean
          logo_url?: string | null
          name: string
          product_key?: string | null
          slug: string
          tenant_id: string
          theme?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_primary?: boolean
          logo_url?: string | null
          name?: string
          product_key?: string | null
          slug?: string
          tenant_id?: string
          theme?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_brands_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "tenant_brands_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_data_routes: {
        Row: {
          config: NonNullable<Json>
          connection_ref: string | null
          data_region: string
          product_key: string
          routing_mode: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          connection_ref?: string | null
          data_region?: string
          product_key: string
          routing_mode?: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          config?: NonNullable<Json>
          connection_ref?: string | null
          data_region?: string
          product_key?: string
          routing_mode?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_data_routes_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "tenant_data_routes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_domain_verification_attempts: {
        Row: {
          checked_at: string
          dns_verified: boolean
          domain: string
          domain_id: string
          failure_reason: string | null
          http_status: number | null
          id: number
          observed_txt: NonNullable<Json>
          ssl_active: boolean
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          dns_verified: boolean
          domain: string
          domain_id: string
          failure_reason?: string | null
          http_status?: number | null
          id?: never
          observed_txt?: NonNullable<Json>
          ssl_active: boolean
          tenant_id: string
        }
        Update: {
          checked_at?: string
          dns_verified?: boolean
          domain?: string
          domain_id?: string
          failure_reason?: string | null
          http_status?: number | null
          id?: never
          observed_txt?: NonNullable<Json>
          ssl_active?: boolean
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_domain_verification_attempts_domain_id_fkey"
            columns: ["domain_id"]
            isOneToOne: false
            referencedRelation: "tenant_domains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_domain_verification_attempts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_domains: {
        Row: {
          created_at: string
          domain: string
          domain_type: string
          failure_reason: string | null
          id: string
          is_primary: boolean
          last_checked_at: string | null
          metadata: NonNullable<Json>
          product_key: string | null
          ssl_activated_at: string | null
          ssl_status: string
          tenant_id: string
          updated_at: string
          verification_attempts: number
          verification_method: string
          verification_record_name: string
          verification_record_value: string
          verification_status: string
          verification_token: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          domain: string
          domain_type?: string
          failure_reason?: string | null
          id?: string
          is_primary?: boolean
          last_checked_at?: string | null
          metadata?: NonNullable<Json>
          product_key?: string | null
          ssl_activated_at?: string | null
          ssl_status?: string
          tenant_id: string
          updated_at?: string
          verification_attempts?: number
          verification_method?: string
          verification_record_name: string
          verification_record_value: string
          verification_status?: string
          verification_token: string
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          domain?: string
          domain_type?: string
          failure_reason?: string | null
          id?: string
          is_primary?: boolean
          last_checked_at?: string | null
          metadata?: NonNullable<Json>
          product_key?: string | null
          ssl_activated_at?: string | null
          ssl_status?: string
          tenant_id?: string
          updated_at?: string
          verification_attempts?: number
          verification_method?: string
          verification_record_name?: string
          verification_record_value?: string
          verification_status?: string
          verification_token?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_domains_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "tenant_domains_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_locations: {
        Row: {
          address: NonNullable<Json>
          brand_id: string | null
          code: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          name: string
          status: string
          tenant_id: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: NonNullable<Json>
          brand_id?: string | null
          code: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          name: string
          status?: string
          tenant_id: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          address?: NonNullable<Json>
          brand_id?: string | null
          code?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          name?: string
          status?: string
          tenant_id?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_locations_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "tenant_brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_locations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_members: {
        Row: {
          created_at: string
          role: Database["public"]["Enums"]["app_role"]
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role?: Database["public"]["Enums"]["app_role"]
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: Database["public"]["Enums"]["app_role"]
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_members_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_products: {
        Row: {
          activated_at: string | null
          base_url: string | null
          config: NonNullable<Json>
          external_tenant_id: string | null
          launch_status: string
          locale: string
          plan_key: string | null
          product_key: string
          region_key: string
          runtime_config: NonNullable<Json>
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          base_url?: string | null
          config?: NonNullable<Json>
          external_tenant_id?: string | null
          launch_status?: string
          locale?: string
          plan_key?: string | null
          product_key: string
          region_key?: string
          runtime_config?: NonNullable<Json>
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          activated_at?: string | null
          base_url?: string | null
          config?: NonNullable<Json>
          external_tenant_id?: string | null
          launch_status?: string
          locale?: string
          plan_key?: string | null
          product_key?: string
          region_key?: string
          runtime_config?: NonNullable<Json>
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_products_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "tenant_products_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_services: {
        Row: {
          billing_reference: string | null
          config: NonNullable<Json>
          service_key: string
          source: string
          status: string
          tenant_id: string
          updated_at: string
          valid_from: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          billing_reference?: string | null
          config?: NonNullable<Json>
          service_key: string
          source?: string
          status?: string
          tenant_id: string
          updated_at?: string
          valid_from?: string
          valid_until?: string | null
        }
        Update: {
          billing_reference?: string | null
          config?: NonNullable<Json>
          service_key?: string
          source?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          valid_from?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_services_service_key_fkey"
            columns: ["service_key"]
            isOneToOne: false
            referencedRelation: "service_catalogue"
            referencedColumns: ["service_key"]
          },
          {
            foreignKeyName: "tenant_services_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          country_code: string
          created_at: string
          currency: string
          id: string
          metadata: NonNullable<Json>
          name: string
          organisation_id: string
          slug: string
          status: string
          timezone: string
        }
        ComputedFields: never
        Insert: {
          country_code?: string
          created_at?: string
          currency?: string
          id?: string
          metadata?: NonNullable<Json>
          name: string
          organisation_id: string
          slug: string
          status?: string
          timezone?: string
        }
        Update: {
          country_code?: string
          created_at?: string
          currency?: string
          id?: string
          metadata?: NonNullable<Json>
          name?: string
          organisation_id?: string
          slug?: string
          status?: string
          timezone?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenants_organisation_id_fkey"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      treasury_review_cases: {
        Row: {
          account_count: number
          blocking_count: number
          breach_count: number
          created_at: string
          created_by: string
          id: string
          policy_digest: string
          product_key: string
          reconciled_count: number
          report_date: string
          report_digest: string
          report_mode: string
          reviewed_at: string | null
          reviewed_by: string | null
          reviewer_note: string | null
          risk_status: string
          source_status: string
          status: string
          tenant_id: string
          warning_count: number
        }
        ComputedFields: never
        Insert: {
          account_count: number
          blocking_count: number
          breach_count: number
          created_at?: string
          created_by: string
          id?: string
          policy_digest: string
          product_key?: string
          reconciled_count: number
          report_date: string
          report_digest: string
          report_mode: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_note?: string | null
          risk_status: string
          source_status: string
          status?: string
          tenant_id: string
          warning_count: number
        }
        Update: {
          account_count?: number
          blocking_count?: number
          breach_count?: number
          created_at?: string
          created_by?: string
          id?: string
          policy_digest?: string
          product_key?: string
          reconciled_count?: number
          report_date?: string
          report_digest?: string
          report_mode?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_note?: string | null
          risk_status?: string
          source_status?: string
          status?: string
          tenant_id?: string
          warning_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "treasury_review_cases_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      treasury_review_events: {
        Row: {
          actor_id: string
          case_id: string
          created_at: string
          event_type: string
          id: string
          note: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          case_id: string
          created_at?: string
          event_type: string
          id?: string
          note?: string | null
          tenant_id: string
        }
        Update: {
          actor_id?: string
          case_id?: string
          created_at?: string
          event_type?: string
          id?: string
          note?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "treasury_review_events_case_id_tenant_id_fkey"
            columns: ["case_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "treasury_review_cases"
            referencedColumns: ["id", "tenant_id"]
          },
        ]
      }
      treasury_schedule_drafts: {
        Row: {
          activation_status: string
          created_at: string
          created_by: string
          delivery_mode: string
          frequency: string
          id: string
          last_edited_by: string
          product_key: string
          proposed_at: string
          run_mode: string
          tenant_id: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activation_status?: string
          created_at?: string
          created_by: string
          delivery_mode?: string
          frequency?: string
          id?: string
          last_edited_by: string
          product_key?: string
          proposed_at?: string
          run_mode?: string
          tenant_id: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          activation_status?: string
          created_at?: string
          created_by?: string
          delivery_mode?: string
          frequency?: string
          id?: string
          last_edited_by?: string
          product_key?: string
          proposed_at?: string
          run_mode?: string
          tenant_id?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "treasury_schedule_drafts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      treasury_shadow_run_receipts: {
        Row: {
          created_at: string
          execution_enabled: boolean
          execution_mode: string
          id: string
          report_date: string
          retention_until: string
          review_state: string
          risk_status: string
          source_bundle_sha256: string
          source_count: number
          source_status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          execution_enabled?: boolean
          execution_mode?: string
          id?: string
          report_date: string
          retention_until?: string
          review_state?: string
          risk_status: string
          source_bundle_sha256: string
          source_count?: number
          source_status: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          execution_enabled?: boolean
          execution_mode?: string
          id?: string
          report_date?: string
          retention_until?: string
          review_state?: string
          risk_status?: string
          source_bundle_sha256?: string
          source_count?: number
          source_status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "treasury_shadow_run_receipts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      treasury_shadow_run_sources: {
        Row: {
          receipt_id: string
          run_id: string
          source_kind: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          receipt_id: string
          run_id: string
          source_kind: string
          tenant_id: string
        }
        Update: {
          receipt_id?: string
          run_id?: string
          source_kind?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "treasury_shadow_run_sources_receipt_id_tenant_id_fkey"
            columns: ["receipt_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "treasury_signed_source_receipts"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "treasury_shadow_run_sources_run_id_tenant_id_fkey"
            columns: ["run_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "treasury_shadow_run_receipts"
            referencedColumns: ["id", "tenant_id"]
          },
        ]
      }
      treasury_signed_source_receipts: {
        Row: {
          event_id: string
          id: string
          key_id: string
          provider_key: string
          received_at: string
          retention_until: string
          signature_verified: boolean
          source_bytes: number
          source_digest_sha256: string
          source_kind: string
          tenant_id: string
          verification_mode: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          id?: string
          key_id: string
          provider_key: string
          received_at: string
          retention_until?: string
          signature_verified: boolean
          source_bytes: number
          source_digest_sha256: string
          source_kind: string
          tenant_id: string
          verification_mode?: string
          verified_at?: string
        }
        Update: {
          event_id?: string
          id?: string
          key_id?: string
          provider_key?: string
          received_at?: string
          retention_until?: string
          signature_verified?: boolean
          source_bytes?: number
          source_digest_sha256?: string
          source_kind?: string
          tenant_id?: string
          verification_mode?: string
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "treasury_signed_source_receipts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      treasury_source_requests: {
        Row: {
          created_at: string
          id: string
          product_key: string
          provider_family: string
          provider_key: string
          rationale: string
          requested_by: string
          source_kind: string
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_key?: string
          provider_family: string
          provider_key: string
          rationale: string
          requested_by: string
          source_kind: string
          status?: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          product_key?: string
          provider_family?: string
          provider_key?: string
          rationale?: string
          requested_by?: string
          source_kind?: string
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "treasury_source_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      treasury_verified_sources: {
        Row: {
          last_successful_read_at: string | null
          product_key: string
          proof_reference: string | null
          provider_family: string
          provider_key: string
          read_only: boolean
          source_kind: string
          status: string
          tenant_id: string
          valid_until: string | null
          verified_at: string | null
          verified_scopes: string[]
        }
        ComputedFields: never
        Insert: {
          last_successful_read_at?: string | null
          product_key?: string
          proof_reference?: string | null
          provider_family: string
          provider_key: string
          read_only?: boolean
          source_kind: string
          status?: string
          tenant_id: string
          valid_until?: string | null
          verified_at?: string | null
          verified_scopes?: string[]
        }
        Update: {
          last_successful_read_at?: string | null
          product_key?: string
          proof_reference?: string | null
          provider_family?: string
          provider_key?: string
          read_only?: boolean
          source_kind?: string
          status?: string
          tenant_id?: string
          valid_until?: string | null
          verified_at?: string | null
          verified_scopes?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "treasury_verified_sources_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      twilio_reception_message_receipts: {
        Row: {
          id: string
          provider_account_sid: string
          provider_message_sid: string
          received_at: string
          session_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          provider_account_sid: string
          provider_message_sid: string
          received_at?: string
          session_id: string
          tenant_id: string
        }
        Update: {
          id?: string
          provider_account_sid?: string
          provider_message_sid?: string
          received_at?: string
          session_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "twilio_reception_message_receipts_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "reception_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "twilio_reception_message_receipts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_events: {
        Row: {
          created_at: string
          id: string
          idempotency_key: string
          metadata: NonNullable<Json>
          metric_key: string
          occurred_at: string
          product_key: string
          quantity: number
          service_key: string | null
          tenant_id: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          idempotency_key: string
          metadata?: NonNullable<Json>
          metric_key: string
          occurred_at?: string
          product_key: string
          quantity?: number
          service_key?: string | null
          tenant_id: string
          unit?: string
        }
        Update: {
          created_at?: string
          id?: string
          idempotency_key?: string
          metadata?: NonNullable<Json>
          metric_key?: string
          occurred_at?: string
          product_key?: string
          quantity?: number
          service_key?: string | null
          tenant_id?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "usage_events_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "usage_events_service_key_fkey"
            columns: ["service_key"]
            isOneToOne: false
            referencedRelation: "service_catalogue"
            referencedColumns: ["service_key"]
          },
          {
            foreignKeyName: "usage_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      web_intel_changes: {
        Row: {
          change_kind: string
          current_sha256: string
          detected_at: string
          id: string
          job_id: string
          new_document_id: string | null
          previous_document_id: string | null
          previous_sha256: string | null
          product_key: string
          source_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          change_kind: string
          current_sha256: string
          detected_at?: string
          id?: string
          job_id: string
          new_document_id?: string | null
          previous_document_id?: string | null
          previous_sha256?: string | null
          product_key: string
          source_id: string
          tenant_id: string
        }
        Update: {
          change_kind?: string
          current_sha256?: string
          detected_at?: string
          id?: string
          job_id?: string
          new_document_id?: string | null
          previous_document_id?: string | null
          previous_sha256?: string | null
          product_key?: string
          source_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "web_intel_changes_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "web_intel_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_intel_changes_new_document_id_fkey"
            columns: ["new_document_id"]
            isOneToOne: false
            referencedRelation: "web_intel_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_intel_changes_previous_document_id_fkey"
            columns: ["previous_document_id"]
            isOneToOne: false
            referencedRelation: "web_intel_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_intel_changes_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "web_intel_changes_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "web_intel_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_intel_changes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      web_intel_documents: {
        Row: {
          captured_at: string
          content_sha256: string
          content_text: string
          content_type: string
          id: string
          job_id: string
          product_key: string
          retention_until: string
          source_id: string
          source_url: string
          tenant_id: string
          title: string
          trust_level: string
        }
        ComputedFields: never
        Insert: {
          captured_at?: string
          content_sha256: string
          content_text: string
          content_type?: string
          id?: string
          job_id: string
          product_key: string
          retention_until?: string
          source_id: string
          source_url: string
          tenant_id: string
          title: string
          trust_level?: string
        }
        Update: {
          captured_at?: string
          content_sha256?: string
          content_text?: string
          content_type?: string
          id?: string
          job_id?: string
          product_key?: string
          retention_until?: string
          source_id?: string
          source_url?: string
          tenant_id?: string
          title?: string
          trust_level?: string
        }
        Relationships: [
          {
            foreignKeyName: "web_intel_documents_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "web_intel_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_intel_documents_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "web_intel_documents_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "web_intel_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_intel_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      web_intel_events: {
        Row: {
          created_at: string
          details: NonNullable<Json>
          event_type: string
          id: number
          job_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: NonNullable<Json>
          event_type: string
          id?: never
          job_id: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          details?: NonNullable<Json>
          event_type?: string
          id?: never
          job_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "web_intel_events_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "web_intel_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_intel_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      web_intel_jobs: {
        Row: {
          attempts: number
          completed_at: string | null
          created_at: string
          failure_reason: string | null
          http_status: number | null
          id: string
          idempotency_key: string
          lease_expires_at: string | null
          lease_token: string | null
          monitor_id: string | null
          product_key: string
          requested_by: string
          source_id: string
          started_at: string | null
          status: string
          tenant_id: string
          trigger_kind: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          failure_reason?: string | null
          http_status?: number | null
          id?: string
          idempotency_key: string
          lease_expires_at?: string | null
          lease_token?: string | null
          monitor_id?: string | null
          product_key: string
          requested_by: string
          source_id: string
          started_at?: string | null
          status?: string
          tenant_id: string
          trigger_kind?: string
        }
        Update: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          failure_reason?: string | null
          http_status?: number | null
          id?: string
          idempotency_key?: string
          lease_expires_at?: string | null
          lease_token?: string | null
          monitor_id?: string | null
          product_key?: string
          requested_by?: string
          source_id?: string
          started_at?: string | null
          status?: string
          tenant_id?: string
          trigger_kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "web_intel_jobs_monitor_id_fkey"
            columns: ["monitor_id"]
            isOneToOne: false
            referencedRelation: "web_intel_monitors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_intel_jobs_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "web_intel_jobs_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "web_intel_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_intel_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_intel_jobs_tenant_id_product_key_fkey"
            columns: ["tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "tenant_products"
            referencedColumns: ["tenant_id", "product_key"]
          },
        ]
      }
      web_intel_monitors: {
        Row: {
          created_at: string
          created_by: string
          enabled: boolean
          id: string
          interval_hours: number
          last_enqueued_at: string | null
          last_observed_at: string | null
          next_due_at: string | null
          product_key: string
          retention_days: number
          source_id: string
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          enabled?: boolean
          id?: string
          interval_hours?: number
          last_enqueued_at?: string | null
          last_observed_at?: string | null
          next_due_at?: string | null
          product_key: string
          retention_days?: number
          source_id: string
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          enabled?: boolean
          id?: string
          interval_hours?: number
          last_enqueued_at?: string | null
          last_observed_at?: string | null
          next_due_at?: string | null
          product_key?: string
          retention_days?: number
          source_id?: string
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "web_intel_monitors_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "product_catalogue"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "web_intel_monitors_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "web_intel_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_intel_monitors_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_intel_monitors_tenant_id_product_key_fkey"
            columns: ["tenant_id", "product_key"]
            isOneToOne: false
            referencedRelation: "tenant_products"
            referencedColumns: ["tenant_id", "product_key"]
          },
        ]
      }
      web_intel_sources: {
        Row: {
          category: string
          created_at: string
          hostname: string
          id: string
          max_chars: number
          name: string
          purpose: string
          requested_by: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          url: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          hostname: string
          id?: string
          max_chars?: number
          name: string
          purpose: string
          requested_by: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          url: string
        }
        Update: {
          category?: string
          created_at?: string
          hostname?: string
          id?: string
          max_chars?: number
          name?: string
          purpose?: string
          requested_by?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          url?: string
        }
        Relationships: []
      }
      whatsapp_channels: {
        Row: {
          access_token: string
          ai_enabled: boolean
          app_secret: string | null
          created_at: string
          display_phone: string | null
          external_tenant_id: string | null
          human_handoff_enabled: boolean
          id: string
          inbound_enabled: boolean
          is_primary: boolean
          label: string | null
          outbound_enabled: boolean
          phone_number_id: string
          product_key: string
          scope_id: string | null
          scope_kind: string
          status: string
          tenant_id: string
          updated_at: string
          verify_token: string
          waba_id: string | null
        }
        ComputedFields: never
        Insert: {
          access_token: string
          ai_enabled?: boolean
          app_secret?: string | null
          created_at?: string
          display_phone?: string | null
          external_tenant_id?: string | null
          human_handoff_enabled?: boolean
          id?: string
          inbound_enabled?: boolean
          is_primary?: boolean
          label?: string | null
          outbound_enabled?: boolean
          phone_number_id: string
          product_key?: string
          scope_id?: string | null
          scope_kind?: string
          status?: string
          tenant_id: string
          updated_at?: string
          verify_token: string
          waba_id?: string | null
        }
        Update: {
          access_token?: string
          ai_enabled?: boolean
          app_secret?: string | null
          created_at?: string
          display_phone?: string | null
          external_tenant_id?: string | null
          human_handoff_enabled?: boolean
          id?: string
          inbound_enabled?: boolean
          is_primary?: boolean
          label?: string | null
          outbound_enabled?: boolean
          phone_number_id?: string
          product_key?: string
          scope_id?: string | null
          scope_kind?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          verify_token?: string
          waba_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_channels_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_pilot_state: {
        Row: {
          changed_by: string
          revision: number
          state: NonNullable<Json>
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          changed_by: string
          revision: number
          state: NonNullable<Json>
          tenant_id: string
        }
        Update: {
          changed_by?: string
          revision?: number
          state?: NonNullable<Json>
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_pilot_state_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      aegis_post_orders_status: {
        Row: {
          content: string | null
          created_at: string | null
          created_by: string | null
          id: string | null
          is_current: boolean | null
          request_id: string | null
          site_id: string | null
          tenant_id: string | null
          title: string | null
          version: number | null
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string | null
          is_current?: never
          request_id?: string | null
          site_id?: string | null
          tenant_id?: string | null
          title?: string | null
          version?: number | null
        }
        Update: {
          content?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string | null
          is_current?: never
          request_id?: string | null
          site_id?: string | null
          tenant_id?: string | null
          title?: string | null
          version?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "aegis_post_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aegis_post_orders_tenant_id_site_id_fkey"
            columns: ["tenant_id", "site_id"]
            isOneToOne: false
            referencedRelation: "aegis_operations"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      whatsapp_channel_status: {
        Row: {
          ai_enabled: boolean | null
          display_phone: string | null
          external_tenant_id: string | null
          human_handoff_enabled: boolean | null
          id: string | null
          inbound_enabled: boolean | null
          is_primary: boolean | null
          label: string | null
          outbound_enabled: boolean | null
          product_key: string | null
          scope_id: string | null
          scope_kind: string | null
          status: string | null
          tenant_id: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          ai_enabled?: boolean | null
          display_phone?: string | null
          external_tenant_id?: string | null
          human_handoff_enabled?: boolean | null
          id?: string | null
          inbound_enabled?: boolean | null
          is_primary?: boolean | null
          label?: string | null
          outbound_enabled?: boolean | null
          product_key?: string | null
          scope_id?: string | null
          scope_kind?: string | null
          status?: string | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          ai_enabled?: boolean | null
          display_phone?: string | null
          external_tenant_id?: string | null
          human_handoff_enabled?: boolean | null
          id?: string | null
          inbound_enabled?: boolean | null
          is_primary?: boolean | null
          label?: string | null
          outbound_enabled?: boolean | null
          product_key?: string | null
          scope_id?: string | null
          scope_kind?: string | null
          status?: string | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_channels_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      add_procurement_requirement: {
        Args: { _assessment: string; _template: Json }
        Returns: string
      }
      aegis_member_access: {
        Args: { _admin?: boolean; _tenant: string }
        Returns: boolean
      }
      aegis_site_resource_access: {
        Args: { _site: string; _tenant: string }
        Returns: boolean
      }
      ai_workforce_check_task_capabilities: {
        Args: {
          _caps: string[]
          _employee: string
          _product: string
          _tenant: string
        }
        Returns: string[]
      }
      ai_workforce_check_trigger: { Args: { _trigger: Json }; Returns: Json }
      ai_workforce_require_admin: {
        Args: { _product: string; _tenant: string }
        Returns: undefined
      }
      apply_service_with_dependencies: {
        Args: { _service: string; _source?: string; _tenant: string }
        Returns: undefined
      }
      automation_enqueue_for_event: {
        Args: { _event: string }
        Returns: number
      }
      bi_powerbi_reserve_run: {
        Args: {
          _action: string
          _model?: string
          _request_hash?: string
          _tenant: string
          _user: string
        }
        Returns: string
      }
      can_write: { Args: { _tenant: string; _user: string }; Returns: boolean }
      cancel_budgeted_ai_agent: {
        Args: { _run: string; _tenant: string }
        Returns: Json
      }
      claim_web_intel_job: { Args: Record<PropertyKey, never>; Returns: Json }
      configure_ai_spend_budget: {
        Args: {
          _currency: string
          _limit: number
          _product: string
          _tenant: string
        }
        Returns: {
          currency: string
          limit_minor: number
          period_month: string
          product_key: string
          reserved_minor: number
          spent_minor: number
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "ai_spend_budgets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      configure_web_intel_monitor: {
        Args: {
          _enabled: boolean
          _interval_hours: number
          _product: string
          _retention_days: number
          _source: string
          _tenant: string
        }
        Returns: {
          created_at: string
          created_by: string
          enabled: boolean
          id: string
          interval_hours: number
          last_enqueued_at: string | null
          last_observed_at: string | null
          next_due_at: string | null
          product_key: string
          retention_days: number
          source_id: string
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "web_intel_monitors"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      connect_authorised: {
        Args: {
          p_capability: string
          p_external: string
          p_product: string
          p_tenant: string
        }
        Returns: boolean
      }
      connect_can_read: {
        Args: { p_actor: string; p_channel: string; p_tenant: string }
        Returns: boolean
      }
      connect_claim: {
        Args: { p_release: boolean; p_tenant: string; p_thread: string }
        Returns: undefined
      }
      connect_consume: {
        Args: {
          p_action: string
          p_consumer: string
          p_event: string
          p_external: string
          p_product: string
          p_scope: string
          p_tenant: string
          p_token: string
        }
        Returns: Json
      }
      connect_contact_visible: {
        Args: { p_contact: string; p_tenant: string }
        Returns: boolean
      }
      connect_receipt: {
        Args: {
          p_channel: string
          p_message?: string
          p_provider: string
          p_status: string
          p_tenant: string
        }
        Returns: string
      }
      connect_receive: {
        Args: {
          p_body: string
          p_channel: string
          p_kind: string
          p_name: string
          p_provider: string
          p_sender: string
          p_tenant: string
          p_time: string
        }
        Returns: undefined
      }
      connect_reserve: {
        Args: {
          p_actor: string
          p_attempt: string
          p_body: string
          p_channel: string
          p_event: string
          p_language: string
          p_template: string
          p_tenant: string
          p_thread: string
          p_to: string
        }
        Returns: string
      }
      connect_service_append: {
        Args: {
          p_binding: string
          p_digest: string
          p_event: string
          p_external: string
          p_kind: string
          p_limit: number
          p_product: string
          p_revision: number
          p_scope: string
          p_sender: string
          p_session: string
          p_snapshot: Json
          p_tenant: string
        }
        Returns: number
      }
      connect_set_access: {
        Args: {
          p_actor: string
          p_channel: string
          p_grant: boolean
          p_tenant: string
        }
        Returns: undefined
      }
      connect_usage: {
        Args: { p_tenant: string }
        Returns: {
          activity: string
          oldest: string
          product: string
          scope: string
          source: string
          state: string
          units: number
        }[]
      }
      create_ai_employee_draft: {
        Args: {
          _blueprint: string
          _name: string
          _product: string
          _role: string
          _tenant: string
        }
        Returns: string
      }
      create_ai_employee_task: {
        Args: {
          _capabilities: string[]
          _criteria: string
          _employee: string
          _objective: string
          _output_spec: string
          _product: string
          _request_key: string
          _tenant: string
          _title: string
          _trigger: Json
        }
        Returns: string
      }
      create_ai_workforce_shadow_team: {
        Args: {
          _name: string
          _product: string
          _purpose: string
          _tenant: string
        }
        Returns: string
      }
      create_my_tenant: {
        Args: { _name: string; _slug: string }
        Returns: Json
      }
      create_procurement_assessment: {
        Args: {
          _buyer: string
          _country: string
          _entity: string
          _name: string
          _pack: string
          _scope: string
          _workspace: string
        }
        Returns: string
      }
      create_rrci_workspace: {
        Args: { _environment: string; _name: string; _tenant: string }
        Returns: string
      }
      crm_complete_deal_followup: {
        Args: { _expected_updated_at: string; _task: string; _tenant: string }
        Returns: {
          assignee_user_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_at: string | null
          external_ref: string | null
          id: string
          metadata: NonNullable<Json>
          priority: string
          related_id: string | null
          related_type: string | null
          source_product_key: string | null
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "crm_tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      crm_convert_lead: {
        Args: {
          _amount?: number
          _currency?: string
          _expected_updated_at: string
          _lead: string
          _stage: string
          _tenant: string
        }
        Returns: {
          amount: number | null
          company_id: string | null
          created_at: string
          currency: string | null
          expected_close_at: string | null
          external_ref: string | null
          id: string
          metadata: NonNullable<Json>
          owner_user_id: string | null
          person_id: string | null
          pipeline_id: string
          probability_percent: number | null
          source_product_key: string | null
          stage_id: string
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "crm_opportunities"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      crm_edit_deal: {
        Args: {
          _amount: number
          _currency: string
          _deal: string
          _expected_close_at: string
          _expected_updated_at: string
          _tenant: string
          _title: string
        }
        Returns: {
          amount: number | null
          company_id: string | null
          created_at: string
          currency: string | null
          expected_close_at: string | null
          external_ref: string | null
          id: string
          metadata: NonNullable<Json>
          owner_user_id: string | null
          person_id: string | null
          pipeline_id: string
          probability_percent: number | null
          source_product_key: string | null
          stage_id: string
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "crm_opportunities"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      crm_edit_deal_followup: {
        Args: {
          _due_at: string
          _expected_updated_at: string
          _priority: string
          _task: string
          _tenant: string
          _title: string
        }
        Returns: {
          assignee_user_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_at: string | null
          external_ref: string | null
          id: string
          metadata: NonNullable<Json>
          priority: string
          related_id: string | null
          related_type: string | null
          source_product_key: string | null
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "crm_tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      crm_ensure_default_pipeline: {
        Args: { _tenant: string }
        Returns: string
      }
      crm_log_deal_activity: {
        Args: {
          _deal: string
          _kind: string
          _request: string
          _summary: string
          _tenant: string
        }
        Returns: {
          activity_type: string
          actor_user_id: string | null
          case_id: string | null
          company_id: string | null
          conversation_id: string | null
          created_at: string
          external_ref: string | null
          id: string
          lead_id: string | null
          metadata: NonNullable<Json>
          occurred_at: string
          opportunity_id: string | null
          person_id: string | null
          source_product_key: string | null
          summary: string
          tenant_id: string
        }
        SetofOptions: {
          from: "*"
          to: "crm_activities"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      crm_move_opportunity: {
        Args: {
          _expected_updated_at: string
          _opportunity: string
          _stage: string
          _tenant: string
        }
        Returns: {
          amount: number | null
          company_id: string | null
          created_at: string
          currency: string | null
          expected_close_at: string | null
          external_ref: string | null
          id: string
          metadata: NonNullable<Json>
          owner_user_id: string | null
          person_id: string | null
          pipeline_id: string
          probability_percent: number | null
          source_product_key: string | null
          stage_id: string
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "crm_opportunities"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      factory_request_review: {
        Args: { p_product: string; p_tenant: string }
        Returns: string
      }
      factory_workspace_summary: { Args: { p_tenant: string }; Returns: Json }
      finish_web_intel_job: {
        Args: {
          _content: string
          _failure: string
          _http_status: number
          _job: string
          _lease: string
          _sha256: string
          _success: boolean
          _title: string
        }
        Returns: Json
      }
      get_control_plane_catalogue: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_fleetora_migration_readiness: {
        Args: { _product?: string; _tenant: string }
        Returns: Json
      }
      get_fleetora_operator_state: {
        Args: { _product?: string; _tenant: string }
        Returns: Json
      }
      get_product_location_links: { Args: { _tenant: string }; Returns: Json }
      get_rrci_access: { Args: { _workspace?: string }; Returns: Json }
      get_tenant_control_plane: { Args: { _tenant: string }; Returns: Json }
      get_tenant_product_readiness: {
        Args: { _product: string; _tenant: string }
        Returns: Json
      }
      growth_directory: {
        Args: {
          _brand: string
          _data?: Json
          _op: string
          _revision: number
          _tenant: string
        }
        Returns: Json
      }
      growth_directory_gateway: {
        Args: {
          _host: string
          _job?: string
          _op: string
          _tenant: string
          _version?: number
        }
        Returns: Json
      }
      growth_directory_notice: {
        Args: {
          _brand: string
          _host: string
          _mailbox: string
          _received: string
          _tenant: string
        }
        Returns: boolean
      }
      growth_recompute_customer_metrics: {
        Args: { _tenant: string }
        Returns: number
      }
      growth_research: {
        Args: {
          _action: string
          _brand: string
          _campaign: string
          _data: Json
          _tenant: string
        }
        Returns: Json
      }
      growth_research_worker: {
        Args: { _batch: Json; _tenant: string; _ticket: string }
        Returns: Json
      }
      growth_setup_actor_role: { Args: { _tenant: string }; Returns: string }
      growth_setup_blockers: {
        Args: { _product: string; _services: string[]; _tenant: string }
        Returns: Json
      }
      growth_setup_decide: {
        Args: {
          _decision: string
          _expected_revision: number
          _note?: string
          _product: string
          _request: string
          _tenant: string
        }
        Returns: Json
      }
      growth_setup_list_workspaces: {
        Args: { _limit?: number; _offset?: number }
        Returns: Json
      }
      growth_setup_request: {
        Args: {
          _include_creative: boolean
          _note?: string
          _product: string
          _request_key: string
          _tenant: string
        }
        Returns: Json
      }
      growth_setup_request_doc: {
        Args: {
          r: Omit<
            Database["public"]["Tables"]["growth_setup_requests"]["Row"],
            Database["public"]["Tables"]["growth_setup_requests"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      growth_setup_save_writer: {
        Args: {
          _environment: string
          _max_tokens: number
          _model: string
          _product: string
          _provider: string
          _tenant: string
        }
        Returns: string
      }
      growth_setup_service_keys: {
        Args: { _include_creative: boolean; _product: string }
        Returns: string[]
      }
      growth_setup_workspace: {
        Args: { _include_creative?: boolean; _product: string; _tenant: string }
        Returns: Json
      }
      growth_studio_access: {
        Args: { _product: string; _tenant: string }
        Returns: Json
      }
      growth_studio_assert_access: {
        Args: { _mode: string; _product: string; _tenant: string }
        Returns: undefined
      }
      growth_studio_assert_reviewable: {
        Args: {
          r: Omit<
            Database["public"]["Tables"]["growth_studio_runs"]["Row"],
            Database["public"]["Tables"]["growth_studio_runs"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      growth_studio_assert_service_scope: {
        Args: {
          _brand: string
          _capability: string
          _credential: string
          _product: string
          _tenant: string
        }
        Returns: undefined
      }
      growth_studio_brand_doc: {
        Args: {
          r: Omit<
            Database["public"]["Tables"]["growth_studio_brands"]["Row"],
            Database["public"]["Tables"]["growth_studio_brands"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      growth_studio_campaign_doc: {
        Args: {
          r: Omit<
            Database["public"]["Tables"]["growth_studio_campaigns"]["Row"],
            Database["public"]["Tables"]["growth_studio_campaigns"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      growth_studio_can_access: {
        Args: {
          _actor: string
          _mode?: string
          _product: string
          _tenant: string
        }
        Returns: boolean
      }
      growth_studio_evidence_doc: {
        Args: {
          r: Omit<
            Database["public"]["Tables"]["growth_studio_evidence"]["Row"],
            Database["public"]["Tables"]["growth_studio_evidence"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      growth_studio_export_product_campaign: {
        Args: {
          _brand: string
          _credential: string
          _product: string
          _run: string
          _tenant: string
        }
        Returns: Json
      }
      growth_studio_finish_run: {
        Args: {
          _claim_token: string
          _error: string
          _product: string
          _result: Json
          _run: string
          _status: string
          _tenant: string
        }
        Returns: Json
      }
      growth_studio_get_run: {
        Args: { _product: string; _run: string; _tenant: string }
        Returns: Json
      }
      growth_studio_handoff_access: {
        Args: { _id: string; _mode: string; _target: string }
        Returns: boolean
      }
      growth_studio_handoff_run: {
        Args: {
          _expected_revision: number
          _product: string
          _run: string
          _tenant: string
        }
        Returns: Json
      }
      growth_studio_ingest_product_evidence: {
        Args: {
          _brand: string
          _credential: string
          _data: Json
          _external_ref: string
          _product: string
          _tenant: string
        }
        Returns: Json
      }
      growth_studio_review_run: {
        Args: {
          _decision: string
          _expected_revision: number
          _note: string
          _product: string
          _run: string
          _tenant: string
        }
        Returns: Json
      }
      growth_studio_run_current: {
        Args: {
          r: Omit<
            Database["public"]["Tables"]["growth_studio_runs"]["Row"],
            Database["public"]["Tables"]["growth_studio_runs"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      growth_studio_run_doc: {
        Args: {
          r: Omit<
            Database["public"]["Tables"]["growth_studio_runs"]["Row"],
            Database["public"]["Tables"]["growth_studio_runs"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      growth_studio_save_brand: {
        Args: {
          _data: Json
          _expected_revision: number
          _id: string
          _product: string
          _tenant: string
        }
        Returns: Json
      }
      growth_studio_save_campaign: {
        Args: {
          _brand: string
          _data: Json
          _expected_revision: number
          _id: string
          _product: string
          _tenant: string
        }
        Returns: Json
      }
      growth_studio_save_evidence: {
        Args: {
          _brand: string
          _data: Json
          _expected_revision: number
          _id: string
          _product: string
          _tenant: string
        }
        Returns: Json
      }
      growth_studio_snapshot: {
        Args: { _campaign: string; _product: string; _tenant: string }
        Returns: Json
      }
      growth_studio_start_run: {
        Args: {
          _campaign: string
          _classifier_binding: string
          _model: string
          _product: string
          _provider: string
          _request_key: string
          _tenant: string
          _writer_binding: string
        }
        Returns: Json
      }
      growth_studio_workspace: {
        Args: { _product: string; _tenant: string }
        Returns: Json
      }
      growth_syndriva_campaign_current: {
        Args: { _campaign: string; _tenant: string }
        Returns: boolean
      }
      growth_syndriva_fingerprint: {
        Args: { _snapshot: Json }
        Returns: string
      }
      growth_syndriva_import_source: {
        Args: { _brand: string; _listing: string; _tenant: string }
        Returns: Json
      }
      growth_syndriva_list_sources: {
        Args: { _brand: string; _offset?: number; _tenant: string }
        Returns: Json
      }
      growth_syndriva_schema_ready: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      growth_syndriva_source_current: {
        Args: {
          s: Omit<
            Database["public"]["Tables"]["growth_syndriva_sources"]["Row"],
            Database["public"]["Tables"]["growth_syndriva_sources"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      growth_syndriva_source_snapshot: {
        Args: { _listing: string; _tenant: string }
        Returns: Json
      }
      haccora_counts_evidence_valid: { Args: { p: Json }; Returns: boolean }
      has_tenant_entitlement: {
        Args: { _service: string; _tenant: string }
        Returns: boolean
      }
      has_tenant_role: {
        Args: {
          _roles: Database["public"]["Enums"]["app_role"][]
          _tenant: string
          _user: string
        }
        Returns: boolean
      }
      is_organisation_member: {
        Args: { _organisation: string; _user: string }
        Returns: boolean
      }
      is_platform_admin: { Args: { _user: string }; Returns: boolean }
      is_tenant_member: {
        Args: { _tenant: string; _user: string }
        Returns: boolean
      }
      notification_enqueue: {
        Args: {
          _channel: string
          _idempotency: string
          _payload: Json
          _person: string
          _product: string
          _purpose: string
          _recipient: Json
          _template: string
          _tenant: string
        }
        Returns: string
      }
      omni_course_space_v1: { Args: { p_institution: string }; Returns: string }
      omni_course_v1: {
        Args: {
          p_action: string
          p_data: Json
          p_space: string
          p_subject: string
        }
        Returns: Json
      }
      omni_delivery_v1: { Args: { p_space: string }; Returns: Json }
      order_create_manual_session: {
        Args: {
          _brand: string
          _channel: string
          _customer_name: string
          _customer_phone: string
          _expires_minutes?: number
          _idempotency: string
          _location: string
          _order: Json
          _product: string
          _tenant: string
        }
        Returns: string
      }
      order_mark_payment_requested: {
        Args: {
          _expires_at: string
          _idempotency: string
          _metadata?: Json
          _payment_url: string
          _provider_key: string
          _provider_reference: string
          _session: string
        }
        Returns: string
      }
      platform_apply_blueprint: {
        Args: { _blueprint: string; _tenant: string }
        Returns: undefined
      }
      platform_bind_fleetora_tenant: {
        Args: {
          _base_url: string
          _blueprint?: string
          _brand_name: string
          _brand_slug: string
          _external_tenant_id: string
          _landlord_instance: string
          _tenant: string
          _variant: string
        }
        Returns: Json
      }
      platform_bootstrap_dishbee_pilot: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      platform_create_landlord_instance: {
        Args: {
          _branding?: Json
          _instance_key: string
          _name: string
          _organisation: string
          _policy?: Json
          _product: string
          _region: string
        }
        Returns: string
      }
      platform_create_masked_voice_session: {
        Args: {
          _channel: string
          _consent_attested?: boolean
          _participant_a: string
          _participant_b: string
          _product: string
          _provider_account_sid: string
          _tenant: string
          _ttl_minutes?: number
        }
        Returns: string
      }
      platform_create_tenant: {
        Args: {
          _blueprint_key?: string
          _country_code?: string
          _currency?: string
          _organisation_id: string
          _organisation_name: string
          _slug: string
          _tenant_name: string
          _timezone?: string
        }
        Returns: string
      }
      platform_dishbee_family_readiness: {
        Args: { _tenant: string }
        Returns: Json
      }
      platform_enable_haccora_dishbee_pilot: {
        Args: { _enable_ai?: boolean }
        Returns: Json
      }
      platform_enable_haccora_for_dishbee: {
        Args: { _enable_ai?: boolean; _tenant: string }
        Returns: Json
      }
      platform_haccora_pilot_readiness: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      platform_haccora_readiness: { Args: { _tenant: string }; Returns: Json }
      platform_link_product: {
        Args: {
          _base_url?: string
          _capabilities?: string[]
          _external_tenant_id: string
          _product: string
          _tenant: string
        }
        Returns: string
      }
      platform_list_tenants: { Args: Record<PropertyKey, never>; Returns: Json }
      platform_preview_dishbee_pilot: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      platform_request_domain_verification: {
        Args: { _domain: string; _tenant: string }
        Returns: string
      }
      platform_request_fleetora_cutover: {
        Args: {
          _product: string
          _reason: string
          _target_mode: string
          _tenant: string
        }
        Returns: string
      }
      platform_retry_haccora_provisioning: {
        Args: { _tenant: string }
        Returns: number
      }
      platform_review_fleetora_cutover: {
        Args: { _approval: string; _decision: string; _note?: string }
        Returns: undefined
      }
      platform_revoke_masked_voice_session: {
        Args: { _session: string; _tenant: string }
        Returns: boolean
      }
      platform_rotate_domain_challenge: {
        Args: { _domain: string; _tenant: string }
        Returns: Json
      }
      platform_set_branding: {
        Args: { _branding: Json; _tenant: string }
        Returns: undefined
      }
      platform_set_data_route: {
        Args: {
          _config?: Json
          _connection_ref: string
          _mode: string
          _product: string
          _region: string
          _tenant: string
        }
        Returns: undefined
      }
      platform_set_fleetora_feature_authority: {
        Args: {
          _authoritative: boolean
          _entitlements: string[]
          _product: string
          _tenant: string
        }
        Returns: Json
      }
      platform_set_fleetora_migration_mode: {
        Args: { _mode: string; _product: string; _tenant: string }
        Returns: Json
      }
      platform_set_product_credential: {
        Args: {
          _connection: string
          _credential_hash: string
          _suffix: string
          _valid_days?: number
        }
        Returns: Json
      }
      platform_set_service_credential: {
        Args: {
          _key_id: string
          _scopes: Json
          _secret_hash: string
          _secret_suffix: string
          _valid_days?: number
        }
        Returns: string
      }
      platform_set_tenant_product: {
        Args: {
          _config?: Json
          _enabled: boolean
          _product: string
          _tenant: string
        }
        Returns: undefined
      }
      platform_set_tenant_product_runtime: {
        Args: {
          _locale: string
          _product: string
          _region: string
          _runtime_config?: Json
          _tenant: string
        }
        Returns: undefined
      }
      platform_set_tenant_service: {
        Args: {
          _config?: Json
          _enabled: boolean
          _service: string
          _tenant: string
        }
        Returns: undefined
      }
      platform_upsert_domain: {
        Args: {
          _domain: string
          _primary?: boolean
          _product: string
          _tenant: string
        }
        Returns: string
      }
      platform_upsert_product_location_link: {
        Args: {
          _connection: string
          _external_location: string
          _metadata?: Json
          _tenant_location: string
        }
        Returns: string
      }
      platform_upsert_provider_binding: {
        Args: {
          _brand: string
          _config: Json
          _environment: string
          _location: string
          _product: string
          _provider: string
          _secret_refs: Json
          _tenant: string
        }
        Returns: string
      }
      platform_upsert_tenant_brand: {
        Args: {
          _logo_url?: string
          _name: string
          _primary?: boolean
          _product: string
          _slug: string
          _tenant: string
          _theme?: Json
        }
        Returns: string
      }
      platform_upsert_tenant_location: {
        Args: {
          _address?: Json
          _brand: string
          _code: string
          _name: string
          _status?: string
          _tenant: string
          _timezone?: string
        }
        Returns: string
      }
      practice_approve_submission: {
        Args: { _submission: string }
        Returns: undefined
      }
      practice_commit_portal_batch: {
        Args: {
          _actor: string
          _batch: string
          _files: Json
          _request: string
          _response: string
        }
        Returns: Json
      }
      practice_commit_portal_document: {
        Args: {
          _actor: string
          _document: string
          _mime: string
          _name: string
          _request: string
          _response: string
          _sha: string
          _size: number
        }
        Returns: string
      }
      practice_complete_phase: {
        Args: { _expected_version: number; _phase: string }
        Returns: number
      }
      practice_create_managed_engagement: {
        Args: {
          _client: string
          _external_due?: string
          _internal_due?: string
          _owner?: string
          _period_end: string
          _period_key: string
          _period_start: string
          _product: string
          _template: string
          _tenant: string
        }
        Returns: string
      }
      practice_issue_proposal: {
        Args: { _proposal: string }
        Returns: undefined
      }
      practice_portal_accept_proposal: {
        Args: { _accept: boolean; _proposal: string }
        Returns: undefined
      }
      practice_portal_respond_request: {
        Args: { _document?: string; _request: string; _response: string }
        Returns: undefined
      }
      practice_preflight_portal_batch: {
        Args: {
          _actor: string
          _batch: string
          _files: Json
          _request: string
          _response: string
        }
        Returns: string
      }
      practice_record_provider_signature: {
        Args: {
          _evidence_document?: string
          _metadata?: Json
          _provider_ref?: string
          _request: string
          _signed_at?: string
          _status: string
        }
        Returns: undefined
      }
      practice_record_provider_submission: {
        Args: {
          _evidence_document?: string
          _provider_ref?: string
          _response?: Json
          _status: string
          _submission: string
        }
        Returns: undefined
      }
      practice_request_page: {
        Args: {
          _client: string
          _engagement: string
          _filter: string
          _limit: number
          _offset: number
          _product: string
          _search: string
          _tenant: string
        }
        Returns: Json
      }
      practice_review_document_request: {
        Args: { _decision: string; _expected: string; _request: string }
        Returns: undefined
      }
      practice_wip_summary: { Args: { _engagement: string }; Returns: Json }
      preflight_ai_employee_task: {
        Args: {
          _employee: string
          _product: string
          _task: string
          _tenant: string
        }
        Returns: Json
      }
      preview_ai_employee: {
        Args: { _employee: string; _product: string; _tenant: string }
        Returns: {
          created_at: string
          created_by: string
          employee_id: string
          id: string
          product_key: string
          result: NonNullable<Json>
          revision: number
          tenant_id: string
        }
        SetofOptions: {
          from: "*"
          to: "ai_employee_previews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      preview_ai_workforce_shadow_team: {
        Args: { _product: string; _team: string; _tenant: string }
        Returns: Json
      }
      procurement_can: {
        Args: { _permission: string; _workspace: string }
        Returns: boolean
      }
      propose_web_intel_source: {
        Args: {
          _category: string
          _name: string
          _purpose: string
          _url: string
        }
        Returns: {
          category: string
          created_at: string
          hostname: string
          id: string
          max_chars: number
          name: string
          purpose: string
          requested_by: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          url: string
        }
        SetofOptions: {
          from: "*"
          to: "web_intel_sources"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      prune_web_intel_evidence: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      queue_budgeted_ai_agent: {
        Args: {
          _cached_tokens: number
          _currency: string
          _goal: string
          _idempotency: string
          _input_tokens: number
          _max_steps: number
          _model: string
          _output_tokens: number
          _product: string
          _profile: string
          _provider: string
          _tenant: string
          _tool_ceiling: number
          _use_case: string
        }
        Returns: Json
      }
      queue_provisioning: {
        Args: {
          _action: string
          _key: string
          _kind: string
          _payload?: Json
          _tenant: string
        }
        Returns: string
      }
      queue_web_intel_job: {
        Args: {
          _idempotency: string
          _product: string
          _source: string
          _tenant: string
        }
        Returns: {
          attempts: number
          completed_at: string | null
          created_at: string
          failure_reason: string | null
          http_status: number | null
          id: string
          idempotency_key: string
          lease_expires_at: string | null
          lease_token: string | null
          monitor_id: string | null
          product_key: string
          requested_by: string
          source_id: string
          started_at: string | null
          status: string
          tenant_id: string
          trigger_kind: string
        }
        SetofOptions: {
          from: "*"
          to: "web_intel_jobs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      record_procurement_export: {
        Args: { _assessment: string }
        Returns: undefined
      }
      request_ai_employee_access_review: {
        Args: {
          _capability: string
          _employee: string
          _product: string
          _provider: string
          _rationale: string
          _tenant: string
        }
        Returns: string
      }
      request_mcp_setup: {
        Args: {
          _name: string
          _product: string
          _reason: string
          _tenant: string
          _version: string
        }
        Returns: {
          created_at: string
          id: string
          product_key: string
          reason: string
          registry_name: string
          registry_version: string
          requested_by: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          tenant_id: string
        }
        SetofOptions: {
          from: "*"
          to: "mcp_setup_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      request_treasury_readonly_source: {
        Args: {
          _family: string
          _kind: string
          _provider: string
          _rationale: string
          _tenant: string
        }
        Returns: Json
      }
      review_ai_employee_access_proposal: {
        Args: {
          _decision: string
          _note: string
          _product: string
          _proposal: string
          _tenant: string
        }
        Returns: {
          capability_key: string
          created_at: string
          employee_id: string
          id: string
          product_key: string
          provider_key: string
          rationale: string
          requested_by: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          tenant_id: string
        }
        SetofOptions: {
          from: "*"
          to: "ai_employee_access_proposals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_mcp_setup: {
        Args: { _decision: string; _note: string; _request: string }
        Returns: {
          created_at: string
          id: string
          product_key: string
          reason: string
          registry_name: string
          registry_version: string
          requested_by: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          tenant_id: string
        }
        SetofOptions: {
          from: "*"
          to: "mcp_setup_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_procurement_requirement: {
        Args: {
          _decision: string
          _id: string
          _reason: string
          _version: number
        }
        Returns: undefined
      }
      review_product_research_project: {
        Args: {
          _decision: string
          _note: string
          _project: string
          _revision: number
          _tenant: string
        }
        Returns: Json
      }
      review_treasury_case: {
        Args: {
          _case: string
          _decision: string
          _note: string
          _tenant: string
        }
        Returns: Json
      }
      review_web_intel_source: {
        Args: { _decision: string; _note: string; _source: string }
        Returns: {
          category: string
          created_at: string
          hostname: string
          id: string
          max_chars: number
          name: string
          purpose: string
          requested_by: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          url: string
        }
        SetofOptions: {
          from: "*"
          to: "web_intel_sources"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      revise_ai_employee_task: {
        Args: {
          _capabilities: string[]
          _criteria: string
          _employee: string
          _expected_revision: number
          _objective: string
          _output_spec: string
          _product: string
          _task: string
          _tenant: string
          _title: string
          _trigger: Json
        }
        Returns: {
          acceptance_criteria: string
          created_at: string
          created_by: string
          employee_id: string
          employee_revision: number
          id: string
          last_edited_by: string
          objective: string
          output_spec: string
          product_key: string
          proposed_trigger: NonNullable<Json>
          request_key: string
          requested_capabilities: string[]
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "ai_employee_tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rrci_has_access: { Args: { _workspace: string }; Returns: boolean }
      run_scoped_practice_batch: {
        Args: {
          _limit: number
          _product: string
          _request: string
          _tenant: string
        }
        Returns: Json
      }
      sales_v1_access: {
        Args: { _tenant: string; _write?: boolean }
        Returns: boolean
      }
      sales_v1_approve_content: {
        Args: { _action: string; _tenant: string }
        Returns: undefined
      }
      sales_v1_assert_write: {
        Args: { _admin?: boolean; _tenant: string }
        Returns: undefined
      }
      sales_v1_cancel_enrolment: {
        Args: { _id: string; _reason: string; _status: string; _tenant: string }
        Returns: undefined
      }
      sales_v1_complete_action: {
        Args: { _action: string; _note: string; _tenant: string }
        Returns: undefined
      }
      sales_v1_control_enrolment: {
        Args: { _command: string; _enrolment: string; _tenant: string }
        Returns: undefined
      }
      sales_v1_create_sequence: {
        Args: { _name: string; _product: string; _steps: Json; _tenant: string }
        Returns: string
      }
      sales_v1_enrol: {
        Args: {
          _lead?: string
          _person: string
          _sequence: string
          _tenant: string
        }
        Returns: string
      }
      sales_v1_finish_manual: {
        Args: { _action: string; _note: string; _tenant: string }
        Returns: undefined
      }
      sales_v1_prepare_due: {
        Args: { _limit?: number; _tenant: string }
        Returns: Json
      }
      sales_v1_record_outcome: {
        Args: {
          _key: string
          _note: string
          _outcome: string
          _person: string
          _tenant: string
        }
        Returns: Json
      }
      sales_v1_save_prospect: {
        Args: {
          _engagement: number
          _fit: number
          _intent: number
          _list: string
          _person: string
          _reason: string
          _tenant: string
        }
        Returns: string
      }
      sales_v1_sequence_status: {
        Args: { _sequence: string; _status: string; _tenant: string }
        Returns: undefined
      }
      sales_v1_stop_person: {
        Args: {
          _key: string
          _note: string
          _outcome: string
          _person: string
          _tenant: string
        }
        Returns: Json
      }
      sales_v1_validate_steps: { Args: { _steps: Json }; Returns: undefined }
      save_ai_employee_profile: {
        Args: {
          _employee: string
          _name: string
          _product: string
          _profile: Json
          _role: string
          _tenant: string
        }
        Returns: {
          blueprint_key: string
          created_at: string
          created_by: string
          display_name: string
          id: string
          last_edited_by: string
          product_key: string
          profile: NonNullable<Json>
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          role_title: string
          status: string
          tenant_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "ai_employees"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_ai_workforce_shadow_plan: {
        Args: { _product: string; _steps: Json; _team: string; _tenant: string }
        Returns: {
          created_at: string
          created_by: string
          id: string
          last_edited_by: string
          mission_purpose: string
          product_key: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          status: string
          team_name: string
          tenant_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "ai_workforce_shadow_teams"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_procurement_requirement: {
        Args: { _changes: Json; _id: string; _version: number }
        Returns: undefined
      }
      save_product_research_project: {
        Args: {
          _dossier: Json
          _expected: number
          _name: string
          _project: string
          _request: string
          _tenant: string
        }
        Returns: Json
      }
      save_treasury_schedule_draft: {
        Args: {
          _frequency: string
          _run_time: string
          _tenant: string
          _timezone: string
        }
        Returns: Json
      }
      schedule_due_web_intel_monitors: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      search_tenant: {
        Args: { _limit?: number; _query: string; _tenant: string }
        Returns: {
          entity_id: string
          entity_type: string
          excerpt: string
          rank: number
          title: string
        }[]
      }
      server_ack_order_handoff: {
        Args: {
          _detail?: Json
          _key_id: string
          _ok: boolean
          _session: string
          _target_order_id: string
        }
        Returns: boolean
      }
      server_append_twilio_reception_message: {
        Args: {
          _account_sid: string
          _body: string
          _message_sid: string
          _session: string
        }
        Returns: boolean
      }
      server_block_provisioning_job: {
        Args: { _detail?: Json; _job: string; _reason: string }
        Returns: boolean
      }
      server_claim_order_handoff: {
        Args: {
          _key_id: string
          _limit?: number
          _product: string
          _tenant: string
        }
        Returns: {
          brand_id: string | null
          channel: string
          channel_id: string | null
          claimed_at: string | null
          claimed_by_key_id: string | null
          contact_id: string | null
          conversation_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          customer_name: string | null
          customer_phone: string | null
          expires_at: string
          id: string
          idempotency_key: string
          location_id: string | null
          metadata: NonNullable<Json>
          order_draft: NonNullable<Json>
          product_key: string
          provider: string
          provider_session_id: string | null
          reception_session_id: string | null
          status: string
          submitted_at: string | null
          target_order_id: string | null
          tenant_id: string
          total_minor: number | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "order_intake_sessions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      server_claim_provisioning_jobs: {
        Args: { _limit?: number }
        Returns: {
          action: string
          attempts: number
          created_at: string
          finished_at: string | null
          id: string
          idempotency_key: string
          last_error: string | null
          payload: NonNullable<Json>
          requested_by: string | null
          started_at: string | null
          status: string
          target_key: string
          target_kind: string
          tenant_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "provisioning_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      server_complete_provisioning_job: {
        Args: {
          _detail?: Json
          _error?: string
          _job: string
          _succeeded: boolean
        }
        Returns: boolean
      }
      server_order_payment_status: {
        Args: {
          _metadata?: Json
          _provider_key: string
          _provider_reference: string
          _status: string
        }
        Returns: string
      }
      service_report_domain_verification: {
        Args: {
          _dns_verified: boolean
          _domain: string
          _failure_reason?: string
          _http_status?: number
          _observed_txt?: Json
          _ssl_active: boolean
          _tenant: string
        }
        Returns: Json
      }
      settle_budgeted_ai_agent: {
        Args: { _actual_minor: number; _receipt_ref: string; _run: string }
        Returns: Json
      }
      social_desk: {
        Args: { _action: string; _day: string; _payload: Json; _tenant: string }
        Returns: Json
      }
      social_source: {
        Args: { _brief: string; _tenant: string }
        Returns: Json
      }
      submit_treasury_review: {
        Args: {
          _accounts: number
          _blocking: number
          _breaches: number
          _mode: string
          _policy_digest: string
          _reconciled: number
          _report_date: string
          _report_digest: string
          _risk_status: string
          _source_status: string
          _tenant: string
          _warnings: number
        }
        Returns: Json
      }
      transition_ai_employee: {
        Args: {
          _action: string
          _employee: string
          _note?: string
          _product: string
          _tenant: string
        }
        Returns: {
          blueprint_key: string
          created_at: string
          created_by: string
          display_name: string
          id: string
          last_edited_by: string
          product_key: string
          profile: NonNullable<Json>
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          role_title: string
          status: string
          tenant_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "ai_employees"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      transition_ai_employee_task: {
        Args: {
          _action: string
          _employee: string
          _note?: string
          _product: string
          _task: string
          _tenant: string
        }
        Returns: {
          acceptance_criteria: string
          created_at: string
          created_by: string
          employee_id: string
          employee_revision: number
          id: string
          last_edited_by: string
          objective: string
          output_spec: string
          product_key: string
          proposed_trigger: NonNullable<Json>
          request_key: string
          requested_capabilities: string[]
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "ai_employee_tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      transition_ai_workforce_shadow_team: {
        Args: {
          _action: string
          _note?: string
          _product: string
          _team: string
          _tenant: string
        }
        Returns: {
          created_at: string
          created_by: string
          id: string
          last_edited_by: string
          mission_purpose: string
          product_key: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          status: string
          team_name: string
          tenant_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "ai_workforce_shadow_teams"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      app_role: "owner" | "admin" | "agent" | "viewer"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["owner", "admin", "agent", "viewer"],
    },
  },
} as const
